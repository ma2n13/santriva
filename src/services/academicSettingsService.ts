import { supabase } from '../lib/supabase';
import { hasAnyGeminiApiKey, runWithGeminiFailover, GEMINI_DEFAULT_MODEL } from '../lib/gemini';
import type { SemesterType } from '../types/raport';

export interface SemesterPeriodConfig {
  tahun_ajaran: string;
  semester: SemesterType;
  periode_mulai: string; // YYYY-MM-DD
  periode_selesai: string; // YYYY-MM-DD
  tanggal_raport_iso: string; // YYYY-MM-DD
  tanggal_raport_masehi: string; // e.g. "Jepara, 20 Desember 2026 M"
  tanggal_raport_hijri: string; // e.g. "جفارا، 23 جمادى الآخرة 1448 هـ"
  kota_id: string;
  kota_ar: string;
  kkm_default?: number;
  kkm_per_mapel?: Record<string, number>;
  updated_at?: string;
}

export interface ArabicNameEntry {
  nama_arab: string;
  verified: boolean;
  source: 'ai' | 'transliteration' | 'manual';
  updated_at: string;
}

const STORAGE_KEYS = {
  SEMESTER_CONFIGS: 'santriva_academic_semester_configs_v1',
  MAPEL_ARABIC_OVERRIDES: 'santriva_mapel_arabic_overrides_v1',
  SANTRI_ARABIC_NAMES: 'santriva_santri_arabic_names_v1'
};

