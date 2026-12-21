# Blueprint & Dokumen Serah Terima (Handover) Proyek Santriva

> **Terakhir diperbarui:** 21 Desember 2026  
> **Institusi:** Pondok Pesantren & Madrasah Daruttauhid Al-'Alawiyyah Jepara  
> **Branch / HEAD:** `main` @ `2162af2` (`chore: checkpoint perubahan sebelum perbaikan audit keamanan dan UI/UX`, 15 Des 2026)  
> **Status Working Tree:** 50 file tracked termodifikasi (+2.836 / -1.442 baris) + 11 file/folder untracked (lihat Bagian 9)  
> **Status TypeScript:** `npx tsc --noEmit` **lulus (`exit code 0`)**  
> **Tujuan Dokumen:** Menjadi *single source of truth* bagi developer atau AI agent berikutnya agar langsung memahami arsitektur, aturan wajib, perubahan terbaru, celah/risiko aktif, serta **daftar kesalahan lama yang tidak boleh diulangi**.

> [!NOTE]
> **Catatan Transparansi Konteks Percakapan:** Dokumen ini disusun pada awal sesi baru tanpa riwayat chat sebelumnya. Oleh karena itu, seluruh ringkasan poin penting, temuan audit, dan pelajaran ("jangan ulangi kesalahan yang sama") di bawah ini **diverifikasi langsung dari riwayat Git (`git log`/`git show`), `git diff` working tree, `GEMINI.md`, migrasi SQL (`20261016`–`20261215`), dan kode sumber aktual** — bukan dari asumsi.

---

## 1. Ringkasan Eksekutif & Tech Stack

**Santriva** adalah aplikasi web manajemen terpadu Pondok Pesantren & Madrasah yang mencakup:
- Buku Induk Santri, Duplikat & Merge Atomik, Tagging Massal
- Keuangan / Tagihan & Gateway WhatsApp Server-Side (Fonnte)
- Perizinan Pulang (tersinkron dengan `catatan-kepulangan` / Firestore)
- Absensi & Takziran Pondok (termasuk `target_tags` per bagian `putra`, `putri_lor`, `putri_kidul`)
- Absensi KBM Kelas (dengan OCR), Jadwal Pelajaran (dengan AI Planner & OCR), Presensi Mengajar Guru
- Guru Mapel & Nilai Pelajaran, Wali Kelas & Raport Semester Bilingual MTs/MA (Dual QR & Arsip Multi-Raport)
- Portal Publik Wali Santri (`/s/:kode`), Cek Tagihan Publik (`/tagihan/:kode_unik`), Raport PDF Publik (`/raport/pdf/:raportId`), & Pendaftaran Publik (`/pendaftaran`)
- Simulasi Pengguna (*View-as User*) khusus Super Admin

### Tech Stack (`package.json`)
- **Frontend:** React `^19.2.7` + TypeScript `~6.0.2` + Vite `^8.1.1`
- **Routing:** `react-router-dom` `^7.18.2` (`React.lazy` & `Suspense` code-splitting di `src/App.tsx`)
- **UI & Styling:** Tailwind CSS `^3.4.19`, PostCSS, `tailwindcss-animate`, `lucide-react` `^1.27.0`
- **Multi-Backend & Serverless:**
  - `@supabase/supabase-js` `^2.110.9` (3 instance Supabase berbeda — lihat Bagian 3)
  - `firebase` `^12.8.0` (Firestore & Auth project `catatan-kepulangan`)
  - `@vercel/functions` `^4.0.0` & `@vercel/schedules` `^0.0.4` (`api/keep-supabase-alive.ts`, `api/send-wa.ts`)
- **AI:** `@google/generative-ai` `^0.24.1` (model default: **`gemini-2.5-flash`**, diupgrade dari `gemini-1.5-flash`)
- **Dokumen, Ekspor & QR:** `xlsx`, `exceljs`, `papaparse`, `file-saver`, `qrcode.react`, `date-fns`

### Perintah Pengembangan
```bash
npm run dev       # Vite dev server (vite --host)
npm run build     # Type-check & build produksi (tsc -b && vite build)
npm run lint      # ESLint
npm run preview   # Preview hasil build
npx tsc --noEmit  # Cek tipe TypeScript cepat
```

