import { supabase } from '../lib/supabase';
import { isSlotMatchingClass } from '../utils/classMapping';
import { DEFAULT_MAPEL_RAPORT } from '../data/initialRaportData';
import {
  INITIAL_MASTER_GURU,
  INITIAL_MASTER_MAPEL,
  INITIAL_JADWAL_SLOTS,
  INITIAL_BEBAN_MENGAJAR
} from '../data/initialJadwalData';
import {
  type DayOfWeek,
  type MasterGuru,
  type MasterGuruMapel,
  type JadwalSlot,
  type BebanMengajarGuru,
  type ConflictInfo,
  type AbsensiGuruRecord,
  type IzinGuruRecord,
  type ImportPreviewItem,
  KBM_DAYS,
  KBM_CLASSES,
  KBM_HOURS_DEF
} from '../types/jadwal';

const STORAGE_KEYS = {
  GURU: 'santriva_jadwal_master_guru',
  MAPEL: 'santriva_jadwal_master_mapel',
  SLOTS: 'santriva_jadwal_slots',
  BEBAN: 'santriva_jadwal_beban_mengajar',
  ABSENSI_GURU: 'santriva_absensi_guru_records',
  IZIN_GURU: 'santriva_izin_guru_records',
  CURRENT_PERIOD: 'santriva_jadwal_current_period'
};

// ==========================================
// 1. MASTER GURU SERVICE
// ==========================================
export function getLocalMasterGuru(): MasterGuru[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.GURU);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Gagal membaca master guru local:', e);
  }
  // Fallback initial
  localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(INITIAL_MASTER_GURU));
  return INITIAL_MASTER_GURU;
}

export function saveLocalMasterGuru(list: MasterGuru[]): void {
  localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(list));
}

export async function fetchMasterGuru(): Promise<MasterGuru[]> {
  const local = getLocalMasterGuru();
  try {
    const { data, error } = await supabase.from('master_guru').select('*').order('kode');
    if (!error && data && data.length > 0) {
      saveLocalMasterGuru(data);
      return data;
    }
  } catch {
    // Abaikan jika tabel supabase belum dibuat, gunakan local
  }
  return local;
}

export async function saveMasterGuruItem(guru: MasterGuru): Promise<void> {
  const list = getLocalMasterGuru();
  const idx = list.findIndex(g => g.id === guru.id || g.kode === guru.kode);
  if (idx >= 0) {
    list[idx] = { ...guru };
  } else {
    list.push(guru);
  }
  saveLocalMasterGuru(list);

  try {
    await supabase.from('master_guru').upsert([guru]);
  } catch {
    // fallback local
  }
}

export async function deleteMasterGuruItem(id: string): Promise<void> {
  const list = getLocalMasterGuru().filter(g => g.id !== id);
  saveLocalMasterGuru(list);

  try {
    await supabase.from('master_guru').delete().eq('id', id);
  } catch {
    // fallback local
  }
}

// ==========================================
// 2. MASTER MAPEL PER GURU
// ==========================================
export function getLocalMasterMapel(): MasterGuruMapel[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MAPEL);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Gagal membaca master mapel local:', e);
  }
  localStorage.setItem(STORAGE_KEYS.MAPEL, JSON.stringify(INITIAL_MASTER_MAPEL));
  return INITIAL_MASTER_MAPEL;
}

export function saveLocalMasterMapel(list: MasterGuruMapel[]): void {
  localStorage.setItem(STORAGE_KEYS.MAPEL, JSON.stringify(list));
}

export async function fetchMasterMapel(): Promise<MasterGuruMapel[]> {
  const local = getLocalMasterMapel();
  try {
    const { data, error } = await supabase.from('master_guru_mapel').select('*');
    if (!error && data && data.length > 0) {
      saveLocalMasterMapel(data);
      return data;
    }
  } catch {
    // fallback local
  }
  return local;
}

export async function saveMasterMapelItem(item: MasterGuruMapel): Promise<void> {
  const list = getLocalMasterMapel();
  const idx = list.findIndex(m => m.id === item.id || (m.kode_guru === item.kode_guru && m.index_mapel === item.index_mapel));
  if (idx >= 0) {
    list[idx] = { ...item };
  } else {
    list.push(item);
  }
  saveLocalMasterMapel(list);

  try {
    await supabase.from('master_guru_mapel').upsert([item]);
  } catch {
    // fallback local
  }
}

export async function deleteMasterMapelItem(id: string): Promise<void> {
  const list = getLocalMasterMapel().filter(m => m.id !== id);
  saveLocalMasterMapel(list);

  try {
    await supabase.from('master_guru_mapel').delete().eq('id', id);
  } catch {
    // fallback local
  }
}

// ==========================================
// 3. JADWAL SLOTS CRUD & PERIODE
// ==========================================
export function getLocalJadwalSlots(): JadwalSlot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SLOTS);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Gagal membaca jadwal slots local:', e);
  }
  localStorage.setItem(STORAGE_KEYS.SLOTS, JSON.stringify(INITIAL_JADWAL_SLOTS));
  return INITIAL_JADWAL_SLOTS;
}

