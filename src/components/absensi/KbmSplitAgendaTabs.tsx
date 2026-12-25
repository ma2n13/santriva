import { Layers, Plus, Search, Edit, Trash2, CalendarX } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatDateShortID } from '../../utils/dateFormat';
import {
  getIndonesianDayName,
  type KbmStudentSplit,
  type KbmDayAgenda,
} from '../../services/kbmAbsensiService';

export interface KbmSplitTabProps {
  studentSplits: Record<string, KbmStudentSplit>;
  searchSplit: string;
  setSearchSplit: (v: string) => void;
  onAddSplit: () => void;
  onEditSplit: (split: KbmStudentSplit) => void;
  onDeleteSplit: (santriId: string) => void;
}

export function KbmSplitTab({
  studentSplits,
  searchSplit,
  setSearchSplit,
  onAddSplit,
  onEditSplit,
  onDeleteSplit,
}: KbmSplitTabProps) {
  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <div className="bg-gradient-to-r from-amber-50/80 via-amber-50/40 to-white p-5 rounded-2xl border border-amber-200/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-amber-950 flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-600" />
            Atur Santri dengan Kelas Berbeda (Jam 1-4 vs Jam 5-7)
          </h2>
          <p className="text-xs text-amber-800/80 mt-1 max-w-2xl leading-relaxed">
            Diperuntukkan bagi santri yang pada jam 1-4 mengikuti suatu kelas (misal Kelas 10), namun pada jam 5-7 mengikuti kelas lain (misal Takhasus / Kelas 12). Santri tanpa pengaturan ini otomatis masuk ke kelas defaultnya pada seluruh jam 1 s.d 7.
          </p>
        </div>

        <IconButton
          onClick={onAddSplit}
          icon={<Plus className="w-4 h-4" />}
          label="Tambah Santri Lintas Jam"
          title="Atur pembagian jam kelas untuk santri baru"
          variant="emerald"
        />
      </div>

      {/* Search bar */}
      <div className="w-full sm:w-72 relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
        <input
          type="text"
          placeholder="Cari santri..."
          value={searchSplit}
          onChange={e => setSearchSplit(e.target.value)}
          className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
        />
      </div>

      {/* TABEL LIST SISWA SPLIT */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-700 font-bold border-b border-gray-200">
                <th className="py-3.5 px-3 w-12 text-center">No</th>
                <th className="py-3.5 px-4 min-w-[200px]">Nama Santri</th>
                <th className="py-3.5 px-3">Kelas Asal</th>
                <th className="py-3.5 px-4 text-emerald-800 font-extrabold bg-emerald-50/50">
                  Kelas Jam 1 - 4
                </th>
                <th className="py-3.5 px-4 text-amber-800 font-extrabold bg-amber-50/50">
                  Kelas Jam 5 - 7
                </th>
                <th className="py-3.5 px-3 text-center w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {Object.keys(studentSplits).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    Belum ada santri dengan konfigurasi kelas berbeda (Jam 1-4 vs Jam 5-7).
                  </td>
                </tr>
              ) : (
                Object.values(studentSplits)
                  .filter(sp => sp.nama_santri.toLowerCase().includes(searchSplit.toLowerCase()))
                  .map((split, idx) => (
                    <tr key={split.santri_id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="py-3 px-3 text-center text-gray-400 font-semibold">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-gray-900">
                        {formatSantriName(split.nama_santri)}
                      </td>
                      <td className="py-3 px-3 text-gray-600 font-bold">{split.kelas_default}</td>
                      <td className="py-3 px-4 font-black text-emerald-800 bg-emerald-50/30">
                        {split.kelas_jam_1_4}
                      </td>
                      <td className="py-3 px-4 font-black text-amber-800 bg-amber-50/30">
                        {split.kelas_jam_5_7}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <IconButton
                            onClick={() => onEditSplit(split)}
                            icon={<Edit className="w-3.5 h-3.5" />}
                            label="Edit"
                            title="Edit konfigurasi jam kelas santri"
                            variant="amber"
                            size="sm"
                            tooltip={true}
                          />
                          <IconButton
                            onClick={() => onDeleteSplit(split.santri_id)}
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            label="Hapus"
                            title="Hapus konfigurasi jam khusus (kembali ke kelas asal)"
                            variant="rose"
                            size="sm"
                            tooltip={true}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export interface KbmAgendaTabProps {
  rekapMonth: number;
  rekapYear: number;
  agendasMonthMap: Record<string, KbmDayAgenda>;
  onAddAgenda: () => void;
  onEditAgenda: (ag: KbmDayAgenda) => void;
}

export function KbmAgendaTab({
  rekapMonth,
  rekapYear,
  agendasMonthMap,
  onAddAgenda,
  onEditAgenda,
}: KbmAgendaTabProps) {
  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      <div className="bg-gradient-to-r from-emerald-50/80 via-teal-50/30 to-white p-5 rounded-2xl border border-emerald-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-emerald-950 flex items-center gap-2">
            <CalendarX className="w-4 h-4 text-emerald-700" />
            Agenda Hari Libur &amp; Jam Khusus KBM
          </h2>
          <p className="text-xs text-gray-600 mt-1 max-w-2xl leading-relaxed">
            Antisipasi hari libur (nasional/pondok) atau KBM yang masuk sebagian jam saja (misal: jam 1-3 aktif karena ada rapat asatidz jam 4-7, bersih-bersih, dll). Jam yang libur otomatis dikecualikan dari jam wajib santri sehingga tidak merugikan persentase kehadiran.
          </p>
        </div>

        <IconButton
          onClick={onAddAgenda}
          icon={<Plus className="w-4 h-4" />}
          label="Tambah Agenda / Libur"
          title="Atur hari libur atau jam khusus"
          variant="emerald"
        />
      </div>

      {/* LIST AGENDA BULAN INI */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <span className="text-xs font-bold text-gray-700 uppercase">
            Daftar Hari &amp; Status KBM Bulan {rekapMonth} / {rekapYear}
          </span>
          <span className="text-xs text-gray-500 font-semibold">
            Sabtu s.d. Kamis Aktif • Jumat Libur Rutin
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-gray-50/50 text-gray-700 font-bold border-b border-gray-200">
                <th className="py-3 px-4">Tanggal &amp; Hari</th>
                <th className="py-3 px-4">Status KBM</th>
                <th className="py-3 px-4">Jam Pelajaran Aktif</th>
                <th className="py-3 px-4">Keterangan / Agenda</th>
                <th className="py-3 px-3 text-center w-24">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {Object.values(agendasMonthMap)
                .sort((a, b) => a.tgl.localeCompare(b.tgl))
                .map(ag => {
                  const d = new Date(ag.tgl + 'T00:00:00');
                  const dayName = getIndonesianDayName(d);
                  const isFri = d.getDay() === 5;

                  return (
                    <tr key={ag.tgl} className={`hover:bg-gray-50/50 transition-colors ${isFri ? 'bg-rose-50/20' : ''}`}>
                      <td className="py-3 px-4 font-bold text-gray-900">
                        {dayName}, {formatDateShortID(ag.tgl)}
                        {isFri && <span className="ml-2 text-[10px] bg-rose-100 text-rose-800 px-1.5 py-0.2 rounded font-black">Jumat</span>}
                      </td>
                      <td className="py-3 px-4">
                        {ag.status === 'libur' ? (
                          <span className="bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded-md text-[11px]">
                            Libur (0 Jam)
                          </span>
                        ) : ag.status === 'khusus' ? (
                          <span className="bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-md text-[11px]">
                            Jam Khusus ({ag.jam_aktif?.length || 0} Jam)
                          </span>
                        ) : (
                          <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-md text-[11px]">
                            Normal (7 Jam Penuh)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-gray-700">
                        {ag.jam_aktif && ag.jam_aktif.length > 0 ? (
                          <div className="flex gap-1">
                            {ag.jam_aktif.map(j => (
                              <span key={j} className="w-5 h-5 bg-emerald-800 text-white rounded text-[10px] font-black flex items-center justify-center">
                                {j}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-gray-400 italic">Tidak ada jam aktif</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-600 font-medium">
                        {ag.keterangan || '-'}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <IconButton
                          onClick={() => onEditAgenda(ag)}
                          icon={<Edit className="w-3.5 h-3.5" />}
                          label="Edit"
                          title="Edit status jam / agenda hari ini"
                          variant="gray"
                          size="sm"
                          tooltip={true}
                        />
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
