# Blueprint & Dokumen Handover Proyek Santriva

> **Terakhir diperbarui:** 9 Desember 2026  
> **Institusi:** Pondok Pesantren & Madrasah Daruttauhid Al-'Alawiyyah Jepara  
> **Tujuan Dokumen:** Menjadi referensi tunggal (*single source of truth*) bagi developer atau AI agent berikutnya agar dapat memahami arsitektur, konvensi wajib, peta modul, skema database, integrasi multi-backend, serta kondisi terkini repositori tanpa perlu menelusuri ulang dari nol.

---

## 1. Ringkasan Eksekutif & Tech Stack

**Santriva** adalah aplikasi web manajemen terpadu Pondok Pesantren dan Madrasah yang mencakup administrasi Buku Induk Santri, Keuangan/Pembayaran, Perizinan Pulang, Absensi & Takziran Pondok, Absensi KBM Kelas, Jadwal Pelajaran, Presensi Mengajar Guru, Penilaian Mapel, Wali Kelas & Raport Semester, Portal Publik Wali Santri, serta Pendaftaran Santri Baru.

### Tech Stack Utama (`package.json`)
- **Framework Frontend:** React `^19.2.7` + TypeScript `~6.0.2` + Vite `^8.1.1`
- **Routing:** `react-router-dom` `^7.18.2` (dengan `React.lazy` & `Suspense` code-splitting per halaman di `src/App.tsx`)
- **Styling & UI:** Tailwind CSS `^3.4.19`, PostCSS, `lucide-react` `^1.27.0`
- **Backend & Database:**
  - `@supabase/supabase-js` `^2.110.9` (terhubung ke **3 instance Supabase** berbeda sesuai domain data)
  - `firebase` `^12.8.0` (Firestore & Auth untuk modul Perizinan Pulang)
- **AI Integration:** `@google/generative-ai` `^0.24.1` (Gemini AI untuk draf laporan WhatsApp & review raport)
- **Dokumen, Ekspor & QR:** `xlsx`, `exceljs`, `papaparse`, `file-saver`, `qrcode.react`, `date-fns`

### Perintah Pengembangan (`package.json`)
```bash
npm run dev      # Menjalankan Vite dev server (vite --host)
npm run build    # Type-check & build produksi (tsc -b && vite build)
npm run lint     # Linting dengan ESLint
npm run preview  # Preview hasil build
npx tsc --noEmit # Verifikasi tipe TypeScript cepat
```

---

## 2. Aturan Wajib & Konvensi Proyek (`GEMINI.md`)

Setiap perubahan kode **wajib** mematuhi aturan baku di [`GEMINI.md`](GEMINI.md):

1. **Standar Tombol Pure Icon-Only (Wajib):**
   - Semua tombol pada aplikasi **hanya menampilkan ikon secara permanen** (*no text expansion / no reveal on hover*).
   - Wajib menyertakan `title="..."` dan `aria-label="..."` untuk aksesibilitas dan tooltip native browser.
   - Gunakan komponen standar `<IconButton />` atau `<IconButtonLink />` dari `src/components/common/IconButton.tsx` (default `icon-only`), kecuali jika user secara eksplisit meminta tombol bertulis.
2. **Standarisasi Penulisan Nama Santri (`src/utils/nameFormat.ts`):**
   - Format baku adalah **Title Case** (contoh: `Ahmad Said`, bukan `AHMAD SAID`).
   - Mempertahankan apostrof Arab (`Ma'arif`, `Syifa'ul`, `Syafi'i`) dan menstandarisasi partikel Arab (`Al-`, `As-`, `Az-`).
   - Semua alur insert/update/import (`sanitizePayload`, `handleSubmit`, `handleApprove`) wajib memproses `nama_lengkap` lewat `formatSantriName()`.
