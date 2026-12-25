import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import { formatSantriName } from '../utils/nameFormat';
import { fetchActiveStudentsByClass } from './classStudentsService';
import { isDateWithinSemesterPeriod } from './academicSettingsService';
import { getDistinctSubjectsByClass } from './jadwalPelajaranService';
import { getLocalNilaiRecords } from './nilaiService';
import { getLocalRaportRecords, updateRaportRecord, createRaportRecordForSantri } from './raportService';
import { DEFAULT_MAPEL_RAPORT, roundRataRata, formatRataRata } from '../data/initialRaportData';
import type { Santri } from '../types';
import type {
  WaliKelasStudentSummary,
  WaliKelasMapelProgress,
  WaliKelasClassOverview,
  DetailNilaiSantri,
  TingkatPerhatian
} from '../types/walikelas';

// ==========================================
// 1. SERVICE UTAMA: PENGUMPULAN DATA WALI KELAS
// ==========================================
export async function fetchWaliKelasDashboardData({
  kelas,
  tahunAjaran = '2026/2027',
  semester = 'Ganjil'
}: {
  kelas: string;
  tahunAjaran?: string;
  semester?: 'Ganjil' | 'Genap';
}): Promise<{
  overview: WaliKelasClassOverview;
  students: WaliKelasStudentSummary[];
  mapelProgress: WaliKelasMapelProgress[];
}> {
  // 1. Ambil seluruh Santri aktif anggota kelas dari Supabase + label + bayar tag + split
  let studentsRaw: Santri[] = await fetchActiveStudentsByClass(kelas);

  // Fallback hanya jika database Supabase benar-benar kosong / offline
  if (studentsRaw.length === 0) {
    studentsRaw = getFallbackClassStudents(kelas);
  }

  const totalSantri = studentsRaw.length;
  const totalPutra = studentsRaw.filter(s => s.jenis_kelamin === 'Laki-laki').length;
  const totalPutri = studentsRaw.filter(s => s.jenis_kelamin === 'Perempuan').length;

  // 2. Bangun daftar mapel yang HANYA ada di jadwal kelas ini (beserta guru pengampu dari jadwal)
  const classMapelList = buildClassMapelList(kelas, tahunAjaran, semester);

  // 3. Ambil data nilai lokal & raport
  const localNilaiMap = getLocalNilaiRecords();
  const localRaportMap = getLocalRaportRecords();

  // 4. Ambil Absensi KBM Semester (difilter sesuai periode semester yang diset admin)
  const rawKbm = localStorage.getItem('santriva_kbm_absensi_data');
  const allKbmRecords: Record<string, { tgl?: string; santri_id?: string; status?: string }> = rawKbm
    ? JSON.parse(rawKbm)
    : {};

  // 5. Ambil data Takziran dari Supabase log_pelanggaran (difilter sesuai periode semester)
  const santriIds = studentsRaw.map(s => s.id);
  const takziranBySantri: Record<string, { total: number; selesai: number; belum: number; terakhir?: string; kategori?: string }> = {};

  if (santriIds.length > 0) {
    try {
      const { data: takziranLogs } = await supabase
        .from('log_pelanggaran')
        .select('*, master_jenis(nama)')
        .in('santri_id', santriIds);

      if (takziranLogs) {
        takziranLogs
          .filter(log => {
            const tgl = log.tgl_melanggar || log.created_at;
            return !tgl || isDateWithinSemesterPeriod(tgl, tahunAjaran, semester);
          })
          .forEach(log => {
            const sId = log.santri_id;
            if (!takziranBySantri[sId]) {
              takziranBySantri[sId] = { total: 0, selesai: 0, belum: 0 };
            }
            takziranBySantri[sId].total++;
            if (log.status_tazir === 'Sudah') {
              takziranBySantri[sId].selesai++;
            } else {
              takziranBySantri[sId].belum++;
            }
            takziranBySantri[sId].terakhir = log.deskripsi || log.master_jenis?.nama || 'Pelanggaran';
            takziranBySantri[sId].kategori = log.master_jenis?.nama || 'Ketertiban';
          });
      }
    } catch {
      // ignore
    }
  }

  // 6. Ambil data Pembayaran dari bayarSupabase
  const paymentBySantri: Record<string, { tagihan: number; bayar: number; sisa: number }> = {};
  try {
    const { data: allBills } = await bayarSupabase
      .from('bills')
      .select('santri_id, amount, paid_amount, is_paid');

    if (allBills) {
      allBills.forEach((b: any) => {
        if (!b.santri_id) return;
        if (!paymentBySantri[b.santri_id]) {
          paymentBySantri[b.santri_id] = { tagihan: 0, bayar: 0, sisa: 0 };
        }
        const amt = Number(b.amount || 0);
        const paid = Number(b.paid_amount || 0);
        paymentBySantri[b.santri_id].tagihan += amt;
        paymentBySantri[b.santri_id].bayar += paid;
        paymentBySantri[b.santri_id].sisa += Math.max(0, amt - paid);
      });
    }
  } catch {
    // ignore
  }

  // 7. Hitung Progres Pengisian Nilai per Mata Pelajaran (apakah guru mapel sudah mengisi?)
  const mapelProgress: WaliKelasMapelProgress[] = classMapelList.map(mapel => {
    let filledCount = 0;
    let scoreSum = 0;

    studentsRaw.forEach(student => {
      // Cari di local nilai
      const gradeKey = `nilai_${student.id}_${mapel.id}_${tahunAjaran.replace('/', '_')}_${semester}`;
      const rec = localNilaiMap[gradeKey];

      // Atau cari di raport semester
      const raportKey = `raport_${student.id}_${tahunAjaran.replace('/', '_')}_${semester}`;
      const raport = localRaportMap[raportKey];
      const matchInRaport = raport?.nilai_items?.find(
        i => i.mapel_id === mapel.id || i.nama_id.toLowerCase().includes(mapel.nama_mapel.toLowerCase())
      );

      const score = rec?.nilai_raport ?? matchInRaport?.nilai_angka ?? null;
      if (score !== null && score !== undefined && !isNaN(score)) {
        filledCount++;
        scoreSum += score;
      }
    });

    const pct = totalSantri > 0 ? Math.round((filledCount / totalSantri) * 100) : 0;
    let status: WaliKelasMapelProgress['status'] = 'belum_diisi';
    if (pct === 100) status = 'lengkap';
    else if (pct > 0) status = 'sebagian';

    const avg = filledCount > 0 ? roundRataRata(scoreSum / filledCount) : 0;

    return {
      mapel_id: mapel.id,
      nama_mapel: mapel.nama_mapel,
      kode_guru: mapel.kode_guru,
      nama_guru: mapel.nama_guru,
      no_hp_guru: mapel.no_hp_guru,
      santri_dinilai: filledCount,
      total_santri: totalSantri,
      persentase: pct,
      status,
      rata_rata_mapel: avg
    };
  });

  // 8. Hitung Ringkasan untuk Masing-masing Santri Anggota Kelas
  const studentSummaries: WaliKelasStudentSummary[] = studentsRaw.map(student => {
    // a. Akademik
    const raportKey = `raport_${student.id}_${tahunAjaran.replace('/', '_')}_${semester}`;
    const raport = localRaportMap[raportKey];

    const detailNilai: DetailNilaiSantri[] = [];
    let studentTotalNilai = 0;
    let mapelDiisi = 0;
    let mapelDibawahKkm = 0;

    classMapelList.forEach(mapel => {
      const gradeKey = `nilai_${student.id}_${mapel.id}_${tahunAjaran.replace('/', '_')}_${semester}`;
      const rec = localNilaiMap[gradeKey];

      const matchInRaport = raport?.nilai_items?.find(
        i => i.mapel_id === mapel.id || i.nama_id.toLowerCase().includes(mapel.nama_mapel.toLowerCase())
      );

      const score = rec?.nilai_raport ?? matchInRaport?.nilai_angka ?? null;
      const kkm = mapel.kkm || 70;

      if (score !== null && score !== undefined && !isNaN(score)) {
        mapelDiisi++;
        studentTotalNilai += score;
        if (score < kkm) mapelDibawahKkm++;

        detailNilai.push({
          mapel_id: mapel.id,
          nama_mapel: mapel.nama_mapel,
          nilai: score,
          kkm,
          predikat: score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : 'D',
          catatan: rec?.catatan || matchInRaport?.catatan_ar || ''
        });
      }
    });

    const rataRata = mapelDiisi > 0 ? roundRataRata(studentTotalNilai / mapelDiisi) : 0;

    // b. Kehadiran KBM
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpha = 0;

    Object.entries(allKbmRecords).forEach(([k, r]) => {
      if (r.santri_id === student.id) {
        const recDate = r.tgl || k.split('_')[0];
        if (!recDate || isDateWithinSemesterPeriod(recDate, tahunAjaran, semester)) {
          if (r.status === 'H') hadir++;
          else if (r.status === 'S') sakit++;
          else if (r.status === 'I') izin++;
          else if (r.status === 'A') alpha++;
        }
      }
    });

    const totalJam = hadir + sakit + izin + alpha;
    const kehadiranPct = totalJam > 0 ? Math.round((hadir / totalJam) * 100) : 100;

    // c. Ketertiban & Takziran
    const takziran = takziranBySantri[student.id] || { total: 0, selesai: 0, belum: 0 };

    // d. Perizinan
    // Mock deteksi status izin (jika ada izin aktif di perizinan_logs)
    const statusIzin: 'Di Pondok' | 'Izin Pulang' | 'Terlambat Kembali' = 'Di Pondok';

    // e. Keuangan
    const pInfo = paymentBySantri[student.id] || { tagihan: 0, bayar: 0, sisa: 0 };
    let statusBayar: 'Lunas' | 'Ada Tunggakan' | 'Belum Ada Tagihan' = 'Belum Ada Tagihan';
    if (pInfo.tagihan > 0) {
      statusBayar = pInfo.sisa <= 0 ? 'Lunas' : 'Ada Tunggakan';
    }

    // f. Tingkat Perhatian (Risk Scoring)
    const reasons: string[] = [];
    if (alpha >= 3) reasons.push(`${alpha}x Alpha di KBM`);
    else if (alpha >= 1) reasons.push(`${alpha}x Alpha di KBM`);

    if (kehadiranPct < 70 && totalJam > 0) reasons.push(`Kehadiran sangat rendah (${kehadiranPct}%)`);
    else if (kehadiranPct < 80 && totalJam > 0) reasons.push(`Kehadiran di bawah 80% (${kehadiranPct}%)`);

    if (mapelDibawahKkm >= 3) reasons.push(`${mapelDibawahKkm} pelajaran di bawah KKM`);
    else if (mapelDibawahKkm > 0) reasons.push(`${mapelDibawahKkm} pelajaran di bawah KKM`);

    if (rataRata > 0 && rataRata < 65) reasons.push(`Rata-rata nilai rendah (${formatRataRata(rataRata)})`);

    if (takziran.belum >= 3) reasons.push(`${takziran.belum} takziran belum tuntas`);
    else if (takziran.belum > 0) reasons.push(`${takziran.belum} takziran belum selesai`);

    if (pInfo.sisa > 0) reasons.push(`Ada tunggakan Rp ${pInfo.sisa.toLocaleString('id-ID')}`);

    let level: TingkatPerhatian = 'baik';
    let badge_label = 'Kondisi Baik';
    let is_urgent = false;

    if (alpha >= 3 || (kehadiranPct < 70 && totalJam > 0) || (rataRata > 0 && rataRata < 65) || takziran.belum >= 3) {
      level = 'kritis';
      badge_label = 'Perhatian Khusus';
      is_urgent = true;
    } else if (reasons.length > 0) {
      level = 'perhatian';
      badge_label = 'Perlu Pantauan';
      is_urgent = false;
    } else if (rataRata >= 85 && takziran.total === 0 && alpha === 0) {
      level = 'istimewa';
      badge_label = 'Sangat Teladan';
    }

    return {
      santri: student,
      akademik: {
        rata_rata: rataRata,
        total_nilai: studentTotalNilai,
        mapel_diisi: mapelDiisi,
        total_mapel: classMapelList.length,
        mapel_dibawah_kkm: mapelDibawahKkm,
        detail_nilai: detailNilai
      },
      kehadiran: {
        persentase: kehadiranPct,
        total_jam: totalJam,
        hadir,
        sakit,
        izin,
        alpha
      },
      ketertiban: {
        total_pelanggaran: takziran.total,
        takzir_selesai: takziran.selesai,
        takzir_belum: takziran.belum,
        pelanggaran_terakhir: takziran.terakhir,
        kategori_terbanyak: takziran.kategori
      },
      perizinan: {
        status_izin: statusIzin,
        sedang_izin: statusIzin !== 'Di Pondok',
        total_izin_semester: 0
      },
      keuangan: {
        total_tagihan: pInfo.tagihan,
        total_bayar: pInfo.bayar,
        sisa_tunggakan: pInfo.sisa,
        status_bayar: statusBayar
      },
      perhatian: {
        level,
        badge_label,
        reasons,
        is_urgent
      },
      catatan_wali_kelas: raport?.catatan_wali_kelas || ''
    };
  });

  // 9. Agregasi Kelas Keseluruhan
  const mapelLengkapCount = mapelProgress.filter(m => m.status === 'lengkap').length;
  const mapelSebagianCount = mapelProgress.filter(m => m.status === 'sebagian').length;
  const mapelBelumCount = mapelProgress.filter(m => m.status === 'belum_diisi').length;
  const totalMapel = mapelProgress.length;
  const pctKelengkapan = totalMapel > 0 ? Math.round((mapelLengkapCount / totalMapel) * 100) : 0;

  const validAvgScores = studentSummaries.map(s => s.akademik.rata_rata).filter(a => a > 0);
  const avgKelas = validAvgScores.length > 0
    ? roundRataRata(validAvgScores.reduce((a, b) => a + b, 0) / validAvgScores.length)
    : 0;

  const validKehadiran = studentSummaries.map(s => s.kehadiran.persentase);
  const avgKehadiran = validKehadiran.length > 0
    ? Math.round(validKehadiran.reduce((a, b) => a + b, 0) / validKehadiran.length)
    : 100;

  const perluPerhatianCount = studentSummaries.filter(s => s.perhatian.level === 'kritis' || s.perhatian.level === 'perhatian').length;
  const takzirAktifCount = studentSummaries.filter(s => s.ketertiban.takzir_belum > 0).length;
  const adaTunggakanCount = studentSummaries.filter(s => s.keuangan.status_bayar === 'Ada Tunggakan').length;

  const overview: WaliKelasClassOverview = {
    kelas,
    tahun_ajaran: tahunAjaran,
    semester,
    total_santri: totalSantri,
    total_putra: totalPutra,
    total_putri: totalPutri,
    progres_mapel: {
      total_mapel: totalMapel,
      mapel_lengkap: mapelLengkapCount,
      mapel_sebagian: mapelSebagianCount,
      mapel_belum: mapelBelumCount,
      persentase_kelengkapan: pctKelengkapan
    },
    rata_rata_kelas: avgKelas,
    rata_rata_kehadiran: avgKehadiran,
    total_santri_perlu_perhatian: perluPerhatianCount,
    total_santri_takzir_aktif: takzirAktifCount,
    total_santri_ada_tunggakan: adaTunggakanCount,
    total_santri_sedang_izin: 0
  };

  return {
    overview,
    students: studentSummaries,
    mapelProgress
  };
}

