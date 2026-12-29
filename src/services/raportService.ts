import { supabase } from '../lib/supabase';
import { hasAnyGeminiApiKey, runWithGeminiFailover, GEMINI_DEFAULT_MODEL } from '../lib/gemini';
import { formatSantriName } from '../utils/nameFormat';
import { isSantriStatusActive } from '../utils/statusFormat';
import type { Santri } from '../types';
import type {
  RaportSemesterRecord,
  NilaiMapelItem,
  KehadiranKbmSummary,
  KedisiplinanPondokSummary,
  AiReviewSection,
  SemesterType
} from '../types/raport';
import {
  createDefaultNilaiItems,
  getPredikatRaport,
  scoreToArabicWords,
  roundRataRata,
  formatRataRata,
  MADRASAH_INFO,
  INITIAL_RAPORT_MAP
} from '../data/initialRaportData';
import { getDistinctSubjectsByClass } from './jadwalPelajaranService';
import { fetchActiveStudentsByClass } from './classStudentsService';
import { getLocalNilaiRecords } from './nilaiService';
import {
  getArabicSubjectName,
  getSemesterPeriodConfig,
  syncSemesterConfigFromRemote,
  isDateWithinSemesterPeriod,
  getSantriArabicName,
  saveSantriArabicName
} from './academicSettingsService';
import {
  getCachedWaliKelasForClass,
  resolveWaliKelasForClass,
  resolveEffectiveWaliKelasName,
  LEGACY_DEFAULT_WALI_KELAS
} from './waliKelasResolver';

const STORAGE_KEYS = {
  LEGACY_RAPORT_RECORDS: 'santriva_raport_semester_records',
  PERIOD_PREFIX: 'santriva_raport_period_',
  PERIOD_LRU: 'santriva_raport_period_lru_v1',
  CUSTOM_MAPEL: 'santriva_raport_custom_mapel'
};

const MAX_CACHED_PERIODS = 8;

// ==========================================
// 0. DETEKSI PERIODE AKADEMIK AKTIF vs LAMPAU & HYDRATION
// ==========================================
export function getCurrentAcademicPeriod(): { tahunAjaran: string; semester: SemesterType } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1..12
  if (month >= 7) {
    return { tahunAjaran: `${year}/${year + 1}`, semester: 'Ganjil' };
  }
  return { tahunAjaran: `${year - 1}/${year}`, semester: 'Genap' };
}

function parseStartYear(tahunAjaran: string): number {
  const m = String(tahunAjaran || '').match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : new Date().getFullYear();
}

export function isPastAcademicPeriod(tahunAjaran: string, semester: SemesterType): boolean {
  const current = getCurrentAcademicPeriod();
  const targetStart = parseStartYear(tahunAjaran);
  const currentStart = parseStartYear(current.tahunAjaran);
  if (targetStart < currentStart) return true;
  if (targetStart > currentStart) return false;
  // Tahun ajaran sama: Ganjil (0) dianggap lampau bila saat ini sudah Genap (1)
  return current.semester === 'Genap' && semester === 'Ganjil';
}

export function buildSemesterAr(semester: SemesterType | string): string {
  return semester === 'Genap' ? 'الفَصْلُ الدِّرَاسِيُّ الثَّانِي' : 'الفَصْلُ الدِّرَاسِيُّ الأَوَّلُ';
}

export function hydrateRaportRecord(raw: Partial<RaportSemesterRecord>): RaportSemesterRecord {
  const semester: SemesterType = raw.semester === 'Genap' ? 'Genap' : 'Ganjil';
  const tahunAjaran = raw.tahun_ajaran || getCurrentAcademicPeriod().tahunAjaran;
  const aiRev = (raw.ai_review || {
    analisa_akademik: '',
    evaluasi_kedisiplinan: '',
    masukan_santri: '',
    saran_orangtua: '',
    catatan_wali_kelas: '',
    status_tinjauan: 'Draft' as const
  }) as AiReviewSection;

  const inputSource = raw.input_source || aiRev.input_source || 'sistem';
  const isHistorical = Boolean(raw.is_historical ?? aiRev.is_historical ?? isPastAcademicPeriod(tahunAjaran, semester));
  const preserveManualSummary = Boolean(
    raw.preserve_manual_summary ??
      aiRev.preserve_manual_summary ??
      (isHistorical || inputSource === 'ocr' || inputSource === 'manual')
  );
  const manualPeringkat = Boolean(raw.manual_peringkat ?? aiRev.manual_peringkat ?? false);
  const ocrModelUsed = raw.ocr_model_used || aiRev.ocr_model_used;

  const nilaiItems: NilaiMapelItem[] = Array.isArray(raw.nilai_items)
    ? raw.nilai_items.map(item => ({
        ...item,
        nama_ar: getArabicSubjectName(item.nama_id || '', item.nama_ar),
        nilai_huruf_ar: item.nilai_huruf_ar || scoreToArabicWords(Number(item.nilai_angka) || 0)
      }))
    : [];

  const computedTotalFromItems = nilaiItems.reduce((acc, i) => acc + (Number(i.nilai_angka) || 0), 0);
  const totalNilai =
    typeof raw.total_nilai === 'number' && !isNaN(raw.total_nilai)
      ? raw.total_nilai
      : computedTotalFromItems;
  const computedAvg2 =
    nilaiItems.length > 0 ? roundRataRata(computedTotalFromItems / nilaiItems.length) : 0;
  const rataRata =
    typeof raw.rata_rata === 'number' && !isNaN(raw.rata_rata)
      ? nilaiItems.length > 0 && Math.abs(raw.rata_rata - computedAvg2) <= 0.06
        ? computedAvg2
        : roundRataRata(raw.rata_rata)
      : nilaiItems.length > 0
      ? roundRataRata(totalNilai / nilaiItems.length)
      : 0;

  return {
    id: raw.id || `raport_${raw.santri_id || 'unknown'}_${tahunAjaran.replace('/', '_')}_${semester}`,
    santri_id: raw.santri_id || '',
    tahun_ajaran: tahunAjaran,
    semester,
    semester_ar: raw.semester_ar || buildSemesterAr(semester),
    kelas: raw.kelas || 'Kelas 7 PUTRA',
    nama_lengkap: formatSantriName(raw.nama_lengkap || 'Santri'),
    nama_arab: raw.nama_arab,
    nama_arab_verified: raw.nama_arab_verified,
    nis: raw.nis ?? null,
    nisn: raw.nisn ?? null,
    asrama: raw.asrama ?? null,
    kode_unik: raw.kode_unik ?? null,
    tempat_lahir: raw.tempat_lahir ?? null,
    tanggal_lahir: raw.tanggal_lahir ?? null,
    nama_orangtua_wali: raw.nama_orangtua_wali ?? null,
    alamat_lengkap: raw.alamat_lengkap ?? null,
    pekerjaan_orangtua: raw.pekerjaan_orangtua ?? null,
    nilai_items: nilaiItems,
    total_nilai: totalNilai,
    rata_rata: rataRata,
    peringkat: Number(raw.peringkat) || 0,
    total_santri_kelas: Number(raw.total_santri_kelas) || 0,
    kbm_summary: raw.kbm_summary || {
      total_jam_wajib: 0,
      hadir: 0,
      sakit: 0,
      izin: 0,
      alpha: 0,
      persentase: 100,
      status_evaluasi: 'Sangat Baik'
    },
    pondok_summary: raw.pondok_summary || {
      total_pelanggaran: 0,
      selesai_tazir: 0,
      belum_tazir: 0,
      predikat_disiplin_ar: 'ممتاز',
      predikat_disiplin_id: 'Istimewa'
    },
    ai_review: {
      ...aiRev,
      input_source: inputSource,
      is_historical: isHistorical,
      preserve_manual_summary: preserveManualSummary,
      manual_peringkat: manualPeringkat,
      ...(ocrModelUsed ? { ocr_model_used: ocrModelUsed } : {})
    },
    wali_kelas_nama: resolveEffectiveWaliKelasName(
      raw.wali_kelas_nama,
      getCachedWaliKelasForClass(raw.kelas || ''),
      LEGACY_DEFAULT_WALI_KELAS
    ),
    wali_kelas_nip: '',
    kepala_madrasah_nama: raw.kepala_madrasah_nama || MADRASAH_INFO.kepala_madrasah,
    tanggal_raport_hijri:
      (isHistorical || inputSource === 'ocr') && raw.tanggal_raport_hijri
        ? raw.tanggal_raport_hijri
        : (getSemesterPeriodConfig(tahunAjaran, semester).tanggal_raport_hijri || raw.tanggal_raport_hijri || ''),
    tanggal_raport_masehi:
      (isHistorical || inputSource === 'ocr') && raw.tanggal_raport_masehi
        ? raw.tanggal_raport_masehi
        : (getSemesterPeriodConfig(tahunAjaran, semester).tanggal_raport_masehi || raw.tanggal_raport_masehi || ''),
    keputusan_kenaikan: raw.keputusan_kenaikan ?? (semester === 'Genap' ? { status: '', kelas_tujuan: '' } : null),
    status: raw.status || 'Draft',
    catatan_wali_kelas: raw.catatan_wali_kelas || aiRev.catatan_wali_kelas,
    input_source: inputSource,
    is_historical: isHistorical,
    preserve_manual_summary: preserveManualSummary,
    manual_peringkat: manualPeringkat,
    ocr_model_used: ocrModelUsed,
    created_at: raw.created_at || new Date().toISOString(),
    updated_at: raw.updated_at || new Date().toISOString()
  };
}

