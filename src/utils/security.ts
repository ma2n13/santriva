/**
 * Utilitas keamanan & sanitasi terpusat untuk Santriva:
 * - Escape HTML (mencegah XSS pada dokumen print / template string)
 * - Sanitasi sel Excel/CSV (mencegah Formula Injection)
 * - Escaping nilai filter PostgREST `.or(...)` (mencegah filter injection & error 400 pada koma/kurung)
 * - Pemformatan pesan error ramah pengguna
 */

/**
 * Meng-escape karakter khusus HTML agar aman disisipkan ke dalam markup string (seperti jendela print).
 */
export function escapeHtml(value: unknown): string {
  const str = value == null ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Menetralkan potensi CSV/Excel Formula Injection (`=`, `+`, `-`, `@`, tab, CR).
 * Nilai numerik murni tetap dikembalikan apa adanya agar fungsi SUM/AVERAGE tetap bekerja.
 */
export function sanitizeSpreadsheetCell<T>(value: T): T | string {
  if (typeof value !== 'string') return value;
  const trimmedStart = value.replace(/^\s+/, '');
  if (/^[=+\-@\t\r]/.test(value) || /^[=+\-@]/.test(trimmedStart)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Membungkus nilai string agar aman dipakai di dalam klausa `.or(...)` PostgREST
 * meskipun mengandung koma, tanda kurung, titik, atau spasi (mis. gelar "S.S., S.Pd").
 */
export function quotePostgrestValue(value: unknown): string {
  const str = String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return `"${str}"`;
}

/**
 * Menerjemahkan error teknis Supabase/PostgREST/jaringan ke pesan bahasa Indonesia yang mudah dipahami.
 */
export function formatFriendlyError(err: unknown, fallback = 'Terjadi kendala saat memproses permintaan. Silakan coba lagi.'): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
        ? (err as { message: string }).message
        : '';

  const lower = raw.toLowerCase();
  if (!raw) return fallback;

  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
    return 'Koneksi ke server terputus. Periksa jaringan internet Anda lalu coba lagi.';
  }
  if (lower.includes('jwt expired') || lower.includes('invalid jwt') || lower.includes('not authenticated')) {
    return 'Sesi login Anda telah berakhir. Silakan muat ulang halaman dan masuk kembali.';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied') || lower.includes('42501') || lower.includes('forbidden')) {
    return 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.';
  }
  if (lower.includes('duplicate key') || lower.includes('23505')) {
    return 'Data yang sama sudah tercatat di sistem. Periksa kembali isian Anda.';
  }
  if (lower.includes('foreign key') || lower.includes('23503')) {
    return 'Data ini masih terhubung dengan catatan lain sehingga tidak dapat diproses langsung.';
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return 'Permintaan ke server memakan waktu terlalu lama. Silakan coba beberapa saat lagi.';
  }
  // Jika pesan sudah ramah (berbahasa Indonesia tanpa stack/kode teknis), tampilkan langsung
  if (/^[A-Za-z0-9\s.,!?'"()\-:/]{4,180}$/.test(raw) && !/(postgres|postgrest|pgrst|sqlstate|syntax error|unexpected token)/i.test(raw)) {
    return raw;
  }

  return fallback;
}
