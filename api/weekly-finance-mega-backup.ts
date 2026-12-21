/// <reference types="node" />
import { handleSchedule } from '@vercel/schedules';
import { runWeeklyFinanceMegaBackup } from './_lib/megaBackupCore.js';

export { runWeeklyFinanceMegaBackup };

/**
 * Backup Mingguan Khusus Pembayaran & Keuangan ke Mega.nz
 * Dijadwalkan otomatis setiap hari Minggu pukul 02:00 WIB (0 2 * * 0) melalui vercel.json.
 */
export const POST = handleSchedule(async (metadata) => {
  console.log(`[weekly-finance-mega-backup] Starting scheduled run ${metadata.executionId}`);
  const summary = await runWeeklyFinanceMegaBackup();
  console.log(
    `[weekly-finance-mega-backup] Completed (megaUploaded=${summary.megaUploaded}, folder=${summary.targetFolder}):`,
    JSON.stringify(summary.counts)
  );
  if (!summary.megaUploaded) {
    throw new Error(`Scheduled Weekly Finance Mega backup tidak lengkap: ${summary.warnings.join(' | ')}`);
  }
});