---

## 2. Aturan Wajib & Konvensi Proyek (`GEMINI.md`)

Wajib dipatuhi di **setiap** perubahan kode atau UI:

1. **Tombol Pure Icon-Only (Wajib):**
   - Semua tombol **hanya menampilkan ikon secara permanen** (*no text expansion / no reveal on hover*).
   - Wajib memiliki `title="..."` dan `aria-label="..."`.
   - Gunakan `<IconButton />` atau `<IconButtonLink />` dari `src/components/common/IconButton.tsx` (default `icon-only`; prop `labelMode`/`solid`/`tooltip`/`iconOnly` di komponen kini dinonaktifkan agar perilaku tetap seragam kecuali user secara eksplisit meminta tombol bertulis).
2. **Standarisasi Penulisan Nama Santri (`src/utils/nameFormat.ts`):**
   - Format baku **Title Case** (contoh: `Ahmad Said`, bukan `AHMAD SAID`).
   - Pertahankan apostrof Arab (`Ma'arif`, `Syifa'ul`, `Syafi'i`) & partikel Arab (`Al-`, `As-`, `Az-`).
   - Semua jalur insert/update/import/sync (`sanitizePayload`, `handleSubmit`, `handleApprove`, `legacySyncService`, `exportBukuInduk`) **wajib** melewatkan `nama_lengkap` ke `formatSantriName()`.
3. **Pemetaan Kelas & Label Baku (`src/utils/classMapping.ts` & `src/utils/santriTagGroups.ts`):**
   - Format baku kelas: **`Kelas [Tingkat] PUTRA`** / **`Kelas [Tingkat] PUTRI`** (`7` s/d `12`).
   - `Kelas 7A` → `Kelas 7 PUTRA` (Laki-laki), `Kelas 7B` → `Kelas 7 PUTRI` (Perempuan). Tanpa A/B: teks **tegak** = PUTRA, **miring** = PUTRI.
   - Grup bagian tag santri baku (`SANTRI_TAG_GROUPS`): `putra`, `putri_lor` (`Putri Lor (Banat Pusat)`), dan `putri_kidul` (`Putri Kidul`).
4. **Standar `kode_unik` Portal Santri (`src/utils/kodeUnik.ts`):**
   - **8 karakter alfanumerik huruf besar tanpa awalan `STR-`**.
   - Alfabet 32 karakter bebas rancu (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, tanpa `0/O/1/I/L`).
   - Jangan pernah kembali membuat generator `STR-...`.
5. **Standar Tanggal Indonesia (`src/utils/dateFormat.ts` & `src/components/common/IndoDateInput.tsx`):**
   - Gunakan `IndoDateInput` dan helper `dateFormat.ts` (`DD/MM/YYYY` / `DD MMMM YYYY`) yang aman dari pergeseran timezone untuk `YYYY-MM-DD`.
6. **Standar Aksesibilitas Modal (`src/hooks/useModalA11y.ts`):**
   - Semua modal/drawer wajib menggunakan `useModalA11y(isOpen, onClose)` untuk penutupan tombol `Escape`, `role="dialog"`, dan `aria-modal="true"`.
7. **Standar Keamanan & Sanitasi (`src/utils/security.ts`):**
   - `escapeHtml()` untuk string template/print HTML (cegah XSS).
   - `sanitizeSpreadsheetCell()` untuk semua ekspor Excel/CSV (cegah Formula Injection `=`, `+`, `-`, `@`).
   - `quotePostgrestValue()` untuk nilai filter `.or(...)` PostgREST (cegah filter injection & HTTP 400 saat nama/gelar mengandung koma/kurung seperti `S.S., S.Pd`).
   - `formatFriendlyError()` untuk menampilkan pesan error berbahasa Indonesia tanpa membocorkan kode teknis/stack trace.

---

## 3. Arsitektur Multi-Backend, Serverless Vercel & Environment

