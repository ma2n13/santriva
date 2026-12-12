-- ==============================================================================
-- MIGRATION: 20261021_create_jadwal_pelajaran.sql
-- Modul Jadwal Pelajaran, Guru, Mapel, Absensi Guru, Izin Guru, dan Raport
-- Pondok & MTs-MA Terpadu Daruttauhid Jepara
-- ==============================================================================

-- 1. Master Guru
CREATE TABLE IF NOT EXISTS public.master_guru (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kode TEXT NOT NULL UNIQUE,
    nama_guru TEXT NOT NULL,
    hari_mengajar TEXT,
    waktu_mengajar TEXT,
    kontak_wa TEXT,
    status_aktif BOOLEAN DEFAULT true,
    catatan TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Master Mapel per Guru
CREATE TABLE IF NOT EXISTS public.master_guru_mapel (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kode_guru TEXT NOT NULL,
    index_mapel INTEGER NOT NULL,
    nama_mapel TEXT NOT NULL,
    kategori TEXT DEFAULT 'Pesantren',
    tingkat TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT master_guru_mapel_unique UNIQUE (kode_guru, index_mapel)
);

-- 3. Jadwal Pelajaran (Slot Matriks KBM)
CREATE TABLE IF NOT EXISTS public.jadwal_pelajaran (
    id TEXT PRIMARY KEY,
    tahun_ajaran TEXT NOT NULL,
    semester TEXT NOT NULL DEFAULT 'Ganjil',
    hari TEXT NOT NULL,
    jam_ke INTEGER NOT NULL,
    waktu TEXT NOT NULL,
    kelas TEXT NOT NULL,
    kode_slot TEXT NOT NULL,
    kode_guru TEXT NOT NULL,
    index_mapel INTEGER DEFAULT 1,
    nama_guru TEXT NOT NULL,
    nama_mapel TEXT NOT NULL,
    is_kbm_bersama BOOLEAN DEFAULT false,
    ruangan TEXT,
    catatan TEXT,
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Presensi Mengajar Guru (Terhubung ke Jadwal Pelajaran)
CREATE TABLE IF NOT EXISTS public.absensi_guru (
    id TEXT PRIMARY KEY,
    tanggal DATE NOT NULL,
    hari TEXT NOT NULL,
    jam_ke INTEGER NOT NULL,
    kelas TEXT NOT NULL,
    kode_guru TEXT NOT NULL,
    nama_guru TEXT NOT NULL,
    nama_mapel TEXT NOT NULL,
    status_kehadiran TEXT NOT NULL DEFAULT 'Hadir',
    guru_pengganti_kode TEXT,
    guru_pengganti_nama TEXT,
    keterangan TEXT,
    waktu_presensi TIMESTAMPTZ DEFAULT now(),
    recorded_by TEXT
);

-- 5. Surat Izin Guru & Penugasan Guru Pengganti (Inval)
CREATE TABLE IF NOT EXISTS public.izin_guru (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kode_guru TEXT NOT NULL,
    nama_guru TEXT NOT NULL,
    tanggal_mulai DATE NOT NULL,
    tanggal_selesai DATE NOT NULL,
    kategori_izin TEXT NOT NULL,
    keterangan TEXT,
    status TEXT DEFAULT 'Menunggu',
    inval_assignments JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes untuk Kecepatan Query
CREATE INDEX IF NOT EXISTS idx_jadwal_tahun_semester ON public.jadwal_pelajaran(tahun_ajaran, semester);
CREATE INDEX IF NOT EXISTS idx_jadwal_hari_jam ON public.jadwal_pelajaran(hari, jam_ke);
CREATE INDEX IF NOT EXISTS idx_jadwal_kelas ON public.jadwal_pelajaran(kelas);
CREATE INDEX IF NOT EXISTS idx_jadwal_kode_guru ON public.jadwal_pelajaran(kode_guru);

CREATE INDEX IF NOT EXISTS idx_absensi_guru_tanggal ON public.absensi_guru(tanggal);
CREATE INDEX IF NOT EXISTS idx_absensi_guru_kode ON public.absensi_guru(kode_guru);

-- RLS Enablement
ALTER TABLE public.master_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_guru_mapel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jadwal_pelajaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absensi_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.izin_guru ENABLE ROW LEVEL SECURITY;

-- RLS Policies (Allow Read for Application & Portal, Write restricted to Authenticated Users)
DROP POLICY IF EXISTS "Allow read master_guru" ON public.master_guru;
CREATE POLICY "Allow read master_guru" ON public.master_guru FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Allow write master_guru" ON public.master_guru;
CREATE POLICY "Allow write master_guru" ON public.master_guru FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow read master_guru_mapel" ON public.master_guru_mapel;
CREATE POLICY "Allow read master_guru_mapel" ON public.master_guru_mapel FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Allow write master_guru_mapel" ON public.master_guru_mapel;
CREATE POLICY "Allow write master_guru_mapel" ON public.master_guru_mapel FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow read jadwal_pelajaran" ON public.jadwal_pelajaran;
CREATE POLICY "Allow read jadwal_pelajaran" ON public.jadwal_pelajaran FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Allow write jadwal_pelajaran" ON public.jadwal_pelajaran;
CREATE POLICY "Allow write jadwal_pelajaran" ON public.jadwal_pelajaran FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow read absensi_guru" ON public.absensi_guru;
CREATE POLICY "Allow read absensi_guru" ON public.absensi_guru FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Allow write absensi_guru" ON public.absensi_guru;
CREATE POLICY "Allow write absensi_guru" ON public.absensi_guru FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow read izin_guru" ON public.izin_guru;
CREATE POLICY "Allow read izin_guru" ON public.izin_guru FOR SELECT TO public USING (true);
DROP POLICY IF EXISTS "Allow write izin_guru" ON public.izin_guru;
CREATE POLICY "Allow write izin_guru" ON public.izin_guru FOR ALL TO authenticated USING (true) WITH CHECK (true);
