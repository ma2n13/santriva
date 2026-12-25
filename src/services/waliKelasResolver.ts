import { supabase } from '../lib/supabase';
import {
  parseUserRoles,
  getStoredRoleLabelsMap
} from '../utils/roleUtils';
import {
  getEquivalentClassFilters,
  mapJadwalClassToSantrivaClasses
} from '../utils/classMapping';
import {
  syncTeacherUserLinksFromSupabase,
  getTeacherLinkForUser,
  type TeacherUserLink
} from './teacherAccountSyncService';

export const LEGACY_DEFAULT_WALI_KELAS = 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.';
export const LEGACY_DEFAULT_WALI_KELAS_NIP = '19840212 201201 1 003';

const LEGACY_CACHE_STORAGE_KEY = 'santriva_wali_kelas_by_class_cache_v1';
const CACHE_STORAGE_KEY = 'santriva_wali_kelas_by_class_cache_v2';
const CACHE_TTL_MS = 60_000;

export interface WaliKelasIdentity {
  nama: string;
  kodeGuru?: string;
  email?: string;
}

interface WaliKelasAssignment extends WaliKelasIdentity {
  labels: string[];
  isGenericName: boolean;
}

let memoryAssignments: WaliKelasAssignment[] | null = null;
let memoryFetchedAt = 0;
let inflightPromise: Promise<WaliKelasAssignment[]> | null = null;

const GENERIC_ACCOUNT_NAMES = new Set([
  '-',
  'admin',
  'super admin',
  'superadmin',
  'administrator',
  'operator',
  'staff',
  'staf',
  'pengurus',
  'user',
  'wali kelas'
]);

function isGenericAccountName(name?: string | null): boolean {
  const clean = (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!clean) return true;
  return GENERIC_ACCOUNT_NAMES.has(clean);
}

function isWaliKelasRoleName(roleName: string): boolean {
  const norm = (roleName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return norm === 'wali kelas' || norm === 'wali_kelas' || norm === 'walikelas';
}

function cleanStringArray(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map(v => String(v || '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map(v => String(v || '').trim()).filter(Boolean);
        }
      } catch {
        // fallback ke pemisah koma
      }
    }
    return trimmed.split(',').map(v => v.trim()).filter(Boolean);
  }
  return [];
}

