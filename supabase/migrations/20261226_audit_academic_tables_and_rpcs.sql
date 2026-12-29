-- ============================================================================
-- Migrasi Audit Menyeluruh Santriva (Non-Keuangan)
-- 1. Membuat 9 tabel akademik yang belum terbuat di database produksi
--    (KBM, Jadwal, Presensi Guru, Izin Guru, Nilai Pelajaran) secara idempoten.
-- 2. Menambahkan indeks performa & RLS aman untuk akun Aktif.
-- 3. Menambahkan RPC publik get_public_raport_pdf (untuk QR Raport wali santri),
--    RPC update_own_profile (untuk edit profil mandiri non-admin), dan
--    RPC merge_santri_records_atomic (penggabungan santri atomik tanpa kehilangan relasi).
-- 4. Memperketat RLS app_settings agar akun Menunggu/Ditolak tidak dapat mengakses API Key.
-- CATATAN: Tidak mengubah tabel/data keuangan & pembayaran (santri-bayar / santri_tagihan).
-- ============================================================================

-- Helper check: pengguna terautentikasi dengan status Aktif
CREATE OR REPLACE FUNCTION private.is_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pengguna p
    WHERE p.id = (SELECT auth.uid())
      AND p.status_akun = 'Aktif'
  );
$$;

