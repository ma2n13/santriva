const fs = require('fs');

const exactTeacherPhones = {
  A: '082332827346',
  B: '081325704479',
  C: '081904604506',
  F: '085226008393',
  G: '085200495556',
  J: '085226483800',
  K: '085325110250',
  M: '081227898530',
  N: '085102306107',
  O: '085701302131',
  P: '082247157364',
  Q: '089668517050',
  R: '089503193665',
  S: '085878595864',
  T: '085695558319',
  U: '081918139821',
  V: '082133226313',
  W: '081228615162',
  Y: '089683011487',
  AA: '082324353292',
  BB: '085870710078',
  CC: '0895364544279',
  DD: '0895361864868',
  EE: '082134976110',
  FF: '085641232988',
  GG: '085643332833',
  II: '085797162522',
  KK: '085602491592',
  LL: '085601886866',
  MM: '081392412002',
  NN: '081931080165',
  OO: '089509316342',
  PP: '081325704479',
  QQ: '083865164046',
  SS: '0895324759001',
  TT: '081335601919',
  UU: '085800925506',
  VV: '085742371700',
  PK1: '0895327300294',
  PK2: '089520931046',
  PK3: '085876816830',
  PK4: '083108049971',
  PK5: '085225558624'
};

const path = 'src/data/initialJadwalData.ts';
let code = fs.readFileSync(path, 'utf8');

Object.entries(exactTeacherPhones).forEach(([kode, phone]) => {
  // Replace in INITIAL_MASTER_GURU block
  const pattern = new RegExp(`("kode":\\s*"${kode}",[\\s\\S]*?"status_aktif":\\s*true)`, 'g');
  code = code.replace(pattern, `$1,\n    "kontak_wa": "${phone}"`);
});

fs.writeFileSync(path, code, 'utf8');
console.log('Injected phone numbers into initialJadwalData.ts!');