// ==========================================
// 2. SIMPAN CATATAN WALI KELAS KE RAPORT
// ==========================================
export async function saveCatatanWaliKelas({
  santriId,
  namaSantri,
  kelas,
  catatan,
  tahunAjaran = '2026/2027',
  semester = 'Ganjil'
}: {
  santriId: string;
  namaSantri: string;
  kelas: string;
  catatan: string;
  tahunAjaran?: string;
  semester?: 'Ganjil' | 'Genap';
}): Promise<boolean> {
  const localRaports = getLocalRaportRecords();
  const raportId = `raport_${santriId}_${tahunAjaran.replace('/', '_')}_${semester}`;
  let raport = localRaports[raportId];

  if (!raport) {
    raport = await createRaportRecordForSantri(
      { id: santriId, nama_lengkap: namaSantri, kelas } as Santri,
      tahunAjaran,
      semester
    );
  }

  if (raport) {
    raport.catatan_wali_kelas = catatan;
    if (raport.ai_review) {
      raport.ai_review.catatan_wali_kelas = catatan;
    }
    await updateRaportRecord(raport);
    return true;
  }
  return false;
}

// ==========================================
// 3. EXPORT EXCEL REKAP KELAS UNTUK WALI KELAS
// ==========================================
export async function exportWaliKelasExcel({
  overview,
  students,
  mapelProgress
}: {
  overview: WaliKelasClassOverview;
  students: WaliKelasStudentSummary[];
  mapelProgress: WaliKelasMapelProgress[];
}): Promise<void> {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Santriva - Manajemen Pondok';

  // Sheet 1: Rekap Santri Kelas
  const ws1 = wb.addWorksheet('Rekap Santri Kelas', {
    views: [{ showGridLines: true }]
  });

  ws1.mergeCells('A1:K1');
  const t1 = ws1.getCell('A1');
  t1.value = `REKAPITULASI WALI KELAS: ${overview.kelas.toUpperCase()}`;
  t1.font = { bold: true, size: 14, color: { argb: 'FF064E3B' } };
  t1.alignment = { horizontal: 'center' };

  ws1.mergeCells('A2:K2');
  const t2 = ws1.getCell('A2');
  t2.value = `Tahun Ajaran: ${overview.tahun_ajaran} | Semester: ${overview.semester} | Total Santri: ${overview.total_santri}`;
  t2.font = { italic: true, size: 10, color: { argb: 'FF374151' } };
  t2.alignment = { horizontal: 'center' };

  ws1.getRow(4).values = [
    'NO', 'NIS', 'NAMA SANTRI', 'L/P', 'RATA-RATA NILAI', 'KEHADIRAN (%)',
    'ALPHA', 'TAKZIR AKTIF', 'STATUS PEMBAYARAN', 'STATUS PERHATIAN', 'CATATAN WALI KELAS'
  ];
  ws1.getRow(4).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws1.getRow(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };

  students.forEach((s, idx) => {
    const row = ws1.addRow([
      idx + 1,
      s.santri.nis || '-',
      formatSantriName(s.santri.nama_lengkap),
      s.santri.jenis_kelamin === 'Perempuan' ? 'P' : 'L',
      s.akademik.rata_rata > 0 ? s.akademik.rata_rata : '-',
      `${s.kehadiran.persentase}%`,
      s.kehadiran.alpha,
      s.ketertiban.takzir_belum > 0 ? `${s.ketertiban.takzir_belum} Belum Tuntas` : 'Tertib',
      s.keuangan.status_bayar,
      s.perhatian.badge_label,
      s.catatan_wali_kelas || '-'
    ]);
    if (s.akademik.rata_rata > 0) {
      row.getCell(5).numFmt = '0.00';
    }

    if (s.perhatian.level === 'kritis') {
      row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      row.getCell(10).font = { bold: true, color: { argb: 'FF991B1B' } };
    }
  });

  ws1.columns = [
    { width: 6 }, { width: 14 }, { width: 30 }, { width: 6 },
    { width: 18 }, { width: 16 }, { width: 10 }, { width: 18 },
    { width: 20 }, { width: 22 }, { width: 40 }
  ];

  // Sheet 2: Progres Mapel
  const ws2 = wb.addWorksheet('Kelengkapan Nilai Mapel', {
    views: [{ showGridLines: true }]
  });

  ws2.mergeCells('A1:G1');
  const m1 = ws2.getCell('A1');
  m1.value = `PROGRES PENGISIAN NILAI OLEH GURU MAPEL - ${overview.kelas.toUpperCase()}`;
  m1.font = { bold: true, size: 14, color: { argb: 'FF064E3B' } };
  m1.alignment = { horizontal: 'center' };

  ws2.getRow(3).values = [
    'NO', 'KODE', 'MATA PELAJARAN', 'GURU PENGAMPU', 'SANTRI DINILAI', 'PERSENTASE', 'STATUS'
  ];
  ws2.getRow(3).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws2.getRow(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };

  mapelProgress.forEach((m, idx) => {
    ws2.addRow([
      idx + 1,
      m.kode_guru || '-',
      m.nama_mapel,
      m.nama_guru,
      `${m.santri_dinilai} / ${m.total_santri}`,
      `${m.persentase}%`,
      m.status === 'lengkap' ? 'LENGKAP' : m.status === 'sebagian' ? 'SEBAGIAN' : 'BELUM DIISI'
    ]);
  });

  ws2.columns = [
    { width: 6 }, { width: 10 }, { width: 32 }, { width: 28 },
    { width: 18 }, { width: 14 }, { width: 18 }
  ];

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const filename = `Rekap_Wali_Kelas_${overview.kelas.replace(/\s+/g, '_')}_${overview.semester}.xlsx`;
  saveAs(blob, filename);
}

