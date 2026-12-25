import type {
  MataPelajaranRaportDef,
  PredikatRaportAr,
  PredikatRaportId,
  NilaiMapelItem,
  RaportSemesterRecord
} from '../types/raport';

export const MADRASAH_INFO = {
  nama_ar: 'مَدْرَسَةُ دَارِ التَّوْحِيْدِ العَلَوِيَّةِ',
  calligraphy_img: '/madrasah_calligraphy.png',
  logo_img: '/madrasah_logo.jpg',
  nama_id: 'MADRASAH DINIYAH & PONDOK PESANTREN DARUTTAUHID AL-\'ALAWIYYAH',
  yayasan: 'YAYASAN PONDOK PESANTREN DARUTTAUHID',
  nsm: '131233200085',
  npsn: '69987654',
  alamat: 'Jl. KM Sukri No. 99, Potroyudan, Jepara, Jawa Tengah, 59412',
  email: 'daruttauhid.jepara@gmail.com',
  telepon: '(0291) 59286',
  kepala_madrasah: 'KH. Mundziri Jauhari',
  kota: 'Jepara',
  kota_ar: 'جفارا'
};

export const DEFAULT_MAPEL_RAPORT: MataPelajaranRaportDef[] = [
  {
    id: 'mapel_nahwu',
    nama_ar: 'النَّحْوُ',
    nama_id: 'Nahwu (Jurumiyyah / Imrithi / Alfiyyah)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 1
  },
  {
    id: 'mapel_shorof',
    nama_ar: 'الصَّرْفُ',
    nama_id: 'Shorof (Al-Amtsilah At-Tashrifiyyah)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 2
  },
  {
    id: 'mapel_fiqih',
    nama_ar: 'الفِقْهُ',
    nama_id: 'Fikih (Safinatun Naja / Taqrib / Fathul Qorib)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 3
  },
  {
    id: 'mapel_tauhid',
    nama_ar: 'التَّوْحِيْدُ',
    nama_id: 'Tauhid (Aqidatul Awam / Tijan Ad-Darari)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 4
  },
  {
    id: 'mapel_akhlaq',
    nama_ar: 'الأَخْلَاقُ وَالتَّصَوُّفُ',
    nama_id: 'Akhlaq wa At-Tashowwuf (Taisirul Kholaq / Washoya)',
    kategori: 'Pesantren',
    kkm: 75,
    urutan: 5
  },
  {
    id: 'mapel_tafsir',
    nama_ar: 'التَّفْسِيْرُ',
    nama_id: 'Tafsir (Tafsir Jalalain / Ayat Ahkam)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 6
  },
  {
    id: 'mapel_hadits',
    nama_ar: 'الحَدِيْثُ الشَّرِيْفُ',
    nama_id: 'Hadits Syarif (Arba\'in Nawawi / Bulughul Maram)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 7
  },
  {
    id: 'mapel_mustholah',
    nama_ar: 'مُصْطَلَحُ الحَدِيْثِ',
    nama_id: 'Mustholah Hadits (Al-Bayquniyyah)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 8
  },
  {
    id: 'mapel_ushul_fiqh',
    nama_ar: 'أُصُوْلُ الفِقْهِ',
    nama_id: 'Ushul Fiqh (Al-Waraqat / Lathaif)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 9
  },
  {
    id: 'mapel_qowaid_fiqh',
    nama_ar: 'القَوَاعِدُ الفِقْهِيَّةُ',
    nama_id: 'Qawa\'id Fiqhiyyah (Al-Faraidul Bahiyyah)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 10
  },
  {
    id: 'mapel_balaghoh',
    nama_ar: 'البَلَاغَةُ',
    nama_id: 'Balaghah (Al-Jauharul Maknun / Bayan)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 11
  },
  {
    id: 'mapel_tajwid',
    nama_ar: 'التَّجْوِيْدُ وَالقِرَاءَةُ',
    nama_id: 'Tajwid wa Al-Qira\'ah (Tuhfah / Jazariyyah)',
    kategori: 'Pesantren',
    kkm: 75,
    urutan: 12
  },
  {
    id: 'mapel_faroidh',
    nama_ar: 'الفَرَائِضُ (المَوَارِيْثُ)',
    nama_id: 'Faroidh (Ilmu Waris Islam)',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 13
  },
  {
    id: 'mapel_khoth',
    nama_ar: 'الخَطُّ العَرَبِيُّ وَالإِمْلَاءُ',
    nama_id: 'Khoth Arabi wa Al-Imla\'',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 14
  },
  {
    id: 'mapel_tarikh',
    nama_ar: 'تَارِيْخُ التَّشْرِيْعِ وَالسِّيْرَةُ',
    nama_id: 'Tarikh Tasyri\' wa As-Sirah An-Nabawiyyah',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 15
  },
  {
    id: 'mapel_bahasa_arab',
    nama_ar: 'اللُّغَةُ العَرَبِيَّةُ (مُحَادَثَةٌ وَإِنْشَاءٌ)',
    nama_id: 'Bahasa Arab (Muhadatsah wa Insya\')',
    kategori: 'Pesantren',
    kkm: 70,
    urutan: 16
  },
  {
    id: 'mapel_bahasa_indonesia',
    nama_ar: 'اللُّغَةُ الإِنْدُوْنِيْسِيَّةُ',
    nama_id: 'Bahasa Indonesia',
    kategori: 'Umum',
    kkm: 70,
    urutan: 17
  },
  {
    id: 'mapel_bahasa_inggris',
    nama_ar: 'اللُّغَةُ الإِنْجِلِيْزِيَّةُ',
    nama_id: 'Bahasa Inggris',
    kategori: 'Umum',
    kkm: 70,
    urutan: 18
  },
  {
    id: 'mapel_matematika',
    nama_ar: 'الرِّيَاضِيَّاتُ',
    nama_id: 'Matematika',
    kategori: 'Umum',
    kkm: 65,
    urutan: 19
  },
  {
    id: 'mapel_ipa',
    nama_ar: 'العُلُوْمُ الطَّبِيْعِيَّةُ (IPA)',
    nama_id: 'Ilmu Pengetahuan Alam',
    kategori: 'Umum',
    kkm: 65,
    urutan: 20
  }
];

