const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const mainUrl = 'https://ubhvbkuwvzxaefcmuoas.supabase.co';
const mainKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViaHZia3V3dnp4YWVmY211b2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzODg0OTEsImV4cCI6MjA5OTk2NDQ5MX0.peQ7fALn_yAnmPQjsV2Xavoe4iux5-Iz-5Om8fViPXA';
const bayarUrl = 'https://prvcdssnuuubaitwecki.supabase.co';
const bayarKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBydmNkc3NudXV1YmFpdHdlY2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODA3OTUsImV4cCI6MjA5MTE1Njc5NX0.yrJQuonwT3WWjpVhvDlQEsOybnAs83HwoAnuBvcQrf4';

const mClient = createClient(mainUrl, mainKey);
const bClient = createClient(bayarUrl, bayarKey);

async function runBackup() {
  console.log('=== MEMULAI BACKUP DATABASE SEBELUM MIGRASI KELAS PUTRA/PUTRI ===');
  const backupDir = path.join(__dirname, '..', 'database', 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  // 1. Backup Main Supabase (santri table)
  console.log('1. Mengambil seluruh data santri dari Santriva Buku Induk...');
  let allMainSantri = [];
  let page = 0;
  while (true) {
    const { data, error } = await mClient
      .from('santri')
      .select('*')
      .range(page * 1000, (page + 1) * 1000 - 1);

    if (error) {
      console.error('Error saat fetch santri main:', error);
      throw error;
    }
    allMainSantri = allMainSantri.concat(data || []);
    if (!data || data.length < 1000) break;
    page++;
  }
  console.log(`✓ Berhasil mengambil ${allMainSantri.length} santri dari Buku Induk.`);

  const mainBackupPath = path.join(backupDir, 'backup_santri_main_pre_migration.json');
  fs.writeFileSync(mainBackupPath, JSON.stringify(allMainSantri, null, 2), 'utf-8');
  console.log(`✓ Tersimpan di: ${mainBackupPath}`);

  // 2. Backup Bayar Supabase (santri table)
  console.log('2. Mengambil seluruh data santri dari modul Pembayaran...');
  let allBayarSantri = [];
  page = 0;
  while (true) {
    const { data, error } = await bClient
      .from('santri')
      .select('*')
      .range(page * 1000, (page + 1) * 1000 - 1);

    if (error) {
      console.error('Error saat fetch santri bayar:', error);
      throw error;
    }
    allBayarSantri = allBayarSantri.concat(data || []);
    if (!data || data.length < 1000) break;
    page++;
  }
  console.log(`✓ Berhasil mengambil ${allBayarSantri.length} santri dari modul Pembayaran.`);

  const bayarBackupPath = path.join(backupDir, 'backup_santri_bayar_pre_migration.json');
  fs.writeFileSync(bayarBackupPath, JSON.stringify(allBayarSantri, null, 2), 'utf-8');
  console.log(`✓ Tersimpan di: ${bayarBackupPath}`);

  console.log('=== BACKUP BERHASIL DISELESAIKAN DENGAN SEMPURNA ===\n');
}

runBackup().catch(err => {
  console.error('BACKUP GAGAL:', err);
  process.exit(1);
});