// =========================================================================
// 1. KAMUS TERJEMAHAN MATA PELAJARAN (INDONESIA <-> ARAB BERHARAKAT)
// =========================================================================
export const DEFAULT_SUBJECT_ARABIC_DICT: Record<string, string> = {
  'akhlak': 'الأَخْلَاقُ',
  'akhlaq': 'الأَخْلَاقُ',
  'akidah akhlak': 'العَقِيْدَةُ وَالأَخْلَاقُ',
  'aqidah akhlak': 'العَقِيْدَةُ وَالأَخْلَاقُ',
  'al i\'rob': 'الإِعْرَابُ',
  'i\'rob': 'الإِعْرَابُ',
  'al-qur\'an': 'القُرْآنُ الكَرِيْمُ',
  'alqur\'an': 'القُرْآنُ الكَرِيْمُ',
  'alqur\'an hadits': 'القُرْآنُ وَالحَدِيْثُ',
  'al-qur\'an hadits': 'القُرْآنُ وَالحَدِيْثُ',
  'arabiyyah dalwa': 'اللُّغَةُ العَرَبِيَّةُ (دَارُ اللُّغَةِ وَالدَّعْوَةِ)',
  'arudh': 'عِلْمُ العَرُوْضِ',
  'aswaja': 'أَهْلُ السُّنَّةِ وَالجَمَاعَةِ',
  'bahasa arab': 'اللُّغَةُ العَرَبِيَّةُ',
  'bahasa indonesia': 'اللُّغَةُ الإِنْدُوْنِيْسِيَّةُ',
  'bahasa inggris': 'اللُّغَةُ الإِنْجِلِيْزِيَّةُ',
  'balaghoh': 'البَلَاغَةُ',
  'balaghah': 'البَلَاغَةُ',
  'balaghoh (badi\')': 'البَلَاغَةُ (عِلْمُ البَدِيْعِ)',
  'balaghoh (bayan)': 'البَلَاغَةُ (عِلْمُ البَيَانِ)',
  'balaghoh (ma\'ani)': 'البَلَاغَةُ (عِلْمُ المَعَانِي)',
  'cadangan / pembina': 'التَّوْجِيْهُ وَالإِرْشَادُ',
  'ekonomi': 'عِلْمُ الاقْتِصَادِ',
  'faroidh': 'عِلْمُ الفَرَائِضِ',
  'faraidh': 'عِلْمُ الفَرَائِضِ',
  'fasholatan': 'فَصْلُ الصَّلَاةِ (الفَصَلَاتَانِ)',
  'fikih': 'الفِقْهُ الإِسْلَامِيُّ',
  'fiqih': 'الفِقْهُ الإِسْلَامِيُّ',
  'fikih kemenag': 'الفِقْهُ المَدْرَسِيُّ',
  'fikih pesantren': 'الفِقْهُ الإِسْلَامِيُّ',
  'fiqhus siroh': 'فِقْهُ السِّيْرَةِ النَّبَوِيَّةِ',
  'geografi': 'الجُغْرَافِيَا',
  'hadits': 'الحَدِيْثُ الشَّرِيْفُ',
  'hadits ahkam': 'أَحَادِيْثُ الأَحْكَامِ',
  'i\'lal': 'عِلْمُ الإِعْلَالِ',
  'ipa': 'العُلُوْمُ الطَّبِيْعِيَّةُ',
  'ilmu pengetahuan alam': 'العُلُوْمُ الطَّبِيْعِيَّةُ',
  'ips': 'العُلُوْمُ الاجْتِمَاعِيَّةُ',
  'ilmu pengetahuan sosial': 'العُلُوْمُ الاجْتِمَاعِيَّةُ',
  'ke-nu-an': 'مَبَادِئُ نَهْضَةِ العُلَمَاءِ',
  'khoth': 'الخَطُّ العَرَبِيُّ',
  'khot': 'الخَطُّ العَرَبِيُّ',
  'manthiq': 'عِلْمُ المَنْطِقِ',
  'mantiq': 'عِلْمُ المَنْطِقِ',
  'matematika': 'الرِّيَاضِيَّاتُ',
  'muntakhobat': 'المُنْتَخَبَاتُ',
  'mustholah': 'مُصْطَلَحُ الحَدِيْثِ',
  'mustholah hadits': 'مُصْطَلَحُ الحَدِيْثِ',
  'nahwu': 'عِلْمُ النَّحْوِ',
  'pegon+imla\'': 'الكِتَابَةُ وَالإِمْلَاءُ',
  'imla\'': 'الإِمْلَاءُ',
  'pkn': 'التَّرْبِيَةُ الوَطَنِيَّةُ',
  'ppkn': 'التَّرْبِيَةُ الوَطَنِيَّةُ',
  'qiro\'ah sab\'ah': 'القِرَاءَاتُ السَّبْعُ',
  'qiroatul kutub': 'قِرَاءَةُ الكُتُبِ التُّرَاثِيَّةِ',
  'qowa\'id fiqh': 'القَوَاعِدُ الفِقْهِيَّةُ',
  'qowaid fiqh': 'القَوَاعِدُ الفِقْهِيَّةُ',
  'qowa\'idul i\'rob': 'قَوَاعِدُ الإِعْرَابِ',
  'risalatul mahidh': 'رِسَالَةُ المَحِيْضِ',
  'sejarah': 'التَّارِيْخُ',
  'shorof': 'عِلْمُ الصَّرْفِ',
  'sharaf': 'عِلْمُ الصَّرْفِ',
  'siroh 1': 'السِّيْرَةُ النَّبَوِيَّةُ ١',
  'siroh 2': 'السِّيْرَةُ النَّبَوِيَّةُ ٢',
  'siroh': 'السِّيْرَةُ النَّبَوِيَّةُ',
  'ski': 'تَارِيْخُ الحَضَارَةِ الإِسْلَامِيَّةِ',
  'sosiologi': 'عِلْمُ الاجْتِمَاعِ',
  'tafsir': 'التَّفْسِيْرُ',
  'tajwid': 'عِلْمُ التَّجْوِيْدِ',
  'tarikh tasyri\'': 'تَارِيْخُ التَّشْرِيْعِ الإِسْلَامِيِّ',
  'tauhid': 'عِلْمُ التَّوْحِيْدِ',
  'ulumul qur\'an': 'عُلُوْمُ القُرْآنِ',
  'ushul fiqh': 'أُصُوْلُ الفِقْهِ',
  'usroh': 'فِقْهُ الأُسْرَةِ',
  'biologi': 'عِلْمُ الأَحْيَاءِ',
  'fisika': 'الفِيْزِيَاءُ',
  'kimia': 'الكِيْمِيَاءُ',
  'informatika': 'المَعْلُوْمَاتِيَّةُ',
  'penjas': 'التَّرْبِيَةُ البَدَنِيَّةُ',
  'pjok': 'التَّرْبِيَةُ البَدَنِيَّةُ',
  'seni budaya': 'الفُنُوْنُ وَالثَّقَافَةُ',
  'bahasa jawa': 'اللُّغَةُ الجَاوِيَّةُ',
  'tahfidz': 'تَحْفِيْظُ القُرْآنِ',
  'tahfidzul qur\'an': 'تَحْفِيْظُ القُرْآنِ',
  'muhawarah arabiyyah': 'المُحَاوَرَةُ العَرَبِيَّةُ',
  'muhawarah': 'المُحَاوَرَةُ العَرَبِيَّةُ',
  'muhawaroh': 'المُحَاوَرَةُ العَرَبِيَّةُ',
  'tarikh': 'التَّارِيْخُ',
  'mahfudzot': 'المَحْفُوْظَاتُ',
  'hafalan al-qur\'an': 'حِفْظُ القُرْآنِ',
  'hafalan mutun': 'حِفْظُ المَتُوْنِ',
  'al qur\'an': 'القُرْآنُ الكَرِيْمُ',
  'al-i\'rob': 'الإِعْرَابُ',
  'qowaidul i\'rob': 'قَوَاعِدُ الإِعْرَابِ',
  'qowaidul fiqih': 'القَوَاعِدُ الفِقْهِيَّةُ',
  'qowaid': 'القَوَاعِدُ الفِقْهِيَّةُ',
  'fiqh siroh': 'فِقْهُ السِّيْرَةِ النَّبَوِيَّةِ',
  'mafahim': 'المَفَاهِيْمُ',
  'aridh': 'عِلْمُ العَرُوْضِ',
  'maani': 'البَلَاغَةُ (عِلْمُ المَعَانِي)',
  'ma\'ani': 'البَلَاغَةُ (عِلْمُ المَعَانِي)',
  'bayan': 'البَلَاغَةُ (عِلْمُ البَيَانِ)',
  'badi\'': 'البَلَاغَةُ (عِلْمُ البَدِيْعِ)',
  'imla\'/ pegon': 'الكِتَابَةُ وَالإِمْلَاءُ',
  'imla/pegon': 'الكِتَابَةُ وَالإِمْلَاءُ',
  'awamil': 'العَوَامِلُ',
  'risalah mahidh': 'رِسَالَةُ المَحِيْضِ',
  'qiroah sab\'ah': 'القِرَاءَاتُ السَّبْعُ'
};

