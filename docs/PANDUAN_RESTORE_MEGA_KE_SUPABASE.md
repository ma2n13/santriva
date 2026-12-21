# Panduan Lengkap Restore Database dari Mega.nz ke Supabase (Santriva)

Dokumen ini menjelaskan struktur folder backup bulanan Santriva di **Mega.nz** serta langkah demi langkah cara memulihkan (restore) data kembali ke database **Supabase Utama (`santriva`)** dan **Supabase Keuangan (`santri-bayar`)**.

---

## 1. Struktur Folder Backup di Mega.nz

Setiap tanggal 1 pukul 02:00 WIB (otomatis via Vercel Schedule), sistem mengunggah backup ke folder terstruktur di akun Mega.nz Anda:

```text
/Santriva_Backups/
└── 2026-12/
    ├── 00_Panduan_dan_Manifest/
    │   ├── manifest_2026-12.json.gz                  (Daftar file, jumlah baris, rentang semester, SHA-256)
    │   └── PANDUAN_RESTORE_MEGA_KE_SUPABASE.md       (Panduan restore tersimpan langsung di Mega.nz)
    ├── 01_PDF_Laporan/
    │   ├── Absen_Harian_Per_Kelas/
    │   │   ├── Absen_Kelas_7_PUTRA_2026-12.html.gz   (Laporan absen bulanan per kelas siap cetak PDF)
    │   │   ├── Absen_Kelas_7_PUTRI_2026-12.html.gz
    │   │   └── ...
    │   ├── Rekap_Absen_Bulanan_2026-12.html.gz       (Rekap absen bulanan seluruh kelas)
    │   └── Raport_Per_Santri/
    │       ├── Raport_Kelas_7_PUTRA_2026-12.html.gz  (Arsip raport per kelas siap cetak PDF)
    │       └── ...
    ├── 02_Database_Absensi/
    │   ├── kbm_absensi_2026-12.json.gz
    │   ├── kbm_agenda_hari_2026-12.json.gz
    │   └── kbm_santri_split_2026-12.json.gz
    ├── 03_Database_Takziran_Semester/
    │   ├── log_pelanggaran_semester_2026-12.json.gz  (1 semester penuh mengikuti rentang semester aktif)
    │   └── master_jenis_2026-12.json.gz
    ├── 04_Database_Raport_Nilai/
    │   ├── raport_semester_2026-12.json.gz
    │   └── nilai_pelajaran_2026-12.json.gz
    └── 05_Database_Pembayaran_Full/
        ├── bayar_santri_2026-12.json.gz              (Tabel santri di santri-bayar)
        ├── bayar_bills_2026-12.json.gz               (Seluruh tagihan di santri-bayar)
        ├── bayar_payments_2026-12.json.gz            (Seluruh transaksi pembayaran di santri-bayar)
        └── santri_tagihan_2026-12.json.gz            (Tabel santri_tagihan di Santriva Utama)
```

> **Antisipasi Limit Transfer Mega.nz:**
> Seluruh file dikompresi dengan **GZIP level 9** (menghemat ~85% bandwidth, sehingga 1 bulan penuh rata-rata hanya 1–5 MB), diunggah berurutan dengan jeda 1,2 detik antar file, dan otomatis *retry* dengan *exponential backoff* apabila terkena batas transfer (`509`).

---

## 2. Langkah-Langkah Restore dari Mega.nz ke Supabase

