-- Migration: Modul Input Nilai Siswa Santriva
-- Menyimpan komponen nilai ulangan harian (formatif), nilai ujian PTS/PAS (sumatif),
-- serta nilai akhir raport yang terintegrasi langsung dengan raport_semester.

CREATE TABLE IF NOT EXISTS public.nilai_pelajaran (
    id TEXT PRIMARY KEY, -- Format: {santri_id}_{mapel_id}_{tahun_ajaran}_{semester}
    santri_id UUID REFERENCES public.santri(id) ON DELETE CASCADE,
    mapel_id TEXT NOT NULL,
    nama_mapel TEXT NOT NULL,
    kode_guru TEXT,
    nama_guru TEXT,
    kelas TEXT NOT NULL,
    tahun_ajaran TEXT NOT NULL, -- Contoh: '2026/2027'
    semester TEXT NOT NULL,     -- 'Ganjil' | 'Genap'
    
    -- Komponen Nilai Harian & Ujian
    uh1 NUMERIC(5, 2),
    uh2 NUMERIC(5, 2),
    uh3 NUMERIC(5, 2),
    rata_uh NUMERIC(5, 2) DEFAULT 0,
    uts NUMERIC(5, 2), -- Penilaian Tengah Semester
    uas NUMERIC(5, 2), -- Penilaian Akhir Semester
    nilai_raport NUMERIC(5, 2) NOT NULL DEFAULT 0, -- Nilai Akhir Raport
    
    -- Predikat & Terbilang
    predikat_ar TEXT,
    predikat_id TEXT,
    nilai_huruf_ar TEXT,
    catatan TEXT,
    
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

-- Index untuk performa query cepat
CREATE INDEX IF NOT EXISTS idx_nilai_santri_id ON public.nilai_pelajaran(santri_id);
CREATE INDEX IF NOT EXISTS idx_nilai_periode ON public.nilai_pelajaran(tahun_ajaran, semester, kelas, mapel_id);
CREATE INDEX IF NOT EXISTS idx_nilai_guru ON public.nilai_pelajaran(kode_guru);

-- Enable Row Level Security (RLS)
ALTER TABLE public.nilai_pelajaran ENABLE ROW LEVEL SECURITY;

-- Policy Akses:
DROP POLICY IF EXISTS "nilai_pelajaran_select_all" ON public.nilai_pelajaran;
CREATE POLICY "nilai_pelajaran_select_all" ON public.nilai_pelajaran
    FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS "nilai_pelajaran_auth_manage" ON public.nilai_pelajaran;
CREATE POLICY "nilai_pelajaran_auth_manage" ON public.nilai_pelajaran
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