### A. Layanan Backend
| Layanan | File Klien | Target / Project | Peran Utama |
| :--- | :--- | :--- | :--- |
| **Supabase Utama (Santriva)** | `src/lib/supabase.ts` | `ubhvbkuwvzxaefcmuoas.supabase.co` | Auth (Google OAuth), RBAC (`pengguna`, `master_role`, `manage_users`), Buku Induk (`santri`, `pengajuan_santri`), Takziran, KBM Absensi, Jadwal, Guru, Nilai, Raport, `academic_settings`, Activity Logs. |
| **Supabase Keuangan (Santri-Bayar)** | `src/lib/bayarSupabase.ts` | `prvcdssnuuubaitwecki.supabase.co` | Modul Keuangan (`PembayaranDashboard`, `CekTagihanPublic`), `bills`, `bendahara`, `user_roles`, sinkronisasi `santriSyncService.ts` & `labelService.ts`. **Session Auth dinonaktifkan (`persistSession: false`)**. |
| **Supabase Legacy (Santri-App)** | `src/services/legacySyncService.ts` | `mqhszwgdnezdaonwhopb.supabase.co` | Sumber migrasi/sinkronisasi `srcSupabase` untuk akun `manage_users`, pelanggaran lama, dan `activityService.ts`. **Session Auth dinonaktifkan (`persistSession: false`)**. |
| **Firebase Firestore** | `src/lib/firebasePerizinan.ts` | `catatan-kepulangan` | **Single source of truth** Perizinan Pulang (`logs` collection) agar identik dengan proyek `D:\Project\catatan-kepulangan`. Dilengkapi fallback seed lokal `src/data/perizinan_*.json`. |
| **Google Gemini AI** | `src/lib/gemini.ts` | `@google/generative-ai` (`gemini-2.5-flash`) | Draf WA wali santri (`AiWaMessageModal.tsx`) & analisis raport (`raportService.ts`). Membaca `VITE_GEMINI_API_KEY` atau `localStorage['santriva_gemini_api_key']` dengan fallback template deterministik. |

### B. Vercel Serverless Functions & Schedules (`api/` & `vercel.json`)
| Endpoint / Fungsi | File | Trigger / Keamanan | Fungsi |
| :--- | :--- | :--- | :--- |
| `POST /api/keep-supabase-alive` | `api/keep-supabase-alive.ts` | Vercel Schedule `0 7 */3 * *` (`Asia/Jakarta`) — tiap 3 hari | Ping ringan ke `santri?select=id&limit=1` pada kedua DB (`santriva` & `santri_bayar`) agar Free Tier Supabase tidak di-pause. Mengirim custom metrics via `@vercel/functions`. |
| `POST /api/send-wa` | `api/send-wa.ts` | Dipanggil `DataTagihanTab.tsx` dengan `Authorization: Bearer <supabase_access_token>` | Proxy aman ke Fonnte (`https://api.fonnte.com/send`). Memverifikasi JWT Supabase, `status_akun = 'Aktif'`, dan izin `akses_keuangan` / Bendahara / Super Admin sebelum mengirim. Menyimpan `FONNTE_TOKEN` hanya di server. |

### C. Environment Variables (`.env.example`)
- **Frontend (`VITE_*` — terekspos ke browser):**
  - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
  - `VITE_BAYAR_SUPABASE_URL`, `VITE_BAYAR_SUPABASE_ANON_KEY`
  - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
  - `VITE_GEMINI_API_KEY` (opsional)
- **Server-Only (DILARANG pakai prefix `VITE_`):**
  - `FONNTE_TOKEN` — wajib diisi di Vercel Environment Variables agar `/api/send-wa` aktif.
  - Opsional: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (fallback ke `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`).

> [!WARNING]
> **Tech Debt Kredensial Hardcoded:** `src/lib/supabase.ts`, `src/lib/bayarSupabase.ts`, `src/lib/firebasePerizinan.ts`, `src/services/legacySyncService.ts`, dan `api/keep-supabase-alive.ts` masih memiliki fallback URL/anon key (public client key) di kode sumber. Jangan pernah menaruh `service_role` key atau `FONNTE_TOKEN` di kode frontend (`src/`).

---

## 4. Peta Routing & Guard Akses (`src/App.tsx`)

