import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';

export const STORAGE_KEYS = {
  DELETED_LABELS: 'santriva_deleted_labels',
  CUSTOM_LABELS: 'santriva_custom_labels'
};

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
  return !isLabelDeleted(label);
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
  } catch {}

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
  } catch {}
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
  const formatted = s.replace(/(?:^|[\s\-/()\[\]])(['`’]?[a-z])/gi, match => match.toUpperCase());
  return formatted.replace(/\(banat pusat\)/gi, '(Banat Pusat)');
}

/**
 * Parsing tag santri menjadi array tag aktif
 */
export function parseActiveTags(tagString?: string | null): string[] {
  if (!tagString) return [];
  return tagString
    .split(',')
    .map(t => formatSingleTagLabel(t))
    .filter(Boolean)
    .filter(isLabelActive);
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

  // 3. Ambil label dari Supabase santri
  try {
    const { data } = await supabase.from('santri').select('asrama, kelas');
    if (data) {
      data.forEach(s => {
        if (s.asrama) {
          parseActiveTags(s.asrama).forEach(t => set.add(t));
        }
        if (s.kelas && isLabelActive(`Kelas ${s.kelas}`)) {
          set.add(`Kelas ${s.kelas}`);
        }
      });
    }
  } catch (err) {
    console.warn('Gagal fetch santri labels supabase:', err);
  }

  // 4. Ambil label dari bayarSupabase santri (jika ada)
  try {
    const { data: bData } = await bayarSupabase.from('santri').select('tag');
    if (bData) {
      bData.forEach(s => {
        if (s.tag) {
          parseActiveTags(s.tag).forEach(t => set.add(t));
        }
      });
    }
  } catch {}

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
