import { supabase } from '../lib/supabase';
import { formatSantriName } from '../utils/nameFormat';
import { getPredikatRaport, scoreToArabicWords, DEFAULT_MAPEL_RAPORT } from '../data/initialRaportData';
import { fetchActiveStudentsByClass } from './classStudentsService';
import { getActiveKkm } from './academicSettingsService';
import {
  fetchMasterGuru,
  fetchMasterMapel
} from './jadwalPelajaranService';
import {
  syncTeacherUserLinksFromSupabase,
  getTeacherLinkForUser
} from './teacherAccountSyncService';
import {
  getLocalRaportRecords,
  createRaportRecordForSantri,
  updateRaportRecord
} from './raportService';
import type { Santri } from '../types';
import type { MasterGuru } from '../types/jadwal';
import type {
  NilaiSiswaItem,
  BobotNilaiConfig,
  TeacherMapelAssignment,
  NilaiUploadResult,
  NilaiUploadPreviewRow
} from '../types/nilai';
import {
  ALL_SANTRIVA_CLASSES,
  mapJadwalClassToSantrivaClasses,
  getEquivalentClassFilters
} from '../utils/classMapping';
export { ALL_SANTRIVA_CLASSES, mapJadwalClassToSantrivaClasses, getEquivalentClassFilters };
import type { RaportSemesterRecord, NilaiMapelItem } from '../types/raport';

const STORAGE_KEYS = {
  NILAI: 'santriva_nilai_pelajaran_records',
  BOBOT: 'santriva_nilai_bobot_config'
};

export const DEFAULT_BOBOT_NILAI: BobotNilaiConfig = {
  persen_uh: 30,
  persen_uas: 50,
  persen_kehadiran: 20,
  persen_tugas: 0,
  aktif_uh: true,
  aktif_uas: true,
  aktif_kehadiran: true,
  aktif_tugas: false
};

// ==========================================
// 1. LOCAL STORAGE HELPERS
// ==========================================
export function getLocalNilaiRecords(): Record<string, NilaiSiswaItem> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.NILAI);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.warn('Gagal membaca local nilai records:', e);
    return {};
  }
}

export function saveLocalNilaiRecords(records: Record<string, NilaiSiswaItem>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.NILAI, JSON.stringify(records));
  } catch (e) {
    console.warn('Gagal menyimpan local nilai records:', e);
  }
}

export function getLocalBobotNilai(mapelId?: string): BobotNilaiConfig {
  try {
    if (mapelId) {
      const mapelRaw = localStorage.getItem(`${STORAGE_KEYS.BOBOT}_${mapelId}`);
      if (mapelRaw) return JSON.parse(mapelRaw);
    }
    const raw = localStorage.getItem(STORAGE_KEYS.BOBOT);
    return raw ? JSON.parse(raw) : DEFAULT_BOBOT_NILAI;
  } catch {
    return DEFAULT_BOBOT_NILAI;
  }
}

export function saveLocalBobotNilai(config: BobotNilaiConfig, mapelId?: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.BOBOT, JSON.stringify(config));
    if (mapelId) {
      localStorage.setItem(`${STORAGE_KEYS.BOBOT}_${mapelId}`, JSON.stringify(config));
    }
  } catch (e) {
    console.warn('Gagal menyimpan bobot nilai:', e);
  }
}

