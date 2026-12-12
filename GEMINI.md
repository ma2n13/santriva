# Standar & Aturan Proyek Santriva (Project Guidelines)

## 1. Aturan Tampilan & Desain Tombol (Wajib)
**Semua tombol di aplikasi ini WAJIB HANYA MENAMPILKAN ICON SAJA (Pure Icon-Only) secara permanen.**
- **Tampilan Normal maupun Hover:** HANYA icon yang terlihat. Tombol **TIDAK BOLEH** memanjang/melebar menampilkan teks jika ada kursor mouse di atasnya (no text expansion / no reveal on hover).
- **Aksesibilitas & Tooltip:** Selalu sertakan `title="..."` dan `aria-label="..."` pada setiap tombol agar browser menampilkan keterangan informasi secara native tanpa merusak atau mengubah tata letak tombol.
- **Implementasi:**
  - Gunakan komponen standar `<IconButton />` atau `<IconButtonLink />` dari `@/components/common/IconButton` (default: `icon-only`).
  - Atau gunakan tombol berkelas utilitas:
    ```html
    <button className="inline-flex items-center justify-center bg-emerald-800 text-white p-2.5 rounded-xl font-bold shadow-xs hover:shadow-md" title="Keterangan Tombol" aria-label="Keterangan Tombol">
      <Icon className="w-4 h-4" />
    </button>
    ```
  - **PENTING:** Aturan ini adalah standar baku tombol Santriva mulai sekarang dan berlaku untuk SEMUA tombol di aplikasi ini kecuali jika user secara khusus meminta tombol yang lain.

## 2. Aturan Standarisasi Penulisan Nama Santri
- Format baku nama santri di database dan tampilan adalah **Title Case** (contoh: `Ahmad Said`, bukan `AHMAD SAID` atau `ahmad said`).
- Menjaga apostrof Arab (cth: `Ma'arif`, `Syifa'ul`, `Syafi'i`).
- Menstandarisasi partikel Arab (`Al-`, `As-`, `Az-`).
- Semua fungsi insert/update/import (`sanitizePayload`, `handleSubmit`, `handleApprove`) wajib melewatkan `nama_lengkap` melalui utilitas `formatSantriName` dari `@/utils/nameFormat`.

## 3. Pedoman Pemetaan Tag & Kelas Santri
- **Format Baku Kelas & Label:** Nama kelas dan label di database maupun tampilan baku Santriva adalah **Kelas [Tingkat] PUTRA** dan **Kelas [Tingkat] PUTRI** (contoh: `Kelas 7 PUTRA`, `Kelas 7 PUTRI`, `Kelas 8 PUTRA`, `Kelas 8 PUTRI`, s/d `Kelas 12 PUTRI`).
- **Aturan Pemetaan Nilai & Madrasah:**
  - `Kelas 7A` menjadi `Kelas 7 PUTRA` (jenis kelamin **Laki-laki**).
  - `Kelas 7B` menjadi `Kelas 7 PUTRI` (jenis kelamin **Perempuan**).
  - Jika dari data madrasah/nilai tidak ada atribut A/B (hanya angka kelas saja):
    - Nama yang dicetak **tegak** (regular) adalah **PUTRA** (cth: `Kelas 7 PUTRA`, `Kelas 8 PUTRA`, dst).
    - Nama yang dicetak **miring** (italic) adalah **PUTRI** (cth: `Kelas 7 PUTRI`, `Kelas 8 PUTRI`, dst).
- **Begitu seterusnya sampai Kelas 12 PUTRA dan Kelas 12 PUTRI.**
