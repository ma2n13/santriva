import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import { formatSantriName, normalizeName } from '../utils/nameFormat';
import { generateKodeUnik, isStandardKodeUnik } from '../utils/kodeUnik';
import { parseActiveTags, isPlaceholderLabel, normalizeKelasLabel, isLabelActive, hasActiveRealLabel } from './labelService';

export interface SantriSyncStats {
  totalBayarSource: number;
  totalBukuInduk: number;
  importedToBukuInduk: number;
  updatedInBukuInduk: number;
  syncedToBayar: number;
  errors: string[];
}

/**
 * Pedoman Pemetaan Tag ke Kelas & Asrama Santri:
 * - Tag Kelas 7 Putra (atau Kelas 7 PUTRA) -> Kelas 7 PUTRA, Laki-laki
 * - Tag Kelas 7 Putri (atau Kelas 7 PUTRI) -> Kelas 7 PUTRI, Perempuan
 * - Tag Kelas 8 Putra -> Kelas 8 PUTRA, Laki-laki
 * - Tag Kelas 8 Putri -> Kelas 8 PUTRI, Perempuan
 * ... begitu seterusnya sampai Kelas 12 PUTRA dan Kelas 12 PUTRI.
 */
export function parseTagToKelasAndAsrama(
  tag?: string | null,
  currentGender?: string | null
): {
  kelas: string | null;
  asrama: string | null;
  jenis_kelamin: 'Laki-laki' | 'Perempuan' | null;
} {
  if (!tag) return { kelas: null, asrama: null, jenis_kelamin: (currentGender as any) || null };
  const str = tag.trim();
  const lower = str.toLowerCase();

  let grade: string | null = null;
  let gender: 'Laki-laki' | 'Perempuan' | null = (currentGender as any) || null;

  const hasPutri = lower.includes('putri') || lower.includes('putri lor') || lower.includes('putri kidul') || lower.includes('7b') || lower.includes('8b') || lower.includes('9b') || lower.includes('10b') || lower.includes('11b') || lower.includes('12b');
  const hasPutra = lower.includes('putra') || (!hasPutri && (lower.includes('7a') || lower.includes('8a') || lower.includes('9a') || lower.includes('10a') || lower.includes('11a') || lower.includes('12a')));

  const gradeMatch = lower.match(/(?:^|[\s,])(?:kelas\s*)?(7|8|9|10|11|12)(?:\s*([ab])|\s+putr[ai])?(?=$|[\s,])/i);
  if (gradeMatch) {
    grade = gradeMatch[1];
    if (gradeMatch[2]) {
      const sub = gradeMatch[2].toUpperCase();
      gender = sub === 'A' ? 'Laki-laki' : 'Perempuan';
    } else if (hasPutri) {
      gender = 'Perempuan';
    } else if (hasPutra || gender === 'Laki-laki') {
      gender = 'Laki-laki';
    } else {
      gender = 'Laki-laki';
    }
  }

  // Bersihkan asrama dari tag kelas & placeholder non-label
  const parts = str.split(',').map(p => p.trim()).filter(p => Boolean(p) && !isPlaceholderLabel(p));
  const asramaParts = parts.filter(p => {
    const pl = p.toLowerCase();
    return !pl.includes('kelas') && !pl.match(/^(7|8|9|10|11|12)[ab]?$/i);
  });

  const asrama = asramaParts.length > 0 ? asramaParts.join(', ') : null;

  return {
    kelas: grade ? `Kelas ${grade} ${gender === 'Perempuan' ? 'PUTRI' : 'PUTRA'}` : null,
    asrama,
    jenis_kelamin: gender
  };
}

/**
 * Menggabungkan kelas dan asrama menjadi tag format modul pembayaran sesuai pedoman
 * (mempertahankan seluruh label asrama/program seperti Putri Kidul, Putra, Wetan, Kulon, Alumni 2026, dsb.)
 */
