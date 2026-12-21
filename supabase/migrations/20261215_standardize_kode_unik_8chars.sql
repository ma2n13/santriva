-- ==============================================================================
-- MIGRASI STANDARISASI KODE UNIK PORTAL SANTRI (8 KARAKTER TANPA AWALAN "STR-")
-- Tanggal: 15 Desember 2026
-- Alfabet: ABCDEFGHJKLMNPQRSTUVWXYZ23456789 (32 karakter tanpa 0/O/1/I/L -> 32^8 = 1,099 triliun kombinasi)
-- Idempoten: Hanya memperbarui baris yang belum 8 karakter alfanumerik huruf besar.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.generate_santri_kode_unik()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SET search_path = public, pg_temp
AS $$
DECLARE
    v_alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_candidate TEXT;
    v_i INT;
BEGIN
    LOOP
        v_candidate := '';
        FOR v_i IN 1..8 LOOP
            v_candidate := v_candidate || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
        END LOOP;

        IF NOT EXISTS (SELECT 1 FROM public.santri WHERE kode_unik = v_candidate) THEN
            RETURN v_candidate;
        END IF;
    END LOOP;
END;
$$;

-- 1. Ganti seluruh kode_unik santri (STR-... atau format lama) menjadi 8 karakter unik baru
UPDATE public.santri
SET kode_unik = public.generate_santri_kode_unik()
WHERE kode_unik IS NULL
   OR kode_unik LIKE 'STR-%'
   OR kode_unik !~ '^[A-Z0-9]{8}$';

-- 2. Pastikan indeks unik tersedia untuk lookup cepat & mencegah duplikasi
CREATE UNIQUE INDEX IF NOT EXISTS idx_santri_kode_unik_unique
    ON public.santri (kode_unik)
    WHERE kode_unik IS NOT NULL;
