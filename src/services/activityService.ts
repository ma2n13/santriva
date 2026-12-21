import { supabase } from '../lib/supabase';
import { srcSupabase } from './legacySyncService';
import { quotePostgrestValue } from '../utils/security';

export interface UserActivityRecord {
  id: string;
  timestamp: string; // ISO string
  type: 'absensi' | 'takziran' | 'perizinan' | 'auth' | 'sistem';
  action: string;
  detail: string;
  badgeLabel?: string;
}

/**
 * Mencatat log aktivitas pengguna ke tabel user_activity_logs di Supabase Santriva
 */
export async function logUserActivity(payload: {
  userId?: string;
  email?: string;
  userName?: string;
  action: string;
  detail?: string;
  type?: 'absensi' | 'takziran' | 'perizinan' | 'auth' | 'sistem';
}) {
  try {
    await supabase.from('user_activity_logs').insert([{
      user_id: payload.userId || null,
      email: payload.email || null,
      user_name: payload.userName || null,
      action: payload.action,
      details: payload.detail || null,
      type: payload.type || 'sistem',
      created_at: new Date().toISOString()
    }]);
  } catch {
    // Abaikan jika tabel belum ada di database
  }
}

/**
 * Mengambil hingga 40 record aktivitas terakhir untuk seorang pengguna
 * Mengagregasikan data dari:
 * 1. user_activity_logs (Santriva)
 * 2. log_pelanggaran (Santriva) - input & takzir absensi
 * 3. perizinan_pulang (Santriva) - pencatatan kepulangan santri
 * 4. manage_users (santri-app / Santriva) - last_seen & last_action
 */
