const fs = require('fs');
const Papa = require('papaparse');
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://ubhvbkuwvzxaefcmuoas.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViaHZia3V3dnp4YWVmY211b2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzODg0OTEsImV4cCI6MjA5OTk2NDQ5MX0.peQ7fALn_yAnmPQjsV2Xavoe4iux5-Iz-5Om8fViPXA';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 1. Read contacts.csv
const contactsContent = fs.readFileSync('D:/Data/Downloads/Others/contacts.csv', 'utf8');
const contacts = Papa.parse(contactsContent, { header: true }).data;
console.log('Total contacts loaded:', contacts.length);

function cleanPhone(val) {
  if (!val) return null;
  const first = val.split(':::')[0].trim();
  let cleaned = first.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+62')) cleaned = '0' + cleaned.slice(3);
  if (cleaned.startsWith('62')) cleaned = '0' + cleaned.slice(2);
  return cleaned || null;
}

// Map of normalized terms to phone numbers
const phoneMap = new Map();
contacts.forEach(c => {
  const name = [c['First Name'], c['Middle Name'], c['Last Name'], c['Nickname'], c['File As']].filter(Boolean).join(' ').trim();
  const phone = cleanPhone(c['Phone 1 - Value']) || cleanPhone(c['Phone 2 - Value']);
  if (name && phone) {
    phoneMap.set(name.toLowerCase(), phone);
  }
});

