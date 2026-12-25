# Peta Situs (Sitemap) Aplikasi Santriva
**Sistem Manajemen Pondok & Madrasah Daruttauhid Al-'Alawiyyah Jepara**

Dokumen ini memetakan seluruh halaman, menu, hak akses, alur kerja utama, dan keterhubungan data pada aplikasi **Santriva** berdasarkan kode aktual aplikasi. Disusun dengan bahasa yang sederhana agar mudah dipahami oleh pengurus pondok, guru, bendahara, wali kelas, maupun tim pengembang.

---

## Legenda Status & Keterhubungan

| Simbol | Arti | Penjelasan |
| :---: | :--- | :--- |
| 🟢 | **Aktif Penuh** | Halaman dan fitur utama berjalan baik dan siap digunakan sehari-hari. |
| 🟡 | **Perlu Perhatian** | Fitur berjalan, namun ada beberapa catatan penyempurnaan (sinkronisasi lintas perangkat / validasi database) yang direkomendasikan pada pembaruan berikutnya. |
| 🔴 | **Terkendala Akses Tamu** | Fitur cetak/pratinjau berjalan bagi pengurus yang login, tetapi tautan publik untuk wali santri tanpa login saat ini tertahan aturan privasi database (RLS). |
| 🔗 | **Terhubung Proyek / Layanan Eksternal** | Terkoneksi langsung ke database/layanan luar: **Supabase Utama** (Santriva), **Supabase Pembayaran** (`santri-bayar`), **Firebase Firestore** (`catatan-kepulangan`), **WhatsApp Fonnte**, **Google Gemini AI**, **API Wilayah Indonesia**, atau **Mega.nz Cloud Backup**. |

---

## 1. Diagram Visual Peta Situs (Alur Navigasi)

### A. Peta Umum: Akses Publik, Gerbang Masuk, & Area Pengurus

```mermaid
flowchart TD
    ROOT["Aplikasi Santriva"] --> PUB["Area Publik Tanpa Login"]
    ROOT --> AUTH["Gerbang Masuk & Verifikasi Akun"]

    PUB --> P1["Formulir Pendaftaran & Koreksi Data (/pendaftaran) 🟢"]
    PUB --> P2["Portal Wali & Santri (/s/:kode) 🟡 🔗"]
    PUB --> P3["Tautan Tagihan Cepat (/tagihan/:kode_unik -> Portal Keuangan) 🟢"]
    PUB --> P4["Cetak PDF Raport QR (/raport/pdf/:raportId) 🔴"]

    AUTH --> L1["Halaman Login: Username-Password & Google 🟢"]
    L1 --> V1["Pengguna Baru: Lengkapi Profil & Usulan Role"]
    V1 --> V2["Status Menunggu Verifikasi Admin"]
    V1 --> V3["Status Ditolak"]
    L1 --> APP["Area Utama Pengurus & Guru (Akun Aktif)"]

    APP --> G1["Utama: Dashboard Santriva (/) 🟢"]
    APP --> G2["Kesantrian & Keuangan"]
    APP --> G3["Akademik & Raport"]
    APP --> G4["Administrasi & Sistem"]

    G2 --> M1["Buku Induk Santri (/santri) 🟡 🔗"]
    G2 --> M2["Pembayaran & Keuangan (/pembayaran) 🟡 🔗"]
    G2 --> M3["Perizinan Pulang (/perizinan) 🟡 🔗"]
    G2 --> M4["Absensi & Takziran (/takziran) 🟡 🔗"]

    G3 --> A1["Absensi KBM Kelas (/absensi) 🟡 🔗"]
    G3 --> A2["Jadwal Pelajaran (/jadwal) 🟡 🔗"]
    G3 --> A3["Presensi Mengajar Guru (/presensi-guru) 🟡"]
    G3 --> A4["Guru Mapel & Input Nilai (/guru-mapel) 🟡"]
    G3 --> A5["Wali Kelas & Raport (/wali-kelas) 🟡 🔗"]

    G4 --> S1["Review Pengajuan & Pengaduan (/review) 🟡"]
    G4 --> S2["Tagging Massal Santri (/tagging-massal) 🟡 🔗"]
    G4 --> S3["Pengaturan Sistem (/pengaturan) 🟡 🔗"]
```