### A. Rute Publik (Tanpa Login)
| Path | Komponen | Catatan RLS / Backend |
| :--- | :--- | :--- |
| `/pendaftaran` | `PublicPendaftaran` | Sudah memakai RPC `search_public_santri_summary` & `verify_public_santri_for_edit` (dengan fallback direct `.from('santri')`). Insert ke `pengajuan_santri`. |
| `/s/:kode` | `PortalSantri` | **Perlu perhatian (lihat Bagian 8):** masih query langsung `santri`, `log_pelanggaran`, `kbm_absensi`, `santri_catatan`, `santri_prestasi` sebagai `anon`. |
| `/tagihan/:kode_unik` | `TagihanRedirect` → `CekTagihanPublic` | **Perlu perhatian:** masih query langsung `santri` di `bayarSupabase` & Supabase utama. |
| `/raport/pdf/:raportId` | `PublicRaportPdfPage` | **Perlu perhatian:** masih query langsung `santri` & `raport_semester` sebagai `anon`. |

### B. Rute Terproteksi (Login & `status_akun === 'Aktif'` & punya `role_id`)
| Path | Komponen | Guard (`hasPerm` / Role) |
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
| `/wali-kelas` (`/raport` redirect) | `WaliKelasDashboard` | `isActiveSuperAdmin` \|\| `akses_induk` \|\| `akses_kbm` \|\| `akses_jadwal` \|\| `akses_raport` \|\| `hasAnyRole(['Wali Kelas', 'Guru', 'Guru BK'])` |
| `/review` | `AdminReview` | `validasi_pengajuan` |
| `/tagging-massal` | `BulkTaggingPage` | `isActiveSuperAdmin` saja |
| `/pengaturan` | `PengaturanSistem` | `kelola_pengguna` |

> **Fitur Simulasi User (View-as):** Super Admin asli (`isRealSuperAdmin`) dapat mensimulasikan tampilan & izin user lain lewat `UserSimulationModal`. State disimpan di `sessionStorage['santriva_simulated_user_v1']`.

---

## 5. Autentikasi & RBAC Multi-Role

- Login melalui Google OAuth (Supabase Auth).
- Whitelist email Super Admin permanen (tersinkron di `src/App.tsx`, `api/send-wa.ts`, dan `public.is_super_admin()`):
  - `daruttauhidpotroyudan@gmail.com`
  - `ma2n13@gmail.com`
- Role baku (`ROLE_DEFINITIONS` di `src/services/userSyncService.ts`): `Super Admin`, `Guru`, `Bendahara`, `Pentakzir`, `Guru BK`, `Wali Kelas`, `Petugas Absen`, `Guru Mapel`.
- **Gunakan `hasAnyRole(user, targetRoles)`** di `src/utils/roleUtils.ts` untuk pengecekan role karena akun bisa berformat multi-role (`"A • B"` atau JSON array). Jangan lakukan perbandingan string mentah `roleName === 'Wali Kelas'`.

---

## 6. Inventaris Migrasi Database (`supabase/migrations/` — 16 File)