export function formatKelasAndAsramaToTag(kelas?: string | null, asrama?: string | null, gender?: string | null): string {
  let tagKelas = '';
  if (kelas && !isPlaceholderLabel(kelas)) {
    const trimmedKelas = kelas.trim();
    const m = trimmedKelas.match(/^(?:kelas\s*)?(7|8|9|10|11|12)(?:\s*([ab])|\s+(putra|putri))?$/i);
    if (m) {
      const gNum = m[1];
      const gSub = (m[2] || '').toUpperCase();
      const explicitGender = (m[3] || '').toUpperCase();
      const isPutri =
        explicitGender === 'PUTRI' ||
        (explicitGender !== 'PUTRA' && (gSub === 'B' || gender === 'Perempuan' || (asrama ? asrama.toLowerCase().includes('putri') : false)));
      tagKelas = `Kelas ${gNum} ${isPutri ? 'PUTRI' : 'PUTRA'}`;
    } else {
      const normalized = normalizeKelasLabel(trimmedKelas);
      if (normalized && isLabelActive(normalized)) {
        tagKelas = normalized;
      }
    }
  }

  const seen = new Set<string>();
  const parts: string[] = [];
  const pushUnique = (val: string) => {
    const norm = val.toLowerCase().trim();
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    parts.push(val);
  };

  for (const t of parseActiveTags(asrama)) {
    // Jika tagKelas sudah berupa Kelas 7-12 standar, hindari duplikasi angka kelas mentah di asrama
    if (tagKelas && /^kelas\s*(7|8|9|10|11|12)\b/i.test(tagKelas) && /^(?:kelas\s*)?(7|8|9|10|11|12)(?:\s*[ab]|\s+putr[ai])?$/i.test(t)) {
      continue;
    }
    pushUnique(t);
  }

  if (tagKelas) {
    pushUnique(tagKelas);
  }

  return parts.join(', ');
}

/**
 * Membersihkan format nomor HP / WA
 */
export function cleanPhoneNumber(phone?: string | null): string | null {
  if (!phone) return null;
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) cleaned = '62' + cleaned.substring(1);
  if (cleaned.startsWith('8')) cleaned = '62' + cleaned;
  return cleaned.length >= 9 ? cleaned : null;
}

/**
 * Sinkronisasi Penuh Dua Arah Terpusat:
 * 1. Mengimpor santri dari santri-bayar yang belum ada di Buku Induk (standarisasi Title Case)
 * 2. Melengkapi kelas, asrama, dan no_hp_wali di Buku Induk
 * 3. Menyamakan kode_unik antara Buku Induk dan santri-bayar agar SATU LINK berlaku di semua modul
 * 4. Mendaftarkan seluruh santri aktif Buku Induk ke database santri-bayar
 */