// ==========================================
// 2. DETEKSI IDENTITAS GURU & MAPEL YANG DIAJAR
// ==========================================
function normalizeName(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/(kh\.|ustadz|ustadzah|kyai|bapak|agus|apt\.|alhafidz|alhafidzah|s\.pd|s\.s|s\.kom\.i|s\.e|s\.si|s\.th\.i|s\.ag|s\.m|m\.pd|lc|m\.pharm|sci|s\.psi)/gi, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mencari profil Guru dari pengguna yang sedang login
 */
export async function getTeacherProfileFromUser(userProfile: any): Promise<{
  teacher: MasterGuru | null;
  isAdmin: boolean;
  allTeachers: MasterGuru[];
}> {
  const [teachers, linksMap] = await Promise.all([
    fetchMasterGuru(),
    syncTeacherUserLinksFromSupabase()
  ]);
  if (!userProfile) {
    return { teacher: null, isAdmin: true, allTeachers: teachers };
  }

  const roleName = (userProfile.master_role?.nama_role || userProfile.usulan_role || '').toLowerCase();
  const isAdmin = roleName.includes('admin') || roleName.includes('super admin');

  // 1. Prioritaskan tautan eksplisit User <-> Guru di Jadwal
  const explicitLink = getTeacherLinkForUser(userProfile, linksMap);
  if (explicitLink) {
    const linkedTeacher = teachers.find(
      t => t.kode.toUpperCase() === explicitLink.kode_guru.toUpperCase()
    );
    if (linkedTeacher) {
      return {
        teacher: linkedTeacher,
        isAdmin,
        allTeachers: teachers
      };
    }
  }

  const userPhone = String(userProfile.phone || '').replace(/[^0-9]/g, '');
  const userNameNorm = normalizeName(userProfile.nama_lengkap || '');

  // Coba cari kecocokan guru berdasarkan No HP atau Nama
  const matchedTeacher = teachers.find(t => {
    if (userPhone && t.kontak_wa) {
      const teacherPhone = String(t.kontak_wa).replace(/[^0-9]/g, '');
      if (userPhone.endsWith(teacherPhone.slice(-8)) || teacherPhone.endsWith(userPhone.slice(-8))) {
        return true;
      }
    }
    const tNorm = normalizeName(t.nama_guru);
    if (userNameNorm && tNorm && (userNameNorm.includes(tNorm) || tNorm.includes(userNameNorm))) {
      return true;
    }
    return false;
  }) || null;

  return {
    teacher: matchedTeacher,
    isAdmin,
    allTeachers: teachers
  };
}

/**
 * Mendapatkan daftar mapel dan kelas yang diajar oleh guru tertentu
 */
export async function getTeacherAssignments(
  selectedTeacherKode?: string,
  isAdmin = false
): Promise<TeacherMapelAssignment[]> {
  const [teachers, mapels] = await Promise.all([
    fetchMasterGuru(),
    fetchMasterMapel()
  ]);

  // Muat jadwal slots untuk mengetahui kelas apa saja yang diajar guru ini
  let rawSlots: any[] = [];
  try {
    const raw = localStorage.getItem('santriva_jadwal_slots');
    if (raw) rawSlots = JSON.parse(raw);
  } catch { /* ignore */ }

  const standardClasses = [...ALL_SANTRIVA_CLASSES];
  const assignments: TeacherMapelAssignment[] = [];

  const targetTeachers = selectedTeacherKode
    ? teachers.filter(t => t.kode === selectedTeacherKode)
    : teachers;

  targetTeachers.forEach(teacher => {
    const teacherMapels = mapels.filter(m => m.kode_guru === teacher.kode);
    
    if (teacherMapels.length === 0) {
      // Jika guru belum punya mapel terdaftar di master mapel, tambahkan mapel default
      assignments.push({
        kode_guru: teacher.kode,
        nama_guru: teacher.nama_guru,
        nama_mapel: 'Pelajaran Umum / Halaqoh',
        mapel_id: `mapel_${teacher.kode.toLowerCase()}_1`,
        kelas_list: standardClasses
      });
    } else {
      teacherMapels.forEach(m => {
        // Cari kelas yang dijadwalkan untuk mapel guru ini
        const rawClassesForThis = rawSlots
          .filter(s => s.kode_guru === teacher.kode && (s.index_mapel === m.index_mapel || s.nama_mapel === m.nama_mapel))
          .map(s => s.kelas);

        // Petakan kelas jadwal (VII, VIII, IX A) ke kelas baku Santriva (Kelas 7 PUTRA, 7 PUTRI, 9 PUTRA)
        const expandedClasses: string[] = [];
        rawClassesForThis.forEach(rc => {
          expandedClasses.push(...mapJadwalClassToSantrivaClasses(rc));
        });

        const uniqueClasses = Array.from(new Set(expandedClasses));
        const finalClasses = uniqueClasses.length > 0 ? uniqueClasses : standardClasses;

        assignments.push({
          kode_guru: teacher.kode,
          nama_guru: teacher.nama_guru,
          nama_mapel: m.nama_mapel,
          mapel_id: m.id || `mapel_${teacher.kode.toLowerCase()}_${m.index_mapel}`,
          kelas_list: finalClasses
        });
      });
    }
  });

  // Jika admin dan belum ada data spesifik, sediakan juga mapel standar raport
  if (isAdmin && assignments.length === 0) {
    DEFAULT_MAPEL_RAPORT.forEach(d => {
      assignments.push({
        kode_guru: 'ADMIN',
        nama_guru: 'Dewan Asatidz',
        nama_mapel: d.nama_id,
        mapel_id: d.id,
        kelas_list: standardClasses
      });
    });
  }

  return assignments;
}

// ==========================================
// 3. KALKULASI NILAI & PREDIKAT
// ==========================================
export function calculateRataUH(uh1: number | null, uh2: number | null, uh3: number | null): number {
  const scores = [uh1, uh2, uh3].filter((n): n is number => n !== null && !isNaN(n));
  if (scores.length === 0) return 0;
  const sum = scores.reduce((acc, curr) => acc + curr, 0);
  return Number((sum / scores.length).toFixed(1));
}

export function calculateNilaiRaport(
  rataUh: number,
  uas: number | null,
  kehadiran: number | null = 100,
  bobot = DEFAULT_BOBOT_NILAI,
  tugas: number | null = null
): number {
  const pUh = bobot.aktif_uh !== false ? (bobot.persen_uh ?? 30) : 0;
  const pUas = bobot.aktif_uas !== false ? (bobot.persen_uas ?? 50) : 0;
  const pKehadiran = bobot.aktif_kehadiran !== false ? (bobot.persen_kehadiran ?? 20) : 0;
  const pTugas = bobot.aktif_tugas ? (bobot.persen_tugas ?? 0) : 0;

  const totalBobot = pUh + pUas + pKehadiran + pTugas;
  if (totalBobot === 0) return rataUh || 0;

  const uasVal = uas !== null && !isNaN(uas) ? uas : rataUh;
  const kehadiranVal = kehadiran !== null && !isNaN(kehadiran) ? kehadiran : 100;
  const tugasVal = tugas !== null && !isNaN(tugas) ? tugas : rataUh;

  const score = (
    (rataUh * pUh) +
    (uasVal * pUas) +
    (kehadiranVal * pKehadiran) +
    (tugasVal * pTugas)
  ) / totalBobot;

  return Math.round(score);
}

// Memory cache untuk santri per kelas (menghindari fetch berulang saat buka tab)
const classSantriCache = new Map<string, Santri[]>();

// ==========================================
// 4. FETCH NILAI SEKELAS (DENGAN CACHING CEPAT)
// ==========================================
export async function fetchClassGrades({
  kelas,
  mapelId,
  namaMapel,
  tahunAjaran = '2026/2027',
  semester = 'Ganjil',
  kodeGuru = '',
  namaGuru = '',
  forceRefresh = false
}: {
  kelas: string;
  mapelId: string;
  namaMapel: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  kodeGuru?: string;
  namaGuru?: string;
  forceRefresh?: boolean;
}): Promise<NilaiSiswaItem[]> {
  const cacheKey = `santriva_cached_santri_${kelas}`;

  // 1. Ambil daftar santri aktif di kelas (cek memory cache & session cache terlebih dahulu)
  let santriList: Santri[] = [];

  if (!forceRefresh) {
    if (classSantriCache.has(kelas) && classSantriCache.get(kelas)!.length > 0) {
      santriList = classSantriCache.get(kelas)!;
    } else {
      try {
        const stored = sessionStorage.getItem(cacheKey);
        if (stored) {
          santriList = JSON.parse(stored);
          classSantriCache.set(kelas, santriList);
        }
      } catch { /* ignore */ }
    }
  }

  // Jika belum ada di cache atau di-forceRefresh, ambil dari Supabase (termasuk anggota via tag/split)
  if (santriList.length === 0) {
    try {
      const activeStudents = await fetchActiveStudentsByClass(kelas);
      if (activeStudents.length > 0) {
        santriList = activeStudents;
        classSantriCache.set(kelas, santriList);
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(santriList));
        } catch { /* ignore */ }
      }
    } catch (err) {
      console.warn('Gagal memuat santri untuk input nilai:', err);
    }
  }

  // 2. Ambil rekap absensi KBM semester santri (lokal + remote) untuk kalkulasi persentase kehadiran
  const kbmDataRaw = localStorage.getItem('santriva_kbm_absensi_data');
  const allKbmRecords: Record<string, { santri_id?: string; status?: string }> = kbmDataRaw ? JSON.parse(kbmDataRaw) : {};
  const kbmBySantri: Record<string, { hadir: number; total: number }> = {};

  Object.values(allKbmRecords).forEach(r => {
    if (!r.santri_id) return;
    if (!kbmBySantri[r.santri_id]) kbmBySantri[r.santri_id] = { hadir: 0, total: 0 };
    kbmBySantri[r.santri_id].total++;
    if (r.status === 'H' || r.status === 'T') kbmBySantri[r.santri_id].hadir++;
  });

  // 3. Ambil nilai yang sudah tersimpan di Supabase nilai_pelajaran + lokal + raport
  const localNilai = getLocalNilaiRecords();
  const localRaports = getLocalRaportRecords();
  const bobotAktif = getLocalBobotNilai(mapelId);
  const activeKkm = getActiveKkm(namaMapel, tahunAjaran, semester);

  const remoteNilaiBySantri = new Map<string, NilaiSiswaItem>();
  const santriIds = santriList.map(s => s.id);
  if (santriIds.length > 0) {
    try {
      const { data: remoteRows, error: remoteErr } = await supabase
        .from('nilai_pelajaran')
        .select('*')
        .eq('tahun_ajaran', tahunAjaran)
        .eq('semester', semester)
        .in('santri_id', santriIds);
      if (!remoteErr && remoteRows) {
        remoteRows.forEach((row: any) => {
          const sameMapel =
            row.mapel_id === mapelId ||
            (row.nama_mapel && String(row.nama_mapel).toLowerCase().trim() === namaMapel.toLowerCase().trim());
          if (sameMapel && row.santri_id) {
            remoteNilaiBySantri.set(row.santri_id, row as NilaiSiswaItem);
          }
        });
      }
    } catch (err) {
      console.warn('Gagal mengambil nilai_pelajaran dari Supabase:', err);
    }
  }

  const results: NilaiSiswaItem[] = [];

  for (const s of santriList) {
    const recordId = `${s.id}_${mapelId}_${tahunAjaran.replace('/', '_')}_${semester}`;
    const legacyKey = `nilai_${recordId}`;
    const localRec = localNilai[recordId] || localNilai[legacyKey];
    const remoteRec = remoteNilaiBySantri.get(s.id);
    let existing: NilaiSiswaItem | undefined = remoteRec || localRec;
    if (remoteRec && localRec) {
      const rTime = new Date(remoteRec.updated_at || 0).getTime();
      const lTime = new Date(localRec.updated_at || 0).getTime();
      existing = lTime > rTime ? { ...remoteRec, ...localRec } : { ...localRec, ...remoteRec };
    }

    // Hitung persentase kehadiran dari absensi KBM semester
    let studentKehadiran = 100;
    if (kbmBySantri[s.id] && kbmBySantri[s.id].total > 0) {
      studentKehadiran = Math.round((kbmBySantri[s.id].hadir / kbmBySantri[s.id].total) * 100);
    }

    if (existing) {
      const score = Number(existing.nilai_raport ?? 0);
      const pred = getPredikatRaport(score, activeKkm);
      results.push({
        ...existing,
        id: recordId,
        nama_santri: formatSantriName(s.nama_lengkap),
        nis: s.nis || existing.nis,
        kelas: s.kelas || kelas,
        kehadiran: existing.kehadiran !== undefined && existing.kehadiran !== null ? Number(existing.kehadiran) : studentKehadiran,
        nilai_raport: score,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: existing.nilai_huruf_ar || scoreToArabicWords(score)
      });
      continue;
    }

    // Jika belum ada di Supabase/localNilai, cek apakah sudah pernah ada di raport_semester
    const raportId = `raport_${s.id}_${tahunAjaran.replace('/', '_')}_${semester}`;
    const raport = localRaports[raportId];
    let initialScore: number | null = null;
    const initialCatatan = '';

    if (raport?.nilai_items) {
      const foundInRaport = raport.nilai_items.find(
        item => item.mapel_id === mapelId || item.nama_id.toLowerCase().includes(namaMapel.toLowerCase()) || namaMapel.toLowerCase().includes(item.nama_id.toLowerCase())
      );
      if (foundInRaport && typeof foundInRaport.nilai_angka === 'number') {
        initialScore = foundInRaport.nilai_angka;
      }
    }

    const finalScore = initialScore !== null ? initialScore : 0;
    const calculatedRaport = initialScore !== null
      ? calculateNilaiRaport(initialScore, initialScore, studentKehadiran, bobotAktif)
      : 0;
    const resolvedScore = initialScore !== null ? (initialScore || calculatedRaport) : 0;
    const pred = getPredikatRaport(resolvedScore, activeKkm);

    const item: NilaiSiswaItem = {
      id: recordId,
      santri_id: s.id,
      nama_santri: formatSantriName(s.nama_lengkap),
      nis: s.nis || null,
      nisn: s.nisn || null,
      kelas,
      mapel_id: mapelId,
      nama_mapel: namaMapel,
      kode_guru: kodeGuru,
      nama_guru: namaGuru,
      tahun_ajaran: tahunAjaran,
      semester,
      uh1: initialScore,
      uh2: null,
      uh3: null,
      rata_uh: initialScore ?? 0,
      uas: initialScore,
      kehadiran: studentKehadiran,
      nilai_raport: resolvedScore || finalScore,
      predikat_ar: pred.ar,
      predikat_id: pred.id,
      nilai_huruf_ar: scoreToArabicWords(resolvedScore),
      catatan: initialCatatan,
      updated_at: new Date().toISOString()
    };

    results.push(item);
  }

  return results;
}

