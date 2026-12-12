import { supabase } from '../lib/supabase';
import { srcSupabase } from './legacySyncService';
import { bayarSupabase } from '../lib/bayarSupabase';

export interface SyncedUserResult {
  email: string;
  nickname: string;
  role: string;
  status: 'synced' | 'failed';
  error?: string;
}

export interface UserSyncStats {
  totalSource: number;
  syncedCount: number;
  failedCount: number;
  rolesSynced: string[];
  users: SyncedUserResult[];
  hasFkeyConstraint?: boolean;
}

export const ROLE_DEFINITIONS: Record<string, { roleName: string; permissions: string[] }> = {
  admin: {
    roleName: 'Super Admin',
    permissions: [
      'akses_induk',
      'edit_induk',
      'validasi_pengajuan',
      'akses_takziran',
      'input_takziran',
      'akses_keuangan',
      'kelola_pengguna',
      'hapus_induk'
    ]
  },
  guru: {
    roleName: 'Guru',
    permissions: [
      'akses_induk',
      'validasi_pengajuan',
      'akses_keuangan',
      'edit_induk'
    ]
  },
  bendahara: {
    roleName: 'Bendahara',
    permissions: [
      'akses_keuangan',
      'akses_induk'
    ]
  },
  pentakzir: {
    roleName: 'Pentakzir',
    permissions: [
      'akses_induk',
      'akses_takziran',
      'input_takziran'
    ]
  },
  guru_bk: {
    roleName: 'Guru BK',
    permissions: [
      'akses_induk',
      'akses_takziran',
      'input_takziran',
      'validasi_pengajuan'
    ]
  },
  wali_kelas: {
    roleName: 'Wali Kelas',
    permissions: [
      'akses_induk',
      'akses_takziran'
    ]
  },
  petugas_absen: {
    roleName: 'Petugas Absen',
    permissions: [
      'akses_induk',
      'akses_takziran',
      'input_takziran'
    ]
  },
  guru_mapel: {
    roleName: 'Guru Mapel',
    permissions: [
      'akses_induk',
      'akses_kbm',
      'akses_jadwal'
    ]
  }
};

/**
 * Memastikan seluruh role bawaan santri-app tersedia di tabel master_role Santriva
 */
export async function ensureLegacyRolesExist(targetClient = supabase): Promise<Map<string, string>> {
  const roleNameToId = new Map<string, string>();

  // 1. Ambil role yang saat ini sudah ada
  const { data: existingRoles, error: errFetch } = await targetClient
    .from('master_role')
    .select('id, nama_role, permissions');

  if (errFetch) throw new Error('Gagal memeriksa master_role: ' + errFetch.message);

  existingRoles?.forEach((r: any) => {
    roleNameToId.set(r.nama_role, r.id);
  });

  // 2. Buat role baru jika belum ada
  for (const def of Object.values(ROLE_DEFINITIONS)) {
    if (!roleNameToId.has(def.roleName)) {
      const { data: created, error: errInsert } = await targetClient
        .from('master_role')
        .insert([{
          nama_role: def.roleName,
          permissions: def.permissions
        }])
        .select()
        .single();

      if (!errInsert && created) {
        roleNameToId.set(created.nama_role, created.id);
      }
    } else {
      // Pastikan permissions role selalu lengkap
      const roleId = roleNameToId.get(def.roleName)!;
      await targetClient
        .from('master_role')
        .update({ permissions: def.permissions })
        .eq('id', roleId);
    }
  }

  return roleNameToId;
}

/**
 * Menyinkronkan seluruh pengguna dan hak aksesnya dari santri-app ke Santriva
 */
