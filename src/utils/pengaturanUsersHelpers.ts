export const PERMISSIONS_LIST = [
  { id: 'akses_induk', label: 'Melihat Buku Induk Santri' },
  { id: 'edit_induk', label: 'Menambah & Mengubah Data Santri' },
  { id: 'hapus_induk', label: 'Menghapus Data Santri' },
  { id: 'validasi_pengajuan', label: 'Menyetujui/Menolak Usulan Wali' },
  { id: 'akses_kbm', label: 'Mengelola Absensi KBM Santri' },
  { id: 'akses_jadwal', label: 'Mengelola Jadwal & Presensi Guru' },
  { id: 'akses_raport', label: 'Mengelola Nilai & Cetak Raport' },
  { id: 'akses_takziran', label: 'Melihat Riwayat Takziran & Absen' },
  { id: 'input_takziran', label: 'Menginput Pelanggaran/Absen' },
  { id: 'akses_keuangan', label: 'Melihat & Mengelola Modul Keuangan / Tagihan' },
  { id: 'kelola_pengguna', label: 'Mengelola Pengguna & Hak Akses' },
];

export const customOrder = [
  'Kelas 7', 'Kelas 7 PUTRA', 'Kelas 7 PUTRI',
  'Kelas 8', 'Kelas 8 PUTRA', 'Kelas 8 PUTRI',
  'Kelas 9', 'Kelas 9 PUTRA', 'Kelas 9 PUTRI',
  'Kelas 10', 'Kelas 10 PUTRA', 'Kelas 10 PUTRI',
  'Kelas 11', 'Kelas 11 PUTRA', 'Kelas 11 PUTRI',
  'Kelas 12', 'Kelas 12 PUTRA', 'Kelas 12 PUTRI'
];

export interface EditUserFormState {
  id: string;
  originalEmail: string;
  email: string;
  nama_lengkap: string;
  phone: string;
  role_id: string;
  roles: string[];
  role_labels: Record<string, string[]>;
  status_akun: string;
  labels: string[];
  linked_teacher_kode: string;
}

export function generateSafeUserId(existingId?: string | null, userId?: string | null): string {
  if (existingId) return existingId;
  if (userId && !userId.includes('@')) return userId;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'usr-' + Date.now().toString(36);
}

export function parseLabels(val: unknown): string[] {
  if (!val) return [];
  if (Array.isArray(val)) {
    return val.map(x => String(x).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map(x => String(x).trim()).filter(Boolean);
        }
      } catch {
        // fallback
      }
    }
    return trimmed.split(',').map(x => x.trim()).filter(Boolean);
  }
  return [];
}

export function getStoredPhoneMap(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem('santriva_user_phones') || '{}');
  } catch {
    return {};
  }
}

export function setStoredPhone(email: string, phone: string) {
  if (!email) return;
  try {
    const map = getStoredPhoneMap();
    if (phone) {
      map[email.toLowerCase()] = phone;
    } else {
      delete map[email.toLowerCase()];
    }
    localStorage.setItem('santriva_user_phones', JSON.stringify(map));
  } catch {
    // ignore
  }
}

const DELETED_USERS_KEY = 'santriva_deleted_users';

export function getDeletedUsers(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(DELETED_USERS_KEY) || '[]');
    return new Set(raw.map((x: string) => String(x).toLowerCase().trim()));
  } catch {
    return new Set();
  }
}

export function markUserDeleted(email?: string | null, id?: string | null) {
  try {
    const current = Array.from(getDeletedUsers());
    const toAdd = [email, id].filter(Boolean).map(x => String(x).toLowerCase().trim());
    const updated = Array.from(new Set([...current, ...toAdd]));
    localStorage.setItem(DELETED_USERS_KEY, JSON.stringify(updated));
  } catch { /* ignore */ }
}

export function isUserDeleted(emailOrId?: string | null): boolean {
  if (!emailOrId) return false;
  const set = getDeletedUsers();
  return set.has(String(emailOrId).toLowerCase().trim());
}

export function normalizeGuruName(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/(kh\.|ustadz|ustadzah|kyai|bapak|agus|apt\.|alhafidz|alhafidzah|s\.pd|s\.s|s\.kom\.i|s\.e|s\.si|s\.th\.i|s\.ag|s\.m|m\.pd|lc|m\.pharm|sci|s\.psi)/gi, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function withTimeout<T>(promise: PromiseLike<T> | Promise<T>, ms = 2500, fallback: T): Promise<T> {
  return Promise.race([
    Promise.resolve(promise),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))
  ]);
}

