import { supabase } from '../lib/supabase';
import { formatSantriName } from '../utils/nameFormat';
import type { Santri } from '../types';

export const KBM_HOURS = [1, 2, 3, 4, 5, 6, 7] as const;
export type KbmHour = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type KbmStatus = 'H' | 'S' | 'I' | 'A';

export const STATUS_META: Record<KbmStatus, { label: string; desc: string; color: string; badge: string; bg: string }> = {
  H: { label: 'Hadir', desc: 'Siswa masuk KBM', color: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-800 border-emerald-300', bg: 'bg-emerald-500 hover:bg-emerald-600 text-white' },
  S: { label: 'Sakit', desc: 'Surat sakit / di UKS', color: 'text-amber-700', badge: 'bg-amber-100 text-amber-800 border-amber-300', bg: 'bg-amber-500 hover:bg-amber-600 text-white' },
  I: { label: 'Izin', desc: 'Izin urusan resmi / keluarga', color: 'text-sky-700', badge: 'bg-sky-100 text-sky-800 border-sky-300', bg: 'bg-sky-500 hover:bg-sky-600 text-white' },
  A: { label: 'Alpha', desc: 'Tanpa keterangan / bolos', color: 'text-rose-700', badge: 'bg-rose-100 text-rose-800 border-rose-300', bg: 'bg-rose-600 hover:bg-rose-700 text-white' }
};

export interface KbmRecord {
  id: string; // `${tgl}_${santri_id}_${jam_ke}`
  tgl: string; // YYYY-MM-DD
  jam_ke: number; // 1..7
  santri_id: string;
  nama_santri: string;
  kelas: string;
  status: KbmStatus;
  keterangan?: string;
  recorded_by?: string;
  updated_at?: string;
}

export interface KbmDayAgenda {
  tgl: string; // YYYY-MM-DD
  status: 'normal' | 'libur' | 'khusus';
  jam_aktif: number[]; // e.g. [1, 2, 3, 4, 5, 6, 7] atau [1, 2, 3, 4]
  keterangan: string;
  updated_at?: string;
}

export interface KbmStudentSplit {
  santri_id: string;
  nama_santri: string;
  kelas_default: string;
  kelas_jam_1_4: string;
  kelas_jam_5_7: string;
  catatan?: string;
}

export interface KbmMonthlyStudentRecap {
  santri_id: string;
  nama_lengkap: string;
  nis: string | null;
  kelas_utama: string;
  total_jam_wajib: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  persentase_kehadiran: number;
  status_evaluasi: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perhatian' | 'Kritis';
}

const STORAGE_KEYS = {
  ABSENSI: 'santriva_kbm_absensi_data',
  AGENDA: 'santriva_kbm_agenda_hari',
  SPLIT: 'santriva_kbm_student_split'
};

// ==========================================
// HELPER HARI KBM: SABTU - KAMIS (JUMAT LIBUR)
// ==========================================
export function isKbmDay(date: Date): boolean {
  // getDay(): 0 = Ahad, 1 = Senin, ..., 5 = Jumat, 6 = Sabtu
  // KBM aktif: Sabtu (6), Ahad (0), Senin (1), Selasa (2), Rabu (3), Kamis (4).
  // Jumat (5) libur rutin mingguan
  return date.getDay() !== 5;
}

export function getIndonesianDayName(date: Date): string {
  const days = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[date.getDay()];
}

export function formatDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ==========================================
// 1. AGENDA HARI / JAM KHUSUS & LIBUR
// ==========================================
export function getLocalAgendas(): Record<string, KbmDayAgenda> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AGENDA);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalAgenda(agenda: KbmDayAgenda): void {
  const all = getLocalAgendas();
  all[agenda.tgl] = { ...agenda, updated_at: new Date().toISOString() };
  localStorage.setItem(STORAGE_KEYS.AGENDA, JSON.stringify(all));
}

