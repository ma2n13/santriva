const fs = require('fs');
const Papa = require('papaparse');

const content = fs.readFileSync('D:/Data/Downloads/Others/contacts.csv', 'utf8');
const parsed = Papa.parse(content, { header: true }).data;

// Teachers list from initialJadwalData
const teachers = [
  { no: 1, kode: 'A', nama: 'KH. Mundziri Jauhari' },
  { no: 2, kode: 'B', nama: 'KH. Ahmad Roziqin, Lc. M.Pd' },
  { no: 3, kode: 'C', nama: 'Ustadz Kamal Muqoddas, S.S., S.Pd' },
  { no: 4, kode: 'F', nama: 'KH. Mutholib, S.Pd' },
  { no: 5, kode: 'G', nama: 'Kyai Amirudin, S.H.I.' },
  { no: 6, kode: 'J', nama: 'Kyai Ahmad Mudhoffar Al Hafidz' },
  { no: 7, kode: 'K', nama: "Ustadz Muhammad Sya'roni, S.Kom.I" },
  { no: 8, kode: 'M', nama: 'Bapak Zaenal Arifin, S.Si.' },
  { no: 9, kode: 'N', nama: 'Bapak Muhammad Nuh Thobroni, S.S.' },
  { no: 10, kode: 'O', nama: 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.' },
  { no: 11, kode: 'P', nama: 'KH. Muhammad Maimun Jauhari, Lc.' },
  { no: 12, kode: 'Q', nama: 'Ustadz Ahmad Harir, S.Pd.' },
  { no: 13, kode: 'R', nama: 'Ustadz Abdul Halim Mahmud, S.Pd' },
  { no: 14, kode: 'S', nama: 'Ustadz Muhammad Zaenal Mabrur, S.M.' },
  { no: 15, kode: 'T', nama: 'Agus Lubab Muhammad, Lc.' },
  { no: 16, kode: 'U', nama: 'KH. Abdurrahman Jauhari, S.Psi' },
  { no: 17, kode: 'V', nama: 'Ustadz H. Maufur Niam' },
  { no: 18, kode: 'W', nama: "Bapak Ahmad Asy'ari, S.S., M.Pd." },
  { no: 19, kode: 'Y', nama: 'Ustadz Alex Usman, S.Pd' },
  { no: 20, kode: 'AA', nama: 'Ustadz Arif Abdul Wahid, S.Pd' },
  { no: 21, kode: 'BB', nama: 'Ustadz Akhmad Ghozali' },
  { no: 22, kode: 'CC', nama: 'Bapak Bayu Saputro, S.Pd.' },
  { no: 23, kode: 'DD', nama: 'Agus Muhammad Daqiqul Fahmi, S.Ag' },
  { no: 24, kode: 'EE', nama: 'Bapak Muhammad Miftahul Jannah, S.S.' },
  { no: 25, kode: 'FF', nama: 'Ustadz Abdul Wakhid Al-Fajar Alhafidz' },
  { no: 26, kode: 'GG', nama: 'Agus Sabiq Rahmatullah Alhafidz' },
  { no: 27, kode: 'II', nama: 'Ustadz Ali Mustakim, S.Pd' },
  { no: 28, kode: 'KK', nama: "Ustadz Ma'ruf Irsyad" },
  { no: 29, kode: 'LL', nama: 'Ustadz Khoirul Umam' },
  { no: 30, kode: 'MM', nama: 'Ustadz Arkanuddin' },
  { no: 31, kode: 'NN', nama: 'Ustadz Muhammad Zubair, S.M.' },
  { no: 32, kode: 'OO', nama: 'Ustadz Imaduddin Akmal' },
  { no: 33, kode: 'PP', nama: "Ustadzah I'anatussa'diyah Alhafidzah" },
  { no: 34, kode: 'QQ', nama: 'Bapak apt. Muhammad Khudzaifi, M.Pharm, Sci' },
  { no: 35, kode: 'SS', nama: 'Ustadz Nur Fajri' },
  { no: 36, kode: 'TT', nama: 'Ustadz Yazid Busthomi' },
  { no: 37, kode: 'UU', nama: 'Ustadz Ahmad Arifin' },
  { no: 38, kode: 'VV', nama: 'Bapak Muhammad Fakhruddin, S.Pd' },
  // Guru Piket
  { no: 39, kode: 'PK1', nama: 'Ustadz Azka Naja' },
  { no: 40, kode: 'PK2', nama: 'Muhammad Alfan Ni’am' },
  { no: 41, kode: 'PK3', nama: 'Dimas Aji Santoso' },
  { no: 42, kode: 'PK4', nama: 'Muhammad Kholili Abdul Chanif' },
  { no: 43, kode: 'PK5', nama: 'Muhammad Soffan Syarofi' },
];

function normalize(s) {
  return (s || '')
    .toLowerCase()
    .replace(/(kh\.|ustadz|ustadzah|kyai|bapak|agus|apt\.|alhafidz|alhafidzah|al-hafiz|s\.pd|s\.s|s\.kom\.i|s\.e|s\.si|s\.th\.i|s\.ag|s\.m|m\.pd|lc|m\.pharm|sci|s\.psi)/gi, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPhone(val) {
  if (!val) return null;
  const first = val.split(':::')[0].trim();
  let cleaned = first.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+62')) cleaned = '0' + cleaned.slice(3);
  if (cleaned.startsWith('62')) cleaned = '0' + cleaned.slice(2);
  return cleaned || null;
}

const teacherMatches = [];

teachers.forEach(t => {
  const normTeacher = normalize(t.nama);
  const words = normTeacher.split(' ').filter(w => w.length >= 3 && w !== 'muhammad' && w !== 'ahmad');
  
  let bestMatch = null;
  let bestScore = 0;

  for (const c of parsed) {
    const cFullName = [c['First Name'], c['Middle Name'], c['Last Name'], c['Nickname'], c['File As']].filter(Boolean).join(' ');
    const normC = normalize(cFullName);
    const phone = cleanPhone(c['Phone 1 - Value']) || cleanPhone(c['Phone 2 - Value']);
    if (!phone) continue;

    let score = 0;
    words.forEach(w => {
      if (normC.includes(w)) score += 3;
    });

    if (normC.includes(normTeacher)) score += 6;

    if (score > bestScore && score >= 3) {
      bestScore = score;
      bestMatch = { nameInContact: cFullName, phone, score };
    }
  }

  teacherMatches.push({
    ...t,
    match: bestMatch
  });
});

console.log('=== MATCHING GURU WITH CONTACTS.CSV ===');
teacherMatches.forEach(m => {
  console.log(`[${m.kode}] ${m.nama} => ${m.match ? m.match.phone + ' (' + m.match.nameInContact + ')' : 'NONE'}`);
});
