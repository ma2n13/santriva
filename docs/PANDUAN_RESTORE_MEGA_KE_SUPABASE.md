# Panduan Lengkap & Jalan Pintas Restore Database Mega.nz ke Supabase (Santriva)

Dokumen ini adalah panduan **langkah demi langkah yang sangat rinci** untuk memulihkan (restore) data Santriva dari **Mega.nz** kembali ke **Supabase Utama (`santriva`)** dan **Supabase Keuangan (`santri-bayar`)** — dilengkapi **3 Jalan Pintas** (Prompt AI siap pakai, Skrip 1-Perintah, dan Query SQL Supabase).

---

## 1. Kenali 2 Folder Backup di Akun Mega.nz Anda

| Jenis Backup | Lokasi Folder di Mega.nz | Jadwal Otomatis | Kapan Digunakan |
| :--- | :--- | :--- | :--- |
| **Bulanan (Full Database)** | `/Santriva_Backups/Bulanan_Full/YYYY-MM/` | Tiap tanggal **1**, pukul **02:00 WIB** | Pemulihan total seluruh sistem (Buku Induk, Absen, Jadwal, Nilai, Raport, Takziran, Perizinan, Keuangan) |
| **Mingguan (Khusus Keuangan)** | `/Santriva_Backups/Mingguan_Keuangan/YYYY-MM-DD/` | Tiap hari **Minggu**, pukul **02:00 WIB** | Pemulihan cepat data pembayaran/tagihan terbaru tanpa menyentuh modul akademik |

> **Tips Penting Sebelum Restore:**
> Jika terjadi bencana total, **restore dulu folder `Bulanan_Full/YYYY-MM/` terbaru**, lalu **timpa bagian keuangan dengan folder `Mingguan_Keuangan/YYYY-MM-DD/` yang paling baru** agar transaksi pembayaran hingga minggu terakhir ikut pulih!

### Isi Folder Lengkap

#### A. `/Santriva_Backups/Bulanan_Full/YYYY-MM/`
- `00_Panduan_dan_Manifest/` → `manifest_full_YYYY-MM.json.gz` (daftar jumlah baris & SHA-256) + panduan ini
- `01_PDF_Laporan/` → `Absen_Harian_Per_Kelas/`, `Rekap_Absen_Bulanan_YYYY-MM.html.gz`, `Raport_Per_Santri/`
- `02_Database_Master_dan_Sistem/` → `santri`, `pengguna`, `master_role`, `manage_users`, `pengajuan_santri`, `pengaduan_wali`, `academic_settings`, `app_settings`, `user_activity_logs`
- `03_Database_Akademik_dan_KBM/` → `master_guru`, `master_guru_mapel`, `jadwal_pelajaran`, `absensi_guru`, `izin_guru`, `kbm_absensi` (FULL), `kbm_agenda_hari` (FULL), `kbm_santri_split`, `nilai_pelajaran`, `raport_semester`
- `04_Database_Kesantrian_dan_Takziran/` → `master_jenis`, `log_pelanggaran` (FULL), `santri_catatan`, `santri_prestasi`, `perizinan_pulang`
- `05_Database_Pembayaran_Full/` → `bayar_santri`, `bayar_tagihan_rutin`, `bayar_bills`, `bayar_payments`, `bayar_bendahara`, `bayar_user_roles`, `santri_tagihan`

#### B. `/Santriva_Backups/Mingguan_Keuangan/YYYY-MM-DD/`
- `00_Panduan_dan_Manifest/` → `manifest_keuangan_YYYY-MM-DD.json.gz` + panduan restore keuangan
- `01_Laporan_Keuangan/` → `Ringkasan_Keuangan_YYYY-MM-DD.html.gz`
- `02_Database_Keuangan/` → `bayar_santri`, `bayar_tagihan_rutin`, `bayar_bills`, `bayar_payments`, `bayar_bendahara`, `bayar_user_roles`, `santri_tagihan`

---

## 2. Persiapan Awal (Wajib Dilakukan Sebelum Memilih Jalur Restore)