3. **Pemetaan Kelas & Label Baku (`src/utils/classMapping.ts`):**
   - Format baku di database dan UI adalah **`Kelas [Tingkat] PUTRA`** dan **`Kelas [Tingkat] PUTRI`** dari tingkat **7 hingga 12** (`Kelas 7 PUTRA` s/d `Kelas 12 PUTRI`).
   - Aturan konversi data madrasah/nilai:
     - `Kelas 7A` / `VII A` -> `Kelas 7 PUTRA` (Laki-laki)
     - `Kelas 7B` / `VII B` -> `Kelas 7 PUTRI` (Perempuan)
     - Jika hanya angka kelas tanpa A/B: cetak tegak (regular) = **PUTRA**, cetak miring (italic) = **PUTRI**.

---

## 3. Arsitektur Multi-Backend & Integrasi

Santriva saat ini mengorkestrasi **4 layanan backend** dan **1 layanan AI** secara paralel di sisi klien:

| Layanan | File Klien | Target Project / Identifier | Peran & Modul Pengguna |
| :--- | :--- | :--- | :--- |
| **Supabase Utama (Santriva)** | `src/lib/supabase.ts` | `ubhvbkuwvzxaefcmuoas.supabase.co` | Auth (Google OAuth), RBAC (`pengguna`, `master_role`, `manage_users`), Buku Induk (`santri`, `pengajuan_santri`), Takziran, KBM Absensi, Jadwal, Guru, Nilai, Raport, Perizinan (`perizinan_pulang`), Activity Logs. |
| **Supabase Keuangan (Santri-Bayar)** | `src/lib/bayarSupabase.ts` | `prvcdssnuuubaitwecki.supabase.co` | Modul Keuangan (`PembayaranDashboard`, `CekTagihanPublic`), sinkronisasi data santri bayar (`santriSyncService.ts`), label/tag (`labelService.ts`), lookup `user_roles` & `bendahara`, serta data ringkasan keuangan di `PortalSantri`. |
| **Supabase Legacy (Santri-App)** | `src/services/legacySyncService.ts` | `mqhszwgdnezdaonwhopb.supabase.co` | Sumber migrasi/sinkronisasi `srcSupabase` untuk akun `manage_users` (`userSyncService.ts`), log pelanggaran lama (`LegacySyncModal.tsx`), dan log aktivitas (`activityService.ts`). |
| **Firebase Firestore** | `src/lib/firebasePerizinan.ts` | `catatan-kepulangan` | Sumber data & sinkronisasi Perizinan Pulang (`src/hooks/usePerizinanData.ts`, `PortalSantri.tsx`), dilengkapi data seed lokal di `src/data/perizinan_*.json`. |
| **Google Gemini AI** | `src/lib/gemini.ts` | `@google/generative-ai` | Draf laporan WhatsApp wali santri (`AiWaMessageModal.tsx`) dan analisis/review raport (`raportService.ts`). Menggunakan `VITE_GEMINI_API_KEY` atau `localStorage.getItem('santriva_gemini_api_key')` dengan fallback template deterministik jika key kosong/kuota habis. |

