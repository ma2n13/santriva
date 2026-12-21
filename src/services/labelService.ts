import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';

export const STORAGE_KEYS = {
  DELETED_LABELS: 'santriva_deleted_labels',
  CUSTOM_LABELS: 'santriva_custom_labels'
};

/**
 * Nilai placeholder/default lama yang BUKAN merupakan label/kelas nyata santri
 * (mis. fallback sinkronisasi 'Santri' atau penanda kosong 'Tanpa Label').
 */
export const NON_LABEL_PLACEHOLDERS = new Set([
  '',
  '-',
  'tanpa label',
  'santri',
  'none',
  'null'
]);

export function isPlaceholderLabel(label?: string | null): boolean {
  if (!label) return true;
  return NON_LABEL_PLACEHOLDERS.has(label.toLowerCase().trim());
}

export const CUSTOM_CLASS_ORDER = [
  "Kelas 7", "Kelas 7 PUTRA", "Kelas 7 PUTRI",
  "Kelas 8", "Kelas 8 PUTRA", "Kelas 8 PUTRI",
  "Kelas 9", "Kelas 9 PUTRA", "Kelas 9 PUTRI",
  "Kelas 10", "Kelas 10 PUTRA", "Kelas 10 PUTRI",
  "Kelas 11", "Kelas 11 PUTRA", "Kelas 11 PUTRI",
  "Kelas 12", "Kelas 12 PUTRA", "Kelas 12 PUTRI"
];

/**
 * Cek apakah sebuah label/tag telah dihapus di Manajemen Label & Kelas Santri
 */
export function isLabelDeleted(label?: string | null): boolean {
  if (!label) return false;
  const norm = label.toLowerCase().trim();
  const compact = norm.replace(/\s+/g, '');

  // Pembersihan otomatis label rusak / uji coba
  if (norm.includes('smp 06') && norm.includes('bhakti')) return true;

  try {
    const deleted: string[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.DELETED_LABELS) || '[]');
    return deleted.some(d => {
      const dNorm = d.toLowerCase().trim();
      return dNorm === norm || dNorm.replace(/\s+/g, '') === compact;
    });
  } catch {
    return false;
  }
}

export function isLabelActive(label?: string | null): boolean {
  if (!label) return false;
  if (isPlaceholderLabel(label)) return false;
  return !isLabelDeleted(label);
}

/**
 * Mengembalikan label dari daftar blacklist jika admin sengaja membuat ulang label tersebut
 */
export function unmarkLabelDeleted(label: string) {
  if (!label) return;
  try {
    const norm = label.toLowerCase().trim();
    const compact = norm.replace(/\s+/g, '');
    const current = getDeletedLabels();
    const filtered = current.filter(d => {
      const dNorm = d.toLowerCase().trim();
      return dNorm !== norm && dNorm.replace(/\s+/g, '') !== compact;
    });
    if (filtered.length !== current.length) {
      localStorage.setItem(STORAGE_KEYS.DELETED_LABELS, JSON.stringify(filtered));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Mengambil daftar label yang telah dihapus
 */
export function getDeletedLabels(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.DELETED_LABELS) || '[]');
  } catch {
    return [];
  }
}

/**
 * Menandai label sebagai terhapus dan menyebarkan event pembaruan
 */
export function markLabelDeleted(label: string) {
  if (!label) return;
  const current = getDeletedLabels();
  const norm = label.toLowerCase().trim();
  if (!current.some(d => d.toLowerCase().trim() === norm)) {
    const updated = [...current, label.trim()];
    localStorage.setItem(STORAGE_KEYS.DELETED_LABELS, JSON.stringify(updated));
  }

  // Hapus juga dari custom labels jika ada
  try {
    const custom: string[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOM_LABELS) || '[]');
    const filteredCustom = custom.filter(c => c.toLowerCase().trim() !== norm);
    localStorage.setItem(STORAGE_KEYS.CUSTOM_LABELS, JSON.stringify(filteredCustom));
  } catch {
    // ignore storage errors
  }

  dispatchLabelsUpdated();
}