export function saveLocalJadwalSlots(slots: JadwalSlot[]): void {
  localStorage.setItem(STORAGE_KEYS.SLOTS, JSON.stringify(slots));
}

export async function fetchJadwalSlots(tahunAjaran?: string, semester?: 'Ganjil' | 'Genap'): Promise<JadwalSlot[]> {
  const local = getLocalJadwalSlots();
  try {
    let q = supabase.from('jadwal_pelajaran').select('*');
    if (tahunAjaran) q = q.eq('tahun_ajaran', tahunAjaran);
    if (semester) q = q.eq('semester', semester);
    const { data, error } = await q;
    if (!error && data && data.length > 0) {
      // gabungkan ke local
      const mergedMap = new Map<string, JadwalSlot>();
      local.forEach(s => mergedMap.set(s.id, s));
      data.forEach((s: JadwalSlot) => mergedMap.set(s.id, s));
      const res = Array.from(mergedMap.values());
      saveLocalJadwalSlots(res);
      return tahunAjaran ? res.filter(s => s.tahun_ajaran === tahunAjaran && (!semester || s.semester === semester)) : res;
    }
  } catch {
    // fallback local
  }

  if (tahunAjaran) {
    return local.filter(s => s.tahun_ajaran === tahunAjaran && (!semester || s.semester === semester));
  }
  return local;
}

export async function saveSingleJadwalSlot(slot: JadwalSlot): Promise<void> {
  const all = getLocalJadwalSlots();
  const idx = all.findIndex(s => s.id === slot.id || (
    s.tahun_ajaran === slot.tahun_ajaran &&
    s.semester === slot.semester &&
    s.hari === slot.hari &&
    s.jam_ke === slot.jam_ke &&
    s.kelas === slot.kelas
  ));

  const updatedSlot = {
    ...slot,
    updated_at: new Date().toISOString()
  };

  if (idx >= 0) {
    all[idx] = updatedSlot;
  } else {
    all.push(updatedSlot);
  }
  saveLocalJadwalSlots(all);

  try {
    await supabase.from('jadwal_pelajaran').upsert([updatedSlot]);
  } catch {
    // fallback local
  }
}

export async function saveBulkJadwalSlots(slots: JadwalSlot[]): Promise<void> {
  const all = getLocalJadwalSlots();
  const map = new Map<string, JadwalSlot>();
  all.forEach(s => map.set(s.id, s));
  slots.forEach(s => {
    map.set(s.id, { ...s, updated_at: new Date().toISOString() });
  });

  const merged = Array.from(map.values());
  saveLocalJadwalSlots(merged);

  try {
    await supabase.from('jadwal_pelajaran').upsert(slots);
  } catch {
    // fallback local
  }
}

export async function deleteSingleJadwalSlot(slotId: string): Promise<void> {
  const all = getLocalJadwalSlots().filter(s => s.id !== slotId);
  saveLocalJadwalSlots(all);

  try {
    await supabase.from('jadwal_pelajaran').delete().eq('id', slotId);
  } catch {
    // fallback local
  }
}

export function resetJadwalToInitial(): JadwalSlot[] {
  localStorage.setItem(STORAGE_KEYS.SLOTS, JSON.stringify(INITIAL_JADWAL_SLOTS));
  localStorage.setItem(STORAGE_KEYS.GURU, JSON.stringify(INITIAL_MASTER_GURU));
  localStorage.setItem(STORAGE_KEYS.MAPEL, JSON.stringify(INITIAL_MASTER_MAPEL));
  localStorage.setItem(STORAGE_KEYS.BEBAN, JSON.stringify(INITIAL_BEBAN_MENGAJAR));
  return INITIAL_JADWAL_SLOTS;
}

// ==========================================
// 4. DUPLIKASI JADWAL KE TAHUN AJARAN / SEMESTER BARU (PERENCANAAN)
// ==========================================
export function duplicateJadwalToNewPeriod(
  targetTahunAjaran: string,
  targetSemester: 'Ganjil' | 'Genap',
  sourceSlots: JadwalSlot[]
): JadwalSlot[] {
  const duplicated: JadwalSlot[] = sourceSlots.map(slot => {
    const newId = `${targetTahunAjaran}_${targetSemester}_${slot.hari}_${slot.jam_ke}_${slot.kelas.replace(' ', '_')}`;
    return {
      ...slot,
      id: newId,
      tahun_ajaran: targetTahunAjaran,
      semester: targetSemester,
      updated_at: new Date().toISOString()
    };
  });

  saveBulkJadwalSlots(duplicated);
  return duplicated;
}

