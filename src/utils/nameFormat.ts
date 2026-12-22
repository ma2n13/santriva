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

  // 2. Levenshtein whole string ketat (hanya nama panjang >= 8 karakter & selisih <= 12%)
  if (cTarget.length >= 8) {
    const maxLev = cTarget.length > 16 ? 2 : 1;
    const closeMatches = candidates.filter(c => {
      const cm = normalizeName(String(c[nameKey]));
      if (cm.length < 8) return false;
      const dist = levenshtein(cm, cTarget);
      return dist <= maxLev && dist / Math.max(cm.length, cTarget.length) <= 0.12;
    });
    if (closeMatches.length === 1) return closeMatches[0];
  }

  // 3. Word token matching KETAT (dua arah: kedua pihak tidak boleh memiliki kata signifikan yang berbeda)
  const tWords = targetName.toLowerCase().replace(/['`’,-]/g, '').split(/\s+/).filter(Boolean);
  const tFull = tWords.filter(w => w.replace('.', '').length >= 3);
  const commonWords = new Set(['muhammad', 'muhamad', 'mohammad', 'mohamad', 'ahmad', 'achmad', 'akhmad', 'bin', 'binti', 'al', 'as', 'an', 'nur', 'siti', 'putri', 'putra']);
  const tSignificant = tFull.filter(w => !commonWords.has(w));

  let bestCandidate: T | null = null;
  let highestScore = 0;

  for (const c of candidates) {
    const cWords = String(c[nameKey]).toLowerCase().replace(/['`’,-]/g, '').split(/\s+/).filter(Boolean);
    const cFull = cWords.filter(w => w.replace('.', '').length >= 3);
    const cSignificant = cFull.filter(w => !commonWords.has(w));

    // Harus memiliki jumlah kata penuh yang sebanding (mencegah "Ahmad Munir" cocok dengan "Ahmad Aniq Munir")
    if (Math.abs(tFull.length - cFull.length) > 1) continue;

    // Hitung kata-kata yang cocok (identik atau beda <= 1 huruf pada kata >= 5 huruf)
    const tokenMatches = (a: string, b: string) =>
      a === b || (a.length >= 5 && b.length >= 5 && levenshtein(a, b) <= 1);

    let matchedFull = 0;
    for (const tw of tFull) {
      if (cFull.some(cw => tokenMatches(cw, tw))) {
        matchedFull++;
      }
    }

    // Minimal 2 kata penuh dan minimal 1 kata signifikan harus cocok
    if (matchedFull < 2) continue;
    const matchedSignificant = tSignificant.filter(tw => cSignificant.some(cw => tokenMatches(cw, tw))).length;
    if (tSignificant.length > 0 && matchedSignificant === 0) continue;

    // Pemeriksaan DUA ARAH: setiap kata signifikan di target HARUS ada di candidate, DAN sebaliknya
    const allTSigInC = tSignificant.every(tw =>
      cWords.some(cw => {
        const cleanCw = cw.replace('.', '');
        return tokenMatches(cleanCw, tw) || (cleanCw.length === 1 && tw.startsWith(cleanCw));
      })
    );
    const allCSigInT = cSignificant.every(cw =>
      tWords.some(tw => {
        const cleanTw = tw.replace('.', '');
        return tokenMatches(cleanTw, cw) || (cleanTw.length === 1 && cw.startsWith(cleanTw));
      })
    );

    if (!allTSigInC || !allCSigInT) {
      continue;
    }

    const score = matchedFull / Math.max(tFull.length, cFull.length);
    if (score >= 0.75 && score > highestScore) {
      highestScore = score;
      bestCandidate = c;
    }
  }

  return bestCandidate;
}