export async function syncUsersFromLegacy(
  onProgress?: (current: number, total: number, email: string) => void,
  targetClient = supabase
): Promise<UserSyncStats> {
  // 1. Ambil seluruh user dari legacy santri-app
  const { data: legacyUsers, error: errLegacy } = await srcSupabase
    .from('manage_users')
    .select('*');

  if (errLegacy) throw new Error('Gagal mengambil pengguna dari santri-app: ' + errLegacy.message);
  if (!legacyUsers || legacyUsers.length === 0) {
    return {
      totalSource: 0,
      syncedCount: 0,
      failedCount: 0,
      rolesSynced: [],
      users: []
    };
  }

  // 2. Pastikan role telah terdaftar di master_role
  const roleNameToId = await ensureLegacyRolesExist(targetClient);

  const results: SyncedUserResult[] = [];
  let syncedCount = 0;
  let failedCount = 0;
  let hasFkeyConstraint = false;

  // 3. Salin setiap user ke manage_users & pengguna
  for (let i = 0; i < legacyUsers.length; i++) {
    const u = legacyUsers[i];
    const roleConfig = ROLE_DEFINITIONS[u.role] || {
      roleName: 'Guru',
      permissions: ['akses_induk']
    };
    const roleId = roleNameToId.get(roleConfig.roleName) || null;

    if (onProgress) {
      onProgress(i + 1, legacyUsers.length, u.email);
    }

    try {
      // 1. Cek & Upsert ke manage_users (selalu aman karena tanpa foreign key ke auth.users)
      const { data: exMu } = await targetClient
        .from('manage_users')
        .select('id')
        .ilike('email', u.email)
        .maybeSingle();

      const muId = exMu?.id || u.id || (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2));

      const managePayload: Record<string, any> = {
        id: muId,
        email: u.email,
        nickname: u.nickname || u.email,
        role: u.role,
        assigned_types: u.assignedTypes || [],
        assigned_tags: u.assignedTags || [],
        created_at: u.createdAt || new Date().toISOString(),
        last_seen: u.last_seen,
        last_action: u.last_action
      };

      const { error: errMu } = await targetClient
        .from('manage_users')
        .upsert([managePayload]);

      if (errMu) {
        console.warn('Peringatan saat upsert manage_users:', errMu.message);
      }

      // 2. Cek & Upsert ke pengguna (status langsung 'Aktif' dengan role yang sesuai)
      const { data: exP } = await targetClient
        .from('pengguna')
        .select('id')
        .ilike('email', u.email)
        .maybeSingle();

      const pId = exP?.id || u.id || (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2));

      const penggunaPayload: Record<string, any> = {
        id: pId,
        email: u.email,
        nama_lengkap: u.nickname || u.email,
        role_id: roleId,
        status_akun: 'Aktif',
        usulan_role: roleConfig.roleName,
        created_at: u.createdAt || new Date().toISOString()
      };

      const { error: errPengguna } = await targetClient
        .from('pengguna')
        .upsert([penggunaPayload]);

      if (errPengguna) {
        if (errPengguna.message?.includes('pengguna_id_fkey')) {
          console.warn(`Foreign key constraint aktif untuk ${u.email}, akun tetap disimpan di manage_users.`);
          hasFkeyConstraint = true;
        } else {
          throw errPengguna;
        }
      }

      results.push({
        email: u.email,
        nickname: u.nickname || u.email,
        role: roleConfig.roleName,
        status: 'synced'
      });
      syncedCount++;
    } catch (err: any) {
      console.error(`Gagal sinkron user ${u.email}:`, err);
      results.push({
        email: u.email,
        nickname: u.nickname || u.email,
        role: roleConfig.roleName,
        status: 'failed',
        error: err.message
      });
      failedCount++;
    }
  }

  return {
    totalSource: legacyUsers.length,
    syncedCount,
    failedCount,
    rolesSynced: Array.from(roleNameToId.keys()),
    users: results,
    hasFkeyConstraint
  };
}

/**
 * Menyinkronkan akun bendahara dan admin dari santri-bayar (user_roles) ke Santriva
 */
