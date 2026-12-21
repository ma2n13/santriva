import { getGeminiApiKey, runWithGeminiFailover, GEMINI_DEFAULT_MODEL } from '../lib/gemini';
import type { Santri } from '../types';
import type { KbmStatus } from './kbmAbsensiService';

export interface OcrAttendanceRow {
  row_no: number;
  extracted_name: string;
  is_italic_putri?: boolean;
  matched_santri_id: string;
  matched_santri_name: string;
  match_confidence: number; // 0..100
  hours: Record<number, KbmStatus>; // 1..7 -> 'H' | 'S' | 'I' | 'A'
  raw_notes?: string;
}

export interface OcrAttendanceDay {
  day_label: string; // e.g. "Senin, 23-11-26"
  date_iso: string; // YYYY-MM-DD
  rows: OcrAttendanceRow[];
}

export interface OcrParseResult {
  days: OcrAttendanceDay[];
  model_used: string;
  summary_note?: string;
}

/**
 * Resize gambar besar agar upload ke Gemini Vision cepat dan tajam (max 2048px)
 */
async function imageFileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const MAX_DIM = 2048;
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
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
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
      reject(new Error('Gagal membaca berkas gambar. Pastikan format JPG/PNG/WebP valid.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Pencocokan nama fuzzy antara hasil OCR lembar kertas dengan daftar santri database
 */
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

export function matchStudentByName(
  extractedName: string,
  candidates: Santri[]
): { santri: Santri | null; confidence: number } {
  const normQuery = normalizeNameForMatch(extractedName);
  if (!normQuery || candidates.length === 0) return { santri: null, confidence: 0 };

  const queryTokens = normQuery.split(' ').filter(t => t.length >= 2);
  let best: Santri | null = null;
  let bestScore = 0;

  for (const s of candidates) {
    const normTarget = normalizeNameForMatch(s.nama_lengkap);
    if (!normTarget) continue;

    if (normTarget === normQuery) {
      return { santri: s, confidence: 100 };
    }

    // Prefix / substring match (sering terjadi saat nama terpotong di kolom kertas, cth "Achmad Romatullah Asy S")
    let score = 0;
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
      const tokenScore = queryTokens.length > 0 ? (matchedTokens / Math.max(queryTokens.length, targetTokens.length)) * 100 : 0;
      const dist = levenshtein(normQuery, normTarget);
      const levScore = Math.max(0, (1 - dist / Math.max(normQuery.length, normTarget.length)) * 100);
      score = Math.round(tokenScore * 0.65 + levScore * 0.35);
    }

    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }

  return bestScore >= 42 ? { santri: best, confidence: Math.min(99, bestScore) } : { santri: null, confidence: bestScore };
}

function normalizeStatusCell(raw: string | null | undefined): KbmStatus {
  const v = String(raw || '').trim().toUpperCase();
  if (!v || v === '.' || v === 'H' || v === '✓' || v === 'V' || v === 'T' || v === 'HADIR' || v.startsWith('KLS')) {
    return 'H';
  }
  if (v === 'S' || v.startsWith('SAK')) return 'S';
  if (v === 'I' || v.startsWith('IZ') || v === 'P') return 'I';
  if (v === 'A' || v === 'Δ' || v === 'ALFA' || v === 'ALPHA' || v === 'X' || v === '●' || v === 'BOLOS') return 'A';
  return 'H';
}

function parseIndoDateToIso(rawDate: string | undefined, fallbackIso: string): string {
  if (!rawDate) return fallbackIso;
  const clean = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // Format d-m-yy atau dd-mm-yyyy (cth: "23-11-26" atau "25-11-2026")
  const dmy = clean.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmy) {
    const d = dmy[1].padStart(2, '0');
    const m = dmy[2].padStart(2, '0');
    let y = dmy[3];
    if (y.length === 2) y = `20${y}`;
    return `${y}-${m}-${d}`;
  }
  return fallbackIso;
}

/**
 * Analisis foto lembar absensi KBM kertas dengan Gemini Vision
 */