// ==========================================
// 5. DETEKSI BENTROK & KONFLIK JADWAL (CONFLICT DETECTOR)
// ==========================================
export function detectScheduleConflicts(slots: JadwalSlot[], teachers: MasterGuru[]): ConflictInfo[] {
  const conflicts: ConflictInfo[] = [];
  const teacherMap = new Map<string, MasterGuru>();
  teachers.forEach(t => teacherMap.set(t.kode.toUpperCase(), t));

  // 1. Cek bentrok jam: Guru yang sama mengajar di lebih dari 1 kelas pada hari dan jam_ke yang sama
  // Kecuali jika kelas tersebut memang di-set KBM bersama (misal IX A dan IX B)
  const slotGroups = new Map<string, JadwalSlot[]>();

  slots.forEach(slot => {
    if (!slot.kode_guru || slot.kode_guru === '-' || slot.kode_guru.trim() === '') return;
    const key = `${slot.hari}_jam${slot.jam_ke}_${slot.kode_guru.toUpperCase()}`;
    const group = slotGroups.get(key) || [];
    group.push(slot);
    slotGroups.set(key, group);
  });

  slotGroups.forEach((groupSlots, _key) => {
    if (groupSlots.length > 1) {
      // Cek apakah ini KBM bersama yang sah (contoh: IX A dan IX B sama-sama kode slotnya)
      const isAllowedMerged = groupSlots.every(s => s.is_kbm_bersama) ||
        (groupSlots.length === 2 && 
         ((groupSlots[0].kelas === 'IX A' && groupSlots[1].kelas === 'IX B') ||
          (groupSlots[0].kelas === 'IX B' && groupSlots[1].kelas === 'IX A')) &&
         groupSlots[0].kode_slot === groupSlots[1].kode_slot);

      if (!isAllowedMerged) {
        const classNames = groupSlots.map(s => s.kelas).join(' & ');
        const slot0 = groupSlots[0];
        conflicts.push({
          type: 'bentrok_guru',
          severity: 'error',
          slotId: slot0.id,
          relatedSlotId: groupSlots[1]?.id,
          message: `Guru ${slot0.nama_guru} (${slot0.kode_guru}) terjadwal mengajar bentrok di kelas ${classNames} pada hari ${slot0.hari} jam ke-${slot0.jam_ke}.`
        });
      }
    }
  });

  // 2. Cek ketersediaan hari mengajar guru
  slots.forEach(slot => {
    if (!slot.kode_guru) return;
    const teacher = teacherMap.get(slot.kode_guru.toUpperCase());
    if (!teacher || !teacher.hari_mengajar) return;

    const avail = teacher.hari_mengajar.toLowerCase();
    const day = slot.hari.toLowerCase();

    let dayAllowed = true;
    if (avail.includes('full')) {
      dayAllowed = true;
    } else if (avail.includes('selain')) {
      // Misal: "Selain Senin & Kamis" atau "Selain Selasa"
      if (avail.includes(day)) {
        dayAllowed = false;
      }
    } else {
      // Misal: "Selasa, Rabu, Kamis" atau "Sabtu & Senin"
      if (!avail.includes(day)) {
        dayAllowed = false;
      }
    }

    if (!dayAllowed) {
      conflicts.push({
        type: 'luar_ketersediaan_hari',
        severity: 'warning',
        slotId: slot.id,
        message: `Guru ${slot.nama_guru} (${slot.kode_guru}) terjadwal di hari ${slot.hari}, padahal kesediaan hari mengajar guru adalah: "${teacher.hari_mengajar}".`
      });
    }

    // 3. Cek ketersediaan jam mengajar guru (misal "3 sd 4", "1 sd 4", "5 sd 7")
    if (teacher.waktu_mengajar && !teacher.waktu_mengajar.toLowerCase().includes('full')) {
      const waktuStr = teacher.waktu_mengajar.toLowerCase();
      const matchRange = waktuStr.match(/(\d+)\s*sd\s*(\d+)/);
      if (matchRange) {
        const minHour = parseInt(matchRange[1], 10);
        const maxHour = parseInt(matchRange[2], 10);
        if (slot.jam_ke < minHour || slot.jam_ke > maxHour) {
          conflicts.push({
            type: 'luar_ketersediaan_jam',
            severity: 'warning',
            slotId: slot.id,
            message: `Guru ${slot.nama_guru} (${slot.kode_guru}) terjadwal pada jam ke-${slot.jam_ke}, namun waktu kesediaannya hanya jam ${minHour} sd ${maxHour}.`
          });
        }
      }
    }
  });

  return conflicts;
}

// ==========================================
// 6. BEBAN MENGAJAR & REKAPITULASI
// ==========================================
export function getBebanMengajar(): BebanMengajarGuru[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.BEBAN);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Gagal membaca beban mengajar:', e);
  }
  return INITIAL_BEBAN_MENGAJAR;
}

export function saveBebanMengajar(list: BebanMengajarGuru[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.BEBAN, JSON.stringify(list));
  } catch (e) {
    console.warn('Gagal menyimpan beban mengajar:', e);
  }
}

export async function saveSingleBebanMengajarItem(item: BebanMengajarGuru): Promise<void> {
  const list = getBebanMengajar();
  const idx = list.findIndex(b => b.kode.toUpperCase() === item.kode.toUpperCase());
  if (idx >= 0) {
    list[idx] = item;
  } else {
    list.push(item);
  }
  saveBebanMengajar(list);
}

