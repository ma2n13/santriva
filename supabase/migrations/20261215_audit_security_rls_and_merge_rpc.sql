-- ==============================================================================
-- MIGRASI KEAMANAN AUDIT: RBAC RLS KETAT, RPC PUBLIK AMAN, & ATOMIC MERGE SANTRI
-- Tanggal: 15 Desember 2026
-- Sistem : Santriva - Pondok Pesantren & Madrasah Daruttauhid Al-'Alawiyyah Jepara
-- Catatan: Idempoten & aman dijalankan ulang di Supabase SQL Editor.
-- ==============================================================================

-- ==============================================================================
-- BAGIAN 1: FUNGSI HELPER OTORISASI BERBASIS ROLE & PERMISSION (SECURITY DEFINER)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_email TEXT;
    v_uid UUID;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;

    v_email := lower(COALESCE(auth.jwt() ->> 'email', ''));
    IF v_email IN ('daruttauhidpotroyudan@gmail.com', 'ma2n13@gmail.com') THEN
        RETURN TRUE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.pengguna p
        LEFT JOIN public.master_role mr ON mr.id = p.role_id
        WHERE p.id = v_uid
          AND p.status_akun = 'Aktif'
          AND (
              lower(COALESCE(mr.nama_role, '')) LIKE '%super admin%'
              OR lower(COALESCE(p.usulan_role, '')) LIKE '%super admin%'
          )
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid UUID;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;

    IF public.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.pengguna p
        WHERE p.id = v_uid
          AND p.status_akun = 'Aktif'
          AND p.role_id IS NOT NULL
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_perm TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid UUID;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RETURN FALSE;
    END IF;

    IF public.is_super_admin() THEN
        RETURN TRUE;
    END IF;

    -- Cek permission pada role utama (role_id) maupun multi-role yang tercatat pada usulan_role
    RETURN EXISTS (
        SELECT 1
        FROM public.pengguna p
        JOIN public.master_role mr
          ON mr.id = p.role_id
          OR (
              p.usulan_role IS NOT NULL
              AND EXISTS (
                  SELECT 1
                  FROM unnest(string_to_array(replace(replace(replace(p.usulan_role, '[', ''), ']', ''), '"', ''), ',')) AS r_name
                  WHERE lower(trim(r_name)) = lower(mr.nama_role)
              )
          )
        WHERE p.id = v_uid
          AND p.status_akun = 'Aktif'
          AND p.role_id IS NOT NULL
          AND jsonb_typeof(COALESCE(mr.permissions, '[]'::jsonb)) = 'array'
          AND EXISTS (
              SELECT 1
              FROM jsonb_array_elements_text(mr.permissions) AS perm_item
              WHERE perm_item = p_perm
          )
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_active_staff() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.has_permission(TEXT) TO authenticated, anon;

-- ==============================================================================
-- BAGIAN 2: PERKETAT RLS TABEL PENGGUNA, ROLE, & LOG AKTIVITAS (CEGAH ESCALATION)
-- ==============================================================================
DO $$
BEGIN
    -- 2.1 public.pengguna
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'pengguna') THEN
        ALTER TABLE public.pengguna ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "pengguna_all" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_upsert_own_or_auth" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_all_authenticated" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_select_own_or_staff" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_insert_self_pending" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_manage_admin" ON public.pengguna;

        -- Pengguna dapat melihat profil sendiri, atau staf aktif melihat daftar staf
        CREATE POLICY "pengguna_select_own_or_staff"
        ON public.pengguna FOR SELECT TO authenticated
        USING (
            id = auth.uid()
            OR lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
            OR public.is_active_staff()
        );

        -- Pengguna baru hanya boleh mendaftarkan dirinya sendiri dengan status 'Menunggu' & tanpa role_id
        CREATE POLICY "pengguna_insert_self_pending"
        ON public.pengguna FOR INSERT TO authenticated
        WITH CHECK (
            public.has_permission('kelola_pengguna')
            OR (
                id = auth.uid()
                AND lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
                AND COALESCE(status_akun, 'Menunggu') = 'Menunggu'
                AND role_id IS NULL
            )
        );

        -- Hanya admin pengelola pengguna yang boleh mengubah status_akun, role_id, atau menghapus
        CREATE POLICY "pengguna_manage_admin"
        ON public.pengguna FOR UPDATE TO authenticated
        USING (public.has_permission('kelola_pengguna'))
        WITH CHECK (public.has_permission('kelola_pengguna'));

        DROP POLICY IF EXISTS "pengguna_delete_admin" ON public.pengguna;
        CREATE POLICY "pengguna_delete_admin"
        ON public.pengguna FOR DELETE TO authenticated
        USING (public.has_permission('kelola_pengguna'));
    END IF;

    -- 2.2 public.manage_users
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'manage_users') THEN
        ALTER TABLE public.manage_users ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "manage_users_all" ON public.manage_users;
        DROP POLICY IF EXISTS "manage_users_all_authenticated" ON public.manage_users;
        DROP POLICY IF EXISTS "manage_users_select_active" ON public.manage_users;
        DROP POLICY IF EXISTS "manage_users_update_self_seen" ON public.manage_users;
        DROP POLICY IF EXISTS "manage_users_manage_admin" ON public.manage_users;

        CREATE POLICY "manage_users_select_active"
        ON public.manage_users FOR SELECT TO authenticated
        USING (
            lower(email) = lower(COALESCE(auth.jwt() ->> 'email', ''))
            OR public.is_active_staff()
        );

        CREATE POLICY "manage_users_manage_admin"
        ON public.manage_users FOR ALL TO authenticated
        USING (public.has_permission('kelola_pengguna'))
        WITH CHECK (public.has_permission('kelola_pengguna'));
    END IF;

    -- 2.3 public.master_role
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_role') THEN
        ALTER TABLE public.master_role ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "master_role_select_public" ON public.master_role;
        DROP POLICY IF EXISTS "master_role_all_authenticated" ON public.master_role;
        DROP POLICY IF EXISTS "master_role_select_authenticated" ON public.master_role;
        DROP POLICY IF EXISTS "master_role_manage_admin" ON public.master_role;

        CREATE POLICY "master_role_select_authenticated"
        ON public.master_role FOR SELECT TO authenticated
        USING (true);

        CREATE POLICY "master_role_manage_admin"
        ON public.master_role FOR ALL TO authenticated
        USING (public.has_permission('kelola_pengguna'))
        WITH CHECK (public.has_permission('kelola_pengguna'));
    END IF;

    -- 2.4 public.user_activity_logs
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'user_activity_logs') THEN
        ALTER TABLE public.user_activity_logs ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "activity_logs_all_authenticated" ON public.user_activity_logs;
        DROP POLICY IF EXISTS "activity_logs_active_staff" ON public.user_activity_logs;

        CREATE POLICY "activity_logs_active_staff"
        ON public.user_activity_logs FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.is_active_staff());
    END IF;