### B. Ringkasan Hak Akses Menu Berdasarkan Role

```mermaid
flowchart LR
    R_SA["Super Admin"] --> ALL["Semua 13 Menu + Simulasi User + Tagging Massal + Backup Cloud"]
    R_GURU["Guru / Guru Mapel"] --> M_GURU["Dashboard, Buku Induk, Absensi KBM, Jadwal, Presensi Guru, Guru Mapel & Nilai, Wali Kelas"]
    R_WK["Wali Kelas"] --> M_WK["Dashboard, Buku Induk, Perizinan, Takziran, Absensi KBM, Jadwal, Presensi Guru, Guru Mapel, Wali Kelas & Raport"]
    R_BEND["Bendahara"] --> M_BEND["Dashboard, Buku Induk, Pembayaran & Keuangan, Perizinan, Modul Akademik dasar"]
    R_TAZ["Pentakzir / Petugas Absen"] --> M_TAZ["Dashboard, Buku Induk, Perizinan Pulang, Absensi & Takziran, Absensi KBM, Jadwal, Presensi Guru"]
    R_BK["Guru BK"] --> M_BK["Dashboard, Buku Induk, Perizinan, Takziran, Absensi KBM, Jadwal, Presensi Guru, Wali Kelas, Review Pengajuan"]
    R_WALI["Wali Santri / Umum"] --> M_WALI["Pendaftaran Publik (/pendaftaran) & Portal Santri (/s/:kode)"]
```

---

## 2. Struktur Pohon & Daftar Fitur Lengkap per Area

### A. Halaman Publik & Akses Wali Santri (Tanpa Login)

| Halaman / Menu | Alamat (URL) | Akses | Fungsi Utama | Sub-Tab / Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Pendaftaran & Update Data** | `/pendaftaran` | Publik / Wali Santri | Formulir mandiri bagi calon santri baru atau wali santri yang ingin memperbarui biodata. | 2 Tab: **Pendaftar Baru** & **Edit Data Santri** (verifikasi NIS/Tgl Lahir `DD/MM/YYYY`), pilihan alamat wilayah otomatis (API Wilayah), kirim ke antrean Review Admin. | 🟢 🔗 |
| **Portal Wali & Santri** | `/s/:kode` | Wali Santri (tautan unik) | Halaman pribadi untuk memantau seluruh perkembangan santri dari HP tanpa perlu login. | 6 Tab: **Data Santri** (ajukan koreksi data), **Pembayaran** (tagihan & tombol WA Bendahara), **Kedisiplinan** (kalender absensi pondok + KBM Jam 1–7, export Excel/PDF), **Perizinan** (riwayat pulang & ketepatan waktu), **Prestasi & Catatan** (catatan publik), **Pengaduan** (lapor rahasia ke Wali Kelas/Pengurus). | 🟡 🔗 |
| **Tautan Tagihan Cepat** | `/tagihan/:kode_unik` | Wali Santri | Pengalihan otomatis langsung ke tab **Pembayaran** di Portal Santri. | Redirect otomatis ke `/s/:kode_unik?tab=keuangan`. | 🟢 |
| **Pratinjau / Cetak PDF Raport QR** | `/raport/pdf/:raportId` | Pengurus (Tamu terkendala RLS) | Menampilkan dokumen raport resmi versi cetak dari pemindaian QR Code pada lembar raport. | Render raport bilingual Arab–Indonesia siap cetak A4/F4. *(Butuh RPC publik khusus agar bisa dibuka wali tanpa login.)* | 🔴 |

---

### B. Gerbang Masuk, Akun & Navigasi Bersama

| Fitur | Alamat / Posisi | Akses | Fungsi Utama | Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Halaman Login** | Semua route privat saat belum login | Umum / Calon Staf | Gerbang masuk aplikasi menggunakan akun pengurus/guru. | 2 Metode: **Username & Password** (Username 5 angka / Email) dan **Akun Google (OAuth)**. | 🟢 |
| **Pendaftaran & Verifikasi Akun** | Otomatis pasca-login pertama | Akun Google Baru | Mengajukan peran (role) baru sebelum disetujui Super Admin. | Form **Lengkapi Profil Pengguna**, layar **Menunggu Verifikasi**, dan layar **Akses Ditolak**. | 🟢 |
| **Edit Profil Pengguna** | Ikon Profil di pojok kanan atas | Semua Akun Aktif | Memperbarui identitas pribadi, nomor WhatsApp, password, dan tautan akun Google. | Ubah nama, username, alamat, tanggal lahir, No. HP, ganti password, hubungkan email Google. | 🟡 |
| **Mode Simulasi Pengguna** | Ikon Mata di topbar atas | Khusus Super Admin | Menguji tampilan dan batasan menu persis seperti yang dilihat pengguna lain. | Pilih pengguna target, tampil banner ungu penanda simulasi, ganti/keluar simulasi kapan saja. | 🟢 |

