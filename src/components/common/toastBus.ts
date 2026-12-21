export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const listeners = new Set<(t: ToastItem) => void>();
let counter = 0;

/** Tebak jenis pesan dari isi teksnya agar warna & ikon toast sesuai konteks. */
function detectKind(message: string): ToastKind {
  const m = message.toLowerCase();
  if (/(gagal|error|salah|tidak (dapat|bisa|valid|ditemukan)|ditolak|kesalahan|invalid)/.test(m)) return 'error';
  if (/(peringatan|perhatian|harap|mohon|pilih |wajib|belum |isi |lengkapi)/.test(m)) return 'warning';
  if (/(berhasil|sukses|tersimpan|terkirim|selesai|disalin|✅|✓)/.test(m)) return 'success';
  return 'info';
}

export function showToast(message: unknown, kind?: ToastKind) {
  const text = String(message ?? '').trim();
  if (!text) return;
  const item: ToastItem = { id: ++counter, kind: kind ?? detectKind(text), message: text };
  listeners.forEach(l => l(item));
}

export function subscribeToast(listener: (t: ToastItem) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Ganti window.alert agar tampil sebagai notifikasi modern (tidak memblokir layar). */
export function installToastAlert() {
  if (typeof window === 'undefined') return;
  window.alert = (msg?: unknown) => showToast(msg);
}