// ==========================================
// 1. LOCAL STORAGE HELPERS (PER-PERIODE + LRU EVICTION UNTUK SKALABILITAS)
// ==========================================
function buildPeriodKey(tahunAjaran: string, semester: SemesterType | string): string {
  return `${STORAGE_KEYS.PERIOD_PREFIX}${tahunAjaran.replace('/', '_')}_${semester}`;
}

function getPeriodLruList(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PERIOD_LRU);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

function savePeriodLruList(list: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PERIOD_LRU, JSON.stringify(list));
  } catch {
    // abaikan
  }
}

function touchPeriodLru(periodKey: string): void {
  const current = getPeriodLruList().filter(k => k !== periodKey);
  current.unshift(periodKey);
  // Hapus cache periode terlama jika melebihi batas lokal (data tetap aman di Supabase)
  while (current.length > MAX_CACHED_PERIODS) {
    const evicted = current.pop();
    if (evicted) {
      try {
        localStorage.removeItem(evicted);
      } catch {
        // abaikan
      }
    }
  }
  savePeriodLruList(current);
}

let legacyMigrated = false;

function migrateLegacyRaportStorageIfNeeded(): void {
  if (legacyMigrated) return;
  legacyMigrated = true;
  try {
    const legacyRaw = localStorage.getItem(STORAGE_KEYS.LEGACY_RAPORT_RECORDS);
    if (!legacyRaw) return;
    const legacyMap = JSON.parse(legacyRaw) as Record<string, RaportSemesterRecord>;
    const grouped: Record<string, Record<string, RaportSemesterRecord>> = {};
    Object.values(legacyMap || {}).forEach(rec => {
      if (!rec?.id) return;
      const key = buildPeriodKey(rec.tahun_ajaran || '2026/2027', rec.semester || 'Ganjil');
      if (!grouped[key]) grouped[key] = {};
      grouped[key][rec.id] = rec;
    });
    // Simpan maksimal MAX_CACHED_PERIODS periode terbaru
    const sortedKeys = Object.keys(grouped).sort().reverse().slice(0, MAX_CACHED_PERIODS);
    sortedKeys.forEach(key => {
      try {
        const existingRaw = localStorage.getItem(key);
        const existing = existingRaw ? JSON.parse(existingRaw) : {};
        localStorage.setItem(key, JSON.stringify({ ...existing, ...grouped[key] }));
        touchPeriodLru(key);
      } catch {
        // abaikan jika kuota penuh
      }
    });
    localStorage.removeItem(STORAGE_KEYS.LEGACY_RAPORT_RECORDS);
  } catch {
    // abaikan jika format lama tidak valid
  }
}

export function getLocalRaportRecords(
  tahunAjaran?: string,
  semester?: SemesterType
): Record<string, RaportSemesterRecord> {
  migrateLegacyRaportStorageIfNeeded();
  try {
    if (tahunAjaran && semester) {
      const key = buildPeriodKey(tahunAjaran, semester);
      const raw = localStorage.getItem(key);
      const stored = raw ? JSON.parse(raw) : {};
      // Sertakan seed INITIAL_RAPORT_MAP hanya jika cocok periode
      const matchingInitial: Record<string, RaportSemesterRecord> = {};
      Object.entries(INITIAL_RAPORT_MAP).forEach(([id, rec]) => {
        if (rec.tahun_ajaran === tahunAjaran && rec.semester === semester) {
          matchingInitial[id] = rec;
        }
      });
      return { ...matchingInitial, ...stored };
    }

    // Gabungkan semua periode yang saat ini ada di cache lokal
    const combined: Record<string, RaportSemesterRecord> = { ...INITIAL_RAPORT_MAP };
    const keys = getPeriodLruList();
    keys.forEach(key => {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          Object.assign(combined, JSON.parse(raw));
        }
      } catch {
        // abaikan key rusak
      }
    });
    return combined;
  } catch (e) {
    console.warn('Gagal membaca local raport records:', e);
    return { ...INITIAL_RAPORT_MAP };
  }
}

export function saveLocalRaportRecord(record: RaportSemesterRecord): void {
  migrateLegacyRaportStorageIfNeeded();
  const periodKey = buildPeriodKey(record.tahun_ajaran || '2026/2027', record.semester || 'Ganjil');
  try {
    const existingRaw = localStorage.getItem(periodKey);
    const periodMap: Record<string, RaportSemesterRecord> = existingRaw ? JSON.parse(existingRaw) : {};
    periodMap[record.id] = record;

    try {
      localStorage.setItem(periodKey, JSON.stringify(periodMap));
    } catch {
      // Kuota browser penuh: kosongkan cache periode terlama lalu coba simpan ulang
      const lru = getPeriodLruList().filter(k => k !== periodKey);
      while (lru.length > 0) {
        const oldest = lru.pop();
        if (oldest) localStorage.removeItem(oldest);
        try {
          localStorage.setItem(periodKey, JSON.stringify(periodMap));
          savePeriodLruList([periodKey, ...lru]);
          return;
        } catch {
          // lanjutkan pengosongan
        }
      }
    }
    touchPeriodLru(periodKey);
  } catch (e) {
    console.warn('Gagal menyimpan local raport record:', e);
  }
}

// ==========================================
// 2. FETCH SUMMARY KEHADIRAN KBM SANTRI (MENGIKUTI PERIODE SEMESTER)
// ==========================================
export async function fetchSantriKbmSummary(
  santriId: string,
  _kelas: string,
  tahunAjaran: string,
  semester: SemesterType
): Promise<KehadiranKbmSummary> {
  try {
    const periodCfg = getSemesterPeriodConfig(tahunAjaran, semester);
    const mergedById = new Map<string, { tgl?: string; status?: string }>();

    // 1. Ambil dari localStorage (filtered by periode semester)
    const rawKbm = localStorage.getItem('santriva_kbm_absensi_data');
    const allRecords: Record<string, { id?: string; tgl?: string; santri_id?: string; status?: string }> = rawKbm
      ? JSON.parse(rawKbm)
      : {};

    Object.entries(allRecords).forEach(([k, r]) => {
      if (r.santri_id === santriId) {
        const recDate = r.tgl || k.split('_')[0];
        if (!recDate || isDateWithinSemesterPeriod(recDate, tahunAjaran, semester)) {
          mergedById.set(r.id || k, { tgl: recDate, status: r.status });
        }
      }
    });

    // 2. Coba ambil juga dari Supabase kbm_absensi dalam rentang periode semester
    try {
      let query = supabase
        .from('kbm_absensi')
        .select('id, tgl, status')
        .eq('santri_id', santriId);
      if (periodCfg.periode_mulai) query = query.gte('tgl', periodCfg.periode_mulai);
      if (periodCfg.periode_selesai) query = query.lte('tgl', periodCfg.periode_selesai);
      const { data: remoteKbm, error } = await query;
      if (!error && remoteKbm) {
        remoteKbm.forEach((r: any) => {
          mergedById.set(r.id, { tgl: r.tgl, status: r.status });
        });
      }
    } catch {
      // abaikan jika tabel remote tidak aktif
    }

    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpha = 0;

    mergedById.forEach((rec) => {
      if (rec.status === 'H' || rec.status === 'T') hadir++;
      else if (rec.status === 'S') sakit++;
      else if (rec.status === 'I') izin++;
      else if (rec.status === 'A') alpha++;
    });

    const totalRecorded = hadir + sakit + izin + alpha;
    const totalWajib = totalRecorded > 0 ? totalRecorded : 0;
    const persentase = totalWajib > 0 ? Math.round((hadir / totalWajib) * 100) : 100;
    let status_evaluasi: KehadiranKbmSummary['status_evaluasi'] = 'Sangat Baik';
    if (persentase >= 90) status_evaluasi = 'Sangat Baik';
    else if (persentase >= 80) status_evaluasi = 'Baik';
    else if (persentase >= 70) status_evaluasi = 'Cukup';
    else if (persentase >= 60) status_evaluasi = 'Perhatian';
    else status_evaluasi = 'Kritis';

    return {
      total_jam_wajib: totalWajib,
      hadir,
      sakit,
      izin,
      alpha,
      persentase,
      status_evaluasi
    };
  } catch (err) {
    console.warn('Gagal membaca KBM summary:', err);
    return {
      total_jam_wajib: 0,
      hadir: 0,
      sakit: 0,
      izin: 0,
      alpha: 0,
      persentase: 100,
      status_evaluasi: 'Sangat Baik'
    };
  }
}