| File Migrasi | Ringkasan | Status Git |
| :--- | :--- | :--- |
| `20261016_create_approval_rpc.sql` | RPC `approve_santri_submission` & `reject_santri_submission` | Committed |
| `20261016_create_santri_tagihan.sql` | Tabel `santri_tagihan` + trigger `updated_at` | Committed |
| `20261016_setup_rls_security.sql` | Setup awal RLS | Committed |
| `20261017_create_perizinan_pulang.sql` | Tabel `perizinan_pulang` | Committed |
| `20261017_sync_users_from_legacy.sql` | Sinkronisasi user legacy + `user_activity_logs` | Committed |
| `20261021_create_jadwal_pelajaran.sql` | `master_guru`, `master_guru_mapel`, `jadwal_pelajaran`, `absensi_guru`, `izin_guru` | Committed |
| `20261022_create_raport_semester.sql` | Tabel `raport_semester` | Committed |
| `20261022_setup_unified_rls_security.sql` | RLS terpadu idempoten 18 tabel utama | Committed |
| `20261026_create_nilai_pelajaran.sql` | Tabel `nilai_pelajaran` | Committed |
| `20261210_create_academic_settings_and_raport_updates.sql` | Tabel `academic_settings`; kolom `nama_arab`, `nama_arab_verified`, `keputusan_kenaikan` di `raport_semester`; `nama_arab` di `santri` | Committed |
| `20261212_optimize_raport_scalability.sql` | Kolom `kode_unik` di `raport_semester` + 3 composite index (`idx_raport_santri_history`, `idx_raport_kelas_period`, `idx_raport_updated_at`) | Committed |
| `20261214_add_target_tags_to_master_jenis.sql` | Kolom `target_tags TEXT[]` di `master_jenis` + ubah FK `log_pelanggaran_jenis_id_fkey` menjadi `ON DELETE SET NULL` | Committed (`2162af2`) |
| `20261215_capitalize_putri_lor_banat_pusat.sql` | Standarisasi kapitalisasi `(Banat Pusat)` di kolom `asrama` | Committed (`2162af2`) |
| `20261215_audit_security_rls_and_merge_rpc.sql` | Helper RBAC (`is_super_admin`, `is_active_staff`, `has_permission`), RLS ketat anti-escalation, RPC publik terbatas (`search_public_santri_summary`, `verify_public_santri_for_edit`), RPC `merge_santri_records_atomic`, `NOTIFY pgrst, 'reload schema'` | **Untracked** |
| `20261215_clear_pondok_default_alamat_jalan.sql` | Kosongkan `alamat_jalan` yang masih terisi alamat pondok/madrasah default (346 santri) | **Untracked** |
| `20261215_standardize_kode_unik_8chars.sql` | Fungsi `generate_santri_kode_unik()`, migrasi semua `kode_unik` lama (`STR-...`) ke 8 karakter alfanumerik + unique partial index `idx_santri_kode_unik_unique` | **Untracked** |

---

## 7. Ringkasan Pelajaran Penting & Kesalahan Lama (JANGAN DIULANGI!)

Daftar ini merangkum bug nyata, temuan audit, dan perbaikan yang sudah terjadi di proyek ini agar agent berikutnya tidak mengulang kesalahan yang sama:

