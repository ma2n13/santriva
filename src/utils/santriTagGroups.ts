import type { SupabaseClient } from '@supabase/supabase-js';

export type SantriTagGroupKey = 'putra' | 'putri_lor' | 'putri_kidul';

export interface SantriTagGroupDef {
  key: SantriTagGroupKey;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  checkboxActiveClass: string;
}

export const SANTRI_TAG_GROUPS: SantriTagGroupDef[] = [
  {
    key: 'putra',
    label: 'Putra',
    shortLabel: 'Putra',
    description: 'Semua yang tag-nya mengandung kata Putra',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    checkboxActiveClass: 'bg-sky-50 border-sky-400 text-sky-900'
  },
  {
    key: 'putri_lor',
    label: 'Putri Lor (Banat Pusat)',
    shortLabel: 'Putri Lor',
    description: 'Tag Putri Lor / Banat Pusat',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    checkboxActiveClass: 'bg-emerald-50 border-emerald-400 text-emerald-900'
  },
  {
    key: 'putri_kidul',
    label: 'Putri Kidul',
    shortLabel: 'Putri Kidul',
    description: 'Tag Putri Kidul',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    checkboxActiveClass: 'bg-amber-50 border-amber-400 text-amber-900'
  }
];

const VALID_GROUP_KEYS: SantriTagGroupKey[] = ['putra', 'putri_lor', 'putri_kidul'];

export function isValidTagGroupKey(val: string): val is SantriTagGroupKey {
  return (VALID_GROUP_KEYS as string[]).includes(val);
}

/**
 * Mencocokkan array/string tag (asrama, kelas, label) ke 3 kelompok baku:
 * - putra: semua yang tag-nya ada kata "putra"
 * - putri_lor: "putri lor" atau "banat pusat"
 * - putri_kidul: "putri kidul"
 */
export function extractTagGroupsFromStrings(rawValues: Array<string | null | undefined>): SantriTagGroupKey[] {
  const combined = rawValues
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(', ')
    .toLowerCase();

  if (!combined) return ['putra'];

  const matched: SantriTagGroupKey[] = [];

  const isPutriKidul = combined.includes('putri kidul') || combined.includes('kidul');
  const isPutriLor = combined.includes('putri lor') || combined.includes('banat pusat') || combined.includes('banat');
  const hasPutri = combined.includes('putri') || combined.includes('perempuan') || isPutriLor || isPutriKidul;
  const hasPutra = combined.includes('putra') || combined.includes('laki') || (!hasPutri && !isPutriKidul && !isPutriLor);

  if (hasPutra) {
    matched.push('putra');
  }
  if (isPutriKidul) {
    matched.push('putri_kidul');
  }
  if (isPutriLor || (hasPutri && !isPutriKidul)) {
    matched.push('putri_lor');
  }

  if (matched.length === 0) {
    matched.push('putra');
  }

  return Array.from(new Set(matched));
}

/**
 * Mengambil kelompok tag (putra / putri_lor / putri_kidul) yang dimiliki seorang santri
 */
export function getSantriTagGroups(
  santri?: {
    asrama?: string | null;
    kelas?: string | null;
    tag?: string | null;
    tags?: string[] | null;
    labels?: string[] | null;
    jenis_kelamin?: string | null;
  } | null
): SantriTagGroupKey[] {
  if (!santri) return [];
  const explicitTags: Array<string | null | undefined> = [
    santri.asrama,
    santri.kelas,
    santri.tag,
    ...(Array.isArray(santri.tags) ? santri.tags : []),
    ...(Array.isArray(santri.labels) ? santri.labels : [])
  ];
  const explicitCombined = explicitTags
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(', ')
    .toLowerCase();
  const hasExplicitGenderTag =
    explicitCombined.includes('putra') ||
    explicitCombined.includes('putri') ||
    explicitCombined.includes('kidul') ||
    explicitCombined.includes('putri lor') ||
    explicitCombined.includes('banat');

  const rawList = hasExplicitGenderTag
    ? explicitTags
    : [...explicitTags, santri.jenis_kelamin];
  return extractTagGroupsFromStrings(rawList);
}

export function doesSantriMatchTagGroup(
  santri: Parameters<typeof getSantriTagGroups>[0],
  group: SantriTagGroupKey
): boolean {
  return getSantriTagGroups(santri).includes(group);
}

// =========================================================================
// PERSISTENSI TARGET TAGS PADA master_jenis
// Mendukung kolom target_tags (jika migrasi sudah dijalankan)
// sekaligus fallback otomatis ke kolom tipe ('Pelanggaran|tags:...')
// agar langsung berfungsi & tersimpan di Supabase lintas perangkat.
// =========================================================================

const TIPE_TAG_PREFIX = 'Pelanggaran|tags:';

export function encodeTargetTagsInTipe(tags: SantriTagGroupKey[]): string {
  const unique = Array.from(new Set(tags.filter(isValidTagGroupKey)));
  if (unique.length === 0) return 'Pelanggaran';
  return `${TIPE_TAG_PREFIX}${unique.join(',')}`;
}

export function parseTargetTagsFromTipe(tipe?: string | null): SantriTagGroupKey[] {
  if (!tipe || typeof tipe !== 'string') return [];
  const idx = tipe.indexOf('|tags:');
  if (idx === -1) return [];
  const raw = tipe.slice(idx + '|tags:'.length).trim();
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(isValidTagGroupKey)
    )
  );
}