// ==========================================
// 5. SIMPAN NILAI & SINKRONISASI KE RAPORT SEMESTER
// ==========================================
export async function saveClassGrades({
  grades,
  kelas: _kelas,
  mapelId,
  namaMapel,
  tahunAjaran = '2026/2027',
  semester = 'Ganjil'
}: {
  grades: NilaiSiswaItem[];
  kelas: string;
  mapelId: string;
  namaMapel: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
}): Promise<{ success: boolean; syncedRaportCount: number }> {
  // 1. Simpan ke local storage nilai
  const allNilai = getLocalNilaiRecords();
  grades.forEach(g => {
    allNilai[g.id] = { ...g, updated_at: new Date().toISOString() };
  });
  saveLocalNilaiRecords(allNilai);

  // 2. Sinkronisasikan ke data raport semester masing-masing santri
  let syncedRaportCount = 0;
  const localRaports = getLocalRaportRecords();

  for (const gradeItem of grades) {
    const raportId = `raport_${gradeItem.santri_id}_${tahunAjaran.replace('/', '_')}_${semester}`;
    let raportRec: RaportSemesterRecord = localRaports[raportId];

    if (!raportRec) {
      // Buat template raport baru jika belum ada
      raportRec = await createRaportRecordForSantri(
        {
          id: gradeItem.santri_id,
          nama_lengkap: gradeItem.nama_santri,
          kelas: gradeItem.kelas,
          nis: gradeItem.nis,
          nisn: gradeItem.nisn
        } as Santri,
        tahunAjaran,
        semester
      );
    }

    if (raportRec) {
      const pred = getPredikatRaport(gradeItem.nilai_raport);
      const nilaiHuruf = scoreToArabicWords(gradeItem.nilai_raport);

      // Cari atau tambahkan mata pelajaran ke dalam nilai_items raport
      const items = [...(raportRec.nilai_items || [])];
      const matchIndex = items.findIndex(
        i => i.mapel_id === mapelId || i.nama_id.toLowerCase() === namaMapel.toLowerCase()
      );

      if (matchIndex >= 0) {
        items[matchIndex] = {
          ...items[matchIndex],
          nilai_angka: gradeItem.nilai_raport,
          predikat_ar: pred.ar as any,
          predikat_id: pred.id as any,
          nilai_huruf_ar: nilaiHuruf,
          catatan_ar: gradeItem.catatan || items[matchIndex].catatan_ar
        };
      } else {
        // Cari padanan nama Arab jika ada di daftar default
        const defaultDef = DEFAULT_MAPEL_RAPORT.find(
          d => d.nama_id.toLowerCase().includes(namaMapel.toLowerCase()) || namaMapel.toLowerCase().includes(d.nama_id.toLowerCase())
        );

        const newMapelItem: NilaiMapelItem = {
          mapel_id: mapelId,
          nama_ar: defaultDef?.nama_ar || namaMapel,
          nama_id: namaMapel,
          nilai_angka: gradeItem.nilai_raport,
          predikat_ar: pred.ar as any,
          predikat_id: pred.id as any,
          nilai_huruf_ar: nilaiHuruf,
          catatan_ar: gradeItem.catatan || ''
        };
        items.push(newMapelItem);
      }

      raportRec.nilai_items = items;
      await updateRaportRecord(raportRec);
      syncedRaportCount++;
    }
  }

  // 3. Simpan ke supabase nilai_pelajaran (termasuk nama_santri, kehadiran, tugas)
  try {
    const payload = grades.map(g => ({
      id: g.id,
      santri_id: g.santri_id,
      nama_santri: formatSantriName(g.nama_santri),
      nis: g.nis ?? null,
      nisn: g.nisn ?? null,
      mapel_id: g.mapel_id,
      nama_mapel: g.nama_mapel,
      kode_guru: g.kode_guru,
      nama_guru: g.nama_guru,
      kelas: g.kelas,
      tahun_ajaran: g.tahun_ajaran,
      semester: g.semester,
      uh1: g.uh1,
      uh2: g.uh2,
      uh3: g.uh3,
      rata_uh: g.rata_uh,
      uts: g.uts ?? null,
      uas: g.uas,
      kehadiran: g.kehadiran ?? null,
      tugas: g.tugas ?? null,
      nilai_raport: g.nilai_raport,
      predikat_ar: g.predikat_ar,
      predikat_id: g.predikat_id,
      nilai_huruf_ar: g.nilai_huruf_ar,
      catatan: g.catatan,
      updated_at: new Date().toISOString()
    }));

    const { error: upsertErr } = await supabase.from('nilai_pelajaran').upsert(payload);
    if (upsertErr) {
      console.warn('Upsert nilai_pelajaran ke Supabase gagal:', upsertErr.message);
    }
  } catch (err) {
    console.warn('Upsert nilai_pelajaran ke supabase opsional/fallback lokal:', err);
  }

  return { success: true, syncedRaportCount };
}

