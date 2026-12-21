import React, { useState, useMemo } from 'react';
import {
  Home, AlertCircle, CheckCircle, Clock, ArrowRight, Edit2,
  Trash2, History, CheckSquare, X, Calendar, UserCheck
} from 'lucide-react';
import { parseISO, isWithinInterval, format, isValid } from 'date-fns';
import { formatDateFull, formatDateShort, getReturnStatusInfo } from '../../utils/perizinanDateHelpers';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import type { PerizinanLog } from '../../hooks/usePerizinanData';

interface DashboardTabProps {
  logs: PerizinanLog[];
  startDate: string;
  setStartDate: (d: string) => void;
  isPengurus: () => boolean;
  isAdmin: () => boolean;
  handleEditLog: (log: PerizinanLog, forceRealization?: boolean) => void;
  handleDeleteLog: (id: string) => void;
  setHistoryModal: (val: { open: boolean; studentName: string | null }) => void;
  handleBulkUpdateRealization: (
    ids: string[],
    date: string,
    clearSelection: () => void
  ) => void;
}

export const PerizinanDashboardTab: React.FC<DashboardTabProps> = ({
  logs,
  startDate,
  setStartDate,
  isPengurus,
  isAdmin,
  handleEditLog,
  handleDeleteLog,
  setHistoryModal,
  handleBulkUpdateRealization
}) => {
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);
  const [bulkDashboardReturnDate, setBulkDashboardReturnDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  const homecomingList = useMemo(() => {
    const rawCheck = startDate ? parseISO(startDate) : new Date();
    const checkDate = isValid(rawCheck) ? rawCheck : new Date();
    return logs.filter(log => {
      if (!log.startDate) return false;
      const start = parseISO(log.startDate);
      if (!isValid(start)) return false;

      if (log.actualReturnDate) {
        const actual = parseISO(log.actualReturnDate);
        return isValid(actual) && checkDate >= start && checkDate < actual;
      }

      if (!log.endDate) return checkDate >= start;
      const end = parseISO(log.endDate);
      if (!isValid(end)) return checkDate >= start;

      return isWithinInterval(checkDate, { start, end }) || checkDate > end;
    });
  }, [logs, startDate]);

  const toggleSelectAll = () => {
    if (selectedLogIds.length === homecomingList.length) {
      setSelectedLogIds([]);
    } else {
      setSelectedLogIds(homecomingList.map(log => log.id));
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-300 relative">
      
      {/* Header Tanggal & Ringkasan */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <span className="ui-badge ui-badge-emerald uppercase tracking-wider">
            Monitoring Harian
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1.5">
            {formatDateFull(startDate)}
          </h2>
        </div>

        {/* Pemilih Tanggal & Tombol Pilih Semua */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-white border border-slate-200 px-3 min-h-[38px] rounded-xl shadow-xs focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition">
            <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
            <IndoDateInput
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Pilih tanggal monitoring"
              className="text-xs font-bold text-slate-800 bg-transparent outline-none cursor-pointer w-[92px]"
            />
          </div>

          {isPengurus() && homecomingList.length > 0 && (
            <IconButton
              onClick={toggleSelectAll}
              icon={<CheckSquare className="w-4 h-4" />}
              label={selectedLogIds.length === homecomingList.length ? 'Batal Pilih Semua' : 'Pilih Semua Santri'}
              variant="gray"
              size="md"
              title={selectedLogIds.length === homecomingList.length ? 'Batal Pilih Semua' : 'Pilih Semua Santri'}
              aria-label="Pilih Semua Santri"
            />
          )}
        </div>
      </div>

      {/* BANNER CARD STATISTIK */}
      <div className="bg-gradient-to-br from-emerald-800 to-emerald-700 rounded-2xl p-4 sm:p-5 text-white shadow-card flex items-center justify-between">
        <div>
          <p className="text-emerald-100 text-xs sm:text-sm font-semibold">
            Total Santri Berizin Pulang pada Tanggal Ini
          </p>
          <div className="text-2xl sm:text-3xl font-black leading-tight mt-0.5 tabular-nums">
            {homecomingList.length}{' '}
            <span className="text-sm font-semibold text-emerald-200">Santri</span>
          </div>
        </div>
        <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/20 shrink-0">
          <Home className="w-6 h-6 text-white" />
        </div>
      </div>

      {/* GRID DAFTAR SANTRI PULANG */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-0.5">
        {homecomingList.length === 0 ? (
          <div className="col-span-full ui-empty py-12 bg-white rounded-2xl border border-dashed border-slate-200">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center">
              <Home className="w-6 h-6 text-slate-400" />
            </div>
            <p className="font-semibold text-slate-700 text-sm">Tidak ada santri yang berizin pulang pada tanggal ini.</p>
            <p className="text-xs text-slate-500">Pilih tanggal lain di atas untuk melihat catatan.</p>
          </div>
        ) : (
          homecomingList.map(log => {
            const statusInfo = getReturnStatusInfo(log.endDate, log.actualReturnDate);
            const isSelected = selectedLogIds.includes(log.id);

            return (
              <div
                key={log.id}
                className={`ui-card p-3.5 transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-emerald-600 ring-4 ring-emerald-500/15 bg-emerald-50/30'
                    : 'hover:border-emerald-300 hover:shadow-pop'
                }`}
              >
                <div>
                  <div className="flex items-start gap-2.5 mb-2">
                    {isPengurus() && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedLogIds([...selectedLogIds, log.id]);
                          else setSelectedLogIds(selectedLogIds.filter(id => id !== log.id));
                        }}
                        className="mt-1 w-4 h-4 text-emerald-700 rounded cursor-pointer shrink-0 border-slate-300 accent-emerald-700"
                        title="Pilih untuk konfirmasi masal"
                        aria-label={`Pilih ${log.studentName}`}
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5 mb-0.5">
                        <h3 className="font-extrabold text-sm text-slate-900 truncate">
                          {log.studentName}
                        </h3>
                        <span
                          className={`ui-badge shrink-0 ${
                            log.status === 'Izin' ? 'ui-badge-sky' : 'ui-badge-rose'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      {log.reason && (
                        <p className="text-xs text-slate-500 italic truncate" title={log.reason}>
                          "{log.reason}"
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Rentang Tanggal */}
                  <div className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 mt-1.5 tabular-nums">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wide block">Tgl Pulang</span>
                      <span className="font-bold text-slate-800">{formatDateShort(log.startDate)}</span>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <div className="text-right">
                      <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wide block">Rencana Balik</span>
                      <span className="font-bold text-slate-800">{formatDateShort(log.endDate)}</span>
                    </div>
                  </div>
                </div>

                {/* Status Balik & Tombol Aksi Sejajar Rapi */}
                <div className="pt-2.5 mt-2.5 border-t border-slate-100">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="min-w-0">
                      {statusInfo.type === 'ongoing-ok' && (
                        <span className="ui-badge ui-badge-amber">
                          <Clock className="w-3 h-3" /> Belum Kembali
                        </span>
                      )}
                      {statusInfo.type === 'ongoing-late' && (
                        <span className="ui-badge ui-badge-rose">
                          <AlertCircle className="w-3 h-3" /> Telat {statusInfo.days} Hari
                        </span>
                      )}
                      {statusInfo.type === 'ontime' && (
                        <span className="ui-badge ui-badge-emerald">
                          <CheckCircle className="w-3 h-3" /> Tepat Waktu
                        </span>
                      )}
                      {statusInfo.type === 'late-returned' && (
                        <span className="ui-badge ui-badge-rose">
                          <CheckCircle className="w-3 h-3" /> Kembali (Telat {statusInfo.days} Hari)
                        </span>
                      )}
                    </div>

                    {/* Tombol Aksi Icon Only Sejajar & Kontras Semantik (Emerald: Konfirmasi Kembali, Slate: Riwayat, Amber: Edit, Rose: Hapus) */}
                    <div className="flex items-center gap-1.5 ml-auto shrink-0">
                      {isPengurus() && !log.actualReturnDate && (
                        <IconButton
                          onClick={() => handleEditLog(log, true)}
                          icon={<UserCheck className="w-3.5 h-3.5" />}
                          label="Konfirmasi Sudah Kembali"
                          iconOnly={true}
                          variant="emerald"
                          size="sm"
                          className="ring-2 ring-emerald-200/80"
                          title="Konfirmasi Sudah Kembali"
                          aria-label="Konfirmasi Sudah Kembali"
                        />
                      )}
                      <IconButton
                        onClick={() => setHistoryModal({ open: true, studentName: log.studentName })}
                        icon={<History className="w-3.5 h-3.5" />}
                        label="Lihat Riwayat Santri"
                        iconOnly={true}
                        variant="gray"
                        size="sm"
                        title="Lihat Riwayat Santri"
                        aria-label="Lihat Riwayat Santri"
                      />
                      {isPengurus() && (
                        <>
                          <IconButton
                            onClick={() => handleEditLog(log)}
                            icon={<Edit2 className="w-3.5 h-3.5" />}
                            label="Edit Catatan"
                            iconOnly={true}
                            variant="amber"
                            size="sm"
                            title="Edit Catatan"
                            aria-label="Edit Catatan"
                          />
                          {isAdmin() && (
                            <IconButton
                              onClick={() => handleDeleteLog(log.id)}
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                              label="Hapus Catatan"
                              iconOnly={true}
                              variant="rose"
                              size="sm"
                              title="Hapus Catatan"
                              aria-label="Hapus Catatan"
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* FLOATING ACTION BAR: KONFIRMASI KEMBALI MASAL (Aman di atas bottom nav mobile) */}
      {selectedLogIds.length > 0 && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 w-fit max-w-[95%] bg-slate-900 text-white p-2.5 sm:p-3 rounded-2xl shadow-pop flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 z-50 animate-in slide-in-from-bottom-5 border border-slate-700">
          <div className="flex items-center gap-2 pl-2">
            <span className="text-xs font-black bg-emerald-600 text-white px-2.5 py-1 rounded-lg">
              {selectedLogIds.length}
            </span>
            <span className="text-xs font-semibold text-slate-300 whitespace-nowrap">
              Santri Terpilih
            </span>
          </div>

          <div className="flex items-center gap-2 border-l border-slate-700 pl-3">
            <div className="flex flex-col">
              <label className="text-[10px] text-slate-400 font-bold uppercase mb-0.5">
                Tgl Realisasi Kembali
              </label>
              <IndoDateInput
                value={bulkDashboardReturnDate}
                onChange={(e) => setBulkDashboardReturnDate(e.target.value)}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-emerald-500 text-white cursor-pointer font-bold w-[112px]"
              />
            </div>

            <IconButton
              onClick={() =>
                handleBulkUpdateRealization(selectedLogIds, bulkDashboardReturnDate, () =>
                  setSelectedLogIds([])
                )
              }
              icon={<CheckCircle className="w-4 h-4" />}
              label="Simpan Masal Kembali"
              variant="emerald"
              size="md"
              title="Simpan Masal Kembali"
              aria-label="Simpan Masal Kembali"
            />

            <IconButton
              onClick={() => setSelectedLogIds([])}
              icon={<X className="w-4 h-4" />}
              label="Batal Pilihan"
              variant="ghost"
              size="sm"
              className="text-slate-400 hover:text-white"
              title="Batal Pilihan"
              aria-label="Batal Pilihan"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default PerizinanDashboardTab;
