import { getGeminiApiKey, syncGeminiKeysFromSupabase, runGeminiVisionWithFallback } from '../lib/gemini';
import { formatSantriName } from '../utils/nameFormat';
import { mapJadwalClassToSantrivaClasses } from '../utils/classMapping';
import { getPredikatRaport, scoreToArabicWords, MADRASAH_INFO } from '../data/initialRaportData';
import { getArabicSubjectName, getSemesterPeriodConfig, getActiveKkm } from './academicSettingsService';
import type { Santri } from '../types';
import type {
  NilaiMapelItem,
  SemesterType,
  KeputusanKenaikan,
  KedisiplinanPondokSummary,
  KehadiranKbmSummary
} from '../types/raport';

export interface OcrSemesterPayload {
  semester: SemesterType;
  nilai_items: NilaiMapelItem[];
  ocr_total_printed?: number | null;
  ocr_average_printed?: number | null;
  peringkat: number;
  total_santri_kelas: number;
  kbm_summary: KehadiranKbmSummary;
  pondok_summary: KedisiplinanPondokSummary;
  /** Nilai perilaku buku raport fisik: السيرة والسلوك / المواظبة / النظافة */
  perilaku_siroh?: string;
  perilaku_muwadhobah?: string;
  perilaku_nadhofah?: string;
  wali_kelas_nama: string;
  wali_kelas_nip: string;
  kepala_madrasah_nama: string;
  tanggal_raport_masehi: string;
  tanggal_raport_hijri: string;
  keputusan_kenaikan?: KeputusanKenaikan | null;
  catatan_wali_kelas: string;
  analisa_akademik?: string;
  evaluasi_kedisiplinan?: string;
  masukan_santri?: string;
  saran_orangtua?: string;
  discrepancy_warning?: string;
}

export interface RaportOcrResult {
  detected_layout: 'booklet_dual_semester' | 'single_semester';
  extracted_name_latin: string;
  extracted_name_arab: string;
  extracted_nis: string;
  extracted_nisn: string;
  extracted_kelas_raw: string;
  normalized_kelas: string;
  tahun_ajaran: string;
  matched_santri: Santri | null;
  match_confidence: number;
  match_method: 'nisn' | 'nis' | 'nama_arab' | 'nama_latin' | 'none';
  semesters: OcrSemesterPayload[];
  warnings: string[];
  summary_note?: string;
  model_used: string;
}

/**
 * Kamus pemetaan nama mata pelajaran Arab (termasuk dari Buku Raport Fisik Daruttauhid) -> Indonesia
 */
export const ARABIC_TO_INDONESIA_SUBJECT_MAP: Record<string, string> = {
  'القران الكريم': "Al-Qur'an",
  'القران': "Al-Qur'an",
  'التفسير': 'Tafsir',
  'الحديث': 'Hadits',
  'الحديث الشريف': 'Hadits',
  'التوحيد': 'Tauhid',
  'اهل السنة والجماعة': 'Aswaja',
  'الاخلاق': 'Akhlak',
  'الاخلاق والتصوف': 'Akhlak',
  'الفقه': 'Fikih',
  'الفقه الاسلامي': 'Fikih',
  'اصول الفقه': 'Ushul Fiqh',
  'النحو': 'Nahwu',
  'علم النحو': 'Nahwu',
  'الصرف': 'Shorof',
  'علم الصرف': 'Shorof',
  'المحاورة العربية': 'Muhawarah Arabiyyah',
  'المحاورة': 'Muhawarah Arabiyyah',
  'اللغة العربية': 'Bahasa Arab',
  'التجويد': 'Tajwid',
  'التجويد والقراءة': 'Tajwid',
  'التاريخ': 'Tarikh',
  'تاريخ التشريع': "Tarikh Tasyri'",
  'السيرة النبوية': 'Siroh',
  'المنتخبات': 'Muntakhobat',
  'الاملاء': "Imla'",
  'الخط': 'Khoth',
  'الخط العربي': 'Khoth',
  'المعاني': "Balaghoh (Ma'ani)",
  'البيان': 'Balaghoh (Bayan)',
  'البديع': "Balaghoh (Badi')",
  'البلاغة': 'Balaghoh',
  'المحفوظات': 'Mahfudzot',
  'حفظ القران': "Hafalan Al-Qur'an",
  'حفظ المتون': 'Hafalan Mutun',
  'اعلال': "I'lal",
  'الاعلال': "I'lal",
  'علم الاعلال': "I'lal",
  'الاعراب': "Al I'rob",
  'قواعد الاعراب': "Qowa'idul I'rob",
  'القواعد الفقهية': "Qowa'id Fiqh",
  'الفرائض': 'Faroidh',
  'مصطلح الحديث': 'Mustholah Hadits',
  'المنطق': 'Manthiq',
  'العروض': 'Arudh',
  'رسالة المحيض': 'Risalatul Mahidh',
  'فصل الصلاة': 'Fasholatan',
  'اللغة الاندونيسية': 'Bahasa Indonesia',
  'اللغة الانجليزية': 'Bahasa Inggris',
  'الرياضيات': 'Matematika',
  'العلوم الطبيعية': 'IPA',
  'العلوم الاجتماعية': 'IPS'
};

/**
 * Daftar mata pelajaran baku Buku Raport Fisik Daruttauhid (urutan resmi 1 s/d 21)
 */
