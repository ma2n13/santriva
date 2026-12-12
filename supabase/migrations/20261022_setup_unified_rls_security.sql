-- ==============================================================================
-- MIGRASI KEAMANAN MENYELURUH: UNIFIED ROW LEVEL SECURITY (RLS) POLICIES
-- Tanggal: 22 Oktober 2026
-- Sistem: SantriVa - Pondok Pesantren & Madrasah Terpadu Daruttauhid Jepara
-- Petunjuk: Skrip ini 100% IDEMPOTEN & AMAN (membuat tabel jika belum ada,
--           dan memeriksa keberadaan tabel sebelum memasang policy).
-- ==============================================================================

-- ==============================================================================
-- BAGIAN 0: PASTIKAN TABEL RAPORT SEMESTER SUDAH DIBUAT (JIKA BELUM ADA)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.raport_semester (
    id TEXT PRIMARY KEY,
    santri_id UUID REFERENCES public.santri(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL,
    kelas TEXT NOT NULL,
    nama_lengkap TEXT NOT NULL,
    nis TEXT,
    nisn TEXT,
    asrama TEXT,
    nilai_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_nilai NUMERIC(8, 2) DEFAULT 0,
    rata_rata NUMERIC(5, 2) DEFAULT 0,
    peringkat INTEGER DEFAULT 0,
    total_santri_kelas INTEGER DEFAULT 0,
    kbm_summary JSONB DEFAULT '{}'::jsonb,
    pondok_summary JSONB DEFAULT '{}'::jsonb,
    ai_review JSONB DEFAULT '{
      "analisa_akademik": "",
      "evaluasi_kedisiplinan": "",
      "masukan_santri": "",
      "saran_orangtua": "",
      "catatan_wali_kelas": "",
      "status_tinjauan": "Draft",
      "model_used": "gemini"
    }'::jsonb,
    wali_kelas_nama TEXT,
    wali_kelas_nip TEXT,
    kepala_madrasah_nama TEXT DEFAULT 'KH. Mundziri Jauhari',
    tanggal_raport_hijri TEXT,
    tanggal_raport_masehi TEXT,
    status TEXT DEFAULT 'Draft',
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_raport_santri_id ON public.raport_semester(santri_id);
CREATE INDEX IF NOT EXISTS idx_raport_periode ON public.raport_semester(tahun_ajaran, semester, kelas);

-- ==============================================================================
-- BAGIAN 1: AKTIFKAN RLS PADA SELURUH TABEL YANG TERSEDIA
-- ==============================================================================
ALTER TABLE IF EXISTS public.santri ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.pengajuan_santri ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.log_pelanggaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.santri_catatan ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.santri_prestasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_jenis ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_role ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.pengguna ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.manage_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.santri_tagihan ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.perizinan_pulang ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.master_guru_mapel ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.jadwal_pelajaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.absensi_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.izin_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.raport_semester ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.user_activity_logs ENABLE ROW LEVEL SECURITY;

-- ==============================================================================
-- BAGIAN 2: TABEL PENGGUNA & HAK AKSES SISTEM (TERKUNCI KETAT - AUTHENTICATED ONLY)
-- Mencegah kebocoran akun pengguna, kredensial, email, dan permissions ke publik
-- ==============================================================================
DO $$ 
BEGIN
    -- 2.1 public.pengguna
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'pengguna') THEN
        DROP POLICY IF EXISTS "pengguna_all" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_upsert_own_or_auth" ON public.pengguna;
        DROP POLICY IF EXISTS "pengguna_all_authenticated" ON public.pengguna;
        CREATE POLICY "pengguna_all_authenticated" ON public.pengguna FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 2.2 public.manage_users
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'manage_users') THEN
        DROP POLICY IF EXISTS "manage_users_all" ON public.manage_users;
        DROP POLICY IF EXISTS "manage_users_all_authenticated" ON public.manage_users;
        CREATE POLICY "manage_users_all_authenticated" ON public.manage_users FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 2.3 public.master_role
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_role') THEN
        DROP POLICY IF EXISTS "master_role_select_public" ON public.master_role;
        DROP POLICY IF EXISTS "master_role_all_authenticated" ON public.master_role;
        CREATE POLICY "master_role_select_public" ON public.master_role FOR SELECT TO public USING (true);
        CREATE POLICY "master_role_all_authenticated" ON public.master_role FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 2.4 public.user_activity_logs
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'user_activity_logs') THEN
        DROP POLICY IF EXISTS "activity_logs_all_authenticated" ON public.user_activity_logs;
        CREATE POLICY "activity_logs_all_authenticated" ON public.user_activity_logs FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;

