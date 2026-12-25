import { useState, useEffect, useMemo, useCallback, useDeferredValue, lazy, Suspense } from 'react';
import { 
  GraduationCap, Users, BookOpen, AlertCircle, 
  Clock, RefreshCw, Download, Printer, 
  Save, Banknote, 
  AlertTriangle, HeartHandshake,
  Settings, X
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { formatSantriName } from '../../utils/nameFormat';
import { formatRataRata } from '../../data/initialRaportData';
import { formatDateDisplayID } from '../../utils/dateFormat';
import { ALL_SANTRIVA_CLASSES } from '../../utils/classMapping';
import { getUserLabelsForRole } from '../../utils/roleUtils';
import { 
  fetchWaliKelasDashboardData, 
  exportWaliKelasExcel,
  saveCatatanWaliKelas 
} from '../../services/waliKelasService';
import {
  getRaportListByClass,
  generateRaportAiAnalysis,
  updateRaportRecord,
  getAvailableTahunAjaranOptions,
  isPastAcademicPeriod
} from '../../services/raportService';
const RaportNilaiModal = lazy(() =>
  import('../raport/RaportNilaiModal').then(m => ({ default: m.RaportNilaiModal }))
);
const RaportAiReviewModal = lazy(() =>
  import('../raport/RaportAiReviewModal').then(m => ({ default: m.RaportAiReviewModal }))
);
const RaportPdfPrintView = lazy(() =>
  import('../raport/RaportPdfPrintView').then(m => ({ default: m.RaportPdfPrintView }))
);
const RaportArabicNameModal = lazy(() =>
  import('../raport/RaportArabicNameModal').then(m => ({ default: m.RaportArabicNameModal }))
);
const AcademicSettingsPanel = lazy(() =>
  import('../raport/AcademicSettingsPanel').then(m => ({ default: m.AcademicSettingsPanel }))
);
const SantriRaportArchiveModal = lazy(() =>
  import('../raport/SantriRaportArchiveModal').then(m => ({ default: m.SantriRaportArchiveModal }))
);
const RaportInputOcrModal = lazy(() =>
  import('../raport/RaportInputOcrModal').then(m => ({ default: m.RaportInputOcrModal }))
);
const RaportExcelImportModal = lazy(() =>
  import('../raport/RaportExcelImportModal').then(m => ({ default: m.RaportExcelImportModal }))
);
const GradeCleanupRestoreModal = lazy(() =>
  import('../raport/GradeCleanupRestoreModal').then(m => ({ default: m.GradeCleanupRestoreModal }))
);
const SantriDetailView = lazy(() => import('../SantriDetailView'));
import { supabase } from '../../lib/supabase';
import type { Santri } from '../../types';
import {
  getSemesterPeriodConfig,
  getNextClassSuggestion
} from '../../services/academicSettingsService';
import { WaliKelasRaportTab } from './WaliKelasRaportTab';
const WaliKelasRadarTab = lazy(() =>
  import('./WaliKelasRadarMapelTabs').then(m => ({ default: m.WaliKelasRadarTab }))
);
const WaliKelasMapelTab = lazy(() =>
  import('./WaliKelasRadarMapelTabs').then(m => ({ default: m.WaliKelasMapelTab }))
);
const WaliKelasSantriTab = lazy(() =>
  import('./WaliKelasSantriCatatanTabs').then(m => ({ default: m.WaliKelasSantriTab }))
);
const WaliKelasCatatanTab = lazy(() =>
  import('./WaliKelasSantriCatatanTabs').then(m => ({ default: m.WaliKelasCatatanTab }))
);
const WaliKelasStudentDetailModal = lazy(() => import('./WaliKelasStudentDetailModal'));
const WaliKelasWaReminderModal = lazy(() => import('./WaliKelasWaReminderModal'));
import type { 
  WaliKelasClassOverview, 
  WaliKelasStudentSummary, 
  WaliKelasMapelProgress 
} from '../../types/walikelas';
import type { RaportSemesterRecord, SemesterType } from '../../types/raport';

interface Props {
  userProfile?: any;
}

export default function WaliKelasDashboard({ userProfile }: Props) {
  // 1. Deteksi Kelas Binaan Wali Kelas
  const assignedClasses = useMemo(() => {
    return getUserLabelsForRole(userProfile, 'Wali Kelas');
  }, [userProfile]);

  const defaultKelas = assignedClasses.length > 0 && ALL_SANTRIVA_CLASSES.includes(assignedClasses[0] as any)
    ? assignedClasses[0]
    : 'Kelas 7 PUTRA';

  const [selectedKelas, setSelectedKelas] = useState<string>(defaultKelas);
  const [tahunAjaran, setTahunAjaran] = useState<string>('2026/2027');
  const [availableTahunAjaran, setAvailableTahunAjaran] = useState<string[]>([
    '2027/2028',
    '2026/2027',
    '2025/2026',
    '2024/2025'
  ]);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [raportPage, setRaportPage] = useState<number>(1);
  const RAPORT_PAGE_SIZE = 25;

  // State Data Wali Kelas
  const [loading, setLoading] = useState<boolean>(true);
  const [overview, setOverview] = useState<WaliKelasClassOverview | null>(null);
  const [students, setStudents] = useState<WaliKelasStudentSummary[]>([]);
  const [mapelProgress, setMapelProgress] = useState<WaliKelasMapelProgress[]>([]);

  // State Data Raport Semester
  const [raportRecords, setRaportRecords] = useState<RaportSemesterRecord[]>([]);
  const [editingRankId, setEditingRankId] = useState<string | null>(null);
  const [editingRankVal, setEditingRankVal] = useState<string>('');
  const [batchAiLoading, setBatchAiLoading] = useState<boolean>(false);
  const [batchAiProgress, setBatchAiProgress] = useState<{ current: number; total: number } | null>(null);

  // State Modal Raport
  const [activeNilaiModal, setActiveNilaiModal] = useState<RaportSemesterRecord | null>(null);
  const [activeReviewModal, setActiveReviewModal] = useState<RaportSemesterRecord | null>(null);
  const [activePrintView, setActivePrintView] = useState<RaportSemesterRecord[] | null>(null);
  const [selectedRaportIds, setSelectedRaportIds] = useState<string[]>([]);
  const [isArabicNameModalOpen, setIsArabicNameModalOpen] = useState<boolean>(false);
  const [isAcademicSettingsOpen, setIsAcademicSettingsOpen] = useState<boolean>(false);
  const [bukuIndukDetailSantri, setBukuIndukDetailSantri] = useState<(Santri & { catatan?: string }) | null>(null);
  const [loadingBukuIndukDetail, setLoadingBukuIndukDetail] = useState<boolean>(false);
  const [archiveRaportTarget, setArchiveRaportTarget] = useState<{
    id: string;
    nama: string;
    nis?: string | null;
    kelas?: string | null;
  } | null>(null);
  const [inputOcrModalState, setInputOcrModalState] = useState<{
    isOpen: boolean;
    mode: 'manual' | 'ocr';
    initialRecord: RaportSemesterRecord | null;
  }>({ isOpen: false, mode: 'manual', initialRecord: null });
  const [isExcelImportOpen, setIsExcelImportOpen] = useState<boolean>(false);
  const [cleanupModalState, setCleanupModalState] = useState<{
    isOpen: boolean;
    tab: 'clean' | 'restore';
  }>({ isOpen: false, tab: 'clean' });

  const isViewingPastPeriod = useMemo(
    () => isPastAcademicPeriod(tahunAjaran, semester),
    [tahunAjaran, semester]
  );

  const handleOpenBukuIndukSantri = async (rec: RaportSemesterRecord) => {
    setLoadingBukuIndukDetail(true);
    try {
      const { data } = await supabase
        .from('santri')
        .select('*')
        .eq('id', rec.santri_id)
        .maybeSingle();

      if (data) {
        setBukuIndukDetailSantri({
          ...(data as Santri & { catatan?: string }),
          nama_arab: (data as any).nama_arab || rec.nama_arab || null
        });
      } else {
        const fromList = students.find(s => s.santri.id === rec.santri_id)?.santri;
        if (fromList) {
          setBukuIndukDetailSantri({
            ...fromList,
            nama_arab: fromList.nama_arab || rec.nama_arab || null
          });
        }
      }
    } catch {
      const fromList = students.find(s => s.santri.id === rec.santri_id)?.santri;
      if (fromList) setBukuIndukDetailSantri(fromList);
    } finally {
      setLoadingBukuIndukDetail(false);
    }
  };

  const isAdmin = useMemo(() => {
    const perms: string[] = userProfile?.master_role?.permissions || [];
    const roleName = String(userProfile?.master_role?.nama_role || '').toLowerCase();
    return perms.includes('kelola_pengguna') || roleName.includes('admin');
  }, [userProfile]);

  const activePeriodCfg = useMemo(
    () => getSemesterPeriodConfig(tahunAjaran, semester),
    [tahunAjaran, semester, isAcademicSettingsOpen]
  );
  const nextClassInfo = useMemo(() => getNextClassSuggestion(selectedKelas), [selectedKelas]);

  // State Tab & Filter (Tab Raport di posisi paling kiri)
  const [activeTab, setActiveTab] = useState<'raport' | 'radar' | 'mapel' | 'santri' | 'catatan'>('raport');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [filterCategory, setFilterCategory] = useState<'semua' | 'perhatian' | 'berprestasi' | 'tunggakan' | 'takzir'>('semua');

  // State Modal Wali Kelas
  const [detailModalStudent, setDetailModalStudent] = useState<WaliKelasStudentSummary | null>(null);
  const [waModalConfig, setWaModalConfig] = useState<{
    isOpen: boolean;
    mode: 'wali_santri' | 'guru_mapel';
    student?: WaliKelasStudentSummary | null;
    mapel?: WaliKelasMapelProgress | null;
  }>({
    isOpen: false,
    mode: 'wali_santri'
  });

  // State Edit Catatan Massal
  const [catatanInputs, setCatatanInputs] = useState<Record<string, string>>({});
  const [savingCatatanId, setSavingCatatanId] = useState<string | null>(null);
  const [savedCatatanSuccessId, setSavedCatatanSuccessId] = useState<string | null>(null);

  // Load Data Gabungan (Wali Kelas + Raport Semester)
  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const [resWali, resRaport] = await Promise.all([
        fetchWaliKelasDashboardData({
          kelas: selectedKelas,
          tahunAjaran,
          semester
        }),
        getRaportListByClass(tahunAjaran, semester, selectedKelas)
      ]);

      setOverview(resWali.overview);
      setStudents(resWali.students);
      setMapelProgress(resWali.mapelProgress);
      setRaportRecords(resRaport);

      // Inisialisasi catatan inputs
      const initialCatatan: Record<string, string> = {};
      resWali.students.forEach(s => {
        initialCatatan[s.santri.id] = s.catatan_wali_kelas || '';
      });
      setCatatanInputs(initialCatatan);
    } catch (err) {
      console.error('Gagal load data terpadu wali kelas & raport:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedKelas, tahunAjaran, semester]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    getAvailableTahunAjaranOptions()
      .then(list => {
        if (list.length > 0) setAvailableTahunAjaran(list);
      })
      .catch(() => {
        // tetap pakai daftar default
      });
  }, []);

  useEffect(() => {
    setRaportPage(1);
  }, [selectedKelas, tahunAjaran, semester, searchQuery]);

  // Filtered Raport Records
  const filteredRaportRecords = useMemo(() => {
    if (!deferredSearchQuery.trim()) return raportRecords;
    const q = deferredSearchQuery.toLowerCase();
    return raportRecords.filter(
      r =>
        r.nama_lengkap.toLowerCase().includes(q) ||
        (r.nis && r.nis.toLowerCase().includes(q)) ||
        (r.asrama && r.asrama.toLowerCase().includes(q))
    );
  }, [raportRecords, deferredSearchQuery]);

  // Handler Export Excel
  const handleExportExcel = async () => {
    if (!overview) return;
    try {
      await exportWaliKelasExcel({
        overview,
        students,
        mapelProgress
      });
    } catch (err) {
      alert('Gagal mengekspor data: ' + err);
    }
  };

  // Handler Cetak / Eksport PDF Massal Raport (1 File PDF, A4 / F4)
  const handleOpenBulkPdf = () => {
    const targets = selectedRaportIds.length > 0
      ? filteredRaportRecords.filter(r => selectedRaportIds.includes(r.id))
      : filteredRaportRecords;
    if (targets.length === 0) {
      alert('Belum ada data raport santri yang dapat dieksport.');
      return;
    }
    setActivePrintView(targets);
  };

  // Handler Perubahan Cepat Keputusan Kenaikan Kelas (Semester Genap - Task 18)
  const handleQuickKenaikanChange = async (
    rec: RaportSemesterRecord,
    newStatus: 'naik' | 'tinggal' | 'lulus' | ''
  ) => {
    const suggestion = getNextClassSuggestion(rec.kelas);
    const updated: RaportSemesterRecord = {
      ...rec,
      keputusan_kenaikan: {
        status: newStatus,
        kelas_tujuan: newStatus === 'tinggal' ? suggestion.kelasTinggal : suggestion.kelasNaik,
        catatan: rec.keputusan_kenaikan?.catatan || ''
      }
    };
    setRaportRecords(prev => prev.map(r => (r.id === updated.id ? updated : r)));
    await updateRaportRecord(updated);
  };

  // Helper hitung ulang peringkat lokal (hargai peringkat manual, sisanya otomatis berdasarkan rata-rata)
  const recomputeLocalRanks = (list: RaportSemesterRecord[]): RaportSemesterRecord[] => {
    const claimed = new Set<number>();
    list.forEach(r => {
      if (r.manual_peringkat && r.peringkat > 0) claimed.add(r.peringkat);
    });
    const autoSorted = list
      .filter(r => !(r.manual_peringkat && r.peringkat > 0))
      .sort((a, b) => b.rata_rata - a.rata_rata);
    const autoRankById = new Map<string, number>();
    let nextRank = 1;
    autoSorted.forEach(r => {
      while (claimed.has(nextRank)) nextRank++;
      autoRankById.set(r.id, nextRank);
      nextRank++;
    });
    return list
      .map(r => ({
        ...r,
        peringkat: r.manual_peringkat && r.peringkat > 0 ? r.peringkat : (autoRankById.get(r.id) || r.peringkat || 1),
        total_santri_kelas: list.length
      }))
      .sort((a, b) => (a.peringkat || 999) - (b.peringkat || 999) || b.rata_rata - a.rata_rata);
  };

  const handleStartEditRank = (rec: RaportSemesterRecord) => {
    setEditingRankId(rec.id);
    setEditingRankVal(String(rec.peringkat || ''));
  };

  const handleSaveInlineRank = async (rec: RaportSemesterRecord) => {
    const parsed = parseInt(editingRankVal, 10);
    setEditingRankId(null);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    if (parsed === rec.peringkat && rec.manual_peringkat) return;

    const updated: RaportSemesterRecord = {
      ...rec,
      peringkat: parsed,
      manual_peringkat: true,
      ai_review: {
        ...rec.ai_review,
        manual_peringkat: true
      },
      updated_at: new Date().toISOString()
    };
    setRaportRecords(prev => recomputeLocalRanks(prev.map(r => (r.id === updated.id ? updated : r))));
    await updateRaportRecord(updated);
    showToast(`Peringkat ${formatSantriName(rec.nama_lengkap)} diatur manual ke #${parsed}.`, 'success');
  };

  const handleResetRankAuto = async (rec: RaportSemesterRecord) => {
    const updated: RaportSemesterRecord = {
      ...rec,
      manual_peringkat: false,
      ai_review: {
        ...rec.ai_review,
        manual_peringkat: false
      },
      updated_at: new Date().toISOString()
    };
    setRaportRecords(prev => recomputeLocalRanks(prev.map(r => (r.id === updated.id ? updated : r))));
    await updateRaportRecord(updated);
    showToast(`Peringkat ${formatSantriName(rec.nama_lengkap)} dikembalikan ke perhitungan otomatis.`, 'info');
  };

  const toggleSelectRaport = (id: string) => {
    setSelectedRaportIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAllRaports = () => {
    if (selectedRaportIds.length === filteredRaportRecords.length && filteredRaportRecords.length > 0) {
      setSelectedRaportIds([]);
    } else {
      setSelectedRaportIds(filteredRaportRecords.map(r => r.id));
    }
  };

  const unverifiedArabicCount = useMemo(
    () => raportRecords.filter(r => !r.nama_arab_verified).length,
    [raportRecords]
  );

  // Handler Batch Generate AI untuk seluruh santri di kelas
  const handleBatchGenerateAi = async () => {
    if (raportRecords.length === 0) return;
    if (!confirm(`Hasilkan Analisa AI untuk seluruh ${raportRecords.length} santri di ${selectedKelas}?`)) return;

    setBatchAiLoading(true);
    setBatchAiProgress({ current: 0, total: raportRecords.length });

    const updatedList = [...raportRecords];
    for (let i = 0; i < updatedList.length; i++) {
      const rec = updatedList[i];
      setBatchAiProgress({ current: i + 1, total: updatedList.length });
      try {
        const aiResult = await generateRaportAiAnalysis({
          santri: {
            id: rec.santri_id,
            nama_lengkap: rec.nama_lengkap,
            kelas: rec.kelas
          },
          nilaiItems: rec.nilai_items,
          kbmSummary: rec.kbm_summary,
          pondokSummary: rec.pondok_summary,
          semester: semester as SemesterType,
          tahunAjaran
        });

        rec.ai_review = aiResult;
        await updateRaportRecord(rec);
      } catch (e) {
        console.warn(`Gagal AI untuk ${rec.nama_lengkap}:`, e);
      }
    }

    setRaportRecords(updatedList);
    setBatchAiLoading(false);
    setBatchAiProgress(null);
    alert('Analisa AI untuk seluruh santri berhasil diperbarui!');
  };

  // Handler Simpan Catatan Satuan di Tab Catatan
  const handleSaveCatatanRow = async (student: WaliKelasStudentSummary) => {
    const text = catatanInputs[student.santri.id] || '';
    setSavingCatatanId(student.santri.id);
    try {
      await saveCatatanWaliKelas({
        santriId: student.santri.id,
        namaSantri: student.santri.nama_lengkap,
        kelas: selectedKelas,
        catatan: text,
        tahunAjaran,
        semester
      });
      setSavedCatatanSuccessId(student.santri.id);
      setTimeout(() => setSavedCatatanSuccessId(null), 2500);
    } catch (err) {
      alert('Gagal menyimpan catatan: ' + err);
    } finally {
      setSavingCatatanId(null);
    }
  };

  const totalRaportPages = Math.max(1, Math.ceil(filteredRaportRecords.length / RAPORT_PAGE_SIZE));
  const safeRaportPage = Math.min(raportPage, totalRaportPages);
  const paginatedRaportRecords = useMemo(() => {
    const start = (safeRaportPage - 1) * RAPORT_PAGE_SIZE;
    return filteredRaportRecords.slice(start, start + RAPORT_PAGE_SIZE);
  }, [filteredRaportRecords, safeRaportPage]);

  // Filtered Students
  const filteredStudents = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase();
    return students.filter(s => {
      const matchSearch = (s.santri.nama_lengkap || '').toLowerCase().includes(q) ||
        (s.santri.nis || '').includes(deferredSearchQuery);

      if (!matchSearch) return false;

      if (filterCategory === 'perhatian') {
        return s.perhatian.level === 'kritis' || s.perhatian.level === 'perhatian';
      }
      if (filterCategory === 'berprestasi') {
        return s.akademik.rata_rata >= 85;
      }
      if (filterCategory === 'tunggakan') {
        return s.keuangan.status_bayar === 'Ada Tunggakan';
      }
      if (filterCategory === 'takzir') {
        return s.ketertiban.takzir_belum > 0;
      }
      return true;
    });
  }, [students, deferredSearchQuery, filterCategory]);

  // Santri yang memerlukan perhatian khusus (untuk Tab Radar)
  const attentionStudents = useMemo(() => {
    return students.filter(s => s.perhatian.level === 'kritis' || s.perhatian.level === 'perhatian')
      .sort((a, b) => (b.perhatian.is_urgent ? 1 : 0) - (a.perhatian.is_urgent ? 1 : 0));
  }, [students]);

  // Tampilan Pratinjau PDF Cetak Raport Satuan atau Massal (1 File PDF A4 / F4)
  if (activePrintView && activePrintView.length > 0) {
    return (
      <Suspense fallback={null}>
        <RaportPdfPrintView
          raports={activePrintView}
          onBack={() => setActivePrintView(null)}
          onEditAnalisa={(rec) => setActiveReviewModal(rec)}
        />
        {activeReviewModal && (
          <RaportAiReviewModal
            raport={activeReviewModal}
            isOpen={!!activeReviewModal}
            onClose={() => setActiveReviewModal(null)}
            onSaved={(updated) => {
              setRaportRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
              setActivePrintView(prev => prev ? prev.map(r => r.id === updated.id ? updated : r) : null);
              setActiveReviewModal(null);
            }}
          />
        )}
      </Suspense>
    );
  }

  return (
    <div className="ui-page space-y-3.5 animate-in fade-in duration-300">
      
      {/* ==================================================== */}
      {/* HEADER UTAMA KOMPAK: JUDUL, PILIH KELAS & AKSI       */}
      {/* ==================================================== */}
      <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-[#043325] text-white px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl shadow-md border border-emerald-800/60 relative overflow-hidden">
        {/* Dekorasi background */}
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-gradient-to-l from-emerald-700/15 to-transparent pointer-events-none" />
        
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center font-black shadow-md shadow-amber-400/20 shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-white tracking-tight font-display truncate">
                  Wali Kelas &amp; Raport • {selectedKelas}
                </h2>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 bg-amber-400/15 px-2 py-0.5 rounded-md border border-amber-400/30 shrink-0">
                  TA {tahunAjaran} ({semester})
                </span>
              </div>
              <p className="text-[11px] text-emerald-200/90 truncate mt-0.5 tabular-nums">
                Periode: {formatDateDisplayID(activePeriodCfg.periode_mulai)} s/d {formatDateDisplayID(activePeriodCfg.periode_selesai)} • Tgl Raport: {formatDateDisplayID(activePeriodCfg.tanggal_raport_masehi)}
              </p>
            </div>
          </div>

          {/* Controls: Pilih Kelas, Tahun Ajaran Dinamis, Semester & Pure Icon Action Buttons (Rule 1) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 flex-1 sm:flex-initial">
              {/* Dropdown Kelas */}
              <div className="col-span-2 sm:col-span-1 flex items-center bg-black/25 border border-emerald-700/60 rounded-xl p-0.5">
                <select
                  value={selectedKelas}
                  onChange={e => setSelectedKelas(e.target.value)}
                  aria-label="Pilih Kelas"
                  className="w-full sm:w-auto bg-emerald-950 text-white font-bold text-xs rounded-lg px-2.5 py-1.5 outline-none border border-emerald-600/50 cursor-pointer"
                >
                  {ALL_SANTRIVA_CLASSES.map(cls => (
                    <option key={cls} value={cls} className="bg-slate-900 text-white">
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dropdown Tahun Ajaran Dinamis */}
              <div className="flex items-center bg-black/25 border border-emerald-700/60 rounded-xl p-0.5">
                <select
                  value={tahunAjaran}
                  onChange={e => setTahunAjaran(e.target.value)}
                  aria-label="Pilih Tahun Ajaran"
                  className="w-full sm:w-auto bg-emerald-950 text-white font-bold text-xs rounded-lg px-2.5 py-1.5 outline-none border border-emerald-600/50 cursor-pointer tabular-nums"
                >
                  {availableTahunAjaran.map(ta => (
                    <option key={ta} value={ta} className="bg-slate-900 text-white">
                      {ta}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dropdown Semester */}
              <div className="flex items-center bg-black/25 border border-emerald-700/60 rounded-xl p-0.5">
                <select
                  value={semester}
                  onChange={e => setSemester(e.target.value as any)}
                  aria-label="Pilih Semester"
                  className="w-full sm:w-auto bg-emerald-950 text-white font-bold text-xs rounded-lg px-2.5 py-1.5 outline-none border border-emerald-600/50 cursor-pointer"
                >
                  <option value="Ganjil" className="bg-slate-900 text-white">Ganjil</option>
                  <option value="Genap" className="bg-slate-900 text-white">Genap</option>
                </select>
              </div>
            </div>

            {/* Action Buttons: Pure Icon-Only (Rule 1) */}
            <div className="flex items-center justify-end gap-1.5 bg-white/10 border border-white/15 rounded-xl p-1 self-end sm:self-auto shrink-0">
              <IconButton
                onClick={loadDashboardData}
                disabled={loading}
                icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                label="Muat Ulang Data Kelas &amp; Raport"
                variant="gray"
                size="sm"
              />
              <IconButton
                onClick={handleExportExcel}
                icon={<Download className="w-4 h-4" />}
                label="Unduh Rekapitulasi Kelas (Excel)"
                variant="amber"
                size="sm"
              />
              {isAdmin && (
                <IconButton
                  onClick={() => setIsAcademicSettingsOpen(true)}
                  icon={<Settings className="w-4 h-4" />}
                  label="Pengaturan Periode Semester, Penanggalan Raport & Terjemahan Arab (Admin)"
                  variant="sky"
                  size="sm"
                />
              )}
              <IconButton
                onClick={handleOpenBulkPdf}
                icon={<Printer className="w-4 h-4" />}
                label={
                  selectedRaportIds.length > 0
                    ? `Eksport ${selectedRaportIds.length} Raport Terpilih ke 1 File PDF (A4/F4)`
                    : `Eksport Seluruh Raport Kelas ke 1 File PDF (A4/F4)`
                }
                variant="emerald"
                size="sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ==================================================== */}
      {/* KPI METRIC CARDS KOMPAK INTERAKTIF (Ringkasan Kelas) */}
      {/* ==================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
        {/* Total Santri */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setActiveTab('santri');
            setFilterCategory('semua');
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('santri');
              setFilterCategory('semua');
            }
          }}
          title="Lihat daftar seluruh santri kelas ini"
          className={`px-3 py-2.5 bg-white border rounded-xl shadow-2xs cursor-pointer transition-all hover:border-emerald-300 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            activeTab === 'santri' && filterCategory === 'semua'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Santri</span>
            <Users className="w-3.5 h-3.5 text-emerald-800" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-slate-900">{overview?.total_santri || 0}</span>
            <span className="text-[10px] text-slate-400 font-medium truncate">
              {overview?.total_putra || 0} Pa • {overview?.total_putri || 0} Pi
            </span>
          </div>
        </div>

        {/* Progres Nilai Mapel (Hanya Jam 1-4 Pesantren) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setActiveTab('mapel')}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('mapel');
            }
          }}
          title="Buka kelengkapan nilai guru mata pelajaran"
          className={`px-3 py-2.5 bg-white border rounded-xl shadow-2xs cursor-pointer transition-all hover:border-sky-300 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
            activeTab === 'mapel'
              ? 'border-sky-500 ring-1 ring-sky-500/30'
              : 'border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Mapel</span>
            <BookOpen className="w-3.5 h-3.5 text-sky-700" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-sky-950">
              {overview?.progres_mapel.persentase_kelengkapan || 0}%
            </span>
            <span className="text-[10px] text-slate-400 font-medium truncate">
              {overview?.progres_mapel.mapel_lengkap || 0}/{overview?.progres_mapel.total_mapel || 0} Jam 1-4
            </span>
          </div>
        </div>

        {/* Rata-rata Nilai Kelas */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setActiveTab('raport')}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('raport');
            }
          }}
          title="Buka daftar nilai raport semester"
          className={`px-3 py-2.5 bg-white border rounded-xl shadow-2xs cursor-pointer transition-all hover:border-amber-300 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            activeTab === 'raport'
              ? 'border-amber-500 ring-1 ring-amber-500/30'
              : 'border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Rerata Nilai</span>
            <GraduationCap className="w-3.5 h-3.5 text-amber-700" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-amber-950">
              {formatRataRata(overview?.rata_rata_kelas ?? 0)}
            </span>
            <span className="text-[10px] text-slate-400 font-medium truncate">Semester</span>
          </div>
        </div>

        {/* Rata-rata Kehadiran KBM */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setActiveTab('santri');
            setFilterCategory('semua');
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('santri');
              setFilterCategory('semua');
            }
          }}
          title="Lihat kehadiran KBM seluruh santri"
          className="px-3 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs cursor-pointer transition-all hover:border-emerald-300 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Hadir KBM</span>
            <Clock className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-emerald-950">
              {overview?.rata_rata_kehadiran || 0}%
            </span>
            <span className="text-[10px] text-slate-400 font-medium truncate">Rata-rata</span>
          </div>
        </div>

        {/* Santri Perlu Perhatian */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setActiveTab('radar')}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('radar');
            }
          }}
          title="Buka Radar Santri Perlu Perhatian Khusus"
          className={`px-3 py-2.5 border rounded-xl shadow-2xs cursor-pointer transition-all hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
            (overview?.total_santri_perlu_perhatian || 0) > 0
              ? 'bg-rose-50 border-rose-200 text-rose-950 hover:border-rose-400'
              : 'bg-white border-slate-200/90 hover:border-emerald-300'
          } ${activeTab === 'radar' ? 'ring-1 ring-rose-500/40 border-rose-500' : ''}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Perhatian</span>
            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-rose-700">
              {overview?.total_santri_perlu_perhatian || 0}
            </span>
            <span className="text-[10px] text-rose-600/80 font-medium truncate">Pembinaan</span>
          </div>
        </div>

        {/* Status Tagihan Pembayaran */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setActiveTab('santri');
            setFilterCategory('tunggakan');
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setActiveTab('santri');
              setFilterCategory('tunggakan');
            }
          }}
          title="Filter santri yang memiliki tunggakan pembayaran"
          className={`px-3 py-2.5 bg-white border rounded-xl shadow-2xs cursor-pointer transition-all hover:border-amber-300 hover:shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
            activeTab === 'santri' && filterCategory === 'tunggakan'
              ? 'border-emerald-500 ring-1 ring-emerald-500/30'
              : 'border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Tunggakan</span>
            <Banknote className="w-3.5 h-3.5 text-emerald-700" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-slate-900">
              {overview?.total_santri_ada_tunggakan || 0}
            </span>
            <span className="text-[10px] text-slate-400 font-medium truncate">Santri</span>
          </div>
        </div>
      </div>

      {/* ==================================================== */}
      {/* 5 TABS NAVIGASI UTAMA (RAPORT DI POSISI PALING KIRI) */}
      {/* ==================================================== */}
      <div
        role="tablist"
        aria-label="Navigasi Modul Wali Kelas dan Raport"
        className="ui-tabs flex items-center gap-1 overflow-x-auto no-scrollbar"
      >
        
        {/* TAB 1: RAPORT SEMESTER (PALING KIRI) */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'raport'}
          onClick={() => setActiveTab('raport')}
          className={`ui-tab whitespace-nowrap cursor-pointer ${
            activeTab === 'raport' ? 'ui-tab-active' : 'ui-tab-inactive'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Raport</span>
          <span className="hidden sm:inline">Raport Semester</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black tabular-nums ${
            activeTab === 'raport' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
          }`}>
            {raportRecords.length}
          </span>
        </button>

        {/* TAB 2: RADAR PERHATIAN KHUSUS */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'radar'}
          onClick={() => setActiveTab('radar')}
          className={`ui-tab whitespace-nowrap cursor-pointer ${
            activeTab === 'radar'
              ? '!bg-rose-600 !text-white shadow-xs font-extrabold'
              : 'ui-tab-inactive'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Radar</span>
          <span className="hidden sm:inline">Radar Perhatian Khusus</span>
          {attentionStudents.length > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black tabular-nums ${
              activeTab === 'radar' ? 'bg-white text-rose-700' : 'bg-rose-500 text-white'
            }`}>
              {attentionStudents.length}
            </span>
          )}
        </button>

        {/* TAB 3: KELENGKAPAN NILAI GURU MAPEL (JAM 1-4) */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'mapel'}
          onClick={() => setActiveTab('mapel')}
          className={`ui-tab whitespace-nowrap cursor-pointer ${
            activeTab === 'mapel' ? 'ui-tab-active' : 'ui-tab-inactive'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Nilai Mapel</span>
          <span className="hidden sm:inline">Nilai Guru Mapel (Jam 1-4)</span>
          {overview && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black tabular-nums ${
              activeTab === 'mapel' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {overview.progres_mapel.mapel_lengkap}/{overview.progres_mapel.total_mapel}
            </span>
          )}
        </button>

        {/* TAB 4: REKAP KOMPREHENSIF SELURUH SANTRI */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'santri'}
          onClick={() => setActiveTab('santri')}
          className={`ui-tab whitespace-nowrap cursor-pointer ${
            activeTab === 'santri' ? 'ui-tab-active' : 'ui-tab-inactive'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Santri</span>
          <span className="hidden sm:inline">Kondisi Seluruh Santri</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black tabular-nums ${
            activeTab === 'santri' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
          }`}>
            {students.length}
          </span>
        </button>

        {/* TAB 5: CATATAN WALI KELAS */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'catatan'}
          onClick={() => setActiveTab('catatan')}
          className={`ui-tab whitespace-nowrap cursor-pointer ${
            activeTab === 'catatan' ? 'ui-tab-active' : 'ui-tab-inactive'
          }`}
        >
          <Save className="w-3.5 h-3.5 shrink-0" />
          <span className="sm:hidden">Catatan</span>
          <span className="hidden sm:inline">Catatan Wali Kelas</span>
        </button>
      </div>

      {/* ==================================================== */}
      {/* TAB 1–5: KOMPONEN MODULAR WALI KELAS & RAPORT        */}
      {/* ==================================================== */}
      {activeTab === 'raport' && (
        <WaliKelasRaportTab
          selectedKelas={selectedKelas}
          tahunAjaran={tahunAjaran}
          semester={semester}
          isViewingPastPeriod={isViewingPastPeriod}
          loading={loading}
          batchAiLoading={batchAiLoading}
          batchAiProgress={batchAiProgress}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          raportRecords={raportRecords}
          filteredRaportRecords={filteredRaportRecords}
          paginatedRaportRecords={paginatedRaportRecords}
          selectedRaportIds={selectedRaportIds}
          onClearSelectedRaports={() => setSelectedRaportIds([])}
          onToggleSelectRaport={toggleSelectRaport}
          onToggleSelectAllRaports={toggleSelectAllRaports}
          unverifiedArabicCount={unverifiedArabicCount}
          editingRankId={editingRankId}
          editingRankVal={editingRankVal}
          onEditingRankValChange={setEditingRankVal}
          onStartEditRank={handleStartEditRank}
          onSaveInlineRank={handleSaveInlineRank}
          onCancelEditRank={() => setEditingRankId(null)}
          onResetRankAuto={handleResetRankAuto}
          nextClassInfo={nextClassInfo}
          onQuickKenaikanChange={handleQuickKenaikanChange}
          onOpenInputModal={() => setInputOcrModalState({ isOpen: true, mode: 'manual', initialRecord: null })}
          onOpenCleanupModal={(tab) => setCleanupModalState({ isOpen: true, tab })}
          onOpenArabicNameModal={() => setIsArabicNameModalOpen(true)}
          onOpenBulkPdf={handleOpenBulkPdf}
          onRefresh={loadDashboardData}
          onBatchGenerateAi={handleBatchGenerateAi}
          onOpenBukuIndukSantri={handleOpenBukuIndukSantri}
          onOpenNilaiModal={setActiveNilaiModal}
          onOpenReviewModal={setActiveReviewModal}
          onOpenArchiveModal={setArchiveRaportTarget}
          onPrintSingle={(rec) => setActivePrintView([rec])}
          safeRaportPage={safeRaportPage}
          totalRaportPages={totalRaportPages}
          pageSize={RAPORT_PAGE_SIZE}
          onChangePage={setRaportPage}
        />
      )}

      <Suspense fallback={<div className="ui-card p-8 text-center text-xs font-semibold text-slate-500">Memuat tab...</div>}>
        {activeTab === 'radar' && (
          <WaliKelasRadarTab
            selectedKelas={selectedKelas}
            attentionStudents={attentionStudents}
            onOpenDetail={setDetailModalStudent}
            onOpenWaWali={(student) =>
              setWaModalConfig({
                isOpen: true,
                mode: 'wali_santri',
                student
              })
            }
          />
        )}

        {activeTab === 'mapel' && (
          <WaliKelasMapelTab
            selectedKelas={selectedKelas}
            overview={overview}
            mapelProgress={mapelProgress}
            onOpenWaGuru={(mapel) =>
              setWaModalConfig({
                isOpen: true,
                mode: 'guru_mapel',
                mapel
              })
            }
          />
        )}

        {activeTab === 'santri' && (
          <WaliKelasSantriTab
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            filterCategory={filterCategory}
            onFilterCategoryChange={setFilterCategory}
            filteredStudents={filteredStudents}
            onOpenDetail={setDetailModalStudent}
            onOpenWaWali={(student) =>
              setWaModalConfig({
                isOpen: true,
                mode: 'wali_santri',
                student
              })
            }
          />
        )}

        {activeTab === 'catatan' && (
          <WaliKelasCatatanTab
            students={students}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            catatanInputs={catatanInputs}
            onCatatanChange={(santriId, val) =>
              setCatatanInputs(prev => ({ ...prev, [santriId]: val }))
            }
            savingCatatanId={savingCatatanId}
            savedCatatanSuccessId={savedCatatanSuccessId}
            onSaveCatatanRow={handleSaveCatatanRow}
          />
        )}
      </Suspense>

      {/* ==================================================== */}
      {/* POPUP MODALS RAPORT (Lazy-Loaded untuk Performa)     */}
      {/* ==================================================== */}
      <Suspense fallback={null}>
      {activeNilaiModal && (
        <RaportNilaiModal
          raport={activeNilaiModal}
          isOpen={!!activeNilaiModal}
          onClose={() => setActiveNilaiModal(null)}
          onSaved={(updated) => {
            setRaportRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
            setActiveNilaiModal(null);
            loadDashboardData();
          }}
        />
      )}

      {activeReviewModal && (
        <RaportAiReviewModal
          raport={activeReviewModal}
          isOpen={!!activeReviewModal}
          onClose={() => setActiveReviewModal(null)}
          onSaved={(updated) => {
            setRaportRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
            setActiveReviewModal(null);
          }}
        />
      )}

      {/* ==================================================== */}
      {/* POPUP MODALS WALI KELAS                              */}
      {/* ==================================================== */}
      {detailModalStudent && (
        <WaliKelasStudentDetailModal
          studentSummary={detailModalStudent}
          kelas={selectedKelas}
          tahunAjaran={tahunAjaran}
          semester={semester}
          onClose={() => setDetailModalStudent(null)}
          onOpenWa={student => setWaModalConfig({
            isOpen: true,
            mode: 'wali_santri',
            student
          })}
          onRefreshData={loadDashboardData}
        />
      )}

      {waModalConfig.isOpen && (
        <WaliKelasWaReminderModal
          mode={waModalConfig.mode}
          student={waModalConfig.student}
          mapel={waModalConfig.mapel}
          kelas={selectedKelas}
          semester={semester}
          currentUser={userProfile}
          onClose={() => setWaModalConfig({ isOpen: false, mode: 'wali_santri' })}
        />
      )}

      {/* POPUP DETAIL DATA SANTRI LENGKAP SEPERTI BUKU INDUK (TASK 6) */}
      {(bukuIndukDetailSantri || loadingBukuIndukDetail) && (
        <div
          className="ui-overlay"
          onClick={() => setBukuIndukDetailSantri(null)}
        >
          <div
            className="ui-modal bg-canvas w-full max-w-4xl border border-emerald-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                  Data Buku Induk Santri
                </span>
                <h3 className="text-base sm:text-lg font-black truncate font-display">
                  {bukuIndukDetailSantri ? formatSantriName(bukuIndukDetailSantri.nama_lengkap) : 'Memuat data santri...'}
                </h3>
              </div>
              <IconButton
                icon={<X className="w-5 h-5" />}
                label="Tutup Detail Santri"
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/10"
                onClick={() => setBukuIndukDetailSantri(null)}
              />
            </div>
            <div className="ui-modal-body">
              {loadingBukuIndukDetail ? (
                <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <div className="w-7 h-7 border-2 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
                  <span>Memuat data lengkap Buku Induk Santri...</span>
                </div>
              ) : bukuIndukDetailSantri ? (
                <SantriDetailView santri={bukuIndukDetailSantri} />
              ) : null}
            </div>
            <div className="ui-modal-footer">
              <IconButton
                icon={<X className="w-4 h-4" />}
                label="Tutup Detail Buku Induk"
                variant="gray"
                size="md"
                onClick={() => setBukuIndukDetailSantri(null)}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL ARSIP RIWAYAT MULTI-RAPORT SANTRI LINTAS TAHUN & SEMESTER */}
      {archiveRaportTarget && (
        <SantriRaportArchiveModal
          isOpen={!!archiveRaportTarget}
          santriId={archiveRaportTarget.id}
          santriName={archiveRaportTarget.nama}
          santriNis={archiveRaportTarget.nis}
          santriKelas={archiveRaportTarget.kelas}
          onClose={() => {
            setArchiveRaportTarget(null);
            loadDashboardData();
          }}
          onPrintRaports={(raportList) => setActivePrintView(raportList)}
        />
      )}

      {/* MODAL INPUT RAPORT BARU / SEMESTER LAMPAU (MANUAL & OCR) */}
      {inputOcrModalState.isOpen && (
        <RaportInputOcrModal
          isOpen={inputOcrModalState.isOpen}
          initialMode={inputOcrModalState.mode}
          initialRecord={inputOcrModalState.initialRecord}
          initialTahunAjaran={tahunAjaran}
          initialSemester={semester}
          initialKelas={selectedKelas}
          onClose={() => setInputOcrModalState(prev => ({ ...prev, isOpen: false }))}
          onOpenExcelImport={() => setIsExcelImportOpen(true)}
          onSaved={(savedList) => {
            getAvailableTahunAjaranOptions()
              .then(list => {
                if (list.length > 0) setAvailableTahunAjaran(list);
              })
              .catch(() => {});
            if (savedList.length > 0) {
              const first = savedList[0];
              if (first.tahun_ajaran !== tahunAjaran) setTahunAjaran(first.tahun_ajaran);
              if (first.semester !== semester) setSemester(first.semester);
              if (ALL_SANTRIVA_CLASSES.includes(first.kelas as any) && first.kelas !== selectedKelas) {
                setSelectedKelas(first.kelas);
              }
            }
            loadDashboardData();
          }}
        />
      )}

      {/* MODAL IMPORT RAPORT MASSAL DARI EXCEL */}
      {isExcelImportOpen && (
        <RaportExcelImportModal
          isOpen={isExcelImportOpen}
          onClose={() => setIsExcelImportOpen(false)}
          defaultTahunAjaran={tahunAjaran}
          defaultSemester={semester}
          defaultWaliKelas={userProfile?.nama_lengkap}
          onSwitchToInputMode={(mode) =>
            setInputOcrModalState({ isOpen: true, mode, initialRecord: null })
          }
          onImportCompleted={(summary, period) => {
            getAvailableTahunAjaranOptions()
              .then(list => {
                if (list.length > 0) setAvailableTahunAjaran(list);
              })
              .catch(() => {});
            if (period.tahunAjaran !== tahunAjaran) setTahunAjaran(period.tahunAjaran);
            if (period.semester !== semester) setSemester(period.semester);
            if (
              summary.savedClasses.length > 0 &&
              !summary.savedClasses.includes(selectedKelas) &&
              ALL_SANTRIVA_CLASSES.includes(summary.savedClasses[0] as any)
            ) {
              setSelectedKelas(summary.savedClasses[0]);
            }
            loadDashboardData();
          }}
        />
      )}

      {/* MODAL BERSIHKAN & KEMBALIKAN NILAI KELAS */}
      {cleanupModalState.isOpen && (
        <GradeCleanupRestoreModal
          isOpen={cleanupModalState.isOpen}
          initialTab={cleanupModalState.tab}
          onClose={() => setCleanupModalState(prev => ({ ...prev, isOpen: false }))}
          defaultTahunAjaran={tahunAjaran}
          defaultSemester={semester}
          defaultKelas={selectedKelas}
          createdBy={userProfile?.nama_lengkap || userProfile?.email}
          onDataChanged={() => {
            loadDashboardData();
          }}
        />
      )}

      {/* MODAL VERIFIKASI NAMA ARAB SANTRI (TASK 13) */}
      {isArabicNameModalOpen && (
        <RaportArabicNameModal
          isOpen={isArabicNameModalOpen}
          onClose={() => setIsArabicNameModalOpen(false)}
          kelas={selectedKelas}
          records={raportRecords}
          onUpdated={(updatedList) => {
            setRaportRecords(updatedList);
          }}
        />
      )}

      {/* MODAL PENGATURAN PERIODE SEMESTER & PENANGGALAN RAPORT (ADMIN - TASKS 9, 10, 11) */}
      {isAcademicSettingsOpen && (
        <div
          className="ui-overlay"
          onClick={() => setIsAcademicSettingsOpen(false)}
        >
          <div
            className="ui-modal bg-canvas w-full max-w-5xl border border-emerald-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shrink-0">
                  <Settings className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black truncate font-display">Pengaturan Akademik, Periode &amp; Penanggalan Raport</h3>
                  <p className="text-[11px] sm:text-xs text-emerald-200 truncate">Perubahan langsung diterapkan ke seluruh perhitungan &amp; cetakan raport</p>
                </div>
              </div>
              <IconButton
                icon={<X className="w-5 h-5" />}
                label="Tutup Pengaturan Akademik"
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/10"
                onClick={() => setIsAcademicSettingsOpen(false)}
              />
            </div>
            <div className="ui-modal-body">
              <AcademicSettingsPanel
                initialTahunAjaran={tahunAjaran}
                initialSemester={semester}
                onSaved={() => {
                  loadDashboardData();
                }}
              />
            </div>
            <div className="ui-modal-footer">
              <IconButton
                icon={<X className="w-4 h-4" />}
                label="Tutup Pengaturan Akademik"
                variant="gray"
                size="md"
                onClick={() => setIsAcademicSettingsOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
      </Suspense>

    </div>
  );
}