function parseMaybeJsonObject(val: unknown): Record<string, unknown> | null {
  if (!val) return null;
  if (typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function extractRoleSpecificLabels(obj: Record<string, unknown> | null): string[] | null {
  if (!obj) return null;
  for (const [k, v] of Object.entries(obj)) {
    if (isWaliKelasRoleName(k)) {
      return cleanStringArray(v);
    }
  }
  return null;
}

function extractWaliKelasLabelsForUser(
  mergedUser: any,
  storedRoleLabelsMap: Record<string, Record<string, string[]>>
): string[] {
  const emailNorm = String(mergedUser?.email || '').trim().toLowerCase();

  // 1. Prioritas utama: assigned_tags object pada manage_users (key "Wali Kelas")
  const muTagsObj = parseMaybeJsonObject(mergedUser?.mu_assigned_tags ?? mergedUser?.assigned_tags);
  const fromMuRoleMap = extractRoleSpecificLabels(muTagsObj);
  if (fromMuRoleMap && fromMuRoleMap.length > 0) return fromMuRoleMap;

  // 2. Dari role_labels object pada user jika ada
  const userRoleLabelsObj = parseMaybeJsonObject(mergedUser?.role_labels);
  const fromUserRoleMap = extractRoleSpecificLabels(userRoleLabelsObj);
  if (fromUserRoleMap && fromUserRoleMap.length > 0) return fromUserRoleMap;

  // 3. Dari localStorage persistent role_labels (santriva_user_role_labels)
  if (emailNorm && storedRoleLabelsMap[emailNorm]) {
    const fromStorage = extractRoleSpecificLabels(storedRoleLabelsMap[emailNorm]);
    if (fromStorage && fromStorage.length > 0) return fromStorage;
  }

  // 4. Dari kelas_binaan khusus jika ada
  const fromKelasBinaan = cleanStringArray(mergedUser?.kelas_binaan);
  if (fromKelasBinaan.length > 0) return fromKelasBinaan;

  // 5. Fallback flat array assigned_tags / labels (hanya dipanggil untuk user yang memang ber-role Wali Kelas)
  if (Array.isArray(mergedUser?.mu_assigned_tags)) {
    const flat = cleanStringArray(mergedUser.mu_assigned_tags);
    if (flat.length > 0) return flat;
  }
  if (Array.isArray(mergedUser?.assigned_tags)) {
    const flat = cleanStringArray(mergedUser.assigned_tags);
    if (flat.length > 0) return flat;
  }
  if (muTagsObj && Array.isArray(muTagsObj._all)) {
    // Hanya pakai _all jika tidak ada key spesifik Wali Kelas yang sengaja dikosongkan
    if (fromMuRoleMap === null) {
      const flat = cleanStringArray(muTagsObj._all);
      if (flat.length > 0) return flat;
    }
  }
  return cleanStringArray(mergedUser?.labels);
}

function getNormalizedTargetClass(kelas: string): string {
  const mapped = mapJadwalClassToSantrivaClasses(kelas);
  if (mapped.length === 1) return mapped[0].trim().toLowerCase();
  return (kelas || '').trim().toLowerCase();
}

function doesLabelMatchClassStrict(label: string, targetKelas: string): boolean {
  const cleanLabel = (label || '').trim();
  const cleanTarget = (targetKelas || '').trim();
  if (!cleanLabel || !cleanTarget) return false;

  const targetNorm = getNormalizedTargetClass(cleanTarget);
  const labelMapped = mapJadwalClassToSantrivaClasses(cleanLabel);

  // Cocok tepat 1 kelas spesifik (mis. "Kelas 7 PUTRA" <-> "Kelas 7A" / "7 Putra")
  if (labelMapped.length === 1 && labelMapped[0].trim().toLowerCase() === targetNorm) {
    return true;
  }

  // Cek eq filter tanpa menyamakan PUTRA dengan PUTRI
  const targetIsPutra = targetNorm.includes('putra');
  const targetIsPutri = targetNorm.includes('putri');
  const labelLower = cleanLabel.toLowerCase();
  if (targetIsPutra && labelLower.includes('putri')) return false;
  if (targetIsPutri && labelLower.includes('putra')) return false;

  const eqFilters = getEquivalentClassFilters(cleanTarget).map(f => f.toLowerCase());
  return eqFilters.includes(labelLower);
}

function doesLabelMatchClassBroad(label: string, targetKelas: string): boolean {
  const cleanLabel = (label || '').trim();
  const cleanTarget = (targetKelas || '').trim();
  if (!cleanLabel || !cleanTarget) return false;

  const targetNorm = getNormalizedTargetClass(cleanTarget);
  const labelMapped = mapJadwalClassToSantrivaClasses(cleanLabel);
  return labelMapped.some(m => m.trim().toLowerCase() === targetNorm);
}

function readLocalClassCache(): Record<string, WaliKelasIdentity> {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalClassCache(map: Record<string, WaliKelasIdentity>): void {
  try {
    localStorage.removeItem(LEGACY_CACHE_STORAGE_KEY);
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // abaikan jika storage penuh
  }
}

function toIdentity(a: WaliKelasAssignment): WaliKelasIdentity {
  return {
    nama: a.nama,
    kodeGuru: a.kodeGuru,
    email: a.email
  };
}

function findWaliKelasIdentityInAssignments(
  assignments: WaliKelasAssignment[],
  kelas: string
): WaliKelasIdentity | null {
  if (!kelas || !kelas.trim() || assignments.length === 0) return null;

  // Tier 1: Cocok tepat kelas (termasuk PUTRA / PUTRI) dengan nama guru/personal asli (bukan nama generik "Admin")
  for (const a of assignments) {
    if (!a.isGenericName && a.labels.some(lbl => doesLabelMatchClassStrict(lbl, kelas))) {
      return toIdentity(a);
    }
  }

  // Tier 2: Cocok tingkat umum (mis. label hanya "Kelas 9") dengan nama guru/personal asli
  for (const a of assignments) {
    if (!a.isGenericName && a.labels.some(lbl => doesLabelMatchClassBroad(lbl, kelas))) {
      return toIdentity(a);
    }
  }

  // Tier 3: Fallback cocok tepat kelas meski nama akun masih generik (jika memang belum ditautkan ke guru)
  for (const a of assignments) {
    if (a.labels.some(lbl => doesLabelMatchClassStrict(lbl, kelas))) {
      return toIdentity(a);
    }
  }

  // Tier 4: Fallback cocok tingkat umum terakhir
  for (const a of assignments) {
    if (a.labels.some(lbl => doesLabelMatchClassBroad(lbl, kelas))) {
      return toIdentity(a);
    }
  }

  return null;
}

/**
 * Mengecek apakah nama wali kelas masih berupa nilai kosong, nama akun generik ("Admin"),
 * atau placeholder default sistem lama.
 */
export function isPlaceholderWaliKelasName(name?: string | null): boolean {
  const clean = (name || '').trim();
  if (!clean) return true;
  if (clean === LEGACY_DEFAULT_WALI_KELAS) return true;
  if (isGenericAccountName(clean)) return true;
  return false;
}

/**
 * Mengecek apakah NIP / Kode Guru masih kosong atau placeholder default sistem lama.
 */
export function isPlaceholderWaliKelasNip(nip?: string | null): boolean {
  const clean = (nip || '').trim();
  if (!clean || clean === '-') return true;
  if (clean === LEGACY_DEFAULT_WALI_KELAS_NIP) return true;
  return false;
}

/**
 * Menentukan nama wali kelas efektif untuk field analisa/raport:
 * - Jika sudah ada nama kustom / hasil OCR yang bukan placeholder, pertahankan.
 * - Jika masih kosong, nama generik ("Admin"), atau placeholder default lama dan Wali Kelas sudah ditetapkan
 *   untuk kelas tersebut, otomatis isi dengan nama Wali Kelas yang ditetapkan (mengutamakan nama guru tertaut).
 * - Jika belum ditetapkan, kembalikan currentValue apa adanya (atau fallback).
 */
export function resolveEffectiveWaliKelasName(
  currentValue: string | null | undefined,
  assignedWaliKelas: string | null | undefined,
  fallbackIfEmpty = ''
): string {
  const current = (currentValue || '').trim();
  const assigned = (assignedWaliKelas || '').trim();

  if (current && !isPlaceholderWaliKelasName(current)) {
    return current;
  }
  if (assigned) {
    return assigned;
  }
  return current || fallbackIfEmpty;
}

/**
 * Menentukan NIP / Kode Guru efektif untuk field analisa/raport:
 * - Jika sudah ada NIP kustom yang bukan placeholder, pertahankan.
 * - Jika masih kosong atau NIP default lama dan akun Wali Kelas tertaut ke kode guru jadwal, otomatis isi.
 */
export function resolveEffectiveWaliKelasNip(
  currentValue: string | null | undefined,
  assignedKodeGuru: string | null | undefined,
  fallbackIfEmpty = ''
): string {
  const current = (currentValue || '').trim();
  const assigned = (assignedKodeGuru || '').trim();

  if (current && !isPlaceholderWaliKelasNip(current)) {
    return current;
  }
  if (assigned) {
    return assigned;
  }
  return current || fallbackIfEmpty;
}

/**
 * Menghapus cache resolver (dipanggil saat pengaturan pengguna/role Wali Kelas atau tautan guru diperbarui).
 */
export function clearWaliKelasResolverCache(): void {
  memoryAssignments = null;
  memoryFetchedAt = 0;
  try {
    localStorage.removeItem(LEGACY_CACHE_STORAGE_KEY);
    localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // abaikan
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('santriva:wali-kelas-updated', () => {
    clearWaliKelasResolverCache();
  });
}

/**
 * Lookup sinkron cepat identitas Wali Kelas dari cache memori / localStorage untuk initial state form.
 */
export function getCachedWaliKelasIdentityForClass(kelas: string): WaliKelasIdentity | null {
  if (!kelas || !kelas.trim()) return null;

  if (memoryAssignments) {
    return findWaliKelasIdentityInAssignments(memoryAssignments, kelas);
  }

  const normKey = getNormalizedTargetClass(kelas);
  const cache = readLocalClassCache();
  if (cache[normKey]) return cache[normKey];
  if (cache[kelas.trim().toLowerCase()]) return cache[kelas.trim().toLowerCase()];

  return null;
}

/**
 * Lookup sinkron cepat nama Wali Kelas dari cache memori / localStorage untuk initial state form.
 */
export function getCachedWaliKelasForClass(kelas: string): string | null {
  return getCachedWaliKelasIdentityForClass(kelas)?.nama || null;
}

async function fetchWaliKelasAssignments(forceRefresh = false): Promise<WaliKelasAssignment[]> {
  const now = Date.now();
  if (!forceRefresh && memoryAssignments && now - memoryFetchedAt < CACHE_TTL_MS) {
    return memoryAssignments;
  }
  if (!forceRefresh && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    const storedRoleLabels = getStoredRoleLabelsMap();
    const mergedByEmail = new Map<string, any>();
    let teacherLinksMap: Record<string, TeacherUserLink> = {};

    try {
      const [penggunaRes, manageRes, linksRes] = await Promise.all([
        supabase.from('pengguna').select('*, master_role(nama_role)'),
        supabase.from('manage_users').select('*'),
        syncTeacherUserLinksFromSupabase().catch(() => ({} as Record<string, TeacherUserLink>))
      ]);

      teacherLinksMap = linksRes || {};
      const penggunaList = (!penggunaRes.error && Array.isArray(penggunaRes.data)) ? penggunaRes.data : [];
      const manageList = (!manageRes.error && Array.isArray(manageRes.data)) ? manageRes.data : [];

      for (const p of penggunaList) {
        const status = String(p.status_akun || '').toLowerCase();
        if (status === 'ditolak' || status === 'nonaktif') continue;
        const emailNorm = String(p.email || p.id || '').trim().toLowerCase();
        if (!emailNorm) continue;
        mergedByEmail.set(emailNorm, {
          ...p,
          email: p.email || '',
          nama_lengkap: p.nama_lengkap || ''
        });
      }

      for (const mu of manageList) {
        const emailNorm = String(mu.email || mu.id || '').trim().toLowerCase();
        if (!emailNorm) continue;
        const existing = mergedByEmail.get(emailNorm);
        if (existing) {
          mergedByEmail.set(emailNorm, {
            ...existing,
            nickname: mu.nickname || existing.nickname,
            nama_lengkap:
              (existing.nama_lengkap && !existing.nama_lengkap.includes('@'))
                ? existing.nama_lengkap
                : (mu.nickname || existing.nama_lengkap || ''),
            role: mu.role || existing.role,
            mu_assigned_types: mu.assigned_types,
            mu_assigned_tags: mu.assigned_tags
          });
        } else {
          mergedByEmail.set(emailNorm, {
            ...mu,
            email: mu.email || '',
            nama_lengkap: mu.nickname || '',
            mu_assigned_types: mu.assigned_types,
            mu_assigned_tags: mu.assigned_tags
          });
        }
      }
    } catch (err) {
      console.warn('Gagal mengambil data penetapan Wali Kelas:', err);
    }

    const assignments: WaliKelasAssignment[] = [];

    mergedByEmail.forEach(u => {
      const roles = new Set<string>(parseUserRoles(u));
      if (Array.isArray(u.mu_assigned_types)) {
        u.mu_assigned_types.forEach((r: unknown) => {
          const s = String(r || '').trim();
          if (s) roles.add(s);
        });
      }
      if (typeof u.role === 'string' && isWaliKelasRoleName(u.role)) {
        roles.add('Wali Kelas');
      }

      const hasWaliKelasRole = Array.from(roles).some(isWaliKelasRoleName);
      if (!hasWaliKelasRole) return;

      const emailNorm = String(u.email || '').trim().toLowerCase();
      const teacherLink = getTeacherLinkForUser({ id: u.id, email: emailNorm }, teacherLinksMap);
      const rawAccountName = String(u.nama_lengkap || u.nickname || '').trim();
      const resolvedName = (teacherLink?.nama_guru || '').trim() || rawAccountName;
      if (!resolvedName || resolvedName.includes('@')) return;

      const labels = extractWaliKelasLabelsForUser(u, storedRoleLabels);
      if (labels.length === 0) return;

      assignments.push({
        nama: resolvedName,
        kodeGuru: (teacherLink?.kode_guru || '').trim() || undefined,
        email: emailNorm,
        labels,
        isGenericName: isGenericAccountName(resolvedName)
      });
    });

    memoryAssignments = assignments;
    memoryFetchedAt = Date.now();

    // Perbarui cache lokal per kelas agar akses awal instan (utamakan nama non-generik)
    const sortedForCache = [...assignments].sort((a, b) => Number(a.isGenericName) - Number(b.isGenericName));
    const classCache: Record<string, WaliKelasIdentity> = {};
    for (const a of sortedForCache) {
      const identity = toIdentity(a);
      for (const lbl of a.labels) {
        const mapped = mapJadwalClassToSantrivaClasses(lbl);
        if (mapped.length === 1) {
          const k = mapped[0].trim().toLowerCase();
          if (!classCache[k]) classCache[k] = identity;
        }
        const rawKey = lbl.trim().toLowerCase();
        if (rawKey && !classCache[rawKey]) classCache[rawKey] = identity;
      }
    }
    writeLocalClassCache(classCache);

    return assignments;
  })().finally(() => {
    inflightPromise = null;
  });

  return inflightPromise;
}

/**
 * Mengambil identitas lengkap Wali Kelas (nama + kode guru jika tertaut) yang ditetapkan untuk suatu kelas.
 */
export async function resolveWaliKelasIdentityForClass(
  kelas: string,
  options?: { forceRefresh?: boolean }
): Promise<WaliKelasIdentity | null> {
  if (!kelas || !kelas.trim()) return null;
  const assignments = await fetchWaliKelasAssignments(Boolean(options?.forceRefresh));
  return findWaliKelasIdentityInAssignments(assignments, kelas);
}

/**
 * Mengambil nama Wali Kelas yang sudah ditetapkan di Pengaturan Sistem untuk suatu kelas.
 * Mengembalikan null jika belum ada Wali Kelas yang ditetapkan untuk kelas tersebut.
 */
export async function resolveWaliKelasForClass(
  kelas: string,
  options?: { forceRefresh?: boolean }
): Promise<string | null> {
  const identity = await resolveWaliKelasIdentityForClass(kelas, options);
  return identity?.nama || null;
}
