const fs = require('fs');
const path = require('path');

const logs = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/perizinan_logs.json'), 'utf8'));

let sql = `-- ==============================================================================
-- MIGRASI MODUL PERIZINAN PULANG SANTRI DARI CATATAN-KEPULANGAN KE SANTRIVA
-- Tanggal: 17 Oktober 2026
-- Total: ${logs.length} data catatan kepulangan dan izin santri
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

-- 2. INSERT SELURUH ${logs.length} CATATAN KEPULANGAN LENGKAP
`;

for (const log of logs) {
  const id = log.id ? log.id.replace(/'/g, "''") : '';
  const sName = (log.studentName || '').replace(/'/g, "''");
  const sDate = log.startDate ? `'${log.startDate}'` : 'NULL';
  const eDate = log.endDate ? `'${log.endDate}'` : 'NULL';
  const aDate = log.actualReturnDate ? `'${log.actualReturnDate}'` : 'NULL';
  const st = (log.status || 'Izin').replace(/'/g, "''");
  const r = (log.reason || '').replace(/'/g, "''");
  const cb = (log.createdBy || 'Admin').replace(/'/g, "''");
  const ca = log.createdAt ? `'${log.createdAt}'` : 'NOW()';

  sql += `INSERT INTO public.perizinan_pulang (id, santri_nama, tgl_pulang, rencana_kembali, realisasi_kembali, status, alasan, created_by, created_at)\n`;
  sql += `VALUES ('${id}', '${sName}', ${sDate}, ${eDate}, ${aDate}, '${st}', '${r}', '${cb}', ${ca})\n`;
  sql += `ON CONFLICT (id) DO UPDATE SET\n`;
  sql += `    realisasi_kembali = EXCLUDED.realisasi_kembali,\n`;
  sql += `    status = EXCLUDED.status,\n`;
  sql += `    alasan = EXCLUDED.alasan;\n\n`;
}

fs.writeFileSync(path.join(__dirname, '../supabase/migrations/20261017_create_perizinan_pulang.sql'), sql);
console.log('Migration generated successfully with ' + logs.length + ' logs.');
