/// <reference types="node" />
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Storage } from 'megajs';
import { metric } from '@vercel/functions';

export type BackupScope = 'full' | 'finance';

export interface UploadItem {
  folderPath: string[]; // sub-folder di bawah root backup
  name: string;
  buf: Buffer;
  sha256: string;
}

export interface BackupPayloadSummary {
  scope: BackupScope;
  period: string; // YYYY-MM untuk full bulanan, YYYY-MM-DD untuk mingguan keuangan
  month: string; // kompatibilitas UI
  targetFolder: string;
  counts: Record<string, number>;
  filesUploaded: Array<{ path: string; bytes: number; sha256: string }>;
  totalBytes: number;
  megaUploaded: boolean;
  warnings: string[];
  generatedAt: string;
}

export interface MegaEnvStatus {
  MEGA_EMAIL: boolean;
  MEGA_PASSWORD: boolean;
  SUPABASE_SERVICE_ROLE_KEY: boolean;
  BAYAR_SUPABASE_SERVICE_ROLE_KEY: boolean;
  MEGA_TOTP_SECRET: boolean;
}

const SANTRIVA_URL = (process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co').replace(/\/$/, '');
const BAYAR_URL = (process.env.VITE_BAYAR_SUPABASE_URL || 'https://prvcdssnuuubaitwecki.supabase.co').replace(/\/$/, '');

export function getMegaEnvStatus(): { ready: boolean; env: MegaEnvStatus } {
  const env: MegaEnvStatus = {
    MEGA_EMAIL: Boolean(process.env.MEGA_EMAIL?.trim()),
    MEGA_PASSWORD: Boolean(process.env.MEGA_PASSWORD?.trim()),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    BAYAR_SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY?.trim()),
    MEGA_TOTP_SECRET: Boolean(process.env.MEGA_TOTP_SECRET?.trim())
  };
  return {
    ready: env.MEGA_EMAIL && env.MEGA_PASSWORD && env.SUPABASE_SERVICE_ROLE_KEY,
    env
  };
}

