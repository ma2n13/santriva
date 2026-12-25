import { ROLE_DEFINITIONS } from '../services/userSyncService';

export interface UserRoleBadgeConfig {
  bg: string;
  text: string;
  border: string;
  badge: string;
}

/**
 * Mendapatkan konfigurasi warna badge untuk suatu role
 */
export function getRoleBadgeStyle(roleName: string): UserRoleBadgeConfig {
  const norm = (roleName || '').trim().toLowerCase();

  if (norm === 'super admin' || norm === 'admin') {
    return {
      bg: 'bg-purple-100',
      text: 'text-purple-900',
      border: 'border-purple-300',
      badge: 'bg-purple-100 text-purple-900 border border-purple-200 shadow-2xs'
    };
  }
  if (norm === 'bendahara') {
    return {
      bg: 'bg-sky-100',
      text: 'text-sky-900',
      border: 'border-sky-300',
      badge: 'bg-sky-100 text-sky-900 border border-sky-200 shadow-2xs'
    };
  }
  if (norm === 'pentakzir') {
    return {
      bg: 'bg-rose-100',
      text: 'text-rose-900',
      border: 'border-rose-300',
      badge: 'bg-rose-100 text-rose-900 border border-rose-200 shadow-2xs'
    };
  }
  if (norm === 'guru bk' || norm === 'bk' || norm === 'guru_bk') {
    return {
      bg: 'bg-indigo-100',
      text: 'text-indigo-900',
      border: 'border-indigo-300',
      badge: 'bg-indigo-100 text-indigo-900 border border-indigo-200 shadow-2xs'
    };
  }
  if (norm === 'guru' || norm === 'ustadz' || norm === 'ustadzah') {
    return {
      bg: 'bg-emerald-100',
      text: 'text-emerald-900',
      border: 'border-emerald-300',
      badge: 'bg-emerald-100 text-emerald-900 border border-emerald-200 shadow-2xs'
    };
  }
  if (norm === 'wali kelas' || norm === 'wali_kelas') {
    return {
      bg: 'bg-amber-100',
      text: 'text-amber-900',
      border: 'border-amber-300',
      badge: 'bg-amber-100 text-amber-900 border border-amber-200 shadow-2xs'
    };
  }
  if (norm === 'petugas absen' || norm === 'petugas_absen') {
    return {
      bg: 'bg-teal-100',
      text: 'text-teal-900',
      border: 'border-teal-300',
      badge: 'bg-teal-100 text-teal-900 border border-teal-200 shadow-2xs'
    };
  }

  return {
    bg: 'bg-gray-100',
    text: 'text-gray-800',
    border: 'border-gray-200',
    badge: 'bg-gray-100 text-gray-800 border border-gray-200 shadow-2xs'
  };
}

/**
 * Parsing seluruh role yang dimiliki seorang pengguna menjadi array role baku
 * Contoh: 'Guru, Bendahara' -> ['Guru', 'Bendahara']
 */
