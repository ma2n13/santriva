const { createClient } = require('@supabase/supabase-js');

const mainUrl = 'https://ubhvbkuwvzxaefcmuoas.supabase.co';
const mainKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViaHZia3V3dnp4YWVmY211b2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzODg0OTEsImV4cCI6MjA5OTk2NDQ5MX0.peQ7fALn_yAnmPQjsV2Xavoe4iux5-Iz-5Om8fViPXA';
const bayarUrl = 'https://prvcdssnuuubaitwecki.supabase.co';
const bayarKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBydmNkc3NudXV1YmFpdHdlY2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODA3OTUsImV4cCI6MjA5MTE1Njc5NX0.yrJQuonwT3WWjpVhvDlQEsOybnAs83HwoAnuBvcQrf4';

const mClient = createClient(mainUrl, mainKey);
const bClient = createClient(bayarUrl, bayarKey);

/**
 * Format nama baku santri (Title Case, menjaga apostrof Arab & partikel)
 */
function formatSantriName(raw) {
  if (!raw) return '';
  let str = raw.trim();
  str = str.replace(/[`´’‘‛′]/g, "'");

  const particles = [
    'al-', 'as-', 'az-', 'ar-', 'at-', 'an-', 'ad-',
    'ibn', 'ibnu', 'binti', 'bin', 'van', 'de', 'da'
  ];

  return str
    .toLowerCase()
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower.startsWith('al-') && lower.length > 3) {
        return 'Al-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (lower.startsWith('as-') && lower.length > 3) {
        return 'As-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (lower.startsWith('az-') && lower.length > 3) {
        return 'Az-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (lower.startsWith('ar-') && lower.length > 3) {
        return 'Ar-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (lower.startsWith('at-') && lower.length > 3) {
        return 'At-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (lower.startsWith('an-') && lower.length > 3) {
        return 'An-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (lower.startsWith('ad-') && lower.length > 3) {
        return 'Ad-' + lower.charAt(3).toUpperCase() + lower.slice(4);
      }
      if (particles.includes(lower)) {
        return lower;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function cleanNormalize(s) {
  return (s || '')
    .toLowerCase()
    .replace(/['`’‘\.\-\s]/g, '')
    .replace(/(kh\.|ustadz|kyai)/g, '');
}

/**
 * Pedoman Pemetaan Tag ke Kelas Santri:
 * Tag Kelas 7 Putra -> Kelas 7A (Putra / Laki-laki)
 * Tag Kelas 7 Putri -> Kelas 7B (Putri / Perempuan)
 * Tag Kelas 8 Putra -> Kelas 8A (Putra / Laki-laki)
 * Tag Kelas 8 Putri -> Kelas 8B (Putri / Perempuan)
 * ... begitu seterusnya sampai Kelas 12A dan Kelas 12B.
 */
function parseTagToPedoman(tag, currentGender) {
  if (!tag) return { kelas: null, asrama: null, gender: currentGender || null };
  const str = tag.trim();
  const lower = str.toLowerCase();

  let grade = null;
  let sub = null;
  let gender = currentGender || null;

  const hasPutri = lower.includes('putri') || lower.includes('putri lor') || lower.includes('putri kidul');
  const hasPutra = lower.includes('putra') || (!hasPutri && (lower.includes('7a') || lower.includes('8a') || lower.includes('9a') || lower.includes('10a') || lower.includes('11a') || lower.includes('12a')));

  const gradeMatch = lower.match(/(?:kelas\s*)?(7|8|9|10|11|12)\s*([ab])?/i);
  if (gradeMatch) {
    grade = gradeMatch[1];
    if (gradeMatch[2]) {
      sub = gradeMatch[2].toUpperCase();
      gender = sub === 'A' ? 'Laki-laki' : 'Perempuan';
    } else if (hasPutri) {
      sub = 'B';
      gender = 'Perempuan';
    } else if (hasPutra || gender === 'Laki-laki') {
      sub = 'A';
      gender = 'Laki-laki';
    } else {
      sub = 'A';
    }
  }

  // Bersihkan asrama dari tag kelas
  const parts = str.split(',').map(p => p.trim()).filter(Boolean);
  const asramaParts = parts.filter(p => {
    const pl = p.toLowerCase();
    return !pl.includes('kelas') && !pl.match(/^(7|8|9|10|11|12)[ab]?$/i);
  });

  let asrama = asramaParts.length > 0 ? asramaParts.join(', ') : (gender === 'Perempuan' ? 'Putri' : 'Putra');

  return {
    kelas: grade ? ('Kelas ' + grade + sub) : null,
    asrama,
    gender
  };
}

