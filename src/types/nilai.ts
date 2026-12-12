export interface NilaiSiswaItem {
  id: string; // `${santri_id}_${mapel_id}_${tahun_ajaran}_${semester}`
  santri_id: string;
  nama_santri: string;
  nis: string | null;
  nisn: string | null;
  kelas: string;
  mapel_id: string;
  nama_mapel: string;
  kode_guru?: string;
  nama_guru?: string;
  tahun_ajaran: string;
  semester: 'Ganjil' | 'Genap';

  // Nilai Komponen
  uh1: number | null;
  uh2: number | null;
  uh3: number | null;
  rata_uh: number; // Rata-rata Ulangan Harian
  uas: number | null; // Ujian Akhir Semester (PAS)
  kehadiran: number | null; // Persentase Kehadiran Semester (%)
  tugas?: number | null; // Nilai Tugas / Praktik Tambahan
  uts?: number | null; // Deprecated (PTS ditiadakan untuk pesantren)
  nilai_raport: number; // Nilai Akhir Raport

  // Predikat & Terbilang
  predikat_ar: string; // ممتاز / جيد جداً / جيد / مقبول / راسب
  predikat_id: string; // Istimewa / Sangat Baik / Baik / Cukup / Kurang
  nilai_huruf_ar: string; // Terbilang Arab

  catatan?: string;
  updated_at?: string;
}

export interface BobotNilaiConfig {
  persen_uh: number; // default: 30%
  persen_uas: number; // default: 50%
  persen_kehadiran: number; // default: 20%
  persen_tugas?: number; // default: 0%
  aktif_uh?: boolean;
  aktif_uas?: boolean;
  aktif_kehadiran?: boolean;
  aktif_tugas?: boolean;
  persen_uts?: number; // Deprecated
}

export { ALL_SANTRIVA_CLASSES, type SantrivaClass } from '../utils/classMapping';

export interface TeacherMapelAssignment {
  kode_guru: string;
  nama_guru: string;
  nama_mapel: string;
  mapel_id: string;
  kelas_list: string[];
}

export interface NilaiUploadPreviewRow {
  nis: string;
  nama_santri: string;
  santri_id?: string;
  matched: boolean;
  uh1: number | null;
  uh2: number | null;
  uh3: number | null;
  rata_uh: number;
  uas: number | null;
  kehadiran?: number | null;
  tugas?: number | null;
  uts?: number | null;
  nilai_raport: number;
  catatan?: string;
  old_nilai_raport?: number;
}

export interface NilaiUploadResult {
  fileName: string;
  totalRows: number;
  matchedCount: number;
  unmatchedCount: number;
  rows: NilaiUploadPreviewRow[];
  warningMessage?: string;
}
