-- ==============================================================================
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
CREATE POLICY "pengguna_all" ON public.pengguna FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE IF EXISTS public.manage_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "manage_users_all" ON public.manage_users;
CREATE POLICY "manage_users_all" ON public.manage_users FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 1. PASTIKAN MASTER_ROLE LENGKAP & MENGGUNAKAN TIPE JSONB
INSERT INTO public.master_role (id, nama_role, permissions, created_at)
VALUES 
  ('74681d30-de4e-4600-a7a1-5077c0646aad', 'Super Admin', 
   '["akses_induk","edit_induk","validasi_pengajuan","akses_takziran","input_takziran","akses_keuangan","kelola_pengguna","hapus_induk"]'::jsonb, 
   NOW()),
  ('aa404999-fd40-4dc7-9241-0214d57ea45c', 'Guru', 
   '["akses_induk","validasi_pengajuan","akses_keuangan","edit_induk"]'::jsonb, 
   NOW()),
  ('d1000000-0000-0000-0000-000000000001', 'Pentakzir', 
   '["akses_induk","akses_takziran","input_takziran"]'::jsonb, 
   NOW()),
  ('d1000000-0000-0000-0000-000000000002', 'Petugas Absen', 
   '["akses_induk","akses_takziran","input_takziran"]'::jsonb, 
   NOW()),
  ('d1000000-0000-0000-0000-000000000003', 'Wali Kelas', 
   '["akses_induk","akses_takziran"]'::jsonb, 
   NOW())
ON CONFLICT (id) DO UPDATE 
SET 
  nama_role = EXCLUDED.nama_role,
  permissions = EXCLUDED.permissions;

-- Pastikan jika role sudah dibuat tanpa ID spesifik, di-update permissions-nya dengan tipe JSONB
UPDATE public.master_role SET permissions = '["akses_induk","akses_takziran","input_takziran"]'::jsonb WHERE nama_role = 'Pentakzir';
UPDATE public.master_role SET permissions = '["akses_induk","akses_takziran","input_takziran"]'::jsonb WHERE nama_role = 'Petugas Absen';
UPDATE public.master_role SET permissions = '["akses_induk","akses_takziran"]'::jsonb WHERE nama_role = 'Wali Kelas';
UPDATE public.master_role SET permissions = '["akses_induk","edit_induk","validasi_pengajuan","akses_takziran","input_takziran","akses_keuangan","kelola_pengguna","hapus_induk"]'::jsonb WHERE nama_role = 'Super Admin';
UPDATE public.master_role SET permissions = '["akses_induk","validasi_pengajuan","akses_keuangan","edit_induk"]'::jsonb WHERE nama_role = 'Guru';

