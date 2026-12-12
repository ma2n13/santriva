// src/utils/perizinanDateHelpers.ts
import { parseISO, format, isValid, startOfDay, differenceInDays } from 'date-fns';
import { id } from 'date-fns/locale';

export const formatDateFull = (dateStr?: string | null): string => {
  if (!dateStr) return '-';
  try {
    const date = parseISO(dateStr);
    return isValid(date) ? format(date, 'EEEE, d MMMM yyyy', { locale: id }) : '-';
  } catch {
    return dateStr;
  }
};

export const formatDateShort = (dateStr?: string | null): string => {
  if (!dateStr) return '-';
  try {
    const date = parseISO(dateStr);
    return isValid(date) ? format(date, 'EEE, d MMM yyyy', { locale: id }) : '-';
  } catch {
    return dateStr;
  }
};

export interface ReturnStatusInfo {
  type: 'unknown' | 'ontime' | 'late-returned' | 'ongoing-ok' | 'ongoing-late';
  text: string;
  days?: number;
}

export const getReturnStatusInfo = (planDateStr?: string | null, actualDateStr?: string | null): ReturnStatusInfo => {
  if (!planDateStr) return { type: 'unknown', text: '?' };
  try {
    const plan = startOfDay(parseISO(planDateStr));
    const today = startOfDay(new Date());

    if (actualDateStr) {
      const actual = startOfDay(parseISO(actualDateStr));
      const diff = differenceInDays(actual, plan);
      if (diff > 0) return { type: 'late-returned', text: `Telat ${diff} hari`, days: diff };
      return { type: 'ontime', text: 'Tepat Waktu' };
    }

    if (today <= plan) return { type: 'ongoing-ok', text: 'Belum Kembali' };
    const diff = differenceInDays(today, plan);
    return { type: 'ongoing-late', text: `Telat ${diff} Hari`, days: diff };
  } catch {
    return { type: 'unknown', text: '?' };
  }
};
