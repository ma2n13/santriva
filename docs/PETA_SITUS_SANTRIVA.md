# Peta Situs & Arsitektur Fitur Santriva

Dokumen ini merupakan **Peta Situs (Sitemap)** lengkap aplikasi **Santriva** (Sistem Informasi Manajemen Pondok Pesantren & Madrasah Terpadu Daruttauhid Al-'Alawiyyah Jepara) sebagai acuan pengembangan lanjutan.

---

## 1. Halaman Publik (Tanpa Login)

| Rute URL | Halaman / Komponen | Fitur Utama |
| :--- | :--- | :--- |
| `/pendaftaran` | `PublicPendaftaran.tsx` | Formulir pendaftaran santri baru & pengajuan pembaruan data mandiri oleh wali santri (format tanggal Indonesia `DD/MM/YYYY`), masuk ke antrean validasi Admin. |
| `/s/:kode` | `PortalSantri.tsx` | **Portal Wali Santri Terpadu** (dibuka via URL/QR di Buku Induk & Raport):<br>• Tab **Data Santri** (profil + pengajuan koreksi data)<br>• Tab **Pembayaran** (cek tagihan & tunggakan dari `santri-bayar` + kontak bendahara)<br>• Tab **Kedisiplinan** (kalender kehadiran & riwayat takziran)<br>• Tab **Perizinan** (riwayat pulang santri dari Firebase)<br>• Tab **Prestasi & Catatan** (prestasi & catatan pembina publik)<br>• Tab **Pengaduan** (`WaliPengaduanTab.tsx` — kirim pengaduan ke Kepala Madrasah / Ketua Yayasan / Wali Kelas + pantau status tanggapan) |
| `/tagihan/:kode_unik` | `TagihanRedirect` → `/s/:kode_unik?tab=keuangan` | Pengalihan kompatibilitas tautan tagihan lama langsung ke tab Pembayaran Portal Wali. |
| `/raport/pdf/:raportId` | `PublicRaportPdfPage.tsx` | Halaman verifikasi & cetak PDF salinan digital raport semester dari QR Code pada lembar raport cetak. |

---

## 2. Autentikasi & Profil Pengguna

| Fitur | Komponen / API | Keterangan |
| :--- | :--- | :--- |
| **Login 2 Metode** | `LoginPage.tsx` | 1. **Username (5 angka) & Password** (default awal `12345`, resolusi via RPC `resolve_login_identifier`)<br>2. **Akun Google** (OAuth Supabase bagi akun yang terdaftar / sudah ditautkan) |
| **Edit Profil & Tautan Akun** | `UserProfileModal.tsx` | Diakses dari tombol ikon profil di topbar (desktop & mobile): edit Nama, Username, Alamat, Tanggal Lahir, No. HP/WA, Ubah Password, dan **Tautkan Akun Google (`linkIdentity`)**. |
| **Simulasi Pengguna** | `UserSimulationModal.tsx` | Khusus Super Admin untuk melihat tampilan & hak akses aplikasi sebagai pengguna/role lain tanpa keluar sesi. |

---

## 3. Halaman Internal / Staf (Perlu Login & Hak Akses Role)

### A. Grup Utama
| Rute URL | Modul | Hak Akses | Fitur Utama |
| :--- | :--- | :--- | :--- |
| `/` | **Dashboard Utama** (`DashboardSantriva.tsx`) | Semua user aktif | • Kartu statistik cepat (Santri Aktif, Data Kelas, Kehadiran Hari Ini, Jurnal Mengajar)<br>• **Grafik Trend Kehadiran 2 Minggu Terakhir** (seluruh santri seluruh kelas)<br>• **Grafik Kehadiran Per Kelas** (Kelas 7–12)<br>• Komposisi kehadiran 5 status (`H, T, S, I, A`)<br>• Matriks Jadwal KBM Hari Ini & pintasan modul |

### B. Grup Kesantrian
| Rute URL | Modul | Hak Akses | Fitur Utama |
| :--- | :--- | :--- | :--- |
| `/santri` (`/buku-induk`) | **Buku Induk Santri** (`SantriPage.tsx`, `SantriDetailView.tsx`) | `akses_induk` (`edit_induk` untuk ubah) | • CRUD data santri lengkap (identitas, alamat, orang tua/wali, catatan ganda internal & publik)<br>• Detail santri menampilkan **URL Portal Wali & QR Code**<br>• Filter status, pencarian per kolom, import/ekspor Excel, penggabungan duplikat (`DuplicateReviewModal`, `SantriMergeModal`), manajemen label/tag, arsip raport santri, & kirim WhatsApp (`SantriWhatsAppModal`) |
| `/pembayaran` | **Pembayaran & Keuangan** (`PembayaranDashboard.tsx`) | `akses_keuangan` | • Terhubung ke Supabase Keuangan (`santri-bayar`):<br>• Tab Data Santri Bayar, Data Tagihan, Laporan Pembayaran (filter tanggal `DD/MM/YYYY` + ekspor Excel), dan Kontak Bendahara |
| `/perizinan` | **Perizinan Pulang Santri** (`PerizinanDashboard.tsx`, `usePerizinanData.ts`) | `akses_induk` atau `akses_takziran` | • **Sinkronisasi Real-time (`onSnapshot`)** 1 sumber data dengan proyek `catatan-kepulangan` (Firebase Firestore)<br>• Tab bagian: **Semua Bagian**, Putra, Putri Lor, Putri Kidul<br>• Sub-tab: Beranda (konfirmasi kembali satuan/massal), Lini Masa, Catat Izin, Catat Masal, & Modal Riwayat |
| `/takziran` | **Absensi & Takziran Pondok** (`TakziranDashboard.tsx`) | `akses_takziran` (`input_takziran` untuk catat) | • Pencatatan pelanggaran/kegiatan pondok & penyelesaian takzir per bagian (Putra / Putri Lor / Putri Kidul)<br>• Riwayat Grid, Top Violators, Grafik Analitik (`GrafikAnalytics.tsx`), Master Kegiatan, Sinkronisasi Legacy, & Kirim Pesan WA berbasis Gemini AI (`AiWaMessageModal.tsx`) |

### C. Grup Akademik
| Rute URL | Modul | Hak Akses | Fitur Utama |
| :--- | :--- | :--- | :--- |
| `/absensi` | **Absensi KBM di Kelas** (`KbmAbsensiDashboard.tsx`) | `akses_induk` / `akses_takziran` / `akses_kbm` / `akses_jadwal` / Guru / Waka BK / Wali Kelas | • Khusus santri bertag **Kelas 7–12**, mendukung **5 kategori (`H, T, S, I, A`)**<br>• **Presensi Harian:** toolbar 1 baris ringkas, cari santri, paginasi 100/halaman (urut kelas lalu abjad), OCR foto lembar absen AI (`KbmOcrModal.tsx`), cetak PDF elegan, info penginput per jam, serta opsi simpan **hanya jam yang diinput** atau **1 hari penuh**<br>• **Rekap Bulanan:** grafik trend bulanan, angka `H/T/S/I/A` bisa diklik untuk detail tanggal/jam/penginput, sort (Kelas/Nama/% Kehadiran), paginasi 100/halaman, cetak PDF & Excel<br>• **Jadwal Lintas Jam** (split jam 1–4 vs 5–7) & **Agenda & Libur** |
| `/jadwal` | **Jadwal Pelajaran & KBM** (`JadwalDashboard.tsx`) | `akses_induk` / `akses_takziran` / `akses_kbm` / `akses_jadwal` | • Matriks jadwal Sabtu–Kamis (7 jam × Kelas VII–XII), deteksi bentrok otomatis, beban mengajar guru, AI Schedule Planner, import Excel/CSV/Gambar OCR, riwayat versi jadwal, ekspor Excel & PDF A4<br>• **Cetak Jurnal Kelas F4** (`JurnalKelasPrintModal.tsx`, `printJurnalKelasF4.ts`): 2 hari per halaman F4 otomatis terisi mata pelajaran & guru sesuai jadwal |
| `/presensi-guru` | **Presensi Mengajar Guru** (`PresensiGuruDashboard.tsx`) | `akses_induk` / `akses_takziran` / `akses_kbm` / `akses_jadwal` | • Monitoring kehadiran mengajar guru per hari & per jam, persetujuan izin guru, manajemen data dewan guru |
| `/guru-mapel` (`/nilai`) | **Guru Mapel & Input Nilai** (`GuruMapelDashboard.tsx`, `NilaiDashboard.tsx`) | `akses_induk` / `akses_kbm` / `akses_jadwal` | • **Input Nilai:** pengumuman 1 nilai KKM global (bisa diubah cepat oleh Admin & Waka Kurikulum), **persentase kehadiran otomatis ditarik dari Absensi KBM**, validasi konfirmasi saat ada nilai `< KKM` (*Sudah Benar* vs *Mau Diubah*), upload/download Excel, pengaturan bobot UH/UAS/Kehadiran, & sinkron otomatis ke Raport<br>• Pengajuan izin tidak mengajar guru |
| `/wali-kelas` (`/raport`) | **Wali Kelas & Raport** (`WaliKelasDashboard.tsx`, `RaportSemesterDashboard.tsx`, `RaportPdfPrintView.tsx`) | Super Admin / `akses_induk` / `akses_kbm` / `akses_jadwal` / `akses_raport` / Wali Kelas / Guru / BK | • Ringkasan akademik, kehadiran KBM, kedisiplinan pondok, & tunggakan per kelas binaan + WA Reminder Wali<br>• **Raport Semester & Cetak PDF (A4/F4, satuan & massal):**<br>  - Kop resmi MTs/MA otomatis<br>  - Identitas Latin lengkap (Kolom 1: TTL & Alamat; Kolom 2: Nama Ortu/Wali & Pekerjaan) + himbauan verifikasi wali<br>  - Daftar nilai 2 bahasa dengan **Angka Arab Timur (`٠١٢٣٤٥٦٧٨٩`)** dan **warna merah otomatis jika `< KKM`**<br>  - Keterangan jam pelajaran pada Keaktifan KBM<br>  - Narasi evaluasi edukatif berbasis **Gemini AI** (dengan failover multi API key)<br>  - Dual QR Code (PDF Raport & Portal Wali) |

### D. Grup Administrasi
| Rute URL | Modul | Hak Akses | Fitur Utama |
| :--- | :--- | :--- | :--- |
| `/review` | **Review Pengajuan & Pengaduan** (`AdminReview.tsx`, `AdminPengaduanPanel.tsx`) | `validasi_pengajuan` | • Tab **Pengajuan Data:** review, edit, setujui (RPC ACID), atau tolak pengajuan santri baru/koreksi wali<br>• Tab **Pengaduan Wali:** filter berdasarkan tujuan (Kepala Madrasah / Ketua Yayasan / Wali Kelas) & status, serta kirim tanggapan resmi |
| `/tagging-massal` | **Tagging Massal Santri** (`BulkTaggingPage.tsx`) | Super Admin | • Pemetaan massal label/tag kelas & asrama santri |
| `/pengaturan` | **Pengaturan Sistem** (`PengaturanSistem.tsx`) | `kelola_pengguna` | • Tab **User:** kelola akun, multi-role, sinkron dewan guru/santri-app/santri-bayar, serta **Preset Username 5 Angka & Password Default (`12345`)** (`PresetCredentialsModal.tsx`)<br>• Tab **Hak Akses:** kelola Master Role & permissions<br>• Tab **Akademik & Raport** (`AcademicSettingsPanel.tsx`): rentang periode semester, tanggal raport Masehi/Hijriyah, **1 Nilai KKM Global**, & kamus Arab mata pelajaran<br>• Tab **AI & Backup Cloud:** **Manajemen Multi API Key Gemini** (`GeminiKeysManager.tsx`) & **Backup Otomatis/Manual Mega.nz** (`MegaBackupManager.tsx`) |

---

## 4. Serverless API & Jadwal Otomatis (Vercel `api/`)

| Endpoint | Pemicu | Fungsi |
| :--- | :--- | :--- |
| `api/keep-supabase-alive.ts` | Otomatis tiap 3 hari pukul 07:00 WIB (`0 7 */3 * *`) | Ping ringan ke Supabase Utama & Santri-Bayar agar Free Tier tidak pause. |
| `api/monthly-mega-backup.ts` | Otomatis tiap tanggal 1 pukul 02:00 WIB (`0 2 1 * *`) | Backup **FULL keseluruhan database** (Santriva Utama + Santri-Bayar + Laporan PDF) ke `/Santriva_Backups/Bulanan_Full/YYYY-MM/`. |
| `api/weekly-finance-mega-backup.ts` | Otomatis tiap hari Minggu pukul 02:00 WIB (`0 2 * * 0`) | Backup **khusus pembayaran & keuangan** (seluruh tabel `santri-bayar` + `santri_tagihan` + ringkasan laporan) ke `/Santriva_Backups/Mingguan_Keuangan/YYYY-MM-DD/`. |
| `api/manual-mega-backup.ts` | HTTP `GET` / `POST` (khusus JWT Admin) | Cek kesiapan 4 Env Var Vercel (`GET`) dan unggah backup manual (`mode: 'full'` atau `'finance'`) langsung ke Cloud Mega.nz (`POST`). |
| `api/admin-provision-user.ts` | HTTP `POST` (khusus JWT Admin) | Membuat/memperbarui user di Supabase Auth menggunakan preset username 5 angka & password `12345`. |
| `api/send-wa.ts` | HTTP `POST` (server-side Fonnte token) | Pengiriman pesan WhatsApp resmi melalui gateway Fonnte. |

---

## 5. Peta Integrasi & Sumber Data

1. **Supabase Utama (`santriva`)**: `santri`, `pengguna`, `master_role`, `manage_users`, `pengajuan_santri`, `pengaduan_wali`, `log_pelanggaran`, `master_jenis`, `santri_catatan`, `santri_prestasi`, `santri_tagihan`, `kbm_absensi`, `kbm_agenda_hari`, `kbm_santri_split`, `jadwal_pelajaran`, `nilai_pelajaran`, `raport_semester`, `academic_settings`, `app_settings`.
2. **Supabase Keuangan (`santri-bayar`)**: `santri`, `bills`, `payments`, `user_roles`, `bendahara`.
3. **Firebase Firestore (`catatan-kepulangan`)**: koleksi `logs`, `students`, `users` (sumber data tunggal Perizinan Pulang).
4. **Google Gemini AI**: Multi API key failover (`gemini-2.5-flash`) untuk narasi raport, terjemahan Arab, OCR absensi, OCR jadwal, dan draf pesan WA.
5. **Mega.nz Cloud**: Penyimpanan arsip backup bulanan terkompresi GZIP.
