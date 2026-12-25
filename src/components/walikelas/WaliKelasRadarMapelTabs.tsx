import {
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  Eye,
  MessageSquare
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatRataRata } from '../../data/initialRaportData';
import type {
  WaliKelasClassOverview,
  WaliKelasStudentSummary,
  WaliKelasMapelProgress
} from '../../types/walikelas';

export interface WaliKelasRadarTabProps {
  selectedKelas: string;
  attentionStudents: WaliKelasStudentSummary[];
  onOpenDetail: (student: WaliKelasStudentSummary) => void;
  onOpenWaWali: (student: WaliKelasStudentSummary) => void;
}

export function WaliKelasRadarTab({
  selectedKelas,
  attentionStudents,
  onOpenDetail,
  onOpenWaWali
}: WaliKelasRadarTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            Radar Santri Perlu Perhatian Khusus ({attentionStudents.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Santri dengan indikasi ketidakhadiran tinggi, nilai di bawah KKM, takziran belum tuntas, atau kendala administrasi.
          </p>
        </div>
      </div>

      {attentionStudents.length === 0 ? (
        <div className="ui-empty bg-emerald-50/50 border border-emerald-200/80 rounded-2xl">
          <CheckCircle2 className="w-9 h-9 text-emerald-600" />
          <h4 className="font-extrabold text-emerald-950 text-sm">Alhamdulillah, Seluruh Santri dalam Kondisi Baik!</h4>
          <p className="text-xs text-emerald-700 max-w-md">
            Tidak ada santri di {selectedKelas} yang memerlukan perhatian khusus atau pembinaan darurat saat ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {attentionStudents.map(student => {
            const isKritis = student.perhatian.level === 'kritis';
            return (
              <div
                key={student.santri.id}
                className={`p-3.5 sm:p-4 rounded-2xl border transition-all duration-200 shadow-2xs flex flex-col justify-between ${
                  isKritis
                    ? 'bg-rose-50/40 border-rose-200 ring-1 ring-rose-200/60'
                    : 'bg-white border-amber-200/80'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="min-w-0">
                      <strong className="text-sm font-black text-slate-900 block leading-tight truncate">
                        {formatSantriName(student.santri.nama_lengkap)}
                      </strong>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        NIS: {student.santri.nis || '-'} • Asrama {student.santri.asrama || 'Pondok'}
                      </span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide shrink-0 ${
                      isKritis ? 'bg-rose-600 text-white shadow-2xs' : 'bg-amber-400 text-emerald-950'
                    }`}>
                      {student.perhatian.badge_label}
                    </span>
                  </div>

                  <div className="space-y-1 mb-3">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Faktor Perhatian:</span>
                    <div className="flex flex-wrap gap-1">
                      {student.perhatian.reasons.map((reason, idx) => (
                        <span key={idx} className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
                          • {reason}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-2 bg-slate-50 border border-slate-100 rounded-xl text-center text-xs mb-3 tabular-nums">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold">RERATA</span>
                      <span className="font-extrabold text-slate-900">{student.akademik.rata_rata > 0 ? formatRataRata(student.akademik.rata_rata) : '-'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold">HADIR</span>
                      <span className={`font-extrabold ${student.kehadiran.persentase < 75 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {student.kehadiran.persentase}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-bold">TAKZIR</span>
                      <span className={`font-extrabold ${student.ketertiban.takzir_belum > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {student.ketertiban.takzir_belum > 0 ? `${student.ketertiban.takzir_belum} Pending` : 'Aman'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                  <span className="text-[11px] text-slate-500 truncate">
                    Wali: {student.santri.nama_wali || 'Orang Tua'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <IconButton
                      onClick={() => onOpenDetail(student)}
                      icon={<Eye className="w-4 h-4" />}
                      label="Buka Profil &amp; Rincian Santri 360"
                      variant="gray"
                      size="sm"
                    />
                    <IconButton
                      onClick={() => onOpenWaWali(student)}
                      icon={<MessageSquare className="w-4 h-4" />}
                      label="Kirim Pesan WhatsApp ke Orang Tua"
                      variant="whatsapp"
                      size="sm"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export interface WaliKelasMapelTabProps {
  selectedKelas: string;
  overview: WaliKelasClassOverview | null;
  mapelProgress: WaliKelasMapelProgress[];
  onOpenWaGuru: (mapel: WaliKelasMapelProgress) => void;
}

export function WaliKelasMapelTab({
  selectedKelas,
  overview,
  mapelProgress,
  onOpenWaGuru
}: WaliKelasMapelTabProps) {
  return (
    <div className="space-y-3.5">
      <div className="ui-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h3 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-800 shrink-0" />
            <span>Status Pengisian Nilai Mapel ({selectedKelas})</span>
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
            Pelajaran pesantren (Jam 1 s/d 4) yang diajarkan pada kelas ini beserta guru pengampu dari jadwal.
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-xs tabular-nums">
          <span className="ui-badge-emerald">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" /> Lengkap: {overview?.progres_mapel.mapel_lengkap || 0}
          </span>
          <span className="ui-badge-amber">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Sebagian: {overview?.progres_mapel.mapel_sebagian || 0}
          </span>
          <span className="ui-badge-rose">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-600" /> Belum: {overview?.progres_mapel.mapel_belum || 0}
          </span>
        </div>
      </div>

      <div className="ui-card overflow-hidden">
        {mapelProgress.length === 0 ? (
          <div className="ui-empty">
            <BookOpen className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">Belum ada mata pelajaran terjadwal</p>
            <p className="text-xs text-slate-500">Pastikan jadwal Jam 1 s/d 4 untuk {selectedKelas} sudah tersusun.</p>
          </div>
        ) : (
          <>
            {/* MOBILE CARD LIST (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {mapelProgress.map((m, idx) => (
                <div key={m.mapel_id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400 tabular-nums">{idx + 1}.</span>
                        <strong className="text-sm font-extrabold text-slate-900 truncate">{m.nama_mapel}</strong>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">
                        {m.nama_guru} {m.kode_guru !== '-' ? `(${m.kode_guru})` : ''}
                      </p>
                    </div>
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0 ${
                      m.status === 'lengkap' ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' :
                      m.status === 'sebagian' ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                      'bg-rose-100 text-rose-900 border border-rose-300'
                    }`}>
                      {m.status === 'lengkap' ? 'Lengkap' : m.status === 'sebagian' ? 'Sebagian' : 'Belum'}
                    </span>
                  </div>

                  <div className="space-y-1 tabular-nums">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                      <span>{m.santri_dinilai} / {m.total_santri} santri dinilai</span>
                      <span>{m.persentase}%</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          m.status === 'lengkap' ? 'bg-emerald-600' :
                          m.status === 'sebagian' ? 'bg-amber-500' : 'bg-slate-300'
                        }`}
                        style={{ width: `${m.persentase}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-slate-500 tabular-nums">
                      Rerata:{' '}
                      <strong className="text-emerald-950 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                        {m.rata_rata_mapel > 0 ? formatRataRata(m.rata_rata_mapel) : '-'}
                      </strong>
                    </span>
                    <IconButton
                      onClick={() => onOpenWaGuru(m)}
                      icon={<MessageSquare className="w-4 h-4" />}
                      label={`Kirim Pengingat WhatsApp ke ${m.nama_guru}`}
                      variant="whatsapp"
                      size="sm"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* DESKTOP TABLE (>= md) */}
            <div className="hidden md:block ui-table-wrap !border-0 !rounded-none !shadow-none">
              <table className="ui-table min-w-[700px]">
                <thead>
                  <tr>
                    <th className="w-12 text-center">No</th>
                    <th>Mata Pelajaran Pesantren (Jam 1-4)</th>
                    <th>Guru Pengampu (Jadwal)</th>
                    <th className="text-center w-28">Santri Dinilai</th>
                    <th className="text-center w-36">Kelengkapan</th>
                    <th className="text-center w-24">Rerata Nilai</th>
                    <th className="text-center w-28">Status</th>
                    <th className="text-center w-16">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {mapelProgress.map((m, idx) => (
                    <tr key={m.mapel_id} className="hover:bg-emerald-50/20 transition-colors">
                      <td className="text-center text-slate-400 font-bold tabular-nums">{idx + 1}</td>
                      <td className="font-extrabold text-slate-900 text-xs sm:text-sm">
                        {m.nama_mapel}
                      </td>
                      <td className="font-medium text-slate-700">
                        {m.nama_guru} {m.kode_guru !== '-' ? `(${m.kode_guru})` : ''}
                      </td>
                      <td className="text-center font-bold text-slate-800 tabular-nums">
                        {m.santri_dinilai} / {m.total_santri}
                      </td>
                      <td className="tabular-nums">
                        <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              m.status === 'lengkap' ? 'bg-emerald-600' :
                              m.status === 'sebagian' ? 'bg-amber-500' : 'bg-slate-300'
                            }`}
                            style={{ width: `${m.persentase}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500 font-bold text-center block mt-1">
                          {m.persentase}%
                        </span>
                      </td>
                      <td className="text-center tabular-nums">
                        <span className="font-extrabold text-xs text-emerald-950 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                          {m.rata_rata_mapel > 0 ? formatRataRata(m.rata_rata_mapel) : '-'}
                        </span>
                      </td>
                      <td className="text-center">
                        <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                          m.status === 'lengkap' ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' :
                          m.status === 'sebagian' ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                          'bg-rose-100 text-rose-900 border border-rose-300'
                        }`}>
                          {m.status === 'lengkap' ? 'Lengkap' : m.status === 'sebagian' ? 'Sebagian' : 'Belum Diisi'}
                        </span>
                      </td>
                      <td className="text-center">
                        <IconButton
                          onClick={() => onOpenWaGuru(m)}
                          icon={<MessageSquare className="w-4 h-4" />}
                          label={`Kirim Pengingat WhatsApp ke ${m.nama_guru}`}
                          variant="whatsapp"
                          size="sm"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