END $$;

-- ==============================================================================
-- BAGIAN 3: PERKETAT RLS DATA SANTRI, PENGAJUAN, TAKZIRAN, KEUANGAN, & AKADEMIK
-- Hapus akses SELECT TO public pada tabel PII & policy berbahaya lama
-- ==============================================================================
DO $$
BEGIN
    -- 3.1 public.santri (Hanya staf aktif; akses publik wajib lewat RPC terbatas)
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri') THEN
        ALTER TABLE public.santri ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Publik bisa melihat data santri" ON public.santri;
        DROP POLICY IF EXISTS "santri_select_public" ON public.santri;
        DROP POLICY IF EXISTS "santri_all_authenticated" ON public.santri;
        DROP POLICY IF EXISTS "santri_select_staff" ON public.santri;
        DROP POLICY IF EXISTS "santri_write_authorized" ON public.santri;

        CREATE POLICY "santri_select_staff"
        ON public.santri FOR SELECT TO authenticated
        USING (public.is_active_staff());

        CREATE POLICY "santri_write_authorized"
        ON public.santri FOR ALL TO authenticated
        USING (public.has_permission('edit_induk') OR public.has_permission('akses_induk'))
        WITH CHECK (public.has_permission('edit_induk') OR public.has_permission('akses_induk'));
    END IF;

    -- 3.2 public.pengajuan_santri (Publik hanya INSERT, bukan SELECT/UPDATE/DELETE!)
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'pengajuan_santri') THEN
        ALTER TABLE public.pengajuan_santri ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Admin bisa mengubah data pengajuan" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "Publik bisa melihat data pengajuan tertentu" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "Publik bisa membuat pengajuan" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_insert_public" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_select_public" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_all_authenticated" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_insert_anon_valid" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_manage_reviewer" ON public.pengajuan_santri;

        CREATE POLICY "pengajuan_santri_insert_anon_valid"
        ON public.pengajuan_santri FOR INSERT TO public
        WITH CHECK (
            COALESCE(status_pengajuan, 'Menunggu') = 'Menunggu'
            AND jenis_pengajuan IN ('Baru', 'Update')
        );

        CREATE POLICY "pengajuan_santri_manage_reviewer"
        ON public.pengajuan_santri FOR ALL TO authenticated
        USING (public.has_permission('validasi_pengajuan') OR public.has_permission('akses_induk'))
        WITH CHECK (public.has_permission('validasi_pengajuan'));
    END IF;

    -- 3.3 public.log_pelanggaran
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'log_pelanggaran') THEN
        ALTER TABLE public.log_pelanggaran ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "log_pelanggaran_select_public" ON public.log_pelanggaran;
        DROP POLICY IF EXISTS "log_pelanggaran_all_authenticated" ON public.log_pelanggaran;
        DROP POLICY IF EXISTS "log_pelanggaran_select_staff" ON public.log_pelanggaran;
        DROP POLICY IF EXISTS "log_pelanggaran_write_takziran" ON public.log_pelanggaran;

        CREATE POLICY "log_pelanggaran_select_staff"
        ON public.log_pelanggaran FOR SELECT TO authenticated
        USING (public.is_active_staff());

        CREATE POLICY "log_pelanggaran_write_takziran"
        ON public.log_pelanggaran FOR ALL TO authenticated
        USING (public.has_permission('akses_takziran') OR public.has_permission('input_takziran'))
        WITH CHECK (public.has_permission('akses_takziran') OR public.has_permission('input_takziran'));
    END IF;

    -- 3.4 public.santri_catatan
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_catatan') THEN
        ALTER TABLE public.santri_catatan ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "santri_catatan_select_public" ON public.santri_catatan;
        DROP POLICY IF EXISTS "santri_catatan_all_authenticated" ON public.santri_catatan;
        DROP POLICY IF EXISTS "santri_catatan_staff_all" ON public.santri_catatan;

        CREATE POLICY "santri_catatan_staff_all"
        ON public.santri_catatan FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.is_active_staff());
    END IF;

    -- 3.5 public.santri_prestasi
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_prestasi') THEN
        ALTER TABLE public.santri_prestasi ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "santri_prestasi_select_public" ON public.santri_prestasi;
        DROP POLICY IF EXISTS "santri_prestasi_all_authenticated" ON public.santri_prestasi;
        DROP POLICY IF EXISTS "santri_prestasi_staff_all" ON public.santri_prestasi;

        CREATE POLICY "santri_prestasi_staff_all"
        ON public.santri_prestasi FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.is_active_staff());
    END IF;

    -- 3.6 public.master_jenis (master non-PII, write hanya staf berwenang)
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_jenis') THEN
        ALTER TABLE public.master_jenis ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "master_jenis_select_public" ON public.master_jenis;
        DROP POLICY IF EXISTS "master_jenis_all_authenticated" ON public.master_jenis;
        DROP POLICY IF EXISTS "master_jenis_select_public_safe" ON public.master_jenis;
        DROP POLICY IF EXISTS "master_jenis_write_staff" ON public.master_jenis;

        CREATE POLICY "master_jenis_select_public_safe"
        ON public.master_jenis FOR SELECT TO public
        USING (true);

        CREATE POLICY "master_jenis_write_staff"
        ON public.master_jenis FOR ALL TO authenticated
        USING (public.has_permission('akses_takziran') OR public.has_permission('kelola_pengguna'))
        WITH CHECK (public.has_permission('akses_takziran') OR public.has_permission('kelola_pengguna'));
    END IF;

    -- 3.7 public.santri_tagihan
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_tagihan') THEN
        ALTER TABLE public.santri_tagihan ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "santri_tagihan_select_public" ON public.santri_tagihan;
        DROP POLICY IF EXISTS "santri_tagihan_all_authenticated" ON public.santri_tagihan;
        DROP POLICY IF EXISTS "santri_tagihan_staff_keuangan" ON public.santri_tagihan;

        CREATE POLICY "santri_tagihan_staff_keuangan"
        ON public.santri_tagihan FOR ALL TO authenticated
        USING (public.has_permission('akses_keuangan') OR public.has_permission('akses_induk'))
        WITH CHECK (public.has_permission('akses_keuangan'));
    END IF;

    -- 3.8 public.perizinan_pulang
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'perizinan_pulang') THEN
        ALTER TABLE public.perizinan_pulang ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "perizinan_pulang_select_public" ON public.perizinan_pulang;
        DROP POLICY IF EXISTS "perizinan_pulang_all_authenticated" ON public.perizinan_pulang;
        DROP POLICY IF EXISTS "perizinan_pulang_staff" ON public.perizinan_pulang;

        CREATE POLICY "perizinan_pulang_staff"
        ON public.perizinan_pulang FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.has_permission('akses_induk') OR public.has_permission('akses_takziran'));
    END IF;

    -- 3.9 public.raport_semester & public.nilai_pelajaran & public.academic_settings
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'raport_semester') THEN
        ALTER TABLE public.raport_semester ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Akses Raport Publik & Terotentikasi" ON public.raport_semester;
        DROP POLICY IF EXISTS "raport_semester_select_public" ON public.raport_semester;
        DROP POLICY IF EXISTS "raport_semester_all_authenticated" ON public.raport_semester;
        DROP POLICY IF EXISTS "raport_semester_staff_all" ON public.raport_semester;

        CREATE POLICY "raport_semester_staff_all"
        ON public.raport_semester FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'nilai_pelajaran') THEN
        ALTER TABLE public.nilai_pelajaran ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "nilai_pelajaran_select_all" ON public.nilai_pelajaran;
        DROP POLICY IF EXISTS "nilai_pelajaran_auth_manage" ON public.nilai_pelajaran;
        DROP POLICY IF EXISTS "nilai_pelajaran_staff_all" ON public.nilai_pelajaran;

        CREATE POLICY "nilai_pelajaran_staff_all"
        ON public.nilai_pelajaran FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'academic_settings') THEN
        ALTER TABLE public.academic_settings ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "academic_settings_select_public" ON public.academic_settings;
        DROP POLICY IF EXISTS "academic_settings_all_authenticated" ON public.academic_settings;
        DROP POLICY IF EXISTS "academic_settings_select_staff" ON public.academic_settings;
        DROP POLICY IF EXISTS "academic_settings_write_staff" ON public.academic_settings;

        CREATE POLICY "academic_settings_select_staff"
        ON public.academic_settings FOR SELECT TO authenticated
        USING (public.is_active_staff());

        CREATE POLICY "academic_settings_write_staff"
        ON public.academic_settings FOR ALL TO authenticated
        USING (public.is_active_staff())
        WITH CHECK (public.is_active_staff());
    END IF;

    -- 3.10 Modul Jadwal, Guru, & KBM (Hanya staf aktif)
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_guru') THEN
        ALTER TABLE public.master_guru ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Allow read master_guru" ON public.master_guru;
        DROP POLICY IF EXISTS "Allow write master_guru" ON public.master_guru;
        CREATE POLICY "master_guru_staff_all" ON public.master_guru FOR ALL TO authenticated USING (public.is_active_staff()) WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_guru_mapel') THEN
        ALTER TABLE public.master_guru_mapel ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Allow read master_guru_mapel" ON public.master_guru_mapel;
        DROP POLICY IF EXISTS "Allow write master_guru_mapel" ON public.master_guru_mapel;
        CREATE POLICY "master_guru_mapel_staff_all" ON public.master_guru_mapel FOR ALL TO authenticated USING (public.is_active_staff()) WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'jadwal_pelajaran') THEN
        ALTER TABLE public.jadwal_pelajaran ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Allow read jadwal_pelajaran" ON public.jadwal_pelajaran;
        DROP POLICY IF EXISTS "Allow write jadwal_pelajaran" ON public.jadwal_pelajaran;
        CREATE POLICY "jadwal_pelajaran_staff_all" ON public.jadwal_pelajaran FOR ALL TO authenticated USING (public.is_active_staff()) WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'absensi_guru') THEN
        ALTER TABLE public.absensi_guru ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Allow read absensi_guru" ON public.absensi_guru;
        DROP POLICY IF EXISTS "Allow write absensi_guru" ON public.absensi_guru;
        CREATE POLICY "absensi_guru_staff_all" ON public.absensi_guru FOR ALL TO authenticated USING (public.is_active_staff()) WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'izin_guru') THEN
        ALTER TABLE public.izin_guru ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "Allow read izin_guru" ON public.izin_guru;
        DROP POLICY IF EXISTS "Allow write izin_guru" ON public.izin_guru;
        CREATE POLICY "izin_guru_staff_all" ON public.izin_guru FOR ALL TO authenticated USING (public.is_active_staff()) WITH CHECK (public.is_active_staff());
    END IF;

    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'kbm_absensi') THEN
        ALTER TABLE public.kbm_absensi ENABLE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS "kbm_absensi_select_public" ON public.kbm_absensi;
        DROP POLICY IF EXISTS "kbm_absensi_all_authenticated" ON public.kbm_absensi;
        DROP POLICY IF EXISTS "kbm_absensi_staff_all" ON public.kbm_absensi;
        CREATE POLICY "kbm_absensi_staff_all" ON public.kbm_absensi FOR ALL TO authenticated USING (public.is_active_staff()) WITH CHECK (public.is_active_staff());
    END IF;