// ==========================================
// 3. FETCH SUMMARY TAKZIRAN & KEDISIPLINAN PONDOK (MENGIKUTI PERIODE SEMESTER)
// ==========================================
export async function fetchSantriPondokSummary(
  santriId: string,
  tahunAjaran = '2026/2027',
  semester: SemesterType = 'Ganjil'
): Promise<KedisiplinanPondokSummary> {
  try {
    const { data: rawLogs, error } = await supabase
      .from('log_pelanggaran')
      .select('*, master_jenis(nama)')
      .eq('santri_id', santriId);

    const logs = (rawLogs || []).filter(l => {
      const tgl = l.tgl_melanggar || l.created_at;
      return !tgl || isDateWithinSemesterPeriod(tgl, tahunAjaran, semester);
    });

    if (error || logs.length === 0) {
      return {
        total_pelanggaran: 0,
        selesai_tazir: 0,
        belum_tazir: 0,
        predikat_disiplin_ar: 'ممتاز',
        predikat_disiplin_id: 'Istimewa & Disiplin Teladan',
        catatan_takziran: 'Santri sangat istiqamah, tidak ada catatan pelanggaran tata tertib pesantren pada periode ini.'
      };
    }

    const total = logs.length;
    const selesai = logs.filter(l => l.status_tazir === 'Sudah').length;
    const belum = total - selesai;

    // Hitung kategori terbanyak
    const counts: Record<string, number> = {};
    logs.forEach(l => {
      const name = l.master_jenis?.nama || 'Ketertiban';
      counts[name] = (counts[name] || 0) + 1;
    });
    const sortedCategories = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const kategoriTerbanyak = sortedCategories[0] ? `${sortedCategories[0][0]} (${sortedCategories[0][1]}x)` : undefined;

    let predikat_ar: KedisiplinanPondokSummary['predikat_disiplin_ar'] = 'ممتاز';
    let predikat_id = 'Sangat Disiplin';

    if (total === 0) {
      predikat_ar = 'ممتاز';
      predikat_id = 'Istimewa (Tanpa Catatan)';
    } else if (total <= 2 && belum === 0) {
      predikat_ar = 'جيد جداً';
      predikat_id = 'Sangat Baik (Seluruh Takzir Tuntas)';
    } else if (total <= 5) {
      predikat_ar = 'جيد';
      predikat_id = 'Baik (Perlu Peningkatan Konsistensi)';
    } else if (total <= 8) {
      predikat_ar = 'مقبول';
      predikat_id = 'Cukup (Perlu Pembinaan)';
    } else {
      predikat_ar = 'ضعيف';
      predikat_id = 'Perhatian Khusus';
    }

    const catatan = belum > 0
      ? `Terdapat ${total} catatan kegiatan/pelanggaran, ${belum} di antaranya masih dalam proses penuntasan takzir pembinaan.`
      : `Tercatat ${total} catatan kegiatan, seluruhnya telah dituntaskan dengan penuh tanggung jawab.`;

    return {
      total_pelanggaran: total,
      selesai_tazir: selesai,
      belum_tazir: belum,
      predikat_disiplin_ar: predikat_ar,
      predikat_disiplin_id: predikat_id,
      kategori_terbanyak: kategoriTerbanyak,
      catatan_takziran: catatan
    };
  } catch (e) {
    console.warn('Gagal memuat pondok summary:', e);
    return {
      total_pelanggaran: 0,
      selesai_tazir: 0,
      belum_tazir: 0,
      predikat_disiplin_ar: 'ممتاز',
      predikat_disiplin_id: 'Istimewa',
      catatan_takziran: 'Disiplin dan aktif mengikuti seluruh kegiatan pesantren.'
    };
  }
}