---

### C. Dashboard & Master Data

| Halaman / Menu | Alamat (URL) | Siapa yang Bisa Akses | Fungsi Utama | Sub-Tab, Modal & Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Dashboard Utama** | `/` | Semua Akun Aktif | Ringkasan kondisi pondok dan madrasah hari ini dalam satu layar. | Cari santri cepat, pintasan Absensi & Takziran, 4 kartu ringkasan (Santri Aktif, Kelas/Label, Kehadiran KBM, Kehadiran Guru), grafik tren kehadiran 14 hari, komposisi status & kehadiran per kelas, matriks jadwal hari ini, modal Kelola Label. | 🟢 |
| **Buku Induk Santri** | `/santri` *(alias `/buku-induk`)* | Pemilik izin `akses_induk` (edit butuh `edit_induk`) | Pusat penyimpanan seluruh biodata santri lengkap (27 kolom) yang tersinkron ke modul lain. | Cari & filter kolom/status, Tambah/Detail/Edit Santri (termasuk **Nama Arab** & **Catatan Internal/Publik**), Ubah/Hapus Massal, Import Excel/CSV + Wizard Konflik, Ekspor Excel (`.xls`/`.xlsx`), **Gabung Data**, **Review Duplikat & Standarisasi Nama**, **Kelola Label**, Kirim WhatsApp, Salin Link Portal, **Arsip Riwayat Raport**. | 🟡 🔗 |
| **Review Pengajuan & Pengaduan** | `/review` | Pemilik izin `validasi_pengajuan` (Super Admin, Guru, Guru BK) | Memeriksa dan menyetujui pendaftaran santri baru, koreksi data dari wali, serta pengaduan wali. | 2 Sub-tab: **Pengajuan Data** (edit koreksi sebelum Setujui/Tolak) dan **Pengaduan Wali** (pantau, tindak lanjuti, ubah status laporan). | 🟡 |
| **Tagging Massal Santri** | `/tagging-massal` | Khusus Super Admin | Memasang, mencopot, atau mengganti label/kelas banyak santri sekaligus dari daftar nama. | 2 Mode: **Pencarian Massal** (tempel banyak nama dengan pencocokan salah ketik/fonetik) & **Jelajah Semua Santri**; 3 Mode Aksi (**Tambah**, **Copot**, **Ganti Total**); Edit tag perorangan; buat label baru; tombol **Urungkan (Undo)** 1 langkah terakhir. | 🟡 🔗 |

---

### D. Kesantrian & Perizinan

| Halaman / Menu | Alamat (URL) | Siapa yang Bisa Akses | Fungsi Utama | Sub-Tab, Modal & Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Perizinan Pulang Santri** | `/perizinan` | Pemilik izin `akses_induk` atau `akses_takziran` | Mencatat izin pulang santri, memantau keterlambatan, dan mengonfirmasi kepulangan ke pondok secara realtime. | 4 Bagian (**Semua, Putra, Putri Lor, Putri Kidul**); 4 Sub-tab: **Beranda** (kartu santri + tombol hijau **"Konfirmasi Sudah Kembali"** satuan & bar konfirmasi massal), **Lini Masa** (riwayat kronologis + muat 7 hari lalu), **Catat Izin**, **Catat Masal**; Modal **Riwayat Santri**; Ekspor JSON. Tersinkron realtime dengan **Firebase `catatan-kepulangan`** & **Supabase**. | 🟡 🔗 |
| **Absensi & Takziran** | `/takziran` | Pemilik izin `akses_takziran` (input butuh `input_takziran`) | Mencatat ketidakhadiran kegiatan pondok, mengelola penyelesaian takziran, prestasi, serta analitik kedisiplinan. | 3 Bagian (**Putra, Putri Lor, Putri Kidul**); 5 Sub-tab: **Input Massal**, **Takziran** (selesaikan satuan/massal), **Riwayat & Kalender** (kalender bulanan, catatan, prestasi, export Excel/PDF), **Grafik & Analitik** (Top 10 & tren periode), **Master Kegiatan**; Modal **Asisten AI WA**, Sinkronisasi Legacy, & Review Duplikat. | 🟡 🔗 |

