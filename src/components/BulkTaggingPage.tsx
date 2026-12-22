import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import {
  Tags,
  Search,
  RefreshCw,
  Check,
  X,
  Plus,
  Minus,
  Replace,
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
  ArrowLeftRight,
  Tag,
  Edit3,
  UserCheck,
  UserX,
  SlidersHorizontal
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { showToast } from './common/toastBus';
import { formatSantriName, normalizeName, levenshtein } from '../utils/nameFormat';
import { parseTagToKelasAndAsrama } from '../services/santriSyncService';
import {
  CUSTOM_CLASS_ORDER,
  isLabelActive,
  getStoredCustomLabels,
  saveStoredCustomLabels,
  sortLabels,
  dispatchLabelsUpdated
} from '../services/labelService';

interface BulkTaggingPageProps {
  isSuperAdmin: boolean;
}

interface SantriRecord {
  id: string;
  kode_unik: string | null;
  nama_lengkap: string;
  nis: string | null;
  nisn: string | null;
  jenis_kelamin: string | null;
  kelas: string | null;
  asrama: string | null;
  status: string | null;
  no_hp_wali: string | null;
  no_hp_santri: string | null;
}

interface BayarSantriRecord {
  id: string;
  name: string;
  tag: string | null;
  phone: string | null;
  kode_unik: string | null;
}

type MatchKind = 'exact' | 'partial' | 'fuzzy' | 'unmatched';
type BulkActionMode = 'add' | 'remove' | 'replace';
type ResultFilter = 'all' | 'matched' | 'fuzzy' | 'unmatched';

interface CandidateScore {
  santri: SantriRecord;
  score: number;
  kind: Exclude<MatchKind, 'unmatched'>;
}

interface BulkMatchRow {
  lineIndex: number;
  query: string;
  matchKind: MatchKind;
  score: number;
  santri: SantriRecord | null;
  alternatives: CandidateScore[];
  isManualOverride?: boolean;
}

interface UndoEntry {
  santriId: string;
  nama: string;
  prevAsrama: string;
  prevKelas: string | null;
  prevBayarId: string | null;
  prevBayarTag: string | null;
}

interface UndoBatch {
  label: string;
  timestamp: string;
  entries: UndoEntry[];
}

// =========================================================================
// UTILITAS NORMALISASI & PARSING TAG (SELARAS DENGAN MANAJEMEN LABEL)
// =========================================================================

function formatSingleTag(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (s.toLowerCase().startsWith('kelas')) {
    const rest = s.substring(5).trim();
    if (!rest) return 'Kelas';
    return 'Kelas ' + rest.toUpperCase();
  }
  const formatted = s.replace(/(?:^|[\s\-/()[\]])(['`’]?[a-z])/gi, match => match.toUpperCase());
  return formatted.replace(/\(banat pusat\)/gi, '(Banat Pusat)');
}

function parseRawTagList(tagStr?: string | null): string[] {
  if (!tagStr) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  tagStr.split(',').forEach(part => {
    const formatted = formatSingleTag(part);
    if (!formatted || formatted.toLowerCase() === 'tanpa label') return;
    if (!isLabelActive(formatted)) return;
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(formatted);
    }
  });
  return result;
}

function normalizeKelasToTag(kelas?: string | null): string | null {
  if (!kelas || !kelas.trim()) return null;
  const trimmed = kelas.trim();
  if (trimmed.toLowerCase().startsWith('kelas')) {
    return formatSingleTag(trimmed);
  }
  if (/^\d+/.test(trimmed)) {
    return formatSingleTag(`Kelas ${trimmed}`);
  }
  return formatSingleTag(trimmed);
}

/**
 * Mengambil seluruh tag aktif milik satu santri (gabungan kolom asrama + kelas yang terdeduplikasi).
 */
function getSantriActiveTags(santri: SantriRecord): string[] {
  const tags = parseRawTagList(santri.asrama);
  const kelasTag = normalizeKelasToTag(santri.kelas);
  if (kelasTag && isLabelActive(kelasTag)) {
    const hasExact = tags.some(t => t.toLowerCase() === kelasTag.toLowerCase());
    if (!hasExact) {
      tags.push(kelasTag);
    }
  }
  return sortLabels(tags);
}

// =========================================================================
// UTILITAS PENCARIAN MASSAL CERDAS (EXACT + PARTIAL + PHONETIC FUZZY)
// =========================================================================

function parseBulkInputLines(rawText: string): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];

  rawText.split(/\r?\n/).forEach(line => {
    // Hapus penomoran atau bullet di awal baris (misal: "1. ", "2) ", "- ", "• ")
    const cleaned = line
      .replace(/^\s*(?:(?:\d+[.)]\s*)|(?:[-*•–—]\s+))+/, '')
      .replace(/\t+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      lines.push(cleaned);
    }
  });

  return lines;
}