/**
 * Membaca daftar target tag dari satu baris master_jenis.
 * Jika kosong ([]), berarti kegiatan berlaku untuk semua santri.
 */
export function getJenisTargetTags(jenis?: { target_tags?: string[] | null; tipe?: string | null } | null): SantriTagGroupKey[] {
  if (!jenis) return [];
  if (Array.isArray(jenis.target_tags) && jenis.target_tags.length > 0) {
    return Array.from(
      new Set(
        jenis.target_tags
          .map(t => String(t || '').trim().toLowerCase())
          .filter(isValidTagGroupKey)
      )
    );
  }
  return parseTargetTagsFromTipe(jenis.tipe);
}

/**
 * Mengecek apakah suatu master_jenis berlaku untuk kumpulan tag group tertentu.
 * - Jika kegiatan tidak memiliki target_tags (kosong) -> berlaku untuk semua (true).
 * - Jika targetGroupContext kosong -> tidak membatasi (true).
 * - Jika keduanya ada -> minimal 1 tag cocok.
 */
export function doesJenisMatchTagGroups(
  jenis: { target_tags?: string[] | null; tipe?: string | null },
  contextGroups: SantriTagGroupKey[]
): boolean {
  const jenisTags = getJenisTargetTags(jenis);
  if (jenisTags.length === 0) return true;
  if (!contextGroups || contextGroups.length === 0) return true;
  return jenisTags.some(t => contextGroups.includes(t));
}

/**
 * Memfilter daftar master_jenis yang relevan untuk seorang santri.
 * Opsional: selalu sertakan jenis yang sudah punya riwayat log (existingLogs) agar catatan lama tidak hilang.
 */
export function filterJenisForSantri<T extends { id: string; nama: string; target_tags?: string[] | null; tipe?: string | null }>(
  allJenis: T[],
  santri?: Parameters<typeof getSantriTagGroups>[0],
  existingLogs?: Array<{ jenis_id?: string | null; master_jenis?: { id?: string; nama?: string } | null }>
): T[] {
  const santriGroups = getSantriTagGroups(santri);
  const loggedIds = new Set<string>();
  const loggedNames = new Set<string>();
  if (existingLogs && existingLogs.length > 0) {
    existingLogs.forEach(l => {
      if (l.jenis_id) loggedIds.add(l.jenis_id);
      if (l.master_jenis?.id) loggedIds.add(l.master_jenis.id);
      if (l.master_jenis?.nama) loggedNames.add(l.master_jenis.nama.toLowerCase().trim());
    });
  }

  return allJenis.filter(j => {
    if (loggedIds.has(j.id) || loggedNames.has(j.nama.toLowerCase().trim())) {
      return true;
    }
    return doesJenisMatchTagGroups(j, santriGroups);
  });
}

/**
 * Menyimpan master_jenis baru ke Supabase dengan dukungan kolom target_tags & fallback kolom tipe.
 */
export async function insertMasterJenisWithTags(
  client: SupabaseClient,
  nama: string,
  targetTags: SantriTagGroupKey[]
) {
  const cleanTags = Array.from(new Set(targetTags.filter(isValidTagGroupKey)));
  const encodedTipe = encodeTargetTagsInTipe(cleanTags);

  const attempt1 = await client
    .from('master_jenis')
    .insert([{ nama: nama.trim(), target_tags: cleanTags, tipe: encodedTipe }])
    .select()
    .single();

  if (!attempt1.error) {
    return { data: { ...attempt1.data, target_tags: cleanTags }, error: null };
  }

  if (attempt1.error.message?.toLowerCase().includes('target_tags')) {
    const attempt2 = await client
      .from('master_jenis')
      .insert([{ nama: nama.trim(), tipe: encodedTipe }])
      .select()
      .single();

    if (!attempt2.error && attempt2.data) {
      return { data: { ...attempt2.data, target_tags: cleanTags }, error: null };
    }
    return attempt2;
  }

  return attempt1;
}

/**
 * Memperbarui nama dan/atau target_tags pada master_jenis dengan fallback aman.
 */
export async function updateMasterJenisWithTags(
  client: SupabaseClient,
  id: string,
  payload: { nama?: string; targetTags: SantriTagGroupKey[] }
) {
  const cleanTags = Array.from(new Set(payload.targetTags.filter(isValidTagGroupKey)));
  const encodedTipe = encodeTargetTagsInTipe(cleanTags);

  const fullPatch: Record<string, any> = {
    target_tags: cleanTags,
    tipe: encodedTipe
  };
  if (payload.nama !== undefined) {
    fullPatch.nama = payload.nama.trim();
  }

  const attempt1 = await client
    .from('master_jenis')
    .update(fullPatch)
    .eq('id', id);

  if (!attempt1.error) {
    return { error: null, target_tags: cleanTags, tipe: encodedTipe };
  }

  if (attempt1.error.message?.toLowerCase().includes('target_tags')) {
    const fallbackPatch: Record<string, any> = { tipe: encodedTipe };
    if (payload.nama !== undefined) {
      fallbackPatch.nama = payload.nama.trim();
    }
    const attempt2 = await client
      .from('master_jenis')
      .update(fallbackPatch)
      .eq('id', id);

    return { error: attempt2.error, target_tags: cleanTags, tipe: encodedTipe };
  }

  return { error: attempt1.error, target_tags: cleanTags, tipe: encodedTipe };
}