/**
 * Mengambil custom labels dari local storage yang masih aktif
 */
export function getStoredCustomLabels(): string[] {
  try {
    const raw: string[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.CUSTOM_LABELS) || '[]');
    let migrated = false;
    const cleaned = raw.map(c => {
      const formatted = formatSingleTagLabel(c);
      if (formatted !== c) migrated = true;
      return formatted;
    }).filter(isLabelActive);

    const unique = Array.from(new Set(cleaned));
    if (migrated || unique.length !== raw.length) {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_LABELS, JSON.stringify(unique));
    }
    return unique;
  } catch {
    return [];
  }
}

/**
 * Menyimpan custom labels
 */
export function saveStoredCustomLabels(labels: string[]) {
  try {
    const cleaned = Array.from(
      new Set(labels.map(formatSingleTagLabel).filter(Boolean).filter(isLabelActive))
    );
    localStorage.setItem(STORAGE_KEYS.CUSTOM_LABELS, JSON.stringify(cleaned));
    dispatchLabelsUpdated();
  } catch {
    // ignore storage errors
  }
}

/**
 * Mengurutkan label sesuai hierarki baku Kelas 7-12 lalu alfabetis
 */
export function sortLabels(arr: string[]): string[] {
  return [...arr].sort((a, b) => {
    const indexA = CUSTOM_CLASS_ORDER.indexOf(a);
    const indexB = CUSTOM_CLASS_ORDER.indexOf(b);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b, 'id');
  });
}

/**
 * Membersihkan string tag santri dari tag yang telah dihapus
 */
export function cleanSantriTagString(tagString?: string | null): string {
  if (!tagString) return '';
  const parts = tagString.split(',').map(t => formatSingleTagLabel(t)).filter(Boolean);
  const activeParts = parts.filter(isLabelActive);
  return Array.from(new Set(activeParts)).join(', ');
}

/**
 * Formatting tag tunggal dengan kapitalisasi kata yang rapi & mempertahankan huruf kapital setelah simbol seperti ( / - [
 */