// ==========================================
// 4. HELPER DAFTAR MAPEL KELAS (HANYA DARI JADWAL)
// ==========================================
function buildClassMapelList(
  kelas: string,
  tahunAjaran = '2026/2027',
  semester: 'Ganjil' | 'Genap' = 'Ganjil'
): Array<{ id: string; nama_mapel: string; kode_guru: string; nama_guru: string; no_hp_guru?: string; kkm: number }> {
  // Hanya ambil pelajaran yang ada di jadwal kelas tersebut
  // Kolom guru pengampu otomatis diambil langsung dari jadwal pelajaran
  const jadwalSubjects = getDistinctSubjectsByClass(kelas, tahunAjaran, semester);

  if (jadwalSubjects.length > 0) {
    return jadwalSubjects.map(j => ({
      id: `mapel_${j.kode_guru.toLowerCase()}_${j.nama_mapel.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      nama_mapel: j.nama_mapel,
      kode_guru: j.kode_guru,
      nama_guru: j.nama_guru,
      no_hp_guru: j.no_hp_guru,
      kkm: j.kkm || 70
    }));
  }

  // Fallback hanya jika kelas sama sekali belum memiliki jadwal terdaftar
  return DEFAULT_MAPEL_RAPORT.map(d => ({
    id: d.id,
    nama_mapel: d.nama_id,
    kode_guru: '-',
    nama_guru: 'Guru Pengampu Diniyyah',
    kkm: d.kkm || 70
  }));
}

// Fallback santri sample jika data Supabase kosong
function getFallbackClassStudents(kelas: string): Santri[] {
  const isPutri = kelas.toLowerCase().includes('b') || kelas.toLowerCase().includes('putri');
  const gender = isPutri ? 'Perempuan' : 'Laki-laki';

  return [
    {
      id: `fallback_${kelas}_1`,
      nama_lengkap: isPutri ? 'Aisyah Rahmawati' : 'Ahmad Fauzi',
      nis: '2026001',
      kelas,
      jenis_kelamin: gender,
      asrama: isPutri ? 'Khadijah' : 'Ali bin Abi Thalib',
      status: 'Aktif',
      nama_wali: 'Bapak H. Rahmanto',
      no_hp_wali: '081234567890'
    },
    {
      id: `fallback_${kelas}_2`,
      nama_lengkap: isPutri ? 'Fathimah Azzahra' : 'Muhammad Rizqi Ma\'arif',
      nis: '2026002',
      kelas,
      jenis_kelamin: gender,
      asrama: isPutri ? 'Aisyah' : 'Umar bin Khattab',
      status: 'Aktif',
      nama_wali: 'Ibu Hj. Siti Nurjanah',
      no_hp_wali: '081398765432'
    },
    {
      id: `fallback_${kelas}_3`,
      nama_lengkap: isPutri ? 'Syifa\'ul Qulub' : 'Zaidan Al-Farisi',
      nis: '2026003',
      kelas,
      jenis_kelamin: gender,
      asrama: isPutri ? 'Fathimah' : 'Utsman bin Affan',
      status: 'Aktif',
      nama_wali: 'Bapak Ahmad Sholihin',
      no_hp_wali: '082155667788'
    }
  ] as Santri[];
}
