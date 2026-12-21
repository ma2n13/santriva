/**
 * Utilitas normalisasi password untuk kompatibilitas Supabase Auth.
 * Supabase Auth secara baku mensyaratkan minimal 6 karakter.
 * Agar preset password default 5 karakter (seperti "12345") tetap berfungsi mulus
 * tanpa mengubah konfigurasi internal GoTrue, password < 6 karakter dibungkus secara
 * deterministik dengan suffix internal saat login/registrasi/ubah password.
 */
const SHORT_PASSWORD_SUFFIX = '#dt26';

export function normalizeAuthPassword(rawPassword: string): string {
  const clean = String(rawPassword || '').trim();
  if (clean.length > 0 && clean.length < 6) {
    return `${clean}${SHORT_PASSWORD_SUFFIX}`;
  }
  return clean;
}
