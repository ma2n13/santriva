import { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  GraduationCap, Users, BookOpen, AlertCircle, CheckCircle2, 
  Clock, Search, RefreshCw, Download, Printer, 
  MessageSquare, Save, Eye, Banknote, 
  AlertTriangle, HeartHandshake, Sparkles, Edit3,
  Languages, Settings, FileDown, X, History, ChevronLeft, ChevronRight
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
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
  getAvailableTahunAjaranOptions
} from '../../services/raportService';
import { RaportNilaiModal } from '../raport/RaportNilaiModal';
import { RaportAiReviewModal } from '../raport/RaportAiReviewModal';
import { RaportPdfPrintView } from '../raport/RaportPdfPrintView';
import { RaportArabicNameModal } from '../raport/RaportArabicNameModal';
import { AcademicSettingsPanel } from '../raport/AcademicSettingsPanel';
import { SantriRaportArchiveModal } from '../raport/SantriRaportArchiveModal';
import SantriDetailView from '../SantriDetailView';
import { supabase } from '../../lib/supabase';
import type { Santri } from '../../types';
import {
  getSemesterPeriodConfig,
  getNextClassSuggestion,
  getSantriArabicName
} from '../../services/academicSettingsService';
import WaliKelasStudentDetailModal from './WaliKelasStudentDetailModal';
import WaliKelasWaReminderModal from './WaliKelasWaReminderModal';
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

  // Filtered Raport Records
  const filteredRaportRecords = useMemo(() => {
    if (!searchQuery.trim()) return raportRecords;
    const q = searchQuery.toLowerCase();
    return raportRecords.filter(
      r =>
        r.nama_lengkap.toLowerCase().includes(q) ||
        (r.nis && r.nis.toLowerCase().includes(q)) ||
        (r.asrama && r.asrama.toLowerCase().includes(q))
    );
  }, [raportRecords, searchQuery]);

  const totalRaportPages = Math.max(1, Math.ceil(filteredRaportRecords.length / RAPORT_PAGE_SIZE));
  const safeRaportPage = Math.min(raportPage, totalRaportPages);
  const paginatedRaportRecords = useMemo(() => {
    const start = (safeRaportPage - 1) * RAPORT_PAGE_SIZE;
    return filteredRaportRecords.slice(start, start + RAPORT_PAGE_SIZE);
  }, [filteredRaportRecords, safeRaportPage]);

  // Filtered Students
  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      const matchSearch = (s.santri.nama_lengkap || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.santri.nis || '').includes(searchQuery);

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
  }, [students, searchQuery, filterCategory]);

  // Santri yang memerlukan perhatian khusus (untuk Tab Radar)
  const attentionStudents = useMemo(() => {
    return students.filter(s => s.perhatian.level === 'kritis' || s.perhatian.level === 'perhatian')
      .sort((a, b) => (b.perhatian.is_urgent ? 1 : 0) - (a.perhatian.is_urgent ? 1 : 0));
  }, [students]);

  // Tampilan Pratinjau PDF Cetak Raport Satuan atau Massal (1 File PDF A4 / F4)
  if (activePrintView && activePrintView.length > 0) {
    return (
      <>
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
      </>
    );
  }

  return (
    <div className="space-y-3.5 animate-in fade-in duration-300">
      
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
              <p className="text-[11px] text-emerald-200/90 truncate mt-0.5">
                Periode: {activePeriodCfg.periode_mulai} s/d {activePeriodCfg.periode_selesai} • Tgl Raport: {activePeriodCfg.tanggal_raport_masehi}
              </p>
            </div>
          </div>

          {/* Controls: Pilih Kelas, Tahun Ajaran Dinamis, Semester & Pure Icon Action Buttons (Rule 1) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Dropdown Kelas */}
            <div className="flex items-center bg-black/25 border border-emerald-700/60 rounded-xl p-0.5 shrink-0">
              <select
                value={selectedKelas}
                onChange={e => setSelectedKelas(e.target.value)}
                aria-label="Pilih Kelas"
                className="bg-emerald-950 text-white font-bold text-xs rounded-lg px-2.5 py-1.5 outline-none border border-emerald-600/50 cursor-pointer"
              >
                {ALL_SANTRIVA_CLASSES.map(cls => (
                  <option key={cls} value={cls} className="bg-slate-900 text-white">
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            {/* Dropdown Tahun Ajaran Dinamis */}
            <div className="flex items-center bg-black/25 border border-emerald-700/60 rounded-xl p-0.5 shrink-0">
              <select
                value={tahunAjaran}
                onChange={e => setTahunAjaran(e.target.value)}
                aria-label="Pilih Tahun Ajaran"
                className="bg-emerald-950 text-white font-bold text-xs rounded-lg px-2 py-1.5 outline-none border border-emerald-600/50 cursor-pointer"
              >
                {availableTahunAjaran.map(ta => (
                  <option key={ta} value={ta} className="bg-slate-900 text-white">
                    {ta}
                  </option>
                ))}
              </select>
            </div>

            {/* Dropdown Semester */}
            <div className="flex items-center bg-black/25 border border-emerald-700/60 rounded-xl p-0.5 shrink-0">
              <select
                value={semester}
                onChange={e => setSemester(e.target.value as any)}
                aria-label="Pilih Semester"
                className="bg-emerald-950 text-white font-bold text-xs rounded-lg px-2 py-1.5 outline-none border border-emerald-600/50 cursor-pointer"
              >
                <option value="Ganjil" className="bg-slate-900 text-white">Ganjil</option>
                <option value="Genap" className="bg-slate-900 text-white">Genap</option>
              </select>
            </div>

            {/* Action Buttons: Pure Icon-Only (Rule 1) */}
            <div className="flex items-center gap-1.5 ml-auto">
              <IconButton
                onClick={loadDashboardData}
                disabled={loading}
                icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                label="Muat Ulang Data Kelas &amp; Raport"
                variant="gray"
                size="md"
              />
              <IconButton
                onClick={handleExportExcel}
                icon={<Download className="w-4 h-4" />}
                label="Unduh Rekapitulasi Kelas (Excel)"
                variant="amber"
                size="md"
              />
              {isAdmin && (
                <IconButton
                  onClick={() => setIsAcademicSettingsOpen(true)}
                  icon={<Settings className="w-4 h-4" />}
                  label="Pengaturan Periode Semester, Penanggalan Raport & Terjemahan Arab (Admin)"
                  variant="sky"
                  size="md"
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
                size="md"
              />
            </div>
          </div>
        </div>
      </div>

      {/* ==================================================== */}
      {/* KPI METRIC CARDS KOMPAK (Ringkasan Kelas)            */}
      {/* ==================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {/* Total Santri */}
        <div className="px-3 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs">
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
        <div className="px-3 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs">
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
        <div className="px-3 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Rerata Nilai</span>
            <GraduationCap className="w-3.5 h-3.5 text-amber-700" />
          </div>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span className="text-lg sm:text-xl font-black text-amber-950">
              {overview?.rata_rata_kelas || 0}
            </span>
            <span className="text-[10px] text-slate-400 font-medium truncate">Semester</span>
          </div>
        </div>

        {/* Rata-rata Kehadiran KBM */}
        <div className="px-3 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs">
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
        <div className={`px-3 py-2.5 border rounded-xl shadow-2xs ${
          (overview?.total_santri_perlu_perhatian || 0) > 0
            ? 'bg-rose-50 border-rose-200 text-rose-950'
            : 'bg-white border-slate-200/90'
        }`}>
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
        <div className="px-3 py-2.5 bg-white border border-slate-200/90 rounded-xl shadow-2xs">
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
      <div className="bg-white border border-slate-200 rounded-2xl p-1.5 shadow-2xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
        
        {/* TAB 1: RAPORT SEMESTER (PALING KIRI) */}
        <button
          type="button"
          onClick={() => setActiveTab('raport')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'raport'
              ? 'bg-emerald-800 text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Raport Semester</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
            activeTab === 'raport' ? 'bg-white text-emerald-900' : 'bg-emerald-100 text-emerald-800'
          }`}>
            {raportRecords.length}
          </span>
        </button>

        {/* TAB 2: RADAR PERHATIAN KHUSUS */}
        <button
          type="button"
          onClick={() => setActiveTab('radar')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'radar'
              ? 'bg-rose-600 text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          <span>Radar Perhatian Khusus</span>
          {attentionStudents.length > 0 && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
              activeTab === 'radar' ? 'bg-white text-rose-700' : 'bg-rose-500 text-white'
            }`}>
              {attentionStudents.length}
            </span>
          )}
        </button>

        {/* TAB 3: KELENGKAPAN NILAI GURU MAPEL (JAM 1-4) */}
        <button
          type="button"
          onClick={() => setActiveTab('mapel')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'mapel'
              ? 'bg-emerald-800 text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Kelengkapan Nilai Guru Mapel (Jam 1-4)</span>
          {overview && (
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
              activeTab === 'mapel' ? 'bg-white text-emerald-900' : 'bg-emerald-100 text-emerald-800'
            }`}>
              {overview.progres_mapel.mapel_lengkap}/{overview.progres_mapel.total_mapel}
            </span>
          )}
        </button>

        {/* TAB 4: REKAP KOMPREHENSIF SELURUH SANTRI */}
        <button
          type="button"
          onClick={() => setActiveTab('santri')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'santri'
              ? 'bg-emerald-800 text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Kondisi Seluruh Santri</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
            activeTab === 'santri' ? 'bg-white text-emerald-900' : 'bg-slate-200 text-slate-700'
          }`}>
            {students.length}
          </span>
        </button>

        {/* TAB 5: CATATAN WALI KELAS */}
        <button
          type="button"
          onClick={() => setActiveTab('catatan')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'catatan'
              ? 'bg-emerald-800 text-white shadow-xs font-black'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Save className="w-4 h-4" />
          <span>Catatan Raport Wali Kelas</span>
        </button>
      </div>

      {/* ==================================================== */}
      {/* TAB 1: RAPORT SEMESTER (TAB PALING KIRI)              */}
      {/* ==================================================== */}
      {activeTab === 'raport' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-emerald-100 shadow-2xs">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-emerald-800" />
                <span>Daftar Nilai &amp; Raport Semester ({selectedKelas})</span>
                <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                  {filteredRaportRecords.length} Santri
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Nilai raport hanya memuat mata pelajaran pesantren (Jam 1 s/d 4) sesuai jadwal kelas terdaftar.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Search santri */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari santri..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="text-xs py-1.5 pl-8 pr-3 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none w-36 sm:w-48"
                />
              </div>

              {/* Action buttons (Pure Icon-Only per Rule 1) */}
              <IconButton
                icon={<Languages className="w-4 h-4" />}
                label="Periksa & Verifikasi Rekomendasi Nama Arab Santri (AI)"
                variant={unverifiedArabicCount > 0 ? 'amber' : 'sky'}
                badge={unverifiedArabicCount > 0 ? unverifiedArabicCount : null}
                size="md"
                onClick={() => setIsArabicNameModalOpen(true)}
                disabled={loading || raportRecords.length === 0}
              />

              <IconButton
                icon={<FileDown className="w-4 h-4" />}
                label={
                  selectedRaportIds.length > 0
                    ? `Eksport ${selectedRaportIds.length} Raport Terpilih ke 1 File PDF (A4/F4)`
                    : `Eksport Massal Seluruh Raport (${filteredRaportRecords.length}) ke 1 File PDF (A4/F4)`
                }
                variant="emerald"
                badge={selectedRaportIds.length > 0 ? selectedRaportIds.length : null}
                size="md"
                onClick={handleOpenBulkPdf}
                disabled={loading || filteredRaportRecords.length === 0}
              />

              <IconButton
                icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                label="Muat Ulang Data Raport"
                variant="gray"
                size="md"
                onClick={loadDashboardData}
                disabled={loading || batchAiLoading}
              />

              <IconButton
                icon={<Sparkles className={`w-4 h-4 ${batchAiLoading ? 'animate-spin' : ''}`} />}
                label={
                  batchAiLoading
                    ? `Memproses AI (${batchAiProgress?.current}/${batchAiProgress?.total})...`
                    : 'Generate AI Seluruh Kelas'
                }
                variant="gradient-amber"
                size="md"
                onClick={handleBatchGenerateAi}
                disabled={loading || batchAiLoading || raportRecords.length === 0}
              />
            </div>
          </div>

          {/* BANNER REKOMENDASI NAMA ARAB SANTRI UNTUK WALI KELAS (TASK 13) */}
          {!loading && raportRecords.length > 0 && unverifiedArabicCount > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3 flex-1 min-w-[240px]">
                <Languages className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 leading-relaxed">
                  <strong className="block">
                    Rekomendasi Nama Arab Santri ({unverifiedArabicCount} Santri Belum Diperiksa)
                  </strong>
                  AI telah menyiapkan saran penulisan nama santri dalam Bahasa Arab. <strong>Wali Kelas mohon memeriksa &amp; memverifikasi kembali</strong> ejaan nama Arab tersebut karena akan dicantumkan langsung pada lembar Raport Semester.
                </div>
              </div>
              <IconButton
                icon={<Languages className="w-4 h-4" />}
                label="Buka Daftar Verifikasi Nama Arab Santri"
                variant="amber"
                size="md"
                onClick={() => setIsArabicNameModalOpen(true)}
              />
            </div>
          )}

          {/* Tabel Raport */}
          <div className="bg-white rounded-3xl shadow-xs border border-emerald-100 overflow-hidden">
            {loading ? (
              <div className="py-16 text-center text-slate-500 flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
                <p className="text-xs font-semibold">Memuat rekapitulasi raport santri...</p>
              </div>
            ) : filteredRaportRecords.length === 0 ? (
              <div className="py-16 text-center text-slate-500">
                <AlertCircle className="w-8 h-8 mx-auto text-amber-500 mb-2" />
                <p className="text-sm font-bold text-slate-700">Tidak ada santri aktif di {selectedKelas}</p>
                <p className="text-xs text-slate-400 mt-1">
                  Pastikan santri telah terdaftar dan memiliki kelas aktif pada Buku Induk.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[750px]">
                  <thead className="bg-emerald-50/50 border-b border-emerald-100 text-slate-700 font-bold">
                    <tr>
                      <th className="py-3 px-2.5 text-center w-10">
                        <input
                          type="checkbox"
                          checked={filteredRaportRecords.length > 0 && selectedRaportIds.length === filteredRaportRecords.length}
                          onChange={toggleSelectAllRaports}
                          title="Pilih semua raport untuk eksport PDF massal"
                          className="w-4 h-4 accent-emerald-700 cursor-pointer"
                        />
                      </th>
                      <th className="py-3 px-3 text-center w-12">Rank</th>
                      <th className="py-3 px-4">Nama Santri (Latin &amp; Arab)</th>
                      <th className="py-3 px-3 text-center">Rata-rata Nilai</th>
                      <th className="py-3 px-3 text-center">Kehadiran KBM</th>
                      <th className="py-3 px-3 text-center">Disiplin Pondok</th>
                      {semester === 'Genap' && (
                        <th className="py-3 px-3 text-center min-w-[175px]">Kenaikan Kelas</th>
                      )}
                      <th className="py-3 px-3 text-center">Status Tinjauan</th>
                      <th className="py-3 px-4 text-center w-36 whitespace-nowrap">Aksi Raport</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {paginatedRaportRecords.map(rec => {
                      const formattedName = formatSantriName(rec.nama_lengkap);
                      const isReviewed = rec.ai_review?.status_tinjauan === 'Disetujui';
                      const isSelected = selectedRaportIds.includes(rec.id);
                      const arabicName = rec.nama_arab || getSantriArabicName(rec.santri_id, formattedName).nama_arab;

                      return (
                        <tr key={rec.id} className={`transition-colors ${isSelected ? 'bg-emerald-50/60' : 'hover:bg-emerald-50/20'}`}>
                          <td className="py-3 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectRaport(rec.id)}
                              title={`Pilih raport ${formattedName}`}
                              className="w-4 h-4 accent-emerald-700 cursor-pointer"
                            />
                          </td>
                          {/* RANK */}
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-flex items-center justify-center w-7 h-7 rounded-xl font-black text-xs ${
                              rec.peringkat === 1 ? 'bg-amber-400 text-amber-950 shadow-xs' :
                              rec.peringkat === 2 ? 'bg-slate-200 text-slate-800' :
                              rec.peringkat === 3 ? 'bg-amber-100 text-amber-800' :
                              'text-slate-500 font-bold'
                            }`}>
                              #{rec.peringkat}
                            </span>
                          </td>

                          {/* PROFIL SANTRI (KLIK NAMA -> POPUP DETAIL BUKU INDUK - TASK 6) */}
                          <td className="py-3 px-4">
                            <div className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => handleOpenBukuIndukSantri(rec)}
                                title="Klik untuk melihat Detail Data Santri (Buku Induk)"
                                className="text-left text-emerald-950 hover:text-emerald-700 hover:underline font-bold text-sm cursor-pointer transition-colors"
                              >
                                {formattedName}
                              </button>
                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                <span className="font-serif text-xs font-bold text-emerald-800" dir="rtl">
                                  {arabicName}
                                </span>
                                {!rec.nama_arab_verified && (
                                  <span
                                    title="Nama Arab dari rekomendasi AI belum diverifikasi Wali Kelas"
                                    className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 border border-amber-300"
                                  >
                                    Perlu Cek Arab
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-slate-500 font-mono">
                                NIS: {rec.nis || '-'} {rec.asrama ? `• ${rec.asrama}` : ''}
                              </span>
                            </div>
                          </td>

                          {/* NILAI AKADEMIK */}
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span className="text-sm font-extrabold text-emerald-900 bg-emerald-100/70 px-2 py-0.5 rounded-lg border border-emerald-200">
                                {rec.rata_rata}
                              </span>
                              <span className="text-[10px] text-slate-500 mt-0.5">
                                Total: {rec.total_nilai} ({rec.nilai_items.length} Mapel)
                              </span>
                            </div>
                          </td>

                          {/* KEHADIRAN KBM */}
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span className="text-xs font-bold text-slate-800">
                                {rec.kbm_summary?.persentase || 100}%
                              </span>
                              <span className="text-[10px] text-emerald-700 font-semibold">
                                {rec.kbm_summary?.status_evaluasi || 'Sangat Baik'}
                              </span>
                            </div>
                          </td>

                          {/* DISIPLIN PONDOK (TAKZIRAN) */}
                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex flex-col items-center">
                              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                (rec.pondok_summary?.total_pelanggaran || 0) === 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}>
                                {rec.pondok_summary?.total_pelanggaran || 0} Catatan
                              </span>
                              <span className="text-[10px] text-slate-500 font-serif mt-0.5" dir="rtl">
                                {rec.pondok_summary?.predikat_disiplin_ar || 'ممتاز'}
                              </span>
                            </div>
                          </td>

                          {/* KENAIKAN KELAS (KHUSUS SEMESTER GENAP - TASK 18) */}
                          {semester === 'Genap' && (
                            <td className="py-3 px-3 text-center">
                              <select
                                value={rec.keputusan_kenaikan?.status || ''}
                                onChange={(e) => handleQuickKenaikanChange(rec, e.target.value as any)}
                                aria-label={`Keputusan kenaikan kelas untuk ${formattedName}`}
                                className={`text-[11px] font-bold px-2 py-1 rounded-xl border outline-none cursor-pointer w-full ${
                                  rec.keputusan_kenaikan?.status === 'naik' || rec.keputusan_kenaikan?.status === 'lulus'
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                    : rec.keputusan_kenaikan?.status === 'tinggal'
                                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                                    : 'bg-slate-50 border-slate-300 text-slate-600'
                                }`}
                              >
                                <option value="">-- Pilih --</option>
                                <option value="naik">Naik ke {nextClassInfo.kelasNaik}</option>
                                <option value="tinggal">Tinggal di {nextClassInfo.kelasTinggal}</option>
                                {nextClassInfo.isTingkatAkhir && (
                                  <option value="lulus">Lulus ({nextClassInfo.kelasNaik})</option>
                                )}
                              </select>
                            </td>
                          )}

                          {/* STATUS TINJAUAN */}
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                              isReviewed
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : rec.ai_review?.status_tinjauan === 'Ditinjau'
                                ? 'bg-blue-100 text-blue-800 border-blue-300'
                                : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}>
                              {isReviewed && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                              {rec.ai_review?.status_tinjauan || 'Draft'}
                            </span>
                          </td>

                          {/* AKSI RAPORT (Pure Icon-Only per Rule 1) */}
                          <td className="py-3 px-4 text-center w-44 whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              <IconButton
                                icon={<Edit3 className="w-4 h-4" />}
                                label="Edit Nilai Mapel &amp; Analisa Edukatif / Saran Pembinaan"
                                variant="gray"
                                size="sm"
                                onClick={() => setActiveNilaiModal(rec)}
                              />
                              <IconButton
                                icon={<Sparkles className="w-4 h-4 text-amber-600" />}
                                label="Edit Analisa Edukatif, Saran Pembinaan &amp; Tinjauan Wali Kelas"
                                variant="gradient-amber"
                                size="sm"
                                onClick={() => setActiveReviewModal(rec)}
                              />
                              <IconButton
                                icon={<History className="w-4 h-4" />}
                                label={`Arsip Riwayat Raport ${formattedName} (Lintas Semester)`}
                                variant="sky"
                                size="sm"
                                onClick={() =>
                                  setArchiveRaportTarget({
                                    id: rec.santri_id,
                                    nama: rec.nama_lengkap,
                                    nis: rec.nis,
                                    kelas: rec.kelas
                                  })
                                }
                              />
                              <IconButton
                                icon={<Printer className="w-4 h-4" />}
                                label="Pratinjau &amp; Eksport Raport PDF Individual (A4/F4)"
                                variant="emerald"
                                size="sm"
                                onClick={() => setActivePrintView([rec])}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* PAGINATION TABEL RAPORT (ANTISIPASI JUMLAH SANTRI BESAR) */}
                {totalRaportPages > 1 && (
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs">
                    <span className="text-slate-600 font-medium">
                      Menampilkan {(safeRaportPage - 1) * RAPORT_PAGE_SIZE + 1}–{Math.min(safeRaportPage * RAPORT_PAGE_SIZE, filteredRaportRecords.length)} dari <strong>{filteredRaportRecords.length}</strong> raport
                    </span>
                    <div className="flex items-center gap-1.5">
                      <IconButton
                        icon={<ChevronLeft className="w-4 h-4" />}
                        label="Halaman Sebelumnya"
                        variant="gray"
                        size="sm"
                        disabled={safeRaportPage <= 1}
                        onClick={() => setRaportPage(p => Math.max(1, p - 1))}
                      />
                      <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-800">
                        {safeRaportPage} / {totalRaportPages}
                      </span>
                      <IconButton
                        icon={<ChevronRight className="w-4 h-4" />}
                        label="Halaman Berikutnya"
                        variant="gray"
                        size="sm"
                        disabled={safeRaportPage >= totalRaportPages}
                        onClick={() => setRaportPage(p => Math.min(totalRaportPages, p + 1))}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 2: RADAR SANTRI PERLU PERHATIAN KHUSUS           */}
      {/* ==================================================== */}
      {activeTab === 'radar' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                Radar Santri Perlu Perhatian Khusus ({attentionStudents.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Santri dengan indikasi ketidakhadiran tinggi, nilai di bawah KKM, takziran belum tuntas, atau kendala administrasi.
              </p>
            </div>
          </div>

          {attentionStudents.length === 0 ? (
            <div className="p-8 bg-emerald-50/50 border border-emerald-200/80 rounded-3xl text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h4 className="font-extrabold text-emerald-950 text-sm">Alhamdulillah, Seluruh Santri dalam Kondisi Baik!</h4>
              <p className="text-xs text-emerald-700 max-w-md mx-auto">
                Tidak ada santri di kelas {selectedKelas} yang memerlukan perhatian khusus atau pembinaan darurat saat ini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {attentionStudents.map(student => {
                const isKritis = student.perhatian.level === 'kritis';
                return (
                  <div 
                    key={student.santri.id}
                    className={`p-4 rounded-3xl border transition-all duration-200 shadow-xs flex flex-col justify-between ${
                      isKritis 
                        ? 'bg-rose-50/40 border-rose-200 ring-1 ring-rose-200/60' 
                        : 'bg-white border-amber-200/80'
                    }`}
                  >
                    <div>
                      {/* Badge Header Santri */}
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div>
                          <strong className="text-sm font-black text-slate-900 block leading-tight">
                            {formatSantriName(student.santri.nama_lengkap)}
                          </strong>
                          <span className="text-[11px] text-slate-500 font-mono">
                            NIS: {student.santri.nis || '-'} • Asrama {student.santri.asrama || 'Pondok'}
                          </span>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide shrink-0 ${
                          isKritis ? 'bg-rose-600 text-white shadow-2xs' : 'bg-amber-400 text-emerald-950'
                        }`}>
                          {student.perhatian.badge_label}
                        </span>
                      </div>

                      {/* Indikator Alasan Perhatian */}
                      <div className="space-y-1 mb-3.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Faktor Perhatian:</span>
                        <div className="flex flex-wrap gap-1">
                          {student.perhatian.reasons.map((reason, idx) => (
                            <span key={idx} className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
                              • {reason}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Baris Ringkasan Cepat */}
                      <div className="grid grid-cols-3 gap-2 p-2 bg-slate-50 rounded-2xl text-center text-xs mb-3.5">
                        <div>
                          <span className="text-[10px] text-slate-400 block font-bold">RERATA</span>
                          <span className="font-extrabold text-slate-900">{student.akademik.rata_rata || '-'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block font-bold">HADIR</span>
                          <span className={`font-extrabold ${student.kehadiran.persentase < 75 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {student.kehadiran.persentase}%
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block font-bold">TAKZIR</span>
                          <span className={`font-extrabold ${student.ketertiban.takzir_belum > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {student.ketertiban.takzir_belum > 0 ? `${student.ketertiban.takzir_belum} Pending` : 'Aman'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action Bar (Pure Icon-Only per Rule 1) */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-[11px] text-slate-400">
                        Wali: {student.santri.nama_wali || 'Orang Tua'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <IconButton
                          onClick={() => setDetailModalStudent(student)}
                          icon={<Eye className="w-4 h-4" />}
                          label="Buka Profil &amp; Rincian Santri 360"
                          variant="gray"
                          size="sm"
                        />
                        <IconButton
                          onClick={() => setWaModalConfig({
                            isOpen: true,
                            mode: 'wali_santri',
                            student
                          })}
                          icon={<MessageSquare className="w-4 h-4" />}
                          label="Kirim Pesan WhatsApp ke Orang Tua"
                          variant="whatsapp"
                          size="sm"
                        />
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 3: KELENGKAPAN NILAI GURU MAPEL (JAM 1-4)        */}
      {/* ==================================================== */}
      {activeTab === 'mapel' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-800" />
                Status Pengisian Nilai per Mata Pelajaran ({selectedKelas})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hanya memuat pelajaran pesantren (Jam 1 s/d 4) yang diajarkan pada kelas ini beserta nama guru pengampu dari jadwal.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="flex items-center gap-1 font-bold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> Lengkap: {overview?.progres_mapel.mapel_lengkap}
              </span>
              <span className="flex items-center gap-1 font-bold text-amber-800 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> Sebagian: {overview?.progres_mapel.mapel_sebagian}
              </span>
              <span className="flex items-center gap-1 font-bold text-rose-800 bg-rose-50 px-2 py-1 rounded-lg border border-rose-200">
                <span className="w-2 h-2 rounded-full bg-rose-600" /> Belum Diisi: {overview?.progres_mapel.mapel_belum}
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[700px]">
                <thead className="bg-slate-100/80 text-slate-700 uppercase font-black tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3.5 w-12 text-center">No</th>
                    <th className="py-3 px-3.5">Mata Pelajaran Pesantren (Jam 1-4)</th>
                    <th className="py-3 px-3.5">Guru Pengampu (Jadwal)</th>
                    <th className="py-3 px-3.5 text-center w-28">Santri Dinilai</th>
                    <th className="py-3 px-3.5 text-center w-36">Kelengkapan</th>
                    <th className="py-3 px-3.5 text-center w-24">Rerata Nilai</th>
                    <th className="py-3 px-3.5 text-center w-28">Status</th>
                    <th className="py-3 px-3.5 text-center w-16">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {mapelProgress.map((m, idx) => {
                    return (
                      <tr key={m.mapel_id} className="hover:bg-emerald-50/20 transition-colors">
                        <td className="py-3 px-3.5 text-center text-slate-400 font-bold">{idx + 1}</td>
                        <td className="py-3 px-3.5 font-extrabold text-slate-900 text-xs sm:text-sm">
                          {m.nama_mapel}
                        </td>
                        <td className="py-3 px-3.5 font-medium text-slate-700">
                          {m.nama_guru} {m.kode_guru !== '-' ? `(${m.kode_guru})` : ''}
                        </td>
                        <td className="py-3 px-3.5 text-center font-bold text-slate-800">
                          {m.santri_dinilai} / {m.total_santri}
                        </td>
                        <td className="py-3 px-3.5">
                          <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                            <div 
                              className={`h-full rounded-full transition-all duration-300 ${
                                m.status === 'lengkap' ? 'bg-emerald-600' :
                                m.status === 'sebagian' ? 'bg-amber-500' : 'bg-slate-300'
                              }`}
                              style={{ width: `${m.persentase}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-slate-500 font-bold text-center block mt-1">
                            {m.persentase}%
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <span className="font-extrabold text-xs text-emerald-950 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                            {m.rata_rata_mapel || '-'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            m.status === 'lengkap' ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' :
                            m.status === 'sebagian' ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                            'bg-rose-100 text-rose-900 border border-rose-300'
                          }`}>
                            {m.status === 'lengkap' ? 'Lengkap' : m.status === 'sebagian' ? 'Sebagian' : 'Belum Diisi'}
                          </span>
                        </td>
                        <td className="py-3 px-3.5 text-center">
                          <IconButton
                            onClick={() => setWaModalConfig({
                              isOpen: true,
                              mode: 'guru_mapel',
                              mapel: m
                            })}
                            icon={<MessageSquare className="w-4 h-4" />}
                            label={`Kirim Pengingat WhatsApp ke ${m.nama_guru}`}
                            variant="whatsapp"
                            size="sm"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 4: REKAP KOMPREHENSIF SELURUH SANTRI             */}
      {/* ==================================================== */}
      {activeTab === 'santri' && (
        <div className="space-y-4">
          {/* Toolbar Search & Kategori Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Cari santri berdasarkan nama / NIS..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl outline-none focus:border-emerald-600 bg-slate-50/50 font-medium"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-500">Filter:</span>
              {(['semua', 'perhatian', 'berprestasi', 'tunggakan', 'takzir'] as const).map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all border cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cat === 'semua' ? 'Semua' :
                   cat === 'perhatian' ? 'Perhatian' :
                   cat === 'berprestasi' ? 'Berprestasi' :
                   cat === 'tunggakan' ? 'Tunggakan' : 'Takzir Aktif'}
                </button>
              ))}
            </div>
          </div>

          {/* Tabel Master Santri */}
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[850px]">
                <thead className="bg-slate-100/80 text-slate-700 uppercase font-black tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-3 w-10 text-center">No</th>
                    <th className="py-3 px-3 w-20 text-center">NIS</th>
                    <th className="py-3 px-3.5">Nama Santri</th>
                    <th className="py-3 px-3 text-center w-24">Rerata Nilai</th>
                    <th className="py-3 px-3 text-center w-24">Kehadiran</th>
                    <th className="py-3 px-3 text-center w-24">Takziran</th>
                    <th className="py-3 px-3 text-center w-28">Pembayaran</th>
                    <th className="py-3 px-3 text-center w-28">Status</th>
                    <th className="py-3 px-3 text-center w-20">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-400">
                        Tidak ada data santri yang sesuai dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((s, idx) => {
                      const isKritis = s.perhatian.level === 'kritis';
                      return (
                        <tr 
                          key={s.santri.id} 
                          className={`hover:bg-emerald-50/20 transition-colors ${isKritis ? 'bg-rose-50/30' : ''}`}
                        >
                          <td className="py-3 px-3 text-center text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3 px-3 text-center font-mono text-slate-500 text-[11px]">{s.santri.nis || '-'}</td>
                          <td className="py-3 px-3.5 font-bold text-slate-900">
                            <button
                              type="button"
                              onClick={() => setDetailModalStudent(s)}
                              className="text-left font-bold text-emerald-950 hover:text-emerald-700 hover:underline cursor-pointer"
                            >
                              {formatSantriName(s.santri.nama_lengkap)}
                            </button>
                            <span className="text-[10px] text-slate-400 block font-normal">
                              Asrama {s.santri.asrama || 'Pondok'} • {s.santri.jenis_kelamin || '-'}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold text-slate-900">
                            {s.akademik.rata_rata || '-'}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`inline-block px-2 py-0.5 rounded-md font-bold text-[11px] ${
                              s.kehadiran.persentase < 75 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-900'
                            }`}>
                              {s.kehadiran.persentase}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center font-bold">
                            {s.ketertiban.takzir_belum > 0 ? (
                              <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[10.5px]">
                                {s.ketertiban.takzir_belum} Pending
                              </span>
                            ) : (
                              <span className="text-emerald-800 text-[10.5px]">Tertib</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-bold">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                              s.keuangan.status_bayar === 'Lunas' ? 'bg-emerald-100 text-emerald-800' :
                              s.keuangan.status_bayar === 'Ada Tunggakan' ? 'bg-rose-100 text-rose-800' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              {s.keuangan.status_bayar}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              s.perhatian.level === 'kritis' ? 'bg-rose-600 text-white' :
                              s.perhatian.level === 'perhatian' ? 'bg-amber-400 text-emerald-950' :
                              s.perhatian.level === 'istimewa' ? 'bg-emerald-400 text-emerald-950' :
                              'bg-slate-100 text-slate-700'
                            }`}>
                              {s.perhatian.badge_label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <IconButton
                                onClick={() => setDetailModalStudent(s)}
                                icon={<Eye className="w-3.5 h-3.5" />}
                                label="Buka Detail Santri 360"
                                variant="gray"
                                size="sm"
                              />
                              <IconButton
                                onClick={() => setWaModalConfig({
                                  isOpen: true,
                                  mode: 'wali_santri',
                                  student: s
                                })}
                                icon={<MessageSquare className="w-3.5 h-3.5" />}
                                label="WhatsApp Wali Santri"
                                variant="whatsapp"
                                size="sm"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 5: CATATAN RAPORT WALI KELAS                     */}
      {/* ==================================================== */}
      {activeTab === 'catatan' && (
        <div className="space-y-4">
          <div>
            <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
              <Save className="w-5 h-5 text-emerald-800" />
              Catatan Bimbingan &amp; Raport Semester oleh Wali Kelas
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan yang Anda masukkan di sini akan secara otomatis tercetak pada lembar Raport Semester santri bersangkutan.
            </p>
          </div>

          <div className="space-y-3">
            {students.map(s => {
              const isSaving = savingCatatanId === s.santri.id;
              const isSuccess = savedCatatanSuccessId === s.santri.id;

              return (
                <div key={s.santri.id} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <strong className="text-sm font-extrabold text-slate-900">
                        {formatSantriName(s.santri.nama_lengkap)}
                      </strong>
                      <span className="text-xs text-slate-500 font-mono">
                        (NIS: {s.santri.nis || '-'})
                      </span>
                      <span className={`px-2 py-0.2 rounded-full text-[10px] font-bold ${
                        s.perhatian.level === 'kritis' ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {s.perhatian.badge_label}
                      </span>
                    </div>

                    <IconButton
                      onClick={() => handleSaveCatatanRow(s)}
                      disabled={isSaving}
                      icon={isSuccess ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Save className="w-4 h-4" />}
                      label={isSaving ? 'Menyimpan...' : isSuccess ? 'Tersimpan!' : 'Simpan Catatan'}
                      variant="emerald"
                      size="sm"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={catatanInputs[s.santri.id] ?? ''}
                    onChange={e => {
                      const val = e.target.value;
                      setCatatanInputs(prev => ({ ...prev, [s.santri.id]: val }));
                    }}
                    placeholder="Tuliskan catatan perkembangan dan pesan bimbingan wali kelas..."
                    className="w-full text-xs p-2.5 border border-slate-200 rounded-xl outline-none focus:border-emerald-600 bg-slate-50/60 font-sans"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* POPUP MODALS RAPORT                                  */}
      {/* ==================================================== */}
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
          className="ui-overlay overflow-y-auto"
          onClick={() => setBukuIndukDetailSantri(null)}
        >
          <div
            className="bg-[#F8FAF9] w-full max-w-4xl rounded-3xl shadow-2xl border border-emerald-200 max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                  Data Buku Induk Santri
                </span>
                <h3 className="text-base sm:text-lg font-black truncate">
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
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {loadingBukuIndukDetail ? (
                <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                  <div className="w-7 h-7 border-2 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
                  <span>Memuat data lengkap Buku Induk Santri...</span>
                </div>
              ) : bukuIndukDetailSantri ? (
                <SantriDetailView santri={bukuIndukDetailSantri} />
              ) : null}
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
          onClose={() => setArchiveRaportTarget(null)}
          onPrintRaports={(raportList) => setActivePrintView(raportList)}
        />
      )}

      {/* MODAL VERIFIKASI NAMA ARAB SANTRI (TASK 13) */}
      <RaportArabicNameModal
        isOpen={isArabicNameModalOpen}
        onClose={() => setIsArabicNameModalOpen(false)}
        kelas={selectedKelas}
        records={raportRecords}
        onUpdated={(updatedList) => {
          setRaportRecords(updatedList);
        }}
      />

      {/* MODAL PENGATURAN PERIODE SEMESTER & PENANGGALAN RAPORT (ADMIN - TASKS 9, 10, 11) */}
      {isAcademicSettingsOpen && (
        <div
          className="ui-overlay overflow-y-auto"
          onClick={() => setIsAcademicSettingsOpen(false)}
        >
          <div
            className="bg-[#F8FAF9] w-full max-w-5xl rounded-3xl shadow-2xl border border-emerald-200 max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black">Pengaturan Akademik, Periode &amp; Penanggalan Raport</h3>
                  <p className="text-xs text-emerald-200">Perubahan langsung diterapkan ke seluruh perhitungan &amp; cetakan raport</p>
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
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <AcademicSettingsPanel
                initialTahunAjaran={tahunAjaran}
                initialSemester={semester}
                onSaved={() => {
                  loadDashboardData();
                }}
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