// ==========================================
// 4. GENERATOR ANALISA AI (GEMINI DENGAN FALLBACK CERDAS)
// ==========================================
export async function generateRaportAiAnalysis({
  santri,
  nilaiItems,
  kbmSummary,
  pondokSummary,
  semester,
  tahunAjaran
}: {
  santri: Partial<Santri>;
  nilaiItems: NilaiMapelItem[];
  kbmSummary: KehadiranKbmSummary;
  pondokSummary: KedisiplinanPondokSummary;
  semester: SemesterType;
  tahunAjaran: string;
}): Promise<AiReviewSection> {
  const namaSantri = formatSantriName(santri.nama_lengkap || 'Santri');
  const kelas = santri.kelas || '-';

  // Hitung rata-rata dan mata pelajaran unggulan/perlu perhatian
  const sortedNilai = [...nilaiItems].sort((a, b) => b.nilai_angka - a.nilai_angka);
  const mapelUnggulan = sortedNilai.slice(0, 3).map(m => `${m.nama_id} (${m.nilai_angka})`).join(', ');
  const mapelPerluBimbingan = sortedNilai.slice(-2).map(m => `${m.nama_id} (${m.nilai_angka})`).join(', ');
  const rataRataNum = nilaiItems.length > 0
    ? roundRataRata(nilaiItems.reduce((acc, curr) => acc + curr.nilai_angka, 0) / nilaiItems.length)
    : 80;
  const rataRata = formatRataRata(rataRataNum);

  if (hasAnyGeminiApiKey()) {
    try {
      const prompt = `Anda adalah Dewan Asatidz dan Pakar Pendidikan Pesantren Salaf Modern di Pondok Pesantren & Madrasah Terpadu Daruttauhid Al-'Alawiyyah Jepara.
Tugas Anda adalah menyusun Laporan Narasi Evaluasi Semester (Raport Digital) yang bijak, mendalam, mendidik (tarbiyah), santun, dan penuh doa untuk santri berikut:

DATA SANTRI:
- Nama Santri: ${namaSantri}
- Kelas: ${kelas}
- Tahun Ajaran & Semester: ${tahunAjaran} (${semester})
- Nilai Rata-rata: ${rataRata}
- Mata Pelajaran Tertinggi: ${mapelUnggulan}
- Mata Pelajaran yang Perlu Ditingkatkan: ${mapelPerluBimbingan}
- Kehadiran KBM: ${kbmSummary.persentase}% (Hadir: ${kbmSummary.hadir} jam, Sakit: ${kbmSummary.sakit}, Izin: ${kbmSummary.izin}, Alpha: ${kbmSummary.alpha})
- Kedisiplinan Kegiatan Pondok (Takziran): ${pondokSummary.total_pelanggaran} catatan (${pondokSummary.belum_tazir} belum selesai). Status: ${pondokSummary.predikat_disiplin_id}. Kategori: ${pondokSummary.kategori_terbanyak || 'Tertib'}.

SUSUNLAH RESPON PERSIS DALAM FORMAT JSON BERIKUT (Gunakan BAHASA INDONESIA yang indah, formal, edukatif dan bernuansa pesantren):
{
  "analisa_akademik": "Deskripsi 2-3 kalimat mengenai capaian belajar, penguasaan materi kitab/pelajaran, serta ketekunan selama kegiatan belajar mengajar (KBM).",
  "evaluasi_kedisiplinan": "Deskripsi 2-3 kalimat mengenai keaktifan santri dalam kegiatan pondok (sholat berjamaah, ngaji, roan/kebersihan), ketaatan terhadap tata tertib, dan penyelesaian takzir.",
  "masukan_santri": "Pesan nasihat, penguatan adab/akhlak, dan motivasi langsung kepada ananda untuk terus istiqamah dan bersemangat dalam menuntut ilmu.",
  "saran_orangtua": "Saran praktis dan panduan sinergi bagi orang tua/wali santri untuk mendampingi, memantau muraja'ah, dan menjaga kebiasaan baik ananda selama liburan di rumah.",
  "catatan_wali_kelas": "Catatan singkat penutup dari wali kelas yang mendukung perkembangan santri."
}

KEMBALIKAN HANYA OBJEK JSON SAJA TANPA TEKS LAIN.`;

      const text = await runWithGeminiFailover(async (genAI) => {
        const model = genAI.getGenerativeModel({ model: GEMINI_DEFAULT_MODEL });
        const result = await model.generateContent(prompt);
        return result.response.text();
      });
      // Bersihkan codeblock markdown jika ada
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          analisa_akademik: parsed.analisa_akademik || '',
          evaluasi_kedisiplinan: parsed.evaluasi_kedisiplinan || '',
          masukan_santri: parsed.masukan_santri || '',
          saran_orangtua: parsed.saran_orangtua || '',
          catatan_wali_kelas: parsed.catatan_wali_kelas || 'Pertahankan ketekunan belajar dan keistiqamahan akhlak mulia.',
          status_tinjauan: 'Draft',
          model_used: 'Gemini 1.5 Flash (AI)',
          generated_at: new Date().toISOString()
        };
      }
    } catch (err) {
      console.warn('Gemini API call failed, using dynamic template fallback:', err);
    }
  }

  // ==========================================
  // FALLBACK CERDAS (DINAMIS DAN SANGAT DETAIL)
  // ==========================================
  const isHighAchiever = rataRataNum >= 85;
  const isGoodAttendance = kbmSummary.persentase >= 90;
  const isDisciplined = pondokSummary.total_pelanggaran <= 2;

  const attendanceNote = isGoodAttendance
    ? `Kehadiran KBM tercatat prima (${kbmSummary.persentase}%).`
    : `Kehadiran KBM mencapai ${kbmSummary.persentase}% dan diharapkan lebih ditingkatkan pada semester depan.`;

  const analisa_akademik = isHighAchiever
    ? `Alhamdulillah, ananda ${namaSantri} menunjukkan capaian akademik yang sangat membanggakan pada semester ini dengan rata-rata ${rataRata}. Pemahaman terhadap materi kitab salaf maupun mata pelajaran umum sangat baik, khususnya pada ${mapelUnggulan}. ${attendanceNote} Ketekunan dalam menyimak penjelasan asatidz di kelas tercermin nyata dari hasil evaluasi yang memuaskan.`
    : `Ananda ${namaSantri} telah berikhtiar dengan baik sepanjang semester ${semester} dan meraih rata-rata ${rataRata}. ${attendanceNote} Potensi ananda tampak menonjol pada mata pelajaran ${mapelUnggulan}. Adapun pada materi ${mapelPerluBimbingan}, ananda perlu meluangkan waktu muraja'ah lebih rutin bersama rekan sekelas agar pemahaman kaidah semakin mantap.`;

  const evaluasi_kedisiplinan = isDisciplined
    ? `Dalam kegiatan harian pondok pesantren, ananda tergolong santri yang istiqamah dan berakhlak terpuji. Ananda senantiasa disiplin mengikuti shalat berjamaah lima waktu, halaqah ngaji, serta kegiatan roan kebersihan asrama tanpa kendala kedisiplinan yang berarti.`
    : `Terkait kedisiplinan pondok, ananda tercatat memiliki ${pondokSummary.total_pelanggaran} catatan evaluasi kegiatan${pondokSummary.kategori_terbanyak ? ` (didominasi kegiatan: ${pondokSummary.kategori_terbanyak})` : ''}. Sebagian telah diselesaikan dengan takzir pembinaan edukatif. Diperlukan perhatian agar ananda lebih tepat waktu saat bangun fajar dan tidak terlambat menuju musholla.`;

  const masukan_santri = `Kepada ananda ${namaSantri}, ketahuilah bahwa menuntut ilmu di pesantren membutuhkan kesabaran, adab yang luhur kepada guru, dan keikhlasan. Tingkatkan terus hafalan nadhom serta pemahaman isi kitab. Jadikan setiap waktu di pesantren sebagai bekal berharga untuk menggapai ridha Allah SWT.`;

  const saran_orangtua = `Kepada Bapak/Ibu Wali Santri, kami menghaturkan terima kasih atas doa dan kepercayaannya. Selama ananda berada di rumah pada masa liburan semester, kami memohon bantuan Bapak/Ibu untuk tetap memantau rutinitas shalat berjamaah tepat waktu, membaca Al-Qur'an setiap ba'da Maghrib/Subuh, serta membatasi penggunaan gawai demi menjaga hafalan dan ketenangan jiwa ananda.`;

  const catatan_wali_kelas = isHighAchiever
    ? `Prestasi ananda sangat baik dan layak diapresiasi. Pertahankan semangat belajar, tawadhu', dan jadilah teladan bagi teman-teman sekelas.`
    : `Ananda memiliki kecerdasan dan potensi yang besar. Dengan sedikit meningkatkan disiplin waktu dan keaktifan bertanya, ananda insya Allah akan meraih hasil yang jauh lebih gemilang.`;

  return {
    analisa_akademik,
    evaluasi_kedisiplinan,
    masukan_santri,
    saran_orangtua,
    catatan_wali_kelas,
    status_tinjauan: 'Draft',
    model_used: 'Template Cerdas Terintegrasi',
    generated_at: new Date().toISOString()
  };
}