export function calculateRealtimeTeacherLoad(slots: JadwalSlot[], teachers: MasterGuru[]): Array<{
  kode: string;
  nama: string;
  totalJamTerjadwal: number;
  classes: string[];
  slotsCount: number;
}> {
  const result: Record<string, { totalJam: number; classes: Set<string>; count: number }> = {};

  teachers.forEach(t => {
    result[t.kode.toUpperCase()] = { totalJam: 0, classes: new Set(), count: 0 };
  });

  slots.forEach(s => {
    const code = s.kode_guru ? s.kode_guru.toUpperCase() : '';
    if (!code) return;
    if (!result[code]) {
      result[code] = { totalJam: 0, classes: new Set(), count: 0 };
    }
    result[code].totalJam += 1;
    result[code].count += 1;
    result[code].classes.add(s.kelas);
  });

  return teachers.map(t => {
    const info = result[t.kode.toUpperCase()] || { totalJam: 0, classes: new Set(), count: 0 };
    return {
      kode: t.kode,
      nama: t.nama_guru,
      totalJamTerjadwal: info.totalJam,
      classes: Array.from(info.classes),
      slotsCount: info.count
    };
  });
}

// ==========================================
// 7. EXPORT JADWAL KE EXCEL (.XLSX)
// ==========================================
export async function exportJadwalToExcel(slots: JadwalSlot[], teachers: MasterGuru[], tahunAjaran = '2026/2027'): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  // SHEET 1: Matriks Jadwal Pelajaran (Format Mirip Dokumen Asli Daruttauhid)
  const rowsSheet1: any[][] = [];
  rowsSheet1.push(['JADWAL PELAJARAN MTS-MA. TERPADU DARUTTAUHID JEPARA']);
  rowsSheet1.push([`Tahun Ajaran ${tahunAjaran}`]);
  rowsSheet1.push([]);

  // Loop setiap pasangan 2 hari (Sabtu-Ahad, Senin-Selasa, Rabu-Kamis)
  const dayPairs: [DayOfWeek, DayOfWeek][] = [
    ['Sabtu', 'Ahad'],
    ['Senin', 'Selasa'],
    ['Rabu', 'Kamis']
  ];

  dayPairs.forEach(([day1, day2]) => {
    rowsSheet1.push(['WAKTU', day1.toUpperCase(), '', '', '', '', '', '', '', day2.toUpperCase(), '', '', '', '', '', '', 'KETERANGAN']);
    rowsSheet1.push([
      '',
      ...KBM_CLASSES,
      '',
      ...KBM_CLASSES,
      ''
    ]);

    for (let hIdx = 0; hIdx < 7; hIdx++) {
      const jamKe = hIdx + 1;
      const hourDef = KBM_HOURS_DEF[hIdx];

      // Sisipkan baris istirahat setelah jam 4
      if (jamKe === 5) {
        rowsSheet1.push(['09.55-10.15', 'ISTIRAHAT', '', '', '', '', '', '', '', 'ISTIRAHAT', '', '', '', '', '', '']);
      }

      const day1Slots = KBM_CLASSES.map(cls => {
        const s = slots.find(item => item.hari === day1 && item.jam_ke === jamKe && item.kelas === cls);
        return s ? s.kode_slot : '';
      });

      const day2Slots = KBM_CLASSES.map(cls => {
        const s = slots.find(item => item.hari === day2 && item.jam_ke === jamKe && item.kelas === cls);
        return s ? s.kode_slot : '';
      });

      let note = '';
      if (jamKe === 1 && day1 === 'Sabtu') note = 'Warna hijau menunjukkan kelas A dan B KBM bersama.';

      rowsSheet1.push([
        hourDef.waktu,
        ...day1Slots,
        '',
        ...day2Slots,
        note
      ]);
    }

    rowsSheet1.push(['', 'DHUHUR BERJAMAAH', '', '', '', '', '', '', '', 'DHUHUR BERJAMAAH', '', '', '', '', '', '']);
    rowsSheet1.push([]);
  });

  const ws1 = XLSX.utils.aoa_to_sheet(rowsSheet1);
  XLSX.utils.book_append_sheet(wb, ws1, 'Jadwal Pelajaran');

  // SHEET 2: KODE GURU & MAPEL
  const rowsSheet2: any[][] = [
    ['KODE GURU & MATA PELAJARAN YANG DIAMPU'],
    [`MTS-MA TERPADU DARUTTAUHID JEPARA - TA ${tahunAjaran}`],
    [],
    ['NO', 'KODE', 'NAMA GURU', 'HARI MENGAJAR', 'WAKTU MENGAJAR', 'MAPEL YANG DIAMPU']
  ];

  const mapelMap = new Map<string, string[]>();
  INITIAL_MASTER_MAPEL.forEach(m => {
    const list = mapelMap.get(m.kode_guru.toUpperCase()) || [];
    list.push(`${m.index_mapel}. ${m.nama_mapel}`);
    mapelMap.set(m.kode_guru.toUpperCase(), list);
  });

  teachers.forEach((t, i) => {
    const mapels = mapelMap.get(t.kode.toUpperCase()) || [];
    rowsSheet2.push([
      i + 1,
      t.kode,
      t.nama_guru,
      t.hari_mengajar,
      t.waktu_mengajar,
      mapels.join(', ')
    ]);
  });

  const ws2 = XLSX.utils.aoa_to_sheet(rowsSheet2);
  XLSX.utils.book_append_sheet(wb, ws2, 'Kode Guru & Mapel');

  // SHEET 3: TABULAR DATA JADWAL (Mudah di-filter & diproses data analyst)
  const rowsSheet3: any[][] = [
    ['TAHUN AJARAN', 'SEMESTER', 'HARI', 'JAM KE', 'WAKTU', 'KELAS', 'KODE SLOT', 'KODE GURU', 'INDEX MAPEL', 'NAMA GURU', 'MATA PELAJARAN', 'KBM BERSAMA']
  ];

  slots.forEach(s => {
    rowsSheet3.push([
      s.tahun_ajaran,
      s.semester,
      s.hari,
      s.jam_ke,
      s.waktu,
      s.kelas,
      s.kode_slot,
      s.kode_guru,
      s.index_mapel,
      s.nama_guru,
      s.nama_mapel,
      s.is_kbm_bersama ? 'Ya' : 'Tidak'
    ]);
  });

  const ws3 = XLSX.utils.aoa_to_sheet(rowsSheet3);
  XLSX.utils.book_append_sheet(wb, ws3, 'Data Flat Jadwal');

  // Trigger Download File Excel
  const safeFilename = `Jadwal_Pelajaran_Daruttauhid_${tahunAjaran.replace('/', '_')}.xlsx`;
  XLSX.writeFile(wb, safeFilename);
}

