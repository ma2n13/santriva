import React from 'react';
import {
  X, ArrowRight, AlertCircle, CheckCircle, Home,
  Edit2, Trash2, Calendar, Clock
} from 'lucide-react';
import { formatDateShort, getReturnStatusInfo } from '../../utils/perizinanDateHelpers';
import { IconButton } from '../common/IconButton';
import type { PerizinanLog } from '../../hooks/usePerizinanData';
import { useModalA11y } from '../../hooks/useModalA11y';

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
  const { dialogProps } = useModalA11y(
    Boolean(historyModal.open && historyModal.studentName),
    () => setHistoryModal({ open: false, studentName: null })
  );

  if (!historyModal.open || !historyModal.studentName) return null;

  const historyLogs = getStudentHistoryTimeline(historyModal.studentName);

  return (
    <div
      {...dialogProps}
      aria-label={`Riwayat Izin Pulang ${historyModal.studentName}`}
      className="ui-overlay !z-[70] !items-end md:!items-center !p-0 md:!p-4"
      onClick={() => setHistoryModal({ open: false, studentName: null })}
    >
      <div
        className="bg-[#F8FAF9] w-full md:max-w-xl rounded-t-[2rem] md:rounded-[2rem] shadow-2xl h-[88vh] flex flex-col overflow-hidden border border-slate-200/90 animate-in zoom-in-95 fade-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 bg-gradient-to-r from-white via-emerald-50/45 to-white border-b border-slate-200/80 flex justify-between items-center gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100/80 border border-emerald-200/80 px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                Riwayat Izin Pulang
              </span>
              <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-full">
                {historyLogs.length} Catatan
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display truncate">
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 custom-scrollbar">
          {historyLogs.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 text-slate-400">
              <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-center">
                <Calendar className="w-7 h-7 text-slate-300" />
              </div>
              <p className="text-sm font-bold text-slate-600">Belum ada riwayat izin pulang santri ini.</p>
              <p className="text-xs text-slate-400 mt-1">Catatan kepulangan akan tampil otomatis di sini.</p>
            </div>
          ) : (
            historyLogs.map((log, idx) => {
              const statusInfo = getReturnStatusInfo(log.endDate, log.actualReturnDate);
              const isTanpaIzin = log.status === 'Tanpa Izin';

              const accentBarClass = isTanpaIzin
                ? 'bg-rose-500'
                : statusInfo.type === 'ongoing-late'
                ? 'bg-rose-500'
                : statusInfo.type === 'late-returned'
                ? 'bg-amber-500'
                : log.actualReturnDate
                ? 'bg-emerald-600'
                : 'bg-sky-500';

              const cardBorderClass = isTanpaIzin || statusInfo.type === 'ongoing-late'
                ? 'border-rose-200/90 hover:border-rose-300'
                : statusInfo.type === 'late-returned'
                ? 'border-amber-200/90 hover:border-amber-300'
                : 'border-slate-200/80 hover:border-emerald-300';

              return (
                <div
                  key={log.id || idx}
                  className={`bg-white p-4 sm:p-4.5 rounded-2xl shadow-xs hover:shadow-card border relative pl-5 transition-all space-y-3 ${cardBorderClass}`}
                >
                  {/* Garis Aksen Status Kiri */}
                  <div className={`absolute left-0 top-3.5 bottom-3.5 w-1.5 rounded-r-full ${accentBarClass}`} />

                  {/* Baris Atas: Badge Status Izin + Metadata + Tombol Aksi */}
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-[10px] px-2.5 py-0.5 rounded-full font-extrabold uppercase tracking-wide border ${
                          isTanpaIzin
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium truncate">
                        Dicatat: {formatDateShort(log.createdAt)}
                        {log.createdBy ? ` (${log.createdBy})` : ''}
                      </span>
                    </div>

                    {isPengurus() && (
                      <div className="flex items-center gap-1 shrink-0">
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

                  {/* Rentang Tanggal Pulang -> Rencana Balik */}
                  <div className="flex justify-between items-center gap-3 bg-slate-50/90 px-3.5 py-2.5 rounded-xl border border-slate-200/70">
                    <div>
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        Tgl Pulang
                      </p>
                      <p className="font-extrabold text-sm text-slate-800 mt-0.5">
                        {formatDateShort(log.startDate)}
                      </p>
                    </div>
                    <div className="w-7 h-7 rounded-full bg-white border border-slate-200/90 text-emerald-700 flex items-center justify-center shrink-0 shadow-2xs">
                      <ArrowRight size={14} />
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400">
                        Rencana Balik
                      </p>
                      <p className="font-extrabold text-sm text-slate-800 mt-0.5">
                        {formatDateShort(log.endDate)}
                      </p>
                    </div>
                  </div>

                  {/* Status Kembali & Konfirmasi Cepat */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      {statusInfo.type === 'ongoing-ok' && (
                        <div className="px-3 py-2 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-800 text-xs font-bold flex items-center gap-2">
                          <Clock size={14} className="text-sky-600 shrink-0" />
                          <span>Belum Kembali (Masih Izin Aktif)</span>
                        </div>
                      )}
                      {statusInfo.type === 'ongoing-late' && (
                        <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-extrabold flex items-center gap-2">
                          <AlertCircle size={14} className="text-rose-600 shrink-0" />
                          <span>Belum Kembali &bull; Telat {statusInfo.days} Hari!</span>
                        </div>
                      )}
                      {log.actualReturnDate && (
                        <div
                          className={`px-3 py-2 rounded-xl flex flex-wrap items-center gap-1.5 text-xs font-bold border ${
                            statusInfo.type === 'late-returned'
                              ? 'bg-amber-50 text-amber-900 border-amber-200/80'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                          }`}
                        >
                          {statusInfo.type === 'late-returned' ? (
                            <AlertCircle size={14} className="text-amber-600 shrink-0" />
                          ) : (
                            <CheckCircle size={14} className="text-emerald-600 shrink-0" />
                          )}
                          <span>Realisasi Kembali: {formatDateShort(log.actualReturnDate)}</span>
                          {statusInfo.type === 'late-returned' ? (
                            <span className="text-rose-600 font-extrabold">(Telat {statusInfo.days} hari)</span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">(Tepat Waktu)</span>
                          )}
                        </div>
                      )}
                    </div>

                    {isPengurus() && !log.actualReturnDate && (
                      <IconButton
                        onClick={() => {
                          setHistoryModal({ open: false, studentName: null });
                          handleEditLog(log, true);
                        }}
                        icon={<CheckCircle className="w-4 h-4 shrink-0" />}
                        label="Konfirmasi Sudah Kembali"
                        variant="emerald"
                        size="sm"
                        title="Konfirmasi Sudah Kembali"
                        aria-label="Konfirmasi Sudah Kembali"
                      />
                    )}
                  </div>

                  {/* Lama Menetap & Alasan */}
                  {(log.stayDuration !== null && log.stayDuration !== undefined) || log.reason ? (
                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      {log.stayDuration !== null && log.stayDuration !== undefined && (
                        <div className="text-[11px] text-slate-600 flex items-center gap-1.5 font-medium">
                          <Home size={13} className="text-emerald-600 shrink-0" />
                          <span>Lama menetap di pondok sebelum izin ini:</span>
                          <span className="font-extrabold text-emerald-900 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md">
                            {log.stayDuration} Hari
                          </span>
                        </div>
                      )}

                      {log.reason && (
                        <div className="text-xs text-slate-700 italic bg-amber-50/55 border border-amber-200/60 px-3 py-2 rounded-xl">
                          <span className="not-italic font-bold text-amber-900/80 mr-1">Alasan:</span>
                          "{log.reason}"
                        </div>
                      )}
                    </div>
                  ) : null}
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
