import { TrendingUp } from 'lucide-react';
import { formatDateShortID } from '../../utils/dateFormat';
import type { KbmDailyTrendPoint } from '../../services/kbmAbsensiService';

interface Props {
  dailyTrends: KbmDailyTrendPoint[];
  monthLabel: string;
}

export default function KbmMonthlyTrendChart({ dailyTrends, monthLabel }: Props) {
  if (!dailyTrends || dailyTrends.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center text-xs text-slate-500">
        Belum ada catatan absensi pada bulan {monthLabel} untuk ditampilkan pada grafik trend kehadiran.
      </div>
    );
  }

  const avgPct = Math.round(
    dailyTrends.reduce((sum, pt) => sum + pt.persentase, 0) / dailyTrends.length
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
              Grafik Trend Kehadiran Bulanan — {monthLabel}
            </h4>
            <p className="text-[11px] text-slate-500">
              Persentase kehadiran harian (Hadir + Terlambat) berdasarkan jam pelajaran tercatat
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-black">
          Rata-rata: {avgPct}% ({dailyTrends.length} hari tercatat)
        </span>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="flex items-end gap-1.5 sm:gap-2 h-44 min-w-[460px] pt-5 px-1 border-b border-slate-100">
          {dailyTrends.map(pt => {
            const barColor =
              pt.persentase >= 90
                ? 'bg-emerald-500 hover:bg-emerald-600'
                : pt.persentase >= 80
                ? 'bg-teal-500 hover:bg-teal-600'
                : pt.persentase >= 70
                ? 'bg-amber-500 hover:bg-amber-600'
                : 'bg-rose-500 hover:bg-rose-600';
            const dayLabel = pt.tgl.slice(8, 10);
            return (
              <div
                key={pt.tgl}
                className="group flex-1 min-w-[22px] max-w-[42px] h-full flex flex-col items-center justify-end gap-1"
                title={`${formatDateShortID(pt.tgl)}: ${pt.persentase}% (H:${pt.hadir}, T:${pt.terlambat}, S:${pt.sakit}, I:${pt.izin}, A:${pt.alpha})`}
              >
                <span className="text-[9px] font-black text-slate-600 group-hover:text-emerald-800">
                  {pt.persentase}%
                </span>
                <div className="w-full flex-1 flex items-end bg-slate-100 rounded-t-lg overflow-hidden p-0.5">
                  <div
                    style={{ height: `${Math.max(pt.persentase, 4)}%` }}
                    className={`w-full rounded-t-md transition-all duration-500 ${barColor}`}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-500">{dayLabel}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