export function getMapelArabicOverrides(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MAPEL_ARABIC_OVERRIDES);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveMapelArabicOverride(namaId: string, namaAr: string): void {
  try {
    const map = getMapelArabicOverrides();
    const key = namaId.trim().toLowerCase();
    if (namaAr.trim()) {
      map[key] = namaAr.trim();
    } else {
      delete map[key];
    }
    localStorage.setItem(STORAGE_KEYS.MAPEL_ARABIC_OVERRIDES, JSON.stringify(map));
  } catch (e) {
    console.warn('Gagal menyimpan override bahasa Arab mapel:', e);
  }
}

export function getArabicSubjectName(namaId: string, existingAr?: string): string {
  const clean = (namaId || '').trim();
  const lower = clean.toLowerCase();
  const overrides = getMapelArabicOverrides();

  if (overrides[lower]) return overrides[lower];

  // Jika existingAr memang sudah beraksara Arab, pertahankan kecuali ada override
  if (existingAr && /[\u0600-\u06FF]/.test(existingAr)) {
    return existingAr;
  }

  if (DEFAULT_SUBJECT_ARABIC_DICT[lower]) {
    return DEFAULT_SUBJECT_ARABIC_DICT[lower];
  }

  // Pencocokan parsial berdasarkan kata kunci utama (cth: "Nahwu (Jurumiyyah)" -> "nahwu")
  const baseName = lower.replace(/\s*\(.*?\)\s*/g, '').trim();
  if (DEFAULT_SUBJECT_ARABIC_DICT[baseName]) {
    return DEFAULT_SUBJECT_ARABIC_DICT[baseName];
  }

  for (const [k, v] of Object.entries(DEFAULT_SUBJECT_ARABIC_DICT)) {
    if (lower.includes(k) || baseName.includes(k)) {
      return v;
    }
  }

  return existingAr || clean;
}

export async function translateSubjectsWithAI(subjectNames: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  subjectNames.forEach(name => {
    result[name] = getArabicSubjectName(name);
  });

  if (!hasAnyGeminiApiKey() || subjectNames.length === 0) return result;

  try {
    const prompt = `Terjemahkan daftar nama mata pelajaran pesantren & madrasah berikut ke dalam Bahasa Arab baku berharakat lengkap (Fusha klasik pesantren).
Kembalikan HANYA JSON object {"Nama Indonesia": "الترجمة العربية"} tanpa teks tambahan.
Daftar:
${JSON.stringify(subjectNames)}`;

    const txt = await runWithGeminiFailover(async (genAI) => {
      const model = genAI.getGenerativeModel({ model: GEMINI_DEFAULT_MODEL });
      const res = await model.generateContent(prompt);
      return res.response.text();
    });
    const match = txt.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      for (const name of subjectNames) {
        if (parsed[name] && /[\u0600-\u06FF]/.test(parsed[name])) {
          result[name] = String(parsed[name]).trim();
          saveMapelArabicOverride(name, result[name]);
        }
      }
    }
  } catch (err) {
    console.warn('AI translateSubjects fallback ke kamus bawaan:', err);
  }
  return result;
}

// =========================================================================
// 2. FORMAT TANGGAL RAPORT (INDONESIA & HIJRIYAH ARAB)
// Format wajib:
// - Indonesia: "Jepara, 12 Desember 2026 M"
// - Arab:      "جفارا، 23 جمادى الآخرة 1448 هـ"
// =========================================================================
const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const HIJRI_MONTHS_AR = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة'
];

function toWesternDigits(str: string): string {
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  return str.replace(/[٠-٩]/g, d => String(eastern.indexOf(d)));
}

export function toEasternArabicDigits(str: string): string {
  const eastern = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(str || '').replace(/[0-9]/g, d => eastern[Number(d)]);
}

function normalizeSemesterPeriodConfig(cfg: SemesterPeriodConfig): SemesterPeriodConfig {
  return {
    ...cfg,
    tanggal_raport_hijri: cfg.tanggal_raport_hijri
      ? toEasternArabicDigits(cfg.tanggal_raport_hijri)
      : cfg.tanggal_raport_hijri
  };
}

export function formatMasehiDateForRaport(isoDate: string, kotaId = 'Jepara'): string {
  if (!isoDate) return `${kotaId}, 20 Desember 2026 M`;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return `${kotaId}, ${isoDate} M`;
  const [year, month, day] = parts;
  const bulan = BULAN_ID[month - 1] || 'Desember';
  return `${kotaId}, ${day} ${bulan} ${year} M`;
}

