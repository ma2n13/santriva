export const ALL_SANTRIVA_CLASSES = [
  'Kelas 7 PUTRA', 'Kelas 7 PUTRI',
  'Kelas 8 PUTRA', 'Kelas 8 PUTRI',
  'Kelas 9 PUTRA', 'Kelas 9 PUTRI',
  'Kelas 10 PUTRA', 'Kelas 10 PUTRI',
  'Kelas 11 PUTRA', 'Kelas 11 PUTRI',
  'Kelas 12 PUTRA', 'Kelas 12 PUTRI'
] as const;

export type SantrivaClass = (typeof ALL_SANTRIVA_CLASSES)[number];

/**
 * Memetakan kelas dari jadwal (yang mungkin berbentuk angka romawi atau umum seperti VII, VIII, IX A)
 * ke daftar kelas baku Santriva (Kelas 7 PUTRA, Kelas 7 PUTRI, dst)
 */
export function mapJadwalClassToSantrivaClasses(jadwalClass: string): string[] {
  const clean = (jadwalClass || '').trim();
  const lower = clean.toLowerCase();

  // Kelas 7
  if (lower.includes('7 putra') || lower.includes('7putra') || lower === 'vii a' || lower === '7a' || lower === 'kelas 7a') {
    return ['Kelas 7 PUTRA'];
  }
  if (lower.includes('7 putri') || lower.includes('7putri') || lower === 'vii b' || lower === '7b' || lower === 'kelas 7b') {
    return ['Kelas 7 PUTRI'];
  }
  if (lower === 'vii' || lower === '7' || lower === 'kelas 7') {
    return ['Kelas 7 PUTRA', 'Kelas 7 PUTRI'];
  }

  // Kelas 8
  if (lower.includes('8 putra') || lower.includes('8putra') || lower === 'viii a' || lower === '8a' || lower === 'kelas 8a') {
    return ['Kelas 8 PUTRA'];
  }
  if (lower.includes('8 putri') || lower.includes('8putri') || lower === 'viii b' || lower === '8b' || lower === 'kelas 8b') {
    return ['Kelas 8 PUTRI'];
  }
  if (lower === 'viii' || lower === '8' || lower === 'kelas 8') {
    return ['Kelas 8 PUTRA', 'Kelas 8 PUTRI'];
  }

  // Kelas 9
  if (lower.includes('9 putra') || lower.includes('9putra') || lower === 'ix a' || lower === '9a' || lower === 'kelas 9a' || lower === 'kelas 9 a') {
    return ['Kelas 9 PUTRA'];
  }
  if (lower.includes('9 putri') || lower.includes('9putri') || lower === 'ix b' || lower === '9b' || lower === 'kelas 9b' || lower === 'kelas 9 b') {
    return ['Kelas 9 PUTRI'];
  }
  if (lower === 'ix' || lower === '9' || lower === 'kelas 9') {
    return ['Kelas 9 PUTRA', 'Kelas 9 PUTRI'];
  }

  // Kelas 10
  if (lower.includes('10 putra') || lower.includes('10putra') || lower === 'x a' || lower === '10a' || lower === 'kelas 10a' || lower === 'kelas 10 a') {
    return ['Kelas 10 PUTRA'];
  }
  if (lower.includes('10 putri') || lower.includes('10putri') || lower === 'x b' || lower === '10b' || lower === 'kelas 10b' || lower === 'kelas 10 b') {
    return ['Kelas 10 PUTRI'];
  }
  if (lower === 'x' || lower === '10' || lower === 'kelas 10') {
    return ['Kelas 10 PUTRA', 'Kelas 10 PUTRI'];
  }

  // Kelas 11
  if (lower.includes('11 putra') || lower.includes('11putra') || lower === 'xi a' || lower === '11a' || lower === 'kelas 11a' || lower === 'kelas 11 a') {
    return ['Kelas 11 PUTRA'];
  }
  if (lower.includes('11 putri') || lower.includes('11putri') || lower === 'xi b' || lower === '11b' || lower === 'kelas 11b' || lower === 'kelas 11 b') {
    return ['Kelas 11 PUTRI'];
  }
  if (lower === 'xi' || lower === '11' || lower === 'kelas 11') {
    return ['Kelas 11 PUTRA', 'Kelas 11 PUTRI'];
  }

  // Kelas 12
  if (lower.includes('12 putra') || lower.includes('12putra') || lower === 'xii a' || lower === '12a' || lower === 'kelas 12a' || lower === 'kelas 12 a') {
    return ['Kelas 12 PUTRA'];
  }
  if (lower.includes('12 putri') || lower.includes('12putri') || lower === 'xii b' || lower === '12b' || lower === 'kelas 12b' || lower === 'kelas 12 b') {
    return ['Kelas 12 PUTRI'];
  }
  if (lower === 'xii' || lower === '12' || lower === 'kelas 12') {
    return ['Kelas 12 PUTRA', 'Kelas 12 PUTRI'];
  }

  if (lower.startsWith('kelas ')) {
    return [clean];
  }
  return [clean];
}

