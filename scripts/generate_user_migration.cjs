const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const src = createClient(
  'https://mqhszwgdnezdaonwhopb.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1xaHN6d2dkbmV6ZGFvbndob3BiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg3OTEzODMsImV4cCI6MjA4NDM2NzM4M30.PezVTA-hIaK88uCDdeWwp49C7Cg44crz3UpGToxtNeU'
);

async function generate() {
  const { data: users, error } = await src.from('manage_users').select('*').order('createdAt', { ascending: true });
  if (error) {
    console.error(error);
    return;
  }
  console.log('Fetched', users.length, 'users from legacy santri-app.');

  const roleDefs = {
    admin: {
      roleName: 'Super Admin',
      perms: ['akses_induk', 'edit_induk', 'validasi_pengajuan', 'akses_takziran', 'input_takziran', 'akses_keuangan', 'kelola_pengguna', 'hapus_induk']
    },
    pentakzir: {
      roleName: 'Pentakzir',
      perms: ['akses_induk', 'akses_takziran', 'input_takziran']
    },
    petugas_absen: {
      roleName: 'Petugas Absen',
      perms: ['akses_induk', 'akses_takziran', 'input_takziran']
    },
    wali_kelas: {
      roleName: 'Wali Kelas',
      perms: ['akses_induk', 'akses_takziran']
    },
    guru: {
      roleName: 'Guru',
      perms: ['akses_induk', 'validasi_pengajuan', 'akses_keuangan', 'edit_induk']
    }
  };

  let sql = `-- ==============================================================================
-- MIGRASI PENGGUNA & ROLE DARI SANTRI-APP KE SANTRIVA
-- Tanggal: 17 Oktober 2026
-- Keterangan: Idempoten, seluruh tipe JSONB disesuaikan dengan skema PostgreSQL.
--             Menambahkan seluruh 18 pengguna ke manage_users dan pengguna
--             dengan status 'Aktif', kebijakan RLS, serta tabel user_activity_logs.
-- ==============================================================================

-- 0. PASTIKAN KEBIJAKAN AKSES (RLS) & LEPAS CONSTRAINT KE auth.users AGAR PENGGUNA MIGRASI DAPAT DISIMPAN
ALTER TABLE IF EXISTS public.pengguna DROP CONSTRAINT IF EXISTS pengguna_id_fkey;

ALTER TABLE IF EXISTS public.pengguna ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pengguna_all" ON public.pengguna;
CREATE POLICY "pengguna_all" ON public.pengguna FOR ALL TO public USING (true) WITH CHECK (true);

ALTER TABLE IF EXISTS public.manage_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "manage_users_all" ON public.manage_users;
CREATE POLICY "manage_users_all" ON public.manage_users FOR ALL TO public USING (true) WITH CHECK (true);

-- 1. PASTIKAN MASTER_ROLE LENGKAP & MENGGUNAKAN TIPE JSONB
INSERT INTO public.master_role (id, nama_role, permissions, created_at)
VALUES 
  ('74681d30-de4e-4600-a7a1-5077c0646aad', 'Super Admin', 
   '${JSON.stringify(roleDefs.admin.perms)}'::jsonb, 
   NOW()),
  ('aa404999-fd40-4dc7-9241-0214d57ea45c', 'Guru', 
   '${JSON.stringify(roleDefs.guru.perms)}'::jsonb, 
   NOW()),
  ('d1000000-0000-0000-0000-000000000001', 'Pentakzir', 
   '${JSON.stringify(roleDefs.pentakzir.perms)}'::jsonb, 
   NOW()),
  ('d1000000-0000-0000-0000-000000000002', 'Petugas Absen', 
   '${JSON.stringify(roleDefs.petugas_absen.perms)}'::jsonb, 
   NOW()),
  ('d1000000-0000-0000-0000-000000000003', 'Wali Kelas', 
   '${JSON.stringify(roleDefs.wali_kelas.perms)}'::jsonb, 
   NOW())
ON CONFLICT (id) DO UPDATE 
SET 
  nama_role = EXCLUDED.nama_role,
  permissions = EXCLUDED.permissions;

-- Pastikan jika role sudah dibuat tanpa ID spesifik, di-update permissions-nya dengan tipe JSONB
UPDATE public.master_role SET permissions = '${JSON.stringify(roleDefs.pentakzir.perms)}'::jsonb WHERE nama_role = 'Pentakzir';
UPDATE public.master_role SET permissions = '${JSON.stringify(roleDefs.petugas_absen.perms)}'::jsonb WHERE nama_role = 'Petugas Absen';
UPDATE public.master_role SET permissions = '${JSON.stringify(roleDefs.wali_kelas.perms)}'::jsonb WHERE nama_role = 'Wali Kelas';
UPDATE public.master_role SET permissions = '${JSON.stringify(roleDefs.admin.perms)}'::jsonb WHERE nama_role = 'Super Admin';
UPDATE public.master_role SET permissions = '${JSON.stringify(roleDefs.guru.perms)}'::jsonb WHERE nama_role = 'Guru';

-- 2. SALIN SELURUH 18 USER KE manage_users (assigned_types & assigned_tags sebagai JSONB)
INSERT INTO public.manage_users (id, email, nickname, role, assigned_types, assigned_tags, created_at, last_seen, last_action)
VALUES
`;

  const muRows = users.map(u => {
    const typesJson = JSON.stringify(u.assignedTypes || []);
    const tagsJson = u.assignedTags ? JSON.stringify(u.assignedTags) : null;
    const actionVal = u.last_action ? `'${u.last_action.replace(/'/g, "''")}'` : 'NULL';
    const lastSeenVal = u.last_seen ? `'${u.last_seen}'` : 'NULL';
    const tagsVal = tagsJson ? `'${tagsJson.replace(/'/g, "''")}'::jsonb` : 'NULL';

    return `  (
    '${u.id}', 
    '${u.email}', 
    '${(u.nickname || u.email).replace(/'/g, "''")}', 
    '${u.role}', 
    '${typesJson}'::jsonb, 
    ${tagsVal}, 
    '${u.createdAt || new Date().toISOString()}', 
    ${lastSeenVal}, 
    ${actionVal}
  )`;
  }).join(',\n');

  sql += muRows + `\nON CONFLICT (id) DO UPDATE 
SET 
  email = EXCLUDED.email,
  nickname = EXCLUDED.nickname,
  role = EXCLUDED.role,
  assigned_types = EXCLUDED.assigned_types,
  assigned_tags = EXCLUDED.assigned_tags,
  last_seen = EXCLUDED.last_seen,
  last_action = EXCLUDED.last_action;\n\n`;

  sql += `-- 3. SALIN USER KE TABEL PENGGUNA DENGAN STATUS 'Aktif'
INSERT INTO public.pengguna (id, email, nama_lengkap, role_id, status_akun, usulan_role, created_at)
VALUES
`;

  const pRows = users.map(u => {
    const roleConfig = roleDefs[u.role] || roleDefs.guru;
    const namaVal = (u.nickname || u.email).replace(/'/g, "''");
    return `  (
    '${u.id}', 
    '${u.email}', 
    '${namaVal}', 
    (SELECT id FROM public.master_role WHERE nama_role = '${roleConfig.roleName}' LIMIT 1), 
    'Aktif', 
    '${roleConfig.roleName}', 
    '${u.createdAt || new Date().toISOString()}'
  )`;
  }).join(',\n');

  sql += pRows + `\nON CONFLICT (id) DO UPDATE 
SET 
  email = EXCLUDED.email,
  nama_lengkap = EXCLUDED.nama_lengkap,
  role_id = EXCLUDED.role_id,
  status_akun = 'Aktif',
  usulan_role = EXCLUDED.usulan_role;\n\n`;

  sql += `-- 4. BUAT TABEL LOG AKTIVITAS PENGGUNA (RIWAYAT AKTIVITAS SISTEM)
CREATE TABLE IF NOT EXISTS public.user_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text,
  email text,
  user_name text,
  action text NOT NULL,
  details text,
  type text DEFAULT 'sistem',
  created_at timestamptz DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.user_activity_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_activity_logs_all" ON public.user_activity_logs;
CREATE POLICY "user_activity_logs_all" ON public.user_activity_logs FOR ALL TO public USING (true) WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
`;

  fs.writeFileSync('d:\\Project\\santriva\\supabase\\migrations\\20261017_sync_users_from_legacy.sql', sql, 'utf8');
  console.log('Successfully wrote updated 20261017_sync_users_from_legacy.sql with JSONB casting!');
}

generate();