-- 2. SALIN SELURUH 18 USER KE manage_users (assigned_types & assigned_tags sebagai JSONB)
INSERT INTO public.manage_users (id, email, nickname, role, assigned_types, assigned_tags, created_at, last_seen, last_action)
VALUES
  (
    '447e29e4-4b15-4d75-a049-cce66aae4da0', 
    'daruttauhidpotroyudan@gmail.com', 
    'Admin', 
    'admin', 
    '[]'::jsonb, 
    NULL, 
    '2026-01-20T00:17:03.10642+00:00', 
    '2026-04-06T14:12:45.462+00:00', 
    'Login'
  ),
  (
    '7535fe47-efec-4547-ab8c-68f326cc5eae', 
    'ma2n13@gmail.com', 
    'Admin', 
    'admin', 
    '[]'::jsonb, 
    NULL, 
    '2026-01-20T00:17:03.10642+00:00', 
    '2026-10-15T16:33:24.601+00:00', 
    'Login'
  ),
  (
    '5a24ba1f-9451-4030-8f4a-738c2fa29278', 
    'kholiliabdulhanif@gmail.com', 
    'Kholili', 
    'pentakzir', 
    '[]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-01-20T14:32:29.412727+00:00', 
    '2026-10-16T19:31:50.799+00:00', 
    'Login'
  ),
  (
    'efe0ed0d-efae-471c-80b1-a5d9f232a5dd', 
    'alfanniammuhammad9@gmail.com', 
    'Alfan', 
    'pentakzir', 
    '[]'::jsonb, 
    NULL, 
    '2026-01-20T14:40:54.07763+00:00', 
    '2026-07-22T22:29:28.156+00:00', 
    'Input: Jama''ah Subuh (35 Santri)'
  ),
  (
    '7288edea-68a2-41ff-862d-9e8468a12075', 
    'danilmahasin129@gmail.com', 
    'Danil', 
    'petugas_absen', 
    '["Ro'an","Piket Harian"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-01-20T14:42:10.531564+00:00', 
    '2026-10-17T07:21:24.851+00:00', 
    'Login'
  ),
  (
    '7bf9d9ba-a75a-45ec-be76-cccab71fc07b', 
    'rafipoetra278@gmail.com', 
    'Syarofi', 
    'petugas_absen', 
    '["Kegiatan Malam","Tandzif"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-01-20T14:42:55.416546+00:00', 
    '2026-10-11T14:48:13.562+00:00', 
    'Input: Kegiatan Malam (5 Santri)'
  ),
  (
    '264092b8-a00b-4a98-9a64-d22f0a10dbc3', 
    'tokodaruttauhid@gmail.com', 
    'ai', 
    'petugas_absen', 
    '["Ngaji Subuh","Absen Malam (Menginap)","Imam/adzan Dhuhur"]'::jsonb, 
    NULL, 
    '2026-01-21T16:56:14.721068+00:00', 
    '2026-04-22T15:14:20.303+00:00', 
    'Login'
  ),
  (
    '21a6df79-d557-4fe6-87ee-4a7eddfa36ca', 
    'fathonia2006@gmail.com', 
    'Fathoni', 
    'pentakzir', 
    '[]'::jsonb, 
    '["Kelas 7","Kelas 8","Kelas 9"]'::jsonb, 
    '2026-04-06T14:23:43.204801+00:00', 
    '2026-10-13T15:15:35.107+00:00', 
    'Login'
  ),
  (
    '6c944360-7c14-4f61-898c-f801f2f2b04a', 
    'arrusayfah@gmail.com', 
    'Rus', 
    'wali_kelas', 
    '[]'::jsonb, 
    '["Kelas 12"]'::jsonb, 
    '2026-04-06T14:23:49.752562+00:00', 
    '2026-04-22T05:16:35.47+00:00', 
    'Menghapus prestasi santri'
  ),
  (
    '11ed134e-00b3-4590-a3ba-344a8fc934f5', 
    'fajrian649@gmail.com', 
    'Fajar', 
    'petugas_absen', 
    '["Jama'ah Ashar","Jama'ah Isya","Jama'ah Maghrib","Imam/adzan Ashar","Imam/adzan Isya","Imam/adzan Maghrib","Imam/adzan Subuh"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-04-06T14:40:04.742047+00:00', 
    '2026-09-25T14:48:34.2+00:00', 
    'Login'
  ),
  (
    '3e80ddd4-040f-41c7-9ee9-22b367a87146', 
    'arisnc450@gmail.com', 
    'Abdul Halim Mahmud', 
    'wali_kelas', 
    '[]'::jsonb, 
    '["Kelas 9","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8"]'::jsonb, 
    '2026-04-23T14:12:56.615244+00:00', 
    '2026-04-23T14:26:26.607+00:00', 
    'Login'
  ),
  (
    'e7a37457-bffa-4f56-bfd2-7baf5d42c031', 
    'mutholibalfasirri@gmail.com', 
    'Mutholib ', 
    'wali_kelas', 
    '[]'::jsonb, 
    '["Kelas 11"]'::jsonb, 
    '2026-04-25T00:19:12.535115+00:00', 
    '2026-04-25T00:50:25.678+00:00', 
    'Login'
  ),
  (
    '7301d6cd-7c5a-44b2-9ff7-04d1edf196de', 
    'fajrianahmad558@gmail.com', 
    'Fajar', 
    'petugas_absen', 
    '["Imam/adzan Ashar","Imam/adzan Dhuhur","Imam/adzan Isya","Imam/adzan Maghrib","Imam/adzan Subuh","Jama'ah Ashar","Jama'ah Isya","Jama'ah Maghrib"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-05-12T14:57:20.941586+00:00', 
    '2026-06-09T18:00:26.317+00:00', 
    'Login'
  ),
  (
    '925c8fb3-3ee5-4f51-9fe3-40e43ffec443', 
    'usmanmusthofa4@gmail.com', 
    'Kang usman', 
    'petugas_absen', 
    '["Ngaji Malam"]'::jsonb, 
    '[]'::jsonb, 
    '2026-07-28T14:15:00.450656+00:00', 
    '2026-10-17T08:59:42.109+00:00', 
    'Input: Ngaji Malam (1 Santri)'
  ),
  (
    '0815190b-51e2-4ba0-8282-2c3a2c89710c', 
    'najihnaufal30@gmail.com', 
    'Najih naufal', 
    'petugas_absen', 
    '["Ngaji Sore"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-07-28T14:15:01.937506+00:00', 
    '2026-10-16T04:26:06.486+00:00', 
    'Input: Ngaji Sore (13 Santri)'
  ),
  (
    '144da00c-e8f3-404b-9856-51b3f2f146e0', 
    'mushoffaarbayamin@gmail.com', 
    'Mushoffa Arba', 
    'petugas_absen', 
    '["Kegiatan Malam"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-07-28T14:17:33.311949+00:00', 
    '2026-10-13T13:26:03.392+00:00', 
    'Login'
  ),
  (
    'dc16f2da-6996-429e-a7b6-c91e72a9793a', 
    'mushoffarbayamin192@gmail.com', 
    'Arba', 
    'petugas_absen', 
    '["Kegiatan Malam"]'::jsonb, 
    '["Asli Lor","Dari kidul","Kelas 10","Kelas 11","Kelas 12","Kelas 7","Kelas 8","Kelas 9","Kulon","Mondok Saja","Wetan","متخرّج"]'::jsonb, 
    '2026-09-20T22:13:58.14969+00:00', 
    NULL, 
    NULL
  ),
  (
    '0208cf1a-454c-4d3f-807f-28d019020137', 
    'itegar060108@gmail.com', 
    'Tegar', 
    'petugas_absen', 
    '["Ngaji Subuh"]'::jsonb, 
    '["Kelas 10","Kelas 11","Kelas 12"]'::jsonb, 
    '2026-09-20T22:17:31.131019+00:00', 
    '2026-10-17T02:06:34.885+00:00', 
    'Input: Ngaji Subuh (1 Santri)'
  )
