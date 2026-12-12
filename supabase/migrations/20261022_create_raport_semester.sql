-- Migration: Modul Raport Penilaian Semester Santriva
-- Menangani penyimpanan nilai akademik santri (Bahasa Arab),
-- rekap kehadiran KBM, rekap takziran/kedisiplinan pondok,
-- serta analisa edukasi berbasis AI yang dapat ditinjau oleh wali kelas.

CREATE TABLE IF NOT EXISTS public.raport_semester (
    id TEXT PRIMARY KEY, -- Format: raport_{santri_id}_{tahun_ajaran}_{semester}
    santri_id UUID REFERENCES public.santri(id) ON DELETE CASCADE,
    tahun_ajaran TEXT NOT NULL, -- Contoh: '2026/2027'
    semester TEXT NOT NULL, -- 'Ganjil' | 'Genap'
    kelas TEXT NOT NULL,
    nama_lengkap TEXT NOT NULL,
    nis TEXT,
    nisn TEXT,
    asrama TEXT,
    
    -- Nilai Mata Pelajaran dalam format JSONB
    -- Array of { mapel_id, nama_ar, nama_id, nilai_angka, predikat_ar, predikat_id, nilai_huruf_ar, catatan_ar }
    nilai_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_nilai NUMERIC(8, 2) DEFAULT 0,
    rata_rata NUMERIC(5, 2) DEFAULT 0,
    peringkat INTEGER DEFAULT 0,
    total_santri_kelas INTEGER DEFAULT 0,
    
    -- Rekap Kehadiran KBM & Takziran Pondok
    kbm_summary JSONB DEFAULT '{}'::jsonb,
    pondok_summary JSONB DEFAULT '{}'::jsonb,
    
    -- Analisa & Saran Edukasi Berbasis AI (Bahasa Indonesia) yang ditinjau Wali Kelas
    ai_review JSONB DEFAULT '{
      "analisa_akademik": "",
      "evaluasi_kedisiplinan": "",
      "masukan_santri": "",
      "saran_orangtua": "",
      "catatan_wali_kelas": "",
      "status_tinjauan": "Draft",
      "model_used": "gemini"
    }'::jsonb,
    
    -- Informasi Pengesahan
    wali_kelas_nama TEXT,
    wali_kelas_nip TEXT,
    kepala_madrasah_nama TEXT DEFAULT 'KH. Mundziri Jauhari',
    tanggal_raport_hijri TEXT,
    tanggal_raport_masehi TEXT,
    
    status TEXT DEFAULT 'Draft', -- 'Draft' | 'Ditinjau' | 'Final'
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

-- Index untuk pencarian cepat
CREATE INDEX IF NOT EXISTS idx_raport_santri_id ON public.raport_semester(santri_id);
CREATE INDEX IF NOT EXISTS idx_raport_periode ON public.raport_semester(tahun_ajaran, semester, kelas);

-- Enable RLS
ALTER TABLE public.raport_semester ENABLE ROW LEVEL SECURITY;

-- Kebijakan Akses:
-- 1. Publik (Orang Tua / Santri di Portal) hanya dapat membaca (SELECT)
DROP POLICY IF EXISTS "Akses Raport Publik & Terotentikasi" ON public.raport_semester;
DROP POLICY IF EXISTS "raport_semester_select_public" ON public.raport_semester;
CREATE POLICY "raport_semester_select_public" ON public.raport_semester
    FOR SELECT TO public USING (true);

-- 2. Pengguna Terotentikasi (Guru, Wali Kelas, Admin) dapat membaca & mengelola penuh (CRUD)
DROP POLICY IF EXISTS "raport_semester_all_authenticated" ON public.raport_semester;
CREATE POLICY "raport_semester_all_authenticated" ON public.raport_semester
    FOR ALL TO authenticated USING (true) WITH CHECK (true);