### Langkah 1 — Unduh & Ekstrak Arsip dari Mega.nz
1. Login ke [https://mega.nz](https://mega.nz) → buka `/Santriva_Backups/<YYYY-MM>/`.
2. Unduh folder database yang ingin dipulihkan (`02_Database_Absensi`, `03_Database_Takziran_Semester`, `04_Database_Raport_Nilai`, dan/atau `05_Database_Pembayaran_Full`).
3. Ekstrak file `.json.gz` menjadi `.json` menggunakan **7-Zip** / **WinRAR** / PowerShell:
   ```powershell
   node -e "const fs=require('fs'),zlib=require('zlib'); fs.writeFileSync('kbm_absensi.json', zlib.gunzipSync(fs.readFileSync('kbm_absensi_2026-12.json.gz')))"
   ```
   *(Untuk arsip laporan `.html.gz` di folder `01_PDF_Laporan/`, ekstrak lalu buka `.html` di Chrome/Edge → `Ctrl+P` → **Save as PDF**.)*

---

### Langkah 2 — Siapkan Secret Key Supabase
1. Buka **Supabase Dashboard** → pilih proyek **Santriva Utama** → **Settings → API Keys**.
2. Pada bagian **Secret keys**, salin key yang berawalan **`sb_secret_...`** (atau dari tab *Legacy API keys*, salin **`service_role`**).
3. Ulangi langkah yang sama untuk proyek **Santri-Bayar** jika ingin merestore folder `05_Database_Pembayaran_Full/`.

---

### Langkah 3 — Jalankan Restore Berurutan (Aman terhadap Foreign Key)
Simpan file JSON hasil ekstrak di satu folder (mis. `D:\restore\`), lalu jalankan perintah PowerShell di folder proyek `d:\Project\santriva`:

```powershell
$env:SUPABASE_URL = "https://PROJECT-UTAMA.supabase.co"
$env:SUPABASE_SECRET_KEY = "sb_secret_...KEY_UTAMA"
$env:BAYAR_URL = "https://PROJECT-BAYAR.supabase.co"
$env:BAYAR_SECRET_KEY = "sb_secret_...KEY_BAYAR"

node -e "
const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const sbMain = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const sbBayar = createClient(process.env.BAYAR_URL, process.env.BAYAR_SECRET_KEY);

async function restoreTable(client, table, filePath, conflictCol = 'id', unwrapKey = null) {
  if (!fs.existsSync(filePath)) return;
  let data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (unwrapKey && data[unwrapKey]) data = data[unwrapKey];
  if (!Array.isArray(data) || data.length === 0) return;
  for (let i = 0; i < data.length; i += 500) {
    const { error } = await client.from(table).upsert(data.slice(i, i + 500), { onConflict: conflictCol });
    if (error) throw new Error(table + ': ' + error.message);
  }
  console.log('OK restore', table, data.length, 'baris');
}

(async () => {
  // 1. Absensi KBM
  await restoreTable(sbMain, 'kbm_agenda_hari', 'D:/restore/kbm_agenda_hari.json', 'tgl');
  await restoreTable(sbMain, 'kbm_santri_split', 'D:/restore/kbm_santri_split.json', 'santri_id');
  await restoreTable(sbMain, 'kbm_absensi', 'D:/restore/kbm_absensi.json', 'id');

  // 2. Takziran Semester (master_jenis dulu!)
  await restoreTable(sbMain, 'master_jenis', 'D:/restore/master_jenis.json', 'id');
  await restoreTable(sbMain, 'log_pelanggaran', 'D:/restore/log_pelanggaran_semester.json', 'id', 'rows');

  // 3. Nilai & Raport
  await restoreTable(sbMain, 'nilai_pelajaran', 'D:/restore/nilai_pelajaran.json', 'id');
  await restoreTable(sbMain, 'raport_semester', 'D:/restore/raport_semester.json', 'id');

  // 4. Pembayaran Full
  await restoreTable(sbBayar, 'santri', 'D:/restore/bayar_santri.json', 'id');
  await restoreTable(sbBayar, 'bills', 'D:/restore/bayar_bills.json', 'id');
  await restoreTable(sbBayar, 'payments', 'D:/restore/bayar_payments.json', 'id');
  await restoreTable(sbMain, 'santri_tagihan', 'D:/restore/santri_tagihan.json', 'id');
})();
"
```

---

### Langkah 4 — Verifikasi Pasca Restore
Cocokkan jumlah baris di **Supabase SQL Editor** dengan file `00_Panduan_dan_Manifest/manifest_*.json`:
```sql
SELECT 'kbm_absensi' AS tabel, count(*) FROM public.kbm_absensi
UNION ALL SELECT 'log_pelanggaran', count(*) FROM public.log_pelanggaran
UNION ALL SELECT 'raport_semester', count(*) FROM public.raport_semester;
```
