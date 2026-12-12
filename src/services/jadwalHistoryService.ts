import { supabase } from '../lib/supabase';
import type { JadwalSlot } from '../types/jadwal';

export type JadwalActionType =
  | 'initial'
  | 'edit_slot'
  | 'add_slot'
  | 'delete_slot'
  | 'swap_slot'
  | 'import_excel'
  | 'import_image'
  | 'ai_planner'
  | 'manual_snapshot'
  | 'restore'
  | 'reset';

export interface JadwalChangeDetail {
  hari: string;
  jam_ke: number;
  kelas: string;
  type: 'added' | 'changed' | 'removed';
  before?: string;
  after?: string;
}

export interface JadwalVersionEntry {
  id: string;
  version_number: number;
  version_label: string;
  tahun_ajaran: string;
  semester: 'Ganjil' | 'Genap';
  created_at: string;
  created_by: string;
  action_type: JadwalActionType;
  summary: string;
  total_slots: number;
  added_count: number;
  changed_count: number;
  removed_count: number;
  change_details: JadwalChangeDetail[];
  slots: JadwalSlot[];
}

const STORAGE_KEY = 'santriva_jadwal_version_logs_v1';
const MAX_VERSIONS_PER_PERIOD = 30;

function periodKey(tahunAjaran: string, semester: 'Ganjil' | 'Genap'): string {
  return `${tahunAjaran}_${semester}`;
}

function slotKey(s: JadwalSlot): string {
  return `${s.hari}|${s.jam_ke}|${s.kelas}`;
}

function describeSlot(s: JadwalSlot): string {
  return `${s.kode_slot} (${s.nama_mapel} - ${s.nama_guru})`;
}

export function computeJadwalDiff(
  prevSlots: JadwalSlot[],
  nextSlots: JadwalSlot[]
): {
  added: number;
  changed: number;
  removed: number;
  details: JadwalChangeDetail[];
} {
  const prevMap = new Map<string, JadwalSlot>();
  prevSlots.forEach(s => prevMap.set(slotKey(s), s));

  const nextMap = new Map<string, JadwalSlot>();
  nextSlots.forEach(s => nextMap.set(slotKey(s), s));

  const details: JadwalChangeDetail[] = [];
  let added = 0;
  let changed = 0;
  let removed = 0;

  nextMap.forEach((nSlot, key) => {
    const pSlot = prevMap.get(key);
    if (!pSlot) {
      added++;
      details.push({
        hari: nSlot.hari,
        jam_ke: nSlot.jam_ke,
        kelas: nSlot.kelas,
        type: 'added',
        after: describeSlot(nSlot)
      });
    } else if (
      pSlot.kode_slot !== nSlot.kode_slot ||
      pSlot.nama_mapel !== nSlot.nama_mapel ||
      pSlot.nama_guru !== nSlot.nama_guru ||
      Boolean(pSlot.is_kbm_bersama) !== Boolean(nSlot.is_kbm_bersama)
    ) {
      changed++;
      details.push({
        hari: nSlot.hari,
        jam_ke: nSlot.jam_ke,
        kelas: nSlot.kelas,
        type: 'changed',
        before: describeSlot(pSlot),
        after: describeSlot(nSlot)
      });
    }
  });

  prevMap.forEach((pSlot, key) => {
    if (!nextMap.has(key)) {
      removed++;
      details.push({
        hari: pSlot.hari,
        jam_ke: pSlot.jam_ke,
        kelas: pSlot.kelas,
        type: 'removed',
        before: describeSlot(pSlot)
      });
    }
  });

  return { added, changed, removed, details: details.slice(0, 60) };
}

