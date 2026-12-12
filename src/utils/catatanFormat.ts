export type NoteVisibility = 'internal' | 'public';

export interface DualCatatanPayload {
  internal: string;
  public: string;
}

function isHtmlNonEmpty(html: string | null | undefined): boolean {
  if (!html) return false;
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim().length > 0;
}

/**
 * Parser ganda untuk mendukung 2 jenis catatan sekaligus per santri:
 * 1. internal: Catatan Khusus (Internal / Guru / Pengurus)
 * 2. public: Catatan Umum (Wali Santri / Publik)
 * Tetap kompatibel penuh dengan format lama ({ content, visibility } atau teks polos).
 */
export function parseDualCatatanPayload(raw: string | null | undefined): DualCatatanPayload {
  if (!raw) return { internal: '', public: '' };
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'object' && parsed !== null) {
        if ('internal' in parsed || 'public' in parsed) {
          return {
            internal: typeof parsed.internal === 'string' ? parsed.internal : '',
            public: typeof parsed.public === 'string' ? parsed.public : ''
          };
        }
        const legacyContent = parsed.content || parsed.html || '';
        if (parsed.visibility === 'public') {
          return { internal: '', public: legacyContent };
        }
        return { internal: legacyContent, public: '' };
      }
    } catch {
      // bukan JSON valid, perlakukan sebagai catatan internal lama
    }
  }
  return { internal: raw, public: '' };
}

/**
 * Serializer untuk menyimpan kedua catatan (internal + public) ke dalam satu string field catatan.
 */
export function serializeDualCatatanPayload(internal: string, publicNote: string): string {
  const hasInternal = isHtmlNonEmpty(internal);
  const hasPublic = isHtmlNonEmpty(publicNote);
  if (!hasInternal && !hasPublic) return '';
  return JSON.stringify({
    version: 2,
    internal: hasInternal ? internal : '',
    public: hasPublic ? publicNote : ''
  });
}

/**
 * Parser kompatibilitas lama (mengembalikan salah satu konten yang terisi)
 */
export function parseCatatanPayload(raw: string | null | undefined): { content: string; visibility: NoteVisibility } {
  const dual = parseDualCatatanPayload(raw);
  const hasInternal = isHtmlNonEmpty(dual.internal);
  const hasPublic = isHtmlNonEmpty(dual.public);

  if (hasPublic && !hasInternal) {
    return { content: dual.public, visibility: 'public' };
  }
  if (hasInternal && !hasPublic) {
    return { content: dual.internal, visibility: 'internal' };
  }
  if (hasInternal && hasPublic) {
    return { content: `${dual.internal}<br/>${dual.public}`, visibility: 'public' };
  }
  return { content: '', visibility: 'internal' };
}

/**
 * Serializer kompatibilitas lama
 */
export function serializeCatatanPayload(content: string, visibility: NoteVisibility): string {
  if (!isHtmlNonEmpty(content)) return '';
  if (visibility === 'public') {
    return serializeDualCatatanPayload('', content);
  }
  return serializeDualCatatanPayload(content, '');
}

/**
 * Sanitizer sederhana tanpa dependensi eksternal untuk mencegah XSS
 * Menghapus tag script, iframe, object, embed, style, event handler (on*), dan javascript: pseudo-protocol
 * sembari mempertahankan tag format HTML standar (b, i, u, p, br, ul, ol, li, span, dll.)
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return '';
  let clean = html;
  // Hapus tag script, style, iframe, object, embed beserta isinya
  clean = clean.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  clean = clean.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
  clean = clean.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');
  clean = clean.replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '');
  clean = clean.replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '');

  // Hapus atribut event handler berbahaya (onclick, onerror, onload, onmouseover, dll)
  clean = clean.replace(/\s+on[a-z]+(?:\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+))?/gi, '');

  // Hapus skema javascript:, vbscript:, data: dalam link/resource
  clean = clean.replace(/(href|src)\s*=\s*(['"]?)\s*(?:javascript|vbscript|data):[^\s'">]*\2/gi, '$1="#"');

  return clean;
}