### Environment Variables (`.env`)
- `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (ada fallback di `src/lib/supabase.ts`)
- `VITE_BAYAR_SUPABASE_URL` & `VITE_BAYAR_SUPABASE_ANON_KEY` (ada fallback di `src/lib/bayarSupabase.ts`)
- `VITE_GEMINI_API_KEY` (opsional, bisa diisi per-browser via pengaturan `localStorage`)

> **Catatan Keamanan untuk Agent:** Kredensial anon/API publik saat ini memiliki nilai fallback hardcoded di `src/lib/supabase.ts`, `src/lib/bayarSupabase.ts`, `src/lib/firebasePerizinan.ts`, dan `src/services/legacySyncService.ts`. Jangan pernah menaruh `service_role` key atau secret admin di kode frontend (`src/`).

---

## 4. Peta Routing & Modul Aplikasi (`src/App.tsx`)

### A. Rute Publik (Tanpa Login)
| Path | Komponen | Deskripsi |
| :--- | :--- | :--- |
| `/pendaftaran` | `PublicPendaftaran` | Formulir pendaftaran santri baru & pengajuan pembaruan data publik (masuk ke `pengajuan_santri`). |
| `/s/:kode` | `PortalSantri` | Portal informasi wali santri berbasis kode unik santri (profil, kedisiplinan, perizinan, keuangan). |
| `/tagihan/:kode_unik` | `TagihanRedirect` -> `CekTagihanPublic` | Redirect/tampilan pengecekan tagihan publik per kode unik santri. |

### B. Rute Terproteksi (Memerlukan Login & Status Akun `Aktif`)
| Path | Komponen | Guard Permission (`hasPerm`) |
| :--- | :--- | :--- |
| `/` | `DashboardSantriva` | Semua user aktif |
| `/santri` (`/buku-induk` redirect) | `SantriPage` | `akses_induk` (`canEdit` butuh `edit_induk`) |
| `/pembayaran` | `PembayaranDashboard` | `akses_keuangan` |
| `/perizinan` | `PerizinanDashboard` | `akses_induk` \|\| `akses_takziran` |
| `/takziran` | `TakziranDashboard` | `akses_takziran` (`canInput` butuh `input_takziran`) |
| `/absensi` | `KbmAbsensiDashboard` | `akses_induk` \|\| `akses_takziran` \|\| `akses_kbm` |
| `/jadwal` | `JadwalDashboard` | `akses_induk` \|\| `akses_takziran` \|\| `akses_kbm` \|\| `akses_jadwal` |
| `/presensi-guru` | `PresensiGuruDashboard` | `akses_induk` \|\| `akses_takziran` \|\| `akses_kbm` \|\| `akses_jadwal` |
| `/guru-mapel` (`/nilai` redirect) | `GuruMapelDashboard` | `akses_induk` \|\| `akses_kbm` \|\| `akses_jadwal` |
| `/wali-kelas` (`/raport` redirect) | `WaliKelasDashboard` | Semua user aktif |
| `/review` | `AdminReview` | `validasi_pengajuan` |
| `/pengaturan` | `PengaturanSistem` | `kelola_pengguna` |

---

## 5. Sistem Autentikasi & RBAC Multi-Role

Alur autentikasi berada di `fetchUserProfile` (`src/App.tsx`):
1. Login melalui Supabase Auth (Google OAuth di `LoginPage.tsx`).
2. Sistem mencari profil di tabel `pengguna` berdasarkan `id` (UUID Auth) atau fallback `email`.
3. Jika belum ada di `pengguna`, sistem otomatis mencocokkan ke:
   - `manage_users` di `srcSupabase` (legacy) atau `supabase` lokal,
   - `user_roles` di `bayarSupabase` (untuk Bendahara),
   - Whitelist email Super Admin utama (`daruttauhidpotroyudan@gmail.com`, `ma2n13@gmail.com`).
4. Jika user baru dan tidak ditemukan di sumber mana pun, tampil `FormPendaftaranAkun` -> status `Menunggu` (`MenungguVerifikasi`) hingga disetujui Super Admin di `/pengaturan`. Jika ditolak, tampil `AkunDitolak`.
5. **Multi-Role Merging:** `parseUserRoles()` dan `getCombinedPermissions()` (`src/utils/roleUtils.ts`) menggabungkan izin dari seluruh role yang dimiliki user berdasarkan `master_role`.

### Definisi Role Baku (`ROLE_DEFINITIONS` di `src/services/userSyncService.ts`)
- **Super Admin:** `akses_induk`, `edit_induk`, `validasi_pengajuan`, `akses_takziran`, `input_takziran`, `akses_keuangan`, `kelola_pengguna`, `hapus_induk`
- **Guru:** `akses_induk`, `edit_induk`, `validasi_pengajuan`, `akses_keuangan`
- **Bendahara:** `akses_keuangan`, `akses_induk`
- **Pentakzir:** `akses_induk`, `akses_takziran`, `input_takziran`
- **Guru BK:** `akses_induk`, `akses_takziran`, `input_takziran`, `validasi_pengajuan`
- **Wali Kelas:** `akses_induk`, `akses_takziran`
- **Petugas Absen:** `akses_induk`, `akses_takziran`, `input_takziran`
- **Guru Mapel:** `akses_induk`, `akses_kbm`, `akses_jadwal`

---

## 6. Skema Database, Migrasi & RPC

Seluruh definisi evolusi database berada di `supabase/migrations/`:

| File Migrasi | Isi Utama |
| :--- | :--- |
| `20261016_create_approval_rpc.sql` | RPC transaksional `approve_santri_submission` & `reject_santri_submission` untuk `AdminReview`. |
| `20261016_create_santri_tagihan.sql` | Tabel `santri_tagihan` + trigger `set_current_timestamp_updated_at`. |
| `20261016_setup_rls_security.sql` | Setup awal kebijakan Row Level Security (RLS). |
| `20261017_create_perizinan_pulang.sql` | Tabel `perizinan_pulang` di Supabase. |
| `20261017_sync_users_from_legacy.sql` | Sinkronisasi user legacy + tabel `user_activity_logs`. |
| `20261021_create_jadwal_pelajaran.sql` | Tabel `master_guru`, `master_guru_mapel`, `jadwal_pelajaran`, `absensi_guru`, `izin_guru`. |
| `20261022_create_raport_semester.sql` | Tabel `raport_semester` (akademik, summary KBM/pondok, `ai_review`). |
| `20261022_setup_unified_rls_security.sql` | RLS terpadu & idempoten untuk 18 tabel utama (`santri`, `pengajuan_santri`, `log_pelanggaran`, `pengguna`, `master_role`, `manage_users`, `raport_semester`, dll). |
| `20261026_create_nilai_pelajaran.sql` | Tabel `nilai_pelajaran` untuk modul nilai & guru mapel. |

> **Catatan:** Direktori `database/` berisi ekspor CSV skema historis (`database-columns.csv`, `database-rls.csv`, `database-functions.csv`, dll.) serta `database/backups/*.json` dari pra-migrasi. Untuk skema aktif terbaru, selalu rujuk `supabase/migrations/` dan database Supabase langsung.

---

## 7. Struktur Direktori Utama

```text
santriva/
├── GEMINI.md                     # Aturan proyek wajib (Tombol Icon-Only, Title Case, Kelas PUTRA/PUTRI)
├── BLUEPRINT_AND_HANDOVER.md     # Dokumen ini
├── vite.config.ts                # Manual chunk splitting (vendor-excel, vendor-firebase, vendor-supabase, dll)
├── supabase/
│   ├── config.toml               # Konfigurasi Supabase CLI lokal
│   └── migrations/               # 9 file migrasi SQL (20261016 s/d 20261026)
├── scripts/                      # Skrip utilitas Node/CommonJS untuk migrasi & sinkronisasi data/kontak
├── database/                     # Snapshot CSV metadata DB & JSON backup pra-migrasi
└── src/
    ├── App.tsx                   # Entry router, Auth/RBAC loader, AdminLayout collapsible sidebar
    ├── lib/                      # Inisialisasi klien (supabase.ts, bayarSupabase.ts, firebasePerizinan.ts, gemini.ts)
    ├── types/                    # Definisi TypeScript (index.ts, jadwal.ts, nilai.ts, raport.ts, walikelas.ts, firebase.d.ts)
    ├── utils/                    # Helper (nameFormat.ts, classMapping.ts, roleUtils.ts, phoneFormat.ts, catatanFormat.ts, exportAttendance.ts, perizinanDateHelpers.ts)
    ├── hooks/                    # Custom hooks (usePerizinanData.ts, useDraggableModal.ts)
    ├── data/                     # Data seed/awal (initialJadwalData.ts, initialRaportData.ts, perizinan_*.json)
    ├── services/                 # Business logic & API layer (14 service: userSync, santriSync, legacySync, jadwalPelajaran, aiSchedulePlanner, kbmAbsensi, nilai, raport, waliKelas, label, duplicate, activity, teacherAccountSync, jadwalExport)
    └── components/
        ├── common/               # IconButton, MultiRoleModal, LabelManagementModal, QuickDetailModals, SimpleRichTextEditor, WhatsAppIcon
        ├── dashboard/            # DashboardSantriva
        ├── pembayaran/           # PembayaranDashboard, DataTagihanTab, DataSantriBayarTab, LaporanPembayaranTab, KontakBendaharaTab, CekTagihanPublic
        ├── perizinan/            # PerizinanDashboard, Input/BulkInput/Timeline/HistoryModal
        ├── absensi/              # KbmAbsensiDashboard
        ├── jadwal/               # JadwalDashboard, PresensiGuruDashboard, AiSchedulePlannerModal, JadwalBuilderModal, JadwalImportModal, TeacherUserSyncModal, GuruEditModal
        ├── gurumapel/            # GuruMapelDashboard
        ├── nilai/                # NilaiDashboard, NilaiBobotModal, NilaiExcelUploadModal
        ├── walikelas/            # WaliKelasDashboard, WaliKelasStudentDetailModal, WaliKelasWaReminderModal
        ├── raport/               # RaportSemesterDashboard, RaportNilaiModal, RaportAiReviewModal, RaportPdfPrintView
        ├── takziran/             # GrafikAnalytics, HistoryGrid, LegacySyncModal, SantriAccordionItem, TopViolators
        └── [root components]     # SantriPage, TakziranDashboard, PortalSantri, PublicPendaftaran, AdminReview, PengaturanSistem, LoginPage, AiWaMessageModal, DuplicateReviewModal, Santri/UserWhatsAppModal, UserActivityModal
```

---

## 8. Status Terkini & Checklist Handover

### Kondisi Repositori Saat Ini (Per 9 Desember 2026)
- **Commit terakhir (`HEAD`):** `79d9ad5` (`feat: standarisasi tombol ikon responsif, format nama title case, dan sinkronisasi data takziran`).
- **Status Working Tree Git:** Terdapat **banyak perubahan belum di-commit** (modul baru `pembayaran`, `perizinan`, `absensi`, `jadwal`, `gurumapel`, `nilai`, `walikelas`, `raport`, `dashboard`, migrasi `20261016`–`20261026`, serta penghapusan `PROJECT_HANDOFF.md` & `SANTRIVA_BASELINE_AUDIT_2026-08-26.md` lama).
- **Status TypeScript:** `npx tsc --noEmit` **lulus (exit code 0)** tanpa error tipe.

### Langkah Pertama untuk Agen Berikutnya
1. **Baca [`GEMINI.md`](GEMINI.md) terlebih dahulu** sebelum menulis atau mengubah komponen UI/data apa pun.
2. **Audit & Commit Perubahan Working Tree:** Periksa `git status` dan lakukan review/commit terkelompok agar fitur-fitur baru (`pembayaran`, `perizinan`, `jadwal`, `raport`, `nilai`, `wali-kelas`, migrasi SQL) tercatat rapi di riwayat Git.
3. **Pastikan Migrasi SQL Terpasang:** Verifikasi bahwa seluruh file di `supabase/migrations/` (`20261016` s/d `20261026`) sudah dijalankan di project Supabase produksi (`ubhvbkuwvzxaefcmuoas`), terutama `20261022_setup_unified_rls_security.sql`.
4. **Verifikasi Build & Lint Penuh:** Jalankan `npm run build` dan `npm run lint` sebelum melakukan deployment.
5. **Perhatian Khusus (Tech Debt):**
   - Ada 3 instance Supabase + 1 Firestore; pastikan sinkronisasi lintas database (`santriSyncService`, `userSyncService`, `legacySyncService`) tetap menjaga konsistensi `formatSantriName` dan `classMapping`.
   - File `scripts/` dan `database/backups/` banyak berisi skrip migrasi one-off; pastikan tidak ada data sensitif/PII yang ikut ter-commit ke repositori publik jika repo bersifat open/public.
