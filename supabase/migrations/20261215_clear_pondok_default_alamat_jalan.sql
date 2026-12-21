-- Kosongkan kolom alamat_jalan yang masih terisi alamat pondok/madrasah
-- (JLN. PAKIS HAJI NO 108 & JL. KM. SUKRI NO. 99 — total 346 santri)
-- Kolom desa_kelurahan, kecamatan, dan kabupaten_kota tetap dipertahankan.

UPDATE public.santri
SET alamat_jalan = NULL
WHERE trim(COALESCE(alamat_jalan, '')) ILIKE 'JLN. PAKIS HAJI NO 108'
   OR trim(COALESCE(alamat_jalan, '')) ILIKE 'JL. KM. SUKRI NO. 99';