export async function syncUsersFromSantriBayar(
  onProgress?: (current: number, total: number, email: string) => void,
  targetClient = supabase
): Promise<UserSyncStats> {
  // 1. Ambil seluruh user dari santri-bayar
  const { data: bayarUsers, error: errBayar } = await bayarSupabase
    .from('user_roles')
    .select('*');

  if (errBayar) throw new Error('Gagal mengambil pengguna dari santri-bayar: ' + errBayar.message);
  if (!bayarUsers || bayarUsers.length === 0) {
    return {
      totalSource: 0,
      syncedCount: 0,
      failedCount: 0,
      rolesSynced: [],
      users: []
    };
  }

  // 2. Pastikan role (termasuk Bendahara) terdaftar di master_role
  const roleNameToId = await ensureLegacyRolesExist(targetClient);

  const results: SyncedUserResult[] = [];
  let syncedCount = 0;
  let failedCount = 0;
  let hasFkeyConstraint = false;

  for (let i = 0; i < bayarUsers.length; i++) {
    const u = bayarUsers[i];
    const roleName = u.role === 'admin' ? 'Super Admin' : 'Bendahara';
    const roleId = roleNameToId.get(roleName) || null;
    const manageRoleKey = u.role === 'admin' ? 'admin' : 'bendahara';

    if (onProgress) {
      onProgress(i + 1, bayarUsers.length, u.email);
    }

    try {
      // 1. Cek & Simpan ke manage_users Santriva
      const { data: exMu } = await targetClient
        .from('manage_users')
        .select('id')
        .ilike('email', u.email)
        .maybeSingle();

      const muId = exMu?.id || u.id || (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2));

      const managePayload = {
        id: muId,
        email: u.email,
        nickname: u.name || u.email,
        role: manageRoleKey,
        created_at: new Date().toISOString()
      };

      const { error: errMu } = await targetClient
        .from('manage_users')
        .upsert([managePayload]);

      if (errMu) {
        console.warn('Peringatan saat upsert manage_users (bayar):', errMu.message);
      }

      // 2. Cek & Simpan ke pengguna Santriva
      const { data: existingUser } = await targetClient
        .from('pengguna')
        .select('id')
        .ilike('email', u.email)
        .maybeSingle();

      const newId = existingUser?.id || u.id || (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2));

      const payload = {
        id: newId,
        email: u.email,
        nama_lengkap: u.name || u.email,
        role_id: roleId,
        status_akun: u.status === 'approved' ? 'Aktif' : 'Menunggu',
        usulan_role: roleName,
        created_at: new Date().toISOString()
      };

      const { error: errUpsert } = await targetClient
        .from('pengguna')
        .upsert([payload]);

      if (errUpsert) {
        if (errUpsert.message?.includes('pengguna_id_fkey')) {
          console.warn(`Foreign key constraint aktif untuk ${u.email}, akun tetap disimpan di manage_users.`);
          hasFkeyConstraint = true;
        } else {
          throw errUpsert;
        }
      }

      results.push({
        email: u.email,
        nickname: u.name || u.email,
        role: roleName,
        status: 'synced'
      });
      syncedCount++;
    } catch (err: any) {
      console.error(`Gagal sinkron user santri-bayar ${u.email}:`, err);
      results.push({
        email: u.email,
        nickname: u.name || u.email,
        role: roleName,
        status: 'failed',
        error: err.message
      });
      failedCount++;
    }
  }

  return {
    totalSource: bayarUsers.length,
    syncedCount,
    failedCount,
    rolesSynced: Array.from(roleNameToId.keys()),
    users: results,
    hasFkeyConstraint
  };
}

/**
 * Menyinkronkan seluruh akun & hak akses dari santri-app dan santri-bayar sekaligus ke database Santriva
 */
export async function syncAllSystemUsers(
  onProgress?: (current: number, total: number, message: string) => void,
  targetClient = supabase
): Promise<{
  legacyStats: UserSyncStats;
  bayarStats: UserSyncStats;
  totalSynced: number;
  hasFkeyConstraint: boolean;
}> {
  await ensureLegacyRolesExist(targetClient);

  const legacyStats = await syncUsersFromLegacy((curr, tot, email) => {
    if (onProgress) onProgress(curr, tot, `santri-app: ${email}`);
  }, targetClient);

  const bayarStats = await syncUsersFromSantriBayar((curr, tot, email) => {
    if (onProgress) onProgress(curr, tot, `santri-bayar: ${email}`);
  }, targetClient);

  const hasFkeyConstraint = Boolean(legacyStats.hasFkeyConstraint || bayarStats.hasFkeyConstraint);

  return {
    legacyStats,
    bayarStats,
    totalSynced: legacyStats.syncedCount + bayarStats.syncedCount,
    hasFkeyConstraint
  };
}