// Download Template Excel Kosong untuk Import
export async function downloadJadwalTemplateExcel(): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const templateRows: any[][] = [
    ['Petunjuk:', 'Isi kolom HARI (Sabtu, Ahad, Senin, Selasa, Rabu, Kamis), JAM KE (1-7), KELAS (VII, VIII, IX A, IX B, X, XI, XII), KODE GURU (cth: MM, DD, AA), dan INDEX MAPEL (1, 2, dll).'],
    [],
    ['HARI', 'JAM KE', 'KELAS', 'KODE SLOT', 'KODE GURU', 'INDEX MAPEL', 'MATA PELAJARAN', 'NAMA GURU', 'KBM BERSAMA (Ya/Tidak)'],
    ['Sabtu', 1, 'VII', 'MM2', 'MM', 2, 'Akhlak', 'Ustadz Muhammad Arkanuddin', 'Tidak'],
    ['Sabtu', 1, 'VIII', 'TT1', 'TT', 1, 'Arabiyyah Dalwa', 'Ustadz Yazid Busthomi', 'Tidak'],
    ['Sabtu', 1, 'IX A', 'OO3', 'OO', 3, 'Al I\'rob', 'Ustadz Imaduddin Akmal', 'Tidak'],
    ['Sabtu', 1, 'IX B', 'DD3', 'DD', 3, 'Shorof', 'Agus Muhammad Daqiqul Fahmi, S.Ag.', 'Tidak'],
    ['Sabtu', 3, 'IX A', 'U1', 'U', 1, 'Fikih Pesantren', 'KH. Abdurrohman Jauhari, S.Psi', 'Ya'],
    ['Sabtu', 3, 'IX B', 'U1', 'U', 1, 'Fikih Pesantren', 'KH. Abdurrohman Jauhari, S.Psi', 'Ya']
  ];

  const ws = XLSX.utils.aoa_to_sheet(templateRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Template Import Jadwal');
  XLSX.writeFile(wb, 'Template_Import_Jadwal_Santriva.xlsx');
}