export async function fetchUserActivities(user: {
  id?: string;
  email?: string;
  nama_lengkap?: string;
  nickname?: string;
}): Promise<UserActivityRecord[]> {
  const activities: UserActivityRecord[] = [];
  const searchTerms: string[] = [];

  if (user.nama_lengkap) searchTerms.push(user.nama_lengkap.trim());
  if (user.nickname && !searchTerms.includes(user.nickname.trim())) searchTerms.push(user.nickname.trim());
  if (user.email) {
    const handle = user.email.split('@')[0].trim();
    if (!searchTerms.includes(handle)) searchTerms.push(handle);
  }

  const primarySearch = searchTerms[0] || user.email || 'Pengguna';

  // 1. Ambil dari tabel log_pelanggaran (Absensi & Takziran santri)
  try {
    const searchFilter = searchTerms
      .map(term => {
        const quoted = quotePostgrestValue(`%${term}%`);
        return `input_by.ilike.${quoted},tazir_by.ilike.${quoted}`;
      })
      .join(',');

    if (!searchFilter) throw new Error('Empty search terms');

    const { data: logs } = await supabase
      .from('log_pelanggaran')
      .select('id, tgl_melanggar, input_by, tazir_by, created_at, status_tazir, keterangan, santri(nama_lengkap), master_jenis(nama)')
      .or(searchFilter)
      .order('created_at', { ascending: false })
      .limit(40);

    if (logs && logs.length > 0) {
      logs.forEach((l: any) => {
        const santriName = l.santri?.nama_lengkap || 'Santri';
        const jenisName = l.master_jenis?.nama || 'Kegiatan';
        
        const isInput = searchTerms.some(t => l.input_by && l.input_by.toLowerCase().includes(t.toLowerCase()));
        const isTazir = searchTerms.some(t => l.tazir_by && l.tazir_by.toLowerCase().includes(t.toLowerCase()));

        if (isInput) {
          activities.push({
            id: `log-in-${l.id}`,
            timestamp: l.created_at || l.tgl_melanggar || new Date().toISOString(),
            type: 'absensi',
            action: `Input Absensi: ${jenisName}`,
            detail: `Mencatat ketidakhadiran santri ${santriName}${l.keterangan ? ` (Ket: ${l.keterangan})` : ''} - Status Takzir: ${l.status_tazir || 'Belum'}`,
            badgeLabel: 'Absensi'
          });
        }

        if (isTazir && (!isInput || l.status_tazir === 'Sudah')) {
          activities.push({
            id: `log-tz-${l.id}`,
            timestamp: l.created_at || l.tgl_melanggar || new Date().toISOString(),
            type: 'takziran',
            action: `Penyelesaian Takziran: ${jenisName}`,
            detail: `Mengesahkan pelaksanaan takzir santri ${santriName}`,
            badgeLabel: 'Takziran'
          });
        }
      });
    }
  } catch (err) {
    console.warn('Gagal memuat log_pelanggaran:', err);
  }

  // 2. Ambil dari tabel perizinan_pulang
  try {
    const searchFilter = searchTerms
      .map(term => `created_by.ilike.${quotePostgrestValue(`%${term}%`)}`)
      .join(',');

    if (searchFilter) {
      const { data: perizinan } = await supabase
        .from('perizinan_pulang')
        .select('*')
        .or(searchFilter)
        .order('created_at', { ascending: false })
        .limit(40);

      if (perizinan && perizinan.length > 0) {
        perizinan.forEach((p: any) => {
          activities.push({
            id: `pz-${p.id}`,
            timestamp: p.created_at || new Date().toISOString(),
            type: 'perizinan',
            action: 'Mencatat Perizinan Pulang Santri',
            detail: `Santri: ${p.santri_nama} | Status: ${p.status} | Pulang: ${p.tgl_pulang} s/d Rencana: ${p.rencana_kembali || '-'}${p.alasan ? ` (Alasan: ${p.alasan})` : ''}`,
            badgeLabel: 'Perizinan'
          });
        });
      }
    }
  } catch (err) {
    console.warn('Gagal memuat perizinan_pulang:', err);
  }

  // 3. Ambil dari user_activity_logs Santriva jika tabel sudah tersedia
  try {
    const orParts: string[] = [];
    if (user.email) orParts.push(`email.eq.${quotePostgrestValue(user.email)}`);
    if (primarySearch) orParts.push(`user_name.ilike.${quotePostgrestValue(`%${primarySearch}%`)}`);

    const { data: userLogs } = orParts.length > 0
      ? await supabase
          .from('user_activity_logs')
          .select('*')
          .or(orParts.join(','))
          .order('created_at', { ascending: false })
          .limit(40)
      : { data: [] };

    if (userLogs && userLogs.length > 0) {
      userLogs.forEach((ul: any) => {
        activities.push({
          id: `ual-${ul.id}`,
          timestamp: ul.created_at,
          type: ul.type || 'sistem',
          action: ul.action,
          detail: ul.details || '-',
          badgeLabel: ul.type === 'auth' ? 'Login' : 'Sistem'
        });
      });
    }
  } catch {
    // Abaikan jika tabel belum ada
  }

  // 4. Ambil snapshot last_seen & last_action dari manage_users
  try {
    let muData: any = null;
    if (user.email) {
      const { data } = await srcSupabase
        .from('manage_users')
        .select('*')
        .eq('email', user.email)
        .maybeSingle();
      muData = data;
    }

    if (muData) {
      if (muData.last_seen) {
        activities.push({
          id: `mu-seen-${muData.id}`,
          timestamp: muData.last_seen,
          type: 'auth',
          action: 'Masuk ke Sistem (Login Terakhir)',
          detail: `Sesi login aktif terakhir pengguna pada perangkat`,
          badgeLabel: 'Login'
        });
      }
      if (muData.last_action && muData.last_action.toLowerCase() !== 'login') {
        activities.push({
          id: `mu-act-${muData.id}`,
          timestamp: muData.last_seen || muData.created_at || new Date().toISOString(),
          type: 'sistem',
          action: 'Aktivitas Terakhir di santri-app',
          detail: muData.last_action,
          badgeLabel: 'santri-app'
        });
      }
    }
  } catch {
    // Abaikan error legacy
  }

  // Urutkan seluruh aktivitas secara kronologis descending (terbaru di atas)
  activities.sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime() || 0;
    const timeB = new Date(b.timestamp).getTime() || 0;
    return timeB - timeA;
  });

  // Ambil maksimal 40 record aktivitas terakhir
  return activities.slice(0, 40);
}
