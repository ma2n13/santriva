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
 * Menggabungkan dua payload catatan santri (saat merge duplikat) tanpa merusak struktur JSON v2.
 */
export function mergeDualCatatanPayloads(rawList: Array<string | null | undefined>): string {
  const internalParts: string[] = [];
  const publicParts: string[] = [];

  rawList.forEach((raw) => {
    const parsed = parseDualCatatanPayload(raw);
    if (isHtmlNonEmpty(parsed.internal)) {
      const cleanInt = sanitizeHtml(parsed.internal).trim();
      if (cleanInt && !internalParts.includes(cleanInt)) internalParts.push(cleanInt);
    }
    if (isHtmlNonEmpty(parsed.public)) {
      const cleanPub = sanitizeHtml(parsed.public).trim();
      if (cleanPub && !publicParts.includes(cleanPub)) publicParts.push(cleanPub);
    }
  });

  return serializeDualCatatanPayload(
    internalParts.join('<br/><hr/>'),
    publicParts.join('<br/>')
  );
}

const ALLOWED_HTML_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 'br', 'p', 'div', 'span', 'ul', 'ol', 'li', 'hr', 'font'
]);

const SAFE_CSS_COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|[a-z]{3,20})$/i;

function sanitizeDomNode(node: Node, outDoc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return outDoc.createTextNode(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // Buang elemen berbahaya beserta seluruh isinya
  if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form', 'input', 'button', 'textarea', 'select', 'link', 'meta', 'base', 'template', 'noscript'].includes(tag)) {
    return null;
  }

  // Tag tidak di-allowlist: pertahankan hanya children teks/format yang aman
  if (!ALLOWED_HTML_TAGS.has(tag)) {
    const frag = outDoc.createDocumentFragment();
    Array.from(el.childNodes).forEach((child) => {
      const cleanChild = sanitizeDomNode(child, outDoc);
      if (cleanChild) frag.appendChild(cleanChild);
    });
    return frag;
  }

  const cleanEl = outDoc.createElement(tag === 'font' ? 'span' : tag);

  // Hanya izinkan warna teks tervalidasi dari style atau atribut color lama (execCommand foreColor)
  const rawColor = el.style?.color?.trim() || (tag === 'font' ? el.getAttribute('color')?.trim() : '') || '';
  if (rawColor && SAFE_CSS_COLOR_RE.test(rawColor)) {
    cleanEl.style.color = rawColor;
  }

  Array.from(el.childNodes).forEach((child) => {
    const cleanChild = sanitizeDomNode(child, outDoc);
    if (cleanChild) cleanEl.appendChild(cleanChild);
  });

  return cleanEl;
}

/**
 * Sanitizer HTML berbasis DOMParser dengan allowlist tag & properti ketat untuk mencegah XSS.
 * Tidak dapat di-bypass oleh teknik slash-attribute (<img/onerror=...>), entitas HTML, atau tag bersarang.
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return '';

  if (typeof window !== 'undefined' && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const parsedDoc = parser.parseFromString(html, 'text/html');
      const outDoc = document.implementation.createHTMLDocument('');
      const container = outDoc.createElement('div');

      Array.from(parsedDoc.body.childNodes).forEach((child) => {
        const cleanChild = sanitizeDomNode(child, outDoc);
        if (cleanChild) container.appendChild(cleanChild);
      });

      return container.innerHTML;
    } catch {
      // Fallback text-only jika DOMParser gagal
    }
  }

  // Fallback non-DOM: escape seluruh HTML agar tetap 100% aman
  return html
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
