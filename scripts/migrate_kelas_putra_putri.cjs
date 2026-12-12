const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { createClient } = require('@supabase/supabase-js');

const mainUrl = 'https://ubhvbkuwvzxaefcmuoas.supabase.co';
const mainKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViaHZia3V3dnp4YWVmY211b2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzODg0OTEsImV4cCI6MjA5OTk2NDQ5MX0.peQ7fALn_yAnmPQjsV2Xavoe4iux5-Iz-5Om8fViPXA';
const bayarUrl = 'https://prvcdssnuuubaitwecki.supabase.co';
const bayarKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBydmNkc3NudXV1YmFpdHdlY2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODA3OTUsImV4cCI6MjA5MTE1Njc5NX0.yrJQuonwT3WWjpVhvDlQEsOybnAs83HwoAnuBvcQrf4';

const mClient = createClient(mainUrl, mainKey);
const bClient = createClient(bayarUrl, bayarKey);

function formatSantriName(str) {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .replace(/(?:^|[\s\-/()])(['`’]?[a-z])/g, match => match.toUpperCase())
    .replace(/(['`’])([a-z])/g, (_, p1, p2) => p1 + p2.toLowerCase())
    .replace(/\bAl-([a-z])/g, (_, chr) => `Al-${chr.toUpperCase()}`)
    .replace(/\bAs-([a-z])/g, (_, chr) => `As-${chr.toUpperCase()}`)
    .replace(/\bAz-([a-z])/g, (_, chr) => `Az-${chr.toUpperCase()}`)
    .replace(/\s+/g, ' ');
}

function cleanNormalize(s) {
  return (s || '')
    .toLowerCase()
    .replace(/['\`\’\‘\.\-\s]/g, '')
    .replace(/(kh\.|ustadz|kyai)/g, '');
}

const ALIASES = {
  [cleanNormalize('Achmad Syifa Uddin')]: cleanNormalize('Ahmad Syaifuddin'),
  [cleanNormalize('Ahmad Firiham Mubarok')]: cleanNormalize('Ahmad Firiham'),
  [cleanNormalize('Galang Danauarta')]: cleanNormalize('Galang Danuarta'),
  [cleanNormalize('Mohammad Wildan Ilyasa')]: cleanNormalize('Muhammad Wildan Ilyasa'),
  [cleanNormalize('Muhamad Ferdi Perbiansah')]: cleanNormalize('Muhammad Fredy Febriansyah'),
  [cleanNormalize('Muhammad Nuruz Zakiy Al Marom')]: cleanNormalize('Muhammad Nuruzzaki Almarom'),
  [cleanNormalize('Siti Aisyah Tun Ningrum')]: cleanNormalize('Siti Aisyatun Ningrum'),
  [cleanNormalize('Achmad Romatullah Asy S.')]: cleanNormalize('Achmad Rochmatullah Asy Syahir'),
  [cleanNormalize('Anugrah Nur Lillahi Akbar')]: cleanNormalize('Anugrah Nur Lilahi Akbar'),
  [cleanNormalize('Fanni Muhammad Janki D.')]: cleanNormalize('Fanni Muhammad Janki Dausat'),
  [cleanNormalize('Fikry Ardiansyah')]: cleanNormalize('Fikri Ardiansyah'),
  [cleanNormalize('Muhammad Wi\'am Firman')]: cleanNormalize('Muhammad Wi\'am Firman Iltizam'),
  [cleanNormalize('Ahla Dzikro As - Shofi')]: cleanNormalize('Ahla Dzikro As - Sofi'),
  [cleanNormalize('Sayyidah Aisyah A. S.')]: cleanNormalize('Sayyidah Aisyah Almar Atush Shoolihah'),
  [cleanNormalize('Andan Juandistira')]: cleanNormalize('Andan Joandistira'),
  [cleanNormalize('Lukman Amir Dalilul Khairat')]: cleanNormalize('Lukman Amir Dalilul Khoirot'),
  [cleanNormalize('Muhammad Fajar Rizal F.')]: cleanNormalize('Muhammad Fajar Rizal Firmansyah'),
  [cleanNormalize('Muhammad Shihab M.F.')]: cleanNormalize('Muhammad Shihab M. Faris'),
  [cleanNormalize('Ahmad Annajmuts Tsaaqib')]: cleanNormalize('Ahmad Annajmu Tsaaqib'),
  [cleanNormalize('Muhammad Bahij Al Auzi W')]: cleanNormalize('Muhammad Bahij Al Auzai Wahid'),
  [cleanNormalize('Muhammad Wafi Syifa\'ul F')]: cleanNormalize('Muhammad Wafi Syifa\'ul Fudhla'),
  [cleanNormalize('Ahmauz Zahfa Alifuin')]: cleanNormalize('Ahmauz Zaffa Aliffudin'),
  [cleanNormalize('Muhammad Rifki Nor Izdihar')]: cleanNormalize('Muhammad Rifki Nor Izdhihar'),
  [cleanNormalize('Ahmad Rizky Pratama')]: cleanNormalize('Muhammad Rizki Pratama'),
  [cleanNormalize('Nafis Latifatul Munawarah')]: cleanNormalize('Nafis Latifatul Munawaroh'),
  [cleanNormalize('Untsa Ifrohatus Solikha')]: cleanNormalize('Untsa Ifrohatus Solikhah'),
  [cleanNormalize('Muhammad Hildan Fadhil Al Azhar')]: cleanNormalize('Muhamad Hildan Fadhil A.'),
  [cleanNormalize('Nadia Vivi Asriyanti')]: cleanNormalize('Nadya Vivi Asriyanti')
};

/**
 * Konversi nama kelas lama (Kelas 7A, 7B, dll) ke nama baku baru (Kelas 7 PUTRA, Kelas 7 PUTRI)
 */
function convertOldKelasToNew(oldKelas, gender, asrama) {
  if (!oldKelas) return null;
  const str = oldKelas.trim();
  const lower = str.toLowerCase();

  const m = lower.match(/(?:kelas\s*)?(7|8|9|10|11|12)\s*([ab])?/i);
  if (!m) return str;

  const num = m[1];
  const sub = (m[2] || '').toUpperCase();

  let isPutri = false;
  if (sub === 'B') {
    isPutri = true;
  } else if (sub === 'A') {
    isPutri = false;
  } else if (gender === 'Perempuan' || (asrama && asrama.toLowerCase().includes('putri'))) {
    isPutri = true;
  } else {
    isPutri = false;
  }

  return `Kelas ${num} ${isPutri ? 'PUTRI' : 'PUTRA'}`;
}

/**
 * Konversi tag asrama jika mengandung string Kelas 7A/7B dll
 */
function convertAsramaTags(asramaStr) {
  if (!asramaStr) return asramaStr;
  const parts = asramaStr.split(',').map(p => p.trim()).filter(Boolean);
  const converted = parts.map(p => {
    const m = p.toLowerCase().match(/(?:kelas\s*)?(7|8|9|10|11|12)\s*([ab])/i);
    if (m) {
      const num = m[1];
      const sub = m[2].toUpperCase();
      return `Kelas ${num} ${sub === 'B' ? 'PUTRI' : 'PUTRA'}`;
    }
    return p;
  });
  return converted.join(', ');
}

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

async function insertSantriViaRpc(newSantriData) {
  const { data: sub, error: subErr } = await mClient.from('pengajuan_santri').insert([{
    jenis_pengajuan: 'Baru',
    status_pengajuan: 'Menunggu',
    data_pengajuan: newSantriData
  }]).select().single();

  if (subErr || !sub) {
    throw new Error('Gagal buat pengajuan baru: ' + (subErr?.message || 'null'));
  }

  const { data: rpcRes, error: rpcErr } = await mClient.rpc('approve_santri_submission', {
    p_submission_id: sub.id,
    p_final_data: sub.data_pengajuan
  });

  if (rpcErr) {
    throw new Error('Gagal approval RPC baru: ' + rpcErr.message);
  }

  return rpcRes;
}

async function runMigration() {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`=== MEMULAI MIGRASI DATA SANTRI & KELAS PUTRA/PUTRI ${isDryRun ? '[DRY-RUN]' : ''} ===`);

  // 1. Ekstrak santri dari spreadsheet
  const excelPath = path.join(__dirname, '..', 'santri_madrasah.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(excelPath);

  const sheetMapping = [
    { name: 'kelas VII', grade: 7, hasSub: false },
    { name: 'kelas VIII ', grade: 8, hasSub: false },
    { name: 'kelas  IX A ', grade: 9, sub: 'PUTRA', hasSub: true },
    { name: 'kelas IX B', grade: 9, sub: 'PUTRI', hasSub: true },
    { name: 'kelas X', grade: 10, hasSub: false },
    { name: 'kelas XI', grade: 11, hasSub: false },
    { name: 'kelas XII', grade: 12, hasSub: false }
  ];

  let excelList = [];
  sheetMapping.forEach(sm => {
    const ws = wb.getWorksheet(sm.name);
    let noCol = -1, nameCol = -1, hRow = -1;
    for (let r = 1; r <= 10; r++) {
      const row = ws.getRow(r);
      row.eachCell((c, col) => {
        const v = String(c.value || '').trim().toUpperCase();
        if (v === 'NO') noCol = col;
        if (v === 'NAMA' || v.startsWith('NAMA SANTRI') || v.startsWith('NAMA LENGKAP')) nameCol = col;
      });
      if (noCol !== -1 && nameCol !== -1) { hRow = r; break; }
    }
    if (hRow === -1) return;

    for (let r = hRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const nameCell = row.getCell(nameCol);
      let nameVal = nameCell.value;
      if (!nameVal) continue;
      if (typeof nameVal === 'object') {
        if (nameVal.richText) nameVal = nameVal.richText.map(t => t.text).join('');
        else if (nameVal.text) nameVal = nameVal.text;
      }
      if (typeof nameVal !== 'string') continue;
      nameVal = nameVal.trim();
      if (!nameVal) continue;
      const lower = nameVal.toLowerCase();
      if (lower.includes('jumlah') || lower.includes('rata-rata') || lower.includes('nama') || lower === 'no') continue;

      let isItalic = !!nameCell.font?.italic;
      if (typeof nameCell.value === 'object' && nameCell.value.richText) {
        isItalic = nameCell.value.richText.some(t => t.font?.italic);
      }

      let targetClass = sm.hasSub
        ? ('Kelas ' + sm.grade + ' ' + sm.sub)
        : ('Kelas ' + sm.grade + ' ' + (isItalic ? 'PUTRI' : 'PUTRA'));
      let targetGender = sm.hasSub
        ? (sm.sub === 'PUTRA' ? 'Laki-laki' : 'Perempuan')
        : (isItalic ? 'Perempuan' : 'Laki-laki');

      excelList.push({
        rawName: nameVal,
        targetClass,
        targetGender,
        sheet: sm.name
      });
    }
  });

  console.log(`✓ Total santri diekstrak dari spreadsheet Madrasah: ${excelList.length}`);

  // 2. Fetch seluruh santri dari Main Supabase
  let allMain = [];
  let page = 0;
  while (true) {
    const { data } = await mClient.from('santri').select('*').range(page * 1000, (page + 1) * 1000 - 1);
    allMain = allMain.concat(data || []);
    if (!data || data.length < 1000) break;
    page++;
  }
  console.log(`✓ Total santri di Buku Induk: ${allMain.length}`);

  const mainByClean = new Map();
  allMain.forEach(s => {
    mainByClean.set(cleanNormalize(s.nama_lengkap), s);
  });

  let integratedExcelCount = 0;
  let newlyInsertedCount = 0;
  const processedMainIds = new Set();

  // 3. Integrasikan santri Madrasah (Spreadsheet) ke Buku Induk
  for (const item of excelList) {
    let cn = cleanNormalize(item.rawName);
    if (ALIASES[cn]) cn = ALIASES[cn];

    let target = mainByClean.get(cn);
    if (!target) {
      // fuzzy fallback
      target = allMain.find(s => {
        const sc = cleanNormalize(s.nama_lengkap);
        return (cn.length > 5 && sc.includes(cn)) || (sc.length > 5 && cn.includes(sc));
      });
    }

    const formattedName = formatSantriName(target ? target.nama_lengkap : item.rawName);

    if (target) {
      processedMainIds.add(target.id);
      const updates = {};

      if (target.kelas !== item.targetClass) {
        updates.kelas = item.targetClass;
      }
      if (target.jenis_kelamin !== item.targetGender) {
        updates.jenis_kelamin = item.targetGender;
      }
      if (target.status !== 'Aktif') {
        updates.status = 'Aktif';
      }
      if (target.nama_lengkap !== formattedName) {
        updates.nama_lengkap = formattedName;
      }

      // Pastikan asrama juga terkonversi jika ada tag kelas lama
      const cleanAsrama = convertAsramaTags(target.asrama);
      if (cleanAsrama !== target.asrama) {
        updates.asrama = cleanAsrama;
      }

      if (Object.keys(updates).length > 0) {
        integratedExcelCount++;
        console.log(`[Integrasi Madrasah -> Buku Induk] ${target.nama_lengkap} (${target.kelas || '-'} -> ${item.targetClass}):`, JSON.stringify(updates));
        if (!isDryRun) {
          try {
            await updateSantriViaRpc(target.id, updates);
            Object.assign(target, updates);
          } catch (e) {
            console.warn(`  Gagal update santri ${target.nama_lengkap}:`, e.message);
          }
        }
      }
    } else {
      // Santri belum ada di database Buku Induk -> Masukkan data baru
      newlyInsertedCount++;
      const uniqueCode = 'STR-' + Math.random().toString(36).substring(2, 8).toUpperCase();
      const newSantriData = {
        nama_lengkap: formatSantriName(item.rawName),
        kelas: item.targetClass,
        jenis_kelamin: item.targetGender,
        asrama: item.targetGender === 'Perempuan' ? 'Putri' : 'Putra',
        status: 'Aktif',
        kode_unik: uniqueCode,
        status_sinkronisasi: 'Tersinkron'
      };

      console.log(`[Tambah Santri Baru Madrasah] ${newSantriData.nama_lengkap} (${item.targetClass})`);
      if (!isDryRun) {
        try {
          const res = await insertSantriViaRpc(newSantriData);
          processedMainIds.add(res.santri_id);
        } catch (e) {
          console.warn(`  Gagal insert santri baru ${newSantriData.nama_lengkap}:`, e.message);
        }
      }
    }
  }

  // 4. Perbarui sisa santri Buku Induk yang belum terproses agar label & kelas konsisten (Kelas 7A -> Kelas 7 PUTRA, dst)
  let otherMainUpdatedCount = 0;
  for (const s of allMain) {
    if (processedMainIds.has(s.id)) continue;
    if (!s.kelas && !s.asrama) continue;

    const updates = {};
    if (s.kelas) {
      const newKelas = convertOldKelasToNew(s.kelas, s.jenis_kelamin, s.asrama);
      if (newKelas !== s.kelas) {
        updates.kelas = newKelas;
        if (newKelas.includes('PUTRI') && s.jenis_kelamin !== 'Perempuan') {
          updates.jenis_kelamin = 'Perempuan';
        } else if (newKelas.includes('PUTRA') && s.jenis_kelamin !== 'Laki-laki') {
          updates.jenis_kelamin = 'Laki-laki';
        }
      }
    }

    if (s.asrama) {
      const cleanAsrama = convertAsramaTags(s.asrama);
      if (cleanAsrama !== s.asrama) {
        updates.asrama = cleanAsrama;
      }
    }

    const formatted = formatSantriName(s.nama_lengkap);
    if (!s.nama_lengkap.startsWith('[') && s.nama_lengkap !== formatted) {
      updates.nama_lengkap = formatted;
    }

    if (Object.keys(updates).length > 0) {
      otherMainUpdatedCount++;
      console.log(`[Standardisasi Kelas Santri Lain] ${s.nama_lengkap} (${s.kelas}):`, JSON.stringify(updates));
      if (!isDryRun) {
        try {
          await updateSantriViaRpc(s.id, updates);
          Object.assign(s, updates);
        } catch (e) {
          console.warn(`  Gagal update santri ${s.nama_lengkap}:`, e.message);
        }
      }
    }
  }

  // 5. Sinkronkan dan standarisasi Modul Pembayaran (bayarSupabase)
  console.log('5. Memeriksa konsistensi tag di modul Pembayaran...');
  const { data: allBayar } = await bClient.from('santri').select('*');
  let bayarUpdatedCount = 0;

  for (const b of (allBayar || [])) {
    if (!b.name || b.name.includes('PERCOBAAN')) continue;

    const updates = {};
    const formattedName = formatSantriName(b.name);
    if (b.name !== formattedName) {
      updates.name = formattedName;
    }

    if (b.tag) {
      const parts = b.tag.split(',').map(p => p.trim()).filter(Boolean);
      const convertedParts = parts.map(p => {
        const m = p.toLowerCase().match(/(?:kelas\s*)?(7|8|9|10|11|12)\s*([ab])/i);
        if (m) {
          const num = m[1];
          const sub = m[2].toUpperCase();
          return `Kelas ${num} ${sub === 'B' ? 'PUTRI' : 'PUTRA'}`;
        }
        return p;
      });
      const newTag = convertedParts.join(', ');
      if (newTag !== b.tag) {
        updates.tag = newTag;
      }
    }

    if (Object.keys(updates).length > 0) {
      bayarUpdatedCount++;
      console.log(`[Pembayaran Update] ${b.name}:`, JSON.stringify(updates));
      if (!isDryRun) {
        await bClient.from('santri').update(updates).eq('id', b.id);
      }
    }
  }

  console.log('\n=== REKAPITULASI HASIL MIGRASI ===');
  console.log(`✓ Santri Madrasah (Spreadsheet) diintegrasikan ke Buku Induk: ${integratedExcelCount}`);
  console.log(`✓ Santri baru ditambahkan ke Buku Induk: ${newlyInsertedCount}`);
  console.log(`✓ Santri Buku Induk lain distandarisasi (Kelas 7A/8A -> PUTRA/PUTRI): ${otherMainUpdatedCount}`);
  console.log(`✓ Data modul Pembayaran distandarisasi: ${bayarUpdatedCount}`);
  console.log('Migrasi selesai dengan sukses!\n');
}

runMigration().catch(err => {
  console.error('MIGRASI GAGAL:', err);
  process.exit(1);
});
