import React, { forwardRef } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { Check, X, Trash2, Send, Download, Plus, Edit3, RefreshCw, CircleDot, Loader2 } from 'lucide-react';

function resolveFallbackIcon(label: string, iconClass: string): React.ReactNode {
  const l = (label || '').toLowerCase();
  if (/(menyimpan|memproses|memuat|mengirim|loading|sinkronisasi\.\.\.)/.test(l)) return <Loader2 className={`${iconClass} animate-spin`} />;
  if (/(batal|tutup|close|cancel|reset|kosongkan|bersih)/.test(l)) return <X className={iconClass} />;
  if (/(hapus|delete|buang)/.test(l)) return <Trash2 className={iconClass} />;
  if (/(simpan|save|setuju|konfirmasi|ok|terapkan|lanjut)/.test(l)) return <Check className={iconClass} />;
  if (/(kirim|send|submit)/.test(l)) return <Send className={iconClass} />;
  if (/(unduh|download|export|ekspor)/.test(l)) return <Download className={iconClass} />;
  if (/(tambah|buat|add|baru)/.test(l)) return <Plus className={iconClass} />;
  if (/(edit|ubah)/.test(l)) return <Edit3 className={iconClass} />;
  if (/(muat|refresh|sinkron|ulang)/.test(l)) return <RefreshCw className={iconClass} />;
  return <CircleDot className={iconClass} />;
}

export type ButtonVariant = 
  | 'emerald' 
  | 'amber' 
  | 'sky' 
  | 'rose' 
  | 'gray' 
  | 'dark' 
  | 'ghost' 
  | 'gradient-amber' 
  | 'gradient-emerald'
  | 'whatsapp';

export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonLabelMode = 'reveal' | 'icon-only' | 'solid' | 'tooltip';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  emerald: 'bg-gradient-to-b from-emerald-700 to-emerald-800 hover:from-emerald-800 hover:to-emerald-900 text-white shadow-sm shadow-emerald-900/20',
  amber: 'bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-amber-950 shadow-sm shadow-amber-600/20',
  sky: 'bg-gradient-to-b from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 text-white shadow-sm shadow-sky-700/20',
  rose: 'bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white shadow-sm shadow-rose-700/20',
  gray: 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 hover:border-slate-300 shadow-xs',
  dark: 'bg-gradient-to-b from-slate-800 to-slate-900 hover:from-slate-900 hover:to-black text-white shadow-sm shadow-slate-900/20',
  ghost: 'text-slate-500 hover:text-slate-900 hover:bg-slate-100',
  'gradient-emerald': 'bg-gradient-to-r from-emerald-100 to-teal-100 hover:from-emerald-200 hover:to-teal-200 text-emerald-900 border border-emerald-300 shadow-xs',
  'gradient-amber': 'bg-gradient-to-r from-amber-100 to-amber-200 hover:from-amber-200 hover:to-amber-300 text-amber-950 border border-amber-300 shadow-xs',
  whatsapp: 'bg-[#128C7E] hover:bg-[#0e7468] active:bg-[#0b5e54] text-white shadow-xs border border-emerald-700/30'
};

const SIZE_CLASSES: Record<ButtonSize, { btn: string; icon: string }> = {
  sm: { btn: 'p-2 sm:p-1.5 min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] rounded-xl sm:rounded-lg text-xs', icon: 'w-4 h-4 sm:w-3.5 sm:h-3.5' },
  md: { btn: 'p-2.5 sm:p-2 min-h-[42px] min-w-[42px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl text-xs sm:text-sm', icon: 'w-4 h-4' },
  lg: { btn: 'p-2.5 min-h-[44px] min-w-[44px] rounded-2xl text-sm font-bold', icon: 'w-5 h-5' }
};

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: React.ReactNode;
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  badge?: number | string | null;
  badgeColor?: string;
  labelMode?: ButtonLabelMode;
  iconOnly?: boolean;
  solid?: boolean;
  tooltip?: boolean;
}