/**
 * Kunci fonetik untuk mencocokkan variasi ejaan nama Indonesia/Arab:
 * cth: Achmad <-> Ahmad, Muhamad/Mohammad/Mochammad <-> Muhammad,
 * Perbiansah <-> Febriansyah, Danauarta <-> Danuarta, Syifa Uddin <-> Syifa'uddin.
 */
function phoneticNormalize(str: string): string {
  let s = normalizeName(str);
  if (!s) return '';

  // Standarisasi variasi nama depan sangat umum
  const tokens = s.split(' ').map((tok, idx) => {
    if (
      tok === 'mohammad' ||
      tok === 'mohamad' ||
      tok === 'mochammad' ||
      tok === 'mochamad' ||
      tok === 'muhamad' ||
      tok === 'muhammad' ||
      tok === 'muh' ||
      tok === 'moh' ||
      tok === 'moch' ||
      (idx === 0 && tok === 'm')
    ) {
      return 'muhammad';
    }
    if (tok === 'achmad' || tok === 'akhmad' || tok === 'ahmad' || (idx === 0 && tok === 'a')) {
      return 'ahmad';
    }
    return tok;
  });

  s = tokens.join(' ');
  s = s
    .replace(/sy/g, 's')
    .replace(/sh/g, 's')
    .replace(/ts/g, 's')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/dz/g, 'z')
    .replace(/kh/g, 'h')
    .replace(/ch/g, 'h')
    .replace(/gh/g, 'g')
    .replace(/dj/g, 'j')
    .replace(/tj/g, 'c')
    .replace(/oe/g, 'u')
    .replace(/[fv]/g, 'p')
    .replace(/y/g, 'i')
    .replace(/(.)\1+/g, '$1');

  return s.trim();
}