-- ============================================================================
-- 1. TABEL ABSENSI KBM (kbm_absensi, kbm_agenda_hari, kbm_santri_split)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.kbm_absensi (
  id text PRIMARY KEY,
  tgl date NOT NULL,
  jam_ke integer NOT NULL CHECK (jam_ke BETWEEN 1 AND 7),
  santri_id uuid NOT NULL REFERENCES public.santri(id) ON DELETE CASCADE,
  nama_santri text NOT NULL,
  kelas text NOT NULL,
  status text NOT NULL DEFAULT 'H' CHECK (status IN ('H', 'T', 'S', 'I', 'A')),
  keterangan text,
  recorded_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kbm_absensi_tgl ON public.kbm_absensi (tgl);
CREATE INDEX IF NOT EXISTS idx_kbm_absensi_santri_tgl ON public.kbm_absensi (santri_id, tgl);
CREATE INDEX IF NOT EXISTS idx_kbm_absensi_kelas_tgl ON public.kbm_absensi (kelas, tgl);

CREATE TABLE IF NOT EXISTS public.kbm_agenda_hari (
  tgl date PRIMARY KEY,
  status text NOT NULL DEFAULT 'normal' CHECK (status IN ('normal', 'libur', 'khusus')),
  jam_aktif jsonb NOT NULL DEFAULT '[1,2,3,4,5,6,7]'::jsonb,
  keterangan text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kbm_santri_split (
  santri_id uuid PRIMARY KEY REFERENCES public.santri(id) ON DELETE CASCADE,
  nama_santri text NOT NULL,
  kelas_default text,
  kelas_jam_1_4 text NOT NULL,
  kelas_jam_5_7 text NOT NULL,
  catatan text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. TABEL JADWAL, GURU, PRESENSI GURU & IZIN GURU
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.master_guru (
  id text PRIMARY KEY,
  kode text UNIQUE NOT NULL,
  nama_guru text NOT NULL,
  hari_mengajar text DEFAULT '',
  waktu_mengajar text DEFAULT '',
  kontak_wa text,
  status_aktif boolean NOT NULL DEFAULT true,
  catatan text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.master_guru_mapel (
  id text PRIMARY KEY,
  kode_guru text NOT NULL,
  index_mapel integer NOT NULL DEFAULT 1,
  nama_mapel text NOT NULL,
  kategori text DEFAULT 'Pesantren',
  tingkat text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_guru_mapel_kode ON public.master_guru_mapel (kode_guru);

CREATE TABLE IF NOT EXISTS public.jadwal_pelajaran (
  id text PRIMARY KEY,
  tahun_ajaran text NOT NULL,
  semester text NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  hari text NOT NULL,
  jam_ke integer NOT NULL CHECK (jam_ke BETWEEN 1 AND 7),
  waktu text,
  kelas text NOT NULL,
  kode_slot text,
  kode_guru text NOT NULL,
  index_mapel integer DEFAULT 1,
  nama_guru text,
  nama_mapel text,
  is_kbm_bersama boolean NOT NULL DEFAULT false,
  ruangan text,
  catatan text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jadwal_pelajaran_periode ON public.jadwal_pelajaran (tahun_ajaran, semester, hari);
CREATE INDEX IF NOT EXISTS idx_jadwal_pelajaran_guru ON public.jadwal_pelajaran (kode_guru);

CREATE TABLE IF NOT EXISTS public.absensi_guru (
  id text PRIMARY KEY,
  tanggal date NOT NULL,
  hari text NOT NULL,
  jam_ke integer NOT NULL CHECK (jam_ke BETWEEN 1 AND 7),
  kelas text NOT NULL,
  kode_guru text NOT NULL,
  nama_guru text,
  nama_mapel text,
  status_kehadiran text NOT NULL DEFAULT 'Hadir',
  guru_pengganti_kode text,
  guru_pengganti_nama text,
  keterangan text,
  waktu_presensi text,
  recorded_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_absensi_guru_tanggal ON public.absensi_guru (tanggal);
CREATE INDEX IF NOT EXISTS idx_absensi_guru_kode_tanggal ON public.absensi_guru (kode_guru, tanggal);

CREATE TABLE IF NOT EXISTS public.izin_guru (
  id text PRIMARY KEY,
  kode_guru text NOT NULL,
  nama_guru text NOT NULL,
  tanggal_mulai date NOT NULL,
  tanggal_selesai date NOT NULL,
  kategori_izin text NOT NULL,
  keterangan text DEFAULT '',
  tugas_santri text,
  surat_dokter text,
  ditujukan_kepada text,
  catatan_kepala_madrasah text,
  status text NOT NULL DEFAULT 'Menunggu' CHECK (status IN ('Menunggu', 'Disetujui', 'Ditolak')),
  inval_assignments jsonb DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_izin_guru_status ON public.izin_guru (status, created_at DESC);

-- ============================================================================
-- 3. TABEL NILAI PELAJARAN (nilai_pelajaran)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.nilai_pelajaran (
  id text PRIMARY KEY,
  santri_id uuid NOT NULL REFERENCES public.santri(id) ON DELETE CASCADE,
  nama_santri text,
  nis text,
  nisn text,
  kelas text NOT NULL,
  mapel_id text NOT NULL,
  nama_mapel text NOT NULL,
  kode_guru text,
  nama_guru text,
  tahun_ajaran text NOT NULL,
  semester text NOT NULL CHECK (semester IN ('Ganjil', 'Genap')),
  uh1 numeric,
  uh2 numeric,
  uh3 numeric,
  rata_uh numeric,
  uts numeric,
  uas numeric,
  kehadiran numeric,
  tugas numeric,
  nilai_raport numeric NOT NULL DEFAULT 0,
  predikat_ar text,
  predikat_id text,
  nilai_huruf_ar text,
  catatan text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nilai_pelajaran_lookup ON public.nilai_pelajaran (tahun_ajaran, semester, kelas, mapel_id);
CREATE INDEX IF NOT EXISTS idx_nilai_pelajaran_santri ON public.nilai_pelajaran (santri_id, tahun_ajaran, semester);

-- ============================================================================
-- 4. GRANTS & RLS UNTUK 9 TABEL AKADEMIK BARU
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.kbm_absensi,
  public.kbm_agenda_hari,
  public.kbm_santri_split,
  public.master_guru,
  public.master_guru_mapel,
  public.jadwal_pelajaran,
  public.absensi_guru,
  public.izin_guru,
  public.nilai_pelajaran
TO authenticated;

-- Portal Wali Santri (anon) hanya butuh membaca riwayat kehadiran KBM santrinya
GRANT SELECT ON public.kbm_absensi TO anon;

ALTER TABLE public.kbm_absensi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kbm_agenda_hari ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kbm_santri_split ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_guru_mapel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jadwal_pelajaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absensi_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.izin_guru ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nilai_pelajaran ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kbm_absensi_active_staff_all" ON public.kbm_absensi;
CREATE POLICY "kbm_absensi_active_staff_all" ON public.kbm_absensi
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "kbm_absensi_anon_select" ON public.kbm_absensi;
CREATE POLICY "kbm_absensi_anon_select" ON public.kbm_absensi
  FOR SELECT TO anon
  USING (true);

DROP POLICY IF EXISTS "kbm_agenda_hari_active_staff_all" ON public.kbm_agenda_hari;
CREATE POLICY "kbm_agenda_hari_active_staff_all" ON public.kbm_agenda_hari
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "kbm_santri_split_active_staff_all" ON public.kbm_santri_split;
CREATE POLICY "kbm_santri_split_active_staff_all" ON public.kbm_santri_split
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "master_guru_active_staff_all" ON public.master_guru;
CREATE POLICY "master_guru_active_staff_all" ON public.master_guru
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "master_guru_mapel_active_staff_all" ON public.master_guru_mapel;
CREATE POLICY "master_guru_mapel_active_staff_all" ON public.master_guru_mapel
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "jadwal_pelajaran_active_staff_all" ON public.jadwal_pelajaran;
CREATE POLICY "jadwal_pelajaran_active_staff_all" ON public.jadwal_pelajaran
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "absensi_guru_active_staff_all" ON public.absensi_guru;
CREATE POLICY "absensi_guru_active_staff_all" ON public.absensi_guru
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "izin_guru_active_staff_all" ON public.izin_guru;
CREATE POLICY "izin_guru_active_staff_all" ON public.izin_guru
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

DROP POLICY IF EXISTS "nilai_pelajaran_active_staff_all" ON public.nilai_pelajaran;
CREATE POLICY "nilai_pelajaran_active_staff_all" ON public.nilai_pelajaran
  FOR ALL TO authenticated
  USING ((SELECT private.is_active_staff()))
  WITH CHECK ((SELECT private.is_active_staff()));

-- ============================================================================
-- 5. PERKETAT RLS app_settings (Blokir akun Menunggu/Ditolak, kunci write API Key ke Admin)
-- ============================================================================
DROP POLICY IF EXISTS "auth_manage_app_settings" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_active_staff_select" ON public.app_settings;
DROP POLICY IF EXISTS "app_settings_manage_write" ON public.app_settings;

CREATE POLICY "app_settings_active_staff_select" ON public.app_settings
  FOR SELECT TO authenticated
  USING ((SELECT private.is_active_staff()));

CREATE POLICY "app_settings_manage_write" ON public.app_settings
  FOR ALL TO authenticated
  USING (
    (SELECT private.is_active_staff())
    AND (
      setting_key <> 'gemini_api_keys'
      OR (SELECT private.has_permission('kelola_pengguna'))
    )
  )
  WITH CHECK (
    (SELECT private.is_active_staff())
    AND (
      setting_key <> 'gemini_api_keys'
      OR (SELECT private.has_permission('kelola_pengguna'))
    )
  );

-- ============================================================================
-- 6. RPC PUBLIK: get_public_raport_pdf (Akses aman QR Code Raport untuk Wali/Anon)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_public_raport_pdf(p_raport_id text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_raport jsonb;
  v_santri_id uuid;
  v_santri jsonb;
  v_settings jsonb;
BEGIN
  IF p_raport_id IS NULL OR length(trim(p_raport_id)) < 6 THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(r.*), r.santri_id
  INTO v_raport, v_santri_id
  FROM public.raport_semester r
  WHERE r.id = trim(p_raport_id)
  LIMIT 1;

  IF v_raport IS NULL THEN
    RETURN NULL;
  END IF;

  IF v_santri_id IS NOT NULL THEN
    SELECT jsonb_build_object(
      'id', s.id,
      'nama_lengkap', s.nama_lengkap,
      'nis', s.nis,
      'nisn', s.nisn,
      'kelas', s.kelas,
      'asrama', s.asrama,
      'jenis_kelamin', s.jenis_kelamin,
      'kode_unik', s.kode_unik
    )
    INTO v_santri
    FROM public.santri s
    WHERE s.id = v_santri_id
    LIMIT 1;
  END IF;

  SELECT COALESCE(jsonb_object_agg(a.setting_key, a.setting_value), '{}'::jsonb)
  INTO v_settings
  FROM public.academic_settings a
  WHERE a.setting_key IN ('semester_config', 'arabic_names', 'mapel_arabic_overrides');

  RETURN jsonb_build_object(
    'raport', v_raport,
    'santri', v_santri,
    'settings', COALESCE(v_settings, '{}'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_raport_pdf(text) TO anon, authenticated;

-- ============================================================================
-- 7. RPC PROFIL MANDIRI AMAN: update_own_profile (Tanpa bisa mengubah role/status)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_own_profile(
  p_nama_lengkap text,
  p_username text DEFAULT NULL,
  p_alamat text DEFAULT NULL,
  p_tanggal_lahir date DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_google_email text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_username text := NULLIF(lower(trim(COALESCE(p_username, ''))), '');
  v_conflict uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi login tidak valid';
  END IF;

  IF v_clean_username IS NOT NULL THEN
    SELECT id INTO v_conflict
    FROM public.pengguna
    WHERE lower(username) = v_clean_username AND id <> v_uid
    LIMIT 1;
    IF v_conflict IS NOT NULL THEN
      RAISE EXCEPTION 'Username "%" sudah digunakan oleh akun lain', v_clean_username;
    END IF;
  END IF;

  UPDATE public.pengguna
  SET
    nama_lengkap = COALESCE(NULLIF(trim(p_nama_lengkap), ''), nama_lengkap),
    username = v_clean_username,
    alamat = NULLIF(trim(COALESCE(p_alamat, '')), ''),
    tanggal_lahir = p_tanggal_lahir,
    phone = NULLIF(trim(COALESCE(p_phone, '')), ''),
    google_email = NULLIF(lower(trim(COALESCE(p_google_email, ''))), '')
  WHERE id = v_uid;

  RETURN jsonb_build_object('ok', true, 'id', v_uid);
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_own_profile(text, text, text, date, text, text) TO authenticated;

-- ============================================================================
-- 8. RPC GABUNG SANTRI ATOMIK: merge_santri_records_atomic
-- ============================================================================
CREATE OR REPLACE FUNCTION public.merge_santri_records_atomic(
  p_target_id uuid,
  p_source_ids uuid[],
  p_merged_data jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_sources uuid[];
  v_moved_logs int := 0;
  v_moved_catatan int := 0;
  v_moved_prestasi int := 0;
  v_moved_raport int := 0;
  v_moved_nilai int := 0;
  v_moved_kbm int := 0;
  v_moved_pengaduan int := 0;
  v_moved_pengajuan int := 0;
  v_deleted_count int := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan';
  END IF;

  IF NOT (
    private.has_permission('edit_induk')
    OR private.has_permission('kelola_pengguna')
  ) THEN
    RAISE EXCEPTION 'Akses ditolak: tidak memiliki izin edit_induk atau kelola_pengguna';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT s
    FROM unnest(p_source_ids) AS s
    WHERE s IS NOT NULL AND s <> p_target_id
  ) INTO v_clean_sources;

  IF COALESCE(array_length(v_clean_sources, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Tidak ada santri sumber yang valid untuk digabungkan';
  END IF;

  -- Pindahkan seluruh relasi non-keuangan secara atomik sebelum menghapus sumber
  UPDATE public.log_pelanggaran SET santri_id = p_target_id WHERE santri_id = ANY(v_clean_sources);
  GET DIAGNOSTICS v_moved_logs = ROW_COUNT;

  UPDATE public.santri_catatan SET santri_id = p_target_id WHERE santri_id = ANY(v_clean_sources);
  GET DIAGNOSTICS v_moved_catatan = ROW_COUNT;

  UPDATE public.santri_prestasi SET santri_id = p_target_id WHERE santri_id = ANY(v_clean_sources);
  GET DIAGNOSTICS v_moved_prestasi = ROW_COUNT;

  UPDATE public.pengajuan_santri SET santri_id = p_target_id WHERE santri_id = ANY(v_clean_sources);
  GET DIAGNOSTICS v_moved_pengajuan = ROW_COUNT;

  UPDATE public.pengaduan_wali SET santri_id = p_target_id WHERE santri_id = ANY(v_clean_sources);
  GET DIAGNOSTICS v_moved_pengaduan = ROW_COUNT;

  -- Raport: pindahkan hanya periode yang belum ada di target, hapus duplikat periode
  UPDATE public.raport_semester src
  SET santri_id = p_target_id
  WHERE src.santri_id = ANY(v_clean_sources)
    AND NOT EXISTS (
      SELECT 1 FROM public.raport_semester tgt
      WHERE tgt.santri_id = p_target_id
        AND tgt.tahun_ajaran = src.tahun_ajaran
        AND tgt.semester = src.semester
    );
  GET DIAGNOSTICS v_moved_raport = ROW_COUNT;

  -- Nilai pelajaran: pindahkan yang belum ada pada (target, mapel, tahun, semester)
  UPDATE public.nilai_pelajaran src
  SET santri_id = p_target_id
  WHERE src.santri_id = ANY(v_clean_sources)
    AND NOT EXISTS (
      SELECT 1 FROM public.nilai_pelajaran tgt
      WHERE tgt.santri_id = p_target_id
        AND tgt.mapel_id = src.mapel_id
        AND tgt.tahun_ajaran = src.tahun_ajaran
        AND tgt.semester = src.semester
    );
  GET DIAGNOSTICS v_moved_nilai = ROW_COUNT;

  -- KBM absensi: pindahkan yang belum ada pada (target, tgl, jam_ke)
  UPDATE public.kbm_absensi src
  SET santri_id = p_target_id
  WHERE src.santri_id = ANY(v_clean_sources)
    AND NOT EXISTS (
      SELECT 1 FROM public.kbm_absensi tgt
      WHERE tgt.santri_id = p_target_id
        AND tgt.tgl = src.tgl
        AND tgt.jam_ke = src.jam_ke
    );
  GET DIAGNOSTICS v_moved_kbm = ROW_COUNT;

  -- Perbarui data santri target bila ada payload gabungan
  IF p_merged_data IS NOT NULL AND p_merged_data <> '{}'::jsonb THEN
    UPDATE public.santri
    SET
      nama_lengkap = COALESCE(NULLIF(p_merged_data->>'nama_lengkap', ''), nama_lengkap),
      nis = COALESCE(NULLIF(p_merged_data->>'nis', ''), nis),
      nisn = COALESCE(NULLIF(p_merged_data->>'nisn', ''), nisn),
      nik = COALESCE(NULLIF(p_merged_data->>'nik', ''), nik),
      jenis_kelamin = COALESCE(NULLIF(p_merged_data->>'jenis_kelamin', ''), jenis_kelamin),
      tempat_lahir = COALESCE(NULLIF(p_merged_data->>'tempat_lahir', ''), tempat_lahir),
      tanggal_lahir = COALESCE(NULLIF(p_merged_data->>'tanggal_lahir', ''), tanggal_lahir),
      no_hp_santri = COALESCE(NULLIF(p_merged_data->>'no_hp_santri', ''), no_hp_santri),
      kelas = COALESCE(NULLIF(p_merged_data->>'kelas', ''), kelas),
      asrama = COALESCE(NULLIF(p_merged_data->>'asrama', ''), asrama),
      status = COALESCE(NULLIF(p_merged_data->>'status', ''), status),
      alamat_jalan = COALESCE(NULLIF(p_merged_data->>'alamat_jalan', ''), alamat_jalan),
      desa_kelurahan = COALESCE(NULLIF(p_merged_data->>'desa_kelurahan', ''), desa_kelurahan),
      kecamatan = COALESCE(NULLIF(p_merged_data->>'kecamatan', ''), kecamatan),
      kabupaten_kota = COALESCE(NULLIF(p_merged_data->>'kabupaten_kota', ''), kabupaten_kota),
      provinsi = COALESCE(NULLIF(p_merged_data->>'provinsi', ''), provinsi),
      kode_pos = COALESCE(NULLIF(p_merged_data->>'kode_pos', ''), kode_pos),
      nama_ayah = COALESCE(NULLIF(p_merged_data->>'nama_ayah', ''), nama_ayah),
      pekerjaan_ayah = COALESCE(NULLIF(p_merged_data->>'pekerjaan_ayah', ''), pekerjaan_ayah),
      nama_ibu = COALESCE(NULLIF(p_merged_data->>'nama_ibu', ''), nama_ibu),
      pekerjaan_ibu = COALESCE(NULLIF(p_merged_data->>'pekerjaan_ibu', ''), pekerjaan_ibu),
      nama_wali = COALESCE(NULLIF(p_merged_data->>'nama_wali', ''), nama_wali),
      no_hp_wali = COALESCE(NULLIF(p_merged_data->>'no_hp_wali', ''), no_hp_wali),
      catatan = COALESCE(NULLIF(p_merged_data->>'catatan', ''), catatan)
    WHERE id = p_target_id;
  END IF;

  DELETE FROM public.santri WHERE id = ANY(v_clean_sources);
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'ok', true,
    'target_id', p_target_id,
    'deleted_sources', v_deleted_count,
    'moved_logs', v_moved_logs,
    'moved_catatan', v_moved_catatan,
    'moved_prestasi', v_moved_prestasi,
    'moved_raport', v_moved_raport,
    'moved_nilai', v_moved_nilai,
    'moved_kbm', v_moved_kbm,
    'moved_pengaduan', v_moved_pengaduan,
    'moved_pengajuan', v_moved_pengajuan
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.merge_santri_records_atomic(uuid, uuid[], jsonb) TO authenticated;
