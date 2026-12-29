import { supabase } from '../lib/supabase';
import { formatSantriName } from '../utils/nameFormat';
import { getLocalJadwalSlots } from './jadwalPelajaranService';
import { getSemesterPeriodConfig } from './academicSettingsService';
import type { SemesterType } from '../types/raport';
import type { Santri } from '../types';

export const KBM_HOURS = [1, 2, 3, 4, 5, 6, 7] as const;
export type KbmHour = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type KbmStatus = 'H' | 'T' | 'S' | 'I' | 'A';
export const KBM_STATUS_LIST: KbmStatus[] = ['H', 'T', 'S', 'I', 'A'];

export const STATUS_META: Record<KbmStatus, { label: string; shortLabel: string; desc: string; color: string; badge: string; bg: string }> = {
  H: { label: 'Hadir Tepat Waktu', shortLabel: 'Hadir', desc: 'Siswa hadir tepat waktu', color: 'text-emerald-700', badge: 'bg-emerald-100 text-emerald-800 border-emerald-300', bg: 'bg-emerald-500 hover:bg-emerald-600 text-white' },
  T: { label: 'Terlambat', shortLabel: 'Telat', desc: 'Siswa hadir namun terlambat', color: 'text-violet-700', badge: 'bg-violet-100 text-violet-800 border-violet-300', bg: 'bg-violet-500 hover:bg-violet-600 text-white' },
  S: { label: 'Sakit', shortLabel: 'Sakit', desc: 'Surat sakit / di UKS', color: 'text-amber-700', badge: 'bg-amber-100 text-amber-800 border-amber-300', bg: 'bg-amber-500 hover:bg-amber-600 text-white' },
  I: { label: 'Izin', shortLabel: 'Izin', desc: 'Izin urusan resmi / keluarga', color: 'text-sky-700', badge: 'bg-sky-100 text-sky-800 border-sky-300', bg: 'bg-sky-500 hover:bg-sky-600 text-white' },
  A: { label: 'Alpha', shortLabel: 'Alpha', desc: 'Tanpa keterangan / bolos', color: 'text-rose-700', badge: 'bg-rose-100 text-rose-800 border-rose-300', bg: 'bg-rose-600 hover:bg-rose-700 text-white' }
};

/**
 * Mengecek apakah santri memiliki tag kelas valid (Kelas 7 sampai Kelas 12).
 */
export function hasValidKelasTag7To12(santri: Partial<Santri>): boolean {
  const combined = `${santri.kelas || ''} ${santri.asrama || ''}`;
  const match = combined.match(/\b(?:kelas\s*)?(7|8|9|10|11|12)\b/i);
  if (match) return true;
  // Cek angka romawi kelas VII-XII
  return /\b(?:kelas\s*)?(VII|VIII|IX|X|XI|XII)\b/i.test(combined);
}

/**
 * Mengambil nomor tingkat kelas (7..12) untuk pengurutan kelas.
 */
export function extractKelasSortRank(kelasStr?: string | null): number {
  if (!kelasStr) return 999;
  const s = kelasStr.toUpperCase();
  const numMatch = s.match(/\b(7|8|9|10|11|12)\b/);
  let level = 99;
  if (numMatch) {
    level = parseInt(numMatch[1], 10);
  } else if (/\bXII\b/.test(s)) level = 12;
  else if (/\bXI\b/.test(s)) level = 11;
  else if (/\bIX\b/.test(s)) level = 9;
  else if (/\bVIII\b/.test(s)) level = 8;
  else if (/\bVII\b/.test(s)) level = 7;
  else if (/\bX\b/.test(s)) level = 10;

  const genderOffset = s.includes('PUTRI') || /\b\d+B\b/.test(s) ? 1 : 0;
  return level * 10 + genderOffset;
}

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

export interface KbmStatusDetailItem {
  tgl: string;
  jam_ke: number;
  kelas?: string;
  recorded_by?: string;
  updated_at?: string;
}