/**
 * Mendapatkan seluruh variasi nama kelas untuk query pencarian santri di Supabase
 * Misal 'Kelas 7 PUTRA' -> ['Kelas 7 PUTRA', 'Kelas 7A', '7A', 'VII A', '7 Putra']
 */
export function getEquivalentClassFilters(kelas: string): string[] {
  const clean = (kelas || '').trim();
  const lower = clean.toLowerCase();

  const set = new Set<string>();
  if (clean) set.add(clean);

  // Kelas 7
  if (lower.includes('7 putra') || lower.includes('7a') || lower === 'vii a' || lower === '7 a') {
    set.add('Kelas 7 PUTRA');
    set.add('Kelas 7A');
    set.add('7A');
    set.add('VII A');
    set.add('Kelas 7 Putra');
  } else if (lower.includes('7 putri') || lower.includes('7b') || lower === 'vii b' || lower === '7 b') {
    set.add('Kelas 7 PUTRI');
    set.add('Kelas 7B');
    set.add('7B');
    set.add('VII B');
    set.add('Kelas 7 Putri');
  } else if (lower === 'vii' || lower === 'kelas 7' || lower === '7') {
    set.add('Kelas 7 PUTRA');
    set.add('Kelas 7 PUTRI');
    set.add('Kelas 7A');
    set.add('Kelas 7B');
    set.add('Kelas 7');
    set.add('VII');
    set.add('7');
  }

  // Kelas 8
  else if (lower.includes('8 putra') || lower.includes('8a') || lower === 'viii a' || lower === '8 a') {
    set.add('Kelas 8 PUTRA');
    set.add('Kelas 8A');
    set.add('8A');
    set.add('VIII A');
    set.add('Kelas 8 Putra');
  } else if (lower.includes('8 putri') || lower.includes('8b') || lower === 'viii b' || lower === '8 b') {
    set.add('Kelas 8 PUTRI');
    set.add('Kelas 8B');
    set.add('8B');
    set.add('VIII B');
    set.add('Kelas 8 Putri');
  } else if (lower === 'viii' || lower === 'kelas 8' || lower === '8') {
    set.add('Kelas 8 PUTRA');
    set.add('Kelas 8 PUTRI');
    set.add('Kelas 8A');
    set.add('Kelas 8B');
    set.add('Kelas 8');
    set.add('VIII');
    set.add('8');
  }

  // Kelas 9
  else if (lower.includes('9 putra') || lower.includes('9a') || lower.includes('ix a') || lower === '9 a') {
    set.add('Kelas 9 PUTRA');
    set.add('Kelas 9A');
    set.add('9A');
    set.add('IX A');
    set.add('Kelas 9 Putra');
  } else if (lower.includes('9 putri') || lower.includes('9b') || lower.includes('ix b') || lower === '9 b') {
    set.add('Kelas 9 PUTRI');
    set.add('Kelas 9B');
    set.add('9B');
    set.add('IX B');
    set.add('Kelas 9 Putri');
  } else if (lower === 'ix' || lower === 'kelas 9' || lower === '9') {
    set.add('Kelas 9 PUTRA');
    set.add('Kelas 9 PUTRI');
    set.add('Kelas 9A');
    set.add('Kelas 9B');
    set.add('Kelas 9');
    set.add('IX');
    set.add('9');
  }

  // Kelas 10
  else if (lower.includes('10 putra') || lower.includes('10a') || lower === 'x a' || lower === '10 a') {
    set.add('Kelas 10 PUTRA');
    set.add('Kelas 10A');
    set.add('10A');
    set.add('X A');
    set.add('Kelas 10 Putra');
  } else if (lower.includes('10 putri') || lower.includes('10b') || lower === 'x b' || lower === '10 b') {
    set.add('Kelas 10 PUTRI');
    set.add('Kelas 10B');
    set.add('10B');
    set.add('X B');
    set.add('Kelas 10 Putri');
  } else if (lower === 'x' || lower === 'kelas 10' || lower === '10') {
    set.add('Kelas 10 PUTRA');
    set.add('Kelas 10 PUTRI');
    set.add('Kelas 10A');
    set.add('Kelas 10B');
    set.add('Kelas 10');
    set.add('X');
    set.add('10');
  }

  // Kelas 11
  else if (lower.includes('11 putra') || lower.includes('11a') || lower === 'xi a' || lower === '11 a') {
    set.add('Kelas 11 PUTRA');
    set.add('Kelas 11A');
    set.add('11A');
    set.add('XI A');
    set.add('Kelas 11 Putra');
  } else if (lower.includes('11 putri') || lower.includes('11b') || lower === 'xi b' || lower === '11 b') {
    set.add('Kelas 11 PUTRI');
    set.add('Kelas 11B');
    set.add('11B');
    set.add('XI B');
    set.add('Kelas 11 Putri');
  } else if (lower === 'xi' || lower === 'kelas 11' || lower === '11') {
    set.add('Kelas 11 PUTRA');
    set.add('Kelas 11 PUTRI');
    set.add('Kelas 11A');
    set.add('Kelas 11B');
    set.add('Kelas 11');
    set.add('XI');
    set.add('11');
  }

  // Kelas 12
  else if (lower.includes('12 putra') || lower.includes('12a') || lower === 'xii a' || lower === '12 a') {
    set.add('Kelas 12 PUTRA');
    set.add('Kelas 12A');
    set.add('12A');
    set.add('XII A');
    set.add('Kelas 12 Putra');
  } else if (lower.includes('12 putri') || lower.includes('12b') || lower === 'xii b' || lower === '12 b') {
    set.add('Kelas 12 PUTRI');
    set.add('Kelas 12B');
    set.add('12B');
    set.add('XII B');
    set.add('Kelas 12 Putri');
  } else if (lower === 'xii' || lower === 'kelas 12' || lower === '12') {
    set.add('Kelas 12 PUTRA');
    set.add('Kelas 12 PUTRI');
    set.add('Kelas 12A');
    set.add('Kelas 12B');
    set.add('Kelas 12');
    set.add('XII');
    set.add('12');
  }

  return Array.from(set);
}

/**
 * Memeriksa apakah suatu slot jadwal (misal kelas "VII", "VIII", "IX A", "Kelas 7 PUTRA")
 * berlaku untuk suatu kelas sasaran (misal "Kelas 7 PUTRA")
 */
export function isSlotMatchingClass(slotKelas: string | null | undefined, targetClass: string | null | undefined): boolean {
  if (!slotKelas || !targetClass) return false;
  const sClean = slotKelas.trim();
  const tClean = targetClass.trim();
  const tLower = tClean.toLowerCase();

  // 1. Cek langsung sama persis
  if (sClean.toLowerCase() === tLower) return true;

  // 2. Petakan slot kelas ke daftar kelas santriva
  const mapped = mapJadwalClassToSantrivaClasses(sClean);
  if (mapped.some(m => m.toLowerCase() === tLower)) return true;

  // 3. Cek apakah ada di equivalent class filters
  const eq = getEquivalentClassFilters(tClean);
  return eq.some(e => e.toLowerCase() === sClean.toLowerCase());
}
