import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Users, Calendar, CalendarDays, Play, Edit3, Plus,
  Search, Sparkles, Clock, ChevronRight,
  ExternalLink, Layers, GraduationCap, BookOpen, UserCheck,
  DoorOpen, Settings, NotebookPen
} from 'lucide-react';
import { IconButtonLink } from '../common/IconButton';
import { supabase } from '../../lib/supabase';
import { 
  fetchJadwalSlots, 
  fetchTeacherAttendance 
} from '../../services/jadwalPelajaranService';
import { fetchDayAttendance, fetchAttendanceRange, extractKelasSortRank, formatDateString } from '../../services/kbmAbsensiService';
import { formatDateLongID, formatDateShortID } from '../../utils/dateFormat';
import { 
  type JadwalSlot, 
  type DayOfWeek,
  KBM_CLASSES,
  KBM_HOURS_DEF
} from '../../types/jadwal';
const LabelManagementModal = lazy(() => import('../common/LabelManagementModal'));

interface Props {
  userProfile?: any;
}

export default function DashboardSantriva({ userProfile }: Props) {
  const navigate = useNavigate();

  // Search input state
  const [searchQuery, setSearchQuery] = useState('');
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);

  // State Statistik
  const [santriStats, setSantriStats] = useState({
    totalAktif: 0,
    totalSantri: 0,
    loading: true
  });

  const [kbmStats, setKbmStats] = useState({
    totalHadir: 0,
    totalTerlambat: 0,
    totalSakit: 0,
    totalIzin: 0,
    totalAlfa: 0,
    totalTercatat: 0,
    persentaseHadir: 85,
    loading: true
  });

  // Data Grafik 2 Minggu Terakhir & Per Kelas (Items #27 & #28)
  const [twoWeekTrend, setTwoWeekTrend] = useState<Array<{
    tgl: string;
    label: string;
    pct: number;
    hadir: number;
    terlambat: number;
    sakit: number;
    izin: number;
    alpha: number;
    total: number;
  }>>([]);
  const [classAttendanceStats, setClassAttendanceStats] = useState<Array<{
    kelas: string;
    pct: number;
    hadir: number;
    total: number;
  }>>([]);
  const [loadingCharts, setLoadingCharts] = useState(true);

  const [guruStats, setGuruStats] = useState({
    totalTerjadwalHariIni: 0,
    totalJamHariIni: 0,
    hadirHariIni: 0,
    izinHariIni: 0,
    loading: true
  });

  const [todaySlots, setTodaySlots] = useState<JadwalSlot[]>([]);

  // Tentukan nama hari ini dalam format pesantren (Sabtu s.d. Kamis)
  const todayDayName = useMemo<DayOfWeek>(() => {
    const days: string[] = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const d = days[new Date().getDay()];
    if (d === 'Jumat') return 'Sabtu'; // Pada hari Jumat (libur pesantren), preview Sabtu
    return d as DayOfWeek;
  }, []);

  const todayStr = useMemo(() => {
    return formatDateString(new Date());
  }, []);

  // 1. Load Santri Stats
  useEffect(() => {
    async function loadSantriData() {
      try {
        const { data, error } = await supabase
          .from('santri')
          .select('id, status');

        if (!error && data) {
          const aktif = data.filter(s => {
            if (!s.status) return true;
            const st = s.status.toLowerCase();
            return !st.includes('alumni') && !st.includes('lulus') && !st.includes('keluar') && !st.includes('mutasi');
          });

          setSantriStats({
            totalAktif: aktif.length,
            totalSantri: data.length,
            loading: false
          });
        } else {
          if (error) console.warn('Gagal load santri stats:', error.message);
          setSantriStats(prev => ({ ...prev, loading: false }));
        }
      } catch (e) {
        console.warn('Gagal load santri stats:', e);
        setSantriStats(prev => ({ ...prev, loading: false }));
      }
    }
    loadSantriData();
  }, []);

  // 2. Load KBM Attendance Stats Hari Ini
  useEffect(() => {
    async function loadKbmData() {
      try {
        const records = await fetchDayAttendance(todayStr);
        const recordList = Object.values(records);
        if (recordList.length > 0) {
          const hadir = recordList.filter(r => r.status === 'H').length;
          const terlambat = recordList.filter(r => r.status === 'T').length;
          const sakit = recordList.filter(r => r.status === 'S').length;
          const izin = recordList.filter(r => r.status === 'I').length;
          const alfa = recordList.filter(r => r.status === 'A').length;
          const total = hadir + terlambat + sakit + izin + alfa;
          const pct = total > 0 ? Math.round(((hadir + terlambat) / total) * 100) : 0;
          setKbmStats({
            totalHadir: hadir,
            totalTerlambat: terlambat,
            totalSakit: sakit,
            totalIzin: izin,
            totalAlfa: alfa,
            totalTercatat: total,
            persentaseHadir: pct,
            loading: false
          });
        } else {
          setKbmStats({
            totalHadir: 0,
            totalTerlambat: 0,
            totalSakit: 0,
            totalIzin: 0,
            totalAlfa: 0,
            totalTercatat: 0,
            persentaseHadir: 0,
            loading: false
          });
        }
      } catch {
        setKbmStats(prev => ({ ...prev, loading: false }));
      }
    }
    loadKbmData();
  }, [todayStr]);

  // 2b. Load Trend Kehadiran 2 Minggu Terakhir & Per Kelas (Items #27 & #28)
  useEffect(() => {
    let active = true;
    async function loadTwoWeekAndClassCharts() {
      setLoadingCharts(true);
      try {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 13);
        const startStr = formatDateString(start);
        const endStr = formatDateString(end);

        const records = await fetchAttendanceRange(startStr, endStr);
        if (!active) return;

        // 1. Trend harian 14 hari terakhir (seluruh santri & seluruh kelas)
        const byDate: Record<string, { hadir: number; terlambat: number; sakit: number; izin: number; alpha: number }> = {};
        const byClass: Record<string, { hadir: number; total: number }> = {};

        records.forEach(r => {
          if (!byDate[r.tgl]) byDate[r.tgl] = { hadir: 0, terlambat: 0, sakit: 0, izin: 0, alpha: 0 };
          if (r.status === 'H') byDate[r.tgl].hadir++;
          else if (r.status === 'T') byDate[r.tgl].terlambat++;
          else if (r.status === 'S') byDate[r.tgl].sakit++;
          else if (r.status === 'I') byDate[r.tgl].izin++;
          else if (r.status === 'A') byDate[r.tgl].alpha++;

          const cls = (r.kelas || '').trim();
          if (cls && cls !== 'Tanpa Kelas') {
            if (!byClass[cls]) byClass[cls] = { hadir: 0, total: 0 };
            byClass[cls].total++;
            if (r.status === 'H' || r.status === 'T') byClass[cls].hadir++;
          }
        });

        const days14: typeof twoWeekTrend = [];
        for (let i = 13; i >= 0; i--) {
          const d = new Date();
          d.setDate(end.getDate() - i);
          const iso = formatDateString(d);
          const bucket = byDate[iso] || { hadir: 0, terlambat: 0, sakit: 0, izin: 0, alpha: 0 };
          const total = bucket.hadir + bucket.terlambat + bucket.sakit + bucket.izin + bucket.alpha;
          const pct = total > 0 ? Math.round(((bucket.hadir + bucket.terlambat) / total) * 100) : 0;
          days14.push({
            tgl: iso,
            label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
            pct,
            ...bucket,
            total
          });
        }
        setTwoWeekTrend(days14);

        const classArr = Object.entries(byClass)
          .map(([kelas, val]) => ({
            kelas,
            pct: val.total > 0 ? Math.round((val.hadir / val.total) * 100) : 0,
            hadir: val.hadir,
            total: val.total
          }))
          .sort((a, b) => extractKelasSortRank(a.kelas) - extractKelasSortRank(b.kelas) || a.kelas.localeCompare(b.kelas));
        setClassAttendanceStats(classArr);
      } catch (err) {
        console.warn('Gagal load grafik 2 minggu / per kelas:', err);
      } finally {
        if (active) setLoadingCharts(false);
      }
    }
    loadTwoWeekAndClassCharts();
    return () => { active = false; };
  }, [todayStr]);

  // 3. Load Guru & Jadwal Hari Ini
  useEffect(() => {
    async function loadGuruJadwal() {
      try {
        const [allSlots, attendance] = await Promise.all([
          fetchJadwalSlots(),
          fetchTeacherAttendance(todayStr)
        ]);

        // Filter slot hari ini
        const forToday = allSlots.filter(s => s.hari === todayDayName);
        setTodaySlots(forToday);

        // Hitung guru terjadwal hari ini (fetchTeacherAttendance mengembalikan AbsensiGuruRecord[])
        const scheduledTeacherCodes = new Set(forToday.map(s => s.kode_guru).filter(Boolean));
        const attByTeacher = new Map<string, string[]>();
        (Array.isArray(attendance) ? attendance : []).forEach(rec => {
          if (!rec.kode_guru) return;
          const list = attByTeacher.get(rec.kode_guru) || [];
          list.push(rec.status_kehadiran);
          attByTeacher.set(rec.kode_guru, list);
        });

        let hadir = 0;
        let izin = 0;

        scheduledTeacherCodes.forEach(code => {
          const statuses = attByTeacher.get(code) || [];
          if (statuses.some(st => st === 'Hadir')) hadir++;
          else if (statuses.some(st => st === 'Izin' || st === 'Sakit')) izin++;
        });

        setGuruStats({
          totalTerjadwalHariIni: scheduledTeacherCodes.size,
          totalJamHariIni: forToday.length,
          hadirHariIni: hadir,
          izinHariIni: izin,
          loading: false
        });
      } catch (e) {
        console.warn('Gagal load guru jadwal stats:', e);
        setGuruStats(prev => ({ ...prev, loading: false }));
      }
    }
    loadGuruJadwal();
  }, [todayDayName, todayStr]);

  const userName = userProfile?.nama_lengkap || userProfile?.nickname || 'Pengurus';

  // Perhitungan persentase komposisi riil (0% jika belum ada presensi hari ini)
  const totalStudentsInPie = kbmStats.totalTercatat;
  const pctHadir = totalStudentsInPie > 0 ? Math.round((kbmStats.totalHadir / totalStudentsInPie) * 100) : 0;
  const pctTerlambat = totalStudentsInPie > 0 ? Math.round((kbmStats.totalTerlambat / totalStudentsInPie) * 100) : 0;
  const pctSakit = totalStudentsInPie > 0 ? Math.round((kbmStats.totalSakit / totalStudentsInPie) * 100) : 0;
  const pctIzin = totalStudentsInPie > 0 ? Math.round((kbmStats.totalIzin / totalStudentsInPie) * 100) : 0;
  const pctAlfa = kbmStats.totalTercatat > 0 ? Math.max(0, 100 - pctHadir - pctTerlambat - pctSakit - pctIzin) : 0;


  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/santri?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const todayLabel = formatDateLongID(new Date(), { withWeekday: true });

  // Segmen donut (pathLength = 100)
  const donutSegments = [
    { key: 'hadir', pct: pctHadir, stroke: '#059669' },
    { key: 'terlambat', pct: pctTerlambat, stroke: '#7c3aed' },
    { key: 'sakit', pct: pctSakit, stroke: '#f59e0b' },
    { key: 'izin', pct: pctIzin, stroke: '#0ea5e9' },
    { key: 'alfa', pct: pctAlfa, stroke: '#f43f5e' }
  ];
  let donutCursor = 0;
  const donutRendered = donutSegments.map(seg => {
    const start = donutCursor;
    donutCursor += seg.pct;
    return { ...seg, start };
  });

  const legendItems = [
    { label: 'Hadir (H)', pct: pctHadir, count: kbmStats.totalHadir, dot: 'bg-emerald-600' },
    { label: 'Terlambat (T)', pct: pctTerlambat, count: kbmStats.totalTerlambat, dot: 'bg-violet-600' },
    { label: 'Sakit (S)', pct: pctSakit, count: kbmStats.totalSakit, dot: 'bg-amber-500' },
    { label: 'Izin (I)', pct: pctIzin, count: kbmStats.totalIzin, dot: 'bg-sky-500' },
    { label: 'Alpha (A)', pct: pctAlfa, count: kbmStats.totalAlfa, dot: 'bg-rose-500' }
  ];

  const userPerms: string[] = userProfile?.master_role?.permissions || [];
  const hasPerm = (p: string) => userPerms.includes(p);

  const shortcuts = [
    { to: '/santri', label: 'Data Santri', desc: 'Buku induk santri', icon: BookOpen, tone: 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100', show: hasPerm('akses_induk') },
    { to: '/presensi-guru', label: 'Presensi Guru', desc: 'Kehadiran dewan guru', icon: UserCheck, tone: 'bg-amber-50 text-amber-700 group-hover:bg-amber-100', show: hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal') },
    { to: '/perizinan', label: 'Perizinan', desc: 'Izin keluar & pulang', icon: DoorOpen, tone: 'bg-sky-50 text-sky-700 group-hover:bg-sky-100', show: hasPerm('akses_induk') || hasPerm('akses_takziran') },
    { to: '/pengaturan', label: 'Pengaturan', desc: 'Akun & aplikasi', icon: Settings, tone: 'bg-slate-100 text-slate-600 group-hover:bg-slate-200', show: hasPerm('kelola_pengguna') }
  ].filter(s => s.show);

  const skeleton = <span className="ui-skeleton inline-block h-8 w-16 align-middle" />;

  return (
    <div className="ui-page page-enter">

      {/* ========================================================= */}
      {/* HERO SAMBUTAN KOMPAK + PENCARIAN + AKSI CEPAT             */}
      {/* ========================================================= */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 px-4 py-3.5 sm:px-5 sm:py-4 shadow-md border border-emerald-800/60">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-emerald-500/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-14 right-1/3 h-36 w-36 rounded-full bg-amber-400/10 blur-2xl" />

        <div className="relative z-10 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-amber-300 ring-1 ring-white/20">
              <GraduationCap className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-black leading-tight tracking-tight text-white truncate">
                  Assalamu'alaikum, {userName}
                </h2>
                <span className="inline-flex items-center rounded-full bg-amber-400/20 border border-amber-300/30 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                  Semester Genap • 2026/2027
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-emerald-100/85 truncate">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-amber-300/90" />
                <span className="truncate">{todayLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <form onSubmit={handleGlobalSearch} className="relative flex-1 lg:w-72 lg:flex-none" role="search">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-200/80" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari santri di Buku Induk..."
                aria-label="Cari santri di Buku Induk"
                className="w-full rounded-xl border border-white/20 bg-white/10 py-2 pl-9 pr-3 text-xs font-medium text-white placeholder:text-emerald-200/75 outline-none backdrop-blur-xs focus:border-amber-300/60 focus:bg-white/15 transition"
              />
            </form>
            <IconButtonLink
              to="/absensi"
              variant="amber"
              size="md"
              label="Mulai Absensi Kelas"
              icon={<Play className="h-4 w-4 fill-current" />}
            />
            <IconButtonLink
              to="/takziran"
              variant="gray"
              size="md"
              label="Absensi & Takziran"
              icon={<Edit3 className="h-4 w-4" />}
            />
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* KARTU STATISTIK KOMPAK                                    */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">

        {/* Total Santri Aktif */}
        <Link
          to="/santri?status=Aktif"
          title="Buka Buku Induk Santri (Hanya Santri Aktif)"
          className="ui-card ui-card-hover group flex flex-col justify-between p-4 focus-visible:ring-4 focus-visible:ring-emerald-500/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Santri</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black tabular-nums text-slate-900">
              {santriStats.loading ? skeleton : santriStats.totalAktif}
            </div>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              Santri aktif terdaftar
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>

        {/* Data Kelas */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setIsLabelModalOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsLabelModalOpen(true); } }}
          title="Klik untuk membuka Manajemen Label & Kelas Santri"
          aria-label="Buka Manajemen Label dan Kelas Santri"
          className="ui-card ui-card-hover group flex cursor-pointer flex-col justify-between p-4 text-left outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Data Kelas</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black tabular-nums text-slate-900">{KBM_CLASSES.length}</div>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-amber-700">
              Rombongan belajar (VII - XII)
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>

        {/* Kehadiran */}
        <Link
          to="/absensi"
          className="ui-card ui-card-hover group flex flex-col justify-between p-4 focus-visible:ring-4 focus-visible:ring-emerald-500/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Kehadiran</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black tabular-nums text-slate-900">{pctHadir}%</div>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
              Presensi KBM hari ini
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>

        {/* Jurnal Mengajar */}
        <Link
          to="/presensi-guru"
          className="ui-card ui-card-hover group flex flex-col justify-between p-4 focus-visible:ring-4 focus-visible:ring-emerald-500/20"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Jurnal Mengajar</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black tabular-nums text-slate-900">
              {guruStats.loading ? skeleton : guruStats.totalJamHariIni}
            </div>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-sky-700">
              {guruStats.totalTerjadwalHariIni} guru terjadwal hari ini
              <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
        </Link>

      </div>

      {/* ========================================================= */}
      {/* PANEL ANALISIS: GRAFIK & KOMPOSISI                        */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

        {/* Grafik Trend Kehadiran 2 Minggu Terakhir (Seluruh Kelas - Item #27) */}
        <div className="ui-card space-y-4 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Trend Kehadiran 2 Minggu Terakhir</h3>
              <p className="mt-0.5 text-xs text-slate-500">Seluruh santri seluruh kelas (14 hari terakhir)</p>
            </div>
            <span className="ui-badge ui-badge-emerald shrink-0">14 Hari</span>
          </div>

          {loadingCharts ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">Memuat grafik trend 14 hari...</div>
          ) : twoWeekTrend.every(d => d.total === 0) ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 gap-2">
              <p className="text-sm font-bold text-slate-700">Belum ada presensi KBM dalam 14 hari terakhir</p>
              <p className="text-xs text-slate-600 max-w-xs">Grafik trend otomatis terisi saat presensi KBM diinput.</p>
              <Link to="/absensi" className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 hover:text-emerald-950 underline">
                Buka Absensi KBM Kelas
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="flex h-52 min-w-[420px] items-end justify-between gap-1.5 px-1 pt-4">
                {twoWeekTrend.map(item => {
                  const isToday = item.tgl === todayStr;
                  const barTone = item.total === 0
                    ? 'bg-slate-200'
                    : item.pct >= 85
                    ? (isToday ? 'bg-emerald-600' : 'bg-emerald-400 group-hover:bg-emerald-500')
                    : item.pct >= 75
                    ? 'bg-amber-400 group-hover:bg-amber-500'
                    : 'bg-rose-400 group-hover:bg-rose-500';
                  return (
                    <div
                      key={item.tgl}
                      title={`${formatDateShortID(item.tgl)}: ${item.pct}% (H:${item.hadir}, T:${item.terlambat}, S:${item.sakit}, I:${item.izin}, A:${item.alpha})`}
                      className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                    >
                      <span className={`text-[9.5px] font-bold tabular-nums ${isToday ? 'text-emerald-800' : 'text-slate-500'}`}>
                        {item.total > 0 ? `${item.pct}%` : '-'}
                      </span>
                      <div className="flex h-full w-full max-w-[26px] items-end overflow-hidden rounded-full bg-slate-100 p-0.5">
                        <div
                          style={{ height: `${item.total > 0 ? Math.max(item.pct, 6) : 0}%` }}
                          className={`w-full rounded-full transition-all duration-700 ease-out ${barTone}`}
                        />
                      </div>
                      <span className={`text-[9.5px] tabular-nums ${isToday ? 'font-black text-emerald-800' : 'font-medium text-slate-500'}`}>
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Komposisi Kehadiran */}
        <div className="ui-card space-y-4 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">Komposisi Kehadiran Santri</h3>
              <p className="mt-0.5 text-xs text-slate-500">Akumulasi hadir, sakit, izin & alfa</p>
            </div>
            <Link
              to="/absensi"
              className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 hover:text-emerald-800"
            >
              Detail
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-col items-center justify-around gap-6 pt-2 sm:flex-row">
            {/* Donut */}
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100" role="img" aria-label={`Kehadiran ${pctHadir} persen`}>
                <circle cx="50" cy="50" r="45" fill="transparent" stroke="#F1F5F9" strokeWidth="10" />
                {donutRendered.filter(seg => seg.pct > 0).map(seg => (
                  <circle
                    key={seg.key}
                    cx="50"
                    cy="50"
                    r="45"
                    fill="transparent"
                    stroke={seg.stroke}
                    strokeWidth="10"
                    pathLength={100}
                    strokeDasharray={`${seg.pct} ${100 - seg.pct}`}
                    strokeDashoffset={-seg.start}
                    className="transition-all duration-1000 ease-out"
                  />
                ))}
              </svg>

              <div className="absolute flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold tabular-nums text-slate-900">{pctHadir}%</span>
                <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Hadir</span>
              </div>
            </div>

            {/* Legenda */}
            <div className="w-full space-y-2 text-xs sm:w-60">
              {legendItems.map(item => (
                <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${item.dot}`} />
                    <span className="font-semibold text-slate-700">{item.label}</span>
                  </div>
                  <span className="font-bold tabular-nums text-slate-900">
                    {item.pct}% <span className="font-medium text-slate-500">({item.count})</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* ========================================================= */}
      {/* GRAFIK KEHADIRAN PER KELAS (14 HARI TERAKHIR - ITEM #28)  */}
      {/* ========================================================= */}
      <div className="ui-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Grafik Kehadiran Per Kelas</h3>
            <p className="mt-0.5 text-xs text-slate-500">Perbandingan persentase kehadiran KBM setiap kelas (14 hari terakhir)</p>
          </div>
          <Link
            to="/absensi"
            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Buka Rekap KBM
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loadingCharts ? (
          <div className="py-8 text-center text-xs text-slate-400">Memuat grafik kehadiran per kelas...</div>
        ) : classAttendanceStats.length === 0 ? (
          <div className="py-8 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
            Belum ada data absensi per kelas dalam 14 hari terakhir.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {classAttendanceStats.map(cls => {
              const barColor =
                cls.pct >= 85 ? 'bg-emerald-600' : cls.pct >= 75 ? 'bg-amber-500' : 'bg-rose-500';
              const textColor =
                cls.pct >= 85 ? 'text-emerald-800' : cls.pct >= 75 ? 'text-amber-800' : 'text-rose-700';
              return (
                <div key={cls.kelas} className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-slate-800 truncate">{cls.kelas}</span>
                    <span className={`font-black tabular-nums ${textColor}`}>{cls.pct}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${cls.pct}%` }}
                      className={`h-full rounded-full transition-all duration-700 ${barColor}`}
                    />
                  </div>
                  <p className="text-[10px] text-slate-500 font-medium">
                    {cls.hadir} dari {cls.total} jam tercatat hadir/terlambat
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* JADWAL KBM HARI INI & PINTASAN                            */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

        {/* Jadwal Hari Ini */}
        <div className="ui-card min-w-0 space-y-3.5 p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <Calendar className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-slate-900">Jadwal KBM Hari Ini</h3>
                <p className="text-xs text-slate-500">Hari {todayDayName}</p>
              </div>
            </div>
            <Link
              to="/jadwal"
              className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 hover:text-emerald-800"
            >
              Matriks lengkap
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          {todaySlots.length === 0 ? (
            <div className="ui-empty">
              <Calendar className="h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">Belum ada jadwal untuk hari ini</p>
              <p className="text-xs text-slate-500">Jadwal akan tampil di sini setelah matriks pelajaran diisi.</p>
            </div>
          ) : (
          <div className="max-h-[520px] overflow-auto rounded-xl border border-slate-200/80">
            <table className="w-full border-collapse text-center text-xs">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 font-semibold text-slate-600">
                  <th className="sticky left-0 z-20 w-24 min-w-[96px] border-b border-r border-slate-200 bg-slate-50 p-2.5 text-left">Waktu</th>
                  {KBM_CLASSES.map(cls => (
                    <th key={cls} className="min-w-[110px] border-b border-slate-200 p-2.5 whitespace-nowrap">
                      {cls}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {KBM_HOURS_DEF.map(hour => (
                  <tr key={hour.jam_ke} className="transition-colors hover:bg-emerald-50/30">
                    <td className="sticky left-0 z-10 border-r border-slate-100 bg-slate-50/95 p-2.5 text-left">
                      <div className="font-bold text-slate-800">Jam {hour.jam_ke}</div>
                      <div className="text-[11px] font-normal text-slate-500">{hour.waktu}</div>
                    </td>
                    {KBM_CLASSES.map(cls => {
                      const slot = todaySlots.find(s => s.jam_ke === hour.jam_ke && s.kelas === cls);
                      return (
                        <td
                          key={cls}
                          className={`p-2 ${slot?.is_kbm_bersama ? 'bg-emerald-50/70' : ''}`}
                        >
                          {slot ? (
                            <div className="space-y-0.5">
                              <span className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                slot.is_kbm_bersama ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-900'
                              }`}>
                                {slot.kode_slot}
                              </span>
                              <div className="mx-auto max-w-[96px] truncate text-xs font-semibold text-slate-800" title={slot.nama_mapel}>
                                {slot.nama_mapel}
                              </div>
                              <div className="mx-auto max-w-[96px] truncate text-[11px] text-slate-500" title={slot.nama_guru}>
                                {slot.nama_guru}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-300">–</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </div>

        {/* Jurnal & Pintasan */}
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-2xl border border-amber-200/70 bg-gradient-to-br from-amber-50 to-white p-4 sm:p-5 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <NotebookPen className="h-5 w-5" />
                </div>
                <h4 className="text-base font-bold text-slate-900">Jurnal Hari Ini</h4>
                <p className="text-sm leading-relaxed text-slate-600">
                  Catat aktivitas KBM kelas, presensi santri, dan materi pembelajaran dengan cepat dan rapi.
                </p>
              </div>
              <IconButtonLink
                to="/absensi"
                variant="amber"
                size="lg"
                label="Isi Jurnal Cepat"
                icon={<Plus className="h-5 w-5" />}
              />
            </div>
          </div>

          <div className="ui-card space-y-3 p-5">
            <h4 className="text-sm font-bold text-slate-900">Pintasan Menu</h4>
            <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {shortcuts.map(item => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group flex min-h-[48px] items-center gap-3 rounded-xl border border-slate-200/80 bg-white p-2.5 transition hover:border-emerald-300 hover:shadow-soft focus-visible:ring-4 focus-visible:ring-emerald-500/15 outline-none"
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${item.tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-800">{item.label}</span>
                      <span className="block truncate text-[11px] text-slate-500">{item.desc}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

      </div>

      {/* Popup Manajemen Label & Kelas Santri (Lazy-Loaded) */}
      {isLabelModalOpen && (
        <Suspense fallback={null}>
          <LabelManagementModal
            isOpen={isLabelModalOpen}
            onClose={() => setIsLabelModalOpen(false)}
          />
        </Suspense>
      )}

    </div>
  );
}
