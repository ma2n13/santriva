import type ExcelJS from 'exceljs';
import { supabase } from '../lib/supabase';
import { formatSantriName } from '../utils/nameFormat';
import { ALL_SANTRIVA_CLASSES } from '../utils/classMapping';
import {
  getPredikatRaport,
  scoreToArabicWords,
  roundRataRata,
  MADRASAH_INFO
} from '../data/initialRaportData';
import {
  getArabicSubjectName,
  getActiveKkm,
  getSantriArabicName,
  getSemesterPeriodConfig
} from './academicSettingsService';
import {
  getLocalRaportRecords,
  updateRaportRecord,
  isPastAcademicPeriod
} from './raportService';
import type { Santri } from '../types';
import type { RaportSemesterRecord, NilaiMapelItem, SemesterType } from '../types/raport';

export interface ParsedExcelSubjectColumn {
  key: string;
  nama_id: string;
  nama_ar: string;
  colIndex: number; // kolom utama (RAPOR atau kolom langsung)
  subCols?: {
    harian?: number;
    pas?: number;
    rapor?: number;
    other?: number[];
  };
  nonZeroCount: number;
  filledCount: number;
  isAllZero: boolean;
  includeByDefault: boolean;
}

export interface ParsedExcelStudentRow {
  rowKey: string;
  sheetName: string;
  rowNumber: number;
  rawName: string;
  formattedName: string;
  isItalicName: boolean;
  detectedKelas: string;
  targetKelas: string;
  matchedSantriId: string | null;
  matchedSantriName: string | null;
  matchedSantriNis?: string | null;
  matchedSantriKelas?: string | null;
  matchConfidence: 'exact' | 'fuzzy' | 'unmatched';
  /** Map subjectKey -> nilai angka (null jika kosong di Excel) */
  scores: Record<string, number | null>;
  excelJumlah: number | null;
  excelRataRata: number | null;
  excelRanking: number | null;
  sakit: number | null;
  izin: number | null;
  alpha: number | null;
  selected: boolean;
}

export interface ParsedExcelSheetResult {
  sheetName: string;
  detectedFormat: 'direct_1row' | 'grouped_2row';
  detectedTingkat: number | null;
  detectedGender: 'PUTRA' | 'PUTRI' | 'MIXED';
  defaultKelas: string;
  titleLines: string[];
  subjects: ParsedExcelSubjectColumn[];
  students: ParsedExcelStudentRow[];
  hasAttendanceCols: boolean;
  hasRankingCol: boolean;
  selected: boolean;
}

export interface ParsedExcelWorkbookResult {
  fileName: string;
  detectedTahunAjaran: string | null;
  detectedSemester: SemesterType | null;
  sheets: ParsedExcelSheetResult[];
  skippedSheets: string[];
  warnings: string[];
}

export interface BulkRaportImportOptions {
  tahunAjaran: string;
  semester: SemesterType;
  mode: 'merge' | 'replace';
  skipAllZeroSubjects: boolean;
  skipZeroScoresOnPartial: boolean;
  useExcelRankingAsManual: boolean;
  importAttendance: boolean;
  raportStatus: 'Draft' | 'Final';
  selectedSubjectKeysBySheet?: Record<string, string[]>;
  waliKelasDefault?: string;
}

export interface BulkRaportImportSummary {
  totalProcessed: number;
  successCount: number;
  skippedUnmatchedCount: number;
  skippedNoScoreCount: number;
  errorCount: number;
  savedClasses: string[];
  errors: string[];
}

// =========================================================================
// 1. HELPER NORMALISASI TEKS, ANGKA, KELAS & NAMA
// =========================================================================
const ROMAN_TO_LEVEL: Record<string, number> = {
  XII: 12,
  XI: 11,
  X: 10,
  IX: 9,
  VIII: 8,
  VII: 7
};