export function formatHijriDateForRaport(isoDate: string, kotaAr = 'جفارا'): string {
  try {
    const parts = isoDate.split('-').map(Number);
    const dateObj = parts.length === 3
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0))
      : new Date();

    // Gunakan Intl Islamic Umm al-Qura calendar agar akurat
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    });
    const formattedParts = formatter.formatToParts(dateObj);
    const hDay = toWesternDigits(formattedParts.find(p => p.type === 'day')?.value || '1');
    const hMonthNum = parseInt(toWesternDigits(formattedParts.find(p => p.type === 'month')?.value || '1'), 10);
    const hYear = toWesternDigits(formattedParts.find(p => p.type === 'year')?.value || '1448').replace(/\D/g, '');
    const hMonthAr = HIJRI_MONTHS_AR[(hMonthNum - 1 + 12) % 12] || 'جمادى الآخرة';

    return toEasternArabicDigits(`${kotaAr}، ${hDay} ${hMonthAr} ${hYear} هـ`);
  } catch {
    return `${kotaAr}، ٢٣ جمادى الآخرة ١٤٤٨ هـ`;
  }
}

export function getSemesterConfigKey(tahunAjaran: string, semester: SemesterType): string {
  return `${tahunAjaran}_${semester}`;
}

export const DEFAULT_STANDARD_KKM = 40;

export function getDefaultSemesterConfig(tahunAjaran: string, semester: SemesterType): SemesterPeriodConfig {
  const startYear = parseInt((tahunAjaran || '2026/2027').split('/')[0], 10) || 2026;
  const endYear = parseInt((tahunAjaran || '2026/2027').split('/')[1], 10) || startYear + 1;

  if (semester === 'Ganjil') {
    const raportIso = `${startYear}-12-20`;
    return {
      tahun_ajaran: tahunAjaran,
      semester,
      periode_mulai: `${startYear}-07-13`,
      periode_selesai: `${startYear}-12-20`,
      tanggal_raport_iso: raportIso,
      tanggal_raport_masehi: formatMasehiDateForRaport(raportIso, 'Jepara'),
      tanggal_raport_hijri: formatHijriDateForRaport(raportIso, 'جفارا'),
      kota_id: 'Jepara',
      kota_ar: 'جفارا',
      kkm_default: DEFAULT_STANDARD_KKM,
      kkm_per_mapel: {}
    };
  }

  const raportIso = `${endYear}-06-20`;
  return {
    tahun_ajaran: tahunAjaran,
    semester,
    periode_mulai: `${endYear}-01-04`,
    periode_selesai: `${endYear}-06-20`,
    tanggal_raport_iso: raportIso,
    tanggal_raport_masehi: formatMasehiDateForRaport(raportIso, 'Jepara'),
    tanggal_raport_hijri: formatHijriDateForRaport(raportIso, 'جفارا'),
    kota_id: 'Jepara',
    kota_ar: 'جفارا',
    kkm_default: DEFAULT_STANDARD_KKM,
    kkm_per_mapel: {}
  };
}

/**
 * Mengambil SATU nilai KKM tunggal yang berlaku untuk seluruh mata pelajaran
 * (standar 40 kecuali diubah oleh Admin atau Waka Kurikulum).
 */
export function getActiveKkm(
  _mapelName?: string | null,
  tahunAjaran = '2026/2027',
  semester: SemesterType = 'Ganjil'
): number {
  const cfg = getSemesterPeriodConfig(tahunAjaran, semester);
  return typeof cfg.kkm_default === 'number' && !isNaN(cfg.kkm_default) ? cfg.kkm_default : DEFAULT_STANDARD_KKM;
}

export async function saveKkmSettings(
  kkmDefault: number,
  _kkmPerMapel: Record<string, number> = {},
  tahunAjaran = '2026/2027',
  semester: SemesterType = 'Ganjil'
): Promise<SemesterPeriodConfig> {
  const current = getSemesterPeriodConfig(tahunAjaran, semester);
  const next: SemesterPeriodConfig = {
    ...current,
    kkm_default: Math.min(100, Math.max(0, Math.round(kkmDefault))),
    kkm_per_mapel: {}
  };
  await saveSemesterPeriodConfig(next);
  return next;
}

export function getAllSemesterConfigs(): Record<string, SemesterPeriodConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SEMESTER_CONFIGS);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getSemesterPeriodConfig(tahunAjaran: string, semester: SemesterType): SemesterPeriodConfig {
  const all = getAllSemesterConfigs();
  const key = getSemesterConfigKey(tahunAjaran, semester);
  if (all[key]) {
    return normalizeSemesterPeriodConfig(all[key]);
  }
  return getDefaultSemesterConfig(tahunAjaran, semester);
}

export async function saveSemesterPeriodConfig(config: SemesterPeriodConfig): Promise<void> {
  const key = getSemesterConfigKey(config.tahun_ajaran, config.semester);
  const updated: SemesterPeriodConfig = normalizeSemesterPeriodConfig({
    ...config,
    updated_at: new Date().toISOString()
  });

  try {
    const all = getAllSemesterConfigs();
    all[key] = updated;
    localStorage.setItem(STORAGE_KEYS.SEMESTER_CONFIGS, JSON.stringify(all));
  } catch (e) {
    console.warn('Gagal simpan semester config lokal:', e);
  }

  // Sinkronkan juga ke Supabase jika tabel academic_settings tersedia
  try {
    await supabase.from('academic_settings').upsert([{
      setting_key: `semester_config_${key}`,
      setting_value: updated,
      updated_at: updated.updated_at
    }], { onConflict: 'setting_key' });
  } catch {
    // fallback lokal tetap aman jika tabel belum dimigrasi
  }
}

