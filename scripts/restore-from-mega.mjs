#!/usr/bin/env node
/**
 * Skrip Restore Otomatis Backup Mega.nz -> Supabase (Santriva Utama & Santri-Bayar)
 *
 * Fitur:
 * - Langsung membaca file .json.gz (TIDAK perlu ekstrak WinRAR/7-Zip manual!)
 * - Otomatis mendeteksi folder Bulanan_Full (31 tabel) vs Mingguan_Keuangan (7 tabel)
 * - Memverifikasi SHA-256 checksum terhadap manifest_*.json.gz (jika tersedia)
 * - Mengikuti urutan Foreign Key yang aman (tabel master dulu, lalu transaksi)
 * - Mendukung --dry-run (cek aman tanpa mengubah database) dan --only <tabel1,tabel2>
 *
 * Contoh pakai (PowerShell):
 *   $env:SUPABASE_SECRET_KEY = "sb_secret_...UTAMA"
 *   $env:BAYAR_SECRET_KEY    = "sb_secret_...BAYAR"
 *   node scripts/restore-from-mega.mjs --dir "D:\restore\2026-12" --dry-run
 *   node scripts/restore-from-mega.mjs --dir "D:\restore\2026-12"
 *   node scripts/restore-from-mega.mjs --dir "D:\restore\2026-12-21" --scope finance
 *   node scripts/restore-from-mega.mjs --dir "D:\restore\2026-12" --only bayar_bills,bayar_payments
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// Urutan restore yang aman terhadap relasi Foreign Key
const RESTORE_PLAN = [
  // === 1. SANTRIVA UTAMA: MASTER & SISTEM ===
  { key: 'master_role', db: 'main', table: 'master_role', prefix: 'master_role_', folder: '02_Database_Master_dan_Sistem' },
  { key: 'pengguna', db: 'main', table: 'pengguna', prefix: 'pengguna_', folder: '02_Database_Master_dan_Sistem' },
  { key: 'manage_users', db: 'main', table: 'manage_users', prefix: 'manage_users_', folder: '02_Database_Master_dan_Sistem' },
  { key: 'santri', db: 'main', table: 'santri', prefix: 'santri_', folder: '02_Database_Master_dan_Sistem' },
  { key: 'academic_settings', db: 'main', table: 'academic_settings', prefix: 'academic_settings_', folder: '02_Database_Master_dan_Sistem', conflict: 'setting_key' },
  { key: 'app_settings', db: 'main', table: 'app_settings', prefix: 'app_settings_', folder: '02_Database_Master_dan_Sistem', conflict: 'setting_key' },

  // === 2. SANTRIVA UTAMA: AKADEMIK & KBM ===
  { key: 'master_guru', db: 'main', table: 'master_guru', prefix: 'master_guru_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'master_guru_mapel', db: 'main', table: 'master_guru_mapel', prefix: 'master_guru_mapel_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'jadwal_pelajaran', db: 'main', table: 'jadwal_pelajaran', prefix: 'jadwal_pelajaran_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'absensi_guru', db: 'main', table: 'absensi_guru', prefix: 'absensi_guru_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'izin_guru', db: 'main', table: 'izin_guru', prefix: 'izin_guru_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'kbm_agenda_hari', db: 'main', table: 'kbm_agenda_hari', prefix: 'kbm_agenda_hari_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'kbm_santri_split', db: 'main', table: 'kbm_santri_split', prefix: 'kbm_santri_split_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'kbm_absensi', db: 'main', table: 'kbm_absensi', prefix: 'kbm_absensi_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'nilai_pelajaran', db: 'main', table: 'nilai_pelajaran', prefix: 'nilai_pelajaran_', folder: '03_Database_Akademik_dan_KBM' },
  { key: 'raport_semester', db: 'main', table: 'raport_semester', prefix: 'raport_semester_', folder: '03_Database_Akademik_dan_KBM' },

  // === 3. SANTRIVA UTAMA: KESANTRIAN, TAKZIRAN, PERIZINAN, PENGAJUAN & LOG ===
  { key: 'master_jenis', db: 'main', table: 'master_jenis', prefix: 'master_jenis_', folder: '04_Database_Kesantrian_dan_Takziran' },
  { key: 'log_pelanggaran', db: 'main', table: 'log_pelanggaran', prefix: 'log_pelanggaran_', folder: '04_Database_Kesantrian_dan_Takziran', unwrapKey: 'rows' },
  { key: 'santri_catatan', db: 'main', table: 'santri_catatan', prefix: 'santri_catatan_', folder: '04_Database_Kesantrian_dan_Takziran' },
  { key: 'santri_prestasi', db: 'main', table: 'santri_prestasi', prefix: 'santri_prestasi_', folder: '04_Database_Kesantrian_dan_Takziran' },
  { key: 'perizinan_pulang', db: 'main', table: 'perizinan_pulang', prefix: 'perizinan_pulang_', folder: '04_Database_Kesantrian_dan_Takziran' },
  { key: 'pengajuan_santri', db: 'main', table: 'pengajuan_santri', prefix: 'pengajuan_santri_', folder: '02_Database_Master_dan_Sistem' },
  { key: 'pengaduan_wali', db: 'main', table: 'pengaduan_wali', prefix: 'pengaduan_wali_', folder: '02_Database_Master_dan_Sistem' },
  { key: 'user_activity_logs', db: 'main', table: 'user_activity_logs', prefix: 'user_activity_logs_', folder: '02_Database_Master_dan_Sistem' },

  // === 4. PEMBAYARAN & KEUANGAN (SANTRI-BAYAR + SANTRIVA TAGIHAN) ===
  { key: 'bayar_user_roles', db: 'bayar', table: 'user_roles', prefix: 'bayar_user_roles_', folder: '05_Database_Pembayaran_Full', finance: true },
  { key: 'bayar_bendahara', db: 'bayar', table: 'bendahara', prefix: 'bayar_bendahara_', folder: '05_Database_Pembayaran_Full', finance: true },
  { key: 'bayar_santri', db: 'bayar', table: 'santri', prefix: 'bayar_santri_', folder: '05_Database_Pembayaran_Full', finance: true },
  { key: 'bayar_tagihan_rutin', db: 'bayar', table: 'tagihan_rutin', prefix: 'bayar_tagihan_rutin_', folder: '05_Database_Pembayaran_Full', finance: true },
  { key: 'bayar_bills', db: 'bayar', table: 'bills', prefix: 'bayar_bills_', folder: '05_Database_Pembayaran_Full', finance: true },
  { key: 'bayar_payments', db: 'bayar', table: 'payments', prefix: 'bayar_payments_', folder: '05_Database_Pembayaran_Full', finance: true },
  { key: 'santri_tagihan', db: 'main', table: 'santri_tagihan', prefix: 'santri_tagihan_', folder: '05_Database_Pembayaran_Full', finance: true }
];

function parseArgs(argv) {
  const args = { dir: '', scope: 'auto', only: [], dryRun: false, batch: 500 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir' && argv[i + 1]) args.dir = argv[++i];
    else if (a === '--scope' && argv[i + 1]) args.scope = argv[++i];
    else if (a === '--only' && argv[i + 1]) args.only = argv[++i].split(',').map(s => s.trim()).filter(Boolean);
    else if (a === '--batch' && argv[i + 1]) args.batch = Math.max(50, Number(argv[++i]) || 500);
    else if (a === '--dry-run') args.dryRun = true;
  }
  return args;
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function readJsonOrGz(filePath) {
  const rawBuf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(rawBuf).digest('hex');
  const text = filePath.endsWith('.gz') ? zlib.gunzipSync(rawBuf).toString('utf8') : rawBuf.toString('utf8');
  return { data: JSON.parse(text), sha256, bytes: rawBuf.length };
}

function findMatchingFile(allFiles, item) {
  const candidates = allFiles.filter(f => {
    const base = path.basename(f);
    if (!base.endsWith('.json') && !base.endsWith('.json.gz')) return false;
    return base.startsWith(item.prefix) || base === `${item.key}.json` || base === `${item.key}.json.gz` || base === `${item.table}.json` || base === `${item.table}.json.gz`;
  });
  // Prioritaskan .json.gz jika ada, atau cocokkan tepat
  return candidates.find(f => f.endsWith('.json.gz')) || candidates[0] || null;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.dir) {
    console.error('Penggunaan: node scripts/restore-from-mega.mjs --dir "D:\\restore\\2026-12" [--scope full|finance] [--only tabel1,tabel2] [--dry-run]');
    process.exit(1);
  }

  const rootDir = path.resolve(args.dir);
  if (!fs.existsSync(rootDir)) {
    console.error(`Folder tidak ditemukan: ${rootDir}`);
    process.exit(1);
  }

  const allFiles = walkFiles(rootDir);
  const manifestFile = allFiles.find(f => /^manifest_.*\.json(\.gz)?$/i.test(path.basename(f)));
  let manifest = null;
  if (manifestFile) {
    try {
      manifest = readJsonOrGz(manifestFile).data;
      console.log(`Manifest terbaca: ${path.basename(manifestFile)} (scope=${manifest.scope || 'full'}, period=${manifest.period || manifest.month || '-'})`);
    } catch (e) {
      console.warn(`Peringatan: gagal membaca manifest (${e.message})`);
    }
  }

  const detectedScope =
    args.scope !== 'auto'
      ? args.scope
      : manifest?.scope === 'finance' || fs.existsSync(path.join(rootDir, '02_Database_Keuangan'))
        ? 'finance'
        : 'full';

  console.log(`\n=== SANTRIVA RESTORE (${args.dryRun ? 'DRY-RUN / UJI COBA AMAN' : 'EKSEKUSI LIVE'}) ===`);
  console.log(`Folder : ${rootDir}`);
  console.log(`Scope  : ${detectedScope}`);
  if (args.only.length) console.log(`Filter : ${args.only.join(', ')}`);

  let plan = RESTORE_PLAN.filter(item => (detectedScope === 'finance' ? Boolean(item.finance) : true));
  if (args.only.length > 0) {
    const set = new Set(args.only.map(s => s.toLowerCase()));
    plan = RESTORE_PLAN.filter(item => set.has(item.key.toLowerCase()) || set.has(item.table.toLowerCase()));
  }

  const mainUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co').replace(/\/$/, '');
  const mainKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bayarUrl = (process.env.BAYAR_URL || process.env.VITE_BAYAR_SUPABASE_URL || 'https://prvcdssnuuubaitwecki.supabase.co').replace(/\/$/, '');
  const bayarKey = (process.env.BAYAR_SECRET_KEY || process.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY || '').trim();

  const needsMain = plan.some(p => p.db === 'main');
  const needsBayar = plan.some(p => p.db === 'bayar');

  if (!args.dryRun) {
    if (needsMain && !mainKey) {
      console.error('ERROR: SUPABASE_SECRET_KEY (sb_secret_... Santriva Utama) belum diset di environment variable.');
      process.exit(1);
    }
    if (needsBayar && !bayarKey) {
      console.error('ERROR: BAYAR_SECRET_KEY (sb_secret_... Santri-Bayar) belum diset di environment variable.');
      process.exit(1);
    }
  }

  const sbMain = mainKey ? createClient(mainUrl, mainKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  const sbBayar = bayarKey ? createClient(bayarUrl, bayarKey, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

  const manifestShaByName = new Map();
  if (Array.isArray(manifest?.files)) {
    for (const f of manifest.files) {
      manifestShaByName.set(path.basename(f.path), f.sha256);
    }
  }

  let totalRestored = 0;
  const failures = [];

  for (const item of plan) {
    const matched = findMatchingFile(allFiles, item);
    if (!matched) {
      console.log(`- [LEWATI] ${item.key} -> file tidak ditemukan di folder backup`);
      continue;
    }

    let parsed;
    try {
      parsed = readJsonOrGz(matched);
    } catch (e) {
      console.error(`- [GAGAL BACA] ${item.key} (${path.basename(matched)}): ${e.message}`);
      failures.push(`${item.key}: gagal ekstrak/parse (${e.message})`);
      continue;
    }

    const expectedSha = manifestShaByName.get(path.basename(matched));
    if (expectedSha && expectedSha !== parsed.sha256) {
      console.error(`- [CHECKSUM TIDAK COCOK] ${path.basename(matched)}! File mungkin rusak saat download.`);
      failures.push(`${item.key}: SHA-256 tidak cocok dengan manifest`);
      continue;
    }

    let rows = parsed.data;
    if (item.unwrapKey && rows && !Array.isArray(rows) && Array.isArray(rows[item.unwrapKey])) {
      rows = rows[item.unwrapKey];
    }
    if (!Array.isArray(rows)) {
      console.warn(`- [LEWATI] ${item.key}: isi JSON bukan array`);
      continue;
    }

    const expectedCount = manifest?.counts?.[item.key];
    const shaBadge = expectedSha ? 'SHA256 OK' : 'no-manifest';

    if (args.dryRun) {
      console.log(`- [DRY-RUN] ${item.db.toUpperCase()}.${item.table} <- ${path.basename(matched)} (${rows.length} baris${expectedCount != null ? `, manifest=${expectedCount}` : ''}, ${shaBadge})`);
      totalRestored += rows.length;
      continue;
    }

    if (rows.length === 0) {
      console.log(`- [KOSONG] ${item.db.toUpperCase()}.${item.table} (0 baris)`);
      continue;
    }

    const client = item.db === 'bayar' ? sbBayar : sbMain;
    try {
      for (let i = 0; i < rows.length; i += args.batch) {
        const chunk = rows.slice(i, i + args.batch);
        const opts = item.conflict ? { onConflict: item.conflict } : undefined;
        const { error } = await client.from(item.table).upsert(chunk, opts);
        if (error) throw new Error(error.message);
      }
      totalRestored += rows.length;
      console.log(`- [OK] ${item.db.toUpperCase()}.${item.table}: ${rows.length} baris berhasil di-restore (${shaBadge})`);
    } catch (err) {
      console.error(`- [GAGAL] ${item.db.toUpperCase()}.${item.table}: ${err.message}`);
      failures.push(`${item.db}.${item.table}: ${err.message}`);
    }
  }

  console.log('\n========================================');
  console.log(`Total baris diproses : ${totalRestored}`);
  console.log(`Jumlah error         : ${failures.length}`);
  if (failures.length > 0) {
    console.error('Daftar kegagalan:');
    failures.forEach(f => console.error('  * ' + f));
    process.exit(1);
  }
  console.log(args.dryRun ? 'Dry-run selesai! Jalankan ulang tanpa --dry-run untuk eksekusi nyata.' : 'Restore selesai dengan sukses!');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