export function deduplicateAndMergeUsers(userList: any[]): any[] {
  const byKey = new Map<string, any>();

  userList.forEach(u => {
    if (isUserDeleted(u.email) || isUserDeleted(u.id)) return;

    const rawRoles: string[] = [];
    if (Array.isArray(u.roles)) rawRoles.push(...u.roles);
    if (u.master_role?.nama_role) rawRoles.push(u.master_role.nama_role);
    if (u.usulan_role) {
      u.usulan_role.split('•').forEach((r: string) => rawRoles.push(r.trim()));
    }

    const uniqueRolesMap = new Map<string, string>();
    rawRoles.forEach(r => {
      const clean = r.trim();
      if (clean) uniqueRolesMap.set(clean.toLowerCase(), clean);
    });
    const cleanRoles = Array.from(uniqueRolesMap.values());

    const normEmail = (u.email || '').toLowerCase().trim();
    const normName = normalizeGuruName(u.nama_lengkap || u.nickname || '');
    const key = normEmail || `name_${normName}`;
    const isSyntheticEmail = (em: string) =>
      !em || em.endsWith('@daruttauhid.sch.id') || em.endsWith('@santriva.local') || em.endsWith('@santriva.app');

    // Jangan pernah menggabungkan 2 akun dengan email asli berbeda (mis. 2 akun Admin atau 2 akun Fajar)
    // hanya karena nama_lengkap-nya kebetulan sama! Gabung by nama hanya jika salah satunya email sintetis/kosong.
    const existing =
      byKey.get(key) ||
      (normName
        ? Array.from(byKey.values()).find(ex => {
            const exEmail = (ex.email || '').toLowerCase().trim();
            if (normEmail && exEmail && normEmail !== exEmail && !isSyntheticEmail(normEmail) && !isSyntheticEmail(exEmail)) {
              return false;
            }
            const exName = normalizeGuruName(ex.nama_lengkap || ex.nickname || '');
            return Boolean(exName && normName && exName === normName);
          })
        : null);

    if (existing) {
      const combinedRolesMap = new Map<string, string>();
      (existing.roles || []).forEach((r: string) => combinedRolesMap.set(r.toLowerCase(), r));
      cleanRoles.forEach((r: string) => combinedRolesMap.set(r.toLowerCase(), r));
      existing.roles = Array.from(combinedRolesMap.values());
      existing.usulan_role = existing.roles.join(' • ');

      if (!existing.phone && u.phone) existing.phone = u.phone;
      if (u.kode_guru && !existing.kode_guru) existing.kode_guru = u.kode_guru;

      const exLabels = Array.isArray(existing.labels) ? existing.labels : [];
      const uLabels = Array.isArray(u.labels) ? u.labels : [];
      existing.labels = Array.from(new Set([...exLabels, ...uLabels]));
    } else {
      u.roles = cleanRoles.length > 0 ? cleanRoles : ['Staff'];
      u.usulan_role = u.roles.join(' • ');
      byKey.set(key, u);
    }
  });

  return Array.from(byKey.values());
}

export function getActivityStatus(u: any, currentTime: number) {
  const timestamp = u.last_seen || u.created_at;
  if (!timestamp) {
    return {
      isInactive24h: true,
      label: 'Tidak aktif > 24 jam',
      timeText: 'Belum pernah login',
      diffHours: 999
    };
  }

  const time = new Date(timestamp).getTime();
  if (isNaN(time)) {
    return {
      isInactive24h: true,
      label: 'Tidak aktif > 24 jam',
      timeText: 'Waktu tidak valid',
      diffHours: 999
    };
  }

  const diffMs = Math.max(0, currentTime - time);
  const diffHours = diffMs / (1000 * 60 * 60);

  const formatRelative = (ms: number) => {
    const mins = Math.floor(ms / (1000 * 60));
    if (mins < 1) return 'Baru saja';
    if (mins < 60) return `${mins} mnt lalu`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} hari lalu`;
    const months = Math.floor(days / 30);
    return `${months} bln lalu`;
  };

  const relTime = formatRelative(diffMs);

  if (diffHours > 24) {
    return {
      isInactive24h: true,
      label: 'Tidak aktif > 24 jam',
      timeText: `Terakhir aktif: ${relTime}`,
      diffHours
    };
  }

  return {
    isInactive24h: false,
    label: 'Aktif (< 24 jam)',
    timeText: `Aktif: ${relTime}`,
    diffHours
  };
}
