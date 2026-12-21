import { getGeminiApiKey, runWithGeminiFailover, GEMINI_DEFAULT_MODEL } from '../lib/gemini';
import {
  KBM_DAYS,
  KBM_HOURS_DEF,
  type DayOfWeek,
  type JadwalSlot,
  type MasterGuru,
  type MasterGuruMapel,
  type ImportPreviewItem
} from '../types/jadwal';

async function imageToCompressedBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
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
        if (!ctx) throw new Error('Canvas 2D tidak tersedia');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        URL.revokeObjectURL(url);
        resolve({ base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Gagal membaca file gambar. Pastikan file berupa JPG, PNG, atau WebP.'));
    };
    img.src = url;
  });
}

function normalizeDayName(raw: string): DayOfWeek | null {
  const s = (raw || '').toLowerCase().trim();
  if (s.includes('sabtu')) return 'Sabtu';
  if (s.includes('ahad') || s.includes('minggu')) return 'Ahad';
  if (s.includes('senin')) return 'Senin';
  if (s.includes('selasa')) return 'Selasa';
  if (s.includes('rabu')) return 'Rabu';
  if (s.includes('kamis')) return 'Kamis';
  return null;
}

function normalizeKelasName(raw: string): string {
  const clean = (raw || '').toUpperCase().replace(/^KELAS\s*/i, '').trim();
  if (clean === '7' || clean === 'VII') return 'VII';
  if (clean === '8' || clean === 'VIII') return 'VIII';
  if (clean === '9A' || clean === 'IXA' || clean === 'IX A' || clean === '9 PUTRA') return 'IX A';
  if (clean === '9B' || clean === 'IXB' || clean === 'IX B' || clean === '9 PUTRI') return 'IX B';
  if (clean === '9' || clean === 'IX') return 'IX A';
  if (clean === '10' || clean === 'X') return 'X';
  if (clean === '11' || clean === 'XI') return 'XI';
  if (clean === '12' || clean === 'XII') return 'XII';
  return clean || 'VII';
}

