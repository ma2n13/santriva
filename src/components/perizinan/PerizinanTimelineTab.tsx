import React, { useMemo } from 'react';
import {
  Search, Activity, X, ArrowRight, Clock, CheckCircle,
  AlertTriangle, History, ChevronDownCircle
} from 'lucide-react';
import { differenceInDays, parseISO, startOfDay, isValid } from 'date-fns';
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

function normalizeIsoDate(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (trimmed.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.substring(0, 10);
  }
  return trimmed;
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
    const searchTermLower = timelineSearchTerm.trim().toLowerCase();

    logs.forEach(log => {
      const statusInfo = getReturnStatusInfo(log.endDate, log.actualReturnDate);
      const isTanpaIzin = log.status === 'Tanpa Izin';

      const startIso = normalizeIsoDate(log.startDate);
      const endIso = normalizeIsoDate(log.endDate);
      const actualIso = normalizeIsoDate(log.actualReturnDate);

      if (startIso) {
        events.push({
          date: startIso,
          type: 'departure',
          studentName: log.studentName,
          status: log.status,
          reason: log.reason,
          logId: log.id,
          statusInfo,
          isTanpaIzin
        });
      }
      if (endIso) {
        events.push({
          date: endIso,
          type: 'planned_return',
          studentName: log.studentName,
          logId: log.id,
          statusInfo,
          isTanpaIzin
        });
      }
      if (actualIso) {
        events.push({
          date: actualIso,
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

    // Tentukan tanggal acuan jendela 7 hari (sama seperti catatan-kepulangan,
    // namun jika dalam rentang hari ini belum ada aktivitas, otomatis mulai dari aktivitas terbaru
    // agar lini masa tetap tampil dan tidak kosong buntu)
    let anchorDate = today;
    let anchoredToLatestDate: string | null = null;

    if (!searchTermLower && searchedEvents.length > 0) {
      const hasRecentWithinLimit = searchedEvents.some(ev => {
        const d = parseISO(ev.date);
        return isValid(d) && differenceInDays(today, startOfDay(d)) <= timelineDaysLimit;
      });

      if (!hasRecentWithinLimit) {
        let latestValidDate: Date | null = null;
        let latestDateStr: string | null = null;
        searchedEvents.forEach(ev => {
          const d = parseISO(ev.date);
          if (isValid(d)) {
            const sod = startOfDay(d);
            if (!latestValidDate || sod.getTime() > latestValidDate.getTime()) {
              latestValidDate = sod;
              latestDateStr = ev.date;
            }
          }
        });
        if (latestValidDate) {
          anchorDate = latestValidDate;
          anchoredToLatestDate = latestDateStr;
        }
      }
    }

    const filteredEvents = searchedEvents.filter(ev => {
      if (searchTermLower) return true;
      const d = parseISO(ev.date);
      if (!isValid(d)) return true;
      return differenceInDays(anchorDate, startOfDay(d)) <= timelineDaysLimit;
    });

    const hasMore =
      !searchTermLower &&
      searchedEvents.some(ev => {
        const d = parseISO(ev.date);
        if (!isValid(d)) return false;
        return differenceInDays(anchorDate, startOfDay(d)) > timelineDaysLimit;
      });

    const grouped: Record<string, TimelineEvent[]> = {};
    filteredEvents.forEach(ev => {
      if (!grouped[ev.date]) grouped[ev.date] = [];
      grouped[ev.date].push(ev);
    });

    const sortedDates = Object.keys(grouped).sort((a, b) => {
      const da = parseISO(a);
      const db = parseISO(b);
      const ta = isValid(da) ? da.getTime() : 0;
      const tb = isValid(db) ? db.getTime() : 0;
      return tb - ta;
    });

    return {
      groups: sortedDates.map(date => ({ date, events: grouped[date] })),
      hasMore,
      anchoredToLatestDate
    };
  }, [logs, timelineDaysLimit, timelineSearchTerm]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300 pb-10">
      {/* Header Lini Masa (sesuai catatan-kepulangan) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Lini Masa Kepulangan
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Aktivitas izin pulang, rencana balik, dan realisasi kembali
            </p>
          </div>
        </div>

        <div className="bg-slate-100 border border-slate-200/80 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 w-fit">
          {timelineSearchTerm.trim()
            ? 'Mencari dari seluruh riwayat'
            : timelineData.anchoredToLatestDate
            ? `Menampilkan ${timelineDaysLimit} hari dari ${formatDateShort(timelineData.anchoredToLatestDate)}`
            : `Menampilkan data ${timelineDaysLimit} hari terakhir`}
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
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            title="Hapus pencarian"
            aria-label="Hapus pencarian"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Daftar Lini Masa */}
      {timelineData.groups.length === 0 ? (
        <div className="py-12 text-center text-slate-500 text-sm bg-white rounded-2xl border border-dashed border-slate-200 space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 flex items-center justify-center">
            <Activity className="w-7 h-7 text-slate-400" />
          </div>
          <p className="font-semibold text-slate-700">
            {timelineSearchTerm.trim()
              ? 'Tidak ditemukan data yang cocok dengan pencarian Anda.'
              : 'Belum ada catatan aktivitas kepulangan pada bagian ini.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {timelineData.groups.map((dayGroup) => (
            <div key={dayGroup.date} className="relative">
              <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md py-2 mb-2">
                <h3 className="text-sm font-extrabold text-emerald-800 border-b border-emerald-200/80 pb-1 inline-block">
                  {formatDateFull(dayGroup.date)}
                </h3>
              </div>

              <div className="space-y-3 pl-3 md:pl-5 border-l-2 border-slate-200 ml-2.5">
                {dayGroup.events.map((ev, evIdx) => {
                  let isWarningEvent = false;
                  let warningMsg = '';

                  if (ev.type === 'departure' && ev.isTanpaIzin) {
                    isWarningEvent = true;
                    warningMsg = 'Tanpa Izin';
                  } else if (ev.type === 'planned_return' && ev.statusInfo.type === 'ongoing-late') {
                    isWarningEvent = true;
                    warningMsg = `Telat Balik (${ev.statusInfo.days} Hari)`;
                  } else if (ev.type === 'actual_return' && ev.statusInfo.type === 'late-returned') {
                    isWarningEvent = true;
                    warningMsg = `Kembali Telat (${ev.statusInfo.days} Hari)`;
                  }

                  const cardBgClass = isWarningEvent
                    ? 'bg-rose-50/75 border-rose-200 hover:border-rose-300'
                    : 'bg-white border-slate-200/80 hover:border-emerald-300';

                  const dotClass = isWarningEvent
                    ? 'bg-rose-100 text-rose-600'
                    : ev.type === 'departure'
                    ? 'bg-amber-100 text-amber-700'
                    : ev.type === 'planned_return'
                    ? 'bg-sky-100 text-sky-700'
                    : 'bg-emerald-100 text-emerald-700';

                  return (
                    <div key={`${ev.logId}-${ev.type}-${evIdx}`} className="relative pl-6 group">
                      {/* Titik Ikon Lini Masa */}
                      <div
                        className={`absolute -left-[19px] top-1.5 w-8 h-8 rounded-full flex items-center justify-center border-4 border-white transition-transform ${dotClass} group-hover:scale-110 shadow-xs`}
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

                      {/* Kartu Aktivitas */}
                      <div
                        className={`p-3.5 rounded-2xl shadow-xs border ${cardBgClass} cursor-pointer hover:shadow-card transition-all active:scale-[0.99]`}
                        onClick={() => setHistoryModal({ open: true, studentName: ev.studentName })}
                        title="Klik untuk melihat seluruh riwayat santri"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-0.5">
                              <p
                                className={`text-sm font-extrabold truncate ${
                                  isWarningEvent ? 'text-rose-900' : 'text-slate-800'
                                }`}
                              >
                                {ev.studentName}
                              </p>
                              {isWarningEvent && (
                                <span className="text-[10px] font-bold bg-rose-600 text-white px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs">
                                  <AlertTriangle size={10} /> {warningMsg}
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

                          <div className="text-slate-300 group-hover:text-emerald-700 transition-colors shrink-0 pt-0.5">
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
        </div>
      )}

      {/* Tombol Muat Seminggu Sebelumnya (selalu tampil jika masih ada data lebih lama) */}
      {timelineData.hasMore && (
        <div className="pt-2 pb-2 flex flex-col items-center gap-1.5">
          <IconButton
            onClick={() => setTimelineDaysLimit(prev => prev + 7)}
            icon={<ChevronDownCircle className="w-4 h-4" />}
            label="Muat Seminggu Sebelumnya"
            variant="emerald"
            size="md"
            title="Muat Seminggu Sebelumnya"
            aria-label="Muat Seminggu Sebelumnya"
          />
          <span className="text-[11px] font-semibold text-slate-500">
            Muat seminggu sebelumnya
          </span>
        </div>
      )}
    </div>
  );
};

export default PerizinanTimelineTab;
