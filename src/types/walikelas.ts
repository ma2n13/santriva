import type { Santri } from './index';

export type TingkatPerhatian = 'kritis' | 'perhatian' | 'cukup' | 'baik' | 'istimewa';

export interface DetailNilaiSantri {
  mapel_id: string;
  nama_mapel: string;
  nilai: number;
  kkm: number;
  predikat: string;
  catatan?: string;
}

export interface WaliKelasStudentSummary {
  santri: Santri;
  akademik: {
    rata_rata: number;
    total_nilai: number;
    mapel_diisi: number;
    total_mapel: number;
    mapel_dibawah_kkm: number;
    detail_nilai: DetailNilaiSantri[];
  };
  kehadiran: {
    persentase: number;
    total_jam: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
  };
  ketertiban: {
    total_pelanggaran: number;
    takzir_selesai: number;
    takzir_belum: number;
    pelanggaran_terakhir?: string;
    kategori_terbanyak?: string;
  };
  perizinan: {
    status_izin: 'Di Pondok' | 'Izin Pulang' | 'Terlambat Kembali';
    sedang_izin: boolean;
    izin_aktif?: {
      startDate: string;
      endDate: string;
      reason?: string;
      isOverdue?: boolean;
    };
    total_izin_semester: number;
  };
  keuangan: {
    total_tagihan: number;
    total_bayar: number;
    sisa_tunggakan: number;
    status_bayar: 'Lunas' | 'Ada Tunggakan' | 'Belum Ada Tagihan';
  };
  perhatian: {
    level: TingkatPerhatian;
    badge_label: string;
    reasons: string[];
    is_urgent: boolean;
  };
  catatan_wali_kelas?: string;
}

export interface WaliKelasMapelProgress {
  mapel_id: string;
  nama_mapel: string;
  kode_guru: string;
  nama_guru: string;
  no_hp_guru?: string;
  santri_dinilai: number;
  total_santri: number;
  persentase: number;
  status: 'lengkap' | 'sebagian' | 'belum_diisi';
  rata_rata_mapel: number;
}

export interface WaliKelasClassOverview {
  kelas: string;
  tahun_ajaran: string;
  semester: 'Ganjil' | 'Genap';
  total_santri: number;
  total_putra: number;
  total_putri: number;
  progres_mapel: {
    total_mapel: number;
    mapel_lengkap: number;
    mapel_sebagian: number;
    mapel_belum: number;
    persentase_kelengkapan: number;
  };
  rata_rata_kelas: number;
  rata_rata_kehadiran: number;
  total_santri_perlu_perhatian: number;
  total_santri_takzir_aktif: number;
  total_santri_ada_tunggakan: number;
  total_santri_sedang_izin: number;
}