function scoreSantriCandidate(query: string, santri: SantriRecord): CandidateScore | null {
  const qRaw = query.trim().toLowerCase();
  const qNorm = normalizeName(query);
  if (!qNorm) return null;

  const sNorm = normalizeName(santri.nama_lengkap);
  if (!sNorm) return null;

  // 1. Cocok persis pada nama, NIS, NISN, atau kode_unik
  if (
    sNorm === qNorm ||
    (santri.nis && santri.nis.toLowerCase() === qRaw) ||
    (santri.nisn && santri.nisn.toLowerCase() === qRaw) ||
    (santri.kode_unik && santri.kode_unik.toLowerCase() === qRaw)
  ) {
    return { santri, score: 100, kind: 'exact' };
  }

  // 2. Cocok persis tanpa spasi (cth: "Syifa Uddin" == "Syifa'uddin")
  const qCompact = qNorm.replace(/\s+/g, '');
  const sCompact = sNorm.replace(/\s+/g, '');
  if (qCompact === sCompact) {
    return { santri, score: 98, kind: 'exact' };
  }

  // 3. Cocok fonetik persis (dengan atau tanpa spasi)
  const qPhon = phoneticNormalize(query);
  const sPhon = phoneticNormalize(santri.nama_lengkap);
  const qPhonCompact = qPhon.replace(/\s+/g, '');
  const sPhonCompact = sPhon.replace(/\s+/g, '');

  if (qPhon === sPhon || qPhonCompact === sPhonCompact) {
    return { santri, score: 96, kind: 'exact' };
  }

  // 4. Substring penuh
  if (sNorm.includes(qNorm) || (qNorm.length >= 5 && qNorm.includes(sNorm))) {
    const ratio = Math.min(qNorm.length, sNorm.length) / Math.max(qNorm.length, sNorm.length);
    return { santri, score: Math.round(86 + ratio * 10), kind: 'partial' };
  }
  if (sPhonCompact.includes(qPhonCompact) && qPhonCompact.length >= 5) {
    const ratio = qPhonCompact.length / Math.max(sPhonCompact.length, 1);
    return { santri, score: Math.round(82 + ratio * 10), kind: 'partial' };
  }

  // 5. Penilaian per-kata (token) + kemiripan keseluruhan string fonetik
  const qTokens = qPhon.split(' ').filter(Boolean);
  const sTokens = sPhon.split(' ').filter(Boolean);

  if (qTokens.length === 0 || sTokens.length === 0) return null;

  let tokenScoreSum = 0;
  let strongTokenMatches = 0;

  for (const qt of qTokens) {
    let bestTokSim = 0;
    for (const st of sTokens) {
      if (qt === st) {
        bestTokSim = 1;
        break;
      }
      if (qt.length >= 3 && st.length >= 3) {
        if (st.startsWith(qt) || qt.startsWith(st)) {
          bestTokSim = Math.max(bestTokSim, 0.85);
        } else {
          const dist = levenshtein(qt, st);
          const maxLen = Math.max(qt.length, st.length);
          const sim = 1 - dist / maxLen;
          if (sim > bestTokSim) bestTokSim = sim;
        }
      }
    }
    if (bestTokSim >= 0.72) strongTokenMatches++;
    tokenScoreSum += bestTokSim;
  }

  const avgTokenSim = tokenScoreSum / qTokens.length;
  const compactDist = levenshtein(qPhonCompact, sPhonCompact);
  const compactMax = Math.max(qPhonCompact.length, sPhonCompact.length, 1);
  const compactSim = 1 - compactDist / compactMax;

  // Penalti kecil jika jumlah kata sangat berbeda
  const lengthRatio = Math.min(qTokens.length, sTokens.length) / Math.max(qTokens.length, sTokens.length);
  const combined = Math.max(
    compactSim * 100,
    (avgTokenSim * 0.72 + compactSim * 0.18 + lengthRatio * 0.1) * 100
  );

  const finalScore = Math.round(combined);

  // Syarat minimal agar kandidat layak dimunculkan (hindari false-positive hanya karena kata "Muhammad"/"Ahmad")
  const genericWords = new Set(['muhamad', 'muhammad', 'ahmad', 'al', 'as', 'an', 'bin', 'binti', 'nur']);
  const qNonGeneric = qTokens.filter(t => !genericWords.has(t));
  let matchedNonGeneric = 0;
  for (const qt of qNonGeneric) {
    const ok = sTokens.some(st => {
      if (qt === st) return true;
      const dist = levenshtein(qt, st);
      return 1 - dist / Math.max(qt.length, st.length) >= 0.65;
    });
    if (ok) matchedNonGeneric++;
  }

  if (qNonGeneric.length > 0 && matchedNonGeneric === 0 && compactSim < 0.75) {
    return null;
  }

  if (finalScore >= 72 && (strongTokenMatches >= Math.min(2, qTokens.length) || compactSim >= 0.75)) {
    return {
      santri,
      score: Math.min(94, finalScore),
      kind: finalScore >= 86 ? 'partial' : 'fuzzy'
    };
  }

  if (finalScore >= 58 && matchedNonGeneric >= 1) {
    return {
      santri,
      score: finalScore,
      kind: 'fuzzy'
    };
  }

  return null;
}