// ==========================================
// 6. GENERATE & DOWNLOAD TEMPLATE EXCEL
// ==========================================
export async function downloadNilaiExcelTemplate({
  kelas,
  mapelId: _mapelId,
  namaMapel,
  namaGuru,
  tahunAjaran = '2026/2027',
  semester = 'Ganjil',
  grades
}: {
  kelas: string;
  mapelId: string;
  namaMapel: string;
  namaGuru: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  grades: NilaiSiswaItem[];
}): Promise<void> {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Santriva - Daruttauhid Jepara';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Input Nilai', {
    pageSetup: { orientation: 'landscape', paperSize: 9 }
  });

  // Warna Brand Daruttauhid
  const EMERALD_DARK = 'FF033527';
  const EMERALD_LIGHT = 'FFE6F4EE';
  const AMBER_HEADER = 'FFF59E0B';
  const GRAY_BORDER = 'FFD1D5DB';

  // 1. Header Metadata Dokumen
  ws.mergeCells('A1:L1');
  const titleCell = ws.getCell('A1');
  titleCell.value = 'MADRASAH DINIYAH & PONDOK PESANTREN DARUTTAUHID AL-\'ALAWIYYAH JEPARA';
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EMERALD_DARK } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 30;

  ws.mergeCells('A2:L2');
  const subTitleCell = ws.getCell('A2');
  subTitleCell.value = `FORMAT INPUT NILAI RESMI - MATA PELAJARAN: ${namaMapel.toUpperCase()}`;
  subTitleCell.font = { bold: true, size: 11, color: { argb: 'FF065F46' } };
  subTitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EMERALD_LIGHT } };
  subTitleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 24;

  // Metadata Bar
  ws.getCell('A3').value = 'Kelas:';
  ws.getCell('B3').value = kelas;
  ws.getCell('D3').value = 'Guru Pengampu:';
  ws.getCell('E3').value = namaGuru || '-';
  ws.getCell('G3').value = 'Tahun Ajaran:';
  ws.getCell('H3').value = tahunAjaran;
  ws.getCell('J3').value = 'Semester:';
  ws.getCell('K3').value = semester;
  
  [ws.getCell('A3'), ws.getCell('D3'), ws.getCell('G3'), ws.getCell('J3')].forEach(c => {
    c.font = { bold: true, size: 9, color: { argb: 'FF374151' } };
  });
  [ws.getCell('B3'), ws.getCell('E3'), ws.getCell('H3'), ws.getCell('K3')].forEach(c => {
    c.font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
  });
  ws.getRow(3).height = 20;

  // Petunjuk
  ws.mergeCells('A4:L4');
  const noteCell = ws.getCell('A4');
  noteCell.value = 'PETUNJUK: Masukkan nilai rentang 0-100 pada kolom UH 1, UH 2, UH 3, PAS (UAS), Kehadiran (%), dan Nilai Raport. Jangan mengubah kolom ID Santri atau NIS agar data terbaca otomatis.';
  noteCell.font = { italic: true, size: 8, color: { argb: 'FF4B5563' } };
  noteCell.alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getRow(4).height = 18;

  // 2. Definisi Header Tabel
  const headers = [
    { key: 'no', label: 'NO', width: 6 },
    { key: 'santri_id', label: 'ID SANTRI (SISTEM)', width: 38 },
    { key: 'nis', label: 'NIS', width: 14 },
    { key: 'nama_santri', label: 'NAMA LENGKAP SANTRI', width: 34 },
    { key: 'uh1', label: 'UH 1', width: 10 },
    { key: 'uh2', label: 'UH 2', width: 10 },
    { key: 'uh3', label: 'UH 3', width: 10 },
    { key: 'rata_uh', label: 'RATA UH', width: 12 },
    { key: 'uas', label: 'PAS (UAS)', width: 12 },
    { key: 'kehadiran', label: 'KEHADIRAN (%)', width: 15 },
    { key: 'nilai_raport', label: 'NILAI RAPORT', width: 15 },
    { key: 'catatan', label: 'CATATAN GURU', width: 35 }
  ];

  ws.columns = headers.map(h => ({ key: h.key, width: h.width }));

  const headerRow = ws.getRow(6);
  headers.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h.label;
    cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: h.key === 'nilai_raport' ? AMBER_HEADER : EMERALD_DARK }
    };
    cell.border = {
      top: { style: 'thin', color: { argb: GRAY_BORDER } },
      left: { style: 'thin', color: { argb: GRAY_BORDER } },
      bottom: { style: 'medium', color: { argb: 'FF000000' } },
      right: { style: 'thin', color: { argb: GRAY_BORDER } }
    };
  });
  headerRow.height = 28;

  // 3. Masukkan Data Siswa
  grades.forEach((g, index) => {
    const rowNumber = 7 + index;
    const row = ws.getRow(rowNumber);
    const isEven = index % 2 === 0;

    row.getCell(1).value = index + 1; // NO
    row.getCell(2).value = g.santri_id; // ID
    row.getCell(3).value = g.nis || '-'; // NIS
    row.getCell(4).value = formatSantriName(g.nama_santri); // Nama
    row.getCell(5).value = g.uh1 !== null ? g.uh1 : '';
    row.getCell(6).value = g.uh2 !== null ? g.uh2 : '';
    row.getCell(7).value = g.uh3 !== null ? g.uh3 : '';
    row.getCell(8).value = g.rata_uh || '';
    row.getCell(9).value = g.uas !== null ? g.uas : '';
    row.getCell(10).value = g.kehadiran !== null && g.kehadiran !== undefined ? g.kehadiran : 100;
    row.getCell(11).value = g.nilai_raport || '';
    row.getCell(12).value = g.catatan || '';

    // Styling Baris
    row.height = 22;
    for (let c = 1; c <= 12; c++) {
      const cell = row.getCell(c);
      cell.border = {
        top: { style: 'thin', color: { argb: GRAY_BORDER } },
        left: { style: 'thin', color: { argb: GRAY_BORDER } },
        bottom: { style: 'thin', color: { argb: GRAY_BORDER } },
        right: { style: 'thin', color: { argb: GRAY_BORDER } }
      };
      cell.font = { size: 9, color: { argb: 'FF1F2937' } };

      if (!isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF9FAFB' }
        };
      }

      // Format Angka & Align
      if (c === 1 || c === 3) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else if (c === 4) {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
        cell.font = { bold: true, size: 9 };
      } else if (c >= 5 && c <= 11) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        if (c === 11) {
          // Kolom Nilai Raport
          cell.font = { bold: true, size: 10, color: { argb: 'FF065F46' } };
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FFFEF3C7' }
          };
        }
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    }
  });

  // Generate file buffer & download
  const buffer = await workbook.xlsx.writeBuffer();
  const safeMapel = namaMapel.replace(/[^a-zA-Z0-9]/g, '_');
  const safeTahun = tahunAjaran.replace('/', '-');
  const filename = `Template_Nilai_${kelas.replace(/\s+/g, '_')}_${safeMapel}_${safeTahun}_${semester}.xlsx`;
  
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}

