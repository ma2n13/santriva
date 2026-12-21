import { useState, useEffect, useMemo } from 'react';
import { 
  UserCheck, Calendar, CheckCircle2, AlertTriangle, 
  Search, Phone, RefreshCw, X, Check, UserX
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import { 
  fetchMasterGuru,
  fetchJadwalSlots,
  fetchTeacherAttendance,
  saveTeacherAttendanceItem,
  fetchTeacherLeaveRequests,
  submitTeacherLeaveRequest,
  saveMasterGuruItem,
  deleteMasterGuruItem
} from '../../services/jadwalPelajaranService';
import { formatWhatsAppUrl } from '../../utils/phoneFormat';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import UserQuickDetailModal from '../common/UserQuickDetailModal';
import GuruEditModal from './GuruEditModal';
import type { 
  MasterGuru, 
  JadwalSlot, 
  AbsensiGuruRecord, 
  IzinGuruRecord,
  DayOfWeek 
} from '../../types/jadwal';

interface Props {
  currentUser?: any;
}

interface TeacherDayGroup {
  teacher: MasterGuru;
  slots: JadwalSlot[];
  totalJam: number;
  overallStatus: 'Hadir' | 'Izin' | 'Sakit' | 'Tanpa Keterangan' | 'Belum Presensi';
  catatan?: string;
}

export default function PresensiGuruDashboard({ currentUser }: Props) {
  // Tanggal Presensi (Default hari ini)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [teachers, setTeachers] = useState<MasterGuru[]>([]);
  const [allSlots, setAllSlots] = useState<JadwalSlot[]>([]);
  const [attendanceList, setAttendanceList] = useState<AbsensiGuruRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<IzinGuruRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal Surat Izin / Catatan Presensi
  const [selectedTeacherForLeave, setSelectedTeacherForLeave] = useState<MasterGuru | null>(null);
  const [leaveKategori, setLeaveKategori] = useState<'Izin' | 'Sakit' | 'Keperluan Keluarga' | 'Tugas Pesantren' | 'Lainnya'>('Izin');
  const [leaveAlasan, setLeaveAlasan] = useState<string>('');

  // Modals Detail & Edit Guru
  const [selectedUserDetail, setSelectedUserDetail] = useState<{ emailOrName: string; teacherCode?: string } | null>(null);
  const [editingGuru, setEditingGuru] = useState<MasterGuru | null>(null);

  // Draggable hook untuk modal form izin
  const { handleProps: leaveDragHandle, modalStyle: leaveModalStyle } = useDraggableModal(Boolean(selectedTeacherForLeave));

  // 1. Fetch Master Data & Slots
  useEffect(() => {
    async function loadInitial() {
      setLoading(true);
      try {
        const [gList, sList] = await Promise.all([
          fetchMasterGuru(),
          fetchJadwalSlots()
        ]);
        setTeachers(gList);
        setAllSlots(sList);
      } catch (err) {
        console.error('Gagal memuat master jadwal guru:', err);
      } finally {
        setLoading(false);
      }
    }
    loadInitial();
  }, []);

  // 2. Fetch Attendance for Selected Date
  useEffect(() => {
    async function loadDayAttendance() {
      const records = await fetchTeacherAttendance(selectedDate);
      const leaves = await fetchTeacherLeaveRequests();
      setAttendanceList(records);
      setLeaveRequests(leaves);
    }
    loadDayAttendance();
  }, [selectedDate]);

  // Menentukan nama hari KBM dari tanggal yang dipilih
  const dayName = useMemo<DayOfWeek>(() => {
    const days: DayOfWeek[] = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Sabtu', 'Sabtu'];
    const d = new Date(selectedDate + 'T00:00:00');
    const dayIdx = d.getDay();
    // 0: Ahad, 1: Senin, 2: Selasa, 3: Rabu, 4: Kamis, 5: Jumat (libur), 6: Sabtu
    if (dayIdx === 5) return 'Sabtu'; // fallback
    return (days[dayIdx] || 'Sabtu') as DayOfWeek;
  }, [selectedDate]);

  const isFriday = useMemo(() => {
    const d = new Date(selectedDate + 'T00:00:00');
    return d.getDay() === 5;
  }, [selectedDate]);

  // 3. Kelompokkan jadwal hari ini BERDASARKAN NAMA GURU
  // Contoh: Guru X: Jam 1 Geografi di Kelas VII, Jam 2 IPS di Kelas IX A
  const groupedTeachers = useMemo<TeacherDayGroup[]>(() => {
    const slotsToday = allSlots.filter(s => s.hari === dayName).sort((a, b) => a.jam_ke - b.jam_ke);
    const teacherMap = new Map<string, MasterGuru>();
    teachers.forEach(t => teacherMap.set(t.kode.toUpperCase(), t));

    // Grouping slots by teacher code
    const mapSlots = new Map<string, JadwalSlot[]>();
    slotsToday.forEach(slot => {
      const code = slot.kode_guru ? slot.kode_guru.toUpperCase() : '';
      if (!code) return;
      const list = mapSlots.get(code) || [];
      list.push(slot);
      mapSlots.set(code, list);
    });

    const groups: TeacherDayGroup[] = [];

    mapSlots.forEach((slots, kode) => {
      const teacher = teacherMap.get(kode) || {
        id: `guru_${kode.toLowerCase()}`,
        kode,
        nama_guru: slots[0]?.nama_guru || `Guru ${kode}`,
        hari_mengajar: 'FULL',
        waktu_mengajar: 'FULL',
        status_aktif: true
      };

      // Tentukan status presensi keseluruhan guru ini pada tanggal tersebut
      // Jika ada salah satu record presensi untuk guru ini
      const relevantRecords = attendanceList.filter(r => r.kode_guru === kode);
      let status: TeacherDayGroup['overallStatus'] = 'Belum Presensi';
      let catatan: string | undefined = undefined;

      if (relevantRecords.length > 0) {
        const rawStatus = relevantRecords[0].status_kehadiran;
        if (rawStatus === 'Alpha' || rawStatus === 'Tanpa Keterangan') {
          status = 'Tanpa Keterangan';
        } else if (rawStatus === 'Sakit') {
          status = 'Sakit';
        } else if (rawStatus === 'Izin' || rawStatus === 'Diganti' || rawStatus === 'Tugas Luar') {
          status = 'Izin';
        } else if (rawStatus === 'Hadir') {
          status = 'Hadir';
        }
        catatan = relevantRecords[0].keterangan;
      }

      groups.push({
        teacher,
        slots,
        totalJam: slots.length,
        overallStatus: status,
        catatan
      });
    });

    return groups.sort((a, b) => a.teacher.nama_guru.localeCompare(b.teacher.nama_guru));
  }, [allSlots, dayName, teachers, attendanceList]);

  // Filter Search & Status
  const filteredTeacherGroups = useMemo(() => {
    return groupedTeachers.filter(g => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'hadir' && g.overallStatus !== 'Hadir') return false;
        if (statusFilter === 'izin' && g.overallStatus !== 'Izin') return false;
        if (statusFilter === 'sakit' && g.overallStatus !== 'Sakit') return false;
        if (statusFilter === 'tanpa_keterangan' && g.overallStatus !== 'Tanpa Keterangan') return false;
        if (statusFilter === 'belum' && g.overallStatus !== 'Belum Presensi') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = g.teacher.nama_guru?.toLowerCase().includes(q);
        const matchCode = g.teacher.kode?.toLowerCase().includes(q);
        const matchMapel = g.slots.some(s => s.nama_mapel?.toLowerCase().includes(q));
        if (!matchName && !matchCode && !matchMapel) return false;
      }
      return true;
    });
  }, [groupedTeachers, statusFilter, searchQuery]);

  // Hitung Metrik Statistik Harian
  const stats = useMemo(() => {
    let hadir = 0;
    let izin = 0;
    let sakit = 0;
    let tanpaKeterangan = 0;
    let belum = 0;
    let totalJam = 0;

    groupedTeachers.forEach(g => {
      totalJam += g.totalJam;
      if (g.overallStatus === 'Hadir') hadir++;
      else if (g.overallStatus === 'Izin') izin++;
      else if (g.overallStatus === 'Sakit') sakit++;
      else if (g.overallStatus === 'Tanpa Keterangan') tanpaKeterangan++;
      else belum++;
    });

    return { totalGuru: groupedTeachers.length, totalJam, hadir, izin, sakit, tanpaKeterangan, belum };
  }, [groupedTeachers]);

  // Handler: Ubah Status Kehadiran Guru (Otomatis terapkan ke seluruh jam pelajarannya hari itu)
  const handleSetTeacherStatus = async (
    group: TeacherDayGroup,
    newStatus: 'Hadir' | 'Izin' | 'Sakit' | 'Tanpa Keterangan',
    keterangan?: string
  ) => {
    for (const slot of group.slots) {
      const recordId = `${selectedDate}_${slot.jam_ke}_${slot.kelas}_${slot.kode_guru}`;
      const record: AbsensiGuruRecord = {
        id: recordId,
        tanggal: selectedDate,
        hari: slot.hari,
        jam_ke: slot.jam_ke,
        kelas: slot.kelas,
        kode_guru: slot.kode_guru,
        nama_guru: slot.nama_guru,
        nama_mapel: slot.nama_mapel,
        status_kehadiran: newStatus,
        keterangan: keterangan,
        waktu_presensi: new Date().toISOString(),
        recorded_by: currentUser?.nama_lengkap || 'Admin Piket'
      };
      await saveTeacherAttendanceItem(record);
    }

    const updated = await fetchTeacherAttendance(selectedDate);
    setAttendanceList(updated);
  };

  // Handler: Ubah Status Kehadiran Per Pelajaran / Jam Tertentu
  const handleSetSlotStatus = async (
    slot: JadwalSlot,
    newStatus: 'Hadir' | 'Izin' | 'Sakit' | 'Tanpa Keterangan',
    keterangan?: string
  ) => {
    const recordId = `${selectedDate}_${slot.jam_ke}_${slot.kelas}_${slot.kode_guru}`;
    const record: AbsensiGuruRecord = {
      id: recordId,
      tanggal: selectedDate,
      hari: slot.hari,
      jam_ke: slot.jam_ke,
      kelas: slot.kelas,
      kode_guru: slot.kode_guru,
      nama_guru: slot.nama_guru,
      nama_mapel: slot.nama_mapel,
      status_kehadiran: newStatus,
      keterangan: keterangan,
      waktu_presensi: new Date().toISOString(),
      recorded_by: currentUser?.nama_lengkap || 'Admin Piket'
    };
    await saveTeacherAttendanceItem(record);
    const updated = await fetchTeacherAttendance(selectedDate);
    setAttendanceList(updated);
  };

  // Handler: Simpan Keterangan Izin / Sakit Guru
  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacherForLeave) return;

    const group = groupedTeachers.find(g => g.teacher.kode === selectedTeacherForLeave.kode);

    const targetStatus: 'Izin' | 'Sakit' = leaveKategori === 'Sakit' ? 'Sakit' : 'Izin';

    const leaveRecord: IzinGuruRecord = {
      id: `izin_${selectedTeacherForLeave.kode.toLowerCase()}_${selectedDate}`,
      kode_guru: selectedTeacherForLeave.kode,
      nama_guru: selectedTeacherForLeave.nama_guru,
      tanggal_mulai: selectedDate,
      tanggal_selesai: selectedDate,
      kategori_izin: leaveKategori === 'Izin' ? 'Keperluan Keluarga' : leaveKategori,
      keterangan: leaveAlasan || `Keterangan: ${leaveKategori}`,
      status: 'Disetujui',
      created_at: new Date().toISOString()
    };

    await submitTeacherLeaveRequest(leaveRecord);

    if (group) {
      await handleSetTeacherStatus(
        group,
        targetStatus,
        leaveAlasan
      );
    }

    setSelectedTeacherForLeave(null);
    setLeaveAlasan('');
    const freshLeaves = await fetchTeacherLeaveRequests();
    setLeaveRequests(freshLeaves);
  };

  const formattedDateIndo = new Date(selectedDate + 'T00:00:00').toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  return (
    <div className="space-y-6">
      {/* ========================================================= */}
      {/* HEADER UTAMA: PRESENSI MENGAJAR GURU */}
      {/* ========================================================= */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xs border border-slate-200/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                Manajemen Kehadiran Dewan Guru
              </span>
              <span className="text-[10px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                {formattedDateIndo}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-display">
              Presensi Mengajar Guru
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
              Pantau jadwal mengajar dewan guru hari ini dalam satu kartu terpadu, catat kehadiran langsung per guru dan per jam pelajaran secara cepat dan akurat.
            </p>
          </div>

          {/* Date Picker Bar */}
          <div className="flex items-center gap-2.5 bg-slate-50 p-2 rounded-2xl border border-slate-200/90 self-start lg:self-center">
            <Calendar className="w-4 h-4 text-emerald-800 ml-1 shrink-0" />
            <span className="text-xs font-bold text-slate-600">Pilih Tanggal:</span>
            <IndoDateInput
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="p-2 rounded-xl border border-slate-200 bg-white font-bold text-xs text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-xs w-[104px]"
            />
          </div>
        </div>

        {/* Ringkasan Metrik Cepat (Bisa Diklik untuk Filter Status) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-6 pt-5 border-t border-slate-100">
          <div 
            onClick={() => setStatusFilter('all')}
            role="button"
            tabIndex={0}
            title="Klik untuk menampilkan semua guru terjadwal"
            className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all active:scale-98 ${
              statusFilter === 'all'
                ? 'bg-emerald-100/90 border-emerald-400 ring-2 ring-emerald-600/30 shadow-xs'
                : 'bg-emerald-50/60 hover:bg-emerald-100/60 border-emerald-100'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {stats.totalGuru}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-emerald-800 uppercase block truncate">Guru Terjadwal</span>
              <p className="text-xs font-black text-slate-900 truncate">{stats.totalJam} Jam KBM</p>
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('hadir')}
            role="button"
            tabIndex={0}
            title="Klik untuk menyaring guru yang sudah hadir mengajar"
            className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all active:scale-98 ${
              statusFilter === 'hadir'
                ? 'bg-emerald-200/90 border-emerald-400 ring-2 ring-emerald-600/30 shadow-xs'
                : 'bg-emerald-100/60 hover:bg-emerald-200/60 border-emerald-200'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {stats.hadir}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-emerald-800 uppercase block truncate">Sudah Hadir</span>
              <p className="text-xs font-black text-slate-900 truncate">Mengajar Aktif</p>
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('izin')}
            role="button"
            tabIndex={0}
            title="Klik untuk menyaring guru yang izin"
            className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all active:scale-98 ${
              statusFilter === 'izin'
                ? 'bg-sky-100 border-sky-400 ring-2 ring-sky-500/30 shadow-xs'
                : 'bg-sky-50/60 hover:bg-sky-100/60 border-sky-200'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {stats.izin}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-sky-800 uppercase block truncate">Izin</span>
              <p className="text-xs font-black text-slate-900 truncate">Surat Izin</p>
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('sakit')}
            role="button"
            tabIndex={0}
            title="Klik untuk menyaring guru yang sakit"
            className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all active:scale-98 ${
              statusFilter === 'sakit'
                ? 'bg-amber-100 border-amber-400 ring-2 ring-amber-500/30 shadow-xs'
                : 'bg-amber-50/60 hover:bg-amber-100/60 border-amber-200'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {stats.sakit}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-amber-800 uppercase block truncate">Sakit</span>
              <p className="text-xs font-black text-slate-900 truncate">Keterangan Sakit</p>
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('tanpa_keterangan')}
            role="button"
            tabIndex={0}
            title="Klik untuk menyaring guru yang tanpa keterangan"
            className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all active:scale-98 ${
              statusFilter === 'tanpa_keterangan'
                ? 'bg-rose-100 border-rose-400 ring-2 ring-rose-500/30 shadow-xs'
                : 'bg-rose-50/60 hover:bg-rose-100/60 border-rose-200'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {stats.tanpaKeterangan}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-rose-800 uppercase block truncate">Tanpa Keterangan</span>
              <p className="text-xs font-black text-slate-900 truncate">Alpa / Belum Ada Info</p>
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('belum')}
            role="button"
            tabIndex={0}
            title="Klik untuk menyaring guru yang belum presensi"
            className={`p-3 rounded-2xl border flex items-center gap-3 cursor-pointer transition-all active:scale-98 ${
              statusFilter === 'belum'
                ? 'bg-slate-200 border-slate-400 ring-2 ring-slate-400/30 shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-slate-400 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
              {stats.belum}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-600 uppercase block truncate">Belum Presensi</span>
              <p className="text-xs font-black text-slate-900 truncate">Menunggu</p>
            </div>
          </div>
        </div>
      </div>

      {/* Alert Hari Libur Jumat */}
      {isFriday && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-3xl flex items-center gap-3 text-amber-900 text-xs font-medium">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            <strong>Hari Jumat adalah libur rutin pondok dan madrasah.</strong> Tidak ada jadwal KBM reguler pada hari ini.
          </span>
        </div>
      )}

      {/* ========================================================= */}
      {/* FILTER & PENCARIAN GURU */}
      {/* ========================================================= */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          {/* Filter Status */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
          >
            <option value="all">Semua Status Guru ({groupedTeachers.length})</option>
            <option value="hadir">Sudah Hadir ({stats.hadir})</option>
            <option value="izin">Izin ({stats.izin})</option>
            <option value="sakit">Sakit ({stats.sakit})</option>
            <option value="tanpa_keterangan">Tanpa Keterangan ({stats.tanpaKeterangan})</option>
            <option value="belum">Belum Presensi ({stats.belum})</option>
          </select>

          {/* Search Box */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama guru, mapel, atau kode..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Setel Semua Hadir Quick Action */}
        <div className="flex items-center gap-2">
          <IconButton
            onClick={async () => {
              if (confirm(`Tandai seluruh ${groupedTeachers.length} dewan guru hadir mengajar pada hari ${dayName}?`)) {
                for (const g of groupedTeachers) {
                  await handleSetTeacherStatus(g, 'Hadir');
                }
              }
            }}
            icon={<CheckCircle2 className="w-4 h-4" />}
            label="Setel Semua Hadir"
            tooltip={true}
            variant="emerald"
          />
        </div>
      </div>

      {/* ========================================================= */}
      {/* DAFTAR KARTU JADWAL GURU HARI INI (RINGKAS & TERPADU) */}
      {/* Format: Guru X -> Jam 1 Geografi di Kelas 7, Jam 2 IPA di Kelas 8 */}
      {/* ========================================================= */}
      {loading ? (
        <div className="min-h-[30vh] flex flex-col items-center justify-center p-8 gap-3">
          <RefreshCw className="w-8 h-8 text-emerald-700 animate-spin" />
          <span className="text-xs font-semibold text-slate-600">Memuat jadwal mengajar dewan guru...</span>
        </div>
      ) : filteredTeacherGroups.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 shadow-xs">
          <UserX className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700">Tidak ada jadwal mengajar yang ditemukan</h3>
          <p className="text-xs text-slate-500 mt-1">
            {isFriday ? 'Hari Jumat libur rutin.' : 'Tidak ada guru yang terjadwal sesuai filter pencarian di atas.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTeacherGroups.map(group => {
            const t = group.teacher;
            const isPresent = group.overallStatus === 'Hadir';
            const isPermit = group.overallStatus === 'Izin';
            const isSick = group.overallStatus === 'Sakit';
            const isAlpha = group.overallStatus === 'Tanpa Keterangan';

            return (
              <div 
                key={t.kode}
                className={`bg-white rounded-3xl p-5 border transition-all duration-200 shadow-xs hover:shadow-md flex flex-col justify-between ${
                  isPresent
                    ? 'border-emerald-200 bg-gradient-to-b from-emerald-50/20 to-white'
                    : isPermit
                    ? 'border-sky-200 bg-gradient-to-b from-sky-50/20 to-white'
                    : isSick
                    ? 'border-amber-200 bg-gradient-to-b from-amber-50/20 to-white'
                    : isAlpha
                    ? 'border-rose-200 bg-gradient-to-b from-rose-50/20 to-white'
                    : 'border-slate-200/90'
                }`}
              >
                <div>
                  {/* Header Kartu Guru */}
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-800 to-teal-700 text-amber-300 font-black text-sm flex items-center justify-center shadow-xs shrink-0">
                        {t.kode}
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelectedUserDetail({ emailOrName: t.nama_guru, teacherCode: t.kode })}
                          className="text-sm font-black text-slate-900 leading-tight hover:text-emerald-800 hover:underline cursor-pointer text-left block"
                          title="Klik untuk melihat detail profil & hak akses guru"
                        >
                          {t.nama_guru}
                        </button>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            {group.totalJam} Jam Mengajar Hari Ini
                          </span>
                          {t.kontak_wa && (
                            <a
                              href={formatWhatsAppUrl(t.kontak_wa, `Assalamu'alaikum Ustadz/Kyai ${t.nama_guru}, terkait presensi jadwal KBM madrasah di Santriva.`)}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 hover:underline"
                            >
                              <Phone className="w-3 h-3 text-emerald-600" />
                              <span>{t.kontak_wa}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Badge Status Kehadiran */}
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider shrink-0 ${
                      isPresent
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        : isPermit
                        ? 'bg-sky-100 text-sky-900 border border-sky-300'
                        : isSick
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : isAlpha
                        ? 'bg-rose-100 text-rose-900 border border-rose-300'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                      {group.overallStatus}
                    </span>
                  </div>

                  {/* Daftar Pelajaran yang Diajar Guru Ini Hari Ini */}
                  <div className="py-3.5 space-y-2">
                    <span className="text-[10px] font-extrabold uppercase text-slate-400 tracking-wider block">
                      Rincian Jam &amp; Presensi Per Pelajaran:
                    </span>
                    <div className="space-y-2">
                      {group.slots.map(s => {
                        const slotRecord = attendanceList.find(r => 
                          r.tanggal === selectedDate && 
                          r.jam_ke === s.jam_ke && 
                          r.kelas === s.kelas && 
                          r.kode_guru === s.kode_guru
                        );
                        let slotStatus = slotRecord?.status_kehadiran || (group.overallStatus !== 'Belum Presensi' ? group.overallStatus : undefined);
                        if (slotStatus === 'Alpha') slotStatus = 'Tanpa Keterangan';

                        return (
                          <div 
                            key={s.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-2xl bg-slate-50/90 border border-slate-100 text-xs gap-2.5"
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap sm:flex-nowrap">
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-800 text-white font-mono text-[11px] font-black shrink-0">
                                Jam {s.jam_ke}
                              </span>
                              <span className="font-bold text-slate-900 leading-snug break-words">
                                {s.nama_mapel}
                              </span>
                              <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.2 rounded-md shrink-0 whitespace-nowrap">
                                Kelas {s.kelas}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium shrink-0 whitespace-nowrap">
                                ({s.waktu})
                              </span>
                            </div>

                            {/* Tombol Absen Satu-Satu per Pelajaran: Hadir, Izin, Sakit, TK */}
                            <div className="flex items-center gap-1 self-end sm:self-auto shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSetSlotStatus(s, 'Hadir')}
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  slotStatus === 'Hadir'
                                    ? 'bg-emerald-700 text-white shadow-2xs font-black'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                                }`}
                                title="Setel Hadir untuk jam ini"
                              >
                                ✓ Hadir
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSetSlotStatus(s, 'Izin')}
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  slotStatus === 'Izin'
                                    ? 'bg-sky-600 text-white shadow-2xs font-black'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50 hover:text-sky-800'
                                }`}
                                title="Setel Izin untuk jam ini"
                              >
                                Izin
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSetSlotStatus(s, 'Sakit')}
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  slotStatus === 'Sakit'
                                    ? 'bg-amber-500 text-white shadow-2xs font-black'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-amber-50 hover:text-amber-800'
                                }`}
                                title="Setel Sakit untuk jam ini"
                              >
                                Sakit
                              </button>

                              <button
                                type="button"
                                onClick={() => handleSetSlotStatus(s, 'Tanpa Keterangan')}
                                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                  slotStatus === 'Tanpa Keterangan'
                                    ? 'bg-rose-600 text-white shadow-2xs font-black'
                                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-800'
                                }`}
                                title="Setel Tanpa Keterangan (TK) untuk jam ini"
                                aria-label="Tanpa Keterangan"
                              >
                                TK
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {group.catatan && (
                      <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-950 font-medium">
                        Keterangan: {group.catatan}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tombol Aksi Cepat Presensi Dewan Guru */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500">Status Kehadiran:</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleSetTeacherStatus(group, 'Hadir')}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isPresent
                          ? 'bg-emerald-700 text-white shadow-xs font-black'
                          : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800'
                      }`}
                      title="Setel Hadir di semua jam mengajar hari ini"
                    >
                      ✓ Hadir
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeacherForLeave(group.teacher);
                        setLeaveKategori('Izin');
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isPermit
                          ? 'bg-sky-600 text-white shadow-xs font-black'
                          : 'bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-800'
                      }`}
                      title="Setel Izin"
                    >
                      Izin
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeacherForLeave(group.teacher);
                        setLeaveKategori('Sakit');
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isSick
                          ? 'bg-amber-500 text-white shadow-xs font-black'
                          : 'bg-slate-100 text-slate-700 hover:bg-amber-50 hover:text-amber-800'
                      }`}
                      title="Setel Sakit"
                    >
                      Sakit
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSetTeacherStatus(group, 'Tanpa Keterangan')}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        isAlpha
                          ? 'bg-rose-600 text-white shadow-xs font-black'
                          : 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-800'
                      }`}
                      title="Setel Tanpa Keterangan (Alpa)"
                      aria-label="TK (Tanpa Keterangan)"
                    >
                      TK (Tanpa Keterangan)
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================= */}
      {/* DAFTAR PERMOHONAN IZIN DEWAN GURU                         */}
      {/* ========================================================= */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
            <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">
              Daftar Permohonan Izin Dewan Guru ({leaveRequests.length})
            </h4>
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            Periode Hari KBM: {formattedDateIndo}
          </span>
        </div>

        {leaveRequests.length === 0 ? (
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 text-center text-xs text-slate-500 italic">
            Alhamdulillah, seluruh dewan guru terjadwal siap mengajar aktif dan belum ada permohonan izin yang diajukan hari ini.
          </div>
        ) : (
          <div className="space-y-2">
            {leaveRequests.map(r => (
              <div 
                key={r.id} 
                className="p-3 bg-slate-50/90 rounded-2xl border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2.5 hover:bg-emerald-50/20 transition-colors"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedUserDetail({ emailOrName: r.nama_guru, teacherCode: r.kode_guru })}
                    className="font-bold text-slate-900 hover:text-emerald-800 hover:underline cursor-pointer text-left"
                    title="Lihat detail akun guru"
                  >
                    {r.nama_guru} ({r.kode_guru})
                  </button>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {r.tanggal_mulai} s/d {r.tanggal_selesai} • <strong>{r.kategori_izin}</strong>: {r.keterangan || '-'}
                  </p>
                  {r.tugas_santri && (
                    <p className="text-[10px] text-emerald-800 bg-emerald-50 p-1.5 rounded-lg mt-1 border border-emerald-100">
                      <strong>Tugas Siswa:</strong> {r.tugas_santri}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                    r.status === 'Disetujui'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : r.status === 'Ditolak'
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-amber-100 text-amber-800 border-amber-300'
                  }`}>
                    {r.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL KETERANGAN IZIN GURU (DRAGGABLE)                     */}
      {/* ========================================================= */}
      {selectedTeacherForLeave && (
        <div className="ui-overlay">
          <div 
            style={leaveModalStyle}
            className="ui-modal w-full max-w-md flex flex-col"
          >
            <div 
              {...leaveDragHandle}
              className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-5 flex items-center justify-between cursor-move select-none"
            >
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
                  Form Presensi Guru • Drag Header
                </span>
                <h3 className="text-base font-black text-white mt-0.5">
                  Catat Keterangan Izin / Sakit
                </h3>
              </div>
              <IconButton
                onClick={() => setSelectedTeacherForLeave(null)}
                icon={<X className="w-4 h-4" />}
                label="Tutup"
                tooltip={true}
                variant="ghost"
                className="text-white hover:text-amber-300 hover:bg-white/10"
                size="sm"
              />
            </div>

            <form onSubmit={handleSubmitLeave} className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                <span className="text-[10px] text-slate-500 uppercase font-bold block">Ustadz / Guru:</span>
                <p className="text-sm font-black text-emerald-950">{selectedTeacherForLeave.nama_guru} ({selectedTeacherForLeave.kode})</p>
                <p className="text-xs text-slate-600 mt-0.5">Tanggal: {formattedDateIndo}</p>
              </div>

              <div>
                <label className="ui-label">Kategori Keterangan</label>
                <select
                  value={leaveKategori}
                  onChange={e => setLeaveKategori(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                >
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                  <option value="Keperluan Keluarga">Keperluan Keluarga</option>
                  <option value="Tugas Pesantren">Tugas Luar / Pesantren</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>

              <div>
                <label className="ui-label">Alasan / Catatan</label>
                <textarea
                  rows={3}
                  placeholder="Keterangan atau alasan berhalangan hadir..."
                  value={leaveAlasan}
                  onChange={e => setLeaveAlasan(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <IconButton
                  type="button"
                  onClick={() => setSelectedTeacherForLeave(null)}
                  icon={<X className="w-4 h-4" />}
                  label="Batal"
                  tooltip={true}
                  variant="gray"
                />
                <IconButton
                  type="submit"
                  icon={<Check className="w-4 h-4" />}
                  label="Simpan Keterangan Izin"
                  tooltip={true}
                  variant="emerald"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL DETAIL CEPAT USER / DEWAN GURU (POIN 16 & 17)       */}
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
          }
        }}
      />

      {/* ========================================================= */}
      {/* MODAL EDIT GURU UNTUK ROLE ADMIN                          */}
      {/* ========================================================= */}
      {editingGuru && (
        <GuruEditModal
          guru={editingGuru}
          mapels={[]}
          beban={null}
          isOpen={Boolean(editingGuru)}
          onClose={() => setEditingGuru(null)}
          onSaveGuru={async (updatedGuru) => {
            await saveMasterGuruItem(updatedGuru);
            const fresh = await fetchMasterGuru();
            setTeachers(fresh);
            setEditingGuru(null);
          }}
          onDeleteGuru={async id => {
            await deleteMasterGuruItem(id);
            const fresh = await fetchMasterGuru();
            setTeachers(fresh);
            setEditingGuru(null);
          }}
        />
      )}
    </div>
  );
}
