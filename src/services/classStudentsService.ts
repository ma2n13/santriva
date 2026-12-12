import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import { getEquivalentClassFilters } from '../utils/classMapping';
import { formatSantriName } from '../utils/nameFormat';
import { isSantriStatusActive } from '../utils/statusFormat';
import { fetchAllStudentSplits } from './kbmAbsensiService';
import type { Santri } from '../types';

function extractLevelAndGender(kelasLabel: string): {
  level: string | null;
  gender: 'putra' | 'putri' | null;
} {
  const lower = (kelasLabel || '').toLowerCase().trim();
  let level: string | null = null;
  if (lower.includes('12') || /\bxii\b/.test(lower)) level = '12';
  else if (lower.includes('11') || /\bxi\b/.test(lower)) level = '11';
  else if (lower.includes('10') || /\bx\b/.test(lower)) level = '10';
  else if (lower.includes('9') || /\bix\b/.test(lower)) level = '9';
  else if (lower.includes('8') || /\bviii\b/.test(lower)) level = '8';
  else if (lower.includes('7') || /\bvii\b/.test(lower)) level = '7';

  let gender: 'putra' | 'putri' | null = null;
  if (lower.includes('putri') || /\b\d+\s*b\b/.test(lower) || /\b(vii|viii|ix|x|xi|xii)\s*b\b/.test(lower)) {
    gender = 'putri';
  } else if (lower.includes('putra') || /\b\d+\s*a\b/.test(lower) || /\b(vii|viii|ix|x|xi|xii)\s*a\b/.test(lower)) {
    gender = 'putra';
  }
  return { level, gender };
}

function normalizeToken(val: string): string {
  return (val || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function doesTokenMatchTarget(
  token: string,
  targetVariantsLower: Set<string>,
  targetLevel: string | null,
  targetGender: 'putra' | 'putri' | null,
  studentGender: string | null | undefined
): boolean {
  const norm = normalizeToken(token);
  if (!norm) return false;

  // 1. Cocok langsung dengan daftar variasi kelas (case-insensitive)
  if (targetVariantsLower.has(norm)) return true;

  // 2. Cek berdasarkan level & gender
  const parsed = extractLevelAndGender(norm);
  if (!targetLevel || parsed.level !== targetLevel) return false;

  // Jika token sudah eksplisit menyebut putra/putri atau A/B
  if (parsed.gender && targetGender) {
    return parsed.gender === targetGender;
  }

  // Jika token hanya menyebut angka tingkat (cth "Kelas 7", "VII", "7")
  // gunakan jenis_kelamin santri untuk membedakan PUTRA vs PUTRI
  if (!parsed.gender && targetGender) {
    const jk = (studentGender || '').toLowerCase().trim();
    if (targetGender === 'putra') {
      return jk === 'laki-laki' || jk === 'l' || jk === 'putra' || jk === 'laki';
    }
    if (targetGender === 'putri') {
      return jk === 'perempuan' || jk === 'p' || jk === 'putri';
    }
  }

  // Jika target tidak spesifik gender, cocokkan level saja
  if (!targetGender) return true;

  return false;
}

/**
 * Mengambil seluruh santri AKTIF untuk sebuah kelas baku Santriva (cth "Kelas 7 PUTRA")
 * secara menyeluruh dari:
 * 1. Kolom santri.kelas (case-insensitive + dukungan "Kelas 7" / "VII" berbasis gender)
 * 2. Kolom santri.asrama (label/tag dipisahkan koma)
 * 3. Tag kelas dari bayarSupabase (jika tersedia)
 * 4. Pembagian kelas lintas jam (kbm_santri_split)
 */
export async function fetchActiveStudentsByClass(targetKelas: string): Promise<Santri[]> {
  const variants = getEquivalentClassFilters(targetKelas);
  const variantsLower = new Set(variants.map(normalizeToken));
  const { level: targetLevel, gender: targetGender } = extractLevelAndGender(targetKelas);

  let allSantri: (Santri & { tag?: string })[] = [];

  try {
    let page = 0;
    const limit = 1000;
    let hasMore = true;

    const [_, bayarRes, splitsRes] = await Promise.allSettled([
      (async () => {
        while (hasMore) {
          const { data, error } = await supabase
            .from('santri')
            .select('*')
            .range(page * limit, (page + 1) * limit - 1)
            .order('nama_lengkap', { ascending: true });

          if (error) throw error;
          if (data && data.length > 0) {
            allSantri = [...allSantri, ...(data as (Santri & { tag?: string })[])];
          }
          if (!data || data.length < limit) {
            hasMore = false;
          }
          page++;
        }
      })(),
      bayarSupabase.from('santri').select('id, kode_unik, tag').not('tag', 'is', null),
      fetchAllStudentSplits()
    ]);

    // Gabungkan tag dari santri-bayar bila tersedia
    if (bayarRes.status === 'fulfilled' && bayarRes.value.data) {
      const tagMap = new Map<string, string>();
      bayarRes.value.data.forEach((b: any) => {
        if (b.kode_unik && b.tag) tagMap.set(b.kode_unik, String(b.tag));
        if (b.id && b.tag) tagMap.set(b.id, String(b.tag));
      });
      allSantri.forEach(s => {
        const t = tagMap.get(s.kode_unik) || tagMap.get(s.id);
        if (t) s.tag = t;
      });
    }

    const splits = splitsRes.status === 'fulfilled' ? splitsRes.value : {};

    const matched = allSantri.filter(s => {
      if (!isSantriStatusActive(s.status)) return false;

      // A. Cek kolom kelas
      if (s.kelas && doesTokenMatchTarget(s.kelas, variantsLower, targetLevel, targetGender, s.jenis_kelamin)) {
        return true;
      }

      // B. Cek label/asrama (dipisahkan koma)
      if (s.asrama) {
        const asramaTokens = s.asrama.split(',').map(t => t.trim()).filter(Boolean);
        if (asramaTokens.some(t => doesTokenMatchTarget(t, variantsLower, targetLevel, targetGender, s.jenis_kelamin))) {
          return true;
        }
      }

      // C. Cek tag dari santri-bayar
      if (s.tag) {
        const tagTokens = s.tag.split(',').map(t => t.trim()).filter(Boolean);
        if (tagTokens.some(t => doesTokenMatchTarget(t, variantsLower, targetLevel, targetGender, s.jenis_kelamin))) {
          return true;
        }
      }

      // D. Cek split lintas jam (Jam 1-4 pesantren)
      const split = splits[s.id];
      if (split) {
        if (
          doesTokenMatchTarget(split.kelas_jam_1_4, variantsLower, targetLevel, targetGender, s.jenis_kelamin) ||
          doesTokenMatchTarget(split.kelas_jam_5_7, variantsLower, targetLevel, targetGender, s.jenis_kelamin)
        ) {
          return true;
        }
      }

      return false;
    });

    // Deduplikasi dan urutkan berdasarkan nama Title Case
    const dedupMap = new Map<string, Santri>();
    matched.forEach(s => {
      if (!dedupMap.has(s.id)) {
        dedupMap.set(s.id, {
          ...s,
          nama_lengkap: formatSantriName(s.nama_lengkap)
        });
      }
    });

    return Array.from(dedupMap.values()).sort((a, b) =>
      a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')
    );
  } catch (err) {
    console.warn('fetchActiveStudentsByClass error:', err);
    return [];
  }
}
