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
  AlertCircle
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { ALL_SANTRIVA_CLASSES } from '../../utils/classMapping';
import type { RaportSemesterRecord, SemesterType } from '../../types/raport';
import {
  getRaportListByClass,
  generateRaportAiAnalysis,
  updateRaportRecord
} from '../../services/raportService';
import { formatSantriName } from '../../utils/nameFormat';
import { RaportNilaiModal } from './RaportNilaiModal';
import { RaportAiReviewModal } from './RaportAiReviewModal';
import { RaportPdfPrintView } from './RaportPdfPrintView';

export default function RaportSemesterDashboard() {
  const [tahunAjaran, setTahunAjaran] = useState('2026/2027');
  const [semester, setSemester] = useState<SemesterType>('Ganjil');
  const [selectedKelas, setSelectedKelas] = useState<string>('Kelas 7 PUTRA');
  const [searchQuery, setSearchQuery] = useState('');

  const [records, setRecords] = useState<RaportSemesterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchAiLoading, setBatchAiLoading] = useState(false);
  const [batchAiProgress, setBatchAiProgress] = useState<{ current: number; total: number } | null>(null);

  // Modal States
  const [activeNilaiModal, setActiveNilaiModal] = useState<RaportSemesterRecord | null>(null);
  const [activeReviewModal, setActiveReviewModal] = useState<RaportSemesterRecord | null>(null);
  const [activePrintView, setActivePrintView] = useState<RaportSemesterRecord | null>(null);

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
      return { total: 0, rataRataKelas: '0', tuntasReview: 0, kbmRata: '100%', tanpaPelanggaran: 0 };
    }
    const total = records.length;
    const sumRata = records.reduce((acc, curr) => acc + curr.rata_rata, 0);
    const rataRataKelas = (sumRata / total).toFixed(1);
    const tuntasReview = records.filter(r => r.ai_review?.status_tinjauan === 'Disetujui').length;
    const kbmSum = records.reduce((acc, curr) => acc + (curr.kbm_summary?.persentase || 100), 0);
    const kbmRata = `${Math.round(kbmSum / total)}%`;
    const tanpaPelanggaran = records.filter(r => (r.pondok_summary?.total_pelanggaran || 0) === 0).length;

    return { total, rataRataKelas, tuntasReview, kbmRata, tanpaPelanggaran };
  }, [records]);

  // Batch AI Generator untuk seluruh santri di kelas
  const handleBatchGenerateAi = async () => {
    if (records.length === 0) return;
    if (!confirm(`Hasilkan Analisa AI untuk seluruh ${records.length} santri di Kelas ${selectedKelas}?`)) return;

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
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto  font-sans">
      
      {/* ========================================== */}
      {/* HEADER UTAMA MODUL RAPORT SEMESTER         */}
      {/* ========================================== */}
      <div className="bg-gradient-to-br from-[#032219] via-[#043325] to-[#021812] text-white p-6 sm:p-8 rounded-[2rem] shadow-xl border border-emerald-900/60 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-600 p-0.5 shadow-lg shadow-amber-500/20 shrink-0 flex items-center justify-center">
              <div className="w-full h-full bg-emerald-950 rounded-[14px] flex items-center justify-center">
                <GraduationCap className="w-8 h-8 text-amber-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  Modul Raport Penilaian Digital
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-serif" dir="rtl">
                  كَشْفُ دَرَجَاتِ التَّقْيِيْمِ الفَصْلِيِّ
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white mt-1">
                Raport Penilaian Semester
              </h1>
              <p className="text-xs sm:text-sm text-emerald-200/80 mt-1 max-w-2xl leading-relaxed">
                Penilaian akademik kitab &amp; mata pelajaran bahasa Arab, rekap keaktifan KBM, kedisiplinan pondok (data takziran), serta evaluasi edukasi cerdas berbasis AI yang dapat ditinjau oleh wali kelas.
              </p>
            </div>
          </div>

          {/* QUICK TOOLBAR HEADER */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <IconButton
              icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              label="Muat Ulang Data"
              variant="gray"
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
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-xs border border-emerald-100 flex flex-wrap items-center justify-between gap-4">
        
        {/* PILIHAN KELAS (CHIPS) */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-emerald-700" /> Kelas:
          </span>
          {ALL_SANTRIVA_CLASSES.map(cls => (
            <button
              key={cls}
              onClick={() => setSelectedKelas(cls)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedKelas === cls
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cls}
            </button>
          ))}
        </div>

        {/* TAHUN AJARAN & SEMESTER */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Tahun:</label>
            <select
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              className="text-xs font-bold py-1.5 px-3 bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none"
            >
              <option value="2026/2027">2026/2027</option>
              <option value="2025/2026">2025/2026</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Semester:</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              className="text-xs font-bold py-1.5 px-3 bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none"
            >
              <option value="Ganjil">Ganjil (الفصل الأول)</option>
              <option value="Genap">Genap (الفصل الثاني)</option>
            </select>
          </div>

          {/* SEARCH BOX */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari santri..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-xs py-1.5 pl-8 pr-3 bg-white border border-slate-200 rounded-xl focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none w-36 sm:w-48"
            />
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* QUICK STATS CARDS KELAS AKTIF              */}
      {/* ========================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        
        <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Total Santri</span>
            <strong className="text-base sm:text-lg font-black text-slate-900">{stats.total} Santri</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Rata-rata Kelas</span>
            <strong className="text-base sm:text-lg font-black text-amber-700">{stats.rataRataKelas}</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Rata-rata KBM</span>
            <strong className="text-base sm:text-lg font-black text-teal-700">{stats.kbmRata}</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-semibold text-slate-500 block">Bebas Pelanggaran</span>
            <strong className="text-base sm:text-lg font-black text-purple-700">{stats.tanpaPelanggaran} Santri</strong>
          </div>
        </div>

      </div>

      {/* ========================================== */}
      {/* TABEL SANTRI & RAPORT SEMESTER             */}
      {/* ========================================== */}
      <div className="ui-card rounded-3xl overflow-hidden">
        
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <span>Daftar Nilai &amp; Raport Kelas {selectedKelas}</span>
              <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                {filteredRecords.length} Santri
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik icon pensil untuk mengedit nilai mata pelajaran atau icon robot/bintang untuk meninjau analisa AI.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-500 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
            <p className="text-xs font-semibold">Memuat rekapitulasi raport santri...</p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-16 text-center text-slate-500">
            <AlertCircle className="w-8 h-8 mx-auto text-amber-500 mb-2" />
            <p className="text-sm font-bold text-slate-700">Tidak ada santri aktif di Kelas {selectedKelas}</p>
            <p className="text-xs text-slate-400 mt-1">
              Pastikan santri telah terdaftar dan memiliki kelas aktif pada Buku Induk.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-emerald-50/50 border-b border-emerald-100 text-slate-700 font-bold">
                <tr>
                  <th className="py-3 px-3 text-center w-12">Rank</th>
                  <th className="py-3 px-4">Nama Santri &amp; NIS</th>
                  <th className="py-3 px-3 text-center">Rata-rata Nilai</th>
                  <th className="py-3 px-3 text-center">Kehadiran KBM</th>
                  <th className="py-3 px-3 text-center">Disiplin Pondok</th>
                  <th className="py-3 px-3 text-center">Status Tinjauan</th>
                  <th className="py-3 px-4 text-center w-36 whitespace-nowrap">Aksi Raport</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredRecords.map((rec) => {
                  const formattedName = formatSantriName(rec.nama_lengkap);
                  const isReviewed = rec.ai_review?.status_tinjauan === 'Disetujui';

                  return (
                    <tr key={rec.id} className="hover:bg-emerald-50/20 transition-colors">
                      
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

                      {/* PROFIL SANTRI */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col">
                          <strong className="text-emerald-950 font-bold text-sm">
                            {formattedName}
                          </strong>
                          <span className="text-[11px] text-slate-500 font-mono">
                            NIS: {rec.nis || '-'} {rec.asrama ? `• Asrama ${rec.asrama}` : ''}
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
                            Total: {rec.total_nilai}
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

                      {/* AKSI RAPORT (MODE ICON-ONLY MENCEGAH FLICKERING & LAYOUT SHIFT) */}
                      <td className="py-3 px-4 text-center w-36 whitespace-nowrap">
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
                            icon={<Sparkles className="w-4 h-4 text-amber-600" />}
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
            setRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
            setActiveNilaiModal(null);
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

    </div>
  );
}