| # | Kesalahan / Masalah Lama | Dampak Sebelumnya | Aturan Pencegahan (Wajib) |
| :--- | :--- | :--- | :--- |
| **1** | **Multiple GoTrueClient / bentrok sesi Auth** pada `bayarSupabase` & `srcSupabase` | Client sekunder ikut menyimpan/memperbarui sesi di `localStorage` dan mengganggu sesi utama `supabase`. | Setiap `createClient()` sekunder **wajib** memakai `{ auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }`. |
| **2** | **Fail-open permission di `usePerizinanData.ts`** | Saat `santrivaUserProfile` kosong, `isPengurus()` & `isAdmin()` mengembalikan `true`, dan user Firebase baru otomatis dapat role `'manager'`. | Semua cek otorisasi wajib **fail-closed** (`return false` bila profil belum ada / bukan `'Aktif'`; user baru = `'pending'`). |
| **3** | **Mengabaikan `ON DELETE CASCADE` saat merge duplikat santri** | Menghapus baris duplikat sebelum memindahkan `raport_semester` & `nilai_pelajaran` berisiko menghilangkan data akademik. | Gunakan RPC transaksional **`merge_santri_records_atomic`** (`duplicateService.ts`) yang memindahkan semua relasi kesantrian, keuangan, & akademik sebelum `DELETE`. |
| **4** | **FK `log_pelanggaran_jenis_id_fkey` memblokir hapus `master_jenis`** | Menghapus jenis kegiatan gagal jika masih dipakai riwayat pelanggaran. | Pertahankan `ON DELETE SET NULL` (migrasi `20261214`). |
| **5** | **Filter PostgREST `.or(...)` tanpa quoting** | Error HTTP 400 / risiko filter injection saat nama/gelar mengandung koma atau tanda kurung (mis. `"S.S., S.Pd"`). | Selalu bungkus nilai dinamis `.or(...)` dengan `quotePostgrestValue()` dari `src/utils/security.ts`. |
| **6** | **Bug parsing multi-role di `roleUtils.ts`** | `raw.split(',')` tetap dijalankan meskipun JSON array sudah sukses di-parse, dan cek role `===` gagal untuk format `"A • B"`. | Pertahankan guard `parsedFromJson` di `parseUserRoles()` dan selalu gunakan `hasAnyRole()`. |
| **7** | **Dua sumber data Perizinan Pulang (drift)** | Sebelumnya mencoba membaca Supabase `perizinan_pulang` terlebih dulu, sehingga berbeda dari proyek asli `D:\Project\catatan-kepulangan`. | Sumber utama log perizinan adalah **Firebase Firestore `catatan-kepulangan` (koleksi `logs`)**. Jangan alihkan balik ke Supabase tanpa menyepakati strategi sinkronisasi dua arah. |
| **8** | **Token Fonnte/API rahasia di frontend** | Risiko kebocoran token gateway WhatsApp jika diberi prefix `VITE_` atau di-call langsung dari browser. | Semua panggilan gateway WA **wajib** melalui Vercel Serverless proxy `/api/send-wa` dengan env server-only `FONNTE_TOKEN`. |
| **9** | **TypeScript 6 di Vercel Serverless (`api/*.ts`)** | `process` / Node globals gagal dikompilasi di TS `~6.0.2` (diperbaiki di commit `96b3d34`). | Selalu cantumkan `/// <reference types="node" />` di baris pertama setiap file `api/*.ts`. |
| **10** | **Model Gemini lawas (`gemini-1.5-flash`)** | Deprecated/tidak konsisten antara modul WA dan Raport. | Gunakan konstanta tunggal **`GEMINI_DEFAULT_MODEL`** (`'gemini-2.5-flash'`) dari `src/lib/gemini.ts`. |
| **11** | **Kebijakan RLS tidak idempoten / terlalu longgar** | Error saat re-run migrasi SQL; risiko *privilege escalation* di `pengguna`/`master_role` jika `USING (true)` dipakai. | Selalu tulis `DROP POLICY IF EXISTS` sebelum `CREATE POLICY`, pakai helper `SECURITY DEFINER` (`is_super_admin`, `is_active_staff`, `has_permission`), dan akhiri migrasi fungsi/schema dengan `NOTIFY pgrst, 'reload schema';`. |
| **12** | **Menaruh `kode_unik` lama berawalan `STR-` atau melupakan `formatSantriName`** | Format kode tidak seragam & nama santri berantakan di `legacySyncService` / ekspor. | Selalu gunakan `generateKodeUnik()` (`src/utils/kodeUnik.ts`) dan `formatSantriName()` (`src/utils/nameFormat.ts`). |
| **13** | **Ekspor Excel/HTML tanpa sanitasi** | Risiko Excel Formula Injection (`=CMD|...`) dan XSS pada jendela print. | Gunakan `sanitizeSpreadsheetCell()` dan `escapeHtml()` dari `src/utils/security.ts`. |
| **14** | **Folder cache PowerShell liar (`Microsoft/`)** | Muncul `Microsoft/Windows/PowerShell/ModuleAnalysisCache` sebagai file untracked di root repo. | Jangan pernah `git add .` secara membabi buta; hapus folder `Microsoft/` atau periksa `git status` sebelum commit. |

---

## 8. Celah & Risiko Aktif (Prioritas Tinggi untuk Agent Berikutnya)

> [!CAUTION]
> **BLOKER KEAMANAN / KOMPATIBILITAS RLS (`20261215_audit_security_rls_and_merge_rpc.sql`):**  
> Migrasi tersebut **menghapus** akses `SELECT TO public` pada tabel `santri`, `raport_semester`, `log_pelanggaran`, `kbm_absensi`, `santri_catatan`, dan `santri_prestasi`. Sementara itu, hasil pengecekan kode saat ini menunjukkan:
> - `src/components/PublicPendaftaran.tsx` → **sudah** memakai RPC `search_public_santri_summary` & `verify_public_santri_for_edit`.
> - **`src/components/PortalSantri.tsx`** → **masih query langsung** ke `santri`, `log_pelanggaran`, `kbm_absensi`, `santri_catatan`, `santri_prestasi` sebagai `anon`!
> - **`src/components/raport/PublicRaportPdfPage.tsx`** → **masih query langsung** ke `santri` & `raport_semester` sebagai `anon`!
> - **`src/components/pembayaran/CekTagihanPublic.tsx`** → **masih query langsung** ke `santri`, `bills`, `bendahara`, `user_roles`!
>
> **Akibat:** Jika migrasi `20261215_audit_security_rls_and_merge_rpc.sql` dijalankan ke Supabase produksi **sebelum** membuat RPC `SECURITY DEFINER` khusus untuk Portal Wali Santri & Public Raport PDF (berbasis `kode_unik` / `raportId`), **kedua halaman publik tersebut akan kosong/gagal diakses oleh wali santri**.

