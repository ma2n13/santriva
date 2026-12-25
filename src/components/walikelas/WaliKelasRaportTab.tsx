import {
  GraduationCap,
  AlertCircle,
  CheckCircle2,
  Search,
  RefreshCw,
  Printer,
  Sparkles,
  Edit3,
  Languages,
  FileDown,
  X,
  History,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatRataRata } from '../../data/initialRaportData';
import { getSantriArabicName } from '../../services/academicSettingsService';
import type { RaportSemesterRecord } from '../../types/raport';

export interface WaliKelasRaportTabProps {
  selectedKelas: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  isViewingPastPeriod: boolean;
  loading: boolean;
  batchAiLoading: boolean;
  batchAiProgress: { current: number; total: number } | null;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  raportRecords: RaportSemesterRecord[];
  filteredRaportRecords: RaportSemesterRecord[];
  paginatedRaportRecords: RaportSemesterRecord[];
  selectedRaportIds: string[];
  onClearSelectedRaports: () => void;
  onToggleSelectRaport: (id: string) => void;
  onToggleSelectAllRaports: () => void;
  unverifiedArabicCount: number;
  editingRankId: string | null;
  editingRankVal: string;
  onEditingRankValChange: (val: string) => void;
  onStartEditRank: (rec: RaportSemesterRecord) => void;
  onSaveInlineRank: (rec: RaportSemesterRecord) => void;
  onCancelEditRank: () => void;
  onResetRankAuto: (rec: RaportSemesterRecord) => void;
  nextClassInfo: { kelasNaik: string; kelasTinggal: string; isTingkatAkhir: boolean };
  onQuickKenaikanChange: (rec: RaportSemesterRecord, status: 'naik' | 'tinggal' | 'lulus' | '') => void;
  onOpenInputModal: () => void;
  onOpenCleanupModal: (tab: 'clean' | 'restore') => void;
  onOpenArabicNameModal: () => void;
  onOpenBulkPdf: () => void;
  onRefresh: () => void;
  onBatchGenerateAi: () => void;
  onOpenBukuIndukSantri: (rec: RaportSemesterRecord) => void;
  onOpenNilaiModal: (rec: RaportSemesterRecord) => void;
  onOpenReviewModal: (rec: RaportSemesterRecord) => void;
  onOpenArchiveModal: (target: { id: string; nama: string; nis?: string | null; kelas?: string | null }) => void;
  onPrintSingle: (rec: RaportSemesterRecord) => void;
  safeRaportPage: number;
  totalRaportPages: number;
  pageSize: number;
  onChangePage: (updater: (prev: number) => number) => void;
}

