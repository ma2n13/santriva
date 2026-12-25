import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  History,
  X,
  Printer,
  TrendingUp,
  TrendingDown,
  Minus,
  Award,
  BookOpen,
  Calendar,
  FileDown,
  AlertCircle,
  FilePlus2,
  Edit3,
  Trash2
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { fetchSantriRaportHistory, deleteRaportRecord } from '../../services/raportService';
import { formatSantriName } from '../../utils/nameFormat';
import { roundRataRata, formatRataRata } from '../../data/initialRaportData';
import type { RaportSemesterRecord } from '../../types/raport';
import { RaportPdfPrintView } from './RaportPdfPrintView';
import { RaportInputOcrModal } from './RaportInputOcrModal';

interface Props {
  santriId: string;
  santriName: string;
  santriNis?: string | null;
  santriKelas?: string | null;
  isOpen: boolean;
  onClose: () => void;
  /** Opsional: jika parent ingin langsung membuka RaportPdfPrintView di level parent */
  onPrintRaports?: (raports: RaportSemesterRecord[]) => void;
}

/**
 * Modal Arsip Riwayat Raport Santri Lintas Semester & Tahun Ajaran.
 * Dirancang agar tetap rapi, cepat, dan mudah ditelusuri meski seorang santri
 * sudah mengumpulkan banyak raport dari Kelas 7 s/d Kelas 12 (hingga 12+ semester).
 */
