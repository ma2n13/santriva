export type SemesterType = 'Ganjil' | 'Genap';
export type RaportInputSource = 'sistem' | 'manual' | 'ocr';

export interface MataPelajaranRaportDef {
  id: string;
  nama_ar: string; // Nama Arab (e.g. النحو)
  nama_id: string; // Nama Indonesia (e.g. Nahwu)
  kategori: 'Pesantren' | 'Diniyah' | 'Umum';
  kkm: number; // Nilai KKM standar (cth: 70)
  urutan: number;
}

export type PredikatRaportAr = 'ممتاز' | 'جيد جداً' | 'جيد' | 'مقبول' | 'راسب';
export type PredikatRaportId = 'Istimewa' | 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang';

export interface NilaiMapelItem {
  mapel_id: string;
  nama_ar: string;
  nama_id: string;
  nilai_angka: number; // 0 - 100
  predikat_ar: PredikatRaportAr;
  predikat_id: PredikatRaportId;
  nilai_huruf_ar: string; // Terbilang Arab (e.g. 'خمسة وتسعون')
  catatan_ar?: string;
}

export interface KehadiranKbmSummary {
  total_jam_wajib: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  persentase: number;
  status_evaluasi: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perhatian' | 'Kritis';
}

export interface KedisiplinanPondokSummary {
  total_pelanggaran: number;
  selesai_tazir: number;
  belum_tazir: number;
  predikat_disiplin_ar: 'ممتاز' | 'جيد جداً' | 'جيد' | 'مقبول' | 'ضعيف';
  predikat_disiplin_id: string;
  kategori_terbanyak?: string;
  catatan_takziran?: string;
}

export interface AiReviewSection {
  analisa_akademik: string; // Analisa nilai dan capaian KBM (Bahasa Indonesia)
  evaluasi_kedisiplinan: string; // Analisa kedisiplinan pondok & kepatuhan tata tertib (Bahasa Indonesia)
  masukan_santri: string; // Motivasi dan nasihat langsung untuk santri (Bahasa Indonesia)
  saran_orangtua: string; // Panduan pendampingan bagi orang tua/wali di rumah (Bahasa Indonesia)
  catatan_wali_kelas?: string; // Catatan tambahan langsung dari wali kelas
  status_tinjauan: 'Draft' | 'Ditinjau' | 'Disetujui';
  generated_at?: string;
  model_used?: string;
  ditinjau_oleh?: string;
  ditinjau_at?: string;
  /** Metadata sumber input (disimpan di JSONB agar kompatibel lintas migrasi DB) */
  input_source?: RaportInputSource;
  is_historical?: boolean;
  preserve_manual_summary?: boolean;
  manual_peringkat?: boolean;
  ocr_model_used?: string;
}

export interface KeputusanKenaikan {
  status: 'naik' | 'tinggal' | 'lulus' | '';
  kelas_tujuan: string;
  catatan?: string;
}

export interface RaportSemesterRecord {
  id: string; // `raport_${santri_id}_${tahun_ajaran}_${semester}`
  santri_id: string;
  tahun_ajaran: string; // '2026/2027'
  semester: SemesterType;
  semester_ar: string; // 'الفصل الدراسي الأول' | 'الفصل الدراسي الثاني'
  kelas: string;
  nama_lengkap: string;
  nama_arab?: string;
  nama_arab_verified?: boolean;
  nis: string | null;
  nisn: string | null;
  asrama: string | null;
  kode_unik?: string | null;
  tempat_lahir?: string | null;
  tanggal_lahir?: string | null;
  nama_orangtua_wali?: string | null;
  alamat_lengkap?: string | null;
  pekerjaan_orangtua?: string | null;

  nilai_items: NilaiMapelItem[];
  total_nilai: number;
  rata_rata: number;
  peringkat: number;
  total_santri_kelas: number;

  kbm_summary: KehadiranKbmSummary;
  pondok_summary: KedisiplinanPondokSummary;
  ai_review: AiReviewSection;

  wali_kelas_nama: string;
  wali_kelas_nip?: string;
  kepala_madrasah_nama: string;
  tanggal_raport_hijri: string;
  tanggal_raport_masehi: string;

  keputusan_kenaikan?: KeputusanKenaikan | null;

  status: 'Draft' | 'Ditinjau' | 'Final';
  catatan_wali_kelas?: string;
  input_source?: RaportInputSource;
  is_historical?: boolean;
  preserve_manual_summary?: boolean;
  manual_peringkat?: boolean;
  ocr_model_used?: string;
  created_at: string;
  updated_at: string;
}

export interface RaportFilterOptions {
  tahun_ajaran: string;
  semester: SemesterType;
  kelas: string;
  searchQuery?: string;
}