function readAllStoredLogs(): Record<string, JadwalVersionEntry[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAllStoredLogs(all: Record<string, JadwalVersionEntry[]>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch (e) {
    console.warn('Gagal menulis log jadwal lokal:', e);
  }
}

export function getJadwalVersionLogs(
  tahunAjaran: string,
  semester: 'Ganjil' | 'Genap'
): JadwalVersionEntry[] {
  const all = readAllStoredLogs();
  return all[periodKey(tahunAjaran, semester)] || [];
}

export async function syncJadwalVersionLogsFromRemote(
  tahunAjaran: string,
  semester: 'Ganjil' | 'Genap'
): Promise<JadwalVersionEntry[]> {
  const key = periodKey(tahunAjaran, semester);
  const localLogs = getJadwalVersionLogs(tahunAjaran, semester);
  try {
    const { data, error } = await supabase
      .from('academic_settings')
      .select('setting_value')
      .eq('setting_key', `jadwal_history_${key}`)
      .maybeSingle();

    if (!error && Array.isArray(data?.setting_value)) {
      const remoteLogs = data.setting_value as JadwalVersionEntry[];
      const mergedMap = new Map<string, JadwalVersionEntry>();
      [...remoteLogs, ...localLogs].forEach(entry => {
        mergedMap.set(entry.id, entry);
      });
      const merged = Array.from(mergedMap.values())
        .sort((a, b) => b.version_number - a.version_number)
        .slice(0, MAX_VERSIONS_PER_PERIOD);
      const all = readAllStoredLogs();
      all[key] = merged;
      writeAllStoredLogs(all);
      return merged;
    }
  } catch {
    // fallback lokal tetap aman
  }
  return localLogs;
}

export async function recordJadwalVersionSnapshot(params: {
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  slots: JadwalSlot[];
  actionType: JadwalActionType;
  summary: string;
  createdBy?: string;
  customLabel?: string;
}): Promise<JadwalVersionEntry> {
  const key = periodKey(params.tahunAjaran, params.semester);
  const all = readAllStoredLogs();
  const existing = all[key] || [];
  const latest = existing[0] || null;

  const nextVersionNum = latest ? latest.version_number + 1 : 1;
  const diff = latest
    ? computeJadwalDiff(latest.slots, params.slots)
    : { added: params.slots.length, changed: 0, removed: 0, details: [] };

  const entry: JadwalVersionEntry = {
    id: `jver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    version_number: nextVersionNum,
    version_label: params.customLabel?.trim() || `Versi ${nextVersionNum} — ${params.summary}`,
    tahun_ajaran: params.tahunAjaran,
    semester: params.semester,
    created_at: new Date().toISOString(),
    created_by: params.createdBy || 'Admin / Kurikulum',
    action_type: params.actionType,
    summary: params.summary,
    total_slots: params.slots.length,
    added_count: diff.added,
    changed_count: diff.changed,
    removed_count: diff.removed,
    change_details: diff.details,
    slots: params.slots.map(s => ({ ...s }))
  };

  const nextList = [entry, ...existing].slice(0, MAX_VERSIONS_PER_PERIOD);
  all[key] = nextList;
  writeAllStoredLogs(all);

  // Sinkronkan ke Supabase academic_settings bila tersedia
  try {
    await supabase.from('academic_settings').upsert([{
      setting_key: `jadwal_history_${key}`,
      setting_value: nextList,
      updated_at: entry.created_at
    }], { onConflict: 'setting_key' });
  } catch {
    // abaikan jika tabel belum dimigrasi
  }

  return entry;
}

export async function ensureInitialJadwalVersion(
  tahunAjaran: string,
  semester: 'Ganjil' | 'Genap',
  currentSlots: JadwalSlot[],
  createdBy?: string
): Promise<JadwalVersionEntry[]> {
  const logs = await syncJadwalVersionLogsFromRemote(tahunAjaran, semester);
  if (logs.length === 0 && currentSlots.length > 0) {
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: currentSlots,
      actionType: 'initial',
      summary: 'Jadwal Awal Periode',
      createdBy: createdBy || 'Sistem Santriva',
      customLabel: `Versi 1 — Jadwal Awal TA ${tahunAjaran} (${semester})`
    });
    return getJadwalVersionLogs(tahunAjaran, semester);
  }
  return logs;
}