// ==========================================
// KONVERSI ANGKA ARAB (٠ - ٩)
// ==========================================
export function toArabicDigits(num: number | string): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num).replace(/[0-9]/g, (w) => arabicDigits[+w]);
}

// ==========================================
// FORMAT NILAI RATA-RATA (2 DIGIT DESIMAL, KOMA INDONESIA: cth 67,90)
// ==========================================
export function roundRataRata(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Number(val.toFixed(2));
}

export function formatRataRata(
  val: number | string | null | undefined,
  emptyFallback = '0,00'
): string {
  if (val === null || val === undefined || val === '') return emptyFallback;
  const num = typeof val === 'string' ? Number(val.replace(',', '.')) : Number(val);
  if (!Number.isFinite(num)) return emptyFallback;
  return num.toFixed(2).replace('.', ',');
}

// ==========================================
// PREDIKAT ARAB & INDONESIA
// ==========================================
export function getPredikatRaport(
  nilai: number,
  kkm = 40
): { ar: PredikatRaportAr; id: PredikatRaportId; badgeColor: string } {
  if (nilai < kkm) {
    return { ar: 'راسب', id: 'Kurang', badgeColor: 'bg-rose-100 text-rose-800 border-rose-300' };
  }
  if (nilai >= 90) {
    return { ar: 'ممتاز', id: 'Istimewa', badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
  }
  if (nilai >= 80) {
    return { ar: 'جيد جداً', id: 'Sangat Baik', badgeColor: 'bg-teal-100 text-teal-800 border-teal-300' };
  }
  if (nilai >= 70) {
    return { ar: 'جيد', id: 'Baik', badgeColor: 'bg-blue-100 text-blue-800 border-blue-300' };
  }
  return { ar: 'مقبول', id: 'Cukup', badgeColor: 'bg-amber-100 text-amber-800 border-amber-300' };
}

// ==========================================
// TERBILANG NILAI DALAM BAHASA ARAB
// ==========================================
const ONES_AR = ['', 'وَاحِدٌ', 'اِثْنَانِ', 'ثَلَاثَةٌ', 'أَرْبَعَةٌ', 'خَمْسَةٌ', 'سِتَّةٌ', 'سَبْعَةٌ', 'ثَمَانِيَةٌ', 'تِسْعَةٌ'];
const TEENS_AR = ['عَشَرَةٌ', 'أَحَدَ عَشَرَ', 'اثْنَا عَشَرَ', 'ثَلَاثَةَ عَشَرَ', 'أَرْبَعَةَ عَشَرَ', 'خَمْسَةَ عَشَرَ', 'سِتَّةَ عَشَرَ', 'سَبْعَةَ عَشَرَ', 'ثَمَانِيَةَ عَشَرَ', 'تِسْعَةَ عَشَرَ'];
const TENS_AR = ['', 'عِشْرُوْنَ', 'ثَلَاثُوْنَ', 'أَرْبَعُوْنَ', 'خَمْسُوْنَ', 'سِتُّوْنَ', 'سَبْعُوْنَ', 'ثَمَانُوْنَ', 'تِسْعُوْنَ'];
const HUNDREDS_AR = ['', 'مِائَةٌ', 'مِائَتَانِ', 'ثَلَاثُمِائَةٍ', 'أَرْبَعُمِائَةٍ', 'خَمْسُمِائَةٍ', 'سِتُّمِائَةٍ', 'سَبْعُمِائَةٍ', 'ثَمَانُمِائَةٍ', 'تِسْعُمِائَةٍ'];
const THOUSANDS_AR = ['', 'أَلْفٌ', 'أَلْفَانِ', 'ثَلَاثَةُ آلَافٍ', 'أَرْبَعَةُ آلَافٍ', 'خَمْسَةُ آلَافٍ', 'سِتَّةُ آلَافٍ', 'سَبْعَةُ آلَافٍ', 'ثَمَانِيَةُ آلَافٍ', 'تِسْعَةُ آلَافٍ'];

export function scoreToArabicWords(score: number): string {
  const n = Math.round(score);
  if (n <= 0) return 'صِفْرٌ';
  if (n < 10) return ONES_AR[n];
  if (n < 20) return TEENS_AR[n - 10];
  if (n < 100) {
    const tensIndex = Math.floor(n / 10) - 1;
    const onesDigit = n % 10;
    if (onesDigit === 0) {
      return TENS_AR[tensIndex];
    }
    return `${ONES_AR[onesDigit]} وَ${TENS_AR[tensIndex]}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    if (rem === 0) return HUNDREDS_AR[h];
    return `${HUNDREDS_AR[h]} وَ${scoreToArabicWords(rem)}`;
  }
  if (n < 10000) {
    const th = Math.floor(n / 1000);
    const rem = n % 1000;
    if (rem === 0) return THOUSANDS_AR[th];
    return `${THOUSANDS_AR[th]} وَ${scoreToArabicWords(rem)}`;
  }
  return toArabicDigits(n);
}

// ==========================================
// GENERATOR NILAI AWAL SAMPEL PER MAPEL
// ==========================================
export function createDefaultNilaiItems(): NilaiMapelItem[] {
  return DEFAULT_MAPEL_RAPORT.map(mapel => {
    // Memberikan nilai baseline realistis antara 75 - 92
    const nilai = Math.floor(74 + Math.random() * 19);
    const predikat = getPredikatRaport(nilai);
    return {
      mapel_id: mapel.id,
      nama_ar: mapel.nama_ar,
      nama_id: mapel.nama_id,
      nilai_angka: nilai,
      predikat_ar: predikat.ar,
      predikat_id: predikat.id,
      nilai_huruf_ar: scoreToArabicWords(nilai)
    };
  });
}

// ==========================================
// DATA RAPORT CONTOH & SAMPEL PERCOBAAN
// ==========================================
export const SAMPLE_PERCOBAAN_RAPORT: RaportSemesterRecord = {
  id: 'raport_e103a6bb-eee6-4bf1-857a-a923dca0b7bb_2026_2027_Ganjil',
  santri_id: 'e103a6bb-eee6-4bf1-857a-a923dca0b7bb',
  tahun_ajaran: '2026/2027',
  semester: 'Ganjil',
  semester_ar: 'الفَصْلُ الدِّرَاسِيُّ الأَوَّلُ',
  kelas: 'VIII',
  nama_lengkap: 'Percobaan Tes Kelas 8',
  nis: '202608088',
  nisn: '0087654321',
  asrama: 'Al-Ghazali',
  total_nilai: 1720,
  rata_rata: 86.0,
  peringkat: 1,
  total_santri_kelas: 1,
  nilai_items: [
    { mapel_id: 'mapel_nahwu', nama_ar: 'النَّحْوُ', nama_id: 'Nahwu (Jurumiyyah / Imrithi / Alfiyyah)', nilai_angka: 88, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'ثَمَانِيَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_shorof', nama_ar: 'الصَّرْفُ', nama_id: 'Shorof (Al-Amtsilah At-Tashrifiyyah)', nilai_angka: 86, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'سِتَّةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_fiqih', nama_ar: 'الفِقْهُ', nama_id: 'Fikih (Safinatun Naja / Taqrib / Fathul Qorib)', nilai_angka: 92, predikat_ar: 'ممتاز', predikat_id: 'Istimewa', nilai_huruf_ar: 'اثْنَانِ وَتِسْعُوْنَ' },
    { mapel_id: 'mapel_tauhid', nama_ar: 'التَّوْحِيْدُ', nama_id: 'Tauhid (Aqidatul Awam / Tijan Ad-Darari)', nilai_angka: 90, predikat_ar: 'ممتاز', predikat_id: 'Istimewa', nilai_huruf_ar: 'تِسْعُوْنَ' },
    { mapel_id: 'mapel_akhlaq', nama_ar: 'الأَخْلَاقُ وَالتَّصَوُّفُ', nama_id: 'Akhlaq wa At-Tashowwuf (Taisirul Kholaq / Washoya)', nilai_angka: 95, predikat_ar: 'ممتاز', predikat_id: 'Istimewa', nilai_huruf_ar: 'خَمْسَةٌ وَتِسْعُوْنَ' },
    { mapel_id: 'mapel_tafsir', nama_ar: 'التَّفْسِيْرُ', nama_id: 'Tafsir (Tafsir Jalalain / Ayat Ahkam)', nilai_angka: 85, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'خَمْسَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_hadits', nama_ar: 'الحَدِيْثُ الشَّرِيْفُ', nama_id: 'Hadits Syarif (Arba\'in Nawawi / Bulughul Maram)', nilai_angka: 89, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'تِسْعَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_mustholah', nama_ar: 'مُصْطَلَحُ الحَدِيْثِ', nama_id: 'Mustholah Hadits (Al-Bayquniyyah)', nilai_angka: 84, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'أَرْبَعَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_ushul_fiqh', nama_ar: 'أُصُوْلُ الفِقْهِ', nama_id: 'Ushul Fiqh (Al-Waraqat / Lathaif)', nilai_angka: 82, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'اثْنَانِ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_qowaid_fiqh', nama_ar: 'القَوَاعِدُ الفِقْهِيَّةُ', nama_id: 'Qawa\'id Fiqhiyyah (Al-Faraidul Bahiyyah)', nilai_angka: 85, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'خَمْسَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_balaghoh', nama_ar: 'البَلَاغَةُ', nama_id: 'Balaghah (Al-Jauharul Maknun / Bayan)', nilai_angka: 83, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'ثَلَاثَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_tajwid', nama_ar: 'التَّجْوِيْدُ وَالقِرَاءَةُ', nama_id: 'Tajwid wa Al-Qira\'ah (Tuhfah / Jazariyyah)', nilai_angka: 94, predikat_ar: 'ممتاز', predikat_id: 'Istimewa', nilai_huruf_ar: 'أَرْبَعَةٌ وَتِسْعُوْنَ' },
    { mapel_id: 'mapel_faroidh', nama_ar: 'الفَرَائِضُ (المَوَارِيْثُ)', nama_id: 'Faroidh (Ilmu Waris Islam)', nilai_angka: 79, predikat_ar: 'جيد', predikat_id: 'Baik', nilai_huruf_ar: 'تِسْعَةٌ وَسَبْعُوْنَ' },
    { mapel_id: 'mapel_khoth', nama_ar: 'الخَطُّ العَرَبِيُّ وَالإِمْلَاءُ', nama_id: 'Khoth Arabi wa Al-Imla\'', nilai_angka: 87, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'سَبْعَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_tarikh', nama_ar: 'تَارِيْخُ التَّشْرِيْعِ وَالسِّيْرَةُ', nama_id: 'Tarikh Tasyri\' wa As-Sirah An-Nabawiyyah', nilai_angka: 88, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'ثَمَانِيَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_bahasa_arab', nama_ar: 'اللُّغَةُ العَرَبِيَّةُ (مُحَادَثَةٌ وَإِنْشَاءٌ)', nama_id: 'Bahasa Arab (Muhadatsah wa Insya\')', nilai_angka: 88, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'ثَمَانِيَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_bahasa_indonesia', nama_ar: 'اللُّغَةُ الإِنْدُوْنِيْسِيَّةُ', nama_id: 'Bahasa Indonesia', nilai_angka: 86, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'سِتَّةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_bahasa_inggris', nama_ar: 'اللُّغَةُ الإِنْجِلِيْزِيَّةُ', nama_id: 'Bahasa Inggris', nilai_angka: 84, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'أَرْبَعَةٌ وَثَمَانُوْنَ' },
    { mapel_id: 'mapel_matematika', nama_ar: 'الرِّيَاضِيَّاتُ', nama_id: 'Matematika', nilai_angka: 78, predikat_ar: 'جيد', predikat_id: 'Baik', nilai_huruf_ar: 'ثَمَانِيَةٌ وَسَبْعُوْنَ' },
    { mapel_id: 'mapel_ipa', nama_ar: 'العُلُوْمُ الطَّبِيْعِيَّةُ (IPA)', nama_id: 'Ilmu Pengetahuan Alam', nilai_angka: 84, predikat_ar: 'جيد جداً', predikat_id: 'Sangat Baik', nilai_huruf_ar: 'أَرْبَعَةٌ وَثَمَانُوْنَ' }
  ],
  kbm_summary: {
    total_jam_wajib: 240,
    hadir: 228,
    sakit: 6,
    izin: 4,
    alpha: 2,
    persentase: 95,
    status_evaluasi: 'Sangat Baik'
  },
  pondok_summary: {
    total_pelanggaran: 3,
    selesai_tazir: 2,
    belum_tazir: 1,
    predikat_disiplin_ar: 'جيد جداً',
    predikat_disiplin_id: 'Sangat Baik (Dalam Pembinaan Tuntas)',
    kategori_terbanyak: 'Muhafadhoh & Sholat Berjamaah',
    catatan_takziran: 'Tercatat 3 kali evaluasi ketertiban (Jama\'ah Subuh, Ro\'an, dan Muhafadhoh). Dua takzir pembinaan telah tuntas dilaksanakan, dan 1 setoran hafalan muhafadhoh dalam proses penuntasan.'
  },
  ai_review: {
    analisa_akademik: 'Alhamdulillah, ananda Percobaan Tes Kelas 8 menunjukkan capaian akademik yang sangat membanggakan pada semester ini dengan rata-rata 86.0. Pemahaman terhadap materi kitab salaf maupun mata pelajaran umum sangat baik, khususnya pada materi Akhlaq wa At-Tashowwuf (95), Tajwid wa Al-Qira\'ah (94), dan Fikih (92). Kehadiran KBM tercatat prima (95%). Ketekunan dalam menyimak penjelasan asatidz di kelas tercermin nyata dari hasil evaluasi yang memuaskan.',
    evaluasi_kedisiplinan: 'Dalam kegiatan harian pondok pesantren, ananda cukup aktif dan bertanggung jawab. Tercatat 3 kali evaluasi ketertiban (didominasi kegiatan: Muhafadhoh & Sholat Berjamaah). Sebagian besar telah diselesaikan dengan takzir pembinaan edukatif membaca surat Yasin dan ro\'an kebersihan. Diperlukan perhatian agar ananda menuntaskan sisa setoran bait nadhom tepat waktu.',
    masukan_santri: 'Kepada ananda Percobaan Tes Kelas 8, ketahuilah bahwa menuntut ilmu di pesantren membutuhkan kesabaran, adab yang luhur kepada guru, dan keikhlasan. Tingkatkan terus hafalan nadhom serta pemahaman isi kitab. Jadikan setiap waktu di pesantren sebagai bekal berharga untuk menggapai ridha Allah SWT.',
    saran_orangtua: 'Kepada Bapak/Ibu Wali Santri, kami menghaturkan terima kasih atas doa dan kepercayaannya. Selama ananda berada di rumah pada masa liburan semester, kami memohon bantuan Bapak/Ibu untuk tetap memantau rutinitas shalat berjamaah tepat waktu, membaca Al-Qur\'an setiap ba\'da Maghrib/Subuh, serta membatasi penggunaan gawai demi menjaga hafalan dan ketenangan jiwa ananda.',
    catatan_wali_kelas: 'Prestasi ananda sangat baik dan layak diapresiasi. Pertahankan semangat belajar, tawadhu\', dan jadilah teladan bagi teman-teman sekelas.',
    status_tinjauan: 'Ditinjau',
    model_used: 'Gemini 1.5 Flash (AI Terintegrasi)',
    generated_at: new Date().toISOString()
  },
  wali_kelas_nama: 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.',
  wali_kelas_nip: '',
  kepala_madrasah_nama: 'KH. Mundziri Jauhari',
  tanggal_raport_hijri: '٢٠ جُمَادَى الآخِرَةِ ١٤٤٨ هـ',
  tanggal_raport_masehi: '22 Oktober 2026',
  status: 'Ditinjau',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString()
};

export const INITIAL_RAPORT_MAP: Record<string, RaportSemesterRecord> = {
  [SAMPLE_PERCOBAAN_RAPORT.id]: SAMPLE_PERCOBAAN_RAPORT
};