// ==========================================
// 8. PARSER & IMPORTER EXCEL/CSV CERDAS
// ==========================================
export async function parseExcelJadwal(
  file: File,
  knownTeachers: MasterGuru[],
  knownMapels: MasterGuruMapel[],
  tahunAjaran = '2026/2027',
  semester: 'Ganjil' | 'Genap' = 'Ganjil'
): Promise<{
  slots: JadwalSlot[];
  teachers: MasterGuru[];
  previewItems: ImportPreviewItem[];
  detectedFormat: 'matriks_daruttauhid' | 'flat_tabular';
  errors: string[];
  warnings: string[];
}> {
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const errors: string[] = [];
  const warnings: string[] = [];
  const slots: JadwalSlot[] = [];
  const previewItems: ImportPreviewItem[] = [];
  const teachers: MasterGuru[] = [...knownTeachers];
  let detectedFormat: 'matriks_daruttauhid' | 'flat_tabular' = 'flat_tabular';

  const teacherMap = new Map<string, MasterGuru>();
  knownTeachers.forEach(t => teacherMap.set(t.kode.toUpperCase(), t));

  const mapelMap = new Map<string, string>();
  knownMapels.forEach(m => {
    mapelMap.set(`${m.kode_guru.toUpperCase()}_${m.index_mapel}`, m.nama_mapel);
  });

  // Cari apakah ada sheet flat tabular terlebih dahulu
  const flatSheetName = wb.SheetNames.find(n => n.toLowerCase().includes('flat') || n.toLowerCase().includes('data'));
  if (!flatSheetName) {
    // Cek sheet pertama
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const data: any[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

    // Periksa apakah baris awal mengindikasikan format matriks Daruttauhid
    const isDaruttauhidMatrix = data.some(row => 
      row && row.some((cell: any) => typeof cell === 'string' && (
        cell.includes('JADWAL PELAJARAN') ||
        cell.includes('WAKTU') ||
        cell.includes('HARI MENGAJAR GURU')
      ))
    );

    if (isDaruttauhidMatrix) {
      detectedFormat = 'matriks_daruttauhid';
    }
  }

  if (detectedFormat === 'matriks_daruttauhid') {
    // Parser Format Matriks Daruttauhid
    wb.SheetNames.forEach(sheetName => {
      const sheet = wb.Sheets[sheetName];
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

      let currentDayLeft: DayOfWeek | null = null;
      let currentDayRight: DayOfWeek | null = null;
      let leftClassCols: { colIndex: number; kelas: string }[] = [];
      let rightClassCols: { colIndex: number; kelas: string }[] = [];

      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (!row || row.length === 0) continue;

        // Cek baris hari: WAKTU, SABTU, ..., AHAD, ...
        const waktuColIdx = row.findIndex((c: any) => typeof c === 'string' && c.toUpperCase().trim() === 'WAKTU');
        if (waktuColIdx >= 0) {
          // Cari nama hari di baris ini
          for (let c = waktuColIdx + 1; c < row.length; c++) {
            const cellVal = String(row[c] || '').toUpperCase().trim();
            const matchedDay = KBM_DAYS.find(d => d.toUpperCase() === cellVal);
            if (matchedDay) {
              if (!currentDayLeft) {
                currentDayLeft = matchedDay;
              } else if (!currentDayRight && matchedDay !== currentDayLeft) {
                currentDayRight = matchedDay;
              }
            }
          }

          // Baris berikutnya biasanya nama kelas: VII, VIII, IX A, IX B, X, XI, XII
          const nextRow = rows[r + 1];
          if (nextRow) {
            leftClassCols = [];
            rightClassCols = [];
            let foundCount = 0;
            for (let c = 0; c < nextRow.length; c++) {
              const val = String(nextRow[c] || '').trim();
              if (KBM_CLASSES.includes(val as any)) {
                if (foundCount < 7) {
                  leftClassCols.push({ colIndex: c, kelas: val });
                } else {
                  rightClassCols.push({ colIndex: c, kelas: val });
                }
                foundCount++;
              }
            }
          }
          continue;
        }

        // Cek apakah ini baris jam pelajaran (ada format waktu cth: 07.00-07.55)
        const firstCell = String(row[0] || '').trim();
        const hourDef = KBM_HOURS_DEF.find(h => {
          const rawWaktu = h.waktu.replace(/\s+/g, '');
          const cleanFirst = firstCell.replace(/\s+/g, '');
          return cleanFirst.includes(rawWaktu) || cleanFirst.includes(h.label.toLowerCase()) || cleanFirst.startsWith(String(h.jam_ke));
        });

        if (hourDef && currentDayLeft) {
          const jamKe = hourDef.jam_ke;
          const waktu = hourDef.waktu;

          // Baca kelas kiri (currentDayLeft)
          leftClassCols.forEach(({ colIndex, kelas }) => {
            const slotCode = String(row[colIndex] || '').trim();
            if (slotCode && slotCode !== '-' && !slotCode.toUpperCase().includes('ISTIRAHAT')) {
              processSlotItem(currentDayLeft!, jamKe, waktu, kelas, slotCode);
            }
          });

          // Baca kelas kanan (currentDayRight) jika ada
          if (currentDayRight) {
            rightClassCols.forEach(({ colIndex, kelas }) => {
              const slotCode = String(row[colIndex] || '').trim();
              if (slotCode && slotCode !== '-' && !slotCode.toUpperCase().includes('ISTIRAHAT')) {
                processSlotItem(currentDayRight!, jamKe, waktu, kelas, slotCode);
              }
            });
          }
        }
      }
    });
  } else {
    // Parser Format Flat Tabular (Kolom: HARI, JAM KE, KELAS, KODE SLOT, ...)
    const sheet = wb.Sheets[flatSheetName || wb.SheetNames[0]];
    const rawRows: any[] = XLSX.utils.sheet_to_json(sheet);

    rawRows.forEach((row, idx) => {
      const hariRaw = String(row['HARI'] || row['Hari'] || '').trim();
      const hari = KBM_DAYS.find(d => d.toLowerCase() === hariRaw.toLowerCase());
      const jamKe = parseInt(row['JAM KE'] || row['Jam Ke'] || row['jam_ke'] || '1', 10);
      const kelas = String(row['KELAS'] || row['Kelas'] || '').trim();
      const slotCode = String(row['KODE SLOT'] || row['Kode Slot'] || row['kode_slot'] || row['KODE'] || '').trim();

      if (!hari) {
        warnings.push(`Baris ${idx + 2}: Nama hari "${hariRaw}" tidak valid.`);
        return;
      }
      if (!kelas) {
        warnings.push(`Baris ${idx + 2}: Kelas kosong.`);
        return;
      }
      if (!slotCode) return;

      const hourDef = KBM_HOURS_DEF.find(h => h.jam_ke === jamKe) || KBM_HOURS_DEF[0];
      processSlotItem(hari, jamKe, hourDef.waktu, kelas, slotCode, row['MATA PELAJARAN'] || row['Mapel'], row['NAMA GURU'] || row['Guru']);
    });
  }

  function processSlotItem(
    hari: DayOfWeek,
    jamKe: number,
    waktu: string,
    kelas: string,
    slotCode: string,
    customMapel?: string,
    customGuru?: string
  ) {
    const match = slotCode.match(/^([A-Za-z]+)(\d*)$/);
    const kodeGuru = match ? match[1].toUpperCase() : slotCode.toUpperCase();
    const indexMapel = match && match[2] ? parseInt(match[2], 10) : 1;

    const teacher = teacherMap.get(kodeGuru);
    const namaGuru = customGuru || (teacher ? teacher.nama_guru : `Guru ${kodeGuru}`);
    const namaMapel = customMapel || mapelMap.get(`${kodeGuru}_${indexMapel}`) || `Mapel ${kodeGuru} ${indexMapel}`;

    // Cek KBM bersama
    const isKbmBersama = (kelas === 'IX A' || kelas === 'IX B');

    const slotId = `${tahunAjaran}_${semester}_${hari}_${jamKe}_${kelas.replace(' ', '_')}`;

    const newSlot: JadwalSlot = {
      id: slotId,
      tahun_ajaran: tahunAjaran,
      semester: semester,
      hari,
      jam_ke: jamKe,
      waktu,
      kelas,
      kode_slot: slotCode,
      kode_guru: kodeGuru,
      index_mapel: indexMapel,
      nama_guru: namaGuru,
      nama_mapel: namaMapel,
      is_kbm_bersama: isKbmBersama
    };

    slots.push(newSlot);
    previewItems.push({
      hari,
      jam_ke: jamKe,
      waktu,
      kelas,
      kode_slot: slotCode,
      kode_guru: kodeGuru,
      index_mapel: indexMapel,
      nama_guru: namaGuru,
      nama_mapel: namaMapel,
      is_kbm_bersama: isKbmBersama,
      valid: true
    });
  }

  if (slots.length === 0) {
    errors.push('Tidak ada slot jadwal yang berhasil dibaca dari file Excel ini. Pastikan format tabel memiliki header hari, jam, kelas, dan kode mapel.');
  }

  return {
    slots,
    teachers,
    previewItems,
    detectedFormat,
    errors,
    warnings
  };
}