ON CONFLICT (id) DO UPDATE 
SET 
  email = EXCLUDED.email,
  nickname = EXCLUDED.nickname,
  role = EXCLUDED.role,
  assigned_types = EXCLUDED.assigned_types,
  assigned_tags = EXCLUDED.assigned_tags,
  last_seen = EXCLUDED.last_seen,
  last_action = EXCLUDED.last_action;

-- 3. SALIN USER KE TABEL PENGGUNA DENGAN STATUS 'Aktif'
INSERT INTO public.pengguna (id, email, nama_lengkap, role_id, status_akun, usulan_role, created_at)
VALUES
  (
    '447e29e4-4b15-4d75-a049-cce66aae4da0', 
    'daruttauhidpotroyudan@gmail.com', 
    'Admin', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Super Admin' LIMIT 1), 
    'Aktif', 
    'Super Admin', 
    '2026-01-20T00:17:03.10642+00:00'
  ),
  (
    '7535fe47-efec-4547-ab8c-68f326cc5eae', 
    'ma2n13@gmail.com', 
    'Admin', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Super Admin' LIMIT 1), 
    'Aktif', 
    'Super Admin', 
    '2026-01-20T00:17:03.10642+00:00'
  ),
  (
    '5a24ba1f-9451-4030-8f4a-738c2fa29278', 
    'kholiliabdulhanif@gmail.com', 
    'Kholili', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Pentakzir' LIMIT 1), 
    'Aktif', 
    'Pentakzir', 
    '2026-01-20T14:32:29.412727+00:00'
  ),
  (
    'efe0ed0d-efae-471c-80b1-a5d9f232a5dd', 
    'alfanniammuhammad9@gmail.com', 
    'Alfan', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Pentakzir' LIMIT 1), 
    'Aktif', 
    'Pentakzir', 
    '2026-01-20T14:40:54.07763+00:00'
  ),
  (
    '7288edea-68a2-41ff-862d-9e8468a12075', 
    'danilmahasin129@gmail.com', 
    'Danil', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-01-20T14:42:10.531564+00:00'
  ),
  (
    '7bf9d9ba-a75a-45ec-be76-cccab71fc07b', 
    'rafipoetra278@gmail.com', 
    'Syarofi', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-01-20T14:42:55.416546+00:00'
  ),
  (
    '264092b8-a00b-4a98-9a64-d22f0a10dbc3', 
    'tokodaruttauhid@gmail.com', 
    'ai', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-01-21T16:56:14.721068+00:00'
  ),
  (
    '21a6df79-d557-4fe6-87ee-4a7eddfa36ca', 
    'fathonia2006@gmail.com', 
    'Fathoni', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Pentakzir' LIMIT 1), 
    'Aktif', 
    'Pentakzir', 
    '2026-04-06T14:23:43.204801+00:00'
  ),
  (
    '6c944360-7c14-4f61-898c-f801f2f2b04a', 
    'arrusayfah@gmail.com', 
    'Rus', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Wali Kelas' LIMIT 1), 
    'Aktif', 
    'Wali Kelas', 
    '2026-04-06T14:23:49.752562+00:00'
  ),
  (
    '11ed134e-00b3-4590-a3ba-344a8fc934f5', 
    'fajrian649@gmail.com', 
    'Fajar', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-04-06T14:40:04.742047+00:00'
  ),
  (
    '3e80ddd4-040f-41c7-9ee9-22b367a87146', 
    'arisnc450@gmail.com', 
    'Abdul Halim Mahmud', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Wali Kelas' LIMIT 1), 
    'Aktif', 
    'Wali Kelas', 
    '2026-04-23T14:12:56.615244+00:00'
  ),
  (
    'e7a37457-bffa-4f56-bfd2-7baf5d42c031', 
    'mutholibalfasirri@gmail.com', 
    'Mutholib ', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Wali Kelas' LIMIT 1), 
    'Aktif', 
    'Wali Kelas', 
    '2026-04-25T00:19:12.535115+00:00'
  ),
  (
    '7301d6cd-7c5a-44b2-9ff7-04d1edf196de', 
    'fajrianahmad558@gmail.com', 
    'Fajar', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-05-12T14:57:20.941586+00:00'
  ),
  (
    '925c8fb3-3ee5-4f51-9fe3-40e43ffec443', 
    'usmanmusthofa4@gmail.com', 
    'Kang usman', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-07-28T14:15:00.450656+00:00'
  ),
  (
    '0815190b-51e2-4ba0-8282-2c3a2c89710c', 
    'najihnaufal30@gmail.com', 
    'Najih naufal', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-07-28T14:15:01.937506+00:00'
  ),
  (
    '144da00c-e8f3-404b-9856-51b3f2f146e0', 
    'mushoffaarbayamin@gmail.com', 
    'Mushoffa Arba', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-07-28T14:17:33.311949+00:00'
  ),
  (
    'dc16f2da-6996-429e-a7b6-c91e72a9793a', 
    'mushoffarbayamin192@gmail.com', 
    'Arba', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-09-20T22:13:58.14969+00:00'
  ),
  (
    '0208cf1a-454c-4d3f-807f-28d019020137', 
    'itegar060108@gmail.com', 
    'Tegar', 
    (SELECT id FROM public.master_role WHERE nama_role = 'Petugas Absen' LIMIT 1), 
    'Aktif', 
    'Petugas Absen', 
    '2026-09-20T22:17:31.131019+00:00'
  )
ON CONFLICT (id) DO UPDATE 
SET 
  email = EXCLUDED.email,
  nama_lengkap = EXCLUDED.nama_lengkap,
  role_id = EXCLUDED.role_id,
  status_akun = 'Aktif',
  usulan_role = EXCLUDED.usulan_role;

-- 4. BUAT TABEL LOG AKTIVITAS PENGGUNA (RIWAYAT AKTIVITAS SISTEM)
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