### Risiko Tambahan
1. **Perubahan belum di-commit** (50 file modified + 10 file untracked valid) — rentan hilang/konflik jika mulai refactor besar tanpa commit checkpoint.
2. **Keberadaan `database/backups/` & `santri_madrasah.xlsx`**: sudah masuk `.gitignore`, pastikan jangan pernah di-commit paksa (`git add -f`).
3. **Konfigurasi `FONNTE_TOKEN` di Vercel**: pastikan sudah ditambahkan sebagai *Server-Only Environment Variable* di dashboard Vercel (dan lakukan redeploy setelahnya) agar fitur kirim WA tagihan di `DataTagihanTab.tsx` berfungsi.
4. **Cek kolom baru `raportService.ts`**: `raportService.ts` masih memiliki fallback bila kolom `nama_arab`, `keputusan_kenaikan`, atau `kode_unik` belum ada di DB remote — pastikan migrasi `20261210` & `20261212` sudah dieksekusi di produksi.

---

## 9. Snapshot Status Working Tree & File Penting

### File Baru (Untracked — Valid)
- `api/send-wa.ts` — Serverless proxy Fonnte aman
- `src/components/common/IndoDateInput.tsx` — Input tanggal format Indonesia
- `src/hooks/useModalA11y.ts` — Hook aksesibilitas modal (`Escape`, ARIA dialog)
- `src/utils/dateFormat.ts` — Formatter & parser tanggal Indonesia timezone-safe
- `src/utils/exportBukuInduk.ts` — Ekspor Buku Induk (`xls`/`xlsx`) dengan sanitasi formula
- `src/utils/kodeUnik.ts` — Generator & validator `kode_unik` 8 karakter
- `src/utils/security.ts` — `escapeHtml`, `sanitizeSpreadsheetCell`, `quotePostgrestValue`, `formatFriendlyError`
- `supabase/migrations/20261215_audit_security_rls_and_merge_rpc.sql`
- `supabase/migrations/20261215_clear_pondok_default_alamat_jalan.sql`
- `supabase/migrations/20261215_standardize_kode_unik_8chars.sql`

### File Baru (Untracked — HARUS DIHAPUS / JANGAN DI-COMMIT)
- `Microsoft/Windows/PowerShell/ModuleAnalysisCache`

### Area Modifikasi Terbesar (50 File Tracked)
- **Keamanan & Core:** `.env.example`, `src/App.tsx` (+271/-?), `src/lib/bayarSupabase.ts`, `src/lib/gemini.ts`, `src/services/legacySyncService.ts`, `src/services/duplicateService.ts`, `src/services/activityService.ts`, `src/services/raportService.ts`, `src/services/santriSyncService.ts`, `src/services/labelService.ts`, `src/utils/roleUtils.ts`, `src/utils/catatanFormat.ts`
- **Modul Utama:** `PublicPendaftaran.tsx`, `SantriPage.tsx`, `PortalSantri.tsx`, `DashboardSantriva.tsx`, `TakziranDashboard.tsx`, `LabelManagementModal.tsx`, `DataTagihanTab.tsx`, `DataSantriBayarTab.tsx`, `LaporanPembayaranTab.tsx`, `PerizinanDashboard.tsx`, `usePerizinanData.ts`, `KbmAbsensiDashboard.tsx`
- **UI/UX & A11y:** `IconButton.tsx`, `Toast.tsx`, `useDraggableModal.ts`, `src/index.css`

