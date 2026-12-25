import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Save,
  Upload,
  Camera,
  Sparkles,
  ScanLine,
  Edit3,
  Plus,
  Trash2,
  KeyRound,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  CalendarDays,
  Eye,
  EyeOff,
  FileText,
  History,
  UserCheck,
  Search,
  Check,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { ALL_SANTRIVA_CLASSES } from '../../utils/classMapping';
import { formatSantriName } from '../../utils/nameFormat';
import { getGeminiApiKey, setGeminiApiKey, syncGeminiKeysFromSupabase } from '../../lib/gemini';
import { getPredikatRaport, scoreToArabicWords, roundRataRata, formatRataRata, MADRASAH_INFO } from '../../data/initialRaportData';
import {
  getArabicSubjectName,
  getSemesterPeriodConfig,
  getSantriArabicName,
  getNextClassSuggestion,
  getActiveKkm
} from '../../services/academicSettingsService';
import {
  getCachedWaliKelasForClass,
  resolveWaliKelasForClass,
  isPlaceholderWaliKelasName
} from '../../services/waliKelasResolver';
import { getDistinctSubjectsByClass } from '../../services/jadwalPelajaranService';
import {
  fetchAllSantriForRaportPicker,
  getAvailableTahunAjaranOptions,
  getRaportRecordByKey,
  updateRaportRecord,
  generateRaportAiAnalysis,
  isPastAcademicPeriod,
  buildSemesterAr
} from '../../services/raportService';
import {
  parseRaportDocumentsWithOcr,
  DARUTTAUHID_BOOKLET_SUBJECTS,
  convertArabicDigitsToLatin,
  type RaportOcrResult,
  type OcrSemesterPayload
} from '../../services/raportOcrService';
import type { Santri } from '../../types';
import type {
  RaportSemesterRecord,
  NilaiMapelItem,
  SemesterType,
  KeputusanKenaikan,
  KedisiplinanPondokSummary,
  AiReviewSection
} from '../../types/raport';

export interface LockedSantriInfo {
  id: string;
  nama_lengkap: string;
  nama_arab?: string | null;
  nis?: string | null;
  nisn?: string | null;
  kelas?: string | null;
  asrama?: string | null;
  kode_unik?: string | null;
}

interface SemesterFormDraft {
  semester: SemesterType;
  nilai_items: NilaiMapelItem[];
  ocr_total_printed?: number | null;
  ocr_average_printed?: number | null;
  discrepancy_warning?: string;
  peringkat: number;
  total_santri_kelas: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  total_pelanggaran: number;
  predikat_disiplin_ar: KedisiplinanPondokSummary['predikat_disiplin_ar'];
  predikat_disiplin_id: string;
  catatan_takziran: string;
  wali_kelas_nama: string;
  wali_kelas_nip: string;
  kepala_madrasah_nama: string;
  tanggal_raport_masehi: string;
  tanggal_raport_hijri: string;
  keputusan_status: KeputusanKenaikan['status'];
  keputusan_kelas_tujuan: string;
  keputusan_catatan: string;
  catatan_wali_kelas: string;
  ai_review: AiReviewSection;
  status: RaportSemesterRecord['status'];
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (savedRecords: RaportSemesterRecord[]) => void;
  initialMode?: 'manual' | 'ocr';
  lockedSantri?: LockedSantriInfo | null;
  initialTahunAjaran?: string;
  initialSemester?: SemesterType;
  initialKelas?: string;
  initialRecord?: RaportSemesterRecord | null;
  onOpenExcelImport?: () => void;
}

function createEmptySemesterDraft(
  tahunAjaran: string,
  semester: SemesterType,
  kelas: string
): SemesterFormDraft {
  const periodCfg = getSemesterPeriodConfig(tahunAjaran, semester);
  const nextClass = getNextClassSuggestion(kelas);
  const isPast = isPastAcademicPeriod(tahunAjaran, semester);

  return {
    semester,
    nilai_items: [],
    ocr_total_printed: null,
    ocr_average_printed: null,
    discrepancy_warning: undefined,
    peringkat: 0,
    total_santri_kelas: 0,
    hadir: 0,
    sakit: 0,
    izin: 0,
    alpha: 0,
    total_pelanggaran: 0,
    predikat_disiplin_ar: 'جيد جداً',
    predikat_disiplin_id: 'Sangat Baik',
    catatan_takziran: '',
    wali_kelas_nama: getCachedWaliKelasForClass(kelas) || '',
    wali_kelas_nip: '',
    kepala_madrasah_nama: MADRASAH_INFO.kepala_madrasah,
    tanggal_raport_masehi: periodCfg.tanggal_raport_masehi,
    tanggal_raport_hijri: periodCfg.tanggal_raport_hijri,
    keputusan_status: '',
    keputusan_kelas_tujuan: nextClass.kelasNaik,
    keputusan_catatan: '',
    catatan_wali_kelas: '',
    ai_review: {
      analisa_akademik: '',
      evaluasi_kedisiplinan: '',
      masukan_santri: '',
      saran_orangtua: '',
      catatan_wali_kelas: '',
      status_tinjauan: isPast ? 'Disetujui' : 'Draft'
    },
    status: isPast ? 'Final' : 'Draft'
  };
}

function draftFromExistingRecord(rec: RaportSemesterRecord): SemesterFormDraft {
  const nextClass = getNextClassSuggestion(rec.kelas);
  return {
    semester: rec.semester,
    nilai_items: (rec.nilai_items || []).map(i => ({
      ...i,
      nama_ar: getArabicSubjectName(i.nama_id, i.nama_ar),
      nilai_huruf_ar: i.nilai_huruf_ar || scoreToArabicWords(i.nilai_angka)
    })),
    ocr_total_printed: null,
    ocr_average_printed: null,
    discrepancy_warning: undefined,
    peringkat: rec.peringkat || 0,
    total_santri_kelas: rec.total_santri_kelas || 0,
    hadir: rec.kbm_summary?.hadir || 0,
    sakit: rec.kbm_summary?.sakit || 0,
    izin: rec.kbm_summary?.izin || 0,
    alpha: rec.kbm_summary?.alpha || 0,
    total_pelanggaran: rec.pondok_summary?.total_pelanggaran || 0,
    predikat_disiplin_ar: rec.pondok_summary?.predikat_disiplin_ar || 'جيد جداً',
    predikat_disiplin_id: rec.pondok_summary?.predikat_disiplin_id || 'Sangat Baik',
    catatan_takziran: rec.pondok_summary?.catatan_takziran || '',
    wali_kelas_nama: rec.wali_kelas_nama || '',
    wali_kelas_nip: rec.wali_kelas_nip || '',
    kepala_madrasah_nama: rec.kepala_madrasah_nama || MADRASAH_INFO.kepala_madrasah,
    tanggal_raport_masehi: rec.tanggal_raport_masehi || '',
    tanggal_raport_hijri: rec.tanggal_raport_hijri || '',
    keputusan_status: rec.keputusan_kenaikan?.status || '',
    keputusan_kelas_tujuan: rec.keputusan_kenaikan?.kelas_tujuan || nextClass.kelasNaik,
    keputusan_catatan: rec.keputusan_kenaikan?.catatan || '',
    catatan_wali_kelas: rec.ai_review?.catatan_wali_kelas || rec.catatan_wali_kelas || '',
    ai_review: {
      ...(rec.ai_review || {
        analisa_akademik: '',
        evaluasi_kedisiplinan: '',
        masukan_santri: '',
        saran_orangtua: '',
        catatan_wali_kelas: '',
        status_tinjauan: 'Draft'
      })
    },
    status: rec.status || 'Draft'
  };
}

function draftFromOcrSemester(
  ocrSem: OcrSemesterPayload,
  tahunAjaran: string,
  kelas: string
): SemesterFormDraft {
  const nextClass = getNextClassSuggestion(kelas);
  const isPast = isPastAcademicPeriod(tahunAjaran, ocrSem.semester);
  return {
    semester: ocrSem.semester,
    nilai_items: ocrSem.nilai_items,
    ocr_total_printed: ocrSem.ocr_total_printed,
    ocr_average_printed: ocrSem.ocr_average_printed,
    discrepancy_warning: ocrSem.discrepancy_warning,
    peringkat: ocrSem.peringkat || 0,
    total_santri_kelas: ocrSem.total_santri_kelas || 0,
    hadir: ocrSem.kbm_summary?.hadir || 0,
    sakit: ocrSem.kbm_summary?.sakit || 0,
    izin: ocrSem.kbm_summary?.izin || 0,
    alpha: ocrSem.kbm_summary?.alpha || 0,
    total_pelanggaran: ocrSem.pondok_summary?.total_pelanggaran || 0,
    predikat_disiplin_ar: ocrSem.pondok_summary?.predikat_disiplin_ar || 'جيد',
    predikat_disiplin_id: ocrSem.pondok_summary?.predikat_disiplin_id || 'Baik',
    catatan_takziran: ocrSem.pondok_summary?.catatan_takziran || '',
    wali_kelas_nama: ocrSem.wali_kelas_nama || '',
    wali_kelas_nip: ocrSem.wali_kelas_nip || '',
    kepala_madrasah_nama: ocrSem.kepala_madrasah_nama || MADRASAH_INFO.kepala_madrasah,
    tanggal_raport_masehi: ocrSem.tanggal_raport_masehi || getSemesterPeriodConfig(tahunAjaran, ocrSem.semester).tanggal_raport_masehi,
    tanggal_raport_hijri: ocrSem.tanggal_raport_hijri || getSemesterPeriodConfig(tahunAjaran, ocrSem.semester).tanggal_raport_hijri,
    keputusan_status: ocrSem.keputusan_kenaikan?.status || '',
    keputusan_kelas_tujuan: ocrSem.keputusan_kenaikan?.kelas_tujuan || nextClass.kelasNaik,
    keputusan_catatan: ocrSem.keputusan_kenaikan?.catatan || '',
    catatan_wali_kelas: ocrSem.catatan_wali_kelas || '',
    ai_review: {
      analisa_akademik: ocrSem.analisa_akademik || '',
      evaluasi_kedisiplinan: ocrSem.evaluasi_kedisiplinan || '',
      masukan_santri: ocrSem.masukan_santri || '',
      saran_orangtua: ocrSem.saran_orangtua || '',
      catatan_wali_kelas: ocrSem.catatan_wali_kelas || '',
      status_tinjauan: isPast ? 'Disetujui' : 'Ditinjau'
    },
    status: isPast ? 'Final' : 'Ditinjau'
  };
}

