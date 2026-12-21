import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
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

/** Ganti window.alert agar tampil sebagai notifikasi modern (tidak memblokir layar). */
export function installToastAlert() {
  if (typeof window === 'undefined') return;
  window.alert = (msg?: unknown) => showToast(msg);
}

const STYLE: Record<ToastKind, { box: string; icon: React.ReactNode; title: string }> = {
  success: {
    box: 'border-emerald-200 bg-emerald-50/95 text-emerald-950',
    icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" />,
    title: 'Berhasil',
  },
  error: {
    box: 'border-rose-200 bg-rose-50/95 text-rose-950',
    icon: <XCircle className="w-5 h-5 text-rose-600" />,
    title: 'Terjadi Masalah',
  },
  warning: {
    box: 'border-amber-200 bg-amber-50/95 text-amber-950',
    icon: <AlertTriangle className="w-5 h-5 text-amber-600" />,
    title: 'Perhatian',
  },
  info: {
    box: 'border-sky-200 bg-sky-50/95 text-sky-950',
    icon: <Info className="w-5 h-5 text-sky-600" />,
    title: 'Informasi',
  },
};

export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = (id: number) => {
    const tId = timersRef.current.get(id);
    if (tId !== undefined) {
      window.clearTimeout(tId);
      timersRef.current.delete(id);
    }
    setItems(prev => prev.filter(x => x.id !== id));
  };

  useEffect(() => {
    const timers = timersRef.current;
    const onToast = (t: ToastItem) => {
      setItems(prev => [...prev.slice(-3), t]);
      const ms = Math.min(9000, 3500 + t.message.length * 35);
      const timerId = window.setTimeout(() => {
        timers.delete(t.id);
        setItems(prev => prev.filter(x => x.id !== t.id));
      }, ms);
      timers.set(t.id, timerId);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="santriva-toast-host" role="region" aria-label="Notifikasi" aria-live="polite">
      {items.map(t => {
        const s = STYLE[t.kind];
        return (
          <div
            key={t.id}
            role={t.kind === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-pop backdrop-blur-md animate-in slide-in-from-right-8 fade-in duration-300 ${s.box}`}
          >
            <span className="mt-0.5 shrink-0">{s.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold uppercase tracking-wide opacity-70">{s.title}</p>
              <p className="mt-0.5 text-sm font-medium leading-snug whitespace-pre-line break-words">{t.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="shrink-0 rounded-lg p-2 sm:p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
              title="Tutup notifikasi"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