export async function parseAttendanceSheetImage(
  file: File,
  knownStudents: Santri[],
  defaultDate: string,
  apiKeyOverride?: string
): Promise<OcrParseResult> {
  const apiKey = (apiKeyOverride || getGeminiApiKey()).trim();
  if (!apiKey) {
    throw new Error(
      'API Key Gemini AI belum dikonfigurasi. Masukkan Gemini API Key Anda terlebih dahulu agar fitur OCR foto absen dapat memindai lembar presensi.'
    );
  }

  const { base64, mimeType } = await imageFileToBase64(file);
  const studentNamesHint = knownStudents
    .slice(0, 80)
    .map(s => s.nama_lengkap)
    .join(', ');

  const prompt = `Anda adalah sistem OCR presisi tinggi khusus lembar absensi KBM kertas Pondok Pesantren & Madrasah Daruttauhid Jepara.

STRUKTUR LEMBAR ABSENSI:
- Kolom kiri: NO (angka urut 1, 2, 3...) dan NAMA santri. (Catatan: teks tegak = PUTRA, teks miring/italic = PUTRI).
- Kolom hari di kanan: biasanya berisi beberapa hari (Sabtu, Ahad, Senin, Selasa, Rabu, Kamis) dengan tanggal di atasnya (contoh: "Senin, 23-11-26", "Selasa, 24-11-26", dst).
- Setiap hari memiliki 7 sub-kolom jam pelajaran: 1, 2, 3, 4, 5, 6, 7.
- Arti tanda tulisan tangan di dalam kotak jam 1..7:
  - Titik (.) atau kosong atau tanda centang atau "T" atau "KLS 7"/"KLS 8" -> "H" (Hadir)
  - Huruf "A" atau segitiga "Δ" atau bulatan hitam penuh/coretan bolos -> "A" (Alpha)
  - Huruf "S" -> "S" (Sakit)
  - Huruf "I" atau "1/2" -> "I" (Izin)

REFERENSI NAMA SANTRI DI KELAS INI (bantu koreksi ejaan OCR bila mirip):
${studentNamesHint || '(Tidak ada daftar referensi)'}

TUGAS ANDA:
1. Baca setiap hari/tanggal yang terlihat jelas di lembar absensi. Jika tanggal tidak terbaca, gunakan "${defaultDate}".
2. Untuk setiap baris santri (NO & NAMA), baca status kehadiran jam 1 sampai 7 pada tiap hari tersebut ("H", "S", "I", atau "A").
3. Jika suatu sel memiliki keterangan khusus seperti "KLS 7", "T", atau bulatan hitam, cantumkan ringkas di "raw_notes".
4. Kembalikan HANYA JSON valid dengan format persis seperti ini tanpa teks penjelasan lain:
{
  "summary_note": "Ringkasan singkat jumlah hari & baris santri yang terbaca",
  "days": [
    {
      "day_label": "Senin, 23-11-26",
      "date_iso": "2026-11-23",
      "rows": [
        {
          "row_no": 1,
          "extracted_name": "Achmad Romatullah Asy S",
          "is_italic_putri": false,
          "hours": { "1": "H", "2": "H", "3": "H", "4": "H", "5": "H", "6": "H", "7": "H" },
          "raw_notes": ""
        }
      ]
    }
  ]
}`;

  const modelsToTry = [GEMINI_DEFAULT_MODEL, 'gemini-2.0-flash', 'gemini-1.5-flash'];
  let rawText = '';
  let usedModel = modelsToTry[0];
  let lastError: any = null;

  try {
    const out = await runWithGeminiFailover(
      async (genAI) => {
        let innerErr: any = null;
        for (const modelName of modelsToTry) {
          try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const res = await model.generateContent([
              prompt,
              {
                inlineData: {
                  data: base64,
                  mimeType
                }
              }
            ]);
            const txt = res.response.text();
            if (txt) return { txt, modelName };
          } catch (err) {
            innerErr = err;
            const msg = String((err as any)?.message || err).toLowerCase();
            if (msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted')) {
              throw err;
            }
          }
        }
        throw innerErr || new Error('Tidak ada respons dari model AI');
      },
      { preferredApiKey: apiKey }
    );
    rawText = out.txt;
    usedModel = out.modelName;
  } catch (err) {
    lastError = err;
  }

  if (!rawText) {
    throw new Error(
      `Gagal memindai foto absensi dengan Gemini Vision: ${lastError?.message || 'Tidak ada respons dari model AI'}`
    );
  }

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Hasil pembacaan OCR tidak berbentuk JSON valid. Coba foto ulang dengan pencahayaan lebih terang dan tegak lurus.');
  }

  const parsed = JSON.parse(jsonMatch[0]);
  const rawDays: any[] = Array.isArray(parsed.days) ? parsed.days : [];

  if (rawDays.length === 0) {
    throw new Error('Tidak ditemukan tabel absensi yang terbaca dari foto. Pastikan tabel NO, NAMA, dan kolom jam 1-7 terlihat jelas.');
  }

  const days: OcrAttendanceDay[] = rawDays.map((d, dIdx) => {
    const dateIso = parseIndoDateToIso(d.date_iso || d.day_label, defaultDate);
    const rawRows: any[] = Array.isArray(d.rows) ? d.rows : [];
    const rows: OcrAttendanceRow[] = rawRows.map((r, rIdx) => {
      const extractedName = String(r.extracted_name || '').trim();
      const matched = matchStudentByName(extractedName, knownStudents);
      const hours: Record<number, KbmStatus> = {};
      for (let h = 1; h <= 7; h++) {
        hours[h] = normalizeStatusCell(r.hours?.[String(h)] ?? r.hours?.[h]);
      }
      return {
        row_no: Number(r.row_no) || rIdx + 1,
        extracted_name: extractedName || `Santri #${rIdx + 1}`,
        is_italic_putri: Boolean(r.is_italic_putri),
        matched_santri_id: matched.santri?.id || '',
        matched_santri_name: matched.santri?.nama_lengkap || '',
        match_confidence: matched.confidence,
        hours,
        raw_notes: r.raw_notes ? String(r.raw_notes) : undefined
      };
    });

    return {
      day_label: String(d.day_label || `Hari ${dIdx + 1}`),
      date_iso: dateIso,
      rows
    };
  });

  return {
    days,
    model_used: usedModel,
    summary_note: parsed.summary_note ? String(parsed.summary_note) : undefined
  };
}
