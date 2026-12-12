-- Optimasi Skalabilitas Arsip Multi-Raport Santri Lintas Tahun Ajaran & Semester
-- Menambahkan kolom kode_unik (untuk QR Portal Wali Santri di Raport) dan composite index

ALTER TABLE IF EXISTS public.raport_semester
  ADD COLUMN IF NOT EXISTS kode_unik TEXT;

-- Index komposit untuk pencarian riwayat raport 1 santri lintas tahun/semester secara cepat
CREATE INDEX IF NOT EXISTS idx_raport_santri_history
  ON public.raport_semester (santri_id, tahun_ajaran DESC, semester);

-- Index komposit untuk tampilan tabel raport per kelas & periode semester
CREATE INDEX IF NOT EXISTS idx_raport_kelas_period
  ON public.raport_semester (tahun_ajaran, semester, kelas);

-- Index untuk sinkronisasi / pengurutan pembaruan terbaru
CREATE INDEX IF NOT EXISTS idx_raport_updated_at
  ON public.raport_semester (updated_at DESC);
