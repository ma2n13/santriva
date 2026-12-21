import { supabase } from '../lib/supabase';

export type PengaduanTujuan = 'Kepala Madrasah' | 'Ketua Yayasan' | 'Wali Kelas';

export const PENGADUAN_TUJUAN_LIST: PengaduanTujuan[] = [
  'Kepala Madrasah',
  'Ketua Yayasan',
  'Wali Kelas'
];

export const PENGADUAN_JENIS_LIST: string[] = [
  'Perundungan (Bullying)',
  'Pencurian / Kehilangan Barang',
  'Kekerasan Fisik / Verbal',
  'Pelanggaran Tata Tertib / Pergaulan',
  'Fasilitas / Kebersihan Asrama & Kelas',
  'Kesehatan / Pelayanan Santri',
  'Lainnya'
];

export interface PengaduanRecord {
  id: string;
  santri_id?: string | null;
  santri_nama: string;
  santri_kelas?: string | null;
  ditujukan_kepada: PengaduanTujuan;
  jenis_pengaduan: string;
  tanggal_kejadian: string; // YYYY-MM-DD
  waktu_kejadian?: string | null;
  lokasi_kejadian: string;
  terduga_terlibat: string;
  kronologi: string;
  nama_pelapor?: string | null;
  no_hp_pelapor?: string | null;
  rahasia_pelapor?: boolean;
  status: 'Menunggu' | 'Diproses' | 'Selesai';
  tanggapan?: string | null;
  ditanggapi_oleh?: string | null;
  created_at: string;
  _source?: 'pengaduan_wali' | 'pengajuan_santri';
}

export interface CreatePengaduanInput {
  santri_id?: string | null;
  santri_nama: string;
  santri_kelas?: string | null;
  ditujukan_kepada: PengaduanTujuan;
  jenis_pengaduan: string;
  tanggal_kejadian: string;
  waktu_kejadian?: string;
  lokasi_kejadian: string;
  terduga_terlibat: string;
  kronologi: string;
  nama_pelapor?: string;
  no_hp_pelapor?: string;
  rahasia_pelapor?: boolean;
}

function mapRowFromPengajuan(row: any): PengaduanRecord {
  const d = row.data_pengajuan || {};
  const statusMap: Record<string, 'Menunggu' | 'Diproses' | 'Selesai'> = {
    Menunggu: 'Menunggu',
    Diproses: 'Diproses',
    Disetujui: 'Selesai',
    Selesai: 'Selesai',
    Ditolak: 'Selesai'
  };
  return {
    id: row.id,
    santri_id: row.santri_id,
    santri_nama: d.santri_nama || '-',
    santri_kelas: d.santri_kelas || null,
    ditujukan_kepada: d.ditujukan_kepada || 'Wali Kelas',
    jenis_pengaduan: d.jenis_pengaduan || 'Lainnya',
    tanggal_kejadian: d.tanggal_kejadian || '',
    waktu_kejadian: d.waktu_kejadian || null,
    lokasi_kejadian: d.lokasi_kejadian || '-',
    terduga_terlibat: d.terduga_terlibat || '-',
    kronologi: d.kronologi || '',
    nama_pelapor: d.nama_pelapor || null,
    no_hp_pelapor: d.no_hp_pelapor || null,
    rahasia_pelapor: Boolean(d.rahasia_pelapor),
    status: d.status_pengaduan || statusMap[row.status_pengajuan] || 'Menunggu',
    tanggapan: row.catatan_admin || d.tanggapan || null,
    ditanggapi_oleh: d.ditanggapi_oleh || null,
    created_at: row.created_at,
    _source: 'pengajuan_santri'
  };
}

