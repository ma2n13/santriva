import React, { useState, useMemo, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Calendar,
  CheckCircle2,
  AlertCircle,
  ClipboardList,
  BookOpen,
  GraduationCap,
  X
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { KBM_HOURS, STATUS_META, type KbmRecord } from '../../services/kbmAbsensiService';
import { formatSantriName } from '../../utils/nameFormat';
import { filterJenisForSantri } from '../../utils/santriTagGroups';
import { exportWaliCalendarToExcel, exportWaliCalendarToPdf } from '../../utils/exportAttendance';
import { useModalA11y } from '../../hooks/useModalA11y';
import { formatDateLongID, formatDateShortID } from '../../utils/dateFormat';

const INDO_DAY_NAMES = ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

interface WaliAttendanceCalendarProps {
  santri: any;
  logs: any[];
  masterJenis: any[];
  kbmRecords: KbmRecord[];
}

type CellDetailModal =
  | {
      kind: 'kegiatan';
      namaKegiatan: string;
      tgl: string;
      statusTazir: string;
      tazirBy?: string | null;
      inputBy?: string | null;
      keterangan?: string | null;
    }
  | {
      kind: 'sekolah';
      jamKe: number;
      tgl: string;
      status: KbmRecord['status'];
      kelas?: string;
      keterangan?: string;
    };

function getLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStartOfCurrentWeekIso(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Mulai minggu dari hari Sabtu (mengikuti pekan KBM pondok) atau 6 hari terakhir
  // Gunakan hari Senin pekan ini sebagai standar kalender (ISO week)
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return getLocalIsoDate(d);
}

export const WaliAttendanceCalendar: React.FC<WaliAttendanceCalendarProps> = ({
  santri,
  logs,
  masterJenis,
  kbmRecords
}) => {
  const [currDate, setCurrDate] = useState(() => new Date());
  const [activeDetail, setActiveDetail] = useState<CellDetailModal | null>(null);
  const { dialogProps: detailDialogProps } = useModalA11y(Boolean(activeDetail), () => setActiveDetail(null));
  const [isExportingXls, setIsExportingXls] = useState(false);

  const santriNama = formatSantriName(santri?.nama_lengkap || 'Santri');

  // Filter master jenis kegiatan agar hanya menampilkan kegiatan yang sesuai tag santri ini
  const relevantTypes = useMemo(() => {
    const filtered = filterJenisForSantri(masterJenis || [], santri, logs);
    return [...filtered].sort((a, b) => (a.nama || '').localeCompare(b.nama || '', 'id'));
  }, [masterJenis, santri, logs]);

  const changeMonth = useCallback((delta: number) => {
    setCurrDate(prev => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }, []);

  // Tanggal referensi hari ini / minggu ini / bulan ini (tetap di waktu nyata seperti takziran.vercel.app)
  const stats = useMemo(() => {
    const now = new Date();
    const todayIso = getLocalIsoDate(now);
    const weekStartIso = getStartOfCurrentWeekIso(now);
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let todayKegiatan = 0;
    let todaySekolah = 0;
    let weekKegiatan = 0;
    let weekSekolah = 0;
    let monthKegiatan = 0;
    let monthSekolah = 0;

    (logs || []).forEach(l => {
      const tgl = String(l.tgl_melanggar || l.tglMelanggar || '').substring(0, 10);
      if (!tgl) return;
      if (tgl === todayIso) todayKegiatan++;
      if (tgl >= weekStartIso && tgl <= todayIso) weekKegiatan++;
      if (tgl.startsWith(monthPrefix)) monthKegiatan++;
    });

    (kbmRecords || []).forEach(r => {
      if (r.status !== 'A') return;
      const tgl = String(r.tgl || '').substring(0, 10);
      if (!tgl) return;
      if (tgl === todayIso) todaySekolah++;
      if (tgl >= weekStartIso && tgl <= todayIso) weekSekolah++;
      if (tgl.startsWith(monthPrefix)) monthSekolah++;
    });

    return {
      todayTotal: todayKegiatan + todaySekolah,
      weekTotal: weekKegiatan + weekSekolah,
      weekKegiatan,
      weekSekolah,
      monthTotal: monthKegiatan + monthSekolah,
      monthKegiatan,
      monthSekolah
    };
  }, [logs, kbmRecords]);

  // Kalender bulan terpilih
  const { monthLabel, daysArray, startStr, endStr } = useMemo(() => {
    const y = currDate.getFullYear();
    const m = currDate.getMonth();
    const dim = new Date(y, m + 1, 0).getDate();
    const label = currDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
    const start = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const end = `${y}-${String(m + 1).padStart(2, '0')}-${String(dim).padStart(2, '0')}`;
    const arr = Array.from({ length: dim }, (_, i) => {
      const day = i + 1;
      const d = new Date(y, m, day);
      return {
        day,
        dateStr: `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        dayName: INDO_DAY_NAMES[d.getDay()],
        isFriday: d.getDay() === 5
      };
    });

    return {
      monthLabel: label,
      daysArray: arr,
      startStr: start,
      endStr: end
    };
  }, [currDate]);

  // Lookup O(1) untuk kegiatan bulan terpilih
  const { currentMonthLogs, violationsMap } = useMemo(() => {
    const filtered = (logs || []).filter(l => {
      const tgl = String(l.tgl_melanggar || l.tglMelanggar || '').substring(0, 10);
      return tgl >= startStr && tgl <= endStr;
    });

    const map = new Map<string, any>();
    filtered.forEach(l => {
      const tgl = String(l.tgl_melanggar || l.tglMelanggar || '').substring(0, 10);
      if (l.jenis_id) map.set(`${l.jenis_id}_${tgl}`, l);
      const jNama = l.master_jenis?.nama || l.jenis;
      if (jNama) map.set(`${jNama}_${tgl}`, l);
    });

    return { currentMonthLogs: filtered, violationsMap: map };
  }, [logs, startStr, endStr]);

  // Lookup O(1) untuk absensi sekolah jam 1-7 bulan terpilih
  const { currentMonthKbm, kbmMap } = useMemo(() => {
    const filtered = (kbmRecords || []).filter(r => r.tgl >= startStr && r.tgl <= endStr);
    const map = new Map<string, KbmRecord>();
    filtered.forEach(r => {
      map.set(`${r.tgl}_${r.jam_ke}`, r);
    });
    return { currentMonthKbm: filtered, kbmMap: map };
  }, [kbmRecords, startStr, endStr]);

  // Gabungan rincian ketidakhadiran bulan terpilih (Kegiatan + KBM non-Hadir: A, S, I)
  const monthlyAbsenceDetails = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'kegiatan' | 'sekolah';
      title: string;
      tgl: string;
      badgeLabel: string;
      badgeClass: string;
      keterangan?: string | null;
    }> = [];

    currentMonthLogs.forEach(l => {
      const tgl = String(l.tgl_melanggar || l.tglMelanggar || '').substring(0, 10);
      items.push({
        id: `keg-${l.id}`,
        kind: 'kegiatan',
        title: l.master_jenis?.nama || l.jenis || 'Kegiatan Pondok',
        tgl,
        badgeLabel: l.status_tazir === 'Sudah' ? 'Telah Ditakzir' : 'Belum Ditakzir',
        badgeClass:
          l.status_tazir === 'Sudah'
            ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
            : 'bg-rose-100 text-rose-800 border-rose-200',
        keterangan: l.keterangan
      });
    });

    currentMonthKbm
      .filter(r => r.status !== 'H')
      .forEach(r => {
        const meta = STATUS_META[r.status];
        items.push({
          id: `kbm-${r.id}`,
          kind: 'sekolah',
          title: `Sekolah - Jam ke-${r.jam_ke}`,
          tgl: r.tgl,
          badgeLabel: meta?.label || r.status,
          badgeClass: meta?.badge || 'bg-rose-100 text-rose-800 border-rose-200',
          keterangan: r.keterangan
        });
      });

    items.sort((a, b) => b.tgl.localeCompare(a.tgl) || a.title.localeCompare(b.title));
    return items;
  }, [currentMonthLogs, currentMonthKbm]);

  const handleExportXls = async () => {
    setIsExportingXls(true);
    try {
      await exportWaliCalendarToExcel({
        nama: santriNama,
        kelas: santri?.kelas,
        asrama: santri?.asrama,
        logs,
        types: relevantTypes,
        kbmRecords,
        currentDate: currDate
      });
    } finally {
      setIsExportingXls(false);
    }
  };

  const handleExportPdf = () => {
    exportWaliCalendarToPdf({
      nama: santriNama,
      kelas: santri?.kelas,
      asrama: santri?.asrama,
      logs,
      types: relevantTypes,
      kbmRecords,
      currentDate: currDate
    });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* STATUS HARI INI (Gaya takziran.vercel.app) */}
      <div className="flex justify-center">
        <div
          className={`px-5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 border shadow-xs ${
            stats.todayTotal === 0
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          {stats.todayTotal === 0 ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Hari Ini: Belum Ada Catatan Tidak Hadir</span>
            </>
          ) : (
            <>
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Hari Ini: {stats.todayTotal} Catatan Tidak Hadir</span>
            </>
          )}
        </div>
      </div>

      {/* 2 KARTU STATISTIK RINGKAS: MINGGU INI & BULAN INI */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
        <div
          className={`rounded-3xl p-5 sm:p-6 border flex flex-col items-center text-center shadow-lg transition-colors ${
            stats.weekTotal > 0
              ? 'border-rose-600 bg-rose-500 text-white'
              : 'border-emerald-700 bg-emerald-600 text-white'
          }`}
        >
          <span className="text-[10px] font-extrabold uppercase mb-2 tracking-widest opacity-90">
            Minggu Ini
          </span>
          <div className="flex items-center justify-center gap-2.5 mb-1">
            <span className="text-4xl sm:text-[42px] leading-none font-black">{stats.weekTotal}</span>
            <span className="w-3 h-3 rounded-full bg-white/80" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-widest mt-1.5 opacity-90">
            Ketidakhadiran
          </span>
          <span className="text-[10px] font-semibold opacity-80 mt-1">
            {stats.weekKegiatan} Kegiatan &bull; {stats.weekSekolah} Jam Sekolah
          </span>
        </div>

        <div
          className={`rounded-3xl p-5 sm:p-6 border flex flex-col items-center text-center shadow-lg transition-colors ${
            stats.monthTotal > 0
              ? 'border-rose-600 bg-rose-500 text-white'
              : 'border-emerald-700 bg-emerald-600 text-white'
          }`}
        >
          <span className="text-[10px] font-extrabold uppercase mb-2 tracking-widest opacity-90">
            Bulan Ini
          </span>
          <div className="flex items-center justify-center gap-2.5 mb-1">
            <span className="text-4xl sm:text-[42px] leading-none font-black">{stats.monthTotal}</span>
            <span className="w-3 h-3 rounded-full bg-white/80" />
          </div>
          <span className="text-[10px] font-bold uppercase tracking-widest mt-1.5 opacity-90">
            Ketidakhadiran
          </span>
          <span className="text-[10px] font-semibold opacity-80 mt-1">
            {stats.monthKegiatan} Kegiatan &bull; {stats.monthSekolah} Jam Sekolah
          </span>
        </div>
      </div>

      {/* HEADER RIWAYAT KEHADIRAN + TOMBOL EKSPOR XLS & PDF */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h3 className="font-extrabold text-sm sm:text-base text-slate-800">
            Riwayat Kehadiran
          </h3>
          <p className="text-[11px] text-slate-500 font-medium">
            Kalender absensi kegiatan pondok &amp; sekolah (Jam ke-1 s/d 7)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <IconButton
            type="button"
            onClick={handleExportXls}
            disabled={isExportingXls}
            icon={<FileSpreadsheet className="w-4 h-4" />}
            label="Simpan (XLS)"
            title="Simpan (XLS)"
            aria-label="Simpan (XLS)"
            variant="emerald"
            size="md"
          />
          <IconButton
            type="button"
            onClick={handleExportPdf}
            icon={<FileText className="w-4 h-4" />}
            label="Simpan (PDF)"
            title="Simpan (PDF)"
            aria-label="Simpan (PDF)"
            variant="rose"
            size="md"
          />
        </div>
      </div>

      {/* MATRIX KALENDER ABSENSI (Gaya takziran.vercel.app) */}
      <div className="bg-white rounded-3xl overflow-hidden shadow-md border border-slate-200 select-none font-sans">
        {/* NAVIGASI BULAN & TAHUN */}
        <div className="flex justify-between items-center bg-white px-4 py-3.5 border-b border-slate-200">
          <IconButton
            type="button"
            onClick={() => changeMonth(-1)}
            icon={<ChevronLeft className="w-5 h-5" />}
            label="Bulan Sebelumnya"
            title="Bulan Sebelumnya"
            aria-label="Bulan Sebelumnya"
            variant="ghost"
            size="sm"
          />
          <span className="font-extrabold text-sm text-slate-800 uppercase tracking-widest text-center flex-1">
            {monthLabel}
          </span>
          <IconButton
            type="button"
            onClick={() => changeMonth(1)}
            icon={<ChevronRight className="w-5 h-5" />}
            label="Bulan Berikutnya"
            title="Bulan Berikutnya"
            aria-label="Bulan Berikutnya"
            variant="ghost"
            size="sm"
          />
        </div>

        {/* TABEL MATRIX SCROLL HORIZONTAL */}
        <div className="overflow-x-auto custom-scrollbar pb-2 bg-white">
          <div className="inline-block min-w-full align-middle bg-white">
            {/* BARIS HEADER TANGGAL 1 - 31 */}
            <div className="flex border-b border-slate-200 bg-white">
              <div className="sticky left-0 z-20 w-44 min-w-[11rem] bg-white border-r border-slate-200 shrink-0 px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                Kegiatan / Jam
              </div>
              {daysArray.map(d => (
                <div
                  key={d.day}
                  className="h-11 min-w-[2.4rem] w-[2.4rem] flex flex-col items-center justify-center border-r border-slate-200 bg-white shrink-0"
                >
                  <span
                    className={`text-[11px] font-bold leading-none ${
                      d.isFriday ? 'text-rose-600' : 'text-slate-600'
                    }`}
                  >
                    {d.day}
                  </span>
                  <span
                    className={`text-[8px] mt-0.5 font-semibold ${
                      d.isFriday ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {d.dayName}
                  </span>
                </div>
              ))}
            </div>

            {/* SUBHEADER SEKSI 1: ABSENSI KEGIATAN PONDOK */}
            <div className="flex border-b border-slate-200 bg-slate-100/90">
              <div className="sticky left-0 z-10 w-44 min-w-[11rem] bg-slate-100 border-r border-slate-200 shrink-0 px-3 py-1.5 text-[10px] font-extrabold text-slate-600 uppercase tracking-wider flex items-center gap-1.5 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                <BookOpen className="w-3 h-3 text-slate-500 shrink-0" />
                <span>Kegiatan Pondok</span>
              </div>
              <div className="flex-1 bg-slate-100/80" />
            </div>

            {/* BARIS KEGIATAN PONDOK (SESUAI TAG SANTRI) */}
            {relevantTypes.map(jenis => (
              <div
                key={jenis.id}
                className="flex border-b border-slate-100 hover:bg-slate-50 transition-colors bg-white"
              >
                <div
                  className="sticky left-0 z-10 w-44 min-w-[11rem] bg-white border-r border-slate-200 shrink-0 px-3 py-2 text-[11px] font-semibold leading-tight flex items-center text-slate-700 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)] truncate"
                  title={jenis.nama}
                >
                  {jenis.nama}
                </div>
                {daysArray.map(d => {
                  const violation =
                    violationsMap.get(`${jenis.id}_${d.dateStr}`) ||
                    violationsMap.get(`${jenis.nama}_${d.dateStr}`);

                  if (violation) {
                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() =>
                          setActiveDetail({
                            kind: 'kegiatan',
                            namaKegiatan: violation.master_jenis?.nama || jenis.nama,
                            tgl: d.dateStr,
                            statusTazir: violation.status_tazir || 'Belum',
                            tazirBy: violation.tazir_by,
                            inputBy: violation.input_by,
                            keterangan: violation.keterangan
                          })
                        }
                        title={`${jenis.nama} (${formatDateShortID(d.dateStr)}) - Tidak Hadir. Klik untuk rincian.`}
                        aria-label={`${jenis.nama} tanggal ${formatDateShortID(d.dateStr)} tidak hadir`}
                        className="h-10 min-w-[2.4rem] w-[2.4rem] flex items-center justify-center border-r border-slate-100 text-xs transition-colors bg-rose-500 hover:bg-rose-600 text-white font-bold shadow-inner shrink-0 cursor-pointer"
                      >
                        X
                      </button>
                    );
                  }

                  return (
                    <div
                      key={d.day}
                      className={`h-10 min-w-[2.4rem] w-[2.4rem] flex items-center justify-center border-r border-slate-100 text-xs shrink-0 ${
                        d.isFriday ? 'bg-rose-50/25' : 'bg-white'
                      }`}
                    />
                  );
                })}
              </div>
            ))}

            {relevantTypes.length === 0 && (
              <div className="px-4 py-5 text-center text-xs text-slate-400 italic border-b border-slate-100">
                Belum ada master kegiatan untuk kategori santri ini.
              </div>
            )}

            {/* SUBHEADER SEKSI 2: ABSENSI SEKOLAH JAM 1 - 7 */}
            <div className="flex border-b border-emerald-200 bg-emerald-50/90">
              <div className="sticky left-0 z-10 w-44 min-w-[11rem] bg-emerald-50 border-r border-emerald-200 shrink-0 px-3 py-1.5 text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                <GraduationCap className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Sekolah (Jam 1–7)</span>
              </div>
              <div className="flex-1 bg-emerald-50/60" />
            </div>

            {/* BARIS ABSENSI SEKOLAH JAM KE-1 SAMPAI 7 */}
            {KBM_HOURS.map(hour => (
              <div
                key={hour}
                className="flex border-b border-slate-100 last:border-0 hover:bg-emerald-50/25 transition-colors bg-white"
              >
                <div className="sticky left-0 z-10 w-44 min-w-[11rem] bg-white border-r border-slate-200 shrink-0 px-3 py-2 text-[11px] font-semibold leading-tight flex items-center text-emerald-900 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                  Sekolah - Jam ke-{hour}
                </div>
                {daysArray.map(d => {
                  const rec = kbmMap.get(`${d.dateStr}_${hour}`);
                  if (!rec) {
                    return (
                      <div
                        key={d.day}
                        className={`h-10 min-w-[2.4rem] w-[2.4rem] flex items-center justify-center border-r border-slate-100 text-xs shrink-0 ${
                          d.isFriday ? 'bg-rose-50/30' : 'bg-white'
                        }`}
                      />
                    );
                  }

                  let cellClass = 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold';
                  if (rec.status === 'T') {
                    cellClass = 'bg-violet-500 text-white hover:bg-violet-600 font-extrabold shadow-inner';
                  } else if (rec.status === 'S') {
                    cellClass = 'bg-amber-400 text-amber-950 hover:bg-amber-500 font-extrabold shadow-inner';
                  } else if (rec.status === 'I') {
                    cellClass = 'bg-sky-500 text-white hover:bg-sky-600 font-extrabold shadow-inner';
                  } else if (rec.status === 'A') {
                    cellClass = 'bg-rose-500 text-white hover:bg-rose-600 font-extrabold shadow-inner';
                  }

                  return (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() =>
                        setActiveDetail({
                          kind: 'sekolah',
                          jamKe: hour,
                          tgl: d.dateStr,
                          status: rec.status,
                          kelas: rec.kelas,
                          keterangan: rec.keterangan
                        })
                      }
                      title={`Sekolah Jam ke-${hour} (${formatDateShortID(d.dateStr)}): ${STATUS_META[rec.status]?.label || rec.status}`}
                      aria-label={`Sekolah jam ke-${hour} tanggal ${formatDateShortID(d.dateStr)} ${STATUS_META[rec.status]?.label || rec.status}`}
                      className={`h-10 min-w-[2.4rem] w-[2.4rem] flex items-center justify-center border-r border-slate-100 text-[11px] transition-colors shrink-0 cursor-pointer ${cellClass}`}
                    >
                      {rec.status}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* LEGENDA RINGKAS */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-rose-500 text-white font-black flex items-center justify-center text-[9px]">X</span>
              <span>Tidak Hadir Kegiatan</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-black flex items-center justify-center text-[9px]">H</span>
              <span>Hadir Sekolah</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-violet-500 text-white font-black flex items-center justify-center text-[9px]">T</span>
              <span>Terlambat</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-amber-400 text-amber-950 font-black flex items-center justify-center text-[9px]">S</span>
              <span>Sakit</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-sky-500 text-white font-black flex items-center justify-center text-[9px]">I</span>
              <span>Izin</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-4 rounded bg-rose-500 text-white font-black flex items-center justify-center text-[9px]">A</span>
              <span>Alpha Sekolah</span>
            </span>
          </div>
          <span className="text-slate-400">Hari Jumat ditandai merah</span>
        </div>
      </div>

      {/* RINCIAN KEGIATAN & SEKOLAH YANG DITINGGALKAN (Gaya takziran.vercel.app) */}
      <div className="bg-sky-50 rounded-3xl shadow-md border border-sky-200 overflow-hidden">
        <div className="p-5 bg-sky-100 border-b border-sky-200 flex flex-col items-center text-center gap-1">
          <h3 className="font-extrabold text-sm text-sky-900 flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-sky-600 shrink-0" />
            <span>Rincian Kegiatan &amp; Sekolah yang Ditinggalkan</span>
          </h3>
          <span className="text-[10px] uppercase font-bold text-sky-600 tracking-widest">
            Bulan: {monthLabel}
          </span>
        </div>

        {monthlyAbsenceDetails.length === 0 ? (
          <div className="py-10 px-6 flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-full bg-sky-100 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-8 h-8 text-sky-500" />
            </div>
            <p className="text-sky-800 font-bold text-sm">Alhamdulillah</p>
            <p className="text-sky-600 text-xs mt-1">
              Belum ada catatan tidak hadir di bulan {monthLabel}.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-sky-100 max-h-[60vh] overflow-y-auto custom-scrollbar">
            {monthlyAbsenceDetails.map(item => (
              <div key={item.id} className="p-4 sm:p-5 hover:bg-white/80 transition-colors">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-sm text-sky-950">{item.title}</span>
                  <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border uppercase ${item.badgeClass}`}>
                    {item.badgeLabel}
                  </span>
                </div>
                <p className="text-[11px] text-sky-700 mt-1.5 flex items-center gap-1.5 font-medium tracking-wide tabular-nums">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  {formatDateLongID(item.tgl)}
                </p>
                {item.keterangan && (
                  <div className="mt-2.5 text-xs text-sky-900 bg-white p-3 rounded-xl border border-sky-100 italic shadow-2xs">
                    "{item.keterangan}"
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL DETAIL SEL SAAT DIKLIK */}
      {activeDetail && (
        <div
          {...detailDialogProps}
          aria-label={activeDetail.kind === 'kegiatan' ? 'Detail Absensi Kegiatan' : 'Detail Absensi Sekolah'}
          className="ui-overlay"
          onClick={() => setActiveDetail(null)}
        >
          <div
            className="ui-modal max-w-sm w-full"
            onClick={e => e.stopPropagation()}
          >
            <div className="ui-modal-header">
              <div className="min-w-0">
                <h4 className="font-extrabold text-base text-slate-900 font-display truncate">
                  {activeDetail.kind === 'kegiatan' ? 'Detail Absensi Kegiatan' : 'Detail Absensi Sekolah'}
                </h4>
                <p className="text-xs text-slate-500 font-medium truncate">{santriNama}</p>
              </div>
              <IconButton
                type="button"
                onClick={() => setActiveDetail(null)}
                icon={<X className="w-4 h-4" />}
                label="Tutup"
                variant="ghost"
                size="sm"
              />
            </div>

            <div className="ui-modal-body space-y-2.5 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-slate-100">
                <span className="text-slate-500 font-medium">
                  {activeDetail.kind === 'kegiatan' ? 'Kegiatan:' : 'Jam Pelajaran:'}
                </span>
                <span className="font-bold text-slate-800">
                  {activeDetail.kind === 'kegiatan'
                    ? activeDetail.namaKegiatan
                    : `Sekolah - Jam ke-${activeDetail.jamKe}`}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-100">
                <span className="text-slate-500 font-medium">Tanggal:</span>
                <span className="font-bold text-slate-800 flex items-center gap-1 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  {formatDateLongID(activeDetail.tgl)}
                </span>
              </div>

              {activeDetail.kind === 'kegiatan' ? (
                <>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Status Takziran:</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                        activeDetail.statusTazir === 'Sudah'
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-rose-100 text-rose-800 border-rose-200'
                      }`}
                    >
                      {activeDetail.statusTazir === 'Sudah'
                        ? `Telah Ditakzir${activeDetail.tazirBy ? ` (${activeDetail.tazirBy})` : ''}`
                        : 'Belum Ditakzir'}
                    </span>
                  </div>
                  {activeDetail.inputBy && (
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Petugas:</span>
                      <span className="font-semibold text-slate-700">{activeDetail.inputBy}</span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex justify-between items-center py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Status Kehadiran:</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                        STATUS_META[activeDetail.status]?.badge || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {STATUS_META[activeDetail.status]?.label || activeDetail.status}
                    </span>
                  </div>
                  {activeDetail.kelas && (
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Kelas:</span>
                      <span className="font-semibold text-slate-700">{activeDetail.kelas}</span>
                    </div>
                  )}
                </>
              )}

              {activeDetail.keterangan && (
                <div className="pt-1">
                  <span className="text-slate-500 font-medium block mb-1">Keterangan:</span>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 italic">
                    "{activeDetail.keterangan}"
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WaliAttendanceCalendar;