export async function fetchDayAgenda(tgl: string): Promise<KbmDayAgenda> {
  const dateObj = new Date(tgl + 'T00:00:00');
  const dayOfWeek = dateObj.getDay();
  const isFriday = dayOfWeek === 5;

  // Coba ambil dari Supabase
  try {
    const { data } = await supabase
      .from('kbm_agenda_hari')
      .select('*')
      .eq('tgl', tgl)
      .maybeSingle();

    if (data) {
      saveLocalAgenda(data);
      return data;
    }
  } catch {
    // fallback ke local
  }

  const local = getLocalAgendas()[tgl];
  if (local) return local;

  // Default jika belum ada agenda terdaftar:
  if (isFriday) {
    return {
      tgl,
      status: 'libur',
      jam_aktif: [],
      keterangan: 'Libur Rutin Mingguan (Hari Jumat)'
    };
  }

  return {
    tgl,
    status: 'normal',
    jam_aktif: [1, 2, 3, 4, 5, 6, 7],
    keterangan: 'KBM Efektif (7 Jam Pelajaran Penuh)'
  };
}

export async function saveDayAgenda(agenda: KbmDayAgenda): Promise<void> {
  saveLocalAgenda(agenda);
  try {
    await supabase.from('kbm_agenda_hari').upsert([agenda]);
  } catch (err) {
    console.warn('Simpan agenda ke supabase ditunda, tersimpan di local:', err);
  }
}

export async function fetchAllAgendasMonth(year: number, month: number): Promise<Record<string, KbmDayAgenda>> {
  const localMap = getLocalAgendas();
  const result: Record<string, KbmDayAgenda> = { ...localMap };

  const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  try {
    const { data } = await supabase
      .from('kbm_agenda_hari')
      .select('*')
      .gte('tgl', startStr)
      .lte('tgl', endStr);

    if (data) {
      data.forEach(item => {
        result[item.tgl] = item;
        localMap[item.tgl] = item;
      });
      localStorage.setItem(STORAGE_KEYS.AGENDA, JSON.stringify(localMap));
    }
  } catch {
    // gunakan local
  }

  // Lengkapi hari-hari yang belum tercatat di bulan ini
  for (let day = 1; day <= lastDay; day++) {
    const tgl = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (!result[tgl]) {
      const d = new Date(tgl + 'T00:00:00');
      if (d.getDay() === 5) {
        result[tgl] = {
          tgl,
          status: 'libur',
          jam_aktif: [],
          keterangan: 'Libur Rutin Mingguan (Hari Jumat)'
        };
      } else {
        result[tgl] = {
          tgl,
          status: 'normal',
          jam_aktif: [1, 2, 3, 4, 5, 6, 7],
          keterangan: 'KBM Efektif (7 Jam)'
        };
      }
    }
  }

  return result;
}

// ==========================================
// 2. PEMBAGIAN KELAS SISWA: JAM 1-4 vs JAM 5-7
// ==========================================
export function getLocalStudentSplits(): Record<string, KbmStudentSplit> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SPLIT);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalStudentSplit(split: KbmStudentSplit): void {
  const all = getLocalStudentSplits();
  all[split.santri_id] = split;
  localStorage.setItem(STORAGE_KEYS.SPLIT, JSON.stringify(all));
}

export function deleteLocalStudentSplit(santriId: string): void {
  const all = getLocalStudentSplits();
  delete all[santriId];
  localStorage.setItem(STORAGE_KEYS.SPLIT, JSON.stringify(all));
}

