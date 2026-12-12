import React from 'react';
import {
  X, ArrowRight, AlertCircle, CheckCircle, Home,
  Edit2, Trash2, Calendar
} from 'lucide-react';
import { formatDateShort, getReturnStatusInfo } from '../../utils/perizinanDateHelpers';
import { IconButton } from '../common/IconButton';
import type { PerizinanLog } from '../../hooks/usePerizinanData';

interface HistoryModalProps {
  historyModal: { open: boolean; studentName: string | null };
  setHistoryModal: (val: { open: boolean; studentName: string | null }) => void;
  getStudentHistoryTimeline: (name: string) => PerizinanLog[];
  isPengurus: () => boolean;
  isAdmin: () => boolean;
  handleEditLog: (log: PerizinanLog, forceRealization?: boolean) => void;
  handleDeleteLog: (id: string) => void;
}

export const PerizinanHistoryModal: React.FC<HistoryModalProps> = ({
  historyModal,
  setHistoryModal,
  getStudentHistoryTimeline,
  isPengurus,
  isAdmin,
  handleEditLog,
  handleDeleteLog
}) => {
  if (!historyModal.open || !historyModal.studentName) return null;

  const historyLogs = getStudentHistoryTimeline(historyModal.studentName);

  return (
    <div className="ui-overlay !z-[120] !items-end md:!items-center !p-0 md:!p-4">
      <div className="bg-canvas w-full md:max-w-xl rounded-t-[2rem] md:rounded-[2rem] shadow-pop h-[88vh] flex flex-col overflow-hidden border border-slate-200/80 animate-in zoom-in-95 fade-in duration-200">
        
        {/* Header Modal */}
        <div className="p-4 sm:p-5 bg-white border-b border-slate-100 flex justify-between items-center shrink-0">
          <div>
            <p className="text-[10px] font-extrabold text-emerald-700 uppercase tracking-widest">
              Riwayat Izin Pulang
            </p>
            <h3 className="text-lg font-extrabold text-slate-900 font-display">
              {historyModal.studentName}
            </h3>
          </div>
          <IconButton
            onClick={() => setHistoryModal({ open: false, studentName: null })}
            icon={<X className="w-4 h-4" />}
            label="Tutup Riwayat"
            variant="gray"
            size="sm"
            title="Tutup Riwayat"
            aria-label="Tutup Riwayat"
          />
        </div>

        {/* Content List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {historyLogs.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <Calendar className="w-12 h-12 mx-auto text-slate-300 mb-2" />
              <p className="text-sm font-semibold">Belum ada riwayat izin pulang santri ini.</p>
            </div>
          ) : (
            historyLogs.map((log, idx) => {
              const statusInfo = getReturnStatusInfo(log.endDate, log.actualReturnDate);
              const isTanpaIzin = log.status === 'Tanpa Izin';

              return (
                <div
                  key={log.id || idx}
                  className={`bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border relative pl-4 transition-all ${
                    isTanpaIzin
                      ? 'border-red-200 bg-red-50/20'
                      : statusInfo.type === 'ongoing-late' || statusInfo.type === 'late-returned'
                      ? 'border-amber-200'
                      : 'border-slate-100 dark:border-slate-700'
                  }`}
                >
                  <div
                    className={`absolute left-0 top-4 bottom-4 w-1.5 rounded-r-lg ${
                      isTanpaIzin
                        ? 'bg-red-600'
                        : log.actualReturnDate
                        ? 'bg-emerald-600'
                        : 'bg-amber-500'
                    }`}
                  />

                  <div className="flex justify-between items-start mb-2">
                    <span
                      className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                        isTanpaIzin
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {log.status}
                    </span>

                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-400">
                        Dicatat: {formatDateShort(log.createdAt)} {log.createdBy ? `(${log.createdBy})` : ''}
                      </span>
                      {isPengurus() && (
                        <div className="flex gap-1 ml-1">
                          <IconButton
                            onClick={() => {
                              setHistoryModal({ open: false, studentName: null });
                              handleEditLog(log);
                            }}
                            icon={<Edit2 className="w-3.5 h-3.5" />}
                            label="Edit Catatan"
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
                              variant="rose"
                              size="sm"
                              title="Hapus Catatan"
                              aria-label="Hapus Catatan"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-between items-center mb-3 bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-slate-400">Tgl Pulang</p>
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                        {formatDateShort(log.startDate)}
                      </p>
                    </div>
                    <ArrowRight size={16} className="text-slate-300" />
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold text-slate-400">Rencana Balik</p>
                      <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                        {formatDateShort(log.endDate)}
                      </p>
                    </div>
                  </div>

                  <div className="mb-2">
                    {statusInfo.type === 'ongoing-ok' && (
                      <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle size={14} /> Belum Kembali (Masih Izin Aktif)
                      </span>
                    )}
                    {statusInfo.type === 'ongoing-late' && (
                      <span className="text-xs font-black text-red-600 flex items-center gap-1">
                        <AlertCircle size={14} /> Belum Kembali • Telat {statusInfo.days} Hari!
                      </span>
                    )}
                    {log.actualReturnDate && (
                      <div
                        className={`p-2 rounded-xl flex items-center gap-2 text-xs font-bold ${
                          statusInfo.type === 'late-returned'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {statusInfo.type === 'late-returned' ? (
                          <AlertCircle size={14} className="text-red-600" />
                        ) : (
                          <CheckCircle size={14} className="text-emerald-600" />
                        )}
                        <span>Realisasi Kembali: {formatDateShort(log.actualReturnDate)}</span>
                        {statusInfo.type === 'late-returned' ? (
                          <span className="text-red-600 font-black">(Telat {statusInfo.days} hari)</span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">(Tepat Waktu)</span>
                        )}
                      </div>
                    )}
                  </div>

                  {isPengurus() && !log.actualReturnDate && (
                    <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-700/50 flex justify-end">
                      <IconButton
                        onClick={() => {
                          setHistoryModal({ open: false, studentName: null });
                          handleEditLog(log, true);
                        }}
                        icon={<CheckCircle className="w-3.5 h-3.5 shrink-0" />}
                        label="Konfirmasi Sudah Kembali"
                        variant="amber"
                        size="sm"
                        className="text-[10.5px] sm:text-xs py-1 px-2 font-black"
                        title="Konfirmasi Sudah Kembali"
                        aria-label="Konfirmasi Sudah Kembali"
                      />
                    </div>
                  )}

                  {log.stayDuration !== null && (
                    <div className="text-[11px] text-slate-500 my-2 pt-2 border-t border-slate-50 flex items-center gap-1.5 font-medium">
                      <Home size={12} className="text-emerald-600 shrink-0" />
                      <span>
                        Lama menetap di pondok sebelum izin ini:{' '}
                        <strong className="text-slate-800 dark:text-slate-200 font-bold">
                          {log.stayDuration} Hari
                        </strong>
                      </span>
                    </div>
                  )}

                  {log.reason && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 italic bg-gray-50/70 p-2 rounded-lg mt-2">
                      Alasan: "{log.reason}"
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default PerizinanHistoryModal;
