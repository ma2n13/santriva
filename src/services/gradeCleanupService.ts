import { supabase } from '../lib/supabase';
import {
  getLocalRaportRecords,
  updateRaportRecord,
  deleteRaportRecord,
  isPastAcademicPeriod,
  getRaportListByClass
} from './raportService';
import {
  getLocalNilaiRecords,
  saveLocalNilaiRecords
} from './nilaiService';
import { getEquivalentClassFilters } from '../utils/classMapping';
import { roundRataRata } from '../data/initialRaportData';
import type { RaportSemesterRecord, SemesterType } from '../types/raport';
import type { NilaiSiswaItem } from '../types/nilai';

export type GradeCleanupScope = 'raport' | 'nilai_mapel' | 'both';

export interface GradeCleanupBackupSnapshot {
  id: string;
  created_at: string;
  created_by: string;
  tahun_ajaran: string;
  semester: SemesterType;
  classes: string[];
  scope: GradeCleanupScope;
  mapel_id?: string;
  nama_mapel?: string;
  raport_records: RaportSemesterRecord[];
  nilai_records: NilaiSiswaItem[];
  raport_count: number;
  nilai_count: number;
  restored_at?: string;
}

export interface GradeCleanupRequest {
  tahunAjaran: string;
  semester: SemesterType;
  classes: string[];
  scope: GradeCleanupScope;
  mapelId?: string;
  namaMapel?: string;
  createdBy?: string;
}

export interface GradeCleanupPreview {
  raportCount: number;
  raportWithScoresCount: number;
  nilaiCount: number;
}

export interface GradeCleanupResult {
  snapshot: GradeCleanupBackupSnapshot;
  clearedRaportCount: number;
  clearedNilaiCount: number;
}

export interface GradeRestoreResult {
  snapshot: GradeCleanupBackupSnapshot;
  restoredRaportCount: number;
  restoredNilaiCount: number;
}

const BACKUP_STORAGE_KEY = 'santriva_grade_cleanup_backups_v1';
const BACKUP_DB_KEY = 'grade_cleanup_backups_v1';
const MAX_LOCAL_BACKUPS = 15;
const MAX_REMOTE_BACKUPS = 10;

// =========================================================================
// 1. PENYIMPANAN & SINKRONISASI RIWAYAT BACKUP (LOCAL + SUPABASE)
// =========================================================================
export function getLocalGradeCleanupBackups(): GradeCleanupBackupSnapshot[] {
  try {
    const raw = localStorage.getItem(BACKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalGradeCleanupBackups(list: GradeCleanupBackupSnapshot[]): void {
  const trimmed = list.slice(0, MAX_LOCAL_BACKUPS);
  try {
    localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Jika quota localStorage penuh, kurangi jumlah backup terlama
    for (let limit = Math.min(8, trimmed.length); limit >= 1; limit--) {
      try {
        localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(trimmed.slice(0, limit)));
        return;
      } catch {
        // lanjut kurangi
      }
    }
  }
}

async function persistBackupsToSupabase(list: GradeCleanupBackupSnapshot[]): Promise<void> {
  const payload = {
    setting_key: BACKUP_DB_KEY,
    setting_value: list.slice(0, MAX_REMOTE_BACKUPS),
    updated_at: new Date().toISOString()
  };
  try {
    const { error } = await supabase.from('app_settings').upsert([payload], { onConflict: 'setting_key' });
    if (!error) return;
  } catch {
    // fallback ke academic_settings
  }
  try {
    await supabase.from('academic_settings').upsert([payload], { onConflict: 'setting_key' });
  } catch {
    // fallback lokal tetap aman
  }
}

export async function syncGradeCleanupBackupsFromSupabase(): Promise<GradeCleanupBackupSnapshot[]> {
  const localList = getLocalGradeCleanupBackups();
  let remoteList: GradeCleanupBackupSnapshot[] | null = null;

  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', BACKUP_DB_KEY)
      .maybeSingle();
    if (!error && Array.isArray(data?.setting_value)) {
      remoteList = data.setting_value as GradeCleanupBackupSnapshot[];
    }
  } catch {
    // coba fallback
  }

  if (!remoteList) {
    try {
      const { data, error } = await supabase
        .from('academic_settings')
        .select('setting_value')
        .eq('setting_key', BACKUP_DB_KEY)
        .maybeSingle();
      if (!error && Array.isArray(data?.setting_value)) {
        remoteList = data.setting_value as GradeCleanupBackupSnapshot[];
      }
    } catch {
      // gunakan lokal
    }
  }

  if (remoteList) {
    const byId = new Map<string, GradeCleanupBackupSnapshot>();
    remoteList.forEach(item => {
      if (item?.id) byId.set(item.id, item);
    });
    localList.forEach(item => {
      if (!item?.id) return;
      const ex = byId.get(item.id);
      if (!ex) {
        byId.set(item.id, item);
      } else if (item.restored_at && !ex.restored_at) {
        byId.set(item.id, item);
      }
    });
    const merged = Array.from(byId.values())
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, MAX_LOCAL_BACKUPS);
    saveLocalGradeCleanupBackups(merged);
    return merged;
  }

  return localList;
}