export function parseUserRoles(u: any, availableRoles: any[] = []): string[] {
  if (!u) return ['Guru'];

  const roleSet = new Set<string>();

  // 1. Array roles langsung jika tersedia
  if (Array.isArray(u.roles)) {
    u.roles.forEach((r: any) => {
      const s = String(r || '').trim();
      if (s) roleSet.add(s);
    });
  }

  // 2. Dari usulan_role (bisa koma atau JSON array)
  if (u.usulan_role) {
    const raw = String(u.usulan_role).trim();
    let parsedFromJson = false;
    if (raw.startsWith('[') && raw.endsWith(']')) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach(p => {
            const s = String(p || '').trim();
            if (s) roleSet.add(s);
          });
          parsedFromJson = true;
        }
      } catch {
        // fallback ke pemisahan koma
      }
    }
    if (!parsedFromJson) {
      raw.split(',').forEach(part => {
        const s = part.trim();
        if (s) roleSet.add(s);
      });
    }
  }

  // 3. Dari role_id
  if (u.role_id && availableRoles.length > 0) {
    const matched = availableRoles.find(r => r.id === u.role_id);
    if (matched?.nama_role) {
      roleSet.add(matched.nama_role);
    }
  }

  // 4. Dari master_role (dukung pemisah koma maupun bullet ' • ')
  if (u.master_role?.nama_role) {
    const mrName = String(u.master_role.nama_role).trim();
    if (mrName.includes(',') || mrName.includes('•')) {
      mrName.split(/[•,]/).forEach(part => {
        const s = part.trim();
        if (s) roleSet.add(s);
      });
    } else if (mrName) {
      roleSet.add(mrName);
    }
  }

  // 5. Dari master_roles array jika ada
  if (Array.isArray(u.master_roles)) {
    u.master_roles.forEach((mr: any) => {
      if (mr?.nama_role) roleSet.add(mr.nama_role);
    });
  }

  // 6. Dari legacy string 'role' (misal 'admin', 'bendahara')
  if (u.role && typeof u.role === 'string') {
    const def = ROLE_DEFINITIONS[u.role];
    if (def?.roleName) {
      roleSet.add(def.roleName);
    }
  }

  // Standardisasi kapitalisasi sesuai availableRoles atau ROLE_DEFINITIONS
  const result: string[] = [];
  roleSet.forEach(rName => {
    const matchedAvail = availableRoles.find(ar => ar.nama_role?.toLowerCase() === rName.toLowerCase());
    if (matchedAvail?.nama_role) {
      if (!result.includes(matchedAvail.nama_role)) result.push(matchedAvail.nama_role);
      return;
    }

    const matchedDef = Object.values(ROLE_DEFINITIONS).find(d => d.roleName.toLowerCase() === rName.toLowerCase());
    if (matchedDef?.roleName) {
      if (!result.includes(matchedDef.roleName)) result.push(matchedDef.roleName);
      return;
    }

    if (!result.includes(rName)) result.push(rName);
  });

  return result.length > 0 ? result : ['Guru'];
}

/**
 * Menggabungkan seluruh hak akses (permissions) dari kumpulan role yang dimiliki pengguna
 */
export function getCombinedPermissions(roleNames: string[], availableRoles: any[] = []): string[] {
  const permSet = new Set<string>();

  roleNames.forEach(name => {
    const matched = availableRoles.find(r => r.nama_role?.toLowerCase() === name.toLowerCase());
    if (matched && Array.isArray(matched.permissions)) {
      matched.permissions.forEach((p: string) => permSet.add(p));
      return;
    }

    const def = Object.values(ROLE_DEFINITIONS).find(d => d.roleName.toLowerCase() === name.toLowerCase());
    if (def?.permissions) {
      def.permissions.forEach(p => permSet.add(p));
    }
  });

  return Array.from(permSet);
}

/**
 * Format string display untuk daftar role (misal: "Guru • Bendahara")
 */
export function formatRolesDisplay(roles: string[]): string {
  if (!roles || roles.length === 0) return 'Guru';
  return roles.join(' • ');
}

/**
 * Menentukan primary role key untuk sinkronisasi ke tabel sistem luar
 */
export function getPrimaryRoleKey(roleNames: string[]): string {
  const lower = roleNames.map(r => r.toLowerCase());
  if (lower.includes('super admin')) return 'admin';
  if (lower.includes('bendahara')) return 'bendahara';
  if (lower.includes('pentakzir')) return 'pentakzir';
  if (lower.includes('guru bk') || lower.includes('bk')) return 'guru_bk';
  if (lower.includes('wali kelas')) return 'wali_kelas';
  if (lower.includes('petugas absen')) return 'petugas_absen';
  return 'guru';
}

/**
 * Penyimpanan lokal persistent untuk pemetaan role -> label per pengguna
 */
export function getStoredRoleLabelsMap(): Record<string, Record<string, string[]>> {
  try {
    return JSON.parse(localStorage.getItem('santriva_user_role_labels') || '{}');
  } catch {
    return {};
  }
}