/**
 * Komponen Standar Tombol Aplikasi Santriva:
 * - 'icon-only' (STANDAR BAKU UTAMA): Hanya icon saja secara permanen (tanpa pernah melebar/muncul teks saat hover).
 * - 'tooltip': HANYA icon saja, teks muncul mengambang (floating tooltip) tanpa menggeser layout tombol.
 * - 'solid': Menampilkan icon + teks secara permanen (hanya jika diminta secara khusus).
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(({
  icon,
  label,
  variant = 'emerald',
  size = 'md',
  badge,
  badgeColor = 'bg-red-500',
  labelMode: _labelMode = 'icon-only',
  iconOnly: _iconOnly = true,
  solid: _solid = false,
  tooltip: _tooltip = false,
  className = '',
  disabled,
  type = 'button',
  ...rest
}, ref) => {
  void _labelMode; void _iconOnly; void _solid; void _tooltip;
  const currentSize = SIZE_CLASSES[size];
  const variantClass = VARIANT_CLASSES[variant];
  const resolvedIcon = icon ?? resolveFallbackIcon(label, currentSize.icon);

  return (
    <button
      ref={ref}
      type={type}
      title={label}
      aria-label={label}
      disabled={disabled}
      className={`group relative inline-flex items-center justify-center font-bold select-none cursor-pointer whitespace-nowrap transition-all duration-200 ease-out shrink-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none hover:shadow-md hover:-translate-y-px active:translate-y-0 active:scale-95 focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-2 ${currentSize.btn} ${variantClass} ${className}`}
      {...rest}
    >
      {resolvedIcon && (
        <span className="shrink-0 flex items-center justify-center pointer-events-none">
          {resolvedIcon}
        </span>
      )}

      {badge !== undefined && badge !== null && (
        <span className={`absolute -top-1 -right-1 ${badgeColor} text-white text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-xs ring-2 ring-white animate-pulse pointer-events-none`}>
          {badge}
        </span>
      )}
    </button>
  );
});

IconButton.displayName = 'IconButton';

export interface IconButtonLinkProps extends Omit<LinkProps, 'children'> {
  icon?: React.ReactNode;
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  badge?: number | string | null;
  badgeColor?: string;
  labelMode?: ButtonLabelMode;
  iconOnly?: boolean;
  solid?: boolean;
  tooltip?: boolean;
  className?: string;
}

export const IconButtonLink = forwardRef<HTMLAnchorElement, IconButtonLinkProps>(({
  icon,
  label,
  variant = 'amber',
  size = 'md',
  badge,
  badgeColor = 'bg-red-500',
  labelMode: _labelMode = 'icon-only',
  iconOnly: _iconOnly = true,
  solid: _solid = false,
  tooltip: _tooltip = false,
  className = '',
  ...rest
}, ref) => {
  void _labelMode; void _iconOnly; void _solid; void _tooltip;
  const currentSize = SIZE_CLASSES[size];
  const variantClass = VARIANT_CLASSES[variant];
  const resolvedIcon = icon ?? resolveFallbackIcon(label, currentSize.icon);

  return (
    <Link
      ref={ref}
      title={label}
      aria-label={label}
      className={`group relative inline-flex items-center justify-center font-bold select-none cursor-pointer whitespace-nowrap transition-all duration-200 ease-out shrink-0 hover:shadow-md hover:-translate-y-px active:translate-y-0 active:scale-95 focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-2 ${currentSize.btn} ${variantClass} ${className}`}
      {...rest}
    >
      {resolvedIcon && (
        <span className="shrink-0 flex items-center justify-center pointer-events-none">
          {resolvedIcon}
        </span>
      )}

      {badge !== undefined && badge !== null && (
        <span className={`absolute -top-1 -right-1 ${badgeColor} text-white text-[10px] font-black px-1.5 py-0.2 rounded-full shadow-xs ring-2 ring-white animate-pulse pointer-events-none`}>
          {badge}
        </span>
      )}
    </Link>
  );
});

IconButtonLink.displayName = 'IconButtonLink';
export default IconButton;