### Struktur Direktori Ringkas
```text
santriva/
├── api/                         # keep-supabase-alive.ts, send-wa.ts (Vercel Functions)
├── supabase/migrations/         # 16 migrasi SQL (20261016 s/d 20261215)
├── scripts/                     # 11 skrip utilitas migrasi/sinkronisasi Node/CJS
├── database/                    # Snapshot CSV skema historis & backups/*.json (gitignored)
├── public/                      # kop-ma.png, kop-mts.png, logo.jpg, madrasah_calligraphy.png, dll
├── src/
│   ├── App.tsx                  # Router, Auth/RBAC loader, simulasi user, collapsible sidebar
│   ├── lib/                     # supabase.ts, bayarSupabase.ts, firebasePerizinan.ts, gemini.ts
│   ├── hooks/                   # usePerizinanData.ts, useDraggableModal.ts, useModalA11y.ts
│   ├── services/                # 19 service bisnis & sinkronisasi lintas backend
│   ├── utils/                   # 13 utilitas baku (nameFormat, classMapping, kodeUnik, security, dateFormat, dll)
│   ├── types/                   # 6 file definisi TypeScript
│   ├── data/                    # 5 file seed lokal (jadwal, raport, perizinan JSON)
│   └── components/              # common, dashboard, pembayaran, perizinan, absensi, jadwal,
│                                # gurumapel, nilai, walikelas, raport, takziran, portal + root
├── GEMINI.md                    # Aturan wajib (Icon-Only, Title Case, Kelas PUTRA/PUTRI)
├── BLUEPRINT_AND_HANDOVER.md    # Dokumen ini
├── vercel.json                  # Rewrites SPA (kecuali /api/*) & Vercel Schedule keep-alive
└── vite.config.ts               # Manual chunk splitting vendor
```

---

## 10. Urutan Eksekusi Disarankan (Checklist Serah Terima)

1. **Bersihkan & Verifikasi Git:**
   - Hapus folder cache liar `Microsoft/`.
   - Review singkat `git status` & jalankan `npm run build` + `npm run lint` (saat ini `npx tsc --noEmit` sudah lulus).
   - Commit terkelompok perubahan audit keamanan, UI/UX, `api/send-wa.ts`, dan 3 migrasi `20261215_*`.
2. **Selesaikan Bloker RLS Publik Sebelum Eksekusi Migrasi Produksi:**
   - Tambahkan RPC `SECURITY DEFINER` terbatas (mis. `get_public_portal_by_kode(p_kode)` dan `get_public_raport_pdf(p_raport_id)`) pada migrasi `20261215_audit_security_rls_and_merge_rpc.sql`, lalu perbarui `PortalSantri.tsx` & `PublicRaportPdfPage.tsx` (serta verifikasi `CekTagihanPublic.tsx` pada `bayarSupabase`).
3. **Deploy Migrasi SQL di Supabase (`ubhvbkuwvzxaefcmuoas`):**
   - Pastikan migrasi `20261210`–`20261215` berjalan berurutan (backup dulu sebelum menjalankan `clear_pondok_default_alamat_jalan.sql` dan `standardize_kode_unik_8chars.sql` karena keduanya melakukan `UPDATE` data massal!).
4. **Konfigurasi Vercel Environment Variables:**
   - Pastikan `FONNTE_TOKEN` (server-only, tanpa prefix `VITE_`) terpasang di Vercel Dashboard lalu redeploy.
   - Verifikasi jadwal `keep-supabase-alive` aktif di Vercel Schedules.

---

## 11. Prompt Siap Pakai untuk Transfer ke AI Agent Lain

Salin dan tempel blok ini ke sesi agent baru:

> Baca `GEMINI.md` dan `BLUEPRINT_AND_HANDOVER.md` terlebih dahulu sebagai single source of truth proyek Santriva.  
> Patuhi aturan wajib: semua tombol pure icon-only (`<IconButton />`), nama santri lewat `formatSantriName()`, kelas `Kelas [7-12] PUTRA/PUTRI`, `kode_unik` 8 karakter tanpa `STR-`, semua modal pakai `useModalA11y`, dan client Supabase sekunder wajib `persistSession: false`.  
> Perhatikan bloker prioritas tinggi di Bagian 8: jangan terapkan migrasi `20261215_audit_security_rls_and_merge_rpc.sql` ke produksi sebelum membuat RPC publik aman untuk `PortalSantri.tsx` dan `PublicRaportPdfPage.tsx`.  
> Jangan commit folder untracked `Microsoft/`. Sebelum mengubah apa pun, cek `git status` dan konfirmasi tugas prioritas yang ingin saya kerjakan.
