import { useState } from 'react';
import { 
  X, GraduationCap, Clock, ShieldAlert, Banknote, 
  FileText, MessageSquare, Save, CheckCircle2, AlertCircle,
  Phone, User
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { saveCatatanWaliKelas } from '../../services/waliKelasService';
import type { WaliKelasStudentSummary } from '../../types/walikelas';

interface Props {
  studentSummary: WaliKelasStudentSummary;
  kelas: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  onClose: () => void;
  onOpenWa: (student: WaliKelasStudentSummary) => void;
  onRefreshData?: () => void;
}

export default function WaliKelasStudentDetailModal({
  studentSummary,
  kelas,
  tahunAjaran,
  semester,
  onClose,
  onOpenWa,
  onRefreshData
}: Props) {
  const { santri, akademik, kehadiran, ketertiban, keuangan, perhatian } = studentSummary;
  const [activeTab, setActiveTab] = useState<'akademik' | 'kehadiran' | 'ketertiban' | 'keuangan' | 'catatan'>('akademik');
  const [catatanText, setCatatanText] = useState(studentSummary.catatan_wali_kelas || '');
  const [savingCatatan, setSavingCatatan] = useState(false);
  const [catatanSaved, setCatatanSaved] = useState(false);

  const handleSaveCatatan = async () => {
    try {
      setSavingCatatan(true);
      await saveCatatanWaliKelas({
        santriId: santri.id,
        namaSantri: santri.nama_lengkap,
        kelas,
        catatan: catatanText,
        tahunAjaran,
        semester
      });
      setCatatanSaved(true);
      setTimeout(() => setCatatanSaved(false), 2500);
      onRefreshData?.();
    } catch (err) {
      console.error('Gagal simpan catatan:', err);
    } finally {
      setSavingCatatan(false);
    }
  };

  return (
    <div className="ui-overlay">
      <div className="ui-modal w-full max-w-4xl flex flex-col">
        
        {/* HEADER MODAL: PROFIL SANTRI & RISK BADGE */}
        <div className="p-4 sm:p-5 border-b border-slate-200/80 bg-gradient-to-r from-emerald-950 via-emerald-900 to-[#043325] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 shadow-md flex items-center justify-center text-emerald-950 font-black text-xl shrink-0 overflow-hidden ring-2 ring-white/20">
              {santri.foto_url ? (
                <img src={santri.foto_url} alt={santri.nama_lengkap} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-emerald-950" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-base sm:text-lg text-white leading-tight">
                  {formatSantriName(santri.nama_lengkap)}
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black uppercase tracking-wider ${
                  perhatian.level === 'kritis' ? 'bg-rose-500 text-white animate-pulse' :
                  perhatian.level === 'perhatian' ? 'bg-amber-400 text-emerald-950 font-bold' :
                  perhatian.level === 'istimewa' ? 'bg-emerald-400 text-emerald-950 font-bold' :
                  'bg-white/20 text-emerald-100'
                }`}>
                  {perhatian.badge_label}
                </span>
              </div>
              <p className="text-xs text-emerald-200/90 mt-0.5 font-medium flex items-center gap-2 flex-wrap">
                <span>NIS: {santri.nis || '-'}</span>
                <span>•</span>
                <span>Kelas: {kelas}</span>
                <span>•</span>
                <span>Asrama: {santri.asrama || 'Pondok'}</span>
                {santri.jenis_kelamin && (
                  <>
                    <span>•</span>
                    <span>{santri.jenis_kelamin}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              onClick={() => onOpenWa(studentSummary)}
              icon={<MessageSquare className="w-4 h-4" />}
              label="Kirim Pesan WhatsApp ke Wali Santri"
              variant="whatsapp"
              size="md"
            />
            <IconButton
              onClick={onClose}
              icon={<X className="w-4 h-4" />}
              label="Tutup Jendela"
              variant="gray"
              size="md"
            />
          </div>
        </div>

        {/* TAB NAVIGASI INTERNAL MODAL */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 pt-3 border-b border-slate-200 bg-slate-50/80 overflow-x-auto scrollbar-none shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('akademik')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'akademik'
                ? 'border-emerald-700 text-emerald-900 bg-white shadow-2xs font-black'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Akademik &amp; Nilai</span>
            {akademik.mapel_dibawah_kkm > 0 && (
              <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
                {akademik.mapel_dibawah_kkm}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('kehadiran')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'kehadiran'
                ? 'border-emerald-700 text-emerald-900 bg-white shadow-2xs font-black'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Kehadiran KBM ({kehadiran.persentase}%)</span>
            {kehadiran.alpha > 0 && (
              <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
                {kehadiran.alpha}A
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ketertiban')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'ketertiban'
                ? 'border-emerald-700 text-emerald-900 bg-white shadow-2xs font-black'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Kedisiplinan &amp; Takziran</span>
            {ketertiban.takzir_belum > 0 && (
              <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
                {ketertiban.takzir_belum}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('keuangan')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'keuangan'
                ? 'border-emerald-700 text-emerald-900 bg-white shadow-2xs font-black'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Banknote className="w-3.5 h-3.5" />
            <span>Status Pembayaran</span>
            {keuangan.sisa_tunggakan > 0 && (
              <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black">
                !
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('catatan')}
            className={`px-3 py-2 text-xs font-bold rounded-t-xl transition-all border-b-2 flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'catatan'
                ? 'border-emerald-700 text-emerald-900 bg-white shadow-2xs font-black'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Catatan Raport Wali Kelas</span>
          </button>
        </div>

        {/* BODY CONTENT MODAL */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50/50 space-y-4">

          {/* PERINGATAN / RADAR ALASAN JIKA SANTRI MEMERLUKAN PERHATIAN */}
          {perhatian.reasons.length > 0 && (
            <div className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
              perhatian.is_urgent
                ? 'bg-rose-50 border-rose-200 text-rose-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}>
              <AlertCircle className={`w-5 h-5 shrink-0 mt-0.5 ${perhatian.is_urgent ? 'text-rose-600' : 'text-amber-600'}`} />
              <div className="flex-1">
                <strong className="block text-xs uppercase tracking-wider font-extrabold mb-1">
                  Catatan Evaluasi Wali Kelas:
                </strong>
                <div className="flex flex-wrap gap-1.5">
                  {perhatian.reasons.map((r, i) => (
                    <span key={i} className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-white/80 border shadow-2xs">
                      • {r}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: AKADEMIK & NILAI */}
          {activeTab === 'akademik' && (
            <div className="space-y-4">
              {/* Summary Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Rata-rata Nilai</span>
                  <span className="text-xl font-black text-emerald-950">{akademik.rata_rata || '-'}</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Mata Pelajaran Terisi</span>
                  <span className="text-xl font-black text-emerald-900">{akademik.mapel_diisi} / {akademik.total_mapel}</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Di Bawah KKM (&lt;70)</span>
                  <span className={`text-xl font-black ${akademik.mapel_dibawah_kkm > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {akademik.mapel_dibawah_kkm} Mapel
                  </span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Predikat Akademik</span>
                  <span className="text-xl font-black text-amber-700">
                    {akademik.rata_rata >= 85 ? 'Istimewa (A)' : akademik.rata_rata >= 75 ? 'Baik (B)' : akademik.rata_rata >= 65 ? 'Cukup (C)' : 'Perlu Bimbingan'}
                  </span>
                </div>
              </div>

              {/* Tabel Transkrip Mapel */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden overflow-x-auto shadow-2xs bg-white">
                <table className="w-full text-left text-xs min-w-[550px]">
                  <thead className="bg-slate-100/80 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 w-10 text-center">No</th>
                      <th className="py-2.5 px-3">Mata Pelajaran</th>
                      <th className="py-2.5 px-3 w-20 text-center">KKM</th>
                      <th className="py-2.5 px-3 w-24 text-center">Nilai Raport</th>
                      <th className="py-2.5 px-3 w-20 text-center">Predikat</th>
                      <th className="py-2.5 px-3 w-24 text-center">Status</th>
                      <th className="py-2.5 px-3">Catatan Pengampu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-800">
                    {akademik.detail_nilai.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">
                          Belum ada nilai yang diinput oleh guru mapel untuk santri ini.
                        </td>
                      </tr>
                    ) : (
                      akademik.detail_nilai.map((m, i) => {
                        const isRemedial = m.nilai < m.kkm;
                        return (
                          <tr key={m.mapel_id} className={`hover:bg-slate-50/80 ${isRemedial ? 'bg-rose-50/30' : ''}`}>
                            <td className="py-2.5 px-3 text-center text-slate-400 font-bold">{i + 1}</td>
                            <td className="py-2.5 px-3 font-bold text-slate-900">{m.nama_mapel}</td>
                            <td className="py-2.5 px-3 text-center text-slate-500">{m.kkm}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className={`inline-block px-2.5 py-0.5 rounded-lg font-black text-xs ${
                                isRemedial ? 'bg-rose-100 text-rose-800 border border-rose-300' : 'bg-emerald-100 text-emerald-900'
                              }`}>
                                {m.nilai}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center font-bold text-slate-700">{m.predikat}</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                isRemedial ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                              }`}>
                                {isRemedial ? 'Remedial' : 'Tuntas'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 italic text-[11px]">{m.catatan || '-'}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: KEHADIRAN KBM */}
          {activeTab === 'kehadiran' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Persentase Hadir</span>
                  <span className="text-2xl font-black text-emerald-950">{kehadiran.persentase}%</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Hadir (Jam)</span>
                  <span className="text-xl font-black text-emerald-900">{kehadiran.hadir} Jam</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-sky-700 uppercase tracking-wider block">Sakit / Izin</span>
                  <span className="text-xl font-black text-sky-900">{kehadiran.sakit} S / {kehadiran.izin} I</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">Alpha (Bolos)</span>
                  <span className={`text-xl font-black ${kehadiran.alpha > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                    {kehadiran.alpha} Jam
                  </span>
                </div>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-2">
                <span className="text-xs font-bold text-slate-700 block">Status Evaluasi Kehadiran:</span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {kehadiran.persentase >= 90 
                    ? 'Santri memiliki tingkat kehadiran yang sangat baik dan konsisten mengikuti kegiatan belajar mengajar di kelas.'
                    : kehadiran.persentase >= 75
                    ? 'Tingkat kehadiran santri dalam batas aman, namun perlu dijaga agar tidak sering izin pada jam produktif.'
                    : 'Tingkat kehadiran santri di bawah ambang standar. Wali kelas perlu melakukan pendekatan pembinaan dan mengonfirmasi alasan ketidakhadiran santri.'}
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: KEDISIPLINAN & TAKZIRAN */}
          {activeTab === 'ketertiban' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Catatan Pelanggaran</span>
                  <span className="text-xl font-black text-slate-900">{ketertiban.total_pelanggaran} Kali</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Takzir Selesai</span>
                  <span className="text-xl font-black text-emerald-800">{ketertiban.takzir_selesai} Tuntas</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">Takzir Belum Tuntas</span>
                  <span className={`text-xl font-black ${ketertiban.takzir_belum > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {ketertiban.takzir_belum} Pending
                  </span>
                </div>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                <span className="text-xs font-bold text-slate-800 block mb-1">Kategori Pelanggaran Dominan:</span>
                <p className="text-xs text-slate-600">
                  {ketertiban.total_pelanggaran === 0 
                    ? 'Tidak ada catatan pelanggaran. Santri istiqamah dan berakhlak mulia.' 
                    : `Pelanggaran tercatat: ${ketertiban.pelanggaran_terakhir || 'Ketertiban umum'}.`}
                </p>
              </div>
            </div>
          )}

          {/* TAB 4: KEUANGAN & PEMBAYARAN */}
          {activeTab === 'keuangan' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Tagihan</span>
                  <span className="text-lg font-black text-slate-900">Rp {keuangan.total_tagihan.toLocaleString('id-ID')}</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Total Terbayar</span>
                  <span className="text-lg font-black text-emerald-800">Rp {keuangan.total_bayar.toLocaleString('id-ID')}</span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                  <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">Sisa Tunggakan</span>
                  <span className={`text-lg font-black ${keuangan.sisa_tunggakan > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    Rp {keuangan.sisa_tunggakan.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                <span className="text-xs font-bold text-slate-800 block mb-1">Status Administrasi Pembayaran:</span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {keuangan.sisa_tunggakan <= 0
                    ? 'Kewajiban administrasi santri sudah lunas. Tidak ada kendala keuangan.'
                    : `Santri memiliki saldo tunggakan sebesar Rp ${keuangan.sisa_tunggakan.toLocaleString('id-ID')}. Wali kelas dapat memantau secara berkala dan berkoordinasi santun dengan orang tua.`}
                </p>
              </div>
            </div>
          )}

          {/* TAB 5: CATATAN WALI KELAS */}
          {activeTab === 'catatan' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-extrabold text-emerald-950 block">Catatan &amp; Bimbingan Wali Kelas</span>
                  <span className="text-[11px] text-slate-500">Catatan ini akan otomatis tercantum pada lembar raport semester santri.</span>
                </div>
                <IconButton
                  onClick={handleSaveCatatan}
                  disabled={savingCatatan}
                  icon={catatanSaved ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Save className="w-4 h-4" />}
                  label={savingCatatan ? 'Menyimpan...' : catatanSaved ? 'Tersimpan!' : 'Simpan Catatan Wali Kelas'}
                  variant="emerald"
                  size="md"
                />
              </div>

              <textarea
                rows={5}
                value={catatanText}
                onChange={e => setCatatanText(e.target.value)}
                placeholder="Tuliskan catatan perkembangan karakter, ketekunan belajar, dan nasihat pembinaan untuk santri..."
                className="w-full text-xs p-3.5 border border-slate-200 rounded-2xl outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 bg-white"
              />

              {catatanSaved && (
                <p className="text-xs text-emerald-700 font-bold flex items-center gap-1.5 animate-in fade-in">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Catatan berhasil disimpan ke database raport santri.
                </p>
              )}
            </div>
          )}

        </div>

        {/* FOOTER MODAL */}
        <div className="p-3.5 bg-slate-100/80 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Phone className="w-3.5 h-3.5 text-slate-400" />
            <span>Wali: {santri.nama_wali || 'Orang Tua'} ({santri.no_hp_wali || 'Belum Ada No HP'})</span>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              onClick={() => onOpenWa(studentSummary)}
              icon={<MessageSquare className="w-4 h-4" />}
              label="WhatsApp Orang Tua"
              variant="whatsapp"
              size="md"
            />
            <IconButton
              onClick={onClose}
              icon={<X className="w-4 h-4" />}
              label="Tutup"
              variant="gray"
              size="md"
            />
          </div>
        </div>

      </div>
    </div>
  );
}