function matchSingleQuery(query: string, allSantri: SantriRecord[], lineIndex: number): BulkMatchRow {
  const scored: CandidateScore[] = [];

  for (const s of allSantri) {
    const res = scoreSantriCandidate(query, s);
    if (res) scored.push(res);
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 5);
  const best = top[0];

  // Terima otomatis jika skor >= 68
  if (best && best.score >= 68) {
    return {
      lineIndex,
      query,
      matchKind: best.kind,
      score: best.score,
      santri: best.santri,
      alternatives: top
    };
  }

  return {
    lineIndex,
    query,
    matchKind: 'unmatched',
    score: best ? best.score : 0,
    santri: null,
    alternatives: top
  };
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
      const ids = browseSantriList.slice(0, 300).map(s => s.id);
      setSelectedSantriIds(ids);
      if (browseSantriList.length > 300) {
        showToast('Memilih 300 santri pertama yang tampil agar tetap ringan.', 'info');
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
              nextTags = [...selectedBulkTags];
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
        await supabase
          .from('santri')
          .update({
            asrama: entry.prevAsrama,
            kelas: entry.prevKelas
          })
          .eq('id', entry.santriId);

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
  ) => {
    const isChecked = selectedSantriIds.includes(santri.id);
    const currentTags = getSantriActiveTags(santri);
    const isEditing = editingSantriId === santri.id;
    const isSavingThis = savingIndividualId === santri.id;
    const meta = opts?.rowMeta;

    const filteredDraftTags = individualTagSearch.trim()
      ? availableTags.filter(t => t.toLowerCase().includes(individualTagSearch.trim().toLowerCase()))
      : availableTags;

    return (
      <div
        key={meta ? `row-${meta.lineIndex}-${santri.id}` : santri.id}
        className={`rounded-2xl border transition-all p-3 sm:p-3.5 ${
          isChecked
            ? 'bg-emerald-50/60 border-emerald-300 shadow-xs'
            : 'bg-white border-slate-200/90 hover:border-emerald-200'
        }`}
      >
        <div className="flex items-start gap-3">
          {/* Checkbox Seleksi Massal */}
          <label className="pt-0.5 shrink-0 cursor-pointer flex items-center" title={`Pilih ${santri.nama_lengkap} untuk tagging massal`}>
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => handleToggleSelectSantri(santri.id)}
              className="w-4 h-4 rounded border-slate-300 cursor-pointer"
              aria-label={`Pilih ${santri.nama_lengkap}`}
            />
          </label>

          {/* Info Santri & Tag Terpasang */}
          <div className="min-w-0 flex-1 space-y-2">
            {/* Baris Meta Pencarian Massal (jika dari pencarian massal) */}
            {meta && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-mono font-bold text-slate-400">#{meta.lineIndex + 1}</span>
                <span className="text-slate-500">
                  Dicari: <strong className="text-slate-700">{meta.query}</strong>
                </span>
                {meta.isManualOverride ? (
                  <span className="ui-badge ui-badge-sky">Dipilih Manual</span>
                ) : meta.matchKind === 'exact' ? (
                  <span className="ui-badge ui-badge-emerald">Cocok Persis</span>
                ) : meta.matchKind === 'partial' ? (
                  <span className="ui-badge ui-badge-sky">Cocok Sebagian ({meta.score}%)</span>
                ) : (
                  <span className="ui-badge ui-badge-amber">Mirip {meta.score}%</span>
                )}
              </div>
            )}

            {/* Identitas Santri */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                    {santri.nama_lengkap}
                  </h4>
                  {santri.jenis_kelamin && (
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border ${
                        santri.jenis_kelamin === 'Perempuan'
                          ? 'bg-pink-50 text-pink-700 border-pink-200'
                          : 'bg-sky-50 text-sky-700 border-sky-200'
                      }`}
                    >
                      {santri.jenis_kelamin === 'Perempuan' ? 'P' : 'L'}
                    </span>
                  )}
                  {santri.status && santri.status !== 'Aktif' && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                      {santri.status}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  {santri.nis ? `NIS: ${santri.nis}` : santri.kode_unik ? `Kode: ${santri.kode_unik}` : 'Santri Buku Induk'}
                  {santri.kelas ? ` · Kelas: ${santri.kelas}` : ''}
                </p>
              </div>

              {/* Aksi Individual & Tukar Kandidat (Pure Icon-Only) */}
              <div className="flex items-center gap-1.5 shrink-0">
                {meta && (
                  <IconButton
                    type="button"
                    onClick={() => {
                      setResolvingLineIndex(resolvingLineIndex === meta.lineIndex ? null : meta.lineIndex);
                      setManualPickQuery('');
                    }}
                    icon={<ArrowLeftRight className="w-3.5 h-3.5" />}
                    label="Ganti / Pilih Kandidat Santri Lain untuk Baris Ini"
                    variant={resolvingLineIndex === meta.lineIndex ? 'amber' : 'gray'}
                    size="sm"
                  />
                )}
                <IconButton
                  type="button"
                  onClick={() => handleOpenIndividualEditor(santri)}
                  disabled={isSavingThis}
                  icon={
                    isSavingThis ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isEditing ? (
                      <X className="w-3.5 h-3.5" />
                    ) : (
                      <Edit3 className="w-3.5 h-3.5" />
                    )
                  }
                  label={isEditing ? 'Tutup Editor Tag Individual' : `Edit Tag ${santri.nama_lengkap} Secara Individual`}
                  variant={isEditing ? 'dark' : 'emerald'}
                  size="sm"
                />
              </div>
            </div>

            {/* Daftar Tag Saat Ini (Bisa langsung dicopot 1-klik) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {currentTags.length === 0 ? (
                <span className="text-[11px] italic text-slate-400 bg-slate-50 border border-dashed border-slate-200 px-2.5 py-0.5 rounded-lg">
                  Belum memiliki tag
                </span>
              ) : (
                currentTags.map(tag => {
                  const isClassTag = /\d+/.test(tag);
                  return (
                    <span
                      key={tag}
                      className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-lg text-[11px] font-bold border ${
                        isClassTag
                          ? 'bg-emerald-800 text-white border-emerald-900'
                          : 'bg-teal-50 text-teal-900 border-teal-200'
                      }`}
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        disabled={isSavingThis}
                        onClick={() => handleQuickRemoveTagFromSantri(santri, tag)}
                        title={`Copot tag "${tag}" dari ${santri.nama_lengkap}`}
                        aria-label={`Copot tag ${tag} dari ${santri.nama_lengkap}`}
                        className={`p-0.5 rounded-md transition-colors ${
                          isClassTag
                            ? 'text-emerald-200 hover:bg-white/15 hover:text-white'
                            : 'text-teal-600 hover:bg-teal-200/70 hover:text-teal-950'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })
              )}
            </div>

            {/* Panel Tukar Kandidat (Jika dibuka pada baris hasil pencarian) */}
            {meta && resolvingLineIndex === meta.lineIndex && (
              <div className="mt-2 p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold text-amber-950 uppercase tracking-wide">
                    Ganti Santri untuk "{meta.query}"
                  </p>
                  <IconButton
                    type="button"
                    onClick={() => setResolvingLineIndex(null)}
                    icon={<X className="w-3.5 h-3.5" />}
                    label="Tutup Pilihan Kandidat"
                    variant="ghost"
                    size="sm"
                  />
                </div>

                {meta.alternatives.length > 1 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-bold text-amber-800">Kandidat Mirip:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {meta.alternatives.map(alt => (
                        <label
                          key={alt.santri.id}
                          onClick={() => handleAssignSantriToRow(meta.lineIndex, alt.santri)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                            alt.santri.id === santri.id
                              ? 'bg-amber-500 text-amber-950 border-amber-600'
                              : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          <span>{alt.santri.nama_lengkap}</span>
                          <span className="text-[10px] opacity-75">
                            ({alt.santri.kelas || 'Tanpa Kelas'} · {alt.score}%)
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={manualPickQuery}
                      onChange={e => setManualPickQuery(e.target.value)}
                      placeholder="Atau ketik nama/NIS santri dari seluruh database..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-amber-300 rounded-xl outline-none focus:border-emerald-500 font-medium"
                    />
                  </div>
                  {manualPickQuery.trim() && (
                    <div className="max-h-36 overflow-y-auto divide-y divide-amber-100 bg-white rounded-xl border border-amber-200">
                      {manualPickCandidates.length === 0 ? (
                        <p className="p-2.5 text-xs text-slate-400 text-center">Tidak ada santri yang cocok.</p>
                      ) : (
                        manualPickCandidates.map(cand => (
                          <div
                            key={cand.id}
                            onClick={() => handleAssignSantriToRow(meta.lineIndex, cand)}
                            className="px-3 py-1.5 hover:bg-emerald-50 cursor-pointer flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-bold text-slate-800 truncate">{cand.nama_lengkap}</span>
                            <span className="text-[11px] text-slate-500 shrink-0">
                              {cand.kelas || 'Tanpa Kelas'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Panel Inline Tagging Individual */}
            {isEditing && (
              <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-emerald-200 space-y-2.5 animate-in fade-in duration-150">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                    <Tag className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Atur Tag Individual: {santri.nama_lengkap}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <IconButton
                      type="button"
                      onClick={() => setEditingSantriId(null)}
                      icon={<X className="w-3.5 h-3.5" />}
                      label="Batal Edit Tag Individual"
                      variant="gray"
                      size="sm"
                    />
                    <IconButton
                      type="button"
                      disabled={isSavingThis}
                      onClick={() => handleSaveIndividualTags(santri)}
                      icon={isSavingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                      label="Simpan Perubahan Tag Santri Ini"
                      variant="emerald"
                      size="sm"
                    />
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={individualTagSearch}
                    onChange={e => setIndividualTagSearch(e.target.value)}
                    placeholder="Filter tag manajemen label..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-medium"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-1 scrollbar-thin">
                  {filteredDraftTags.map(tag => {
                    const active = individualTagsDraft.some(t => t.toLowerCase() === tag.toLowerCase());
                    return (
                      <label
                        key={tag}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer select-none transition-all ${
                          active
                            ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={active}
                          onChange={() => handleToggleIndividualDraftTag(tag)}
                        />
                        {active ? (
                          <Check className="w-3 h-3 text-emerald-300 shrink-0" />
                        ) : (
                          <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{tag}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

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

        {/* =============================================================== */}
        {/* KOLOM KANAN (5 KOLOM): SEMUA TAG MANAJEMEN LABEL & AKSI MASSAL   */}
        {/* =============================================================== */}
        <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-4">
          <div className="ui-card p-4 space-y-4">
            {/* Header Panel Tag */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <Tags className="w-4 h-4 text-emerald-700" />
                  Semua Tag Manajemen Label ({availableTags.length})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Klik satu atau beberapa tag untuk diterapkan secara massal ke santri tercentang.
                </p>
              </div>

              {selectedBulkTags.length > 0 && (
                <IconButton
                  type="button"
                  onClick={() => setSelectedBulkTags([])}
                  icon={<X className="w-3.5 h-3.5" />}
                  label="Kosongkan Tag Terpilih"
                  badge={selectedBulkTags.length}
                  badgeColor="bg-emerald-700"
                  variant="gray"
                  size="sm"
                />
              )}
            </div>

            {/* Pencarian Tag */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tagSearch}
                onChange={e => setTagSearch(e.target.value)}
                placeholder="Cari tag di Manajemen Label..."
                className="ui-input pl-9 pr-8 py-2 text-xs"
              />
              {tagSearch && (
                <button
                  type="button"
                  onClick={() => setTagSearch('')}
                  title="Hapus kata kunci tag"
                  aria-label="Hapus kata kunci tag"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Daftar Semua Tag (Terkelompok: Kelas & Asrama/Lainnya) */}
            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                Memuat daftar tag...
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[38vh] overflow-y-auto pr-1 scrollbar-thin">
                {/* Grup 1: Tag Kelas / Tingkat */}
                {classTags.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-900">
                      Tag Kelas &amp; Tingkat ({classTags.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {classTags.map(tag => {
                        const isSelected = selectedBulkTags.includes(tag);
                        const totalCount = tagCounts.get(tag) || 0;
                        const coveredCount = selectedTagCoverage.get(tag) || 0;
                        return (
                          <label
                            key={tag}
                            title={`${tag} · Total ${totalCount} santri${
                              selectedSantriIds.length > 0
                                ? ` (${coveredCount}/${selectedSantriIds.length} santri terpilih sudah memiliki tag ini)`
                                : ''
                            }`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer select-none transition-all ${
                              isSelected
                                ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs ring-2 ring-emerald-500/25'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={isSelected}
                              onChange={() => handleToggleBulkTag(tag)}
                            />
                            {isSelected ? (
                              <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            ) : (
                              <Tag className="w-3 h-3 text-emerald-600/70 shrink-0" />
                            )}
                            <span>{tag}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded-md font-extrabold ${
                                isSelected ? 'bg-white/15 text-emerald-100' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {totalCount}
                            </span>
                            {coveredCount > 0 && (
                              <span
                                className={`text-[10px] px-1 py-0.2 rounded-md font-black ${
                                  isSelected ? 'bg-amber-400 text-emerald-950' : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                ✓{coveredCount}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Grup 2: Tag Asrama / Program / Lainnya */}
                {otherTags.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-teal-900">
                      Tag Asrama, Program &amp; Lainnya ({otherTags.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {otherTags.map(tag => {
                        const isSelected = selectedBulkTags.includes(tag);
                        const totalCount = tagCounts.get(tag) || 0;
                        const coveredCount = selectedTagCoverage.get(tag) || 0;
                        return (
                          <label
                            key={tag}
                            title={`${tag} · Total ${totalCount} santri${
                              selectedSantriIds.length > 0
                                ? ` (${coveredCount}/${selectedSantriIds.length} santri terpilih sudah memiliki tag ini)`
                                : ''
                            }`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer select-none transition-all ${
                              isSelected
                                ? 'bg-teal-800 text-white border-teal-900 shadow-xs ring-2 ring-teal-500/25'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-teal-50 hover:border-teal-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={isSelected}
                              onChange={() => handleToggleBulkTag(tag)}
                            />
                            {isSelected ? (
                              <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            ) : (
                              <Tag className="w-3 h-3 text-teal-600/70 shrink-0" />
                            )}
                            <span>{tag}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded-md font-extrabold ${
                                isSelected ? 'bg-white/15 text-teal-100' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {totalCount}
                            </span>
                            {coveredCount > 0 && (
                              <span
                                className={`text-[10px] px-1 py-0.2 rounded-md font-black ${
                                  isSelected ? 'bg-amber-400 text-teal-950' : 'bg-teal-100 text-teal-800'
                                }`}
                              >
                                ✓{coveredCount}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {filteredAvailableTags.length === 0 && (
                  <p className="text-center text-xs text-slate-400 py-4 font-semibold">
                    Tidak ada tag yang cocok dengan "{tagSearch}".
                  </p>
                )}
              </div>
            )}

            {/* Form Buat Label Baru Langsung ke Manajemen Label */}
            <form onSubmit={handleCreateNewLabel} className="pt-3 border-t border-slate-100 flex items-center gap-2">
              <input
                type="text"
                value={newLabelInput}
                onChange={e => setNewLabelInput(e.target.value)}
                placeholder="+ Buat tag baru ke Manajemen Label..."
                className="ui-input py-2 text-xs flex-1"
              />
              <IconButton
                type="submit"
                disabled={!newLabelInput.trim()}
                icon={<Plus className="w-4 h-4" />}
                label="Tambahkan Label Baru ke Manajemen Label"
                variant="emerald"
                size="sm"
              />
            </form>

            {/* Pengaturan Mode Aksi Massal */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
                Mode Aksi Tagging Massal
              </p>

              <div className="grid grid-cols-3 gap-2">
                <label
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center cursor-pointer transition-all select-none ${
                    bulkActionMode === 'add'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="bulkActionMode"
                    className="sr-only"
                    checked={bulkActionMode === 'add'}
                    onChange={() => setBulkActionMode('add')}
                  />
                  <Plus className={`w-4 h-4 ${bulkActionMode === 'add' ? 'text-emerald-700' : 'text-slate-400'}`} />
                  <span className="text-[11px] font-extrabold">Tambah</span>
                </label>

                <label
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center cursor-pointer transition-all select-none ${
                    bulkActionMode === 'remove'
                      ? 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-500/20'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="bulkActionMode"
                    className="sr-only"
                    checked={bulkActionMode === 'remove'}
                    onChange={() => setBulkActionMode('remove')}
                  />
                  <Minus className={`w-4 h-4 ${bulkActionMode === 'remove' ? 'text-rose-600' : 'text-slate-400'}`} />
                  <span className="text-[11px] font-extrabold">Copot</span>
                </label>

                <label
                  className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center cursor-pointer transition-all select-none ${
                    bulkActionMode === 'replace'
                      ? 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-500/20'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="bulkActionMode"
                    className="sr-only"
                    checked={bulkActionMode === 'replace'}
                    onChange={() => setBulkActionMode('replace')}
                  />
                  <Replace className={`w-4 h-4 ${bulkActionMode === 'replace' ? 'text-amber-700' : 'text-slate-400'}`} />
                  <span className="text-[11px] font-extrabold">Ganti Total</span>
                </label>
              </div>

              {/* Opsi Pintar Tag Kelas */}
              {bulkActionMode === 'add' && (
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer text-[11px] text-slate-600 font-medium">
                  <input
                    type="checkbox"
                    checked={autoReplaceGradeTag}
                    onChange={e => setAutoReplaceGradeTag(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    Otomatis gantikan tag kelas lama jika menambah tag kelas baru (menjaga 1 santri tetap 1 tingkat kelas).
                  </span>
                </label>
              )}

              {/* Ringkasan Eksekusi + Tombol Terapkan */}
              <div className="p-3 rounded-2xl bg-slate-900 text-white flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wide">
                    {bulkActionMode === 'add'
                      ? 'Tambahkan Tag Massal'
                      : bulkActionMode === 'remove'
                        ? 'Copot Tag Massal'
                        : 'Ganti Seluruh Tag Massal'}
                  </p>
                  <p className="text-xs text-slate-200 leading-snug">
                    {selectedSantriIds.length === 0 || selectedBulkTags.length === 0 ? (
                      <span className="text-slate-400">
                        Pilih santri ({selectedSantriIds.length}) &amp; pilih tag ({selectedBulkTags.length})
                      </span>
                    ) : (
                      <>
                        <strong>{selectedBulkTags.join(', ')}</strong> →{' '}
                        <strong className="text-emerald-300">{selectedSantriIds.length} santri</strong>
                      </>
                    )}
                  </p>
                </div>

                <IconButton
                  type="button"
                  onClick={handleApplyBulkTagging}
                  disabled={isApplyingBulk || selectedSantriIds.length === 0 || selectedBulkTags.length === 0}
                  icon={
                    isApplyingBulk ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : bulkActionMode === 'remove' ? (
                      <Minus className="w-5 h-5" />
                    ) : bulkActionMode === 'replace' ? (
                      <Replace className="w-5 h-5" />
                    ) : (
                      <Check className="w-5 h-5" />
                    )
                  }
                  label={
                    bulkActionMode === 'add'
                      ? `Terapkan: Tambah ${selectedBulkTags.length} Tag ke ${selectedSantriIds.length} Santri`
                      : bulkActionMode === 'remove'
                        ? `Terapkan: Copot ${selectedBulkTags.length} Tag dari ${selectedSantriIds.length} Santri`
                        : `Terapkan: Ganti Seluruh Tag pada ${selectedSantriIds.length} Santri`
                  }
                  badge={selectedSantriIds.length > 0 && selectedBulkTags.length > 0 ? selectedSantriIds.length : null}
                  badgeColor={bulkActionMode === 'remove' ? 'bg-rose-600' : 'bg-amber-500'}
                  variant={bulkActionMode === 'remove' ? 'rose' : bulkActionMode === 'replace' ? 'amber' : 'emerald'}
                  size="lg"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