export async function syncSantriCentral(
  onProgress?: (current: number, total: number, message: string) => void
): Promise<SantriSyncStats> {
  const stats: SantriSyncStats = {
    totalBayarSource: 0,
    totalBukuInduk: 0,
    importedToBukuInduk: 0,
    updatedInBukuInduk: 0,
    syncedToBayar: 0,
    errors: []
  };

  try {
    // 1. Ambil seluruh data dari kedua database dengan paginasi .range() agar tidak terpotong batas 1.000 baris PostgREST
    if (onProgress) onProgress(0, 100, 'Mengambil data Buku Induk & Modul Pembayaran...');

    const fetchAllPaged = async (client: typeof supabase, table: string): Promise<any[]> => {
      const all: any[] = [];
      const pageSize = 1000;
      let from = 0;
      while (true) {
        const { data, error } = await client.from(table).select('*').range(from, from + pageSize - 1);
        if (error) throw new Error(`Gagal mengambil tabel ${table}: ${error.message}`);
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      return all;
    };

    const [mainList, bayarList, bayarBills] = await Promise.all([
      fetchAllPaged(supabase, 'santri'),
      fetchAllPaged(bayarSupabase, 'santri'),
      fetchAllPaged(bayarSupabase, 'bills')
    ]);

    const billedSantriIds = new Set<string>(
      bayarBills.map(b => b.santri_id).filter(Boolean)
    );

    stats.totalBukuInduk = mainList.length;
    stats.totalBayarSource = bayarList.length;

    // Index Buku Induk untuk pencarian ketat (TANPA fuzzy match lintas individu)
    const mainByNormalizedName = new Map<string, any[]>();
    const mainById = new Map<string, any>();
    const mainByKodeUnik = new Map<string, any>();

    mainList.forEach(s => {
      const norm = normalizeName(s.nama_lengkap);
      if (norm) {
        const list = mainByNormalizedName.get(norm) || [];
        list.push(s);
        mainByNormalizedName.set(norm, list);
      }
      if (s.id) mainById.set(s.id, s);
      if (s.kode_unik) mainByKodeUnik.set(s.kode_unik, s);
    });

    const isActiveMainRecord = (s: any): boolean => {
      const st = String(s?.status || '').toLowerCase();
      return !st.includes('alumni') && !st.includes('lulus') && !st.includes('keluar') && !st.includes('pindah');
    };

    const pickUniqueMainByExactName = (norm: string, requireActive: boolean): any | null => {
      const list = mainByNormalizedName.get(norm) || [];
      if (list.length === 0) return null;
      if (list.length === 1) {
        return requireActive && !isActiveMainRecord(list[0]) ? null : list[0];
      }
      const activeOnly = list.filter(isActiveMainRecord);
      return activeOnly.length === 1 ? activeOnly[0] : null;
    };

    const claimedMainIds = new Set<string>();

    // 2. Proses santri dari santri-bayar -> Update atau Insert ke Buku Induk
    //    Hanya proses santri berlabel aktif atau yang memiliki tagihan.
    const totalToProcess = bayarList.length;
    for (let i = 0; i < bayarList.length; i++) {
      const bs = bayarList[i];
      if (!bs.name || bs.name.toUpperCase().includes('PERCOBAAN')) continue;

      const bsHasTag = hasActiveRealLabel(bs.tag);
      const bsHasBills = billedSantriIds.has(bs.id);
      if (!bsHasTag && !bsHasBills) continue;

      if (onProgress) {
        onProgress(i + 1, totalToProcess, `Memeriksa ${bs.name} di Buku Induk...`);
      }

      const norm = normalizeName(bs.name);
      let match = mainById.get(bs.id) || null;
      if (!match && bs.kode_unik) {
        const byKode = mainByKodeUnik.get(bs.kode_unik);
        if (byKode && !claimedMainIds.has(byKode.id)) {
          match = byKode;
        }
      }
      if (!match) {
        // Hanya cocokkan nama eksak (TIDAK PERNAH fuzzy match agar tidak tertukar dengan santri/alumni lain)
        const byName = pickUniqueMainByExactName(norm, bsHasTag);
        if (byName && !claimedMainIds.has(byName.id)) {
          match = byName;
        }
      }

      if (match) {
        claimedMainIds.add(match.id);
      }

      const { kelas: extractedKelas, asrama: extractedAsrama, jenis_kelamin: extractedGender } = parseTagToKelasAndAsrama(bs.tag, match?.jenis_kelamin);
      const cleanPhone = cleanPhoneNumber(bs.phone);

      if (match) {
        // Santri sudah ada di Buku Induk -> Lengkapi jika ada data kosong atau belum sesuai pedoman
        const updates: Record<string, any> = {};

        if (extractedKelas && match.kelas !== extractedKelas) updates.kelas = extractedKelas;
        if (extractedAsrama && (!match.asrama || match.asrama.includes('PUTRA') || match.asrama.includes('PUTRI'))) updates.asrama = extractedAsrama;
        if (extractedGender && (!match.jenis_kelamin || match.jenis_kelamin !== extractedGender)) updates.jenis_kelamin = extractedGender;
        if (!match.no_hp_wali && cleanPhone) updates.no_hp_wali = cleanPhone;

        // Kode unik tunggal 8 karakter tanpa awalan STR-: prioritaskan kode baku dari Buku Induk
        const unifiedKode =
          (isStandardKodeUnik(match.kode_unik) ? match.kode_unik : null) ||
          (isStandardKodeUnik(bs.kode_unik) ? bs.kode_unik : null) ||
          generateKodeUnik();
        if (match.kode_unik !== unifiedKode) {
          updates.kode_unik = unifiedKode;
        }

        // Samakan kode_unik di santri-bayar agar SATU LINK langsung membuka tagihan
        if (bs.kode_unik !== unifiedKode) {
          await bayarSupabase.from('santri').update({ kode_unik: unifiedKode }).eq('id', bs.id);
          bs.kode_unik = unifiedKode;
        }

        if (Object.keys(updates).length > 0) {
          const { error: updErr } = await supabase.from('santri').update(updates).eq('id', match.id);
          if (updErr) {
            stats.errors.push(`Gagal update Buku Induk (${match.nama_lengkap}): ${updErr.message}`);
          } else {
            stats.updatedInBukuInduk++;
            Object.assign(match, updates);
          }
        }
      } else {
        // Santri ada di santri-bayar tapi belum di Buku Induk -> Impor ke Buku Induk
        const standardName = formatSantriName(bs.name);
        const uniqueCode = isStandardKodeUnik(bs.kode_unik) ? bs.kode_unik : generateKodeUnik();

        const newSantriPayload = {
          id: bs.id, // Pertahankan ID agar relasi bills di bayarSupabase tetap valid
          nama_lengkap: standardName,
          kelas: extractedKelas,
          asrama: extractedAsrama,
          jenis_kelamin: extractedGender || 'Laki-laki',
          no_hp_wali: cleanPhone,
          status: 'Aktif',
          kode_unik: uniqueCode,
          status_sinkronisasi: 'Tersinkron',
          tanggal_masuk: new Date().toISOString()
        };

        const { error: insErr } = await supabase.from('santri').insert([newSantriPayload]);
        if (insErr) {
          stats.errors.push(`Gagal impor ke Buku Induk (${standardName}): ${insErr.message}`);
        } else {
          stats.importedToBukuInduk++;
          mainList.push(newSantriPayload);
          const normNew = normalizeName(standardName);
          const list = mainByNormalizedName.get(normNew) || [];
          list.push(newSantriPayload);
          mainByNormalizedName.set(normNew, list);
          mainById.set(bs.id, newSantriPayload);
          mainByKodeUnik.set(uniqueCode, newSantriPayload);
          claimedMainIds.add(bs.id);

          if (bs.kode_unik !== uniqueCode) {
            await bayarSupabase.from('santri').update({ kode_unik: uniqueCode }).eq('id', bs.id);
            bs.kode_unik = uniqueCode;
          }
        }
      }
    }

    // 3. Sinkronkan santri Buku Induk yang BERLABEL AKTIF ke database santri-bayar
    //    GUARD KEAMANAN:
    //    - Tidak pernah memakai fuzzy match (mencegah penimpaan nama/tagihan lintas santri)
    //    - Tidak pernah mendorong alumni/santri tanpa label ke database pembayaran
    //    - Tidak pernah mengosongkan tag/phone yang sudah terisi
    //    - Setiap baris bayar hanya boleh di-claim oleh 1 santri Buku Induk
    if (onProgress) onProgress(0, mainList.length, 'Menyinkronkan santri aktif berlabel ke Modul Pembayaran...');

    const bayarById = new Map<string, any>();
    const bayarByNormName = new Map<string, any[]>();
    const bayarByKodeUnik = new Map<string, any>();
    bayarList.forEach(bs => {
      if (bs.id) bayarById.set(bs.id, bs);
      if (bs.kode_unik) bayarByKodeUnik.set(bs.kode_unik, bs);
      if (bs.name) {
        const norm = normalizeName(bs.name);
        const list = bayarByNormName.get(norm) || [];
        list.push(bs);
        bayarByNormName.set(norm, list);
      }
    });

    const claimedBayarIds = new Set<string>();

    for (let i = 0; i < mainList.length; i++) {
      const s = mainList[i];
      if (!s.nama_lengkap || String(s.nama_lengkap).toUpperCase().includes('PERCOBAAN')) continue;

      const statusLower = String(s.status || '').toLowerCase();
      if (statusLower.includes('keluar') || statusLower.includes('dihapus')) continue;

      const targetTag = formatKelasAndAsramaToTag(s.kelas, s.asrama, s.jenis_kelamin);
      const hasRealTag = hasActiveRealLabel(targetTag);

      // Jangan sinkronkan alumni/santri tanpa label kelas/asrama ke santri-bayar
      if (!hasRealTag) continue;

      // Pencocokan KETAT: hanya by id, kode_unik, atau nama eksak unik yang belum di-claim
      let matchedByStrictIdentity = false;
      let existingBayar: any = null;

      const byId = bayarById.get(s.id);
      if (byId && !claimedBayarIds.has(byId.id)) {
        existingBayar = byId;
        matchedByStrictIdentity = true;
      }

      if (!existingBayar && s.kode_unik) {
        const byKode = bayarByKodeUnik.get(s.kode_unik);
        if (byKode && !claimedBayarIds.has(byKode.id)) {
          existingBayar = byKode;
          matchedByStrictIdentity = true;
        }
      }

      if (!existingBayar) {
        const norm = normalizeName(s.nama_lengkap);
        const sameNameList = (bayarByNormName.get(norm) || []).filter(b => !claimedBayarIds.has(b.id));
        if (sameNameList.length === 1) {
          const candidate = sameNameList[0];
          // Tolak jika baris bayar sudah terikat kode_unik milik santri Buku Induk lain
          const ownerInMain = candidate.kode_unik ? mainByKodeUnik.get(candidate.kode_unik) : null;
          if (!ownerInMain || ownerInMain.id === s.id) {
            existingBayar = candidate;
          }
        }
      }

      if (existingBayar) {
        claimedBayarIds.add(existingBayar.id);
      }

      const targetPhone = cleanPhoneNumber(s.no_hp_wali || s.no_hp_santri) || '';
      const targetKodeUnik =
        (isStandardKodeUnik(s.kode_unik) ? s.kode_unik : null) ||
        (isStandardKodeUnik(existingBayar?.kode_unik) ? existingBayar.kode_unik : null) ||
        generateKodeUnik();

      // Pastikan kode_unik di Buku Induk selalu berformat baku 8 karakter
      if (s.kode_unik !== targetKodeUnik) {
        await supabase.from('santri').update({ kode_unik: targetKodeUnik }).eq('id', s.id);
        s.kode_unik = targetKodeUnik;
      }

      const existingHasBills = existingBayar ? billedSantriIds.has(existingBayar.id) : false;
      const safeName =
        existingBayar && existingHasBills && !matchedByStrictIdentity
          ? existingBayar.name
          : formatSantriName(s.nama_lengkap);
      const safeTag = targetTag || existingBayar?.tag || '';
      const safePhone = targetPhone || existingBayar?.phone || '';

      const bayarPayload = {
        id: existingBayar?.id || s.id,
        name: safeName,
        tag: safeTag,
        phone: safePhone,
        kode_unik: targetKodeUnik
      };

      try {
        const { error: upsertErr } = await bayarSupabase.from('santri').upsert([bayarPayload]);
        if (upsertErr) {
          stats.errors.push(`Gagal upsert ke santri-bayar (${s.nama_lengkap}): ${upsertErr.message}`);
        } else {
          stats.syncedToBayar++;
        }
      } catch (e: any) {
        stats.errors.push(`Error santri-bayar (${s.nama_lengkap}): ${e.message}`);
      }

      if (onProgress && i % 25 === 0) {
        onProgress(i + 1, mainList.length, `Menyinkronkan ${s.nama_lengkap} ke Pembayaran...`);
      }
    }

  } catch (err: any) {
    stats.errors.push('Fatal sync error: ' + err.message);
  }

  return stats;
}

/**
 * Sinkronkan satu santri secara otomatis ketika diedit atau ditambah di Buku Induk
 */
export async function syncSingleSantriToBayar(santri: any): Promise<void> {
  if (!santri || !santri.nama_lengkap) return;

  try {
    const targetTag = formatKelasAndAsramaToTag(santri.kelas, santri.asrama, santri.jenis_kelamin);
    const targetPhone = cleanPhoneNumber(santri.no_hp_wali || santri.no_hp_santri) || '';
    const targetKodeUnik = isStandardKodeUnik(santri.kode_unik) ? santri.kode_unik : generateKodeUnik();

    // Pencocokan KETAT: hanya by id, kode_unik, atau nama eksak (TANPA fuzzy match)
    let existing: any = null;
    const { data: byId } = await bayarSupabase
      .from('santri')
      .select('id, kode_unik, name, tag, phone')
      .eq('id', santri.id)
      .maybeSingle();
    existing = byId;

    if (!existing && santri.kode_unik) {
      const { data: byKode } = await bayarSupabase
        .from('santri')
        .select('id, kode_unik, name, tag, phone')
        .eq('kode_unik', santri.kode_unik)
        .maybeSingle();
      existing = byKode;
    }

    if (!existing) {
      const formatted = formatSantriName(santri.nama_lengkap);
      const { data: exactCandidates } = await bayarSupabase
        .from('santri')
        .select('id, kode_unik, name, tag, phone')
        .ilike('name', formatted)
        .limit(5);
      const targetNorm = normalizeName(santri.nama_lengkap);
      const exactMatches = (exactCandidates || []).filter(c => normalizeName(c.name) === targetNorm);
      if (exactMatches.length === 1 && (!exactMatches[0].kode_unik || exactMatches[0].kode_unik === santri.kode_unik)) {
        existing = exactMatches[0];
      }
    }

    // Jangan membuat baris baru di santri-bayar untuk santri/alumni tanpa label aktif
    if (!existing && !hasActiveRealLabel(targetTag)) {
      return;
    }

    const payload = {
      id: existing?.id || santri.id,
      name: formatSantriName(santri.nama_lengkap),
      tag: targetTag || existing?.tag || '',
      phone: targetPhone || existing?.phone || '',
      kode_unik: existing?.kode_unik && isStandardKodeUnik(existing.kode_unik) ? existing.kode_unik : targetKodeUnik
    };

    const { error: upsertErr } = await bayarSupabase.from('santri').upsert([payload]);
    if (upsertErr) {
      console.warn('Gagal upsert syncSingleSantriToBayar:', upsertErr.message);
    }
  } catch (err) {
    console.warn('Gagal syncSingleSantriToBayar:', err);
  }
}