const DISIPLIN_PREDIKAT_OPTIONS: Array<{ ar: KedisiplinanPondokSummary['predikat_disiplin_ar']; id: string }> = [
  { ar: 'ممتاز', id: 'Istimewa' },
  { ar: 'جيد جداً', id: 'Sangat Baik' },
  { ar: 'جيد', id: 'Baik (طيب)' },
  { ar: 'مقبول', id: 'Cukup' },
  { ar: 'ضعيف', id: 'Perlu Pembinaan' }
];

export function RaportInputOcrModal({
  isOpen,
  onClose,
  onSaved,
  initialMode = 'manual',
  lockedSantri = null,
  initialTahunAjaran = '2025/2026',
  initialSemester = 'Ganjil',
  initialKelas = 'Kelas 7 PUTRA',
  initialRecord = null,
  onOpenExcelImport
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<'manual' | 'ocr'>(initialMode);

  // Master data picker
  const [allSantri, setAllSantri] = useState<Santri[]>([]);
  const [loadingSantri, setLoadingSantri] = useState(false);
  const [santriSearch, setSantriSearch] = useState('');
  const [tahunOptions, setTahunOptions] = useState<string[]>([
    '2027/2028', '2026/2027', '2025/2026', '2024/2025',
    '2023/2024', '2022/2023', '2021/2022', '2020/2021', '2019/2020'
  ]);
  const [useCustomYear, setUseCustomYear] = useState(false);

  // Identitas & Periode bersama (berlaku untuk 1 atau 2 semester sekaligus)
  const [selectedSantriId, setSelectedSantriId] = useState<string>(
    initialRecord?.santri_id || lockedSantri?.id || ''
  );
  const [tahunAjaran, setTahunAjaran] = useState<string>(
    initialRecord?.tahun_ajaran || initialTahunAjaran
  );
  const [kelasSaatItu, setKelasSaatItu] = useState<string>(
    initialRecord?.kelas || lockedSantri?.kelas || initialKelas
  );
  const [namaArabSantri, setNamaArabSantri] = useState<string>(
    initialRecord?.nama_arab || lockedSantri?.nama_arab || ''
  );

  // Dual-semester workspace: Ganjil & Genap
  const [activeSem, setActiveSem] = useState<SemesterType>(
    initialRecord?.semester || initialSemester
  );
  const [enabledSemesters, setEnabledSemesters] = useState<Record<SemesterType, boolean>>({
    Ganjil: (initialRecord?.semester || initialSemester) === 'Ganjil',
    Genap: (initialRecord?.semester || initialSemester) === 'Genap'
  });
  const [drafts, setDrafts] = useState<Record<SemesterType, SemesterFormDraft>>(() => {
    const ta = initialRecord?.tahun_ajaran || initialTahunAjaran;
    const kls = initialRecord?.kelas || lockedSantri?.kelas || initialKelas;
    const ganjil =
      initialRecord && initialRecord.semester === 'Ganjil'
        ? draftFromExistingRecord(initialRecord)
        : createEmptySemesterDraft(ta, 'Ganjil', kls);
    const genap =
      initialRecord && initialRecord.semester === 'Genap'
        ? draftFromExistingRecord(initialRecord)
        : createEmptySemesterDraft(ta, 'Genap', kls);
    return { Ganjil: ganjil, Genap: genap };
  });

  // Existing record conflict check
  const [existingRecordNotice, setExistingRecordNotice] = useState<RaportSemesterRecord | null>(null);
  const lastAutoWaliKelasRef = useRef<string | null>(null);

  // New subject form
  const [newMapelId, setNewMapelId] = useState('');
  const [newMapelAr, setNewMapelAr] = useState('');
  const [newMapelScore, setNewMapelScore] = useState('80');

  // OCR States
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Array<{ url: string; name: string; isPdf: boolean }>>([]);
  const [showPreviewSide, setShowPreviewSide] = useState(true);
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => getGeminiApiKey());
  const [showApiKeyBox, setShowApiKeyBox] = useState<boolean>(() => !getGeminiApiKey());
  const [scanning, setScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState<RaportOcrResult | null>(null);
  const [usedOcr, setUsedOcr] = useState(false);

  // AI & Save states
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cleanup preview ObjectURLs
  useEffect(() => {
    return () => {
      previewUrls.forEach(p => URL.revokeObjectURL(p.url));
    };
  }, [previewUrls]);

  // Load master santri & tahun ajaran saat modal dibuka
  useEffect(() => {
    if (!isOpen) return;
    let mounted = true;
    setErrorMsg(null);
    setMode(initialMode);

    if (!lockedSantri) {
      setLoadingSantri(true);
      fetchAllSantriForRaportPicker()
        .then(list => {
          if (mounted) setAllSantri(list);
        })
        .finally(() => {
          if (mounted) setLoadingSantri(false);
        });
    }

    getAvailableTahunAjaranOptions().then(list => {
      if (mounted && list.length > 0) setTahunOptions(list);
    });

    // Sinkronkan pool API Key Gemini dari Supabase agar perangkat baru/HP langsung siap OCR
    syncGeminiKeysFromSupabase().then(() => {
      if (!mounted) return;
      const syncedKey = getGeminiApiKey();
      if (syncedKey) {
        setApiKeyInput(prev => prev || syncedKey);
        setShowApiKeyBox(false);
      }
    });

    return () => {
      mounted = false;
    };
  }, [isOpen, initialMode, lockedSantri]);

  // Reset form ketika initialRecord / lockedSantri berubah saat buka ulang
  useEffect(() => {
    if (!isOpen) return;
    const ta = initialRecord?.tahun_ajaran || initialTahunAjaran;
    const sem = initialRecord?.semester || initialSemester;
    const kls = initialRecord?.kelas || lockedSantri?.kelas || initialKelas;
    const sid = initialRecord?.santri_id || lockedSantri?.id || '';

    setSelectedSantriId(sid);
    setTahunAjaran(ta);
    setKelasSaatItu(kls);
    setActiveSem(sem);
    setEnabledSemesters({ Ganjil: sem === 'Ganjil', Genap: sem === 'Genap' });
    setNamaArabSantri(
      initialRecord?.nama_arab ||
        lockedSantri?.nama_arab ||
        (sid && lockedSantri?.nama_lengkap ? getSantriArabicName(sid, lockedSantri.nama_lengkap).nama_arab : '')
    );
    setDrafts({
      Ganjil:
        initialRecord && initialRecord.semester === 'Ganjil'
          ? draftFromExistingRecord(initialRecord)
          : createEmptySemesterDraft(ta, 'Ganjil', kls),
      Genap:
        initialRecord && initialRecord.semester === 'Genap'
          ? draftFromExistingRecord(initialRecord)
          : createEmptySemesterDraft(ta, 'Genap', kls)
    });
    setOcrResult(null);
    setUsedOcr(false);
    setExistingRecordNotice(null);
    lastAutoWaliKelasRef.current = getCachedWaliKelasForClass(kls);
  }, [isOpen, initialRecord, lockedSantri, initialTahunAjaran, initialSemester, initialKelas]);

  // Isi otomatis nama Wali Kelas sesuai penetapan kelas di Pengaturan Sistem (tanpa menimpa input manual/OCR)
  useEffect(() => {
    if (!isOpen || !kelasSaatItu) return;
    let cancelled = false;
    resolveWaliKelasForClass(kelasSaatItu).then(assigned => {
      if (cancelled || !assigned) return;
      const prevAuto = lastAutoWaliKelasRef.current;
      lastAutoWaliKelasRef.current = assigned;
      setDrafts(prev => {
        const shouldAutoFillName = (val: string) =>
          isPlaceholderWaliKelasName(val) || (Boolean(prevAuto) && val.trim() === prevAuto);
        const nextGanjil = shouldAutoFillName(prev.Ganjil.wali_kelas_nama)
          ? { ...prev.Ganjil, wali_kelas_nama: assigned }
          : prev.Ganjil;
        const nextGenap = shouldAutoFillName(prev.Genap.wali_kelas_nama)
          ? { ...prev.Genap, wali_kelas_nama: assigned }
          : prev.Genap;
        if (nextGanjil === prev.Ganjil && nextGenap === prev.Genap) return prev;
        return { Ganjil: nextGanjil, Genap: nextGenap };
      });
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, kelasSaatItu]);

  // Deteksi apakah raport untuk (santri, tahunAjaran, activeSem) sudah tersimpan sebelumnya
  useEffect(() => {
    if (!isOpen || !selectedSantriId || !/^\d{4}\/\d{4}$/.test(tahunAjaran)) {
      setExistingRecordNotice(null);
      return;
    }
    if (
      initialRecord &&
      initialRecord.santri_id === selectedSantriId &&
      initialRecord.tahun_ajaran === tahunAjaran &&
      initialRecord.semester === activeSem
    ) {
      setExistingRecordNotice(null);
      return;
    }

    let cancelled = false;
    getRaportRecordByKey(selectedSantriId, tahunAjaran, activeSem).then(found => {
      if (!cancelled) setExistingRecordNotice(found);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedSantriId, tahunAjaran, activeSem, initialRecord]);

  const selectedSantriObj = useMemo<LockedSantriInfo | null>(() => {
    if (lockedSantri && (!selectedSantriId || selectedSantriId === lockedSantri.id)) {
      return lockedSantri;
    }
    const found = allSantri.find(s => s.id === selectedSantriId);
    if (found) {
      return {
        id: found.id,
        nama_lengkap: found.nama_lengkap,
        nama_arab: found.nama_arab,
        nis: found.nis,
        nisn: found.nisn,
        kelas: found.kelas,
        asrama: found.asrama,
        kode_unik: found.kode_unik
      };
    }
    if (initialRecord && selectedSantriId === initialRecord.santri_id) {
      return {
        id: initialRecord.santri_id,
        nama_lengkap: initialRecord.nama_lengkap,
        nama_arab: initialRecord.nama_arab,
        nis: initialRecord.nis,
        nisn: initialRecord.nisn,
        kelas: initialRecord.kelas,
        asrama: initialRecord.asrama,
        kode_unik: initialRecord.kode_unik
      };
    }
    return null;
  }, [lockedSantri, allSantri, selectedSantriId, initialRecord]);

  const filteredSantriList = useMemo(() => {
    const normalizeQ = (s: string) => s.toLowerCase().replace(/['’`.,-]/g, '').trim();
    const q = normalizeQ(santriSearch);
    if (!q) return allSantri.slice(0, 150);
    return allSantri
      .filter(
        s =>
          normalizeQ(s.nama_lengkap || '').includes(q) ||
          (s.nama_lengkap || '').toLowerCase().includes(santriSearch.trim().toLowerCase()) ||
          (s.nis || '').toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          (s.kelas || '').toLowerCase().includes(q) ||
          (s.asrama || '').toLowerCase().includes(q)
      )
      .slice(0, 100);
  }, [allSantri, santriSearch]);

  if (!isOpen) return null;

  const activeDraft = drafts[activeSem];
  const activeKkm = getActiveKkm(undefined, tahunAjaran, activeSem);
  const isPastActive = isPastAcademicPeriod(tahunAjaran, activeSem);
  const nextClassInfo = getNextClassSuggestion(kelasSaatItu);

  const updateActiveDraft = (updater: (prev: SemesterFormDraft) => SemesterFormDraft) => {
    setDrafts(prev => ({
      ...prev,
      [activeSem]: updater(prev[activeSem])
    }));
  };

  const handleSelectSantri = (sid: string) => {
    setSelectedSantriId(sid);
    const found = allSantri.find(s => s.id === sid);
    if (found) {
      const ar = (found.nama_arab || '').trim() || getSantriArabicName(found.id, found.nama_lengkap).nama_arab;
      setNamaArabSantri(ar);
      if (found.kelas && ALL_SANTRIVA_CLASSES.includes(found.kelas as any) && !isPastActive) {
        setKelasSaatItu(found.kelas);
      }
    }
  };

  const handleTahunAjaranChange = (newTa: string) => {
    setTahunAjaran(newTa);
    if (/^\d{4}\/\d{4}$/.test(newTa)) {
      setDrafts(prev => ({
        Ganjil: {
          ...prev.Ganjil,
          tanggal_raport_masehi: getSemesterPeriodConfig(newTa, 'Ganjil').tanggal_raport_masehi,
          tanggal_raport_hijri: getSemesterPeriodConfig(newTa, 'Ganjil').tanggal_raport_hijri,
          status: isPastAcademicPeriod(newTa, 'Ganjil') ? 'Final' : prev.Ganjil.status
        },
        Genap: {
          ...prev.Genap,
          tanggal_raport_masehi: getSemesterPeriodConfig(newTa, 'Genap').tanggal_raport_masehi,
          tanggal_raport_hijri: getSemesterPeriodConfig(newTa, 'Genap').tanggal_raport_hijri,
          status: isPastAcademicPeriod(newTa, 'Genap') ? 'Final' : prev.Genap.status
        }
      }));
    }
  };

  const handleLoadExistingRecord = () => {
    if (!existingRecordNotice) return;
    setKelasSaatItu(existingRecordNotice.kelas || kelasSaatItu);
    if (existingRecordNotice.nama_arab) setNamaArabSantri(existingRecordNotice.nama_arab);
    setDrafts(prev => ({
      ...prev,
      [existingRecordNotice.semester]: draftFromExistingRecord(existingRecordNotice)
    }));
    setEnabledSemesters(prev => ({ ...prev, [existingRecordNotice.semester]: true }));
    setExistingRecordNotice(null);
    showToast(`Data raport ${existingRecordNotice.semester} TA ${existingRecordNotice.tahun_ajaran} berhasil dimuat.`, 'info');
  };

  // Template mapel helpers
  const handleLoadTemplateBooklet = () => {
    const items: NilaiMapelItem[] = DARUTTAUHID_BOOKLET_SUBJECTS.map((m, idx) => {
      const score = 75;
      const pred = getPredikatRaport(score);
      return {
        mapel_id: `mapel_booklet_${idx + 1}_${m.nama_id.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        nama_id: m.nama_id,
        nama_ar: m.nama_ar,
        nilai_angka: score,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(score),
        catatan_ar: ''
      };
    });
    updateActiveDraft(d => ({ ...d, nilai_items: items }));
    showToast('21 mata pelajaran standar Buku Raport Daruttauhid dimuat. Hapus baris yang tidak diikuti.', 'info');
  };

  const handleLoadTemplateJadwal = () => {
    const jadwalSubjects = getDistinctSubjectsByClass(kelasSaatItu, tahunAjaran, activeSem);
    if (jadwalSubjects.length === 0) {
      showToast(`Belum ada jadwal pelajaran terdaftar untuk ${kelasSaatItu}. Gunakan template Buku Raport Daruttauhid.`, 'warning');
      return;
    }
    const items: NilaiMapelItem[] = jadwalSubjects.map((j, idx) => {
      const score = 75;
      const pred = getPredikatRaport(score);
      return {
        mapel_id: `mapel_${j.kode_guru.toLowerCase()}_${j.nama_mapel.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${idx}`,
        nama_id: j.nama_mapel,
        nama_ar: getArabicSubjectName(j.nama_mapel, j.nama_ar),
        nilai_angka: score,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(score),
        catatan_ar: ''
      };
    });
    updateActiveDraft(d => ({ ...d, nilai_items: items }));
    showToast(`${items.length} mata pelajaran dari jadwal ${kelasSaatItu} berhasil dimuat.`, 'success');
  };

  const handleScoreChange = (idx: number, rawVal: string) => {
    const converted = convertArabicDigitsToLatin(rawVal).replace(',', '.');
    let num = parseFloat(converted);
    if (isNaN(num)) num = 0;
    num = Math.min(100, Math.max(0, Math.round(num * 10) / 10));
    const pred = getPredikatRaport(num, activeKkm);
    updateActiveDraft(d => {
      const next = [...d.nilai_items];
      next[idx] = {
        ...next[idx],
        nilai_angka: num,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(num)
      };
      return { ...d, nilai_items: next };
    });
  };

  const handleSubjectFieldChange = (idx: number, field: 'nama_id' | 'nama_ar', val: string) => {
    updateActiveDraft(d => {
      const next = [...d.nilai_items];
      const item = { ...next[idx], [field]: val };
      if (field === 'nama_id' && !item.nama_ar.trim()) {
        item.nama_ar = getArabicSubjectName(val);
      }
      next[idx] = item;
      return { ...d, nilai_items: next };
    });
  };

  const handleRemoveSubject = (idx: number) => {
    updateActiveDraft(d => ({
      ...d,
      nilai_items: d.nilai_items.filter((_, i) => i !== idx)
    }));
  };

  const handleAddSubject = () => {
    const cleanId = newMapelId.trim();
    const cleanAr = newMapelAr.trim() || getArabicSubjectName(cleanId);
    if (!cleanId && !cleanAr) return;
    const score = Math.min(100, Math.max(0, parseFloat(convertArabicDigitsToLatin(newMapelScore)) || 75));
    const pred = getPredikatRaport(score);

    const newItem: NilaiMapelItem = {
      mapel_id: `mapel_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nama_id: cleanId || cleanAr,
      nama_ar: cleanAr,
      nilai_angka: score,
      predikat_ar: pred.ar,
      predikat_id: pred.id,
      nilai_huruf_ar: scoreToArabicWords(score),
      catatan_ar: ''
    };
    updateActiveDraft(d => ({ ...d, nilai_items: [...d.nilai_items, newItem] }));
    setNewMapelId('');
    setNewMapelAr('');
    setNewMapelScore('80');
  };

  // File & OCR handlers
  const handleFilesPicked = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    setSelectedFiles(prev => [...prev, ...arr]);
    const newPreviews = arr.map(f => ({
      url: URL.createObjectURL(f),
      name: f.name,
      isPdf: f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    }));
    setPreviewUrls(prev => [...prev, ...newPreviews]);
    setErrorMsg(null);
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
    setPreviewUrls(prev => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleRunOcr = async () => {
    if (selectedFiles.length === 0) {
      setErrorMsg('Pilih atau foto lembar raport terlebih dahulu (mendukung 1–4 gambar atau file PDF).');
      return;
    }
    const key = apiKeyInput.trim() || getGeminiApiKey();
    if (!key) {
      setShowApiKeyBox(true);
      setErrorMsg('Masukkan API Key Gemini AI terlebih dahulu untuk menjalankan OCR raport.');
      return;
    }
    if (apiKeyInput.trim()) setGeminiApiKey(apiKeyInput.trim());

    setScanning(true);
    setErrorMsg(null);
    try {
      let studentPool = allSantri;
      if (!lockedSantri && studentPool.length === 0) {
        studentPool = await fetchAllSantriForRaportPicker();
        setAllSantri(studentPool);
      }

      const result = await parseRaportDocumentsWithOcr(selectedFiles, {
        knownStudents: lockedSantri
          ? [lockedSantri as Santri]
          : studentPool,
        defaultTahunAjaran: tahunAjaran,
        defaultSemester: activeSem,
        defaultKelas: kelasSaatItu,
        apiKeyOverride: key
      });

      setOcrResult(result);
      setUsedOcr(true);

      // Terapkan hasil identitas bila tidak dikunci
      if (!lockedSantri && result.matched_santri) {
        setSelectedSantriId(result.matched_santri.id);
      }
      if (result.extracted_name_arab) {
        setNamaArabSantri(result.extracted_name_arab);
      } else if (result.matched_santri?.nama_arab) {
        setNamaArabSantri(result.matched_santri.nama_arab);
      }
      if (result.tahun_ajaran) {
        setTahunAjaran(result.tahun_ajaran);
        if (!tahunOptions.includes(result.tahun_ajaran)) {
          setTahunOptions(prev => [result.tahun_ajaran, ...prev].sort((a, b) => b.localeCompare(a)));
        }
      }
      if (result.normalized_kelas) {
        setKelasSaatItu(result.normalized_kelas);
      }

      // Terapkan data 1 atau 2 semester hasil OCR
      const nextDrafts = { ...drafts };
      const nextEnabled: Record<SemesterType, boolean> = { Ganjil: false, Genap: false };

      result.semesters.forEach(ocrSem => {
        nextDrafts[ocrSem.semester] = draftFromOcrSemester(
          ocrSem,
          result.tahun_ajaran || tahunAjaran,
          result.normalized_kelas || kelasSaatItu
        );
        nextEnabled[ocrSem.semester] = true;
      });

      setDrafts(nextDrafts);
      setEnabledSemesters(nextEnabled);
      setActiveSem(result.semesters[0].semester);

      // Otomatis pindah ke tampilan Review/Edit bersama foto pratinjau agar bisa langsung dicek & dikoreksi
      setMode('manual');
      setShowPreviewSide(true);
      showToast(
        result.semesters.length > 1
          ? `OCR berhasil membaca 2 semester sekaligus (Ganjil & Genap) dari buku raport! Periksa hasil lalu simpan.`
          : `OCR berhasil membaca Semester ${result.semesters[0].semester} (${result.semesters[0].nilai_items.length} mapel)!`,
        'success'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memindai dokumen raport dengan OCR AI.');
    } finally {
      setScanning(false);
    }
  };

  const handleGenerateAiForActive = async () => {
    if (!selectedSantriObj) {
      showToast('Pilih santri terlebih dahulu sebelum membuat analisa AI.', 'warning');
      return;
    }
    if (activeDraft.nilai_items.length === 0) {
      showToast('Masukkan minimal 1 nilai mata pelajaran sebelum membuat analisa AI.', 'warning');
      return;
    }
    setGeneratingAi(true);
    try {
      const kbmSummary = buildKbmFromDraft(activeDraft);
      const aiRes = await generateRaportAiAnalysis({
        santri: {
          id: selectedSantriObj.id,
          nama_lengkap: selectedSantriObj.nama_lengkap,
          kelas: kelasSaatItu
        },
        nilaiItems: activeDraft.nilai_items,
        kbmSummary,
        pondokSummary: {
          total_pelanggaran: activeDraft.total_pelanggaran,
          selesai_tazir: activeDraft.total_pelanggaran,
          belum_tazir: 0,
          predikat_disiplin_ar: activeDraft.predikat_disiplin_ar,
          predikat_disiplin_id: activeDraft.predikat_disiplin_id,
          catatan_takziran: activeDraft.catatan_takziran
        },
        semester: activeSem,
        tahunAjaran
      });
      updateActiveDraft(d => ({
        ...d,
        catatan_wali_kelas: d.catatan_wali_kelas || aiRes.catatan_wali_kelas || '',
        ai_review: {
          ...aiRes,
          catatan_wali_kelas: d.catatan_wali_kelas || aiRes.catatan_wali_kelas
        }
      }));
      setShowAdvancedAi(true);
      showToast('Narasi analisa edukatif AI berhasil disusun.', 'success');
    } catch (err: any) {
      showToast('Gagal membuat analisa AI: ' + (err?.message || err), 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  function buildKbmFromDraft(d: SemesterFormDraft) {
    const sakit = Math.max(0, Math.round(d.sakit || 0));
    const izin = Math.max(0, Math.round(d.izin || 0));
    const alpha = Math.max(0, Math.round(d.alpha || 0));
    const hadir = Math.max(0, Math.round(d.hadir || 0));
    const absen = sakit + izin + alpha;
    let totalWajib = hadir + absen;
    let persentase = 100;
    if (hadir > 0 && totalWajib > 0) {
      persentase = Math.round((hadir / totalWajib) * 100);
    } else if (absen > 0) {
      const est = Math.max(100, absen + 60);
      totalWajib = est;
      persentase = Math.max(0, Math.min(100, Math.round(((est - absen) / est) * 100)));
    }
    const status_evaluasi: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perhatian' | 'Kritis' =
      persentase >= 90 ? 'Sangat Baik' :
      persentase >= 80 ? 'Baik' :
      persentase >= 70 ? 'Cukup' :
      persentase >= 60 ? 'Perhatian' : 'Kritis';
    return { total_jam_wajib: totalWajib, hadir, sakit, izin, alpha, persentase, status_evaluasi };
  }

  const handleSaveAll = async () => {
    setErrorMsg(null);
    if (!selectedSantriObj) {
      setErrorMsg('Pilih santri dari Buku Induk terlebih dahulu.');
      return;
    }
    if (!/^\d{4}\/\d{4}$/.test(tahunAjaran.trim())) {
      setErrorMsg('Format Tahun Ajaran tidak valid. Gunakan format YYYY/YYYY (contoh: 2024/2025).');
      return;
    }

    const semestersToSave: SemesterType[] = (['Ganjil', 'Genap'] as SemesterType[]).filter(
      sem => enabledSemesters[sem] && drafts[sem].nilai_items.length > 0
    );

    if (semestersToSave.length === 0) {
      setErrorMsg('Tambahkan minimal 1 mata pelajaran beserta nilainya pada semester yang dipilih sebelum menyimpan.');
      return;
    }

    setSaving(true);
    try {
      const savedList: RaportSemesterRecord[] = [];
      const formattedName = formatSantriName(selectedSantriObj.nama_lengkap);
      const resolvedArab =
        namaArabSantri.trim() ||
        selectedSantriObj.nama_arab?.trim() ||
        getSantriArabicName(selectedSantriObj.id, formattedName).nama_arab;

      for (const sem of semestersToSave) {
        const d = drafts[sem];
        const totalNilai = Math.round(d.nilai_items.reduce((acc, i) => acc + (Number(i.nilai_angka) || 0), 0) * 10) / 10;
        const rataRata = roundRataRata(totalNilai / (d.nilai_items.length || 1));
        const isPast = isPastAcademicPeriod(tahunAjaran.trim(), sem);
        const periodCfg = getSemesterPeriodConfig(tahunAjaran.trim(), sem);
        const nextSug = getNextClassSuggestion(kelasSaatItu);
        const inputSource = usedOcr ? 'ocr' : 'manual';

        const record: RaportSemesterRecord = {
          id: `raport_${selectedSantriObj.id}_${tahunAjaran.trim().replace('/', '_')}_${sem}`,
          santri_id: selectedSantriObj.id,
          tahun_ajaran: tahunAjaran.trim(),
          semester: sem,
          semester_ar: buildSemesterAr(sem),
          kelas: kelasSaatItu,
          nama_lengkap: formattedName,
          nama_arab: resolvedArab,
          nama_arab_verified: Boolean(resolvedArab),
          nis: selectedSantriObj.nis ?? null,
          nisn: selectedSantriObj.nisn ?? null,
          asrama: selectedSantriObj.asrama ?? null,
          kode_unik: selectedSantriObj.kode_unik ?? null,
          nilai_items: d.nilai_items,
          total_nilai: totalNilai,
          rata_rata: rataRata,
          peringkat: Math.max(0, Math.round(d.peringkat || 0)),
          manual_peringkat: Math.max(0, Math.round(d.peringkat || 0)) > 0,
          total_santri_kelas: Math.max(0, Math.round(d.total_santri_kelas || 0)),
          kbm_summary: buildKbmFromDraft(d),
          pondok_summary: {
            total_pelanggaran: Math.max(0, Math.round(d.total_pelanggaran || 0)),
            selesai_tazir: Math.max(0, Math.round(d.total_pelanggaran || 0)),
            belum_tazir: 0,
            predikat_disiplin_ar: d.predikat_disiplin_ar,
            predikat_disiplin_id: d.predikat_disiplin_id,
            catatan_takziran: d.catatan_takziran.trim()
          },
          ai_review: {
            ...d.ai_review,
            catatan_wali_kelas: d.catatan_wali_kelas.trim(),
            ditinjau_oleh: d.wali_kelas_nama.trim() || undefined,
            ditinjau_at: new Date().toISOString(),
            input_source: inputSource,
            is_historical: isPast,
            preserve_manual_summary: true,
            manual_peringkat: Math.max(0, Math.round(d.peringkat || 0)) > 0,
            ...(ocrResult?.model_used ? { ocr_model_used: ocrResult.model_used } : {})
          },
          wali_kelas_nama: d.wali_kelas_nama.trim() || 'Wali Kelas',
          wali_kelas_nip: '',
          kepala_madrasah_nama: d.kepala_madrasah_nama.trim() || MADRASAH_INFO.kepala_madrasah,
          tanggal_raport_masehi: d.tanggal_raport_masehi.trim() || periodCfg.tanggal_raport_masehi,
          tanggal_raport_hijri: d.tanggal_raport_hijri.trim() || periodCfg.tanggal_raport_hijri,
          keputusan_kenaikan:
            sem === 'Genap'
              ? {
                  status: d.keputusan_status,
                  kelas_tujuan:
                    d.keputusan_status === 'tinggal'
                      ? nextSug.kelasTinggal
                      : d.keputusan_kelas_tujuan.trim() || nextSug.kelasNaik,
                  catatan: d.keputusan_catatan.trim()
                }
              : null,
          status: d.status,
          catatan_wali_kelas: d.catatan_wali_kelas.trim(),
          input_source: inputSource,
          is_historical: isPast,
          preserve_manual_summary: true,
          ocr_model_used: ocrResult?.model_used,
          created_at: initialRecord?.created_at || new Date().toISOString(),
          updated_at: new Date().toISOString()
        };

        await updateRaportRecord(record);
        savedList.push(record);
      }

      showToast(
        savedList.length > 1
          ? `Berhasil menyimpan ${savedList.length} raport (${savedList.map(r => r.semester).join(' & ')}) TA ${tahunAjaran} untuk ${formattedName}!`
          : `Raport ${savedList[0].semester} TA ${tahunAjaran} untuk ${formattedName} berhasil disimpan!`,
        'success'
      );
      onSaved(savedList);
      onClose();
    } catch (err: any) {
      setErrorMsg('Gagal menyimpan raport: ' + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const activeTotal = Math.round(activeDraft.nilai_items.reduce((acc, i) => acc + (Number(i.nilai_angka) || 0), 0) * 10) / 10;
  const activeAvg = activeDraft.nilai_items.length > 0 ? formatRataRata(activeTotal / activeDraft.nilai_items.length) : '0,00';
  const totalMismatch =
    activeDraft.ocr_total_printed !== null &&
    activeDraft.ocr_total_printed !== undefined &&
    Math.abs(activeTotal - activeDraft.ocr_total_printed) >= 1;

  const enabledCount = (['Ganjil', 'Genap'] as SemesterType[]).filter(
    s => enabledSemesters[s] && drafts[s].nilai_items.length > 0
  ).length;

  return (
    <div className="ui-overlay !z-[65] overflow-y-auto" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="ui-modal w-full max-w-6xl flex flex-col max-h-[94vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shadow-md shrink-0">
              {mode === 'ocr' ? <ScanLine className="w-5 h-5" /> : <History className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-lg font-black tracking-tight font-display truncate">
                  {initialRecord ? 'Edit Raport Semester' : 'Input/Import Raport (Sekarang / Semester Lampau)'}
                </h3>
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                  isPastActive
                    ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
                    : 'bg-emerald-400/20 text-emerald-200 border-emerald-300/40'
                }`}>
                  {isPastActive ? 'Arsip Semester Lampau' : 'Semester Berjalan'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-200/90 truncate">
                Isi manual, pindai Scan OCR dari foto/PDF buku raport (1 atau 2 semester sekaligus), atau import massal dari Excel.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {previewUrls.length > 0 && mode === 'manual' && (
              <IconButton
                icon={showPreviewSide ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                label={showPreviewSide ? 'Sembunyikan Pratinjau Foto Raport' : 'Tampilkan Pratinjau Foto Raport'}
                variant="sky"
                size="sm"
                onClick={() => setShowPreviewSide(p => !p)}
              />
            )}
            <IconButton
              icon={<KeyRound className="w-4 h-4" />}
              label="Atur API Key Gemini AI untuk OCR"
              variant="amber"
              size="sm"
              onClick={() => setShowApiKeyBox(p => !p)}
            />
            <IconButton
              icon={<X className="w-5 h-5" />}
              label="Tutup Jendela Input Raport"
              variant="ghost"
              size="sm"
              className="text-white/80 hover:text-white hover:bg-white/10"
              onClick={onClose}
            />
          </div>
        </div>

        {/* MODE SWITCHER BAR + DUAL-SEMESTER TABS */}
        <div className="px-4 sm:px-6 py-2.5 bg-emerald-50/70 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div role="tablist" aria-label="Metode Input Raport" className="ui-tabs !p-1">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'manual'}
              onClick={() => setMode('manual')}
              className={`ui-tab cursor-pointer ${mode === 'manual' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>Input Manual / Review</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'ocr'}
              onClick={() => setMode('ocr')}
              className={`ui-tab cursor-pointer ${mode === 'ocr' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
            >
              <ScanLine className="w-3.5 h-3.5 shrink-0" />
              <span>Scan OCR (Foto / PDF)</span>
            </button>
            {onOpenExcelImport && (
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => {
                  onClose();
                  onOpenExcelImport();
                }}
                className="ui-tab ui-tab-inactive cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Import Excel Massal</span>
              </button>
            )}
          </div>

          {/* SEMESTER TABS (MENDUKUNG INPUT GANJIL & GENAP SEKALIGUS DARI 1 BUKU RAPORT) */}
          <div className="flex items-center gap-2 flex-wrap">
            {(['Ganjil', 'Genap'] as SemesterType[]).map(sem => {
              const isSelectedTab = activeSem === sem;
              const isIncluded = enabledSemesters[sem];
              const count = drafts[sem].nilai_items.length;
              return (
                <div
                  key={sem}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold transition ${
                    isSelectedTab
                      ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isIncluded}
                    onChange={e => {
                      const checked = e.target.checked;
                      setEnabledSemesters(prev => ({ ...prev, [sem]: checked }));
                      if (checked) setActiveSem(sem);
                    }}
                    title={`Sertakan Semester ${sem} saat menyimpan`}
                    aria-label={`Sertakan Semester ${sem} saat menyimpan`}
                    className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSem(sem);
                      if (!enabledSemesters[sem]) {
                        setEnabledSemesters(prev => ({ ...prev, [sem]: true }));
                      }
                    }}
                    className="cursor-pointer flex items-center gap-1"
                  >
                    <span>{sem}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                      isSelectedTab ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {count}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* API KEY CONFIG */}
          {showApiKeyBox && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <label className="text-xs font-extrabold text-amber-950 block mb-1">
                  Gemini AI API Key (Untuk Scan OCR Foto/PDF Buku Raport)
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full text-xs px-3 py-2 rounded-xl border border-amber-300 bg-white outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end">
                <IconButton
                  icon={<Save className="w-4 h-4" />}
                  label="Simpan API Key Gemini"
                  variant="emerald"
                  size="sm"
                  onClick={() => {
                    setGeminiApiKey(apiKeyInput);
                    setShowApiKeyBox(false);
                    showToast('API Key Gemini tersimpan.', 'success');
                  }}
                />
              </div>
            </div>
          )}

          {/* ERROR BANNER */}
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* ========================================== */}
          {/* MODE OCR UPLOAD & SCAN                     */}
          {/* ========================================== */}
          {mode === 'ocr' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-6 bg-slate-50 border-2 border-dashed border-emerald-300 rounded-2xl p-4 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="hidden"
                  onChange={e => {
                    handleFilesPicked(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={e => {
                    handleFilesPicked(e.target.files);
                    e.target.value = '';
                  }}
                />

                {previewUrls.length > 0 ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {previewUrls.map((p, idx) => (
                        <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 bg-white p-1.5">
                          {p.isPdf ? (
                            <div className="h-36 flex flex-col items-center justify-center bg-rose-50 rounded-lg text-rose-700 gap-1.5 px-2 text-center">
                              <FileText className="w-8 h-8" />
                              <span className="text-[11px] font-bold truncate w-full">{p.name}</span>
                            </div>
                          ) : (
                            <img
                              src={p.url}
                              alt={`Halaman Raport ${idx + 1}`}
                              className="h-36 w-full object-contain rounded-lg bg-slate-100"
                            />
                          )}
                          <div className="absolute top-2 right-2">
                            <IconButton
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                              label={`Hapus berkas ${p.name}`}
                              variant="rose"
                              size="sm"
                              onClick={() => handleRemoveFile(idx)}
                            />
                          </div>
                          <p className="text-[10px] text-slate-500 truncate mt-1 px-1">{p.name}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                      <ScanLine className="w-6 h-6" />
                    </div>
                    <p className="text-xs sm:text-sm font-extrabold text-slate-800">
                      Unggah Foto Buku Raport atau Berkas PDF
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-sm mx-auto leading-relaxed">
                      Mendukung foto buku raport Daruttauhid 2 halaman terbuka (<strong>otomatis baca Semester Ganjil &amp; Genap sekaligus</strong>), angka Arab-Hindi (٠-٩), maupun raport cetak/PDF 1 semester.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 pt-1">
                  <IconButton
                    icon={<Upload className="w-4 h-4" />}
                    label="Pilih Foto atau PDF Raport (Bisa Multi-Halaman)"
                    variant="sky"
                    size="md"
                    onClick={() => fileInputRef.current?.click()}
                  />
                  <IconButton
                    icon={<Camera className="w-4 h-4" />}
                    label="Ambil Foto Raport Langsung dari Kamera"
                    variant="dark"
                    size="md"
                    onClick={() => cameraInputRef.current?.click()}
                  />
                  <IconButton
                    icon={scanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    label={scanning ? 'Sedang Memindai Raport dengan AI...' : 'Mulai Scan OCR Raport Sekarang'}
                    variant="gradient-amber"
                    size="md"
                    disabled={selectedFiles.length === 0 || scanning}
                    onClick={handleRunOcr}
                  />
                </div>

                {scanning && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                    <span>AI Vision sedang membaca nama Arab, NISN, angka Arab-Hindi, nilai mapel Ganjil &amp; Genap, ketidakhadiran, wali kelas, dan kenaikan kelas...</span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 space-y-3">
                <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/50 border border-emerald-200 text-xs text-emerald-950 space-y-2.5">
                  <h4 className="font-black text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    Panduan Scan OCR Buku Raport Daruttauhid
                  </h4>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-700 leading-relaxed">
                    <li>Buka buku raport secara mendatar (halaman kanan &amp; kiri terlihat utuh dalam 1 foto, atau unggah terpisah 2 foto).</li>
                    <li>Klik ikon <strong>Unggah</strong> atau <strong>Kamera</strong>, lalu klik ikon <strong>Scan OCR AI</strong> (bintang kuning).</li>
                    <li>AI otomatis mencocokkan santri ke Buku Induk via <strong>NISN / Nama Arab / Transliterasi</strong>, membaca <strong>Tahun Ajaran</strong>, <strong>Kelas</strong>, seluruh nilai mapel yang terisi, peringkat, sakit/izin/alpha, perilaku (<em>thayyib/jayyid</em>), wali kelas, hingga keputusan kenaikan kelas.</li>
                    <li>Sistem otomatis melakukan <strong>verifikasi silang jumlah nilai</strong> terhadap kolom <em>Al-Majmu'</em> (المجموع) agar salah baca tulisan tangan langsung terdeteksi.</li>
                    <li>Periksa hasil pada layar Review sambil melihat foto aslinya, lalu klik ikon <strong>Simpan</strong>.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {/* ========================================== */}
          {/* MODE MANUAL / REVIEW HASIL OCR             */}
          {/* ========================================== */}
          {mode === 'manual' && (
            <div className={`grid grid-cols-1 ${previewUrls.length > 0 && showPreviewSide ? 'lg:grid-cols-12' : ''} gap-4 items-start`}>
              {/* SIDE PREVIEW FOTO RAPORT ASLI (SAAT REVIEW OCR) */}
              {previewUrls.length > 0 && showPreviewSide && (
                <div className="lg:col-span-4 space-y-2.5 lg:sticky lg:top-0">
                  <div className="ui-card p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 text-emerald-700" />
                        Foto Raport Asli ({previewUrls.length})
                      </span>
                      <IconButton
                        icon={<ScanLine className="w-3.5 h-3.5" />}
                        label="Kembali ke Tab Scan OCR / Tambah Foto"
                        variant="amber"
                        size="sm"
                        onClick={() => setMode('ocr')}
                      />
                    </div>
                    <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-0.5">
                      {previewUrls.map((p, idx) =>
                        p.isPdf ? (
                          <a
                            key={idx}
                            href={p.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 hover:bg-rose-100"
                          >
                            <FileText className="w-4 h-4 shrink-0" />
                            <span className="truncate">Buka PDF: {p.name}</span>
                          </a>
                        ) : (
                          <a
                            key={idx}
                            href={p.url}
                            target="_blank"
                            rel="noreferrer"
                            title="Klik untuk memperbesar foto di tab baru"
                            className="block rounded-xl overflow-hidden border border-slate-200 bg-slate-100 hover:ring-2 hover:ring-emerald-500 transition"
                          >
                            <img
                              src={p.url}
                              alt={`Pratinjau Raport ${idx + 1}`}
                              className="w-full h-auto object-contain"
                            />
                          </a>
                        )
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-500 text-center">
                      Klik gambar untuk membuka ukuran penuh di tab baru.
                    </p>
                  </div>
                </div>
              )}

              {/* FORM UTAMA INPUT / REVIEW */}
              <div className={`${previewUrls.length > 0 && showPreviewSide ? 'lg:col-span-8' : 'w-full'} space-y-4`}>
                {/* RINGKASAN HASIL OCR */}
                {ocrResult && (
                  <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-emerald-950">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>
                          Hasil OCR ({ocrResult.detected_layout === 'booklet_dual_semester' ? 'Buku 2 Semester' : '1 Semester'})
                          {ocrResult.matched_santri
                            ? ` • Cocok: ${formatSantriName(ocrResult.matched_santri.nama_lengkap)} (${ocrResult.match_confidence}% via ${ocrResult.match_method.toUpperCase()})`
                            : ' • Santri belum cocok otomatis — pilih manual di bawah'}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-emerald-800 border border-emerald-200">
                        {ocrResult.model_used}
                      </span>
                    </div>
                    {(ocrResult.extracted_name_arab || ocrResult.extracted_nisn) && (
                      <div className="text-[11px] text-emerald-900/90 flex flex-wrap gap-3">
                        {ocrResult.extracted_name_arab && (
                          <span>Nama Arab OCR: <strong className="font-serif text-sm" dir="rtl">{ocrResult.extracted_name_arab}</strong></span>
                        )}
                        {ocrResult.extracted_name_latin && (
                          <span>Latin: <strong>{ocrResult.extracted_name_latin}</strong></span>
                        )}
                        {ocrResult.extracted_nisn && (
                          <span>NISN OCR: <strong className="font-mono">{ocrResult.extracted_nisn}</strong></span>
                        )}
                        {ocrResult.extracted_kelas_raw && (
                          <span>Kelas OCR: <strong>{ocrResult.extracted_kelas_raw}</strong></span>
                        )}
                      </div>
                    )}
                    {ocrResult.warnings.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-1">
                        <strong className="flex items-center gap-1.5 text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          Catatan Verifikasi OCR:
                        </strong>
                        <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                          {ocrResult.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* CARD 1: IDENTITAS SANTRI & PERIODE RAPORT */}
                <div className="ui-card p-3.5 sm:p-4 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    1. Identitas Santri &amp; Periode Raport
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* SANTRI PICKER */}
                    <div className="sm:col-span-2">
                      <label className="ui-label">Santri Aktif (Buku Induk)</label>
                      {lockedSantri ? (
                        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm font-bold text-emerald-950 flex items-center justify-between gap-2">
                          <span>
                            {formatSantriName(lockedSantri.nama_lengkap)}
                            {lockedSantri.nis ? ` • NIS ${lockedSantri.nis}` : ''}
                            {lockedSantri.kelas ? ` • Sekarang: ${lockedSantri.kelas}` : ''}
                          </span>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                            Terpilih
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              value={santriSearch}
                              onChange={e => setSantriSearch(e.target.value)}
                              placeholder="Ketik nama, NIS, NISN, atau kelas untuk mencari santri..."
                              className="ui-input !pl-8 !pr-8 !py-1.5 !text-xs"
                            />
                            {santriSearch && (
                              <button
                                type="button"
                                onClick={() => setSantriSearch('')}
                                title="Hapus pencarian santri"
                                aria-label="Hapus pencarian santri"
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Daftar hasil cepat 1-klik saat mengetik pencarian */}
                          {santriSearch.trim().length > 0 && (
                            <div className="max-h-40 overflow-y-auto rounded-xl border border-emerald-200 bg-white divide-y divide-slate-100 shadow-xs">
                              {loadingSantri ? (
                                <div className="p-2.5 text-xs text-slate-500 text-center">Memuat data santri...</div>
                              ) : filteredSantriList.length === 0 ? (
                                <div className="p-2.5 text-xs text-slate-500 text-center">
                                  Tidak ada santri yang cocok dengan &ldquo;{santriSearch}&rdquo; (Total data: {allSantri.length} santri)
                                </div>
                              ) : (
                                filteredSantriList.slice(0, 20).map(s => {
                                  const isPicked = selectedSantriId === s.id;
                                  return (
                                    <button
                                      key={s.id}
                                      type="button"
                                      onClick={() => {
                                        handleSelectSantri(s.id);
                                        setSantriSearch('');
                                      }}
                                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                                        isPicked
                                          ? 'bg-emerald-50 text-emerald-950 font-bold'
                                          : 'hover:bg-emerald-50/60 text-slate-800'
                                      }`}
                                    >
                                      <span className="truncate font-semibold">
                                        {formatSantriName(s.nama_lengkap)}
                                        {s.nis ? <span className="text-slate-500 font-mono font-normal"> • NIS {s.nis}</span> : null}
                                      </span>
                                      <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 shrink-0">
                                        {s.kelas || '-'}
                                      </span>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}

                          <select
                            value={selectedSantriId}
                            onChange={e => handleSelectSantri(e.target.value)}
                            className={`ui-input !text-xs sm:!text-sm font-bold ${
                              selectedSantriId ? 'border-emerald-400 bg-emerald-50/30' : 'border-amber-300 bg-amber-50/30'
                            }`}
                          >
                            <option value="">
                              {loadingSantri
                                ? 'Memuat daftar santri aktif...'
                                : `-- Pilih Santri Aktif (${filteredSantriList.length} dari ${allSantri.length} santri) --`}
                            </option>
                            {selectedSantriObj && !filteredSantriList.some(s => s.id === selectedSantriObj.id) && (
                              <option value={selectedSantriObj.id}>
                                {formatSantriName(selectedSantriObj.nama_lengkap)} ({selectedSantriObj.kelas || '-'})
                              </option>
                            )}
                            {filteredSantriList.map(s => (
                              <option key={s.id} value={s.id}>
                                {formatSantriName(s.nama_lengkap)} • {s.kelas || '-'}
                                {s.nis ? ` • NIS ${s.nis}` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* TAHUN AJARAN */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="ui-label !mb-0">Tahun Ajaran Raport</label>
                        <button
                          type="button"
                          onClick={() => setUseCustomYear(p => !p)}
                          className="text-[10.5px] font-bold text-emerald-700 hover:underline cursor-pointer"
                        >
                          {useCustomYear ? 'Pilih dari Daftar' : 'Ketik Tahun Kustom'}
                        </button>
                      </div>
                      {useCustomYear ? (
                        <input
                          type="text"
                          value={tahunAjaran}
                          onChange={e => handleTahunAjaranChange(e.target.value)}
                          placeholder="Contoh: 2021/2022"
                          className="ui-input !text-xs sm:!text-sm font-bold font-mono"
                        />
                      ) : (
                        <select
                          value={tahunOptions.includes(tahunAjaran) ? tahunAjaran : ''}
                          onChange={e => handleTahunAjaranChange(e.target.value)}
                          className="ui-input !text-xs sm:!text-sm font-bold tabular-nums"
                        >
                          {!tahunOptions.includes(tahunAjaran) && tahunAjaran && (
                            <option value={tahunAjaran}>TA {tahunAjaran}</option>
                          )}
                          {tahunOptions.map(ta => (
                            <option key={ta} value={ta}>
                              TA {ta} {isPastAcademicPeriod(ta, activeSem) ? '(Lampau)' : '(Aktif)'}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* KELAS SAAT RAPORT DITERBITKAN */}
                    <div>
                      <label className="ui-label">Kelas Saat Raport Tersebut</label>
                      <select
                        value={kelasSaatItu}
                        onChange={e => setKelasSaatItu(e.target.value)}
                        className="ui-input !text-xs sm:!text-sm font-bold"
                      >
                        {!ALL_SANTRIVA_CLASSES.includes(kelasSaatItu as any) && kelasSaatItu && (
                          <option value={kelasSaatItu}>{kelasSaatItu}</option>
                        )}
                        {ALL_SANTRIVA_CLASSES.map(cls => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* NAMA ARAB SANTRI */}
                    <div className="sm:col-span-2">
                      <label className="ui-label">Nama Bahasa Arab Santri (Opsional / Hasil OCR)</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={namaArabSantri}
                        onChange={e => setNamaArabSantri(e.target.value)}
                        placeholder="أحمد أنيق منير"
                        className="ui-input text-right font-serif text-base font-bold text-emerald-950"
                      />
                    </div>
                  </div>

                  {/* EXISTING RECORD CONFLICT BANNER */}
                  {existingRecordNotice && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-3 text-xs text-amber-950">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          Raport <strong>{existingRecordNotice.semester} TA {existingRecordNotice.tahun_ajaran}</strong> ({existingRecordNotice.kelas}, {existingRecordNotice.nilai_items.length} mapel, rata-rata {formatRataRata(existingRecordNotice.rata_rata)}) sudah tersimpan. Menyimpan akan memperbarui data tersebut.
                        </span>
                      </div>
                      <IconButton
                        icon={<Download className="w-4 h-4" />}
                        label="Muat Data Raport yang Sudah Tersimpan ke Form"
                        variant="amber"
                        size="sm"
                        onClick={handleLoadExistingRecord}
                      />
                    </div>
                  )}
                </div>

                {/* CARD 2: TABEL NILAI MATA PELAJARAN (SEMESTER AKTIF) */}
                <div className="ui-card p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950 flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-emerald-700" />
                        2. Nilai Mata Pelajaran — Semester {activeSem} ({activeDraft.nilai_items.length} Mapel)
                      </h4>
                      <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-0.5 tabular-nums flex-wrap">
                        <span>Total: <strong className={totalMismatch ? 'text-rose-700' : 'text-emerald-950'}>{activeTotal}</strong></span>
                        {activeDraft.ocr_total_printed !== null && activeDraft.ocr_total_printed !== undefined && (
                          <span className={totalMismatch ? 'text-rose-700 font-bold' : 'text-emerald-700 font-semibold'}>
                            (Tertulis di Buku: {activeDraft.ocr_total_printed})
                          </span>
                        )}
                        <span>Rata-rata: <strong className="text-emerald-800">{activeAvg}</strong></span>
                        {activeDraft.ocr_average_printed !== null && activeDraft.ocr_average_printed !== undefined && (
                          <span className="text-slate-500">(Tertulis: {formatRataRata(activeDraft.ocr_average_printed)})</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <IconButton
                        icon={<BookOpen className="w-4 h-4" />}
                        label="Muat Template 21 Mapel Buku Raport Daruttauhid"
                        variant="emerald"
                        size="sm"
                        onClick={handleLoadTemplateBooklet}
                      />
                      <IconButton
                        icon={<CalendarDays className="w-4 h-4" />}
                        label={`Muat Mapel dari Jadwal ${kelasSaatItu}`}
                        variant="sky"
                        size="sm"
                        onClick={handleLoadTemplateJadwal}
                      />
                      {activeDraft.nilai_items.length > 0 && (
                        <IconButton
                          icon={<Trash2 className="w-4 h-4" />}
                          label="Kosongkan Daftar Nilai Mapel Semester Ini"
                          variant="rose"
                          size="sm"
                          onClick={() => {
                            if (confirm(`Kosongkan semua ${activeDraft.nilai_items.length} baris mapel di Semester ${activeSem}?`)) {
                              updateActiveDraft(d => ({ ...d, nilai_items: [] }));
                            }
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {totalMismatch && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11.5px] text-rose-800 font-semibold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <span>
                        Selisih jumlah nilai: Total dari tabel ({activeTotal}) berbeda dengan Total tertulis di raport ({activeDraft.ocr_total_printed}). Periksa angka tulisan tangan di bawah.
                      </span>
                    </div>
                  )}

                  {activeDraft.nilai_items.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-2">
                      <p className="text-xs font-bold text-slate-700">
                        Belum ada mata pelajaran pada Semester {activeSem}
                      </p>
                      <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                        Gunakan tombol ikon di kanan atas untuk memuat <strong>Template 21 Mapel Buku Raport</strong> atau <strong>Jadwal Kelas</strong>, jalankan <strong>Scan OCR</strong>, atau tambahkan mapel satu per satu di bawah.
                      </p>
                    </div>
                  ) : (
                    <div className="ui-table-wrap max-h-[340px] overflow-y-auto">
                      <table className="ui-table min-w-[540px]">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="text-center w-9">No</th>
                            <th>Mapel (Indonesia)</th>
                            <th className="text-right font-serif" dir="rtl">المادة الدراسية</th>
                            <th className="text-center w-24">Nilai</th>
                            <th className="text-center w-24 font-serif" dir="rtl">التقدير</th>
                            <th className="text-center w-11">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {activeDraft.nilai_items.map((item, idx) => (
                            <tr key={`${item.mapel_id}_${idx}`} className="hover:bg-emerald-50/30">
                              <td className="text-center font-bold text-slate-400 tabular-nums text-xs">{idx + 1}</td>
                              <td>
                                <input
                                  type="text"
                                  value={item.nama_id}
                                  onChange={e => handleSubjectFieldChange(idx, 'nama_id', e.target.value)}
                                  className="w-full text-xs font-semibold text-slate-800 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent focus:border-emerald-400 rounded-lg px-2 py-1 outline-none"
                                />
                              </td>
                              <td>
                                <input
                                  type="text"
                                  dir="rtl"
                                  value={item.nama_ar}
                                  onChange={e => handleSubjectFieldChange(idx, 'nama_ar', e.target.value)}
                                  className="w-full text-right font-serif text-sm font-bold text-emerald-950 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent focus:border-emerald-400 rounded-lg px-2 py-1 outline-none"
                                />
                              </td>
                              <td className="text-center">
                                <input
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.5"
                                  value={item.nilai_angka}
                                  onChange={e => handleScoreChange(idx, e.target.value)}
                                  className={`w-20 text-center font-extrabold text-xs sm:text-sm py-1 px-1.5 border rounded-lg focus:ring-2 focus:bg-white outline-none tabular-nums ${
                                    item.nilai_angka < activeKkm
                                      ? 'bg-rose-50 border-rose-300 text-rose-700 focus:ring-rose-500'
                                      : 'bg-emerald-50/60 border-emerald-300 text-emerald-950 focus:ring-emerald-500'
                                  }`}
                                />
                              </td>
                              <td className="text-center" dir="rtl">
                                <span className={`inline-block px-2 py-0.5 rounded-lg font-serif font-bold text-[11px] ${
                                  item.nilai_angka < activeKkm ? 'bg-rose-100 text-rose-800' :
                                  item.nilai_angka >= 90 ? 'bg-emerald-100 text-emerald-800' :
                                  item.nilai_angka >= 80 ? 'bg-teal-100 text-teal-800' :
                                  item.nilai_angka >= 70 ? 'bg-blue-100 text-blue-800' :
                                  'bg-amber-100 text-amber-800'
                                }`}>
                                  {getPredikatRaport(item.nilai_angka, activeKkm).ar}
                                </span>
                              </td>
                              <td className="text-center">
                                <IconButton
                                  icon={<Trash2 className="w-3.5 h-3.5" />}
                                  label={`Hapus ${item.nama_id}`}
                                  variant="ghost"
                                  size="sm"
                                  className="text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                  onClick={() => handleRemoveSubject(idx)}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* TAMBAH MAPEL BARU */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-4">
                      <label className="ui-label">Tambah Mapel (Indonesia)</label>
                      <input
                        type="text"
                        value={newMapelId}
                        onChange={e => {
                          setNewMapelId(e.target.value);
                          if (!newMapelAr) {
                            const autoAr = getArabicSubjectName(e.target.value);
                            if (autoAr && /[\u0600-\u06FF]/.test(autoAr)) setNewMapelAr(autoAr);
                          }
                        }}
                        placeholder="cth: I'lal / Nahwu"
                        className="ui-input !py-1.5 !text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="ui-label">Nama Arab (Otomatis / Manual)</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={newMapelAr}
                        onChange={e => setNewMapelAr(e.target.value)}
                        placeholder="الإِعْلَالُ"
                        className="ui-input !py-1.5 !text-sm text-right font-serif"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="ui-label">Nilai</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={newMapelScore}
                        onChange={e => setNewMapelScore(e.target.value)}
                        className="ui-input !py-1.5 !text-xs text-center font-bold tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <IconButton
                        icon={<Plus className="w-4 h-4" />}
                        label="Tambahkan Mata Pelajaran ke Daftar Nilai"
                        variant="emerald"
                        size="sm"
                        disabled={!newMapelId.trim() && !newMapelAr.trim()}
                        onClick={handleAddSubject}
                      />
                    </div>
                  </div>
                </div>

                {/* CARD 3: PERINGKAT, KETIDAKHADIRAN & PERILAKU */}
                <div className="ui-card p-3.5 sm:p-4 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                    3. Peringkat, Ketidakhadiran &amp; Perilaku (Semester {activeSem})
                  </h4>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    <div>
                      <label className="ui-label">Peringkat</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.peringkat}
                        onChange={e => updateActiveDraft(d => ({ ...d, peringkat: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Jml Santri Kelas</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.total_santri_kelas}
                        onChange={e => updateActiveDraft(d => ({ ...d, total_santri_kelas: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Sakit (لمرض)</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.sakit}
                        onChange={e => updateActiveDraft(d => ({ ...d, sakit: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Izin (باستئذان)</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.izin}
                        onChange={e => updateActiveDraft(d => ({ ...d, izin: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Alpha (بغير بيان)</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.alpha}
                        onChange={e => updateActiveDraft(d => ({ ...d, alpha: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Hadir (Opsional)</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.hadir}
                        onChange={e => updateActiveDraft(d => ({ ...d, hadir: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-4">
                      <label className="ui-label">Predikat Akhlak / Disiplin</label>
                      <select
                        value={activeDraft.predikat_disiplin_ar}
                        onChange={e => {
                          const found = DISIPLIN_PREDIKAT_OPTIONS.find(o => o.ar === e.target.value);
                          updateActiveDraft(d => ({
                            ...d,
                            predikat_disiplin_ar: (found?.ar || 'جيد') as KedisiplinanPondokSummary['predikat_disiplin_ar'],
                            predikat_disiplin_id: found?.id || 'Baik'
                          }));
                        }}
                        className="ui-input !py-1.5 !text-xs font-bold"
                      >
                        {DISIPLIN_PREDIKAT_OPTIONS.map(o => (
                          <option key={o.ar} value={o.ar}>
                            {o.id} ({o.ar})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="ui-label">Pelanggaran</label>
                      <input
                        type="number"
                        min="0"
                        value={activeDraft.total_pelanggaran}
                        onChange={e => updateActiveDraft(d => ({ ...d, total_pelanggaran: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                        className="ui-input !py-1.5 !text-xs font-bold tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-6">
                      <label className="ui-label">Catatan Perilaku (Siroh / Muwadhobah / Nadhofah)</label>
                      <input
                        type="text"
                        value={activeDraft.catatan_takziran}
                        onChange={e => updateActiveDraft(d => ({ ...d, catatan_takziran: e.target.value }))}
                        placeholder="cth: Akhlak: طيب • Kerajinan: طيب • Kebersihan: طيب"
                        className="ui-input !py-1.5 !text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* CARD 4: PENGESAHAN, TANGGAL, KENAIKAN KELAS & CATATAN */}
                <div className="ui-card p-3.5 sm:p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-950">
                      4. Pengesahan, Tanggal &amp; Catatan (Semester {activeSem})
                    </h4>
                    <IconButton
                      icon={<Sparkles className={`w-4 h-4 ${generatingAi ? 'animate-spin' : ''}`} />}
                      label={generatingAi ? 'Menyusun Analisa AI...' : 'Generate Analisa Edukatif & Saran AI'}
                      variant="gradient-amber"
                      size="sm"
                      disabled={generatingAi}
                      onClick={handleGenerateAiForActive}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="ui-label">Nama Wali Kelas</label>
                      <input
                        type="text"
                        value={activeDraft.wali_kelas_nama}
                        onChange={e => updateActiveDraft(d => ({ ...d, wali_kelas_nama: e.target.value }))}
                        placeholder="cth: Ustadz Ali Utsman"
                        className="ui-input !py-1.5 !text-xs"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Kepala Madrasah</label>
                      <input
                        type="text"
                        value={activeDraft.kepala_madrasah_nama}
                        onChange={e => updateActiveDraft(d => ({ ...d, kepala_madrasah_nama: e.target.value }))}
                        className="ui-input !py-1.5 !text-xs"
                      />
                    </div>
                    <div>
                      <label className="ui-label">Status Raport</label>
                      <select
                        value={activeDraft.status}
                        onChange={e =>
                          updateActiveDraft(d => ({
                            ...d,
                            status: e.target.value as RaportSemesterRecord['status'],
                            ai_review: {
                              ...d.ai_review,
                              status_tinjauan: e.target.value === 'Final' ? 'Disetujui' : e.target.value === 'Ditinjau' ? 'Ditinjau' : 'Draft'
                            }
                          }))
                        }
                        className="ui-input !py-1.5 !text-xs font-bold"
                      >
                        <option value="Final">Final (Disetujui &amp; Arsip)</option>
                        <option value="Ditinjau">Ditinjau Wali Kelas</option>
                        <option value="Draft">Draft</option>
                      </select>
                    </div>
                    <div>
                      <label className="ui-label">Tanggal Raport (Masehi)</label>
                      <input
                        type="text"
                        value={activeDraft.tanggal_raport_masehi}
                        onChange={e => updateActiveDraft(d => ({ ...d, tanggal_raport_masehi: e.target.value }))}
                        placeholder="Jepara, 30 Juni 2026 M"
                        className="ui-input !py-1.5 !text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="ui-label">Tanggal Raport (Hijriyah)</label>
                      <input
                        type="text"
                        dir="rtl"
                        value={activeDraft.tanggal_raport_hijri}
                        onChange={e => updateActiveDraft(d => ({ ...d, tanggal_raport_hijri: e.target.value }))}
                        className="ui-input !py-1.5 !text-xs text-right font-serif"
                      />
                    </div>
                  </div>

                  {/* KEPUTUSAN KENAIKAN KELAS (KHUSUS GENAP) */}
                  {activeSem === 'Genap' && (
                    <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="ui-label">Keputusan Kenaikan Kelas (Genap)</label>
                        <select
                          value={activeDraft.keputusan_status}
                          onChange={e => {
                            const st = e.target.value as KeputusanKenaikan['status'];
                            updateActiveDraft(d => ({
                              ...d,
                              keputusan_status: st,
                              keputusan_kelas_tujuan: st === 'tinggal' ? nextClassInfo.kelasTinggal : nextClassInfo.kelasNaik
                            }));
                          }}
                          className="ui-input !py-1.5 !text-xs font-bold bg-white"
                        >
                          <option value="">-- Pilih Keputusan --</option>
                          <option value="naik">Naik ke {nextClassInfo.kelasNaik}</option>
                          <option value="tinggal">Tinggal di {nextClassInfo.kelasTinggal}</option>
                          <option value="lulus">Lulus ({nextClassInfo.kelasNaik})</option>
                        </select>
                      </div>
                      <div>
                        <label className="ui-label">Kelas Tujuan</label>
                        <input
                          type="text"
                          value={activeDraft.keputusan_kelas_tujuan}
                          onChange={e => updateActiveDraft(d => ({ ...d, keputusan_kelas_tujuan: e.target.value }))}
                          placeholder={nextClassInfo.kelasNaik}
                          className="ui-input !py-1.5 !text-xs bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {/* CATATAN WALI KELAS */}
                  <div>
                    <label className="ui-label">Catatan Wali Kelas (ملاحظات)</label>
                    <textarea
                      rows={2}
                      value={activeDraft.catatan_wali_kelas}
                      onChange={e => updateActiveDraft(d => ({ ...d, catatan_wali_kelas: e.target.value }))}
                      placeholder="Tuliskan catatan wali kelas untuk semester ini..."
                      className="ui-input !py-2 !text-xs"
                    />
                  </div>

                  {/* NARASI ANALISA AI OPSIONAL */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedAi(p => !p)}
                      className="text-[11px] font-bold text-emerald-800 hover:underline cursor-pointer"
                    >
                      {showAdvancedAi ? 'Sembunyikan Detail Analisa Edukatif & Saran Pembinaan' : 'Tampilkan / Edit Detail Analisa Edukatif & Saran Pembinaan (Opsional)'}
                    </button>
                    {showAdvancedAi && (
                      <div className="mt-2.5 space-y-2.5 pt-2.5 border-t border-slate-100">
                        <div>
                          <label className="ui-label">Analisa Akademik</label>
                          <textarea
                            rows={2}
                            value={activeDraft.ai_review.analisa_akademik}
                            onChange={e =>
                              updateActiveDraft(d => ({
                                ...d,
                                ai_review: { ...d.ai_review, analisa_akademik: e.target.value }
                              }))
                            }
                            className="ui-input !py-1.5 !text-xs"
                          />
                        </div>
                        <div>
                          <label className="ui-label">Evaluasi Kedisiplinan</label>
                          <textarea
                            rows={2}
                            value={activeDraft.ai_review.evaluasi_kedisiplinan}
                            onChange={e =>
                              updateActiveDraft(d => ({
                                ...d,
                                ai_review: { ...d.ai_review, evaluasi_kedisiplinan: e.target.value }
                              }))
                            }
                            className="ui-input !py-1.5 !text-xs"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="ui-label">Masukan untuk Santri</label>
                            <textarea
                              rows={2}
                              value={activeDraft.ai_review.masukan_santri}
                              onChange={e =>
                                updateActiveDraft(d => ({
                                  ...d,
                                  ai_review: { ...d.ai_review, masukan_santri: e.target.value }
                                }))
                              }
                              className="ui-input !py-1.5 !text-xs"
                            />
                          </div>
                          <div>
                            <label className="ui-label">Saran untuk Orang Tua / Wali</label>
                            <textarea
                              rows={2}
                              value={activeDraft.ai_review.saran_orangtua}
                              onChange={e =>
                                updateActiveDraft(d => ({
                                  ...d,
                                  ai_review: { ...d.ai_review, saran_orangtua: e.target.value }
                                }))
                              }
                              className="ui-input !py-1.5 !text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-slate-600 tabular-nums">
            {selectedSantriObj ? (
              <span>
                Target: <strong className="text-emerald-950">{formatSantriName(selectedSantriObj.nama_lengkap)}</strong> • TA <strong>{tahunAjaran}</strong> •{' '}
                <strong>{enabledCount} semester</strong> siap disimpan ({usedOcr ? 'OCR AI' : 'Manual'})
              </span>
            ) : (
              <span>Pilih santri dan isi nilai (Manual / Scan OCR) lalu klik Simpan.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Batal & Tutup"
              variant="gray"
              size="md"
              onClick={onClose}
              disabled={saving}
            />
            <IconButton
              icon={saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              label={
                saving
                  ? 'Menyimpan Raport...'
                  : enabledCount > 1
                  ? `Simpan ${enabledCount} Semester Raport Sekaligus (Ganjil & Genap)`
                  : `Simpan Raport Semester ${activeSem}`
              }
              variant="emerald"
              size="md"
              disabled={saving || !selectedSantriObj || enabledCount === 0}
              onClick={handleSaveAll}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