// ==========================================
// 9. INTEGRASI KBM SANTRI REAL-TIME
// ==========================================
/**
 * Mengambil jadwal pelajaran yang sedang berlangsung untuk kelas tertentu pada tanggal & jam_ke tertentu.
 */
export function getActiveKbmSchedule(
  dayName: DayOfWeek,
  jamKe: number,
  kelas?: string
): JadwalSlot | null {
  const allSlots = getLocalJadwalSlots();
  if (kelas) {
    const cleanKelas = kelas.trim();
    // Cari yang persis
    const found = allSlots.find(s => s.hari === dayName && s.jam_ke === jamKe && s.kelas.toLowerCase() === cleanKelas.toLowerCase());
    if (found) return found;

    // Jika kelas adalah "IX" dan terpisah "IX A" / "IX B", coba ambil salah satu jika KBM bersama
    if (cleanKelas === 'IX') {
      const foundA = allSlots.find(s => s.hari === dayName && s.jam_ke === jamKe && s.kelas === 'IX A');
      if (foundA) return foundA;
    }
  }

  return null;
}

// ==========================================
// 10. INTEGRASI PRESENSI GURU & SURAT IZIN / INVAL
// ==========================================
export function getLocalTeacherAttendance(): Record<string, AbsensiGuruRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ABSENSI_GURU);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalTeacherAttendance(records: Record<string, AbsensiGuruRecord>): void {
  localStorage.setItem(STORAGE_KEYS.ABSENSI_GURU, JSON.stringify(records));
}

export async function fetchTeacherAttendance(tanggal: string): Promise<AbsensiGuruRecord[]> {
  const localMap = getLocalTeacherAttendance();
  const dayRecords = Object.values(localMap).filter(r => r.tanggal === tanggal);

  try {
    const { data, error } = await supabase
      .from('absensi_guru')
      .select('*')
      .eq('tanggal', tanggal);

    if (!error && data && data.length > 0) {
      data.forEach((r: AbsensiGuruRecord) => {
        localMap[r.id] = r;
      });
      saveLocalTeacherAttendance(localMap);
      return data;
    }
  } catch {
    // fallback local
  }

  return dayRecords;
}

export async function saveTeacherAttendanceItem(record: AbsensiGuruRecord): Promise<void> {
  const localMap = getLocalTeacherAttendance();
  localMap[record.id] = record;
  saveLocalTeacherAttendance(localMap);

  try {
    await supabase.from('absensi_guru').upsert([record]);
  } catch {
    // fallback local
  }
}

export function getLocalLeaveRequests(): IzinGuruRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.IZIN_GURU);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalLeaveRequests(list: IzinGuruRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.IZIN_GURU, JSON.stringify(list));
}