export const DARUTTAUHID_BOOKLET_SUBJECTS: Array<{ nama_id: string; nama_ar: string }> = [
  { nama_id: "Al-Qur'an", nama_ar: 'القُرْآنُ الكَرِيْمُ' },
  { nama_id: 'Tafsir', nama_ar: 'التَّفْسِيْرُ' },
  { nama_id: 'Hadits', nama_ar: 'الحَدِيْثُ' },
  { nama_id: 'Tauhid', nama_ar: 'التَّوْحِيْدُ' },
  { nama_id: 'Aswaja', nama_ar: 'أَهْلُ السُّنَّةِ وَالجَمَاعَةِ' },
  { nama_id: 'Akhlak', nama_ar: 'الأَخْلَاقُ' },
  { nama_id: 'Fikih', nama_ar: 'الفِقْهُ' },
  { nama_id: 'Ushul Fiqh', nama_ar: 'أُصُوْلُ الفِقْهِ' },
  { nama_id: 'Nahwu', nama_ar: 'النَّحْوُ' },
  { nama_id: 'Shorof', nama_ar: 'الصَّرْفُ' },
  { nama_id: 'Muhawarah Arabiyyah', nama_ar: 'المُحَاوَرَةُ العَرَبِيَّةُ' },
  { nama_id: 'Tajwid', nama_ar: 'التَّجْوِيْدُ' },
  { nama_id: 'Tarikh', nama_ar: 'التَّارِيْخُ' },
  { nama_id: 'Muntakhobat', nama_ar: 'المُنْتَخَبَاتُ' },
  { nama_id: "Imla'", nama_ar: 'الإِمْلَاءُ' },
  { nama_id: 'Khoth', nama_ar: 'الخَطُّ' },
  { nama_id: "Balaghoh (Ma'ani)", nama_ar: 'المَعَانِي' },
  { nama_id: 'Balaghoh (Bayan)', nama_ar: 'البَيَانُ' },
  { nama_id: "Balaghoh (Badi')", nama_ar: 'البَدِيْعُ' },
  { nama_id: 'Mahfudzot', nama_ar: 'المَحْفُوْظَاتُ' },
  { nama_id: "I'lal", nama_ar: 'الإِعْلَالُ' }
];

export function convertArabicDigitsToLatin(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  return String(input)
    .replace(/[٠-٩]/g, ch => String(eastern.indexOf(ch)))
    .replace(/[۰-۹]/g, ch => String(persian.indexOf(ch)))
    .replace(/٬|،/g, '.');
}