### Langkah 2.1 — Unduh Folder Backup dari Mega.nz
1. Login ke [https://mega.nz](https://mega.nz).
2. Klik kanan folder target (misal `2026-12` di dalam `Bulanan_Full`, atau `2026-12-21` di dalam `Mingguan_Keuangan`) → pilih **Download → Standard Download (ZIP)**.
3. Ekstrak file `.zip` tersebut ke folder sederhana di komputer Anda, misalnya:
   - `D:\restore-santriva\2026-12`
   *(Catatan: File `.json.gz` di dalamnya **TIDAK perlu diekstrak satu per satu** jika Anda memakai Jalan Pintas #1 atau #2!)*

### Langkah 2.2 — Ambil Secret Key Supabase
1. Buka **Supabase Dashboard** → pilih proyek **Santriva Utama** → menu **Settings → API Keys**.
2. Di bagian **Secret keys**, klik ikon salin pada baris `default` (`sb_secret_...`).
3. Ulangi langkah yang sama untuk proyek **Santri-Bayar** (keuangan) dan salin `sb_secret_...`-nya.

> **Keamanan:** Jangan pernah menyimpan `sb_secret_...` di file git atau mengirimkannya ke grup chat umum.

---

## 3. JALAN PINTAS #1 (Paling Mudah) — Pakai Prompt AI (Antigravity)

Jika Anda tidak ingin repot mengetik perintah teknis, cukup **unduh folder dari Mega.nz ke `D:\restore-santriva\...`**, buka Antigravity di workspace `d:\Project\santriva`, lalu **copy-paste salah satu prompt di bawah ini**:

### Prompt 1A — Restore Full Keseluruhan Database (Bulanan)
```text
Tolong bantu saya restore FULL database Santriva dari folder backup Mega.nz di:
D:\restore-santriva\2026-12

Aturan wajib:
1. Gunakan skrip resmi scripts/restore-from-mega.mjs yang sudah ada di proyek ini.
2. Jalankan --dry-run dulu untuk memverifikasi seluruh file .json.gz, mencocokkan SHA-256 dengan manifest, dan laporkan jumlah baris per tabel ke saya.
3. Jangan jalankan restore live sebelum saya konfirmasi dan memberikan SUPABASE_SECRET_KEY & BAYAR_SECRET_KEY (atau jalankan di terminal dengan env variable sementara tanpa menyimpan key ke file mana pun).
4. Setelah restore selesai, tampilkan tabel perbandingan jumlah baris manifest vs hasil restore, dan berikan SQL query verifikasi untuk saya cek di Supabase.
```

### Prompt 1B — Restore Cepat Khusus Pembayaran / Keuangan (Mingguan)
```text
Tolong bantu saya restore KHUSUS data pembayaran & keuangan dari folder backup mingguan Mega.nz di:
D:\restore-santriva\2026-12-21

Gunakan scripts/restore-from-mega.mjs dengan parameter --scope finance.
Jalankan --dry-run dulu untuk mengecek kecocokan checksum SHA-256 & jumlah baris (santri, tagihan_rutin, bills, payments, bendahara, user_roles, santri_tagihan). Tunggu konfirmasi saya sebelum eksekusi live.
```

### Prompt 1C — Restore 1 atau Beberapa Tabel Tertentu Saja (Misal Data Terhapus Tidak Sengaja)
```text
Ada data yang tidak sengaja terhapus di tabel: [GANTI NAMA TABEL, misal: log_pelanggaran atau bayar_bills,bayar_payments].
Tolong restore HANYA tabel tersebut dari folder backup Mega.nz di:
D:\restore-santriva\2026-12

Gunakan scripts/restore-from-mega.mjs dengan parameter --only [NAMA_TABEL].
Jalankan --dry-run lebih dulu agar saya yakin tabel lain tidak tersentuh.
```

---

## 4. JALAN PINTAS #2 (Paling Cepat di Terminal) — 1 Perintah Skrip Otomatis

Santriva sudah menyediakan skrip siap pakai di `scripts/restore-from-mega.mjs` yang:
- **Langsung membaca `.json.gz`** (tidak perlu ekstrak manual).
- **Otomatis cek checksum SHA-256** terhadap `manifest_*.json.gz`.
- **Otomatis mengikuti urutan Foreign Key** (master → transaksi).
- **Upsert per 500 baris** (aman dari timeout dan tidak menduplikasi data yang sudah ada).

Buka **PowerShell** di folder `d:\Project\santriva`, lalu jalankan:

### A. Tahap Uji Coba Aman (`--dry-run` — Tidak Mengubah Database)
```powershell
node scripts/restore-from-mega.mjs --dir "D:\restore-santriva\2026-12" --dry-run
```
Pastikan semua tabel menampilkan `SHA256 OK` dan jumlah baris sesuai harapan.

### B. Eksekusi Restore Full Keseluruhan Database
```powershell
$env:SUPABASE_SECRET_KEY = "sb_secret_TEMPEL_KEY_SANTRIVA_UTAMA"
$env:BAYAR_SECRET_KEY    = "sb_secret_TEMPEL_KEY_SANTRI_BAYAR"

node scripts/restore-from-mega.mjs --dir "D:\restore-santriva\2026-12" --scope full
```

### C. Eksekusi Restore Khusus Pembayaran / Keuangan (Dari Folder Mingguan)
```powershell
$env:SUPABASE_SECRET_KEY = "sb_secret_TEMPEL_KEY_SANTRIVA_UTAMA"
$env:BAYAR_SECRET_KEY    = "sb_secret_TEMPEL_KEY_SANTRI_BAYAR"

node scripts/restore-from-mega.mjs --dir "D:\restore-santriva\2026-12-21" --scope finance
```

### D. Eksekusi Restore 1 atau 2 Tabel Saja (Surgical Restore)
```powershell
$env:SUPABASE_SECRET_KEY = "sb_secret_TEMPEL_KEY_SANTRIVA_UTAMA"
$env:BAYAR_SECRET_KEY    = "sb_secret_TEMPEL_KEY_SANTRI_BAYAR"

# Contoh: hanya restore tagihan & pembayaran Santri-Bayar
node scripts/restore-from-mega.mjs --dir "D:\restore-santriva\2026-12-21" --only bayar_bills,bayar_payments

# Contoh: hanya restore Buku Induk Santri
node scripts/restore-from-mega.mjs --dir "D:\restore-santriva\2026-12" --only santri
```

*(Setelah selesai, tutup jendela PowerShell agar variable rahasia `$env:SUPABASE_SECRET_KEY` otomatis hilang dari memori).*

---

## 5. JALAN PINTAS #3 — Kumpulan Query SQL Siap Pakai (Supabase SQL Editor)

Buka **Supabase Dashboard → SQL Editor → New Query**, lalu copy-paste query sesuai kebutuhan:

### Query A — Audit Cepat Jumlah Baris Seluruh Tabel (Supabase Santriva Utama)
Jalankan sebelum & sesudah restore, lalu cocokkan angkanya dengan `manifest_full_YYYY-MM.json`:
```sql
SELECT 'santri' AS tabel, count(*) AS jumlah_baris FROM public.santri
UNION ALL SELECT 'pengguna', count(*) FROM public.pengguna
UNION ALL SELECT 'master_role', count(*) FROM public.master_role
UNION ALL SELECT 'manage_users', count(*) FROM public.manage_users
UNION ALL SELECT 'pengajuan_santri', count(*) FROM public.pengajuan_santri
UNION ALL SELECT 'pengaduan_wali', count(*) FROM public.pengaduan_wali
UNION ALL SELECT 'academic_settings', count(*) FROM public.academic_settings
UNION ALL SELECT 'app_settings', count(*) FROM public.app_settings
UNION ALL SELECT 'master_guru', count(*) FROM public.master_guru
UNION ALL SELECT 'master_guru_mapel', count(*) FROM public.master_guru_mapel
UNION ALL SELECT 'jadwal_pelajaran', count(*) FROM public.jadwal_pelajaran
UNION ALL SELECT 'absensi_guru', count(*) FROM public.absensi_guru
UNION ALL SELECT 'izin_guru', count(*) FROM public.izin_guru
UNION ALL SELECT 'kbm_agenda_hari', count(*) FROM public.kbm_agenda_hari
UNION ALL SELECT 'kbm_santri_split', count(*) FROM public.kbm_santri_split
UNION ALL SELECT 'kbm_absensi', count(*) FROM public.kbm_absensi
UNION ALL SELECT 'nilai_pelajaran', count(*) FROM public.nilai_pelajaran
UNION ALL SELECT 'raport_semester', count(*) FROM public.raport_semester
UNION ALL SELECT 'master_jenis', count(*) FROM public.master_jenis
UNION ALL SELECT 'log_pelanggaran', count(*) FROM public.log_pelanggaran
UNION ALL SELECT 'santri_catatan', count(*) FROM public.santri_catatan
UNION ALL SELECT 'santri_prestasi', count(*) FROM public.santri_prestasi
UNION ALL SELECT 'perizinan_pulang', count(*) FROM public.perizinan_pulang
UNION ALL SELECT 'santri_tagihan', count(*) FROM public.santri_tagihan
ORDER BY tabel;
```

### Query B — Audit Cepat Jumlah Baris & Total Nominal Keuangan (Supabase Santri-Bayar)
Jalankan di proyek **Santri-Bayar**, cocokkan dengan `manifest_keuangan_YYYY-MM-DD.json`:
```sql
SELECT 'santri' AS tabel, count(*) AS jumlah_baris, NULL::numeric AS total_nominal FROM public.santri
UNION ALL SELECT 'tagihan_rutin', count(*), NULL FROM public.tagihan_rutin
UNION ALL SELECT 'bills', count(*), COALESCE(SUM(amount), 0) FROM public.bills
UNION ALL SELECT 'payments', count(*), COALESCE(SUM(amount), 0) FROM public.payments
UNION ALL SELECT 'bendahara', count(*), NULL FROM public.bendahara
UNION ALL SELECT 'user_roles', count(*), NULL FROM public.user_roles;
```

### Query C — Jalan Pintas Import 1 Tabel JSON Langsung di SQL Editor (Tanpa Node.js)
Cocok untuk memulihkan tabel berukuran kecil–menengah (misal `master_jenis`, `academic_settings`, `santri_tagihan`, atau beberapa baris yang terhapus). Ekstrak file `.json.gz` dengan 7-Zip, copy isi JSON array `[...]`, lalu jalankan:
```sql
-- Contoh untuk tabel master_jenis (ganti nama tabel & isi JSON sesuai kebutuhan)
WITH payload AS (
  SELECT $$
  [
    {"id": 1, "nama_pelanggaran": "Contoh", "poin": 5}
  ]
  $$::jsonb AS data
)
INSERT INTO public.master_jenis
SELECT *
FROM jsonb_populate_recordset(NULL::public.master_jenis, (SELECT data FROM payload))
ON CONFLICT (id) DO NOTHING;
```
*(Ganti `DO NOTHING` menjadi `DO UPDATE SET ...` jika ingin menimpa data yang sudah ada dengan versi backup).*

### Query D — Reset Otomatis Semua Sequence / Auto-Increment Pasca-Restore (WAJIB untuk ID Angka)
Jika ada tabel yang memakai `SERIAL` / `BIGSERIAL` (ID angka otomatis), jalankan query ini **sekali saja setelah restore selesai** agar saat aplikasi menambah data baru nanti **tidak muncul error `duplicate key value violates unique constraint`**:
```sql
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT
      n.nspname AS schema_name,
      c.relname AS table_name,
      a.attname AS col_name,
      pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) AS seq_name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND a.attnum > 0
      AND NOT a.attisdropped
      AND pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) IS NOT NULL
  LOOP
    EXECUTE format(
      'SELECT setval(%L, COALESCE((SELECT MAX(%I) FROM %I.%I), 1), true)',
      r.seq_name, r.col_name, r.schema_name, r.table_name
    );
  END LOOP;
END $$;
```

### Query E — Cek Integritas Relasi (Orphan Check) Pasca-Restore Keuangan
Jalankan di **Santri-Bayar** untuk memastikan tidak ada pembayaran/tagihan yang kehilangan data santrinya:
```sql
-- Harus bernilai 0 jika semua relasi sehat
SELECT
  (SELECT count(*) FROM public.bills b LEFT JOIN public.santri s ON s.id = b.santri_id WHERE s.id IS NULL) AS bills_tanpa_santri,
  (SELECT count(*) FROM public.payments p LEFT JOIN public.santri s ON s.id = p.santri_id WHERE s.id IS NULL) AS payments_tanpa_santri;
```

---

## 6. Cara Membuka & Mencetak Arsip Laporan PDF (`.html.gz`)

File laporan di `01_PDF_Laporan/` dan `01_Laporan_Keuangan/` disimpan sebagai `.html.gz` agar ukuran file 10× lebih kecil namun tetap tajam seperti dokumen asli:
1. Unduh file `.html.gz` dari Mega.nz.
2. Klik kanan → **7-Zip → Extract Here** (menjadi file `.html`).
3. Klik dua kali file `.html` (otomatis terbuka di Chrome / Edge).
4. Tekan **`Ctrl + P`** → pilih **Save as PDF** (ukuran A4 Portrait sudah diatur otomatis).

---

## 7. Panduan Cepat Mengatasi Error Saat Restore

| Gejala / Pesan Error | Penyebab | Solusi Cepat |
| :--- | :--- | :--- |
| `violates foreign key constraint` | Tabel anak dimasukkan sebelum tabel induknya | Gunakan `scripts/restore-from-mega.mjs` yang sudah mengurutkan master → transaksi secara otomatis |
| `new row violates row-level security policy` | Memakai `Publishable key` (`sb_publishable_...`) bukan `Secret key` | Ganti key dengan **`sb_secret_...`** (bagian **Secret keys** di Supabase Dashboard) |
| `duplicate key value violates unique constraint` saat input data BARU pasca-restore | Sequence auto-increment belum di-reset ke `MAX(id)` | Jalankan **Query D** di Supabase SQL Editor |
| `SHA-256 tidak cocok dengan manifest` | File terpotong / korup saat diunduh dari Mega.nz | Unduh ulang file tersebut dari Mega.nz, lalu jalankan `--dry-run` lagi |
| `statement timeout` pada tabel besar (`kbm_absensi`) | Batch terlalu besar | Turunkan ukuran batch: tambahkan `--batch 200` pada perintah `restore-from-mega.mjs` |
