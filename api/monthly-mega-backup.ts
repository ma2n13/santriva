/// <reference types="node" />
import { handleSchedule } from '@vercel/schedules';
import { runMonthlyMegaBackup } from './_lib/megaBackupCore.js';

export { runMonthlyMegaBackup };

export const POST = handleSchedule(async (metadata) => {
  console.log(`[monthly-mega-backup] Starting scheduled run ${metadata.executionId}`);
  const summary = await runMonthlyMegaBackup();
  console.log(`[monthly-mega-backup] Completed (megaUploaded=${summary.megaUploaded}):`, JSON.stringify(summary.counts));
  if (!summary.megaUploaded) {
    throw new Error(`Scheduled Mega backup tidak lengkap: ${summary.warnings.join(' | ')}`);
  }
});