// ==========================================
// 5. MEMBUAT REKOR RAPORT BARU UNTUK SANTRI
// ==========================================
export async function createRaportRecordForSantri(
  santri: Santri,
  tahunAjaran = '2026/2027',
  semester: SemesterType = 'Ganjil',
  waliKelasNama?: string
): Promise<RaportSemesterRecord> {
  const id = `raport_${santri.id}_${tahunAjaran.replace('/', '_')}_${semester}`;

  // 1. Cek apakah sudah pernah tersimpan di Supabase agar tidak menimpa data yang telah diinput
  try {
    const { data: existingRemote, error: fetchErr } = await supabase
      .from('raport_semester')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (!fetchErr && existingRemote) {
      saveLocalRaportRecord(existingRemote as RaportSemesterRecord);
      return existingRemote as RaportSemesterRecord;
    }
  } catch (e) {
    console.warn('Cek remote raport sebelum create gagal:', e);
  }

  const kelas = santri.kelas || 'Kelas 7 PUTRA';
  const assignedWaliKelas = waliKelasNama || (await resolveWaliKelasForClass(kelas));
  const effectiveWaliKelasNama = resolveEffectiveWaliKelasName(
    waliKelasNama,
    assignedWaliKelas,
    LEGACY_DEFAULT_WALI_KELAS
  );
  const formattedName = formatSantriName(santri.nama_lengkap);
  const periodCfg = getSemesterPeriodConfig(tahunAjaran, semester);
  const localNilaiMap = getLocalNilaiRecords();

  // 1. Ambil HANYA mata pelajaran yang ada di jadwal kelas santri tersebut
  const jadwalSubjects = getDistinctSubjectsByClass(kelas, tahunAjaran, semester);
  const nilai_items: NilaiMapelItem[] = jadwalSubjects.length > 0
    ? jadwalSubjects.map(j => {
        const mapelId = `mapel_${j.kode_guru.toLowerCase()}_${j.nama_mapel.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
        const gradeKey = `nilai_${santri.id}_${mapelId}_${tahunAjaran.replace('/', '_')}_${semester}`;
        const guruNilai = localNilaiMap[gradeKey]?.nilai_raport;
        const nilaiAngka = typeof guruNilai === 'number' && !isNaN(guruNilai) ? guruNilai : 75;
        const pred = getPredikatRaport(nilaiAngka);
        return {
          mapel_id: mapelId,
          nama_ar: getArabicSubjectName(j.nama_mapel, j.nama_ar),
          nama_id: j.nama_mapel,
          nilai_angka: nilaiAngka,
          nilai_huruf_ar: scoreToArabicWords(nilaiAngka),
          predikat_ar: pred.ar as any,
          predikat_id: pred.id as any,
          catatan_ar: ''
        };
      })
    : createDefaultNilaiItems().map(i => ({
        ...i,
        nama_ar: getArabicSubjectName(i.nama_id, i.nama_ar)
      }));

  const total_nilai = nilai_items.reduce((sum, item) => sum + item.nilai_angka, 0);
  const rata_rata = roundRataRata(total_nilai / (nilai_items.length || 1));

  const kbm_summary = await fetchSantriKbmSummary(santri.id, kelas, tahunAjaran, semester);
  const pondok_summary = await fetchSantriPondokSummary(santri.id, tahunAjaran, semester);

  const ai_review = await generateRaportAiAnalysis({
    santri,
    nilaiItems: nilai_items,
    kbmSummary: kbm_summary,
    pondokSummary: pondok_summary,
    semester,
    tahunAjaran
  });

  const arabicNameEntry = getSantriArabicName(santri.id, formattedName);
  const resolvedNamaArab = (santri.nama_arab && santri.nama_arab.trim()) || arabicNameEntry.nama_arab;
  const resolvedArabVerified = Boolean(santri.nama_arab?.trim() || arabicNameEntry.verified);

  const record: RaportSemesterRecord = {
    id,
    santri_id: santri.id,
    tahun_ajaran: tahunAjaran,
    semester,
    semester_ar: semester === 'Ganjil' ? 'الفَصْلُ الدِّرَاسِيُّ الأَوَّلُ' : 'الفَصْلُ الدِّرَاسِيُّ الثَّانِي',
    kelas,
    nama_lengkap: formattedName,
    nama_arab: resolvedNamaArab,
    nama_arab_verified: resolvedArabVerified,
    nis: santri.nis || null,
    nisn: santri.nisn || null,
    asrama: santri.asrama || null,
    kode_unik: santri.kode_unik || null,
    nilai_items,
    total_nilai,
    rata_rata,
    peringkat: 1,
    total_santri_kelas: 1,
    kbm_summary,
    pondok_summary,
    ai_review,
    wali_kelas_nama: effectiveWaliKelasNama,
    wali_kelas_nip: '',
    kepala_madrasah_nama: MADRASAH_INFO.kepala_madrasah,
    tanggal_raport_hijri: periodCfg.tanggal_raport_hijri,
    tanggal_raport_masehi: periodCfg.tanggal_raport_masehi,
    keputusan_kenaikan: semester === 'Genap' ? { status: '', kelas_tujuan: '' } : null,
    status: 'Draft',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  saveLocalRaportRecord(record);
  await upsertRaportSafeToSupabase(record);

  return record;
}

async function upsertRaportSafeToSupabase(record: RaportSemesterRecord): Promise<void> {
  const aiReviewPayload: AiReviewSection = {
    ...(record.ai_review || {
      analisa_akademik: '',
      evaluasi_kedisiplinan: '',
      masukan_santri: '',
      saran_orangtua: '',
      catatan_wali_kelas: '',
      status_tinjauan: 'Draft'
    }),
    input_source: record.input_source || record.ai_review?.input_source || 'sistem',
    is_historical: Boolean(record.is_historical ?? record.ai_review?.is_historical ?? false),
    preserve_manual_summary: Boolean(record.preserve_manual_summary ?? record.ai_review?.preserve_manual_summary ?? false),
    manual_peringkat: Boolean(record.manual_peringkat ?? record.ai_review?.manual_peringkat ?? false),
    ...(record.ocr_model_used || record.ai_review?.ocr_model_used
      ? { ocr_model_used: record.ocr_model_used || record.ai_review?.ocr_model_used }
      : {})
  };

  // Whitelist ketat kolom tabel public.raport_semester agar tidak ditolak PostgREST (PGRST204)
  const baseDbRow = {
    id: record.id,
    santri_id: record.santri_id,
    tahun_ajaran: record.tahun_ajaran,
    semester: record.semester,
    kelas: record.kelas,
    nama_lengkap: formatSantriName(record.nama_lengkap),
    nis: record.nis ?? null,
    nisn: record.nisn ?? null,
    asrama: record.asrama ?? null,
    nilai_items: record.nilai_items || [],
    total_nilai: Number(record.total_nilai) || 0,
    rata_rata: Number(record.rata_rata) || 0,
    peringkat: Number(record.peringkat) || 0,
    total_santri_kelas: Number(record.total_santri_kelas) || 0,
    kbm_summary: record.kbm_summary || {},
    pondok_summary: record.pondok_summary || {},
    ai_review: aiReviewPayload,
    wali_kelas_nama: record.wali_kelas_nama || null,
    wali_kelas_nip: record.wali_kelas_nip || null,
    kepala_madrasah_nama: record.kepala_madrasah_nama || MADRASAH_INFO.kepala_madrasah,
    tanggal_raport_hijri: record.tanggal_raport_hijri || null,
    tanggal_raport_masehi: record.tanggal_raport_masehi || null,
    status: record.status || 'Draft',
    created_at: record.created_at || new Date().toISOString(),
    updated_at: record.updated_at || new Date().toISOString()
  };

  const extendedDbRow = {
    ...baseDbRow,
    nama_arab: record.nama_arab ?? null,
    nama_arab_verified: Boolean(record.nama_arab_verified),
    keputusan_kenaikan: record.keputusan_kenaikan ?? null,
    kode_unik: record.kode_unik ?? null
  };

  try {
    const { error } = await supabase.from('raport_semester').upsert([extendedDbRow]);
    if (error) {
      // Fallback jika kolom ekstensi (nama_arab / keputusan_kenaikan / kode_unik) belum ditambahkan di tabel remote
      const { error: fallbackErr } = await supabase.from('raport_semester').upsert([baseDbRow]);
      if (fallbackErr) {
        console.warn('Sync supabase raport gagal:', fallbackErr.message);
      }
    }
  } catch (err) {
    console.warn('Sync supabase gagal, tersimpan di lokal:', err);
  }
}

export async function getRaportRecordByKey(
  santriId: string,
  tahunAjaran: string,
  semester: SemesterType
): Promise<RaportSemesterRecord | null> {
  const id = `raport_${santriId}_${tahunAjaran.replace('/', '_')}_${semester}`;
  const localMap = getLocalRaportRecords(tahunAjaran, semester);
  const localRec = localMap[id] ? hydrateRaportRecord(localMap[id]) : null;

  try {
    const { data, error } = await supabase
      .from('raport_semester')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (!error && data) {
      const remoteRec = hydrateRaportRecord(data as Partial<RaportSemesterRecord>);
      if (!localRec) {
        saveLocalRaportRecord(remoteRec);
        return remoteRec;
      }
      const rTime = new Date(remoteRec.updated_at || 0).getTime();
      const lTime = new Date(localRec.updated_at || 0).getTime();
      const merged = lTime >= rTime ? hydrateRaportRecord({ ...remoteRec, ...localRec }) : hydrateRaportRecord({ ...localRec, ...remoteRec });
      saveLocalRaportRecord(merged);
      return merged;
    }
  } catch (e) {
    console.warn('Gagal memeriksa raport by key dari Supabase:', e);
  }

  return localRec;
}

export async function deleteRaportRecord(
  id: string,
  tahunAjaran?: string,
  semester?: SemesterType
): Promise<void> {
  // Hapus dari localStorage
  try {
    const keysToCheck =
      tahunAjaran && semester
        ? [buildPeriodKey(tahunAjaran, semester)]
        : getPeriodLruList();
    keysToCheck.forEach(periodKey => {
      const raw = localStorage.getItem(periodKey);
      if (!raw) return;
      const map = JSON.parse(raw) as Record<string, RaportSemesterRecord>;
      if (map[id]) {
        delete map[id];
        localStorage.setItem(periodKey, JSON.stringify(map));
      }
    });
  } catch {
    // abaikan
  }

  // Hapus dari Supabase
  try {
    await supabase.from('raport_semester').delete().eq('id', id);
  } catch (e) {
    console.warn('Gagal menghapus raport dari Supabase:', e);
  }
}

export async function fetchAllSantriForRaportPicker(): Promise<Santri[]> {
  try {
    const allRows: Santri[] = [];
    const PAGE = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('santri')
        .select('*')
        .order('nama_lengkap', { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) {
        console.error('Gagal memuat daftar santri dari Supabase:', error.message);
        break;
      }
      if (!data || data.length === 0) break;
      const activeOnly = (data as Santri[]).filter(s => isSantriStatusActive(s.status));
      allRows.push(...activeOnly);
      if (data.length < PAGE) break;
      from += PAGE;
    }
    return allRows;
  } catch (e) {
    console.warn('Gagal memuat daftar seluruh santri untuk pilihan raport:', e);
    return [];
  }
}

// ==========================================
// 6. AMBIL DAFTAR RAPORT KELAS DENGAN RE-RANKING OTOMATIS
// ==========================================
export async function getRaportListByClass(
  tahunAjaran: string,
  semester: SemesterType,
  kelas: string
): Promise<RaportSemesterRecord[]> {
  // 0. Sinkronkan konfigurasi penanggalan & periode semester dari admin + penetapan Wali Kelas
  const [periodCfg, assignedWaliKelas] = await Promise.all([
    syncSemesterConfigFromRemote(tahunAjaran, semester),
    resolveWaliKelasForClass(kelas)
  ]);
  const isPastPeriod = isPastAcademicPeriod(tahunAjaran, semester);

  // 1. Ambil arsip raport yang memang tersimpan untuk (tahunAjaran, semester, kelas)
  const remoteMap: Record<string, RaportSemesterRecord> = {};
  try {
    const { data: classRaports, error: classErr } = await supabase
      .from('raport_semester')
      .select('*')
      .eq('tahun_ajaran', tahunAjaran)
      .eq('semester', semester)
      .eq('kelas', kelas);

    if (!classErr && classRaports) {
      classRaports.forEach((r: Partial<RaportSemesterRecord>) => {
        const hydrated = hydrateRaportRecord(r);
        remoteMap[hydrated.id] = hydrated;
      });
    }
  } catch (e) {
    console.warn('Gagal memuat raport kelas dari supabase:', e);
  }

  const localMap = getLocalRaportRecords(tahunAjaran, semester);

  // MODE ARSIP SEMESTER LAMPAU:
  // Jangan membuat raport draft palsu untuk santri aktif tahun sekarang!
  // Tampilkan seluruh raport tersimpan (manual / OCR / arsip lama) pada periode & kelas tersebut.
  if (isPastPeriod) {
    const mergedIds = new Set<string>();
    Object.keys(remoteMap).forEach(id => mergedIds.add(id));
    Object.values(localMap).forEach(rec => {
      if (rec.tahun_ajaran === tahunAjaran && rec.semester === semester && rec.kelas === kelas) {
        mergedIds.add(rec.id);
      }
    });

    const pastResults: RaportSemesterRecord[] = [];
    mergedIds.forEach(id => {
      const remoteRec = remoteMap[id];
      const localRec = localMap[id] ? hydrateRaportRecord(localMap[id]) : undefined;
      let rec: RaportSemesterRecord | undefined;
      if (remoteRec && localRec) {
        const rTime = new Date(remoteRec.updated_at || 0).getTime();
        const lTime = new Date(localRec.updated_at || 0).getTime();
        rec = lTime >= rTime ? hydrateRaportRecord({ ...remoteRec, ...localRec }) : hydrateRaportRecord({ ...localRec, ...remoteRec });
      } else {
        rec = remoteRec || localRec;
      }
      if (rec) {
        saveLocalRaportRecord(rec);
        pastResults.push(rec);
      }
    });

    pastResults.sort((a, b) => {
      if (a.peringkat > 0 && b.peringkat > 0 && a.peringkat !== b.peringkat) {
        return a.peringkat - b.peringkat;
      }
      return (b.rata_rata || 0) - (a.rata_rata || 0);
    });

    // Isi peringkat otomatis hanya bagi yang peringkatnya masih 0
    pastResults.forEach((rec, idx) => {
      if (!rec.peringkat || rec.peringkat <= 0) rec.peringkat = idx + 1;
      if (!rec.total_santri_kelas || rec.total_santri_kelas <= 0) rec.total_santri_kelas = pastResults.length;
    });

    return pastResults;
  }

  // MODE SEMESTER BERJALAN / MENDATANG:
  // 1. Ambil SELURUH santri aktif pada kelas bersangkutan (kelas, label/asrama, bayar tag, split, gender)
  const santriList = await fetchActiveStudentsByClass(kelas);

  // 2. Ambil juga data remote raport SCOPED untuk santri kelas bersangkutan (skalabel untuk ribuan raport lintas tahun)
  const santriIds = santriList.map(s => s.id).filter(Boolean);
  try {
    const CHUNK_SIZE = 150;
    for (let i = 0; i < santriIds.length; i += CHUNK_SIZE) {
      const chunk = santriIds.slice(i, i + CHUNK_SIZE);
      const { data: remoteRaports, error: remoteErr } = await supabase
        .from('raport_semester')
        .select('*')
        .eq('tahun_ajaran', tahunAjaran)
        .eq('semester', semester)
        .in('santri_id', chunk);

      if (!remoteErr && remoteRaports) {
        remoteRaports.forEach((r: Partial<RaportSemesterRecord>) => {
          const hydrated = hydrateRaportRecord(r);
          remoteMap[hydrated.id] = hydrated;
        });
      }
    }
  } catch (e) {
    console.warn('Gagal memuat raport remote dari supabase:', e);
  }

  const jadwalSubjects = getDistinctSubjectsByClass(kelas, tahunAjaran, semester);
  const localNilaiMap = getLocalNilaiRecords();
  const results: RaportSemesterRecord[] = [];

  // Batch prefetch KBM & Takziran untuk seluruh santri dalam 1 kelas (hilangkan N+1 query!)
  const batchSantriIds = santriList.map(s => s.id).filter(Boolean);
  const kbmBySantri = new Map<string, Map<string, { tgl?: string; status?: string }>>();
  const pondokLogsBySantri = new Map<string, any[]>();

  try {
    const rawKbm = localStorage.getItem('santriva_kbm_absensi_data');
    const allLocalKbm: Record<string, { id?: string; tgl?: string; santri_id?: string; status?: string }> = rawKbm
      ? JSON.parse(rawKbm)
      : {};
    Object.entries(allLocalKbm).forEach(([k, r]) => {
      if (!r.santri_id) return;
      const recDate = r.tgl || k.split('_')[0];
      if (recDate && !isDateWithinSemesterPeriod(recDate, tahunAjaran, semester)) return;
      if (!kbmBySantri.has(r.santri_id)) kbmBySantri.set(r.santri_id, new Map());
      kbmBySantri.get(r.santri_id)!.set(r.id || k, { tgl: recDate, status: r.status });
    });
  } catch {
    // abaikan error parse localStorage
  }

  if (batchSantriIds.length > 0) {
    const [remoteKbmRes, remoteLogsRes] = await Promise.all([
      (async () => {
        try {
          const allRows: any[] = [];
          const pageSize = 1000;
          for (let from = 0; ; from += pageSize) {
            let q = supabase.from('kbm_absensi').select('id, santri_id, tgl, status').in('santri_id', batchSantriIds);
            if (periodCfg.periode_mulai) q = q.gte('tgl', periodCfg.periode_mulai);
            if (periodCfg.periode_selesai) q = q.lte('tgl', periodCfg.periode_selesai);
            const { data, error } = await q.range(from, from + pageSize - 1);
            if (error || !data || data.length === 0) break;
            allRows.push(...data);
            if (data.length < pageSize) break;
          }
          return { data: allRows, error: null };
        } catch {
          return { data: null, error: null };
        }
      })(),
      (async () => {
        try {
          let q = supabase
            .from('log_pelanggaran')
            .select('santri_id, tgl_melanggar, created_at, status_tazir, master_jenis(nama)')
            .in('santri_id', batchSantriIds);
          if (periodCfg.periode_mulai) q = q.gte('tgl_melanggar', periodCfg.periode_mulai);
          if (periodCfg.periode_selesai) q = q.lte('tgl_melanggar', periodCfg.periode_selesai);
          return await q;
        } catch {
          return { data: null, error: null };
        }
      })()
    ]);

    if (!remoteKbmRes.error && remoteKbmRes.data) {
      remoteKbmRes.data.forEach((r: any) => {
        if (!r.santri_id) return;
        if (!kbmBySantri.has(r.santri_id)) kbmBySantri.set(r.santri_id, new Map());
        kbmBySantri.get(r.santri_id)!.set(r.id, { tgl: r.tgl, status: r.status });
      });
    }

    if (!remoteLogsRes.error && remoteLogsRes.data) {
      remoteLogsRes.data.forEach((l: any) => {
        const tgl = l.tgl_melanggar || l.created_at;
        if (tgl && !isDateWithinSemesterPeriod(tgl, tahunAjaran, semester)) return;
        if (!pondokLogsBySantri.has(l.santri_id)) pondokLogsBySantri.set(l.santri_id, []);
        pondokLogsBySantri.get(l.santri_id)!.push(l);
      });
    }
  }

  const computeKbmSummary = (sid: string): KehadiranKbmSummary => {
    const mergedById = kbmBySantri.get(sid);
    let hadir = 0, sakit = 0, izin = 0, alpha = 0;
    mergedById?.forEach((rec) => {
      if (rec.status === 'H' || rec.status === 'T') hadir++;
      else if (rec.status === 'S') sakit++;
      else if (rec.status === 'I') izin++;
      else if (rec.status === 'A') alpha++;
    });
    const totalWajib = hadir + sakit + izin + alpha;
    const persentase = totalWajib > 0 ? Math.round((hadir / totalWajib) * 100) : 100;
    const status_evaluasi: KehadiranKbmSummary['status_evaluasi'] =
      persentase >= 90 ? 'Sangat Baik' :
      persentase >= 80 ? 'Baik' :
      persentase >= 70 ? 'Cukup' :
      persentase >= 60 ? 'Perhatian' : 'Kritis';
    return { total_jam_wajib: totalWajib, hadir, sakit, izin, alpha, persentase, status_evaluasi };
  };

  const computePondokSummary = (sid: string): KedisiplinanPondokSummary => {
    const logs = pondokLogsBySantri.get(sid) || [];
    if (logs.length === 0) {
      return {
        total_pelanggaran: 0,
        selesai_tazir: 0,
        belum_tazir: 0,
        predikat_disiplin_ar: 'ممتاز',
        predikat_disiplin_id: 'Istimewa & Disiplin Teladan',
        catatan_takziran: 'Santri sangat istiqamah, tidak ada catatan pelanggaran tata tertib pesantren pada periode ini.'
      };
    }
    const total = logs.length;
    const selesai = logs.filter(l => l.status_tazir === 'Sudah').length;
    const belum = total - selesai;
    const counts: Record<string, number> = {};
    logs.forEach(l => {
      const name = l.master_jenis?.nama || 'Ketertiban';
      counts[name] = (counts[name] || 0) + 1;
    });
    const topCat = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const kategori_terbanyak = topCat ? `${topCat[0]} (${topCat[1]}x)` : undefined;
    let predikat_disiplin_ar: KedisiplinanPondokSummary['predikat_disiplin_ar'];
    let predikat_disiplin_id: string;
    if (total <= 2 && belum === 0) {
      predikat_disiplin_ar = 'جيد جداً';
      predikat_disiplin_id = 'Sangat Baik (Seluruh Takzir Tuntas)';
    } else if (total <= 5) {
      predikat_disiplin_ar = 'جيد';
      predikat_disiplin_id = 'Baik (Perlu Peningkatan Konsistensi)';
    } else if (total <= 8) {
      predikat_disiplin_ar = 'مقبول';
      predikat_disiplin_id = 'Cukup (Perlu Pembinaan)';
    } else {
      predikat_disiplin_ar = 'ضعيف';
      predikat_disiplin_id = 'Perhatian Khusus';
    }
    const catatan_takziran = belum > 0
      ? `Terdapat ${total} catatan kegiatan/pelanggaran, ${belum} di antaranya masih dalam proses penuntasan takzir pembinaan.`
      : `Tercatat ${total} catatan kegiatan, seluruhnya telah dituntaskan dengan penuh tanggung jawab.`;
    return {
      total_pelanggaran: total,
      selesai_tazir: selesai,
      belum_tazir: belum,
      predikat_disiplin_ar,
      predikat_disiplin_id,
      kategori_terbanyak,
      catatan_takziran
    };
  };

  for (const s of santriList) {
    const recordId = `raport_${s.id}_${tahunAjaran.replace('/', '_')}_${semester}`;
    const remoteRec = remoteMap[recordId];
    const localRec = localMap[recordId];

    // Pilih yang paling baru berdasarkan updated_at, namun tetap pertahankan nama_arab & keputusan_kenaikan lokal jika remote belum punya kolomnya
    let rec: RaportSemesterRecord | undefined;
    if (remoteRec && localRec) {
      const rTime = new Date(remoteRec.updated_at || 0).getTime();
      const lTime = new Date(localRec.updated_at || 0).getTime();
      rec = lTime >= rTime ? { ...remoteRec, ...localRec } : { ...localRec, ...remoteRec };
      if (!rec.nama_arab && localRec.nama_arab) {
        rec.nama_arab = localRec.nama_arab;
        rec.nama_arab_verified = localRec.nama_arab_verified;
      }
      if (!rec.keputusan_kenaikan && localRec.keputusan_kenaikan) {
        rec.keputusan_kenaikan = localRec.keputusan_kenaikan;
      }
    } else {
      rec = remoteRec || localRec;
    }

    if (!rec) {
      // Buat baru dengan kelas target resmi & nama Wali Kelas yang sudah ditetapkan
      rec = await createRaportRecordForSantri({ ...s, kelas }, tahunAjaran, semester, assignedWaliKelas || undefined);
    } else {
      rec = hydrateRaportRecord(rec);
      const isManualOrOcr = Boolean(
        rec.preserve_manual_summary ||
          rec.is_historical ||
          rec.input_source === 'ocr' ||
          rec.input_source === 'manual'
      );

      const isHistoricalOcr = Boolean(rec.is_historical || rec.input_source === 'ocr');

      // Pastikan kelas, nama, penanggalan raport admin, Wali Kelas yang ditetapkan, dan nama Arab selalu mutakhir
      // (pertahankan tanggal raport khusus hanya untuk arsip lampau / hasil scan OCR buku lama)
      rec = {
        ...rec,
        kelas,
        nama_lengkap: formatSantriName(s.nama_lengkap),
        nis: s.nis || rec.nis || null,
        nisn: s.nisn || rec.nisn || null,
        asrama: s.asrama || rec.asrama || null,
        kode_unik: s.kode_unik || rec.kode_unik || null,
        semester_ar: buildSemesterAr(semester),
        wali_kelas_nama: resolveEffectiveWaliKelasName(
          rec.wali_kelas_nama,
          assignedWaliKelas,
          LEGACY_DEFAULT_WALI_KELAS
        ),
        wali_kelas_nip: '',
        tanggal_raport_masehi: isHistoricalOcr && rec.tanggal_raport_masehi ? rec.tanggal_raport_masehi : periodCfg.tanggal_raport_masehi,
        tanggal_raport_hijri: isHistoricalOcr && rec.tanggal_raport_hijri ? rec.tanggal_raport_hijri : periodCfg.tanggal_raport_hijri
      };

      const arabicEntry = getSantriArabicName(s.id, rec.nama_lengkap);
      if (s.nama_arab && s.nama_arab.trim() && !rec.nama_arab_verified) {
        rec.nama_arab = s.nama_arab.trim();
        rec.nama_arab_verified = true;
      } else if (!rec.nama_arab) {
        rec.nama_arab = arabicEntry.nama_arab;
        rec.nama_arab_verified = arabicEntry.verified;
      }

      // Perbarui summary KBM & Takziran dari hasil batch prefetch (tanpa menimpa input manual/OCR)
      const liveKbm = computeKbmSummary(s.id);
      const livePondok = computePondokSummary(s.id);
      if (!isManualOrOcr || (rec.kbm_summary?.total_jam_wajib === 0 && liveKbm.total_jam_wajib > 0)) {
        rec.kbm_summary = liveKbm;
      }
      if (!isManualOrOcr || (rec.pondok_summary?.total_pelanggaran === 0 && livePondok.total_pelanggaran > 0 && !rec.pondok_summary?.catatan_takziran)) {
        rec.pondok_summary = livePondok;
      }

      // Untuk raport yang diinput lewat OCR atau Manual, JANGAN hapus mapel kustom/hasil scan
      if (!isManualOrOcr && jadwalSubjects.length > 0) {
        const scheduleMapelNames = new Set(jadwalSubjects.map(j => j.nama_mapel.toLowerCase()));
        
        const filteredItems = (rec.nilai_items || [])
          .filter(item => scheduleMapelNames.has((item.nama_id || '').toLowerCase()))
          .map(item => ({
            ...item,
            nama_ar: getArabicSubjectName(item.nama_id, item.nama_ar)
          }));

        jadwalSubjects.forEach(j => {
          const mapelId = `mapel_${j.kode_guru.toLowerCase()}_${j.nama_mapel.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
          const rawKey = `${s.id}_${mapelId}_${tahunAjaran.replace('/', '_')}_${semester}`;
          const guruNilai = localNilaiMap[rawKey]?.nilai_raport ?? localNilaiMap[`nilai_${rawKey}`]?.nilai_raport;

          const existingIdx = filteredItems.findIndex(i => (i.nama_id || '').toLowerCase() === j.nama_mapel.toLowerCase());
          if (existingIdx === -1) {
            const nilaiAngka = typeof guruNilai === 'number' && !isNaN(guruNilai) ? guruNilai : 75;
            const pred = getPredikatRaport(nilaiAngka);
            filteredItems.push({
              mapel_id: mapelId,
              nama_ar: getArabicSubjectName(j.nama_mapel, j.nama_ar),
              nama_id: j.nama_mapel,
              nilai_angka: nilaiAngka,
              nilai_huruf_ar: scoreToArabicWords(nilaiAngka),
              predikat_ar: pred.ar as any,
              predikat_id: pred.id as any,
              catatan_ar: ''
            });
          } else if (typeof guruNilai === 'number' && !isNaN(guruNilai)) {
            const pred = getPredikatRaport(guruNilai);
            filteredItems[existingIdx] = {
              ...filteredItems[existingIdx],
              nilai_angka: guruNilai,
              nilai_huruf_ar: scoreToArabicWords(guruNilai),
              predikat_ar: pred.ar as any,
              predikat_id: pred.id as any
            };
          }
        });

        rec.nilai_items = filteredItems;
        rec.total_nilai = filteredItems.reduce((acc, curr) => acc + curr.nilai_angka, 0);
        rec.rata_rata = roundRataRata(rec.total_nilai / (filteredItems.length || 1));
      } else {
        rec.nilai_items = (rec.nilai_items || []).map(item => ({
          ...item,
          nama_ar: getArabicSubjectName(item.nama_id, item.nama_ar)
        }));
        rec.total_nilai = rec.nilai_items.reduce((acc, curr) => acc + curr.nilai_angka, 0);
        rec.rata_rata = rec.nilai_items.length > 0 ? roundRataRata(rec.total_nilai / rec.nilai_items.length) : 0;
      }
    }
    results.push(rec);
  }

  // Sertakan juga raport tersimpan untuk kelas & periode ini yang santrinya mungkin sudah berpindah kelas / tidak ada di santriList aktif
  const seenSantriIds = new Set(results.map(r => r.santri_id));
  Object.values(remoteMap).forEach(r => {
    if (r.kelas === kelas && !seenSantriIds.has(r.santri_id)) {
      results.push(hydrateRaportRecord(r));
      seenSantriIds.add(r.santri_id);
    }
  });
  Object.values(localMap).forEach(r => {
    if (r.tahun_ajaran === tahunAjaran && r.semester === semester && r.kelas === kelas && !seenSantriIds.has(r.santri_id)) {
      results.push(hydrateRaportRecord(r));
      seenSantriIds.add(r.santri_id);
    }
  });

  // 4. Hitung peringkat otomatis dengan MENGHORMATI peringkat manual yang diedit Wali Kelas/Admin
  const claimedManualRanks = new Set<number>();
  results.forEach(rec => {
    if (rec.manual_peringkat && rec.peringkat > 0) {
      claimedManualRanks.add(rec.peringkat);
    }
  });

  // Urutkan sementara berdasarkan rata-rata untuk memberi peringkat otomatis pada santri non-manual
  const autoRanked = results
    .filter(rec => !(rec.manual_peringkat && rec.peringkat > 0))
    .sort((a, b) => (b.rata_rata || 0) - (a.rata_rata || 0));

  let nextAutoRank = 1;
  autoRanked.forEach(rec => {
    while (claimedManualRanks.has(nextAutoRank)) {
      nextAutoRank++;
    }
    rec.peringkat = nextAutoRank;
    nextAutoRank++;
  });

  // Tetapkan total santri kelas (pertahankan total manual jika lebih besar dari jumlah baris saat ini)
  results.forEach(rec => {
    const keepCustomTotal = Boolean(rec.preserve_manual_summary && rec.total_santri_kelas > results.length);
    if (!keepCustomTotal) {
      rec.total_santri_kelas = results.length;
    }
    saveLocalRaportRecord(rec);
  });

  // Urutkan tampilan akhir berdasarkan peringkat naik (1, 2, 3...), lalu rata-rata turun
  results.sort((a, b) => {
    const rA = a.peringkat > 0 ? a.peringkat : 9999;
    const rB = b.peringkat > 0 ? b.peringkat : 9999;
    if (rA !== rB) return rA - rB;
    return (b.rata_rata || 0) - (a.rata_rata || 0);
  });

  return results;
}