export async function submitPengaduanWali(input: CreatePengaduanInput): Promise<PengaduanRecord> {
  const payload = {
    santri_id: input.santri_id || null,
    santri_nama: input.santri_nama,
    santri_kelas: input.santri_kelas || null,
    ditujukan_kepada: input.ditujukan_kepada,
    jenis_pengaduan: input.jenis_pengaduan,
    tanggal_kejadian: input.tanggal_kejadian,
    waktu_kejadian: input.waktu_kejadian || null,
    lokasi_kejadian: input.lokasi_kejadian,
    terduga_terlibat: input.terduga_terlibat,
    kronologi: input.kronologi,
    nama_pelapor: input.nama_pelapor || null,
    no_hp_pelapor: input.no_hp_pelapor || null,
    rahasia_pelapor: Boolean(input.rahasia_pelapor),
    status: 'Menunggu' as const
  };

  // 1. Coba simpan ke tabel utama pengaduan_wali
  const { data, error } = await supabase
    .from('pengaduan_wali')
    .insert([payload])
    .select('*')
    .single();

  if (!error && data) {
    return { ...data, _source: 'pengaduan_wali' } as PengaduanRecord;
  }

  // 2. Fallback otomatis ke pengajuan_santri jika tabel pengaduan_wali belum dimigrasi
  const { data: fbData, error: fbErr } = await supabase
    .from('pengajuan_santri')
    .insert([
      {
        santri_id: input.santri_id || null,
        jenis_pengajuan: 'Pengaduan',
        status_pengajuan: 'Menunggu',
        data_pengajuan: {
          ...payload,
          status_pengaduan: 'Menunggu'
        }
      }
    ])
    .select('*')
    .single();

  if (fbErr) {
    throw new Error(fbErr.message || error?.message || 'Gagal mengirim pengaduan.');
  }

  return mapRowFromPengajuan(fbData);
}

export async function fetchPengaduanBySantri(santriId: string): Promise<PengaduanRecord[]> {
  const results: PengaduanRecord[] = [];

  try {
    const { data, error } = await supabase
      .from('pengaduan_wali')
      .select('*')
      .eq('santri_id', santriId)
      .order('created_at', { ascending: false });
    if (!error && data) {
      results.push(...data.map((r: any) => ({ ...r, _source: 'pengaduan_wali' as const })));
    }
  } catch {
    // ignore if table does not exist yet
  }

  try {
    const { data, error } = await supabase
      .from('pengajuan_santri')
      .select('*')
      .eq('santri_id', santriId)
      .eq('jenis_pengajuan', 'Pengaduan')
      .order('created_at', { ascending: false });
    if (!error && data) {
      results.push(...data.map(mapRowFromPengajuan));
    }
  } catch {
    // ignore
  }

  return results.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export async function fetchAllPengaduanWali(): Promise<PengaduanRecord[]> {
  const results: PengaduanRecord[] = [];

  try {
    const { data, error } = await supabase
      .from('pengaduan_wali')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) {
      results.push(...data.map((r: any) => ({ ...r, _source: 'pengaduan_wali' as const })));
    }
  } catch {
    // ignore
  }

  try {
    const { data, error } = await supabase
      .from('pengajuan_santri')
      .select('*')
      .eq('jenis_pengajuan', 'Pengaduan')
      .order('created_at', { ascending: false });
    if (!error && data) {
      results.push(...data.map(mapRowFromPengajuan));
    }
  } catch {
    // ignore
  }

  return results.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export async function updatePengaduanStatus(
  record: PengaduanRecord,
  status: 'Menunggu' | 'Diproses' | 'Selesai',
  tanggapan: string,
  ditanggapiOleh: string
): Promise<void> {
  if (record._source === 'pengaduan_wali') {
    const { error } = await supabase
      .from('pengaduan_wali')
      .update({
        status,
        tanggapan: tanggapan.trim() || null,
        ditanggapi_oleh: ditanggapiOleh
      })
      .eq('id', record.id);
    if (error) throw new Error(error.message);
    return;
  }

  const mappedStatus = status === 'Selesai' ? 'Disetujui' : 'Menunggu';
  const { data: existing } = await supabase
    .from('pengajuan_santri')
    .select('data_pengajuan')
    .eq('id', record.id)
    .maybeSingle();

  const updatedPayload = {
    ...(existing?.data_pengajuan || {}),
    status_pengaduan: status,
    tanggapan: tanggapan.trim() || null,
    ditanggapi_oleh: ditanggapiOleh
  };

  const { error } = await supabase
    .from('pengajuan_santri')
    .update({
      status_pengajuan: mappedStatus,
      catatan_admin: tanggapan.trim() || null,
      data_pengajuan: updatedPayload
    })
    .eq('id', record.id);

  if (error) throw new Error(error.message);
}