export interface KbmMonthlyStudentRecap {
  santri_id: string;
  nama_lengkap: string;
  nis: string | null;
  kelas_utama: string;
  total_jam_wajib: number;
  hadir: number;
  terlambat: number;
  sakit: number;
  izin: number;
  alpha: number;
  persentase_kehadiran: number;
  status_evaluasi: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perhatian' | 'Kritis';
  details_by_status?: Record<KbmStatus, KbmStatusDetailItem[]>;
}

export interface KbmDailyTrendPoint {
  tgl: string;
  hadir: number;
  terlambat: number;
  sakit: number;
  izin: number;
  alpha: number;
  total: number;
  persentase: number;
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
    const { error } = await supabase.from('kbm_agenda_hari').upsert([agenda]);
    if (error) console.warn('Simpan agenda ke Supabase gagal (tersimpan di lokal):', error.message);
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
    const { error } = await supabase.from('kbm_santri_split').upsert([split]);
    if (error) console.warn('Gagal simpan split ke Supabase (tersimpan di lokal):', error.message);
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
    const { error } = await supabase.from('kbm_absensi').upsert(formatted);
    if (error) console.warn('Gagal sinkron presensi ke Supabase (tersimpan lokal):', error.message);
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
  dailyTrends: KbmDailyTrendPoint[];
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
    const pageSize = 1000;
    const fetchedRemote: KbmRecord[] = [];
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from('kbm_absensi')
        .select('*')
        .gte('tgl', startStr)
        .lte('tgl', endStr)
        .range(from, from + pageSize - 1);
      if (error || !data || data.length === 0) break;
      fetchedRemote.push(...(data as KbmRecord[]));
      if (data.length < pageSize) break;
    }

    if (fetchedRemote.length > 0) {
      const map: Record<string, KbmRecord> = {};
      monthRecords.forEach(r => { map[r.id] = r; });
      fetchedRemote.forEach(r => { map[r.id] = r; });
      monthRecords.length = 0;
      monthRecords.push(...Object.values(map));
    }
  } catch {
    // Gunakan local
  }

  // 3. Filter santri sesuai kelas yang diminta (Hanya santri yang memiliki tag kelas 7-12, dukung tag & split)
  const splitsMap = await fetchAllStudentSplits();
  const normKelasTarget = selectedKelas.trim().toLowerCase();
  const filteredSantri = santriList.filter(s => {
    if (s.status && s.status.toLowerCase() !== 'aktif') return false;
    if (!hasValidKelasTag7To12(s)) return false;
    if (selectedKelas === 'all') return true;
    const split = splitsMap[s.id];
    const directMatch = (s.kelas || '').trim().toLowerCase() === normKelasTarget;
    const tagMatch = (s.asrama || '')
      .split(',')
      .some(t => t.trim().toLowerCase() === normKelasTarget);
    const splitMatch = Boolean(
      split &&
      (split.kelas_jam_1_4?.trim().toLowerCase() === normKelasTarget ||
        split.kelas_jam_5_7?.trim().toLowerCase() === normKelasTarget)
    );
    return directMatch || tagMatch || splitMatch;
  });

  const allowedSantriIds = new Set(filteredSantri.map(s => s.id));

  // Index record berdasarkan santri_id & kumpulkan trend harian
  const studentRecordsMap: Record<string, KbmRecord[]> = {};
  const dailyMap: Record<string, { hadir: number; terlambat: number; sakit: number; izin: number; alpha: number }> = {};

  monthRecords.forEach(r => {
    const agenda = agendas[r.tgl];
    const isHourActive = agenda ? (agenda.jam_aktif?.includes(r.jam_ke) ?? true) : true;
    if (!isHourActive || agenda?.status === 'libur') return;

    if (!studentRecordsMap[r.santri_id]) {
      studentRecordsMap[r.santri_id] = [];
    }
    studentRecordsMap[r.santri_id].push(r);

    if (allowedSantriIds.has(r.santri_id)) {
      if (!dailyMap[r.tgl]) {
        dailyMap[r.tgl] = { hadir: 0, terlambat: 0, sakit: 0, izin: 0, alpha: 0 };
      }
      if (r.status === 'H') dailyMap[r.tgl].hadir++;
      else if (r.status === 'T') dailyMap[r.tgl].terlambat++;
      else if (r.status === 'S') dailyMap[r.tgl].sakit++;
      else if (r.status === 'I') dailyMap[r.tgl].izin++;
      else if (r.status === 'A') dailyMap[r.tgl].alpha++;
    }
  });

  const studentRecaps: KbmMonthlyStudentRecap[] = filteredSantri.map(santri => {
    const records = studentRecordsMap[santri.id] || [];

    let hadir = 0;
    let terlambat = 0;
    let sakit = 0;
    let izin = 0;
    let alpha = 0;

    const details_by_status: Record<KbmStatus, KbmStatusDetailItem[]> = {
      H: [],
      T: [],
      S: [],
      I: [],
      A: []
    };

    records.forEach(r => {
      const detail: KbmStatusDetailItem = {
        tgl: r.tgl,
        jam_ke: r.jam_ke,
        kelas: r.kelas,
        recorded_by: r.recorded_by,
        updated_at: r.updated_at
      };
      if (r.status === 'H') {
        hadir++;
        details_by_status.H.push(detail);
      } else if (r.status === 'T') {
        terlambat++;
        details_by_status.T.push(detail);
      } else if (r.status === 'S') {
        sakit++;
        details_by_status.S.push(detail);
      } else if (r.status === 'I') {
        izin++;
        details_by_status.I.push(detail);
      } else if (r.status === 'A') {
        alpha++;
        details_by_status.A.push(detail);
      }
    });

    (['H', 'T', 'S', 'I', 'A'] as KbmStatus[]).forEach(st => {
      details_by_status[st].sort((a, b) => a.tgl.localeCompare(b.tgl) || a.jam_ke - b.jam_ke);
    });

    const totalPresent = hadir + terlambat;
    let persentase = 100;
    if (totalEffectiveHours > 0) {
      const totalTercatat = hadir + terlambat + sakit + izin + alpha;
      if (includeSickAndPermitAsAbsent) {
        const basis = totalTercatat > 0 ? totalTercatat : totalEffectiveHours;
        persentase = Math.round((totalPresent / basis) * 100);
      } else {
        if (totalTercatat > 0) {
          persentase = Math.round(((totalPresent + sakit + izin) / totalTercatat) * 100);
        } else {
          persentase = 100;
        }
      }
    }

    persentase = Math.min(100, Math.max(0, persentase));

    let status_evaluasi: KbmMonthlyStudentRecap['status_evaluasi'];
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
      terlambat,
      sakit,
      izin,
      alpha,
      persentase_kehadiran: persentase,
      status_evaluasi,
      details_by_status
    };
  });

  // Urutkan default berdasarkan kelas lalu abjad
  studentRecaps.sort((a, b) => {
    const rankDiff = extractKelasSortRank(a.kelas_utama) - extractKelasSortRank(b.kelas_utama);
    if (rankDiff !== 0) return rankDiff;
    return a.nama_lengkap.localeCompare(b.nama_lengkap, 'id');
  });

  const dailyTrends: KbmDailyTrendPoint[] = Object.keys(dailyMap)
    .sort()
    .map(tgl => {
      const d = dailyMap[tgl];
      const total = d.hadir + d.terlambat + d.sakit + d.izin + d.alpha;
      const present = d.hadir + d.terlambat;
      const persentase = total > 0 ? Math.round((present / total) * 100) : 0;
      return { tgl, ...d, total, persentase };
    });

  return {
    studentRecaps,
    totalEffectiveHours,
    totalActiveDays,
    holidaysCount,
    dailyTrends
  };
}