function cleanCellString(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function parseNumericCell(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const str = String(val).trim().replace(',', '.');
  if (!str || str === '-' || str === '#DIV/0!' || str === '#VALUE!' || str === '#REF!' || str === '#N/A') {
    return null;
  }
  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

function roundScore(val: number): number {
  const clamped = Math.max(0, Math.min(100, val));
  return Math.round(clamped * 10) / 10;
}

function normalizeNameForMatch(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/['’`´.,-]/g, ' ')
    .replace(/\b(m|moh|mohd|muh|muhammad|muhamad|moch|mochamad|ahmad|achmad|ach|siti|st|nur|noor)\b/g, (m) => {
      if (['m', 'moh', 'mohd', 'muh', 'muhamad', 'moch', 'mochamad'].includes(m)) return 'muhammad';
      if (['achmad', 'ach'].includes(m)) return 'ahmad';
      if (m === 'st') return 'siti';
      if (m === 'noor') return 'nur';
      return m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSubjectKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .replace(/[^a-z0-9']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatSubjectTitle(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  // Jaga singkatan standar tetap rapi
  const upperMap: Record<string, string> = {
    'al qur\'an': 'Al-Qur\'an',
    'al-qur\'an': 'Al-Qur\'an',
    'alqur\'an': 'Al-Qur\'an',
    'al-i\'rob': 'Al-I\'rob',
    'al i\'rob': 'Al-I\'rob',
    'ipa': 'IPA',
    'ips': 'IPS',
    'pkn': 'PKN',
    'ppkn': 'PPKN',
    'aswaja': 'Aswaja',
    'skl': 'SKL',
    'ski': 'SKI',
    'b. arab': 'Bahasa Arab',
    'b. indonesia': 'Bahasa Indonesia',
    'b. inggris': 'Bahasa Inggris'
  };
  const lower = clean.toLowerCase();
  if (upperMap[lower]) return upperMap[lower];
  return clean
    .toLowerCase()
    .replace(/\b([a-z])/g, (_, ch: string) => ch.toUpperCase())
    .replace(/\bAl-/g, 'Al-')
    .replace(/'([A-Z])/g, (_, ch: string) => `'${ch.toLowerCase()}`);
}

function detectTingkatAndGender(text: string): {
  tingkat: number | null;
  gender: 'PUTRA' | 'PUTRI' | 'MIXED';
} {
  const upper = String(text || '').toUpperCase().replace(/\s+/g, ' ').trim();
  let tingkat: number | null = null;
  let gender: 'PUTRA' | 'PUTRI' | 'MIXED' = 'MIXED';

  // Deteksi pola seperti "KELAS 9A", "KELAS IX B", "9A", "IX A", "VII", "12 PUTRI"
  const numMatch = upper.match(/(?:KELAS\s*)?(12|11|10|9|8|7)\s*(A|B|PUTRA|PUTRI|PA|PI)?\b/);
  if (numMatch) {
    tingkat = parseInt(numMatch[1], 10);
    const suffix = (numMatch[2] || '').trim();
    if (suffix === 'A' || suffix === 'PUTRA' || suffix === 'PA') gender = 'PUTRA';
    else if (suffix === 'B' || suffix === 'PUTRI' || suffix === 'PI') gender = 'PUTRI';
  }

  if (tingkat === null) {
    for (const [roman, lvl] of Object.entries(ROMAN_TO_LEVEL)) {
      const re = new RegExp(`(?:KELAS\\s*)?\\b${roman}\\b(?:\\s*(A|B|PUTRA|PUTRI|PA|PI))?\\b`);
      const rm = upper.match(re);
      if (rm) {
        tingkat = lvl;
        const suffix = (rm[1] || '').trim();
        if (suffix === 'A' || suffix === 'PUTRA' || suffix === 'PA') gender = 'PUTRA';
        else if (suffix === 'B' || suffix === 'PUTRI' || suffix === 'PI') gender = 'PUTRI';
        break;
      }
    }
  }

  if (gender === 'MIXED') {
    if (/\b(PUTRA|PA|LAKI|BANIN)\b/.test(upper)) gender = 'PUTRA';
    else if (/\b(PUTRI|PI|PEREMPUAN|BANAT)\b/.test(upper)) gender = 'PUTRI';
  }

  return { tingkat, gender };
}

function detectAcademicPeriodFromText(text: string): {
  tahunAjaran: string | null;
  semester: SemesterType | null;
} {
  const upper = String(text || '').toUpperCase();
  let tahunAjaran: string | null = null;
  let semester: SemesterType | null = null;

  const taMatch = upper.match(/(20\d{2})\s*[/-]\s*(20\d{2})/);
  if (taMatch) {
    tahunAjaran = `${taMatch[1]}/${taMatch[2]}`;
  } else {
    // Format pendek seperti 26-27 atau 26/27 pada nama file
    const shortTa = upper.match(/(?:^|[^0-9])(2\d)[-/](2\d)(?:$|[^0-9])/);
    if (shortTa) {
      const y1 = parseInt(shortTa[1], 10);
      const y2 = parseInt(shortTa[2], 10);
      if (y2 === y1 + 1) {
        tahunAjaran = `20${shortTa[1]}/20${shortTa[2]}`;
      }
    }
  }

  if (/\b(GASAL|GANJIL|SEMESTER\s*1|SEM\s*1|AWAL)\b/.test(upper)) {
    semester = 'Ganjil';
  } else if (/\b(GENAP|SEMESTER\s*2|SEM\s*2|AKHIR)\b/.test(upper)) {
    semester = 'Genap';
  }

  return { tahunAjaran, semester };
}

function resolveSantriGender(santri: Santri | null | undefined): 'PUTRA' | 'PUTRI' | null {
  if (!santri) return null;
  const jk = String(santri.jenis_kelamin || '').toUpperCase();
  if (jk.includes('PEREMPUAN') || jk === 'P' || jk.includes('PUTRI')) return 'PUTRI';
  if (jk.includes('LAKI') || jk === 'L' || jk.includes('PUTRA')) return 'PUTRA';
  const kls = String(santri.kelas || '').toUpperCase();
  if (kls.includes('PUTRI') || /\d+\s*B\b/.test(kls)) return 'PUTRI';
  if (kls.includes('PUTRA') || /\d+\s*A\b/.test(kls)) return 'PUTRA';
  return null;
}

function buildStandardKelas(tingkat: number | null, gender: 'PUTRA' | 'PUTRI'): string {
  const lvl = tingkat && tingkat >= 7 && tingkat <= 12 ? tingkat : 7;
  const candidate = `Kelas ${lvl} ${gender}`;
  return ALL_SANTRIVA_CLASSES.includes(candidate as any) ? candidate : 'Kelas 7 PUTRA';
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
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

function matchStudentToBukuInduk(
  rawName: string,
  allSantri: Santri[],
  preferredTingkat: number | null,
  preferredGender: 'PUTRA' | 'PUTRI' | 'MIXED'
): { santri: Santri | null; confidence: 'exact' | 'fuzzy' | 'unmatched' } {
  const normTarget = normalizeNameForMatch(rawName);
  if (!normTarget || allSantri.length === 0) {
    return { santri: null, confidence: 'unmatched' };
  }

  const targetTokens = normTarget.split(' ').filter(t => t.length >= 2);
  let bestSantri: Santri | null = null;
  let bestScore = 0;
  let isExact = false;

  for (const s of allSantri) {
    const normS = normalizeNameForMatch(s.nama_lengkap || '');
    if (!normS) continue;

    // Bonus kecil bila kelas atau gender cocok
    let classBonus = 0;
    const sInfo = detectTingkatAndGender(s.kelas || '');
    const sGender = resolveSantriGender(s);
    if (preferredTingkat && sInfo.tingkat === preferredTingkat) classBonus += 0.04;
    if (preferredGender !== 'MIXED' && sGender === preferredGender) classBonus += 0.04;

    if (normS === normTarget) {
      const score = 1.0 + classBonus;
      if (score > bestScore) {
        bestScore = score;
        bestSantri = s;
        isExact = true;
      }
      continue;
    }

    // Substring penuh (misal nama di Excel lebih pendek atau tanpa singkatan)
    if (normS.includes(normTarget) || normTarget.includes(normS)) {
      const ratio = Math.min(normS.length, normTarget.length) / Math.max(normS.length, normTarget.length);
      if (ratio >= 0.65) {
        const score = 0.84 + ratio * 0.12 + classBonus;
        if (score > bestScore) {
          bestScore = score;
          bestSantri = s;
          isExact = false;
        }
        continue;
      }
    }

    // Token Jaccard / overlap + fuzzy token match
    const sTokens = normS.split(' ').filter(t => t.length >= 2);
    if (targetTokens.length > 0 && sTokens.length > 0) {
      let matchedTokens = 0;
      for (const tt of targetTokens) {
        if (
          sTokens.some(
            st =>
              st === tt ||
              (tt.length >= 4 && st.length >= 4 && levenshtein(tt, st) <= 1) ||
              (tt.length >= 6 && st.length >= 6 && levenshtein(tt, st) <= 2)
          )
        ) {
          matchedTokens++;
        }
      }
      const coverageTarget = matchedTokens / targetTokens.length;
      const coverageSantri = matchedTokens / sTokens.length;
      const combined = (coverageTarget * 0.6 + coverageSantri * 0.4) + classBonus;

      if (matchedTokens >= 2 && coverageTarget >= 0.65 && combined > bestScore) {
        bestScore = combined;
        bestSantri = s;
        isExact = false;
      } else if (targetTokens.length === 1 && sTokens.length === 1 && levenshtein(normTarget, normS) <= 2) {
        const sim = 1 - levenshtein(normTarget, normS) / Math.max(normTarget.length, normS.length);
        if (sim >= 0.78 && sim + classBonus > bestScore) {
          bestScore = sim + classBonus;
          bestSantri = s;
          isExact = false;
        }
      }
    }
  }

  if (bestSantri && bestScore >= 0.72) {
    return { santri: bestSantri, confidence: isExact ? 'exact' : 'fuzzy' };
  }
  return { santri: null, confidence: 'unmatched' };
}

// =========================================================================
// 2. NORMALIZED GRID ABSTRACTION (EXCELJS + SHEETJS FALLBACK)
// =========================================================================
interface GridCell {
  raw: unknown;
  text: string;
  num: number | null;
  isFormula: boolean;
  formula?: string;
  isItalic: boolean;
}

interface NormalizedSheetGrid {
  name: string;
  rowCount: number;
  colCount: number;
  getCell: (r: number, c: number) => GridCell; // 1-based row & col
}

function emptyCell(): GridCell {
  return { raw: null, text: '', num: null, isFormula: false, isItalic: false };
}

function extractExcelJsCellValue(
  cell: ExcelJS.Cell,
  wb: ExcelJS.Workbook
): { value: unknown; isFormula: boolean; formula?: string } {
  const val = cell.value as any;
  if (val === null || val === undefined) {
    return { value: null, isFormula: false };
  }
  if (typeof val === 'object') {
    // Rich text
    if (Array.isArray(val.richText)) {
      const txt = val.richText.map((r: any) => r?.text || '').join('');
      return { value: txt, isFormula: false };
    }
    // Formula or shared formula
    if ('formula' in val || 'sharedFormula' in val) {
      const formulaStr = String(val.formula || '');
      let res = val.result;
      if (res && typeof res === 'object' && 'error' in res) {
        res = null;
      }
      // Resolve cross-sheet cell ref formula seperti "=Sheet1!B5" jika result kosong/string
      if ((res === null || res === undefined || res === '') && formulaStr) {
        const refMatch = formulaStr.match(/^=?'?([^'!]+)'?!\$?([A-Z]+)\$?(\d+)$/i);
        if (refMatch) {
          const targetWs = wb.getWorksheet(refMatch[1]);
          if (targetWs) {
            const targetCell = targetWs.getCell(`${refMatch[2]}${refMatch[3]}`);
            const resolved = extractExcelJsCellValue(targetCell, wb);
            res = resolved.value;
          }
        }
      }
      return { value: res ?? null, isFormula: true, formula: formulaStr };
    }
    if ('text' in val) {
      return { value: val.text, isFormula: false };
    }
    if (val instanceof Date) {
      return { value: val.toISOString(), isFormula: false };
    }
  }
  return { value: val, isFormula: false };
}

async function loadGridsFromFile(file: File): Promise<NormalizedSheetGrid[]> {
  const buffer = await file.arrayBuffer();
  const isLegacyXls = file.name.toLowerCase().endsWith('.xls') && !file.name.toLowerCase().endsWith('.xlsx');

  if (!isLegacyXls) {
    try {
      const { default: ExcelJS } = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer);

      const grids: NormalizedSheetGrid[] = [];
      wb.eachSheet((ws) => {
        const rowCount = Math.min(ws.rowCount || 0, 500);
        const colCount = Math.min(ws.columnCount || 0, 200);
        const cache = new Map<string, GridCell>();

        // Pre-populate merged cell master coordinates untuk membaca header gabungan (merged headers)
        const mergeMasterMap = new Map<string, { r: number; c: number }>();
        const mergesObj = (ws as any)._merges || {};
        Object.values(mergesObj).forEach((m: any) => {
          const model = m?.model || m;
          if (model && model.top && model.bottom && model.left && model.right) {
            for (let rr = model.top; rr <= model.bottom; rr++) {
              for (let cc = model.left; cc <= model.right; cc++) {
                mergeMasterMap.set(`${rr}:${cc}`, { r: model.top, c: model.left });
              }
            }
          }
        });

        const getCell = (r: number, c: number): GridCell => {
          if (r < 1 || c < 1 || r > rowCount || c > colCount) return emptyCell();
          const key = `${r}:${c}`;
          if (cache.has(key)) return cache.get(key)!;

          const master = mergeMasterMap.get(key);
          const actualCell = master ? ws.getCell(master.r, master.c) : ws.getCell(r, c);
          const ownCell = ws.getCell(r, c);
          const { value, isFormula, formula } = extractExcelJsCellValue(actualCell, wb);
          const text = cleanCellString(value);
          const num = parseNumericCell(value);
          const isItalic = Boolean(ownCell.font?.italic || actualCell.font?.italic);

          const gc: GridCell = { raw: value, text, num, isFormula, formula, isItalic };
          cache.set(key, gc);
          return gc;
        };

        grids.push({ name: ws.name, rowCount, colCount, getCell });
      });

      if (grids.length > 0) return grids;
    } catch (err) {
      console.warn('ExcelJS gagal memuat workbook, beralih ke SheetJS fallback:', err);
    }
  }

  // Fallback SheetJS (mendukung .xls lawas maupun file non-standar)
  const XLSX = await import('xlsx');
  const wb = XLSX.read(buffer, { type: 'array', cellFormula: true });
  const grids: NormalizedSheetGrid[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws || !ws['!ref']) {
      grids.push({ name: sheetName, rowCount: 0, colCount: 0, getCell: emptyCell });
      continue;
    }
    const range = XLSX.utils.decode_range(ws['!ref']);
    const rowCount = range.e.r + 1;
    const colCount = range.e.c + 1;

    const mergeMasterMap = new Map<string, { r: number; c: number }>();
    (ws['!merges'] || []).forEach(m => {
      for (let rr = m.s.r + 1; rr <= m.e.r + 1; rr++) {
        for (let cc = m.s.c + 1; cc <= m.e.c + 1; cc++) {
          mergeMasterMap.set(`${rr}:${cc}`, { r: m.s.r + 1, c: m.s.c + 1 });
        }
      }
    });

    const getCell = (r: number, c: number): GridCell => {
      if (r < 1 || c < 1 || r > rowCount || c > colCount) return emptyCell();
      const master = mergeMasterMap.get(`${r}:${c}`);
      const rr = master ? master.r : r;
      const cc = master ? master.c : c;
      const addr = XLSX.utils.encode_cell({ r: rr - 1, c: cc - 1 });
      const cell = ws[addr];
      if (!cell) return emptyCell();
      const val = cell.v ?? null;
      return {
        raw: val,
        text: cleanCellString(val),
        num: parseNumericCell(val),
        isFormula: Boolean(cell.f),
        formula: cell.f,
        isItalic: false
      };
    };

    grids.push({ name: sheetName, rowCount, colCount, getCell });
  }

  return grids;
}

// =========================================================================
// 3. DETEKSI HEADER, MAPEL, RINGKASAN & PARSING PER SHEET
// =========================================================================
const SUB_HEADER_KEYWORDS = [
  'HARIAN', 'UH', 'TUGAS', 'UTS', 'PTS', 'PAS', 'PAT', 'UAS', 'RAPOR', 'RAPORT',
  'NILAI', 'AKHIR', 'NA', 'NR', 'RATA', 'KET', 'PREDIKAT', 'NH'
];

function isSubHeaderKeyword(text: string): boolean {
  const up = text.toUpperCase().trim();
  if (!up) return false;
  return SUB_HEADER_KEYWORDS.some(k => up === k || up.startsWith(`${k} `) || up.includes('RAPOR'));
}

function classifyNonSubjectHeader(text: string):
  | 'no'
  | 'nama'
  | 'nis'
  | 'nisn'
  | 'jk'
  | 'kelas'
  | 'jumlah'
  | 'rata_rata'
  | 'ranking'
  | 'sakit'
  | 'izin'
  | 'alpha'
  | 'keterangan'
  | null {
  const up = text.toUpperCase().replace(/[^A-Z0-9\s/-]/g, '').replace(/\s+/g, ' ').trim();
  if (!up) return null;
  if (up === 'NO' || up === 'NO.' || up === 'NOMOR' || up === 'URUT') return 'no';
  if (up === 'NAMA' || up === 'NAMA SANTRI' || up === 'NAMA SISWA' || up === 'NAMA LENGKAP' || up === 'NAMA MURID') return 'nama';
  if (up === 'NIS' || up === 'NO INDUK' || up === 'NOMOR INDUK') return 'nis';
  if (up === 'NISN') return 'nisn';
  if (up === 'JK' || up === 'L/P' || up === 'LP' || up === 'JENIS KELAMIN') return 'jk';
  if (up === 'KELAS' || up === 'KLS') return 'kelas';
  if (up === 'JUMLAH' || up === 'JML' || up === 'TOTAL' || up === 'TOTAL NILAI' || up === 'JUMLAH NILAI') return 'jumlah';
  if (up === 'RATA-RATA' || up === 'RATA RATA' || up === 'RERATA' || up === 'RATARATA' || up === 'AVERAGE' || up === 'AVG') return 'rata_rata';
  if (up === 'RANKING' || up === 'RANK' || up === 'PERINGKAT' || up === 'JUARA' || up === 'RANGKING') return 'ranking';
  if (up === 'S' || up === 'SAKIT') return 'sakit';
  if (up === 'I' || up === 'IZIN' || up === 'IJIN') return 'izin';
  if (up === 'A' || up === 'ALPHA' || up === 'ALFA' || up === 'TANPA KETERANGAN' || up === 'TK') return 'alpha';
  if (up === 'KET' || up === 'KETERANGAN' || up === 'CATATAN' || up === 'PREDIKAT' || up === 'STATUS') return 'keterangan';
  return null;
}

function findHeaderRow(grid: NormalizedSheetGrid): {
  headerRow: number;
  nameCol: number;
  noCol: number | null;
} | null {
  const maxScanRows = Math.min(grid.rowCount, 18);
  const maxScanCols = Math.min(grid.colCount, 12);

  for (let r = 1; r <= maxScanRows; r++) {
    let nameCol = -1;
    let noCol: number | null = null;
    for (let c = 1; c <= maxScanCols; c++) {
      const txt = grid.getCell(r, c).text;
      const cls = classifyNonSubjectHeader(txt);
      if (cls === 'nama' && nameCol === -1) nameCol = c;
      if (cls === 'no' && noCol === null) noCol = c;
    }
    if (nameCol !== -1) {
      return { headerRow: r, nameCol, noCol };
    }
  }
  return null;
}

function parseSingleSheet(
  grid: NormalizedSheetGrid,
  allSantri: Santri[],
  globalPeriodHint: { tahunAjaran: string | null; semester: SemesterType | null }
): {
  parsed: ParsedExcelSheetResult | null;
  periodFound: { tahunAjaran: string | null; semester: SemesterType | null };
  warning?: string;
} {
  const titleLines: string[] = [];
  let sheetTa: string | null = null;
  let sheetSem: SemesterType | null = null;

  const headerInfo = findHeaderRow(grid);
  const titleScanLimit = headerInfo ? Math.max(1, headerInfo.headerRow - 1) : Math.min(grid.rowCount, 12);

  for (let r = 1; r <= titleScanLimit; r++) {
    const parts: string[] = [];
    for (let c = 1; c <= Math.min(grid.colCount, 15); c++) {
      const t = grid.getCell(r, c).text;
      if (t && !parts.includes(t)) parts.push(t);
    }
    const line = parts.join(' ').trim();
    if (line) {
      titleLines.push(line);
      const p = detectAcademicPeriodFromText(line);
      if (!sheetTa && p.tahunAjaran) sheetTa = p.tahunAjaran;
      if (!sheetSem && p.semester) sheetSem = p.semester;
    }
  }

  if (!headerInfo) {
    return {
      parsed: null,
      periodFound: { tahunAjaran: sheetTa, semester: sheetSem }
    };
  }

  const { headerRow, nameCol } = headerInfo;

  // Cek apakah baris tepat di bawah headerRow merupakan baris sub-header (HARIAN / PAS / RAPOR)
  let subHeaderKeywordCount = 0;
  if (headerRow + 1 <= grid.rowCount) {
    for (let c = nameCol + 1; c <= grid.colCount; c++) {
      if (isSubHeaderKeyword(grid.getCell(headerRow + 1, c).text)) {
        subHeaderKeywordCount++;
      }
    }
  }
  const isGrouped2Row = subHeaderKeywordCount >= 2;
  const dataStartRow = isGrouped2Row ? headerRow + 2 : headerRow + 1;

  // Deteksi kelas & gender dari nama sheet dan judul
  const fromSheetName = detectTingkatAndGender(grid.name);
  const fromTitles = detectTingkatAndGender(titleLines.join(' '));
  const detectedTingkat = fromSheetName.tingkat ?? fromTitles.tingkat;
  const detectedGender =
    fromSheetName.gender !== 'MIXED'
      ? fromSheetName.gender
      : fromTitles.gender;
  const defaultKelas = buildStandardKelas(detectedTingkat, detectedGender === 'PUTRI' ? 'PUTRI' : 'PUTRA');

  // Identifikasi kolom ringkasan, absensi, dan mata pelajaran
  let jumlahCol: number | null = null;
  let rataCol: number | null = null;
  let rankingCol: number | null = null;
  let sakitCol: number | null = null;
  let izinCol: number | null = null;
  let alphaCol: number | null = null;

  const subjects: ParsedExcelSubjectColumn[] = [];

  if (isGrouped2Row) {
    // Kelompokkan kolom berurutan yang memiliki nama header baris-1 yang sama
    let c = nameCol + 1;
    while (c <= grid.colCount) {
      const topText = grid.getCell(headerRow, c).text;
      const subText = grid.getCell(headerRow + 1, c).text;
      const topClass = classifyNonSubjectHeader(topText);
      const subClass = classifyNonSubjectHeader(subText);

      const effectiveMeta = topClass || subClass;
      if (effectiveMeta === 'jumlah') { jumlahCol = c; c++; continue; }
      if (effectiveMeta === 'rata_rata') { rataCol = c; c++; continue; }
      if (effectiveMeta === 'ranking') { rankingCol = c; c++; continue; }
      if (effectiveMeta === 'sakit') { sakitCol = c; c++; continue; }
      if (effectiveMeta === 'izin') { izinCol = c; c++; continue; }
      if (effectiveMeta === 'alpha') { alphaCol = c; c++; continue; }
      if (effectiveMeta) { c++; continue; }

      if (!topText) {
        c++;
        continue;
      }

      // Kumpulkan seluruh kolom yang termasuk dalam grup mapel ini
      const groupCols: Array<{ col: number; sub: string }> = [{ col: c, sub: subText.toUpperCase() }];
      let nextC = c + 1;
      while (nextC <= grid.colCount) {
        const nextTop = grid.getCell(headerRow, nextC).text;
        const nextSub = grid.getCell(headerRow + 1, nextC).text;
        // Termasuk grup yg sama jika nama top-header persis sama (karena merged) atau kosong tapi punya sub-header nilai
        if (nextTop.toUpperCase() === topText.toUpperCase()) {
          groupCols.push({ col: nextC, sub: nextSub.toUpperCase() });
          nextC++;
        } else if (!nextTop && isSubHeaderKeyword(nextSub)) {
          groupCols.push({ col: nextC, sub: nextSub.toUpperCase() });
          nextC++;
        } else {
          break;
        }
      }

      let raporCol: number | undefined;
      let harianCol: number | undefined;
      let pasCol: number | undefined;
      const otherCols: number[] = [];

      for (const gc of groupCols) {
        if (gc.sub.includes('RAPOR') || gc.sub === 'NA' || gc.sub === 'NR' || gc.sub.includes('AKHIR')) {
          raporCol = gc.col;
        } else if (gc.sub.includes('HARIAN') || gc.sub === 'UH' || gc.sub === 'NH' || gc.sub.includes('TUGAS')) {
          harianCol = gc.col;
        } else if (gc.sub.includes('PAS') || gc.sub.includes('PAT') || gc.sub.includes('UAS') || gc.sub.includes('UTS') || gc.sub.includes('PTS')) {
          pasCol = gc.col;
        } else {
          otherCols.push(gc.col);
        }
      }

      const mainCol = raporCol ?? groupCols[groupCols.length - 1].col;
      const namaId = formatSubjectTitle(topText);
      const key = `${normalizeSubjectKey(namaId)}_${mainCol}`;

      subjects.push({
        key,
        nama_id: namaId,
        nama_ar: getArabicSubjectName(namaId),
        colIndex: mainCol,
        subCols: { harian: harianCol, pas: pasCol, rapor: raporCol, other: otherCols },
        nonZeroCount: 0,
        filledCount: 0,
        isAllZero: true,
        includeByDefault: true
      });

      c = nextC;
    }
  } else {
    // Format 1-Row Header: setiap kolom setelah NAMA langsung berisi nama mapel atau ringkasan
    for (let c = nameCol + 1; c <= grid.colCount; c++) {
      const hText = grid.getCell(headerRow, c).text;
      if (!hText) continue;

      const meta = classifyNonSubjectHeader(hText);
      if (meta === 'jumlah') { jumlahCol = c; continue; }
      if (meta === 'rata_rata') { rataCol = c; continue; }
      if (meta === 'ranking') { rankingCol = c; continue; }
      if (meta === 'sakit') { sakitCol = c; continue; }
      if (meta === 'izin') { izinCol = c; continue; }
      if (meta === 'alpha') { alphaCol = c; continue; }
      if (meta) continue;

      const namaId = formatSubjectTitle(hText);
      const key = `${normalizeSubjectKey(namaId)}_${c}`;
      subjects.push({
        key,
        nama_id: namaId,
        nama_ar: getArabicSubjectName(namaId),
        colIndex: c,
        nonZeroCount: 0,
        filledCount: 0,
        isAllZero: true,
        includeByDefault: true
      });
    }
  }

  // Baca seluruh baris santri (berhenti jika 30 baris berturut-turut kosong untuk menghindari template row berlebih)
  const students: ParsedExcelStudentRow[] = [];
  let consecutiveEmptyRows = 0;
  for (let r = dataStartRow; r <= grid.rowCount; r++) {
    const nameCell = grid.getCell(r, nameCol);
    const rawName = nameCell.text;
    if (!rawName) {
      consecutiveEmptyRows++;
      if (consecutiveEmptyRows >= 30 && students.length > 0) break;
      continue;
    }
    consecutiveEmptyRows = 0;

    // Lewati baris total/rata-rata kelas di bagian bawah tabel
    const upperName = rawName.toUpperCase();
    if (
      /^(JUMLAH|TOTAL|RATA-RATA|RATA RATA|NILAI TERTINGGI|NILAI TERENDAH|KKM|KETERANGAN|WALI KELAS|KEPALA)/.test(upperName)
    ) {
      continue;
    }

    const formattedName = formatSantriName(rawName);
    const match = matchStudentToBukuInduk(formattedName, allSantri, detectedTingkat, detectedGender);

    // Tentukan kelas Santriva yang akurat sesuai Rule 3 GEMINI.md:
    // 1. Jika sheet eksplisit PUTRA/PUTRI -> ikuti sheet + tingkat
    // 2. Jika sheet campuran (MIXED) -> prioritaskan gender dari Buku Induk santri yang cocok
    // 3. Jika belum cocok -> huruf miring (italic) = PUTRI, huruf tegak (regular) = PUTRA
    let resolvedGender: 'PUTRA' | 'PUTRI';
    if (detectedGender !== 'MIXED') {
      resolvedGender = detectedGender;
    } else {
      const fromSantri = resolveSantriGender(match.santri);
      if (fromSantri) {
        resolvedGender = fromSantri;
      } else {
        resolvedGender = nameCell.isItalic ? 'PUTRI' : 'PUTRA';
      }
    }

    const rowTingkat =
      detectedTingkat ??
      (match.santri ? detectTingkatAndGender(match.santri.kelas || '').tingkat : null);
    const detectedKelas = buildStandardKelas(rowTingkat, resolvedGender);

    const scores: Record<string, number | null> = {};
    for (const subj of subjects) {
      let scoreVal: number | null = null;

      if (isGrouped2Row && subj.subCols) {
        const raporCell = subj.subCols.rapor ? grid.getCell(r, subj.subCols.rapor) : null;
        const harianCell = subj.subCols.harian ? grid.getCell(r, subj.subCols.harian) : null;
        const pasCell = subj.subCols.pas ? grid.getCell(r, subj.subCols.pas) : null;

        const harianNum = harianCell?.num ?? null;
        const pasNum = pasCell?.num ?? null;
        const raporNum = raporCell?.num ?? null;

        if (raporNum !== null && raporNum > 0) {
          // Nilai RAPOR terisi (baik angka langsung maupun hasil formula cached)
          scoreVal = roundScore(raporNum);
        } else if ((harianNum !== null && harianNum > 0) || (pasNum !== null && pasNum > 0)) {
          // Fallback: RAPOR kosong/0 atau formula belum di-cache -> hitung rata-rata komponen terisi
          const comps = [harianNum, pasNum].filter((v): v is number => v !== null && v > 0);
          scoreVal = comps.length > 0 ? roundScore(comps.reduce((a, b) => a + b, 0) / comps.length) : null;
        } else if (raporNum === 0 && !raporCell?.isFormula) {
          // Eksplisit angka 0 (bukan formula kosong =SUM(0,0)/2)
          scoreVal = 0;
        } else if (raporNum === 0 && (harianNum === 0 || pasNum === 0)) {
          // Formula dengan input 0 -> tandai 0 agar statistik kolom tetap terlihat
          scoreVal = 0;
        } else {
          scoreVal = null;
        }
      } else {
        const directCell = grid.getCell(r, subj.colIndex);
        if (directCell.num !== null) {
          scoreVal = roundScore(directCell.num);
        }
      }

      scores[subj.key] = scoreVal;
      if (scoreVal !== null) {
        subj.filledCount++;
        if (scoreVal > 0) subj.nonZeroCount++;
      }
    }

    const excelJumlah = jumlahCol ? grid.getCell(r, jumlahCol).num : null;
    const excelRataRata = rataCol ? grid.getCell(r, rataCol).num : null;
    const rawRank = rankingCol ? grid.getCell(r, rankingCol).num : null;
    const excelRanking = rawRank !== null && rawRank >= 1 ? Math.round(rawRank) : null;

    const sakit = sakitCol ? grid.getCell(r, sakitCol).num : null;
    const izin = izinCol ? grid.getCell(r, izinCol).num : null;
    const alpha = alphaCol ? grid.getCell(r, alphaCol).num : null;

    students.push({
      rowKey: `${grid.name}__r${r}`,
      sheetName: grid.name,
      rowNumber: r,
      rawName,
      formattedName,
      isItalicName: nameCell.isItalic,
      detectedKelas,
      targetKelas: detectedKelas,
      matchedSantriId: match.santri?.id || null,
      matchedSantriName: match.santri ? formatSantriName(match.santri.nama_lengkap) : null,
      matchedSantriNis: match.santri?.nis || null,
      matchedSantriKelas: match.santri?.kelas || null,
      matchConfidence: match.confidence,
      scores,
      excelJumlah: excelJumlah !== null ? Math.round(excelJumlah * 10) / 10 : null,
      excelRataRata: excelRataRata !== null ? Math.round(excelRataRata * 10) / 10 : null,
      excelRanking,
      sakit: sakit !== null ? Math.max(0, Math.round(sakit)) : null,
      izin: izin !== null ? Math.max(0, Math.round(izin)) : null,
      alpha: alpha !== null ? Math.max(0, Math.round(alpha)) : null,
      selected: Boolean(match.santri)
    });
  }

  // Finalisasi status all-zero setiap kolom mapel
  subjects.forEach(subj => {
    subj.isAllZero = subj.nonZeroCount === 0;
    subj.includeByDefault = !subj.isAllZero;
  });

  if (students.length === 0 || subjects.length === 0) {
    return {
      parsed: null,
      periodFound: {
        tahunAjaran: sheetTa || globalPeriodHint.tahunAjaran,
        semester: sheetSem || globalPeriodHint.semester
      }
    };
  }

  return {
    parsed: {
      sheetName: grid.name,
      detectedFormat: isGrouped2Row ? 'grouped_2row' : 'direct_1row',
      detectedTingkat,
      detectedGender,
      defaultKelas,
      titleLines,
      subjects,
      students,
      hasAttendanceCols: Boolean(sakitCol || izinCol || alphaCol),
      hasRankingCol: Boolean(rankingCol),
      selected: true
    },
    periodFound: {
      tahunAjaran: sheetTa || globalPeriodHint.tahunAjaran,
      semester: sheetSem || globalPeriodHint.semester
    }
  };
}

/**
 * Parsing file Excel raport massal (mendukung 1 sheet / banyak sheet, 1-row / 2-row merged header, nilai lengkap / parsial)
 */
export async function parseRaportExcelWorkbook(
  file: File,
  allSantri: Santri[]
): Promise<ParsedExcelWorkbookResult> {
  const grids = await loadGridsFromFile(file);
  const warnings: string[] = [];
  const skippedSheets: string[] = [];

  // 1. Pindai periode tahun ajaran & semester dari nama file dan seluruh sheet (termasuk helper sheet seperti Sheet1)
  const fromFileName = detectAcademicPeriodFromText(file.name);
  let detectedTahunAjaran: string | null = fromFileName.tahunAjaran;
  let detectedSemester: SemesterType | null = fromFileName.semester;

  for (const grid of grids) {
    const scanR = Math.min(grid.rowCount, 12);
    const scanC = Math.min(grid.colCount, 10);
    for (let r = 1; r <= scanR; r++) {
      for (let c = 1; c <= scanC; c++) {
        const txt = grid.getCell(r, c).text;
        if (!txt) continue;
        const p = detectAcademicPeriodFromText(txt);
        if (!detectedTahunAjaran && p.tahunAjaran) detectedTahunAjaran = p.tahunAjaran;
        if (!detectedSemester && p.semester) detectedSemester = p.semester;
      }
    }
  }

  // 2. Parse setiap sheet yang memiliki tabel nilai santri
  const parsedSheets: ParsedExcelSheetResult[] = [];
  for (const grid of grids) {
    if (grid.rowCount < 2 || grid.colCount < 2) {
      skippedSheets.push(grid.name);
      continue;
    }
    const { parsed, periodFound } = parseSingleSheet(grid, allSantri, {
      tahunAjaran: detectedTahunAjaran,
      semester: detectedSemester
    });
    if (!detectedTahunAjaran && periodFound.tahunAjaran) detectedTahunAjaran = periodFound.tahunAjaran;
    if (!detectedSemester && periodFound.semester) detectedSemester = periodFound.semester;

    if (parsed) {
      parsedSheets.push(parsed);
    } else {
      skippedSheets.push(grid.name);
    }
  }

  if (parsedSheets.length === 0) {
    warnings.push(
      'Tidak ditemukan tabel nilai santri yang valid. Pastikan file Excel memiliki kolom "NAMA" dan minimal satu kolom mata pelajaran.'
    );
  }

  return {
    fileName: file.name,
    detectedTahunAjaran,
    detectedSemester,
    sheets: parsedSheets,
    skippedSheets,
    warnings
  };
}

// =========================================================================
// 4. EKSEKUSI SIMPAN MASSAL RAPORT KE DATABASE & LOCAL CACHE
// =========================================================================
function buildSemesterAr(sem: SemesterType): string {
  return sem === 'Ganjil' ? 'النِّصْفُ الأَوَّلُ' : 'النِّصْفُ الثَّانِي';
}

function buildUpdatedKbmSummary(
  existing: RaportSemesterRecord['kbm_summary'] | undefined,
  sakit: number | null,
  izin: number | null,
  alpha: number | null
): RaportSemesterRecord['kbm_summary'] {
  const s = sakit !== null ? sakit : (existing?.sakit ?? 0);
  const i = izin !== null ? izin : (existing?.izin ?? 0);
  const a = alpha !== null ? alpha : (existing?.alpha ?? 0);
  const absen = s + i + a;
  let hadir = existing?.hadir ?? 0;
  let totalWajib = existing?.total_jam_wajib ?? 0;

  if (hadir > 0) {
    totalWajib = hadir + absen;
  } else if (absen > 0) {
    totalWajib = Math.max(100, absen + 60);
    hadir = Math.max(0, totalWajib - absen);
  } else {
    totalWajib = Math.max(100, totalWajib || 100);
    hadir = totalWajib;
  }

  const persentase = totalWajib > 0 ? Math.max(0, Math.min(100, Math.round((hadir / totalWajib) * 100))) : 100;
  const status_evaluasi: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perhatian' | 'Kritis' =
    persentase >= 90 ? 'Sangat Baik' :
    persentase >= 80 ? 'Baik' :
    persentase >= 70 ? 'Cukup' :
    persentase >= 60 ? 'Perhatian' : 'Kritis';

  return {
    total_jam_wajib: totalWajib,
    hadir,
    sakit: s,
    izin: i,
    alpha: a,
    persentase,
    status_evaluasi
  };
}

export async function executeBulkRaportExcelImport(
  sheets: ParsedExcelSheetResult[],
  allSantri: Santri[],
  options: BulkRaportImportOptions,
  onProgress?: (current: number, total: number, currentLabel: string) => void
): Promise<BulkRaportImportSummary> {
  const activeKkm = getActiveKkm(undefined, options.tahunAjaran, options.semester);
  const periodCfg = getSemesterPeriodConfig(options.tahunAjaran, options.semester);
  const isPast = isPastAcademicPeriod(options.tahunAjaran, options.semester);

  const santriById = new Map<string, Santri>();
  allSantri.forEach(s => santriById.set(s.id, s));

  // Ambil raport eksisting untuk (tahun_ajaran, semester) agar mode Merge tidak menimpa mapel lain
  const existingMap = new Map<string, RaportSemesterRecord>();
  const localRecords = getLocalRaportRecords();
  Object.values(localRecords).forEach(r => {
    if (r.tahun_ajaran === options.tahunAjaran && r.semester === options.semester) {
      existingMap.set(r.santri_id, r);
    }
  });

  try {
    const { data: remoteRows } = await supabase
      .from('raport_semester')
      .select('*')
      .eq('tahun_ajaran', options.tahunAjaran)
      .eq('semester', options.semester);
    (remoteRows || []).forEach((r: any) => {
      if (r?.santri_id) {
        existingMap.set(r.santri_id, r as RaportSemesterRecord);
      }
    });
  } catch {
    // lanjutkan dengan local cache
  }

  // Kumpulkan semua baris terpilih dari sheet terpilih
  const workItems: Array<{
    sheet: ParsedExcelSheetResult;
    row: ParsedExcelStudentRow;
    allowedSubjects: ParsedExcelSubjectColumn[];
    totalInClass: number;
  }> = [];

  for (const sheet of sheets) {
    if (!sheet.selected) continue;
    const explicitKeys = options.selectedSubjectKeysBySheet?.[sheet.sheetName];
    const allowedSubjects = sheet.subjects.filter(subj => {
      if (explicitKeys) return explicitKeys.includes(subj.key);
      if (options.skipAllZeroSubjects && subj.isAllZero) return false;
      return true;
    });

    // Hitung jumlah santri per kelas target di sheet ini untuk total_santri_kelas
    const countByKelas = new Map<string, number>();
    sheet.students.forEach(st => {
      if (st.selected) {
        countByKelas.set(st.targetKelas, (countByKelas.get(st.targetKelas) || 0) + 1);
      }
    });

    sheet.students.forEach(row => {
      if (!row.selected) return;
      workItems.push({
        sheet,
        row,
        allowedSubjects,
        totalInClass: countByKelas.get(row.targetKelas) || sheet.students.length
      });
    });
  }

  const summary: BulkRaportImportSummary = {
    totalProcessed: workItems.length,
    successCount: 0,
    skippedUnmatchedCount: 0,
    skippedNoScoreCount: 0,
    errorCount: 0,
    savedClasses: [],
    errors: []
  };
  const savedClassSet = new Set<string>();

  for (let i = 0; i < workItems.length; i++) {
    const { sheet, row, allowedSubjects, totalInClass } = workItems[i];
    onProgress?.(i + 1, workItems.length, `${row.formattedName} (${row.targetKelas})`);

    if (!row.matchedSantriId) {
      summary.skippedUnmatchedCount++;
      continue;
    }

    const santri = santriById.get(row.matchedSantriId);
    if (!santri) {
      summary.skippedUnmatchedCount++;
      continue;
    }

    // Susun item nilai dari Excel untuk baris ini
    const importedItems: NilaiMapelItem[] = [];
    for (const subj of allowedSubjects) {
      const val = row.scores[subj.key];
      if (val === null || val === undefined) continue;
      if (options.skipZeroScoresOnPartial && val === 0 && sheet.detectedFormat === 'grouped_2row') {
        continue;
      }
      const cleanScore = roundScore(val);
      const pred = getPredikatRaport(cleanScore, activeKkm);
      importedItems.push({
        mapel_id: `mapel_excel_${normalizeSubjectKey(subj.nama_id).replace(/[^a-z0-9]/g, '_')}`,
        nama_id: subj.nama_id,
        nama_ar: getArabicSubjectName(subj.nama_id, subj.nama_ar),
        nilai_angka: cleanScore,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(cleanScore)
      });
    }

    if (importedItems.length === 0) {
      summary.skippedNoScoreCount++;
      continue;
    }

    const existing = existingMap.get(santri.id);
    let finalItems: NilaiMapelItem[];

    if (options.mode === 'merge' && existing && Array.isArray(existing.nilai_items) && existing.nilai_items.length > 0) {
      // Gabungkan: update mapel yang namanya sama, tambahkan mapel baru, pertahankan mapel lain yang sudah ada
      const merged = existing.nilai_items.map(it => ({ ...it }));
      for (const imp of importedItems) {
        const impKey = normalizeSubjectKey(imp.nama_id);
        const idx = merged.findIndex(m => normalizeSubjectKey(m.nama_id) === impKey);
        if (idx >= 0) {
          merged[idx] = {
            ...merged[idx],
            nama_ar: imp.nama_ar || merged[idx].nama_ar,
            nilai_angka: imp.nilai_angka,
            predikat_ar: imp.predikat_ar,
            predikat_id: imp.predikat_id,
            nilai_huruf_ar: imp.nilai_huruf_ar
          };
        } else {
          merged.push(imp);
        }
      }
      finalItems = merged;
    } else {
      finalItems = importedItems;
    }

    const totalNilai = Math.round(finalItems.reduce((acc, it) => acc + it.nilai_angka, 0) * 10) / 10;
    const rataRata = finalItems.length > 0 ? roundRataRata(totalNilai / finalItems.length) : 0;

    const formattedSantriName = formatSantriName(santri.nama_lengkap);
    const arabInfo = getSantriArabicName(santri.id, formattedSantriName);
    const resolvedNamaArab = existing?.nama_arab || (santri as any).nama_arab || arabInfo.nama_arab;

    const hasAttendanceData = row.sakit !== null || row.izin !== null || row.alpha !== null;
    const kbmSummary =
      options.importAttendance && hasAttendanceData
        ? buildUpdatedKbmSummary(existing?.kbm_summary, row.sakit, row.izin, row.alpha)
        : existing?.kbm_summary || buildUpdatedKbmSummary(undefined, 0, 0, 0);

    const applyManualRank = Boolean(options.useExcelRankingAsManual && row.excelRanking && row.excelRanking > 0);
    const finalPeringkat = applyManualRank
      ? row.excelRanking!
      : (existing?.manual_peringkat && existing.peringkat > 0 ? existing.peringkat : 0);
    const finalManualPeringkat = applyManualRank ? true : Boolean(existing?.manual_peringkat);

    const recordId =
      existing?.id || `raport_${santri.id}_${options.tahunAjaran.replace('/', '_')}_${options.semester}`;

    const record: RaportSemesterRecord = {
      id: recordId,
      santri_id: santri.id,
      tahun_ajaran: options.tahunAjaran,
      semester: options.semester,
      semester_ar: buildSemesterAr(options.semester),
      kelas: row.targetKelas || santri.kelas || 'Kelas 7 PUTRA',
      nama_lengkap: formattedSantriName,
      nama_arab: resolvedNamaArab,
      nama_arab_verified: Boolean(existing?.nama_arab_verified || arabInfo.verified),
      nis: santri.nis ?? existing?.nis ?? null,
      nisn: santri.nisn ?? existing?.nisn ?? null,
      asrama: santri.asrama ?? existing?.asrama ?? null,
      kode_unik: santri.kode_unik ?? existing?.kode_unik ?? null,
      nilai_items: finalItems,
      total_nilai: totalNilai,
      rata_rata: rataRata,
      peringkat: finalPeringkat,
      manual_peringkat: finalManualPeringkat,
      total_santri_kelas: Math.max(totalInClass, existing?.total_santri_kelas || 0),
      kbm_summary: kbmSummary,
      pondok_summary: existing?.pondok_summary || {
        total_pelanggaran: 0,
        selesai_tazir: 0,
        belum_tazir: 0,
        predikat_disiplin_ar: 'ممتاز',
        predikat_disiplin_id: 'Sangat Baik',
        catatan_takziran: ''
      },
      ai_review: {
        ...(existing?.ai_review || {
          analisa_akademik: '',
          evaluasi_kedisiplinan: '',
          masukan_santri: '',
          saran_orangtua: '',
          catatan_wali_kelas: '',
          status_tinjauan: 'Draft' as const
        }),
        input_source: 'manual',
        is_historical: isPast,
        preserve_manual_summary: true,
        manual_peringkat: finalManualPeringkat
      },
      wali_kelas_nama: existing?.wali_kelas_nama || options.waliKelasDefault || 'Wali Kelas',
      wali_kelas_nip: existing?.wali_kelas_nip || '',
      kepala_madrasah_nama: existing?.kepala_madrasah_nama || MADRASAH_INFO.kepala_madrasah,
      tanggal_raport_masehi: existing?.tanggal_raport_masehi || periodCfg.tanggal_raport_masehi,
      tanggal_raport_hijri: existing?.tanggal_raport_hijri || periodCfg.tanggal_raport_hijri,
      keputusan_kenaikan: existing?.keputusan_kenaikan || null,
      status: options.raportStatus,
      catatan_wali_kelas: existing?.catatan_wali_kelas || '',
      input_source: 'manual',
      is_historical: isPast,
      preserve_manual_summary: true,
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      await updateRaportRecord(record);
      existingMap.set(santri.id, record);
      savedClassSet.add(record.kelas);
      summary.successCount++;
    } catch (err: any) {
      summary.errorCount++;
      summary.errors.push(`${formattedSantriName}: ${err?.message || err}`);
    }
  }

  summary.savedClasses = Array.from(savedClassSet);
  return summary;
}