export async function parseImageJadwalWithAI(
  file: File,
  knownTeachers: MasterGuru[],
  knownMapels: MasterGuruMapel[],
  tahunAjaran: string,
  semester: 'Ganjil' | 'Genap',
  apiKeyOverride?: string
): Promise<{
  slots: JadwalSlot[];
  previewItems: ImportPreviewItem[];
  detectedFormat: string;
  errors: string[];
  warnings: string[];
}> {
  const apiKey = (apiKeyOverride || getGeminiApiKey()).trim();
  if (!apiKey) {
    throw new Error(
      'API Key Gemini AI belum dikonfigurasi. Silakan masukkan API Key Gemini Anda untuk memindai gambar jadwal pelajaran.'
    );
  }

  const { base64, mimeType } = await imageToCompressedBase64(file);

  const teacherHint = knownTeachers
    .slice(0, 50)
    .map(t => `${t.kode}=${t.nama_guru}`)
    .join(', ');

  const mapelHint = knownMapels
    .slice(0, 80)
    .map(m => `${m.kode_guru}${m.index_mapel}=${m.nama_mapel}`)
    .join(', ');

  const prompt = `Anda adalah sistem OCR presisi tinggi untuk jadwal pelajaran MTs-MA Terpadu Daruttauhid Jepara.
Analisa gambar tabel jadwal pelajaran terlampir dan ekstrak SELURUH slot pelajaran yang terbaca.

HARI YANG VALID: ${KBM_DAYS.join(', ')} (Jika tertulis "Minggu", ubah menjadi "Ahad").
JAM PELAJARAN: angka 1 sampai 7.
KELAS YANG VALID: VII, VIII, IX A, IX B, X, XI, XII (jika kelas 9 tidak dipisah A/B, tuliskan "IX A" dan "IX B" masing-masing jika berlaku bersama).

REFERENSI KODE GURU:
${teacherHint}

REFERENSI KODE SLOT (KODE_GURU + NOMOR_MAPEL = NAMA_MAPEL):
${mapelHint}

KEMBALIKAN HANYA JSON VALID DENGAN FORMAT BERIKUT TANPA TEKS TAMBAHAN:
{
  "warnings": ["catatan jika ada sel yang kurang jelas"],
  "slots": [
    {
      "hari": "Sabtu",
      "jam_ke": 1,
      "kelas": "VII",
      "kode_slot": "C1",
      "nama_mapel": "Nahwu",
      "nama_guru": "Ustadz Kamal Muqoddas, S.S., S.Pd",
      "is_kbm_bersama": false
    }
  ]
}`;

  const models = [GEMINI_DEFAULT_MODEL, 'gemini-2.0-flash', 'gemini-1.5-flash'];
  let rawText = '';
  let lastErr: any = null;

  try {
    rawText = await runWithGeminiFailover(
      async (genAI) => {
        let innerErr: any = null;
        for (const mName of models) {
          try {
            const model = genAI.getGenerativeModel({ model: mName });
            const res = await model.generateContent([
              prompt,
              { inlineData: { data: base64, mimeType } }
            ]);
            const txt = res.response.text();
            if (txt) return txt;
          } catch (e) {
            innerErr = e;
            const msg = String((e as any)?.message || e).toLowerCase();
            if (msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted')) {
              throw e;
            }
          }
        }
        throw innerErr || new Error('Model tidak mengembalikan respons');
      },
      { preferredApiKey: apiKey }
    );
  } catch (e) {
    lastErr = e;
  }

  if (!rawText) {
    throw new Error(`Gagal memindai gambar jadwal dengan Gemini Vision: ${lastErr?.message || 'Tidak ada respons'}`);
  }

  const match = rawText.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error('Hasil OCR gambar jadwal tidak berbentuk JSON yang valid. Pastikan tabel jadwal pada gambar terlihat jelas dan terang.');
  }

  const parsed = JSON.parse(match[0]);
  const rawSlots: any[] = Array.isArray(parsed.slots) ? parsed.slots : [];
  const warnings: string[] = Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [];

  const teacherByCode = new Map<string, MasterGuru>();
  knownTeachers.forEach(t => teacherByCode.set(t.kode.toUpperCase(), t));

  const mapelBySlotCode = new Map<string, MasterGuruMapel>();
  knownMapels.forEach(m => mapelBySlotCode.set(`${m.kode_guru.toUpperCase()}${m.index_mapel}`, m));

  const slots: JadwalSlot[] = [];
  const previewItems: ImportPreviewItem[] = [];
  const seenIds = new Set<string>();

  rawSlots.forEach((r, idx) => {
    const hari = normalizeDayName(r.hari);
    const jamKe = Math.min(7, Math.max(1, parseInt(String(r.jam_ke || '1'), 10) || 1));
    if (!hari) {
      warnings.push(`Baris #${idx + 1} diabaikan: hari "${r.hari}" tidak dikenali.`);
      return;
    }

    const kelas = normalizeKelasName(r.kelas);
    const rawCode = String(r.kode_slot || '').trim().toUpperCase();
    const codeMatch = rawCode.match(/^([A-Z]+)(\d*)$/);
    const kodeGuru = codeMatch?.[1] || rawCode.replace(/\d/g, '') || 'X';
    const indexMapel = codeMatch?.[2] ? parseInt(codeMatch[2], 10) : 1;
    const kodeSlot = rawCode || `${kodeGuru}${indexMapel}`;

    const teacherObj = teacherByCode.get(kodeGuru);
    const mapelObj = mapelBySlotCode.get(`${kodeGuru}${indexMapel}`);

    const namaGuru = String(r.nama_guru || teacherObj?.nama_guru || `Guru ${kodeGuru}`).trim();
    const namaMapel = String(r.nama_mapel || mapelObj?.nama_mapel || `Mapel ${kodeSlot}`).trim();
    const hourDef = KBM_HOURS_DEF.find(h => h.jam_ke === jamKe) || KBM_HOURS_DEF[0];

    const id = `${tahunAjaran}_${semester}_${hari}_${jamKe}_${kelas.replace(/\s+/g, '_')}`;
    if (seenIds.has(id)) return;
    seenIds.add(id);

    const slot: JadwalSlot = {
      id,
      tahun_ajaran: tahunAjaran,
      semester,
      hari,
      jam_ke: jamKe,
      waktu: hourDef.waktu,
      kelas,
      kode_slot: kodeSlot,
      kode_guru: kodeGuru,
      index_mapel: indexMapel,
      nama_guru: namaGuru,
      nama_mapel: namaMapel,
      is_kbm_bersama: Boolean(r.is_kbm_bersama),
      updated_at: new Date().toISOString()
    };

    slots.push(slot);
    previewItems.push({
      hari,
      jam_ke: jamKe,
      waktu: hourDef.waktu,
      kelas,
      kode_slot: kodeSlot,
      kode_guru: kodeGuru,
      index_mapel: indexMapel,
      nama_guru: namaGuru,
      nama_mapel: namaMapel,
      is_kbm_bersama: Boolean(r.is_kbm_bersama),
      valid: true
    });
  });

  if (slots.length === 0) {
    return {
      slots: [],
      previewItems: [],
      detectedFormat: 'ocr_gambar_ai',
      errors: ['Tidak ada slot jadwal yang terbaca dari gambar tersebut. Coba unggah gambar yang lebih tajam atau tidak terpotong.'],
      warnings
    };
  }

  return {
    slots,
    previewItems,
    detectedFormat: 'ocr_gambar_ai',
    errors: [],
    warnings
  };
}
