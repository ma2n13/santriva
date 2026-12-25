import React, { useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from 'react';
import { 
  Calendar, BookOpen, Users, Download, Upload, Plus, 
  RotateCcw, Search, AlertTriangle, 
  UserCheck, FileText, GraduationCap, 
  AlertCircle, FileSpreadsheet, Sparkles, MessageSquare,
  Edit3, X, CheckCircle2, History, Printer
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { 
  fetchMasterGuru,
  fetchMasterMapel,
  fetchJadwalSlots,
  saveSingleJadwalSlot,
  saveBulkJadwalSlots,
  deleteSingleJadwalSlot,
  resetJadwalToInitial,
  downloadJadwalTemplateExcel,
  detectScheduleConflicts,
  calculateRealtimeTeacherLoad,
  getBebanMengajar,
  saveSingleBebanMengajarItem,
  getDistinctSubjectsByClass,
  saveMasterGuruItem,
  saveMasterMapelItem,
  deleteMasterGuruItem
} from '../../services/jadwalPelajaranService';
import { 
  KBM_DAYS, 
  KBM_CLASSES, 
  KBM_HOURS_DEF, 
  type DayOfWeek,
  type JadwalSlot, 
  type MasterGuru, 
  type MasterGuruMapel, 
  type BebanMengajarGuru
} from '../../types/jadwal';
import { KNOWN_TEACHER_PHONES } from '../../services/teacherAccountSyncService';
import { exportJadwalToExcelOfficial, exportJadwalToPdfOfficial } from '../../services/jadwalExportService';
import { formatWhatsAppUrl } from '../../utils/phoneFormat';
const JadwalSlotDetailModal = lazy(() => import('./JadwalSlotDetailModal'));
const JadwalImportModal = lazy(() => import('./JadwalImportModal'));
const JadwalBuilderModal = lazy(() => import('./JadwalBuilderModal'));
const GuruEditModal = lazy(() => import('./GuruEditModal'));
const AiSchedulePlannerModal = lazy(() => import('./AiSchedulePlannerModal'));
const TeacherUserSyncModal = lazy(() => import('./TeacherUserSyncModal'));
const UserQuickDetailModal = lazy(() => import('../common/UserQuickDetailModal'));
const JadwalHistoryModal = lazy(() =>
  import('./JadwalHistoryModal').then(m => ({ default: m.JadwalHistoryModal }))
);
const JurnalKelasPrintModal = lazy(() => import('./JurnalKelasPrintModal'));
import {
  ensureInitialJadwalVersion,
  recordJadwalVersionSnapshot,
  getJadwalVersionLogs,
  type JadwalVersionEntry
} from '../../services/jadwalHistoryService';

interface Props {
  currentUser?: any;
}

export default function JadwalDashboard({ currentUser }: Props) {
  // Main Tabs: 'matriks' | 'beban' | 'raport'
  const [activeTab, setActiveTab] = useState<'matriks' | 'beban' | 'raport'>('matriks');

  // Filter & Periode State
  const [tahunAjaran, setTahunAjaran] = useState<string>('2026/2027');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [selectedDayFilter, setSelectedDayFilter] = useState<string>('all');
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('all');
  const [selectedTeacherFilter, setSelectedTeacherFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Data State
  const [teachers, setTeachers] = useState<MasterGuru[]>([]);
  const [mapels, setMapels] = useState<MasterGuruMapel[]>([]);
  const [slots, setSlots] = useState<JadwalSlot[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Modals State
  const [selectedSlotForEdit, setSelectedSlotForEdit] = useState<JadwalSlot | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isBuilderModalOpen, setIsBuilderModalOpen] = useState<boolean>(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const [editingGuru, setEditingGuru] = useState<MasterGuru | null>(null);
  const [isGuruModalOpen, setIsGuruModalOpen] = useState<boolean>(false);
  const [selectedUserDetail, setSelectedUserDetail] = useState<{ emailOrName: string; teacherCode?: string } | null>(null);
  const [isConflictsModalOpen, setIsConflictsModalOpen] = useState<boolean>(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState<boolean>(false);
  const [isJurnalPrintModalOpen, setIsJurnalPrintModalOpen] = useState<boolean>(false);
  const [versionLogs, setVersionLogs] = useState<JadwalVersionEntry[]>([]);

  // Data Beban Mengajar State
  const [bebanList, setBebanList] = useState<BebanMengajarGuru[]>(() => getBebanMengajar());
  const [searchBebanQuery, setSearchBebanQuery] = useState<string>('');

  // Tab Raport State
  const [selectedRaportClass, setSelectedRaportClass] = useState<string>('VII');

  // Load Initial Data
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [guruData, mapelData, slotData] = await Promise.all([
          fetchMasterGuru(),
          fetchMasterMapel(),
          fetchJadwalSlots(tahunAjaran, semester)
        ]);
        setTeachers(guruData);
        setMapels(mapelData);
        setSlots(slotData);
        const logs = await ensureInitialJadwalVersion(tahunAjaran, semester, slotData, currentUser?.nama_lengkap);
        setVersionLogs(logs);
      } catch (err) {
        console.error('Error loading jadwal data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [tahunAjaran, semester]);

  // Deteksi Konflik & Bentrok
  const conflicts = useMemo(() => {
    return detectScheduleConflicts(slots, teachers);
  }, [slots, teachers]);

  const conflictSlotIdSet = useMemo(() => {
    return new Set(conflicts.map(c => c.slotId));
  }, [conflicts]);

  // Realtime Beban Jam Mengajar
  const teacherLoadStats = useMemo(() => {
    return calculateRealtimeTeacherLoad(slots, teachers);
  }, [slots, teachers]);

  // Filtered teachers & beban for Master Guru & Beban tab
  const filteredBebanTeachers = useMemo(() => {
    return teachers.filter(t => {
      if (!searchBebanQuery.trim()) return true;
      const q = searchBebanQuery.toLowerCase();
      const matchKode = t.kode.toLowerCase().includes(q);
      const matchNama = t.nama_guru.toLowerCase().includes(q);
      const phone = KNOWN_TEACHER_PHONES[t.kode] || t.kontak_wa || '';
      const matchPhone = phone.includes(q);
      const beban = bebanList.find(b => b.kode.toUpperCase() === t.kode.toUpperCase());
      const matchMapel = beban?.details.some(d => d.mapel.toLowerCase().includes(q) || d.target_kelas.toLowerCase().includes(q));
      return matchKode || matchNama || matchPhone || Boolean(matchMapel);
    });
  }, [teachers, bebanList, searchBebanQuery]);

  // Filtered slots for matrix view
  const filteredSlots = useMemo(() => {
    return slots.filter(slot => {
      if (selectedDayFilter !== 'all' && slot.hari !== selectedDayFilter) return false;
      if (selectedClassFilter !== 'all' && slot.kelas !== selectedClassFilter) return false;
      if (selectedTeacherFilter !== 'all' && slot.kode_guru.toUpperCase() !== selectedTeacherFilter.toUpperCase()) return false;
      if (deferredSearchQuery.trim()) {
        const q = deferredSearchQuery.toLowerCase();
        const matchGuru = slot.nama_guru?.toLowerCase().includes(q);
        const matchMapel = slot.nama_mapel?.toLowerCase().includes(q);
        const matchKode = slot.kode_slot?.toLowerCase().includes(q);
        if (!matchGuru && !matchMapel && !matchKode) return false;
      }
      return true;
    });
  }, [slots, selectedDayFilter, selectedClassFilter, selectedTeacherFilter, deferredSearchQuery]);

  const filteredSlotIdSet = useMemo(() => new Set(filteredSlots.map(s => s.id)), [filteredSlots]);
  const hasActiveSlotFilter = selectedTeacherFilter !== 'all' || Boolean(searchQuery.trim());
  const hasAnyMatrixFilter =
    selectedDayFilter !== 'all' ||
    selectedClassFilter !== 'all' ||
    selectedTeacherFilter !== 'all' ||
    Boolean(searchQuery.trim());

  // Slot Lookup Map: [Day][Hour][Class] -> Slot
  const slotMap = useMemo(() => {
    const map = new Map<string, JadwalSlot>();
    slots.forEach(s => {
      map.set(`${s.hari}_${s.jam_ke}_${s.kelas}`, s);
    });
    return map;
  }, [slots]);

  const actorName = currentUser?.nama_lengkap || 'Admin / Kurikulum';

  // Handler: Simpan perubahan slot dari modal
  const handleSaveSlot = async (updated: JadwalSlot) => {
    await saveSingleJadwalSlot(updated);
    const exists = slots.some(s => s.id === updated.id);
    const nextSlots = exists
      ? slots.map(s => s.id === updated.id ? updated : s)
      : [...slots, updated];
    setSlots(nextSlots);
    setSelectedSlotForEdit(null);
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: nextSlots,
      actionType: exists ? 'edit_slot' : 'add_slot',
      summary: `${exists ? 'Edit' : 'Tambah'} ${updated.hari} Jam ${updated.jam_ke} Kls ${updated.kelas} (${updated.kode_slot})`,
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
  };

  // Handler: Hapus / Kosongkan slot
  const handleDeleteSlot = async (slotId: string) => {
    const target = slots.find(s => s.id === slotId);
    await deleteSingleJadwalSlot(slotId);
    const nextSlots = slots.filter(s => s.id !== slotId);
    setSlots(nextSlots);
    setSelectedSlotForEdit(null);
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: nextSlots,
      actionType: 'delete_slot',
      summary: target ? `Hapus ${target.hari} Jam ${target.jam_ke} Kls ${target.kelas}` : 'Hapus slot jadwal',
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
  };

  // Handler: Hasil Import Excel / CSV / Gambar OCR AI
  const handleImportSuccess = async (importedSlots: JadwalSlot[], source: 'excel' | 'image' = 'excel') => {
    await saveBulkJadwalSlots(importedSlots);
    setSlots(importedSlots);
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: importedSlots,
      actionType: source === 'image' ? 'import_image' : 'import_excel',
      summary: source === 'image'
        ? `Import Gambar OCR AI (${importedSlots.length} slot)`
        : `Import Excel/CSV (${importedSlots.length} slot)`,
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
    alert(`Berhasil mengimpor ${importedSlots.length} slot jadwal pelajaran ke Santriva!`);
  };

  // Handler: Duplikasi Jadwal ke TA/Sem Baru
  const handleDuplicateToPeriod = async (targetTA: string, targetSem: 'Ganjil' | 'Genap') => {
    const duplicated: JadwalSlot[] = slots.map(slot => ({
      ...slot,
      id: `${targetTA}_${targetSem}_${slot.hari}_${slot.jam_ke}_${slot.kelas.replace(' ', '_')}`,
      tahun_ajaran: targetTA,
      semester: targetSem,
      updated_at: new Date().toISOString()
    }));
    await saveBulkJadwalSlots(duplicated);
    setTahunAjaran(targetTA);
    setSemester(targetSem);
    setSlots(duplicated);
    alert(`Jadwal berhasil disalin ke Tahun Ajaran ${targetTA} (${targetSem})!`);
  };

  // Handler: Swap 2 Slot
  const handleSwapSlots = async (slotIdA: string, slotIdB: string) => {
    const slotA = slots.find(s => s.id === slotIdA);
    const slotB = slots.find(s => s.id === slotIdB);
    if (!slotA || !slotB) return;

    const swappedA: JadwalSlot = {
      ...slotA,
      kode_slot: slotB.kode_slot,
      kode_guru: slotB.kode_guru,
      index_mapel: slotB.index_mapel,
      nama_guru: slotB.nama_guru,
      nama_mapel: slotB.nama_mapel,
      is_kbm_bersama: slotB.is_kbm_bersama,
      updated_at: new Date().toISOString()
    };

    const swappedB: JadwalSlot = {
      ...slotB,
      kode_slot: slotA.kode_slot,
      kode_guru: slotA.kode_guru,
      index_mapel: slotA.index_mapel,
      nama_guru: slotA.nama_guru,
      nama_mapel: slotA.nama_mapel,
      is_kbm_bersama: slotA.is_kbm_bersama,
      updated_at: new Date().toISOString()
    };

    await saveBulkJadwalSlots([swappedA, swappedB]);
    const nextSlots = slots.map(s => s.id === slotIdA ? swappedA : s.id === slotIdB ? swappedB : s);
    setSlots(nextSlots);
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: nextSlots,
      actionType: 'swap_slot',
      summary: `Tukar ${slotA.hari} J${slotA.jam_ke} (${slotA.kelas}) ↔ ${slotB.hari} J${slotB.jam_ke} (${slotB.kelas})`,
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
  };

  // Handler: Simpan Guru, Mapel & Beban Mengajar
  const handleSaveGuru = async (
    guru: MasterGuru, 
    newMapels: MasterGuruMapel[], 
    updatedBeban?: BebanMengajarGuru
  ) => {
    await saveMasterGuruItem(guru);
    for (const m of newMapels) {
      await saveMasterMapelItem(m);
    }
    if (updatedBeban) {
      await saveSingleBebanMengajarItem(updatedBeban);
      setBebanList(getBebanMengajar());
    }
    const [freshGuru, freshMapel] = await Promise.all([fetchMasterGuru(), fetchMasterMapel()]);
    setTeachers(freshGuru);
    setMapels(freshMapel);
  };

  // Handler: Menerapkan Hasil Rancang Jadwal AI
  const handleApplyAiSchedule = async (generatedSlots: JadwalSlot[]) => {
    await saveBulkJadwalSlots(generatedSlots);
    setSlots(generatedSlots);
    setIsAiModalOpen(false);
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: generatedSlots,
      actionType: 'ai_planner',
      summary: `Terapkan AI Schedule Planner (${generatedSlots.length} slot)`,
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
  };

  // Handler: Simpan Snapshot Versi Manual
  const handleCreateManualSnapshot = async (customLabel: string) => {
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots,
      actionType: 'manual_snapshot',
      summary: customLabel,
      customLabel: `Versi ${(versionLogs[0]?.version_number || 0) + 1} — ${customLabel}`,
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
  };

  // Handler: Pulihkan Jadwal dari Versi Log
  const handleRestoreVersion = async (version: JadwalVersionEntry) => {
    await saveBulkJadwalSlots(version.slots);
    setSlots(version.slots);
    await recordJadwalVersionSnapshot({
      tahunAjaran,
      semester,
      slots: version.slots,
      actionType: 'restore',
      summary: `Pulihkan dari v${version.version_number} (${version.summary})`,
      createdBy: actorName
    });
    setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
  };

  // Handler: Selesai Sinkronisasi Akun Guru & Phonebook
  const handleSyncCompleted = async () => {
    const freshGuru = await fetchMasterGuru();
    setTeachers(freshGuru);
    setIsSyncModalOpen(false);
  };

  // Daftar mata pelajaran untuk kelas di Raport
  const raportSubjects = useMemo(() => {
    return getDistinctSubjectsByClass(selectedRaportClass, tahunAjaran);
  }, [selectedRaportClass, tahunAjaran]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 gap-3">
        <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
        <span className="text-xs font-semibold text-emerald-900 tracking-wide animate-pulse">
          Memuat data jadwal pelajaran...
        </span>
      </div>
    );
  }

  return (
    <div className="ui-page space-y-3.5">
      {/* ========================================================= */}
      {/* HEADER UTAMA KOMPAK: JADWAL PELAJARAN & KBM               */}
      {/* ========================================================= */}
      <div className="ui-card rounded-2xl sm:rounded-3xl p-3.5 sm:p-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="ui-page-title text-lg sm:text-xl">
                Jadwal Pelajaran &amp; Perencanaan KBM
              </h1>
              <span className="ui-badge ui-badge-amber !text-[10px] tabular-nums">
                TA {tahunAjaran} ({semester})
              </span>
              <span className="hidden sm:inline-flex ui-badge ui-badge-emerald !text-[10px] uppercase tracking-wider">
                <GraduationCap className="w-3 h-3" />
                MTs-MA Daruttauhid
              </span>
            </div>
            <p className="ui-page-subtitle mt-0.5 truncate">
              Penyusunan jadwal madrasah, beban mengajar guru, riwayat versi, &amp; integrasi absensi/raport.
            </p>
          </div>

          {/* Action Toolbar Terkelompok (Pure Icon-Only sesuai GEMINI.md) */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Grup 1: Perencanaan, AI, Guru & Riwayat */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-50 border border-slate-200/80">
              <IconButton
                onClick={() => setIsAiModalOpen(true)}
                icon={<Sparkles className="w-4 h-4" />}
                label="Rancang Jadwal AI (Otomatis & Bebas Bentrok)"
                variant="amber"
                size="sm"
              />
              <IconButton
                onClick={() => setIsBuilderModalOpen(true)}
                icon={<Plus className="w-4 h-4" />}
                label="Perencana & Tambah / Tukar Slot"
                variant="emerald"
                size="sm"
              />
              <IconButton
                onClick={() => {
                  setEditingGuru(null);
                  setIsGuruModalOpen(true);
                }}
                icon={<Users className="w-4 h-4" />}
                label="Tambah Guru Baru"
                variant="gray"
                size="sm"
              />
              <IconButton
                onClick={() => setIsSyncModalOpen(true)}
                icon={<UserCheck className="w-4 h-4" />}
                label="Sinkronkan Akun User & Phonebook Guru"
                variant="sky"
                size="sm"
              />
              <IconButton
                onClick={() => setIsHistoryModalOpen(true)}
                icon={<History className="w-4 h-4" />}
                label={`Log & Riwayat Versi Jadwal (${versionLogs.length} Versi)`}
                variant="gray"
                badge={versionLogs.length > 0 ? versionLogs.length : null}
                badgeColor="bg-sky-600"
                size="sm"
              />
              <IconButton
                onClick={() => setIsConflictsModalOpen(true)}
                icon={<AlertTriangle className="w-4 h-4" />}
                label={conflicts.length > 0 ? `Peringatan Jadwal (${conflicts.length} perlu dicek)` : 'Peringatan Jadwal (Bersih)'}
                title={conflicts.length > 0 ? `Klik untuk melihat ${conflicts.length} rincian peringatan jadwal` : 'Jadwal 100% bersih tanpa konflik'}
                variant={conflicts.length > 0 ? 'rose' : 'gray'}
                badge={conflicts.length > 0 ? conflicts.length : null}
                size="sm"
              />
            </div>

            {/* Grup 2: Import, Ekspor & Cetak */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-slate-50 border border-slate-200/80">
              <IconButton
                onClick={() => setIsImportModalOpen(true)}
                icon={<Upload className="w-4 h-4" />}
                label="Import Excel / CSV / Gambar AI"
                variant="amber"
                size="sm"
              />
              <IconButton
                onClick={downloadJadwalTemplateExcel}
                icon={<FileSpreadsheet className="w-4 h-4" />}
                label="Download Template Excel"
                variant="gray"
                size="sm"
              />
              <IconButton
                onClick={() => exportJadwalToExcelOfficial(slots, teachers, tahunAjaran)}
                icon={<Download className="w-4 h-4" />}
                label="Ekspor Excel Resmi (.xlsx)"
                title="Unduh jadwal format resmi madrasah (.xlsx)"
                variant="emerald"
                size="sm"
              />
              <IconButton
                onClick={() => exportJadwalToPdfOfficial(slots, teachers, tahunAjaran)}
                icon={<FileText className="w-4 h-4" />}
                label="Ekspor PDF Resmi (Cetak A4)"
                title="Cetak jadwal resmi dokumen PDF (A4 Landscape)"
                variant="dark"
                size="sm"
              />
              <IconButton
                onClick={() => setIsJurnalPrintModalOpen(true)}
                icon={<Printer className="w-4 h-4" />}
                label="Cetak Jurnal Kelas F4 (2 Hari/Halaman)"
                title="Cetak Jurnal Mengajar Kelas sesuai Jadwal Pelajaran (Kertas F4, 2 hari per halaman)"
                variant="sky"
                size="sm"
              />
            </div>

            {/* Grup 3: Pemulihan */}
            <IconButton
              onClick={async () => {
                if (confirm('Kembalikan jadwal pelajaran ke susunan resmi awal MTs-MA Daruttauhid 2026/2027?')) {
                  const initial = resetJadwalToInitial();
                  setSlots(initial);
                  await recordJadwalVersionSnapshot({
                    tahunAjaran,
                    semester,
                    slots: initial,
                    actionType: 'reset',
                    summary: 'Reset ke Jadwal Default 2026/2027',
                    createdBy: actorName
                  });
                  setVersionLogs(getJadwalVersionLogs(tahunAjaran, semester));
                }
              }}
              icon={<RotateCcw className="w-4 h-4" />}
              label="Reset ke Jadwal Default 2026/2027"
              variant="ghost"
              size="sm"
            />
          </div>
        </div>

        {/* Status Ringkasan Metrik Cepat (Interaktif) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mt-3.5 pt-3.5 border-t border-slate-100 tabular-nums">
          <div 
            onClick={() => setActiveTab('matriks')}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('matriks'); } }}
            role="button"
            tabIndex={0}
            title="Klik untuk melihat Matriks Jadwal Mingguan"
            className={`p-2.5 sm:p-3 rounded-2xl border flex items-center gap-2.5 cursor-pointer transition-all active:scale-98 ${
              activeTab === 'matriks'
                ? 'bg-emerald-50 border-emerald-300 ring-2 ring-emerald-500/15'
                : 'bg-emerald-50/50 hover:bg-emerald-50 border-emerald-100 hover:border-emerald-300'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {slots.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-emerald-800 uppercase block truncate">Slot Terjadwal</span>
              <p className="text-xs font-extrabold text-slate-900 truncate">{KBM_HOURS_DEF.length} Jam × {KBM_CLASSES.length} Kelas</p>
            </div>
          </div>

          <div 
            onClick={() => setActiveTab('beban')}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('beban'); } }}
            role="button"
            tabIndex={0}
            title="Klik untuk membuka Master Guru & Beban Mengajar"
            className={`p-2.5 sm:p-3 rounded-2xl border flex items-center gap-2.5 cursor-pointer transition-all active:scale-98 ${
              activeTab === 'beban'
                ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-500/15'
                : 'bg-amber-50/50 hover:bg-amber-50 border-amber-100 hover:border-amber-300'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {teachers.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-amber-800 uppercase block truncate">Dewan Guru</span>
              <p className="text-xs font-extrabold text-slate-900 truncate">{teachers.length} Ustadz &amp; Piket</p>
            </div>
          </div>

          <div 
            onClick={() => {
              setActiveTab('matriks');
              setSelectedClassFilter('all');
            }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveTab('matriks'); setSelectedClassFilter('all'); } }}
            role="button"
            tabIndex={0}
            title="Klik untuk menampilkan seluruh Rombel di Matriks Jadwal"
            className="p-2.5 sm:p-3 bg-sky-50/50 hover:bg-sky-50 rounded-2xl border border-sky-100 hover:border-sky-300 flex items-center gap-2.5 cursor-pointer transition-all active:scale-98"
          >
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {KBM_CLASSES.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-sky-800 uppercase block truncate">Rombel Aktif</span>
              <p className="text-xs font-extrabold text-slate-900 truncate">VII – XII (Paralel IX)</p>
            </div>
          </div>

          <div 
            onClick={() => setIsConflictsModalOpen(true)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsConflictsModalOpen(true); } }}
            role="button"
            tabIndex={0}
            title="Klik untuk membuka rincian Peringatan Jadwal"
            className={`p-2.5 sm:p-3 rounded-2xl border flex items-center gap-2.5 cursor-pointer transition-all active:scale-98 ${
              conflicts.length > 0
                ? 'bg-rose-50/70 hover:bg-rose-50 border-rose-200 hover:border-rose-300'
                : 'bg-emerald-50/40 hover:bg-emerald-50 border-emerald-100 hover:border-emerald-300'
            }`}
          >
            <div className={`w-9 h-9 rounded-xl text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs ${conflicts.length > 0 ? 'bg-rose-600 animate-pulse' : 'bg-emerald-600'}`}>
              {conflicts.length}
            </div>
            <div className="min-w-0">
              <span className={`text-[10px] font-bold uppercase block truncate ${conflicts.length > 0 ? 'text-rose-800' : 'text-emerald-800'}`}>
                Status Konflik
              </span>
              <p className="text-xs font-extrabold text-slate-900 truncate">
                {conflicts.length === 0 ? '100% Bersih ✓' : `${conflicts.length} Perlu Dicek →`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* TAB NAVIGATION: MATRIKS | BEBAN | RAPORT                  */}
      {/* ========================================================= */}
      <div role="tablist" aria-label="Menu Jadwal Pelajaran" className="ui-tabs w-full sm:w-fit">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'matriks'}
          onClick={() => setActiveTab('matriks')}
          className={`ui-tab ${activeTab === 'matriks' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span>Matriks Jadwal</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${activeTab === 'matriks' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'}`}>
            {slots.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'beban'}
          onClick={() => setActiveTab('beban')}
          className={`ui-tab ${activeTab === 'beban' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          <span>Master Guru &amp; Beban</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${activeTab === 'beban' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'}`}>
            {teachers.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'raport'}
          onClick={() => setActiveTab('raport')}
          className={`ui-tab ${activeTab === 'raport' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>Sinkronisasi Raport</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: MATRIKS JADWAL MINGGUAN (INTERACTIVE GRID)         */}
      {/* ========================================================= */}
      {activeTab === 'matriks' && (
        <div className="space-y-3.5">
          {/* Filter Bar & Quick Day Pills */}
          <div className="ui-card p-3 sm:p-4 space-y-3">
            {/* Quick Day Pills (1-Tap Filter Hari — Optimal di HP & PC) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none w-full">
              <button
                type="button"
                onClick={() => setSelectedDayFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                  selectedDayFilter === 'all'
                    ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-emerald-900'
                }`}
              >
                Semua Hari
              </button>
              {KBM_DAYS.map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDayFilter(d)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                    selectedDayFilter === d
                      ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-emerald-900'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            {/* Dropdown & Search Controls */}
            <div className={`grid grid-cols-1 sm:grid-cols-2 ${hasAnyMatrixFilter ? 'lg:grid-cols-[170px_220px_1fr_auto]' : 'lg:grid-cols-[170px_220px_1fr]'} gap-2 items-center`}>
              {/* Filter Kelas */}
              <select
                value={selectedClassFilter}
                onChange={e => setSelectedClassFilter(e.target.value)}
                aria-label="Filter Kelas"
                className="ui-input !py-2 text-xs font-bold cursor-pointer"
              >
                <option value="all">Semua Kelas (VII – XII)</option>
                {KBM_CLASSES.map(c => <option key={c} value={c}>Kelas {c}</option>)}
              </select>

              {/* Filter Guru */}
              <select
                value={selectedTeacherFilter}
                onChange={e => setSelectedTeacherFilter(e.target.value)}
                aria-label="Filter Guru Pengampu"
                className="ui-input !py-2 text-xs font-bold cursor-pointer"
              >
                <option value="all">Semua Guru Pengampu</option>
                {teachers.map(t => (
                  <option key={t.kode} value={t.kode}>[{t.kode}] {t.nama_guru}</option>
                ))}
              </select>

              {/* Search Box */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari mapel, kode slot, atau nama guru..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="ui-input !pl-8 !py-2 text-xs font-medium"
                />
              </div>

              {/* Status & Clear Filter */}
              {hasAnyMatrixFilter && (
                <div className="flex items-center justify-between sm:justify-end gap-2">
                  <span className="ui-badge ui-badge-emerald !text-[11px] tabular-nums">
                    {filteredSlots.length} slot cocok
                  </span>
                  <IconButton
                    type="button"
                    onClick={() => {
                      setSelectedDayFilter('all');
                      setSelectedClassFilter('all');
                      setSelectedTeacherFilter('all');
                      setSearchQuery('');
                    }}
                    icon={<X className="w-3.5 h-3.5" />}
                    label="Reset Semua Filter Jadwal"
                    variant="gray"
                    size="sm"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Grid Jadwal Mingguan Per Hari */}
          {(selectedDayFilter === 'all' ? KBM_DAYS : [selectedDayFilter as DayOfWeek]).map(day => {
            const displayClasses = selectedClassFilter === 'all' ? KBM_CLASSES : [selectedClassFilter as any];
            const daySlotCount = displayClasses.reduce((sum, cls) => {
              return sum + KBM_HOURS_DEF.filter(h => slotMap.has(`${day}_${h.jam_ke}_${cls}`)).length;
            }, 0);

            return (
              <div key={day} className="ui-card overflow-hidden">
                {/* Header Hari */}
                <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white px-4 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
                    <h3 className="text-sm font-black tracking-wide uppercase font-display truncate">
                      Hari {day}
                    </h3>
                    <span className="text-[10px] font-bold text-amber-200 bg-white/10 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                      {daySlotCount} slot
                    </span>
                  </div>
                  <span className="text-[10.5px] font-bold text-emerald-100 bg-white/10 px-2.5 py-0.5 rounded-full tabular-nums shrink-0">
                    07.00 – 12.15
                  </span>
                </div>

                {/* Matriks Tabel Responsive dengan Kolom Jam Sticky */}
                <div className="overflow-x-auto">
                  <table className="w-full text-center border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 text-[11px] font-extrabold uppercase tracking-wider">
                        <th className="sticky left-0 z-20 bg-slate-100/95 backdrop-blur-xs px-3 py-2.5 w-28 min-w-[104px] text-left border-r border-slate-200 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">
                          Jam &amp; Waktu
                        </th>
                        {displayClasses.map(cls => (
                          <th key={cls} className="px-2.5 py-2.5 min-w-[122px] border-r border-slate-200/80 last:border-r-0">
                            Kelas {cls}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {KBM_HOURS_DEF.map(hour => {
                        // Sisipkan baris istirahat setelah jam 4
                        const isAfterJam4 = hour.jam_ke === 5;

                        return (
                          <React.Fragment key={hour.jam_ke}>
                            {isAfterJam4 && (
                              <tr className="bg-amber-50/80 border-y border-amber-200/80 font-extrabold text-amber-900 text-[11px]">
                                <td className="sticky left-0 z-10 bg-amber-100/95 px-3 py-2 text-left border-r border-amber-200 tabular-nums shadow-[2px_0_6px_-2px_rgba(15,23,42,0.06)]">
                                  09.55 – 10.15
                                </td>
                                <td colSpan={displayClasses.length} className="px-3 py-2 tracking-wider uppercase">
                                  Istirahat &amp; Rehat Sholat Dhuha
                                </td>
                              </tr>
                            )}

                            <tr className="hover:bg-slate-50/50 transition-colors">
                              {/* Kolom Waktu (Sticky Left) */}
                              <td className="sticky left-0 z-10 bg-slate-50/95 backdrop-blur-xs px-3 py-2 text-left border-r border-slate-200 font-semibold text-slate-700 shadow-[2px_0_6px_-2px_rgba(15,23,42,0.08)]">
                                <span className="font-extrabold text-slate-900 block text-xs">
                                  {hour.label}
                                </span>
                                <span className="text-[10px] text-slate-500 font-medium tabular-nums">
                                  {hour.waktu}
                                </span>
                              </td>

                              {/* Kolom Slot per Kelas */}
                              {displayClasses.map(cls => {
                                const slot = slotMap.get(`${day}_${hour.jam_ke}_${cls}`);
                                const hasConflict = slot && conflictSlotIdSet.has(slot.id);
                                const isFilterMatch = slot && hasActiveSlotFilter && filteredSlotIdSet.has(slot.id);
                                const isDimmed = hasActiveSlotFilter && (!slot || !filteredSlotIdSet.has(slot.id));

                                if (!slot) {
                                  return (
                                    <td 
                                      key={cls} 
                                      onClick={() => {
                                        setSelectedSlotForEdit({
                                          id: `${tahunAjaran}_${semester}_${day}_${hour.jam_ke}_${cls.replace(' ', '_')}`,
                                          tahun_ajaran: tahunAjaran,
                                          semester: semester,
                                          hari: day,
                                          jam_ke: hour.jam_ke,
                                          waktu: hour.waktu,
                                          kelas: cls,
                                          kode_slot: '',
                                          kode_guru: '',
                                          index_mapel: 1,
                                          nama_guru: '',
                                          nama_mapel: '',
                                          is_kbm_bersama: false
                                        });
                                      }}
                                      className={`p-2 border-r border-slate-100 last:border-r-0 cursor-pointer hover:bg-emerald-50/40 text-slate-300 hover:text-emerald-700 transition ${isDimmed ? 'opacity-30' : ''}`}
                                    >
                                      <span className="text-[10px] font-semibold">+ Isi Slot</span>
                                    </td>
                                  );
                                }

                                return (
                                  <td
                                    key={cls}
                                    onClick={() => setSelectedSlotForEdit(slot)}
                                    className={`p-1.5 sm:p-2 border-r border-slate-100 last:border-r-0 cursor-pointer transition-all duration-150 relative group ${
                                      isFilterMatch
                                        ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-500 shadow-2xs'
                                        : slot.is_kbm_bersama
                                        ? 'bg-emerald-50/70 hover:bg-emerald-100/70'
                                        : hasConflict
                                        ? 'bg-rose-50 hover:bg-rose-100/80'
                                        : 'hover:bg-emerald-50/40'
                                    } ${isDimmed ? 'opacity-25 hover:opacity-85' : ''}`}
                                  >
                                    <div className="flex flex-col items-center justify-center gap-0.5">
                                      {/* Kode Slot Badge */}
                                      <div className="flex items-center gap-1">
                                        <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black shadow-2xs tabular-nums ${
                                          slot.is_kbm_bersama
                                            ? 'bg-emerald-700 text-white'
                                            : hasConflict
                                            ? 'bg-rose-600 text-white'
                                            : 'bg-amber-400 text-emerald-950'
                                        }`}>
                                          {slot.kode_slot}
                                        </span>
                                        {hasConflict && (
                                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                        )}
                                      </div>

                                      {/* Nama Mapel */}
                                      <span className="text-[11px] font-bold text-slate-900 leading-tight truncate max-w-[120px] mt-0.5" title={slot.nama_mapel}>
                                        {slot.nama_mapel}
                                      </span>

                                      {/* Nama Guru */}
                                      <span 
                                        onClick={e => {
                                          e.stopPropagation();
                                          setSelectedUserDetail({ emailOrName: slot.nama_guru, teacherCode: slot.kode_guru });
                                        }}
                                        className="text-[10px] text-slate-500 font-medium truncate max-w-[120px] hover:text-emerald-800 hover:underline cursor-pointer"
                                        title={`Klik untuk melihat akun & role pengguna: ${slot.nama_guru}`}
                                      >
                                        {slot.nama_guru}
                                      </span>
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          </React.Fragment>
                        );
                      })}

                      {/* Baris Dhuhur Berjamaah */}
                      <tr className="bg-emerald-950 text-white font-extrabold text-[11px] tracking-wider">
                        <td className="sticky left-0 z-10 bg-emerald-950 px-3 py-2.5 text-left border-r border-emerald-800 tabular-nums">
                          12.15 – Selesai
                        </td>
                        <td colSpan={displayClasses.length} className="px-3 py-2.5 uppercase">
                          Sholat Dhuhur Berjamaah &amp; Dzikir
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: MASTER GURU & BEBAN MENGAJAR (GABUNGAN & INTERAKTIF) */}
      {/* ========================================================= */}
      {activeTab === 'beban' && (
        <div className="space-y-3.5">
          {/* Header Subtab & Search Bar Terpadu */}
          <div className="ui-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="ui-badge ui-badge-emerald !text-[10px] uppercase tracking-wider">
                    <BookOpen className="w-3 h-3" />
                    Beban &amp; Master Guru
                  </span>
                  <span className="ui-badge ui-badge-amber !text-[10px]">
                    Dokumen Resmi MTs-MA Daruttauhid
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 font-display">
                  Daftar Dewan Guru, Kontak &amp; Beban Mengajar Resmi
                </h3>
                <p className="text-xs text-slate-500">
                  Klik baris ustadz atau tombol edit untuk memperbarui alokasi mapel dan target jam mingguan.
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <IconButton
                  onClick={() => setIsSyncModalOpen(true)}
                  icon={<UserCheck className="w-4 h-4" />}
                  label="Sinkronkan Akun & Phonebook"
                  variant="sky"
                  size="md"
                />
                <IconButton
                  onClick={() => {
                    setEditingGuru(null);
                    setIsGuruModalOpen(true);
                  }}
                  icon={<Plus className="w-4 h-4" />}
                  label="Tambah Guru & Beban Mengajar"
                  variant="emerald"
                  size="md"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari nama ustadz, kode, mapel, target kelas, atau nomor telepon..."
                  value={searchBebanQuery}
                  onChange={e => setSearchBebanQuery(e.target.value)}
                  className="ui-input !pl-8 !py-2 text-xs font-medium"
                />
              </div>
              <span className="ui-badge ui-badge-slate shrink-0 tabular-nums self-start sm:self-auto">
                {filteredBebanTeachers.length} / {teachers.length} Ustadz
              </span>
            </div>
          </div>

          {/* Tabel Desktop + Mobile Card List */}
          <div className="ui-card overflow-hidden">
            {/* Desktop Table */}
            <div className="hidden md:block ui-table-wrap !border-0 !rounded-none !shadow-none">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th className="w-10 text-center">No</th>
                    <th className="w-16 text-center">Kode</th>
                    <th>Nama Ustadz / Guru</th>
                    <th>Kontak WA</th>
                    <th className="min-w-[220px]">Rincian Mapel &amp; Kelas</th>
                    <th>Ketersediaan</th>
                    <th className="text-center">Beban (Resmi / Jadwal)</th>
                    <th className="text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBebanTeachers.map((guru, idx) => {
                    const beban = bebanList.find(b => b.kode.toUpperCase() === guru.kode.toUpperCase());
                    const stats = teacherLoadStats.find(t => t.kode.toUpperCase() === guru.kode.toUpperCase());
                    const jamTerjadwal = stats?.totalJamTerjadwal || 0;
                    const jamResmi = beban?.total_jam || 0;
                    const phone = KNOWN_TEACHER_PHONES[guru.kode] || guru.kontak_wa || '';
                    const isMatch = jamResmi > 0 && jamResmi === jamTerjadwal;

                    return (
                      <tr 
                        key={guru.id || guru.kode} 
                        onClick={() => {
                          setEditingGuru(guru);
                          setIsGuruModalOpen(true);
                        }}
                        className="cursor-pointer"
                      >
                        <td className="text-center font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                        <td className="text-center">
                          <span className="inline-block px-2 py-0.5 rounded-lg font-black text-amber-900 bg-amber-100/80 border border-amber-200 text-xs">
                            {guru.kode}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setSelectedUserDetail({ emailOrName: guru.nama_guru, teacherCode: guru.kode });
                              }}
                              className="text-slate-900 font-bold hover:text-emerald-800 hover:underline transition-colors text-left cursor-pointer"
                              title="Klik untuk melihat detail akun & role pengguna guru"
                            >
                              {guru.nama_guru}
                            </button>
                            {guru.catatan && (
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                {guru.catatan}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="tabular-nums">
                          {phone ? (
                            <span className="font-mono text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200">
                              {phone}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">-</span>
                          )}
                        </td>
                        <td className="text-slate-700">
                          {beban && beban.details && beban.details.length > 0 ? (
                            <div className="space-y-0.5">
                              {beban.details.map((d, i) => (
                                <div key={i} className="text-[11px] leading-snug flex items-center gap-1 flex-wrap">
                                  <span className="font-bold text-slate-800">• {d.mapel}</span>
                                  <span className="text-slate-500">({d.target_kelas})</span>
                                  <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 rounded tabular-nums">
                                    {d.jam}J
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Pembina / Cadangan</span>
                          )}
                        </td>
                        <td>
                          <div className="text-[11px]">
                            <span className="block font-semibold text-slate-800">
                              {guru.hari_mengajar || 'Setiap Hari'}
                            </span>
                            <span className="text-slate-500 text-[10px]">
                              Jam: {guru.waktu_mengajar || 'FULL'}
                            </span>
                          </div>
                        </td>
                        <td className="text-center tabular-nums">
                          <div className="flex flex-col items-center gap-1">
                            <div className="flex items-center gap-1">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-950 font-bold text-[11px]" title="Target Jam Resmi Dokumen">
                                {jamResmi}J
                              </span>
                              <span className="text-[10px] text-slate-400">/</span>
                              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                isMatch ? 'bg-teal-100 text-teal-900' : 'bg-slate-100 text-slate-700'
                              }`} title="Jam Terjadwal di Matriks KBM">
                                {jamTerjadwal}J
                              </span>
                            </div>
                            {jamResmi > 0 && (
                              <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                isMatch 
                                  ? 'bg-emerald-100 text-emerald-800' 
                                  : jamTerjadwal < jamResmi 
                                  ? 'bg-amber-100 text-amber-800' 
                                  : 'bg-sky-100 text-sky-800'
                              }`}>
                                {isMatch ? 'Sesuai' : jamTerjadwal < jamResmi ? `-${jamResmi - jamTerjadwal}J` : `+${jamTerjadwal - jamResmi}J`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="text-right">
                          <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                            {phone && (
                              <a
                                href={formatWhatsAppUrl(phone, `Assalamu'alaikum Ustadz/Kyai ${guru.nama_guru}, terkait jadwal KBM madrasah di Santriva.`)}
                                target="_blank"
                                rel="noreferrer"
                                title={`WhatsApp ke ${phone}`}
                                aria-label={`WhatsApp ke ${guru.nama_guru}`}
                                className="inline-flex items-center justify-center rounded-xl min-h-[34px] min-w-[34px] p-2 bg-[#16A34A] hover:bg-[#15803D] text-white shadow-xs hover:shadow-md transition-all active:scale-95 shrink-0"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <IconButton
                              onClick={() => {
                                setEditingGuru(guru);
                                setIsGuruModalOpen(true);
                              }}
                              icon={<Edit3 className="w-3.5 h-3.5" />}
                              label="Edit Guru & Beban Mengajar"
                              variant="amber"
                              size="sm"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (Bebas Horizontal Overflow di HP 360px-430px) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredBebanTeachers.map(guru => {
                const beban = bebanList.find(b => b.kode.toUpperCase() === guru.kode.toUpperCase());
                const stats = teacherLoadStats.find(t => t.kode.toUpperCase() === guru.kode.toUpperCase());
                const jamTerjadwal = stats?.totalJamTerjadwal || 0;
                const jamResmi = beban?.total_jam || 0;
                const phone = KNOWN_TEACHER_PHONES[guru.kode] || guru.kontak_wa || '';
                const isMatch = jamResmi > 0 && jamResmi === jamTerjadwal;

                return (
                  <div key={guru.id || guru.kode} className="p-3.5 space-y-2.5 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 border border-amber-200 font-black text-xs flex items-center justify-center shrink-0">
                          {guru.kode}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedUserDetail({ emailOrName: guru.nama_guru, teacherCode: guru.kode })}
                            className="font-extrabold text-sm text-slate-900 hover:text-emerald-800 text-left truncate block max-w-full"
                          >
                            {guru.nama_guru}
                          </button>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {guru.hari_mengajar || 'Setiap Hari'} • Jam {guru.waktu_mengajar || 'FULL'}
                          </p>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 tabular-nums ${
                        isMatch
                          ? 'bg-emerald-100 text-emerald-800'
                          : jamResmi > 0 && jamTerjadwal < jamResmi
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {jamTerjadwal}/{jamResmi} Jam
                      </span>
                    </div>

                    {beban && beban.details && beban.details.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {beban.details.map((d, i) => (
                          <span key={i} className="text-[11px] bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-lg text-slate-700 font-semibold tabular-nums">
                            {d.mapel} <span className="text-slate-400">({d.target_kelas})</span> • <strong className="text-emerald-800">{d.jam}J</strong>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                        {phone || 'Belum ada nomor WA'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {phone && (
                          <a
                            href={formatWhatsAppUrl(phone, `Assalamu'alaikum Ustadz/Kyai ${guru.nama_guru}, terkait jadwal KBM madrasah di Santriva.`)}
                            target="_blank"
                            rel="noreferrer"
                            title={`WhatsApp ke ${phone}`}
                            aria-label={`WhatsApp ke ${guru.nama_guru}`}
                            className="inline-flex items-center justify-center rounded-xl min-h-[38px] min-w-[38px] p-2 bg-[#16A34A] hover:bg-[#15803D] text-white shadow-xs transition-all active:scale-95 shrink-0"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </a>
                        )}
                        <IconButton
                          onClick={() => {
                            setEditingGuru(guru);
                            setIsGuruModalOpen(true);
                          }}
                          icon={<Edit3 className="w-4 h-4" />}
                          label="Edit Guru & Beban Mengajar"
                          variant="amber"
                          size="sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: SINKRONISASI RAPORT MADRASAH                       */}
      {/* ========================================================= */}
      {activeTab === 'raport' && (
        <div className="space-y-3.5">
          <div className="ui-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="ui-badge ui-badge-emerald !text-[10px] uppercase tracking-wider">
                  Struktur Kurikulum &amp; Nilai
                </span>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 mt-1 font-display">
                  Sinkronisasi Mata Pelajaran Raport Madrasah
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Daftar mata pelajaran &amp; pengampu resmi dari jadwal pelajaran yang otomatis terhubung ke template raport.
                </p>
              </div>
              <span className="ui-badge ui-badge-amber tabular-nums">
                {raportSubjects.length} Mapel • {raportSubjects.reduce((s, r) => s + r.total_jam_seminggu, 0)} Jam/Minggu
              </span>
            </div>

            {/* Quick Class Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none pt-2 border-t border-slate-100">
              {KBM_CLASSES.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedRaportClass(c)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border ${
                    selectedRaportClass === c
                      ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-emerald-900'
                  }`}
                >
                  Kelas {c}
                </button>
              ))}
            </div>
          </div>

          <div className="ui-card overflow-hidden">
            <div className="hidden sm:block ui-table-wrap !border-0 !rounded-none !shadow-none">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th className="w-12 text-center">No</th>
                    <th>Mata Pelajaran</th>
                    <th className="w-24 text-center">Kode Guru</th>
                    <th>Guru / Ustadz Pengampu</th>
                    <th className="text-center">Alokasi Jam</th>
                    <th className="text-right">Status Raport</th>
                  </tr>
                </thead>
                <tbody>
                  {raportSubjects.map((sub, idx) => (
                    <tr key={idx}>
                      <td className="text-center font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="font-bold text-slate-900">{sub.nama_mapel}</td>
                      <td className="text-center">
                        <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-black text-xs">
                          {sub.kode_guru}
                        </span>
                      </td>
                      <td className="text-slate-800 font-medium">{sub.nama_guru}</td>
                      <td className="text-center tabular-nums">
                        <span className="ui-badge ui-badge-emerald">
                          {sub.total_jam_seminggu} Jam / Minggu
                        </span>
                      </td>
                      <td className="text-right">
                        <span className="ui-badge ui-badge-sky !text-[10px]">
                          Tersinkron Jadwal
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List Raport Subjects */}
            <div className="sm:hidden divide-y divide-slate-100">
              {raportSubjects.map((sub, idx) => (
                <div key={idx} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 shrink-0">
                        {sub.kode_guru}
                      </span>
                      <span className="font-bold text-sm text-slate-900 truncate">{sub.nama_mapel}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">{sub.nama_guru}</p>
                  </div>
                  <span className="ui-badge ui-badge-emerald shrink-0 tabular-nums">
                    {sub.total_jam_seminggu}J/mgg
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL EDIT SLOT JADWAL (Lazy-Loaded untuk Performa)       */}
      {/* ========================================================= */}
      <Suspense fallback={null}>
      {selectedSlotForEdit && (
        <JadwalSlotDetailModal
          slot={selectedSlotForEdit}
          teachers={teachers}
          mapels={mapels}
          onClose={() => setSelectedSlotForEdit(null)}
          onSave={handleSaveSlot}
          onDelete={handleDeleteSlot}
        />
      )}

      {/* MODAL IMPORT EXCEL / CSV */}
      {isImportModalOpen && (
        <JadwalImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          knownTeachers={teachers}
          knownMapels={mapels}
          tahunAjaran={tahunAjaran}
          semester={semester}
          onImportSuccess={handleImportSuccess}
        />
      )}

      {/* MODAL BUILDER & PERENCANAAN JADWAL */}
      {isBuilderModalOpen && (
        <JadwalBuilderModal
          isOpen={isBuilderModalOpen}
          onClose={() => setIsBuilderModalOpen(false)}
          currentTahunAjaran={tahunAjaran}
          currentSemester={semester}
          teachers={teachers}
          mapels={mapels}
          allSlots={slots}
          onAddSlot={handleSaveSlot}
          onDuplicate={handleDuplicateToPeriod}
          onSwapSlots={handleSwapSlots}
        />
      )}

      {/* MODAL GURU, MAPEL & BEBAN MENGAJAR EDIT */}
      {isGuruModalOpen && (
        <GuruEditModal
          guru={editingGuru}
          mapels={mapels}
          beban={editingGuru ? (bebanList.find(b => b.kode.toUpperCase() === editingGuru.kode.toUpperCase()) || null) : null}
          isOpen={isGuruModalOpen}
          onClose={() => {
            setIsGuruModalOpen(false);
            setEditingGuru(null);
          }}
          onSaveGuru={handleSaveGuru}
          onDeleteGuru={async id => {
            await deleteMasterGuruItem(id);
            const fresh = await fetchMasterGuru();
            setTeachers(fresh);
          }}
        />
      )}

      {/* MODAL PERANCANG JADWAL AI (BEBAS BENTROK) */}
      {isAiModalOpen && (
        <AiSchedulePlannerModal
          isOpen={isAiModalOpen}
          onClose={() => setIsAiModalOpen(false)}
          teachers={teachers}
          mapels={mapels}
          bebanList={bebanList}
          tahunAjaran={tahunAjaran}
          semester={semester}
          onApplyGeneratedSchedule={handleApplyAiSchedule}
        />
      )}

      {/* MODAL SINKRONISASI USER GURU MAPEL & PHONEBOOK */}
      {isSyncModalOpen && (
        <TeacherUserSyncModal
          isOpen={isSyncModalOpen}
          onClose={() => setIsSyncModalOpen(false)}
          teachers={teachers}
          onSyncCompleted={handleSyncCompleted}
        />
      )}

      {/* MODAL DETAIL CEPAT USER / DEWAN GURU (POIN 17) */}
      {selectedUserDetail && (
        <UserQuickDetailModal
          userEmailOrName={selectedUserDetail?.emailOrName || null}
          teacherCode={selectedUserDetail?.teacherCode || null}
          isOpen={Boolean(selectedUserDetail)}
          onClose={() => setSelectedUserDetail(null)}
          onEditUser={user => {
            setSelectedUserDetail(null);
            const g = teachers.find(t => t.nama_guru.toLowerCase() === user.nama_lengkap.toLowerCase() || t.kode === user.kode);
            if (g) {
              setEditingGuru(g);
              setIsGuruModalOpen(true);
            }
          }}
        />
      )}

      {/* MODAL LOG & RIWAYAT VERSI JADWAL PELAJARAN (TASK 2) */}
      {isHistoryModalOpen && (
        <JadwalHistoryModal
          isOpen={isHistoryModalOpen}
          onClose={() => setIsHistoryModalOpen(false)}
          tahunAjaran={tahunAjaran}
          semester={semester}
          versions={versionLogs}
          onCreateManualSnapshot={handleCreateManualSnapshot}
          onRestoreVersion={handleRestoreVersion}
        />
      )}

      {/* ========================================================= */}
      {/* POPUP RINCIAN PERINGATAN JADWAL (TASK 6)                  */}
      {/* ========================================================= */}
      {isConflictsModalOpen && (
        <div
          className="ui-overlay"
          onClick={() => setIsConflictsModalOpen(false)}
        >
          <div
            className="ui-modal w-full max-w-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-amber-600 to-rose-600 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="text-base font-black">Rincian Peringatan &amp; Potensi Konflik Jadwal</h3>
                  <p className="text-xs text-amber-100">
                    {conflicts.length > 0
                      ? `Terdeteksi ${conflicts.length} catatan peringatan yang perlu ditinjau`
                      : 'Tidak ditemukan konflik jadwal pada periode ini'}
                  </p>
                </div>
              </div>
              <IconButton
                icon={<X className="w-4 h-4" />}
                label="Tutup Rincian Peringatan"
                variant="ghost"
                size="sm"
                className="text-white hover:bg-white/20"
                onClick={() => setIsConflictsModalOpen(false)}
              />
            </div>

            <div className="ui-modal-body space-y-2.5">
              {conflicts.length === 0 ? (
                <div className="ui-empty py-10">
                  <CheckCircle2 className="w-11 h-11 text-emerald-600" />
                  <h4 className="text-sm font-black text-emerald-950">Jadwal 100% Bersih &amp; Bebas Konflik</h4>
                  <p className="text-xs text-slate-500">
                    Seluruh guru dan kelas telah terjadwal dengan rapi tanpa bentrok jam mengajar.
                  </p>
                </div>
              ) : (
                conflicts.map((c, idx) => {
                  const matchedSlot = slots.find(s => s.id === c.slotId);
                  return (
                    <div
                      key={`${c.slotId}-${idx}`}
                      className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-3 text-xs text-amber-950"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="w-6 h-6 rounded-lg bg-amber-500 text-white font-black flex items-center justify-center shrink-0 text-[11px] tabular-nums">
                          {idx + 1}
                        </span>
                        <p className="font-bold leading-relaxed">{c.message}</p>
                      </div>
                      {matchedSlot && (
                        <IconButton
                          type="button"
                          onClick={() => {
                            setIsConflictsModalOpen(false);
                            setSelectedSlotForEdit(matchedSlot);
                          }}
                          icon={<Edit3 className="w-3.5 h-3.5" />}
                          label="Edit Slot Bermasalah Ini"
                          variant="amber"
                          size="sm"
                        />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="ui-modal-footer">
              <IconButton
                icon={<X className="w-4 h-4" />}
                label="Tutup Popup"
                variant="gray"
                size="md"
                onClick={() => setIsConflictsModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
      {/* Modal Cetak Jurnal Kelas F4 (2 Hari per Halaman) */}
      {isJurnalPrintModalOpen && (
        <JurnalKelasPrintModal
          isOpen={isJurnalPrintModalOpen}
          onClose={() => setIsJurnalPrintModalOpen(false)}
          slots={slots}
          tahunAjaran={tahunAjaran}
        />
      )}
      </Suspense>
    </div>
  );
}