export async function deleteGradeCleanupBackup(snapshotId: string): Promise<GradeCleanupBackupSnapshot[]> {
  const current = await syncGradeCleanupBackupsFromSupabase();
  const next = current.filter(b => b.id !== snapshotId);
  saveLocalGradeCleanupBackups(next);
  await persistBackupsToSupabase(next);
  return next;
}

// =========================================================================
// 2. HELPER PENGUMPULAN DATA RAPORT & NILAI PER KELAS
// =========================================================================
function buildClassMatchSet(classes: string[]): Set<string> {
  const set = new Set<string>();
  classes.forEach(cls => {
    set.add(cls.trim().toLowerCase());
    getEquivalentClassFilters(cls).forEach(eq => set.add(eq.trim().toLowerCase()));
  });
  return set;
}

function clearDashboardGradesSessionCache(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('dashboard_grades_')) keysToRemove.push(k);
    }
    keysToRemove.forEach(k => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}

async function collectMatchingRaportRecords(
  tahunAjaran: string,
  semester: SemesterType,
  classes: string[],
  includeGeneratedActiveClass = false
): Promise<RaportSemesterRecord[]> {
  const classMatchSet = buildClassMatchSet(classes);
  const byId = new Map<string, RaportSemesterRecord>();

  // 1. Lokal
  const localMap = getLocalRaportRecords(tahunAjaran, semester);
  Object.values(localMap).forEach(r => {
    if (
      r.tahun_ajaran === tahunAjaran &&
      r.semester === semester &&
      classMatchSet.has(String(r.kelas || '').trim().toLowerCase())
    ) {
      byId.set(r.id, r);
    }
  });

  // 2. Remote Supabase
  try {
    const { data, error } = await supabase
      .from('raport_semester')
      .select('*')
      .eq('tahun_ajaran', tahunAjaran)
      .eq('semester', semester);
    if (!error && data) {
      (data as RaportSemesterRecord[]).forEach(r => {
        if (classMatchSet.has(String(r.kelas || '').trim().toLowerCase())) {
          const ex = byId.get(r.id);
          if (!ex) {
            byId.set(r.id, r);
          } else {
            const exTime = new Date(ex.updated_at || 0).getTime();
            const rTime = new Date(r.updated_at || 0).getTime();
            byId.set(r.id, rTime >= exTime ? r : ex);
          }
        }
      });
    }
  } catch (err) {
    console.warn('Gagal mengambil raport remote untuk cleanup:', err);
  }

  // 3. Jika diminta untuk semester berjalan, sertakan juga seluruh santri aktif di kelas terpilih
  // agar mereka ditandai kosong secara eksplisit dan tidak memunculkan nilai dummy 75
  if (includeGeneratedActiveClass && !isPastAcademicPeriod(tahunAjaran, semester)) {
    for (const cls of classes) {
      try {
        const list = await getRaportListByClass(tahunAjaran, semester, cls);
        list.forEach(r => {
          if (!byId.has(r.id)) {
            byId.set(r.id, r);
          }
        });
      } catch {
        // ignore
      }
    }
  }

  return Array.from(byId.values());
}