// ==========================================
// 7. PARSER UPLOAD FILE EXCEL NILAI
// ==========================================
export async function parseNilaiExcelFile({
  file,
  existingGrades,
  bobot = DEFAULT_BOBOT_NILAI
}: {
  file: File;
  existingGrades: NilaiSiswaItem[];
  bobot?: BobotNilaiConfig;
}): Promise<NilaiUploadResult> {
  const { default: ExcelJS } = await import('exceljs');
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('File Excel tidak memiliki lembar kerja (worksheet).');
  }

  // Cari baris header
  let headerRowIndex = 6;
  for (let r = 1; r <= 15; r++) {
    const row = worksheet.getRow(r);
    const rowStr = row.values ? JSON.stringify(row.values).toLowerCase() : '';
    if (rowStr.includes('nama') || rowStr.includes('nis') || rowStr.includes('santri')) {
      headerRowIndex = r;
      break;
    }
  }

  // Petakan indeks kolom berdasarkan nama header
  const headerRow = worksheet.getRow(headerRowIndex);
  const colMap: Record<string, number> = {};

  headerRow.eachCell((cell, colNumber) => {
    const val = String(cell.value || '').trim().toLowerCase();
    if (val.includes('id santri') || val === 'santri_id' || val === 'id') colMap.santri_id = colNumber;
    else if (val.includes('nisn')) colMap.nisn = colNumber;
    else if (val.includes('nis')) colMap.nis = colNumber;
    else if (val.includes('nama')) colMap.nama_santri = colNumber;
    else if (val.includes('uh 1') || val === 'uh1') colMap.uh1 = colNumber;
    else if (val.includes('uh 2') || val === 'uh2') colMap.uh2 = colNumber;
    else if (val.includes('uh 3') || val === 'uh3') colMap.uh3 = colNumber;
    else if (val.includes('rata') || val.includes('harian')) colMap.rata_uh = colNumber;
    else if (val.includes('kehadiran') || val.includes('absen') || val.includes('presensi')) colMap.kehadiran = colNumber;
    else if (val.includes('pas') || val.includes('uas')) colMap.uas = colNumber;
    else if (val.includes('pts') || val.includes('uts')) colMap.uts = colNumber;
    else if (val.includes('raport') || val.includes('akhir')) colMap.nilai_raport = colNumber;
    else if (val.includes('catatan') || val.includes('ket')) colMap.catatan = colNumber;
  });

  // Fallback default index kolom jika header tidak terbaca sempurna
  if (!colMap.nama_santri) colMap.nama_santri = 4;
  if (!colMap.santri_id) colMap.santri_id = 2;
  if (!colMap.nis) colMap.nis = 3;
  if (!colMap.uh1) colMap.uh1 = 5;
  if (!colMap.uh2) colMap.uh2 = 6;
  if (!colMap.uh3) colMap.uh3 = 7;
  if (!colMap.rata_uh) colMap.rata_uh = 8;
  if (!colMap.uas) colMap.uas = 9;
  if (!colMap.kehadiran) colMap.kehadiran = 10;
  if (!colMap.nilai_raport) colMap.nilai_raport = 11;
  if (!colMap.catatan) colMap.catatan = 12;

  const previewRows: NilaiUploadPreviewRow[] = [];
  const existingMapById = new Map<string, NilaiSiswaItem>();
  const existingMapByNis = new Map<string, NilaiSiswaItem>();
  const existingMapByName = new Map<string, NilaiSiswaItem>();

  existingGrades.forEach(g => {
    existingMapById.set(g.santri_id, g);
    if (g.nis) existingMapByNis.set(g.nis.trim(), g);
    existingMapByName.set(normalizeName(g.nama_santri), g);
  });

  const totalRowCount = worksheet.rowCount;

  for (let r = headerRowIndex + 1; r <= totalRowCount; r++) {
    const row = worksheet.getRow(r);
    const namaRaw = row.getCell(colMap.nama_santri).value;
    const nisRaw = row.getCell(colMap.nis).value;
    const idRaw = row.getCell(colMap.santri_id).value;

    if (!namaRaw && !nisRaw && !idRaw) continue; // Baris kosong

    const namaStr = String(namaRaw || '').trim();
    const nisStr = String(nisRaw || '').trim();
    const idStr = String(idRaw || '').trim();

    // Helper parse number
    const parseNum = (val: any): number | null => {
      if (val === null || val === undefined || val === '') return null;
      if (typeof val === 'object' && val.result !== undefined) val = val.result;
      const parsed = parseFloat(String(val).replace(',', '.'));
      if (isNaN(parsed)) return null;
      return Math.min(100, Math.max(0, parsed));
    };

    const uh1 = parseNum(row.getCell(colMap.uh1).value);
    const uh2 = parseNum(row.getCell(colMap.uh2).value);
    const uh3 = parseNum(row.getCell(colMap.uh3).value);
    const rataUhParsed = parseNum(row.getCell(colMap.rata_uh).value);
    const uas = parseNum(row.getCell(colMap.uas).value);
    const kehadiran = colMap.kehadiran ? parseNum(row.getCell(colMap.kehadiran).value) : null;
    let raportScore = parseNum(row.getCell(colMap.nilai_raport).value);
    const catatanStr = String(row.getCell(colMap.catatan).value || '').trim();

    const computedRataUh = rataUhParsed !== null ? rataUhParsed : calculateRataUH(uh1, uh2, uh3);

    // Cocokkan santri
    let matchedItem = existingMapById.get(idStr);
    if (!matchedItem && nisStr && nisStr !== '-') {
      matchedItem = existingMapByNis.get(nisStr);
    }
    if (!matchedItem && namaStr) {
      matchedItem = existingMapByName.get(normalizeName(namaStr));
    }

    const effectiveKehadiran = kehadiran !== null ? kehadiran : (matchedItem?.kehadiran ?? 100);

    // Jika nilai raport tidak ada di Excel, hitung otomatis dari UH, UAS, Kehadiran
    if (raportScore === null) {
      raportScore = calculateNilaiRaport(computedRataUh, uas, effectiveKehadiran, bobot);
    }

    previewRows.push({
      santri_id: matchedItem?.santri_id || idStr,
      nis: nisStr || matchedItem?.nis || '-',
      nama_santri: matchedItem?.nama_santri || formatSantriName(namaStr),
      matched: !!matchedItem,
      uh1,
      uh2,
      uh3,
      rata_uh: computedRataUh,
      uas,
      kehadiran: effectiveKehadiran,
      nilai_raport: raportScore,
      catatan: catatanStr,
      old_nilai_raport: matchedItem?.nilai_raport
    });
  }

  const matchedCount = previewRows.filter(p => p.matched).length;
  const unmatchedCount = previewRows.length - matchedCount;

  return {
    fileName: file.name,
    totalRows: previewRows.length,
    matchedCount,
    unmatchedCount,
    rows: previewRows,
    warningMessage: unmatchedCount > 0
      ? `Terdapat ${unmatchedCount} santri dalam file Excel yang tidak cocok dengan buku kelas ini.`
      : undefined
  };
}
