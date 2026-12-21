import React, { useState, useEffect } from 'react';
import {
  ShieldAlert, Send, CheckCircle2, Clock, MapPin, Users,
  Calendar, AlertTriangle, Lock, RefreshCw, MessageSquare
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import { formatDateLongID } from '../../utils/dateFormat';
import {
  PENGADUAN_TUJUAN_LIST,
  PENGADUAN_JENIS_LIST,
  submitPengaduanWali,
  fetchPengaduanBySantri,
  type PengaduanRecord,
  type PengaduanTujuan
} from '../../services/pengaduanService';

interface Props {
  santri: any;
}

export default function WaliPengaduanTab({ santri }: Props) {
  const [ditujukanKepada, setDitujukanKepada] = useState<PengaduanTujuan>('Wali Kelas');
  const [jenisPengaduan, setJenisPengaduan] = useState<string>(PENGADUAN_JENIS_LIST[0]);
  const [jenisLainnya, setJenisLainnya] = useState('');
  const [tanggalKejadian, setTanggalKejadian] = useState(() => new Date().toISOString().split('T')[0]);
  const [waktuKejadian, setWaktuKejadian] = useState('');
  const [lokasiKejadian, setLokasiKejadian] = useState('');
  const [terdugaTerlibat, setTerdugaTerlibat] = useState('');
  const [kronologi, setKronologi] = useState('');
  const [namaPelapor, setNamaPelapor] = useState(santri?.nama_wali || santri?.nama_ayah || santri?.nama_ibu || '');
  const [noHpPelapor, setNoHpPelapor] = useState(santri?.no_hp_wali || '');
  const [rahasiaPelapor, setRahasiaPelapor] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [history, setHistory] = useState<PengaduanRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = async () => {
    if (!santri?.id) return;
    setLoadingHistory(true);
    try {
      const list = await fetchPengaduanBySantri(santri.id);
      setHistory(list);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [santri?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const finalJenis = jenisPengaduan === 'Lainnya' ? (jenisLainnya.trim() || 'Lainnya') : jenisPengaduan;
    if (!tanggalKejadian || !lokasiKejadian.trim() || !kronologi.trim()) {
      setErrorMsg('Mohon lengkapi tanggal kejadian, lokasi kejadian, dan uraian kronologi.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitPengaduanWali({
        santri_id: santri?.id || null,
        santri_nama: santri?.nama_lengkap || '-',
        santri_kelas: santri?.kelas || null,
        ditujukan_kepada: ditujukanKepada,
        jenis_pengaduan: finalJenis,
        tanggal_kejadian: tanggalKejadian,
        waktu_kejadian: waktuKejadian.trim() || undefined,
        lokasi_kejadian: lokasiKejadian.trim(),
        terduga_terlibat: terdugaTerlibat.trim() || 'Belum diketahui',
        kronologi: kronologi.trim(),
        nama_pelapor: namaPelapor.trim() || undefined,
        no_hp_pelapor: noHpPelapor.trim() || undefined,
        rahasia_pelapor: rahasiaPelapor
      });
      setHistory(prev => [created, ...prev]);
      setSubmittedOk(true);
      setJenisLainnya('');
      setWaktuKejadian('');
      setLokasiKejadian('');
      setTerdugaTerlibat('');
      setKronologi('');
      setTimeout(() => setSubmittedOk(false), 6000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mengirim pengaduan. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* FORM PENGADUAN */}
      <div className="bg-white rounded-3xl shadow-card border border-slate-200/80 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Layanan Pengaduan Wali Santri
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sampaikan laporan atau pengaduan secara aman dan terjaga kerahasiaannya kepada pimpinan terkait.
              </p>
            </div>
          </div>
        </div>

        {submittedOk && (
          <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Alhamdulillah, pengaduan Anda telah diterima dan diteruskan kepada {ditujukanKepada}.</span>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. Ditujukan Kepada */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-2">
              Ditujukan Kepada *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PENGADUAN_TUJUAN_LIST.map(tujuan => {
                const active = ditujukanKepada === tujuan;
                return (
                  <button
                    key={tujuan}
                    type="button"
                    onClick={() => setDitujukanKepada(tujuan)}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-extrabold transition-all text-left flex items-center justify-between ${
                      active
                        ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50/50 hover:border-emerald-300'
                    }`}
                  >
                    <span>{tujuan}</span>
                    {active && <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Jenis Pengaduan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
                Jenis Pengaduan *
              </label>
              <select
                value={jenisPengaduan}
                onChange={e => setJenisPengaduan(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 outline-none text-xs sm:text-sm font-bold text-slate-800"
              >
                {PENGADUAN_JENIS_LIST.map(j => (
                  <option key={j} value={j}>{j}</option>
                ))}
              </select>
            </div>

            {jenisPengaduan === 'Lainnya' ? (
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
                  Sebutkan Jenis Pengaduan *
                </label>
                <input
                  type="text"
                  required
                  value={jenisLainnya}
                  onChange={e => setJenisLainnya(e.target.value)}
                  placeholder="Contoh: Masalah komunikasi / kesehatan / dsb."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-semibold text-slate-800"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
                  Di Mana Kejadiannya (Lokasi) *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={lokasiKejadian}
                    onChange={e => setLokasiKejadian(e.target.value)}
                    placeholder="Cth: Asrama Kamar 4 / Ruang Kelas 8 / Masjid"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-semibold text-slate-800"
                  />
                </div>
              </div>
            )}
          </div>

          {jenisPengaduan === 'Lainnya' && (
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
                Di Mana Kejadiannya (Lokasi) *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={lokasiKejadian}
                  onChange={e => setLokasiKejadian(e.target.value)}
                  placeholder="Cth: Asrama Kamar 4 / Ruang Kelas 8 / Masjid"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-semibold text-slate-800"
                />
              </div>
            </div>
          )}

          {/* 3. Kapan Kejadiannya */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
                Tanggal Kejadian *
              </label>
              <IndoDateInput
                required
                showCalendarIcon
                value={tanggalKejadian}
                onChange={e => setTanggalKejadian(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-bold text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
                Perkiraan Waktu Kejadian
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={waktuKejadian}
                  onChange={e => setWaktuKejadian(e.target.value)}
                  placeholder="Cth: Sekitar pukul 19.30 / Ba'da Isya"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-semibold text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* 4. Siapa Saja yang Terduga Terlibat */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
              Siapa Saja yang Terduga Terlibat *
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <textarea
                rows={2}
                required
                value={terdugaTerlibat}
                onChange={e => setTerdugaTerlibat(e.target.value)}
                placeholder="Tuliskan nama/inisial pihak yang terduga terlibat serta saksi (jika ada)..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-semibold text-slate-800"
              />
            </div>
          </div>

          {/* 5. Kronologi Kejadian */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wide mb-1.5">
              Kronologi / Uraian Lengkap Kejadian *
            </label>
            <textarea
              rows={4}
              required
              value={kronologi}
              onChange={e => setKronologi(e.target.value)}
              placeholder="Ceritakan secara rinci kronologi kejadian serta harapan tindak lanjut dari pihak madrasah/pondok..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-medium text-slate-800"
            />
          </div>

          {/* 6. Identitas Pelapor */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Nama Pelapor (Wali Santri)</label>
              <input
                type="text"
                value={namaPelapor}
                onChange={e => setNamaPelapor(e.target.value)}
                placeholder="Nama Bapak/Ibu Wali"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">No. WhatsApp untuk Konfirmasi</label>
              <input
                type="tel"
                value={noHpPelapor}
                onChange={e => setNoHpPelapor(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white outline-none text-xs font-semibold font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rahasiaPelapor}
                onChange={e => setRahasiaPelapor(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-700"
              />
              <Lock className="w-3.5 h-3.5 text-emerald-700" />
              Jaga kerahasiaan identitas pelapor dari pihak terduga
            </label>

            <IconButton
              type="submit"
              disabled={submitting}
              icon={<Send className="w-4 h-4" />}
              label={submitting ? 'Mengirim Pengaduan...' : 'Kirim Pengaduan'}
              variant="rose"
              size="md"
            />
          </div>
        </form>
      </div>

      {/* RIWAYAT PENGADUAN */}
      <div className="bg-white rounded-3xl shadow-card border border-slate-200/80 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-700" />
            Riwayat Pengaduan Terkirim ({history.length})
          </h4>
          <IconButton
            onClick={loadHistory}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />}
            label="Muat Ulang Riwayat Pengaduan"
            variant="gray"
            size="sm"
          />
        </div>

        {history.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
            Belum ada pengaduan yang dikirim untuk santri ini.
          </div>
        ) : (
          <div className="space-y-3">
            {history.map(item => (
              <div key={item.id} className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-extrabold">
                      {item.jenis_pengaduan}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-slate-200/80 text-slate-800 text-[11px] font-bold">
                      Kepada: {item.ditujukan_kepada}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      item.status === 'Selesai'
                        ? 'bg-emerald-100 text-emerald-800'
                        : item.status === 'Diproses'
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {formatDateLongID(item.tanggal_kejadian)}{item.waktu_kejadian ? ` (${item.waktu_kejadian})` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {item.lokasi_kejadian}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    Terduga: {item.terduga_terlibat}
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {item.kronologi}
                </p>

                {item.tanggapan && (
                  <div className="mt-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                    <span className="font-extrabold block text-[11px] text-emerald-800 mb-0.5">
                      Tanggapan Resmi {item.ditanggapi_oleh ? `(${item.ditanggapi_oleh})` : ''}:
                    </span>
                    {item.tanggapan}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