async function collectMatchingNilaiRecords(
  tahunAjaran: string,
  semester: SemesterType,
  classes: string[],
  mapelId?: string,
  namaMapel?: string
): Promise<NilaiSiswaItem[]> {
  const classMatchSet = buildClassMatchSet(classes);
  const normMapelName = namaMapel ? namaMapel.trim().toLowerCase() : '';
  const byId = new Map<string, NilaiSiswaItem>();

  const matchesFilter = (item: Partial<NilaiSiswaItem>): boolean => {
    if (item.tahun_ajaran !== tahunAjaran || item.semester !== semester) return false;
    if (!classMatchSet.has(String(item.kelas || '').trim().toLowerCase())) return false;
    if (mapelId || normMapelName) {
      const idMatch = Boolean(mapelId && item.mapel_id === mapelId);
      const nameMatch = Boolean(normMapelName && String(item.nama_mapel || '').trim().toLowerCase() === normMapelName);
      return idMatch || nameMatch;
    }
    return true;
  };

  // 1. Lokal
  const localMap = getLocalNilaiRecords();
  Object.values(localMap).forEach(item => {
    if (matchesFilter(item)) {
      byId.set(item.id, item);
    }
  });

  // 2. Remote Supabase nilai_pelajaran
  try {
    let q = supabase
      .from('nilai_pelajaran')
      .select('*')
      .eq('tahun_ajaran', tahunAjaran)
      .eq('semester', semester);
    if (mapelId) {
      q = q.eq('mapel_id', mapelId);
    }
    const { data, error } = await q;
    if (!error && data) {
      (data as NilaiSiswaItem[]).forEach(item => {
        if (matchesFilter(item)) {
          const ex = byId.get(item.id);
          if (!ex) {
            byId.set(item.id, item);
          } else {
            const exTime = new Date(ex.updated_at || 0).getTime();
            const rTime = new Date(item.updated_at || 0).getTime();
            byId.set(item.id, rTime >= exTime ? item : ex);
          }
        }
      });
    }
  } catch {
    // tabel nilai_pelajaran opsional
  }

  return Array.from(byId.values());
}

// =========================================================================
// 3. PRATINJAU, BERSIHKAN NILAI KELAS, & KEMBALIKAN (RESTORE)
// =========================================================================
export async function previewClassGradeCleanup(req: GradeCleanupRequest): Promise<GradeCleanupPreview> {
  if (req.classes.length === 0) {
    return { raportCount: 0, raportWithScoresCount: 0, nilaiCount: 0 };
  }

  const needRaport = req.scope === 'raport' || req.scope === 'both';
  const needNilai = req.scope === 'nilai_mapel' || req.scope === 'both';

  const [raports, nilais] = await Promise.all([
    needRaport
      ? collectMatchingRaportRecords(req.tahunAjaran, req.semester, req.classes, false)
      : Promise.resolve([]),
    needNilai
      ? collectMatchingNilaiRecords(req.tahunAjaran, req.semester, req.classes, req.mapelId, req.namaMapel)
      : Promise.resolve([])
  ]);

  const raportWithScoresCount = raports.filter(r => {
    const items = r.nilai_items || [];
    if (req.namaMapel) {
      const target = req.namaMapel.trim().toLowerCase();
      return items.some(it => String(it.nama_id || '').trim().toLowerCase() === target);
    }
    return items.length > 0;
  }).length;

  return {
    raportCount: raports.length,
    raportWithScoresCount,
    nilaiCount: nilais.length
  };
}

