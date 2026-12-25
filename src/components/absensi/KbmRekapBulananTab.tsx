import React from 'react';
import {
  Calendar,
  Users,
  Printer,
  Download,
  Search,
  ArrowUpDown,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import KbmMonthlyTrendChart from './KbmMonthlyTrendChart';
import { printKbmMonthlyRecapPdf } from '../../utils/printKbmPdf';
import { formatSantriName } from '../../utils/nameFormat';
import type {
  KbmStatus,
  KbmMonthlyStudentRecap,
  KbmDailyTrendPoint,
  KbmStatusDetailItem,
} from '../../services/kbmAbsensiService';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export type RekapSortBy = 'kelas_nama' | 'nama_asc' | 'nama_desc' | 'pct_desc' | 'pct_asc';

export interface KbmRekapBulananTabProps {
  rekapMonth: number;
  setRekapMonth: (m: number) => void;
  rekapYear: number;
  setRekapYear: (y: number) => void;
  rekapKelas: string;
  setRekapKelas: (k: string) => void;
  classList: string[];
  includeSickAndPermitAsAbsent: boolean;
  setIncludeSickAndPermitAsAbsent: (v: boolean) => void;
  monthlyRecap: {
    studentRecaps: KbmMonthlyStudentRecap[];
    totalEffectiveHours: number;
    totalActiveDays: number;
    holidaysCount: number;
    dailyTrends: KbmDailyTrendPoint[];
  };
  loadingRecap: boolean;
  searchRecap: string;
  setSearchRecap: (v: string) => void;
  rekapSortBy: RekapSortBy;
  setRekapSortBy: (v: RekapSortBy) => void;
  sortedFilteredRecaps: KbmMonthlyStudentRecap[];
  paginatedRecaps: KbmMonthlyStudentRecap[];
  rekapPage: number;
  setRekapPage: React.Dispatch<React.SetStateAction<number>>;
  totalRekapPages: number;
  pageSize: number;
  handleExportExcel: () => void;
  onOpenStatusDetail: (detail: {
    studentName: string;
    kelas: string;
    status: KbmStatus;
    items: KbmStatusDetailItem[];
  }) => void;
}

export default function KbmRekapBulananTab({
  rekapMonth,
  setRekapMonth,
  rekapYear,
  setRekapYear,
  rekapKelas,
  setRekapKelas,
  classList,
  includeSickAndPermitAsAbsent,
  setIncludeSickAndPermitAsAbsent,
  monthlyRecap,
  loadingRecap,
  searchRecap,
  setSearchRecap,
  rekapSortBy,
  setRekapSortBy,
  sortedFilteredRecaps,
  paginatedRecaps,
  rekapPage,
  setRekapPage,
  totalRekapPages,
  pageSize,
  handleExportExcel,
  onOpenStatusDetail,
}: KbmRekapBulananTabProps) {
  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* FILTER BAR BULAN, KELAS & TOGGLE S/I (POIN G) */}
      <div className="bg-gray-50/90 p-5 rounded-2xl border border-gray-200 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Bulan */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-xs">
            <Calendar className="w-4 h-4 text-emerald-800" />
            <span className="text-xs font-bold text-gray-500">Bulan:</span>
            <select
              value={rekapMonth}
              onChange={e => setRekapMonth(Number(e.target.value))}
              className="text-xs sm:text-sm font-bold text-gray-800 outline-none cursor-pointer bg-transparent"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
          </div>

          {/* Tahun */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-xs">
            <span className="text-xs font-bold text-gray-500">Tahun:</span>
            <select
              value={rekapYear}
              onChange={e => setRekapYear(Number(e.target.value))}
              className="text-xs sm:text-sm font-bold text-gray-800 outline-none cursor-pointer bg-transparent"
            >
              {[2025, 2026, 2027, 2028].map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {/* Kelas */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-xs">
            <Users className="w-4 h-4 text-emerald-800" />
            <span className="text-xs font-bold text-gray-500">Kelas:</span>
            <select
              value={rekapKelas}
              onChange={e => setRekapKelas(e.target.value)}
              className="text-xs sm:text-sm font-bold text-gray-800 outline-none cursor-pointer bg-transparent"
            >
              <option value="all">Semua Kelas</option>
              {classList.map(k => (
                <option key={k} value={k}>{k.toLowerCase().startsWith('kelas') ? k : `Kelas ${k}`}</option>
              ))}
            </select>
          </div>
        </div>

        {/* OPSI / TOGGLE POIN G: HITUNG SAKIT & IZIN SEBAGAI TIDAK HADIR */}
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2.5 bg-white px-3.5 py-2.5 rounded-xl border border-gray-200 shadow-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeSickAndPermitAsAbsent}
              onChange={e => setIncludeSickAndPermitAsAbsent(e.target.checked)}
              className="w-4 h-4 text-emerald-800 rounded focus:ring-emerald-500 cursor-pointer"
            />
            <div className="text-left">
              <p className="text-xs font-bold text-gray-800 leading-tight">
                Hitung Sakit &amp; Izin sebagai Tidak Hadir
              </p>
              <p className="text-[10px] text-gray-400 font-medium">
                {includeSickAndPermitAsAbsent ? 'S & I ikut mengurangi % kehadiran' : 'Hanya Alpha (A) yang mengurangi % kehadiran'}
              </p>
            </div>
          </label>

          <IconButton
            onClick={() => {
              printKbmMonthlyRecapPdf({
                monthName: MONTH_NAMES[rekapMonth - 1],
                year: rekapYear,
                selectedKelas: rekapKelas,
                recaps: sortedFilteredRecaps,
                totalActiveDays: monthlyRecap.totalActiveDays,
                totalEffectiveHours: monthlyRecap.totalEffectiveHours,
                holidaysCount: monthlyRecap.holidaysCount,
                includeSickAndPermitAsAbsent,
              });
            }}
            icon={<Printer className="w-4 h-4" />}
            label="Cetak Rekap Bulanan PDF (Modern & Elegan)"
            variant="sky"
            size="md"
          />

          <IconButton
            onClick={handleExportExcel}
            icon={<Download className="w-4 h-4" />}
            label="Export Excel (.xlsx)"
            title="Download laporan rekap bulanan format Excel (.xlsx)"
            variant="emerald"
            tooltip={true}
          />
        </div>
      </div>

      {/* GRAFIK TREND KEHADIRAN BULANAN (ITEM #23) */}
      <KbmMonthlyTrendChart
        dailyTrends={monthlyRecap.dailyTrends || []}
        monthLabel={`${MONTH_NAMES[rekapMonth - 1]} ${rekapYear}`}
      />

      {/* STATS KARTU REKAP BULANAN */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-emerald-50/60 border border-emerald-200/80 p-4 rounded-2xl">
          <span className="text-[11px] font-bold text-emerald-800 uppercase">Hari KBM Efektif</span>
          <p className="text-2xl font-black text-emerald-950 mt-1">
            {monthlyRecap.totalActiveDays} <span className="text-xs font-bold text-emerald-700">Hari</span>
          </p>
          <p className="text-[10px] text-emerald-600 mt-0.5">Sabtu s.d. Kamis aktif</p>
        </div>

        <div className="bg-teal-50/60 border border-teal-200/80 p-4 rounded-2xl">
          <span className="text-[11px] font-bold text-teal-800 uppercase">Total Jam Wajib KBM</span>
          <p className="text-2xl font-black text-teal-950 mt-1">
            {monthlyRecap.totalEffectiveHours} <span className="text-xs font-bold text-teal-700">Jam</span>
          </p>
          <p className="text-[10px] text-teal-600 mt-0.5">Jam efektif santri bulan ini</p>
        </div>

        <div className="bg-amber-50/60 border border-amber-200/80 p-4 rounded-2xl">
          <span className="text-[11px] font-bold text-amber-800 uppercase">Hari Libur / Off</span>
          <p className="text-2xl font-black text-amber-950 mt-1">
            {monthlyRecap.holidaysCount} <span className="text-xs font-bold text-amber-700">Hari</span>
          </p>
          <p className="text-[10px] text-amber-600 mt-0.5">Jumat rutin &amp; libur agenda</p>
        </div>

        <div className="bg-gray-50 border border-gray-200 p-4 rounded-2xl">
          <span className="text-[11px] font-bold text-gray-600 uppercase">Total Santri Direkap</span>
          <p className="text-2xl font-black text-gray-900 mt-1">
            {monthlyRecap.studentRecaps.length} <span className="text-xs font-bold text-gray-500">Siswa</span>
          </p>
          <p className="text-[10px] text-gray-500 mt-0.5">Kelas: {rekapKelas === 'all' ? 'Semua' : rekapKelas}</p>
        </div>
      </div>

      {/* SEARCH & SORT BAR REKAP (ITEMS #17 & #20) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari nama santri / NIS..."
              value={searchRecap}
              onChange={e => setSearchRecap(e.target.value)}
              className="ui-input !pl-9 !pr-4"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-white px-3 py-2 rounded-xl border border-gray-200 text-xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="font-bold text-slate-500">Urutkan:</span>
            <select
              value={rekapSortBy}
              onChange={e => setRekapSortBy(e.target.value as RekapSortBy)}
              aria-label="Urutkan Rekap Bulanan"
              className="font-extrabold text-slate-800 bg-transparent outline-none cursor-pointer"
            >
              <option value="kelas_nama">Kelas lalu Abjad</option>
              <option value="nama_asc">Nama (A – Z)</option>
              <option value="nama_desc">Nama (Z – A)</option>
              <option value="pct_desc">Persentase Tertinggi</option>
              <option value="pct_asc">Persentase Terendah</option>
            </select>
          </div>
        </div>
        <div className="text-[11px] text-gray-500 font-semibold">
          Tip: Klik angka <strong>H / T / S / I / A</strong> untuk melihat rincian tanggal &amp; jam.
        </div>
      </div>

      {/* TABEL REKAP BULANAN (5 STATUS KLIKABLE + PAGINASI 100 - ITEMS #15, #16, #19) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-700 font-bold border-b border-gray-200">
                <th className="py-3.5 px-3 w-12 text-center">No</th>
                <th className="py-3.5 px-4 min-w-[200px]">Nama Santri</th>
                <th className="py-3.5 px-3">Kelas</th>
                <th className="py-3.5 px-2.5 text-center text-emerald-800" title="Hadir Tepat Waktu">H</th>
                <th className="py-3.5 px-2.5 text-center text-violet-800" title="Terlambat">T</th>
                <th className="py-3.5 px-2.5 text-center text-amber-800" title="Sakit">S</th>
                <th className="py-3.5 px-2.5 text-center text-sky-800" title="Izin">I</th>
                <th className="py-3.5 px-2.5 text-center text-rose-800" title="Alpha">A</th>
                <th className="py-3.5 px-4 text-center min-w-[140px]">Persentase Kehadiran</th>
                <th className="py-3.5 px-3 text-center">Evaluasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loadingRecap ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-gray-500">
                    <div className="flex items-center justify-center gap-2">
                      <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />
                      <span>Menghitung rekap bulanan...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecaps.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-gray-400">
                    Tidak ada data rekap untuk bulan terpilih.
                  </td>
                </tr>
              ) : (
                paginatedRecaps.map((item, idx) => {
                  const pct = item.persentase_kehadiran;
                  const barColor = pct >= 85 ? 'bg-emerald-500' : pct >= 75 ? 'bg-amber-500' : 'bg-rose-500';
                  const badgeColor = pct >= 85 ? 'bg-emerald-100 text-emerald-800' : pct >= 75 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800';
                  const rowNum = (rekapPage - 1) * pageSize + idx + 1;

                  const openDetail = (st: KbmStatus) => {
                    onOpenStatusDetail({
                      studentName: formatSantriName(item.nama_lengkap),
                      kelas: item.kelas_utama,
                      status: st,
                      items: item.details_by_status?.[st] || [],
                    });
                  };

                  return (
                    <tr key={item.santri_id} className="hover:bg-emerald-50/20 transition-colors">
                      <td className="py-3 px-3 text-center text-gray-400 font-semibold">{rowNum}</td>
                      <td className="py-3 px-4 font-bold text-gray-900">
                        <span className="text-xs sm:text-sm font-extrabold text-gray-900 block">
                          {formatSantriName(item.nama_lengkap)}
                        </span>
                        {item.nis && <span className="text-[10px] text-gray-400 font-semibold">NIS: {item.nis}</span>}
                      </td>
                      <td className="py-3 px-3 text-gray-700 font-bold">{item.kelas_utama}</td>
                      <td className="py-2.5 px-2 text-center bg-emerald-50/30">
                        <button
                          type="button"
                          onClick={() => openDetail('H')}
                          title="Klik untuk melihat kapan saja Hadir Tepat Waktu (H)"
                          className="px-2 py-1 rounded-lg font-black text-emerald-700 hover:bg-emerald-100 underline decoration-dotted cursor-pointer transition"
                        >
                          {item.hadir}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center bg-violet-50/20">
                        <button
                          type="button"
                          onClick={() => openDetail('T')}
                          title="Klik untuk melihat kapan saja Terlambat (T)"
                          className="px-2 py-1 rounded-lg font-black text-violet-700 hover:bg-violet-100 underline decoration-dotted cursor-pointer transition"
                        >
                          {item.terlambat || 0}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => openDetail('S')}
                          title="Klik untuk melihat kapan saja Sakit (S)"
                          className="px-2 py-1 rounded-lg font-black text-amber-700 hover:bg-amber-100 underline decoration-dotted cursor-pointer transition"
                        >
                          {item.sakit}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => openDetail('I')}
                          title="Klik untuk melihat kapan saja Izin (I)"
                          className="px-2 py-1 rounded-lg font-black text-sky-700 hover:bg-sky-100 underline decoration-dotted cursor-pointer transition"
                        >
                          {item.izin}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-center bg-rose-50/30">
                        <button
                          type="button"
                          onClick={() => openDetail('A')}
                          title="Klik untuk melihat kapan saja Alpha (A)"
                          className="px-2 py-1 rounded-lg font-black text-rose-600 hover:bg-rose-100 underline decoration-dotted cursor-pointer transition"
                        >
                          {item.alpha}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex flex-col items-center gap-1">
                          <span className="text-xs font-black text-gray-900">{pct}%</span>
                          <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                            <div className={`${barColor} h-full rounded-full transition-all`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${badgeColor}`}>
                          {item.status_evaluasi}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi Rekap Bulanan 100/halaman */}
        {sortedFilteredRecaps.length > 0 && (
          <div className="bg-gray-50/80 px-4 py-3 border-t border-gray-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-semibold">
              Menampilkan {(rekapPage - 1) * pageSize + 1}–{Math.min(rekapPage * pageSize, sortedFilteredRecaps.length)} dari {sortedFilteredRecaps.length} santri (Hal {rekapPage}/{totalRekapPages})
            </span>
            {totalRekapPages > 1 && (
              <div className="flex items-center gap-1">
                <IconButton
                  onClick={() => setRekapPage(p => Math.max(1, p - 1))}
                  disabled={rekapPage <= 1}
                  icon={<ChevronLeft className="w-3.5 h-3.5" />}
                  label="Halaman Sebelumnya"
                  variant="gray"
                  size="sm"
                />
                <IconButton
                  onClick={() => setRekapPage(p => Math.min(totalRekapPages, p + 1))}
                  disabled={rekapPage >= totalRekapPages}
                  icon={<ChevronRight className="w-3.5 h-3.5" />}
                  label="Halaman Berikutnya"
                  variant="gray"
                  size="sm"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
