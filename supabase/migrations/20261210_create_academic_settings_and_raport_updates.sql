-- Migration: Pengaturan Akademik (Penanggalan Raport, Periode Semester) & Ekstensi Kolom Raport
-- Tanggal: 2026-12-10

CREATE TABLE IF NOT EXISTS public.academic_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.academic_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "academic_settings_select_public" ON public.academic_settings;
CREATE POLICY "academic_settings_select_public" ON public.academic_settings
    FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS "academic_settings_all_authenticated" ON public.academic_settings;
CREATE POLICY "academic_settings_all_authenticated" ON public.academic_settings
    FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Tambahkan kolom tambahan pada raport_semester untuk Nama Arab Santri & Keputusan Kenaikan Kelas (Semester Genap)
ALTER TABLE public.raport_semester
    ADD COLUMN IF NOT EXISTS nama_arab TEXT,
    ADD COLUMN IF NOT EXISTS nama_arab_verified BOOLEAN DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS keputusan_kenaikan JSONB DEFAULT NULL;

-- Tambahkan kolom nama_arab pada tabel santri (Buku Induk Santri -> Raport)
ALTER TABLE public.santri
    ADD COLUMN IF NOT EXISTS nama_arab TEXT;