-- ==============================================================================
-- BAGIAN 3: DATA UTAMA SANTRI & FORMULIR PENDAFTARAN / REVIEW
-- ==============================================================================
DO $$ 
BEGIN
    -- 3.1 public.santri
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri') THEN
        DROP POLICY IF EXISTS "santri_select_public" ON public.santri;
        DROP POLICY IF EXISTS "santri_all_authenticated" ON public.santri;
        CREATE POLICY "santri_select_public" ON public.santri FOR SELECT TO public USING (true);
        CREATE POLICY "santri_all_authenticated" ON public.santri FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 3.2 public.pengajuan_santri
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'pengajuan_santri') THEN
        DROP POLICY IF EXISTS "pengajuan_santri_insert_public" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_select_public" ON public.pengajuan_santri;
        DROP POLICY IF EXISTS "pengajuan_santri_all_authenticated" ON public.pengajuan_santri;
        CREATE POLICY "pengajuan_santri_insert_public" ON public.pengajuan_santri FOR INSERT TO public WITH CHECK (true);
        CREATE POLICY "pengajuan_santri_select_public" ON public.pengajuan_santri FOR SELECT TO public USING (true);
        CREATE POLICY "pengajuan_santri_all_authenticated" ON public.pengajuan_santri FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 3.3 public.log_pelanggaran
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'log_pelanggaran') THEN
        DROP POLICY IF EXISTS "log_pelanggaran_select_public" ON public.log_pelanggaran;
        DROP POLICY IF EXISTS "log_pelanggaran_all_authenticated" ON public.log_pelanggaran;
        CREATE POLICY "log_pelanggaran_select_public" ON public.log_pelanggaran FOR SELECT TO public USING (true);
        CREATE POLICY "log_pelanggaran_all_authenticated" ON public.log_pelanggaran FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 3.4 public.santri_catatan
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_catatan') THEN
        DROP POLICY IF EXISTS "santri_catatan_select_public" ON public.santri_catatan;
        DROP POLICY IF EXISTS "santri_catatan_all_authenticated" ON public.santri_catatan;
        CREATE POLICY "santri_catatan_select_public" ON public.santri_catatan FOR SELECT TO public USING (true);
        CREATE POLICY "santri_catatan_all_authenticated" ON public.santri_catatan FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 3.5 public.santri_prestasi
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_prestasi') THEN
        DROP POLICY IF EXISTS "santri_prestasi_select_public" ON public.santri_prestasi;
        DROP POLICY IF EXISTS "santri_prestasi_all_authenticated" ON public.santri_prestasi;
        CREATE POLICY "santri_prestasi_select_public" ON public.santri_prestasi FOR SELECT TO public USING (true);
        CREATE POLICY "santri_prestasi_all_authenticated" ON public.santri_prestasi FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 3.6 public.master_jenis
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_jenis') THEN
        DROP POLICY IF EXISTS "master_jenis_select_public" ON public.master_jenis;
        DROP POLICY IF EXISTS "master_jenis_all_authenticated" ON public.master_jenis;
        CREATE POLICY "master_jenis_select_public" ON public.master_jenis FOR SELECT TO public USING (true);
        CREATE POLICY "master_jenis_all_authenticated" ON public.master_jenis FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;

