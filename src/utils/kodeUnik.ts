/**
 * Generator & validator standar kode unik Portal Santri Santriva:
 * - Panjang baku: 8 karakter alfanumerik huruf besar tanpa awalan "STR-"
 * - Alfabet bebas karakter rancu (tanpa 0/O dan 1/I/L): 32 karakter -> 32^8 = 1.099.511.627.776 kombinasi
 */
const KODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const KODE_UNIK_LENGTH = 8;

export function generateKodeUnik(length = KODE_UNIK_LENGTH): string {
  const chars: string[] = [];
  const alphabetLen = KODE_ALPHABET.length;

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      chars.push(KODE_ALPHABET[bytes[i] % alphabetLen]);
    }
    return chars.join('');
  }

  for (let i = 0; i < length; i++) {
    chars.push(KODE_ALPHABET[Math.floor(Math.random() * alphabetLen)]);
  }
  return chars.join('');
}

export function isStandardKodeUnik(kode: string | null | undefined): boolean {
  if (!kode) return false;
  return /^[A-Z0-9]{8}$/.test(kode.trim());
}