/**
 * Format balik kelas & asrama menjadi Tag Modul Pembayaran sesuai Pedoman:
 * Kelas 7A (Putra) -> 'Kelas 7 PUTRA'
 * Kelas 7B (Putri) -> 'Kelas 7 PUTRI'
 */
function formatKelasAndAsramaToTag(kelas, asrama, gender) {
  let tagKelas = '';
  if (kelas) {
    const m = kelas.match(/(?:kelas\s*)?(7|8|9|10|11|12)\s*([ab])?/i);
    if (m) {
      const gNum = m[1];
      const gSub = (m[2] || '').toUpperCase();
      const isPutri = gSub === 'B' || gender === 'Perempuan' || (asrama && asrama.toLowerCase().includes('putri'));
      tagKelas = `Kelas ${gNum} ${isPutri ? 'PUTRI' : 'PUTRA'}`;
    } else {
      tagKelas = kelas;
    }
  }

  const parts = [];
  if (asrama && !asrama.toLowerCase().includes('putra') && !asrama.toLowerCase().includes('putri')) {
    parts.push(asrama);
  }
  if (tagKelas) {
    parts.push(tagKelas);
  } else if (asrama) {
    parts.push(asrama);
  }

  return parts.length > 0 ? parts.join(', ') : 'Santri';
}

const KNOWN_ALIASES = {
  'achmad romatullah asy syahir': 'achmad rochmatullah asy syahir',
  'anugrah nur lillahi akbar': 'anugrah nur lilahi akbar',
  'lukman amir dalilul khairat': 'lukman amir dalilul khoirot',
  'muhammad bahij al auzi wahid': 'muhammad bahij al auzai wahid',
  'muhammad rifki nor izdihar': 'muhammad rifki nor izdhihar',
  'muhammad fajar rizal f': 'muhammad fajar rizal firmansyah',
  'kholili abdul h': 'muhammad kholili abdul hanif'
};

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

