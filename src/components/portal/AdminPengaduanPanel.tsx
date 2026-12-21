import { useState, useEffect, useMemo } from 'react';
import {
  ShieldAlert, RefreshCw, Calendar, MapPin, Users, CheckCircle2,
  Clock, Send, Lock, Phone
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatDateLongID, formatDateShortID } from '../../utils/dateFormat';
import {
  PENGADUAN_TUJUAN_LIST,
  fetchAllPengaduanWali,
  updatePengaduanStatus,
  type PengaduanRecord,
  type PengaduanTujuan
} from '../../services/pengaduanService';
import { showToast } from '../common/toastBus';

export default function AdminPengaduanPanel({ currentUser }: { currentUser?: any }) {
  const [list, setList] = useState<PengaduanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTujuan, setFilterTujuan] = useState<'Semua' | PengaduanTujuan>('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | 'Menunggu' | 'Diproses' | 'Selesai'>('Semua');
  const [selected, setSelected] = useState<PengaduanRecord | null>(null);
  const [tanggapanInput, setTanggapanInput] = useState('');
  const [statusInput, setStatusInput] = useState<'Menunggu' | 'Diproses' | 'Selesai'>('Diproses');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchAllPengaduanWali();
      setList(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return list.filter(item => {
      if (filterTujuan !== 'Semua' && item.ditujukan_kepada !== filterTujuan) return false;
      if (filterStatus !== 'Semua' && item.status !== filterStatus) return false;
      return true;
    });
  }, [list, filterTujuan, filterStatus]);

  const handleSelect = (item: PengaduanRecord) => {
    setSelected(item);
    setTanggapanInput(item.tanggapan || '');
    setStatusInput(item.status === 'Menunggu' ? 'Diproses' : item.status);
  };

  const handleSaveResponse = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const responder = currentUser?.nama_lengkap || currentUser?.email || 'Admin / Pengurus';
      await updatePengaduanStatus(selected, statusInput, tanggapanInput, responder);
      showToast('Status dan tanggapan pengaduan berhasil disimpan.', 'success');
      await load();
      setSelected(prev => (prev ? { ...prev, status: statusInput, tanggapan: tanggapanInput, ditanggapi_oleh: responder } : null));
    } catch (err: any) {
      showToast(err?.message || 'Gagal memperbarui pengaduan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterTujuan}
            onChange={e => setFilterTujuan(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none"
          >
            <option value="Semua">Semua Tujuan</option>
            {PENGADUAN_TUJUAN_LIST.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 outline-none"
          >
            <option value="Semua">Semua Status</option>
            <option value="Menunggu">Menunggu</option>
            <option value="Diproses">Diproses</option>
            <option value="Selesai">Selesai</option>
          </select>
        </div>
        <IconButton
          onClick={load}
          icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
          label="Muat Ulang Pengaduan"
          variant="gray"
          size="sm"
        />
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs font-semibold text-slate-500">Memuat pengaduan wali santri...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* List */}
          <div className="lg:col-span-1 space-y-2.5 max-h-[75vh] overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                Tidak ada pengaduan sesuai filter.
              </div>
            ) : (
              filtered.map(item => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelect(item)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') handleSelect(item); }}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    selected?.id === item.id
                      ? 'bg-rose-50/70 border-rose-400 ring-2 ring-rose-500/20'
                      : 'bg-white border-slate-200 hover:border-rose-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-extrabold truncate">
                      {item.jenis_pengaduan}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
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
                  <h4 className="font-extrabold text-xs text-slate-900 truncate">{item.santri_nama}</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
                    <span>Kepada: <strong>{item.ditujukan_kepada}</strong></span>
                    <span>{formatDateShortID(item.created_at)}</span>
                  </p>
                </div>
              ))
            )}
          </div>

          {/* Detail & Response */}
          <div className="lg:col-span-2">
            {!selected ? (
              <div className="p-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
                <ShieldAlert className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                Pilih salah satu pengaduan di sebelah kiri untuk membaca rincian dan memberikan tanggapan.
              </div>
            ) : (
              <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-card space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <span className="text-[11px] font-extrabold text-rose-700 uppercase tracking-wide">
                      {selected.jenis_pengaduan} &bull; Kepada {selected.ditujukan_kepada}
                    </span>
                    <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
                      Santri: {selected.santri_nama} {selected.santri_kelas ? `(${selected.santri_kelas})` : ''}
                    </h3>
                  </div>
                  {selected.rahasia_pelapor && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                      <Lock className="w-3 h-3" /> Pelapor Minta Kerahasiaan
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Waktu Kejadian
                    </span>
                    <p className="font-bold text-slate-800 mt-0.5">
                      {formatDateLongID(selected.tanggal_kejadian)}{selected.waktu_kejadian ? ` — ${selected.waktu_kejadian}` : ''}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> Lokasi Kejadian
                    </span>
                    <p className="font-bold text-slate-800 mt-0.5">{selected.lokasi_kejadian}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 sm:col-span-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                      <Users className="w-3 h-3" /> Terduga Terlibat / Saksi
                    </span>
                    <p className="font-bold text-slate-800 mt-0.5 whitespace-pre-wrap">{selected.terduga_terlibat}</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-rose-50/40 border border-rose-200/70">
                  <span className="text-[10px] font-extrabold text-rose-800 uppercase block mb-1">
                    Kronologi / Uraian Pengaduan
                  </span>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {selected.kronologi}
                  </p>
                </div>

                {(selected.nama_pelapor || selected.no_hp_pelapor) && (
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-semibold">
                    <span>Pelapor: <strong>{selected.nama_pelapor || '-'}</strong></span>
                    {selected.no_hp_pelapor && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Phone className="w-3.5 h-3.5 text-emerald-700" /> {selected.no_hp_pelapor}
                      </span>
                    )}
                  </div>
                )}

                {/* Form Tindak Lanjut */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-700">Status Penanganan:</span>
                    {(['Menunggu', 'Diproses', 'Selesai'] as const).map(st => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusInput(st)}
                        className={`px-3 py-1 rounded-xl text-xs font-extrabold border transition ${
                          statusInput === st
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white'
                        }`}
                      >
                        {st === 'Selesai' ? <CheckCircle2 className="w-3 h-3 inline mr-1" /> : <Clock className="w-3 h-3 inline mr-1" />}
                        {st}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={3}
                    value={tanggapanInput}
                    onChange={e => setTanggapanInput(e.target.value)}
                    placeholder="Tuliskan tanggapan resmi / hasil tindak lanjut untuk dilihat wali santri di portal..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-medium"
                  />
                  <div className="flex justify-end">
                    <IconButton
                      onClick={handleSaveResponse}
                      disabled={saving}
                      icon={<Send className="w-4 h-4" />}
                      label={saving ? 'Menyimpan Tanggapan...' : 'Simpan Status & Tanggapan'}
                      variant="emerald"
                      size="md"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