// ==========================================
// 7. SIMPAN PERUBAHAN RAPORT (NILAI / REVIEW WALI KELAS)
// ==========================================
export async function updateRaportRecord(record: RaportSemesterRecord): Promise<void> {
  // Normalisasi dan hitung ulang total & rata-rata
  const normalized = hydrateRaportRecord(record);
  const total = normalized.nilai_items.reduce((acc, curr) => acc + (Number(curr.nilai_angka) || 0), 0);
  const rata = normalized.nilai_items.length > 0 ? roundRataRata(total / normalized.nilai_items.length) : 0;

  normalized.nama_lengkap = formatSantriName(normalized.nama_lengkap);
  normalized.total_nilai = total;
  normalized.rata_rata = rata;
  normalized.updated_at = new Date().toISOString();
  normalized.ai_review = {
    ...normalized.ai_review,
    input_source: normalized.input_source || normalized.ai_review?.input_source || 'sistem',
    is_historical: Boolean(normalized.is_historical ?? isPastAcademicPeriod(normalized.tahun_ajaran, normalized.semester)),
    preserve_manual_summary: Boolean(normalized.preserve_manual_summary),
    manual_peringkat: Boolean(normalized.manual_peringkat ?? normalized.ai_review?.manual_peringkat ?? false),
    ...(normalized.ocr_model_used ? { ocr_model_used: normalized.ocr_model_used } : {})
  };

  if (normalized.nama_arab) {
    saveSantriArabicName(normalized.santri_id, normalized.nama_arab, Boolean(normalized.nama_arab_verified), 'manual');
    // Sinkronkan juga ke kolom santri.nama_arab di Buku Induk bila tersedia
    try {
      await supabase.from('santri').update({ nama_arab: normalized.nama_arab.trim() }).eq('id', normalized.santri_id);
    } catch {
      // abaikan jika kolom belum dimigrasi
    }
  }

  saveLocalRaportRecord(normalized);
  await upsertRaportSafeToSupabase(normalized);
}

