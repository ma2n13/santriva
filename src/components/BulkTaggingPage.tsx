import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import {
  Tags,
  Search,
  RefreshCw,
  X,
  Plus,
  Undo2,
  CheckSquare,
  Square,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ClipboardPaste,
  Eraser,
  ShieldAlert,
  Users,
  UserCheck,
  UserX,
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { showToast } from './common/toastBus';
import { formatSantriName, normalizeName } from '../utils/nameFormat';
import { parseTagToKelasAndAsrama } from '../services/santriSyncService';
import {
  CUSTOM_CLASS_ORDER,
  isLabelActive,
  getStoredCustomLabels,
  saveStoredCustomLabels,
  sortLabels,
  dispatchLabelsUpdated,
} from '../services/labelService';
import {
  formatSingleTag,
  parseRawTagList,
  normalizeKelasToTag,
  getSantriActiveTags,
  parseBulkInputLines,
  matchSingleQuery,
  type SantriRecord,
  type BayarSantriRecord,
  type BulkActionMode,
  type ResultFilter,
  type BulkMatchRow,
  type UndoEntry,
  type UndoBatch,
} from '../utils/bulkTaggingHelpers';
import { BulkTaggingSantriCard } from './tagging/BulkTaggingSantriCard';
import { BulkTaggingTagPanel } from './tagging/BulkTaggingTagPanel';

interface BulkTaggingPageProps {
  isSuperAdmin: boolean;
}

// =========================================================================
// KOMPONEN UTAMA HALAMAN TAGGING MASSAL SUPER ADMIN
// =========================================================================

export default function BulkTaggingPage({ isSuperAdmin }: BulkTaggingPageProps) {
  // Data master
  const [allSantri, setAllSantri] = useState<SantriRecord[]>([]);
  const [bayarSantri, setBayarSantri] = useState<BayarSantriRecord[]>([]);
  const [availableTags, setAvailableTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Mode tampilan: 'bulk' (pencarian massal multi-baris) | 'browse' (jelajah semua santri)
  const [viewMode, setViewMode] = useState<'bulk' | 'browse'>('bulk');

  // Pencarian massal
  const [bulkInput, setBulkInput] = useState('');
  const [matchRows, setMatchRows] = useState<BulkMatchRow[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [resultFilter, setResultFilter] = useState<ResultFilter>('all');

  // Mode jelajah semua santri
  const [browseSearch, setBrowseSearch] = useState('');
  const [browseTagFilter, setBrowseTagFilter] = useState('');

  // Seleksi santri untuk aksi massal
  const [selectedSantriIds, setSelectedSantriIds] = useState<string[]>([]);

  // Panel Tag Manajemen Label & aksi massal
  const [tagSearch, setTagSearch] = useState('');
  const [selectedBulkTags, setSelectedBulkTags] = useState<string[]>([]);
  const [bulkActionMode, setBulkActionMode] = useState<BulkActionMode>('add');
  const [autoReplaceGradeTag, setAutoReplaceGradeTag] = useState(true);
  const [newLabelInput, setNewLabelInput] = useState('');
  const [isApplyingBulk, setIsApplyingBulk] = useState(false);

  // Tagging Individual (inline panel di baris santri)
  const [editingSantriId, setEditingSantriId] = useState<string | null>(null);
  const [individualTagsDraft, setIndividualTagsDraft] = useState<string[]>([]);
  const [individualTagSearch, setIndividualTagSearch] = useState('');
  const [savingIndividualId, setSavingIndividualId] = useState<string | null>(null);

  // Resolver manual untuk baris yang tidak ditemukan atau ingin ganti kandidat
  const [resolvingLineIndex, setResolvingLineIndex] = useState<number | null>(null);
  const [manualPickQuery, setManualPickQuery] = useState('');

  // Riwayat Undo (1 langkah terakhir)
  const [lastUndoBatch, setLastUndoBatch] = useState<UndoBatch | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);

  // =========================================================================
  // 1. FETCH DATA SANTRI & SELURUH TAG DARI MANAJEMEN LABEL
  // =========================================================================
  const fetchAllData = useCallback(async () => {
    // Ambil seluruh santri Buku Induk dengan pagination 1000 baris agar tidak terpotong
    const mainList: SantriRecord[] = [];
    let page = 0;
    const limit = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('santri')
        .select('id, kode_unik, nama_lengkap, nis, nisn, jenis_kelamin, kelas, asrama, status, no_hp_wali, no_hp_santri')
        .order('nama_lengkap', { ascending: true })
        .range(page * limit, (page + 1) * limit - 1);

      if (error) throw error;
      if (data && data.length > 0) {
        mainList.push(
          ...(data as SantriRecord[]).map(row => ({
            ...row,
            nama_lengkap: formatSantriName(row.nama_lengkap || '')
          }))
        );
        if (data.length < limit) hasMore = false;
        else page++;
      } else {
        hasMore = false;
      }
    }

    // Ambil santri bayarSupabase secara opsional (untuk sinkronisasi & melengkapi daftar label)
    let bList: BayarSantriRecord[] = [];
    try {
      const { data: bData } = await bayarSupabase
        .from('santri')
        .select('id, name, tag, phone, kode_unik')
        .order('name', { ascending: true });
      if (bData) {
        bList = (bData as BayarSantriRecord[]).map(s => ({
          id: s.id,
          name: formatSantriName(s.name || ''),
          tag: s.tag || '',
          phone: s.phone || '',
          kode_unik: s.kode_unik || ''
        }));
      }
    } catch (bErr) {
      console.warn('Info: bayarSupabase tidak merespons, melanjutkan dengan data Buku Induk:', bErr);
    }

    // Bangun seluruh tag aktif yang selaras penuh dengan Manajemen Label
    const tagMap = new Map<string, string>();
    const pushTag = (raw?: string | null) => {
      if (!raw) return;
      const formatted = formatSingleTag(raw);
      if (!formatted || formatted.toLowerCase() === 'tanpa label') return;
      if (!isLabelActive(formatted)) return;
      const key = formatted.toLowerCase();
      if (!tagMap.has(key)) tagMap.set(key, formatted);
    };

    CUSTOM_CLASS_ORDER.forEach(pushTag);
    getStoredCustomLabels().forEach(pushTag);

    mainList.forEach(s => {
      parseRawTagList(s.asrama).forEach(pushTag);
      const kTag = normalizeKelasToTag(s.kelas);
      if (kTag) pushTag(kTag);
    });

    bList.forEach(b => {
      parseRawTagList(b.tag).forEach(pushTag);
    });

    return {
      mainList,
      bList,
      sortedTags: sortLabels(Array.from(tagMap.values()))
    };
  }, []);

  const loadAllData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchAllData();
        setAllSantri(res.mainList);
        setBayarSantri(res.bList);
        setAvailableTags(res.sortedTags);
      } catch (err: unknown) {
        console.error('Gagal memuat data Tagging Massal:', err);
        const msg = err instanceof Error ? err.message : String(err);
        showToast('Gagal memuat data santri & label: ' + msg, 'error');
      } finally {
        setLoading(false);
      }
    },
    [fetchAllData]
  );

  useEffect(() => {
    if (!isSuperAdmin) return;
    let active = true;

    fetchAllData()
      .then(res => {
        if (!active) return;
        setAllSantri(res.mainList);
        setBayarSantri(res.bList);
        setAvailableTags(res.sortedTags);
      })
      .catch((err: unknown) => {
        if (!active) return;
        console.error('Gagal memuat data Tagging Massal:', err);
        const msg = err instanceof Error ? err.message : String(err);
        showToast('Gagal memuat data santri & label: ' + msg, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const handleExternalUpdate = () => {
      void loadAllData(true);
    };
    window.addEventListener('santriva_labels_updated', handleExternalUpdate);
    return () => {
      active = false;
      window.removeEventListener('santriva_labels_updated', handleExternalUpdate);
    };
  }, [isSuperAdmin, fetchAllData, loadAllData]);

  // Index cepat santri berdasarkan ID agar hasil pencarian selalu mencerminkan tag terbaru
  const santriById = useMemo(() => {
    const map = new Map<string, SantriRecord>();
    allSantri.forEach(s => map.set(s.id, s));
    return map;
  }, [allSantri]);

  // Hitung jumlah santri per tag dari database Buku Induk
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    availableTags.forEach(t => counts.set(t, 0));
    allSantri.forEach(s => {
      const sTags = getSantriActiveTags(s);
      sTags.forEach(t => {
        counts.set(t, (counts.get(t) || 0) + 1);
      });
    });
    return counts;
  }, [availableTags, allSantri]);

  // Jumlah santri TERPILIH yang saat ini sudah memiliki setiap tag
  const selectedTagCoverage = useMemo(() => {
    const coverage = new Map<string, number>();
    if (selectedSantriIds.length === 0) return coverage;
    selectedSantriIds.forEach(id => {
      const s = santriById.get(id);
      if (!s) return;
      getSantriActiveTags(s).forEach(t => {
        coverage.set(t, (coverage.get(t) || 0) + 1);
      });
    });
    return coverage;
  }, [selectedSantriIds, santriById]);

  // Filter & kelompokkan tag Manajemen Label (Tag Kelas berangka vs Tag Asrama/Lainnya)
  const filteredAvailableTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return availableTags;
    return availableTags.filter(t => t.toLowerCase().includes(q));
  }, [availableTags, tagSearch]);

  const classTags = useMemo(() => filteredAvailableTags.filter(t => /\d+/.test(t)), [filteredAvailableTags]);
  const otherTags = useMemo(() => filteredAvailableTags.filter(t => !/\d+/.test(t)), [filteredAvailableTags]);

  const parsedLinesCount = useMemo(() => parseBulkInputLines(bulkInput).length, [bulkInput]);

  // =========================================================================
  // 2. LOGIKA PENCARIAN MASSAL & JELAJAH
  // =========================================================================

  const handleRunBulkSearch = useCallback(() => {
    const lines = parseBulkInputLines(bulkInput);
    if (lines.length === 0) {
      showToast('Masukkan minimal satu nama santri pada kotak pencarian massal.', 'warning');
      return;
    }

    const rows = lines.map((line, idx) => matchSingleQuery(line, allSantri, idx));
    setMatchRows(rows);
    setHasSearched(true);
    setResultFilter('all');
    setResolvingLineIndex(null);
    setEditingSantriId(null);

    // Otomatis centang seluruh santri unik yang berhasil ditemukan
    const matchedUniqueIds = Array.from(
      new Set(rows.map(r => r.santri?.id).filter((id): id is string => Boolean(id)))
    );
    setSelectedSantriIds(matchedUniqueIds);

    const foundCount = rows.filter(r => r.santri !== null).length;
    const notFoundCount = rows.length - foundCount;
    if (notFoundCount === 0) {
      showToast(`Seluruh ${foundCount} nama berhasil ditemukan dan otomatis dipilih.`, 'success');
    } else if (foundCount > 0) {
      showToast(`Ditemukan ${foundCount} dari ${lines.length} nama (${notFoundCount} belum cocok otomatis).`, 'info');
    } else {
      showToast(`Belum ada nama yang cocok otomatis dari ${lines.length} baris pencarian.`, 'warning');
    }
  }, [bulkInput, allSantri]);

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('Clipboard kosong.', 'warning');
        return;
      }
      setBulkInput(prev => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      showToast('Daftar nama berhasil ditempel dari clipboard.', 'success');
    } catch {
      showToast('Tidak dapat membaca clipboard secara otomatis. Silakan tempel dengan Ctrl+V.', 'warning');
    }
  };

  const handleClearBulkSearch = () => {
    setBulkInput('');
    setMatchRows([]);
    setHasSearched(false);
    setSelectedSantriIds([]);
    setResolvingLineIndex(null);
    setEditingSantriId(null);
  };

  // Daftar hasil bulk dengan referensi santri terbaru dari state
  const liveMatchRows = useMemo(() => {
    return matchRows.map(row => ({
      ...row,
      santri: row.santri ? santriById.get(row.santri.id) || row.santri : null
    }));
  }, [matchRows, santriById]);

  const bulkStats = useMemo(() => {
    let exact = 0;
    let partial = 0;
    let fuzzy = 0;
    let unmatched = 0;
    liveMatchRows.forEach(r => {
      if (!r.santri || r.matchKind === 'unmatched') unmatched++;
      else if (r.matchKind === 'exact') exact++;
      else if (r.matchKind === 'partial') partial++;
      else fuzzy++;
    });
    return { total: liveMatchRows.length, matched: exact + partial + fuzzy, exact, partial, fuzzy, unmatched };
  }, [liveMatchRows]);

  const filteredMatchRows = useMemo(() => {
    if (resultFilter === 'all') return liveMatchRows;
    if (resultFilter === 'matched') return liveMatchRows.filter(r => r.santri !== null);
    if (resultFilter === 'fuzzy') return liveMatchRows.filter(r => r.santri !== null && r.matchKind === 'fuzzy');
    return liveMatchRows.filter(r => r.santri === null);
  }, [liveMatchRows, resultFilter]);

  // Daftar santri untuk mode Jelajah Semua Santri
  const browseSantriList = useMemo(() => {
    const q = browseSearch.trim().toLowerCase();
    return allSantri.filter(s => {
      if (browseTagFilter) {
        const sTags = getSantriActiveTags(s);
        if (!sTags.some(t => t.toLowerCase() === browseTagFilter.toLowerCase())) return false;
      }
      if (!q) return true;
      return (
        s.nama_lengkap.toLowerCase().includes(q) ||
        (s.nis && s.nis.toLowerCase().includes(q)) ||
        (s.kelas && s.kelas.toLowerCase().includes(q)) ||
        (s.asrama && s.asrama.toLowerCase().includes(q))
      );
    });
  }, [allSantri, browseSearch, browseTagFilter]);

  // Pencarian kandidat manual untuk resolver baris
  const manualPickCandidates = useMemo(() => {
    const q = manualPickQuery.trim().toLowerCase();
    if (!q) return allSantri.slice(0, 12);
    return allSantri
      .filter(
        s =>
          s.nama_lengkap.toLowerCase().includes(q) ||
          (s.nis && s.nis.toLowerCase().includes(q)) ||
          (s.kelas && s.kelas.toLowerCase().includes(q))
      )
      .slice(0, 15);
  }, [allSantri, manualPickQuery]);

  // Ganti santri yang dicocokkan pada baris pencarian tertentu
  const handleAssignSantriToRow = (lineIndex: number, targetSantri: SantriRecord) => {
    setMatchRows(prev =>
      prev.map(row => {
        if (row.lineIndex !== lineIndex) return row;
        return {
          ...row,
          santri: targetSantri,
          matchKind: 'exact',
          score: 100,
          isManualOverride: true
        };
      })
    );
    setSelectedSantriIds(prev => (prev.includes(targetSantri.id) ? prev : [...prev, targetSantri.id]));
    setResolvingLineIndex(null);
    setManualPickQuery('');
    showToast(`Baris #${lineIndex + 1} dipasangkan ke ${targetSantri.nama_lengkap}.`, 'success');
  };

  // =========================================================================
  // 3. SELEKSI SANTRI & SELEKSI TAG
  // =========================================================================

  const handleToggleSelectSantri = (id: string) => {
    setSelectedSantriIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSelectAllVisible = () => {
    if (viewMode === 'bulk') {
      const ids = Array.from(
        new Set(filteredMatchRows.map(r => r.santri?.id).filter((id): id is string => Boolean(id)))
      );
      setSelectedSantriIds(ids);
    } else {
      const ids = browseSantriList.slice(0, 120).map(s => s.id);
      setSelectedSantriIds(ids);
      if (browseSantriList.length > 120) {
        showToast('Memilih 120 santri pertama yang sedang tampil di daftar.', 'info');
      }
    }
  };

  const handleSelectExactOnly = () => {
    const ids = Array.from(
      new Set(
        liveMatchRows
          .filter(r => r.santri && (r.matchKind === 'exact' || r.matchKind === 'partial'))
          .map(r => r.santri!.id)
      )
    );
    setSelectedSantriIds(ids);
    showToast(`${ids.length} santri dengan kecocokan persis/sebagian dipilih.`, 'info');
  };

  const handleClearSelection = () => {
    setSelectedSantriIds([]);
  };

  const handleToggleBulkTag = (tag: string) => {
    setSelectedBulkTags(prev => (prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]));
  };

  const handleCreateNewLabel = (e: React.FormEvent) => {
    e.preventDefault();
    const formatted = formatSingleTag(newLabelInput);
    if (!formatted) return;

    const existing = availableTags.find(t => t.toLowerCase() === formatted.toLowerCase());
    if (existing) {
      if (!selectedBulkTags.includes(existing)) {
        setSelectedBulkTags(prev => [...prev, existing]);
      }
      setNewLabelInput('');
      showToast(`Label "${existing}" sudah tersedia dan langsung dipilih.`, 'info');
      return;
    }

    const updatedCustom = [...getStoredCustomLabels(), formatted];
    saveStoredCustomLabels(updatedCustom);
    setAvailableTags(prev => sortLabels([...prev, formatted]));
    setSelectedBulkTags(prev => [...prev, formatted]);
    setNewLabelInput('');
    dispatchLabelsUpdated();
    showToast(`Label baru "${formatted}" berhasil ditambahkan ke Manajemen Label & dipilih.`, 'success');
  };

  // =========================================================================
  // 4. SINKRONISASI PENYIMPANAN TAG KE SUPABASE (BUKU INDUK) & BAYAR SUPABASE
  // =========================================================================

  const findMatchingBayarRecord = useCallback(
    (santri: SantriRecord): BayarSantriRecord | null => {
      const byId = bayarSantri.find(b => b.id === santri.id);
      if (byId) return byId;
      if (santri.kode_unik) {
        const byKode = bayarSantri.find(b => b.kode_unik === santri.kode_unik);
        if (byKode) return byKode;
      }
      // Hanya cocokkan nama eksak yang unik (TIDAK memakai fuzzy match agar tag santri tidak tertukar)
      const norm = normalizeName(santri.nama_lengkap);
      const exactMatches = bayarSantri.filter(b => normalizeName(b.name) === norm);
      if (exactMatches.length === 1 && (!exactMatches[0].kode_unik || exactMatches[0].kode_unik === santri.kode_unik)) {
        return exactMatches[0];
      }
      return null;
    },
    [bayarSantri]
  );

  /**
   * Menyimpan array tag baru untuk 1 santri ke Supabase (asrama + kelas) dan bayarSupabase (tag).
   * Mengembalikan UndoEntry untuk fitur Urungkan.
   */
  const persistTagsForSantri = useCallback(
    async (santri: SantriRecord, nextTagsRaw: string[]): Promise<UndoEntry> => {
      const cleanTags = sortLabels(
        Array.from(
          new Map(
            nextTagsRaw
              .map(formatSingleTag)
              .filter(t => t && t.toLowerCase() !== 'tanpa label' && isLabelActive(t))
              .map(t => [t.toLowerCase(), t])
          ).values()
        )
      );

      const asramaString = cleanTags.join(', ');
      const numberedTag = cleanTags.find(t => /\d+/.test(t));

      let nextKelas: string | null = null;
      if (numberedTag) {
        const lower = numberedTag.toLowerCase();
        const hasExplicitGender =
          lower.includes('putra') ||
          lower.includes('putri') ||
          /\b(7|8|9|10|11|12)\s*[ab]\b/i.test(lower);
        if (hasExplicitGender) {
          const parsed = parseTagToKelasAndAsrama(numberedTag, santri.jenis_kelamin);
          nextKelas = parsed.kelas || numberedTag;
        } else {
          nextKelas = numberedTag;
        }
      }

      const bayarRec = findMatchingBayarRecord(santri);
      const undoEntry: UndoEntry = {
        santriId: santri.id,
        nama: santri.nama_lengkap,
        prevAsrama: santri.asrama || '',
        prevKelas: santri.kelas || null,
        prevBayarId: bayarRec?.id || null,
        prevBayarTag: bayarRec?.tag ?? null
      };

      // 1. Update Buku Induk (Supabase utama)
      const { error } = await supabase
        .from('santri')
        .update({
          asrama: asramaString,
          kelas: nextKelas
        })
        .eq('id', santri.id);

      if (error) {
        throw new Error(`${santri.nama_lengkap}: ${error.message}`);
      }

      // 2. Sinkronkan ke bayarSupabase jika santri ada di database pembayaran
      if (bayarRec) {
        const bayarTagString = asramaString;
        try {
          await bayarSupabase.from('santri').update({ tag: bayarTagString }).eq('id', bayarRec.id);
        } catch (bErr) {
          console.warn(`Sinkron tag bayarSupabase (${santri.nama_lengkap}) dilewati:`, bErr);
        }
      }

      // 3. Perbarui state lokal secara instan
      setAllSantri(prev =>
        prev.map(item =>
          item.id === santri.id ? { ...item, asrama: asramaString, kelas: nextKelas } : item
        )
      );
      if (bayarRec) {
        const bayarTagString = asramaString;
        setBayarSantri(prev =>
          prev.map(b => (b.id === bayarRec.id ? { ...b, tag: bayarTagString } : b))
        );
      }

      return undoEntry;
    },
    [findMatchingBayarRecord]
  );

  // =========================================================================
  // 5. EKSEKUSI TAGGING MASSAL
  // =========================================================================

  const handleApplyBulkTagging = async () => {
    if (selectedSantriIds.length === 0) {
      showToast('Pilih minimal satu santri terlebih dahulu.', 'warning');
      return;
    }
    if (selectedBulkTags.length === 0) {
      showToast('Pilih minimal satu tag dari daftar Manajemen Label.', 'warning');
      return;
    }

    const targets = selectedSantriIds
      .map(id => santriById.get(id))
      .filter((s): s is SantriRecord => Boolean(s));

    if (targets.length === 0) return;

    if (bulkActionMode === 'replace') {
      const ok = window.confirm(
        `Ganti SELURUH tag pada ${targets.length} santri terpilih menjadi: [${selectedBulkTags.join(', ')}]? Tag lama mereka akan ditimpa.`
      );
      if (!ok) return;
    }

    setIsApplyingBulk(true);
    const undoEntries: UndoEntry[] = [];
    const errors: string[] = [];

    try {
      const bulkHasNumberedTag = selectedBulkTags.some(t => /\d+/.test(t));
      const removeNormSet = new Set(selectedBulkTags.map(t => t.toLowerCase()));

      // Proses berurutan dalam batch paralel kecil (5 sekaligus) agar cepat & aman untuk Supabase
      const chunkSize = 5;
      for (let i = 0; i < targets.length; i += chunkSize) {
        const chunk = targets.slice(i, i + chunkSize);
        const results = await Promise.allSettled(
          chunk.map(async santri => {
            const currentTags = getSantriActiveTags(santri);
            let nextTags: string[];

            if (bulkActionMode === 'add') {
              let base = currentTags;
              if (autoReplaceGradeTag && bulkHasNumberedTag) {
                base = base.filter(t => !/\d+/.test(t));
              }
              const merged = [...base];
              selectedBulkTags.forEach(tagToAdd => {
                if (!merged.some(t => t.toLowerCase() === tagToAdd.toLowerCase())) {
                  merged.push(tagToAdd);
                }
              });
              nextTags = merged;
            } else if (bulkActionMode === 'remove') {
              nextTags = currentTags.filter(t => !removeNormSet.has(t.toLowerCase()));
            } else {
              // Mode Ganti Total: jaga aturan baku maksimal 1 tag kelas berangka aktif (ambil tag kelas terakhir jika lebih dari 1)
              const numberedSelected = selectedBulkTags.filter(t => /\d+/.test(t));
              const nonNumberedSelected = selectedBulkTags.filter(t => !/\d+/.test(t));
              nextTags =
                numberedSelected.length > 0
                  ? [...nonNumberedSelected, numberedSelected[numberedSelected.length - 1]]
                  : [...nonNumberedSelected];
            }

            return await persistTagsForSantri(santri, nextTags);
          })
        );

        results.forEach(res => {
          if (res.status === 'fulfilled') {
            undoEntries.push(res.value);
          } else {
            errors.push(res.reason?.message || String(res.reason));
          }
        });
      }

      if (undoEntries.length > 0) {
        const actionVerb =
          bulkActionMode === 'add'
            ? 'Tambah tag'
            : bulkActionMode === 'remove'
              ? 'Copot tag'
              : 'Ganti seluruh tag';

        setLastUndoBatch({
          label: `${actionVerb} [${selectedBulkTags.join(', ')}] pada ${undoEntries.length} santri`,
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          entries: undoEntries
        });

        dispatchLabelsUpdated();
      }

      if (errors.length === 0) {
        const verb =
          bulkActionMode === 'add'
            ? 'ditambahkan ke'
            : bulkActionMode === 'remove'
              ? 'dicopot dari'
              : 'diterapkan (ganti total) pada';
        showToast(`Berhasil! ${selectedBulkTags.length} tag ${verb} ${undoEntries.length} santri.`, 'success');
      } else {
        showToast(
          `Berhasil ${undoEntries.length} santri, gagal ${errors.length} santri: ${errors[0]}`,
          'warning'
        );
      }
    } finally {
      setIsApplyingBulk(false);
    }
  };

  // =========================================================================
  // 6. EKSEKUSI TAGGING INDIVIDUAL
  // =========================================================================

  const handleOpenIndividualEditor = (santri: SantriRecord) => {
    if (editingSantriId === santri.id) {
      setEditingSantriId(null);
      return;
    }
    setEditingSantriId(santri.id);
    setIndividualTagsDraft(getSantriActiveTags(santri));
    setIndividualTagSearch('');
  };

  const handleToggleIndividualDraftTag = (tag: string) => {
    setIndividualTagsDraft(prev => {
      const exists = prev.some(t => t.toLowerCase() === tag.toLowerCase());
      if (exists) {
        return prev.filter(t => t.toLowerCase() !== tag.toLowerCase());
      }
      // Jika tag kelas berangka dan autoReplaceGradeTag aktif, gantikan tag kelas lama
      if (autoReplaceGradeTag && /\d+/.test(tag)) {
        return [...prev.filter(t => !/\d+/.test(t)), tag];
      }
      return [...prev, tag];
    });
  };

  const handleSaveIndividualTags = async (santri: SantriRecord) => {
    setSavingIndividualId(santri.id);
    try {
      const undoEntry = await persistTagsForSantri(santri, individualTagsDraft);
      setLastUndoBatch({
        label: `Edit tag individual ${santri.nama_lengkap}`,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        entries: [undoEntry]
      });
      dispatchLabelsUpdated();
      setEditingSantriId(null);
      showToast(`Tag untuk ${santri.nama_lengkap} berhasil disimpan.`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast('Gagal menyimpan tag individual: ' + msg, 'error');
    } finally {
      setSavingIndividualId(null);
    }
  };

  const handleQuickRemoveTagFromSantri = async (santri: SantriRecord, tagToRemove: string) => {
    setSavingIndividualId(santri.id);
    try {
      const current = getSantriActiveTags(santri);
      const next = current.filter(t => t.toLowerCase() !== tagToRemove.toLowerCase());
      const undoEntry = await persistTagsForSantri(santri, next);
      setLastUndoBatch({
        label: `Copot tag "${tagToRemove}" dari ${santri.nama_lengkap}`,
        timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        entries: [undoEntry]
      });
      dispatchLabelsUpdated();
      showToast(`Tag "${tagToRemove}" dicopot dari ${santri.nama_lengkap}.`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast('Gagal mencopot tag: ' + msg, 'error');
    } finally {
      setSavingIndividualId(null);
    }
  };

  // =========================================================================
  // 7. UNDO PERUBAHAN TERAKHIR
  // =========================================================================

  const handleUndoLastBatch = async () => {
    if (!lastUndoBatch || lastUndoBatch.entries.length === 0) return;
    setIsUndoing(true);
    try {
      for (const entry of lastUndoBatch.entries) {
        const { error: undoErr } = await supabase
          .from('santri')
          .update({
            asrama: entry.prevAsrama,
            kelas: entry.prevKelas
          })
          .eq('id', entry.santriId);
        if (undoErr) {
          throw new Error(`${entry.nama}: ${undoErr.message}`);
        }

        if (entry.prevBayarId !== null) {
          try {
            await bayarSupabase
              .from('santri')
              .update({ tag: entry.prevBayarTag || 'Tanpa Label' })
              .eq('id', entry.prevBayarId);
          } catch {
            // ignore
          }
        }
      }

      const restoredMap = new Map(lastUndoBatch.entries.map(e => [e.santriId, e]));
      setAllSantri(prev =>
        prev.map(s => {
          const restored = restoredMap.get(s.id);
          return restored ? { ...s, asrama: restored.prevAsrama, kelas: restored.prevKelas } : s;
        })
      );
      const restoredBayarMap = new Map(
        lastUndoBatch.entries
          .filter(e => e.prevBayarId)
          .map(e => [e.prevBayarId!, e.prevBayarTag || 'Tanpa Label'])
      );
      if (restoredBayarMap.size > 0) {
        setBayarSantri(prev =>
          prev.map(b => (restoredBayarMap.has(b.id) ? { ...b, tag: restoredBayarMap.get(b.id)! } : b))
        );
      }

      dispatchLabelsUpdated();
      showToast(`Berhasil mengurungkan: ${lastUndoBatch.label}.`, 'success');
      setLastUndoBatch(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast('Gagal mengurungkan perubahan: ' + msg, 'error');
    } finally {
      setIsUndoing(false);
    }
  };

  // =========================================================================
  // GUARD KHUSUS SUPER ADMIN
  // =========================================================================
  if (!isSuperAdmin) {
    return (
      <div className="ui-empty max-w-md mx-auto mt-16 ui-card">
        <span className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </span>
        <h2 className="text-lg font-extrabold text-slate-900">Khusus Super Admin</h2>
        <p className="text-sm text-slate-500">
          Halaman Tagging Massal Santri hanya dapat diakses oleh akun Super Admin.
        </p>
      </div>
    );
  }

  // =========================================================================
  // RENDER UI
  // =========================================================================

  const renderSantriCard = (
    santri: SantriRecord,
    opts?: {
      rowMeta?: BulkMatchRow;
    }
  ) => (
    <BulkTaggingSantriCard
      key={opts?.rowMeta ? `row-${opts.rowMeta.lineIndex}-${santri.id}` : santri.id}
      santri={santri}
      rowMeta={opts?.rowMeta}
      isChecked={selectedSantriIds.includes(santri.id)}
      onToggleSelect={handleToggleSelectSantri}
      availableTags={availableTags}
      isEditing={editingSantriId === santri.id}
      isSavingThis={savingIndividualId === santri.id}
      onOpenIndividualEditor={handleOpenIndividualEditor}
      onCloseIndividualEditor={() => setEditingSantriId(null)}
      individualTagSearch={individualTagSearch}
      setIndividualTagSearch={setIndividualTagSearch}
      individualTagsDraft={individualTagsDraft}
      onToggleIndividualDraftTag={handleToggleIndividualDraftTag}
      onSaveIndividualTags={handleSaveIndividualTags}
      onQuickRemoveTag={handleQuickRemoveTagFromSantri}
      resolvingLineIndex={resolvingLineIndex}
      setResolvingLineIndex={setResolvingLineIndex}
      manualPickQuery={manualPickQuery}
      setManualPickQuery={setManualPickQuery}
      manualPickCandidates={manualPickCandidates}
      onAssignSantriToRow={handleAssignSantriToRow}
    />
  );

  return (
    <div className="ui-page pb-4">
      {/* ================================================================= */}
      {/* HEADER HALAMAN KHUSUS SUPER ADMIN                                 */}
      {/* ================================================================= */}
      <div className="ui-card p-4 sm:p-5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white border-emerald-800/80">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Tags className="w-6 h-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-black tracking-tight font-display">
                  Tagging Massal &amp; Individual Santri
                </h1>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-emerald-950">
                  Khusus Super Admin
                </span>
              </div>
              <p className="text-xs text-emerald-100/85 mt-0.5 leading-relaxed">
                Cari banyak nama santri sekaligus, lihat seluruh tag dari Manajemen Label, lalu pasang atau copot tag secara massal maupun individual.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lastUndoBatch && (
              <IconButton
                type="button"
                onClick={handleUndoLastBatch}
                disabled={isUndoing}
                icon={isUndoing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Undo2 className="w-4 h-4" />}
                label={`Urungkan (Undo): ${lastUndoBatch.label} (${lastUndoBatch.timestamp})`}
                variant="amber"
                size="md"
              />
            )}
            <IconButton
              type="button"
              onClick={() => loadAllData()}
              disabled={loading}
              icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              label="Muat Ulang Data Santri & Daftar Tag Manajemen Label"
              variant="gradient-emerald"
              size="md"
            />
          </div>
        </div>

        {/* Statistik Ringkas Database */}
        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-emerald-100">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Users className="w-3.5 h-3.5 text-amber-300" />
              Total Santri: <strong className="text-white">{allSantri.length}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Tags className="w-3.5 h-3.5 text-emerald-300" />
              Tag Tersedia: <strong className="text-white">{availableTags.length}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckSquare className="w-3.5 h-3.5 text-sky-300" />
              Santri Dipilih: <strong className="text-amber-300">{selectedSantriIds.length}</strong>
            </span>
          </div>

          {/* Switch Mode Pencarian Massal vs Jelajah Semua Santri */}
          <div className="inline-flex items-center bg-black/25 p-1 rounded-xl border border-white/10 gap-1">
            <label
              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all select-none ${
                viewMode === 'bulk'
                  ? 'bg-amber-400 text-emerald-950 shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <input
                type="radio"
                name="viewMode"
                className="sr-only"
                checked={viewMode === 'bulk'}
                onChange={() => setViewMode('bulk')}
              />
              Pencarian Massal
            </label>
            <label
              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all select-none ${
                viewMode === 'browse'
                  ? 'bg-amber-400 text-emerald-950 shadow-xs'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <input
                type="radio"
                name="viewMode"
                className="sr-only"
                checked={viewMode === 'browse'}
                onChange={() => setViewMode('browse')}
              />
              Jelajah Semua Santri
            </label>
          </div>
        </div>
      </div>

      {/* Banner Undo jika baru saja melakukan perubahan */}
      {lastUndoBatch && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
            <span className="font-semibold truncate">
              Terakhir ({lastUndoBatch.timestamp}): <strong>{lastUndoBatch.label}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              type="button"
              onClick={handleUndoLastBatch}
              disabled={isUndoing}
              icon={isUndoing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Undo2 className="w-3.5 h-3.5" />}
              label="Urungkan (Undo) Perubahan Terakhir"
              variant="amber"
              size="sm"
            />
            <IconButton
              type="button"
              onClick={() => setLastUndoBatch(null)}
              icon={<X className="w-3.5 h-3.5" />}
              label="Tutup Banner Riwayat Undo"
              variant="ghost"
              size="sm"
            />
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LAYOUT UTAMA 2 KOLOM: KIRI (CARI & HASIL) | KANAN (PANEL TAG)     */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* =============================================================== */}
        {/* KOLOM KIRI (7 KOLOM): PENCARIAN MASSAL & DAFTAR HASIL SANTRI     */}
        {/* =============================================================== */}
        <div className="lg:col-span-7 space-y-4">
          {viewMode === 'bulk' ? (
            <>
              {/* Kartu Input Pencarian Massal */}
              <div className="ui-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <Search className="w-4 h-4 text-emerald-700" />
                      Pencarian Massal Nama Santri
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Tempel daftar nama (1 nama per baris). Nomor urut/bullet otomatis dibersihkan &amp; salah ketik ringan otomatis dicocokkan.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <IconButton
                      type="button"
                      onClick={handlePasteFromClipboard}
                      icon={<ClipboardPaste className="w-4 h-4" />}
                      label="Tempel Daftar Nama dari Clipboard"
                      variant="sky"
                      size="sm"
                    />
                    <IconButton
                      type="button"
                      onClick={handleClearBulkSearch}
                      disabled={!bulkInput && !hasSearched}
                      icon={<Eraser className="w-4 h-4" />}
                      label="Bersihkan Input & Hasil Pencarian"
                      variant="gray"
                      size="sm"
                    />
                    <IconButton
                      type="button"
                      onClick={handleRunBulkSearch}
                      disabled={loading || parsedLinesCount === 0}
                      icon={loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      label={`Cari ${parsedLinesCount} Nama Secara Massal (Ctrl+Enter)`}
                      badge={parsedLinesCount > 0 ? parsedLinesCount : null}
                      badgeColor="bg-amber-500"
                      variant="emerald"
                      size="sm"
                    />
                  </div>
                </div>

                <textarea
                  rows={7}
                  value={bulkInput}
                  onChange={e => setBulkInput(e.target.value)}
                  onKeyDown={e => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      handleRunBulkSearch();
                    }
                  }}
                  placeholder={`Contoh (1 nama per baris):\nAchmad Syifa Uddin\nAhmad Firiham Mubarok\nGalang Danauarta\nLuthfi Hasan\nMohammad Wildan Ilyasa\nMuhamad Ferdi Perbiansah\nMuhammad Nuruz Zakiy Al Marom`}
                  className="ui-input font-mono text-xs sm:text-sm leading-relaxed resize-y"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Terdeteksi <strong className="text-emerald-800">{parsedLinesCount}</strong> baris nama unik
                  </span>
                  <span className="text-slate-400">Tips: Tekan Ctrl + Enter untuk langsung mencari</span>
                </div>
              </div>

              {/* Hasil Pencarian Massal */}
              {hasSearched && (
                <div className="ui-card p-4 space-y-3">
                  {/* Baris Ringkasan & Toolbar Seleksi */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="ui-badge ui-badge-emerald">
                        <UserCheck className="w-3 h-3" />
                        Ditemukan: {bulkStats.matched}/{bulkStats.total}
                      </span>
                      {bulkStats.fuzzy > 0 && (
                        <span className="ui-badge ui-badge-amber">Mirip: {bulkStats.fuzzy}</span>
                      )}
                      {bulkStats.unmatched > 0 && (
                        <span className="ui-badge ui-badge-rose">
                          <UserX className="w-3 h-3" />
                          Tidak Ditemukan: {bulkStats.unmatched}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={resultFilter}
                        onChange={e => setResultFilter(e.target.value as ResultFilter)}
                        aria-label="Filter status hasil pencarian"
                        className="text-xs font-bold border border-slate-200 rounded-xl px-2.5 py-1.5 bg-slate-50 text-slate-700 outline-none focus:border-emerald-500"
                      >
                        <option value="all">Semua ({bulkStats.total})</option>
                        <option value="matched">Ditemukan ({bulkStats.matched})</option>
                        <option value="fuzzy">Mirip / Fuzzy ({bulkStats.fuzzy})</option>
                        <option value="unmatched">Tidak Ditemukan ({bulkStats.unmatched})</option>
                      </select>

                      <IconButton
                        type="button"
                        onClick={handleSelectAllVisible}
                        icon={<CheckSquare className="w-3.5 h-3.5" />}
                        label="Pilih Semua Santri yang Ditemukan"
                        variant="emerald"
                        size="sm"
                      />
                      <IconButton
                        type="button"
                        onClick={handleSelectExactOnly}
                        icon={<Sparkles className="w-3.5 h-3.5" />}
                        label="Hanya Pilih yang Cocok Persis / Sebagian"
                        variant="sky"
                        size="sm"
                      />
                      <IconButton
                        type="button"
                        onClick={handleClearSelection}
                        disabled={selectedSantriIds.length === 0}
                        icon={<Square className="w-3.5 h-3.5" />}
                        label="Kosongkan Pilihan Santri"
                        variant="gray"
                        size="sm"
                      />
                    </div>
                  </div>

                  {/* List Hasil */}
                  {filteredMatchRows.length === 0 ? (
                    <div className="ui-empty py-8">
                      <AlertCircle className="w-8 h-8 text-slate-300" />
                      <p className="text-xs font-bold text-slate-500">Tidak ada baris pada filter ini.</p>
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[68vh] overflow-y-auto pr-1 scrollbar-thin">
                      {filteredMatchRows.map(row => {
                        if (row.santri) {
                          return renderSantriCard(row.santri, { rowMeta: row });
                        }

                        // Kartu Baris Tidak Ditemukan (dengan resolver manual)
                        const isResolving = resolvingLineIndex === row.lineIndex;
                        return (
                          <div
                            key={`unmatched-${row.lineIndex}`}
                            className="rounded-2xl border border-rose-200 bg-rose-50/40 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-bold text-rose-400">
                                    #{row.lineIndex + 1}
                                  </span>
                                  <span className="text-sm font-extrabold text-rose-950 truncate">
                                    {row.query}
                                  </span>
                                  <span className="ui-badge ui-badge-rose">Tidak Ditemukan</span>
                                </div>
                                <p className="text-[11px] text-rose-700/80 mt-0.5">
                                  Klik ikon cari di kanan untuk memilih santri secara manual dari database.
                                </p>
                              </div>

                              <IconButton
                                type="button"
                                onClick={() => {
                                  setResolvingLineIndex(isResolving ? null : row.lineIndex);
                                  setManualPickQuery('');
                                }}
                                icon={isResolving ? <X className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
                                label={`Cari Manual untuk "${row.query}"`}
                                variant={isResolving ? 'dark' : 'rose'}
                                size="sm"
                              />
                            </div>

                            {/* Saran alternatif skor rendah jika ada */}
                            {!isResolving && row.alternatives.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="text-[11px] font-bold text-slate-500">Mungkin maksudnya:</span>
                                {row.alternatives.slice(0, 3).map(alt => (
                                  <label
                                    key={alt.santri.id}
                                    onClick={() => handleAssignSantriToRow(row.lineIndex, alt.santri)}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-white border border-amber-200 text-amber-900 hover:bg-amber-50 cursor-pointer transition-colors"
                                  >
                                    <Plus className="w-3 h-3 text-amber-600" />
                                    <span>{alt.santri.nama_lengkap}</span>
                                    <span className="opacity-65">({alt.score}%)</span>
                                  </label>
                                ))}
                              </div>
                            )}

                            {/* Pencarian Manual dari Database */}
                            {isResolving && (
                              <div className="pt-2 border-t border-rose-200/70 space-y-2 animate-in fade-in duration-150">
                                <div className="relative">
                                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    autoFocus
                                    value={manualPickQuery}
                                    onChange={e => setManualPickQuery(e.target.value)}
                                    placeholder="Ketik sebagian nama atau NIS santri..."
                                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-rose-300 rounded-xl outline-none focus:border-emerald-500 font-medium"
                                  />
                                </div>
                                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 bg-white rounded-xl border border-slate-200">
                                  {manualPickCandidates.length === 0 ? (
                                    <p className="p-2.5 text-xs text-slate-400 text-center">
                                      Tidak ada santri ditemukan.
                                    </p>
                                  ) : (
                                    manualPickCandidates.map(cand => (
                                      <div
                                        key={cand.id}
                                        onClick={() => handleAssignSantriToRow(row.lineIndex, cand)}
                                        className="px-3 py-2 hover:bg-emerald-50 cursor-pointer flex items-center justify-between gap-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <p className="font-bold text-slate-800 truncate">{cand.nama_lengkap}</p>
                                          <p className="text-[10px] text-slate-400 truncate">
                                            {getSantriActiveTags(cand).join(', ') || 'Belum ada tag'}
                                          </p>
                                        </div>
                                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg shrink-0">
                                          Pilih
                                        </span>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* MODE JELAJAH SEMUA SANTRI */
            <div className="ui-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-emerald-700" />
                    Jelajah Semua Santri ({browseSantriList.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Filter berdasarkan nama, NIS, atau tag yang ada untuk tagging massal maupun individual.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <IconButton
                    type="button"
                    onClick={handleSelectAllVisible}
                    icon={<CheckSquare className="w-3.5 h-3.5" />}
                    label="Pilih Santri yang Tampil"
                    variant="emerald"
                    size="sm"
                  />
                  <IconButton
                    type="button"
                    onClick={handleClearSelection}
                    disabled={selectedSantriIds.length === 0}
                    icon={<Square className="w-3.5 h-3.5" />}
                    label="Kosongkan Pilihan Santri"
                    variant="gray"
                    size="sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={browseSearch}
                    onChange={e => setBrowseSearch(e.target.value)}
                    placeholder="Cari nama, NIS, kelas, atau tag..."
                    className="ui-input pl-9 py-2 text-xs"
                  />
                </div>
                <select
                  value={browseTagFilter}
                  onChange={e => setBrowseTagFilter(e.target.value)}
                  aria-label="Filter santri berdasarkan tag"
                  className="ui-input py-2 text-xs font-bold cursor-pointer"
                >
                  <option value="">Semua Tag ({allSantri.length} Santri)</option>
                  {availableTags.map(t => (
                    <option key={t} value={t}>
                      {t} ({tagCounts.get(t) || 0})
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                  Memuat data santri...
                </div>
              ) : browseSantriList.length === 0 ? (
                <div className="ui-empty py-8">
                  <AlertCircle className="w-8 h-8 text-slate-300" />
                  <p className="text-xs font-bold text-slate-500">Tidak ada santri yang sesuai filter.</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-1 scrollbar-thin">
                  {browseSantriList.slice(0, 120).map(s => renderSantriCard(s))}
                  {browseSantriList.length > 120 && (
                    <p className="text-center text-[11px] font-semibold text-slate-400 py-2">
                      Menampilkan 120 dari {browseSantriList.length} santri. Gunakan filter untuk mempersempit hasil.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* KOLOM KANAN (5 KOLOM): SEMUA TAG MANAJEMEN LABEL & AKSI MASSAL */}
        <BulkTaggingTagPanel
          availableTags={availableTags}
          filteredAvailableTags={filteredAvailableTags}
          classTags={classTags}
          otherTags={otherTags}
          tagCounts={tagCounts}
          selectedTagCoverage={selectedTagCoverage}
          selectedSantriCount={selectedSantriIds.length}
          selectedBulkTags={selectedBulkTags}
          setSelectedBulkTags={setSelectedBulkTags}
          onToggleBulkTag={handleToggleBulkTag}
          tagSearch={tagSearch}
          setTagSearch={setTagSearch}
          loading={loading}
          newLabelInput={newLabelInput}
          setNewLabelInput={setNewLabelInput}
          onCreateNewLabel={handleCreateNewLabel}
          bulkActionMode={bulkActionMode}
          setBulkActionMode={setBulkActionMode}
          autoReplaceGradeTag={autoReplaceGradeTag}
          setAutoReplaceGradeTag={setAutoReplaceGradeTag}
          isApplyingBulk={isApplyingBulk}
          onApplyBulkTagging={handleApplyBulkTagging}
        />
      </div>
    </div>
  );
}
