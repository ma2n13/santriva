const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const mainUrl = 'https://ubhvbkuwvzxaefcmuoas.supabase.co';
const mainKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViaHZia3V3dnp4YWVmY211b2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzODg0OTEsImV4cCI6MjA5OTk2NDQ5MX0.peQ7fALn_yAnmPQjsV2Xavoe4iux5-Iz-5Om8fViPXA';
const bayarUrl = 'https://prvcdssnuuubaitwecki.supabase.co';
const bayarKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBydmNkc3NudXV1YmFpdHdlY2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODA3OTUsImV4cCI6MjA5MTE1Njc5NX0.yrJQuonwT3WWjpVhvDlQEsOybnAs83HwoAnuBvcQrf4';

const mClient = createClient(mainUrl, mainKey);
const bClient = createClient(bayarUrl, bayarKey);

async function updateSantriViaRpc(santriId, dataUpdates) {
  const { data: sub, error: subErr } = await mClient.from('pengajuan_santri').insert([{
    jenis_pengajuan: 'Update',
    status_pengajuan: 'Menunggu',
    santri_id: santriId,
    data_pengajuan: dataUpdates
  }]).select().single();

  if (subErr || !sub) {
    throw new Error('Gagal buat pengajuan restore: ' + (subErr?.message || 'null'));
  }

  const { data: rpcRes, error: rpcErr } = await mClient.rpc('approve_santri_submission', {
    p_submission_id: sub.id,
    p_final_data: sub.data_pengajuan
  });

  if (rpcErr) {
    throw new Error('Gagal approval RPC restore: ' + rpcErr.message);
  }

  return rpcRes;
}

async function restoreDatabase() {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`=== MEMULAI RESTORE DATABASE KE KONDISI AWAL (PRE-MIGRATION) ${isDryRun ? '[DRY-RUN]' : ''} ===`);

  const backupDir = path.join(__dirname, '..', 'database', 'backups');
  const mainBackupPath = path.join(backupDir, 'backup_santri_main_pre_migration.json');
  const bayarBackupPath = path.join(backupDir, 'backup_santri_bayar_pre_migration.json');

  if (!fs.existsSync(mainBackupPath) || !fs.existsSync(bayarBackupPath)) {
    throw new Error('File backup pre-migration tidak ditemukan di: ' + backupDir);
  }

  const mainBackup = JSON.parse(fs.readFileSync(mainBackupPath, 'utf-8'));
  const bayarBackup = JSON.parse(fs.readFileSync(bayarBackupPath, 'utf-8'));
  console.log(`Memuat ${mainBackup.length} santri backup Buku Induk dan ${bayarBackup.length} santri backup Pembayaran.`);

  // 1. Ambil data saat ini dari Buku Induk
  let currentMain = [];
  let page = 0;
  while (true) {
    const { data } = await mClient.from('santri').select('*').range(page * 1000, (page + 1) * 1000 - 1);
    currentMain = currentMain.concat(data || []);
    if (!data || data.length < 1000) break;
    page++;
  }

  const currentMainMap = new Map(currentMain.map(s => [s.id, s]));
  const backupMainMap = new Map(mainBackup.map(s => [s.id, s]));

  let mainRestoredCount = 0;
  for (const orig of mainBackup) {
    const curr = currentMainMap.get(orig.id);
    if (!curr) continue;

    const diffs = {};
    if ((curr.kelas || null) !== (orig.kelas || null)) diffs.kelas = orig.kelas || null;
    if ((curr.asrama || null) !== (orig.asrama || null)) diffs.asrama = orig.asrama || null;
    if ((curr.nama_lengkap || null) !== (orig.nama_lengkap || null)) diffs.nama_lengkap = orig.nama_lengkap;
    if ((curr.jenis_kelamin || null) !== (orig.jenis_kelamin || null)) diffs.jenis_kelamin = orig.jenis_kelamin;
    if ((curr.status || null) !== (orig.status || null)) diffs.status = orig.status;

    if (Object.keys(diffs).length > 0) {
      mainRestoredCount++;
      console.log(`[Buku Induk] Mengembalikan: ${curr.nama_lengkap} -> ${JSON.stringify(diffs)}`);
      if (!isDryRun) {
        try {
          await updateSantriViaRpc(curr.id, diffs);
        } catch (e) {
          console.warn(`  Gagal restore santri ${curr.nama_lengkap}:`, e.message);
        }
      }
    }
  }

  // 2. Ambil data saat ini dari modul Pembayaran
  const { data: currentBayar } = await bClient.from('santri').select('*');
  const currentBayarMap = new Map((currentBayar || []).map(s => [s.id, s]));

  let bayarRestoredCount = 0;
  for (const orig of bayarBackup) {
    const curr = currentBayarMap.get(orig.id);
    if (!curr) continue;

    const diffs = {};
    if (curr.tag !== orig.tag) diffs.tag = orig.tag;
    if (curr.name !== orig.name) diffs.name = orig.name;

    if (Object.keys(diffs).length > 0) {
      bayarRestoredCount++;
      console.log(`[Pembayaran] Mengembalikan: ${curr.name} -> ${JSON.stringify(diffs)}`);
      if (!isDryRun) {
        await bClient.from('santri').update(diffs).eq('id', curr.id);
      }
    }
  }

  console.log('\n=== HASIL RESTORE DATABASE ===');
  console.log(`Total record Santriva Buku Induk dipulihkan: ${mainRestoredCount}`);
  console.log(`Total record Pembayaran dipulihkan: ${bayarRestoredCount}`);
  console.log('Restore selesai dengan sukses.\n');
}

restoreDatabase().catch(err => {
  console.error('RESTORE GAGAL:', err);
  process.exit(1);
});
