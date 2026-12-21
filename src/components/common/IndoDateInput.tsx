import React, { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateShortID, formatDateTimeShortID } from '../../utils/dateFormat';

export interface IndoDateInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  showCalendarIcon?: boolean;
  wrapperClassName?: string;
}

/**
 * Input tanggal yang selalu menampilkan format Indonesia (DD/MM/YYYY)
 * terlepas dari pengaturan locale OS/browser, sementara value tetap ISO YYYY-MM-DD.
 */
export const IndoDateInput: React.FC<IndoDateInputProps> = ({
  value,
  placeholder = 'DD/MM/YYYY',
  className = '',
  wrapperClassName = '',
  showCalendarIcon = false,
  disabled,
  onClick,
  ...rest
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const strVal = typeof value === 'string' ? value : '';
  const displayText = strVal ? formatDateShortID(strVal, '') : '';

  const openPicker = () => {
    const el = inputRef.current;
    if (!el || disabled) return;
    try {
      if (typeof (el as HTMLInputElement & { showPicker?: () => void }).showPicker === 'function') {
        (el as HTMLInputElement & { showPicker: () => void }).showPicker();
      } else {
        el.focus();
      }
    } catch {
      el.focus();
    }
  };

  return (
    <div
      className={`relative flex items-center cursor-pointer ${wrapperClassName}`}
      onClick={openPicker}
    >
      {/* Tampilan visual yang selalu berformat DD/MM/YYYY */}
      <input
        type="text"
        readOnly
        tabIndex={-1}
        value={displayText}
        placeholder={placeholder}
        disabled={disabled}
        aria-hidden="true"
        className={`${className} ${showCalendarIcon ? 'pr-8' : ''} pointer-events-none select-none`}
      />
      {showCalendarIcon && (
        <Calendar className="w-4 h-4 text-slate-400 absolute right-2.5 pointer-events-none" />
      )}
      {/* Native date picker transparan agar kalender & keyboard tetap berfungsi */}
      <input
        ref={inputRef}
        type="date"
        value={strVal}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          try {
            const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
            if (typeof el.showPicker === 'function') el.showPicker();
          } catch {
            // abaikan jika browser tidak mengizinkan
          }
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        {...rest}
      />
    </div>
  );
};

export default IndoDateInput;

/**
 * Input tanggal + waktu yang selalu menampilkan format Indonesia (DD/MM/YYYY HH:mm)
 * sementara value tetap ISO datetime-local (YYYY-MM-DDTHH:mm).
 */
export const IndoDateTimeInput: React.FC<IndoDateInputProps> = ({
  value,
  placeholder = 'DD/MM/YYYY HH:mm',
  className = '',
  wrapperClassName = '',
  showCalendarIcon = false,
  disabled,
  onClick,
  ...rest
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const strVal = typeof value === 'string' ? value : '';
  const displayText = strVal ? formatDateTimeShortID(strVal, '') : '';

  const openPicker = () => {
    const el = inputRef.current;
    if (!el || disabled) return;
    try {
      if (typeof (el as HTMLInputElement & { showPicker?: () => void }).showPicker === 'function') {
        (el as HTMLInputElement & { showPicker: () => void }).showPicker();
      } else {
        el.focus();
      }
    } catch {
      el.focus();
    }
  };

  return (
    <div
      className={`relative flex items-center cursor-pointer ${wrapperClassName}`}
      onClick={openPicker}
    >
      <input
        type="text"
        readOnly
        tabIndex={-1}
        value={displayText}
        placeholder={placeholder}
        disabled={disabled}
        aria-hidden="true"
        className={`${className} ${showCalendarIcon ? 'pr-8' : ''} pointer-events-none select-none`}
      />
      {showCalendarIcon && (
        <Calendar className="w-4 h-4 text-slate-400 absolute right-2.5 pointer-events-none" />
      )}
      <input
        ref={inputRef}
        type="datetime-local"
        value={strVal}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          try {
            const el = e.currentTarget as HTMLInputElement & { showPicker?: () => void };
            if (typeof el.showPicker === 'function') el.showPicker();
          } catch {
            // abaikan jika browser tidak mengizinkan
          }
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
        {...rest}
      />
    </div>
  );
};
