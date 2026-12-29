import { supabase } from '../lib/supabase';
import { formatSantriName, normalizeName } from '../utils/nameFormat';
import {
  parseDualCatatanPayload,
  serializeDualCatatanPayload,
  mergeDualCatatanPayloads
} from '../utils/catatanFormat';
import type { Santri } from '../types';

export interface DuplicateItem {
  santri: Santri;
  logsCount: number;
  catatanCount: number;
  prestasiCount: number;
  tagihanCount: number;
}

export interface DuplicateGroup {
  normalizedName: string;
  displayName: string;
  items: DuplicateItem[];
  hasActive: boolean;
  isIgnored?: boolean;
}

export const IGNORED_GROUPS_STORAGE_KEY = 'santriva_ignored_duplicate_groups';
export const IGNORED_SANTRI_STORAGE_KEY = 'santriva_ignored_duplicate_santri';

export function getIgnoredGroupNorms(): Set<string> {
  try {
    const raw = localStorage.getItem(IGNORED_GROUPS_STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

export function saveIgnoredGroupNorms(set: Set<string>) {
  try {
    localStorage.setItem(IGNORED_GROUPS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('Gagal menyimpan ignored group norms:', err);
  }
}

export function getIgnoredSantriIds(): Set<string> {
  try {
    const raw = localStorage.getItem(IGNORED_SANTRI_STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

export function saveIgnoredSantriIds(set: Set<string>) {
  try {
    localStorage.setItem(IGNORED_SANTRI_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (err) {
    console.warn('Gagal menyimpan ignored santri ids:', err);
  }
}

function appendNotDuplicateMarker(existing: string | null | undefined): string {
  const raw = existing || '';
  if (raw.includes('[BUKAN_DUPLIKAT]')) return raw;
  if (raw.trim().startsWith('{')) {
    const dual = parseDualCatatanPayload(raw);
    const nextInternal = dual.internal ? `${dual.internal}<br/>[BUKAN_DUPLIKAT]` : '[BUKAN_DUPLIKAT]';
    return serializeDualCatatanPayload(nextInternal, dual.public);
  }
  return raw ? `${raw} [BUKAN_DUPLIKAT]` : '[BUKAN_DUPLIKAT]';
}

function removeNotDuplicateMarker(existing: string | null | undefined): string | null {
  const raw = existing || '';
  if (!raw.includes('[BUKAN_DUPLIKAT]')) return raw || null;
  if (raw.trim().startsWith('{')) {
    const dual = parseDualCatatanPayload(raw);
    const cleanInternal = dual.internal
      .replace(/<br\s*\/?>\s*\[BUKAN_DUPLIKAT\]/gi, '')
      .replace(/\[BUKAN_DUPLIKAT\]/g, '')
      .trim();
    const cleanPublic = dual.public.replace(/\[BUKAN_DUPLIKAT\]/g, '').trim();
    return serializeDualCatatanPayload(cleanInternal, cleanPublic) || null;
  }
  return raw.replace(/\[BUKAN_DUPLIKAT\]/g, '').trim() || null;
}

/**
 * Menandai kelompok nama atau santri tertentu sebagai diabaikan (Bukan Duplikat)
 */
export async function ignoreDuplicateGroup(
  groupNorm: string,
  santriIds: string[],
  targetClient = supabase
): Promise<{ success: boolean; message: string }> {
  // 1. Simpan di local storage
  const set = getIgnoredGroupNorms();
  set.add(groupNorm);
  saveIgnoredGroupNorms(set);

  // 2. Tandai juga di database catatan agar persisten lintas perangkat (aman untuk JSON dual-catatan v2)
  for (const id of santriIds) {
    const { data: s } = await targetClient.from('santri').select('catatan').eq('id', id).single();
    if (s) {
      const updated = appendNotDuplicateMarker(s.catatan);
      if (updated !== (s.catatan || '')) {
        await targetClient.from('santri').update({ catatan: updated }).eq('id', id);
      }
    }
  }

  return { success: true, message: 'Kelompok nama ini berhasil diabaikan dan tidak akan ditampilkan lagi sebagai duplikat.' };
}

/**
 * Membatalkan status abaikan (mengembalikan ke review duplikat)
 */
export async function unignoreDuplicateGroup(
  groupNorm: string,
  santriIds: string[],
  targetClient = supabase
): Promise<{ success: boolean; message: string }> {
  // 1. Hapus dari local storage
  const set = getIgnoredGroupNorms();
  set.delete(groupNorm);
  saveIgnoredGroupNorms(set);

  // 2. Bersihkan penanda dari database (aman untuk JSON dual-catatan v2)
  for (const id of santriIds) {
    const { data: s } = await targetClient.from('santri').select('catatan').eq('id', id).single();
    if (s && s.catatan && s.catatan.includes('[BUKAN_DUPLIKAT]')) {
      const updated = removeNotDuplicateMarker(s.catatan);
      await targetClient.from('santri').update({ catatan: updated }).eq('id', id);
    }
  }

  return { success: true, message: 'Kelompok nama berhasil dipulihkan kembali ke daftar review duplikat.' };
}

/**
 * Menandai santri tunggal agar diabaikan dari daftar duplikat
 */
export async function ignoreSingleSantri(
  santriId: string,
  targetClient = supabase
): Promise<{ success: boolean; message: string }> {
  const set = getIgnoredSantriIds();
  set.add(santriId);
  saveIgnoredSantriIds(set);

  const { data: s } = await targetClient.from('santri').select('catatan').eq('id', santriId).single();
  if (s) {
    const updated = appendNotDuplicateMarker(s.catatan);
    if (updated !== (s.catatan || '')) {
      await targetClient.from('santri').update({ catatan: updated }).eq('id', santriId);
    }
  }

  return { success: true, message: 'Santri berhasil diabaikan dari pemeriksaan duplikat.' };
}

/**
 * Mencari seluruh data santri yang memiliki nama sama (dobel)
 */
export async function findDuplicateSantri(targetClient = supabase): Promise<DuplicateGroup[]> {
  // 1. Ambil seluruh data santri dengan paginasi
  let allSantri: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await targetClient
      .from('santri')
      .select('*')
      .range(from, from + 999);
    if (error) throw new Error('Gagal memuat data santri: ' + error.message);
    if (!data || data.length === 0) break;
    allSantri = allSantri.concat(data);
    if (data.length < 1000) break;
    from += 1000;
  }

  // 2. Kelompokkan berdasarkan nama yang dinormalisasi
  const byNorm = new Map<string, any[]>();
  allSantri.forEach(s => {
    const norm = normalizeName(s.nama_lengkap);
    if (!byNorm.has(norm)) byNorm.set(norm, []);
    byNorm.get(norm)!.push(s);
  });

  const rawGroups: Array<{ norm: string; items: any[] }> = [];
  for (const [norm, group] of byNorm.entries()) {
    if (group.length > 1) {
      rawGroups.push({ norm, items: group });
    }
  }

  // 3. Kumpulkan seluruh ID santri yang berstatus duplikat untuk bulk query
  const allDupSantriIds = rawGroups.flatMap(g => g.items.map(s => s.id));
  const logCounts = new Map<string, number>();
  const catatanCounts = new Map<string, number>();
  const prestasiCounts = new Map<string, number>();
  const tagihanCounts = new Map<string, number>();

  // Fetch data relasi secara paralel dalam chunk 100 ID agar query instan & tidak timeout
  const chunkSize = 100;
  for (let i = 0; i < allDupSantriIds.length; i += chunkSize) {
    const chunk = allDupSantriIds.slice(i, i + chunkSize);
    const [logsRes, catRes, presRes, tagRes] = await Promise.all([
      targetClient.from('log_pelanggaran').select('santri_id').in('santri_id', chunk),
      targetClient.from('santri_catatan').select('santri_id').in('santri_id', chunk),
      targetClient.from('santri_prestasi').select('santri_id').in('santri_id', chunk),
      targetClient.from('santri_tagihan').select('santri_id').in('santri_id', chunk)
    ]);

    logsRes.data?.forEach((r: any) => logCounts.set(r.santri_id, (logCounts.get(r.santri_id) || 0) + 1));
    catRes.data?.forEach((r: any) => catatanCounts.set(r.santri_id, (catatanCounts.get(r.santri_id) || 0) + 1));
    presRes.data?.forEach((r: any) => prestasiCounts.set(r.santri_id, (prestasiCounts.get(r.santri_id) || 0) + 1));
    tagRes.data?.forEach((r: any) => tagihanCounts.set(r.santri_id, (tagihanCounts.get(r.santri_id) || 0) + 1));
  }

  // 4. Susun struktur DuplicateGroup
  const duplicateGroups: DuplicateGroup[] = [];
  const ignoredGroupNorms = getIgnoredGroupNorms();
  const ignoredSantriIds = getIgnoredSantriIds();

  for (const group of rawGroups) {
    let hasActive = false;

    const items: DuplicateItem[] = group.items.map(santri => {
      if (santri.status === 'Aktif') hasActive = true;
      return {
        santri,
        logsCount: logCounts.get(santri.id) || 0,
        catatanCount: catatanCounts.get(santri.id) || 0,
        prestasiCount: prestasiCounts.get(santri.id) || 0,
        tagihanCount: tagihanCounts.get(santri.id) || 0
      };
    });

    // Urutkan item: yang punya riwayat terbanyak atau status 'Aktif' di urutan teratas sebagai rekomendasi
    items.sort((a, b) => {
      const scoreA = (a.santri.status === 'Aktif' ? 1000 : 0) + a.logsCount + a.catatanCount + a.prestasiCount;
      const scoreB = (b.santri.status === 'Aktif' ? 1000 : 0) + b.logsCount + b.catatanCount + b.prestasiCount;
      return scoreB - scoreA;
    });

    const isGroupIgnored = ignoredGroupNorms.has(group.norm) || 
      items.every(it => (it.santri.catatan && it.santri.catatan.includes('[BUKAN_DUPLIKAT]')) || ignoredSantriIds.has(it.santri.id));

    duplicateGroups.push({
      normalizedName: group.norm,
      displayName: formatSantriName(items[0].santri.nama_lengkap),
      items,
      hasActive,
      isIgnored: isGroupIgnored
    });
  }

  // Urutkan grup: yang memiliki santri Aktif ditaruh paling atas
  duplicateGroups.sort((a, b) => {
    if (a.hasActive && !b.hasActive) return -1;
    if (!a.hasActive && b.hasActive) return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  return duplicateGroups;
}

/**
 * Menggabungkan data santri duplikat (duplicateId) ke dalam data utama (primaryId)
 */
export async function mergeSantri(
  primaryId: string,
  duplicateId: string,
  targetClient = supabase
): Promise<{ success: boolean; message: string }> {
  if (primaryId === duplicateId) {
    throw new Error('Data utama dan data duplikat tidak boleh sama.');
  }

  // 1. Ambil detail kedua santri
  const [{ data: primary }, { data: duplicate }] = await Promise.all([
    targetClient.from('santri').select('*').eq('id', primaryId).single(),
    targetClient.from('santri').select('*').eq('id', duplicateId).single()
  ]);

  if (!primary || !duplicate) {
    throw new Error('Salah satu data santri tidak ditemukan.');
  }

  // 2. Siapkan payload penggabungan kolom utama & catatan (aman untuk format JSON dual-catatan v2)
  const updatePrimaryPayload: Record<string, any> = {
    nama_lengkap: formatSantriName(primary.nama_lengkap)
  };

  if (!primary.kelas && duplicate.kelas) updatePrimaryPayload.kelas = duplicate.kelas;
  if (!primary.asrama && duplicate.asrama) updatePrimaryPayload.asrama = duplicate.asrama;
  if (!primary.nis && duplicate.nis) updatePrimaryPayload.nis = duplicate.nis;
  if (!primary.nisn && duplicate.nisn) updatePrimaryPayload.nisn = duplicate.nisn;
  if (!primary.nik && duplicate.nik) updatePrimaryPayload.nik = duplicate.nik;
  if (!primary.no_hp_wali && duplicate.no_hp_wali) updatePrimaryPayload.no_hp_wali = duplicate.no_hp_wali;
  if (!primary.no_hp_santri && duplicate.no_hp_santri) updatePrimaryPayload.no_hp_santri = duplicate.no_hp_santri;
  if (!primary.alamat_jalan && duplicate.alamat_jalan) updatePrimaryPayload.alamat_jalan = duplicate.alamat_jalan;

  if (duplicate.status === 'Aktif' || primary.status === 'Aktif') {
    updatePrimaryPayload.status = 'Aktif';
  }

  if (duplicate.catatan && duplicate.catatan !== primary.catatan) {
    updatePrimaryPayload.catatan = mergeDualCatatanPayloads([primary.catatan, duplicate.catatan]);
  }

  // 3. Prioritaskan RPC transaksional (ACID) agar raport_semester & nilai_pelajaran tidak ikut terhapus CASCADE
  const { error: rpcError } = await targetClient.rpc('merge_santri_records_atomic', {
    p_primary_id: primaryId,
    p_duplicate_ids: [duplicateId],
    p_merged_payload: updatePrimaryPayload
  });

  if (!rpcError) {
    return {
      success: true,
      message: `Berhasil menggabungkan data santri "${formatSantriName(primary.nama_lengkap)}". Seluruh riwayat, raport, nilai & tagihan telah dipindahkan ke data utama.`
    };
  }

  // Fallback jika RPC belum dipasang di Supabase: pindahkan seluruh relasi secara ketat sebelum DELETE
  const isMissingRpc = rpcError.message.toLowerCase().includes('merge_santri_records_atomic') || rpcError.code === 'PGRST202';
  if (!isMissingRpc) {
    throw new Error('Gagal menggabungkan data santri: ' + rpcError.message);
  }

  const requiredMigrations = [
    { name: 'log_pelanggaran', res: await targetClient.from('log_pelanggaran').update({ santri_id: primaryId }).eq('santri_id', duplicateId) },
    { name: 'santri_catatan', res: await targetClient.from('santri_catatan').update({ santri_id: primaryId }).eq('santri_id', duplicateId) },
    { name: 'santri_prestasi', res: await targetClient.from('santri_prestasi').update({ santri_id: primaryId }).eq('santri_id', duplicateId) },
    { name: 'santri_tagihan', res: await targetClient.from('santri_tagihan').update({ santri_id: primaryId }).eq('santri_id', duplicateId) },
    { name: 'pengajuan_santri', res: await targetClient.from('pengajuan_santri').update({ santri_id: primaryId }).eq('santri_id', duplicateId) },
    { name: 'raport_semester', res: await targetClient.from('raport_semester').update({ santri_id: primaryId }).eq('santri_id', duplicateId) },
    { name: 'nilai_pelajaran', res: await targetClient.from('nilai_pelajaran').update({ santri_id: primaryId }).eq('santri_id', duplicateId) }
  ];

  // Cek tabel opsional (bila ada) tanpa gagal jika tabel belum dibuat
  for (const optTable of ['perizinan_pulang', 'kbm_absensi']) {
    const optRes = await targetClient.from(optTable).update({ santri_id: primaryId }).eq('santri_id', duplicateId);
    if (optRes.error && optRes.error.code !== '42P01' && !optRes.error.message.includes('does not exist')) {
      throw new Error(`Gagal memindahkan relasi ${optTable} sebelum hapus duplikat: ${optRes.error.message}`);
    }
  }

  const failedReq = requiredMigrations.find(m => m.res.error && m.res.error.code !== '42P01' && !m.res.error.message.includes('does not exist'));
  if (failedReq) {
    throw new Error(`Pemindahan relasi ${failedReq.name} gagal (${failedReq.res.error?.message}). Penghapusan duplikat dibatalkan demi mencegah kehilangan data.`);
  }

  const { error: errUpdPrimary } = await targetClient.from('santri').update(updatePrimaryPayload).eq('id', primaryId);
  if (errUpdPrimary) {
    throw new Error('Gagal memperbarui data santri utama: ' + errUpdPrimary.message);
  }

  // 4. Hapus data duplikat hanya setelah seluruh relasi & update utama sukses
  const { error: errDel } = await targetClient.from('santri').delete().eq('id', duplicateId);
  if (errDel) {
    throw new Error('Gagal menghapus rekaman duplikat: ' + errDel.message);
  }

  return {
    success: true,
    message: `Berhasil menggabungkan data santri "${formatSantriName(primary.nama_lengkap)}". Seluruh riwayat, raport, nilai & tagihan telah dipindahkan ke data utama.`
  };
}

/**
 * Menghapus santri duplikat (opsional hapus relasi jika ada)
 */
export async function deleteDuplicateSantri(
  santriId: string,
  deleteRelations = true,
  targetClient = supabase
): Promise<{ success: boolean; message: string }> {
  if (deleteRelations) {
    await Promise.all([
      targetClient.from('log_pelanggaran').delete().eq('santri_id', santriId),
      targetClient.from('santri_catatan').delete().eq('santri_id', santriId),
      targetClient.from('santri_prestasi').delete().eq('santri_id', santriId),
      targetClient.from('santri_tagihan').delete().eq('santri_id', santriId)
    ]);
  }

  const { error } = await targetClient.from('santri').delete().eq('id', santriId);
  if (error) {
    throw new Error('Gagal menghapus santri: ' + error.message);
  }

  return {
    success: true,
    message: 'Data santri berhasil dihapus.'
  };
}

/**
 * Menggabungkan beberapa santri duplikat sekaligus ke dalam satu Data Utama
 */
export async function batchMergeSantri(
  primaryId: string,
  duplicateIds: string[],
  targetClient = supabase
): Promise<{ success: boolean; mergedCount: number; message: string }> {
  const filteredDupIds = duplicateIds.filter(id => id !== primaryId);
  if (filteredDupIds.length === 0) {
    return { success: true, mergedCount: 0, message: 'Tidak ada data duplikat yang dipilih.' };
  }

  // 1. Ambil data santri utama
  const { data: primary, error: errPrimary } = await targetClient
    .from('santri')
    .select('*')
    .eq('id', primaryId)
    .single();

  if (errPrimary || !primary) {
    throw new Error('Data santri utama tidak ditemukan: ' + (errPrimary?.message || ''));
  }

  // 2. Ambil data seluruh santri duplikat yang dipilih
  const { data: duplicates } = await targetClient
    .from('santri')
    .select('*')
    .in('id', filteredDupIds);

  const updatePrimaryPayload: Record<string, any> = {
    nama_lengkap: formatSantriName(primary.nama_lengkap)
  };

  // Gabungkan field yang kosong di primary jika terisi di salah satu duplikat
  let shouldBeActive = primary.status === 'Aktif';
  const notes = [primary.catatan].filter(Boolean);

  duplicates?.forEach((dup: any) => {
    if (dup.status === 'Aktif') shouldBeActive = true;
    if (!primary.kelas && dup.kelas && !updatePrimaryPayload.kelas) updatePrimaryPayload.kelas = dup.kelas;
    if (!primary.asrama && dup.asrama && !updatePrimaryPayload.asrama) updatePrimaryPayload.asrama = dup.asrama;
    if (!primary.nis && dup.nis && !updatePrimaryPayload.nis) updatePrimaryPayload.nis = dup.nis;
    if (!primary.nisn && dup.nisn && !updatePrimaryPayload.nisn) updatePrimaryPayload.nisn = dup.nisn;
    if (!primary.nik && dup.nik && !updatePrimaryPayload.nik) updatePrimaryPayload.nik = dup.nik;
    if (!primary.no_hp_wali && dup.no_hp_wali && !updatePrimaryPayload.no_hp_wali) updatePrimaryPayload.no_hp_wali = dup.no_hp_wali;
    if (!primary.no_hp_santri && dup.no_hp_santri && !updatePrimaryPayload.no_hp_santri) updatePrimaryPayload.no_hp_santri = dup.no_hp_santri;
    if (!primary.alamat_jalan && dup.alamat_jalan && !updatePrimaryPayload.alamat_jalan) updatePrimaryPayload.alamat_jalan = dup.alamat_jalan;
    if (dup.catatan && !notes.includes(dup.catatan)) notes.push(dup.catatan);
  });

  if (shouldBeActive) updatePrimaryPayload.status = 'Aktif';
  if (notes.length > 0) updatePrimaryPayload.catatan = mergeDualCatatanPayloads(notes);

  // 3. Prioritaskan RPC transaksional (ACID)
  const { error: rpcError } = await targetClient.rpc('merge_santri_records_atomic', {
    p_primary_id: primaryId,
    p_duplicate_ids: filteredDupIds,
    p_merged_payload: updatePrimaryPayload
  });

  if (!rpcError) {
    return {
      success: true,
      mergedCount: filteredDupIds.length,
      message: `Berhasil menggabungkan ${filteredDupIds.length} data duplikat ke dalam data "${formatSantriName(primary.nama_lengkap)}".`
    };
  }

  const isMissingRpc = rpcError.message.toLowerCase().includes('merge_santri_records_atomic') || rpcError.code === 'PGRST202';
  if (!isMissingRpc) {
    throw new Error('Gagal menggabungkan data duplikat: ' + rpcError.message);
  }

  // Fallback jika RPC belum terpasang: pindahkan seluruh relasi termasuk raport & nilai, batalkan jika ada gagal
  const relTables = ['log_pelanggaran', 'santri_catatan', 'santri_prestasi', 'santri_tagihan', 'pengajuan_santri', 'raport_semester', 'nilai_pelajaran', 'perizinan_pulang', 'kbm_absensi'];
  for (const table of relTables) {
    const { error: relErr } = await targetClient.from(table).update({ santri_id: primaryId }).in('santri_id', filteredDupIds);
    if (relErr && relErr.code !== '42P01' && !relErr.message.includes('does not exist')) {
      throw new Error(`Gagal memindahkan relasi ${table} (${relErr.message}). Penggabungan dibatalkan demi keamanan data.`);
    }
  }

  // 4. Update data utama
  const { error: errUpdPrimary } = await targetClient.from('santri').update(updatePrimaryPayload).eq('id', primaryId);
  if (errUpdPrimary) {
    throw new Error('Gagal memperbarui data santri utama: ' + errUpdPrimary.message);
  }

  // 5. Hapus semua duplikat
  const { error: errDel } = await targetClient.from('santri').delete().in('id', filteredDupIds);
  if (errDel) {
    throw new Error('Gagal menghapus rekaman duplikat: ' + errDel.message);
  }

  return {
    success: true,
    mergedCount: filteredDupIds.length,
    message: `Berhasil menggabungkan ${filteredDupIds.length} data duplikat ke dalam data "${formatSantriName(primary.nama_lengkap)}".`
  };
}

/**
 * Menghapus beberapa santri duplikat sekaligus
 */
export async function batchDeleteSantri(
  santriIds: string[],
  deleteRelations = true,
  targetClient = supabase
): Promise<{ success: boolean; deletedCount: number; message: string }> {
  if (santriIds.length === 0) {
    return { success: true, deletedCount: 0, message: 'Tidak ada santri yang dipilih.' };
  }

  if (deleteRelations) {
    for (const id of santriIds) {
      await Promise.all([
        targetClient.from('log_pelanggaran').delete().eq('santri_id', id),
        targetClient.from('santri_catatan').delete().eq('santri_id', id),
        targetClient.from('santri_prestasi').delete().eq('santri_id', id),
        targetClient.from('santri_tagihan').delete().eq('santri_id', id)
      ]);
    }
  }

  const { error } = await targetClient.from('santri').delete().in('id', santriIds);
  if (error) {
    throw new Error('Gagal menghapus data santri: ' + error.message);
  }

  return {
    success: true,
    deletedCount: santriIds.length,
    message: `Berhasil menghapus ${santriIds.length} data santri duplikat.`
  };
}

/**
 * Menstandarisasikan seluruh nama santri di database menjadi Title Case (Contoh: "Ahmad Said")
 */
export async function standardizeAllDatabaseNames(
  onProgress?: (current: number, total: number, currentName: string) => void,
  targetClient = supabase
): Promise<{ totalChecked: number; totalUpdated: number }> {
  // 1. Ambil semua santri
  let allSantri: any[] = [];
  let from = 0;
  while (true) {
    const { data } = await targetClient.from('santri').select('id, nama_lengkap').range(from, from + 999);
    if (!data || data.length === 0) break;
    allSantri = allSantri.concat(data);
    if (data.length < 1000) break;
    from += 1000;
  }

  // 2. Filter yang format namanya belum standar
  const needsUpdate = allSantri.filter(s => {
    const formatted = formatSantriName(s.nama_lengkap);
    return s.nama_lengkap !== formatted;
  });

  let updatedCount = 0;
  for (let i = 0; i < needsUpdate.length; i++) {
    const s = needsUpdate[i];
    const newName = formatSantriName(s.nama_lengkap);

    const { error } = await targetClient
      .from('santri')
      .update({ nama_lengkap: newName })
      .eq('id', s.id);

    if (!error) updatedCount++;

    if (onProgress) {
      onProgress(i + 1, needsUpdate.length, newName);
    }
  }

  return {
    totalChecked: allSantri.length,
    totalUpdated: updatedCount
  };
}

const MERGEABLE_SCALAR_FIELDS: (keyof Santri)[] = [
  'nis',
  'nisn',
  'nik',
  'jenis_kelamin',
  'tempat_lahir',
  'tanggal_lahir',
  'no_hp_santri',
  'kelas',
  'tanggal_masuk',
  'tahun_masuk',
  'tahun_keluar',
  'alamat_jalan',
  'desa_kelurahan',
  'kecamatan',
  'kabupaten_kota',
  'provinsi',
  'kode_pos',
  'nama_ayah',
  'pekerjaan_ayah',
  'nama_ibu',
  'pekerjaan_ibu',
  'nama_wali',
  'no_hp_wali',
  'foto_url',
  'emis_id'
];

const isFilledValue = (val: unknown): boolean => {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  return s !== '' && s !== '-';
};

const parseTagsSafe = (tagStr: string | null | undefined): string[] => {
  if (!tagStr) return [];
  return tagStr.split(',').map(t => t.trim()).filter(Boolean);
};

/**
 * Menggabungkan dua atau lebih data santri terpilih di Buku Induk ke satu Data Utama.
 * Mendukung penentuan nilai kolom pilihan pengguna (fieldOverrides) dan pelengkapan kolom kosong otomatis.
 */
export async function mergeSelectedSantri(
  primaryId: string,
  selectedIds: string[],
  fieldOverrides?: Partial<Santri> & { catatan?: string },
  targetClient = supabase
): Promise<{ success: boolean; mergedCount: number; updatedSantri: Santri & { catatan?: string }; message: string }> {
  const sourceIds = Array.from(new Set(selectedIds)).filter(id => id !== primaryId);
  if (sourceIds.length === 0) {
    throw new Error('Pilih minimal 2 data santri untuk digabungkan.');
  }

  // 1. Ambil data utama dan data sumber
  const { data: primary, error: errPrimary } = await targetClient
    .from('santri')
    .select('*')
    .eq('id', primaryId)
    .single();

  if (errPrimary || !primary) {
    throw new Error('Data santri utama tidak ditemukan: ' + (errPrimary?.message || ''));
  }

  const { data: sources, error: errSources } = await targetClient
    .from('santri')
    .select('*')
    .in('id', sourceIds);

  if (errSources || !sources || sources.length === 0) {
    throw new Error('Data santri yang akan digabungkan tidak ditemukan.');
  }

  const allRecords = [primary, ...sources];

  // 2. Bangun payload hasil penggabungan seluruh kolom
  const updatePrimaryPayload: Record<string, any> = {
    nama_lengkap: formatSantriName(
      isFilledValue(fieldOverrides?.nama_lengkap) ? String(fieldOverrides!.nama_lengkap) : primary.nama_lengkap
    ),
    status_sinkronisasi: 'Dimodifikasi Manual'
  };

  for (const field of MERGEABLE_SCALAR_FIELDS) {
    if (fieldOverrides && fieldOverrides[field] !== undefined) {
      updatePrimaryPayload[field] = isFilledValue(fieldOverrides[field]) ? fieldOverrides[field] : null;
      continue;
    }

    if (isFilledValue(primary[field])) {
      updatePrimaryPayload[field] = primary[field];
    } else {
      const donor = sources.find((src: any) => isFilledValue(src[field]));
      if (donor) {
        updatePrimaryPayload[field] = donor[field];
      }
    }
  }

  // Status: pakai override jika ada, atau Aktif jika salah satu Aktif
  if (fieldOverrides && isFilledValue(fieldOverrides.status)) {
    updatePrimaryPayload.status = fieldOverrides.status;
  } else if (allRecords.some((r: any) => r.status === 'Aktif')) {
    updatePrimaryPayload.status = 'Aktif';
  } else {
    updatePrimaryPayload.status = primary.status || 'Aktif';
  }

  // Label / Asrama: pakai override jika ada, atau gabungkan seluruh label unik (maks 1 tag berangka sesuai kelas)
  if (fieldOverrides && fieldOverrides.asrama !== undefined) {
    updatePrimaryPayload.asrama = isFilledValue(fieldOverrides.asrama) ? fieldOverrides.asrama : null;
  } else {
    const allTags = allRecords.flatMap((r: any) => parseTagsSafe(r.asrama));
    const nonNumbered = Array.from(new Set(allTags.filter(t => !/\d+/.test(t))));
    const finalKelas = updatePrimaryPayload.kelas ? String(updatePrimaryPayload.kelas).trim() : '';
    const firstNumbered = allTags.find(t => /\d+/.test(t));
    const finalTags = [...nonNumbered];
    if (finalKelas) {
      finalTags.push(finalKelas);
    } else if (firstNumbered) {
      finalTags.push(firstNumbered);
    }
    updatePrimaryPayload.asrama = finalTags.length > 0 ? finalTags.join(', ') : null;
  }

  // Catatan: pakai override jika ada, atau gabungkan isi catatan internal & publik secara terpisah
  if (fieldOverrides && fieldOverrides.catatan !== undefined) {
    updatePrimaryPayload.catatan = isFilledValue(fieldOverrides.catatan) ? fieldOverrides.catatan : null;
  } else {
    const dualNotes = allRecords.map((r: any) => parseDualCatatanPayload(r.catatan));
    const uniqueInternal: string[] = [];
    const uniquePublic: string[] = [];
    dualNotes.forEach(n => {
      const intTrim = n.internal.trim();
      const pubTrim = n.public.trim();
      if (intTrim && intTrim.replace(/<[^>]*>/g, '').trim() && !uniqueInternal.includes(intTrim)) {
        uniqueInternal.push(intTrim);
      }
      if (pubTrim && pubTrim.replace(/<[^>]*>/g, '').trim() && !uniquePublic.includes(pubTrim)) {
        uniquePublic.push(pubTrim);
      }
    });
    if (uniqueInternal.length > 0 || uniquePublic.length > 0) {
      updatePrimaryPayload.catatan = serializeDualCatatanPayload(uniqueInternal.join('<br/>'), uniquePublic.join('<br/>'));
    }
  }

  // 3. Pindahkan seluruh relasi non-keuangan dari tiap data sumber ke data utama (hentikan jika ada gagal agar tidak hilang saat DELETE)
  const criticalRelationalTables = [
    'log_pelanggaran',
    'santri_catatan',
    'santri_prestasi',
    'pengajuan_santri',
    'pengaduan_wali',
    'kbm_absensi',
    'kbm_santri_split',
    'nilai_pelajaran',
    'raport_semester'
  ];

  const migrationFailures: string[] = [];
  for (const srcId of sourceIds) {
    for (const tableName of criticalRelationalTables) {
      const { error } = await targetClient
        .from(tableName)
        .update({ santri_id: primaryId })
        .eq('santri_id', srcId);
      if (error && !String(error.message || '').toLowerCase().includes('does not exist')) {
        // Konflik unique pada kbm_santri_split (1 baris per santri): hapus split sumber jika target sudah punya
        if (tableName === 'kbm_santri_split' && error.code === '23505') {
          await targetClient.from('kbm_santri_split').delete().eq('santri_id', srcId);
        } else {
          migrationFailures.push(`${tableName}: ${error.message}`);
        }
      }
    }
  }

  if (migrationFailures.length > 0) {
    throw new Error(
      `Penggabungan dibatalkan sebelum menghapus data sumber karena pemindahan relasi gagal (${migrationFailures.slice(0, 3).join('; ')}).`
    );
  }

  // 4. Perbarui data utama
  const { data: updatedRow, error: errUpd } = await targetClient
    .from('santri')
    .update(updatePrimaryPayload)
    .eq('id', primaryId)
    .select()
    .single();

  if (errUpd) {
    throw new Error('Gagal memperbarui data utama saat penggabungan: ' + errUpd.message);
  }

  // 5. Hapus data sumber yang sudah digabung
  const { error: errDel } = await targetClient.from('santri').delete().in('id', sourceIds);
  if (errDel) {
    throw new Error('Gagal menghapus data santri yang digabungkan: ' + errDel.message);
  }

  return {
    success: true,
    mergedCount: sourceIds.length,
    updatedSantri: updatedRow || { ...primary, ...updatePrimaryPayload },
    message: `Berhasil menggabungkan ${sourceIds.length + 1} data santri ke "${formatSantriName(updatePrimaryPayload.nama_lengkap)}".`
  };
}