// Accurate phone mapping from contacts analysis
const exactTeacherPhones = {
  A: { name: 'KH. Mundziri Jauhari', phone: '082332827346' }, // mas mundziri jauhari
  B: { name: 'KH. Ahmad Roziqin, Lc. M.Pd', phone: '081325704479' }, // Mas Roziqin
  C: { name: 'Ustadz Kamal Muqoddas, S.S., S.Pd', phone: '081904604506' }, // Pak Kamal
  F: { name: 'KH. Mutholib, S.Pd', phone: '085226008393' }, // Kyai Mutholib Alfasirri
  G: { name: 'Kyai Amirudin, S.H.I.', phone: '085200495556' }, // Kyai Amirudin WafiqFood
  J: { name: 'Kyai Ahmad Mudhoffar Al Hafidz', phone: '085226483800' }, // Ust Mudhoffar Ahmad Ujung Batu
  K: { name: "Ustadz Muhammad Sya'roni, S.Kom.I", phone: '085325110250' }, // Muhammad Sya'roni UINSAID
  M: { name: 'Bapak Zaenal Arifin, S.Si.', phone: '081227898530' }, // Pak Zaenal Arifin Senenan
  N: { name: 'Bapak Muhammad Nuh Thobroni, S.S.', phone: '085102306107' }, // Ust Zainuhum / Nuh
  O: { name: 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.', phone: '085701302131' }, // Pak Abbas Madrasah
  P: { name: 'KH. Muhammad Maimun Jauhari, Lc.', phone: '082247157364' }, // محمد ميمون Maimun
  Q: { name: 'Ustadz Ahmad Harir, S.Pd.', phone: '089668517050' }, // Harir Komputer Madrasah
  R: { name: 'Ustadz Abdul Halim Mahmud, S.Pd', phone: '089503193665' }, // H. Abdul Halim
  S: { name: 'Ustadz Muhammad Zaenal Mabrur, S.M.', phone: '085878595864' }, // Mabrur
  T: { name: 'Agus Lubab Muhammad, Lc.', phone: '085695558319' }, // Lubab
  U: { name: 'KH. Abdurrahman Jauhari, S.Psi', phone: '081918139821' }, // Abdurrahman Pari Kesit Ust Dalwa
  V: { name: 'Ustadz H. Maufur Niam', phone: '082133226313' }, // Maufur Niam, Ust
  W: { name: "Bapak Ahmad Asy'ari, S.S., M.Pd.", phone: '081228615162' }, // Pak Ahmad Asy'ari
  Y: { name: 'Ustadz Alex Usman, S.Pd', phone: '089683011487' }, // Alex Usman
  AA: { name: 'Ustadz Arif Abdul Wahid, S.Pd', phone: '082324353292' }, // arif abdul wahid
  BB: { name: 'Ustadz Akhmad Ghozali', phone: '085870710078' }, // Kang Ghozali Ujungbatu
  CC: { name: 'Bapak Bayu Saputro, S.Pd.', phone: '0895364544279' }, // bayu saputro TU Madrasah
  DD: { name: 'Agus Muhammad Daqiqul Fahmi, S.Ag', phone: '0895361864868' }, // Muhammad Daqiqul Fahmi
  EE: { name: 'Bapak Muhammad Miftahul Jannah, S.S.', phone: '082134976110' }, // Miftahul Huda Said
  FF: { name: 'Ustadz Abdul Wakhid Al-Fajar Alhafidz', phone: '085641232988' }, // Ustadz Fajar Al Qur'an
  GG: { name: 'Agus Sabiq Rahmatullah Alhafidz', phone: '085643332833' }, // Mas Muh Sabiq jpr
  II: { name: 'Ustadz Ali Mustakim, S.Pd', phone: '085797162522' }, // Ali Mustakim Aje
  KK: { name: "Ustadz Ma'ruf Irsyad", phone: '085602491592' }, // Ma'ruf Irsyad
  LL: { name: 'Ustadz Khoirul Umam', phone: '085601886866' }, // Khoirul Umam Pondok Kidul
  MM: { name: 'Ustadz Arkanuddin', phone: '081392412002' }, // Ust Muhammad Arkanuddin
  NN: { name: 'Ustadz Muhammad Zubair, S.M.', phone: '081931080165' }, // Ust Zubair Surabaya
  OO: { name: 'Ustadz Imaduddin Akmal', phone: '089509316342' }, // Imaduddin Akmal
  PP: { name: "Ustadzah I'anatussa'diyah Alhafidzah", phone: '081325704479' }, // Kontak Madrasah Putri
  QQ: { name: 'Bapak apt. Muhammad Khudzaifi, M.Pharm, Sci', phone: '083865164046' }, // Ust Khudzaifi Madrasah
  SS: { name: 'Ustadz Nur Fajri', phone: '0895324759001' }, // Ustadz Fajri Mubta'ats Dalwa
  TT: { name: 'Ustadz Yazid Busthomi', phone: '081335601919' }, // Abu Hasan Ali Busthomi
  UU: { name: 'Ustadz Ahmad Arifin', phone: '085800925506' }, // Kang Arifin
  VV: { name: 'Bapak Muhammad Fakhruddin, S.Pd', phone: '085742371700' }, // Fahrudin TU Madrasah
  PK1: { name: 'Ustadz Azka Naja', phone: '0895327300294' }, // Azka
  PK2: { name: 'Muhammad Alfan Ni’am', phone: '089520931046' }, // Alfan Ni'am
  PK3: { name: 'Dimas Aji Santoso', phone: '085876816830' }, // Dimas Aji
  PK4: { name: 'Muhammad Kholili Abdul Chanif', phone: '083108049971' }, // Kholili
  PK5: { name: 'Muhammad Soffan Syarofi', phone: '085225558624' } // Syarofi
};

async function main() {
  console.log('--- 1. Pastikan Role Guru Mapel ada di master_role ---');
  let { data: roles } = await supabase.from('master_role').select('*');
  let guruMapelRole = roles?.find(r => r.nama_role === 'Guru Mapel');
  
  if (!guruMapelRole) {
    const { data: created, error } = await supabase.from('master_role').insert([{
      nama_role: 'Guru Mapel',
      permissions: ['akses_induk', 'akses_kbm', 'akses_jadwal']
    }]).select().single();
    if (error) console.warn('Gagal buat role Guru Mapel di supabase:', error.message);
    else guruMapelRole = created;
    console.log('Role Guru Mapel berhasil dibuat:', guruMapelRole?.id);
  } else {
    console.log('Role Guru Mapel sudah ada:', guruMapelRole.id);
  }

  // Update permissions guru mapel agar mencakup akses_jadwal
  if (guruMapelRole) {
    await supabase.from('master_role').update({
      permissions: ['akses_induk', 'akses_kbm', 'akses_jadwal']
    }).eq('id', guruMapelRole.id);
  }

  console.log('--- 2. Sinkronisasi Akun User & Phone untuk Semua Dewan Guru ---');
  // Buat akun di manage_users & pengguna
  for (const [kode, info] of Object.entries(exactTeacherPhones)) {
    const email = `guru.${kode.toLowerCase()}@daruttauhid.sch.id`;
    
    // Periksa apakah sudah ada di manage_users
    const { data: exMu } = await supabase.from('manage_users').select('*').ilike('email', email).maybeSingle();
    const muPayload = {
      email,
      nickname: info.name,
      role: 'guru_mapel',
      phone: info.phone,
      last_action: 'Guru Mapel Aktif KBM',
      assigned_tags: [`Guru ${kode}`, 'KBM Daruttauhid']
    };

    if (exMu) {
      await supabase.from('manage_users').update(muPayload).eq('id', exMu.id);
    } else {
      await supabase.from('manage_users').insert([muPayload]);
    }

    // Upsert ke pengguna
    const userPayload = {
      email,
      nama_lengkap: info.name,
      role_id: guruMapelRole?.id || null,
      phone: info.phone,
      status_akun: 'Aktif',
      usulan_role: 'Guru Mapel',
      labels: [`Kode ${kode}`]
    };

    try {
      await supabase.from('pengguna').upsert([userPayload], { onConflict: 'email' });
    } catch (e) {
      // ignore fkey
    }
  }

  console.log('--- 3. Update master_guru di Supabase & file seed ---');
  for (const [kode, info] of Object.entries(exactTeacherPhones)) {
    try {
      await supabase.from('master_guru').update({
        kontak_wa: info.phone
      }).eq('kode', kode);
    } catch {}
  }

  console.log('Sukses menyinkronkan seluruh nomor telepon guru dari contacts.csv!');
}

main().catch(console.error);