// ==========================================
// 8. RIWAYAT MULTI-RAPORT SANTRI LINTAS TAHUN & SEMESTER (SKALABILITAS)
// ==========================================
export async function fetchSantriRaportHistory(santriId: string): Promise<RaportSemesterRecord[]> {
  const byId = new Map<string, RaportSemesterRecord>();

  // 1. Ambil dari seluruh cache lokal yang masih tersimpan
  const localAll = getLocalRaportRecords();
  Object.values(localAll).forEach(rec => {
    if (rec.santri_id === santriId) {
      byId.set(rec.id, rec);
    }
  });

  // 2. Ambil seluruh arsip permanen santri ini dari Supabase (terindeks oleh santri_id, tahun_ajaran DESC, semester)
  try {
    const { data: remoteRows, error } = await supabase
      .from('raport_semester')
      .select('*')
      .eq('santri_id', santriId)
      .order('tahun_ajaran', { ascending: false });

    if (!error && remoteRows) {
      (remoteRows as Partial<RaportSemesterRecord>[]).forEach(rawRemote => {
        const remote = hydrateRaportRecord(rawRemote);
        const local = byId.get(remote.id);
        if (!local) {
          byId.set(remote.id, remote);
        } else {
          const rTime = new Date(remote.updated_at || 0).getTime();
          const lTime = new Date(local.updated_at || 0).getTime();
          byId.set(remote.id, lTime >= rTime ? hydrateRaportRecord({ ...remote, ...local }) : hydrateRaportRecord({ ...local, ...remote }));
        }
      });
    }
  } catch (err) {
    console.warn('Gagal memuat riwayat raport santri dari Supabase:', err);
  }

  // 3. Lengkapi kode_unik dari tabel santri bila ada raport lama yang belum menyimpannya
  let santriKodeUnik: string | null = null;
  try {
    const { data: sRow } = await supabase
      .from('santri')
      .select('kode_unik')
      .eq('id', santriId)
      .maybeSingle();
    if (sRow?.kode_unik) santriKodeUnik = sRow.kode_unik;
  } catch {
    // abaikan
  }

  const list = Array.from(byId.values()).map(rec =>
    hydrateRaportRecord({
      ...rec,
      kode_unik: rec.kode_unik || santriKodeUnik || null
    })
  );

  // Urutkan terbaru lebih dulu: Tahun Ajaran DESC, lalu Genap sebelum Ganjil
  list.sort((a, b) => {
    const cmpYear = (b.tahun_ajaran || '').localeCompare(a.tahun_ajaran || '');
    if (cmpYear !== 0) return cmpYear;
    if (a.semester === b.semester) return 0;
    return a.semester === 'Genap' ? -1 : 1;
  });

  return list;
}

