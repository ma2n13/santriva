/**
 * Standarisasi Penulisan Nama Santri
 * Format standar: Title Case (contoh: "Ahmad Said", bukan "AHMAD SAID" atau "ahmad said")
 */
export function formatSantriName(str: string | null | undefined): string {
  if (!str) return '';
  
  return str
    .trim()
    .toLowerCase()
    // Kapitalisasi huruf pertama kata, setelah spasi, tanda hubung, garis miring, atau kurung
    .replace(/(?:^|[\s\-/()])(['`’]?[a-z])/g, match => match.toUpperCase())
    // Penanganan apostrof internal nama Arab (cth: Ma'arif, Syifa'ul, Syafi'i)
    .replace(/(['`’])([a-z])/g, (_, p1, p2) => p1 + p2.toLowerCase())
    // Standarisasi partikel nama Arab (Al- / As- / Az- dll)
    .replace(/\bAl-([a-z])/g, (_, chr) => `Al-${chr.toUpperCase()}`)
    .replace(/\bAs-([a-z])/g, (_, chr) => `As-${chr.toUpperCase()}`)
    .replace(/\bAz-([a-z])/g, (_, chr) => `Az-${chr.toUpperCase()}`)
    .replace(/\s+/g, ' ');
}

/**
 * Normalisasi nama untuk perbandingan kesamaan / pencarian duplikat
 */
export function normalizeName(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/['`’.,-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Jarak Levenshtein untuk mengukur selisih karakter antar-nama
 */
export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  const d: number[][] = [];
  for (let i = 0; i <= m; i++) d[i] = [i];
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] : Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + 1);
    }
  }
  return d[m][n];
}

/**
 * Mencari kecocokan terbaik antar nama (fuzzy match)
 * Menangani variasi ejaan umum santri (contoh: Joandistira vs Juandistira, Achmad vs Ahmad, dll.)
 */
export function findBestFuzzyMatch<T>(
  targetName: string | null | undefined,
  candidates: T[],
  nameKey: keyof T = 'name' as keyof T
): T | null {
  if (!targetName || !candidates || candidates.length === 0) return null;
  const cTarget = normalizeName(targetName);
  if (!cTarget) return null;

  // 1. Exact normalized match
  const exact = candidates.find(c => normalizeName(String(c[nameKey])) === cTarget);
  if (exact) return exact;

  // 2. Levenshtein whole string (toleransi variasi ejaan 1-3 karakter tergantung panjang kata)
  const maxLev = cTarget.length > 14 ? 3 : (cTarget.length > 8 ? 2 : 1);
  const close = candidates.find(c => {
    const cm = normalizeName(String(c[nameKey]));
    return cm.length > 4 && levenshtein(cm, cTarget) <= maxLev;
  });
  if (close) return close;

  // 3. Word token matching
  const tWords = targetName.toLowerCase().replace(/['`’,-]/g, '').split(/\s+/).filter(Boolean);
  const tFull = tWords.filter(w => w.replace('.', '').length >= 3);

  let bestCandidate: T | null = null;
  let highestScore = 0;

  for (const c of candidates) {
    const cWords = String(c[nameKey]).toLowerCase().replace(/['`’,-]/g, '').split(/\s+/).filter(Boolean);
    const cFull = cWords.filter(w => w.replace('.', '').length >= 3);

    // Hitung kata-kata yang cocok (identik atau beda <= 1 huruf)
    let matchedFull = 0;
    for (const tw of tFull) {
      if (cFull.some(cw => cw === tw || (cw.length >= 4 && tw.length >= 4 && levenshtein(cw, tw) <= 1))) {
        matchedFull++;
      }
    }

    // Minimal 2 kata penuh harus cocok
    if (matchedFull < 2) continue;

    // Deteksi kata signifikan yang saling bertentangan
    const commonWords = ['muhammad', 'ahmad', 'bin', 'binti', 'al', 'as', 'an', 'nur'];
    const tSignificant = tFull.filter(w => !commonWords.includes(w));
    const cSignificant = cFull.filter(w => !commonWords.includes(w));

    let hasUnmatchedSignificant = false;
    for (const tw of tSignificant) {
      const foundInCandidate = cWords.some(cw => {
        const cleanCw = cw.replace('.', '');
        return cleanCw === tw || (cleanCw.length === 1 && tw.startsWith(cleanCw)) || (cleanCw.length >= 4 && levenshtein(cleanCw, tw) <= 1);
      });
      if (!foundInCandidate && cSignificant.length > 0) {
        hasUnmatchedSignificant = true;
      }
    }

    if (hasUnmatchedSignificant && matchedFull < tFull.length) {
      continue;
    }

    const score = matchedFull / Math.max(tFull.length, cFull.length);
    if (score > highestScore) {
      highestScore = score;
      bestCandidate = c;
    }
  }

  return bestCandidate;
}
