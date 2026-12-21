import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText,
  FileSpreadsheet,
  Send,
  Clock,
  CheckCircle2,
  Trash2,
  Printer,
  X,
  Check,
  RefreshCw,
  Phone,
  BookOpen,
  Building2
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import NilaiDashboard from '../nilai/NilaiDashboard';
import { getTeacherProfileFromUser } from '../../services/nilaiService';
import {
  fetchJadwalSlots,
  fetchTeacherLeaveRequests,
  submitTeacherLeaveRequest,
  updateTeacherLeaveStatus,
  deleteTeacherLeaveRequest,
  saveTeacherAttendanceItem
} from '../../services/jadwalPelajaranService';
import { formatWhatsAppUrl } from '../../utils/phoneFormat';
import type { MasterGuru, JadwalSlot, IzinGuruRecord, DayOfWeek } from '../../types/jadwal';

interface Props {
  userProfile?: any;
}

export default function GuruMapelDashboard({ userProfile }: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentTab = searchParams.get('tab') === 'nilai' ? 'nilai' : 'izin';

  const setActiveTab = (tab: 'izin' | 'nilai') => {
    setSearchParams({ tab });
  };

  // State Profil Guru & Jadwal
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [allTeachers, setAllTeachers] = useState<MasterGuru[]>([]);
  const [selectedTeacher, setSelectedTeacher] = useState<MasterGuru | null>(null);
  const [allSlots, setAllSlots] = useState<JadwalSlot[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<IzinGuruRecord[]>([]);

  // Form Pengajuan Izin
  const [tanggalMulai, setTanggalMulai] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [tanggalSelesai, setTanggalSelesai] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [kategoriIzin, setKategoriIzin] = useState<'Sakit' | 'Keperluan Keluarga' | 'Tugas Pesantren' | 'Lainnya'>('Sakit');
  const [alasanIzin, setAlasanIzin] = useState('');
  const [tugasSantri, setTugasSantri] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Modal Surat Izin Resmi untuk Cetak / Pratinjau
  const [previewSurat, setPreviewSurat] = useState<IzinGuruRecord | null>(null);

  // 1. Inisialisasi Data Guru & Izin
  useEffect(() => {
    async function initData() {
      setLoading(true);
      try {
        const [profileInfo, slots, leaves] = await Promise.all([
          getTeacherProfileFromUser(userProfile),
          fetchJadwalSlots(),
          fetchTeacherLeaveRequests()
        ]);

        setIsAdmin(profileInfo.isAdmin);
        setAllTeachers(profileInfo.allTeachers);
        setAllSlots(slots);
        setLeaveRequests(leaves);

        if (profileInfo.teacher) {
          setSelectedTeacher(profileInfo.teacher);
        } else if (profileInfo.allTeachers.length > 0) {
          setSelectedTeacher(profileInfo.allTeachers[0]);
        }
      } catch (err) {
        console.error('Gagal memuat modul guru mapel:', err);
      } finally {
        setLoading(false);
      }
    }
    initData();
  }, [userProfile]);

  // Menentukan nama hari KBM dari tanggal mulai
  const dayNameMulai = useMemo<DayOfWeek>(() => {
    const days: DayOfWeek[] = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Sabtu', 'Sabtu'];
    const d = new Date(tanggalMulai + 'T00:00:00');
    const dayIdx = d.getDay();
    if (dayIdx === 5) return 'Sabtu'; // Jumat libur
    return (days[dayIdx] || 'Sabtu') as DayOfWeek;
  }, [tanggalMulai]);

  // Deteksi jadwal KBM guru yang terdampak pada hari & tanggal tersebut
  const affectedSlots = useMemo(() => {
    if (!selectedTeacher) return [];
    return allSlots
      .filter(s => s.kode_guru?.toUpperCase() === selectedTeacher.kode?.toUpperCase() && s.hari === dayNameMulai)
      .sort((a, b) => a.jam_ke - b.jam_ke);
  }, [allSlots, selectedTeacher, dayNameMulai]);

  // Handle Kirim Pengajuan Izin kepada Kepala Madrasah
  const handleSubmitIzin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTeacher) {
      alert('Pilih identitas dewan guru terlebih dahulu.');
      return;
    }
    if (!alasanIzin.trim()) {
      alert('Mohon isi alasan / keterangan izin berhalangan hadir.');
      return;
    }

    setSubmitting(true);
    try {
      const newRecord: IzinGuruRecord = {
        id: `izin_${selectedTeacher.kode.toLowerCase()}_${Date.now()}`,
        kode_guru: selectedTeacher.kode,
        nama_guru: selectedTeacher.nama_guru,
        tanggal_mulai: tanggalMulai,
        tanggal_selesai: tanggalSelesai || tanggalMulai,
        kategori_izin: kategoriIzin,
        keterangan: alasanIzin.trim(),
        tugas_santri: tugasSantri.trim() || undefined,
        ditujukan_kepada: 'Kepala Madrasah Pondok Pesantren Daruttauhid Potroyudan',
        status: isAdmin ? 'Disetujui' : 'Menunggu',
        created_at: new Date().toISOString()
      };

      await submitTeacherLeaveRequest(newRecord);

      // Jika disetujui langsung (oleh admin), catat otomatis ke presensi guru
      if (isAdmin) {
        const attendanceTarget = kategoriIzin === 'Sakit' ? 'Sakit' : 'Izin';
        for (const slot of affectedSlots) {
          const recId = `${tanggalMulai}_${slot.jam_ke}_${slot.kelas}_${slot.kode_guru}`;
          await saveTeacherAttendanceItem({
            id: recId,
            tanggal: tanggalMulai,
            hari: slot.hari,
            jam_ke: slot.jam_ke,
            kelas: slot.kelas,
            kode_guru: slot.kode_guru,
            nama_guru: slot.nama_guru,
            nama_mapel: slot.nama_mapel,
            status_kehadiran: attendanceTarget,
            keterangan: alasanIzin.trim(),
            waktu_presensi: new Date().toISOString(),
            recorded_by: userProfile?.nama_lengkap || 'Kepala Madrasah'
          });
        }
      }

      const freshLeaves = await fetchTeacherLeaveRequests();
      setLeaveRequests(freshLeaves);
      setAlasanIzin('');
      setTugasSantri('');
      setSuccessMsg(
        isAdmin
          ? 'Surat izin guru berhasil disimpan dan disetujui langsung!'
          : 'Permohonan izin berhasil diajukan kepada Kepala Madrasah dan sedang menunggu persetujuan.'
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      console.error('Gagal mengajukan izin:', err);
      alert('Terjadi kesalahan saat mengajukan izin.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Persetujuan Kepala Madrasah (Setujui / Tolak)
  const handleUpdateStatus = async (
    record: IzinGuruRecord,
    newStatus: 'Disetujui' | 'Ditolak'
  ) => {
    try {
      await updateTeacherLeaveStatus(record.id, newStatus);

      // Jika disetujui, update juga status presensi guru pada hari tersebut
      if (newStatus === 'Disetujui') {
        const days: DayOfWeek[] = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Sabtu', 'Sabtu'];
        const d = new Date(record.tanggal_mulai + 'T00:00:00');
        const dayIdx = d.getDay();
        const dName = (days[dayIdx] || 'Sabtu') as DayOfWeek;

        const slots = allSlots.filter(
          s => s.kode_guru?.toUpperCase() === record.kode_guru?.toUpperCase() && s.hari === dName
        );
        const statusTarget = record.kategori_izin === 'Sakit' ? 'Sakit' : 'Izin';

        for (const slot of slots) {
          const recId = `${record.tanggal_mulai}_${slot.jam_ke}_${slot.kelas}_${slot.kode_guru}`;
          await saveTeacherAttendanceItem({
            id: recId,
            tanggal: record.tanggal_mulai,
            hari: slot.hari,
            jam_ke: slot.jam_ke,
            kelas: slot.kelas,
            kode_guru: slot.kode_guru,
            nama_guru: slot.nama_guru,
            nama_mapel: slot.nama_mapel,
            status_kehadiran: statusTarget,
            keterangan: record.keterangan,
            waktu_presensi: new Date().toISOString(),
            recorded_by: userProfile?.nama_lengkap || 'Kepala Madrasah'
          });
        }
      }

      const freshLeaves = await fetchTeacherLeaveRequests();
      setLeaveRequests(freshLeaves);
    } catch (err) {
      console.error('Gagal memperbarui status izin:', err);
    }
  };

  // Handler Hapus Izin
  const handleDeleteIzin = async (id: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus permohonan izin ini?')) {
      await deleteTeacherLeaveRequest(id);
      const freshLeaves = await fetchTeacherLeaveRequests();
      setLeaveRequests(freshLeaves);
    }
  };

  // Filter daftar izin
  const filteredLeaves = useMemo(() => {
    return leaveRequests.filter(r => {
      // Jika bukan admin, hanya tampilkan izin milik guru yang bersangkutan
      if (!isAdmin && selectedTeacher && r.kode_guru?.toUpperCase() !== selectedTeacher.kode?.toUpperCase()) {
        return false;
      }
      if (filterStatus !== 'all' && r.status !== filterStatus) {
        return false;
      }
      return true;
    });
  }, [leaveRequests, isAdmin, selectedTeacher, filterStatus]);

  // Hitung jumlah pending persetujuan
  const pendingLeavesCount = useMemo(() => {
    return leaveRequests.filter(r => r.status === 'Menunggu').length;
  }, [leaveRequests]);

  if (loading) {
    return (
      <div className="min-h-[40vh] flex flex-col items-center justify-center p-8 gap-3">
        <RefreshCw className="w-8 h-8 text-emerald-700 animate-spin" />
        <span className="text-xs font-bold text-slate-600">Memuat data modul guru mapel...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ========================================================= */}
      {/* HEADER UTAMA MODUL GURU MAPEL                             */}
      {/* ========================================================= */}
      <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-xs border border-slate-200/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                Portal Dewan Guru Mata Pelajaran
              </span>
              {isAdmin && (
                <span className="text-[10px] font-black text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full">
                  Mode Kepala Madrasah / Admin
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-display">
              Modul Guru Mapel (Mata Pelajaran)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
              Pusat kendali guru mata pelajaran: pengajuan izin resmi kepada Kepala Madrasah saat berhalangan hadir dan pengelolaan input nilai raport santri.
            </p>
          </div>

          {/* Profil Guru Terpilih / Pilihan Guru untuk Admin */}
          <div className="flex items-center gap-3 bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80 self-start lg:self-center">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-800 to-teal-700 text-amber-300 flex items-center justify-center font-black text-sm shrink-0 shadow-xs">
              {selectedTeacher?.kode || 'GM'}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold text-slate-500 uppercase block">Guru Pengampu:</span>
              {isAdmin ? (
                <select
                  value={selectedTeacher?.kode || ''}
                  onChange={e => {
                    const found = allTeachers.find(t => t.kode === e.target.value);
                    if (found) setSelectedTeacher(found);
                  }}
                  className="bg-transparent font-black text-xs text-slate-900 outline-none cursor-pointer max-w-[200px] truncate"
                >
                  {allTeachers.map(t => (
                    <option key={t.kode} value={t.kode}>
                      [{t.kode}] {t.nama_guru}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs font-black text-slate-900 truncate">
                  {selectedTeacher?.nama_guru || 'Dewan Guru'} ({selectedTeacher?.kode || '-'})
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* NAVIGASI TAB KHUSUS MODUL GURU MAPEL                      */}
        {/* ========================================================= */}
        <div className="flex items-center gap-2.5 mt-6 pt-5 border-t border-slate-100 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab('izin')}
            className={`py-3 px-5 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center gap-2.5 whitespace-nowrap cursor-pointer ${
              currentTab === 'izin'
                ? 'bg-emerald-800 text-white shadow-md shadow-emerald-900/20 ring-2 ring-emerald-800/30'
                : 'text-slate-600 hover:text-emerald-900 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4.5 h-4.5 text-amber-300" />
            <span>Pengajuan Izin Mengajar</span>
            {pendingLeavesCount > 0 && isAdmin && (
              <span className="bg-amber-400 text-emerald-950 text-xs font-black px-2 py-0.5 rounded-full">
                {pendingLeavesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('nilai')}
            className={`py-3 px-5 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center gap-2.5 whitespace-nowrap cursor-pointer ${
              currentTab === 'nilai'
                ? 'bg-emerald-800 text-white shadow-md shadow-emerald-900/20 ring-2 ring-emerald-800/30'
                : 'text-slate-600 hover:text-emerald-900 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-4.5 h-4.5" />
            <span>Input Nilai</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* KONTEN TAB 1: PENGAJUAN IZIN KEPADA KEPALA MADRASAH       */}
      {/* ========================================================= */}
      {currentTab === 'izin' && (
        <div className="space-y-8">
          {successMsg && (
            <div className="p-4 sm:p-5 bg-emerald-50 border-2 border-emerald-300 rounded-3xl flex items-center gap-3.5 text-emerald-900 text-sm font-bold animate-in fade-in duration-200 shadow-sm">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* FORMULIR RESMI PENGAJUAN IZIN (LEBAR, PROMINENT, ELEGAN & FONT JELAS) */}
          <div className="bg-white p-6 sm:p-8 md:p-10 rounded-3xl border border-emerald-200/90 shadow-md space-y-7 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-emerald-500/10 via-amber-500/5 to-transparent rounded-full blur-3xl pointer-events-none" />

            {/* Header Form */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-emerald-800 to-teal-700 text-white flex items-center justify-center font-black shrink-0 shadow-md shadow-emerald-900/15">
                  <Send className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Form Pengajuan Izin Mengajar
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
                    Surat permohonan resmi berhalangan hadir mengajar kepada Kepala Madrasah
                  </p>
                </div>
              </div>

              {/* Ditujukan Kepada Banner */}
              <div className="p-3 sm:p-4 px-4 sm:px-5 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-200/90 rounded-2xl flex items-center gap-3 shadow-2xs self-start sm:self-auto">
                <div className="w-9 h-9 rounded-xl bg-emerald-800 text-amber-300 flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] sm:text-[11px] font-black text-emerald-800 uppercase tracking-widest block">
                    Ditujukan Kepada:
                  </span>
                  <p className="text-xs sm:text-sm font-black text-emerald-950">
                    Kepala Madrasah Pondok Pesantren Daruttauhid Potroyudan
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmitIzin} className="space-y-6">
              {/* Row 1: Tanggal & Kategori (Grid 3 Kolom Responsif & Huruf Jelas) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="block font-black text-slate-800 uppercase text-xs sm:text-sm tracking-wide mb-2">
                    Mulai Tanggal *
                  </label>
                  <IndoDateInput
                    required
                    value={tanggalMulai}
                    onChange={e => {
                      setTanggalMulai(e.target.value);
                      if (e.target.value > tanggalSelesai) {
                        setTanggalSelesai(e.target.value);
                      }
                    }}
                    className="w-full p-3.5 sm:p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/80 text-sm sm:text-base font-bold text-slate-900 outline-none focus:bg-white focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/10 shadow-2xs transition-all"
                  />
                </div>

                <div>
                  <label className="block font-black text-slate-800 uppercase text-xs sm:text-sm tracking-wide mb-2">
                    Sampai Tanggal *
                  </label>
                  <IndoDateInput
                    required
                    value={tanggalSelesai}
                    onChange={e => setTanggalSelesai(e.target.value)}
                    className="w-full p-3.5 sm:p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/80 text-sm sm:text-base font-bold text-slate-900 outline-none focus:bg-white focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/10 shadow-2xs transition-all"
                  />
                </div>

                <div>
                  <label className="block font-black text-slate-800 uppercase text-xs sm:text-sm tracking-wide mb-2">
                    Kategori Izin *
                  </label>
                  <select
                    value={kategoriIzin}
                    onChange={e => setKategoriIzin(e.target.value as any)}
                    className="w-full p-3.5 sm:p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/80 text-sm sm:text-base font-bold text-slate-900 outline-none focus:bg-white focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/10 shadow-2xs transition-all cursor-pointer"
                  >
                    <option value="Sakit">Sakit</option>
                    <option value="Keperluan Keluarga">Keperluan Keluarga</option>
                    <option value="Tugas Pesantren">Tugas Luar / Pesantren</option>
                    <option value="Lainnya">Izin Lainnya</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Deteksi Otomatis Jadwal KBM Guru yang Terdampak (Lebar & Elegan) */}
              <div className="p-5 sm:p-6 bg-gradient-to-r from-emerald-50/90 via-emerald-50/50 to-teal-50/60 rounded-3xl border-2 border-emerald-200/90 space-y-3.5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-emerald-800 shrink-0" />
                    <span className="text-sm sm:text-base font-black uppercase text-emerald-950 tracking-wide">
                      Jadwal Mengajar yang Terdampak pada Hari {dayNameMulai}:
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm font-black text-emerald-900 bg-emerald-200/90 border border-emerald-300 px-3.5 py-1 rounded-full shadow-2xs">
                    {affectedSlots.length} Jam Pelajaran Terjadwal
                  </span>
                </div>

                {affectedSlots.length === 0 ? (
                  <p className="text-xs sm:text-sm text-slate-600 italic py-1.5 font-medium">
                    Alhamdulillah, tidak ada jadwal jam mengajar wajib yang terdampak pada hari {dayNameMulai}.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1">
                    {affectedSlots.map(s => (
                      <div key={s.id} className="flex items-center justify-between text-xs bg-white p-3.5 sm:p-4 rounded-2xl border border-emerald-200 shadow-2xs hover:border-emerald-400 transition-all">
                        <div className="min-w-0 pr-2">
                          <span className="text-[11px] font-black text-emerald-800 uppercase tracking-wider block mb-0.5">
                            Jam Ke-{s.jam_ke} • ({s.waktu})
                          </span>
                          <span className="text-sm sm:text-base font-black text-slate-900 leading-snug block truncate">
                            {s.nama_mapel}
                          </span>
                        </div>
                        <span className="text-xs sm:text-sm font-black text-emerald-900 bg-emerald-100/90 border border-emerald-200 px-3 py-1.5 rounded-xl shrink-0">
                          Kelas {s.kelas}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Row 3: Alasan & Catatan Tugas Mandiri Santri (2 Kolom Lebar & Lapang) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                <div>
                  <label className="block font-black text-slate-800 uppercase text-xs sm:text-sm tracking-wide mb-2">
                    Alasan / Keterangan Izin Berhalangan Hadir *
                  </label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Uraikan alasan permohonan izin dengan santun dan jelas (misal: rawat inap di rumah sakit, keperluan keluarga mendesak, dll)..."
                    value={alasanIzin}
                    onChange={e => setAlasanIzin(e.target.value)}
                    className="w-full p-4 sm:p-4.5 rounded-2xl border-2 border-slate-200 bg-slate-50/80 text-sm sm:text-base font-medium text-slate-900 outline-none focus:bg-white focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/10 shadow-2xs transition-all leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block font-black text-slate-800 uppercase text-xs sm:text-sm tracking-wide mb-2">
                    Instruksi Tugas / Catatan Belajar Santri (Opsional)
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Materi pembelajaran, instruksi tugas, atau latihan mandiri yang ditinggalkan untuk santri agar KBM kelas tetap berjalan lancar..."
                    value={tugasSantri}
                    onChange={e => setTugasSantri(e.target.value)}
                    className="w-full p-4 sm:p-4.5 rounded-2xl border-2 border-slate-200 bg-slate-50/80 text-sm sm:text-base font-medium text-slate-900 outline-none focus:bg-white focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/10 shadow-2xs transition-all leading-relaxed"
                  />
                </div>
              </div>

              {/* Row 4: Tombol Aksi Pure Icon-Only Sesuai Standar Santriva */}
              <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                  * Permohonan izin resmi akan otomatis tersimpan dalam sistem dan dapat diteruskan langsung via WhatsApp ke Kepala Madrasah.
                </p>
                <div className="flex items-center gap-2.5 self-end sm:self-auto">
                  <IconButton
                    type="button"
                    onClick={() => {
                      setAlasanIzin('');
                      setTugasSantri('');
                    }}
                    icon={<RefreshCw className="w-5 h-5" />}
                    label="Reset Formulir Izin"
                    tooltip={true}
                    variant="gray"
                    size="lg"
                  />
                  <IconButton
                    type="submit"
                    disabled={submitting}
                    icon={<Send className="w-5 h-5" />}
                    label="Kirim Permohonan Izin ke Kepala Madrasah"
                    tooltip={true}
                    variant="emerald"
                    size="lg"
                  />
                </div>
              </div>
            </form>
          </div>

          {/* DAFTAR & STATUS PERMOHONAN IZIN GURU (LEBAR & LEGA) */}
          <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black shrink-0">
                  <Clock className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900">
                    Riwayat Permohonan Izin {isAdmin ? 'Seluruh Dewan Guru' : 'Saya'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Status persetujuan resmi dari Kepala Madrasah
                  </p>
                </div>
              </div>

              {/* Filter Status Izin */}
              <div className="flex items-center gap-2">
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                  className="p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  <option value="all">Semua Status</option>
                  <option value="Menunggu">Menunggu</option>
                  <option value="Disetujui">Disetujui</option>
                  <option value="Ditolak">Ditolak</option>
                </select>
              </div>
            </div>

            {filteredLeaves.length === 0 ? (
              <div className="p-8 bg-slate-50 rounded-2xl border border-slate-200 text-center text-xs text-slate-500 italic space-y-1">
                <FileText className="w-8 h-8 text-slate-300 mx-auto mb-1" />
                <p className="font-bold text-slate-700">Belum ada permohonan izin yang tercatat</p>
                <p className="text-[11px]">Silakan isi formulir di atas untuk mengajukan izin berhalangan mengajar.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredLeaves.map(item => {
                  const isPending = item.status === 'Menunggu';
                  const isApproved = item.status === 'Disetujui';
                  const isRejected = item.status === 'Ditolak';

                  // Format pesan WhatsApp izin ke Kepala Madrasah (Item 7: Ustadz/Kyai)
                  const waText = `Assalamu'alaikum Wr. Wb.\n\nYth. Ustadz/Kyai Kepala Madrasah Pondok Pesantren Daruttauhid Potroyudan.\n\nSaya *${item.nama_guru}* (${item.kode_guru}) bermaksud mengajukan permohonan izin berhalangan mengajar pada:\n🗓 *Tanggal*: ${item.tanggal_mulai}${item.tanggal_selesai && item.tanggal_selesai !== item.tanggal_mulai ? ` s/d ${item.tanggal_selesai}` : ''}\n📌 *Kategori*: ${item.kategori_izin}\n📝 *Keterangan*: ${item.keterangan}${item.tugas_santri ? `\n📚 *Tugas Siswa*: ${item.tugas_santri}` : ''}\n\nMohon izin, doa, dan restu Ustadz/Kyai. Terima kasih.\n\nWassalamu'alaikum Wr. Wb.`;

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-2xl border transition-all space-y-2.5 ${
                        isApproved
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : isRejected
                          ? 'bg-rose-50/40 border-rose-200'
                          : 'bg-amber-50/40 border-amber-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-xs text-slate-900 truncate">
                              {item.nama_guru} ({item.kode_guru})
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">
                              • {item.tanggal_mulai} {item.tanggal_selesai && item.tanggal_selesai !== item.tanggal_mulai ? `s/d ${item.tanggal_selesai}` : ''}
                            </span>
                          </div>
                          <span className="text-[10px] font-extrabold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md inline-block">
                            {item.kategori_izin}
                          </span>
                        </div>

                        {/* Status Badge */}
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border ${
                            isApproved
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : isRejected
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse'
                          }`}>
                            {item.status}
                          </span>
                        </div>
                      </div>

                      {/* Keterangan & Tugas Santri */}
                      <div className="text-xs text-slate-700 bg-white/80 p-2.5 rounded-xl border border-slate-200/80 space-y-1">
                        <p><strong className="text-slate-900">Alasan:</strong> {item.keterangan}</p>
                        {item.tugas_santri && (
                          <p className="text-emerald-900 bg-emerald-50/60 p-1.5 rounded-lg border border-emerald-100">
                            <strong>Tugas Santri:</strong> {item.tugas_santri}
                          </p>
                        )}
                        {item.catatan_kepala_madrasah && (
                          <p className="text-amber-900 bg-amber-50/60 p-1.5 rounded-lg border border-amber-100">
                            <strong>Catatan Kepala Madrasah:</strong> {item.catatan_kepala_madrasah}
                          </p>
                        )}
                      </div>

                      {/* Baris Tombol Aksi Pure Icon-Only */}
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        {/* Tombol WhatsApp Notifikasi & Pratinjau Surat */}
                        <div className="flex items-center gap-1.5">
                          <a
                            href={formatWhatsAppUrl('', waText)}
                            target="_blank"
                            rel="noreferrer"
                            title="Kirim Format Surat Izin via WhatsApp ke Kepala Madrasah"
                            aria-label="Kirim Surat Izin via WhatsApp"
                            className="p-1.5 rounded-lg bg-[#25D366] text-white hover:bg-[#20ba59] transition-all flex items-center justify-center shadow-2xs"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>

                          <IconButton
                            type="button"
                            onClick={() => setPreviewSurat(item)}
                            icon={<Printer className="w-3.5 h-3.5" />}
                            label="Pratinjau / Cetak Surat Izin Resmi"
                            tooltip={true}
                            variant="sky"
                            size="sm"
                          />
                        </div>

                        {/* Tombol Validasi Kepala Madrasah / Admin */}
                        <div className="flex items-center gap-1.5">
                          {isAdmin && isPending && (
                            <>
                              <IconButton
                                type="button"
                                onClick={() => handleUpdateStatus(item, 'Disetujui')}
                                icon={<Check className="w-3.5 h-3.5" />}
                                label="Setujui Izin Mengajar (Kepala Madrasah)"
                                tooltip={true}
                                variant="emerald"
                                size="sm"
                              />
                              <IconButton
                                type="button"
                                onClick={() => handleUpdateStatus(item, 'Ditolak')}
                                icon={<X className="w-3.5 h-3.5" />}
                                label="Tolak Permohonan Izin"
                                tooltip={true}
                                variant="rose"
                                size="sm"
                              />
                            </>
                          )}

                          {(isAdmin || isPending) && (
                            <IconButton
                              type="button"
                              onClick={() => handleDeleteIzin(item.id)}
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                              label="Hapus / Batalkan Permohonan Izin"
                              tooltip={true}
                              variant="gray"
                              size="sm"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* KONTEN TAB 2: MODUL INPUT NILAI SISWA                     */}
      {/* ========================================================= */}
      {currentTab === 'nilai' && (
        <div className="bg-white rounded-3xl p-1 sm:p-2 border border-slate-200/80 shadow-xs">
          <NilaiDashboard userProfile={userProfile} />
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL PRATINJAU SURAT IZIN RESMI UNTUK KEPALA MADRASAH   */}
      {/* ========================================================= */}
      {previewSurat && (
        <div className="ui-overlay">
          <div className="ui-modal w-full max-w-lg flex flex-col">
            {/* Kop Surat */}
            <div className="text-center pb-3 border-b-2 border-slate-800 space-y-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-800">
                Pondok Pesantren Daruttauhid Potroyudan
              </span>
              <h2 className="text-base font-black text-slate-900 tracking-tight">
                SURAT PERMOHONAN IZIN BERHALANGAN MENGAJAR
              </h2>
              <p className="text-[10px] text-slate-500">
                Madrasah Diniyah &amp; KBM Terpadu Santriva
              </p>
            </div>

            {/* Isi Surat */}
            <div className="space-y-3 text-xs text-slate-800 leading-relaxed">
              <div className="flex justify-between items-center text-[11px] text-slate-500">
                <span>Perihal: Permohonan Izin Mengajar</span>
                <span>Tanggal: {previewSurat.tanggal_mulai}</span>
              </div>

              <p>
                Kepada Yth.<br />
                <strong>Kepala Madrasah Pondok Pesantren Daruttauhid</strong><br />
                Di Tempat
              </p>

              <p>
                <em>Assalamu'alaikum Warahmatullahi Wabarakatuh,</em>
              </p>

              <p>
                Dengan hormat, saya yang bertanda tangan di bawah ini dewan guru pengampu:
              </p>

              <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
                <p><strong>Nama Dewan Guru:</strong> {previewSurat.nama_guru}</p>
                <p><strong>Kode Guru:</strong> {previewSurat.kode_guru}</p>
                <p><strong>Kategori Izin:</strong> {previewSurat.kategori_izin}</p>
                <p><strong>Periode Izin:</strong> {previewSurat.tanggal_mulai} s/d {previewSurat.tanggal_selesai}</p>
                <p><strong>Alasan / Keterangan:</strong> {previewSurat.keterangan}</p>
              </div>

              {previewSurat.tugas_santri && (
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs">
                  <strong>Tugas / Catatan untuk Santri:</strong>
                  <p className="mt-0.5">{previewSurat.tugas_santri}</p>
                </div>
              )}

              <p>
                Memohon izin kepada Kepala Madrasah untuk tidak dapat hadir mengajar pada tanggal tersebut di atas. Demikian surat permohonan ini saya sampaikan, atas perhatian dan restu Bapak/Ibu Kepala Madrasah saya haturkan terima kasih.
              </p>

              <p>
                <em>Wassalamu'alaikum Warahmatullahi Wabarakatuh.</em>
              </p>

              {/* Tanda Tangan */}
              <div className="grid grid-cols-2 gap-4 pt-6 text-center text-xs">
                <div>
                  <p className="text-[10px] text-slate-500">Mengetahui &amp; Menyetujui,</p>
                  <p className="font-bold text-slate-800">Kepala Madrasah</p>
                  <div className="h-16 flex items-center justify-center">
                    {previewSurat.status === 'Disetujui' ? (
                      <span className="text-[10px] font-black text-emerald-700 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded">
                        [ DISETUJUI ]
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">(Menunggu)</span>
                    )}
                  </div>
                  <p className="font-bold text-slate-800 border-t border-slate-300 pt-1">
                    Ustadz Kepala Madrasah
                  </p>
                </div>

                <div>
                  <p className="text-[10px] text-slate-500">Hormat Saya,</p>
                  <p className="font-bold text-slate-800">Guru Pemohon</p>
                  <div className="h-16 flex items-center justify-center">
                    <span className="text-[11px] font-bold text-slate-700 italic">
                      {previewSurat.nama_guru}
                    </span>
                  </div>
                  <p className="font-bold text-slate-800 border-t border-slate-300 pt-1">
                    {previewSurat.nama_guru}
                  </p>
                </div>
              </div>
            </div>

            {/* Tombol Aksi Modal (Pure Icon-Only) */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2 print:hidden">
              <IconButton
                type="button"
                onClick={() => window.print()}
                icon={<Printer className="w-4 h-4" />}
                label="Cetak Surat Izin"
                tooltip={true}
                variant="emerald"
              />
              <IconButton
                type="button"
                onClick={() => setPreviewSurat(null)}
                icon={<X className="w-4 h-4" />}
                label="Tutup Pratinjau Surat"
                tooltip={true}
                variant="gray"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}