export async function syncSemesterConfigFromRemote(tahunAjaran: string, semester: SemesterType): Promise<SemesterPeriodConfig> {
  const key = getSemesterConfigKey(tahunAjaran, semester);
  try {
    const { data, error } = await supabase
      .from('academic_settings')
      .select('setting_value')
      .eq('setting_key', `semester_config_${key}`)
      .maybeSingle();

    if (!error && data?.setting_value) {
      const remoteCfg = normalizeSemesterPeriodConfig(data.setting_value as SemesterPeriodConfig);
      const all = getAllSemesterConfigs();
      all[key] = remoteCfg;
      localStorage.setItem(STORAGE_KEYS.SEMESTER_CONFIGS, JSON.stringify(all));
      return remoteCfg;
    }
  } catch {
    // ignore if table not present
  }
  return getSemesterPeriodConfig(tahunAjaran, semester);
}

export function isDateWithinSemesterPeriod(
  dateStr: string | null | undefined,
  tahunAjaran: string,
  semester: SemesterType
): boolean {
  if (!dateStr) return false;
  const iso = String(dateStr).trim().substring(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return true;
  const cfg = getSemesterPeriodConfig(tahunAjaran, semester);
  if (cfg.periode_mulai && iso < cfg.periode_mulai) return false;
  if (cfg.periode_selesai && iso > cfg.periode_selesai) return false;
  return true;
}

// =========================================================================
// 3. FORMAT PERINGKAT DALAM BAHASA ARAB SAJA (TASK 9)
// =========================================================================
const ARABIC_ORDINALS_MASC = [
  '', 'الأوَّلُ', 'الثَّانِي', 'الثَّالِثُ', 'الرَّابِعُ', 'الخَامِسُ',
  'السَّادِسُ', 'السَّابِعُ', 'الثَّامِنُ', 'التَّاسِعُ', 'العَاشِرُ',
  'الحَادِي عَشَرَ', 'الثَّانِي عَشَرَ', 'الثَّالِثَ عَشَرَ', 'الرَّابِعَ عَشَرَ', 'الخَامِسَ عَشَرَ',
  'السَّادِسَ عَشَرَ', 'السَّابِعَ عَشَرَ', 'الثَّامِنَ عَشَرَ', 'التَّاسِعَ عَشَرَ', 'العِشْرُوْنَ'
];

export function formatArabicRanking(peringkat: number, totalSantri: number, isPutri = false): string {
  const rank = Math.max(1, Math.round(peringkat || 1));
  const total = Math.max(rank, Math.round(totalSantri || 1));
  const ordinal = rank <= 20 ? ARABIC_ORDINALS_MASC[rank] : `رقم ${rank}`;
  const studentNoun = isPutri ? 'طَالِبَةً' : 'طَالِبًا';
  return `التَّرْتِيْبُ ${ordinal} مِنْ إِجْمَالِي ${total} ${studentNoun}`;
}

// =========================================================================
// 4. REKOMENDASI NAMA SANTRI DALAM BAHASA ARAB (TASK 13)
// =========================================================================
const COMMON_ARABIC_NAME_MAP: Record<string, string> = {
  'muhammad': 'محمد',
  'mohammad': 'محمد',
  'mohamad': 'محمد',
  'muhamad': 'محمد',
  'm.': 'محمد',
  'moh.': 'محمد',
  'ahmad': 'أحمد',
  'achmad': 'أحمد',
  'abdul': 'عبد',
  'abdullah': 'عبد الله',
  'abdurrahman': 'عبد الرحمن',
  'abdurrohman': 'عبد الرحمن',
  'abdurrohim': 'عبد الرحيم',
  'abdulaziz': 'عبد العزيز',
  'abdulkarim': 'عبد الكريم',
  'ali': 'علي',
  'umar': 'عمر',
  'utsman': 'عثمان',
  'usman': 'عثمان',
  'hasan': 'حسن',
  'husain': 'حسين',
  'husein': 'حسين',
  'ibrahim': 'إبراهيم',
  'ismail': 'إسماعيل',
  'yusuf': 'يوسف',
  'yunus': 'يونس',
  'sulaiman': 'سليمان',
  'daud': 'داود',
  'musa': 'موسى',
  'isa': 'عيسى',
  'nuh': 'نوح',
  'adam': 'آدم',
  'idris': 'إدريس',
  'zakaria': 'زكريا',
  'yahya': 'يحيى',
  'fauzi': 'فوزي',
  'fauzan': 'فوزان',
  'rizqi': 'رزقي',
  'rizki': 'رزقي',
  'rizky': 'رزقي',
  'syafiq': 'شفيق',
  'syafiqul': 'شفيق',
  'anwar': 'أنور',
  'akbar': 'أكبر',
  'nur': 'نور',
  'noor': 'نور',
  'lillahi': 'لله',
  'fahmi': 'فهمي',
  'fikri': 'فكري',
  'fikry': 'فكري',
  'zaini': 'زيني',
  'zainur': 'زين',
  'rohman': 'الرحمن',
  'rahman': 'الرحمن',
  'rohim': 'الرحيم',
  'rahim': 'الرحيم',
  'amri': 'أمري',
  'farhan': 'فرحان',
  'fajar': 'فجر',
  'hakim': 'حكيم',
  'hidayat': 'هداية',
  'hidayatullah': 'هداية الله',
  'ihsan': 'إحسان',
  'ikhsan': 'إحسان',
  'ilham': 'إلهام',
  'imam': 'إمام',
  'irfan': 'عرفان',
  'iqbal': 'إقبال',
  'kamal': 'كمال',
  'khoirul': 'خير',
  'khairul': 'خير',
  'lutfi': 'لطفي',
  'luthfi': 'لطفي',
  'ma\'arif': 'معارف',
  'maarif': 'معارف',
  'maghfur': 'مغفور',
  'mahmud': 'محمود',
  'malik': 'مالك',
  'mansur': 'منصور',
  'maulana': 'مولانا',
  'miftahul': 'مفتاح',
  'mubarok': 'مبارك',
  'mubarak': 'مبارك',
  'musthofa': 'مصطفى',
  'mustofa': 'مصطفى',
  'nabil': 'نبيل',
  'nafis': 'نفيس',
  'naufal': 'نوفل',
  'nizam': 'نظام',
  'qodir': 'قادر',
  'rafi': 'رافع',
  'raihan': 'ريحان',
  'rayhan': 'ريحان',
  'ramadhan': 'رمضان',
  'ridho': 'رضا',
  'ridwan': 'رضوان',
  'rifqi': 'رفقي',
  'rifki': 'رفقي',
  'saiful': 'سيف',
  'saifullah': 'سيف الله',
  'salman': 'سلمان',
  'sholeh': 'صالح',
  'soleh': 'صالح',
  'sholihin': 'صالحين',
  'syarif': 'شريف',
  'syarifuddin': 'شريف الدين',
  'taufiq': 'توفيق',
  'taufik': 'توفيق',
  'wahyu': 'وحي',
  'wahid': 'واحد',
  'yasin': 'ياسين',
  'zaid': 'زيد',
  'zaidan': 'زيدان',
  'zaki': 'زكي',
  'zaky': 'زكي',
  'al-farisi': 'الفارسي',
  'alawy': 'علوي',
  'alawi': 'علوي',
  'asyraf': 'أشرف',
  'azzahidi': 'الزاهدي',
  'aisyah': 'عائشة',
  'fatimah': 'فاطمة',
  'fathimah': 'فاطمة',
  'khadijah': 'خديجة',
  'khodijah': 'خديجة',
  'zahra': 'الزهراء',
  'azzahra': 'الزهراء',
  'aminah': 'آمنة',
  'amalia': 'أملية',
  'anisa': 'أنيسة',
  'annisa': 'النساء',
  'aulia': 'أولياء',
  'aziza': 'عزيزة',
  'azizah': 'عزيزة',
  'bilqis': 'بلقيس',
  'farida': 'فريدة',
  'faridah': 'فريدة',
  'fitri': 'فطري',
  'fitriyah': 'فطرية',
  'habibah': 'حبيبة',
  'hafidzoh': 'حافظة',
  'hafizhah': 'حافظة',
  'halimah': 'حليمة',
  'hana': 'هناء',
  'hanifah': 'حنيفة',
  'hasna': 'حسناء',
  'husna': 'حسنى',
  'indah': 'إنده',
  'intan': 'إنتان',
  'karimah': 'كريمة',
  'khalifa': 'خليفة',
  'khoiriyah': 'خيرية',
  'khairiyah': 'خيرية',
  'laila': 'ليلى',
  'layla': 'ليلى',
  'latifah': 'لطيفة',
  'lu\'lu\'ul': 'لؤلؤ',
  'lulu': 'لؤلؤ',
  'mahya': 'محيا',
  'maryam': 'مريم',
  'marwatul': 'مروة',
  'maula': 'مولى',
  'naimatul': 'نعمة',
  'najwa': 'نجوى',
  'nabila': 'نبيلة',
  'nabilah': 'نبيلة',
  'nadia': 'نادية',
  'nadya': 'نادية',
  'nafisah': 'نفيسة',
  'naila': 'نائلة',
  'nurul': 'نور',
  'putri': 'فوتري',
  'qonita': 'قانتة',
  'rahma': 'رحمة',
  'rahmah': 'رحمة',
  'rahmawati': 'رحماواتي',
  'rifqoh': 'رفقة',
  'salma': 'سلمى',
  'salsabila': 'سلسبيل',
  'sayyidah': 'سيدة',
  'shafa': 'صفا',
  'shofi': 'صافي',
  'siti': 'ستي',
  'solikha': 'صالحة',
  'sholihah': 'صالحة',
  'syifa': 'شفاء',
  'syifa\'ul': 'شفاء',
  'qulub': 'القلوب',
  'ulin': 'أولين',
  'najach': 'النجاح',
  'najah': 'النجاح',
  'untsa': 'أنثى',
  'wardah': 'وردة',
  'yasmin': 'ياسمين',
  'zakia': 'زكية',
  'zakiyah': 'زكية',
  'pratama': 'براتاما',
  'ramadhani': 'رمضاني',
  'saputra': 'سافوترا',
  'wijaya': 'ويجايا',
  'santoso': 'سانتوسو',
  'setiawan': 'سيتياوان',
  'kurniawan': 'كورنياوان',
  'hidayah': 'هداية',
  'firdaus': 'فردوس'
};

function transliterateWordToArabic(word: string): string {
  const clean = word.trim();
  if (!clean) return '';
  const lower = clean.toLowerCase();
  if (COMMON_ARABIC_NAME_MAP[lower]) return COMMON_ARABIC_NAME_MAP[lower];

  // Handle prefixes like Al-, As-, Az-, Ar-, An-, Ash-
  let prefix = '';
  let rest = lower;
  const prefixMatch = rest.match(/^(al|as|az|ar|an|ad|at|asy|ash|el)-(.+)$/);
  if (prefixMatch) {
    prefix = 'ال';
    rest = prefixMatch[2];
    if (COMMON_ARABIC_NAME_MAP[rest]) return prefix + COMMON_ARABIC_NAME_MAP[rest];
  }

  let out = '';
  let i = 0;
  while (i < rest.length) {
    const two = rest.slice(i, i + 2);
    const three = rest.slice(i, i + 3);
    if (three === 'syh' || three === 'shy') {
      out += 'ش';
      i += 3;
      continue;
    }
    if (two === 'sy' || two === 'sh') {
      out += 'ش';
      i += 2;
      continue;
    }
    if (two === 'kh') {
      out += 'خ';
      i += 2;
      continue;
    }
    if (two === 'gh') {
      out += 'غ';
      i += 2;
      continue;
    }
    if (two === 'dz') {
      out += 'ذ';
      i += 2;
      continue;
    }
    if (two === 'ts' || two === 'th') {
      out += 'ث';
      i += 2;
      continue;
    }
    if (two === 'dh') {
      out += 'ض';
      i += 2;
      continue;
    }
    if (two === 'ch') {
      out += 'ح';
      i += 2;
      continue;
    }
    if (two === 'ng') {
      out += 'نغ';
      i += 2;
      continue;
    }
    if (two === 'ny') {
      out += 'ني';
      i += 2;
      continue;
    }
    if (two === 'ai' || two === 'ay') {
      out += 'ي';
      i += 2;
      continue;
    }
    if (two === 'au' || two === 'aw') {
      out += 'و';
      i += 2;
      continue;
    }

    const ch = rest[i];
    const isStart = i === 0;
    const isEnd = i === rest.length - 1;

    switch (ch) {
      case 'a': out += isStart ? 'أ' : 'ا'; break;
      case 'i': out += isStart ? 'إي' : 'ي'; break;
      case 'u': out += isStart ? 'أو' : 'و'; break;
      case 'e': out += isStart ? 'إي' : ''; break;
      case 'o': out += isStart ? 'أو' : 'و'; break;
      case 'b': out += 'ب'; break;
      case 'c': out += 'ج'; break;
      case 'd': out += 'د'; break;
      case 'f': out += 'ف'; break;
      case 'g': out += 'غ'; break;
      case 'h': out += isEnd ? 'ة' : 'ه'; break;
      case 'j': out += 'ج'; break;
      case 'k': out += 'ك'; break;
      case 'l': out += 'ل'; break;
      case 'm': out += 'م'; break;
      case 'n': out += 'ن'; break;
      case 'p': out += 'ف'; break;
      case 'q': out += 'ق'; break;
      case 'r': out += 'ر'; break;
      case 's': out += 'س'; break;
      case 't': out += 'ت'; break;
      case 'v': out += 'ف'; break;
      case 'w': out += 'و'; break;
      case 'x': out += 'كس'; break;
      case 'y': out += 'ي'; break;
      case 'z': out += 'ز'; break;
      case '\'': case '’': out += 'ع'; break;
      default: break;
    }
    i++;
  }

  return prefix + out;
}

export function fallbackTransliterateNameToArabic(namaLatin: string): string {
  if (!namaLatin || !namaLatin.trim()) return '';
  return namaLatin
    .trim()
    .split(/\s+/)
    .map(w => transliterateWordToArabic(w))
    .filter(Boolean)
    .join(' ');
}

export function getAllSantriArabicNames(): Record<string, ArabicNameEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SANTRI_ARABIC_NAMES);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getSantriArabicName(santriId: string, namaLatin?: string): ArabicNameEntry {
  const map = getAllSantriArabicNames();
  if (map[santriId]) {
    return map[santriId];
  }
  return {
    nama_arab: namaLatin ? fallbackTransliterateNameToArabic(namaLatin) : '',
    verified: false,
    source: 'transliteration',
    updated_at: new Date().toISOString()
  };
}

