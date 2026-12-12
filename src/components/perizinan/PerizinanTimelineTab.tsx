import React, { useMemo } from 'react';
import {
  Search, Activity, X, ArrowRight, Clock, CheckCircle,
  AlertTriangle, History, ChevronDownCircle
} from 'lucide-react';
import { differenceInDays, parseISO, startOfDay } from 'date-fns';
import { formatDateFull, formatDateShort, getReturnStatusInfo, type ReturnStatusInfo } from '../../utils/perizinanDateHelpers';
import { IconButton } from '../common/IconButton';
import type { PerizinanLog } from '../../hooks/usePerizinanData';

interface TimelineTabProps {
  logs: PerizinanLog[];
  timelineDaysLimit: number;
  setTimelineDaysLimit: React.Dispatch<React.SetStateAction<number>>;
  timelineSearchTerm: string;
  setTimelineSearchTerm: (term: string) => void;
  setHistoryModal: (val: { open: boolean; studentName: string | null }) => void;
}

interface TimelineEvent {
  date: string;
  type: 'departure' | 'planned_return' | 'actual_return';
  studentName: string;
  status?: string;
  reason?: string;
  logId: string;
  statusInfo: ReturnStatusInfo;
  isTanpaIzin: boolean;
}

export const PerizinanTimelineTab: React.FC<TimelineTabProps> = ({
  logs,
  timelineDaysLimit,
  setTimelineDaysLimit,
  timelineSearchTerm,
  setTimelineSearchTerm,
  setHistoryModal
}) => {
  const timelineData = useMemo(() => {
    const events: TimelineEvent[] = [];
    const today = startOfDay(new Date());
    const searchTermLower = timelineSearchTerm.toLowerCase();

    logs.forEach(log => {
      const statusInfo = getReturnStatusInfo(log.endDate, log.actualReturnDate);
      const isTanpaIzin = log.status === 'Tanpa Izin';

      if (log.startDate) {
        events.push({
          date: log.startDate,
          type: 'departure',
          studentName: log.studentName,
          status: log.status,
          reason: log.reason,
          logId: log.id,
          statusInfo,
          isTanpaIzin
        });
      }
      if (log.endDate) {
        events.push({
          date: log.endDate,
          type: 'planned_return',
          studentName: log.studentName,
          logId: log.id,
          statusInfo,
          isTanpaIzin
        });
      }
      if (log.actualReturnDate) {
        events.push({
          date: log.actualReturnDate,
          type: 'actual_return',
          studentName: log.studentName,
          logId: log.id,
          statusInfo,
          isTanpaIzin
        });
      }
    });

    const searchedEvents = events.filter(ev => {
      if (!searchTermLower) return true;
      return (
        (ev.studentName || '').toLowerCase().includes(searchTermLower) ||
        (ev.reason || '').toLowerCase().includes(searchTermLower) ||
        formatDateFull(ev.date).toLowerCase().includes(searchTermLower) ||
        formatDateShort(ev.date).toLowerCase().includes(searchTermLower)
      );
    });

    const filteredEvents = searchedEvents.filter(ev => {
      if (timelineSearchTerm) return true;
      try {
        return differenceInDays(today, startOfDay(parseISO(ev.date))) <= timelineDaysLimit;
      } catch {
        return true;
      }
    });

    const hasMore =
      !timelineSearchTerm &&
      searchedEvents.some(ev => {
        try {
          return differenceInDays(today, startOfDay(parseISO(ev.date))) > timelineDaysLimit;
        } catch {
          return false;
        }
      });

    const grouped: Record<string, TimelineEvent[]> = {};
    filteredEvents.forEach(ev => {
      if (!grouped[ev.date]) grouped[ev.date] = [];
      grouped[ev.date].push(ev);
    });

    const sortedDates = Object.keys(grouped).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return {
      groups: sortedDates.map(date => ({ date, events: grouped[date] })),
      hasMore
    };
  }, [logs, timelineDaysLimit, timelineSearchTerm]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10">
      
      {/* Header Lini Masa */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Lini Masa Kepulangan
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Aktivitas izin pulang, rencana kembali, dan realisasi
            </p>
          </div>
        </div>

        <div className="ui-badge ui-badge-slate w-fit px-3 py-1.5 text-xs">
          {timelineSearchTerm
            ? 'Mencari dari seluruh riwayat'
            : `Menampilkan aktivitas ${timelineDaysLimit} hari terakhir`}
        </div>
      </div>

      {/* Input Pencarian */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={18} />
        <input
          type="text"
          aria-label="Cari aktivitas kepulangan"
          placeholder="Cari nama santri, tanggal, atau alasan..."
          className="ui-input pl-10 pr-11"
          value={timelineSearchTerm}
          onChange={(e) => setTimelineSearchTerm(e.target.value)}
        />
        {timelineSearchTerm && (
          <button
            type="button"
            onClick={() => setTimelineSearchTerm('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors"
            title="Hapus pencarian"
            aria-label="Hapus pencarian"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Content List */}
      {timelineData.groups.length === 0 ? (
        <div className="ui-empty py-16 bg-white rounded-2xl border border-dashed border-slate-200">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
            <Activity className="w-7 h-7 text-slate-400" />
          </div>
          <p className="font-semibold text-slate-700 text-sm">
            {timelineSearchTerm
              ? 'Tidak ditemukan data yang cocok dengan pencarian Anda.'
              : 'Belum ada catatan aktivitas dalam rentang waktu ini.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {timelineData.groups.map((dayGroup, index) => (
            <div key={index} className="relative">
              <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-md py-2 mb-2">
                <h3 className="text-sm font-extrabold text-emerald-800 border-b border-emerald-200/80 pb-1 inline-block">
                  {formatDateFull(dayGroup.date)}
                </h3>
              </div>

              <div className="space-y-3 pl-3 md:pl-5 border-l-2 border-emerald-200 ml-2.5">
                {dayGroup.events.map((ev, evIdx) => {
                  let isWarningEvent = false;
                  let warningMsg = "";

                  if (ev.type === 'departure' && ev.isTanpaIzin) {
                    isWarningEvent = true;
                    warningMsg = "Tanpa Izin";
                  } else if (ev.type === 'planned_return' && ev.statusInfo.type === 'ongoing-late') {
                    isWarningEvent = true;
                    warningMsg = `Telat Balik (${ev.statusInfo.days} Hari)`;
                  } else if (ev.type === 'actual_return' && ev.statusInfo.type === 'late-returned') {
                    isWarningEvent = true;
                    warningMsg = `Kembali Telat (${ev.statusInfo.days} Hari)`;
                  }

                  const cardBgClass = isWarningEvent
                    ? "bg-rose-50/60 border-rose-300"
                    : "bg-white border-slate-200/80 hover:border-emerald-300";

                  const dotClass = isWarningEvent
                    ? "bg-rose-100 text-rose-600 border-rose-200"
                    : ev.type === 'departure'
                    ? "bg-amber-100 text-amber-700 border-amber-200"
                    : ev.type === 'planned_return'
                    ? "bg-sky-100 text-sky-700 border-sky-200"
                    : "bg-emerald-100 text-emerald-700 border-emerald-200";

                  return (
                    <div key={evIdx} className="relative pl-6 group">
                      {/* Titik Garis Lini Masa */}
                      <div
                        className={`absolute -left-[19px] top-1.5 w-8 h-8 rounded-full flex items-center justify-center border-2 transition-transform ${dotClass} group-hover:scale-110 shadow-2xs`}
                      >
                        {isWarningEvent ? (
                          <AlertTriangle size={14} />
                        ) : ev.type === 'departure' ? (
                          <ArrowRight size={14} />
                        ) : ev.type === 'planned_return' ? (
                          <Clock size={14} />
                        ) : (
                          <CheckCircle size={14} />
                        )}
                      </div>

                      {/* Card Aktivitas */}
                      <div
                        className={`p-3.5 rounded-2xl shadow-xs border ${cardBgClass} cursor-pointer hover:shadow-card transition-all active:scale-[0.99]`}
                        onClick={() => setHistoryModal({ open: true, studentName: ev.studentName })}
                        title="Klik untuk melihat seluruh riwayat santri"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <p
                                className={`text-sm font-black truncate ${
                                  isWarningEvent ? 'text-rose-900' : 'text-slate-900'
                                }`}
                              >
                                {ev.studentName}
                              </p>
                              {isWarningEvent && (
                                <span className="ui-badge bg-rose-600 text-white border-rose-600">
                                  <AlertTriangle size={11} /> {warningMsg}
                                </span>
                              )}
                            </div>

                            <p
                              className={`text-xs ${
                                isWarningEvent ? 'text-rose-700' : 'text-slate-600'
                              }`}
                            >
                              {ev.type === 'departure' ? (
                                <>
                                  Izin Pulang <span className="font-bold">({ev.status})</span>{' '}
                                  {ev.reason ? `- "${ev.reason}"` : ''}
                                </>
                              ) : ev.type === 'planned_return' ? (
                                <>Rencana Balik Pondok</>
                              ) : (
                                <>Realisasi Balik Pondok</>
                              )}
                            </p>
                          </div>

                          <div className="text-slate-400 group-hover:text-emerald-700 transition-colors shrink-0 pt-0.5">
                            <History size={16} />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {timelineData.hasMore && (
            <div className="pt-4 pb-2 flex justify-center">
              <IconButton
                onClick={() => setTimelineDaysLimit(prev => prev + 7)}
                icon={<ChevronDownCircle className="w-4 h-4" />}
                label="Muat Aktivitas 7 Hari Sebelumnya"
                variant="emerald"
                size="md"
                title="Muat Aktivitas 7 Hari Sebelumnya"
                aria-label="Muat Aktivitas 7 Hari Sebelumnya"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PerizinanTimelineTab;