export async function fetchAllStudentSplits(): Promise<Record<string, KbmStudentSplit>> {
  const localSplits = getLocalStudentSplits();
  try {
    const { data } = await supabase.from('kbm_santri_split').select('*');
    if (data) {
      const remoteMap: Record<string, KbmStudentSplit> = {};
      data.forEach(item => {
        remoteMap[item.santri_id] = item;
      });
      const merged = { ...localSplits, ...remoteMap };
      localStorage.setItem(STORAGE_KEYS.SPLIT, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // fallback
  }
  return localSplits;
}

export async function saveStudentSplit(split: KbmStudentSplit): Promise<void> {
  saveLocalStudentSplit(split);
  try {
    await supabase.from('kbm_santri_split').upsert([split]);
  } catch (err) {
    console.warn('Gagal simpan split ke supabase, tersimpan di local:', err);
  }
}

export async function deleteStudentSplit(santriId: string): Promise<void> {
  deleteLocalStudentSplit(santriId);
  try {
    await supabase.from('kbm_santri_split').delete().eq('santri_id', santriId);
  } catch (err) {
    console.warn('Gagal hapus split di supabase:', err);
  }
}

/**
 * Menentukan kelas santri pada jam tertentu:
 * Jam 1-4: mengikuti kelas_jam_1_4 (jika ada), jika tidak gunakan santri.kelas
 * Jam 5-7: mengikuti kelas_jam_5_7 (jika ada), jika tidak gunakan santri.kelas
 */
export function getStudentClassForHour(
  santri: Partial<Santri>,
  split: KbmStudentSplit | undefined,
  jamKe: number
): string {
  const defaultKelas = santri.kelas?.trim() || 'Tanpa Kelas';
  if (!split) return defaultKelas;

  if (jamKe <= 4) {
    return split.kelas_jam_1_4?.trim() || defaultKelas;
  } else {
    return split.kelas_jam_5_7?.trim() || defaultKelas;
  }
}

// ==========================================
// 3. ABSENSI HARIAN KBM
// ==========================================
export function getLocalRecords(): Record<string, KbmRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ABSENSI);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalRecords(records: KbmRecord[]): void {
  const all = getLocalRecords();
  records.forEach(r => {
    all[r.id] = r;
  });
  localStorage.setItem(STORAGE_KEYS.ABSENSI, JSON.stringify(all));
}

export async function fetchDayAttendance(tgl: string): Promise<Record<string, KbmRecord>> {
  const localRecords = getLocalRecords();
  const dayRecords: Record<string, KbmRecord> = {};

  // Ambil yang match tgl dari local
  Object.values(localRecords).forEach(r => {
    if (r.tgl === tgl) dayRecords[r.id] = r;
  });

  try {
    const { data } = await supabase
      .from('kbm_absensi')
      .select('*')
      .eq('tgl', tgl);

    if (data) {
      data.forEach(item => {
        dayRecords[item.id] = item;
        localRecords[item.id] = item;
      });
      localStorage.setItem(STORAGE_KEYS.ABSENSI, JSON.stringify(localRecords));
    }
  } catch {
    // gunakan local
  }

  return dayRecords;
}

export async function saveAttendanceRecords(records: KbmRecord[]): Promise<void> {
  if (records.length === 0) return;
  
  // Format nama_santri dengan formatSantriName sesuai aturan GEMINI.md
  const formatted = records.map(r => ({
    ...r,
    nama_santri: formatSantriName(r.nama_santri),
    updated_at: new Date().toISOString()
  }));

  saveLocalRecords(formatted);

  try {
    await supabase.from('kbm_absensi').upsert(formatted);
  } catch (err) {
    console.warn('Gagal sinkron presensi ke supabase, tersimpan lokal:', err);
  }
}

// ==========================================
// 4. REKAP BULANAN & PERHITUNGAN PERSENTASE
// ==========================================
export async function calculateMonthlyRecap(
  year: number,
  month: number,
  santriList: Santri[],
  options: {
    selectedKelas?: string;
    includeSickAndPermitAsAbsent: boolean; // Poin g: Opsi S & I dihitung tidak hadir atau tidak
  }
): Promise<{
  studentRecaps: KbmMonthlyStudentRecap[];
  totalEffectiveHours: number;
  totalActiveDays: number;
  holidaysCount: number;
}> {
  const { selectedKelas = 'all', includeSickAndPermitAsAbsent } = options;

  // 1. Ambil seluruh agenda hari di bulan tersebut
  const agendas = await fetchAllAgendasMonth(year, month);
  
  // Hitung total jam efektif dan hari aktif dalam bulan ini
  let totalEffectiveHours = 0;
  let totalActiveDays = 0;
  let holidaysCount = 0;

  Object.values(agendas).forEach(agenda => {
    if (agenda.status === 'libur') {
      holidaysCount++;
    } else {
      const activeCount = agenda.jam_aktif ? agenda.jam_aktif.length : 7;
      if (activeCount > 0) {
        totalActiveDays++;
        totalEffectiveHours += activeCount;
      } else {
        holidaysCount++;
      }
    }
  });

  // 2. Ambil seluruh data absensi bulan ini
  const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endStr = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const allLocal = getLocalRecords();
  const monthRecords: KbmRecord[] = [];

  Object.values(allLocal).forEach(r => {
    if (r.tgl >= startStr && r.tgl <= endStr) {
      monthRecords.push(r);
    }
  });

  try {
    const { data } = await supabase
      .from('kbm_absensi')
      .select('*')
      .gte('tgl', startStr)
      .lte('tgl', endStr);

    if (data) {
      const map: Record<string, KbmRecord> = {};
      monthRecords.forEach(r => { map[r.id] = r; });
      data.forEach(r => { map[r.id] = r; });
      monthRecords.length = 0;
      monthRecords.push(...Object.values(map));
    }
  } catch {
    // Gunakan local
  }

  // 3. Filter santri sesuai kelas yang diminta
  const filteredSantri = santriList.filter(s => {
    if (s.status && s.status.toLowerCase() !== 'aktif') return false;
    if (selectedKelas === 'all') return true;
    return s.kelas === selectedKelas;
  });

  // Index record berdasarkan santri_id
  const studentRecordsMap: Record<string, KbmRecord[]> = {};
  monthRecords.forEach(r => {
    if (!studentRecordsMap[r.santri_id]) {
      studentRecordsMap[r.santri_id] = [];
    }
    // Pastikan jam yang diabsen adalah jam aktif pada hari tersebut
    const agenda = agendas[r.tgl];
    const isHourActive = agenda ? (agenda.jam_aktif?.includes(r.jam_ke) ?? true) : true;
    if (isHourActive && agenda?.status !== 'libur') {
      studentRecordsMap[r.santri_id].push(r);
    }
  });

  const studentRecaps: KbmMonthlyStudentRecap[] = filteredSantri.map(santri => {
    const records = studentRecordsMap[santri.id] || [];
    
    let hadir = 0;
    let sakit = 0;
    let izin = 0;
    let alpha = 0;

    records.forEach(r => {
      if (r.status === 'H') hadir++;
      else if (r.status === 'S') sakit++;
      else if (r.status === 'I') izin++;
      else if (r.status === 'A') alpha++;
    });

    // Jika santri belum diabsen pada jam tertentu tapi hari itu aktif,
    // apakah defaultnya Hadir jika hari sudah berlalu atau tetap dihitung?
    // Dalam perhitungan presensi:
    // Santri dianggap memiliki jam wajib = totalEffectiveHours
    // Jika ada jam aktif di mana dia tidak terabsen sama sekali, itu bukan alpha otomatis melainkan belum diabsen.
    // Namun untuk persentase kehadiran:
    let persentase = 100;
    if (totalEffectiveHours > 0) {
      if (includeSickAndPermitAsAbsent) {
        // Mode Ketat: S & I ikut dihitung sebagai tidak hadir. Hanya H murni yang dihitung hadir.
        // Kehadiran = (H / Total Jam Wajib) * 100%
        // Atau jika hanya jam yang sudah diabsen: (H / (H + S + I + A)) * 100%
        const totalTercatat = hadir + sakit + izin + alpha;
        const basis = totalTercatat > 0 ? totalTercatat : totalEffectiveHours;
        persentase = Math.round((hadir / basis) * 100);
      } else {
        // Mode Standar (Pondok/Madrasah):
        // S & I adalah dispensasi syar'i, tidak dianggap merusak kehadiran. Hanya Alpha (A) yang mengurangi.
        // Kehadiran = ((H + S + I) / (H + S + I + A)) * 100%
        const totalTercatat = hadir + sakit + izin + alpha;
        if (totalTercatat > 0) {
          persentase = Math.round(((hadir + sakit + izin) / totalTercatat) * 100);
        } else {
          persentase = 100; // belum ada catatan absensi
        }
      }
    }

    persentase = Math.min(100, Math.max(0, persentase));

    let status_evaluasi: KbmMonthlyStudentRecap['status_evaluasi'] = 'Sangat Baik';
    if (persentase >= 95) status_evaluasi = 'Sangat Baik';
    else if (persentase >= 85) status_evaluasi = 'Baik';
    else if (persentase >= 75) status_evaluasi = 'Cukup';
    else if (persentase >= 60) status_evaluasi = 'Perhatian';
    else status_evaluasi = 'Kritis';

    return {
      santri_id: santri.id,
      nama_lengkap: formatSantriName(santri.nama_lengkap),
      nis: santri.nis,
      kelas_utama: santri.kelas || '-',
      total_jam_wajib: totalEffectiveHours,
      hadir,
      sakit,
      izin,
      alpha,
      persentase_kehadiran: persentase,
      status_evaluasi
    };
  });

  // Urutkan berdasarkan persentase terendah atau nama
  studentRecaps.sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap));

  return {
    studentRecaps,
    totalEffectiveHours,
    totalActiveDays,
    holidaysCount
  };
}
