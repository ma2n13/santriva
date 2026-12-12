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
    throw new Error('Gagal buat pengajuan update: ' + (subErr?.message || 'null'));
  }

  const { data: rpcRes, error: rpcErr } = await mClient.rpc('approve_santri_submission', {
    p_submission_id: sub.id,
    p_final_data: sub.data_pengajuan
  });

  if (rpcErr) {
    throw new Error('Gagal approval RPC update: ' + rpcErr.message);
  }

  return rpcRes;
}

/**
 * Menggabungkan asrama lama dengan kelas baru, memastikan HANYA ada 1 tag berangka (kelas)
 */
function mergeKelasIntoAsrama(currentAsrama, kelas) {
  if (!kelas) return currentAsrama || null;
  const parts = (currentAsrama || '').split(',').map(p => p.trim()).filter(Boolean);
  
  // Ambil hanya tag non-angka (asrama murni, program, dll) yang unik
  const nonNumbered = Array.from(new Set(parts.filter(p => !/\d+/.test(p) && p !== 'Santri Keluar')));
  
  // Gabungkan tag non-angka dengan kelas baku
  const combined = [...nonNumbered, kelas.trim()];
  return combined.join(', ');
}

async function runSync() {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`=== SINKRONISASI TINGKAT KELAS SANTRI DENGAN LABEL ASRAMA/TAG ${isDryRun ? '[DRY-RUN]' : ''} ===`);

  // 1. Fetch seluruh santri Buku Induk
  let allMain = [];
  let page = 0;
  while (true) {
    const { data } = await mClient.from('santri').select('*').range(page * 1000, (page + 1) * 1000 - 1);
    allMain = allMain.concat(data || []);
    if (!data || data.length < 1000) break;
    page++;
  }
  console.log(`✓ Total santri di Buku Induk: ${allMain.length}`);

  let updatedMainCount = 0;
  for (const s of allMain) {
    if (!s.kelas || !s.kelas.startsWith('Kelas ')) continue;

    const currentParts = (s.asrama || '').split(',').map(p => p.trim()).filter(Boolean);
    const hasExactClassTag = currentParts.some(p => p.toLowerCase() === s.kelas.toLowerCase());

    if (!hasExactClassTag) {
      const newAsrama = mergeKelasIntoAsrama(s.asrama, s.kelas);
      updatedMainCount++;
      console.log(`[Buku Induk] ${s.nama_lengkap}: kelas=[${s.kelas}] | asrama lama=[${s.asrama || '-'}] -> asrama baru=[${newAsrama}]`);
      if (!isDryRun) {
        try {
          await updateSantriViaRpc(s.id, { asrama: newAsrama });
        } catch (e) {
          console.warn(`  Gagal update santri ${s.nama_lengkap}:`, e.message);
        }
      }
    }
  }

  // 2. Periksa juga keselarasan di modul Pembayaran
  console.log('\n2. Memeriksa modul Pembayaran...');
  const { data: allBayar } = await bClient.from('santri').select('*');
  let updatedBayarCount = 0;

  for (const b of (allBayar || [])) {
    if (!b.name || b.name.includes('PERCOBAAN')) continue;
    // Cari santri yang sesuai di Buku Induk
    const matchingMain = allMain.find(m => m.id === b.id || (m.kode_unik && m.kode_unik === b.kode_unik));
    if (matchingMain && matchingMain.kelas && matchingMain.kelas.startsWith('Kelas ')) {
      const targetClass = matchingMain.kelas;
      const bParts = (b.tag || '').split(',').map(p => p.trim()).filter(Boolean);
      const hasExactClass = bParts.some(p => p.toLowerCase() === targetClass.toLowerCase());
      if (!hasExactClass) {
        const newTag = mergeKelasIntoAsrama(b.tag, targetClass);
        updatedBayarCount++;
        console.log(`[Pembayaran] ${b.name}: tag lama=[${b.tag || '-'}] -> tag baru=[${newTag}]`);
        if (!isDryRun) {
          await bClient.from('santri').update({ tag: newTag }).eq('id', b.id);
        }
      }
    }
  }

  console.log('\n=== REKAP SINKRONISASI TINGKAT KELAS KE LABEL ===');
  console.log(`✓ Santri Buku Induk disinkronkan labelnya: ${updatedMainCount}`);
  console.log(`✓ Santri Pembayaran disinkronkan tagnya: ${updatedBayarCount}`);
  console.log('Selesai!\n');
}

runSync().catch(err => {
  console.error('SINKRONISASI GAGAL:', err);
  process.exit(1);
});
