import { useState, useEffect, useMemo } from 'react';
import {
  GraduationCap,
  Sparkles,
  Printer,
  Edit3,
  Search,
  Filter,
  RefreshCw,
  BookOpen,
  ShieldCheck,
  CheckCircle2,
  UserCheck,
  Award,
  AlertCircle,
  X,
  FilePlus2,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { ALL_SANTRIVA_CLASSES } from '../../utils/classMapping';
import type { RaportSemesterRecord, SemesterType } from '../../types/raport';
import {
  getRaportListByClass,
  generateRaportAiAnalysis,
  updateRaportRecord,
  getAvailableTahunAjaranOptions
} from '../../services/raportService';
import { formatSantriName } from '../../utils/nameFormat';
import { formatRataRata } from '../../data/initialRaportData';
import { RaportNilaiModal } from './RaportNilaiModal';
import { RaportAiReviewModal } from './RaportAiReviewModal';
import { RaportPdfPrintView } from './RaportPdfPrintView';
import { RaportInputOcrModal } from './RaportInputOcrModal';
import { RaportExcelImportModal } from './RaportExcelImportModal';
import { GradeCleanupRestoreModal } from './GradeCleanupRestoreModal';

export default function RaportSemesterDashboard() {
  const [tahunAjaran, setTahunAjaran] = useState('2026/2027');
  const [availableYears, setAvailableYears] = useState<string[]>([
    '2027/2028', '2026/2027', '2025/2026', '2024/2025', '2023/2024', '2022/2023'
  ]);
  const [semester, setSemester] = useState<SemesterType>('Ganjil');
  const [selectedKelas, setSelectedKelas] = useState<string>('Kelas 7 PUTRA');
  const [searchQuery, setSearchQuery] = useState('');

  const [records, setRecords] = useState<RaportSemesterRecord[]>([]);
  const [editingRankId, setEditingRankId] = useState<string | null>(null);
  const [editingRankVal, setEditingRankVal] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [batchAiLoading, setBatchAiLoading] = useState(false);
  const [batchAiProgress, setBatchAiProgress] = useState<{ current: number; total: number } | null>(null);

  // Modal States
  const [activeNilaiModal, setActiveNilaiModal] = useState<RaportSemesterRecord | null>(null);
  const [activeReviewModal, setActiveReviewModal] = useState<RaportSemesterRecord | null>(null);
  const [activePrintView, setActivePrintView] = useState<RaportSemesterRecord | null>(null);
  const [inputOcrModal, setInputOcrModal] = useState<{ isOpen: boolean; mode: 'manual' | 'ocr' }>({
    isOpen: false,
    mode: 'manual'
  });
  const [isExcelImportOpen, setIsExcelImportOpen] = useState(false);
  const [cleanupModalState, setCleanupModalState] = useState<{
    isOpen: boolean;
    tab: 'clean' | 'restore';
  }>({ isOpen: false, tab: 'clean' });

  useEffect(() => {
    getAvailableTahunAjaranOptions()
      .then(list => {
        if (list.length > 0) setAvailableYears(list);
      })
      .catch(() => {});
  }, []);

  // Load Data
  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getRaportListByClass(tahunAjaran, semester, selectedKelas);
      setRecords(data);
    } catch (err) {
      console.error('Gagal memuat daftar raport:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tahunAjaran, semester, selectedKelas]);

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
    setRecords(prev => recomputeLocalRanks(prev.map(r => (r.id === updated.id ? updated : r))));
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
    setRecords(prev => recomputeLocalRanks(prev.map(r => (r.id === updated.id ? updated : r))));
    await updateRaportRecord(updated);
    showToast(`Peringkat ${formatSantriName(rec.nama_lengkap)} dikembalikan ke perhitungan otomatis.`, 'info');
  };

  // Filtered List
  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return records;
    const q = searchQuery.toLowerCase();
    return records.filter(
      r =>
        r.nama_lengkap.toLowerCase().includes(q) ||
        (r.nis && r.nis.toLowerCase().includes(q)) ||
        (r.asrama && r.asrama.toLowerCase().includes(q))
    );
  }, [records, searchQuery]);

  // Statistik Ringkas Kelas
  const stats = useMemo(() => {
    if (records.length === 0) {
      return { total: 0, rataRataKelas: '0,00', tuntasReview: 0, kbmRata: '100%', tanpaPelanggaran: 0 };
    }
    const total = records.length;
    const sumRata = records.reduce((acc, curr) => acc + curr.rata_rata, 0);
    const rataRataKelas = formatRataRata(sumRata / total);
    const tuntasReview = records.filter(r => r.ai_review?.status_tinjauan === 'Disetujui').length;
    const kbmSum = records.reduce((acc, curr) => acc + (curr.kbm_summary?.persentase || 100), 0);
    const kbmRata = `${Math.round(kbmSum / total)}%`;
    const tanpaPelanggaran = records.filter(r => (r.pondok_summary?.total_pelanggaran || 0) === 0).length;

    return { total, rataRataKelas, tuntasReview, kbmRata, tanpaPelanggaran };
  }, [records]);

  // Batch AI Generator untuk seluruh santri di kelas
  const handleBatchGenerateAi = async () => {
    if (records.length === 0) return;
    if (!confirm(`Hasilkan Analisa AI untuk seluruh ${records.length} santri di ${selectedKelas}?`)) return;

    setBatchAiLoading(true);
    setBatchAiProgress({ current: 0, total: records.length });

    const updatedList = [...records];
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
          semester,
          tahunAjaran
        });

        rec.ai_review = aiResult;
        await updateRaportRecord(rec);
      } catch (e) {
        console.warn(`Gagal AI untuk ${rec.nama_lengkap}:`, e);
      }
    }

    setRecords(updatedList);
    setBatchAiLoading(false);
    setBatchAiProgress(null);
    alert('Analisa AI untuk seluruh santri berhasil diperbarui!');
  };

  // Jika sedang menampilkan pratinjau cetak PDF satu santri
  if (activePrintView) {
    return (
      <RaportPdfPrintView
        raport={activePrintView}
        onBack={() => setActivePrintView(null)}
      />
    );
  }

  return (
    <div className="ui-page">
      
      {/* ========================================== */}
      {/* HEADER UTAMA MODUL RAPORT SEMESTER         */}
      {/* ========================================== */}
      <div className="bg-gradient-to-br from-[#032219] via-[#043325] to-[#021812] text-white p-4 sm:p-5 rounded-2xl shadow-card border border-emerald-900/60 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-600 p-0.5 shadow-lg shadow-amber-500/20 shrink-0 flex items-center justify-center">
              <div className="w-full h-full bg-emerald-950 rounded-[14px] flex items-center justify-center">
                <GraduationCap className="w-7 h-7 text-amber-400" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  Modul Raport Penilaian Digital
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-serif" dir="rtl">
                  كَشْفُ دَرَجَاتِ التَّقْيِيْمِ الفَصْلِيِّ
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white mt-1 font-display">
                Raport Penilaian Semester
              </h1>
              <p className="text-xs sm:text-sm text-emerald-200/80 mt-0.5 max-w-2xl leading-relaxed">
                Penilaian akademik kitab &amp; mata pelajaran bahasa Arab, rekap keaktifan KBM, kedisiplinan pondok, serta evaluasi edukasi cerdas berbasis AI.
              </p>
            </div>
          </div>

          {/* QUICK TOOLBAR HEADER */}
          <div className="flex items-center gap-2 self-end md:self-auto shrink-0 bg-white/10 border border-white/15 rounded-xl p-1">
            <IconButton
              icon={<FilePlus2 className="w-4 h-4" />}
              label="Input/Import Raport (Manual, Scan OCR, atau Excel Massal)"
              variant="emerald"
              size="sm"
              onClick={() => setInputOcrModal({ isOpen: true, mode: 'manual' })}
            />

            <IconButton
              icon={<Trash2 className="w-4 h-4" />}
              label="Bersihkan (Hapus) Data Nilai Kelas Ini atau Kelas Lain (Backup Otomatis)"
              variant="rose"
              size="sm"
              onClick={() => setCleanupModalState({ isOpen: true, tab: 'clean' })}
            />

            <IconButton
              icon={<RotateCcw className="w-4 h-4" />}
              label="Kembalikan (Restore) Data Nilai Kelas yang Sudah Dihapus"
              variant="gray"
              size="sm"
              onClick={() => setCleanupModalState({ isOpen: true, tab: 'restore' })}
            />

            <IconButton
              icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              label="Muat Ulang Data"
              variant="gray"
              size="sm"
              onClick={loadData}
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
              size="sm"
              onClick={handleBatchGenerateAi}
              disabled={loading || batchAiLoading || records.length === 0}
            />
          </div>
        </div>

        {/* ORNAMEN BACKGROUND */}
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* ========================================== */}
      {/* FILTER TAHUN AJARAN, SEMESTER & KELAS      */}
      {/* ========================================== */}
      <div className="ui-card p-3.5 sm:p-4 space-y-3">
        
        {/* PILIHAN KELAS (CHIPS) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 sm:pb-0">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5 text-emerald-700" /> Kelas:
          </span>
          {ALL_SANTRIVA_CLASSES.map(cls => (
            <button
              key={cls}
              type="button"
              onClick={() => setSelectedKelas(cls)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                selectedKelas === cls
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>

        {/* TAHUN AJARAN, SEMESTER & PENCARIAN */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              aria-label="Pilih Tahun Ajaran"
              className="ui-input !w-auto !py-1.5 !px-3 !text-xs font-bold tabular-nums"
            >
              {availableYears.map(ta => (
                <option key={ta} value={ta}>TA {ta}</option>
              ))}
            </select>

            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              aria-label="Pilih Semester"
              className="ui-input !w-auto !py-1.5 !px-3 !text-xs font-bold"
            >
              <option value="Ganjil">Ganjil (الفصل الأول)</option>
              <option value="Genap">Genap (الفصل الثاني)</option>
            </select>
          </div>

          {/* SEARCH BOX */}
          <div className="relative flex-1 sm:flex-initial min-w-[180px] sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama / NIS santri..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ui-input !pl-8 !pr-7 !py-1.5 !text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian"
                title="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* QUICK STATS CARDS KELAS AKTIF              */}
      {/* ========================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 tabular-nums">
        
        <div className="ui-card p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] font-semibold text-slate-500 block truncate">Total Santri</span>
            <strong className="text-base sm:text-lg font-black text-slate-900">{stats.total} Santri</strong>
          </div>
        </div>

        <div className="ui-card p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Award className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] font-semibold text-slate-500 block truncate">Rata-rata Kelas</span>
            <strong className="text-base sm:text-lg font-black text-amber-700">{stats.rataRataKelas}</strong>
          </div>
        </div>

        <div className="ui-card p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] font-semibold text-slate-500 block truncate">Rata-rata KBM</span>
            <strong className="text-base sm:text-lg font-black text-teal-700">{stats.kbmRata}</strong>
          </div>
        </div>

        <div className="ui-card p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[10.5px] font-semibold text-slate-500 block truncate">Bebas Pelanggaran</span>
            <strong className="text-base sm:text-lg font-black text-purple-700">{stats.tanpaPelanggaran} Santri</strong>
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* TABEL SANTRI & RAPORT SEMESTER             */}
      {/* ========================================== */}
      <div className="ui-card overflow-hidden">
        
        <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Daftar Nilai &amp; Raport {selectedKelas}</span>
              <span className="ui-badge-emerald tabular-nums">
                {filteredRecords.length} Santri
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik ikon pensil untuk mengedit nilai mapel atau ikon bintang untuk meninjau analisa AI.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-14 text-center text-slate-500 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
            <p className="text-xs font-semibold">Memuat rekapitulasi raport santri...</p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="ui-empty">
            <AlertCircle className="w-8 h-8 text-amber-500" />
            <p className="text-sm font-bold text-slate-700">Tidak ada santri aktif di {selectedKelas}</p>
            <p className="text-xs text-slate-500 max-w-sm">
              Pastikan santri telah terdaftar dan memiliki kelas aktif pada Buku Induk.
            </p>
          </div>
        ) : (
          <>
            {/* MOBILE CARD LIST (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredRecords.map((rec) => {
                const formattedName = formatSantriName(rec.nama_lengkap);
                const isReviewed = rec.ai_review?.status_tinjauan === 'Disetujui';
                return (
                  <div key={rec.id} className="p-3.5 space-y-2.5 bg-white">
                    <div className="flex items-start gap-2.5">
                      {editingRankId === rec.id ? (
                        <input
                          type="number"
                          min={1}
                          max={999}
                          autoFocus
                          value={editingRankVal}
                          onChange={e => setEditingRankVal(e.target.value)}
                          onBlur={() => handleSaveInlineRank(rec)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleSaveInlineRank(rec);
                            if (e.key === 'Escape') setEditingRankId(null);
                          }}
                          aria-label={`Edit peringkat ${formattedName}`}
                          className="w-12 h-7 text-center font-black text-xs rounded-xl border-2 border-amber-500 bg-white text-amber-950 outline-none shrink-0 tabular-nums"
                        />
                      ) : (
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditRank(rec)}
                            title={
                              rec.manual_peringkat
                                ? `Peringkat Manual #${rec.peringkat} — Klik untuk mengubah`
                                : `Peringkat Otomatis #${rec.peringkat} — Klik untuk edit manual`
                            }
                            aria-label={`Edit peringkat ${formattedName}`}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-xl font-black text-xs cursor-pointer transition-transform hover:scale-105 tabular-nums ${
                              rec.peringkat === 1 ? 'bg-amber-400 text-amber-950 shadow-xs' :
                              rec.peringkat === 2 ? 'bg-slate-200 text-slate-800' :
                              rec.peringkat === 3 ? 'bg-amber-100 text-amber-800' :
                              'bg-slate-100 text-slate-600 font-bold'
                            } ${rec.manual_peringkat ? 'ring-2 ring-amber-500/80' : ''}`}
                          >
                            #{rec.peringkat}
                          </button>
                          {rec.manual_peringkat && (
                            <button
                              type="button"
                              onClick={() => handleResetRankAuto(rec)}
                              title="Kembalikan ke peringkat otomatis"
                              aria-label="Kembalikan ke peringkat otomatis"
                              className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <strong className="text-emerald-950 font-bold text-sm leading-tight truncate">
                            {formattedName}
                          </strong>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                            isReviewed
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : rec.ai_review?.status_tinjauan === 'Ditinjau'
                              ? 'bg-blue-100 text-blue-800 border-blue-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300'
                          }`}>
                            {isReviewed && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                            {rec.ai_review?.status_tinjauan || 'Draft'}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
                          NIS: {rec.nis || '-'} {rec.asrama ? `• Asrama ${rec.asrama}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-100 text-center tabular-nums">
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Rata-rata</span>
                        <strong className="text-xs font-black text-emerald-900">{formatRataRata(rec.rata_rata)}</strong>
                        <span className="text-[9.5px] text-slate-500 block">Tot {rec.total_nilai}</span>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Hadir KBM</span>
                        <strong className="text-xs font-black text-slate-800">{rec.kbm_summary?.persentase || 100}%</strong>
                        <span className="text-[9.5px] text-emerald-700 font-semibold block truncate">
                          {rec.kbm_summary?.status_evaluasi || 'Sangat Baik'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Disiplin</span>
                        <strong className={`text-xs font-black ${(rec.pondok_summary?.total_pelanggaran || 0) === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {rec.pondok_summary?.total_pelanggaran || 0} Cat.
                        </strong>
                        <span className="text-[10px] text-slate-500 font-serif block" dir="rtl">
                          {rec.pondok_summary?.predikat_disiplin_ar || 'ممتاز'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <IconButton
                        icon={<Edit3 className="w-4 h-4" />}
                        label="Input &amp; Edit Nilai Mapel"
                        variant="gray"
                        size="sm"
                        iconOnly={true}
                        onClick={() => setActiveNilaiModal(rec)}
                      />
                      <IconButton
                        icon={<Sparkles className="w-4 h-4" />}
                        label="Tinjauan AI &amp; Wali Kelas"
                        variant="gradient-amber"
                        size="sm"
                        iconOnly={true}
                        onClick={() => setActiveReviewModal(rec)}
                      />
                      <IconButton
                        icon={<Printer className="w-4 h-4" />}
                        label="Cetak Raport PDF"
                        variant="emerald"
                        size="sm"
                        iconOnly={true}
                        onClick={() => setActivePrintView(rec)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP TABLE (>= md) */}
            <div className="hidden md:block ui-table-wrap !border-0 !rounded-none !shadow-none">
              <table className="ui-table min-w-[700px]">
                <thead>
                  <tr>
                    <th className="text-center w-12">Rank</th>
                    <th>Nama Santri &amp; NIS</th>
                    <th className="text-center">Rata-rata Nilai</th>
                    <th className="text-center">Kehadiran KBM</th>
                    <th className="text-center">Disiplin Pondok</th>
                    <th className="text-center">Status Tinjauan</th>
                    <th className="text-center w-36 whitespace-nowrap">Aksi Raport</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredRecords.map((rec) => {
                    const formattedName = formatSantriName(rec.nama_lengkap);
                    const isReviewed = rec.ai_review?.status_tinjauan === 'Disetujui';

                    return (
                      <tr key={rec.id} className="hover:bg-emerald-50/20 transition-colors">
                        
                        {/* RANK (Klik untuk Edit Manual) */}
                        <td className="text-center tabular-nums">
                          {editingRankId === rec.id ? (
                            <input
                              type="number"
                              min={1}
                              max={999}
                              autoFocus
                              value={editingRankVal}
                              onChange={e => setEditingRankVal(e.target.value)}
                              onBlur={() => handleSaveInlineRank(rec)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') handleSaveInlineRank(rec);
                                if (e.key === 'Escape') setEditingRankId(null);
                              }}
                              aria-label={`Edit peringkat ${formattedName}`}
                              className="w-12 h-7 text-center font-black text-xs rounded-xl border-2 border-amber-500 bg-white text-amber-950 outline-none tabular-nums"
                            />
                          ) : (
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEditRank(rec)}
                                title={
                                  rec.manual_peringkat
                                    ? `Peringkat Manual #${rec.peringkat} — Klik untuk mengubah`
                                    : `Peringkat Otomatis #${rec.peringkat} — Klik untuk edit manual`
                                }
                                aria-label={`Edit peringkat ${formattedName}`}
                                className={`inline-flex items-center justify-center w-7 h-7 rounded-xl font-black text-xs cursor-pointer transition-transform hover:scale-105 ${
                                  rec.peringkat === 1 ? 'bg-amber-400 text-amber-950 shadow-xs' :
                                  rec.peringkat === 2 ? 'bg-slate-200 text-slate-800' :
                                  rec.peringkat === 3 ? 'bg-amber-100 text-amber-800' :
                                  'bg-slate-100/80 text-slate-600 font-bold hover:bg-emerald-50 hover:text-emerald-800'
                                } ${rec.manual_peringkat ? 'ring-2 ring-amber-500/80' : ''}`}
                              >
                                #{rec.peringkat}
                              </button>
                              {rec.manual_peringkat && (
                                <button
                                  type="button"
                                  onClick={() => handleResetRankAuto(rec)}
                                  title="Kembalikan ke peringkat otomatis"
                                  aria-label="Kembalikan ke peringkat otomatis"
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* PROFIL SANTRI */}
                        <td>
                          <div className="flex flex-col">
                            <strong className="text-emerald-950 font-bold text-sm">
                              {formattedName}
                            </strong>
                            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                              NIS: {rec.nis || '-'} {rec.asrama ? `• Asrama ${rec.asrama}` : ''}
                            </span>
                          </div>
                        </td>

                        {/* NILAI AKADEMIK */}
                        <td className="text-center tabular-nums">
                          <div className="inline-flex flex-col items-center">
                            <span className="text-sm font-extrabold text-emerald-900 bg-emerald-100/70 px-2 py-0.5 rounded-lg border border-emerald-200">
                              {formatRataRata(rec.rata_rata)}
                            </span>
                            <span className="text-[10px] text-slate-500 mt-0.5">
                              Total: {rec.total_nilai}
                            </span>
                          </div>
                        </td>

                        {/* KEHADIRAN KBM */}
                        <td className="text-center tabular-nums">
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
                        <td className="text-center tabular-nums">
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

                        {/* STATUS TINJAUAN */}
                        <td className="text-center">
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

                        {/* AKSI RAPORT (MODE ICON-ONLY MENCEGAH FLICKERING & LAYOUT SHIFT) */}
                        <td className="text-center w-36 whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            
                            {/* 1. INPUT / EDIT NILAI */}
                            <IconButton
                              icon={<Edit3 className="w-4 h-4" />}
                              label="Input &amp; Edit Nilai Mapel"
                              variant="gray"
                              size="sm"
                              iconOnly={true}
                              onClick={() => setActiveNilaiModal(rec)}
                            />

                            {/* 2. TINJAU ANALISA AI */}
                            <IconButton
                              icon={<Sparkles className="w-4 h-4" />}
                              label="Tinjauan AI &amp; Wali Kelas"
                              variant="gradient-amber"
                              size="sm"
                              iconOnly={true}
                              onClick={() => setActiveReviewModal(rec)}
                            />

                            {/* 3. CETAK / LIHAT RAPORT PDF */}
                            <IconButton
                              icon={<Printer className="w-4 h-4" />}
                              label="Cetak Raport PDF"
                              variant="emerald"
                              size="sm"
                              iconOnly={true}
                              onClick={() => setActivePrintView(rec)}
                            />

                          </div>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

      </div>

      {/* ========================================== */}
      {/* MODAL INPUT & EDIT NILAI                   */}
      {/* ========================================== */}
      {activeNilaiModal && (
        <RaportNilaiModal
          raport={activeNilaiModal}
          isOpen={!!activeNilaiModal}
          onClose={() => setActiveNilaiModal(null)}
          onSaved={(updated) => {
            setRecords(prev => recomputeLocalRanks(prev.map(r => r.id === updated.id ? updated : r)));
            setActiveNilaiModal(null);
            loadData();
          }}
        />
      )}

      {/* ========================================== */}
      {/* MODAL TINJAUAN ANALISA AI & WALI KELAS     */}
      {/* ========================================== */}
      {activeReviewModal && (
        <RaportAiReviewModal
          raport={activeReviewModal}
          isOpen={!!activeReviewModal}
          onClose={() => setActiveReviewModal(null)}
          onSaved={(updated) => {
            setRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
            setActiveReviewModal(null);
          }}
        />
      )}

      {/* ========================================== */}
      {/* MODAL INPUT RAPORT MANUAL & OCR            */}
      {/* ========================================== */}
      {inputOcrModal.isOpen && (
        <RaportInputOcrModal
          isOpen={inputOcrModal.isOpen}
          initialMode={inputOcrModal.mode}
          initialTahunAjaran={tahunAjaran}
          initialSemester={semester}
          initialKelas={selectedKelas}
          onClose={() => setInputOcrModal(prev => ({ ...prev, isOpen: false }))}
          onOpenExcelImport={() => setIsExcelImportOpen(true)}
          onSaved={() => {
            getAvailableTahunAjaranOptions()
              .then(list => {
                if (list.length > 0) setAvailableYears(list);
              })
              .catch(() => {});
            loadData();
          }}
        />
      )}

      {/* ========================================== */}
      {/* MODAL IMPORT RAPORT MASSAL DARI EXCEL      */}
      {/* ========================================== */}
      {isExcelImportOpen && (
        <RaportExcelImportModal
          isOpen={isExcelImportOpen}
          onClose={() => setIsExcelImportOpen(false)}
          defaultTahunAjaran={tahunAjaran}
          defaultSemester={semester}
          onSwitchToInputMode={(mode) => setInputOcrModal({ isOpen: true, mode })}
          onImportCompleted={(summary, period) => {
            getAvailableTahunAjaranOptions()
              .then(list => {
                if (list.length > 0) setAvailableYears(list);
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
            loadData();
          }}
        />
      )}

      {/* ========================================== */}
      {/* MODAL BERSIHKAN & KEMBALIKAN NILAI KELAS   */}
      {/* ========================================== */}
      {cleanupModalState.isOpen && (
        <GradeCleanupRestoreModal
          isOpen={cleanupModalState.isOpen}
          initialTab={cleanupModalState.tab}
          onClose={() => setCleanupModalState(prev => ({ ...prev, isOpen: false }))}
          defaultTahunAjaran={tahunAjaran}
          defaultSemester={semester}
          defaultKelas={selectedKelas}
          onDataChanged={() => {
            loadData();
          }}
        />
      )}

    </div>
  );
}
