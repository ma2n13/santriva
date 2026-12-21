-- ============================================================================
-- MIGRASI TERPADU SANTRIVA (21 DESEMBER 2026)
-- Idempotent (aman dijalankan berulang kali di Supabase SQL Editor)
-- Mencakup:
--   1. Kolom profil lengkap & login 3 metode (username, phone, google_email)
--   2. RPC aman resolve_login_identifier (login via username / no. telepon)
--   3. Tabel pengaduan_wali (Portal Wali Santri)
--   4. Tabel app_settings (Multi API Key Gemini & Log Backup Mega.nz)
--   5. Tabel academic_settings (KKM & Periode Semester)
--   6. Dukungan 5 status absensi KBM (H, T, S, I, A) & kolom recorded_by
-- ============================================================================

-- 1. PERLUASAN PROFIL PENGGUNA & METODE LOGIN
ALTER TABLE public.pengguna
  ADD COLUMN IF NOT EXISTS username text,
  ADD COLUMN IF NOT EXISTS alamat text,
  ADD COLUMN IF NOT EXISTS tanggal_lahir date,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS google_email text,
  ADD COLUMN IF NOT EXISTS foto_profil text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pengguna_username_lower
  ON public.pengguna (lower(username))
  WHERE username IS NOT NULL AND trim(username) <> '';

CREATE INDEX IF NOT EXISTS idx_pengguna_phone
  ON public.pengguna (phone)
  WHERE phone IS NOT NULL AND trim(phone) <> '';

-- 2. RPC AMAN UNTUK RESOLUSI USERNAME / NOMOR TELEPON -> EMAIL LOGIN
CREATE OR REPLACE FUNCTION public.resolve_login_identifier(p_identifier text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean text := trim(coalesce(p_identifier, ''));
  v_digits text;
  v_alt_0 text;
  v_alt_62 text;
  v_email text;
BEGIN
  IF v_clean = '' THEN
    RETURN NULL;
  END IF;

  -- Jika sudah berbentuk email
  IF position('@' in v_clean) > 0 THEN
    RETURN lower(v_clean);
  END IF;

  -- Cari berdasarkan username (case-insensitive)
  SELECT email INTO v_email
  FROM public.pengguna
  WHERE lower(username) = lower(v_clean)
    AND status_akun <> 'Ditolak'
  LIMIT 1;

  IF v_email IS NOT NULL THEN
    RETURN lower(v_email);
  END IF;

  -- Cari berdasarkan nomor telepon (normalisasi 08xxx / 628xxx / +628xxx)
  v_digits := regexp_replace(v_clean, '[^0-9]', '', 'g');
  IF length(v_digits) >= 9 THEN
    IF left(v_digits, 1) = '0' THEN
      v_alt_0 := v_digits;
      v_alt_62 := '62' || substr(v_digits, 2);
    ELSIF left(v_digits, 2) = '62' THEN
      v_alt_62 := v_digits;
      v_alt_0 := '0' || substr(v_digits, 3);
    ELSE
      v_alt_0 := '0' || v_digits;
      v_alt_62 := '62' || v_digits;
    END IF;

    SELECT email INTO v_email
    FROM public.pengguna
    WHERE regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') IN (v_digits, v_alt_0, v_alt_62)
      AND status_akun <> 'Ditolak'
    LIMIT 1;

    IF v_email IS NOT NULL THEN
      RETURN lower(v_email);
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_login_identifier(text) TO anon, authenticated;

-- 3. TABEL PENGADUAN WALI SANTRI
CREATE TABLE IF NOT EXISTS public.pengaduan_wali (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  santri_id uuid REFERENCES public.santri(id) ON DELETE SET NULL,
  santri_nama text NOT NULL,
  santri_kelas text,
  ditujukan_kepada text NOT NULL CHECK (ditujukan_kepada IN ('Kepala Madrasah', 'Ketua Yayasan', 'Wali Kelas')),
  jenis_pengaduan text NOT NULL,
  tanggal_kejadian date NOT NULL,
  waktu_kejadian text,
  lokasi_kejadian text NOT NULL,
  terduga_terlibat text NOT NULL,
  kronologi text NOT NULL,
  nama_pelapor text,
  no_hp_pelapor text,
  rahasia_pelapor boolean DEFAULT true,
  status text NOT NULL DEFAULT 'Menunggu' CHECK (status IN ('Menunggu', 'Diproses', 'Selesai')),
  tanggapan text,
  ditanggapi_oleh text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pengaduan_wali_santri_id ON public.pengaduan_wali (santri_id);
CREATE INDEX IF NOT EXISTS idx_pengaduan_wali_tujuan ON public.pengaduan_wali (ditujukan_kepada, status);

ALTER TABLE public.pengaduan_wali ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "portal_wali_insert_pengaduan" ON public.pengaduan_wali;
CREATE POLICY "portal_wali_insert_pengaduan" ON public.pengaduan_wali
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "portal_wali_select_pengaduan" ON public.pengaduan_wali;
CREATE POLICY "portal_wali_select_pengaduan" ON public.pengaduan_wali
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "staff_update_pengaduan" ON public.pengaduan_wali;
CREATE POLICY "staff_update_pengaduan" ON public.pengaduan_wali
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

-- 4. TABEL APP SETTINGS (MULTI GEMINI API KEYS & LOG BACKUP MEGA.NZ)
CREATE TABLE IF NOT EXISTS public.app_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_manage_app_settings" ON public.app_settings;
CREATE POLICY "auth_manage_app_settings" ON public.app_settings
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. TABEL ACADEMIC SETTINGS (KKM & PERIODE SEMESTER)
CREATE TABLE IF NOT EXISTS public.academic_settings (
  setting_key text PRIMARY KEY,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.academic_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read_academic_settings" ON public.academic_settings;
CREATE POLICY "read_academic_settings" ON public.academic_settings
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "write_academic_settings" ON public.academic_settings;
CREATE POLICY "write_academic_settings" ON public.academic_settings
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 6. DUKUNGAN 5 KATEGORI ABSENSI KBM (H, T, S, I, A) & PENGINPUT
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'kbm_absensi') THEN
    ALTER TABLE public.kbm_absensi
      ADD COLUMN IF NOT EXISTS recorded_by text,
      ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

    -- Lepaskan constraint lama jika membatasi hanya H/S/I/A
    ALTER TABLE public.kbm_absensi DROP CONSTRAINT IF EXISTS kbm_absensi_status_check;
    ALTER TABLE public.kbm_absensi
      ADD CONSTRAINT kbm_absensi_status_check CHECK (status IN ('H', 'T', 'S', 'I', 'A'));
  END IF;
END $$;
