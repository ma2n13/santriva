import React, { useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from 'react';
import {
  Calendar, Clock, Users, CheckSquare, Info, Settings, Layers, CalendarX,
  CalendarCheck, Search, FileSpreadsheet,
  GraduationCap, RefreshCw, CheckCircle2, BookOpen, Camera,
  Save, Printer, ChevronLeft, ChevronRight, UserCheck, AlertTriangle
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { formatSantriName } from '../../utils/nameFormat';
import { hasAnyRole } from '../../utils/roleUtils';
import { printKbmDailyPdf } from '../../utils/printKbmPdf';
import { sanitizeSpreadsheetCell } from '../../utils/security';
import { IndoDateInput } from '../common/IndoDateInput';
import { useActiveLabels, isLabelActive, sortLabels } from '../../services/labelService';
import type { Santri, Pengguna } from '../../types';
import {
  KBM_HOURS,
  KBM_STATUS_LIST,
  STATUS_META,
  type KbmStatus,
  type KbmRecord,
  type KbmDayAgenda,
  type KbmStudentSplit,
  type KbmMonthlyStudentRecap,
  type KbmDailyTrendPoint,
  type KbmStatusDetailItem,
  hasValidKelasTag7To12,
  extractKelasSortRank,
  getIndonesianDayName,
  formatDateString,
  fetchDayAgenda,
  saveDayAgenda,
  fetchAllAgendasMonth,
  fetchAllStudentSplits,
  saveStudentSplit,
  deleteStudentSplit,
  getStudentClassForHour,
  fetchDayAttendance,
  saveAttendanceRecords,
  calculateMonthlyRecap
} from '../../services/kbmAbsensiService';
import { IconButton } from '../common/IconButton';
import { getLocalJadwalSlots } from '../../services/jadwalPelajaranService';
const KbmOcrModal = lazy(() =>
  import('./KbmOcrModal').then(m => ({ default: m.KbmOcrModal }))
);
const KbmRekapBulananTab = lazy(() => import('./KbmRekapBulananTab'));
const KbmSplitTab = lazy(() =>
  import('./KbmSplitAgendaTabs').then(m => ({ default: m.KbmSplitTab }))
);
const KbmAgendaTab = lazy(() =>
  import('./KbmSplitAgendaTabs').then(m => ({ default: m.KbmAgendaTab }))
);
const KbmAgendaModal = lazy(() =>
  import('./KbmAbsensiModals').then(m => ({ default: m.KbmAgendaModal }))
);
const KbmSplitModal = lazy(() =>
  import('./KbmAbsensiModals').then(m => ({ default: m.KbmSplitModal }))
);
const KbmStudentDetailModal = lazy(() =>
  import('./KbmAbsensiModals').then(m => ({ default: m.KbmStudentDetailModal }))
);
const KbmSaveScopeModal = lazy(() =>
  import('./KbmAbsensiModals').then(m => ({ default: m.KbmSaveScopeModal }))
);
const KbmInputterInfoModal = lazy(() =>
  import('./KbmAbsensiModals').then(m => ({ default: m.KbmInputterInfoModal }))
);
const KbmStatusDetailModal = lazy(() =>
  import('./KbmAbsensiModals').then(m => ({ default: m.KbmStatusDetailModal }))
);

interface Props {
  currentUser?: Pengguna | null;
}

export default function KbmAbsensiDashboard({ currentUser }: Props) {
  // Tabs: 'presensi' | 'rekap' | 'split' | 'agenda'
  const [activeTab, setActiveTab] = useState<'presensi' | 'rekap' | 'split' | 'agenda'>('presensi');

  // Master Santri Data
  const [santriList, setSantriList] = useState<Santri[]>([]);
  const [loadingSantri, setLoadingSantri] = useState(true);

  // Tab 1: Presensi Harian State
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateString(new Date()));
  const [selectedKelas, setSelectedKelas] = useState<string>('all');
  const [dayAgenda, setDayAgenda] = useState<KbmDayAgenda | null>(null);
  const [attendanceRecords, setAttendanceRecords] = useState<Record<string, KbmRecord>>({});
  const [studentSplits, setStudentSplits] = useState<Record<string, KbmStudentSplit>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [isSavedInDb, setIsSavedInDb] = useState<boolean>(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [isOcrModalOpen, setIsOcrModalOpen] = useState<boolean>(false);
  const [dailySearch, setDailySearch] = useState<string>('');
  const [dailyPage, setDailyPage] = useState<number>(1);
  const [modifiedHours, setModifiedHours] = useState<number[]>([]);
  const [isSaveScopeModalOpen, setIsSaveScopeModalOpen] = useState<boolean>(false);
  const [isInputterInfoOpen, setIsInputterInfoOpen] = useState<boolean>(false);

  // Hook label aktif tersinkronisasi terpusat dengan Manajemen Label & Kelas
  const { labels: activeLabels } = useActiveLabels();

  // Tab 2: Rekap Bulanan State
  const [rekapYear, setRekapYear] = useState<number>(() => new Date().getFullYear());
  const [rekapMonth, setRekapMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [rekapKelas, setRekapKelas] = useState<string>('all');
  const [includeSickAndPermitAsAbsent, setIncludeSickAndPermitAsAbsent] = useState<boolean>(false);
  const [monthlyRecap, setMonthlyRecap] = useState<{
    studentRecaps: KbmMonthlyStudentRecap[];
    totalEffectiveHours: number;
    totalActiveDays: number;
    holidaysCount: number;
    dailyTrends: KbmDailyTrendPoint[];
  }>({
    studentRecaps: [],
    totalEffectiveHours: 0,
    totalActiveDays: 0,
    holidaysCount: 0,
    dailyTrends: []
  });
  const [loadingRecap, setLoadingRecap] = useState(false);
  const [searchRecap, setSearchRecap] = useState('');
  const deferredSearchRecap = useDeferredValue(searchRecap);
  const [rekapSortBy, setRekapSortBy] = useState<'kelas_nama' | 'nama_asc' | 'nama_desc' | 'pct_desc' | 'pct_asc'>('kelas_nama');
  const [rekapPage, setRekapPage] = useState<number>(1);
  const [statusDetailModal, setStatusDetailModal] = useState<{
    studentName: string;
    kelas: string;
    status: KbmStatus;
    items: KbmStatusDetailItem[];
  } | null>(null);

  const PAGE_SIZE = 100;

  // Tab 1: Detail & Edit Kelas Santri Modal State (Poin 3)
  const [selectedStudentForDetail, setSelectedStudentForDetail] = useState<Santri | null>(null);
  const [detailIsSplit, setDetailIsSplit] = useState(false);
  const [detailKelas14, setDetailKelas14] = useState('');
  const [detailKelas57, setDetailKelas57] = useState('');
  const [savingDetailSplit, setSavingDetailSplit] = useState(false);

  // Tab 3: Pembagian Kelas State (Jam 1-4 vs 5-7)
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<KbmStudentSplit | null>(null);
  const [splitSantriId, setSplitSantriId] = useState('');
  const [splitKelas14, setSplitKelas14] = useState('');
  const [splitKelas57, setSplitKelas57] = useState('');
  const [splitSearchText, setSplitSearchText] = useState('');
  const [searchSplit, setSearchSplit] = useState('');

  // Tab 4: Agenda Hari State
  const [isAgendaModalOpen, setIsAgendaModalOpen] = useState(false);
  const [agendaFormDate, setAgendaFormDate] = useState(selectedDate);
  const [agendaFormStatus, setAgendaFormStatus] = useState<'normal' | 'libur' | 'khusus'>('normal');
  const [agendaFormHours, setAgendaFormHours] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [agendaFormDesc, setAgendaFormDesc] = useState('');
  const [agendasMonthMap, setAgendasMonthMap] = useState<Record<string, KbmDayAgenda>>({});

  // Helper untuk menentukan apakah santri berstatus aktif (bukan alumni/keluar)
  const isSantriActive = (s: Santri) => {
    if (!s.status) return true;
    const st = s.status.toLowerCase();
    if (st.includes('alumni') || st.includes('lulus') || st.includes('keluar') || st.includes('mutasi') || st.includes('nonaktif')) {
      return false;
    }
    return true;
  };

  // Helper pencocokan kelas fleksibel (contoh: '7', 'Kelas 7', 'VII')
  const matchClass = (studentClass?: string | null, targetClass?: string | null) => {
    if (!studentClass || !targetClass) return false;
    if (studentClass === targetClass) return true;
    const norm = (c: string) => c.toLowerCase()
      .replace(/kelas|\s+/g, '')
      .replace('viii', '8')
      .replace('vii', '7')
      .replace('xii', '12')
      .replace('xi', '11')
      .replace('ix', '9')
      .replace('x', '10');
    return norm(studentClass) === norm(targetClass);
  };

  // Helper pencocokan kelas dan label fleksibel (termasuk tag sub-kelas seperti 9A, 9B, dan PUTRI)
  const doesStudentMatchClassOrLabel = (s: Santri, targetLabel: string) => {
    if (targetLabel === 'all') return true;

    // A. Cek split lintas jam
    const split = studentSplits[s.id];
    if (split) {
      if (matchClass(split.kelas_jam_1_4, targetLabel) || matchClass(split.kelas_jam_5_7, targetLabel)) return true;
    }

    // B. Cek kolom kelas langsung
    if (matchClass(s.kelas, targetLabel)) return true;

    // C. Cek tags / label santri (dari santri-bayar atau Buku Induk)
    const sTag = (s as any).tag;
    if (sTag) {
      const tags = String(sTag).split(',').map(t => t.trim().toLowerCase());
      const targetLower = targetLabel.trim().toLowerCase();
      // Cocok langsung
      if (tags.includes(targetLower)) return true;
      // Cocok lewat matchClass
      if (tags.some(t => matchClass(t, targetLabel))) return true;

      // Jika target adalah grup tingkat (cth 'Kelas 9' atau '9'), cocokkan sub-label seperti 'Kelas 9A', 'Kelas 9B'
      const normTarget = targetLower.replace(/kelas|\s+/g, '');
      if (['7', '8', '9', '10', '11', '12'].includes(normTarget)) {
        if (tags.some(t => {
          const normT = t.replace(/kelas|\s+/g, '');
          return normT.startsWith(normTarget);
        })) return true;
      }
    }

    // D. Cek asrama jika target adalah nama asrama / kamar
    if (s.asrama && s.asrama.trim().toLowerCase() === targetLabel.trim().toLowerCase()) {
      return true;
    }

    return false;
  };

  // 1. Fetch Master Santri dengan Pagination Menyeluruh & Integrasi Tag Kelas
  useEffect(() => {
    async function loadSantri() {
      setLoadingSantri(true);
      try {
        let allData: Santri[] = [];
        let page = 0;
        const limit = 1000;
        let hasMore = true;

        // Ambil data santri lokal dan data tag santri secara paralel
        const [, bayarTagsRes] = await Promise.allSettled([
          (async () => {
            while (hasMore) {
              const { data, error } = await supabase
                .from('santri')
                .select('id, kode_unik, nama_lengkap, nis, nisn, kelas, asrama, status, nama_wali, no_hp_wali, no_hp_santri, created_at')
                .range(page * limit, (page + 1) * limit - 1)
                .order('nama_lengkap', { ascending: true });

              if (error) throw error;
              if (data && data.length > 0) {
                allData = [...allData, ...((data as unknown) as Santri[])];
              }
              if (!data || data.length < limit) {
                hasMore = false;
              }
              page++;
            }
          })(),
          bayarSupabase.from('santri').select('id, kode_unik, tag').not('tag', 'is', null)
        ]);

        // Hubungkan tag kelas dari santri-bayar jika berhasil diambil
        if (bayarTagsRes.status === 'fulfilled' && bayarTagsRes.value.data) {
          const tagMap = new Map<string, string>();
          bayarTagsRes.value.data.forEach((b: any) => {
            if (b.kode_unik) tagMap.set(b.kode_unik, b.tag);
            if (b.id) tagMap.set(b.id, b.tag);
          });
          allData.forEach((s: any) => {
            const t = tagMap.get(s.kode_unik) || tagMap.get(s.id);
            if (t) s.tag = t;
          });
        }

        setSantriList(allData);
      } catch (err) {
        console.warn('Gagal load santri dari supabase:', err);
      } finally {
        setLoadingSantri(false);
      }
    }
    loadSantri();
  }, []);

  // 2. Fetch Splits
  useEffect(() => {
    fetchAllStudentSplits().then(setStudentSplits);
  }, []);

  // 3. Fetch Agenda & Attendance on Selected Date Change
  useEffect(() => {
    let isMounted = true;
    async function loadDayData() {
      const agenda = await fetchDayAgenda(selectedDate);
      const records = await fetchDayAttendance(selectedDate);
      if (isMounted) {
        setDayAgenda(agenda);
        setAttendanceRecords(records);
        const hasSaved = Object.values(records).some(r => r.tgl === selectedDate);
        setIsSavedInDb(hasSaved);
        setHasUnsavedChanges(false);
        setModifiedHours([]);
      }
    }
    loadDayData();
    return () => { isMounted = false; };
  }, [selectedDate]);

  // Reset halaman ke 1 saat filter/pencarian berubah
  useEffect(() => {
    setDailyPage(1);
  }, [selectedKelas, dailySearch, selectedDate]);

  useEffect(() => {
    setRekapPage(1);
  }, [rekapKelas, searchRecap, rekapSortBy, rekapMonth, rekapYear]);

  // Deteksi Hak Akses Penuh (Admin, Petugas Absen, Waka BK, Wali Kelas) vs Guru Mapel Mengajar Hari Ini (Item #24)
  const currentDateObj = new Date(selectedDate + 'T00:00:00');
  const indonesianDay = getIndonesianDayName(currentDateObj);
  const isFriday = currentDateObj.getDay() === 5;

  const isFullAccessKbm = useMemo(() => {
    if (!currentUser) return true;
    const perms: string[] = currentUser?.master_role?.permissions || [];
    if (perms.includes('kelola_pengguna') || perms.includes('akses_induk')) return true;
    return hasAnyRole(currentUser, [
      'Super Admin', 'Admin', 'Petugas Absen', 'Waka BK', 'Guru BK', 'BK',
      'Waka Kurikulum', 'Kepala Madrasah', 'Wali Kelas'
    ]);
  }, [currentUser]);

  const teacherTodaySlots = useMemo(() => {
    if (!currentUser?.nama_lengkap) return [];
    const norm = (str: string) =>
      str
        .toLowerCase()
        .replace(/\b(ustadz|ustadzah|ust|kh|k\.?h\.?|h\.?|hj\.?|dr\.?|drs\.?|s\.?pd\.?i?|s\.?ag|s\.?s|s\.?e|m\.?pd|m\.?ag)\b/g, '')
        .replace(/[^a-z\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const userTokens = norm(currentUser.nama_lengkap).split(' ').filter(t => t.length >= 3);
    if (userTokens.length === 0) return [];
    try {
      const slots = getLocalJadwalSlots().filter(s => s.hari === (indonesianDay as any));
      return slots.filter(s => {
        const gNorm = norm(s.nama_guru || '');
        return userTokens.some(tok => gNorm.includes(tok));
      });
    } catch {
      return [];
    }
  }, [currentUser, indonesianDay]);

  const teacherAllowedClassesToday = useMemo(() => {
    return Array.from(new Set(teacherTodaySlots.map(s => s.kelas).filter(Boolean)));
  }, [teacherTodaySlots]);

  const teacherHoursForSelectedClass = useMemo(() => {
    if (selectedKelas === 'all') {
      return Array.from(new Set(teacherTodaySlots.map(s => s.jam_ke))).sort((a, b) => a - b);
    }
    return Array.from(
      new Set(
        teacherTodaySlots
          .filter(s => matchClass(selectedKelas, s.kelas))
          .map(s => s.jam_ke)
      )
    ).sort((a, b) => a - b);
  }, [teacherTodaySlots, selectedKelas]);

  // List Semua Kelas 7 s.d. 12 yang Ada di Data Santri (Item #14)
  const classList = useMemo(() => {
    const isGrade7To12Label = (lbl: string) => /\b(?:kelas\s*)?(7|8|9|10|11|12|VII|VIII|IX|X|XI|XII)\b/i.test(lbl);
    const set = new Set<string>();
    
    activeLabels.forEach(lbl => {
      if (lbl && isLabelActive(lbl) && isGrade7To12Label(lbl)) set.add(lbl.trim());
    });

    santriList.forEach(s => {
      if (s.kelas && s.kelas.trim() && isLabelActive(s.kelas) && isGrade7To12Label(s.kelas)) {
        set.add(s.kelas.trim());
      }
      const sTag = (s as any).tag;
      if (sTag) {
        String(sTag).split(',').forEach(t => {
          const trimmed = t.trim();
          if (trimmed && isLabelActive(trimmed) && isGrade7To12Label(trimmed)) {
            set.add(trimmed);
          }
        });
      }
    });

    Object.values(studentSplits).forEach(sp => {
      if (sp.kelas_jam_1_4 && isLabelActive(sp.kelas_jam_1_4) && isGrade7To12Label(sp.kelas_jam_1_4)) set.add(sp.kelas_jam_1_4.trim());
      if (sp.kelas_jam_5_7 && isLabelActive(sp.kelas_jam_5_7) && isGrade7To12Label(sp.kelas_jam_5_7)) set.add(sp.kelas_jam_5_7.trim());
    });

    const sortedAll = sortLabels(Array.from(set)).sort(
      (a, b) => extractKelasSortRank(a) - extractKelasSortRank(b) || a.localeCompare(b, 'id')
    );

    if (!isFullAccessKbm && teacherAllowedClassesToday.length > 0) {
      return sortedAll.filter(cls => teacherAllowedClassesToday.some(tc => matchClass(cls, tc)));
    }
    return sortedAll;
  }, [santriList, studentSplits, activeLabels, isFullAccessKbm, teacherAllowedClassesToday]);

  // Siswa yang Relevan untuk Kelas yang Dipilih pada Hari Ini (Hanya tag kelas 7-12, urut Kelas lalu Abjad, mendukung pencarian - Items #14, #16, #17)
  const displayedStudents = useMemo(() => {
    const q = dailySearch.trim().toLowerCase();
    return santriList
      .filter(s => {
        if (!isSantriActive(s)) return false;
        if (!hasValidKelasTag7To12(s)) return false;
        if (!isFullAccessKbm && teacherAllowedClassesToday.length > 0) {
          const inAllowed = teacherAllowedClassesToday.some(tc => doesStudentMatchClassOrLabel(s, tc));
          if (!inAllowed) return false;
        }
        if (!doesStudentMatchClassOrLabel(s, selectedKelas)) return false;
        if (q) {
          const nama = formatSantriName(s.nama_lengkap).toLowerCase();
          const kls = (s.kelas || '').toLowerCase();
          const nis = (s.nis || '').toLowerCase();
          if (!nama.includes(q) && !kls.includes(q) && !nis.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rankDiff = extractKelasSortRank(a.kelas) - extractKelasSortRank(b.kelas);
        if (rankDiff !== 0) return rankDiff;
        return formatSantriName(a.nama_lengkap).localeCompare(formatSantriName(b.nama_lengkap), 'id');
      });
  }, [santriList, selectedKelas, studentSplits, dailySearch, isFullAccessKbm, teacherAllowedClassesToday]);

  const totalDailyPages = Math.max(1, Math.ceil(displayedStudents.length / PAGE_SIZE));
  const paginatedDailyStudents = useMemo(() => {
    const start = (dailyPage - 1) * PAGE_SIZE;
    return displayedStudents.slice(start, start + PAGE_SIZE);
  }, [displayedStudents, dailyPage]);

  // Ringkasan siapa saja yang menginput absensi hari ini (Item #26)
  const todayInputtersByHour = useMemo(() => {
    const map: Record<number, { by: Set<string>; lastAt?: string; count: number }> = {};
    Object.values(attendanceRecords)
      .filter(r => r.tgl === selectedDate)
      .forEach(r => {
        if (!map[r.jam_ke]) map[r.jam_ke] = { by: new Set(), count: 0 };
        map[r.jam_ke].count++;
        if (r.recorded_by) map[r.jam_ke].by.add(r.recorded_by);
        if (r.updated_at && (!map[r.jam_ke].lastAt || r.updated_at > map[r.jam_ke].lastAt!)) {
          map[r.jam_ke].lastAt = r.updated_at;
        }
      });
    return map;
  }, [attendanceRecords, selectedDate]);

  const todayUniqueInputters = useMemo(() => {
    const set = new Set<string>();
    Object.values(todayInputtersByHour).forEach(v => v.by.forEach(n => set.add(n)));
    return Array.from(set);
  }, [todayInputtersByHour]);

  // Data Rekap Bulanan terfilter, terurut & terpaginasi (Items #16, #17, #20)
  const sortedFilteredRecaps = useMemo(() => {
    const q = deferredSearchRecap.trim().toLowerCase();
    const list = monthlyRecap.studentRecaps.filter(s => {
      if (!q) return true;
      return (
        s.nama_lengkap.toLowerCase().includes(q) ||
        (s.nis && s.nis.toLowerCase().includes(q)) ||
        s.kelas_utama.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (rekapSortBy === 'nama_asc') return a.nama_lengkap.localeCompare(b.nama_lengkap, 'id');
      if (rekapSortBy === 'nama_desc') return b.nama_lengkap.localeCompare(a.nama_lengkap, 'id');
      if (rekapSortBy === 'pct_desc') return b.persentase_kehadiran - a.persentase_kehadiran || a.nama_lengkap.localeCompare(b.nama_lengkap, 'id');
      if (rekapSortBy === 'pct_asc') return a.persentase_kehadiran - b.persentase_kehadiran || a.nama_lengkap.localeCompare(b.nama_lengkap, 'id');
      const rankDiff = extractKelasSortRank(a.kelas_utama) - extractKelasSortRank(b.kelas_utama);
      if (rankDiff !== 0) return rankDiff;
      return a.nama_lengkap.localeCompare(b.nama_lengkap, 'id');
    });
  }, [monthlyRecap.studentRecaps, deferredSearchRecap, rekapSortBy]);

  const totalRekapPages = Math.max(1, Math.ceil(sortedFilteredRecaps.length / PAGE_SIZE));
  const paginatedRecaps = useMemo(() => {
    const start = (rekapPage - 1) * PAGE_SIZE;
    return sortedFilteredRecaps.slice(start, start + PAGE_SIZE);
  }, [sortedFilteredRecaps, rekapPage]);

  // Santri dengan status aktif saja (Poin 4)
  const activeSantriList = useMemo(() => {
    return santriList.filter(isSantriActive);
  }, [santriList]);

  // Pencarian santri aktif pada modal split lintas jam (Poin 4)
  const searchedActiveSantri = useMemo(() => {
    if (!splitSearchText.trim()) return activeSantriList;
    const q = splitSearchText.toLowerCase();
    return activeSantriList.filter(s => 
      s.nama_lengkap.toLowerCase().includes(q) ||
      (s.nis && s.nis.includes(q)) ||
      (s.kelas && s.kelas.toLowerCase().includes(q))
    );
  }, [activeSantriList, splitSearchText]);

  // Handler Ganti Status Presensi Siswa pada Jam Tertentu (Poin 1)
  const handleToggleStatus = (santriId: string, jamKe: number, forceStatus?: KbmStatus) => {
    const student = santriList.find(s => s.id === santriId);
    if (!student) return;

    const recordId = `${selectedDate}_${santriId}_${jamKe}`;
    const current = attendanceRecords[recordId]?.status || 'H';

    let nextStatus: KbmStatus = forceStatus || 'H';
    if (!forceStatus) {
      if (current === 'H') nextStatus = 'T';
      else if (current === 'T') nextStatus = 'S';
      else if (current === 'S') nextStatus = 'I';
      else if (current === 'I') nextStatus = 'A';
      else nextStatus = 'H';
    }

    const currentClass = getStudentClassForHour(student, studentSplits[santriId], jamKe);

    const newRecord: KbmRecord = {
      id: recordId,
      tgl: selectedDate,
      jam_ke: jamKe,
      santri_id: santriId,
      nama_santri: formatSantriName(student.nama_lengkap),
      kelas: currentClass,
      status: nextStatus,
      recorded_by: currentUser?.nama_lengkap || currentUser?.email || 'Guru/Staff',
      updated_at: new Date().toISOString()
    };

    setAttendanceRecords(prev => ({
      ...prev,
      [recordId]: newRecord
    }));
    setModifiedHours(prev => (prev.includes(jamKe) ? prev : [...prev, jamKe].sort((a, b) => a - b)));
    setHasUnsavedChanges(true);
  };

  // Poin 2: Setel Santri S/I/A/H Sehari Penuh (7 Jam) dengan Default H
  const handleSetStudentFullDay = (santriId: string, status: KbmStatus) => {
    const student = santriList.find(s => s.id === santriId);
    if (!student) return;

    const activeHours = dayAgenda?.jam_aktif && dayAgenda.jam_aktif.length > 0
      ? dayAgenda.jam_aktif
      : [1, 2, 3, 4, 5, 6, 7];

    const updated: Record<string, KbmRecord> = { ...attendanceRecords };

    activeHours.forEach(jam => {
      const recordId = `${selectedDate}_${santriId}_${jam}`;
      const currentClass = getStudentClassForHour(student, studentSplits[santriId], jam);
      updated[recordId] = {
        id: recordId,
        tgl: selectedDate,
        jam_ke: jam,
        santri_id: santriId,
        nama_santri: formatSantriName(student.nama_lengkap),
        kelas: currentClass,
        status: status,
        recorded_by: currentUser?.nama_lengkap || currentUser?.email || 'Guru/Staff',
        updated_at: new Date().toISOString()
      };
    });

    setAttendanceRecords(updated);
    setModifiedHours(activeHours);
    setHasUnsavedChanges(true);
  };

  // Deteksi status santri sepanjang hari aktif
  const getStudentFullDayStatus = (santriId: string): KbmStatus | 'mixed' => {
    const activeHours = dayAgenda?.jam_aktif && dayAgenda.jam_aktif.length > 0
      ? dayAgenda.jam_aktif
      : [1, 2, 3, 4, 5, 6, 7];

    if (activeHours.length === 0) return 'H';

    const statuses = activeHours.map(jam => {
      const rec = attendanceRecords[`${selectedDate}_${santriId}_${jam}`];
      return rec?.status || 'H';
    });

    const first = statuses[0];
    const allSame = statuses.every(s => s === first);
    return allSame ? first : 'mixed';
  };

  // Poin 3: Detail Modal & Edit Lintas Jam Santri
  const handleOpenStudentDetail = (santri: Santri) => {
    setSelectedStudentForDetail(santri);
    const existingSplit = studentSplits[santri.id];
    if (existingSplit) {
      setDetailIsSplit(true);
      setDetailKelas14(existingSplit.kelas_jam_1_4);
      setDetailKelas57(existingSplit.kelas_jam_5_7);
    } else {
      setDetailIsSplit(false);
      setDetailKelas14(santri.kelas || '');
      setDetailKelas57(santri.kelas || '');
    }
  };

  const handleSaveStudentDetailClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentForDetail) return;
    setSavingDetailSplit(true);
    try {
      if (detailIsSplit) {
        const splitData: KbmStudentSplit = {
          santri_id: selectedStudentForDetail.id,
          nama_santri: formatSantriName(selectedStudentForDetail.nama_lengkap),
          kelas_default: selectedStudentForDetail.kelas || 'Tanpa Kelas',
          kelas_jam_1_4: detailKelas14.trim() || selectedStudentForDetail.kelas || 'Tanpa Kelas',
          kelas_jam_5_7: detailKelas57.trim() || selectedStudentForDetail.kelas || 'Tanpa Kelas'
        };
        await saveStudentSplit(splitData);
      } else {
        await deleteStudentSplit(selectedStudentForDetail.id);
      }
      const updated = await fetchAllStudentSplits();
      setStudentSplits(updated);
      setSelectedStudentForDetail(null);
    } catch (err: any) {
      alert('Gagal menyimpan pengaturan kelas: ' + err.message);
    } finally {
      setSavingDetailSplit(false);
    }
  };

  // Cepat: Hadirkan Semua Santri di Semua Jam Aktif Hari Ini
  const handleMarkAllPresent = () => {
    if (!dayAgenda) return;
    const activeHours = dayAgenda.jam_aktif || [];
    if (activeHours.length === 0) {
      alert('Hari ini libur / tidak ada jam KBM aktif.');
      return;
    }

    const updated: Record<string, KbmRecord> = { ...attendanceRecords };
    displayedStudents.forEach(student => {
      activeHours.forEach(jam => {
        const recordId = `${selectedDate}_${student.id}_${jam}`;
        const currentClass = getStudentClassForHour(student, studentSplits[student.id], jam);
        updated[recordId] = {
          id: recordId,
          tgl: selectedDate,
          jam_ke: jam,
          santri_id: student.id,
          nama_santri: formatSantriName(student.nama_lengkap),
          kelas: currentClass,
          status: 'H',
          recorded_by: currentUser?.nama_lengkap || 'Guru/Staff'
        };
      });
    });

    setAttendanceRecords(updated);
    setModifiedHours(activeHours);
    setHasUnsavedChanges(true);
    setSaveSuccessMsg('Semua santri berhasil ditandai Hadir (H). Klik ikon Simpan untuk menyimpan ke server.');
    setTimeout(() => setSaveSuccessMsg(null), 5000);
  };

  // Simpan Presensi Hari Ini — Opsi Simpan Hanya Jam Diinput vs Semua Jam 1 Hari (Item #24 & #26)
  const executeSaveAttendance = async (scope: 'hours_only' | 'full_day', targetHours?: number[]) => {
    setSavingAttendance(true);
    setSaveSuccessMsg(null);
    setIsSaveScopeModalOpen(false);
    try {
      const activeHours = dayAgenda?.jam_aktif && dayAgenda.jam_aktif.length > 0
        ? dayAgenda.jam_aktif
        : [1, 2, 3, 4, 5, 6, 7];

      const hoursToSave =
        scope === 'hours_only'
          ? (targetHours && targetHours.length > 0
              ? targetHours
              : modifiedHours.length > 0
              ? modifiedHours
              : teacherHoursForSelectedClass.length > 0
              ? teacherHoursForSelectedClass
              : activeHours)
          : activeHours;

      const recorderName = currentUser?.nama_lengkap || currentUser?.email || 'Guru/Staff';
      const nowIso = new Date().toISOString();
      const recordsToSave: KbmRecord[] = [];
      const updatedMap: Record<string, KbmRecord> = { ...attendanceRecords };

      displayedStudents.forEach(student => {
        hoursToSave.forEach(jam => {
          if (!activeHours.includes(jam)) return;
          const recordId = `${selectedDate}_${student.id}_${jam}`;
          const existing = updatedMap[recordId];
          const currentClass = getStudentClassForHour(student, studentSplits[student.id], jam);
          const rec: KbmRecord = {
            id: recordId,
            tgl: selectedDate,
            jam_ke: jam,
            santri_id: student.id,
            nama_santri: formatSantriName(student.nama_lengkap),
            kelas: currentClass,
            status: existing?.status || 'H',
            recorded_by: existing?.recorded_by || recorderName,
            updated_at: nowIso
          };
          updatedMap[recordId] = rec;
          recordsToSave.push(rec);
        });
      });

      await saveAttendanceRecords(recordsToSave);
      setAttendanceRecords(updatedMap);
      setIsSavedInDb(true);
      setHasUnsavedChanges(false);
      setModifiedHours([]);
      setSaveSuccessMsg(
        scope === 'hours_only'
          ? `Presensi Jam ke-${hoursToSave.join(', ')} (${recordsToSave.length} entri) berhasil disimpan oleh ${recorderName}!`
          : `Presensi 1 hari penuh (${hoursToSave.length} jam pelajaran, ${recordsToSave.length} entri) berhasil disimpan oleh ${recorderName}!`
      );
      setTimeout(() => setSaveSuccessMsg(null), 5000);
    } catch (err: any) {
      alert('Gagal menyimpan presensi: ' + err.message);
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSaveAttendance = () => {
    setIsSaveScopeModalOpen(true);
  };

  // Load Rekap Bulanan saat tab rekap aktif atau filternya berubah
  useEffect(() => {
    if (activeTab === 'rekap') {
      let isMounted = true;
      setLoadingRecap(true);
      calculateMonthlyRecap(rekapYear, rekapMonth, santriList, {
        selectedKelas: rekapKelas,
        includeSickAndPermitAsAbsent
      }).then(res => {
        if (isMounted) {
          setMonthlyRecap(res);
          setLoadingRecap(false);
        }
      });
      return () => { isMounted = false; };
    }
  }, [activeTab, rekapYear, rekapMonth, rekapKelas, includeSickAndPermitAsAbsent, santriList]);

  // Load Agendas Bulan untuk Tab Agenda
  useEffect(() => {
    if (activeTab === 'agenda') {
      fetchAllAgendasMonth(rekapYear, rekapMonth).then(setAgendasMonthMap);
    }
  }, [activeTab, rekapYear, rekapMonth]);

  // Export Rekap ke Excel
  const handleExportExcel = async () => {
    const XLSX = await import('xlsx');
    const monthNames = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const monthName = monthNames[rekapMonth - 1];

    const dataToExport = sortedFilteredRecaps.map((item, idx) => ({
      'No': idx + 1,
      'Nama Santri': sanitizeSpreadsheetCell(item.nama_lengkap),
      'NIS': sanitizeSpreadsheetCell(item.nis || '-'),
      'Kelas': sanitizeSpreadsheetCell(item.kelas_utama),
      'Total Jam Wajib': item.total_jam_wajib,
      'Jam Hadir Tepat Waktu (H)': item.hadir,
      'Jam Terlambat (T)': item.terlambat || 0,
      'Jam Sakit (S)': item.sakit,
      'Jam Izin (I)': item.izin,
      'Jam Alpha (A)': item.alpha,
      'Persentase Kehadiran (%)': `${item.persentase_kehadiran}%`,
      'Status Evaluasi': sanitizeSpreadsheetCell(item.status_evaluasi)
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap KBM');

    const fileName = `Rekap_Presensi_KBM_${monthName}_${rekapYear}_${rekapKelas === 'all' ? 'Semua_Kelas' : rekapKelas}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  // Simpan Agenda Hari
  const handleSaveAgendaModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const agendaData: KbmDayAgenda = {
      tgl: agendaFormDate,
      status: agendaFormStatus,
      jam_aktif: agendaFormStatus === 'libur' ? [] : agendaFormHours,
      keterangan: agendaFormDesc || (agendaFormStatus === 'libur' ? 'Hari Libur KBM' : 'KBM Efektif')
    };

    await saveDayAgenda(agendaData);
    if (agendaFormDate === selectedDate) {
      setDayAgenda(agendaData);
    }
    // Refresh month agendas
    const updatedAgendas = await fetchAllAgendasMonth(rekapYear, rekapMonth);
    setAgendasMonthMap(updatedAgendas);
    setIsAgendaModalOpen(false);
    alert('Agenda hari KBM berhasil disimpan.');
  };

  // Simpan Split Kelas Siswa (Jam 1-4 vs 5-7)
  const handleSaveSplitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitSantriId) {
      alert('Pilih santri terlebih dahulu.');
      return;
    }
    const student = santriList.find(s => s.id === splitSantriId);
    if (!student) return;

    const splitData: KbmStudentSplit = {
      santri_id: splitSantriId,
      nama_santri: formatSantriName(student.nama_lengkap),
      kelas_default: student.kelas || 'Tanpa Kelas',
      kelas_jam_1_4: splitKelas14.trim() || student.kelas || 'Tanpa Kelas',
      kelas_jam_5_7: splitKelas57.trim() || student.kelas || 'Tanpa Kelas'
    };

    await saveStudentSplit(splitData);
    const updated = await fetchAllStudentSplits();
    setStudentSplits(updated);
    setIsSplitModalOpen(false);
    setEditingSplit(null);
    setSplitSantriId('');
    setSplitKelas14('');
    setSplitKelas57('');
    setSplitSearchText('');
  };

  // Hapus Split
  const handleDeleteSplit = async (santriId: string) => {
    if (confirm('Hapus pengaturan pembagian jam kelas untuk santri ini?')) {
      await deleteStudentSplit(santriId);
      const updated = await fetchAllStudentSplits();
      setStudentSplits(updated);
    }
  };

  // Buka Modal Edit Split
  const handleOpenEditSplit = (split: KbmStudentSplit) => {
    setEditingSplit(split);
    setSplitSantriId(split.santri_id);
    setSplitKelas14(split.kelas_jam_1_4);
    setSplitKelas57(split.kelas_jam_5_7);
    setSplitSearchText('');
    setIsSplitModalOpen(true);
  };

  // Sinkronisasi Jadwal Pelajaran Aktif untuk Hari & Kelas ini
  const todayClassSchedule = useMemo(() => {
    if (selectedKelas === 'all') return [];
    try {
      const allSlots = getLocalJadwalSlots();
      const validDay = indonesianDay as any;
      return allSlots.filter(s => 
        s.hari === validDay && 
        (s.kelas.toLowerCase() === selectedKelas.toLowerCase() || 
         (selectedKelas.startsWith('IX') && s.kelas.startsWith('IX')))
      ).sort((a, b) => a.jam_ke - b.jam_ke);
    } catch {
      return [];
    }
  }, [selectedKelas, indonesianDay]);

  return (
    <div className="w-full ui-card rounded-2xl sm:rounded-3xl p-3 sm:p-4 min-h-[calc(100vh-5rem)] font-sans">
      
      {/* ========================================== */}
      {/* HEADER UTAMA KOMPAK & NAVIGASI TAB         */}
      {/* ========================================== */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 border-b border-slate-100 pb-3 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight font-display">
                Absensi KBM di Kelas
              </h1>
              <span className="ui-badge ui-badge-emerald">
                Sabtu s.d. Kamis
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Presensi 7 jam pelajaran harian, OCR foto absensi, pembagian lintas jam &amp; rekap bulanan.
            </p>
          </div>
        </div>

        {/* TAB BUTTONS */}
        <div role="tablist" aria-label="Tab Absensi KBM" className="flex items-center bg-slate-100/80 p-1 rounded-2xl border border-slate-200/80 gap-1 self-stretch sm:self-auto overflow-x-auto">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'presensi'}
            onClick={() => setActiveTab('presensi')}
            className={`flex items-center gap-2 px-3.5 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'presensi' 
                ? 'bg-emerald-800 text-white shadow-soft' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <CalendarCheck className="w-4 h-4 shrink-0" />
            <span>Presensi Harian</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rekap'}
            onClick={() => setActiveTab('rekap')}
            className={`flex items-center gap-2 px-3.5 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'rekap' 
                ? 'bg-emerald-800 text-white shadow-soft' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>Rekap Bulanan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'split'}
            onClick={() => setActiveTab('split')}
            className={`flex items-center gap-2 px-3.5 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'split' 
                ? 'bg-emerald-800 text-white shadow-soft' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>Jadwal Lintas Jam</span>
            {Object.keys(studentSplits).length > 0 && (
              <span className="bg-amber-400 text-emerald-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                {Object.keys(studentSplits).length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'agenda'}
            onClick={() => setActiveTab('agenda')}
            className={`flex items-center gap-2 px-3.5 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'agenda' 
                ? 'bg-emerald-800 text-white shadow-soft' 
                : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <CalendarX className="w-4 h-4 shrink-0" />
            <span>Agenda &amp; Libur</span>
          </button>
        </div>
      </div>

      {/* ========================================== */}
      {/* TAB 1: PRESENSI HARIAN (7 JAM PELAJARAN)   */}
      {/* ========================================== */}
      {activeTab === 'presensi' && (
        <div className="space-y-3.5 animate-in fade-in duration-150">
          
          {/* BAR FILTER, STATUS & AKSI 1 BARIS RINGKAS (ITEMS #17, #21, #22, #26) */}
          <div className="bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-white px-2.5 py-2 rounded-2xl border border-emerald-100 flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Hari & Tanggal */}
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-gray-200 shadow-2xs shrink-0">
                <Calendar className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                <span className="text-[11px] font-bold text-gray-500">{indonesianDay},</span>
                <IndoDateInput
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                  className="text-xs font-extrabold text-gray-800 outline-none cursor-pointer bg-transparent w-[84px]"
                />
              </div>

              {/* Kelas (7–12) */}
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-gray-200 shadow-2xs shrink-0">
                <Users className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                <select
                  value={selectedKelas}
                  onChange={e => setSelectedKelas(e.target.value)}
                  aria-label="Filter Kelas 7 sampai 12"
                  className="text-xs font-extrabold text-gray-800 outline-none cursor-pointer bg-transparent max-w-[140px]"
                >
                  <option value="all">Semua Kelas ({displayedStudents.length})</option>
                  {classList.map(k => (
                    <option key={k} value={k}>{k.startsWith('Kelas') ? k : `Kelas ${k}`}</option>
                  ))}
                </select>
              </div>

              {/* Field Cari Santri (Item #17) */}
              <div className="relative shrink-0 w-36 sm:w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dailySearch}
                  onChange={e => setDailySearch(e.target.value)}
                  placeholder="Cari santri..."
                  aria-label="Cari nama santri di presensi harian"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-800 outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            {/* Keterangan Ringkas (Icon Badge) + Tombol Aksi 1 Baris */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Status KBM Hari Ini (Ringkas Icon Pill) */}
              <span
                title={
                  dayAgenda?.status === 'libur'
                    ? `Libur: ${dayAgenda.keterangan || 'Tidak Ada KBM'}`
                    : dayAgenda?.status === 'khusus'
                    ? `Jam Khusus: ${dayAgenda.jam_aktif.join(', ')} (${dayAgenda.keterangan})`
                    : 'KBM Normal: 7 Jam Pelajaran Penuh'
                }
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[11px] font-extrabold shrink-0 select-none ${
                  dayAgenda?.status === 'libur'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : dayAgenda?.status === 'khusus'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                }`}
              >
                {dayAgenda?.status === 'libur' ? (
                  <><CalendarX className="w-3.5 h-3.5" /> Libur</>
                ) : dayAgenda?.status === 'khusus' ? (
                  <><Clock className="w-3.5 h-3.5" /> {dayAgenda.jam_aktif.length} Jam</>
                ) : (
                  <><CheckCircle2 className="w-3.5 h-3.5" /> 7 Jam</>
                )}
              </span>

              {/* Status Simpan Presensi (Ringkas Icon Pill) */}
              <span
                title={
                  hasUnsavedChanges
                    ? 'Ada perubahan presensi yang belum disimpan ke database'
                    : isSavedInDb
                    ? `Tersimpan di Database${todayUniqueInputters.length ? ` • Oleh: ${todayUniqueInputters.join(', ')}` : ''}`
                    : 'Belum Ada Presensi Tersimpan untuk tanggal ini'
                }
                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl border shrink-0 ${
                  hasUnsavedChanges
                    ? 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse'
                    : isSavedInDb
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}
              >
                {hasUnsavedChanges ? (
                  <AlertTriangle className="w-4 h-4" />
                ) : isSavedInDb ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Clock className="w-4 h-4" />
                )}
              </span>

              {/* Info Siapa Penginput Absensi (Item #26) */}
              <IconButton
                onClick={() => setIsInputterInfoOpen(true)}
                icon={<UserCheck className="w-3.5 h-3.5" />}
                label={todayUniqueInputters.length > 0 ? `Diinput oleh: ${todayUniqueInputters.join(', ')} (Klik untuk rincian per jam)` : 'Lihat Info Penginput Absensi'}
                variant={todayUniqueInputters.length > 0 ? 'sky' : 'gray'}
                size="sm"
              />

              {/* Scan Foto OCR */}
              <IconButton
                onClick={() => setIsOcrModalOpen(true)}
                icon={<Camera className="w-3.5 h-3.5" />}
                label="Scan Foto Lembar Absensi (OCR AI)"
                variant="gradient-amber"
                size="sm"
              />

              {/* Pengaturan Agenda Hari */}
              <IconButton
                onClick={() => {
                  setAgendaFormDate(selectedDate);
                  setAgendaFormStatus(dayAgenda?.status || 'normal');
                  setAgendaFormHours(dayAgenda?.jam_aktif || [1, 2, 3, 4, 5, 6, 7]);
                  setAgendaFormDesc(dayAgenda?.keterangan || '');
                  setIsAgendaModalOpen(true);
                }}
                icon={<Settings className="w-3.5 h-3.5" />}
                label="Pengaturan Agenda / Jam Khusus Hari Ini"
                variant="gray"
                size="sm"
              />

              {/* Tandai Semua Santri Hadir */}
              <IconButton
                onClick={handleMarkAllPresent}
                icon={<CheckSquare className="w-3.5 h-3.5" />}
                label="Tandai Semua Santri Hadir (H)"
                variant="sky"
                size="sm"
                disabled={dayAgenda?.status === 'libur'}
              />

              {/* Cetak PDF Presensi Harian (Item #18) */}
              <IconButton
                onClick={() =>
                  printKbmDailyPdf({
                    selectedDate,
                    selectedKelas,
                    students: displayedStudents,
                    attendanceRecords,
                    activeHours: dayAgenda?.jam_aktif || [1, 2, 3, 4, 5, 6, 7],
                    inputterSummary: todayUniqueInputters.join(', ') || currentUser?.nama_lengkap || '-'
                  })
                }
                icon={<Printer className="w-3.5 h-3.5" />}
                label="Cetak Presensi Harian ke PDF"
                variant="gray"
                size="sm"
              />

              {/* Tombol Simpan dengan Ikon Save (Floppy) yang Jelas (Item #22) */}
              <IconButton
                onClick={handleSaveAttendance}
                disabled={savingAttendance}
                icon={savingAttendance ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                label={savingAttendance ? 'Menyimpan...' : 'Simpan Presensi (Pilih Jam Pelajaran atau 1 Hari Penuh)'}
                variant="emerald"
                size="sm"
              />
            </div>
          </div>

          {/* Info Akses Guru Mapel Hari Ini (Item #24) */}
          {!isFullAccessKbm && teacherTodaySlots.length > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                Mode Guru Mapel ({indonesianDay}): Anda mengajar di {teacherAllowedClassesToday.join(', ')} (Jam ke-{Array.from(new Set(teacherTodaySlots.map(s => s.jam_ke))).sort((a, b) => a - b).join(', ')}).
              </span>
              <span className="text-[11px] text-sky-700 font-semibold">
                Saat menyimpan, pilih simpan hanya jam Anda atau 1 hari penuh.
              </span>
            </div>
          )}

          {/* Alert Peringatan Hari Jumat / Libur */}
          {isFriday && dayAgenda?.status === 'libur' && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-3 text-amber-900 text-xs font-medium">
              <Info className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <span className="font-bold">Hari Jumat adalah libur rutin mingguan KBM.</span> Jika ada kegiatan / jam tambahan khusus, Anda dapat mengubah statusnya melalui tombol pengaturan jam hari ini.
              </div>
            </div>
          )}

          {/* Feedback Simpan Sukses */}
          {saveSuccessMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2 text-emerald-900 text-xs font-bold animate-in fade-in slide-in-from-top-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{saveSuccessMsg}</span>
            </div>
          )}

          {/* Banner Sinkronisasi Jadwal Pelajaran Aktif Hari Ini */}
          {todayClassSchedule.length > 0 && selectedKelas !== 'all' && (
            <div className="p-4 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white rounded-2xl shadow-sm border border-emerald-700/60 flex flex-col md:flex-row md:items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center font-black shadow-xs shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-black/20 px-2 py-0.5 rounded">
                      Tersinkron Jadwal Madrasah
                    </span>
                    <span className="text-xs font-bold text-emerald-200">
                      Hari {indonesianDay} • Kelas {selectedKelas}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    {todayClassSchedule.map(slot => (
                      <span
                        key={slot.id}
                        title={`Jam ke-${slot.jam_ke} (${slot.waktu}): ${slot.nama_mapel} - ${slot.nama_guru}`}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold ${
                          slot.is_kbm_bersama
                            ? 'bg-emerald-700 text-emerald-100 border border-emerald-500'
                            : 'bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        <span className="text-amber-300">Jam {slot.jam_ke}:</span>
                        <span className="truncate max-w-[120px]">{slot.nama_mapel}</span>
                        <span className="text-[10px] text-emerald-300 font-normal">({slot.kode_slot})</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TABEL PRESENSI SISWA x 7 JAM PELAJARAN */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50/90 text-gray-700 font-bold border-b border-gray-200">
                    <th className="py-3 px-2 w-10 text-center">No</th>
                    <th className="py-3 px-4 min-w-[190px]">Nama Santri</th>
                    <th className="py-3 px-2 text-center w-16">Kelas</th>
                    <th className="py-3 px-2 text-center min-w-[115px] bg-emerald-50/40 border-l border-gray-200">
                      <div className="flex flex-col items-center">
                        <span className="text-[11px] font-black text-emerald-950">Setel 1 Hari</span>
                        <span className="text-[10px] font-normal text-emerald-700">7 Jam Penuh</span>
                      </div>
                    </th>
                    {KBM_HOURS.map(jam => {
                      const isHourActive = dayAgenda ? (dayAgenda.jam_aktif?.includes(jam) ?? true) : true;
                      return (
                        <th 
                          key={jam} 
                          className={`py-3 px-1 text-center w-11 border-l border-gray-200 ${
                            isHourActive ? 'text-gray-900' : 'bg-gray-100/80 text-gray-400'
                          }`}
                        >
                          <div className="flex flex-col items-center">
                            <span className="text-[11px] font-black">Jam {jam}</span>
                            <span className="text-[10px] font-normal text-gray-500">
                              {jam <= 4 ? '1-4' : '5-7'}
                            </span>
                            {!isHourActive && (
                              <span className="text-[10px] bg-gray-200 text-gray-600 px-1 rounded uppercase font-bold mt-0.5">
                                Off
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                    <th className="py-3 px-3 text-center w-28 border-l border-gray-200">
                      Rangkuman
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loadingSantri ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-gray-500">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />
                          <span>Memuat daftar siswa...</span>
                        </div>
                      </td>
                    </tr>
                  ) : displayedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-gray-400">
                        Tidak ada data santri untuk kelas terpilih.
                      </td>
                    </tr>
                  ) : (
                    paginatedDailyStudents.map((santri, idx) => {
                      const split = studentSplits[santri.id];
                      const rowNum = (dailyPage - 1) * PAGE_SIZE + idx + 1;

                      // Hitung total 5 status siswa hari ini (H, T, S, I, A)
                      let countH = 0, countT = 0, countS = 0, countI = 0, countA = 0;
                      KBM_HOURS.forEach(j => {
                        const rec = attendanceRecords[`${selectedDate}_${santri.id}_${j}`];
                        const isHourActive = dayAgenda ? (dayAgenda.jam_aktif?.includes(j) ?? true) : true;
                        if (isHourActive && dayAgenda?.status !== 'libur') {
                          const st = rec?.status || 'H';
                          if (st === 'H') countH++;
                          else if (st === 'T') countT++;
                          else if (st === 'S') countS++;
                          else if (st === 'I') countI++;
                          else if (st === 'A') countA++;
                        }
                      });

                      return (
                        <tr key={santri.id} className="hover:bg-emerald-50/20 transition-colors">
                          <td className="py-2.5 px-2 text-center text-gray-400 font-semibold">{rowNum}</td>
                          <td className="py-2.5 px-4 font-bold text-gray-900">
                            {/* Poin 3: Teks nama santri bisa diklik, tanpa NIS */}
                            <button
                              type="button"
                              onClick={() => handleOpenStudentDetail(santri)}
                              className="text-left group flex flex-col focus:outline-none cursor-pointer"
                              title="Klik untuk melihat data & atur kelas santri"
                            >
                              <span className="text-xs sm:text-sm font-extrabold text-gray-900 group-hover:text-emerald-700 group-hover:underline transition-colors">
                                {formatSantriName(santri.nama_lengkap)}
                              </span>
                              {split && (
                                <span 
                                  title={`Jam 1-4: Kelas ${split.kelas_jam_1_4} | Jam 5-7: Kelas ${split.kelas_jam_5_7}`}
                                  className="text-[10px] bg-amber-100 text-amber-900 font-bold px-1.5 py-0.2 rounded-md border border-amber-300 w-fit mt-0.5"
                                >
                                  Split: {split.kelas_jam_1_4} / {split.kelas_jam_5_7}
                                </span>
                              )}
                            </button>
                          </td>
                          <td className="py-2.5 px-2 text-center text-gray-600 font-semibold">
                            <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-md font-bold text-[11px]">
                              {santri.kelas || '-'}
                            </span>
                          </td>

                          {/* Poin 2: Setel 1 Hari (7 Jam) dengan Default H */}
                          <td className="py-2.5 px-2 text-center border-l border-gray-100 bg-emerald-50/15">
                            <div className="flex items-center justify-center">
                              <div className="inline-flex rounded-xl p-0.5 bg-gray-100 border border-gray-200 gap-0.5 shadow-2xs">
                                {KBM_STATUS_LIST.map(st => {
                                  const fullStatus = getStudentFullDayStatus(santri.id);
                                  const isSelected = fullStatus === st;
                                  const meta = STATUS_META[st];
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      disabled={dayAgenda?.status === 'libur'}
                                      onClick={() => handleSetStudentFullDay(santri.id, st)}
                                      title={`Setel ${meta.label} Sehari Penuh (7 Jam)`}
                                      className={`w-6 h-6 text-[10px] font-black rounded-lg transition-all cursor-pointer ${
                                        isSelected 
                                          ? `${meta.bg} shadow-xs scale-105 z-10 ring-1 ring-black/10` 
                                          : 'text-gray-400 hover:text-gray-700 hover:bg-white'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </td>

                          {/* Poin 1: Jam 1 s.d. 7 Columns (Compact Modern Dropdown) */}
                          {KBM_HOURS.map(jam => {
                            const isHourActive = dayAgenda ? (dayAgenda.jam_aktif?.includes(jam) ?? true) : true;
                            const isHoliday = dayAgenda?.status === 'libur';
                            const recordId = `${selectedDate}_${santri.id}_${jam}`;
                            const record = attendanceRecords[recordId];
                            const currentStatus: KbmStatus = record?.status || 'H';
                            const targetClassForHour = getStudentClassForHour(santri, split, jam);

                            // Jika guru sedang memfilter kelas X, tapi siswa ini pada jam ini sedang berada di kelas Y (karena split)
                            const isDifferentClassThisHour = selectedKelas !== 'all' && targetClassForHour !== selectedKelas;

                            if (isHoliday || !isHourActive) {
                              return (
                                <td key={jam} className="py-2 px-1 text-center border-l border-gray-100 bg-gray-50/70">
                                  <span className="text-[10px] text-gray-300 font-black select-none">-</span>
                                </td>
                              );
                            }

                            if (isDifferentClassThisHour) {
                              return (
                                <td key={jam} className="py-2 px-1 text-center border-l border-gray-100 bg-amber-50/40" title={`Santri mengikuti jam ini di Kelas ${targetClassForHour}`}>
                                  <div className="flex flex-col items-center">
                                    <span className="text-[10px] font-bold text-amber-800 leading-tight">
                                      di {targetClassForHour}
                                    </span>
                                  </div>
                                </td>
                              );
                            }

                            return (
                              <td key={jam} className="py-2 px-1 text-center border-l border-gray-100">
                                <div className="flex justify-center">
                                  <select
                                    value={currentStatus}
                                    onChange={(e) => handleToggleStatus(santri.id, jam, e.target.value as KbmStatus)}
                                    className={`w-7 h-7 sm:w-8 sm:h-8 text-xs font-black rounded-xl text-center cursor-pointer transition-all border shadow-xs outline-none focus:ring-2 focus:ring-emerald-500 ${
                                      currentStatus === 'H' 
                                        ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700' 
                                        : currentStatus === 'T'
                                        ? 'bg-violet-600 text-white border-violet-700 hover:bg-violet-700'
                                        : currentStatus === 'S' 
                                        ? 'bg-amber-500 text-white border-amber-600 hover:bg-amber-600' 
                                        : currentStatus === 'I' 
                                        ? 'bg-sky-500 text-white border-sky-600 hover:bg-sky-600' 
                                        : 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700'
                                    }`}
                                    title={`Jam ${jam}: ${STATUS_META[currentStatus].label}${record?.recorded_by ? ` • Diinput oleh: ${record.recorded_by}` : ''}`}
                                  >
                                    <option value="H" className="bg-white text-emerald-800 font-bold">H</option>
                                    <option value="T" className="bg-white text-violet-800 font-bold">T</option>
                                    <option value="S" className="bg-white text-amber-800 font-bold">S</option>
                                    <option value="I" className="bg-white text-sky-800 font-bold">I</option>
                                    <option value="A" className="bg-white text-rose-800 font-bold">A</option>
                                  </select>
                                </div>
                              </td>
                            );
                          })}

                          {/* Rangkuman Hari Ini */}
                          <td className="py-2.5 px-2 text-center border-l border-gray-100">
                            <div className="flex items-center justify-center flex-wrap gap-1 font-bold text-[10px]">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800" title="Hadir Tepat Waktu">{countH}H</span>
                              {countT > 0 && <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800" title="Terlambat">{countT}T</span>}
                              {countS > 0 && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800" title="Sakit">{countS}S</span>}
                              {countI > 0 && <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800" title="Izin">{countI}I</span>}
                              {countA > 0 && <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-black animate-pulse" title="Alpha">{countA}A</span>}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINASI 100 SANTRI / HALAMAN & KETERANGAN 5 STATUS (ITEMS #15 & #16) */}
            <div className="bg-gray-50/80 p-3.5 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-bold text-gray-700">Keterangan:</span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> H = Hadir Tepat Waktu
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-violet-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-500"></span> T = Terlambat
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> S = Sakit
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-sky-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500"></span> I = Izin
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600"></span> A = Alpha
                </span>
              </div>

              {displayedStudents.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {(dailyPage - 1) * PAGE_SIZE + 1}–{Math.min(dailyPage * PAGE_SIZE, displayedStudents.length)} dari {displayedStudents.length} santri (Hal {dailyPage}/{totalDailyPages})
                  </span>
                  {totalDailyPages > 1 && (
                    <div className="flex items-center gap-1">
                      <IconButton
                        onClick={() => setDailyPage(p => Math.max(1, p - 1))}
                        disabled={dailyPage <= 1}
                        icon={<ChevronLeft className="w-3.5 h-3.5" />}
                        label="Halaman Sebelumnya"
                        variant="gray"
                        size="sm"
                      />
                      <IconButton
                        onClick={() => setDailyPage(p => Math.min(totalDailyPages, p + 1))}
                        disabled={dailyPage >= totalDailyPages}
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
        </div>
      )}

      {/* TAB 2: REKAP BULANAN & PERSENTASE KEHADIRAN (Lazy-Loaded) */}
      {activeTab === 'rekap' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Memuat rekap bulanan...</div>}>
          <KbmRekapBulananTab
            rekapMonth={rekapMonth}
            setRekapMonth={setRekapMonth}
            rekapYear={rekapYear}
            setRekapYear={setRekapYear}
            rekapKelas={rekapKelas}
            setRekapKelas={setRekapKelas}
            classList={classList}
            includeSickAndPermitAsAbsent={includeSickAndPermitAsAbsent}
            setIncludeSickAndPermitAsAbsent={setIncludeSickAndPermitAsAbsent}
            monthlyRecap={monthlyRecap}
            loadingRecap={loadingRecap}
            searchRecap={searchRecap}
            setSearchRecap={setSearchRecap}
            rekapSortBy={rekapSortBy}
            setRekapSortBy={setRekapSortBy}
            sortedFilteredRecaps={sortedFilteredRecaps}
            paginatedRecaps={paginatedRecaps}
            rekapPage={rekapPage}
            setRekapPage={setRekapPage}
            totalRekapPages={totalRekapPages}
            pageSize={PAGE_SIZE}
            handleExportExcel={handleExportExcel}
            onOpenStatusDetail={setStatusDetailModal}
          />
        </Suspense>
      )}

      {/* TAB 3: PEMBAGIAN KELAS SISWA (Jam 1-4 vs Jam 5-7, Lazy-Loaded) */}
      {activeTab === 'split' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Memuat jadwal lintas jam...</div>}>
          <KbmSplitTab
            studentSplits={studentSplits}
            searchSplit={searchSplit}
            setSearchSplit={setSearchSplit}
            onAddSplit={() => {
              setEditingSplit(null);
              setSplitSantriId('');
              setSplitKelas14('');
              setSplitKelas57('');
              setSplitSearchText('');
              setIsSplitModalOpen(true);
            }}
            onEditSplit={handleOpenEditSplit}
            onDeleteSplit={handleDeleteSplit}
          />
        </Suspense>
      )}

      {/* TAB 4: AGENDA & KALENDER LIBUR KBM (Lazy-Loaded) */}
      {activeTab === 'agenda' && (
        <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Memuat agenda &amp; kalender libur...</div>}>
          <KbmAgendaTab
            rekapMonth={rekapMonth}
            rekapYear={rekapYear}
            agendasMonthMap={agendasMonthMap}
            onAddAgenda={() => {
              setAgendaFormDate(selectedDate);
              setAgendaFormStatus('libur');
              setAgendaFormHours([]);
              setAgendaFormDesc('');
              setIsAgendaModalOpen(true);
            }}
            onEditAgenda={ag => {
              setAgendaFormDate(ag.tgl);
              setAgendaFormStatus(ag.status);
              setAgendaFormHours(ag.jam_aktif || []);
              setAgendaFormDesc(ag.keterangan);
              setIsAgendaModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* MODALS KBM (Lazy-Loaded) */}
      {isAgendaModalOpen && (
        <Suspense fallback={null}>
          <KbmAgendaModal
            isOpen={isAgendaModalOpen}
            onClose={() => setIsAgendaModalOpen(false)}
            agendaFormDate={agendaFormDate}
            setAgendaFormDate={setAgendaFormDate}
            agendaFormStatus={agendaFormStatus}
            setAgendaFormStatus={setAgendaFormStatus}
            agendaFormHours={agendaFormHours}
            setAgendaFormHours={setAgendaFormHours}
            agendaFormDesc={agendaFormDesc}
            setAgendaFormDesc={setAgendaFormDesc}
            onSubmit={handleSaveAgendaModal}
          />
        </Suspense>
      )}

      {isSplitModalOpen && (
        <Suspense fallback={null}>
          <KbmSplitModal
            isOpen={isSplitModalOpen}
            onClose={() => setIsSplitModalOpen(false)}
            editingSplit={editingSplit}
            santriList={santriList}
            searchedActiveSantri={searchedActiveSantri}
            splitSantriId={splitSantriId}
            setSplitSantriId={setSplitSantriId}
            splitSearchText={splitSearchText}
            setSplitSearchText={setSplitSearchText}
            splitKelas14={splitKelas14}
            setSplitKelas14={setSplitKelas14}
            splitKelas57={splitKelas57}
            setSplitKelas57={setSplitKelas57}
            classList={classList}
            onSubmit={handleSaveSplitModal}
          />
        </Suspense>
      )}

      {selectedStudentForDetail && (
        <Suspense fallback={null}>
          <KbmStudentDetailModal
            student={selectedStudentForDetail}
            onClose={() => setSelectedStudentForDetail(null)}
            detailIsSplit={detailIsSplit}
            setDetailIsSplit={setDetailIsSplit}
            detailKelas14={detailKelas14}
            setDetailKelas14={setDetailKelas14}
            detailKelas57={detailKelas57}
            setDetailKelas57={setDetailKelas57}
            savingDetailSplit={savingDetailSplit}
            classList={classList}
            onSubmit={handleSaveStudentDetailClass}
          />
        </Suspense>
      )}

      {isSaveScopeModalOpen && (
        <Suspense fallback={null}>
          <KbmSaveScopeModal
            isOpen={isSaveScopeModalOpen}
            onClose={() => setIsSaveScopeModalOpen(false)}
            selectedDate={selectedDate}
            selectedKelas={selectedKelas}
            displayedStudentsCount={displayedStudents.length}
            modifiedHours={modifiedHours}
            teacherHoursForSelectedClass={teacherHoursForSelectedClass}
            dayAgenda={dayAgenda}
            onExecuteSave={executeSaveAttendance}
          />
        </Suspense>
      )}

      {isInputterInfoOpen && (
        <Suspense fallback={null}>
          <KbmInputterInfoModal
            isOpen={isInputterInfoOpen}
            onClose={() => setIsInputterInfoOpen(false)}
            selectedDate={selectedDate}
            todayInputtersByHour={todayInputtersByHour}
          />
        </Suspense>
      )}

      {statusDetailModal && (
        <Suspense fallback={null}>
          <KbmStatusDetailModal
            modalData={statusDetailModal}
            onClose={() => setStatusDetailModal(null)}
          />
        </Suspense>
      )}

      {/* Modal OCR Foto Absensi KBM (Lazy-Loaded) */}
      {isOcrModalOpen && (
        <Suspense fallback={null}>
          <KbmOcrModal
            isOpen={isOcrModalOpen}
            onClose={() => setIsOcrModalOpen(false)}
            selectedDate={selectedDate}
            selectedKelas={selectedKelas}
            studentsInView={displayedStudents}
            allActiveStudents={activeSantriList}
            studentSplits={studentSplits}
            currentUser={currentUser}
            onApplied={async (appliedDates, appliedCount) => {
              const targetDate = appliedDates.includes(selectedDate) ? selectedDate : (appliedDates[0] || selectedDate);
              if (targetDate !== selectedDate) {
                setSelectedDate(targetDate);
              } else {
                const refreshed = await fetchDayAttendance(targetDate);
                setAttendanceRecords(refreshed);
                setIsSavedInDb(true);
                setHasUnsavedChanges(false);
              }
              setSaveSuccessMsg(`OCR berhasil menerapkan ${appliedCount} data jam presensi (${appliedDates.join(', ')})!`);
              setTimeout(() => setSaveSuccessMsg(null), 5000);
            }}
          />
        </Suspense>
      )}

    </div>
  );
}