---

### E. Keuangan & Pembayaran

| Halaman / Menu | Alamat (URL) | Siapa yang Bisa Akses | Fungsi Utama | Sub-Tab, Modal & Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Pembayaran & Keuangan** | `/pembayaran` | Pemilik izin `akses_keuangan` (Super Admin, Bendahara, Guru) | Mengelola tagihan syahriah/pondok, cicilan, tagihan rutin bulanan, pengingat WhatsApp, dan laporan pemasukan. | 3 Sub-tab: **Data Tagihan** (ringkasan tunggakan, Tambah Tagihan, **Jadwal Tagihan Rutin**, Tandai Lunas/Cicil, Hapus Massal, **Blast WA Otomatis** via Fonnte & salin pesan), **Laporan** (rekap pemasukan per tanggal & label, Ekspor Excel), **Data & Tautan** (sinkron Buku Induk, Kelola Label, QR & Salin Link Portal Massal). Terhubung ke database **`santri-bayar`**. | 🟡 🔗 |

---

### F. Akademik, KBM & Raport

| Halaman / Menu | Alamat (URL) | Siapa yang Bisa Akses | Fungsi Utama | Sub-Tab, Modal & Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Absensi KBM Kelas** | `/absensi` | Super Admin, Guru, Guru Mapel, Wali Kelas, Guru BK, atau pemilik izin `akses_induk` / `akses_takziran` / `akses_kbm` / `akses_jadwal` | Pencatatan presensi belajar di kelas untuk 7 jam pelajaran (Sabtu–Kamis) lengkap dengan status H/T/S/I/A. | 4 Sub-tab: **Presensi Harian** (setel 1 hari/per jam, **Scan Foto OCR AI**, info penginput, cetak PDF harian, simpan per-jam atau 1 hari penuh), **Rekap Bulanan** (grafik tren, klik rincian H/T/S/I/A, cetak PDF & export Excel), **Jadwal Lintas Jam** (kelas berbeda Jam 1–4 vs 5–7), **Agenda & Libur** (atur hari libur/jam khusus). | 🟡 🔗 |
| **Jadwal Pelajaran & KBM** | `/jadwal` | Pemilik izin `akses_induk` / `akses_takziran` / `akses_kbm` / `akses_jadwal` | Mengatur jadwal pelajaran madrasah, daftar guru & beban mengajar, serta sinkronisasi mata pelajaran ke raport. | 3 Sub-tab: **Matriks Jadwal**, **Master Guru & Beban**, **Sinkronisasi Raport**; 9 Modal: Detail Slot, Builder (Tambah/Duplikasi/Tukar), Import Excel/OCR Foto Jadwal, **AI Schedule Planner**, Sinkronisasi Akun Guru, Riwayat Versi & Restore, Cetak PDF A4 & **Jurnal Kelas F4**. | 🟡 🔗 |
| **Presensi Mengajar Guru** | `/presensi-guru` | Pemilik izin `akses_induk` / `akses_takziran` / `akses_kbm` / `akses_jadwal` | Memantau kehadiran guru sesuai jadwal harian serta daftar permohonan izin mengajar. | Pilih tanggal, tandai kehadiran guru (Hadir/Izin/Sakit/Tanpa Keterangan) per hari maupun per jam, lihat & tindak lanjuti daftar permohonan izin guru, edit profil guru. | 🟡 |
| **Guru Mapel & Input Nilai** | `/guru-mapel` *(alias `/nilai` -> tab Nilai)* | Pemilik izin `akses_induk` / `akses_kbm` / `akses_jadwal` | Ruang kerja guru mata pelajaran untuk mengajukan izin mengajar dan menginput nilai santri. | 2 Sub-tab: **Pengajuan Izin Mengajar** (form izin + pratinjau surat/cetak/WA) dan **Input Nilai** (UH1–UH3, UAS, tarik kehadiran KBM, atur Bobot & KKM, download/upload template Excel, **Bersihkan & Kembalikan Nilai**, simpan ke raport). | 🟡 |
| **Wali Kelas & Raport** | `/wali-kelas` *(alias `/raport`)* | Super Admin, Wali Kelas, Guru, Guru BK, atau pemilik izin `akses_induk` / `akses_kbm` / `akses_jadwal` / `akses_raport` | Pusat pengelolaan raport semester, pemeringkatan, catatan wali kelas, dan radar perhatian santri. | 5 Sub-tab: **Raport Semester** (Input/Import Raport Manual + **Scan OCR Foto Raport** + **Import Excel Massal**, **Edit Peringkat Manual**, Verifikasi Nama Arab, **Bersihkan Nilai & Pemulihan Cadangan**, Review AI, Cetak PDF Satuan/Massal, Pengaturan Akademik), **Radar Perhatian Khusus**, **Nilai Guru Mapel**, **Kondisi Seluruh Santri** (detail 360° & WA pengingat), **Catatan Wali Kelas**. | 🟡 🔗 |