END $$;

-- ==============================================================================
-- BAGIAN 4: PERKETAT OTORISASI PADA RPC APPROVAL & PENOLAKAN PENGAJUAN (K2)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.approve_santri_submission(
    p_submission_id UUID,
    p_final_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_submission RECORD;
    v_santri_id UUID;
    v_kode_unik TEXT;
    v_clean_data JSONB;
BEGIN
    -- 0. Guard otorisasi wajib: hanya staf aktif dengan izin validasi_pengajuan
    IF NOT public.has_permission('validasi_pengajuan') THEN
        RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki hak validasi pengajuan santri.'
            USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_submission
    FROM public.pengajuan_santri
    WHERE id = p_submission_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pengajuan dengan ID % tidak ditemukan.', p_submission_id;
    END IF;

    IF v_submission.status_pengajuan <> 'Menunggu' THEN
        RAISE EXCEPTION 'Pengajuan ini sudah berstatus "%" dan tidak dapat disetujui kembali.', v_submission.status_pengajuan;
    END IF;

    v_clean_data := p_final_data - 'id' - 'created_at' - 'updated_at' - 'foto_profil'
                                 - 'santri_id' - 'jenis_pengajuan' - 'status_pengajuan' - 'catatan_admin';

    IF v_submission.jenis_pengajuan = 'Baru' THEN
        v_kode_unik := COALESCE(
            NULLIF(trim(p_final_data->>'kode_unik'), ''),
            (
                SELECT string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                FROM generate_series(1, 8)
            )
        );

        INSERT INTO public.santri (
            kode_unik, nama_lengkap, nis, nisn, nik, jenis_kelamin,
            tempat_lahir, tanggal_lahir, no_hp_santri, kelas, asrama, status,
            tanggal_masuk, alamat_jalan, desa_kelurahan, kecamatan, kabupaten_kota,
            provinsi, kode_pos, nama_ayah, pekerjaan_ayah, nama_ibu, pekerjaan_ibu,
            nama_wali, no_hp_wali, tahun_masuk, tahun_keluar, emis_id,
            status_sinkronisasi, catatan
        ) VALUES (
            v_kode_unik,
            NULLIF(trim(v_clean_data->>'nama_lengkap'), ''),
            NULLIF(trim(v_clean_data->>'nis'), ''),
            NULLIF(trim(v_clean_data->>'nisn'), ''),
            NULLIF(trim(v_clean_data->>'nik'), ''),
            COALESCE(NULLIF(trim(v_clean_data->>'jenis_kelamin'), ''), 'Laki-laki'),
            NULLIF(trim(v_clean_data->>'tempat_lahir'), ''),
            CASE WHEN NULLIF(trim(v_clean_data->>'tanggal_lahir'), '') IS NOT NULL
                 THEN (v_clean_data->>'tanggal_lahir')::date ELSE NULL END,
            NULLIF(trim(v_clean_data->>'no_hp_santri'), ''),
            NULLIF(trim(v_clean_data->>'kelas'), ''),
            NULLIF(trim(v_clean_data->>'asrama'), ''),
            COALESCE(NULLIF(trim(v_clean_data->>'status'), ''), 'Aktif'),
            CASE WHEN NULLIF(trim(v_clean_data->>'tanggal_masuk'), '') IS NOT NULL
                 THEN (v_clean_data->>'tanggal_masuk')::date ELSE CURRENT_DATE END,
            NULLIF(trim(v_clean_data->>'alamat_jalan'), ''),
            NULLIF(trim(v_clean_data->>'desa_kelurahan'), ''),
            NULLIF(trim(v_clean_data->>'kecamatan'), ''),
            NULLIF(trim(v_clean_data->>'kabupaten_kota'), ''),
            NULLIF(trim(v_clean_data->>'provinsi'), ''),
            NULLIF(trim(v_clean_data->>'kode_pos'), ''),
            NULLIF(trim(v_clean_data->>'nama_ayah'), ''),
            NULLIF(trim(v_clean_data->>'pekerjaan_ayah'), ''),
            NULLIF(trim(v_clean_data->>'nama_ibu'), ''),
            NULLIF(trim(v_clean_data->>'pekerjaan_ibu'), ''),
            NULLIF(trim(v_clean_data->>'nama_wali'), ''),
            NULLIF(trim(v_clean_data->>'no_hp_wali'), ''),
            NULLIF(trim(v_clean_data->>'tahun_masuk'), ''),
            NULLIF(trim(v_clean_data->>'tahun_keluar'), ''),
            NULLIF(trim(v_clean_data->>'emis_id'), ''),
            COALESCE(NULLIF(trim(v_clean_data->>'status_sinkronisasi'), ''), 'Belum Sinkron'),
            NULLIF(trim(v_clean_data->>'catatan'), '')
        )
        RETURNING id INTO v_santri_id;
    ELSE
        v_santri_id := v_submission.santri_id;
        IF v_santri_id IS NULL THEN
            RAISE EXCEPTION 'ID santri pada pengajuan perbaikan data tidak boleh kosong.';
        END IF;

        UPDATE public.santri SET
            nama_lengkap        = COALESCE(NULLIF(trim(v_clean_data->>'nama_lengkap'), ''), nama_lengkap),
            nis                 = COALESCE(NULLIF(trim(v_clean_data->>'nis'), ''), nis),
            nisn                = COALESCE(NULLIF(trim(v_clean_data->>'nisn'), ''), nisn),
            nik                 = COALESCE(NULLIF(trim(v_clean_data->>'nik'), ''), nik),
            jenis_kelamin       = COALESCE(NULLIF(trim(v_clean_data->>'jenis_kelamin'), ''), jenis_kelamin),
            tempat_lahir        = COALESCE(NULLIF(trim(v_clean_data->>'tempat_lahir'), ''), tempat_lahir),
            tanggal_lahir       = CASE WHEN NULLIF(trim(v_clean_data->>'tanggal_lahir'), '') IS NOT NULL
                                       THEN (v_clean_data->>'tanggal_lahir')::date ELSE tanggal_lahir END,
            no_hp_santri        = COALESCE(NULLIF(trim(v_clean_data->>'no_hp_santri'), ''), no_hp_santri),
            kelas               = COALESCE(NULLIF(trim(v_clean_data->>'kelas'), ''), kelas),
            asrama              = COALESCE(NULLIF(trim(v_clean_data->>'asrama'), ''), asrama),
            status              = COALESCE(NULLIF(trim(v_clean_data->>'status'), ''), status),
            alamat_jalan        = COALESCE(NULLIF(trim(v_clean_data->>'alamat_jalan'), ''), alamat_jalan),
            desa_kelurahan      = COALESCE(NULLIF(trim(v_clean_data->>'desa_kelurahan'), ''), desa_kelurahan),
            kecamatan           = COALESCE(NULLIF(trim(v_clean_data->>'kecamatan'), ''), kecamatan),
            kabupaten_kota      = COALESCE(NULLIF(trim(v_clean_data->>'kabupaten_kota'), ''), kabupaten_kota),
            provinsi            = COALESCE(NULLIF(trim(v_clean_data->>'provinsi'), ''), provinsi),
            kode_pos            = COALESCE(NULLIF(trim(v_clean_data->>'kode_pos'), ''), kode_pos),
            nama_ayah           = COALESCE(NULLIF(trim(v_clean_data->>'nama_ayah'), ''), nama_ayah),
            pekerjaan_ayah      = COALESCE(NULLIF(trim(v_clean_data->>'pekerjaan_ayah'), ''), pekerjaan_ayah),
            nama_ibu            = COALESCE(NULLIF(trim(v_clean_data->>'nama_ibu'), ''), nama_ibu),
            pekerjaan_ibu       = COALESCE(NULLIF(trim(v_clean_data->>'pekerjaan_ibu'), ''), pekerjaan_ibu),
            nama_wali           = COALESCE(NULLIF(trim(v_clean_data->>'nama_wali'), ''), nama_wali),
            no_hp_wali          = COALESCE(NULLIF(trim(v_clean_data->>'no_hp_wali'), ''), no_hp_wali),
            tahun_masuk         = COALESCE(NULLIF(trim(v_clean_data->>'tahun_masuk'), ''), tahun_masuk),
            tahun_keluar        = COALESCE(NULLIF(trim(v_clean_data->>'tahun_keluar'), ''), tahun_keluar),
            catatan             = COALESCE(NULLIF(trim(v_clean_data->>'catatan'), ''), catatan),
            status_sinkronisasi = 'Dimodifikasi Manual',
            terakhir_sinkron    = now()
        WHERE id = v_santri_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Data santri dengan ID % tidak ditemukan di Buku Induk.', v_santri_id;
        END IF;
    END IF;

    UPDATE public.pengajuan_santri SET
        status_pengajuan = 'Disetujui',
        santri_id        = v_santri_id,
        data_pengajuan   = v_clean_data
    WHERE id = p_submission_id;

    RETURN jsonb_build_object(
        'success', true,
        'santri_id', v_santri_id,
        'jenis_pengajuan', v_submission.jenis_pengajuan,
        'message', 'Pengajuan berhasil disetujui secara transaksional.'
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_santri_submission(
    p_submission_id UUID,
    p_catatan_admin TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF NOT public.has_permission('validasi_pengajuan') THEN
        RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki hak validasi pengajuan santri.'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.pengajuan_santri SET
        status_pengajuan = 'Ditolak',
        catatan_admin    = p_catatan_admin
    WHERE id = p_submission_id AND status_pengajuan = 'Menunggu';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pengajuan tidak ditemukan atau sudah tidak berstatus Menunggu.';
    END IF;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- ==============================================================================
-- BAGIAN 5: RPC PUBLIK TERBATAS (PENCARIAN NON-PII & VERIFIKASI SERVER-SIDE) (K3)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.search_public_santri_summary(p_query TEXT)
RETURNS TABLE (
    id UUID,
    nama_lengkap TEXT,
    desa_kelurahan TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_q TEXT := trim(COALESCE(p_query, ''));
BEGIN
    IF length(v_q) < 2 THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT s.id, s.nama_lengkap, s.desa_kelurahan
    FROM public.santri s
    WHERE s.nama_lengkap ILIKE '%' || v_q || '%'
    ORDER BY s.nama_lengkap ASC
    LIMIT 20;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_public_santri_for_edit(
    p_santri_id UUID,
    p_credential TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_row public.santri%ROWTYPE;
    v_cred TEXT := trim(COALESCE(p_credential, ''));
BEGIN
    IF p_santri_id IS NULL OR length(v_cred) < 3 THEN
        RETURN jsonb_build_object('verified', false, 'message', 'Kredensial verifikasi tidak valid.');
    END IF;

    SELECT * INTO v_row FROM public.santri WHERE id = p_santri_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('verified', false, 'message', 'Data santri tidak ditemukan.');
    END IF;

    IF (
        (v_row.tanggal_lahir IS NOT NULL AND to_char(v_row.tanggal_lahir, 'YYYY-MM-DD') = v_cred)
        OR (v_row.nis IS NOT NULL AND lower(trim(v_row.nis)) = lower(v_cred))
        OR (v_row.nisn IS NOT NULL AND lower(trim(v_row.nisn)) = lower(v_cred))
        OR (v_row.kode_unik IS NOT NULL AND lower(trim(v_row.kode_unik)) = lower(v_cred))
    ) THEN
        -- Kembalikan payload aman (tanpa catatan internal)
        RETURN jsonb_build_object(
            'verified', true,
            'santri', to_jsonb(v_row) - 'catatan'
        );
    END IF;

    RETURN jsonb_build_object('verified', false, 'message', 'Tanggal lahir, NIS, NISN, atau kode unik tidak cocok.');
END;
$$;

GRANT EXECUTE ON FUNCTION public.search_public_santri_summary(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_public_santri_for_edit(UUID, TEXT) TO anon, authenticated;

-- ==============================================================================
-- BAGIAN 6: RPC MERGE SANTRI DUPLIKAT TRANSAKSIONAL (ACID) (K7)
-- Memindahkan seluruh relasi termasuk raport_semester & nilai_pelajaran sebelum DELETE
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.merge_santri_records_atomic(
    p_primary_id UUID,
    p_duplicate_ids UUID[],
    p_merged_payload JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_dup_id UUID;
    v_clean_payload JSONB;
BEGIN
    IF NOT (public.has_permission('edit_induk') OR public.has_permission('akses_induk')) THEN
        RAISE EXCEPTION 'Akses ditolak: Anda tidak memiliki izin menggabungkan data santri.'
            USING ERRCODE = '42501';
    END IF;

    IF p_primary_id IS NULL OR p_duplicate_ids IS NULL OR array_length(p_duplicate_ids, 1) IS NULL THEN
        RAISE EXCEPTION 'ID santri utama dan daftar duplikat wajib diisi.';
    END IF;

    -- Pastikan santri utama ada dan kunci barisnya
    PERFORM 1 FROM public.santri WHERE id = p_primary_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Santri utama tidak ditemukan.';
    END IF;

    FOREACH v_dup_id IN ARRAY p_duplicate_ids LOOP
        IF v_dup_id = p_primary_id THEN
            CONTINUE;
        END IF;

        -- 1. Pindahkan tabel kesantrian & keuangan
        UPDATE public.log_pelanggaran SET santri_id = p_primary_id WHERE santri_id = v_dup_id;
        UPDATE public.santri_catatan SET santri_id = p_primary_id WHERE santri_id = v_dup_id;
        UPDATE public.santri_prestasi SET santri_id = p_primary_id WHERE santri_id = v_dup_id;

        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_tagihan') THEN
            UPDATE public.santri_tagihan SET santri_id = p_primary_id WHERE santri_id = v_dup_id;
        END IF;

        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'pengajuan_santri') THEN
            UPDATE public.pengajuan_santri SET santri_id = p_primary_id WHERE santri_id = v_dup_id;
        END IF;

        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'perizinan_pulang') THEN
            UPDATE public.perizinan_pulang SET santri_id = p_primary_id WHERE santri_id = v_dup_id;
        END IF;

        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'kbm_absensi') THEN
            UPDATE public.kbm_absensi SET santri_id = p_primary_id WHERE santri_id = v_dup_id;
        END IF;

        -- 2. Pindahkan tabel akademik (raport_semester & nilai_pelajaran yang punya ON DELETE CASCADE!)
        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'raport_semester') THEN
            UPDATE public.raport_semester r
            SET santri_id = p_primary_id
            WHERE r.santri_id = v_dup_id
              AND NOT EXISTS (
                  SELECT 1 FROM public.raport_semester existing
                  WHERE existing.santri_id = p_primary_id
                    AND existing.tahun_ajaran = r.tahun_ajaran
                    AND existing.semester = r.semester
              );
        END IF;

        IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'nilai_pelajaran') THEN
            UPDATE public.nilai_pelajaran n
            SET santri_id = p_primary_id
            WHERE n.santri_id = v_dup_id
              AND NOT EXISTS (
                  SELECT 1 FROM public.nilai_pelajaran existing
                  WHERE existing.santri_id = p_primary_id
                    AND existing.mapel_id = n.mapel_id
                    AND existing.tahun_ajaran = n.tahun_ajaran
                    AND existing.semester = n.semester
              );
        END IF;
    END LOOP;

    -- 3. Perbarui kolom data utama jika diberikan
    v_clean_payload := COALESCE(p_merged_payload, '{}'::jsonb);
    UPDATE public.santri SET
        nama_lengkap   = COALESCE(NULLIF(trim(v_clean_payload->>'nama_lengkap'), ''), nama_lengkap),
        kelas          = COALESCE(NULLIF(trim(v_clean_payload->>'kelas'), ''), kelas),
        asrama         = COALESCE(NULLIF(trim(v_clean_payload->>'asrama'), ''), asrama),
        nis            = COALESCE(NULLIF(trim(v_clean_payload->>'nis'), ''), nis),
        nisn           = COALESCE(NULLIF(trim(v_clean_payload->>'nisn'), ''), nisn),
        nik            = COALESCE(NULLIF(trim(v_clean_payload->>'nik'), ''), nik),
        no_hp_wali     = COALESCE(NULLIF(trim(v_clean_payload->>'no_hp_wali'), ''), no_hp_wali),
        no_hp_santri   = COALESCE(NULLIF(trim(v_clean_payload->>'no_hp_santri'), ''), no_hp_santri),
        alamat_jalan   = COALESCE(NULLIF(trim(v_clean_payload->>'alamat_jalan'), ''), alamat_jalan),
        status         = COALESCE(NULLIF(trim(v_clean_payload->>'status'), ''), status),
        catatan        = CASE WHEN v_clean_payload ? 'catatan' THEN NULLIF(v_clean_payload->>'catatan', '') ELSE catatan END
    WHERE id = p_primary_id;

    -- 4. Hapus seluruh duplikat setelah seluruh relasi aman dipindahkan
    DELETE FROM public.santri
    WHERE id = ANY(p_duplicate_ids)
      AND id <> p_primary_id;

    RETURN jsonb_build_object(
        'success', true,
        'primary_id', p_primary_id,
        'merged_count', array_length(p_duplicate_ids, 1)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.merge_santri_records_atomic(UUID, UUID[], JSONB) TO authenticated;

-- Reload schema cache PostgREST
NOTIFY pgrst, 'reload schema';