export async function executeClassGradeCleanup(
  req: GradeCleanupRequest,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<GradeCleanupResult> {
  if (req.classes.length === 0) {
    throw new Error('Pilih minimal 1 kelas yang akan dibersihkan.');
  }

  const needRaport = req.scope === 'raport' || req.scope === 'both';
  const needNilai = req.scope === 'nilai_mapel' || req.scope === 'both';
  const isPast = isPastAcademicPeriod(req.tahunAjaran, req.semester);

  onProgress?.(0, 100, 'Membuat cadangan (backup) nilai sebelum dihapus...');

  const [raportRecords, nilaiRecords] = await Promise.all([
    needRaport
      ? collectMatchingRaportRecords(req.tahunAjaran, req.semester, req.classes, !req.mapelId && !isPast)
      : Promise.resolve([]),
    needNilai
      ? collectMatchingNilaiRecords(req.tahunAjaran, req.semester, req.classes, req.mapelId, req.namaMapel)
      : Promise.resolve([])
  ]);

  // 1. SIMPAN BACKUP SNAPSHOT SEBELUM MENGHAPUS APAPUN
  const snapshot: GradeCleanupBackupSnapshot = {
    id: `cleanup_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
    created_by: req.createdBy || 'Admin / Wali Kelas',
    tahun_ajaran: req.tahunAjaran,
    semester: req.semester,
    classes: [...req.classes],
    scope: req.scope,
    mapel_id: req.mapelId,
    nama_mapel: req.namaMapel,
    raport_records: raportRecords.map(r => JSON.parse(JSON.stringify(r))),
    nilai_records: nilaiRecords.map(n => JSON.parse(JSON.stringify(n))),
    raport_count: raportRecords.length,
    nilai_count: nilaiRecords.length
  };

  const existingBackups = await syncGradeCleanupBackupsFromSupabase();
  const updatedBackups = [snapshot, ...existingBackups].slice(0, MAX_LOCAL_BACKUPS);
  saveLocalGradeCleanupBackups(updatedBackups);
  await persistBackupsToSupabase(updatedBackups);

  const totalSteps = Math.max(1, raportRecords.length + (needNilai ? 1 : 0));
  let doneSteps = 0;
  let clearedRaportCount = 0;
  let clearedNilaiCount = 0;

  // 2. BERSIHKAN NILAI MAPEL (nilai_pelajaran + localStorage)
  if (needNilai) {
    onProgress?.(doneSteps, totalSteps, 'Membersihkan data nilai mata pelajaran...');
    const localNilai = getLocalNilaiRecords();
    const idsToDelete = new Set<string>(nilaiRecords.map(n => n.id));
    const classMatchSet = buildClassMatchSet(req.classes);
    const normMapel = req.namaMapel ? req.namaMapel.trim().toLowerCase() : '';

    Object.entries(localNilai).forEach(([key, item]) => {
      const samePeriod = item.tahun_ajaran === req.tahunAjaran && item.semester === req.semester;
      const sameClass = classMatchSet.has(String(item.kelas || '').trim().toLowerCase());
      const sameMapel =
        !req.mapelId && !normMapel
          ? true
          : Boolean(
              (req.mapelId && item.mapel_id === req.mapelId) ||
                (normMapel && String(item.nama_mapel || '').trim().toLowerCase() === normMapel)
            );
      if (idsToDelete.has(item.id) || (samePeriod && sameClass && sameMapel)) {
        delete localNilai[key];
        idsToDelete.add(item.id);
      }
    });
    saveLocalNilaiRecords(localNilai);

    // Hapus dari Supabase nilai_pelajaran
    const idList = Array.from(idsToDelete).filter(Boolean);
    if (idList.length > 0) {
      const CHUNK = 100;
      for (let i = 0; i < idList.length; i += CHUNK) {
        try {
          await supabase.from('nilai_pelajaran').delete().in('id', idList.slice(i, i + CHUNK));
        } catch {
          // ignore jika tabel tidak tersedia
        }
      }
    }
    // Pastikan pembersihan berbasis kelas juga bersih di server
    for (const cls of req.classes) {
      const eqClasses = getEquivalentClassFilters(cls);
      try {
        let delQ = supabase
          .from('nilai_pelajaran')
          .delete()
          .eq('tahun_ajaran', req.tahunAjaran)
          .eq('semester', req.semester)
          .in('kelas', eqClasses);
        if (req.mapelId) delQ = delQ.eq('mapel_id', req.mapelId);
        await delQ;
      } catch {
        // ignore
      }
    }

    clearDashboardGradesSessionCache();
    clearedNilaiCount = idList.length;
    doneSteps++;
  }

  // 3. BERSIHKAN NILAI RAPORT (raport_semester + localStorage)
  if (needRaport) {
    const normMapelTarget = req.namaMapel ? req.namaMapel.trim().toLowerCase() : '';

    for (let i = 0; i < raportRecords.length; i++) {
      const rec = raportRecords[i];
      doneSteps++;
      onProgress?.(doneSteps, totalSteps, `Membersihkan raport ${rec.nama_lengkap} (${rec.kelas})...`);

      if (normMapelTarget || req.mapelId) {
        // Hanya hapus 1 mapel tertentu dari raport santri
        const nextItems = (rec.nilai_items || []).filter(it => {
          const matchId = Boolean(req.mapelId && it.mapel_id === req.mapelId);
          const matchName = Boolean(
            normMapelTarget && String(it.nama_id || '').trim().toLowerCase() === normMapelTarget
          );
          return !(matchId || matchName);
        });
        const total = Math.round(nextItems.reduce((acc, it) => acc + (Number(it.nilai_angka) || 0), 0) * 10) / 10;
        const rata = nextItems.length > 0 ? roundRataRata(total / nextItems.length) : 0;

        await updateRaportRecord({
          ...rec,
          nilai_items: nextItems,
          total_nilai: total,
          rata_rata: rata,
          preserve_manual_summary: true,
          input_source: 'manual',
          ai_review: {
            ...rec.ai_review,
            preserve_manual_summary: true,
            input_source: 'manual'
          },
          updated_at: new Date().toISOString()
        });
        clearedRaportCount++;
      } else if (isPast) {
        // Periode lampau: hapus dokumen raport sepenuhnya
        await deleteRaportRecord(rec.id, rec.tahun_ajaran, rec.semester);
        clearedRaportCount++;
      } else {
        // Periode berjalan: kosongkan nilai_items & kunci preserve_manual_summary agar tidak diisi nilai dummy 75 otomatis
        await updateRaportRecord({
          ...rec,
          nilai_items: [],
          total_nilai: 0,
          rata_rata: 0,
          peringkat: 0,
          manual_peringkat: false,
          preserve_manual_summary: true,
          input_source: 'manual',
          ai_review: {
            ...rec.ai_review,
            preserve_manual_summary: true,
            input_source: 'manual',
            manual_peringkat: false
          },
          updated_at: new Date().toISOString()
        });
        clearedRaportCount++;
      }
    }
  }

  return {
    snapshot,
    clearedRaportCount,
    clearedNilaiCount
  };
}

export async function restoreGradeCleanupBackup(
  snapshotId: string,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<GradeRestoreResult> {
  const backups = await syncGradeCleanupBackupsFromSupabase();
  const snapshot = backups.find(b => b.id === snapshotId);
  if (!snapshot) {
    throw new Error('Data cadangan (backup) tidak ditemukan.');
  }

  const raportList = snapshot.raport_records || [];
  const nilaiList = snapshot.nilai_records || [];
  const totalSteps = Math.max(1, raportList.length + (nilaiList.length > 0 ? 1 : 0));
  let doneSteps = 0;

  // 1. Kembalikan Nilai Mapel (nilai_pelajaran + localStorage)
  let restoredNilaiCount = 0;
  if (nilaiList.length > 0) {
    onProgress?.(doneSteps, totalSteps, `Mengembalikan ${nilaiList.length} data nilai mata pelajaran...`);
    const localNilai = getLocalNilaiRecords();
    nilaiList.forEach(item => {
      if (item?.id) {
        localNilai[item.id] = { ...item, updated_at: new Date().toISOString() };
      }
    });
    saveLocalNilaiRecords(localNilai);

    const CHUNK = 100;
    for (let i = 0; i < nilaiList.length; i += CHUNK) {
      const slice = nilaiList.slice(i, i + CHUNK).map(g => ({
        id: g.id,
        santri_id: g.santri_id,
        nama_santri: g.nama_santri,
        kelas: g.kelas,
        mapel_id: g.mapel_id,
        nama_mapel: g.nama_mapel,
        kode_guru: g.kode_guru,
        nama_guru: g.nama_guru,
        tahun_ajaran: g.tahun_ajaran,
        semester: g.semester,
        uh1: g.uh1,
        uh2: g.uh2,
        uh3: g.uh3,
        rata_uh: g.rata_uh,
        uas: g.uas,
        kehadiran: g.kehadiran,
        tugas: g.tugas ?? null,
        nilai_raport: g.nilai_raport,
        predikat_ar: g.predikat_ar,
        predikat_id: g.predikat_id,
        updated_at: new Date().toISOString()
      }));
      try {
        await supabase.from('nilai_pelajaran').upsert(slice);
      } catch {
        // fallback lokal sudah tersimpan
      }
    }

    clearDashboardGradesSessionCache();
    restoredNilaiCount = nilaiList.length;
    doneSteps++;
  }

  // 2. Kembalikan Raport Semester (raport_semester + localStorage)
  let restoredRaportCount = 0;
  for (let i = 0; i < raportList.length; i++) {
    const rec = raportList[i];
    doneSteps++;
    onProgress?.(doneSteps, totalSteps, `Mengembalikan raport ${rec.nama_lengkap} (${rec.kelas})...`);
    await updateRaportRecord({
      ...rec,
      updated_at: new Date().toISOString()
    });
    restoredRaportCount++;
  }

  // Tandai backup telah dipulihkan
  const updatedSnapshot: GradeCleanupBackupSnapshot = {
    ...snapshot,
    restored_at: new Date().toISOString()
  };
  const updatedBackups = backups.map(b => (b.id === snapshot.id ? updatedSnapshot : b));
  saveLocalGradeCleanupBackups(updatedBackups);
  await persistBackupsToSupabase(updatedBackups);

  return {
    snapshot: updatedSnapshot,
    restoredRaportCount,
    restoredNilaiCount
  };
}