function normalizeArabicText(text: string): string {
  return (text || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // hapus harakat & tatwil
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveIndonesianSubjectName(namaIdRaw: string, namaArRaw: string): string {
  const cleanId = (namaIdRaw || '').trim();
  if (cleanId && !/^[\u0600-\u06FF\s\d.,:-]+$/.test(cleanId)) {
    return cleanId;
  }
  const normAr = normalizeArabicText(namaArRaw || cleanId);
  if (ARABIC_TO_INDONESIA_SUBJECT_MAP[normAr]) {
    return ARABIC_TO_INDONESIA_SUBJECT_MAP[normAr];
  }
  for (const [key, val] of Object.entries(ARABIC_TO_INDONESIA_SUBJECT_MAP)) {
    if (normAr.includes(key) || key.includes(normAr)) {
      return val;
    }
  }
  return cleanId || namaArRaw || 'Mata Pelajaran';
}

function parseNumberLoose(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') return isNaN(raw) ? null : raw;
  const cleaned = convertArabicDigitsToLatin(String(raw)).replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function parseTahunAjaran(raw: string | undefined, fallback: string): string {
  const converted = convertArabicDigitsToLatin(raw || '');
  const m = converted.match(/(20\d{2})\s*[-/]\s*(20\d{2})/);
  if (m) {
    const y1 = parseInt(m[1], 10);
    const y2 = parseInt(m[2], 10);
    // Buku raport RTL kadang terbaca 2026 / 2025 -> pastikan selalu tahun kecil / tahun besar
    return y1 <= y2 ? `${y1}/${y2}` : `${y2}/${y1}`;
  }
  const single = converted.match(/(20\d{2})/);
  if (single) {
    const y = parseInt(single[1], 10);
    return `${y}/${y + 1}`;
  }
  return fallback;
}

function parseArabicOrLatinClassLevel(raw: string): number | null {
  const clean = convertArabicDigitsToLatin(raw || '').toLowerCase();
  const normAr = normalizeArabicText(raw || '');

  if (normAr.includes('الثانيه عشر') || normAr.includes('الثاني عشر') || /\b12\b/.test(clean) || /\bxii\b/.test(clean)) return 12;
  if (normAr.includes('الحاديه عشر') || normAr.includes('الحادي عشر') || /\b11\b/.test(clean) || /\bxi\b/.test(clean)) return 11;
  if (normAr.includes('العاشر') || /\b10\b/.test(clean) || /\bx\b/.test(clean)) return 10;
  if (normAr.includes('التاسع') || /\b9\b/.test(clean) || /\bix\b/.test(clean)) return 9;
  if (normAr.includes('الثامن') || /\b8\b/.test(clean) || /\bviii\b/.test(clean)) return 8;
  if (normAr.includes('السابع') || /\b7\b/.test(clean) || /\bvii\b/.test(clean)) return 7;
  return null;
}

function normalizeKelasFromOcr(
  rawKelas: string,
  matchedSantri: Santri | null,
  fallbackKelas: string
): string {
  const isPutriHint =
    (matchedSantri?.jenis_kelamin || '').toLowerCase().startsWith('p') ||
    (matchedSantri?.kelas || '').toLowerCase().includes('putri') ||
    rawKelas.toLowerCase().includes('putri') ||
    rawKelas.toLowerCase().includes('b') ||
    rawKelas.includes('التلميذة') ||
    rawKelas.includes('الطالبة');

  const level = parseArabicOrLatinClassLevel(rawKelas);
  if (level !== null) {
    const suffix = isPutriHint
      ? 'PUTRI'
      : fallbackKelas.toLowerCase().includes('putri') && !matchedSantri
      ? 'PUTRI'
      : 'PUTRA';
    return `Kelas ${level} ${suffix}`;
  }

  if (rawKelas.trim()) {
    const mapped = mapJadwalClassToSantrivaClasses(rawKelas);
    if (mapped.length === 1 && mapped[0].startsWith('Kelas ')) return mapped[0];
    if (mapped.length === 2) return isPutriHint ? mapped[1] : mapped[0];
  }

  return fallbackKelas;
}

function normalizeNameForMatch(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/['’`.,-]/g, ' ')
    .replace(/\b(m|moh|mohammad|mohamad|muhamad)\b/g, 'muhammad')
    .replace(/\b(achmad|akhmad)\b/g, 'ahmad')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function cleanDigits(val: string | null | undefined): string {
  return convertArabicDigitsToLatin(val || '').replace(/\D/g, '');
}

export function matchSantriFromRaportOcr(
  extracted: {
    nameLatin?: string;
    nameArab?: string;
    nis?: string;
    nisn?: string;
  },
  candidates: Santri[]
): { santri: Santri | null; confidence: number; method: RaportOcrResult['match_method'] } {
  if (candidates.length === 0) return { santri: null, confidence: 0, method: 'none' };

  const qNisn = cleanDigits(extracted.nisn);
  const qNis = cleanDigits(extracted.nis);

  // 1. Cek NISN (exact atau abaikan leading zero)
  if (qNisn.length >= 6) {
    const strippedQ = qNisn.replace(/^0+/, '');
    const byNisn = candidates.find(s => {
      const sNisn = cleanDigits(s.nisn);
      const sNis = cleanDigits(s.nis);
      return (
        (sNisn && (sNisn === qNisn || sNisn.replace(/^0+/, '') === strippedQ || sNisn.endsWith(strippedQ) || qNisn.endsWith(sNisn.replace(/^0+/, '')))) ||
        (sNis && (sNis === qNisn || sNis.replace(/^0+/, '') === strippedQ))
      );
    });
    if (byNisn) return { santri: byNisn, confidence: 100, method: 'nisn' };
  }

  // 2. Cek NIS
  if (qNis.length >= 4) {
    const strippedQ = qNis.replace(/^0+/, '');
    const byNis = candidates.find(s => {
      const sNis = cleanDigits(s.nis);
      const sNisn = cleanDigits(s.nisn);
      return (
        (sNis && (sNis === qNis || sNis.replace(/^0+/, '') === strippedQ)) ||
        (sNisn && (sNisn === qNis || sNisn.replace(/^0+/, '') === strippedQ))
      );
    });
    if (byNis) return { santri: byNis, confidence: 98, method: 'nis' };
  }

  // 3. Cek Nama Arab
  const normAr = normalizeArabicText(extracted.nameArab || '');
  if (normAr.length >= 4) {
    let bestAr: Santri | null = null;
    let bestArScore = 0;
    for (const s of candidates) {
      if (!s.nama_arab) continue;
      const targetAr = normalizeArabicText(s.nama_arab);
      if (!targetAr) continue;
      if (targetAr === normAr) return { santri: s, confidence: 99, method: 'nama_arab' };
      const dist = levenshtein(normAr, targetAr);
      const score = Math.round(Math.max(0, (1 - dist / Math.max(normAr.length, targetAr.length)) * 100));
      if (score > bestArScore) {
        bestArScore = score;
        bestAr = s;
      }
    }
    if (bestAr && bestArScore >= 75) {
      return { santri: bestAr, confidence: bestArScore, method: 'nama_arab' };
    }
  }

  // 4. Cek Nama Latin (termasuk hasil transliterasi dari nama Arab oleh Gemini)
  const normQuery = normalizeNameForMatch(extracted.nameLatin || '');
  if (normQuery.length >= 3) {
    const queryTokens = normQuery.split(' ').filter(t => t.length >= 2);
    let best: Santri | null = null;
    let bestScore = 0;

    for (const s of candidates) {
      const normTarget = normalizeNameForMatch(s.nama_lengkap);
      if (!normTarget) continue;
      if (normTarget === normQuery) return { santri: s, confidence: 99, method: 'nama_latin' };

      let score: number;
      if (normTarget.startsWith(normQuery) || normQuery.startsWith(normTarget)) {
        score = 92;
      } else {
        const targetTokens = normTarget.split(' ').filter(t => t.length >= 2);
        let matchedTokens = 0;
        for (const qt of queryTokens) {
          if (targetTokens.some(tt => tt === qt || tt.startsWith(qt) || qt.startsWith(tt) || levenshtein(tt, qt) <= 1)) {
            matchedTokens++;
          }
        }
        const tokenScore =
          queryTokens.length > 0 ? (matchedTokens / Math.max(queryTokens.length, targetTokens.length)) * 100 : 0;
        const dist = levenshtein(normQuery, normTarget);
        const levScore = Math.max(0, (1 - dist / Math.max(normQuery.length, normTarget.length)) * 100);
        score = Math.round(tokenScore * 0.65 + levScore * 0.35);
      }

      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }

    if (best && bestScore >= 48) {
      return { santri: best, confidence: Math.min(97, bestScore), method: 'nama_latin' };
    }
  }

  return { santri: null, confidence: 0, method: 'none' };
}

function mapPerilakuToPondokSummary(
  siroh?: string,
  muwadhobah?: string,
  nadhofah?: string,
  pelanggaran?: number | null,
  catatanRaw?: string
): KedisiplinanPondokSummary {
  const combined = `${siroh || ''} ${muwadhobah || ''} ${nadhofah || ''}`.toLowerCase();
  const totalPelanggaran = typeof pelanggaran === 'number' && pelanggaran >= 0 ? Math.round(pelanggaran) : 0;

  let predikatAr: KedisiplinanPondokSummary['predikat_disiplin_ar'] = 'جيد جداً';
  let predikatId = 'Sangat Baik';

  if (combined.includes('ممتاز') || combined.includes('istimewa')) {
    predikatAr = 'ممتاز';
    predikatId = 'Istimewa';
  } else if (combined.includes('جيد جداً') || combined.includes('جيد جدا') || combined.includes('sangat baik')) {
    predikatAr = 'جيد جداً';
    predikatId = 'Sangat Baik';
  } else if (combined.includes('طيب') || combined.includes('جيد') || combined.includes('baik')) {
    predikatAr = 'جيد';
    predikatId = 'Baik (طيب)';
  } else if (combined.includes('مقبول') || combined.includes('cukup')) {
    predikatAr = 'مقبول';
    predikatId = 'Cukup';
  } else if (combined.includes('ضعيف') || combined.includes('kurang')) {
    predikatAr = 'ضعيف';
    predikatId = 'Perlu Pembinaan';
  }

  const parts: string[] = [];
  if (siroh) parts.push(`Akhlak/Siroh: ${siroh}`);
  if (muwadhobah) parts.push(`Kerajinan/Muwadhobah: ${muwadhobah}`);
  if (nadhofah) parts.push(`Kebersihan/Nadhofah: ${nadhofah}`);
  if (catatanRaw) parts.push(catatanRaw);

  return {
    total_pelanggaran: totalPelanggaran,
    selesai_tazir: totalPelanggaran,
    belum_tazir: 0,
    predikat_disiplin_ar: predikatAr,
    predikat_disiplin_id: predikatId,
    catatan_takziran: parts.length > 0 ? parts.join(' • ') : 'Data perilaku diinput dari raport fisik (OCR).'
  };
}

function buildKbmSummaryFromOcr(
  hadirRaw: number | null,
  sakitRaw: number | null,
  izinRaw: number | null,
  alphaRaw: number | null
): KehadiranKbmSummary {
  const sakit = Math.max(0, Math.round(sakitRaw || 0));
  const izin = Math.max(0, Math.round(izinRaw || 0));
  const alpha = Math.max(0, Math.round(alphaRaw || 0));
  const hadir = Math.max(0, Math.round(hadirRaw || 0));
  const absenTotal = sakit + izin + alpha;

  // Jika hanya ketidakhadiran (S/I/A) yang tertera di raport fisik (tanpa total hadir), estimasikan persentase wajar
  let totalWajib = hadir + absenTotal;
  let persentase = 100;
  if (hadir > 0 && totalWajib > 0) {
    persentase = Math.round((hadir / totalWajib) * 100);
  } else if (absenTotal > 0) {
    // Estimasi ~120 hari efektif per semester untuk menghitung persentase ketidakhadiran fisik
    const estDays = Math.max(100, absenTotal + 60);
    totalWajib = estDays;
    persentase = Math.max(0, Math.min(100, Math.round(((estDays - absenTotal) / estDays) * 100)));
  }

  const status_evaluasi: KehadiranKbmSummary['status_evaluasi'] =
    persentase >= 90
      ? 'Sangat Baik'
      : persentase >= 80
      ? 'Baik'
      : persentase >= 70
      ? 'Cukup'
      : persentase >= 60
      ? 'Perhatian'
      : 'Kritis';

  return {
    total_jam_wajib: totalWajib,
    hadir,
    sakit,
    izin,
    alpha,
    persentase,
    status_evaluasi
  };
}

/**
 * Konversi file gambar (di-resize max 2200px agar tulisan tangan angka Arab-Hindi tetap tajam!) atau PDF ke base64
 */
async function fileToGeminiInlinePart(file: File): Promise<{ base64: string; mimeType: string }> {
  const MAX_BYTES = 18 * 1024 * 1024;
  if (file.size > MAX_BYTES) {
    throw new Error(`Ukuran berkas "${file.name}" melebihi batas 18 MB. Kompres berkas terlebih dahulu.`);
  }

  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const base64 = res.includes(',') ? res.split(',')[1] : res;
        resolve({ base64, mimeType: 'application/pdf' });
      };
      reader.onerror = () => reject(new Error(`Gagal membaca berkas PDF "${file.name}".`));
      reader.readAsDataURL(file);
    });
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const MAX_DIM = 1800; // Seimbang antara ketajaman angka Arab-Hindi dan kecepatan upload OCR
        let { width, height } = img;
        if (width > MAX_DIM || height > MAX_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context tidak tersedia');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(objectUrl);
        resolve({
          base64: dataUrl.split(',')[1],
          mimeType: 'image/jpeg'
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Gagal membaca berkas gambar "${file.name}". Pastikan format JPG, PNG, WebP, atau PDF valid.`));
    };
    img.src = objectUrl;
  });
}

/**
 * Scan & Ekstrak Data Raport (Buku Raport Fisik Daruttauhid 2-Semester ATAU Raport Digital/1-Semester)
 * Mendukung 1 atau beberapa gambar sekaligus serta berkas PDF.
 */
export async function parseRaportDocumentsWithOcr(
  files: File[],
  options: {
    knownStudents?: Santri[];
    defaultTahunAjaran?: string;
    defaultSemester?: SemesterType;
    defaultKelas?: string;
    apiKeyOverride?: string;
  } = {}
): Promise<RaportOcrResult> {
  if (!files || files.length === 0) {
    throw new Error('Pilih minimal 1 foto atau berkas PDF raport terlebih dahulu.');
  }

  let apiKey = (options.apiKeyOverride || getGeminiApiKey()).trim();
  if (!apiKey) {
    await syncGeminiKeysFromSupabase();
    apiKey = getGeminiApiKey().trim();
  }
  if (!apiKey) {
    throw new Error(
      'API Key Gemini AI belum dikonfigurasi. Klik ikon Kunci (API Key) untuk memasukkan Gemini API Key sebelum menjalankan OCR.'
    );
  }

  const inlineParts = await Promise.all(files.map(fileToGeminiInlinePart));

  const fallbackTa = options.defaultTahunAjaran || '2025/2026';
  const fallbackSem: SemesterType = options.defaultSemester || 'Ganjil';
  const fallbackKelas = options.defaultKelas || 'Kelas 7 PUTRA';

  const prompt = `Anda adalah sistem OCR AI berpresisi sangat tinggi khusus untuk Buku Raport Pesantren & Madrasah Daruttauhid Al-'Alawiyyah Jepara (baik buku raport cetak fisik tulisan tangan berbahasa Arab maupun raport digital/cetak 1 semester berbahasa Arab & Indonesia).

KENALI DUA FORMAT UTAMA RAPORT:
======================================================================
FORMAT A — BUKU RAPORT FISIK 2 HALAMAN BERDAMPINGAN (LAYOUT KANAN-KE-KIRI / RTL):
- Biasanya dalam 1 foto buku terbuka terdapat DUA semester sekaligus:
  • Kolom "النصف الأول" = Semester "Ganjil"
  • Kolom "النصف الثاني" = Semester "Genap"
- HEADER HALAMAN KANAN:
  • "اسم الطالب" = Nama santri (tulisan tangan Arab, cth: أحمد أنيق منير -> transliterasikan juga ke Latin: "Ahmad Aniq Munir").
  • "رقم القيد / NISN" = Nomor NIS/NISN (sering ditulis dengan angka Arab-Hindi ٠١٢٣٤٥٦٧٨٩, konversi SEMUA angka ke digit Latin 0-9!).
- HEADER HALAMAN KIRI:
  • "الفصل" = Kelas dalam ordinal Arab: السابعة=7, الثامنة=8, التاسعة=9, العاشرة=10, الحادية عشرة=11, الثانية عشرة=12.
  • "العام الدراسي" = Tahun ajaran (cth: ٢٠٢٥ / ٢٠٢٦ -> "2025/2026").
- TABEL NILAI HALAMAN KANAN ("المواد الدراسية" - baris 1 s/d 23):
  • Baris standar: 1.القرآن الكريم, 2.التفسير, 3.الحديث, 4.التوحيد, 5.أهل السنة والجماعة, 6.الأخلاق, 7.الفقه, 8.أصول الفقه, 9.النحو, 10.الصرف, 11.المحاورة العربية, 12.التجويد, 13.التاريخ, 14.المنتخبات, 15.الإملاء, 16.الخط, 17.المعاني, 18.البيان, 19.البديع, 20.المحفوظات (حفظ القرآن / حفظ المتون), serta baris 21-23 tulisan tangan (cth: اعلال = I'lal, الفرائض = Faroidh, dll).
  • SANGAT PENTING: Kolom "رقما" di bawah "النصف الأول" adalah nilai angka Ganjil, dan kolom "رقما" di bawah "النصف الثاني" adalah nilai angka Genap.
  • ABAIKAN baris mata pelajaran yang KOSONG (tidak ada nilai tertulis di kolom tersebut)! JANGAN beri nilai 0 untuk baris yang kosong!
  • Konversi teliti angka tulisan tangan Arab-Hindi: ٠=0, ١=1, ٢=2, ٣=3, ٤=4, ٥=5, ٦=6, ٧=7, ٨=8, ٩=9. Perhatikan baik-baik perbedaan ٥ (5) vs ٠ (0), ٦ (6) vs ٢ (2) vs ٤ (4), ٧ (7) vs ٨ (8)!
  • VERIFIKASI MATEMATIKA: Bandingkan jumlah nilai yang terbaca dengan baris "المجموع" (Total) dan "النسبة المئوية للنجاح" (Rata-rata) di halaman kiri agar setiap angka tulisan tangan terbaca setepat mungkin!
- TABEL REKAP HALAMAN KIRI (masing-masing punya kolom النصف الأول & النصف الثاني):
  • "المجموع" = total_printed
  • "النسبة المئوية للنجاح" = average_printed (koma Arab "،" = titik desimal ".")
  • "التقدير والترتيب" = peringkat (rank kelas, cth ٢٣ -> 23, ١٩ -> 19)
  • "الغياب":
    - "لمرض" = sakit
    - "باستئذان" = izin
    - "بغير بيان" = alpha
  • "السيرة والسلوك" = perilaku_siroh (cth: طيب / جيد / ممتاز)
  • "المواظبة" = perilaku_muwadhobah (cth: طيب / جيد / ممتاز)
  • "النظافة" = perilaku_nadhofah (cth: طيب / جيد / ممتاز)
  • "التاريخ" = tanggal raport (cth: ٣٠ يونيو ٢٠٢٦ -> "30 Juni 2026")
  • "توقيع الأستاذ الولي للفصل" = nama wali kelas (baca tulisan tangan Arab & transliterasikan ke Latin jika memungkinkan, cth: علي عثمان -> "Ustadz Ali Utsman")
  • "ينتقل إلى / يبقى في الفصل" = keputusan kenaikan kelas (Semester Genap):
    - Jika kata "يبقى" dicoret dan "ينتقل إلى" dibiarkan -> status "naik", baca kelas tujuan (cth: التاسعة -> "Kelas 9").
    - Jika kata "ينتقل إلى" dicoret dan "يبقى" dibiarkan -> status "tinggal".
  • "مدير المعهد" = kepala madrasah (cth: KH. Mundziri Jauhari).
  • "ملاحظات للنصف الأول" & "ملاحظات للنصف الثاني" = catatan wali kelas per semester.

FORMAT B — RAPORT 1 SEMESTER (DIGITAL SANTRIVA / CETAK KONVENSIONAL):
- Hanya berisi 1 semester (Ganjil atau Genap). Kembalikan 1 objek saja di dalam array "semesters".

TUGAS ANDA:
Ekstrak SELURUH data yang terbaca dengan sangat teliti. Kembalikan HANYA JSON VALID dengan struktur PERSIS berikut tanpa teks penjelasan apa pun di luar JSON:
{
  "detected_layout": "booklet_dual_semester" | "single_semester",
  "summary_note": "Ringkasan singkat isi raport yang terbaca",
  "warnings": ["Daftar catatan jika ada angka/tulisan yang kurang jelas atau selisih jumlah"],
  "student": {
    "name_latin": "Ahmad Aniq Munir",
    "name_arab": "أحمد أنيق منير",
    "nis": "",
    "nisn": "01181335906",
    "kelas_raw": "الثامنة",
    "tahun_ajaran": "2025/2026"
  },
  "semesters": [
    {
      "semester": "Ganjil",
      "subjects": [
        { "nama_ar": "القرآن الكريم", "nama_id": "Al-Qur'an", "nilai_angka": 65, "catatan_ar": "" }
      ],
      "total_printed": 682,
      "average_printed": 52.46,
      "peringkat": 23,
      "total_santri_kelas": 0,
      "kehadiran": { "hadir": 0, "sakit": 1, "izin": 2, "alpha": 11 },
      "perilaku": {
        "siroh": "طيب",
        "muwadhobah": "طيب",
        "nadhofah": "طيب",
        "total_pelanggaran": 0,
        "catatan": ""
      },
      "wali_kelas_nama": "Ustadz Ali Utsman",
      "wali_kelas_nip": "",
      "kepala_madrasah_nama": "KH. Mundziri Jauhari",
      "tanggal_raport_masehi": "",
      "tanggal_raport_hijri": "",
      "keputusan_kenaikan": { "status": "", "kelas_tujuan": "", "catatan": "" },
      "catatan_wali_kelas": ""
    }
  ]
}

ATURAN KETAT:
1. SEMUA nilai angka, NISN, tahun ajaran, peringkat, sakit/izin/alpha HARUS dalam digit Latin standar (0-9), BUKAN angka Arab-Hindi!
2. Jika foto memuat buku raport 2 semester dan KEDUA kolom (النصف الأول dan النصف الثاني) terisi, kembalikan DUA objek dalam array "semesters": pertama "Ganjil", kedua "Genap". Jika hanya 1 semester yang terisi nilainya, kembalikan hanya semester yang terisi saja.
3. JANGAN pernah memasukkan mata pelajaran yang kolom nilainya kosong.`;

  let rawText = '';
  let usedModel = 'gemini-2.5-flash';
  let lastError: unknown = null;

  try {
    const contents = [
      prompt,
      ...inlineParts.map(p => ({
        inlineData: { data: p.base64, mimeType: p.mimeType }
      }))
    ];
    const out = await runGeminiVisionWithFallback(contents, { preferredApiKey: apiKey, jsonMode: true });
    rawText = out.text;
    usedModel = out.modelName;
  } catch (err) {
    lastError = err;
  }

  if (!rawText) {
    const errMsg = String((lastError as any)?.message || 'Tidak ada respons dari model AI');
    if (errMsg.includes('429') || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('resource_exhausted')) {
      throw new Error(
        'Kuota API Key Gemini AI sedang habis (429). Tambahkan API Key cadangan di Pengaturan → Gemini Keys atau klik ikon Kunci di pojok kanan atas.'
      );
    }
    if (errMsg.toLowerCase().includes('api_key_invalid') || errMsg.includes('401') || errMsg.includes('403')) {
      throw new Error(
        'API Key Gemini AI tidak valid atau dibatasi (401/403). Periksa API Key Anda lewat ikon Kunci di pojok kanan atas.'
      );
    }
    throw new Error(`Gagal memindai raport dengan Gemini Vision: ${errMsg}`);
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(
      'Hasil pembacaan OCR tidak berbentuk JSON valid. Coba foto ulang dengan pencahayaan lebih merata, tidak buram, dan posisi buku tegak lurus.'
    );
  }

  let parsed: any;
  try {
    parsed = JSON.parse(jsonMatch[0]);
  } catch {
    throw new Error('Format JSON dari AI tidak dapat diproses. Silakan coba scan ulang.');
  }

  const studentRaw = parsed.student || {};
  const extractedNameLatin = formatSantriName(String(studentRaw.name_latin || '').trim());
  const extractedNameArab = String(studentRaw.name_arab || '').trim();
  const extractedNis = cleanDigits(studentRaw.nis);
  const extractedNisn = cleanDigits(studentRaw.nisn);
  const extractedKelasRaw = String(studentRaw.kelas_raw || '').trim();
  const tahunAjaran = parseTahunAjaran(studentRaw.tahun_ajaran, fallbackTa);

  const matchRes = matchSantriFromRaportOcr(
    {
      nameLatin: extractedNameLatin,
      nameArab: extractedNameArab,
      nis: extractedNis,
      nisn: extractedNisn
    },
    options.knownStudents || []
  );

  const normalizedKelas = normalizeKelasFromOcr(extractedKelasRaw, matchRes.santri, fallbackKelas);
  const warnings: string[] = Array.isArray(parsed.warnings)
    ? parsed.warnings.map((w: unknown) => String(w).trim()).filter(Boolean)
    : [];

  const rawSemesters: any[] = Array.isArray(parsed.semesters) ? parsed.semesters : [];
  const semesters: OcrSemesterPayload[] = [];

  for (const sObj of rawSemesters) {
    const semRaw = String(sObj?.semester || '').toLowerCase();
    const sem: SemesterType =
      semRaw.includes('genap') || semRaw.includes('2') || semRaw.includes('ثان')
        ? 'Genap'
        : semRaw.includes('ganjil') || semRaw.includes('1') || semRaw.includes('أول') || semRaw.includes('اول')
        ? 'Ganjil'
        : fallbackSem;

    const rawSubjects: any[] = Array.isArray(sObj?.subjects) ? sObj.subjects : [];
    const nilaiItems: NilaiMapelItem[] = [];

    const activeKkmForSem = getActiveKkm(undefined, tahunAjaran, sem);
    rawSubjects.forEach((subj, idx) => {
      const score = parseNumberLoose(subj?.nilai_angka);
      if (score === null) return;
      const clamped = Math.min(100, Math.max(0, Math.round(score * 10) / 10));
      const namaArRaw = String(subj?.nama_ar || '').trim();
      const namaId = resolveIndonesianSubjectName(String(subj?.nama_id || ''), namaArRaw);
      const namaAr = namaArRaw && /[\u0600-\u06FF]/.test(namaArRaw) ? namaArRaw : getArabicSubjectName(namaId, namaArRaw);
      const pred = getPredikatRaport(clamped, activeKkmForSem);

      nilaiItems.push({
        mapel_id: `mapel_ocr_${idx + 1}_${namaId.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        nama_id: namaId,
        nama_ar: namaAr,
        nilai_angka: clamped,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(clamped),
        catatan_ar: subj?.catatan_ar ? String(subj.catatan_ar).trim() : ''
      });
    });

    if (nilaiItems.length === 0) continue;

    const computedSum = Math.round(nilaiItems.reduce((acc, i) => acc + i.nilai_angka, 0) * 10) / 10;
    const printedTotal = parseNumberLoose(sObj?.total_printed);
    const printedAvg = parseNumberLoose(sObj?.average_printed);

    let discrepancyWarning: string | undefined;
    if (printedTotal !== null && Math.abs(computedSum - printedTotal) >= 1) {
      discrepancyWarning = `Semester ${sem}: Jumlah nilai mapel terbaca (${computedSum}) berbeda dengan Total tertulis di raport (${printedTotal}). Mohon periksa kembali angka tulisan tangan pada tabel nilai.`;
      warnings.push(discrepancyWarning);
    }

    const periodCfg = getSemesterPeriodConfig(tahunAjaran, sem);
    const kh = sObj?.kehadiran || {};
    const kbmSummary = buildKbmSummaryFromOcr(
      parseNumberLoose(kh.hadir),
      parseNumberLoose(kh.sakit),
      parseNumberLoose(kh.izin),
      parseNumberLoose(kh.alpha)
    );

    const pr = sObj?.perilaku || {};
    const siroh = String(pr.siroh || '').trim();
    const muwadhobah = String(pr.muwadhobah || '').trim();
    const nadhofah = String(pr.nadhofah || '').trim();
    const pondokSummary = mapPerilakuToPondokSummary(
      siroh,
      muwadhobah,
      nadhofah,
      parseNumberLoose(pr.total_pelanggaran),
      String(pr.catatan || '').trim()
    );

    const knRaw = sObj?.keputusan_kenaikan || {};
    let keputusanKenaikan: KeputusanKenaikan | null = null;
    if (sem === 'Genap') {
      const stRaw = String(knRaw.status || '').toLowerCase();
      const status: KeputusanKenaikan['status'] =
        stRaw.includes('naik') || stRaw.includes('ينتقل')
          ? 'naik'
          : stRaw.includes('tinggal') || stRaw.includes('يبقى')
          ? 'tinggal'
          : stRaw.includes('lulus') || stRaw.includes('تخرج')
          ? 'lulus'
          : '';
      let kelasTujuan = String(knRaw.kelas_tujuan || '').trim();
      if (kelasTujuan) {
        const destLevel = parseArabicOrLatinClassLevel(kelasTujuan);
        if (destLevel !== null) {
          const genderSuffix = normalizedKelas.toLowerCase().includes('putri') ? 'PUTRI' : 'PUTRA';
          kelasTujuan = `Kelas ${destLevel} ${genderSuffix}`;
        }
      }
      keputusanKenaikan = {
        status,
        kelas_tujuan: kelasTujuan,
        catatan: String(knRaw.catatan || '').trim()
      };
    }

    const tglMasehiRaw = convertArabicDigitsToLatin(String(sObj?.tanggal_raport_masehi || '').trim());
    const tglHijriRaw = String(sObj?.tanggal_raport_hijri || '').trim();

    semesters.push({
      semester: sem,
      nilai_items: nilaiItems,
      ocr_total_printed: printedTotal,
      ocr_average_printed: printedAvg,
      peringkat: Math.max(0, Math.round(parseNumberLoose(sObj?.peringkat) || 0)),
      total_santri_kelas: Math.max(0, Math.round(parseNumberLoose(sObj?.total_santri_kelas) || 0)),
      kbm_summary: kbmSummary,
      pondok_summary: pondokSummary,
      perilaku_siroh: siroh,
      perilaku_muwadhobah: muwadhobah,
      perilaku_nadhofah: nadhofah,
      wali_kelas_nama: String(sObj?.wali_kelas_nama || '').trim() || 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.',
      wali_kelas_nip: String(sObj?.wali_kelas_nip || '').trim(),
      kepala_madrasah_nama: String(sObj?.kepala_madrasah_nama || '').trim() || MADRASAH_INFO.kepala_madrasah,
      tanggal_raport_masehi: tglMasehiRaw
        ? tglMasehiRaw.toLowerCase().includes('jepara')
          ? tglMasehiRaw
          : `Jepara, ${tglMasehiRaw}`
        : periodCfg.tanggal_raport_masehi,
      tanggal_raport_hijri: tglHijriRaw || periodCfg.tanggal_raport_hijri,
      keputusan_kenaikan: keputusanKenaikan,
      catatan_wali_kelas: String(sObj?.catatan_wali_kelas || '').trim(),
      analisa_akademik: sObj?.analisa_akademik ? String(sObj.analisa_akademik).trim() : undefined,
      evaluasi_kedisiplinan: sObj?.evaluasi_kedisiplinan ? String(sObj.evaluasi_kedisiplinan).trim() : undefined,
      masukan_santri: sObj?.masukan_santri ? String(sObj.masukan_santri).trim() : undefined,
      saran_orangtua: sObj?.saran_orangtua ? String(sObj.saran_orangtua).trim() : undefined,
      discrepancy_warning: discrepancyWarning
    });
  }

  if (semesters.length === 0) {
    throw new Error(
      'Tidak ditemukan baris nilai mata pelajaran yang terbaca dari dokumen raport. Pastikan tabel nilai terlihat jelas dan tidak terpotong.'
    );
  }

  // Urutkan Ganjil dulu lalu Genap
  semesters.sort((a, b) => (a.semester === 'Ganjil' ? -1 : 1) - (b.semester === 'Ganjil' ? -1 : 1));

  return {
    detected_layout: semesters.length > 1 || parsed.detected_layout === 'booklet_dual_semester'
      ? 'booklet_dual_semester'
      : 'single_semester',
    extracted_name_latin: extractedNameLatin,
    extracted_name_arab: extractedNameArab,
    extracted_nis: extractedNis,
    extracted_nisn: extractedNisn,
    extracted_kelas_raw: extractedKelasRaw,
    normalized_kelas: normalizedKelas,
    tahun_ajaran: tahunAjaran,
    matched_santri: matchRes.santri,
    match_confidence: matchRes.confidence,
    match_method: matchRes.method,
    semesters,
    warnings,
    summary_note: parsed.summary_note ? String(parsed.summary_note) : undefined,
    model_used: usedModel
  };
}