/**
 * Mengambil seluruh record absensi KBM dalam rentang tanggal tertentu (Supabase + Local fallback).
 */
export async function fetchAttendanceRange(startDate: string, endDate: string): Promise<KbmRecord[]> {
  const map: Record<string, KbmRecord> = {};
  const local = getLocalRecords();
  Object.values(local).forEach(r => {
    if (r.tgl >= startDate && r.tgl <= endDate) {
      map[r.id] = r;
    }
  });

  try {
    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('kbm_absensi')
        .select('*')
        .gte('tgl', startDate)
        .lte('tgl', endDate)
        .range(from, from + pageSize - 1);
      if (error || !data || data.length === 0) break;
      data.forEach((r: any) => {
        map[r.id] = r;
      });
      if (data.length < pageSize) break;
      from += pageSize;
    }
  } catch {
    // gunakan lokal
  }

  return Object.values(map);
}

function normalizeKelasLevelToken(kelasStr: string): string {
  const s = (kelasStr || '').toUpperCase();
  if (/\b12\b|\bXII\b/.test(s)) return '12';
  if (/\b11\b|\bXI\b/.test(s)) return '11';
  if (/\b10\b|\bX\b/.test(s)) return '10';
  if (/\b9\b|\bIX\b/.test(s)) return '9';
  if (/\b8\b|\bVIII\b/.test(s)) return '8';
  if (/\b7\b|\bVII\b/.test(s)) return '7';
  return s.trim();
}

