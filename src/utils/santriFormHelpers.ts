import { useState, useEffect } from 'react';
import type { Santri } from '../types';
import { formatDateDisplayID } from './dateFormat';
import { formatSingleTagLabel } from '../services/labelService';

// =========================================================================
// CUSTOM HOOK: Debounce (Menghilangkan Lag Saat Mengetik Pencarian)
// =========================================================================
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);
  return debouncedValue;
}

// =========================================================================
// HELPER FUNCTIONS & CONSTANTS
// =========================================================================
export const getCurrentDateTimeLocal = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

export const getSafeDatetimeLocal = (val: string | undefined | null) => {
  if (!val) return '';
  if (val.length === 10) return `${val}T00:00`;
  if (val.includes('T')) return val.substring(0, 16);
  return val;
};

export const formatDateDisplay = (val: string | null | undefined) => formatDateDisplayID(val, '-');

export const parseDateForSort = (dateStr: any) => {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (str.includes('/')) {
    const parts = str.split(/[ /:-]/);
    if (parts.length >= 3 && parts[0].length <= 2 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  return str;
};

export const initialFormState: Partial<Santri> & { catatan?: string } = {
  nama_lengkap: '', nis: '', nisn: '', nik: '',
  jenis_kelamin: 'Laki-laki', tempat_lahir: '', tanggal_lahir: '', no_hp_santri: '',
  kelas: '', asrama: '', status: 'Aktif',
  tanggal_masuk: getCurrentDateTimeLocal(),
  tahun_masuk: '',
  tahun_keluar: '', alamat_jalan: '', desa_kelurahan: '', kecamatan: '',
  kabupaten_kota: '', provinsi: '', kode_pos: '', nama_ayah: '',
  pekerjaan_ayah: '', nama_ibu: '', pekerjaan_ibu: '', nama_wali: '', no_hp_wali: '',
  catatan: '',
};

export const API_WILAYAH = 'https://www.emsifa.com/api-wilayah-indonesia/api';

export const CUSTOM_CLASS_ORDER = [
  'Kelas 7', 'Kelas 7 PUTRA', 'Kelas 7 PUTRI',
  'Kelas 8', 'Kelas 8 PUTRA', 'Kelas 8 PUTRI',
  'Kelas 9', 'Kelas 9 PUTRA', 'Kelas 9 PUTRI',
  'Kelas 10', 'Kelas 10 PUTRA', 'Kelas 10 PUTRI',
  'Kelas 11', 'Kelas 11 PUTRA', 'Kelas 11 PUTRI',
  'Kelas 12', 'Kelas 12 PUTRA', 'Kelas 12 PUTRI',
];

export function sortSystemTags(arr: string[]): string[] {
  return [...arr].sort((a, b) => {
    const indexA = CUSTOM_CLASS_ORDER.indexOf(a);
    const indexB = CUSTOM_CLASS_ORDER.indexOf(b);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b, 'id');
  });
}

export function parseTagString(tagStr?: string | null): string[] {
  if (!tagStr) return [];
  return tagStr.split(',').map(t => formatSingleTagLabel(t)).filter(Boolean);
}

// =========================================================================
// IMPORT / BULK EDIT TYPES & FIELD MAPS
// =========================================================================
export type ImportAction = 'skip' | 'replace' | 'keep_both';

export interface ImportConflict {
  id: number;
  importedData: Partial<Santri> & { catatan?: string };
  existingData: Santri & { catatan?: string };
  action: ImportAction;
}

export const DB_MAP_FIELDS = [
  { key: 'nama_lengkap', label: 'Nama Lengkap (Wajib)' }, { key: 'nis', label: 'NIS / No Induk' }, { key: 'nisn', label: 'NISN' }, { key: 'nik', label: 'NIK' },
  { key: 'jenis_kelamin', label: 'Jenis Kelamin (L/P)' }, { key: 'tempat_lahir', label: 'Tempat Lahir' }, { key: 'tanggal_lahir', label: 'Tanggal Lahir' },
  { key: 'kelas', label: 'Kelas' }, { key: 'asrama', label: 'Label' }, { key: 'status', label: 'Status (Aktif/Keluar/Pindah)' }, { key: 'alamat_jalan', label: 'Alamat' },
  { key: 'provinsi', label: 'Provinsi' }, { key: 'kabupaten_kota', label: 'Kabupaten/Kota' }, { key: 'kecamatan', label: 'Kecamatan' }, { key: 'desa_kelurahan', label: 'Desa/Kelurahan' },
  { key: 'nama_ayah', label: 'Nama Ayah' }, { key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' }, { key: 'nama_ibu', label: 'Nama Ibu' }, { key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' },
  { key: 'catatan', label: 'Catatan Khusus' }, { key: 'tanggal_masuk', label: 'Tgl/Waktu Pencatatan (Masuk)' }, { key: 'tahun_masuk', label: 'Tahun Masuk' }, { key: 'tahun_keluar', label: 'Tahun Keluar' },
];

export const BULK_EDIT_FIELDS = [
  { key: 'kelas', label: 'Kelas' }, { key: 'asrama', label: 'Label' }, { key: 'status', label: 'Status (Aktif/Alumni/Keluar/Pindah)' }, { key: 'tanggal_masuk', label: 'Waktu Pencatatan' },
  { key: 'tahun_masuk', label: 'Tahun Masuk' }, { key: 'tahun_keluar', label: 'Tahun Keluar' }, { key: 'jenis_kelamin', label: 'Jenis Kelamin' }, { key: 'provinsi', label: 'Provinsi' },
  { key: 'kabupaten_kota', label: 'Kabupaten / Kota' }, { key: 'kecamatan', label: 'Kecamatan' }, { key: 'desa_kelurahan', label: 'Desa / Kelurahan' }, { key: 'alamat_jalan', label: 'Alamat (Jalan/RT/RW)' },
  { key: 'kode_pos', label: 'Kode Pos' }, { key: 'tempat_lahir', label: 'Tempat Lahir' }, { key: 'tanggal_lahir', label: 'Tanggal Lahir' }, { key: 'nama_ayah', label: 'Nama Ayah' },
  { key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' }, { key: 'nama_ibu', label: 'Nama Ibu' }, { key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' }, { key: 'nama_wali', label: 'Nama Wali' },
  { key: 'no_hp_wali', label: 'No. HP Wali (WA)' }, { key: 'no_hp_santri', label: 'No. HP Santri' }, { key: 'catatan', label: 'Catatan Khusus' },
];