---

### G. Pengaturan Sistem & Layanan Server Otomatis

| Halaman / Endpoint | Alamat | Akses | Fungsi Utama | Sub-Tab / Jadwal & Aksi Penting | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **Pengaturan Sistem** | `/pengaturan` | Pemilik izin `kelola_pengguna` (Super Admin) | Mengelola pengguna, peran/hak akses, parameter tahun ajaran/raport, API AI, dan cadangan data cloud. | 4 Tab: **Pengguna** (CRUD user, multi-role, **tautkan ke Guru Jadwal**, label binaan per role, aktivasi/cabut/hapus akun, **Kredensial Login Awal**, **Sinkronisasi Guru & Legacy**, 40 Aktivitas, WA User, Simulasi), **Hak Akses / Role**, **Akademik & Raport**, **AI & Backup Cloud** (Gemini Keys + Backup Lokal & Mega.nz). *Tidak ada opsi destruktif "Reset Master Data".* | 🟡 🔗 |
| **API Provision User** | `POST /api/admin-provision-user` | Admin (`kelola_pengguna`) | Membuat/memperbarui akun autentikasi dan username login awal secara massal. | Dipanggil otomatis dari modal **Kredensial Login Awal**. | 🟡 |
| **API Kirim WhatsApp** | `POST /api/send-wa` | Super Admin / Bendahara (`akses_keuangan`) | Perantara aman pengiriman pesan WA tagihan melalui Fonnte agar token tetap rahasia di server. | Dipanggil dari tombol Kirim WA & WA Blast di modul **Pembayaran**. | 🟡 🔗 |
| **API Backup Manual Mega.nz** | `GET/POST /api/manual-mega-backup` | Admin (`kelola_pengguna`) | Mengecek kesiapan server dan menjalankan cadangan data penuh/keuangan ke Mega.nz kapan saja. | Dipanggil dari tab **AI & Backup Cloud** di Pengaturan Sistem. | 🟢 🔗 |
| **Jadwal Otomatis Server (Vercel)** | 3 fungsi terjadwal (`Asia/Jakarta`) | Sistem Otomatis | Menjaga database tetap aktif dan mencadangkan data rutin ke Mega.nz tanpa campur tangan manual. | **Keep Alive Supabase** (tiap 3 hari pukul 07:00 WIB), **Backup Keuangan Mingguan** (tiap Ahad 02:00 WIB), **Backup Penuh Bulanan** (tiap tanggal 1 pukul 02:00 WIB). | 🟢 🔗 |

---

## 3. Alur Kerja Penting (Quick Flow)

### Alur 1: Pendaftaran Santri Baru & Pembaruan Data oleh Wali
1. Calon wali/orang tua membuka halaman publik **`/pendaftaran`** dari HP.
2. Untuk santri baru, wali mengisi formulir biodata & alamat lalu klik kirim. Untuk santri lama (tab **Edit Data**), wali mencari nama lalu memverifikasi identitas menggunakan NIS atau Tanggal Lahir (`DD/MM/YYYY`).
3. Data masuk ke antrean **`/review`** (badge lonceng merah/kuning langsung muncul di topbar & Buku Induk).
4. Admin/Guru membuka **`/review`**, memeriksa atau menyempurnakan isian, lalu klik **Setujui** (atau **Tolak** dengan alasan).
5. Data santri resmi masuk ke **Buku Induk Santri (`/santri`)** dengan kode unik Portal Santri (`/s/:kode`) yang siap dibagikan ke wali.

