// src/utils/dateFormat.ts
// Utilitas standar penanggalan format Indonesia (DD/MM/YYYY & DD MMMM YYYY)

const MONTHS_LONG_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

const WEEKDAYS_LONG_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
];

const WEEKDAYS_SHORT_ID = [
  'Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

interface ParsedDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hours?: number;
  minutes?: number;
  hasTime: boolean;
}

/**
 * Mengurai berbagai format string/Date menjadi komponen tanggal lokal yang aman dari pergeseran timezone.
 */
function parseDateParts(input?: string | Date | null): ParsedDateParts | null {
  if (input === null || input === undefined) return null;

  if (input instanceof Date) {
    if (isNaN(input.getTime())) return null;
    return {
      year: input.getFullYear(),
      month: input.getMonth() + 1,
      day: input.getDate(),
      hours: input.getHours(),
      minutes: input.getMinutes(),
      hasTime: true
    };
  }

  const raw = String(input).trim();
  if (!raw || raw === '-') return null;

  // Format ISO date-only: YYYY-MM-DD
  const isoDateOnly = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]);
    const day = Number(isoDateOnly[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day, hasTime: false };
    }
  }

  // Format DD/MM/YYYY (dengan opsional waktu HH:mm)
  const idDateMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (idDateMatch) {
    const day = Number(idDateMatch[1]);
    const month = Number(idDateMatch[2]);
    const year = Number(idDateMatch[3]);
    const hasTime = idDateMatch[4] !== undefined && idDateMatch[5] !== undefined;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        year,
        month,
        day,
        hours: hasTime ? Number(idDateMatch[4]) : undefined,
        minutes: hasTime ? Number(idDateMatch[5]) : undefined,
        hasTime
      };
    }
  }

  // Format ISO timestamp atau format tanggal standar lainnya
  const d = new Date(raw);
  if (!isNaN(d.getTime())) {
    const hasTime = raw.includes('T') || /\d{1,2}:\d{2}/.test(raw);
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hours: hasTime ? d.getHours() : undefined,
      minutes: hasTime ? d.getMinutes() : undefined,
      hasTime
    };
  }

  return null;
}

/**
 * Format pendek Indonesia: DD/MM/YYYY (contoh: 05/03/2026)
 */
export function formatDateShortID(input?: string | Date | null, fallback = '-'): string {
  const parts = parseDateParts(input);
  if (!parts) return fallback;
  return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
}

/**
 * Format pendek dengan waktu Indonesia: DD/MM/YYYY HH:mm (contoh: 05/03/2026 14:30)
 */
export function formatDateTimeShortID(input?: string | Date | null, fallback = '-'): string {
  const parts = parseDateParts(input);
  if (!parts) return fallback;
  const datePart = `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
  if (parts.hasTime && parts.hours !== undefined && parts.minutes !== undefined) {
    return `${datePart} ${pad2(parts.hours)}:${pad2(parts.minutes)}`;
  }
  return datePart;
}

/**
 * Format panjang Indonesia: DD MMMM YYYY (contoh: 05 Maret 2026)
 * Dengan opsi weekday: "Kamis, 05 Maret 2026"
 */
export function formatDateLongID(
  input?: string | Date | null,
  options?: { withWeekday?: boolean; fallback?: string }
): string {
  const fallback = options?.fallback ?? '-';
  const parts = parseDateParts(input);
  if (!parts) return fallback;

  const monthName = MONTHS_LONG_ID[parts.month - 1];
  const base = `${pad2(parts.day)} ${monthName} ${parts.year}`;
  if (options?.withWeekday) {
    const weekday = WEEKDAYS_LONG_ID[new Date(parts.year, parts.month - 1, parts.day).getDay()];
    return `${weekday}, ${base}`;
  }
  return base;
}

/**
 * Format menengah Indonesia: DD MMM YYYY (contoh: 05 Mar 2026)
 * Dengan opsi weekday: "Kam, 05 Mar 2026"
 */
export function formatDateMediumID(
  input?: string | Date | null,
  options?: { withWeekday?: boolean; fallback?: string }
): string {
  const fallback = options?.fallback ?? '-';
  const parts = parseDateParts(input);
  if (!parts) return fallback;

  const monthName = MONTHS_SHORT_ID[parts.month - 1];
  const base = `${pad2(parts.day)} ${monthName} ${parts.year}`;
  if (options?.withWeekday) {
    const weekday = WEEKDAYS_SHORT_ID[new Date(parts.year, parts.month - 1, parts.day).getDay()];
    return `${weekday}, ${base}`;
  }
  return base;
}

/**
 * Mengubah input tanggal DD/MM/YYYY atau YYYY-MM-DD ke ISO YYYY-MM-DD.
 * Mengembalikan null jika format tidak dikenali.
 */
export function normalizeToIsoDate(input?: string | null): string | null {
  if (!input) return null;
  const raw = String(input).trim();
  const parts = parseDateParts(raw);
  if (!parts) return null;
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

/**
 * Wrapper kompatibilitas untuk tampilan tabel/detail:
 * - Jika ada timestamp (T / jam), tampilkan DD/MM/YYYY HH:mm
 * - Jika hanya tanggal, tampilkan DD/MM/YYYY
 * - Jika teks bukan tanggal (mis. hanya tahun "2024"), kembalikan apa adanya.
 */
export function formatDateDisplayID(val?: string | null, fallback = '-'): string {
  if (!val) return fallback;
  const trimmed = String(val).trim();
  if (!trimmed || trimmed === '-') return fallback;
  // Pertahankan nilai tahun saja (4 digit) agar kolom tahun_masuk/tahun_keluar tidak rusak
  if (/^\d{4}$/.test(trimmed)) return trimmed;
  const parts = parseDateParts(trimmed);
  if (!parts) return trimmed;
  if (parts.hasTime && parts.hours !== undefined && parts.minutes !== undefined) {
    return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year} ${pad2(parts.hours)}:${pad2(parts.minutes)}`;
  }
  return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
}
