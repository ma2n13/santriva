/// <reference types="node" />
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Storage } from 'megajs';
import { metric } from '@vercel/functions';

export interface UploadItem {
  folderPath: string[]; // sub-folder di bawah /Santriva_Backups/YYYY-MM/
  name: string;
  buf: Buffer;
  sha256: string;
}

export interface BackupPayloadSummary {
  month: string;
  targetFolder: string;
  semesterRange: { mulai: string; selesai: string };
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
}

const SANTRIVA_URL = (process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co').replace(/\/$/, '');
const BAYAR_URL = (process.env.VITE_BAYAR_SUPABASE_URL || 'https://prvcdssnuuubaitwecki.supabase.co').replace(/\/$/, '');

export function getMegaEnvStatus(): { ready: boolean; env: MegaEnvStatus } {
  const env: MegaEnvStatus = {
    MEGA_EMAIL: Boolean(process.env.MEGA_EMAIL?.trim()),
    MEGA_PASSWORD: Boolean(process.env.MEGA_PASSWORD?.trim()),
    SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    BAYAR_SUPABASE_SERVICE_ROLE_KEY: Boolean(process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY?.trim())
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
  filter?: { col: string; gte: string; lte: string }
): Promise<any[]> {
  if (!client) return [];
  const all: any[] = [];
  const pageSize = 1000;
  let from = 0;

  while (from < 50_000) {
    let q = client.from(table).select('*').range(from, from + pageSize - 1);
    if (filter) {
      q = q.gte(filter.col, filter.gte).lte(filter.col, filter.lte);
    }
    const { data, error } = await q;
    if (error || !Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

function resolveCurrentSemesterRange(settingsRows: any[]): { mulai: string; selesai: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const configs = settingsRows
    .filter(r => typeof r.setting_key === 'string' && r.setting_key.startsWith('semester_config_'))
    .map(r => r.setting_value)
    .filter(v => v && v.periode_mulai && v.periode_selesai);

  const todayIso = now.toISOString().split('T')[0];
  const matching = configs.find(c => todayIso >= c.periode_mulai && todayIso <= c.periode_selesai);
  if (matching) {
    return { mulai: matching.periode_mulai, selesai: matching.periode_selesai };
  }
  if (m >= 7) {
    return { mulai: `${y}-07-01`, selesai: `${y}-12-31` };
  }
  return { mulai: `${y}-01-01`, selesai: `${y}-06-30` };
}

function safeFileSegment(str: string): string {
  return (
    String(str || 'Umum')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Umum'
  );
}

function buildPrintableHtml(title: string, subtitle: string, headers: string[], rows: string[][]): string {
  const esc = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>${esc(title)}</title>
<style>@page{size:A4 portrait;margin:12mm}body{font-family:system-ui,sans-serif;color:#0f172a;margin:0}h1{font-size:15px;color:#064e3b;margin:0}p{font-size:11px;color:#475569;margin:4px 0 10px}table{width:100%;border-collapse:collapse;font-size:10px}th{background:#064e3b;color:#fff;padding:5px;border:1px solid #065f46}td{padding:4px 5px;border:1px solid #e2e8f0}tr:nth-child(even){background:#f8fafc}</style>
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

function buildInlineRestoreGuide(monthStr: string, sem: { mulai: string; selesai: string }): string {
  return `# Panduan Restore Backup Santriva (${monthStr}) dari Mega.nz ke Supabase

Rentang Semester Takziran: ${sem.mulai} s.d. ${sem.selesai}

## Struktur Folder Backup Ini
- 00_Panduan_dan_Manifest/       -> Manifest checksum & panduan ini
- 01_PDF_Laporan/                -> Dokumen HTML siap cetak PDF (buka di Chrome -> Ctrl+P -> Save as PDF)
  - Absen_Harian_Per_Kelas/      -> Absensi harian tiap kelas selama bulan ${monthStr}
  - Rekap_Absen_Bulanan_${monthStr}.html.gz
  - Raport_Per_Santri/           -> Arsip raport dikelompokkan per kelas
- 02_Database_Absensi/           -> kbm_absensi, kbm_agenda_hari, kbm_santri_split
- 03_Database_Takziran_Semester/ -> log_pelanggaran (1 semester) & master_jenis
- 04_Database_Raport_Nilai/      -> raport_semester & nilai_pelajaran
- 05_Database_Pembayaran_Full/   -> Seluruh tabel santri-bayar (santri, bills, payments) + santri_tagihan

## Langkah Cepat Restore ke Supabase
1. Unduh folder ${monthStr} dari Mega.nz lalu ekstrak file .gz (7-Zip / WinRAR / gunzip).
2. Siapkan Secret Key (sb_secret_... atau service_role) dari Supabase Dashboard -> Settings -> API Keys.
3. Restore tabel master lebih dulu (santri, master_jenis), lalu tabel transaksi (kbm_agenda_hari -> kbm_absensi, log_pelanggaran, nilai_pelajaran -> raport_semester, bills -> payments) menggunakan upsert batch 500 baris.
4. Cocokkan jumlah baris di Supabase dengan manifest_${monthStr}.json.
`;
}

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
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
    return 'Login Mega.nz ditolak karena akun memakai 2FA (Two-Factor Authentication). Nonaktifkan 2FA sementara atau gunakan akun Mega.nz khusus backup tanpa 2FA.';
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
  monthFolder: string,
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
    storage = await new Storage({
      email,
      password,
      keepalive: false
    }).ready;

    const monthRoot = await ensureMegaFolder(storage.root, ['Santriva_Backups', monthFolder]);
    const dirCache = new Map<string, any>();

    for (const file of files) {
      const dirKey = file.folderPath.join('/');
      let targetDir = dirCache.get(dirKey);
      if (!targetDir) {
        targetDir = await ensureMegaFolder(monthRoot, file.folderPath);
        dirCache.set(dirKey, targetDir);
      }

      // Hapus file versi lama dengan nama sama agar folder tidak menumpuk duplikat saat backup manual ulang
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
      // Jeda singkat 350ms antar file untuk antisipasi rate-limit transfer Mega.nz
      await sleep(350);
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

export async function runMonthlyMegaBackup(targetMonth?: string): Promise<BackupPayloadSummary> {
  const now = new Date();
  const validMonth = targetMonth && /^\d{4}-\d{2}$/.test(targetMonth) ? targetMonth : null;
  const monthStr = validMonth || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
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

  const [
    academicSettings,
    kbmAbsensiMonth,
    kbmAgenda,
    kbmSplit,
    masterJenis,
    raportSemester,
    nilaiPelajaran,
    bayarSantri,
    bayarBills,
    bayarPayments,
    bayarTagihan
  ] = await Promise.all([
    fetchTablePaginated(santrivaClient, 'academic_settings'),
    fetchTablePaginated(santrivaClient, 'kbm_absensi', { col: 'tgl', gte: monthStart, lte: monthEnd }),
    fetchTablePaginated(santrivaClient, 'kbm_agenda_hari', { col: 'tgl', gte: monthStart, lte: monthEnd }),
    fetchTablePaginated(santrivaClient, 'kbm_santri_split'),
    fetchTablePaginated(santrivaClient, 'master_jenis'),
    fetchTablePaginated(santrivaClient, 'raport_semester'),
    fetchTablePaginated(santrivaClient, 'nilai_pelajaran'),
    fetchTablePaginated(bayarClient, 'santri'),
    fetchTablePaginated(bayarClient, 'bills'),
    fetchTablePaginated(bayarClient, 'payments'),
    fetchTablePaginated(santrivaClient, 'santri_tagihan')
  ]);

  const semesterRange = resolveCurrentSemesterRange(academicSettings);
  const takziranSemester = await fetchTablePaginated(santrivaClient, 'log_pelanggaran', {
    col: 'tgl_melanggar',
    gte: semesterRange.mulai,
    lte: semesterRange.selesai
  });

  const uploadItems: UploadItem[] = [];
  const pushGz = (folderPath: string[], name: string, content: string) => {
    const { buf, sha256 } = gzipWithChecksum(content);
    uploadItems.push({ folderPath, name, buf, sha256 });
  };

  // =========================================================================
  // 01_PDF_Laporan/Absen_Harian_Per_Kelas/
  // =========================================================================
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

  // 01_PDF_Laporan/Rekap_Absen_Bulanan_YYYY-MM.html.gz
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

  // 01_PDF_Laporan/Raport_Per_Santri/
  const raportByClass: Record<string, any[]> = {};
  raportSemester.forEach((r: any) => {
    const cls = (r.kelas || 'Umum').trim();
    if (!raportByClass[cls]) raportByClass[cls] = [];
    raportByClass[cls].push(r);
  });
  const raportClasses = Object.keys(raportByClass).sort();
  for (const cls of raportClasses) {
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

  // 02_Database_Absensi/
  pushGz(['02_Database_Absensi'], `kbm_absensi_${monthStr}.json.gz`, JSON.stringify(kbmAbsensiMonth));
  pushGz(['02_Database_Absensi'], `kbm_agenda_hari_${monthStr}.json.gz`, JSON.stringify(kbmAgenda));
  pushGz(['02_Database_Absensi'], `kbm_santri_split_${monthStr}.json.gz`, JSON.stringify(kbmSplit));

  // 03_Database_Takziran_Semester/
  pushGz(
    ['03_Database_Takziran_Semester'],
    `log_pelanggaran_semester_${monthStr}.json.gz`,
    JSON.stringify({ semesterRange, rows: takziranSemester })
  );
  pushGz(['03_Database_Takziran_Semester'], `master_jenis_${monthStr}.json.gz`, JSON.stringify(masterJenis));

  // 04_Database_Raport_Nilai/
  pushGz(['04_Database_Raport_Nilai'], `raport_semester_${monthStr}.json.gz`, JSON.stringify(raportSemester));
  pushGz(['04_Database_Raport_Nilai'], `nilai_pelajaran_${monthStr}.json.gz`, JSON.stringify(nilaiPelajaran));

  // 05_Database_Pembayaran_Full/
  pushGz(['05_Database_Pembayaran_Full'], `bayar_santri_${monthStr}.json.gz`, JSON.stringify(bayarSantri));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_bills_${monthStr}.json.gz`, JSON.stringify(bayarBills));
  pushGz(['05_Database_Pembayaran_Full'], `bayar_payments_${monthStr}.json.gz`, JSON.stringify(bayarPayments));
  pushGz(['05_Database_Pembayaran_Full'], `santri_tagihan_${monthStr}.json.gz`, JSON.stringify(bayarTagihan));

  // 00_Panduan_dan_Manifest/
  const counts = {
    kbm_absensi: kbmAbsensiMonth.length,
    kbm_agenda_hari: kbmAgenda.length,
    takziran_semester: takziranSemester.length,
    raport_semester: raportSemester.length,
    nilai_pelajaran: nilaiPelajaran.length,
    bayar_santri: bayarSantri.length,
    bayar_bills: bayarBills.length,
    bayar_payments: bayarPayments.length,
    santri_tagihan: bayarTagihan.length
  };

  const guideText = buildInlineRestoreGuide(monthStr, semesterRange);
  const guidePlain = plainWithChecksum(guideText);
  uploadItems.unshift({
    folderPath: ['00_Panduan_dan_Manifest'],
    name: 'PANDUAN_RESTORE_MEGA_KE_SUPABASE.md',
    buf: guidePlain.buf,
    sha256: guidePlain.sha256
  });

  const manifestObj = {
    month: monthStr,
    semesterRange,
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
    name: `manifest_${monthStr}.json.gz`,
    buf: manifestGz.buf,
    sha256: manifestGz.sha256
  });

  const megaRes = await uploadFilesToMegaWithRateLimit(monthStr, uploadItems);
  const allWarnings = [...preWarnings, ...megaRes.warnings];
  const totalBytes = uploadItems.reduce((acc, f) => acc + f.buf.length, 0);

  metric('monthly_mega_backup.runs', 1, { outcome: megaRes.uploaded ? 'success' : 'partial' });

  return {
    month: monthStr,
    targetFolder: `/Santriva_Backups/${monthStr}/`,
    semesterRange,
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