async function executeSync() {
  console.log('--- MEMULAI SINKRONISASI SANTRI DENGAN TAG (PEDOMAN KELAS 7A s/d 12B) ---');

  // Bersihkan data tes jika ada
  try {
    await updateSantriViaRpc('eec410c2-e5f3-4214-b2e5-91ffa99e7aa5', { status: 'Dihapus', nama_lengkap: '[Tes Santri Dihapus]' });
  } catch {}

  const [mRes, bRes] = await Promise.all([
    mClient.from('santri').select('*'),
    bClient.from('santri').select('*')
  ]);

  const mList = mRes.data || [];
  const bList = bRes.data || [];

  console.log(`Jumlah Santriva: ${mList.length} santri`);
  console.log(`Jumlah Bayar: ${bList.length} santri`);

  const mById = new Map(mList.map(s => [s.id, s]));
  const mByKodeUnik = new Map(mList.filter(s => s.kode_unik).map(s => [s.kode_unik, s]));
  const mByClean = new Map(mList.map(s => [cleanNormalize(s.nama_lengkap), s]));

  let updatedMain = 0;
  let insertedMain = 0;
  let updatedBayar = 0;

  // 1. Sinkronisasi Data dari bayarSupabase -> Santriva Buku Induk
  for (const b of bList) {
    if (!b.name || b.name.includes('PERCOBAAN')) continue;

    const formattedName = formatSantriName(b.name);
    const cName = cleanNormalize(b.name);
    const alias = KNOWN_ALIASES[b.name.toLowerCase().trim()];
    const cAlias = alias ? cleanNormalize(alias) : null;

    let target = (b.kode_unik ? mByKodeUnik.get(b.kode_unik) : null) || 
                 mById.get(b.id) || 
                 mByClean.get(cName) || 
                 (cAlias ? mByClean.get(cAlias) : null);

    if (!target) {
      target = mList.find(m => {
        const cm = cleanNormalize(m.nama_lengkap);
        return cm.includes(cName) || cName.includes(cm) || (cAlias && cm.includes(cAlias));
      });
    }

    const { kelas, asrama, gender } = parseTagToPedoman(b.tag, target?.jenis_kelamin);

    if (target) {
      // Santri ada di Buku Induk -> periksa apakah perlu update kelas/asrama/gender/nama
      const updates = {};
      const newFormatted = formatSantriName(target.nama_lengkap);

      if (target.nama_lengkap !== newFormatted) {
        updates.nama_lengkap = newFormatted;
      }
      if (kelas && target.kelas !== kelas) {
        updates.kelas = kelas;
      }
      if (asrama && (!target.asrama || target.asrama.includes('PUTRA') || target.asrama.includes('PUTRI'))) {
        updates.asrama = asrama;
      }
      if (gender && (!target.jenis_kelamin || target.jenis_kelamin !== gender)) {
        updates.jenis_kelamin = gender;
      }

      if (Object.keys(updates).length > 0) {
        try {
          await updateSantriViaRpc(target.id, updates);
          updatedMain++;
          Object.assign(target, updates);
        } catch (e) {
          console.warn(`Gagal update RPC santri ${target.nama_lengkap}:`, e.message);
        }
      }
    } else {
      // Santri baru -> Impor ke Buku Induk via RPC
      const uniqueCode = b.kode_unik || ('STR-' + Math.random().toString(36).substring(2, 8).toUpperCase());
      const newSantriData = {
        nama_lengkap: formattedName,
        kelas,
        asrama,
        jenis_kelamin: gender || 'Laki-laki',
        no_hp_wali: b.phone || null,
        status: 'Aktif',
        kode_unik: uniqueCode,
        status_sinkronisasi: 'Tersinkron'
      };

      try {
        const res = await insertSantriViaRpc(newSantriData);
        insertedMain++;
        const createdSantri = { ...newSantriData, id: res.santri_id };
        mList.push(createdSantri);
        mById.set(res.santri_id, createdSantri);
        mByClean.set(cleanNormalize(formattedName), createdSantri);
        console.log(`+ Berhasil impor santri baru ke Buku Induk: ${formattedName} (${kelas || '-'})`);
      } catch (e) {
        console.warn(`Gagal insert santri baru ${formattedName}:`, e.message);
      }
    }

    // Standardisasi Nama & Tag di Modul Pembayaran
    const targetTag = formatKelasAndAsramaToTag(kelas || target?.kelas, asrama || target?.asrama, gender || target?.jenis_kelamin);
    const bayarUpdates = {};
    if (b.name !== formattedName) bayarUpdates.name = formattedName;
    if (b.tag !== targetTag && targetTag !== 'Santri') bayarUpdates.tag = targetTag;

    if (Object.keys(bayarUpdates).length > 0) {
      await bClient.from('santri').update(bayarUpdates).eq('id', b.id);
      updatedBayar++;
    }
  }

  // 2. Normalisasi santri yang ada di Santriva Buku Induk
  for (const s of mList) {
    const rawKelasOrAsrama = (s.asrama || '') + ' ' + (s.kelas || '');
    if (rawKelasOrAsrama.includes('PUTRA') || rawKelasOrAsrama.includes('PUTRI') || rawKelasOrAsrama.includes('SMP 06')) {
      const { kelas, asrama, gender } = parseTagToPedoman(rawKelasOrAsrama, s.jenis_kelamin);
      const updates = {};
      if (kelas && s.kelas !== kelas) updates.kelas = kelas;
      if (asrama && s.asrama !== asrama) updates.asrama = asrama;
      if (gender && s.jenis_kelamin !== gender) updates.jenis_kelamin = gender;

      const formatted = formatSantriName(s.nama_lengkap);
      if (s.nama_lengkap !== formatted) updates.nama_lengkap = formatted;

      if (Object.keys(updates).length > 0) {
        try {
          await updateSantriViaRpc(s.id, updates);
          updatedMain++;
          Object.assign(s, updates);
        } catch (e) {
          console.warn(`Gagal normalisasi santri ${s.nama_lengkap}:`, e.message);
        }
      }
    }
  }

  console.log('--- HASIL SINKRONISASI LENGKAP ---');
  console.log(`✓ Santri Buku Induk diperbarui (Kelas & Title Case): ${updatedMain}`);
  console.log(`✓ Santri baru diimpor ke Buku Induk: ${insertedMain}`);
  console.log(`✓ Data Modul Pembayaran diperbarui: ${updatedBayar}`);
}

executeSync();
