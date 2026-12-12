-- ==============================================================================
-- MIGRASI MODUL PERIZINAN PULANG SANTRI DARI CATATAN-KEPULANGAN KE SANTRIVA
-- Tanggal: 17 Oktober 2026
-- Total: 207 data catatan kepulangan dan izin santri
-- Petunjuk: Jalankan skrip ini di SQL Editor dashboard Supabase Anda jika ingin
--           menyimpan perizinan pulang juga di database Supabase.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.perizinan_pulang (
    id TEXT PRIMARY KEY,
    santri_nama TEXT NOT NULL,
    tgl_pulang DATE NOT NULL,
    rencana_kembali DATE,
    realisasi_kembali DATE,
    status TEXT NOT NULL DEFAULT 'Izin',
    alasan TEXT,
    created_by TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pastikan rencana_kembali boleh bernilai NULL (karena santri 'Tanpa Izin' / bolos tidak memiliki tanggal rencana kembali)
ALTER TABLE public.perizinan_pulang ALTER COLUMN rencana_kembali DROP NOT NULL;

ALTER TABLE public.perizinan_pulang ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "perizinan_pulang_select_public" ON public.perizinan_pulang;
CREATE POLICY "perizinan_pulang_select_public" ON public.perizinan_pulang FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS "perizinan_pulang_all_authenticated" ON public.perizinan_pulang;
CREATE POLICY "perizinan_pulang_all_authenticated" ON public.perizinan_pulang FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 2. INSERT SELURUH 207 CATATAN KEPULANGAN LENGKAP
INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('0LSYMUnXChpNd5J7OEVu', 'Ahmad Aniq Munir', '2026-10-15', '2026-10-16', '2026-10-15', 'Izin', 'BOLOS SEKOLAH HARI KAMIS - Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.798Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('0glqhjBBW2fxTZyNBQT6', 'Deni Oktafiano Putra', '2026-10-15', '2026-10-16', NULL, 'Izin', 'Ke Rumah A''am (Aniq Munir)', 'Admin', '2026-10-15T10:03:01.947Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('16eZd6GmzKqkaAGh5JBJ', 'Naufal Abdan Malik', '2026-05-21', '2026-05-22', '2026-05-25', 'Izin', 'Berobat maag', 'Admin', '2026-05-20T15:10:51.465Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('1ESxYBOnIwANli81ixck', 'Muhammad Fadlu', '2026-06-11', '2026-06-12', '2026-06-12', 'Izin', 'Main ke rumah Aniq Munir', 'Admin', '2026-06-10T22:33:30.484Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('1MehwVORoxK4CireF07J', 'Udin', '2026-06-11', '2026-06-12', '2026-06-15', 'Izin', 'Pingin', 'Admin', '2026-06-11T12:22:53.849Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('1Z1mQJyxSR5Yr0LbywCC', 'Lukman Amir Dalilul Khairat', '2026-06-04', '2026-06-05', '2026-06-05', 'Izin', 'Pengen ', 'Kholili', '2026-06-03T22:43:04.284Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('1ynanTuUjVfy1S0lOexI', 'Asyraf Faeyza Alsyafaraz', '2026-09-24', '2026-09-27', '2026-09-27', 'Izin', 'periksa sakit darah rendah dan perut', 'Admin', '2026-09-23T22:24:51.387Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('2x9njeHUILivwRFRoMHa', 'Muhammad Ibrahim Al Kholili', '2026-05-26', '2026-05-29', '2026-05-29', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:16:01.290Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('37ivHZVUCKln9zuIVSiy', 'Ahmad Annajmu Tsaaqib', '2026-10-15', '2026-10-16', NULL, 'Izin', 'Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.798Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('38JyvasHyNDfTZzdhd7J', 'Muhammad Adam Jauhari', '2026-09-23', '2026-09-27', '2026-09-27', 'Izin', 'kontrol ke rs kudus', 'Admin', '2026-09-23T22:32:59.254Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('3MHyd3O8D3DfWRDFXbON', 'Tegar Ibrahim', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', 'Beli baju wisuda ', 'Admin', '2026-07-01T12:37:04.878Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('3bdMZ6EgXHEq1JJNOvVv', 'Muhammad Fikri Nasrullah', '2026-05-27', '2026-05-30', '2026-05-30', 'Tanpa Izin', 'Tidak ada alasan (izin lewat wa)', 'Kholili', '2026-05-30T05:06:05.668Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('3ekNjs5OpuSe3Y2ZKiA9', '..a', '2026-01-20', '2026-01-21', '2026-01-21', 'Izin', '.', 'Petugas', '2026-01-31T14:46:54.096Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('3noYGyMOB1BRprHvBzOv', 'Muhammad Ibrahim Al Kholili', '2026-05-21', '2026-05-23', '2026-05-23', 'Izin', 'Jatah pulang ', 'Admin', '2026-05-20T15:42:13.284Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('5a5jCG3YhhxqiZ9D6g1H', 'aaa tes', '2025-08-15', '2025-09-30', '2025-10-04', 'Izin', 'M', 'Admin', '2026-01-22T12:59:33.623Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('5tKudTN45ktWHE4uNY59', 'Fahri Asmaul Jinan', '2026-01-29', '2026-01-30', '2026-01-31', 'Izin', 'Pingin pulang ', 'Admin', '2026-01-28T22:18:52.967Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('65oua7bufYXJv3dbZ6Ty', 'Alfan Okta Prasetia', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Main ke rumah Luthfan Nabil', 'Admin', '2026-10-08T09:11:47.644Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('6XJHswH8y1owy1IGc7Zl', 'Muhammad Ivraka Adiputra', '2026-10-08', '2026-10-08', '2026-10-10', 'Tanpa Izin', '', 'Admin', '2026-10-11T14:51:01.875Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('6XhS6G7iePhUQvU5txgE', 'Muhammad Ibrahim Al Kholili', '2026-05-26', '2026-05-29', '2026-05-29', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:16:03.135Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('6mXIcm6WHWRWi3GhOzat', 'Ahmad Sheva Alfarisi', '2026-06-30', '2026-07-03', '2026-07-03', 'Izin', 'Ingin ', 'Kholili', '2026-06-30T01:35:52.113Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('6nun1nGTJ8C9YS7aPvDO', '..a', '2025-03-27', '2025-04-01', '2025-04-09', 'Izin', '', 'Admin', '2026-01-31T20:10:15.160Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('6xbgnwNKu6jKJWSrAcCE', 'Fahmi Rojih', '2026-09-17', '2026-09-20', '2026-09-21', 'Tanpa Izin', 'nikahan adiknya ma''ruf, diberi izin hari jumat sampai ahad, tapi pulang sebelum jum''at dan balik setelah ahad', 'Admin', '2026-09-23T22:31:41.290Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('74YGvpghTy677xyGyUgK', 'Ahmad Firiham', '2026-05-23', '2026-05-24', '2026-05-25', 'Izin', 'Piknik ke Jogja ', 'Admin', '2026-05-20T15:13:14.133Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('7P2lyjAjXwGf56UwvmTn', 'Ahmad Firiham', '2026-04-30', '2026-04-30', '2026-05-01', 'Tanpa Izin', 'Tanpa izin', 'Admin', '2026-05-01T14:27:02.602Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('7aKVxHTQIK63gCKvc8uc', 'Umar Azzahidi', '2026-10-15', '2026-10-18', NULL, 'Izin', 'Sakit Maag Kambuh, berak darah', 'Admin', '2026-10-15T10:07:57.018Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('7ezTsaP5W3niWvvFmTzo', 'Falah', '2026-01-24', '2026-01-27', '2026-02-01', 'Izin', 'Embah meninggal ', 'Admin', '2026-01-24T22:06:18.159Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('8NhqbLWsmc90IhtGSHnb', 'Ahmad', '2026-07-01', '2026-07-03', '2026-07-03', 'Izin', 'Pingin kayak teman-teman ', 'Admin', '2026-07-02T09:11:54.367Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('8SpqL6WqyLsvduJi1t5c', 'Afif Ali Mansyur', '2026-05-26', '2026-05-30', '2026-05-30', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:16:28.856Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('8f2NtwU2sQvgEtZU2s3y', 'Tegar Ibrahim', '2026-06-04', '2026-06-05', '2026-06-05', 'Izin', 'Pengen ', 'Kholili', '2026-06-03T22:47:21.109Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('97P3WMfDMvDYGNDLr1GA', 'Muhammad Hilmi Muwaffaq', '2026-10-15', '2026-10-16', '2026-10-16', 'Izin', 'Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.798Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('9Aiiyxz8YTZKxNk2u2JC', 'Iqbal Doni Saputra', '2026-08-06', '2026-08-10', '2026-08-10', 'Izin', 'Bantu ngerjakan sawah ', 'Admin', '2026-08-05T13:05:45.228Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('9wRRf6edACrJFvcWZOeK', 'Ahmad Syafiqul Anwar', '2026-10-16', NULL, NULL, 'Tanpa Izin', 'TANPA KETERANGAN', 'Kholili', '2026-10-15T17:51:14.964Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('A8bg02a0Wy6cGRYNMDzF', 'Ahmad Ilham Rizki', '2026-05-07', '2026-05-07', '2026-05-09', 'Tanpa Izin', 'Tidak izin', 'Kholili', '2026-05-07T11:30:07.532Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('AR3HIEpz2xRiXABMQv3s', 'Lukman Amir Dalilul Khairat', '2026-07-09', '2026-07-10', '2026-07-10', 'Izin', 'Ingin', 'Kholili', '2026-07-08T16:02:42.828Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('AwDJpjbV13jTZnQlDyDn', 'Fahmi Rojih', '2026-06-11', '2026-06-11', '2026-06-12', 'Tanpa Izin', '', 'Admin', '2026-06-13T13:56:24.639Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Axtm3LnK9heBb8CQPYei', 'Iqbal Doni Saputra', '2026-01-22', '2026-01-23', '2026-01-23', 'Izin', 'Pingin pulang ', 'Admin', '2026-01-22T04:03:16.149Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('B7Mg3uaXgE4rIdlOccdA', 'aaa tes', '2025-12-18', '2025-12-20', '2025-12-26', 'Izin', '.', 'Admin', '2026-01-22T12:57:32.440Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('CJNxnj6UOc9ow8FZC1eR', 'Izzudin Hikam Al Rodli', '2026-04-19', '2026-04-20', '2026-04-20', 'Izin', 'Takziah ke Tegal', 'Admin', '2026-04-19T22:25:21.282Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('CZ2XQwII49FXj8qOVPFZ', 'Muhammad Shihab M. Faris', '2026-10-08', '2026-10-08', '2026-10-10', 'Izin', '', 'Admin', '2026-10-11T14:56:42.210Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('CZFeXTmx0NQTcKZiPAWz', 'Muhammad Miqdad Baihaqi', '2026-10-07', '2026-10-12', '2026-10-12', 'Izin', 'Sakit Ambeien', 'Admin', '2026-10-08T09:48:44.257Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('CcAitB28MzXuCZmrVEFB', 'Yusuf Syaifuddin', '2026-05-26', '2026-05-30', '2026-06-03', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:20:24.002Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('CtbHFpkdypE39NOADDyR', 'Muhammad Rizki Pratama', '2026-10-16', NULL, NULL, 'Tanpa Izin', 'TANPA KETERANGAN', 'Kholili', '2026-10-15T17:51:14.962Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('D0q7zeKeUCJC6W16ENtw', 'Fahmi Rojih', '2026-04-19', '2026-04-22', '2026-04-24', 'Izin', 'Sakit', 'Admin', '2026-04-19T15:29:44.070Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('DRPxprNUbl8O6OMWX47s', 'Dimas Aji', '2026-01-23', '2026-01-26', '2026-01-24', 'Izin', 'Ke Wonosobo ', 'Admin', '2026-01-22T09:12:15.011Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('DeYzAhF7J2acicnSA8wn', 'Muhammad Hilmi Muwaffaq', '2026-05-14', '2026-05-15', '2026-05-15', 'Izin', 'Liburan', 'Admin', '2026-05-13T22:07:32.736Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('DlEQmud3PdeDVv8ZN93Y', 'Muhammad Rizki Pratama', '2026-08-20', '2026-08-21', '2026-08-21', 'Izin', 'Ikut Fadlu', 'Admin', '2026-08-19T14:00:44.274Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('DqKNpfBkvbVLYT0gCwMl', 'Zaini Fahrizal Amri', '2026-06-11', '2026-06-12', '2026-06-12', 'Izin', '', 'Admin', '2026-06-10T22:26:16.444Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('DsDDUyt2biE3q1z0bNgO', 'Udin', '2026-01-30', '2026-01-31', '2026-01-31', 'Izin', 'Ambil duit ', 'Admin', '2026-01-30T08:32:40.750Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('DzQkLrL1PW4o4peRVkLP', 'Rizky Ahmad Azka', '2026-08-20', '2026-08-21', '2026-08-21', 'Izin', 'Periksa Kudis', 'Admin', '2026-08-19T13:56:42.156Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('EbAmSda0tfuxBpgigC4m', 'Muzakkyl Falah Mubarok', '2026-07-02', '2026-07-03', '2026-07-08', 'Izin', 'Cari jas untuk wisuda ', 'Admin', '2026-07-01T13:50:24.364Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('FnwPfkaD0wyhXO1ZEM2J', 'Rizky Ahmad Azka', '2026-06-04', '2026-06-05', '2026-06-08', 'Izin', 'Kontrol berobat ', 'Kholili', '2026-06-03T22:51:27.600Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('FszkLNy4ZqXy54eS4Wiu', 'Ahmad Syafiqul Anwar', '2026-05-14', '2026-05-17', '2026-05-21', 'Izin', 'Sakit kaki luka', 'Admin', '2026-05-13T13:32:48.069Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('GQ84K5eiWlJ32osfTi2y', 'Muhammad Ahsan Nazil', '2026-09-17', '2026-09-20', '2026-09-22', 'Tanpa Izin', 'nikahan adiknya ma''ruf, diberi izin hari jumat sampai ahad, tapi pulang sebelum jum''at dan balik setelah ahad', 'Admin', '2026-09-23T22:32:00.090Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('GmCe9Ctyj5Irrzcfekpf', 'Vallent Firmansyah', '2026-05-06', '2026-05-08', '2026-05-08', 'Izin', 'Bikin KTP ', 'Admin', '2026-05-06T11:03:35.578Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('GubuAuxx6QS7DWKl5GFe', 'Alfan Okta Prasetia', '2026-07-23', '2026-07-24', '2026-07-24', 'Izin', 'main ke kang firman ', 'Admin', '2026-07-22T22:34:41.176Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('HA2UMYtp062QPGXo0vNs', 'Ahmad Ilham Rizki', '2026-06-13', '2026-06-15', '2026-06-15', 'Izin', 'Ayah pulang haji', 'Admin', '2026-06-13T10:02:55.113Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('HwFYHSzB8xua8s9d8Tbx', 'Afif Ali Mansyur', '2026-10-08', '2026-10-14', '2026-10-14', 'Izin', 'Berobat kaki selalu sakit tiap bangun tidur', 'Admin', '2026-10-08T09:14:47.836Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('IrAKGfET6hFtYn9cZq1V', 'Ahmad Firiham', '2026-06-27', '2026-06-30', '2026-07-01', 'Izin', 'Ziarah ', 'Admin', '2026-06-26T22:37:05.483Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('J5fEqBtAkHxDhLKjo2iv', 'Muhammad Abid Ghufron', '2026-08-02', '2026-08-03', '2026-08-03', 'Izin', 'Ziarah ', 'Admin', '2026-08-01T14:40:49.444Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('J63bpd2jq6237GJmatpU', 'Ahmad Hanaan Badar', '2026-05-27', '2026-05-29', '2026-05-29', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:17:44.837Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('JVfFQWhjaCAEpew82Mm2', 'Muhammad Dani Farkhan', '2026-05-21', '2026-05-22', '2026-05-22', 'Izin', 'Pingin ', 'Admin', '2026-05-20T15:45:50.599Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('KdEt2FYlIYvucPZiq8yq', 'Muhammad Hilmi Muwaffaq', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', '', 'Admin', '2026-07-01T14:02:21.530Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Kp6lIXkyKigoCejfzVph', 'Vallent Firmansyah', '2026-07-23', '2026-07-24', '2026-07-24', 'Izin', '', 'Admin', '2026-07-22T23:11:22.249Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Kql14xnSuHShM83AARqL', 'Muhammad Ahsan Nazil', '2026-01-29', '2026-01-30', '2026-01-30', 'Izin', 'Pingin pulang ', 'Admin', '2026-01-28T22:19:07.560Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('L1CIemQUQzzOOMT8LPEJ', 'Muhammad Dika Miftahul Khoir', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:12:06.909Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('La3IxNDWoAidvnLtwMLK', 'Muhammad Fadlu', '2026-08-20', '2026-08-21', '2026-08-21', 'Izin', 'Ke kostnya bapak di Grobogan', 'Admin', '2026-08-19T13:53:36.389Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('LjZAIDwnOmsbNQpMXYqZ', 'Muhammad Rifki Nor Izdihar', '2026-04-23', '2026-04-24', '2026-04-24', 'Izin', 'Pijat', 'Admin', '2026-04-22T22:26:28.080Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('LpOQATW5hW6BMeIwnXPl', 'Ahmad Aniq Munir', '2026-04-28', '2026-04-28', '2026-04-29', 'Tanpa Izin', 'Pulang tanpa izin ', 'Kholili', '2026-04-28T14:48:08.481Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('MXMB8SiMUquaqpIDXdZx', 'Ahmad Aniq Munir', '2026-05-14', '2026-05-15', '2026-05-16', 'Izin', 'Sakit periksa telinga ', 'Admin', '2026-05-13T14:24:14.944Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('MiVXtJAIT4Q8R3heVQbY', 'Fahmi Rojih', '2026-05-26', '2026-05-29', '2026-05-29', 'Tanpa Izin', '', 'Kholili', '2026-05-30T04:59:43.084Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Mjjz7W2MZvPcJwzZqGKv', 'Valdis Rayhan Rifaldo', '2026-07-23', '2026-08-10', '2026-08-17', 'Izin', 'bikin KTP ', 'Admin', '2026-07-22T23:12:20.352Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('MreJiMyAxuSCWW9tEixJ', 'Vallent Firmansyah', '2026-10-16', NULL, NULL, 'Tanpa Izin', 'TANPA KETERANGAN', 'Kholili', '2026-10-15T17:51:14.964Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('N8hLvxK2fwBQAcJYMIww', 'Muhammad Xafi Al Fattah', '2026-07-02', '2026-07-03', '2026-07-04', 'Izin', 'Pingin ', 'Admin', '2026-07-01T13:38:09.532Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('NindkQ4n8bLDR9dJHkeo', 'Achmad Romatullah Asy Syahir', '2026-06-04', '2026-06-05', '2026-06-05', 'Izin', 'Pengen', 'Kholili', '2026-06-04T13:34:28.474Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Nsv7Z7IgMpmAV8VglN4P', 'Muhammad Rizqi Maulana', '2026-10-15', '2026-10-16', '2026-10-16', 'Izin', 'Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.797Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('O2Re768Y51IddmxXlOth', 'Muhammad Ivraka Adiputra', '2026-05-26', '2026-05-30', '2026-05-30', 'Tanpa Izin', 'Sebagai pequrban di rumah (izin lewat wa kholil)', 'Kholili', '2026-05-30T05:04:42.106Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OD7PsmIKH6qSiSS5Xf8I', '..a', '2025-12-25', '2025-12-27', '2025-12-28', 'Izin', '.', 'Admin', '2026-01-31T10:07:07.266Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OFmZREPir4cY7ctxCJON', 'Rifal Aztsauri', '2026-08-20', '2026-09-03', '2026-09-07', 'Izin', 'Ambil berkas', 'Admin', '2026-08-18T23:08:27.907Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OLkBg8Vy4lJtjdEvVY7k', 'Naufal Abdan Malik', '2026-10-15', '2026-10-18', NULL, 'Izin', 'Sakit perut kambuh', 'Admin', '2026-10-15T10:07:57.018Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OVsx9OnfoiJvvFjegg1G', 'Umar Azzahidi', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', 'Pingin ', 'Admin', '2026-07-01T14:19:54.011Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OkuRSZSNgXVmxqUswiBx', 'Yusuf Syaifuddin', '2026-04-16', '2026-04-17', '2026-04-17', 'Izin', 'Pijet yang ke 2 kali', 'Kholili', '2026-04-16T09:06:08.968Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OuU7pPtr8O1uLitczchd', 'Ahmad Aniq Munir', '2026-06-11', '2026-06-12', '2026-06-12', 'Izin', 'Pingin', 'Admin', '2026-06-10T22:24:40.384Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('OzT5fL3fyBs2Hb5Cro5K', 'Faza Al Fairuz', '2026-08-19', '2026-08-21', '2026-08-21', 'Izin', 'Periksa bengkak', 'Admin', '2026-08-18T22:30:05.939Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('P26p0ZA0HkD7pTyRT52e', 'Tegar Ibrahim', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:09:15.224Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('PPOtXo32HCsWe6zvO0fS', 'Andan Juandistira', '2026-10-15', '2026-10-16', '2026-10-16', 'Izin', 'Pulang ke Rumah Kang Firman', 'Admin', '2026-10-15T10:03:01.947Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('QJxytAjmz7G537qmwtGq', 'Ahmad Ilham Rizki', '2026-05-26', '2026-05-30', '2026-05-29', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:14:43.460Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('QRc1SMrlc1xSirMaiNEQ', 'Achmad Romatullah Asy Syahir', '2026-07-09', '2026-07-10', '2026-07-10', 'Izin', 'Ingin ', 'Kholili', '2026-07-08T16:02:23.581Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('R4NZRuZe2DH3fXEOqjDd', 'Asyraf Faeyza Alsyafaraz', '2026-07-02', '2026-07-05', '2026-07-05', 'Izin', 'Sakit ', 'Admin', '2026-07-02T04:20:36.754Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('R5SADWlQWxh3RSxYBOfY', 'Muhammad Hilmi Muwaffaq', '2026-05-26', '2026-05-30', '2026-05-31', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:14:08.615Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('R6HGLJySDRbYBk9J0Iia', 'Muhammad Rizqi Maulana', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', 'Sakit tangan', 'Admin', '2026-07-01T22:32:49.960Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('RA2LbiSZLbFr3s2wz7rU', 'Fahmi Rojih', '2026-06-04', '2026-06-05', '2026-06-07', 'Izin', 'Sakit (Sesak Nafas)', 'Kholili', '2026-06-04T09:35:26.525Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('RnkGC6uq4IqyPO650bq7', 'Iqbal Doni Saputra', '2026-05-14', '2026-05-16', '2026-05-16', 'Izin', 'Membantu orang tua di sawah', 'Admin', '2026-05-12T22:21:53.876Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('RvGX5TaJWhj6yDWkDya1', 'Muhammad Zainur Rohman', '2026-10-08', '2026-10-08', '2026-10-09', 'Tanpa Izin', '', 'Admin', '2026-10-11T14:49:28.876Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('SKmCkDtHGfyPYVjNfVF4', 'Muzakkyl Falah Mubarok', '2026-04-26', '2026-05-01', '2026-05-01', 'Izin', 'Sakit gigi, mau dicabut ', 'Admin', '2026-04-26T17:48:43.073Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('SMMRQ7Yz0VYYLtXT0zsU', 'Iqbal Doni Saputra', '2026-04-22', '2026-04-24', '2026-04-24', 'Izin', 'Ziarah', 'Admin', '2026-04-21T22:24:26.412Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('TUyLE73Xi5WX1okWj9YN', 'Muhammad Nuruzzaki Almarom', '2026-10-08', '2026-10-17', NULL, 'Izin', 'Mbah Buyut meninggal dunia', 'Admin', '2026-10-15T22:45:27.239Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('TVizVh0MvwM0BZYYVVQy', 'Andan Juandistira', '2026-07-23', '2026-07-24', '2026-07-24', 'Izin', 'main ke kang firman ', 'Admin', '2026-07-22T22:33:20.325Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('TXI71g4caf7aQt8GroBj', 'Muhammad Ibrahim Al Kholili', '2026-01-22', '2026-01-23', '2026-01-23', 'Izin', '-', 'Admin', '2026-01-22T04:03:49.832Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('TZmrYn3BnTqClyxwODGF', 'Muhammad Alawy Maghfur', '2026-06-04', '2026-06-05', '2026-06-13', 'Izin', 'Memotong daging tambahan di mulut ', 'Kholili', '2026-06-04T09:36:53.748Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('TlE3gjatNtq8WV6StAnW', 'Dimas Aji', '2025-12-22', '2025-12-23', '2025-12-24', 'Izin', '.', 'Admin', '2026-01-22T10:23:28.750Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('TutqV87vMAvHgifWzmIp', 'Muhammad Nuruzzaki Almarom', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:13:03.793Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('UFSJ0r9yHXrkpOWrRmbo', 'Muhammad Shihab M. Faris', '2026-06-29', '2026-06-30', '2026-07-04', 'Izin', 'Diare keluar darah', 'Admin', '2026-06-28T23:37:22.058Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('UuZxHVvvQvAL275TjMpR', 'Zaini Fahrizal Amri', '2026-10-15', '2026-10-16', '2026-10-16', 'Izin', 'Ke Rumah Kembar', 'Admin', '2026-10-15T10:03:01.946Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('V0Wi05GiGQIdokuxyIKj', 'Fadel Muhammad Ramadhan', '2026-10-15', '2026-10-16', NULL, 'Izin', 'Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.798Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('VpduQY9PSI9swodG5AKQ', 'Ahmad Aniq Munir', '2026-06-29', '2026-06-29', '2026-07-05', 'Tanpa Izin', '', 'Admin', '2026-07-05T22:41:18.586Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('VvDmzmpqvrPl5R0cHtYu', 'Davin Defriza', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', 'Main ke rumah Umar Azzahidi', 'Admin', '2026-07-01T14:21:58.604Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('VwIUQIIeqDCYlKBr2fNm', 'Muhammad Ahsan Nazil', '2026-10-16', NULL, NULL, 'Tanpa Izin', 'TANPA KETERANGAN', 'Kholili', '2026-10-15T17:51:14.963Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WL3vA70oslH1taHQECn8', 'Muhammad Fikri Maulana', '2026-01-29', '2026-01-30', '2026-01-30', 'Izin', 'Ketemu kakak ', 'Admin', '2026-01-29T10:10:06.404Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WQwauhwmB14I2I8yZsh1', 'Ahmad', '2026-10-15', '2026-10-16', NULL, 'Izin', 'Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.796Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WWgoVbQFFgPs3HqOxsc6', 'Muhammad Zainur Rohman', '2026-08-04', '2026-08-06', '2026-08-06', 'Izin', 'Diare dan demam', 'Admin', '2026-08-04T11:25:45.740Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WZxwuvn5Tdr0hz6YJkeq', 'Wildan Ahmad Baihaqi', '2026-05-21', '2026-05-22', '2026-05-22', 'Izin', 'Pingin', 'Admin', '2026-05-17T13:28:33.124Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WbUK45FDXNKgZYhGg65G', 'Muhammad Fikri Maulana', '2026-05-26', '2026-05-30', '2026-06-01', 'Tanpa Izin', 'Acara di rumah bapak ( izin lewat wa)', 'Kholili', '2026-05-30T05:06:53.680Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WjNJ0aUORL4QkHePbF15', 'Haidar Al Ghozi', '2026-06-21', '2026-06-29', '2026-06-24', 'Izin', 'Embah meninggal dunia', 'Admin', '2026-06-21T10:02:50.342Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Wpsl9Q9OToLe1w4mTeiG', 'Muhammad Ibrahim Al Kholili', '2026-05-26', '2026-05-29', '2026-06-01', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:15:59.677Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('WpvNujHuGstH7RvnnR11', 'Muhammad Najih Naufal', '2026-06-04', '2026-06-06', '2026-06-05', 'Izin', 'Pengen', 'Kholili', '2026-06-02T22:48:29.895Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('XJeCDdXOCcEQn18vD5NM', 'Yusuf Syaifuddin', '2026-05-12', '2026-05-16', '2026-05-16', 'Izin', 'Pijat, buat SIM dan ATM ', 'Admin', '2026-05-13T01:36:04.305Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('XUJOPA2BUbPvrjwqu82I', 'Muhammad Ahsan Nazil', '2026-05-26', '2026-05-30', '2026-05-29', 'Tanpa Izin', 'Tidak ada alasan ', 'Kholili', '2026-05-30T05:11:32.102Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('Xc1m4dUbNVPPjyooVn0U', 'Fahri Asmaul Jinan', '2026-05-14', '2026-05-17', '2026-05-17', 'Izin', 'Ziarah', 'Admin', '2026-05-12T22:21:27.499Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('XmoJ6JoaVGJUXBYB8SuH', 'Ilham Afied Prasetya', '2026-05-27', '2026-05-30', '2026-05-30', 'Izin', '', 'Kholili', '2026-05-30T05:18:36.970Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('ZKu7i54iwwf08aj1iEhz', 'Fajar', '2026-01-24', '2026-01-25', '2026-01-25', 'Izin', 'Acara keluarga ', 'Admin', '2026-01-23T22:49:13.151Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('ZYKjwZR0N0jfgQNsvdk4', 'Muhammad Alawy Maghfur', '2026-04-16', '2026-04-19', '2026-04-20', 'Izin', 'Sakit mulut (di periksa ke dokter)', 'Kholili', '2026-04-16T11:40:24.142Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('ZvVRDUt9yPF2CJnXdrME', 'Alfan Ni''am', '2026-06-30', '2026-07-04', '2026-07-03', 'Izin', '', 'Admin', '2026-06-30T10:41:59.764Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('aNdgx7hXqYWp8Jv2elGI', 'Muhammad Fajar Rizal F.', '2026-05-26', '2026-05-29', '2026-05-29', 'Tanpa Izin', 'Pulang Idhul Adha ', 'Kholili', '2026-05-30T05:02:41.678Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('aQ0vUGPEgQxtOGcwh4Wq', 'Khafidz Alfarizi', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', 'Ke saudara ngurus BPJS ', 'Admin', '2026-07-01T13:44:33.637Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('awlupx5hIDHDR32MHcuz', 'aaa tes', '2025-11-20', '2025-11-21', '2025-11-21', 'Tanpa Izin', '.', 'Admin', '2026-01-22T12:58:02.519Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('b511kTjz2Mlg0hVEOSla', 'Azka Naja', '2026-07-27', '2026-09-04', '2026-09-04', 'Izin', 'KKN', 'Admin', '2026-07-26T22:38:03.952Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('bWgPyxx6OBTpu32cKP4z', 'Muhammad Dani Farkhan', '2026-07-09', '2026-07-11', '2026-07-11', 'Izin', 'Acara keluarga ', 'Kholili', '2026-07-08T14:15:15.221Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('bglhyUEXkNSsPFrXoXuY', 'Muhammad Fikri Maulana', '2026-10-15', '2026-10-16', '2026-10-16', 'Izin', 'Pingin Wangsul/Pulang', 'Admin', '2026-10-15T10:00:44.798Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('btdn7OUb5YQy0DaS9Xo1', 'Afif Ali Mansyur', '2026-07-01', '2026-07-04', '2026-07-04', 'Izin', 'Buat KTP dan ATM ', 'Admin', '2026-06-30T10:41:43.516Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('c2tXw9gxKhXROT4v4Gwe', 'Fadel Muhammad Ramadhan', '2026-01-29', '2026-01-29', '2026-01-31', 'Tanpa Izin', 'Bolos', 'Admin', '2026-01-31T10:00:03.345Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('c6g4nDf5WCnWeLpq3ixE', 'Muhammad Wi''am Firman Iltizam', '2026-10-08', '2026-10-08', '2026-10-09', 'Tanpa Izin', '', 'Admin', '2026-10-11T14:50:25.259Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('c9TapUliA8RyjuMldGtM', 'Valdis Rayhan Rifaldo', '2026-05-27', '2026-05-30', '2026-05-30', 'Izin', '', 'Kholili', '2026-05-30T05:19:50.337Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('dQPyinX47gurbl9AkMpm', 'Muhammad Zainur Rohman', '2026-06-18', '2026-06-19', '2026-06-19', 'Izin', '', 'Admin', '2026-06-17T22:29:24.806Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('dXyStEK7JwxGRUqUBIrR', 'Dimas Aji', '2026-05-12', '2026-05-16', '2026-05-15', 'Izin', 'PKL', 'Admin', '2026-05-13T21:57:02.410Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('dmh0puTU7Xek4B75wzT1', 'Dimas Aji', '2026-06-06', '2026-06-08', '2026-06-08', 'Izin', 'Ke Bogor', 'Admin', '2026-06-06T00:25:57.291Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('eYVdAbPQVkOOPFCrCHCq', 'Muhammad Dika Miftahul Khoir', '2026-06-11', '2026-06-12', '2026-06-12', 'Izin', 'Pingin ', 'Admin', '2026-06-10T22:27:41.071Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('elN4jUSjh8dj9aM27HnL', 'Fanni Muhammad Janki Dausat', '2026-01-28', '2026-02-01', '2026-02-01', 'Izin', 'Sakit tipus', 'Admin', '2026-01-28T14:53:36.164Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('ez14HISqllHIVnyR4YSr', '..a', '2026-01-08', '2026-01-09', '2026-01-15', 'Izin', '.', 'Admin', '2026-01-31T15:10:56.833Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('f1m07q5kUcgUTb0NRJuF', '..a', '2025-09-09', '2025-10-01', '2025-10-02', 'Izin', '.', 'Petugas', '2026-01-31T14:44:53.240Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('fNrV8MYImuMjDDEH7juU', 'Iqbal Doni Saputra', '2026-08-20', '2026-08-23', '2026-08-23', 'Izin', 'Ke sawah', 'Admin', '2026-08-19T22:28:55.974Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('gYnxWdXM9rKElk8qFgrx', 'Afif Ali Mansyur', '2026-01-29', '2026-01-30', '2026-01-31', 'Izin', 'Pingin pulang ', 'Admin', '2026-01-28T22:18:34.952Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('gZSDUqMJK20kqgfS5H3J', 'Muhammad Fajar Rizal F.', '2026-07-02', '2026-07-03', '2026-07-04', 'Izin', 'Pingin ', 'Admin', '2026-07-01T13:56:05.879Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('gbBz2YWb7gJwYT9LGS6t', 'Ahmad Syafiqul Anwar', '2026-06-11', '2026-06-11', '2026-06-13', 'Tanpa Izin', '', 'Admin', '2026-06-13T13:53:41.330Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('gdzDA2mE08RiNE3pHwJz', 'Muhammad Rizqi Maulana', '2026-05-26', '2026-05-30', '2026-06-01', 'Tanpa Izin', 'Acara di rumah bapak ( izin lewat hp)', 'Kholili', '2026-05-30T05:07:49.704Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('gq3XWUeJUSuhX7SiHsG8', 'Muhammad Ahsan Nazil', '2026-06-19', '2026-06-19', '2026-06-20', 'Tanpa Izin', '', 'Kholili', '2026-06-19T14:53:47.147Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('hDMhe7QwN24iJ7PtHRb6', 'Fahmi Rojih', '2026-05-19', '2026-05-20', '2026-05-20', 'Izin', 'Haul Embah', 'Admin', '2026-05-18T22:22:06.090Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('hfRR5uMhEiB6XxIcsc1C', 'Muhammad Wi''am Firman Iltizam', '2026-06-04', '2026-06-05', '2026-06-05', 'Izin', 'Pengen ', 'Kholili', '2026-06-03T22:55:01.926Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('i2G2v2Qy2vF55zKvTueA', 'Fanni Muhammad Janki Dausat', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:09:50.206Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('iQTNtC4J8KlcvZjrSbaz', 'Naufal Abdan Malik', '2026-07-30', '2026-07-31', '2026-07-31', 'Izin', 'Pingin ', 'Admin', '2026-07-29T14:11:20.090Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('ioN77F0Vx6g8WIPc6JOO', 'Muhammad Ivraka Adiputra', '2026-10-16', NULL, NULL, 'Tanpa Izin', 'TANPA KETERANGAN', 'Kholili', '2026-10-15T17:51:14.964Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('jEXdsNq1TpUS7PHUpX9n', 'Muhammad Adam Jauhari', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Kontrol - Perjanjian Balik: Jum''at Pagi', 'Admin', '2026-10-08T09:13:36.741Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('jQDoREa24C1VAX8Zgw2X', 'Faza Al Fairuz', '2026-07-02', '2026-07-06', '2026-07-08', 'Izin', 'Periksa', 'Admin', '2026-07-01T13:34:27.638Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('jQIDaSpKBZ8ZuiqArFop', 'Muhammad Abid Ghufron', '2026-05-14', '2026-05-15', '2026-05-15', 'Izin', 'Sakit campur campur ', 'Admin', '2026-05-13T22:09:43.174Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('jxTZBRtQEMJHjQYq62uq', 'Muhammad Najih Naufal', '2026-09-19', '2026-09-21', '2026-09-21', 'Izin', 'Lamaran kakak', 'Admin', '2026-09-18T22:22:30.572Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('kA99SUVCYcY20GariBxN', 'Muhammad Bahij Al Auzi Wahid', '2026-01-22', '2026-01-23', '2026-01-23', 'Izin', 'Nengok Embah', 'Admin', '2026-01-22T04:04:18.688Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('kdGJyv5Dmtep0kStVfpB', 'Galang Danuarta', '2026-09-24', '2026-09-27', '2026-09-27', 'Izin', 'sakit', 'Admin', '2026-09-24T07:12:33.751Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('lCxlFCOIC3ElvY3OOvj9', 'Muhammad Luthfan Nabil', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:11:15.805Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('lIbX7RuDDBJtgQdkQ406', 'Andan Juandistira', '2026-06-18', '2026-06-19', '2026-06-19', 'Izin', 'Ke rumah pakdhe di Pati ', 'Admin', '2026-06-18T03:15:03.885Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('llatW5WmKq3IGVmNb7mm', 'Muhammad Rizqi Raditya', '2026-06-11', '2026-06-12', '2026-06-13', 'Izin', 'Pingin', 'Admin', '2026-06-10T13:41:37.002Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('mO8m2L6r2F2ucjCz6Mgc', 'Muhammad Fikri Maulana', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', '', 'Admin', '2026-07-01T22:30:24.182Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('mSrt379UPae42eCD3gSX', 'Afif Ali Mansyur', '2026-05-14', '2026-05-16', '2026-05-16', 'Izin', 'Periksa gigi', 'Admin', '2026-05-16T05:22:28.098Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('mdDOSbqZAvcguiFg2iEV', 'Danil', '2026-02-01', '2026-02-01', '2026-02-02', 'Izin', 'Ambil duit', 'Admin', '2026-02-01T05:43:12.052Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('mkohxjkFJrOMVAYHdAGs', 'Iqbal Doni Saputra', '2026-10-04', '2026-10-05', '2026-10-05', 'Izin', 'Disuruh ke sawah ', 'Admin', '2026-10-04T05:36:35.380Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('nMOrL5YOC0ZFiXPA1qsY', 'Vallent Firmansyah', '2026-05-26', '2026-05-30', '2026-06-01', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:16:58.436Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('o86ixPV3Toz0OF6Tph7y', 'Zaini Fahrizal Amri', '2026-07-19', '2026-07-22', '2026-07-24', 'Izin', 'Hajatan dan ketemu ibu (balik tepat waktu, trs ke rumah a am tanpa izin)', 'Admin', '2026-07-18T22:29:02.647Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('oBQeyeyM2sFZR5O1vnJT', 'Dimas Aji', '2026-07-23', '2026-07-25', '2026-07-26', 'Izin', 'acara di rumah ', 'Admin', '2026-07-22T23:13:29.038Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('oNhnwgHp37WuzjRw62dG', 'Naufal Abdan Malik', '2026-06-29', '2026-07-03', '2026-07-03', 'Izin', 'Sakit periksa perut ', 'Admin', '2026-06-29T13:16:02.604Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('oesQTp7sZUmMiNdOBPB4', 'Fanni Muhammad Janki Dausat', '2026-06-18', '2026-06-19', '2026-06-20', 'Izin', '', 'Admin', '2026-06-18T01:46:07.282Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('onImxMRfW8UCkscq7f9a', 'Fanni Muhammad Janki Dausat', '2026-04-30', '2026-05-01', '2026-05-01', 'Izin', 'Pingin ', 'Admin', '2026-04-29T13:51:07.066Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('ouh9CHXjsNdNCkNFa6u0', 'Wildan Ahmad Baihaqi', '2026-07-02', '2026-07-03', '2026-07-03', 'Izin', 'Pingin', 'Admin', '2026-07-01T13:31:27.170Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('p5RKCA92p7XazbUXFY7V', 'Fadel Muhammad Ramadhan', '2026-05-26', '2026-05-30', '2026-05-31', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:15:10.359Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('pLSmB604ShaMvKjnmmsn', 'aaa tes', '2026-01-22', '2026-01-24', '2026-01-24', 'Izin', '.', 'Admin', '2026-01-22T12:57:06.656Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('pWH6HUr5rjnWdMLjNZo1', 'Muhammad Arkan Althaf', '2026-05-21', '2026-05-22', '2026-05-22', 'Izin', 'Main ke rumah Haqi (Ujungbatu)', 'Admin', '2026-05-20T15:50:47.653Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('pkS5axtJXJKaPelKfIsM', 'Fahri Asmaul Jinan', '2026-05-26', '2026-05-30', '2026-06-01', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:18:09.179Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('q8y1svgvFPoSlxxaBREd', 'Syamsi Maulidi Aziz Abdillah', '2026-06-30', '2026-07-03', '2026-07-03', 'Izin', 'Main ke rumah Faris ', 'Kholili', '2026-06-30T01:36:27.507Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('qAlXsr8Nz9NEwx9HodZ6', 'Muhammad Ahsan Nazil', '2026-05-12', '2026-05-12', '2026-05-18', 'Tanpa Izin', '', 'Admin', '2026-05-13T09:44:47.823Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('qEF2LtlGobDkoUpKoDRk', 'Muhammad Shihab M. Faris', '2026-05-26', '2026-05-30', '2026-06-01', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:10:40.011Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('qOi1O4T1SWMDOSYT5d0r', 'Muhammad Adam Jauhari', '2026-04-17', '2026-04-20', '2026-04-20', 'Tanpa Izin', 'Sakit ', 'Kholili', '2026-04-17T12:09:02.465Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('qu0zzK4dvVyz9GdU7qVw', '..a', '2026-01-31', '2026-01-31', '2026-01-31', 'Izin', '.', 'Admin', '2026-01-31T10:06:34.581Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('qyk7Z3tAe484iLmtUued', 'Muhammad Fikri Nasrullah', '2026-01-22', '2026-01-23', '2026-01-23', 'Izin', '-', 'Admin', '2026-01-22T04:02:34.644Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('r5Hoh0WzVsOd6w7lV4dE', 'Muhammad Fadlu', '2026-10-08', '2026-10-09', '2026-10-10', 'Izin', 'Ke Grobogan (Bapak)', 'Admin', '2026-10-08T09:12:46.096Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('rcf2bmZqJca9gDHEV4L3', 'Muhammad Rifki Nor Izdihar', '2026-06-04', '2026-06-05', '2026-06-06', 'Izin', 'Pengen ', 'Kholili', '2026-06-03T22:45:25.241Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('sPlabiwygZLcFKWPEBHu', 'Muhammad Wi''am Firman Iltizam', '2026-07-02', '2026-07-02', '2026-07-03', 'Tanpa Izin', '', 'Admin', '2026-07-05T22:42:20.332Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('sTb1X1VkKgpKexfhX4IG', '..a', '2025-10-22', '2025-11-23', '2025-11-25', 'Tanpa Izin', '.', 'Admin', '2026-01-31T10:08:07.076Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('sgzy1apsuKDwEq6lf0LL', '..a', '2025-07-02', '2025-07-09', '2025-07-17', 'Izin', '.', 'Admin', '2026-01-31T15:13:57.479Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('slVQjOEpZD7CC1N4nsoW', 'Robet Kafi Wakafa', '2026-06-11', '2026-06-12', '2026-06-12', 'Izin', 'Main ke rumah Dika', 'Admin', '2026-06-11T05:04:27.105Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('smwvuGhTrdUn5ZsxyIF4', 'Wildan Ahmad Baihaqi', '2026-10-16', NULL, NULL, 'Tanpa Izin', 'TANPA KETERANGAN', 'Kholili', '2026-10-15T17:51:14.958Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('t6akw05klOzPVFARyYDG', 'Iqbal Doni Saputra', '2026-05-27', '2026-05-30', '2026-05-30', 'Tanpa Izin', '', 'Kholili', '2026-05-30T05:19:09.396Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('tU1iiFfsTRn01GpnZJMf', 'Rizky Ahmad Azka', '2026-07-09', '2026-07-10', '2026-07-10', 'Izin', 'Kontrol ( berobat)', 'Kholili', '2026-07-08T14:54:14.015Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('u4Hq29CMww8ANIA3USqI', 'Udin', '2026-05-21', '2026-05-22', '2026-05-22', 'Izin', 'Ambil uang', 'Admin', '2026-05-20T23:54:51.980Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('urH70P8HXnaDqJCF0jEN', 'Muhammad Ahsan Nazil', '2026-04-23', '2026-04-24', '2026-04-24', 'Izin', 'Kepingin', 'Admin', '2026-04-22T14:48:51.835Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('v1bU2SL8fk4UG4cnaKrx', 'Muzakkyl Falah Mubarok', '2026-01-22', '2026-01-23', '2026-01-24', 'Izin', 'Ingin Pulang, hari Jum''at minta perpanjangan 1 hari.', 'Admin', '2026-01-22T02:49:51.286Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('v6hXFvwG8nzAu0fbzm7x', 'Muhammad Rizki Pratama', '2026-05-22', '2026-05-29', '2026-06-08', 'Izin', 'Aqiqah dan ketemu ibu sudah 7 tahun', 'Admin', '2026-05-25T02:26:38.258Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('vI3v720XDRgIuVmQsTTP', 'Ahmad', '2026-04-30', '2026-05-01', '2026-05-01', 'Izin', 'Ahmad', 'Admin', '2026-04-29T13:52:58.630Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('wAb18PP5aKjcMuHTE7uC', 'Fanni Muhammad Janki Dausat', '2026-07-30', '2026-07-31', '2026-07-31', 'Izin', 'Pingin ', 'Admin', '2026-07-29T13:54:05.041Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('wH8pWuxLGjkSLSpkKRib', 'Muhammad Rizqi Maulana', '2026-01-29', '2026-01-30', '2026-01-30', 'Izin', 'Ketemu kakak', 'Admin', '2026-01-29T10:08:18.902Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('wO3eeqNr0I4Dzr1oIY2n', 'Maulana Risqi Manan', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:10:08.808Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('wwErEz4sJEFGLJtCNkaw', 'Ahmad Annajmu Tsaaqib', '2026-09-17', '2026-09-22', '2026-09-22', 'Izin', 'Sakit', 'Admin', '2026-09-16T22:21:01.737Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('x6QliD7NLSXgZwicSE9d', 'Faza Al Fairuz', '2026-06-04', '2026-06-05', '2026-06-05', 'Izin', 'Pingin ', 'Admin', '2026-05-25T11:33:26.957Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('xBlJ7tSx4nTdCHgfCi3O', 'Achmad Romatullah Asy Syahir', '2026-04-08', '2026-04-13', '2026-04-13', 'Izin', 'Sakit', 'Admin', '2026-04-13T05:31:48.316Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('xIF89W8g38Aa43s7ujMg', 'Muhammad Alawy Maghfur', '2026-10-10', '2026-10-13', NULL, 'Izin', 'periksa sakit gigi', 'Admin', '2026-10-11T14:59:40.739Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('xZLLJV0OlhZYysUqF0NN', 'Muhammad Zainur Rohman', '2026-07-16', '2026-07-17', '2026-07-17', 'Izin', 'pingin ', 'Admin', '2026-07-15T22:32:06.406Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('xaB69XbyQgL0YjEkzGsr', 'Ahmad Hanaan Badar', '2026-10-08', '2026-10-09', '2026-10-09', 'Izin', 'Pingin Wangsul', 'Admin', '2026-10-08T09:09:34.884Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('yjxPXRYGmtJfkE7w7CbJ', 'Wildan Ahmad Baihaqi', '2026-01-29', '2026-01-29', '2026-01-31', 'Tanpa Izin', 'Bolos', 'Admin', '2026-01-31T13:55:31.183Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('zLQhwXRtJIJJFX6Ew4VS', 'Ahmad Rifandi Julianto', '2026-06-25', '2026-06-26', '2026-06-29', 'Izin', '', 'Admin', '2026-06-24T13:24:02.031Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('zR9e3VJQQeImdz0u48Rn', 'Haidar Al Ghozi', '2026-07-28', '2026-07-30', '2026-07-30', 'Izin', 'KKL', 'Admin', '2026-07-27T10:28:41.665Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)
VALUES ('zbWGvefm52527tKil6tb', 'Ahmad Ilham Rizki', '2026-01-29', '2026-01-29', '2026-01-31', 'Tanpa Izin', 'Bolos', 'Admin', '2026-01-31T09:59:34.208Z')
ON CONFLICT (id) DO UPDATE SET
    realisasi_kembali = EXCLUDED.realisasi_kembali,
    status = EXCLUDED.status,
    alasan = EXCLUDED.alasan;