/**
 * Menghitung persentase kehadiran santri khusus pada jam pelajaran mata pelajaran tertentu
 * selama rentang semester aktif (untuk otomatis mengisi kolom Kehadiran di Input Nilai Guru Mapel).
 */
export async function computeSubjectAttendancePercentages(params: {
  kelas: string;
  namaMapel: string;
  tahunAjaran: string;
  semester: SemesterType;
  studentIds: string[];
}): Promise<Record<string, { persen: number; hadir: number; total: number; matchedSlots: boolean }>> {
  const { kelas, namaMapel, tahunAjaran, semester, studentIds } = params;
  const result: Record<string, { persen: number; hadir: number; total: number; matchedSlots: boolean }> = {};
  if (studentIds.length === 0) return result;

  const periodCfg = getSemesterPeriodConfig(tahunAjaran, semester);
  const allRecords = await fetchAttendanceRange(periodCfg.periode_mulai, periodCfg.periode_selesai);
  const idSet = new Set(studentIds);
  const studentRecords = allRecords.filter(r => idSet.has(r.santri_id));

  // Cari slot jadwal (hari + jam_ke) yang sesuai dengan mata pelajaran & kelas
  const slots = getLocalJadwalSlots();
  const targetLevel = normalizeKelasLevelToken(kelas);
  const targetMapelNorm = namaMapel.trim().toLowerCase();

  const matchingSlotKeys = new Set<string>();
  slots.forEach(sl => {
    const slMapel = (sl.nama_mapel || '').trim().toLowerCase();
    const slLevel = normalizeKelasLevelToken(sl.kelas || '');
    const mapelMatches =
      slMapel === targetMapelNorm ||
      (slMapel && targetMapelNorm && (slMapel.includes(targetMapelNorm) || targetMapelNorm.includes(slMapel)));
    const kelasMatches = !targetLevel || !slLevel || slLevel === targetLevel;
    if (mapelMatches && kelasMatches) {
      matchingSlotKeys.add(`${sl.hari.toLowerCase()}_${sl.jam_ke}`);
    }
  });

  const byStudentAll: Record<string, KbmRecord[]> = {};
  const byStudentSubject: Record<string, KbmRecord[]> = {};

  studentRecords.forEach(r => {
    if (!byStudentAll[r.santri_id]) byStudentAll[r.santri_id] = [];
    byStudentAll[r.santri_id].push(r);

    if (matchingSlotKeys.size > 0) {
      const d = new Date(r.tgl + 'T00:00:00');
      const dayName = getIndonesianDayName(d).toLowerCase();
      if (matchingSlotKeys.has(`${dayName}_${r.jam_ke}`)) {
        if (!byStudentSubject[r.santri_id]) byStudentSubject[r.santri_id] = [];
        byStudentSubject[r.santri_id].push(r);
      }
    }
  });

  studentIds.forEach(sid => {
    const subjRecs = byStudentSubject[sid] || [];
    const fallbackRecs = byStudentAll[sid] || [];
    const chosen = subjRecs.length > 0 ? subjRecs : fallbackRecs;
    const total = chosen.length;
    if (total === 0) return;
    const hadirCount = chosen.filter(r => r.status === 'H' || r.status === 'T').length;
    result[sid] = {
      persen: Math.round((hadirCount / total) * 100),
      hadir: hadirCount,
      total,
      matchedSlots: subjRecs.length > 0
    };
  });

  return result;
}