export async function fetchTeacherLeaveRequests(): Promise<IzinGuruRecord[]> {
  const local = getLocalLeaveRequests();
  try {
    const { data, error } = await supabase.from('izin_guru').select('*').order('created_at', { ascending: false });
    if (!error && data && data.length > 0) {
      saveLocalLeaveRequests(data);
      return data;
    }
  } catch {
    // fallback local
  }
  return local;
}

export async function submitTeacherLeaveRequest(record: IzinGuruRecord): Promise<void> {
  const list = getLocalLeaveRequests();
  // Filter out any existing item with the same id
  const filtered = list.filter(item => item.id !== record.id);
  filtered.unshift(record);
  saveLocalLeaveRequests(filtered);

  try {
    await supabase.from('izin_guru').upsert([record]);
  } catch {
    // fallback local
  }
}

export async function updateTeacherLeaveStatus(
  id: string, 
  status: 'Menunggu' | 'Disetujui' | 'Ditolak', 
  catatanKepalaMadrasah?: string
): Promise<void> {
  const list = getLocalLeaveRequests();
  const idx = list.findIndex(r => r.id === id);
  if (idx !== -1) {
    list[idx] = {
      ...list[idx],
      status,
      catatan_kepala_madrasah: catatanKepalaMadrasah !== undefined ? catatanKepalaMadrasah : list[idx].catatan_kepala_madrasah
    };
    saveLocalLeaveRequests(list);
  }

  try {
    await supabase
      .from('izin_guru')
      .update({ 
        status, 
        catatan_kepala_madrasah: catatanKepalaMadrasah 
      })
      .eq('id', id);
  } catch {
    // fallback local
  }
}

export async function deleteTeacherLeaveRequest(id: string): Promise<void> {
  const list = getLocalLeaveRequests().filter(r => r.id !== id);
  saveLocalLeaveRequests(list);

  try {
    await supabase.from('izin_guru').delete().eq('id', id);
  } catch {
    // fallback local
  }
}

// ==========================================
// 11. INTEGRASI RAPORT MADRASAH & WALI KELAS
// ==========================================
export interface ClassJadwalSubject {
  kode_slot: string;
  kode_guru: string;
  nama_guru: string;
  nama_mapel: string;
  total_jam_seminggu: number;
  no_hp_guru?: string;
  nama_ar?: string;
  kkm: number;
}

/**
 * Mengambil daftar unik mata pelajaran dan ustadz pengampu KHUSUS untuk suatu kelas
 * Diambil langsung dari data jadwal pelajaran kelas bersangkutan.
 * Sesuai aturan pesantren, hanya memuat pelajaran pesantren yang diajarkan pada jam 1 s/d 4.
 */
export function getDistinctSubjectsByClass(
  kelas: string,
  tahunAjaran = '2026/2027',
  semester: 'Ganjil' | 'Genap' = 'Ganjil',
  pesantrenOnly = true
): ClassJadwalSubject[] {
  const allSlots = getLocalJadwalSlots().filter(s => {
    const matchYear = !tahunAjaran || s.tahun_ajaran === tahunAjaran;
    const matchSem = !semester || !s.semester || s.semester === semester;
    const matchClass = isSlotMatchingClass(s.kelas, kelas);
    // HANYA pelajaran pesantren yang diajarkan pada jam 1-4 saja
    const matchJam = !pesantrenOnly || (Number(s.jam_ke) >= 1 && Number(s.jam_ke) <= 4);
    return matchYear && matchSem && matchClass && matchJam;
  });

  const teachers = getLocalMasterGuru();
  const map = new Map<string, ClassJadwalSubject>();

  allSlots.forEach(s => {
    const cleanMapel = (s.nama_mapel || '').trim();
    if (!cleanMapel) return;
    const key = cleanMapel.toLowerCase();

    // Ambil data guru pengampu langsung dari jadwal slot dan master guru
    const teacher = teachers.find(t => 
      t.kode === s.kode_guru || 
      (t.nama_guru && t.nama_guru.toLowerCase() === (s.nama_guru || '').toLowerCase())
    );

    const existing = map.get(key);
    if (existing) {
      existing.total_jam_seminggu += 1;
      if ((!existing.nama_guru || existing.nama_guru === 'Ustadz Pengampu') && s.nama_guru) {
        existing.nama_guru = s.nama_guru;
        existing.kode_guru = s.kode_guru || teacher?.kode || '-';
        existing.no_hp_guru = teacher?.kontak_wa;
      }
    } else {
      const def = DEFAULT_MAPEL_RAPORT.find(d => 
        d.nama_id.toLowerCase().includes(key) || key.includes(d.nama_id.toLowerCase())
      );

      map.set(key, {
        kode_slot: s.kode_slot || s.id,
        kode_guru: s.kode_guru || teacher?.kode || '-',
        nama_guru: s.nama_guru || teacher?.nama_guru || 'Ustadz Pengampu',
        nama_mapel: cleanMapel,
        total_jam_seminggu: 1,
        no_hp_guru: teacher?.kontak_wa,
        nama_ar: def?.nama_ar || cleanMapel,
        kkm: def?.kkm || 70
      });
    }
  });

  return Array.from(map.values()).sort((a, b) => a.nama_mapel.localeCompare(b.nama_mapel));
}