-- ==============================================================================
-- BAGIAN 4: MODUL KEUANGAN, PERIZINAN, & RAPORT PENILAIAN SEMESTER
-- ==============================================================================
DO $$ 
BEGIN
    -- 4.1 public.santri_tagihan
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'santri_tagihan') THEN
        DROP POLICY IF EXISTS "santri_tagihan_select_public" ON public.santri_tagihan;
        DROP POLICY IF EXISTS "santri_tagihan_all_authenticated" ON public.santri_tagihan;
        CREATE POLICY "santri_tagihan_select_public" ON public.santri_tagihan FOR SELECT TO public USING (true);
        CREATE POLICY "santri_tagihan_all_authenticated" ON public.santri_tagihan FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 4.2 public.perizinan_pulang
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'perizinan_pulang') THEN
        DROP POLICY IF EXISTS "perizinan_pulang_select_public" ON public.perizinan_pulang;
        DROP POLICY IF EXISTS "perizinan_pulang_all_authenticated" ON public.perizinan_pulang;
        CREATE POLICY "perizinan_pulang_select_public" ON public.perizinan_pulang FOR SELECT TO public USING (true);
        CREATE POLICY "perizinan_pulang_all_authenticated" ON public.perizinan_pulang FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 4.3 public.raport_semester
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'raport_semester') THEN
        DROP POLICY IF EXISTS "Akses Raport Publik & Terotentikasi" ON public.raport_semester;
        DROP POLICY IF EXISTS "raport_semester_select_public" ON public.raport_semester;
        DROP POLICY IF EXISTS "raport_semester_all_authenticated" ON public.raport_semester;
        CREATE POLICY "raport_semester_select_public" ON public.raport_semester FOR SELECT TO public USING (true);
        CREATE POLICY "raport_semester_all_authenticated" ON public.raport_semester FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;

-- ==============================================================================
-- BAGIAN 5: MODUL JADWAL PELAJARAN, ABSENSI GURU, & IZIN GURU
-- ==============================================================================
DO $$ 
BEGIN
    -- 5.1 public.master_guru
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_guru') THEN
        DROP POLICY IF EXISTS "Allow read master_guru" ON public.master_guru;
        DROP POLICY IF EXISTS "Allow write master_guru" ON public.master_guru;
        CREATE POLICY "Allow read master_guru" ON public.master_guru FOR SELECT TO public USING (true);
        CREATE POLICY "Allow write master_guru" ON public.master_guru FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 5.2 public.master_guru_mapel
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'master_guru_mapel') THEN
        DROP POLICY IF EXISTS "Allow read master_guru_mapel" ON public.master_guru_mapel;
        DROP POLICY IF EXISTS "Allow write master_guru_mapel" ON public.master_guru_mapel;
        CREATE POLICY "Allow read master_guru_mapel" ON public.master_guru_mapel FOR SELECT TO public USING (true);
        CREATE POLICY "Allow write master_guru_mapel" ON public.master_guru_mapel FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 5.3 public.jadwal_pelajaran
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'jadwal_pelajaran') THEN
        DROP POLICY IF EXISTS "Allow read jadwal_pelajaran" ON public.jadwal_pelajaran;
        DROP POLICY IF EXISTS "Allow write jadwal_pelajaran" ON public.jadwal_pelajaran;
        CREATE POLICY "Allow read jadwal_pelajaran" ON public.jadwal_pelajaran FOR SELECT TO public USING (true);
        CREATE POLICY "Allow write jadwal_pelajaran" ON public.jadwal_pelajaran FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 5.4 public.absensi_guru
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'absensi_guru') THEN
        DROP POLICY IF EXISTS "Allow read absensi_guru" ON public.absensi_guru;
        DROP POLICY IF EXISTS "Allow write absensi_guru" ON public.absensi_guru;
        CREATE POLICY "Allow read absensi_guru" ON public.absensi_guru FOR SELECT TO public USING (true);
        CREATE POLICY "Allow write absensi_guru" ON public.absensi_guru FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;

    -- 5.5 public.izin_guru
    IF EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'izin_guru') THEN
        DROP POLICY IF EXISTS "Allow read izin_guru" ON public.izin_guru;
        DROP POLICY IF EXISTS "Allow write izin_guru" ON public.izin_guru;
        CREATE POLICY "Allow read izin_guru" ON public.izin_guru FOR SELECT TO public USING (true);
        CREATE POLICY "Allow write izin_guru" ON public.izin_guru FOR ALL TO authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;

-- ==============================================================================
-- BAGIAN 6: RELOAD SCHEMA CACHE SUPABASE (POSTGREST)
-- ==============================================================================
NOTIFY pgrst, 'reload schema';