function createServerSupabase(url: string, key: string): SupabaseClient | null {
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

async function fetchTablePaginated(
  client: SupabaseClient | null,
  table: string,
  filter?: { col: string; gte: string; lte: string },
  warnings?: string[]
): Promise<any[]> {
  if (!client) {
    warnings?.push(`Client Supabase tidak tersedia untuk tabel "${table}".`);
    return [];
  }
  const all: any[] = [];
  const pageSize = 1000;
  let from = 0;

  while (from < 200_000) {
    let q = client.from(table).select('*').range(from, from + pageSize - 1);
    if (filter) {
      q = q.gte(filter.col, filter.gte).lte(filter.col, filter.lte);
    }
    const { data, error } = await q;
    if (error) {
      warnings?.push(`Gagal menarik tabel "${table}" (offset ${from}): ${error.message}`);
      break;
    }
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

function safeFileSegment(str: string): string {
  return (
    String(str || 'Umum')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Umum'
  );
}

function formatRupiah(amount: number): string {
  const n = Number(amount) || 0;
  return `Rp ${n.toLocaleString('id-ID')}`;
}

function buildPrintableHtml(title: string, subtitle: string, headers: string[], rows: string[][]): string {
  const esc = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>${esc(title)}</title>
<style>@page{size:A4 portrait;margin:12mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}h1{font-size:15px;color:#064e3b;margin:0}p{font-size:11px;color:#475569;margin:4px 0 10px}table{width:100%;border-collapse:collapse;font-size:10px}th{background:#064e3b;color:#fff;padding:5px;border:1px solid #065f46;text-align:left}td{padding:4px 5px;border:1px solid #e2e8f0}tr:nth-child(even){background:#f8fafc}</style>
</head><body><h1>${esc(title)}</h1><p>${esc(subtitle)}</p><table><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
}

function gzipWithChecksum(content: string | Buffer): { buf: Buffer; sha256: string } {
  const raw = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
  const buf = zlib.gzipSync(raw, { level: 9 });
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return { buf, sha256 };
}

function plainWithChecksum(content: string): { buf: Buffer; sha256: string } {
  const buf = Buffer.from(content, 'utf8');
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return { buf, sha256 };
}

function buildFullRestoreGuide(monthStr: string): string {
  return `# Panduan Restore FULL Database Santriva (${monthStr}) dari Mega.nz ke Supabase

Backup ini berisi **KESELURUHAN DATABASE** Santriva Utama dan Santri-Bayar (backup bulanan).

## Struktur Folder (/Santriva_Backups/Bulanan_Full/${monthStr}/)
- 00_Panduan_dan_Manifest/             -> Manifest checksum & panduan ini
- 01_PDF_Laporan/                      -> Dokumen HTML siap cetak PDF (ekstrak .gz -> buka di Chrome -> Ctrl+P -> Save as PDF)
- 02_Database_Master_dan_Sistem/       -> santri, pengguna, master_role, manage_users, pengajuan_santri, pengaduan_wali, academic_settings, app_settings, user_activity_logs
- 03_Database_Akademik_dan_KBM/        -> master_guru, master_guru_mapel, jadwal_pelajaran, absensi_guru, izin_guru, kbm_absensi (FULL), kbm_agenda_hari (FULL), kbm_santri_split, nilai_pelajaran, raport_semester
- 04_Database_Kesantrian_dan_Takziran/ -> master_jenis, log_pelanggaran (FULL), santri_catatan, santri_prestasi, perizinan_pulang
- 05_Database_Pembayaran_Full/         -> bayar_santri, bayar_tagihan_rutin, bayar_bills, bayar_payments, bayar_bendahara, bayar_user_roles, santri_tagihan

## JALAN PINTAS #1 (Paling Mudah - Pakai Prompt AI / Antigravity)
Unduh folder ${monthStr} ke D:\\restore-santriva\\${monthStr} lalu kirim prompt ini ke Antigravity:
"Tolong bantu restore FULL database Santriva dari D:\\restore-santriva\\${monthStr} menggunakan scripts/restore-from-mega.mjs. Jalankan --dry-run dulu untuk verifikasi SHA-256 & jumlah baris, lalu tunggu konfirmasi saya sebelum eksekusi live."

## JALAN PINTAS #2 (1 Perintah PowerShell - Tanpa Ekstrak .gz Manual)
Jalankan di folder proyek d:\\Project\\santriva:
  $env:SUPABASE_SECRET_KEY = "sb_secret_KEY_UTAMA"
  $env:BAYAR_SECRET_KEY    = "sb_secret_KEY_BAYAR"
  node scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${monthStr}" --dry-run
  node scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${monthStr}" --scope full

## JALAN PINTAS #3 (Verifikasi & Reset Sequence di Supabase SQL Editor)
Lihat kumpulan Query SQL lengkap (audit baris, import SQL langsung, reset sequence) di file:
docs/PANDUAN_RESTORE_MEGA_KE_SUPABASE.md
`;
}

function buildFinanceRestoreGuide(dateStr: string): string {
  return `# Panduan Restore Backup Mingguan Keuangan Santriva (${dateStr})

Backup ini khusus berisi **seluruh database pembayaran & keuangan** (otomatis tiap hari Minggu pukul 02:00 WIB).

## Struktur Folder (/Santriva_Backups/Mingguan_Keuangan/${dateStr}/)
- 00_Panduan_dan_Manifest/   -> manifest_keuangan_${dateStr}.json.gz & panduan ini
- 01_Laporan_Keuangan/       -> Ringkasan_Keuangan_${dateStr}.html.gz (ekstrak -> Chrome -> Ctrl+P -> Save as PDF)
- 02_Database_Keuangan/      -> bayar_santri, bayar_tagihan_rutin, bayar_bills, bayar_payments, bayar_bendahara, bayar_user_roles, santri_tagihan

## JALAN PINTAS #1 (Prompt AI / Antigravity)
Unduh folder ${dateStr} ke D:\\restore-santriva\\${dateStr} lalu kirim prompt:
"Tolong bantu restore KHUSUS keuangan Santriva dari D:\\restore-santriva\\${dateStr} menggunakan scripts/restore-from-mega.mjs --scope finance. Jalankan --dry-run dulu untuk cek SHA-256 & jumlah baris."

## JALAN PINTAS #2 (1 Perintah PowerShell)
  $env:SUPABASE_SECRET_KEY = "sb_secret_KEY_UTAMA"
  $env:BAYAR_SECRET_KEY    = "sb_secret_KEY_BAYAR"
  node scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${dateStr}" --scope finance --dry-run
  node scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${dateStr}" --scope finance

## JALAN PINTAS #3 (Query Audit Cepat di Supabase SQL Editor Santri-Bayar)
  SELECT 'santri' AS tabel, count(*) AS baris, NULL::numeric AS nominal FROM public.santri
  UNION ALL SELECT 'bills', count(*), COALESCE(SUM(amount),0) FROM public.bills
  UNION ALL SELECT 'payments', count(*), COALESCE(SUM(amount),0) FROM public.payments;
`;
}

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Membuat kode 2FA 6 digit (TOTP RFC 6238, SHA-1, periode 30 detik) dari kunci rahasia Base32
 * agar akun Mega.nz khusus backup tetap bisa memakai 2FA tanpa input manual.
 */
function generateTotpCode(base32Secret: string, now = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = base32Secret.replace(/[\s=-]/g, '').toUpperCase();
  let bits = '';
  for (const ch of clean) {
    const val = alphabet.indexOf(ch);
    if (val < 0) throw new Error('MEGA_TOTP_SECRET tidak valid (harus format Base32).');
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  const key = Buffer.from(bytes);

  const counter = Math.floor(now / 1000 / 30);
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  msg.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

async function ensureMegaFolder(parent: any, pathSegments: string[]): Promise<any> {
  let curr = parent;
  for (const seg of pathSegments) {
    let next = curr.children?.find((c: any) => c.directory && c.name === seg);
    if (!next) {
      next = await curr.mkdir(seg);
    }
    curr = next;
  }
  return curr;
}

function formatMegaError(err: any): string {
  const msg = String(err?.message || err || 'Kesalahan tidak diketahui');
  const lower = msg.toLowerCase();
  if (lower.includes('emfa') || lower.includes('2fa') || lower.includes('second factor') || lower.includes('mfa')) {
    return 'Login Mega.nz membutuhkan kode 2FA. Isi Environment Variable MEGA_TOTP_SECRET di Vercel dengan kunci rahasia 2FA (teks seed saat mengaktifkan 2FA di Mega.nz), lalu Redeploy.';
  }
  if (lower.includes('eblocked') || lower.includes('blocked') || lower.includes('locked') || lower.includes('-16')) {
    return 'Akun Mega.nz sedang DIKUNCI oleh MEGA demi keamanan. Buka email dari MEGA, klik Unlock, ganti password baru, lalu perbarui MEGA_PASSWORD di Vercel dan Redeploy.';
  }
  if (lower.includes('enoent') || lower.includes('invalid email') || lower.includes('invalid password') || lower.includes('eargs')) {
    return 'Email atau password Mega.nz (MEGA_EMAIL / MEGA_PASSWORD) di Vercel salah atau belum sesuai.';
  }
  if (lower.includes('econfirm') || lower.includes('verify')) {
    return 'Akun Mega.nz belum diverifikasi emailnya. Buka inbox email Mega.nz dan klik link verifikasi terlebih dahulu.';
  }
  if (lower.includes('509') || lower.includes('overquota') || lower.includes('bandwidth')) {
    return 'Kuota penyimpanan atau batas transfer Mega.nz sedang penuh (HTTP 509 / Overquota).';
  }
  return msg;
}

async function uploadFilesToMegaWithRateLimit(
  rootPathSegments: string[],
  files: UploadItem[]
): Promise<{ uploaded: boolean; uploadedCount: number; warnings: string[] }> {
  const email = process.env.MEGA_EMAIL?.trim();
  const password = process.env.MEGA_PASSWORD?.trim();
  const warnings: string[] = [];

  if (!email || !password) {
    warnings.push(
      'Environment variable MEGA_EMAIL dan/atau MEGA_PASSWORD belum diisi di Vercel Dashboard (Settings -> Environment Variables), lalu lakukan Redeploy.'
    );
    return { uploaded: false, uploadedCount: 0, warnings };
  }

  let storage: Storage | null = null;
  let uploadedCount = 0;

  try {
    const totpSecret = process.env.MEGA_TOTP_SECRET?.trim();
    storage = await new Storage({
      email,
      password,
      keepalive: false,
      ...(totpSecret ? { secondFactorCode: generateTotpCode(totpSecret) } : {})
    }).ready;

    const baseRoot = await ensureMegaFolder(storage.root, rootPathSegments);
    const dirCache = new Map<string, any>();

    for (const file of files) {
      const dirKey = file.folderPath.join('/');
      let targetDir = dirCache.get(dirKey);
      if (!targetDir) {
        targetDir = await ensureMegaFolder(baseRoot, file.folderPath);
        dirCache.set(dirKey, targetDir);
      }

      try {
        const existing = targetDir.children?.find((c: any) => !c.directory && c.name === file.name);
        if (existing && typeof existing.delete === 'function') {
          await existing.delete(true);
        }
      } catch {
        // lanjutkan upload meski penghapusan versi lama gagal
      }

      let attempt = 0;
      let ok = false;
      while (attempt < 3 && !ok) {
        attempt++;
        try {
          await targetDir.upload({ name: file.name, size: file.buf.length }, file.buf).complete;
          ok = true;
          uploadedCount++;
        } catch (err: any) {
          const msg = String(err?.message || err);
          if (
            attempt < 3 &&
            (msg.includes('509') || msg.toLowerCase().includes('bandwidth') || msg.toLowerCase().includes('overquota'))
          ) {
            await sleep(2500 * attempt);
            continue;
          }
          warnings.push(`Gagal unggah ${dirKey}/${file.name} ke Mega.nz: ${formatMegaError(err)}`);
          break;
        }
      }
      // Jeda 250ms antar file untuk menjaga kecepatan sekaligus menghindari rate-limit Mega.nz
      await sleep(250);
    }

    return { uploaded: uploadedCount === files.length && warnings.length === 0, uploadedCount, warnings };
  } catch (err: any) {
    warnings.push(`Gagal login/terhubung ke Mega.nz: ${formatMegaError(err)}`);
    return { uploaded: false, uploadedCount, warnings };
  } finally {
    if (storage) {
      try {
        await storage.close();
      } catch {
        // abaikan error penutupan koneksi
      }
    }
  }
}

function getJakartaDateString(date = new Date()): string {
  // Format YYYY-MM-DD pada zona waktu Asia/Jakarta (UTC+7)
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

/**
 * 1. BACKUP BULANAN — KESELURUHAN DATABASE (Santriva Utama + Santri-Bayar + Laporan HTML/PDF)
 *    Disimpan ke: /Santriva_Backups/Bulanan_Full/YYYY-MM/
 */
export async function runMonthlyMegaBackup(targetMonth?: string): Promise<BackupPayloadSummary> {
  const now = new Date();
  const validMonth = targetMonth && /^\d{4}-\d{2}$/.test(targetMonth) ? targetMonth : null;
  const monthStr = validMonth || getJakartaDateString(now).slice(0, 7);
  const [yNum, mNum] = monthStr.split('-').map(Number);
  const monthStart = `${monthStr}-01`;
  const lastDay = new Date(yNum, mNum, 0).getDate();
  const monthEnd = `${monthStr}-${String(lastDay).padStart(2, '0')}`;

  const santrivaKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  const bayarKey =
    process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.VITE_BAYAR_SUPABASE_ANON_KEY?.trim() || '';

  const preWarnings: string[] = [];
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    preWarnings.push('SUPABASE_SERVICE_ROLE_KEY belum diset di Vercel (menggunakan kunci fallback terbatas).');
  }
  if (!process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    preWarnings.push('BAYAR_SUPABASE_SERVICE_ROLE_KEY belum diset di Vercel (backup Santri-Bayar mungkin terbatas oleh RLS).');
  }

  const santrivaClient = createServerSupabase(SANTRIVA_URL, santrivaKey);
  const bayarClient = createServerSupabase(BAYAR_URL, bayarKey);

  // Tarik seluruh tabel Master & Sistem (Santriva Utama)
  const [
    santriAll,
    penggunaAll,
    masterRoleAll,
    manageUsersAll,
    pengajuanSantriAll,
    pengaduanWaliAll,
    academicSettingsAll,
    appSettingsAll,
    userActivityLogsAll
  ] = await Promise.all([
    fetchTablePaginated(santrivaClient, 'santri', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'pengguna', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'master_role', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'manage_users', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'pengajuan_santri', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'pengaduan_wali', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'academic_settings', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'app_settings', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'user_activity_logs', undefined, preWarnings)
  ]);

  // Tarik seluruh tabel Akademik & KBM (Santriva Utama)
  const [
    masterGuruAll,
    masterGuruMapelAll,
    jadwalPelajaranAll,
    absensiGuruAll,
    izinGuruAll,
    kbmAbsensiAll,
    kbmAgendaAll,
    kbmSplitAll,
    nilaiPelajaranAll,
    raportSemesterAll
  ] = await Promise.all([
    fetchTablePaginated(santrivaClient, 'master_guru', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'master_guru_mapel', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'jadwal_pelajaran', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'absensi_guru', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'izin_guru', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'kbm_absensi', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'kbm_agenda_hari', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'kbm_santri_split', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'nilai_pelajaran', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'raport_semester', undefined, preWarnings)
  ]);

  // Tarik seluruh tabel Kesantrian, Takziran, Perizinan, & Keuangan (Santriva + Santri-Bayar)
  const [
    masterJenisAll,
    logPelanggaranAll,
    santriCatatanAll,
    santriPrestasiAll,
    perizinanPulangAll,
    santriTagihanAll,
    bayarSantriAll,
    bayarBillsAll,
    bayarPaymentsAll,
    bayarTagihanRutinAll,
    bayarBendaharaAll,
    bayarUserRolesAll
  ] = await Promise.all([
    fetchTablePaginated(santrivaClient, 'master_jenis', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'log_pelanggaran', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'santri_catatan', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'santri_prestasi', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'perizinan_pulang', undefined, preWarnings),
    fetchTablePaginated(santrivaClient, 'santri_tagihan', undefined, preWarnings),
    fetchTablePaginated(bayarClient, 'santri', undefined, preWarnings),
    fetchTablePaginated(bayarClient, 'bills', undefined, preWarnings),
    fetchTablePaginated(bayarClient, 'payments', undefined, preWarnings),
    fetchTablePaginated(bayarClient, 'tagihan_rutin', undefined, preWarnings),
    fetchTablePaginated(bayarClient, 'bendahara', undefined, preWarnings),
    fetchTablePaginated(bayarClient, 'user_roles', undefined, preWarnings)
  ]);

  const uploadItems: UploadItem[] = [];
  const pushGz = (folderPath: string[], name: string, content: string) => {
    const { buf, sha256 } = gzipWithChecksum(content);
    uploadItems.push({ folderPath, name, buf, sha256 });
  };

  // 01_PDF_Laporan/ — Laporan absensi bulan terpilih & arsip raport per kelas
  const kbmAbsensiMonth = kbmAbsensiAll.filter((r: any) => {
    const tgl = String(r.tgl || '');
    return tgl >= monthStart && tgl <= monthEnd;
  });

  const absenByClass: Record<string, any[]> = {};
  kbmAbsensiMonth.forEach((r: any) => {
    const cls = (r.kelas || 'Umum').trim();
    if (!absenByClass[cls]) absenByClass[cls] = [];
    absenByClass[cls].push(r);
  });

  const absenClasses = Object.keys(absenByClass).sort();
  if (absenClasses.length === 0) {
    pushGz(
      ['01_PDF_Laporan', 'Absen_Harian_Per_Kelas'],
      `Absen_Kosong_${monthStr}.html.gz`,
      buildPrintableHtml(`Absensi Harian KBM — ${monthStr}`, 'Belum ada data absensi pada bulan ini.', ['Info'], [['Kosong']])
    );
  } else {
    for (const cls of absenClasses) {
      const rows = absenByClass[cls];
      const html = buildPrintableHtml(
        `Absensi Harian KBM ${cls} — ${monthStr}`,
        `Total ${rows.length} entri jam pelajaran selama bulan ${monthStr}`,
        ['Tanggal', 'Jam', 'Nama Santri', 'Status', 'Penginput'],
        rows.map((r: any) => [r.tgl || '-', String(r.jam_ke || '-'), r.nama_santri || '-', r.status || '-', r.recorded_by || '-'])
      );
      pushGz(['01_PDF_Laporan', 'Absen_Harian_Per_Kelas'], `Absen_${safeFileSegment(cls)}_${monthStr}.html.gz`, html);
    }
  }

  const recapMap: Record<string, { nama: string; kelas: string; H: number; T: number; S: number; I: number; A: number }> = {};
  kbmAbsensiMonth.forEach((r: any) => {
    const k = r.santri_id || r.nama_santri;
    if (!recapMap[k]) recapMap[k] = { nama: r.nama_santri || '-', kelas: r.kelas || '-', H: 0, T: 0, S: 0, I: 0, A: 0 };
    if (r.status === 'H') recapMap[k].H++;
    else if (r.status === 'T') recapMap[k].T++;
    else if (r.status === 'S') recapMap[k].S++;
    else if (r.status === 'I') recapMap[k].I++;
    else if (r.status === 'A') recapMap[k].A++;
  });
  pushGz(
    ['01_PDF_Laporan'],
    `Rekap_Absen_Bulanan_${monthStr}.html.gz`,
    buildPrintableHtml(
      `Rekap Bulanan Absensi KBM — ${monthStr}`,
      `Ringkasan H/T/S/I/A seluruh kelas bulan ${monthStr}`,
      ['Nama Santri', 'Kelas', 'H', 'T', 'S', 'I', 'A', 'Kehadiran %'],
      Object.values(recapMap).map(x => {
        const tot = x.H + x.T + x.S + x.I + x.A;
        const pct = tot > 0 ? Math.round(((x.H + x.T) / tot) * 100) : 100;
        return [x.nama, x.kelas, String(x.H), String(x.T), String(x.S), String(x.I), String(x.A), `${pct}%`];
      })
    )
  );

  const raportByClass: Record<string, any[]> = {};
  raportSemesterAll.forEach((r: any) => {
    const cls = (r.kelas || 'Umum').trim();
    if (!raportByClass[cls]) raportByClass[cls] = [];
    raportByClass[cls].push(r);
  });
  for (const cls of Object.keys(raportByClass).sort()) {
    const list = raportByClass[cls];
    const html = buildPrintableHtml(
      `Arsip Raport Santri ${cls} — Backup ${monthStr}`,
      `Total ${list.length} santri`,
      ['Nama Santri', 'TA / Semester', 'Total Nilai', 'Rata-rata', 'Peringkat', 'Status'],
      list.map((r: any) => [
        r.nama_lengkap || '-',
        `${r.tahun_ajaran || '-'} (${r.semester || '-'})`,
        String(r.total_nilai ?? '-'),
        String(r.rata_rata ?? '-'),
        String(r.peringkat ?? '-'),
        r.status || '-'
      ])
    );
    pushGz(['01_PDF_Laporan', 'Raport_Per_Santri'], `Raport_${safeFileSegment(cls)}_${monthStr}.html.gz`, html);
  }

  // 02_Database_Master_dan_Sistem/
  pushGz(['02_Database_Master_dan_Sistem'], `santri_${monthStr}.json.gz`, JSON.stringify(santriAll));
  pushGz(['02_Database_Master_dan_Sistem'], `pengguna_${monthStr}.json.gz`, JSON.stringify(penggunaAll));
  pushGz(['02_Database_Master_dan_Sistem'], `master_role_${monthStr}.json.gz`, JSON.stringify(masterRoleAll));
  pushGz(['02_Database_Master_dan_Sistem'], `manage_users_${monthStr}.json.gz`, JSON.stringify(manageUsersAll));
  pushGz(['02_Database_Master_dan_Sistem'], `pengajuan_santri_${monthStr}.json.gz`, JSON.stringify(pengajuanSantriAll));
  pushGz(['02_Database_Master_dan_Sistem'], `pengaduan_wali_${monthStr}.json.gz`, JSON.stringify(pengaduanWaliAll));
  pushGz(['02_Database_Master_dan_Sistem'], `academic_settings_${monthStr}.json.gz`, JSON.stringify(academicSettingsAll));
  pushGz(['02_Database_Master_dan_Sistem'], `app_settings_${monthStr}.json.gz`, JSON.stringify(appSettingsAll));
  pushGz(['02_Database_Master_dan_Sistem'], `user_activity_logs_${monthStr}.json.gz`, JSON.stringify(userActivityLogsAll));

  // 03_Database_Akademik_dan_KBM/
  pushGz(['03_Database_Akademik_dan_KBM'], `master_guru_${monthStr}.json.gz`, JSON.stringify(masterGuruAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `master_guru_mapel_${monthStr}.json.gz`, JSON.stringify(masterGuruMapelAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `jadwal_pelajaran_${monthStr}.json.gz`, JSON.stringify(jadwalPelajaranAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `absensi_guru_${monthStr}.json.gz`, JSON.stringify(absensiGuruAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `izin_guru_${monthStr}.json.gz`, JSON.stringify(izinGuruAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `kbm_absensi_full_${monthStr}.json.gz`, JSON.stringify(kbmAbsensiAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `kbm_agenda_hari_full_${monthStr}.json.gz`, JSON.stringify(kbmAgendaAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `kbm_santri_split_${monthStr}.json.gz`, JSON.stringify(kbmSplitAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `nilai_pelajaran_${monthStr}.json.gz`, JSON.stringify(nilaiPelajaranAll));
  pushGz(['03_Database_Akademik_dan_KBM'], `raport_semester_${monthStr}.json.gz`, JSON.stringify(raportSemesterAll));

  // 04_Database_Kesantrian_dan_Takziran/
  pushGz(['04_Database_Kesantrian_dan_Takziran'], `master_jenis_${monthStr}.json.gz`, JSON.stringify(masterJenisAll));
  pushGz(['04_Database_Kesantrian_dan_Takziran'], `log_pelanggaran_full_${monthStr}.json.gz`, JSON.stringify(logPelanggaranAll));
  pushGz(['04_Database_Kesantrian_dan_Takziran'], `santri_catatan_${monthStr}.json.gz`, JSON.stringify(santriCatatanAll));
  pushGz(['04_Database_Kesantrian_dan_Takziran'], `santri_prestasi_${monthStr}.json.gz`, JSON.stringify(santriPrestasiAll));
  pushGz(['04_Database_Kesantrian_dan_Takziran'], `perizinan_pulang_${monthStr}.json.gz`, JSON.stringify(perizinanPulangAll));

  // 05_Database_Pembayaran_Full/
  pushGz(['05_Database_Pembayaran_Full'], `bayar_santri_${monthStr}.json.gz`, JSON.stringify(bayarSantriAll));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_tagihan_rutin_${monthStr}.json.gz`, JSON.stringify(bayarTagihanRutinAll));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_bills_${monthStr}.json.gz`, JSON.stringify(bayarBillsAll));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_payments_${monthStr}.json.gz`, JSON.stringify(bayarPaymentsAll));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_bendahara_${monthStr}.json.gz`, JSON.stringify(bayarBendaharaAll));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_user_roles_${monthStr}.json.gz`, JSON.stringify(bayarUserRolesAll));
  pushGz(['05_Database_Pembayaran_Full'], `santri_tagihan_${monthStr}.json.gz`, JSON.stringify(santriTagihanAll));

  // 00_Panduan_dan_Manifest/
  const counts: Record<string, number> = {
    santri: santriAll.length,
    pengguna: penggunaAll.length,
    master_role: masterRoleAll.length,
    manage_users: manageUsersAll.length,
    pengajuan_santri: pengajuanSantriAll.length,
    pengaduan_wali: pengaduanWaliAll.length,
    academic_settings: academicSettingsAll.length,
    app_settings: appSettingsAll.length,
    user_activity_logs: userActivityLogsAll.length,
    master_guru: masterGuruAll.length,
    master_guru_mapel: masterGuruMapelAll.length,
    jadwal_pelajaran: jadwalPelajaranAll.length,
    absensi_guru: absensiGuruAll.length,
    izin_guru: izinGuruAll.length,
    kbm_absensi: kbmAbsensiAll.length,
    kbm_agenda_hari: kbmAgendaAll.length,
    kbm_santri_split: kbmSplitAll.length,
    nilai_pelajaran: nilaiPelajaranAll.length,
    raport_semester: raportSemesterAll.length,
    master_jenis: masterJenisAll.length,
    log_pelanggaran: logPelanggaranAll.length,
    santri_catatan: santriCatatanAll.length,
    santri_prestasi: santriPrestasiAll.length,
    perizinan_pulang: perizinanPulangAll.length,
    bayar_santri: bayarSantriAll.length,
    bayar_tagihan_rutin: bayarTagihanRutinAll.length,
    bayar_bills: bayarBillsAll.length,
    bayar_payments: bayarPaymentsAll.length,
    bayar_bendahara: bayarBendaharaAll.length,
    bayar_user_roles: bayarUserRolesAll.length,
    santri_tagihan: santriTagihanAll.length
  };

  const guidePlain = plainWithChecksum(buildFullRestoreGuide(monthStr));
  uploadItems.unshift({
    folderPath: ['00_Panduan_dan_Manifest'],
    name: 'PANDUAN_RESTORE_MEGA_KE_SUPABASE.md',
    buf: guidePlain.buf,
    sha256: guidePlain.sha256
  });

  const manifestObj = {
    scope: 'full',
    period: monthStr,
    counts,
    files: uploadItems.map(f => ({
      path: `${f.folderPath.join('/')}/${f.name}`,
      bytes: f.buf.length,
      sha256: f.sha256
    })),
    generatedAt: now.toISOString()
  };
  const manifestGz = gzipWithChecksum(JSON.stringify(manifestObj, null, 2));
  uploadItems.unshift({
    folderPath: ['00_Panduan_dan_Manifest'],
    name: `manifest_full_${monthStr}.json.gz`,
    buf: manifestGz.buf,
    sha256: manifestGz.sha256
  });

  const rootSegments = ['Santriva_Backups', 'Bulanan_Full', monthStr];
  const megaRes = await uploadFilesToMegaWithRateLimit(rootSegments, uploadItems);
  const allWarnings = [...preWarnings, ...megaRes.warnings];
  const totalBytes = uploadItems.reduce((acc, f) => acc + f.buf.length, 0);

  metric('monthly_mega_backup.runs', 1, { scope: 'full', outcome: megaRes.uploaded ? 'success' : 'partial' });

  return {
    scope: 'full',
    period: monthStr,
    month: monthStr,
    targetFolder: `/${rootSegments.join('/')}/`,
    counts,
    filesUploaded: uploadItems.map(f => ({
      path: `${f.folderPath.join('/')}/${f.name}`,
      bytes: f.buf.length,
      sha256: f.sha256
    })),
    totalBytes,
    megaUploaded: megaRes.uploaded,
    warnings: allWarnings,
    generatedAt: now.toISOString()
  };
}

/**
 * 2. BACKUP MINGGUAN — KHUSUS PEMBAYARAN & KEUANGAN (Setiap Hari Minggu 02:00 WIB)
 *    Disimpan ke: /Santriva_Backups/Mingguan_Keuangan/YYYY-MM-DD/
 */
export async function runWeeklyFinanceMegaBackup(targetDate?: string): Promise<BackupPayloadSummary> {
  const now = new Date();
  const validDate = targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate) ? targetDate : null;
  const dateStr = validDate || getJakartaDateString(now);

  const santrivaKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  const bayarKey =
    process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.VITE_BAYAR_SUPABASE_ANON_KEY?.trim() || '';

  const preWarnings: string[] = [];
  if (!process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    preWarnings.push('BAYAR_SUPABASE_SERVICE_ROLE_KEY belum diset di Vercel (backup Santri-Bayar mungkin terbatas oleh RLS).');
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    preWarnings.push('SUPABASE_SERVICE_ROLE_KEY belum diset di Vercel (santri_tagihan mungkin terbatas oleh RLS).');
  }

  const santrivaClient = createServerSupabase(SANTRIVA_URL, santrivaKey);
  const bayarClient = createServerSupabase(BAYAR_URL, bayarKey);

  const [
    bayarSantriAll,
    bayarTagihanRutinAll,
    bayarBillsAll,
    bayarPaymentsAll,
    bayarBendaharaAll,
    bayarUserRolesAll,
    santriTagihanAll
  ] = await Promise.all([
    fetchTablePaginated(bayarClient, 'santri'),
    fetchTablePaginated(bayarClient, 'tagihan_rutin'),
    fetchTablePaginated(bayarClient, 'bills'),
    fetchTablePaginated(bayarClient, 'payments'),
    fetchTablePaginated(bayarClient, 'bendahara'),
    fetchTablePaginated(bayarClient, 'user_roles'),
    fetchTablePaginated(santrivaClient, 'santri_tagihan')
  ]);

  const uploadItems: UploadItem[] = [];
  const pushGz = (folderPath: string[], name: string, content: string) => {
    const { buf, sha256 } = gzipWithChecksum(content);
    uploadItems.push({ folderPath, name, buf, sha256 });
  };

  // 01_Laporan_Keuangan/ — Ringkasan HTML siap cetak PDF
  const totalBillNominal = bayarBillsAll.reduce((acc: number, b: any) => acc + (Number(b.amount ?? b.nominal ?? 0) || 0), 0);
  const totalPayNominal = bayarPaymentsAll.reduce((acc: number, p: any) => acc + (Number(p.amount ?? p.nominal ?? 0) || 0), 0);
  const recentPayments = [...bayarPaymentsAll]
    .sort((a: any, b: any) => String(b.payment_date || b.created_at || '').localeCompare(String(a.payment_date || a.created_at || '')))
    .slice(0, 300);

  const santriNameById = new Map<string, string>();
  bayarSantriAll.forEach((s: any) => {
    if (s.id) santriNameById.set(String(s.id), s.nama || s.nama_lengkap || '-');
  });

  const summaryHtml = buildPrintableHtml(
    `Ringkasan Backup Mingguan Keuangan — ${dateStr}`,
    `Total Santri: ${bayarSantriAll.length} | Tagihan (Bills): ${bayarBillsAll.length} (${formatRupiah(totalBillNominal)}) | Transaksi Pembayaran: ${bayarPaymentsAll.length} (${formatRupiah(totalPayNominal)}) | Santri Tagihan: ${santriTagihanAll.length}`,
    ['Tanggal Bayar', 'Nama Santri', 'Nominal', 'Metode / Keterangan', 'ID Transaksi'],
    recentPayments.map((p: any) => [
      String(p.payment_date || p.created_at || '-').slice(0, 10),
      santriNameById.get(String(p.santri_id || '')) || p.nama_santri || '-',
      formatRupiah(Number(p.amount ?? p.nominal ?? 0)),
      p.method || p.metode || p.notes || p.keterangan || '-',
      String(p.id || '-')
    ])
  );
  pushGz(['01_Laporan_Keuangan'], `Ringkasan_Keuangan_${dateStr}.html.gz`, summaryHtml);

  // 02_Database_Keuangan/
  pushGz(['02_Database_Keuangan'], `bayar_santri_${dateStr}.json.gz`, JSON.stringify(bayarSantriAll));
  pushGz(['02_Database_Keuangan'], `bayar_tagihan_rutin_${dateStr}.json.gz`, JSON.stringify(bayarTagihanRutinAll));
  pushGz(['02_Database_Keuangan'], `bayar_bills_${dateStr}.json.gz`, JSON.stringify(bayarBillsAll));
  pushGz(['02_Database_Keuangan'], `bayar_payments_${dateStr}.json.gz`, JSON.stringify(bayarPaymentsAll));
  pushGz(['02_Database_Keuangan'], `bayar_bendahara_${dateStr}.json.gz`, JSON.stringify(bayarBendaharaAll));
  pushGz(['02_Database_Keuangan'], `bayar_user_roles_${dateStr}.json.gz`, JSON.stringify(bayarUserRolesAll));
  pushGz(['02_Database_Keuangan'], `santri_tagihan_${dateStr}.json.gz`, JSON.stringify(santriTagihanAll));

  const counts: Record<string, number> = {
    bayar_santri: bayarSantriAll.length,
    bayar_tagihan_rutin: bayarTagihanRutinAll.length,
    bayar_bills: bayarBillsAll.length,
    bayar_payments: bayarPaymentsAll.length,
    bayar_bendahara: bayarBendaharaAll.length,
    bayar_user_roles: bayarUserRolesAll.length,
    santri_tagihan: santriTagihanAll.length
  };

  const guidePlain = plainWithChecksum(buildFinanceRestoreGuide(dateStr));
  uploadItems.unshift({
    folderPath: ['00_Panduan_dan_Manifest'],
    name: 'PANDUAN_RESTORE_KEUANGAN.md',
    buf: guidePlain.buf,
    sha256: guidePlain.sha256
  });

  const manifestObj = {
    scope: 'finance',
    period: dateStr,
    totals: {
      totalBillNominal,
      totalPayNominal
    },
    counts,
    files: uploadItems.map(f => ({
      path: `${f.folderPath.join('/')}/${f.name}`,
      bytes: f.buf.length,
      sha256: f.sha256
    })),
    generatedAt: now.toISOString()
  };
  const manifestGz = gzipWithChecksum(JSON.stringify(manifestObj, null, 2));
  uploadItems.unshift({
    folderPath: ['00_Panduan_dan_Manifest'],
    name: `manifest_keuangan_${dateStr}.json.gz`,
    buf: manifestGz.buf,
    sha256: manifestGz.sha256
  });

  const rootSegments = ['Santriva_Backups', 'Mingguan_Keuangan', dateStr];
  const megaRes = await uploadFilesToMegaWithRateLimit(rootSegments, uploadItems);
  const allWarnings = [...preWarnings, ...megaRes.warnings];
  const totalBytes = uploadItems.reduce((acc, f) => acc + f.buf.length, 0);

  metric('weekly_finance_mega_backup.runs', 1, { scope: 'finance', outcome: megaRes.uploaded ? 'success' : 'partial' });

  return {
    scope: 'finance',
    period: dateStr,
    month: dateStr,
    targetFolder: `/${rootSegments.join('/')}/`,
    counts,
    filesUploaded: uploadItems.map(f => ({
      path: `${f.folderPath.join('/')}/${f.name}`,
      bytes: f.buf.length,
      sha256: f.sha256
    })),
    totalBytes,
    megaUploaded: megaRes.uploaded,
    warnings: allWarnings,
    generatedAt: now.toISOString()
  };
}
