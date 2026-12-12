export type DayOfWeek = 'Sabtu' | 'Ahad' | 'Senin' | 'Selasa' | 'Rabu' | 'Kamis';

export const KBM_DAYS: DayOfWeek[] = ['Sabtu', 'Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis'];

export interface JamPelajaranDef {
  jam_ke: number;
  label: string;
  waktu: string;
  mulai: string;
  selesai: string;
}

export const KBM_HOURS_DEF: JamPelajaranDef[] = [
  { jam_ke: 1, label: 'Jam 1', waktu: '07.00 - 07.55', mulai: '07:00', selesai: '07:55' },
  { jam_ke: 2, label: 'Jam 2', waktu: '07.55 - 08.35', mulai: '07:55', selesai: '08:35' },
  { jam_ke: 3, label: 'Jam 3', waktu: '08.35 - 09.15', mulai: '08:35', selesai: '09:15' },
  { jam_ke: 4, label: 'Jam 4', waktu: '09.15 - 09.55', mulai: '09:15', selesai: '09:55' },
  { jam_ke: 5, label: 'Jam 5', waktu: '10.15 - 10.55', mulai: '10:15', selesai: '10:55' },
  { jam_ke: 6, label: 'Jam 6', waktu: '10.55 - 11.35', mulai: '10:55', selesai: '11:35' },
  { jam_ke: 7, label: 'Jam 7', waktu: '11.35 - 12.15', mulai: '11:35', selesai: '12:15' }
];

export const KBM_CLASSES = ['VII', 'VIII', 'IX A', 'IX B', 'X', 'XI', 'XII'] as const;
export type KbmClass = (typeof KBM_CLASSES)[number];

export interface MasterGuru {
  id: string;
  kode: string; // Misal: A, B, C, DD, MM, VV
  nama_guru: string;
  hari_mengajar: string; // Misal: "Selasa, Rabu, Kamis"
  waktu_mengajar: string; // Misal: "3 sd 4" atau "FULL"
  kontak_wa?: string;
  status_aktif: boolean;
  catatan?: string;
}

export interface MasterGuruMapel {
  id: string;
  kode_guru: string;
  index_mapel: number; // 1, 2, 3...
  nama_mapel: string;
  kategori?: 'Pesantren' | 'Kemenag' | 'Umum';
  tingkat?: string;
}

export interface JadwalSlot {
  id: string; // Unique ID, cth: '2026/2027_Ganjil_Sabtu_1_VII'
  tahun_ajaran: string; // Misal: '2026/2027'
  semester: 'Ganjil' | 'Genap';
  hari: DayOfWeek;
  jam_ke: number; // 1 s/d 7
  waktu: string;
  kelas: string; // 'VII', 'VIII', 'IX A', 'IX B', 'X', 'XI', 'XII'
  kode_slot: string; // Format e.g. "MM1", "TT1", "DD3"
  kode_guru: string;
  index_mapel: number;
  nama_guru: string;
  nama_mapel: string;
  is_kbm_bersama: boolean; // Jika kelas paralel (cth IX A & IX B) digabung di waktu & mapel sama
  ruangan?: string;
  catatan?: string;
  updated_at?: string;
}

export interface BebanMengajarDetail {
  index: number;
  mapel: string;
  target_kelas: string;
  jam: number;
}

export interface BebanMengajarGuru {
  no: number;
  kode: string;
  nama_guru: string;
  details: BebanMengajarDetail[];
  total_jam: number;
}

export interface ConflictInfo {
  type: 'bentrok_guru' | 'luar_ketersediaan_hari' | 'luar_ketersediaan_jam' | 'beban_lebih';
  message: string;
  severity: 'warning' | 'error';
  slotId: string;
  relatedSlotId?: string;
}

export interface AbsensiGuruRecord {
  id: string; // `${tanggal}_${jam_ke}_${kelas}_${kode_guru}`
  tanggal: string; // YYYY-MM-DD
  hari: DayOfWeek;
  jam_ke: number;
  kelas: string;
  kode_guru: string;
  nama_guru: string;
  nama_mapel: string;
  status_kehadiran: 'Hadir' | 'Izin' | 'Sakit' | 'Tanpa Keterangan' | 'Tugas Luar' | 'Alpha' | 'Diganti';
  guru_pengganti_kode?: string;
  guru_pengganti_nama?: string;
  keterangan?: string;
  waktu_presensi?: string;
  recorded_by?: string;
}

export interface IzinGuruRecord {
  id: string;
  kode_guru: string;
  nama_guru: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  kategori_izin: 'Sakit' | 'Keperluan Keluarga' | 'Tugas Pesantren' | 'Lainnya';
  keterangan: string;
  tugas_santri?: string;
  surat_dokter?: string;
  ditujukan_kepada?: string;
  catatan_kepala_madrasah?: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  inval_assignments?: Array<{
    tanggal: string;
    jam_ke: number;
    kelas: string;
    guru_pengganti_kode: string;
    guru_pengganti_nama: string;
  }>;
  created_at: string;
}

export interface ImportPreviewItem {
  hari: DayOfWeek;
  jam_ke: number;
  waktu: string;
  kelas: string;
  kode_slot: string;
  kode_guru: string;
  index_mapel: number;
  nama_guru: string;
  nama_mapel: string;
  is_kbm_bersama: boolean;
  valid: boolean;
  error?: string;
}
