import { useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from 'react';
import {
  Download,
  Upload,
  Save,
  Calculator,
  Sliders,
  Sparkles,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  GraduationCap,
  Users,
  Award,
  RefreshCw,
  Info,
  X,
  Edit3,
  UserCheck,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import {
  getTeacherProfileFromUser,
  getTeacherAssignments,
  fetchClassGrades,
  saveClassGrades,
  downloadNilaiExcelTemplate,
  calculateRataUH,
  calculateNilaiRaport,
  getLocalBobotNilai,
  saveLocalBobotNilai
} from '../../services/nilaiService';
import { getActiveKkm, saveKkmSettings } from '../../services/academicSettingsService';
import { computeSubjectAttendancePercentages } from '../../services/kbmAbsensiService';
import { hasAnyRole } from '../../utils/roleUtils';
import { getPredikatRaport, scoreToArabicWords } from '../../data/initialRaportData';
import { formatSantriName } from '../../utils/nameFormat';
import type { NilaiSiswaItem, BobotNilaiConfig, TeacherMapelAssignment } from '../../types/nilai';
import { ALL_SANTRIVA_CLASSES } from '../../types/nilai';
import type { MasterGuru } from '../../types/jadwal';
const NilaiExcelUploadModal = lazy(() =>
  import('./NilaiExcelUploadModal').then(m => ({ default: m.NilaiExcelUploadModal }))
);
const NilaiBobotModal = lazy(() =>
  import('./NilaiBobotModal').then(m => ({ default: m.NilaiBobotModal }))
);
const GradeCleanupRestoreModal = lazy(() =>
  import('../raport/GradeCleanupRestoreModal').then(m => ({ default: m.GradeCleanupRestoreModal }))
);

interface Props {
  userProfile?: any;
}

export default function NilaiDashboard({ userProfile }: Props) {
  // Filter Periode
  const [tahunAjaran, setTahunAjaran] = useState('2026/2027');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');

  // Identitas Guru & Mapel
  const [isAdmin, setIsAdmin] = useState(false);
  const [allTeachers, setAllTeachers] = useState<MasterGuru[]>([]);
  const [selectedTeacherKode, setSelectedTeacherKode] = useState<string>('');
  
  const [assignments, setAssignments] = useState<TeacherMapelAssignment[]>([]);
  const [selectedMapelId, setSelectedMapelId] = useState<string>('');
  const [selectedKelas, setSelectedKelas] = useState<string>('Kelas 7 PUTRA');

  // Nilai Data & State
  const [grades, setGrades] = useState<NilaiSiswaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Bobot & Modal
  const [bobot, setBobot] = useState<BobotNilaiConfig>(getLocalBobotNilai());
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isBobotModalOpen, setIsBobotModalOpen] = useState(false);
  const [cleanupModalState, setCleanupModalState] = useState<{
    isOpen: boolean;
    tab: 'clean' | 'restore';
  }>({ isOpen: false, tab: 'clean' });
  const [selectedSantriModal, setSelectedSantriModal] = useState<{
    item: NilaiSiswaItem;
    index: number;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // KKM & Peringatan Nilai Di Bawah KKM (Items #7 & #8)
  const [kkmRevision, setKkmRevision] = useState(0);
  const [isKkmModalOpen, setIsKkmModalOpen] = useState(false);
  const [kkmEditValue, setKkmEditValue] = useState<number>(70);
  const [confirmedBelowKkmMap, setConfirmedBelowKkmMap] = useState<Record<string, number>>({});
  const [belowKkmWarningList, setBelowKkmWarningList] = useState<Array<{ santri_id: string; nama_santri: string; nilai: number }>>([]);
  const [highlightedBelowKkmIds, setHighlightedBelowKkmIds] = useState<string[]>([]);
  const [syncingAttendance, setSyncingAttendance] = useState(false);
  const [attendanceAutoSourceInfo, setAttendanceAutoSourceInfo] = useState<string | null>(null);

  const canManageKkm = useMemo(() => {
    if (isAdmin) return true;
    return hasAnyRole(userProfile, ['Super Admin', 'Admin', 'Waka Kurikulum', 'Kurikulum']);
  }, [isAdmin, userProfile]);

  // 1. Inisialisasi Deteksi Profil Pengguna & Guru
  useEffect(() => {
    async function initUserTeacher() {
      setLoading(true);
      const info = await getTeacherProfileFromUser(userProfile);
      setIsAdmin(info.isAdmin);
      setAllTeachers(info.allTeachers);
      
      if (info.teacher) {
        setSelectedTeacherKode(info.teacher.kode);
      } else if (info.isAdmin && info.allTeachers.length > 0) {
        // Jika Admin, default ke guru pertama atau mode admin
        setSelectedTeacherKode(info.allTeachers[0]?.kode || '');
      }
    }
    initUserTeacher();
  }, [userProfile]);

  // 2. Muat Daftar Mapel & Kelas Berdasarkan Guru Terpilih
  useEffect(() => {
    async function loadAssignments() {
      const list = await getTeacherAssignments(selectedTeacherKode, isAdmin);
      setAssignments(list);

      if (list.length > 0) {
        // Jika mapel sebelumnya tidak ada dalam daftar baru, pilih mapel pertama
        const exists = list.some(a => a.mapel_id === selectedMapelId);
        if (!exists) {
          const first = list[0];
          setSelectedMapelId(first.mapel_id);
          if (first.kelas_list.length > 0) {
            setSelectedKelas(first.kelas_list[0]);
          }
        }
      } else {
        setSelectedMapelId('');
      }
    }
    loadAssignments();
  }, [selectedTeacherKode, isAdmin]);

  // Mapel yang saat ini terpilih
  const currentAssignment = useMemo(() => {
    return assignments.find(a => a.mapel_id === selectedMapelId) || assignments[0] || null;
  }, [assignments, selectedMapelId]);

  const activeKkm = useMemo(() => {
    void kkmRevision;
    return getActiveKkm(currentAssignment?.nama_mapel, tahunAjaran, semester);
  }, [currentAssignment?.nama_mapel, tahunAjaran, semester, kkmRevision]);

  // Daftar kelas yang dapat dipilih untuk mapel ini
  const availableClasses = useMemo(() => {
    if (currentAssignment && currentAssignment.kelas_list.length > 0) {
      return currentAssignment.kelas_list;
    }
    return [...ALL_SANTRIVA_CLASSES];
  }, [currentAssignment]);

  // Pastikan kelas terpilih valid
  useEffect(() => {
    if (availableClasses.length > 0 && !availableClasses.includes(selectedKelas)) {
      setSelectedKelas(availableClasses[0]);
    }
  }, [availableClasses, selectedKelas]);

  // 3. Muat Data Nilai Sekelas (Loading Sekali & Instan Menggunakan Cache)
  const loadGradesData = async (force = false) => {
    if (!selectedKelas || !currentAssignment) {
      setGrades([]);
      setLoading(false);
      return;
    }

    const sessionCacheKey = `dashboard_grades_${selectedKelas}_${currentAssignment.mapel_id}_${tahunAjaran}_${semester}`;

    // Gunakan cache session agar saat beralih tab tidak perlu loading screen berulang
    if (!force) {
      try {
        const cached = sessionStorage.getItem(sessionCacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setGrades(parsed);
            setLoading(false);
            return;
          }
        }
      } catch { /* ignore */ }
    }

    setLoading(true);
    setSaveSuccessMsg(null);
    try {
      const data = await fetchClassGrades({
        kelas: selectedKelas,
        mapelId: currentAssignment.mapel_id,
        namaMapel: currentAssignment.nama_mapel,
        tahunAjaran,
        semester,
        kodeGuru: currentAssignment.kode_guru,
        namaGuru: currentAssignment.nama_guru,
        forceRefresh: force
      });

      // Otomatis ambil persentase kehadiran dari Absensi KBM pelajaran yang sedang diinput (Item #9)
      let enrichedData = data;
      try {
        const attMap = await computeSubjectAttendancePercentages({
          kelas: selectedKelas,
          namaMapel: currentAssignment.nama_mapel,
          tahunAjaran,
          semester,
          studentIds: data.map(d => d.santri_id)
        });
        const matchedCount = Object.keys(attMap).length;
        if (matchedCount > 0) {
          const activeBobot = getLocalBobotNilai(currentAssignment.mapel_id);
          enrichedData = data.map(g => {
            const att = attMap[g.santri_id];
            if (!att) return g;
            const rataUh = calculateRataUH(g.uh1, g.uh2, g.uh3);
            const hasScores = g.uh1 !== null || g.uh2 !== null || g.uh3 !== null || g.uas !== null;
            const raport = hasScores ? calculateNilaiRaport(rataUh, g.uas, att.persen, activeBobot) : g.nilai_raport;
            const pred = getPredikatRaport(raport, activeKkm);
            return {
              ...g,
              kehadiran: att.persen,
              nilai_raport: raport,
              predikat_ar: pred.ar,
              predikat_id: pred.id,
              nilai_huruf_ar: scoreToArabicWords(raport)
            };
          });
          setAttendanceAutoSourceInfo(`Persentase kehadiran otomatis disinkronkan dari Absensi KBM (${matchedCount} santri).`);
        } else {
          setAttendanceAutoSourceInfo(null);
        }
      } catch {
        setAttendanceAutoSourceInfo(null);
      }

      setGrades(enrichedData);
      setDirty(false);
      setHighlightedBelowKkmIds([]);
      try {
        sessionStorage.setItem(sessionCacheKey, JSON.stringify(enrichedData));
      } catch { /* ignore */ }
    } catch (err) {
      console.error('Gagal memuat nilai kelas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGradesData();
  }, [selectedKelas, selectedMapelId, tahunAjaran, semester]);

  // Muat bobot spesifik mata pelajaran saat mapel berubah
  useEffect(() => {
    if (currentAssignment) {
      setBobot(getLocalBobotNilai(currentAssignment.mapel_id));
    }
  }, [selectedMapelId, currentAssignment]);

  // 4. Update Nilai Satu Santri di Tabel (Kehadiran & UAS, PTS Dihilangkan)
  const handleScoreChange = (
    index: number,
    field: 'uh1' | 'uh2' | 'uh3' | 'uas' | 'kehadiran' | 'nilai_raport' | 'catatan',
    valStr: string
  ) => {
    setDirty(true);
    const updated = [...grades];
    const target = { ...updated[index] };

    if (field === 'catatan') {
      target.catatan = valStr;
      updated[index] = target;
      setGrades(updated);
      setSelectedSantriModal(prev => (prev && prev.index === index ? { ...prev, item: target } : prev));
      return;
    }

    let numVal: number | null = parseFloat(valStr);
    if (valStr.trim() === '' || isNaN(numVal)) {
      numVal = null;
    } else {
      numVal = Math.min(100, Math.max(0, numVal));
    }

    if (field === 'nilai_raport') {
      target.nilai_raport = numVal !== null ? numVal : 0;
    } else {
      target[field] = numVal;
      // Hitung ulang Rata-rata UH
      const rataUh = calculateRataUH(target.uh1, target.uh2, target.uh3);
      target.rata_uh = rataUh;
      target.nilai_raport = calculateNilaiRaport(rataUh, target.uas, target.kehadiran, bobot);
    }

    // Hitung Predikat & Terbilang Arab
    const pred = getPredikatRaport(target.nilai_raport, activeKkm);
    target.predikat_ar = pred.ar;
    target.predikat_id = pred.id;
    target.nilai_huruf_ar = scoreToArabicWords(target.nilai_raport);
    target.updated_at = new Date().toISOString();

    updated[index] = target;
    setGrades(updated);
    setSelectedSantriModal(prev => (prev && prev.index === index ? { ...prev, item: target } : prev));

    if (selectedKelas && currentAssignment) {
      const sessionCacheKey = `dashboard_grades_${selectedKelas}_${currentAssignment.mapel_id}_${tahunAjaran}_${semester}`;
      try { sessionStorage.setItem(sessionCacheKey, JSON.stringify(updated)); } catch { /* ignore */ }
    }
  };

  // 5. Kalkulasi Massal Seluruh Nilai Raport Berdasarkan Bobot
  const handleCalculateAllRaport = () => {
    setDirty(true);
    const updated = grades.map(g => {
      const rataUh = calculateRataUH(g.uh1, g.uh2, g.uh3);
      const raport = calculateNilaiRaport(rataUh, g.uas, g.kehadiran, bobot);
      const pred = getPredikatRaport(raport, activeKkm);
      return {
        ...g,
        rata_uh: rataUh,
        nilai_raport: raport,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(raport),
        updated_at: new Date().toISOString()
      };
    });
    setGrades(updated);

    if (selectedKelas && currentAssignment) {
      const sessionCacheKey = `dashboard_grades_${selectedKelas}_${currentAssignment.mapel_id}_${tahunAjaran}_${semester}`;
      try { sessionStorage.setItem(sessionCacheKey, JSON.stringify(updated)); } catch { /* ignore */ }
    }
  };

  // 6. Isi Cepat Nilai Standar (KKM / 75) untuk santri yang masih kosong
  const handleQuickFillDefaults = () => {
    setDirty(true);
    const updated = grades.map(g => {
      const baseline = 75;
      const uh1 = g.uh1 !== null ? g.uh1 : baseline;
      const uas = g.uas !== null ? g.uas : baseline;
      const kehadiran = g.kehadiran !== null && g.kehadiran !== undefined ? g.kehadiran : 100;
      const rataUh = calculateRataUH(uh1, g.uh2, g.uh3);
      const raport = calculateNilaiRaport(rataUh, uas, kehadiran, bobot);
      const pred = getPredikatRaport(raport, activeKkm);
      return {
        ...g,
        uh1,
        uas,
        kehadiran,
        rata_uh: rataUh,
        nilai_raport: raport,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(raport),
        updated_at: new Date().toISOString()
      };
    });
    setGrades(updated);

    if (selectedKelas && currentAssignment) {
      const sessionCacheKey = `dashboard_grades_${selectedKelas}_${currentAssignment.mapel_id}_${tahunAjaran}_${semester}`;
      try { sessionStorage.setItem(sessionCacheKey, JSON.stringify(updated)); } catch { /* ignore */ }
    }
  };

  const handleSyncKbmAttendance = async () => {
    if (!currentAssignment || grades.length === 0) return;
    setSyncingAttendance(true);
    try {
      const attMap = await computeSubjectAttendancePercentages({
        kelas: selectedKelas,
        namaMapel: currentAssignment.nama_mapel,
        tahunAjaran,
        semester,
        studentIds: grades.map(g => g.santri_id)
      });
      const count = Object.keys(attMap).length;
      if (count === 0) {
        setAttendanceAutoSourceInfo('Belum ada catatan Absensi KBM pada semester ini untuk kelas/mapel terpilih.');
        return;
      }
      setDirty(true);
      const updated = grades.map(g => {
        const att = attMap[g.santri_id];
        if (!att) return g;
        const rataUh = calculateRataUH(g.uh1, g.uh2, g.uh3);
        const raport = calculateNilaiRaport(rataUh, g.uas, att.persen, bobot);
        const pred = getPredikatRaport(raport);
        return {
          ...g,
          kehadiran: att.persen,
          rata_uh: rataUh,
          nilai_raport: raport,
          predikat_ar: pred.ar,
          predikat_id: pred.id,
          nilai_huruf_ar: scoreToArabicWords(raport),
          updated_at: new Date().toISOString()
        };
      });
      setGrades(updated);
      setAttendanceAutoSourceInfo(`Kehadiran ${count} santri berhasil diperbarui otomatis dari Absensi KBM.`);
    } finally {
      setSyncingAttendance(false);
    }
  };

  // 7. Simpan Semua Nilai & Sinkronkan ke Raport Semester (dengan Peringatan KKM - Item #8)
  const executeSaveAll = async () => {
    if (!currentAssignment || grades.length === 0) return;
    setSaving(true);
    setSaveSuccessMsg(null);

    try {
      const result = await saveClassGrades({
        grades,
        kelas: selectedKelas,
        mapelId: currentAssignment.mapel_id,
        namaMapel: currentAssignment.nama_mapel,
        tahunAjaran,
        semester
      });

      setDirty(false);
      setHighlightedBelowKkmIds([]);
      setSaveSuccessMsg(`Berhasil menyimpan ${grades.length} nilai & tersinkronisasi otomatis dengan ${result.syncedRaportCount} Raport Santri!`);
      setTimeout(() => setSaveSuccessMsg(null), 5000);
    } catch (err: any) {
      alert('Gagal menyimpan nilai: ' + (err.message || 'Terjadi kesalahan sistem'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async () => {
    if (!currentAssignment || grades.length === 0) return;
    const contextPrefix = `${currentAssignment.mapel_id}:${selectedKelas}:${tahunAjaran}:${semester}`;
    const unconfirmedBelow = grades
      .filter(g => {
        const hasAnyInput = g.nilai_raport > 0 || g.uh1 !== null || g.uh2 !== null || g.uh3 !== null || g.uas !== null;
        if (!hasAnyInput) return false;
        if (g.nilai_raport >= activeKkm) return false;
        const ackKey = `${contextPrefix}:${g.santri_id}`;
        return confirmedBelowKkmMap[ackKey] !== g.nilai_raport;
      })
      .map(g => ({
        santri_id: g.santri_id,
        nama_santri: formatSantriName(g.nama_santri),
        nilai: g.nilai_raport
      }));

    if (unconfirmedBelow.length > 0) {
      setBelowKkmWarningList(unconfirmedBelow);
      return;
    }

    await executeSaveAll();
  };

  const handleConfirmBelowKkmAlreadyCorrect = async () => {
    if (!currentAssignment) return;
    const contextPrefix = `${currentAssignment.mapel_id}:${selectedKelas}:${tahunAjaran}:${semester}`;
    const nextAck = { ...confirmedBelowKkmMap };
    belowKkmWarningList.forEach(item => {
      nextAck[`${contextPrefix}:${item.santri_id}`] = item.nilai;
    });
    setConfirmedBelowKkmMap(nextAck);
    setBelowKkmWarningList([]);
    await executeSaveAll();
  };

  const handleRejectBelowKkmToEdit = () => {
    setHighlightedBelowKkmIds(belowKkmWarningList.map(i => i.santri_id));
    setBelowKkmWarningList([]);
  };

  const handleOpenKkmEditor = () => {
    setKkmEditValue(activeKkm);
    setIsKkmModalOpen(true);
  };

  const handleSaveQuickKkm = async () => {
    const val = Math.min(100, Math.max(0, Math.round(Number(kkmEditValue) || 0)));
    await saveKkmSettings(val, {}, tahunAjaran, semester);
    setKkmRevision(r => r + 1);
    setIsKkmModalOpen(false);
    setSaveSuccessMsg(`Nilai KKM untuk seluruh mata pelajaran berhasil diperbarui menjadi ${val}!`);
    setTimeout(() => setSaveSuccessMsg(null), 3500);
  };

  // 8. Unduh Template Excel
  const handleDownloadTemplate = async () => {
    if (!currentAssignment) return;
    try {
      await downloadNilaiExcelTemplate({
        kelas: selectedKelas,
        mapelId: currentAssignment.mapel_id,
        namaMapel: currentAssignment.nama_mapel,
        namaGuru: currentAssignment.nama_guru,
        tahunAjaran,
        semester,
        grades
      });
    } catch (e) {
      alert('Gagal mengunduh template Excel.');
    }
  };

  // 9. Terapkan Hasil Upload Excel
  const handleApplyUploadGrades = (updated: NilaiSiswaItem[]) => {
    setGrades(updated);
    setDirty(true);
    setSaveSuccessMsg('Data nilai dari Excel berhasil dimuat ke tabel! Klik "Simpan Semua Nilai" untuk menyimpan perubahan.');
  };

  // 10. Update Bobot
  const handleSaveBobot = (newBobot: BobotNilaiConfig) => {
    setBobot(newBobot);
    saveLocalBobotNilai(newBobot, currentAssignment?.mapel_id);
    // Hitung ulang raport dengan bobot baru
    setDirty(true);
    const updated = grades.map(g => {
      const rataUh = calculateRataUH(g.uh1, g.uh2, g.uh3);
      const raport = calculateNilaiRaport(rataUh, g.uas, g.kehadiran, newBobot);
      const pred = getPredikatRaport(raport);
      return {
        ...g,
        rata_uh: rataUh,
        nilai_raport: raport,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(raport)
      };
    });
    setGrades(updated);
    if (selectedKelas && currentAssignment) {
      const sessionCacheKey = `dashboard_grades_${selectedKelas}_${currentAssignment.mapel_id}_${tahunAjaran}_${semester}`;
      try { sessionStorage.setItem(sessionCacheKey, JSON.stringify(updated)); } catch { /* ignore */ }
    }
  };

  // Statistik Ringkas
  const stats = useMemo(() => {
    const total = grades.length;
    if (total === 0) return { total: 0, rated: 0, avg: 0, max: 0, min: 0 };

    const ratedCount = grades.filter(g => g.nilai_raport > 0).length;
    const scores = grades.map(g => g.nilai_raport);
    const sum = scores.reduce((acc, curr) => acc + curr, 0);
    const avg = Number((sum / total).toFixed(1));
    const max = Math.max(...scores);
    const min = Math.min(...scores);

    return { total, rated: ratedCount, avg, max, min };
  }, [grades]);

  // Filter Baris Santri (deferred agar input tetap instan)
  const filteredGrades = useMemo(() => {
    if (!deferredSearchQuery.trim()) return grades;
    const q = deferredSearchQuery.toLowerCase();
    return grades.filter(
      g =>
        g.nama_santri.toLowerCase().includes(q) ||
        (g.nis && g.nis.includes(q))
    );
  }, [grades, deferredSearchQuery]);

  return (
    <div className="ui-page pb-8">
      
      {/* Filter Bar: Periode, Guru (Jika Admin), Mata Pelajaran, dan Kelas */}
      <div className="ui-card p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          
          {/* Tahun Ajaran */}
          <div>
            <label className="ui-label uppercase">
              Tahun Ajaran
            </label>
            <select
              value={tahunAjaran}
              onChange={e => setTahunAjaran(e.target.value)}
              className="ui-input !bg-slate-50/70 focus:!bg-white font-bold tabular-nums"
            >
              <option value="2026/2027">2026/2027</option>
              <option value="2025/2026">2025/2026</option>
            </select>
          </div>

          {/* Semester */}
          <div>
            <label className="ui-label uppercase">
              Semester
            </label>
            <select
              value={semester}
              onChange={e => setSemester(e.target.value as 'Ganjil' | 'Genap')}
              className="ui-input !bg-slate-50/70 focus:!bg-white font-bold"
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          </div>

          {/* Pemilih Guru (Khusus Super Admin) */}
          {isAdmin && (
            <div>
              <label className="ui-label uppercase">
                Pilih Guru Pengampu
              </label>
              <select
                value={selectedTeacherKode}
                onChange={e => setSelectedTeacherKode(e.target.value)}
                className="ui-input !bg-purple-50/50 !border-purple-200 font-bold text-purple-950 focus:!bg-white"
              >
                {allTeachers.map(t => (
                  <option key={t.kode} value={t.kode}>
                    [{t.kode}] {t.nama_guru}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Pelajaran (Hanya yang diajar oleh guru) */}
          <div className={isAdmin ? 'lg:col-span-1' : 'lg:col-span-2'}>
            <label className="ui-label uppercase">
              Pelajaran
            </label>
            <select
              value={selectedMapelId}
              onChange={e => setSelectedMapelId(e.target.value)}
              className="ui-input !bg-emerald-50/60 !border-emerald-200 font-extrabold text-emerald-950 focus:!bg-white"
            >
              {assignments.map(a => (
                <option key={a.mapel_id} value={a.mapel_id}>
                  {a.nama_mapel} ({a.nama_guru})
                </option>
              ))}
            </select>
          </div>

          {/* Kelas */}
          <div>
            <label className="ui-label uppercase">
              Pilih Kelas
            </label>
            <select
              value={selectedKelas}
              onChange={e => setSelectedKelas(e.target.value)}
              className="ui-input !bg-amber-50/70 !border-amber-200 font-extrabold text-amber-950 focus:!bg-white"
            >
              {availableClasses.map(k => (
                <option key={k} value={k}>
                  {k.startsWith('Kelas') ? k : `Kelas ${k}`}
                </option>
              ))}
            </select>
          </div>

        </div>

        {/* Notifikasi / Info Pembatasan Guru */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-xs text-slate-500 gap-2">
          <div className="flex items-center gap-1.5 text-emerald-900 font-medium">
            <Info className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {isAdmin 
                ? 'Mode Administrator: Anda dapat melihat dan mengubah seluruh nilai pelajaran.' 
                : `Anda login sebagai guru pengampu pelajaran: ${currentAssignment?.nama_mapel || '-'}. Akses nilai dibatasi hanya untuk kelas yang Anda ajar.`}
            </span>
          </div>

          {/* Bobot Aktif Info & Tombol Ubah Bobot (Pure Icon-Only) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="text-[11px] font-semibold text-emerald-850 bg-emerald-50/90 px-2.5 py-1 rounded-lg border border-emerald-200/80 flex items-center gap-1.5 select-none">
              <span className="font-extrabold text-emerald-900">Bobot:</span>
              <span>
                {bobot.aktif_uh !== false ? `UH ${bobot.persen_uh}% + ` : ''}
                {bobot.aktif_uas !== false ? `UAS ${bobot.persen_uas}% + ` : ''}
                {bobot.aktif_kehadiran !== false ? `Kehadiran ${bobot.persen_kehadiran}%` : ''}
                {bobot.aktif_tugas ? ` + Tugas ${bobot.persen_tugas}%` : ''}
              </span>
            </div>
            <IconButton
              onClick={() => setIsBobotModalOpen(true)}
              icon={<Sliders className="w-3.5 h-3.5" />}
              label="Klik untuk ubah persentase bobot & komponen penilaian"
              variant="gray"
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* PENGUMUMAN KKM YANG MUDAH DIBACA (ITEM #8 & #7) */}
      <div className="bg-gradient-to-r from-amber-50 via-amber-50/70 to-emerald-50/60 border-2 border-amber-300/90 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white font-black text-base flex items-center justify-center shadow-sm shrink-0">
            {activeKkm}
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-black text-amber-950 leading-snug">
              Pengumuman: Nilai Kriteria Ketuntasan Minimal (KKM) adalah <span className="underline decoration-amber-600 decoration-2">{activeKkm}</span>
            </p>
            <p className="text-[11px] text-amber-900/80 font-medium mt-0.5">
              Mata Pelajaran: <strong>{currentAssignment?.nama_mapel || '-'}</strong> &bull; Santri dengan nilai di bawah <strong>{activeKkm}</strong> akan ditandai merah dan diminta konfirmasi saat menyimpan.
            </p>
            {attendanceAutoSourceInfo && (
              <p className="text-[11px] text-emerald-800 font-semibold mt-0.5 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 shrink-0" /> {attendanceAutoSourceInfo}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <IconButton
            onClick={handleSyncKbmAttendance}
            disabled={syncingAttendance}
            icon={<UserCheck className={`w-4 h-4 ${syncingAttendance ? 'animate-pulse' : ''}`} />}
            label="Tarik Ulang Persentase Kehadiran Otomatis dari Absensi KBM"
            variant="sky"
            size="sm"
          />
          {canManageKkm && (
            <IconButton
              onClick={handleOpenKkmEditor}
              icon={<Edit3 className="w-4 h-4" />}
              label="Atur Nilai KKM (Admin / Waka Kurikulum)"
              variant="amber"
              size="sm"
            />
          )}
        </div>
      </div>

      {/* Ringkasan Statistik Nilai Kelas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 tabular-nums">
        <div className="ui-card p-3 sm:p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Santri Terdaftar</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1">{stats.total} Santri</p>
          <span className="text-[10px] text-slate-400">Kelas {selectedKelas}</span>
        </div>

        <div className="ui-card p-3 sm:p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Nilai Terinput</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-emerald-800 mt-1">{stats.rated} / {stats.total}</p>
          <span className="text-[10px] text-emerald-600 font-semibold">
            {stats.total > 0 ? Math.round((stats.rated / stats.total) * 100) : 0}% Tuntas
          </span>
        </div>

        <div className="ui-card p-3 sm:p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Rata-rata Kelas</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-amber-800 mt-1">{stats.avg}</p>
          <span className="text-[10px] text-amber-700 font-semibold">
            {getPredikatRaport(stats.avg, activeKkm).id}
          </span>
        </div>

        <div className="ui-card p-3 sm:p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Tertinggi / Terendah</span>
            <GraduationCap className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1">
            <span className="text-emerald-700">{stats.max}</span> / <span className="text-rose-700">{stats.min}</span>
          </p>
          <span className="text-[10px] text-slate-400">Rentang Capaian</span>
        </div>
      </div>

      {/* Toolbar Aksi & Tombol Fitur (Mematuhi Aturan ICON-ONLY GEMINI.md) */}
      <div className="ui-card p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        
        {/* Sisi Kiri: Search Santri */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Cari santri / NIS..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="ui-input !pl-9 !py-1.5 text-xs"
          />
        </div>

        {/* Sisi Kanan: Action Buttons (1 baris kompak) */}
        <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto py-1 -my-1 pr-1 shrink-0">
          {/* Refresh Data */}
          <IconButton
            onClick={() => loadGradesData(true)}
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
            label="Muat Ulang Data Santri"
            title="Muat ulang data santri dan nilai dari server"
            variant="gray"
            size="md"
          />

          {/* Download Template Excel */}
          <IconButton
            onClick={handleDownloadTemplate}
            icon={<Download className="w-4 h-4" />}
            label="Download Template Excel"
            variant="emerald"
            size="md"
          />

          {/* Upload Nilai Excel */}
          <IconButton
            onClick={() => setIsUploadModalOpen(true)}
            icon={<Upload className="w-4 h-4" />}
            label="Upload Nilai Excel"
            variant="amber"
            size="md"
          />

          {/* Hitung Otomatis Nilai Raport */}
          <IconButton
            onClick={handleCalculateAllRaport}
            icon={<Calculator className="w-4 h-4" />}
            label="Hitung Nilai Raport Otomatis"
            variant="gray"
            size="md"
          />

          {/* Isi Cepat Nilai Standar */}
          <IconButton
            onClick={handleQuickFillDefaults}
            icon={<Sparkles className="w-4 h-4" />}
            label="Isi Cepat Nilai Default (75)"
            variant="gray"
            size="md"
          />

          {/* Bersihkan Nilai Kelas / Mapel */}
          <IconButton
            onClick={() => setCleanupModalState({ isOpen: true, tab: 'clean' })}
            icon={<Trash2 className="w-4 h-4" />}
            label="Bersihkan (Hapus) Data Nilai Kelas / Mapel Ini (Backup Otomatis)"
            variant="rose"
            size="md"
          />

          {/* Kembalikan Nilai Terhapus */}
          <IconButton
            onClick={() => setCleanupModalState({ isOpen: true, tab: 'restore' })}
            icon={<RotateCcw className="w-4 h-4" />}
            label="Kembalikan (Restore) Data Nilai yang Sudah Dihapus"
            variant="sky"
            size="md"
          />

          {/* Simpan Semua Nilai (Utama) */}
          <IconButton
            disabled={saving || !dirty}
            onClick={handleSaveAll}
            icon={saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            label={saving ? 'Menyimpan & Sinkron...' : 'Simpan Semua Nilai'}
            variant="emerald"
            size="md"
          />
        </div>
      </div>

      {/* Pesan Sukses / Unsaved Indicator */}
      {dirty && (
        <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex items-center justify-between text-xs text-amber-900 animate-in fade-in">
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Ada perubahan nilai yang belum disimpan ke database &amp; raport.</span>
          </div>
          <IconButton
            disabled={saving}
            onClick={handleSaveAll}
            icon={<Save className="w-3.5 h-3.5" />}
            label="Simpan Sekarang"
            variant="amber"
            size="sm"
          />
        </div>
      )}

      {saveSuccessMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center gap-2 text-xs text-emerald-900 font-semibold animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{saveSuccessMsg}</span>
        </div>
      )}

      {/* TABEL INPUT NILAI MASSAL */}
      <div className="ui-table-wrap">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse tabular-nums">
            
            {/* Header Tabel */}
            <thead className="bg-gradient-to-r from-[#032219] via-[#043325] to-[#021812] text-white select-none">
              <tr>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-12 border-r border-emerald-800/60">
                  No
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-24 border-r border-emerald-800/60">
                  NIS
                </th>
                <th className="p-3.5 font-bold text-[10px] uppercase min-w-[200px] border-r border-emerald-800/60">
                  Nama Santri
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-20 border-r border-emerald-800/60" title="Ulangan Harian 1 (Formatif)">
                  UH 1
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-20 border-r border-emerald-800/60" title="Ulangan Harian 2 (Formatif)">
                  UH 2
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-20 border-r border-emerald-800/60" title="Ulangan Harian 3 (Formatif)">
                  UH 3
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-20 bg-emerald-950/80 border-r border-emerald-800/60" title="Rata-rata Ulangan Harian">
                  Rata UH
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-24 border-r border-emerald-800/60" title="Penilaian Akhir Semester (PAS / UAS)">
                  PAS (UAS)
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-24 border-r border-emerald-800/60" title="Persentase Kehadiran Santri Selama Satu Semester">
                  Kehadiran (%)
                </th>
                <th className="p-3.5 text-center font-black text-[11px] uppercase w-28 bg-amber-500 text-emerald-950 border-r border-amber-600" title="Nilai Akhir yang Ditampilkan di Raport">
                  Nilai Raport
                </th>
                <th className="p-3.5 text-center font-bold text-[10px] uppercase w-28 border-r border-emerald-800/60">
                  Predikat
                </th>
                <th className="p-3.5 font-bold text-[10px] uppercase min-w-[220px]">
                  Catatan Guru
                </th>
              </tr>
            </thead>

            {/* Isi Tabel Nilai */}
            <tbody className="divide-y divide-slate-200/80 text-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={12} className="p-12 text-center text-slate-500">
                    <div className="w-8 h-8 border-3 border-emerald-300 border-t-emerald-800 rounded-full animate-spin mx-auto mb-2" />
                    <span className="font-semibold text-xs">Memuat daftar santri Kelas {selectedKelas}...</span>
                  </td>
                </tr>
              ) : filteredGrades.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-12 text-center text-slate-500">
                    <p className="font-bold text-sm text-slate-700">Tidak ada santri ditemukan di Kelas {selectedKelas}.</p>
                    <p className="text-xs text-slate-400 mt-1">Pastikan santri telah terdaftar aktif pada kelas ini.</p>
                  </td>
                </tr>
              ) : (
                filteredGrades.map((item, displayIdx) => {
                  const index = grades.findIndex(g => g.santri_id === item.santri_id);
                  const isLowScore = item.nilai_raport < activeKkm;
                  const isHighScore = item.nilai_raport >= 90;
                  const isHighlighted = highlightedBelowKkmIds.includes(item.santri_id);

                  return (
                    <tr 
                      key={item.santri_id} 
                      className={`hover:bg-emerald-50/40 transition-colors ${
                        isHighlighted
                          ? 'bg-rose-50/80 ring-1 ring-inset ring-rose-300'
                          : displayIdx % 2 === 0 ? 'bg-white' : 'bg-[#FAFCFB]'
                      }`}
                    >
                      {/* No */}
                      <td className="p-3 text-center text-slate-400 font-semibold text-xs border-r border-slate-100">
                        {displayIdx + 1}
                      </td>

                      {/* NIS */}
                      <td className="p-3 text-center text-slate-500 font-mono text-[11px] border-r border-slate-100">
                        {item.nis || '-'}
                      </td>

                      {/* Nama Santri (Bisa Diklik untuk Detail Nilai & Opsi Catatan) */}
                      <td className="p-3 font-bold text-slate-900 border-r border-slate-100">
                        <button
                          type="button"
                          onClick={() => setSelectedSantriModal({ item, index })}
                          className="font-bold text-slate-900 hover:text-emerald-800 hover:underline cursor-pointer text-left truncate block max-w-[220px]"
                          title="Klik untuk melihat rincian nilai & opsi catatan santri"
                        >
                          {formatSantriName(item.nama_santri)}
                        </button>
                      </td>

                      {/* UH 1 */}
                      <td className="p-1.5 text-center border-r border-slate-100">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.uh1 !== null ? item.uh1 : ''}
                          onChange={e => handleScoreChange(index, 'uh1', e.target.value)}
                          placeholder="-"
                          className="w-16 p-1.5 text-center font-bold text-xs rounded-lg border border-slate-200 focus:bg-emerald-50 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                        />
                      </td>

                      {/* UH 2 */}
                      <td className="p-1.5 text-center border-r border-slate-100">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.uh2 !== null ? item.uh2 : ''}
                          onChange={e => handleScoreChange(index, 'uh2', e.target.value)}
                          placeholder="-"
                          className="w-16 p-1.5 text-center font-bold text-xs rounded-lg border border-slate-200 focus:bg-emerald-50 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                        />
                      </td>

                      {/* UH 3 */}
                      <td className="p-1.5 text-center border-r border-slate-100">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.uh3 !== null ? item.uh3 : ''}
                          onChange={e => handleScoreChange(index, 'uh3', e.target.value)}
                          placeholder="-"
                          className="w-16 p-1.5 text-center font-bold text-xs rounded-lg border border-slate-200 focus:bg-emerald-50 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                        />
                      </td>

                      {/* Rata UH (Readonly badge) */}
                      <td className="p-2 text-center border-r border-slate-100 bg-emerald-50/30">
                        <span className="font-extrabold text-emerald-900 text-xs">
                          {item.rata_uh}
                        </span>
                      </td>

                      {/* PAS (UAS) */}
                      <td className="p-1.5 text-center border-r border-slate-100">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.uas !== null ? item.uas : ''}
                          onChange={e => handleScoreChange(index, 'uas', e.target.value)}
                          placeholder="-"
                          className="w-16 p-1.5 text-center font-bold text-xs rounded-lg border border-slate-200 focus:bg-teal-50 focus:border-teal-600 focus:ring-1 focus:ring-teal-600 outline-none"
                        />
                      </td>

                      {/* Kehadiran (%) */}
                      <td className="p-1.5 text-center border-r border-slate-100 bg-amber-50/20">
                        <div className="flex items-center justify-center gap-1">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={item.kehadiran !== null && item.kehadiran !== undefined ? item.kehadiran : 100}
                            onChange={e => handleScoreChange(index, 'kehadiran', e.target.value)}
                            placeholder="100"
                            title="Persentase kehadiran santri selama satu semester"
                            className="w-14 p-1.5 text-center font-black text-xs rounded-lg border border-amber-300 focus:bg-white focus:border-amber-600 focus:ring-1 focus:ring-amber-600 outline-none text-amber-950"
                          />
                          <span className="text-[10px] text-amber-800 font-bold">%</span>
                        </div>
                      </td>

                      {/* Nilai Raport (Kalkulasi otomatis / dapat di-override) */}
                      <td className="p-1.5 text-center border-r border-amber-200 bg-amber-50/60">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={item.nilai_raport || ''}
                          onChange={e => handleScoreChange(index, 'nilai_raport', e.target.value)}
                          className={`w-18 p-1.5 text-center font-black text-sm rounded-lg border outline-none shadow-2xs ${
                            isLowScore 
                              ? 'border-red-300 bg-red-50 text-red-900' 
                              : isHighScore 
                                ? 'border-emerald-400 bg-emerald-100/90 text-emerald-950' 
                                : 'border-amber-300 bg-amber-100/90 text-emerald-950'
                          }`}
                          title="Nilai Raport Semester"
                        />
                      </td>

                      {/* Predikat */}
                      <td className="p-2 text-center border-r border-slate-100">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-serif font-bold text-emerald-950 text-xs px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-200">
                            {item.predikat_ar}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {item.predikat_id}
                          </span>
                        </div>
                      </td>

                      {/* Catatan Guru */}
                      {/* Catatan Guru */}
                      <td className="p-2">
                        <input
                          type="text"
                          placeholder="Catatan..."
                          value={item.catatan || ''}
                          onChange={e => handleScoreChange(index, 'catatan', e.target.value)}
                          className="w-full p-1.5 text-xs rounded-lg border border-slate-200 focus:bg-white focus:ring-1 focus:ring-emerald-700 outline-none"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL UPLOAD EXCEL & PENGATURAN BOBOT (Lazy-Loaded) */}
      <Suspense fallback={null}>
        {isUploadModalOpen && (
          <NilaiExcelUploadModal
            isOpen={isUploadModalOpen}
            onClose={() => setIsUploadModalOpen(false)}
            existingGrades={grades}
            bobot={bobot}
            namaMapel={currentAssignment?.nama_mapel || ''}
            kelas={selectedKelas}
            onApplyGrades={handleApplyUploadGrades}
          />
        )}

        {isBobotModalOpen && (
          <NilaiBobotModal
            isOpen={isBobotModalOpen}
            onClose={() => setIsBobotModalOpen(false)}
            currentBobot={bobot}
            namaMapel={currentAssignment?.nama_mapel}
            onSave={handleSaveBobot}
          />
        )}
      </Suspense>

      {/* MODAL DETAIL NILAI & OPSI CATATAN SANTRI */}
      {selectedSantriModal && (
        <div className="ui-overlay">
          <div className="ui-modal w-full max-w-xl flex flex-col">
            {/* Header Modal */}
            <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-5 flex items-center justify-between select-none">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center font-black text-sm shrink-0">
                  {selectedSantriModal.item.nama_santri ? selectedSantriModal.item.nama_santri.charAt(0).toUpperCase() : 'S'}
                </div>
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
                    Rincian Nilai &amp; Catatan Guru
                  </span>
                  <h3 className="text-base font-black text-white mt-0.5 truncate max-w-[280px] sm:max-w-md">
                    {formatSantriName(selectedSantriModal.item.nama_santri)}
                  </h3>
                  <p className="text-[11px] text-emerald-200">
                    NIS: {selectedSantriModal.item.nis || '-'} • {selectedKelas} • {currentAssignment?.nama_mapel}
                  </p>
                </div>
              </div>
              <IconButton
                onClick={() => setSelectedSantriModal(null)}
                icon={<X className="w-4 h-4" />}
                label="Tutup"
                tooltip={true}
                variant="ghost"
                className="text-white hover:text-amber-300 hover:bg-white/10"
                size="sm"
              />
            </div>

            {/* Konten Modal */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              {/* Formatif & Sumatif Inputs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">UH 1 (Formatif)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={selectedSantriModal.item.uh1 !== null && selectedSantriModal.item.uh1 !== undefined ? selectedSantriModal.item.uh1 : ''}
                    onChange={e => handleScoreChange(selectedSantriModal.index, 'uh1', e.target.value)}
                    placeholder="-"
                    className="w-full p-2 text-center font-bold text-xs rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">UH 2 (Formatif)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={selectedSantriModal.item.uh2 !== null && selectedSantriModal.item.uh2 !== undefined ? selectedSantriModal.item.uh2 : ''}
                    onChange={e => handleScoreChange(selectedSantriModal.index, 'uh2', e.target.value)}
                    placeholder="-"
                    className="w-full p-2 text-center font-bold text-xs rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">UH 3 (Formatif)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={selectedSantriModal.item.uh3 !== null && selectedSantriModal.item.uh3 !== undefined ? selectedSantriModal.item.uh3 : ''}
                    onChange={e => handleScoreChange(selectedSantriModal.index, 'uh3', e.target.value)}
                    placeholder="-"
                    className="w-full p-2 text-center font-bold text-xs rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-800 uppercase mb-1">Rata-rata UH</label>
                  <div className="w-full p-2 text-center font-black text-xs rounded-xl bg-emerald-100/80 text-emerald-950 border border-emerald-200">
                    {selectedSantriModal.item.rata_uh}
                  </div>
                </div>
              </div>

              {/* Ujian & Kehadiran */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">PAS / UAS (Sumatif)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={selectedSantriModal.item.uas !== null && selectedSantriModal.item.uas !== undefined ? selectedSantriModal.item.uas : ''}
                    onChange={e => handleScoreChange(selectedSantriModal.index, 'uas', e.target.value)}
                    placeholder="-"
                    className="w-full p-2 text-center font-bold text-xs rounded-xl border border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Kehadiran (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={selectedSantriModal.item.kehadiran !== null && selectedSantriModal.item.kehadiran !== undefined ? selectedSantriModal.item.kehadiran : 100}
                    onChange={e => handleScoreChange(selectedSantriModal.index, 'kehadiran', e.target.value)}
                    placeholder="100"
                    className="w-full p-2 text-center font-bold text-xs rounded-xl border border-amber-300 bg-white focus:ring-2 focus:ring-amber-500 outline-none text-amber-950"
                  />
                </div>
              </div>

              {/* Nilai Akhir Raport & Predikat */}
              <div className="p-4 bg-gradient-to-r from-amber-50 to-emerald-50 rounded-2xl border border-amber-200/80 flex items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Nilai Akhir Raport:</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-2xl font-black text-emerald-950">{selectedSantriModal.item.nilai_raport}</span>
                    <span className="text-xs font-serif font-black text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-md">
                      {selectedSantriModal.item.predikat_ar} ({selectedSantriModal.item.predikat_id})
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Terbilang Arab: <em>{selectedSantriModal.item.nilai_huruf_ar}</em>
                  </p>
                </div>
              </div>

              {/* Opsi Catatan Guru */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-black text-slate-800 uppercase tracking-wider">
                    Catatan Guru
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">Opsional</span>
                </div>
                <textarea
                  rows={3}
                  placeholder="Catatan..."
                  value={selectedSantriModal.item.catatan || ''}
                  onChange={e => handleScoreChange(selectedSantriModal.index, 'catatan', e.target.value)}
                  className="w-full p-3 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
                />

                {/* Template Opsi Catatan Cepat */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Pilihan Cepat Catatan:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Sangat aktif, tekun, dan istiqomah dalam muraja'ah.",
                      "Mampu memahami materi dan kaidah kitab dengan sangat baik.",
                      "Perlu meningkatkan konsentrasi dan keaktifan bertanya di kelas.",
                      "Rajin belajar, disiplin, dan memiliki adab akhlak yang mulia.",
                      "Hendaknya meluangkan waktu muraja'ah lebih rutin bersama rekan sekelas."
                    ].map((tpl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleScoreChange(selectedSantriModal.index, 'catatan', tpl)}
                        className="text-[10px] font-medium bg-slate-100 hover:bg-emerald-100 hover:text-emerald-950 text-slate-600 px-2.5 py-1 rounded-lg border border-slate-200 transition-colors cursor-pointer text-left"
                      >
                        + {tpl}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50">
              <IconButton
                type="button"
                onClick={() => setSelectedSantriModal(null)}
                icon={<X className="w-4 h-4" />}
                label="Tutup"
                tooltip={true}
                variant="gray"
              />
              <IconButton
                type="button"
                onClick={async () => {
                  await handleSaveAll();
                  setSelectedSantriModal(null);
                }}
                icon={<Save className="w-4 h-4" />}
                label="Simpan Nilai & Catatan"
                tooltip={true}
                variant="emerald"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI NILAI DI BAWAH KKM (ITEM #8) */}
      {belowKkmWarningList.length > 0 && (
        <div className="ui-overlay !z-[90]">
          <div className="ui-modal max-w-lg border-rose-200">
            <div className="sticky top-0 z-20 px-4 py-3.5 bg-rose-600 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold truncate">Pemberitahuan: Nilai Di Bawah KKM ({activeKkm})</h3>
                  <p className="text-[11px] text-rose-100">
                    Terdapat {belowKkmWarningList.length} santri dengan nilai di bawah KKM.
                  </p>
                </div>
              </div>
            </div>
            <div className="ui-modal-body space-y-3">
              <p className="text-xs text-slate-700 leading-relaxed">
                Daftar santri berikut memiliki nilai akhir di bawah KKM <strong>({activeKkm})</strong>. Apakah nilai tersebut <strong>memang sudah benar</strong> ataukah <strong>mau diubah</strong> terlebih dahulu?
              </p>
              <div className="divide-y divide-slate-100 border border-rose-200 rounded-2xl overflow-hidden bg-rose-50/40">
                {belowKkmWarningList.map(row => (
                  <div key={row.santri_id} className="px-3.5 py-2 flex items-center justify-between text-xs tabular-nums">
                    <span className="font-bold text-slate-900">{row.nama_santri}</span>
                    <span className="ui-badge ui-badge-rose">
                      Nilai: {row.nilai} (&lt; {activeKkm})
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                • Pilih <strong>Kuning (Edit)</strong> untuk kembali mengedit nilai.<br />
                • Pilih <strong>Hijau (Simpan)</strong> jika nilai memang sudah benar dan siap disimpan.
              </p>
            </div>
            <div className="ui-modal-footer">
              <IconButton
                type="button"
                onClick={handleRejectBelowKkmToEdit}
                icon={<Edit3 className="w-4 h-4" />}
                label="Mau Diubah (Kembali Edit Nilai)"
                variant="amber"
                size="md"
              />
              <IconButton
                type="button"
                onClick={handleConfirmBelowKkmAlreadyCorrect}
                icon={<Save className="w-4 h-4" />}
                label="Memang Sudah Benar (Simpan Nilai)"
                variant="emerald"
                size="md"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL PENGATURAN KKM CEPAT (ADMIN & WAKA KURIKULUM - ITEM #7) */}
      {isKkmModalOpen && canManageKkm && (
        <div className="ui-overlay !z-[90]">
          <div className="ui-modal max-w-md">
            <div className="sticky top-0 z-20 px-4 py-3.5 bg-emerald-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-amber-300 shrink-0" />
                <h3 className="text-sm font-extrabold truncate">Atur Nilai KKM ({tahunAjaran} • {semester})</h3>
              </div>
              <IconButton
                onClick={() => setIsKkmModalOpen(false)}
                icon={<X className="w-4 h-4" />}
                label="Tutup"
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/15 hover:text-white"
              />
            </div>
            <div className="ui-modal-body space-y-3">
              <div>
                <label className="ui-label">
                  Nilai KKM (0–100) Berlaku untuk Semua Mata Pelajaran
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={kkmEditValue}
                  onChange={e => setKkmEditValue(Number(e.target.value))}
                  className="ui-input text-center text-2xl font-black py-2.5 border-2 border-amber-300 bg-amber-50/40 focus:bg-white text-amber-950 tabular-nums"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Satu nilai KKM ini berlaku seragam untuk seluruh mata pelajaran pada Semester {semester} ({tahunAjaran}) dan otomatis digunakan pada validasi Input Nilai &amp; Raport PDF.
              </p>
            </div>
            <div className="ui-modal-footer">
              <IconButton
                onClick={() => setIsKkmModalOpen(false)}
                icon={<X className="w-4 h-4" />}
                label="Batal"
                variant="gray"
                size="md"
              />
              <IconButton
                onClick={handleSaveQuickKkm}
                icon={<Save className="w-4 h-4" />}
                label="Simpan Nilai KKM"
                variant="emerald"
                size="md"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL BERSIHKAN & KEMBALIKAN NILAI KELAS / MAPEL */}
      {cleanupModalState.isOpen && (
        <Suspense fallback={null}>
          <GradeCleanupRestoreModal
            isOpen={cleanupModalState.isOpen}
            initialTab={cleanupModalState.tab}
            onClose={() => setCleanupModalState(prev => ({ ...prev, isOpen: false }))}
            defaultTahunAjaran={tahunAjaran}
            defaultSemester={semester}
            defaultKelas={selectedKelas}
            defaultMapelId={currentAssignment?.mapel_id}
            defaultNamaMapel={currentAssignment?.nama_mapel}
            createdBy={userProfile?.nama_lengkap || userProfile?.email}
            onDataChanged={() => {
              loadGradesData(true);
            }}
          />
        </Suspense>
      )}

    </div>
  );
}