export function formatSingleTagLabel(rawTag: string): string {
  if (!rawTag) return '';
  const s = rawTag.trim();
  if (!s) return '';
  if (s.toLowerCase().startsWith('kelas')) {
    const rest = s.substring(5).trim();
    if (!rest) return 'Kelas';
    return 'Kelas ' + rest.toUpperCase();
  }
  const formatted = s.replace(/(?:^|[\s\-/()[\]])(['`’]?[a-z])/gi, match => match.toUpperCase());
  return formatted.replace(/\(banat pusat\)/gi, '(Banat Pusat)');
}

/**
 * Normalisasi nilai kolom `kelas` dari Buku Induk menjadi label aktif.
 * Hanya memberi awalan "Kelas " jika nilainya berupa angka tingkat kelas (7–12),
 * sehingga nilai seperti "Alumni 2026" tetap dipertahankan utuh.
 */
export function normalizeKelasLabel(rawKelas?: string | null): string {
  if (!rawKelas) return '';
  const s = String(rawKelas).trim();
  if (!s || isPlaceholderLabel(s)) return '';
  if (/^(7|8|9|10|11|12)(\s*[ab]|\s+putr[ai])?$/i.test(s)) {
    return formatSingleTagLabel(`Kelas ${s}`);
  }
  return formatSingleTagLabel(s);
}

/**
 * Menggabungkan beberapa sumber tag/label (mis. asrama, kelas, tag pembayaran)
 * menjadi daftar label aktif yang terdeduplikasi (case-insensitive).
 */
export function mergeActiveTags(...sources: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const src of sources) {
    for (const tag of parseActiveTags(src)) {
      const norm = tag.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        result.push(tag);
      }
    }
  }
  return result;
}

/**
 * Parsing tag santri menjadi array tag aktif (menghilangkan duplikat, tag terhapus, & placeholder non-label)
 */
export function parseActiveTags(tagString?: string | null): string[] {
  if (!tagString) return [];
  const active = tagString
    .split(',')
    .map(t => formatSingleTagLabel(t))
    .filter(Boolean)
    .filter(isLabelActive);
  return Array.from(new Set(active));
}

/**
 * Cek apakah santri memiliki minimal satu label/kelas aktif nyata
 */
export function hasActiveRealLabel(tagString?: string | null): boolean {
  return parseActiveTags(tagString).length > 0;
}

/**
 * Aturan visibilitas modul Pembayaran & Keuangan Santri:
 * Hanya tampilkan santri yang mempunyai label aktif, ATAU tidak punya label tapi masih punya tunggakan (> 0).
 */
export function isSantriEligibleForPembayaran(
  tagString?: string | null,
  unpaidAmount: number = 0
): boolean {
  return hasActiveRealLabel(tagString) || Number(unpaidAmount || 0) > 0;
}

/**
 * Mengambil seluruh label aktif di sistem (terpusat untuk semua modul: Buku Induk, KBM, Takziran, Perizinan, Pembayaran)
 */
export async function fetchAllActiveSystemLabels(): Promise<string[]> {
  const set = new Set<string>();

  // 1. Tambahkan urutan kelas default
  CUSTOM_CLASS_ORDER.forEach(k => {
    if (isLabelActive(k)) set.add(k);
  });

  // 2. Tambahkan custom labels
  getStoredCustomLabels().forEach(l => {
    if (isLabelActive(l)) set.add(l);
  });

  const pageSize = 1000;

  // 3. Ambil label dari Supabase santri (berpaginasi agar tidak terpotong batas 1.000 baris PostgREST)
  try {
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('santri')
        .select('asrama, kelas')
        .range(from, from + pageSize - 1);
      if (error || !data || data.length === 0) break;
      data.forEach(s => {
        if (s.asrama) {
          parseActiveTags(s.asrama).forEach(t => set.add(t));
        }
        if (s.kelas) {
          const formattedKelas = normalizeKelasLabel(s.kelas);
          if (formattedKelas && isLabelActive(formattedKelas)) {
            set.add(formattedKelas);
          }
        }
      });
      if (data.length < pageSize) break;
      from += pageSize;
    }
  } catch (err) {
    console.warn('Gagal fetch santri labels supabase:', err);
  }

  // 4. Ambil label dari bayarSupabase santri (berpaginasi)
  try {
    let from = 0;
    while (true) {
      const { data: bData, error } = await bayarSupabase
        .from('santri')
        .select('tag')
        .range(from, from + pageSize - 1);
      if (error || !bData || bData.length === 0) break;
      bData.forEach(s => {
        if (s.tag) {
          parseActiveTags(s.tag).forEach(t => set.add(t));
        }
      });
      if (bData.length < pageSize) break;
      from += pageSize;
    }
  } catch {
    // ignore optional bayarSupabase failure
  }

  const activeArray = Array.from(set).filter(isLabelActive);
  return sortLabels(activeArray);
}

/**
 * Event Dispatcher saat label diperbarui di Manajemen Label & Kelas Santri
 */
export function dispatchLabelsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('santriva_labels_updated'));
  }
}

/**
 * React Hook untuk menggunakan label aktif di modul manapun dengan auto-refresh
 */
export function useActiveLabels() {
  const [labels, setLabels] = useState<string[]>(() => {
    const set = new Set<string>();
    CUSTOM_CLASS_ORDER.forEach(k => {
      if (isLabelActive(k)) set.add(k);
    });
    getStoredCustomLabels().forEach(l => {
      if (isLabelActive(l)) set.add(l);
    });
    return sortLabels(Array.from(set));
  });

  const [loading, setLoading] = useState(false);

  const loadLabels = useCallback(async () => {
    setLoading(true);
    try {
      const all = await fetchAllActiveSystemLabels();
      setLabels(all);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLabels();

    const handleUpdate = () => {
      loadLabels();
    };

    window.addEventListener('santriva_labels_updated', handleUpdate);
    return () => {
      window.removeEventListener('santriva_labels_updated', handleUpdate);
    };
  }, [loadLabels]);

  return { labels, loading, reloadLabels: loadLabels };
}
