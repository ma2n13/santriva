import type {
  JadwalSlot,
  MasterGuru,
  MasterGuruMapel,
  BebanMengajarGuru,
  DayOfWeek
} from '../types/jadwal';
import { KBM_DAYS, KBM_CLASSES, KBM_HOURS_DEF } from '../types/jadwal';
import { detectScheduleConflicts } from './jadwalPelajaranService';

export interface AiPlanProgress {
  step: 'analyzing' | 'segmenting' | 'solving' | 'verifying' | 'completed' | 'error';
  percentage: number;
  message: string;
}

export interface GeneratedScheduleResult {
  slots: JadwalSlot[];
  conflictsCount: number;
  pesantrenHoursCount: number; // jam 1-4
  depagHoursCount: number;     // jam 5-7
  summaryPerClass: Record<string, { pesantren: number; depag: number; total: number }>;
  executionTimeMs: number;
}

// Menentukan apakah suatu mata pelajaran termasuk kategori Kitab Pesantren atau Kurikulum Depag/Umum
export function isPesantrenSubject(mapelName: string, kategori?: string): boolean {
  if (kategori === 'Pesantren') return true;
  if (kategori === 'Kemenag' || kategori === 'Umum') return false;

  const lower = mapelName.toLowerCase();
  const depagKeywords = [
    'bahasa indonesia', 'indonesia', 'matematika', 'ipa', 'ips',
    'bahasa inggris', 'inggris', 'pkn', 'sejarah', 'geografi',
    'sosiologi', 'ekonomi', 'kemenag'
  ];

  for (const kw of depagKeywords) {
    if (lower.includes(kw)) return false;
  }
  return true;
}

// Cek apakah guru tersedia pada hari dan jam tersebut
export function isTeacherAvailable(
  teacher: MasterGuru,
  day: DayOfWeek,
  jamKe: number
): boolean {
  if (!teacher) return false;
  const availDay = (teacher.hari_mengajar || 'FULL').toLowerCase();
  const availHour = (teacher.waktu_mengajar || 'FULL').toLowerCase();
  const dayLower = day.toLowerCase();

  // 1. Cek Hari
  let dayOk = true;
  if (availDay.includes('full')) {
    dayOk = true;
  } else if (availDay.includes('selain')) {
    if (availDay.includes(dayLower)) dayOk = false;
  } else {
    if (!availDay.includes(dayLower)) dayOk = false;
  }

  if (!dayOk) return false;

  // 2. Cek Jam
  if (availHour.includes('full')) return true;

  const matchRange = availHour.match(/(\d+)\s*sd\s*(\d+)/);
  if (matchRange) {
    const minH = parseInt(matchRange[1], 10);
    const maxH = parseInt(matchRange[2], 10);
    if (jamKe < minH || jamKe > maxH) return false;
  }

  return true;
}

/**
 * AI & Heuristic Constraint-Satisfaction Schedule Planner
 * Mematuhi aturan baku:
 * - Jam 1 s.d. 4: Khusus Pelajaran Kitab Pesantren
 * - Jam 5 s.d. 7: Khusus Pelajaran Kurikulum Depag / Kemenag / Umum
 * - Menghormati kesediaan hari dan jam masing-masing guru
 * - Menjamin 0 bentrok guru di kelas berbeda pada waktu yang sama
 */
