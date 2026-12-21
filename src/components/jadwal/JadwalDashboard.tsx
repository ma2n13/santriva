import React, { useState, useEffect, useMemo } from 'react';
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
import JadwalSlotDetailModal from './JadwalSlotDetailModal';
import JadwalImportModal from './JadwalImportModal';
import JadwalBuilderModal from './JadwalBuilderModal';
import GuruEditModal from './GuruEditModal';
import AiSchedulePlannerModal from './AiSchedulePlannerModal';
import TeacherUserSyncModal from './TeacherUserSyncModal';
import UserQuickDetailModal from '../common/UserQuickDetailModal';
import { JadwalHistoryModal } from './JadwalHistoryModal';
import JurnalKelasPrintModal from './JurnalKelasPrintModal';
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
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchGuru = slot.nama_guru?.toLowerCase().includes(q);
        const matchMapel = slot.nama_mapel?.toLowerCase().includes(q);
        const matchKode = slot.kode_slot?.toLowerCase().includes(q);
        if (!matchGuru && !matchMapel && !matchKode) return false;
      }
      return true;
    });
  }, [slots, selectedDayFilter, selectedClassFilter, selectedTeacherFilter, searchQuery]);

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
    <div className="space-y-3.5">
      {/* ========================================================= */}
      {/* HEADER UTAMA KOMPAK: JADWAL PELAJARAN & KBM               */}
      {/* ========================================================= */}
      <div className="bg-white rounded-2xl px-4 py-3 sm:px-5 sm:py-3.5 shadow-xs border border-slate-200/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight font-display">
                Jadwal Pelajaran &amp; Perencanaan KBM
              </h1>
              <span className="text-[10px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                TA {tahunAjaran} ({semester})
              </span>
              <span className="hidden sm:inline-flex text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full items-center gap-1">
                <GraduationCap className="w-3 h-3 text-emerald-700" />
                MTs-MA Daruttauhid
              </span>
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              Penyusunan jadwal madrasah, ketersediaan guru, riwayat versi, &amp; integrasi absensi/raport.
            </p>
          </div>

          {/* Action Toolbar dengan Tombol Icon Saja (Floating Tooltip, Bebas Layout Shift & Anti-Flickering) */}
          <div className="flex flex-wrap items-center gap-2">
            <IconButton
              onClick={() => setIsAiModalOpen(true)}
              icon={<Sparkles className="w-4 h-4 text-amber-300" />}
              label="Rancang Jadwal AI (Otomatis &amp; Bebas Bentrok)"
              variant="dark"
              tooltip={true}
            />
            <IconButton
              onClick={() => setIsSyncModalOpen(true)}
              icon={<UserCheck className="w-4 h-4 text-emerald-300" />}
              label="Sinkronkan Akun User &amp; Phonebook Guru"
              variant="dark"
              tooltip={true}
            />
            <IconButton
              onClick={() => exportJadwalToExcelOfficial(slots, teachers, tahunAjaran)}
              icon={<Download className="w-4 h-4" />}
              label="Ekspor Excel Resmi"
              title="Unduh jadwal format resmi madrasah (.xlsx)"
              variant="emerald"
              tooltip={true}
            />
            <IconButton
              onClick={() => exportJadwalToPdfOfficial(slots, teachers, tahunAjaran)}
              icon={<FileText className="w-4 h-4 text-rose-300" />}
              label="Ekspor PDF Resmi (Cetak A4)"
              title="Cetak jadwal resmi dokumen PDF (A4 Landscape)"
              variant="dark"
              tooltip={true}
            />
            <IconButton
              onClick={() => setIsJurnalPrintModalOpen(true)}
              icon={<Printer className="w-4 h-4" />}
              label="Cetak Jurnal Kelas F4 (2 Hari/Halaman)"
              title="Cetak Jurnal Mengajar Kelas sesuai Jadwal Pelajaran (Kertas F4, 2 hari per halaman)"
              variant="sky"
              tooltip={true}
            />
            <IconButton
              onClick={downloadJadwalTemplateExcel}
              icon={<FileSpreadsheet className="w-4 h-4" />}
              label="Download Template Excel"
              variant="gray"
              tooltip={true}
            />
            <IconButton
              onClick={() => setIsImportModalOpen(true)}
              icon={<Upload className="w-4 h-4" />}
              label="Import Excel / CSV / Gambar AI"
              variant="amber"
              tooltip={true}
            />
            <IconButton
              onClick={() => setIsHistoryModalOpen(true)}
              icon={<History className="w-4 h-4" />}
              label={`Log & Riwayat Versi Jadwal (${versionLogs.length} Versi)`}
              variant="sky"
              badge={versionLogs.length > 0 ? versionLogs.length : null}
              tooltip={true}
            />
            <IconButton
              onClick={() => setIsBuilderModalOpen(true)}
              icon={<Plus className="w-4 h-4" />}
              label="Perencana &amp; Tambah Slot"
              variant="gray"
              tooltip={true}
            />
            <IconButton
              onClick={() => {
                setEditingGuru(null);
                setIsGuruModalOpen(true);
              }}
              icon={<Users className="w-4 h-4" />}
              label="Tambah Guru Baru"
              variant="gray"
              tooltip={true}
            />
            <IconButton
              onClick={() => setIsConflictsModalOpen(true)}
              icon={<AlertTriangle className={`w-4 h-4 ${conflicts.length > 0 ? 'text-amber-700' : 'text-emerald-700'}`} />}
              label={conflicts.length > 0 ? `Peringatan Jadwal (${conflicts.length} perlu dicek)` : 'Peringatan Jadwal (Bersih)'}
              title={conflicts.length > 0 ? `Klik untuk melihat ${conflicts.length} rincian peringatan jadwal` : 'Jadwal 100% bersih tanpa konflik'}
              variant={conflicts.length > 0 ? 'amber' : 'gray'}
              badge={conflicts.length > 0 ? conflicts.length : null}
              tooltip={true}
            />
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
              label="Reset ke Default 2026/2027"
              variant="ghost"
              tooltip={true}
            />
          </div>
        </div>

        {/* Status Ringkasan Metrik Cepat (Bisa Diklik Langsung Mengarah ke Bagian Terkait) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-100">
          <div 
            onClick={() => setActiveTab('matriks')}
            role="button"
            tabIndex={0}
            title="Klik untuk melihat Matriks Jadwal Mingguan"
            className="p-3 bg-emerald-50/60 hover:bg-emerald-100/70 rounded-2xl border border-emerald-100 hover:border-emerald-300 flex items-center gap-3 cursor-pointer transition-all active:scale-98 shadow-2xs"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {slots.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-emerald-800 uppercase block truncate">Slot Terjadwal</span>
              <p className="text-xs font-black text-slate-900 truncate">7 Jam x 7 Kelas →</p>
            </div>
          </div>

          <div 
            onClick={() => setActiveTab('beban')}
            role="button"
            tabIndex={0}
            title="Klik untuk membuka Master Guru & Beban Mengajar"
            className="p-3 bg-amber-50/60 hover:bg-amber-100/70 rounded-2xl border border-amber-100 hover:border-amber-300 flex items-center gap-3 cursor-pointer transition-all active:scale-98 shadow-2xs"
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {teachers.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-amber-800 uppercase block truncate">Dewan Guru</span>
              <p className="text-xs font-black text-slate-900 truncate">38 Guru + 5 Piket →</p>
            </div>
          </div>

          <div 
            onClick={() => {
              setActiveTab('matriks');
              setSelectedClassFilter('all');
            }}
            role="button"
            tabIndex={0}
            title="Klik untuk menampilkan seluruh Rombel di Matriks Jadwal"
            className="p-3 bg-sky-50/60 hover:bg-sky-100/70 rounded-2xl border border-sky-100 hover:border-sky-300 flex items-center gap-3 cursor-pointer transition-all active:scale-98 shadow-2xs"
          >
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {KBM_CLASSES.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-sky-800 uppercase block truncate">Rombongan Belajar</span>
              <p className="text-xs font-black text-slate-900 truncate">VII - XII (Paralel IX) →</p>
            </div>
          </div>

          <div 
            onClick={() => setIsConflictsModalOpen(true)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsConflictsModalOpen(true); } }}
            role="button"
            tabIndex={0}
            title="Klik untuk membuka rincian Peringatan Jadwal"
            className="p-3 bg-rose-50/60 hover:bg-rose-100/70 rounded-2xl border border-rose-100 hover:border-rose-300 flex items-center gap-3 cursor-pointer transition-all active:scale-98 shadow-2xs"
          >
            <div className={`w-9 h-9 rounded-xl text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs ${conflicts.length > 0 ? 'bg-rose-600 animate-pulse' : 'bg-emerald-600'}`}>
              {conflicts.length}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-rose-800 uppercase block truncate">Peringatan Jadwal</span>
              <p className="text-xs font-black text-slate-900 truncate">
                {conflicts.length === 0 ? 'Jadwal 100% Bersih ✓' : `${conflicts.length} Rincian Peringatan →`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* TAB NAVIGATION: MATRIKS | BEBAN | RAPORT */}
      {/* ========================================================= */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('matriks')}
          className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'matriks'
              ? 'bg-emerald-800 text-white shadow-md shadow-emerald-900/20'
              : 'text-slate-600 hover:text-emerald-900 hover:bg-slate-100'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Matriks Jadwal Mingguan</span>
          <span className="ml-1 text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full">
            {slots.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('beban')}
          className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'beban'
              ? 'bg-emerald-800 text-white shadow-md shadow-emerald-900/20'
              : 'text-slate-600 hover:text-emerald-900 hover:bg-slate-100'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Master Guru &amp; Beban Mengajar</span>
          <span className="ml-1 text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full">
            {teachers.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('raport')}
          className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'raport'
              ? 'bg-emerald-800 text-white shadow-md shadow-emerald-900/20'
              : 'text-slate-600 hover:text-emerald-900 hover:bg-slate-100'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Sinkronisasi Raport Madrasah</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: MATRIKS JADWAL MINGGUAN (INTERACTIVE GRID) */}
      {/* ========================================================= */}
      {activeTab === 'matriks' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
              {/* Filter Hari */}
              <select
                value={selectedDayFilter}
                onChange={e => setSelectedDayFilter(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="all">Semua Hari (Sabtu - Kamis)</option>
                {KBM_DAYS.map(d => <option key={d} value={d}>Hari {d}</option>)}
              </select>

              {/* Filter Kelas */}
              <select
                value={selectedClassFilter}
                onChange={e => setSelectedClassFilter(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="all">Semua Kelas (VII - XII)</option>
                {KBM_CLASSES.map(c => <option key={c} value={c}>Kelas {c}</option>)}
              </select>

              {/* Filter Guru */}
              <select
                value={selectedTeacherFilter}
                onChange={e => setSelectedTeacherFilter(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer max-w-[200px]"
              >
                <option value="all">Semua Guru Pengampu</option>
                {teachers.map(t => (
                  <option key={t.kode} value={t.kode}>[{t.kode}] {t.nama_guru}</option>
                ))}
              </select>

              {/* Search Box */}
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Cari mapel / kode / guru..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {(searchQuery.trim() || selectedTeacherFilter !== 'all' || selectedClassFilter !== 'all') && (
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200 whitespace-nowrap">
                  {filteredSlots.length} slot sesuai filter
                </span>
              )}
            </div>

            {/* Petunjuk KBM Bersama */}
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
              <span>KBM Bersama Paralel (IX A &amp; IX B)</span>
            </div>
          </div>

          {/* Grid Jadwal Mingguan Per Hari */}
          {(selectedDayFilter === 'all' ? KBM_DAYS : [selectedDayFilter as DayOfWeek]).map(day => {
            const displayClasses = selectedClassFilter === 'all' ? KBM_CLASSES : [selectedClassFilter as any];

            return (
              <div key={day} className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
                {/* Header Hari */}
                <div className="bg-gradient-to-r from-emerald-900 to-teal-900 text-white px-5 py-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-4 h-4 text-amber-300" />
                    <h3 className="text-sm sm:text-base font-black tracking-wide uppercase">
                      Hari {day}
                    </h3>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-200 bg-white/10 px-2.5 py-0.5 rounded-full">
                    KBM Aktif (07.00 - 12.15)
                  </span>
                </div>

                {/* Matriks Tabel Responsive */}
                <div className="overflow-x-auto">
                  <table className="w-full text-center border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-700 text-xs font-black">
                        <th className="p-3 w-28 text-left border-r border-slate-200">Jam &amp; Waktu</th>
                        {displayClasses.map(cls => (
                          <th key={cls} className="p-3 min-w-[130px] border-r border-slate-200 last:border-r-0">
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
                              <tr className="bg-amber-50/70 border-y border-amber-200/70 font-extrabold text-amber-900">
                                <td className="p-2.5 text-left border-r border-amber-200">
                                  09.55 - 10.15
                                </td>
                                <td colSpan={displayClasses.length} className="p-2.5 tracking-wider uppercase">
                                  ☕ ISTIRAHAT &amp; REHAT DHUHA
                                </td>
                              </tr>
                            )}

                            <tr className="hover:bg-slate-50/50 transition-colors">
                              {/* Kolom Waktu */}
                              <td className="p-3 text-left border-r border-slate-200 bg-slate-50/40 font-semibold text-slate-700">
                                <span className="font-black text-slate-900 block text-xs">
                                  {hour.label}
                                </span>
                                <span className="text-[10px] text-slate-500 font-medium">
                                  {hour.waktu}
                                </span>
                              </td>

                              {/* Kolom Slot per Kelas */}
                              {displayClasses.map(cls => {
                                const slot = slotMap.get(`${day}_${hour.jam_ke}_${cls}`);
                                const hasConflict = slot && conflictSlotIdSet.has(slot.id);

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
                                      className="p-2 border-r border-slate-100 last:border-r-0 cursor-pointer hover:bg-emerald-50/30 text-slate-300"
                                    >
                                      <span className="text-[10px] italic font-medium">+ Isi Slot</span>
                                    </td>
                                  );
                                }

                                return (
                                  <td
                                    key={cls}
                                    onClick={() => setSelectedSlotForEdit(slot)}
                                    className={`p-2 border-r border-slate-100 last:border-r-0 cursor-pointer transition-all duration-150 relative group ${
                                      slot.is_kbm_bersama
                                        ? 'bg-emerald-50 hover:bg-emerald-100/80 border-emerald-200'
                                        : hasConflict
                                        ? 'bg-rose-50 hover:bg-rose-100/80 border-rose-200'
                                        : 'hover:bg-emerald-50/40'
                                    }`}
                                  >
                                    <div className="flex flex-col items-center justify-center gap-0.5">
                                      {/* Kode Slot Badge */}
                                      <div className="flex items-center gap-1">
                                        <span className={`px-2 py-0.5 rounded-lg text-xs font-black shadow-xs ${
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
                                      <span className="text-[11px] font-bold text-slate-900 leading-tight truncate max-w-[130px] mt-0.5">
                                        {slot.nama_mapel}
                                      </span>

                                      {/* Nama Guru */}
                                      <span 
                                        onClick={e => {
                                          e.stopPropagation();
                                          setSelectedUserDetail({ emailOrName: slot.nama_guru, teacherCode: slot.kode_guru });
                                        }}
                                        className="text-[10px] text-slate-500 font-medium truncate max-w-[130px] hover:text-emerald-800 hover:underline cursor-pointer"
                                        title={`Klik untuk melihat akun & role pengguna: ${slot.nama_guru}`}
                                      >
                                        {slot.nama_guru}
                                      </span>

                                      {slot.is_kbm_bersama && (
                                        <span className="text-[10px] font-black text-emerald-800 uppercase tracking-tight bg-emerald-200/60 px-1.5 rounded mt-0.5">
                                          KBM Bersama
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          </React.Fragment>
                        );
                      })}

                      {/* Baris Dhuhur Berjamaah */}
                      <tr className="bg-emerald-950 text-white font-black text-xs tracking-wider">
                        <td className="p-3 text-left border-r border-emerald-800">
                          12.15 - Selesai
                        </td>
                        <td colSpan={displayClasses.length} className="p-3 uppercase">
                          🕌 SHOLAT DHUHUR BERJAMAAH &amp; DZIKIR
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
        <div className="space-y-6">
          {/* Header Subtab & Action Toolbar */}
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                  Sinkronisasi Beban &amp; Master Guru
                </span>
                <span className="text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                  Dokumen Resmi MTs-MA Terpadu Daruttauhid
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-900">
                Daftar Dewan Guru, Kontak Phonebook &amp; Beban Mengajar Resmi
              </h3>
              <p className="text-xs text-slate-500 max-w-2xl">
                Alokasi resmi per mata pelajaran, kelas sasaran, dan total jam mingguan. Klik pada baris ustadz atau tombol edit untuk memperbarui alokasi beban mengajar secara instan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <IconButton
                onClick={() => setIsSyncModalOpen(true)}
                icon={<UserCheck className="w-4 h-4" />}
                label="Sinkronkan Akun &amp; Phonebook"
                variant="emerald"
                tooltip={true}
              />
              <IconButton
                onClick={() => {
                  setEditingGuru(null);
                  setIsGuruModalOpen(true);
                }}
                icon={<Plus className="w-4 h-4" />}
                label="Tambah Guru &amp; Beban"
                variant="dark"
                tooltip={true}
              />
            </div>
          </div>

          {/* Search & Filter Bar Beban Mengajar */}
          <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nama ustadz, kode, mapel, target kelas, atau nomor telepon..."
                value={searchBebanQuery}
                onChange={e => setSearchBebanQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              <span>{filteredBebanTeachers.length} dari {teachers.length} Ustadz Terdata</span>
            </div>
          </div>

          {/* Tabel Pembagian Jam Mengajar Dokumen Resmi & Master Guru (Interaktif & Klik Langsung Edit) */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
              <div>
                <span className="text-xs font-black uppercase text-slate-700 tracking-wider block">
                  Tabel Pembagian Jam Mengajar Dokumen Resmi MTs-MA Terpadu Daruttauhid
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  Klik baris atau tombol edit untuk memperbarui data guru, mapel, dan target jam mingguan
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 uppercase font-black tracking-wider">
                  <tr>
                    <th className="p-3 w-12 text-center">No</th>
                    <th className="p-3 w-16 text-center">Kode</th>
                    <th className="p-3">Nama Ustadz / Guru</th>
                    <th className="p-3">Kontak WA / Telepon</th>
                    <th className="p-3 min-w-[220px]">Rincian Mapel &amp; Target Kelas</th>
                    <th className="p-3">Ketersediaan Hari &amp; Jam</th>
                    <th className="p-3 text-center">Beban Jam</th>
                    <th className="p-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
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
                        className="hover:bg-emerald-50/40 cursor-pointer transition-colors group"
                      >
                        <td className="p-3 text-center font-bold text-slate-400">{idx + 1}</td>
                        <td className="p-3 text-center font-black text-amber-900 bg-amber-50/80 rounded-xl">
                          {guru.kode}
                        </td>
                        <td className="p-3 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5">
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
                              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                                {guru.catatan}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          {phone ? (
                            <span className="font-mono text-xs text-slate-700 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200">
                              {phone}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">-</span>
                          )}
                        </td>
                        <td className="p-3 text-slate-700">
                          {beban && beban.details && beban.details.length > 0 ? (
                            <div className="space-y-1">
                              {beban.details.map((d, i) => (
                                <div key={i} className="text-[11px] leading-relaxed flex items-center gap-1">
                                  <span className="font-bold text-slate-800">• {d.mapel}</span>
                                  <span className="text-slate-500">({d.target_kelas})</span>
                                  <span className="font-bold text-emerald-800 ml-1 bg-emerald-50 px-1.5 rounded">
                                    {d.jam} Jam
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">Pembina / Cadangan</span>
                          )}
                        </td>
                        <td className="p-3 text-slate-700 font-medium">
                          <div className="text-[11px]">
                            <span className="block font-semibold text-slate-800">
                              {guru.hari_mengajar || 'Setiap Hari'}
                            </span>
                            <span className="text-slate-500 text-[10px]">
                              Jam: {guru.waktu_mengajar || 'FULL'}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <div className="flex items-center gap-1">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-950 font-bold text-xs" title="Target Jam Resmi Dokumen">
                                {jamResmi} Jam
                              </span>
                              <span className="text-[10px] text-slate-400">/</span>
                              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                isMatch ? 'bg-teal-100 text-teal-900' : 'bg-slate-100 text-slate-700'
                              }`} title="Jam Terjadwal di Matriks KBM">
                                {jamTerjadwal} Jam
                              </span>
                            </div>
                            {jamResmi > 0 && (
                              <span className={`text-[10px] font-black px-1.5 py-0.2 rounded ${
                                isMatch 
                                  ? 'bg-emerald-100 text-emerald-800' 
                                  : jamTerjadwal < jamResmi 
                                  ? 'bg-amber-100 text-amber-800' 
                                  : 'bg-purple-100 text-purple-800'
                              }`}>
                                {isMatch ? '100% Sesuai' : jamTerjadwal < jamResmi ? `Kurang ${jamResmi - jamTerjadwal} Jam` : `Lebih ${jamTerjadwal - jamResmi} Jam`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1" onClick={e => e.stopPropagation()}>
                            {phone && (
                              <a
                                href={formatWhatsAppUrl(phone, `Assalamu'alaikum Ustadz/Kyai ${guru.nama_guru}, terkait jadwal KBM madrasah di Santriva.`)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <IconButton
                                  icon={<MessageSquare className="w-3.5 h-3.5" />}
                                  label={`WhatsApp ke ${phone}`}
                                  variant="whatsapp"
                                  tooltip={true}
                                  size="sm"
                                />
                              </a>
                            )}
                            <IconButton
                              onClick={() => {
                                setEditingGuru(guru);
                                setIsGuruModalOpen(true);
                              }}
                              icon={<Edit3 className="w-3.5 h-3.5" />}
                              label="Edit Guru &amp; Beban Mengajar"
                              variant="emerald"
                              tooltip={true}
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
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: SINKRONISASI RAPORT MADRASAH */}
      {/* ========================================================= */}
      {activeTab === 'raport' && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                Struktur Kurikulum &amp; Nilai
              </span>
              <h3 className="text-base font-black text-slate-900 mt-1">
                Sinkronisasi Mata Pelajaran Raport Madrasah
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Daftar mata pelajaran resmi beserta guru pengampu yang terdata di jadwal pelajaran, siap dipakai untuk template raport santri.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-700">Pilih Kelas:</label>
              <select
                value={selectedRaportClass}
                onChange={e => setSelectedRaportClass(e.target.value)}
                className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                {KBM_CLASSES.map(c => (
                  <option key={c} value={c}>Kelas {c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-black uppercase text-slate-700 tracking-wider">
                Mata Pelajaran &amp; Pengampu Kelas {selectedRaportClass} ({raportSubjects.length} Mapel)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 uppercase font-black tracking-wider">
                  <tr>
                    <th className="p-3 w-12 text-center">No</th>
                    <th className="p-3">Mata Pelajaran</th>
                    <th className="p-3">Kode Guru</th>
                    <th className="p-3">Guru / Ustadz Pengampu</th>
                    <th className="p-3 text-center">Alokasi Jam / Minggu</th>
                    <th className="p-3 text-right">Status Raport</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {raportSubjects.map((sub, idx) => (
                    <tr key={idx} className="hover:bg-emerald-50/30 transition-colors">
                      <td className="p-3 text-center font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-3 font-bold text-slate-900 text-sm">{sub.nama_mapel}</td>
                      <td className="p-3 font-black text-amber-700">{sub.kode_guru}</td>
                      <td className="p-3 text-slate-800 font-medium">{sub.nama_guru}</td>
                      <td className="p-3 text-center font-black text-emerald-800">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-950 font-bold text-xs">
                          {sub.total_jam_seminggu} Jam / Minggu
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          Tersinkron Jadwal
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL EDIT SLOT JADWAL */}
      {/* ========================================================= */}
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

      {/* ========================================================= */}
      {/* MODAL IMPORT EXCEL / CSV */}
      {/* ========================================================= */}
      <JadwalImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        knownTeachers={teachers}
        knownMapels={mapels}
        tahunAjaran={tahunAjaran}
        semester={semester}
        onImportSuccess={handleImportSuccess}
      />

      {/* ========================================================= */}
      {/* MODAL BUILDER & PERENCANAAN JADWAL */}
      {/* ========================================================= */}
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

      {/* ========================================================= */}
      {/* MODAL GURU, MAPEL & BEBAN MENGAJAR EDIT */}
      {/* ========================================================= */}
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

      {/* ========================================================= */}
      {/* MODAL PERANCANG JADWAL AI (BEBAS BENTROK) */}
      {/* ========================================================= */}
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

      {/* ========================================================= */}
      {/* MODAL SINKRONISASI USER GURU MAPEL & PHONEBOOK */}
      {/* ========================================================= */}
      <TeacherUserSyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        teachers={teachers}
        onSyncCompleted={handleSyncCompleted}
      />

      {/* ========================================================= */}
      {/* MODAL DETAIL CEPAT USER / DEWAN GURU (POIN 17) */}
      {/* ========================================================= */}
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
      {/* ========================================================= */}
      {/* MODAL LOG & RIWAYAT VERSI JADWAL PELAJARAN (TASK 2)       */}
      {/* ========================================================= */}
      <JadwalHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        tahunAjaran={tahunAjaran}
        semester={semester}
        versions={versionLogs}
        onCreateManualSnapshot={handleCreateManualSnapshot}
        onRestoreVersion={handleRestoreVersion}
      />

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

            <div className="p-5 overflow-y-auto flex-1 space-y-2.5">
              {conflicts.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                  <h4 className="text-sm font-black text-emerald-950">Jadwal 100% Bersih &amp; Bebas Konflik</h4>
                  <p className="text-xs text-slate-500">
                    Seluruh guru dan kelas telah terjadwal dengan rapi tanpa bentrok jam mengajar.
                  </p>
                </div>
              ) : (
                conflicts.map((c, idx) => (
                  <div
                    key={`${c.slotId}-${idx}`}
                    className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 flex items-start gap-3 text-xs text-amber-950"
                  >
                    <span className="w-6 h-6 rounded-lg bg-amber-500 text-white font-black flex items-center justify-center shrink-0 text-[11px]">
                      {idx + 1}
                    </span>
                    <div className="flex-1">
                      <p className="font-bold leading-relaxed">{c.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <IconButton
                icon={<X className="w-4 h-4" />}
                label="Tutup Popup"
                variant="gray"
                size="sm"
                onClick={() => setIsConflictsModalOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
      {/* Modal Cetak Jurnal Kelas F4 (2 Hari per Halaman) */}
      <JurnalKelasPrintModal
        isOpen={isJurnalPrintModalOpen}
        onClose={() => setIsJurnalPrintModalOpen(false)}
        slots={slots}
        tahunAjaran={tahunAjaran}
      />
    </div>
  );
}