export function saveSantriArabicName(
  santriId: string,
  namaArab: string,
  verified = true,
  source: ArabicNameEntry['source'] = 'manual'
): ArabicNameEntry {
  const entry: ArabicNameEntry = {
    nama_arab: namaArab.trim(),
    verified,
    source,
    updated_at: new Date().toISOString()
  };
  try {
    const map = getAllSantriArabicNames();
    map[santriId] = entry;
    localStorage.setItem(STORAGE_KEYS.SANTRI_ARABIC_NAMES, JSON.stringify(map));
  } catch (e) {
    console.warn('Gagal simpan nama Arab santri:', e);
  }
  return entry;
}

export async function generateArabicNamesWithAI(
  students: Array<{ id: string; nama_lengkap: string; jenis_kelamin?: string | null }>
): Promise<Record<string, ArabicNameEntry>> {
  const existing = getAllSantriArabicNames();
  const output: Record<string, ArabicNameEntry> = {};

  students.forEach(s => {
    if (existing[s.id]?.verified) {
      output[s.id] = existing[s.id];
    } else {
      output[s.id] = {
        nama_arab: fallbackTransliterateNameToArabic(s.nama_lengkap),
        verified: false,
        source: 'transliteration',
        updated_at: new Date().toISOString()
      };
    }
  });

  const unverified = students.filter(s => !existing[s.id]?.verified);

  if (hasAnyGeminiApiKey() && unverified.length > 0) {
    try {
      const payload = unverified.map(s => ({
        id: s.id,
        nama: s.nama_lengkap,
        jk: s.jenis_kelamin || ''
      }));

      const prompt = `Anda adalah ahli bahasa Arab dan kaligrafi pesantren di Indonesia.
Tugas Anda adalah menuliskan rekomendasi penulisan NAMA SANTRI dalam aksara Arab yang benar, natural, dan lazim digunakan pada raport/ijazah pesantren di Indonesia (memperhatikan asal kata Arab seperti محمد، أحمد، عائشة، شفاء، معارف، إلخ serta transliterasi akurat untuk nama Jawa/Indonesia).
Kembalikan HANYA JSON object {"<id>": "<nama dalam bahasa Arab>"} tanpa teks lain.
Daftar Santri:
${JSON.stringify(payload)}`;

      const txt = await runWithGeminiFailover(async (genAI) => {
        const model = genAI.getGenerativeModel({ model: GEMINI_DEFAULT_MODEL });
        const res = await model.generateContent(prompt);
        return res.response.text();
      });
      const match = txt.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        for (const s of unverified) {
          const val = parsed[s.id];
          if (val && /[\u0600-\u06FF]/.test(String(val))) {
            output[s.id] = {
              nama_arab: String(val).trim(),
              verified: false,
              source: 'ai',
              updated_at: new Date().toISOString()
            };
          }
        }
      }
    } catch (err) {
      console.warn('AI Arabic name recommendation fallback ke transliterasi:', err);
    }
  }

  // Simpan rekomendasi yang belum diverifikasi agar persisten
  try {
    const merged = { ...existing };
    for (const [id, entry] of Object.entries(output)) {
      if (!merged[id]?.verified) {
        merged[id] = entry;
      }
    }
    localStorage.setItem(STORAGE_KEYS.SANTRI_ARABIC_NAMES, JSON.stringify(merged));
  } catch {
    // ignore
  }

  return output;
}

