-- Migration: Tambah kolom target_tags pada master_jenis & perbaiki FK log_pelanggaran
-- Nilai target_tags: 'putra', 'putri_lor', 'putri_kidul' (kosong '{}' = berlaku di semua bagian)
-- Foreign key log_pelanggaran_jenis_id_fkey diubah menjadi ON DELETE SET NULL agar penghapusan master_jenis tidak gagal

ALTER TABLE public.master_jenis
  ADD COLUMN IF NOT EXISTS target_tags TEXT[] DEFAULT '{}'::text[];

COMMENT ON COLUMN public.master_jenis.target_tags IS
  'Daftar bagian sasaran kegiatan: putra, putri_lor, putri_kidul. Kosong berarti berlaku di semua bagian.';

ALTER TABLE public.log_pelanggaran
  DROP CONSTRAINT IF EXISTS log_pelanggaran_jenis_id_fkey;

ALTER TABLE public.log_pelanggaran
  ADD CONSTRAINT log_pelanggaran_jenis_id_fkey
  FOREIGN KEY (jenis_id)
  REFERENCES public.master_jenis(id)
  ON DELETE SET NULL;
