import { normalizeName, levenshtein } from './nameFormat';
import { isLabelActive, sortLabels } from '../services/labelService';

export interface SantriRecord {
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

export interface BayarSantriRecord {
  id: string;
  name: string;
  tag: string | null;
  phone: string | null;
  kode_unik: string | null;
}

export type MatchKind = 'exact' | 'partial' | 'fuzzy' | 'unmatched';
export type BulkActionMode = 'add' | 'remove' | 'replace';
export type ResultFilter = 'all' | 'matched' | 'fuzzy' | 'unmatched';

export interface CandidateScore {
  santri: SantriRecord;
  score: number;
  kind: Exclude<MatchKind, 'unmatched'>;
}

export interface BulkMatchRow {
  lineIndex: number;
  query: string;
  matchKind: MatchKind;
  score: number;
  santri: SantriRecord | null;
  alternatives: CandidateScore[];
  isManualOverride?: boolean;
}

export interface UndoEntry {
  santriId: string;
  nama: string;
  prevAsrama: string;
  prevKelas: string | null;
  prevBayarId: string | null;
  prevBayarTag: string | null;
}

export interface UndoBatch {
  label: string;
  timestamp: string;
  entries: UndoEntry[];
}

// =========================================================================
// UTILITAS NORMALISASI & PARSING TAG (SELARAS DENGAN MANAJEMEN LABEL)
// =========================================================================

export function formatSingleTag(raw: string): string {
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

export function parseRawTagList(tagStr?: string | null): string[] {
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

export function normalizeKelasToTag(kelas?: string | null): string | null {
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
export function getSantriActiveTags(santri: SantriRecord): string[] {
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

export function parseBulkInputLines(rawText: string): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];

  rawText.split(/\r?\n/).forEach(line => {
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

export function phoneticNormalize(str: string): string {
  let s = normalizeName(str);
  if (!s) return '';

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

export function scoreSantriCandidate(query: string, santri: SantriRecord): CandidateScore | null {
  const qRaw = query.trim().toLowerCase();
  const qNorm = normalizeName(query);
  if (!qNorm) return null;

  const sNorm = normalizeName(santri.nama_lengkap);
  if (!sNorm) return null;

  if (
    sNorm === qNorm ||
    (santri.nis && santri.nis.toLowerCase() === qRaw) ||
    (santri.nisn && santri.nisn.toLowerCase() === qRaw) ||
    (santri.kode_unik && santri.kode_unik.toLowerCase() === qRaw)
  ) {
    return { santri, score: 100, kind: 'exact' };
  }

  const qCompact = qNorm.replace(/\s+/g, '');
  const sCompact = sNorm.replace(/\s+/g, '');
  if (qCompact === sCompact) {
    return { santri, score: 98, kind: 'exact' };
  }

  const qPhon = phoneticNormalize(query);
  const sPhon = phoneticNormalize(santri.nama_lengkap);
  const qPhonCompact = qPhon.replace(/\s+/g, '');
  const sPhonCompact = sPhon.replace(/\s+/g, '');

  if (qPhon === sPhon || qPhonCompact === sPhonCompact) {
    return { santri, score: 96, kind: 'exact' };
  }

  if (sNorm.includes(qNorm) || (qNorm.length >= 5 && qNorm.includes(sNorm))) {
    const ratio = Math.min(qNorm.length, sNorm.length) / Math.max(qNorm.length, sNorm.length);
    return { santri, score: Math.round(86 + ratio * 10), kind: 'partial' };
  }
  if (sPhonCompact.includes(qPhonCompact) && qPhonCompact.length >= 5) {
    const ratio = qPhonCompact.length / Math.max(sPhonCompact.length, 1);
    return { santri, score: Math.round(82 + ratio * 10), kind: 'partial' };
  }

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

  const lengthRatio = Math.min(qTokens.length, sTokens.length) / Math.max(qTokens.length, sTokens.length);
  const combined = Math.max(
    compactSim * 100,
    (avgTokenSim * 0.72 + compactSim * 0.18 + lengthRatio * 0.1) * 100
  );

  const finalScore = Math.round(combined);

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
      kind: finalScore >= 86 ? 'partial' : 'fuzzy',
    };
  }

  if (finalScore >= 58 && matchedNonGeneric >= 1) {
    return {
      santri,
      score: finalScore,
      kind: 'fuzzy',
    };
  }

  return null;
}

export function matchSingleQuery(query: string, allSantri: SantriRecord[], lineIndex: number): BulkMatchRow {
  const scored: CandidateScore[] = [];

  for (const s of allSantri) {
    const res = scoreSantriCandidate(query, s);
    if (res) scored.push(res);
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 5);
  const best = top[0];

  if (best && best.score >= 68) {
    return {
      lineIndex,
      query,
      matchKind: best.kind,
      score: best.score,
      santri: best.santri,
      alternatives: top,
    };
  }

  return {
    lineIndex,
    query,
    matchKind: 'unmatched',
    score: best ? best.score : 0,
    santri: null,
    alternatives: top,
  };
}