export function SantriRaportArchiveModal({
  santriId,
  santriName,
  santriNis,
  santriKelas,
  isOpen,
  onClose,
  onPrintRaports
}: Props) {
  const [history, setHistory] = useState<RaportSemesterRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterYear, setFilterYear] = useState<string>('ALL');
  const [filterSemester, setFilterSemester] = useState<string>('ALL');
  const [internalPrintList, setInternalPrintList] = useState<RaportSemesterRecord[] | null>(null);
  const [inputModalState, setInputModalState] = useState<{
    isOpen: boolean;
    mode: 'manual' | 'ocr';
    record: RaportSemesterRecord | null;
  }>({ isOpen: false, mode: 'manual', record: null });

  const loadHistory = useCallback(() => {
    if (!santriId) return;
    setLoading(true);
    fetchSantriRaportHistory(santriId)
      .then(list => setHistory(list))
      .finally(() => setLoading(false));
  }, [santriId]);

  useEffect(() => {
    if (!isOpen || !santriId) return;
    loadHistory();
  }, [isOpen, santriId, loadHistory]);

  const handleDeleteArchive = async (rec: RaportSemesterRecord) => {
    if (!confirm(`Hapus arsip raport ${rec.semester} TA ${rec.tahun_ajaran} (${rec.kelas}) milik ${formatSantriName(santriName)}?`)) {
      return;
    }
    await deleteRaportRecord(rec.id, rec.tahun_ajaran, rec.semester);
    setHistory(prev => prev.filter(item => item.id !== rec.id));
    showToast(`Arsip raport ${rec.semester} TA ${rec.tahun_ajaran} berhasil dihapus.`, 'success');
  };

  const availableYears = useMemo(() => {
    return Array.from(new Set(history.map(r => r.tahun_ajaran).filter(Boolean))).sort((a, b) =>
      b.localeCompare(a)
    );
  }, [history]);

  const filteredHistory = useMemo(() => {
    return history.filter(rec => {
      if (filterYear !== 'ALL' && rec.tahun_ajaran !== filterYear) return false;
      if (filterSemester !== 'ALL' && rec.semester !== filterSemester) return false;
      return true;
    });
  }, [history, filterYear, filterSemester]);

  const stats = useMemo(() => {
    if (history.length === 0) {
      return { total: 0, avgAll: 0, bestRank: null as number | null, delta: 0 };
    }
    const avgAll = roundRataRata(
      history.reduce((acc, r) => acc + (Number(r.rata_rata) || 0), 0) / history.length
    );
    const ranks = history.map(r => r.peringkat).filter(n => typeof n === 'number' && n > 0);
    const bestRank = ranks.length > 0 ? Math.min(...ranks) : null;
    // history sudah terurut terbaru ke terlama: bandingkan terbaru vs sebelumnya
    const delta =
      history.length >= 2
        ? roundRataRata((Number(history[0].rata_rata) || 0) - (Number(history[1].rata_rata) || 0))
        : 0;
    return { total: history.length, avgAll, bestRank, delta };
  }, [history]);

  if (!isOpen) return null;

  // Mode cetak internal (ketika modal dibuka dari Buku Induk Santri)
  if (internalPrintList && internalPrintList.length > 0) {
    return (
      <div className="fixed inset-0 z-[70] bg-slate-100 overflow-y-auto">
        <RaportPdfPrintView
          raports={internalPrintList}
          onBack={() => setInternalPrintList(null)}
        />
      </div>
    );
  }

  const handlePrint = (records: RaportSemesterRecord[]) => {
    if (records.length === 0) return;
    if (onPrintRaports) {
      onClose();
      onPrintRaports(records);
    } else {
      setInternalPrintList(records);
    }
  };

  return (
    <div
      className="ui-overlay !z-[60]"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="ui-modal max-w-3xl border-emerald-100"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Kompak Sticky */}
        <div className="sticky top-0 z-20 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center shrink-0">
              <History className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black tracking-tight font-display truncate">
                Arsip Riwayat Raport Santri
              </h3>
              <p className="text-[11px] text-emerald-200 truncate tabular-nums">
                {formatSantriName(santriName)}
                {santriNis ? ` • NIS ${santriNis}` : ''}
                {santriKelas ? ` • ${santriKelas}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              icon={<FilePlus2 className="w-4 h-4" />}
              label="Input/Import Raport (Manual / Scan OCR)"
              variant="emerald"
              size="sm"
              onClick={() => setInputModalState({ isOpen: true, mode: 'manual', record: null })}
            />
            {filteredHistory.length > 1 && (
              <IconButton
                icon={<FileDown className="w-4 h-4" />}
                label={`Eksport Semua ${filteredHistory.length} Raport ke 1 File PDF`}
                variant="amber"
                size="sm"
                onClick={() => handlePrint(filteredHistory)}
              />
            )}
            <IconButton
              icon={<X className="w-4 h-4 text-white" />}
              label="Tutup Arsip Raport"
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/20"
              onClick={onClose}
            />
          </div>
        </div>

        {/* Ringkasan Tren Akademik & Filter Periode */}
        <div className="px-4 sm:px-5 py-3 bg-emerald-50/50 border-b border-emerald-100 space-y-2.5 shrink-0 tabular-nums">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-white rounded-xl border border-emerald-100 px-3 py-2">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Total Arsip</span>
              <strong className="text-base font-black text-emerald-950">{stats.total} Raport</strong>
            </div>
            <div className="bg-white rounded-xl border border-emerald-100 px-3 py-2">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Rerata Kumulatif</span>
              <strong className="text-base font-black text-emerald-800">{stats.avgAll > 0 ? formatRataRata(stats.avgAll) : '-'}</strong>
            </div>
            <div className="bg-white rounded-xl border border-emerald-100 px-3 py-2">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Peringkat Terbaik</span>
              <strong className="text-base font-black text-amber-700">
                {stats.bestRank ? `#${stats.bestRank}` : '-'}
              </strong>
            </div>
            <div className="bg-white rounded-xl border border-emerald-100 px-3 py-2">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Tren Terakhir</span>
              <div className="flex items-center gap-1 mt-0.5">
                {stats.delta > 0 ? (
                  <>
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    <strong className="text-sm font-black text-emerald-700">+{formatRataRata(stats.delta)}</strong>
                  </>
                ) : stats.delta < 0 ? (
                  <>
                    <TrendingDown className="w-4 h-4 text-rose-600" />
                    <strong className="text-sm font-black text-rose-700">{formatRataRata(stats.delta)}</strong>
                  </>
                ) : (
                  <>
                    <Minus className="w-4 h-4 text-slate-400" />
                    <strong className="text-sm font-bold text-slate-600">Stabil</strong>
                  </>
                )}
              </div>
            </div>
          </div>

          {history.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterYear}
                onChange={e => setFilterYear(e.target.value)}
                aria-label="Filter Tahun Ajaran Arsip Raport"
                className="ui-input !w-auto !py-1.5 !px-2.5 !text-xs font-bold cursor-pointer"
              >
                <option value="ALL">Semua Tahun Ajaran ({availableYears.length})</option>
                {availableYears.map(y => (
                  <option key={y} value={y}>TA {y}</option>
                ))}
              </select>
              <select
                value={filterSemester}
                onChange={e => setFilterSemester(e.target.value)}
                aria-label="Filter Semester Arsip Raport"
                className="ui-input !w-auto !py-1.5 !px-2.5 !text-xs font-bold cursor-pointer"
              >
                <option value="ALL">Semua Semester</option>
                <option value="Ganjil">Semester Ganjil</option>
                <option value="Genap">Semester Genap</option>
              </select>
              <span className="text-[11px] text-slate-500 ml-auto">
                Menampilkan {filteredHistory.length} dari {history.length} raport tersimpan
              </span>
            </div>
          )}
        </div>

        {/* Daftar Timeline Arsip Raport */}
        <div className="ui-modal-body space-y-2.5 bg-slate-50/50 tabular-nums">
          {loading ? (
            <div className="py-12 text-center text-slate-500 flex flex-col items-center gap-2.5">
              <div className="w-7 h-7 border-3 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
              <p className="text-xs font-semibold">Mengambil arsip raport lintas tahun dari server...</p>
            </div>
          ) : filteredHistory.length === 0 ? (
            <div className="ui-empty">
              <AlertCircle className="w-9 h-9 text-amber-500" />
              <p className="text-sm font-bold text-slate-700">Belum ada arsip raport yang cocok</p>
              <p className="text-xs text-slate-500 max-w-sm">
                Tambahkan raport semester lampau atau berjalan untuk santri ini secara manual atau langsung melalui Scan OCR foto buku raport.
              </p>
              <div className="flex items-center justify-center gap-2 pt-2">
                <IconButton
                  icon={<FilePlus2 className="w-4 h-4" />}
                  label="Input/Import Raport (Manual / Scan OCR)"
                  variant="emerald"
                  size="md"
                  onClick={() => setInputModalState({ isOpen: true, mode: 'manual', record: null })}
                />
              </div>
            </div>
          ) : (
            filteredHistory.map((rec, idx) => (
              <div
                key={rec.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 p-3.5 shadow-2xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-col items-center justify-center shrink-0">
                    <span className="text-[9px] font-bold uppercase leading-none">
                      {rec.semester === 'Genap' ? 'Gnp' : 'Gnj'}
                    </span>
                    <strong className="text-xs font-black leading-tight mt-0.5">
                      {(rec.tahun_ajaran || '').slice(2, 4)}/{(rec.tahun_ajaran || '').slice(7, 9)}
                    </strong>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-black text-emerald-950">
                        TA {rec.tahun_ajaran} • Semester {rec.semester}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {rec.kelas}
                      </span>
                      {idx === 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[9.5px] font-extrabold">
                          Terbaru
                        </span>
                      )}
                      {rec.input_source === 'ocr' && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-extrabold">
                          OCR AI
                        </span>
                      )}
                      {rec.input_source === 'manual' && (
                        <span className="px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-200 text-[9.5px] font-extrabold">
                          Manual
                        </span>
                      )}
                      {rec.semester === 'Genap' && rec.keputusan_kenaikan?.status && (
                        <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold ${
                          rec.keputusan_kenaikan.status === 'tinggal'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}>
                          {rec.keputusan_kenaikan.status === 'naik'
                            ? `Naik ke ${rec.keputusan_kenaikan.kelas_tujuan}`
                            : rec.keputusan_kenaikan.status === 'lulus'
                            ? 'Lulus'
                            : `Tinggal di ${rec.keputusan_kenaikan.kelas_tujuan || rec.kelas}`}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 flex-wrap text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="w-3 h-3 text-emerald-700" />
                        Rata-rata: <strong className="text-emerald-900">{formatRataRata(rec.rata_rata)}</strong> ({rec.nilai_items?.length || 0} mapel)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Award className="w-3 h-3 text-amber-600" />
                        Peringkat: <strong className="text-slate-800">#{rec.peringkat}</strong> / {rec.total_santri_kelas || '-'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-sky-600" />
                        Hadir: <strong className="text-slate-800">{rec.kbm_summary?.persentase ?? 100}%</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <IconButton
                    icon={<Edit3 className="w-4 h-4" />}
                    label={`Edit Raport ${rec.semester} ${rec.tahun_ajaran} (Manual / OCR)`}
                    variant="gray"
                    size="sm"
                    onClick={() => setInputModalState({ isOpen: true, mode: 'manual', record: rec })}
                  />
                  <IconButton
                    icon={<Printer className="w-4 h-4" />}
                    label={`Pratinjau & Cetak PDF Raport ${rec.semester} ${rec.tahun_ajaran}`}
                    variant="emerald"
                    size="sm"
                    onClick={() => handlePrint([rec])}
                  />
                  <IconButton
                    icon={<Trash2 className="w-4 h-4" />}
                    label={`Hapus Arsip Raport ${rec.semester} ${rec.tahun_ajaran}`}
                    variant="rose"
                    size="sm"
                    onClick={() => handleDeleteArchive(rec)}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="ui-modal-footer !justify-between">
          <span className="text-[11px] text-slate-500 tabular-nums">
            {filteredHistory.length} raport siap dicetak
          </span>
          <div className="flex items-center gap-2">
            {filteredHistory.length > 1 && (
              <IconButton
                icon={<FileDown className="w-4 h-4" />}
                label={`Eksport Semua ${filteredHistory.length} Raport ke 1 File PDF`}
                variant="amber"
                size="md"
                onClick={() => handlePrint(filteredHistory)}
              />
            )}
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Tutup Arsip Raport"
              variant="gray"
              size="md"
              onClick={onClose}
            />
          </div>
        </div>
      </div>

      {/* MODAL INPUT / EDIT RAPORT LAMPAU & BERJALAN (MANUAL & OCR) */}
      {inputModalState.isOpen && (
        <RaportInputOcrModal
          isOpen={inputModalState.isOpen}
          initialMode={inputModalState.mode}
          initialRecord={inputModalState.record}
          lockedSantri={{
            id: santriId,
            nama_lengkap: santriName,
            nis: santriNis,
            kelas: santriKelas
          }}
          initialKelas={santriKelas || 'Kelas 7 PUTRA'}
          onClose={() => setInputModalState(prev => ({ ...prev, isOpen: false }))}
          onSaved={() => {
            loadHistory();
          }}
        />
      )}
    </div>
  );
}