### Alur 2: Perizinan Pulang Santri sampai Konfirmasi Sudah Kembali
1. Pengurus/keamanan membuka **`/perizinan`**, memilih bagian (**Putra / Putri Lor / Putri Kidul**), lalu mencatat izin pulang melalui tab **Catat Izin** (satuan) atau **Catat Masal**.
2. Data langsung tersimpan ke **Firebase `catatan-kepulangan`** dan **Supabase**, sehingga santri langsung muncul di tab **Beranda** beserta status *Belum Kembali* atau *Telat X Hari*.
3. Saat santri kembali ke pondok:
   - **Satuan:** klik tombol hijau **"Konfirmasi Sudah Kembali"** pada kartu nama santri di **Beranda** (tanggal kembali otomatis terisi hari ini), lalu klik **Simpan**.
   - **Massal:** centang beberapa kartu nama santri di **Beranda**, pilih tanggal kembali di bilah bawah, lalu klik konfirmasi massal.
4. Status santri berubah menjadi *Tepat Waktu* atau *Kembali (Telat X Hari)*, tercatat di **Lini Masa**, dan langsung terlihat oleh orang tua pada tab **Perizinan** di Portal Santri (`/s/:kode`).

### Alur 3: Pembuatan Tagihan, Pengingat WhatsApp, & Pencatatan Pembayaran
1. Bendahara membuka **`/pembayaran`** > tab **Data Tagihan**.
2. Bendahara membuat tagihan baru (satuan/per kelas) atau mengatur **Jadwal Tagihan Rutin** bulanan.
3. Untuk penagihan, bendahara klik **Kirim WA Langsung**, **Blast WA Masal** (via Fonnte), atau **Salin Pesan WA** yang sudah memuat link langsung ke Portal Santri.
4. Saat wali melunasi atau mencicil, bendahara klik **Tandai Lunas** atau **Bayar Sebagian (Cicil)**.
5. Pemasukan otomatis terekam di tab **Laporan** (siap ekspor Excel) dan status lunas langsung terlihat oleh wali di `/s/:kode` atau `/tagihan/:kode_unik`.

### Alur 4: Jadwal Pelajaran → Presensi → Input Nilai → Cetak Raport
1. Admin/Kurikulum menyusun jadwal pelajaran di **`/jadwal`** (manual, import Excel/OCR, atau AI Planner) dan menautkan guru ke akun pengguna di **`/pengaturan`** atau modal Sinkronisasi Guru.
2. Setiap hari KBM (Sabtu–Kamis), guru/petugas menginput kehadiran santri 7 jam pelajaran di **`/absensi`** (manual atau Scan OCR) serta presensi mengajar guru di **`/presensi-guru`**.
3. Menjelang akhir semester, guru mata pelajaran masuk ke **`/guru-mapel` > Tab Input Nilai** untuk mengisi UH, UAS, dan menarik rekap kehadiran KBM (bisa via form atau upload Excel).
4. Wali kelas membuka **`/wali-kelas` > Tab Raport Semester** untuk memeriksa nilai, menambah nilai raport lampau/OCR/Excel bila perlu, menyesuaikan **peringkat manual**, memverifikasi **Nama Arab**, lalu mencetak **PDF Raport** satuan atau satu kelas sekaligus.

### Alur 5: Penambahan Pengurus/Guru Baru & Uji Hak Akses
1. Staf baru masuk lewat halaman **Login** (Akun Google) lalu mengisi **Usulan Role**, atau dibuatkan kredensial awal 5 angka oleh Super Admin di **`/pengaturan` > Kredensial Login Awal**.
2. Super Admin membuka **`/pengaturan` > Tab Pengguna**, menyetujui akun, memilih satu atau beberapa role (multi-role), menetapkan kelas/label binaan, dan menautkannya ke nama guru di jadwal bila ia mengajar.
3. Super Admin dapat mengklik ikon **Simulasi Pengguna (Mata)** untuk memastikan tampilan menu dan hak akses staf tersebut sudah sesuai sebelum akun digunakan.
