/**
 * Utilitas untuk standardisasi nomor WhatsApp & telepon di Indonesia
 */
export function formatPhoneNumber(raw: string | null | undefined): string {
  if (!raw) return '';
  let cleaned = String(raw).replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.substring(1);
  } else if (cleaned.startsWith('8')) {
    cleaned = '62' + cleaned;
  }
  return cleaned;
}

/**
 * Standardisasi Link Mengirim WhatsApp Resmi
 * Menghasilkan format URL resmi yang dijamin terbuka di WhatsApp Web maupun aplikasi WhatsApp Mobile:
 * https://wa.me/628xxxxxxxxxx?text=...
 */
export function formatWhatsAppUrl(rawPhone: string | null | undefined, message?: string): string {
  const cleanPhone = formatPhoneNumber(rawPhone);
  if (!cleanPhone) return '';

  const base = `https://wa.me/${cleanPhone}`;
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim())}`;
  }
  return base;
}