export function WaliKelasRaportTab({
  selectedKelas,
  tahunAjaran,
  semester,
  isViewingPastPeriod,
  loading,
  batchAiLoading,
  batchAiProgress,
  searchQuery,
  onSearchQueryChange,
  raportRecords,
  filteredRaportRecords,
  paginatedRaportRecords,
  selectedRaportIds,
  onClearSelectedRaports,
  onToggleSelectRaport,
  onToggleSelectAllRaports,
  unverifiedArabicCount,
  editingRankId,
  editingRankVal,
  onEditingRankValChange,
  onStartEditRank,
  onSaveInlineRank,
  onCancelEditRank,
  onResetRankAuto,
  nextClassInfo,
  onQuickKenaikanChange,
  onOpenInputModal,
  onOpenCleanupModal,
  onOpenArabicNameModal,
  onOpenBulkPdf,
  onRefresh,
  onBatchGenerateAi,
  onOpenBukuIndukSantri,
  onOpenNilaiModal,
  onOpenReviewModal,
  onOpenArchiveModal,
  onPrintSingle,
  safeRaportPage,
  totalRaportPages,
  pageSize,
  onChangePage
}: WaliKelasRaportTabProps) {
  return (
    <div className="space-y-3.5">
      <div className="ui-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2 flex-wrap">
            <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-800 shrink-0" />
            <span>Daftar Nilai &amp; Raport ({selectedKelas})</span>
            <span className="ui-badge-emerald tabular-nums">
              {filteredRaportRecords.length} Santri
            </span>
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
            Nilai raport memuat mata pelajaran pesantren (Jam 1 s/d 4) sesuai jadwal kelas terdaftar.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-nowrap shrink-0 overflow-x-auto py-2 -my-2 pr-1.5">
          {/* Search santri */}
          <div className="relative flex-1 sm:flex-initial min-w-[140px] sm:w-44 xl:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama / NIS..."
              value={searchQuery}
              onChange={e => onSearchQueryChange(e.target.value)}
              className="ui-input !pl-8 !pr-7 !py-1.5 !text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Hapus pencarian"
                title="Hapus pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Action buttons (Pure Icon-Only per Rule 1) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              icon={<FilePlus2 className="w-4 h-4" />}
              label="Input/Import Raport (Manual, Scan OCR, atau Excel Massal)"
              variant="emerald"
              size="sm"
              onClick={onOpenInputModal}
            />

            <IconButton
              icon={<Trash2 className="w-4 h-4" />}
              label="Bersihkan (Hapus) Data Nilai Kelas Ini atau Kelas Lain (Backup Otomatis)"
              variant="rose"
              size="sm"
              onClick={() => onOpenCleanupModal('clean')}
            />

            <IconButton
              icon={<RotateCcw className="w-4 h-4" />}
              label="Kembalikan (Restore) Data Nilai Kelas yang Sudah Dihapus"
              variant="gray"
              size="sm"
              onClick={() => onOpenCleanupModal('restore')}
            />

            <IconButton
              icon={<Languages className="w-4 h-4" />}
              label="Periksa & Verifikasi Rekomendasi Nama Arab Santri (AI)"
              variant={unverifiedArabicCount > 0 ? 'amber' : 'sky'}
              badge={unverifiedArabicCount > 0 ? unverifiedArabicCount : null}
              size="sm"
              onClick={onOpenArabicNameModal}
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
              size="sm"
              onClick={onOpenBulkPdf}
              disabled={loading || filteredRaportRecords.length === 0}
            />

            <IconButton
              icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              label="Muat Ulang Data Raport"
              variant="gray"
              size="sm"
              onClick={onRefresh}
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
              onClick={onBatchGenerateAi}
              disabled={loading || batchAiLoading || raportRecords.length === 0}
            />
          </div>
        </div>
      </div>

      {/* Selection Counter Bar */}
      {selectedRaportIds.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-emerald-950 tabular-nums">
            {selectedRaportIds.length} dari {filteredRaportRecords.length} raport dipilih untuk eksport PDF massal
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Batalkan Pilihan Raport"
              variant="gray"
              size="sm"
              onClick={onClearSelectedRaports}
            />
            <IconButton
              icon={<FileDown className="w-4 h-4" />}
              label={`Eksport ${selectedRaportIds.length} Raport Terpilih ke PDF`}
              variant="emerald"
              size="sm"
              onClick={onOpenBulkPdf}
            />
          </div>
        </div>
      )}

      {/* BANNER MODE ARSIP SEMESTER LAMPAU */}
      {isViewingPastPeriod && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <History className="w-4 h-4 sm:w-5 sm:h-5 text-sky-700 shrink-0 mt-0.5" />
            <div className="text-xs text-sky-950 leading-relaxed min-w-0">
              <strong className="block">
                Mode Arsip Semester Lampau — TA {tahunAjaran} ({semester}) • {selectedKelas}
              </strong>
              <span className="text-[11px] sm:text-xs text-sky-900/90">
                Menampilkan raport yang tersimpan pada periode lampau tersebut. Klik ikon Input/Import Raport untuk menambahkan arsip raport santri secara manual, Scan OCR, atau Excel.
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              icon={<FilePlus2 className="w-4 h-4" />}
              label="Input/Import Raport Semester Lampau (Manual, Scan OCR, atau Excel)"
              variant="emerald"
              size="sm"
              onClick={onOpenInputModal}
            />
          </div>
        </div>
      )}

      {/* BANNER REKOMENDASI NAMA ARAB SANTRI UNTUK WALI KELAS */}
      {!loading && raportRecords.length > 0 && unverifiedArabicCount > 0 && (
        <div className="bg-amber-50 border border-amber-300/90 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <Languages className="w-4 h-4 sm:w-5 sm:h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 leading-relaxed min-w-0">
              <strong className="block tabular-nums">
                Rekomendasi Nama Arab Santri ({unverifiedArabicCount} Santri Belum Diperiksa)
              </strong>
              <span className="text-[11px] sm:text-xs text-amber-900/90">
                Mohon periksa &amp; verifikasi ejaan nama Arab sebelum dicetak pada Raport Semester.
              </span>
            </div>
          </div>
          <IconButton
            icon={<Languages className="w-4 h-4" />}
            label="Buka Daftar Verifikasi Nama Arab Santri"
            variant="amber"
            size="sm"
            onClick={onOpenArabicNameModal}
          />
        </div>
      )}

      {/* Tabel Desktop & Card List Mobile Raport */}
      <div className="ui-card overflow-hidden">
        {loading ? (
          <div className="py-14 text-center text-slate-500 flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
            <p className="text-xs font-semibold">Memuat rekapitulasi raport santri...</p>
          </div>
        ) : filteredRaportRecords.length === 0 ? (
          <div className="ui-empty">
            <AlertCircle className="w-8 h-8 text-amber-500" />
            <p className="text-sm font-bold text-slate-700">
              {isViewingPastPeriod
                ? `Belum ada arsip raport tersimpan untuk ${selectedKelas} — TA ${tahunAjaran} (${semester})`
                : `Tidak ada santri aktif di ${selectedKelas}`}
            </p>
            <p className="text-xs text-slate-500 max-w-md">
              {isViewingPastPeriod
                ? 'Masukkan raport semester lampau secara manual, pindai Scan OCR foto buku raport, atau import massal dari Excel.'
                : 'Pastikan santri telah terdaftar dan memiliki kelas aktif pada Buku Induk, atau gunakan tombol Input/Import Raport.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <IconButton
                icon={<FilePlus2 className="w-4 h-4" />}
                label="Input/Import Raport (Manual, Scan OCR, atau Excel)"
                variant="emerald"
                size="md"
                onClick={onOpenInputModal}
              />
            </div>
          </div>
        ) : (
          <>
            {/* MOBILE CARD LIST (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filteredRaportRecords.length > 0 && selectedRaportIds.length === filteredRaportRecords.length}
                    onChange={onToggleSelectAllRaports}
                    className="w-4 h-4 accent-emerald-700 cursor-pointer"
                  />
                  <span className="tabular-nums">Pilih Semua ({filteredRaportRecords.length})</span>
                </label>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Hal {safeRaportPage}/{totalRaportPages}
                </span>
              </div>

              {paginatedRaportRecords.map(rec => {
                const formattedName = formatSantriName(rec.nama_lengkap);
                const isReviewed = rec.ai_review?.status_tinjauan === 'Disetujui';
                const isSelected = selectedRaportIds.includes(rec.id);
                const arabicName = rec.nama_arab || getSantriArabicName(rec.santri_id, formattedName).nama_arab;

                return (
                  <div
                    key={rec.id}
                    className={`p-3.5 space-y-2.5 transition-colors ${isSelected ? 'bg-emerald-50/60' : 'bg-white'}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectRaport(rec.id)}
                        aria-label={`Pilih raport ${formattedName}`}
                        className="w-4 h-4 mt-1 accent-emerald-700 cursor-pointer shrink-0"
                      />
                      {editingRankId === rec.id ? (
                        <input
                          type="number"
                          min={1}
                          max={999}
                          autoFocus
                          value={editingRankVal}
                          onChange={e => onEditingRankValChange(e.target.value)}
                          onBlur={() => onSaveInlineRank(rec)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') onSaveInlineRank(rec);
                            if (e.key === 'Escape') onCancelEditRank();
                          }}
                          aria-label={`Edit peringkat ${formattedName}`}
                          className="w-12 h-7 text-center font-black text-xs rounded-xl border-2 border-amber-500 bg-white text-amber-950 outline-none shrink-0 tabular-nums"
                        />
                      ) : (
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onStartEditRank(rec)}
                            title={
                              rec.manual_peringkat
                                ? `Peringkat Manual #${rec.peringkat} — Klik untuk mengubah`
                                : `Peringkat Otomatis #${rec.peringkat} — Klik untuk edit manual`
                            }
                            aria-label={`Edit peringkat ${formattedName}`}
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-xl font-black text-xs cursor-pointer transition-transform hover:scale-105 tabular-nums relative ${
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
                              onClick={() => onResetRankAuto(rec)}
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
                          <button
                            type="button"
                            onClick={() => onOpenBukuIndukSantri(rec)}
                            title="Klik untuk melihat Detail Data Santri (Buku Induk)"
                            className="text-left text-emerald-950 hover:text-emerald-700 hover:underline font-bold text-sm leading-tight cursor-pointer"
                          >
                            {formattedName}
                          </button>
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
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="font-serif text-xs font-bold text-emerald-800" dir="rtl">
                            {arabicName}
                          </span>
                          {!rec.nama_arab_verified && (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                              Cek Arab
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums block">
                          NIS: {rec.nis || '-'} {rec.asrama ? `• ${rec.asrama}` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Ringkasan 3-Kolom */}
                    <div className="grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-100 text-center tabular-nums">
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Rata-rata</span>
                        <strong className="text-xs font-black text-emerald-900">{formatRataRata(rec.rata_rata)}</strong>
                        <span className="text-[9.5px] text-slate-500 block">{rec.nilai_items.length} mapel</span>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Hadir KBM</span>
                        <strong className="text-xs font-black text-slate-800">{rec.kbm_summary?.persentase || 100}%</strong>
                        <span className="text-[9.5px] text-emerald-700 font-semibold block truncate">
                          {rec.kbm_summary?.status_evaluasi || 'Baik'}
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

                    {semester === 'Genap' && (
                      <select
                        value={rec.keputusan_kenaikan?.status || ''}
                        onChange={(e) => onQuickKenaikanChange(rec, e.target.value as any)}
                        aria-label={`Keputusan kenaikan kelas untuk ${formattedName}`}
                        className={`text-xs font-bold px-2.5 py-1.5 rounded-xl border outline-none cursor-pointer w-full ${
                          rec.keputusan_kenaikan?.status === 'naik' || rec.keputusan_kenaikan?.status === 'lulus'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : rec.keputusan_kenaikan?.status === 'tinggal'
                            ? 'bg-rose-50 border-rose-300 text-rose-900'
                            : 'bg-slate-50 border-slate-300 text-slate-600'
                        }`}
                      >
                        <option value="">-- Keputusan Kenaikan Kelas --</option>
                        <option value="naik">Naik ke {nextClassInfo.kelasNaik}</option>
                        <option value="tinggal">Tinggal di {nextClassInfo.kelasTinggal}</option>
                        {nextClassInfo.isTingkatAkhir && (
                          <option value="lulus">Lulus ({nextClassInfo.kelasNaik})</option>
                        )}
                      </select>
                    )}

                    <div className="flex items-center justify-end gap-1.5 pt-1">
                      <IconButton
                        icon={<Edit3 className="w-4 h-4" />}
                        label="Edit Nilai Mapel &amp; Analisa Edukatif / Saran Pembinaan"
                        variant="gray"
                        size="sm"
                        onClick={() => onOpenNilaiModal(rec)}
                      />
                      <IconButton
                        icon={<Sparkles className="w-4 h-4" />}
                        label="Edit Analisa Edukatif, Saran Pembinaan &amp; Tinjauan Wali Kelas"
                        variant="gradient-amber"
                        size="sm"
                        onClick={() => onOpenReviewModal(rec)}
                      />
                      <IconButton
                        icon={<History className="w-4 h-4" />}
                        label={`Arsip Riwayat Raport ${formattedName} (Lintas Semester)`}
                        variant="sky"
                        size="sm"
                        onClick={() =>
                          onOpenArchiveModal({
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
                        onClick={() => onPrintSingle(rec)}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP TABLE (>= md) */}
            <div className="hidden md:block ui-table-wrap !border-0 !rounded-none !shadow-none">
              <table className="ui-table min-w-[760px]">
                <thead>
                  <tr>
                    <th className="text-center w-10">
                      <input
                        type="checkbox"
                        checked={filteredRaportRecords.length > 0 && selectedRaportIds.length === filteredRaportRecords.length}
                        onChange={onToggleSelectAllRaports}
                        title="Pilih semua raport untuk eksport PDF massal"
                        aria-label="Pilih semua raport untuk eksport PDF massal"
                        className="w-4 h-4 accent-emerald-700 cursor-pointer"
                      />
                    </th>
                    <th className="text-center w-12">Rank</th>
                    <th>Nama Santri (Latin &amp; Arab)</th>
                    <th className="text-center">Rata-rata</th>
                    <th className="text-center">Hadir KBM</th>
                    <th className="text-center">Disiplin Pondok</th>
                    {semester === 'Genap' && (
                      <th className="text-center min-w-[175px]">Kenaikan Kelas</th>
                    )}
                    <th className="text-center">Status</th>
                    <th className="text-center w-44 whitespace-nowrap">Aksi Raport</th>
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
                        <td className="text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => onToggleSelectRaport(rec.id)}
                            title={`Pilih raport ${formattedName}`}
                            aria-label={`Pilih raport ${formattedName}`}
                            className="w-4 h-4 accent-emerald-700 cursor-pointer"
                          />
                        </td>
                        {/* RANK (Klik untuk Edit Manual) */}
                        <td className="text-center tabular-nums">
                          {editingRankId === rec.id ? (
                            <input
                              type="number"
                              min={1}
                              max={999}
                              autoFocus
                              value={editingRankVal}
                              onChange={e => onEditingRankValChange(e.target.value)}
                              onBlur={() => onSaveInlineRank(rec)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') onSaveInlineRank(rec);
                                if (e.key === 'Escape') onCancelEditRank();
                              }}
                              aria-label={`Edit peringkat ${formattedName}`}
                              className="w-12 h-7 text-center font-black text-xs rounded-xl border-2 border-amber-500 bg-white text-amber-950 outline-none tabular-nums"
                            />
                          ) : (
                            <div className="inline-flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => onStartEditRank(rec)}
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
                                  onClick={() => onResetRankAuto(rec)}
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
                            <button
                              type="button"
                              onClick={() => onOpenBukuIndukSantri(rec)}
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
                            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                              NIS: {rec.nis || '-'} {rec.asrama ? `• ${rec.asrama}` : ''}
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
                              Total: {rec.total_nilai} ({rec.nilai_items.length} Mapel)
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

                        {/* DISIPLIN PONDOK */}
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

                        {/* KENAIKAN KELAS (KHUSUS SEMESTER GENAP) */}
                        {semester === 'Genap' && (
                          <td className="text-center">
                            <select
                              value={rec.keputusan_kenaikan?.status || ''}
                              onChange={(e) => onQuickKenaikanChange(rec, e.target.value as any)}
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

                        {/* AKSI RAPORT */}
                        <td className="text-center w-44 whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <IconButton
                              icon={<Edit3 className="w-4 h-4" />}
                              label="Edit Nilai Mapel &amp; Analisa Edukatif / Saran Pembinaan"
                              variant="gray"
                              size="sm"
                              onClick={() => onOpenNilaiModal(rec)}
                            />
                            <IconButton
                              icon={<Sparkles className="w-4 h-4" />}
                              label="Edit Analisa Edukatif, Saran Pembinaan &amp; Tinjauan Wali Kelas"
                              variant="gradient-amber"
                              size="sm"
                              onClick={() => onOpenReviewModal(rec)}
                            />
                            <IconButton
                              icon={<History className="w-4 h-4" />}
                              label={`Arsip Riwayat Raport ${formattedName} (Lintas Semester)`}
                              variant="sky"
                              size="sm"
                              onClick={() =>
                                onOpenArchiveModal({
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
                              onClick={() => onPrintSingle(rec)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* PAGINATION TABEL RAPORT */}
            {totalRaportPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs tabular-nums">
                <span className="text-slate-600 font-medium">
                  Menampilkan {(safeRaportPage - 1) * pageSize + 1}–{Math.min(safeRaportPage * pageSize, filteredRaportRecords.length)} dari <strong>{filteredRaportRecords.length}</strong> raport
                </span>
                <div className="flex items-center gap-1.5">
                  <IconButton
                    icon={<ChevronLeft className="w-4 h-4" />}
                    label="Halaman Sebelumnya"
                    variant="gray"
                    size="sm"
                    disabled={safeRaportPage <= 1}
                    onClick={() => onChangePage(p => Math.max(1, p - 1))}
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
                    onClick={() => onChangePage(p => Math.min(totalRaportPages, p + 1))}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
