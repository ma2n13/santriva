/**
 * Utilitas standarisasi tampilan status santri
 * Memastikan seluruh tampilan status "Keluar" menjadi "Keluar/Pindah" secara konsisten
 * sambil tetap menjaga kompatibilitas dengan data lama di database ("Keluar", "Keluar / Pindah", dll).
 */
export function formatSantriStatus(status: string | null | undefined): string {
  if (!status || !status.trim()) return 'Aktif';
  const norm = status.trim().toLowerCase();
  if (norm === 'keluar' || norm === 'keluar / pindah' || norm === 'keluar/pindah' || norm === 'mutasi' || norm === 'pindah') {
    return 'Keluar/Pindah';
  }
  if (norm === 'alumni' || norm === 'alumni/lulus' || norm === 'alumni / lulus' || norm === 'lulus') {
    return 'Alumni/Lulus';
  }
  if (norm === 'aktif') {
    return 'Aktif';
  }
  return status.trim();
}

export function isSantriStatusActive(status: string | null | undefined): boolean {
  if (!status || !status.trim()) return true;
  const st = status.toLowerCase();
  return !st.includes('alumni') && !st.includes('lulus') && !st.includes('keluar') && !st.includes('pindah') && !st.includes('mutasi') && !st.includes('nonaktif') && !st.includes('dihapus');
}