export function setStoredRoleLabels(email: string, roleLabels: Record<string, string[]>) {
  if (!email) return;
  try {
    const map = getStoredRoleLabelsMap();
    map[email.toLowerCase()] = roleLabels;
    localStorage.setItem('santriva_user_role_labels', JSON.stringify(map));
  } catch {
    // ignore
  }
}

/**
 * Mengekstrak konfigurasi label binaan untuk tiap role pengguna
 */
export function parseUserRoleLabels(user: any, userRoles: string[] = []): Record<string, string[]> {
  if (!user) return {};
  const emailNorm = (user.email || '').toLowerCase();
  const storedMap = getStoredRoleLabelsMap();
  const fromStorage = storedMap[emailNorm];
  
  const result: Record<string, string[]> = {};

  const cleanArr = (arr: any): string[] => {
    if (!arr) return [];
    if (Array.isArray(arr)) return arr.map(x => String(x).trim()).filter(Boolean);
    if (typeof arr === 'string') {
      try {
        const p = JSON.parse(arr);
        if (Array.isArray(p)) return p.map(x => String(x).trim()).filter(Boolean);
      } catch {
        // bukan JSON array, lanjut parse koma
      }
      return arr.split(',').map(x => x.trim()).filter(Boolean);
    }
    return [];
  };

  // 1. Dari user.role_labels jika ada
  if (user.role_labels && typeof user.role_labels === 'object') {
    Object.keys(user.role_labels).forEach(k => {
      result[k] = cleanArr(user.role_labels[k]);
    });
  } 
  // 2. Dari localStorage jika ada
  else if (fromStorage && typeof fromStorage === 'object') {
    Object.keys(fromStorage).forEach(k => {
      result[k] = cleanArr(fromStorage[k]);
    });
  } 
  // 3. Dari assigned_tags object di manage_users
  else if (user.assigned_tags && typeof user.assigned_tags === 'object' && !Array.isArray(user.assigned_tags)) {
    Object.keys(user.assigned_tags).forEach(k => {
      if (k !== '_all') {
        result[k] = cleanArr(user.assigned_tags[k]);
      }
    });
  }

  // Fallback: Jika belum ada label per-role tapi user punya labels / assigned_tags flat
  const flatLabels = cleanArr(user.labels || user.assigned_tags);
  if (Object.keys(result).length === 0 && flatLabels.length > 0) {
    userRoles.forEach(r => {
      result[r] = [...flatLabels];
    });
  }

  // Pastikan tiap role memiliki minimal array kosong
  userRoles.forEach(r => {
    if (!result[r]) result[r] = [];
  });

  return result;
}

/**
 * Mengecek apakah user memiliki salah satu dari target role (aman untuk akun multi-role "A • B")
 */
export function hasAnyRole(user: any, targetRoles: string[]): boolean {
  if (!user || targetRoles.length === 0) return false;
  const targetsLower = targetRoles.map(r => r.trim().toLowerCase());
  const extracted = new Set<string>();

  if (Array.isArray(user.roles)) {
    user.roles.forEach((r: unknown) => {
      const s = String(r || '').trim().toLowerCase();
      if (s) extracted.add(s);
    });
  }
  if (user.master_role?.nama_role) {
    String(user.master_role.nama_role)
      .split(/[•,]/)
      .forEach((part: string) => {
        const s = part.trim().toLowerCase();
        if (s) extracted.add(s);
      });
  }

  return targetsLower.some(t => extracted.has(t));
}

/**
 * Mendapatkan label santri binaan spesifik untuk suatu peran/role
 */
export function getUserLabelsForRole(user: any, roleName: string): string[] {
  if (!user || !roleName) return [];
  const roleLabels = parseUserRoleLabels(user, [roleName]);
  const specific = roleLabels[roleName];
  if (specific && specific.length > 0) return specific;
  if (user.labels && Array.isArray(user.labels) && user.labels.length > 0) {
    return user.labels;
  }
  return [];
}