// =========================================================================
// 5. HELPER JENJANG MTs vs MA & KENAIKAN KELAS (TASKS 12 & 18)
// =========================================================================
export function getJenjangFromKelas(kelas: string | null | undefined): 'MTs' | 'MA' {
  const lower = (kelas || '').toLowerCase();
  if (
    lower.includes('10') || lower.includes('11') || lower.includes('12') ||
    /\bx\b/.test(lower) || /\bxi\b/.test(lower) || /\bxii\b/.test(lower)
  ) {
    return 'MA';
  }
  return 'MTs';
}

export function getKopImageForKelas(kelas: string | null | undefined): string {
  return getJenjangFromKelas(kelas) === 'MA' ? '/kop-ma.png' : '/kop-mts.png';
}

export function getNextClassSuggestion(kelas: string): {
  tingkatSekarang: number;
  kelasNaik: string;
  kelasTinggal: string;
  isTingkatAkhir: boolean;
} {
  const lower = (kelas || '').toLowerCase();
  const isPutri = lower.includes('putri') || lower.includes('b');
  const genderSuffix = isPutri ? 'PUTRI' : 'PUTRA';

  let level: number;
  if (lower.includes('12') || /\bxii\b/.test(lower)) level = 12;
  else if (lower.includes('11') || /\bxi\b/.test(lower)) level = 11;
  else if (lower.includes('10') || /\bx\b/.test(lower)) level = 10;
  else if (lower.includes('9') || /\bix\b/.test(lower)) level = 9;
  else if (lower.includes('8') || /\bviii\b/.test(lower)) level = 8;
  else level = 7;

  const isTingkatAkhir = level === 9 || level === 12;
  const nextLevel = level + 1;

  return {
    tingkatSekarang: level,
    kelasNaik: isTingkatAkhir
      ? (level === 9 ? `Lulus MTs / Lanjut Kelas 10 ${genderSuffix}` : 'Lulus MA (Tamat)')
      : `Kelas ${nextLevel} ${genderSuffix}`,
    kelasTinggal: `Kelas ${level} ${genderSuffix}`,
    isTingkatAkhir
  };
}