/**
 * Menghasilkan daftar pilihan Tahun Ajaran secara dinamis dari standar sistem + arsip di DB/lokal
 * (termasuk tahun-tahun lampau agar siap untuk input & penelusuran arsip raport).
 */
export async function getAvailableTahunAjaranOptions(): Promise<string[]> {
  const yearSet = new Set<string>();

  // Sediakan rentang luas: 7 tahun ke belakang s/d 2 tahun ke depan berdasarkan kalender sistem
  const nowYear = new Date().getFullYear();
  for (let y = nowYear - 7; y <= nowYear + 2; y++) {
    yearSet.add(`${y}/${y + 1}`);
  }

  // Tambah dari cache lokal
  const localAll = getLocalRaportRecords();
  Object.values(localAll).forEach(r => {
    if (r.tahun_ajaran) yearSet.add(r.tahun_ajaran);
  });

  // Tambah dari arsip Supabase (ringan: hanya ambil kolom tahun_ajaran)
  try {
    const { data } = await supabase
      .from('raport_semester')
      .select('tahun_ajaran')
      .limit(500);
    if (data) {
      data.forEach((row: { tahun_ajaran?: string }) => {
        if (row.tahun_ajaran) yearSet.add(row.tahun_ajaran);
      });
    }
  } catch {
    // abaikan
  }

  return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
}