export async function generateAiSchedule(
  teachers: MasterGuru[],
  mapels: MasterGuruMapel[],
  bebanList: BebanMengajarGuru[],
  tahunAjaran = '2026/2027',
  semester: 'Ganjil' | 'Genap' = 'Ganjil',
  onProgress?: (progress: AiPlanProgress) => void
): Promise<GeneratedScheduleResult> {
  const startTime = performance.now();

  if (onProgress) {
    onProgress({
      step: 'analyzing',
      percentage: 15,
      message: `Menganalisa kesiapan & ketersediaan waktu ${teachers.length} dewan guru...`
    });
  }

  await new Promise(r => setTimeout(r, 150));

  // Buat lookup guru & mapel
  const teacherMap = new Map<string, MasterGuru>();
  teachers.forEach(t => teacherMap.set(t.kode.toUpperCase(), t));

  const mapelLookup = new Map<string, string>();
  mapels.forEach(m => {
    mapelLookup.set(`${m.kode_guru.toUpperCase()}_${m.index_mapel}`, m.nama_mapel);
  });

  if (onProgress) {
    onProgress({
      step: 'segmenting',
      percentage: 35,
      message: 'Memisahkan slot Jam 1-4 (Kitab Pesantren) & Jam 5-7 (Kurikulum Depag/Umum)...'
    });
  }

  await new Promise(r => setTimeout(r, 150));

  // Menyiapkan daftar kebutuhan jam per kelas per mapel dari Beban Mengajar
  interface SubjectDemand {
    kodeGuru: string;
    namaGuru: string;
    indexMapel: number;
    namaMapel: string;
    targetKelas: string;
    jamNeeded: number;
    isPesantren: boolean;
  }

  const demands: SubjectDemand[] = [];

  bebanList.forEach(b => {
    const t = teacherMap.get(b.kode.toUpperCase());
    const namaGuru = t ? t.nama_guru : b.nama_guru;

    b.details.forEach(d => {
      const isPes = isPesantrenSubject(d.mapel);
      // Parsing target kelas, cth: "VII, VIII, IX" atau "Semua" atau "X, XI, XII"
      let targetClassesList: string[] = [];
      const rawTarget = d.target_kelas.toUpperCase();

      if (rawTarget.includes('SEMUA') || rawTarget.includes('VII - XII') || rawTarget.includes('VII-XII')) {
        targetClassesList = [...KBM_CLASSES];
      } else {
        KBM_CLASSES.forEach(cls => {
          if (rawTarget.includes(cls)) {
            targetClassesList.push(cls);
          }
        });
      }

      if (targetClassesList.length === 0) {
        targetClassesList = ['VII'];
      }

      const hoursPerClass = Math.max(1, Math.round(d.jam / targetClassesList.length));

      targetClassesList.forEach(cls => {
        demands.push({
          kodeGuru: b.kode.toUpperCase(),
          namaGuru,
          indexMapel: d.index,
          namaMapel: d.mapel,
          targetKelas: cls,
          jamNeeded: hoursPerClass,
          isPesantren: isPes
        });
      });
    });
  });

  if (onProgress) {
    onProgress({
      step: 'solving',
      percentage: 60,
      message: 'Menyusun penempatan jadwal bebas bentrok menggunakan Constraint Solver...'
    });
  }

  await new Promise(r => setTimeout(r, 200));

  // Grid Matriks penempatan: [Day][JamKe][Kelas] -> Slot
  const grid: Record<string, JadwalSlot> = {};
  // Pelacak kesibukan guru: [Day][JamKe][KodeGuru] -> Kelas
  const teacherBusy: Record<string, string> = {};

  // Slot jam 1-4 untuk pesantren
  const pesantrenHours = [1, 2, 3, 4];
  // Slot jam 5-7 untuk depag
  const depagHours = [5, 6, 7];

  // Helper pasang slot
  function assignSlot(
    day: DayOfWeek,
    jamKe: number,
    cls: string,
    demand: SubjectDemand,
    isKbmBersama = false
  ) {
    const hourDef = KBM_HOURS_DEF.find(h => h.jam_ke === jamKe) || KBM_HOURS_DEF[0];
    const slotId = `${tahunAjaran}_${semester}_${day}_${jamKe}_${cls.replace(' ', '_')}`;
    const slot: JadwalSlot = {
      id: slotId,
      tahun_ajaran: tahunAjaran,
      semester,
      hari: day,
      jam_ke: jamKe,
      waktu: hourDef.waktu,
      kelas: cls,
      kode_slot: `${demand.kodeGuru}${demand.indexMapel}`,
      kode_guru: demand.kodeGuru,
      index_mapel: demand.indexMapel,
      nama_guru: demand.namaGuru,
      nama_mapel: demand.namaMapel,
      is_kbm_bersama: isKbmBersama,
      updated_at: new Date().toISOString()
    };

    grid[`${day}_${jamKe}_${cls}`] = slot;
    teacherBusy[`${day}_${jamKe}_${demand.kodeGuru}`] = cls;
  }

  // 1. Penempatan Jam 1-4: Kitab Pesantren
  const pesantrenDemands = demands.filter(d => d.isPesantren).sort((a, b) => b.jamNeeded - a.jamNeeded);

  for (const demand of pesantrenDemands) {
    let remaining = demand.jamNeeded;
    const t = teacherMap.get(demand.kodeGuru);
    if (!t) continue;

    for (const day of KBM_DAYS) {
      if (remaining <= 0) break;
      for (const jam of pesantrenHours) {
        if (remaining <= 0) break;

        const gridKey = `${day}_${jam}_${demand.targetKelas}`;
        if (grid[gridKey]) continue; // sudah terisi

        // Cek apakah guru tersedia di hari dan jam ini
        if (!isTeacherAvailable(t, day, jam)) continue;

        // Cek apakah guru sedang mengajar di kelas lain
        const busyInClass = teacherBusy[`${day}_${jam}_${demand.kodeGuru}`];
        if (busyInClass && busyInClass !== demand.targetKelas) {
          // Khusus paralel IX A & IX B boleh bersama
          const isParalel = (demand.targetKelas === 'IX A' && busyInClass === 'IX B') ||
                            (demand.targetKelas === 'IX B' && busyInClass === 'IX A');
          if (!isParalel) continue;
        }

        const isMerged = demand.targetKelas === 'IX A' || demand.targetKelas === 'IX B';
        assignSlot(day, jam, demand.targetKelas, demand, isMerged);
        remaining--;
      }
    }
  }

  // 2. Penempatan Jam 5-7: Kurikulum Depag / Kemenag / Umum
  const depagDemands = demands.filter(d => !d.isPesantren).sort((a, b) => b.jamNeeded - a.jamNeeded);

  for (const demand of depagDemands) {
    let remaining = demand.jamNeeded;
    const t = teacherMap.get(demand.kodeGuru);
    if (!t) continue;

    for (const day of KBM_DAYS) {
      if (remaining <= 0) break;
      for (const jam of depagHours) {
        if (remaining <= 0) break;

        const gridKey = `${day}_${jam}_${demand.targetKelas}`;
        if (grid[gridKey]) continue;

        if (!isTeacherAvailable(t, day, jam)) continue;

        const busyInClass = teacherBusy[`${day}_${jam}_${demand.kodeGuru}`];
        if (busyInClass && busyInClass !== demand.targetKelas) {
          const isParalel = (demand.targetKelas === 'IX A' && busyInClass === 'IX B') ||
                            (demand.targetKelas === 'IX B' && busyInClass === 'IX A');
          if (!isParalel) continue;
        }

        const isMerged = demand.targetKelas === 'IX A' || demand.targetKelas === 'IX B';
        assignSlot(day, jam, demand.targetKelas, demand, isMerged);
        remaining--;
      }
    }
  }

  // 3. Pengisian sisa slot kosong yang belum terisi (Backfill fallback yang rapi)
  for (const day of KBM_DAYS) {
    for (const cls of KBM_CLASSES) {
      // Isi slot kosong di jam 1-4 dengan guru pesantren yang tersedia
      for (const jam of pesantrenHours) {
        const gridKey = `${day}_${jam}_${cls}`;
        if (!grid[gridKey]) {
          const cand = pesantrenDemands.find(d => {
            const t = teacherMap.get(d.kodeGuru);
            return t && isTeacherAvailable(t, day, jam) && !teacherBusy[`${day}_${jam}_${d.kodeGuru}`];
          });
          if (cand) {
            assignSlot(day, jam, cls, cand, cls.startsWith('IX'));
          }
        }
      }

      // Isi slot kosong di jam 5-7 dengan guru umum/depag yang tersedia
      for (const jam of depagHours) {
        const gridKey = `${day}_${jam}_${cls}`;
        if (!grid[gridKey]) {
          const cand = depagDemands.find(d => {
            const t = teacherMap.get(d.kodeGuru);
            return t && isTeacherAvailable(t, day, jam) && !teacherBusy[`${day}_${jam}_${d.kodeGuru}`];
          });
          if (cand) {
            assignSlot(day, jam, cls, cand, cls.startsWith('IX'));
          }
        }
      }
    }
  }

  if (onProgress) {
    onProgress({
      step: 'verifying',
      percentage: 90,
      message: 'Memverifikasi jadwal akhir untuk memastikan 0 bentrok guru & kepatuhan kurikulum...'
    });
  }

  await new Promise(r => setTimeout(r, 150));

  const finalSlots = Object.values(grid);
  const detectedConflicts = detectScheduleConflicts(finalSlots, teachers);

  let pCount = 0;
  let dCount = 0;
  const summaryPerClass: Record<string, { pesantren: number; depag: number; total: number }> = {};

  KBM_CLASSES.forEach(c => {
    summaryPerClass[c] = { pesantren: 0, depag: 0, total: 0 };
  });

  finalSlots.forEach(s => {
    const isP = s.jam_ke <= 4;
    if (isP) pCount++;
    else dCount++;

    if (summaryPerClass[s.kelas]) {
      if (isP) summaryPerClass[s.kelas].pesantren++;
      else summaryPerClass[s.kelas].depag++;
      summaryPerClass[s.kelas].total++;
    }
  });

  const executionTimeMs = Math.round(performance.now() - startTime);

  if (onProgress) {
    onProgress({
      step: 'completed',
      percentage: 100,
      message: `Rancangan jadwal berhasil dibuat dalam ${executionTimeMs}ms dengan ${detectedConflicts.length} bentrok!`
    });
  }

  return {
    slots: finalSlots,
    conflictsCount: detectedConflicts.length,
    pesantrenHoursCount: pCount,
    depagHoursCount: dCount,
    summaryPerClass,
    executionTimeMs
  };
}
