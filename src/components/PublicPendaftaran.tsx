import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Santri } from '../types';
import { CheckCircle, AlertCircle, Send, UserPlus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { formatSantriName } from '../utils/nameFormat';
import { normalizeToIsoDate } from '../utils/dateFormat';
import { IconButton } from './common/IconButton';
import { IndoDateInput } from './common/IndoDateInput';
import { useModalA11y } from '../hooks/useModalA11y';
import { formatFriendlyError } from '../utils/security';

const API_WILAYAH = 'https://www.emsifa.com/api-wilayah-indonesia/api';

const getCurrentDateTimeLocal = () => {
  const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

const initialFormState: Partial<Santri> & { catatan?: string } = {
  nama_lengkap: '', nis: '', nisn: '', nik: '', jenis_kelamin: 'Laki-laki', tempat_lahir: '', tanggal_lahir: '', no_hp_santri: '',
  kelas: '', asrama: '', status: 'Aktif', tanggal_masuk: getCurrentDateTimeLocal(), tahun_masuk: '', tahun_keluar: '', 
  alamat_jalan: '', desa_kelurahan: '', kecamatan: '', kabupaten_kota: '', provinsi: '', kode_pos: '', nama_ayah: '',
  pekerjaan_ayah: '', nama_ibu: '', pekerjaan_ibu: '', nama_wali: '', no_hp_wali: '', catatan: ''
};

export default function PublicPendaftaran() {
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit'); 

  const [jenisPengajuan, setJenisPengajuan] = useState<'Baru' | 'Update'>(editId ? 'Update' : 'Baru');
  const [formData, setFormData] = useState<Partial<Santri> & { catatan?: string }>(() => ({
    ...initialFormState,
    tanggal_masuk: getCurrentDateTimeLocal()
  }));
  const [selectedSantriId, setSelectedSantriId] = useState<string | null>(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verifyingSantri, setVerifyingSantri] = useState<any | null>(null);
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [provinces, setProvinces] = useState<any[]>([]);
  const [regencies, setRegencies] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);
  const [wilayahError, setWilayahError] = useState(false);
  
  const [provId, setProvId] = useState(''); 
  const [regId, setRegId] = useState('');
  const [distId, setDistId] = useState(''); 
  const [villId, setVillId] = useState('');

  const { dialogProps: verifyDialogProps } = useModalA11y(Boolean(verifyingSantri), () => {
    setVerifyingSantri(null);
    setVerifyError(null);
  });

  // Keamanan: ?edit=<id> TIDAK lagi langsung membuka PII tanpa verifikasi identitas
  useEffect(() => {
    if (!editId) return;
    let active = true;
    supabase
      .from('santri')
      .select('id, nama_lengkap, desa_kelurahan')
      .eq('id', editId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        setJenisPengajuan('Update');
        setVerifyingSantri(data);
      });
    return () => { active = false; };
  }, [editId]);

  // Pencarian santri non-sensitif (memakai RPC server-side jika tersedia, dengan fallback aman)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setHasSearched(false);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    setSearchError(null);
    const timeout = setTimeout(async () => {
      try {
        let rows: any[] | null = null;
        const rpcRes = await supabase.rpc('search_public_santri_summary', { p_query: trimmed });
        if (!rpcRes.error && Array.isArray(rpcRes.data)) {
          rows = rpcRes.data;
        } else {
          const { data, error } = await supabase
            .from('santri')
            .select('id, nama_lengkap, desa_kelurahan')
            .ilike('nama_lengkap', `%${trimmed}%`)
            .limit(20);
          if (error) throw error;
          rows = data || [];
        }
        if (!cancelled) {
          setSearchResults(rows || []);
          setHasSearched(true);
        }
      } catch (err) {
        if (!cancelled) {
          setSearchResults([]);
          setSearchError(formatFriendlyError(err, 'Gagal mencari data santri. Periksa koneksi internet Anda.'));
        }
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_WILAYAH}/provinces.json`, { signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(data => { setProvinces(Array.isArray(data) ? data : []); setWilayahError(false); })
      .catch(err => { if (err?.name !== 'AbortError') setWilayahError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!provId) { setRegencies([]); return; }
    const controller = new AbortController();
    fetch(`${API_WILAYAH}/regencies/${provId}.json`, { signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(data => setRegencies(Array.isArray(data) ? data : []))
      .catch(err => { if (err?.name !== 'AbortError') setWilayahError(true); });
    return () => controller.abort();
  }, [provId]);

  useEffect(() => {
    if (!regId) { setDistricts([]); return; }
    const controller = new AbortController();
    fetch(`${API_WILAYAH}/districts/${regId}.json`, { signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(data => setDistricts(Array.isArray(data) ? data : []))
      .catch(err => { if (err?.name !== 'AbortError') setWilayahError(true); });
    return () => controller.abort();
  }, [regId]);

  useEffect(() => {
    if (!distId) { setVillages([]); return; }
    const controller = new AbortController();
    fetch(`${API_WILAYAH}/villages/${distId}.json`, { signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
      .then(data => setVillages(Array.isArray(data) ? data : []))
      .catch(err => { if (err?.name !== 'AbortError') setWilayahError(true); });
    return () => controller.abort();
  }, [distId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSelectSantri = (santriSummary: any) => {
    setVerifyingSantri(santriSummary);
    setVerifyInput('');
    setVerifyError(null);
  };

  const handleVerifySubmit = async () => {
    if (!verifyingSantri || !verifyInput.trim()) return;
    setIsVerifying(true);
    setVerifyError(null);
    try {
      const query = verifyInput.trim();
      const normalizedQueryDate = normalizeToIsoDate(query);
      const rpcCredential = normalizedQueryDate || query;

      // 1. Prioritaskan verifikasi server-side RPC agar PII tidak pernah dikirim sebelum valid
      const rpcRes = await supabase.rpc('verify_public_santri_for_edit', {
        p_santri_id: verifyingSantri.id,
        p_credential: rpcCredential
      });

      if (!rpcRes.error && rpcRes.data) {
        const resPayload = rpcRes.data as { verified?: boolean; santri?: Partial<Santri>; message?: string };
        if (resPayload.verified && resPayload.santri) {
          setFormData({ ...initialFormState, ...resPayload.santri, catatan: '' });
          setSelectedSantriId(verifyingSantri.id);
          setSearchQuery('');
          setSearchResults([]);
          setVerifyingSantri(null);
        } else {
          setVerifyError(resPayload.message || 'Verifikasi gagal: Tanggal lahir atau NIS tidak cocok.');
        }
        return;
      }

      // 2. Fallback hanya jika RPC belum dijalankan di database Supabase
      const isMissingRpc = rpcRes.error?.code === 'PGRST202' || rpcRes.error?.message?.includes('verify_public_santri_for_edit');
      if (!isMissingRpc) {
        setVerifyError(formatFriendlyError(rpcRes.error, 'Data santri tidak dapat diverifikasi saat ini.'));
        return;
      }

      const { data, error } = await supabase
        .from('santri')
        .select('id, nama_lengkap, nis, nisn, nik, jenis_kelamin, tempat_lahir, tanggal_lahir, no_hp_santri, kelas, asrama, status, alamat_jalan, desa_kelurahan, kecamatan, kabupaten_kota, provinsi, kode_pos, nama_ayah, pekerjaan_ayah, nama_ibu, pekerjaan_ibu, nama_wali, no_hp_wali, tahun_masuk, tahun_keluar, kode_unik')
        .eq('id', verifyingSantri.id)
        .single();

      if (error || !data) {
        setVerifyError('Data santri tidak dapat diverifikasi saat ini.');
        return;
      }

      const matchTglLahir = data.tanggal_lahir && (data.tanggal_lahir === query || (normalizedQueryDate && data.tanggal_lahir === normalizedQueryDate));
      const matchNis = data.nis && data.nis.toLowerCase() === query.toLowerCase();
      const matchKode = data.kode_unik && data.kode_unik.toLowerCase() === query.toLowerCase();
      const matchNisn = data.nisn && data.nisn.toLowerCase() === query.toLowerCase();

      if (matchTglLahir || matchNis || matchKode || matchNisn) {
        setFormData({ ...initialFormState, ...data, catatan: '' });
        setSelectedSantriId(data.id);
        setSearchQuery('');
        setSearchResults([]);
        setVerifyingSantri(null);
      } else {
        setVerifyError('Verifikasi gagal: Tanggal lahir atau NIS tidak cocok dengan santri terpilih.');
      }
    } catch (err: unknown) {
      setVerifyError(formatFriendlyError(err, 'Terjadi kesalahan saat memverifikasi identitas.'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (jenisPengajuan === 'Update' && !selectedSantriId) {
      setErrorMsg("Pilih dan verifikasi nama santri terlebih dahulu untuk diperbarui.");
      return;
    }

    // Validasi ringan format identitas & nomor HP bila diisi
    const nikClean = String(formData.nik || '').replace(/\D/g, '');
    if (nikClean && nikClean.length !== 16) {
      setErrorMsg('NIK harus terdiri dari 16 digit angka (atau kosongkan jika belum tersedia).');
      return;
    }
    const nisnClean = String(formData.nisn || '').replace(/\D/g, '');
    if (nisnClean && nisnClean.length !== 10) {
      setErrorMsg('NISN harus terdiri dari 10 digit angka (atau kosongkan jika belum tersedia).');
      return;
    }

    setIsSubmitting(true); setErrorMsg(null);
    try {
      const cleanData = { ...formData };
      delete (cleanData as any).id;
      delete (cleanData as any).created_at;
      delete (cleanData as any).updated_at;
      if (cleanData.nama_lengkap) {
        cleanData.nama_lengkap = formatSantriName(cleanData.nama_lengkap);
      }
      Object.keys(cleanData).forEach(key => { if (typeof (cleanData as any)[key] === 'string' && (cleanData as any)[key].trim() === '') (cleanData as any)[key] = null; });
      const payload = { jenis_pengajuan: jenisPengajuan, data_pengajuan: cleanData, santri_id: selectedSantriId || null };
      const { error } = await supabase.from('pengajuan_santri').insert([payload]);
      if (error) throw error;
      setIsSuccess(true); window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyError(err, 'Gagal mengirim formulir pengajuan. Silakan coba lagi.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4 font-sans">
        <div className="bg-surface p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop border border-slate-200/80 max-w-md w-full text-center animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-9 h-9 text-emerald-600" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-emerald-950 font-display mb-2">Alhamdulillah!</h2>
          <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-6">Data Anda berhasil dikirim dan sedang ditinjau oleh Admin. Setelah disetujui, data akan masuk ke Sistem Induk.</p>
          <div className="flex flex-col items-center gap-1.5">
            <IconButton 
              onClick={() => window.location.reload()} 
              icon={<RefreshCw className="w-5 h-5" />}
              label="Tutup & Muat Ulang"
              variant="emerald"
              size="lg"
            />
            <span className="text-[11px] font-semibold text-slate-500">Muat ulang formulir</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas py-4 sm:py-8 px-2.5 sm:px-4 font-sans">
      <div className="max-w-4xl mx-auto bg-surface rounded-2xl sm:rounded-3xl shadow-pop overflow-hidden border border-slate-200/80 page-enter">
        <div className="bg-gradient-to-br from-[#032219] via-[#043325] to-[#021812] p-5 sm:p-8 text-center text-white relative overflow-hidden border-b-4 border-amber-400">
          <div className="pointer-events-none absolute inset-0 opacity-25">
            <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-400 blur-3xl" />
            <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500 blur-3xl" />
          </div>
          <div className="relative z-10 flex flex-col items-center">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-300 bg-emerald-950/70 border border-emerald-700/60 px-3 py-1 rounded-full mb-2">
              Manajemen Pondok &amp; Madrasah
            </span>
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-emerald-100/90 font-display">
              Daruttauhid Al-'Alawiyyah Jepara
            </h2>
            <h1 className="text-xl sm:text-2xl font-black text-amber-300 mt-1 font-display tracking-tight">
              Formulir Pendataan &amp; Pembaruan Santri
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/80 mt-1.5 max-w-lg leading-relaxed">
              Silakan lengkapi data santri secara akurat. Data akan diverifikasi oleh tim administrasi sebelum dicatat dalam buku induk.
            </p>
          </div>
        </div>

        {!editId && (
          <div className="p-3 sm:p-4 bg-slate-50/80 border-b border-slate-200/80">
            <div role="tablist" aria-label="Jenis Pengajuan" className="grid grid-cols-2 gap-2 max-w-md mx-auto bg-slate-200/60 p-1 rounded-2xl">
              <button 
                type="button"
                role="tab"
                aria-selected={jenisPengajuan === 'Baru'}
                onClick={() => {setJenisPengajuan('Baru'); setSelectedSantriId(null); setFormData(initialFormState);}} 
                title="Pendaftaran Santri Baru"
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                  jenisPengajuan === 'Baru' ? 'bg-emerald-800 text-white shadow-soft' : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Pendaftar Baru</span>
              </button>
              <button 
                type="button"
                role="tab"
                aria-selected={jenisPengajuan === 'Update'}
                onClick={() => {setJenisPengajuan('Update'); setSelectedSantriId(null); setFormData(initialFormState);}} 
                title="Perbarui Data Santri"
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                  jenisPengajuan === 'Update' ? 'bg-emerald-800 text-white shadow-soft' : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>Edit Data Santri</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 sm:p-7">
          {errorMsg && <div className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3 rounded-2xl text-sm"><AlertCircle className="w-5 h-5 shrink-0 text-rose-600"/> <p className="font-semibold">{errorMsg}</p></div>}

          {jenisPengajuan === 'Update' && !selectedSantriId && (
            <div className="mb-8 p-5 sm:p-6 bg-sky-50/70 border border-sky-200/80 rounded-2xl">
              <label htmlFor="pub-search-santri" className="ui-label text-sky-900">Cari Nama Santri yang Ingin Diperbarui</label>
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sky-600 w-4 h-4"/>
                <input id="pub-search-santri" type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Ketik minimal 2 huruf nama santri..." className="ui-input !pl-10" />
              </div>
              {isSearching && <p className="text-xs mt-2.5 text-sky-700 font-semibold">Mencari data santri...</p>}
              {searchError && <p className="text-xs mt-2.5 text-rose-700 font-semibold">{searchError}</p>}
              {!isSearching && !searchError && hasSearched && searchResults.length === 0 && (
                <p className="text-xs mt-2.5 text-slate-600 font-medium">Tidak ditemukan santri dengan nama "{searchQuery.trim()}". Pastikan ejaan sudah sesuai.</p>
              )}
              {searchResults.length > 0 && (
                <div className="mt-3 bg-white rounded-2xl shadow-card border border-slate-200/80 max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {searchResults.map(s => (
                    <div
                      key={s.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectSantri(s)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectSantri(s); } }}
                      className="p-3.5 hover:bg-emerald-50/60 focus-visible:bg-emerald-50 cursor-pointer flex justify-between items-center gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">{s.nama_lengkap}</div>
                        <div className="text-xs text-slate-600">Desa/Kelurahan: {s.desa_kelurahan || '-'}</div>
                      </div>
                      <span className="ui-badge ui-badge-emerald shrink-0">
                        Pilih &amp; Verifikasi
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MODAL VERIFIKASI IDENTITAS SEBELUM EDIT DATA */}
          {verifyingSantri && (
            <div className="ui-overlay" {...verifyDialogProps} aria-labelledby="verify-santri-title">
              <div className="ui-modal max-w-md">
                <div className="ui-modal-header">
                  <div className="flex items-center gap-2.5 text-emerald-900 font-bold min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <span id="verify-santri-title" className="truncate text-sm sm:text-base">Verifikasi Identitas Santri</span>
                  </div>
                  <IconButton 
                    type="button" 
                    onClick={() => { setVerifyingSantri(null); setVerifyError(null); }} 
                    icon={<X className="w-4 h-4"/>}
                    label="Tutup"
                    variant="ghost"
                    size="sm"
                  />
                </div>
                <div className="ui-modal-body space-y-3.5">
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Demi perlindungan data pribadi santri ananda <b className="text-slate-900">{verifyingSantri.nama_lengkap}</b>, silakan masukkan <b className="text-slate-900">Tanggal Lahir</b> (format DD/MM/YYYY) atau <b className="text-slate-900">NIS</b> santri untuk membuka formulir:
                  </p>
                  <div>
                    <label htmlFor="pub-verify-input" className="ui-label">Tanggal Lahir (DD/MM/YYYY) atau NIS</label>
                    <input 
                      id="pub-verify-input"
                      type="text" 
                      value={verifyInput} 
                      onChange={e => setVerifyInput(e.target.value)} 
                      placeholder="Contoh: 14/05/2008 atau 12345" 
                      className="ui-input" 
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleVerifySubmit(); } }}
                    />
                  </div>
                  {verifyError && <p className="text-xs text-rose-700 font-semibold bg-rose-50 p-2.5 rounded-xl border border-rose-200" role="alert">{verifyError}</p>}
                </div>
                <div className="ui-modal-footer">
                  <IconButton 
                    type="button" 
                    onClick={() => { setVerifyingSantri(null); setVerifyError(null); }} 
                    icon={<X className="w-4 h-4" />}
                    label="Batal"
                    variant="gray"
                  />
                  <IconButton 
                    type="button" 
                    onClick={handleVerifySubmit} 
                    disabled={isVerifying} 
                    icon={isVerifying ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    title="Verifikasi tanggal lahir & buka data santri"
                    label={isVerifying ? 'Memeriksa...' : 'Verifikasi'}
                    variant="emerald"
                  />
                </div>
              </div>
            </div>
          )}

          {(jenisPengajuan === 'Baru' || (jenisPengajuan === 'Update' && selectedSantriId)) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3.5">
              
              <div className="sm:col-span-2 lg:col-span-3 pb-2 border-b border-slate-200/80 text-emerald-950 font-extrabold text-sm sm:text-base mt-1 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-800 text-white text-xs font-black flex items-center justify-center shrink-0">1</span>
                Identitas Diri
              </div>
              <div className="sm:col-span-2 lg:col-span-3"><label htmlFor="pub-nama" className="ui-label">Nama Lengkap Sesuai Ijazah/KK *</label><input id="pub-nama" required type="text" name="nama_lengkap" value={formData.nama_lengkap || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label htmlFor="pub-nik" className="ui-label">NIK (16 Digit)</label><input id="pub-nik" type="text" inputMode="numeric" maxLength={16} name="nik" value={formData.nik || ''} onChange={handleChange} placeholder="16 digit angka" className="ui-input tabular-nums" /></div>
              <div><label htmlFor="pub-nisn" className="ui-label">NISN (10 Digit)</label><input id="pub-nisn" type="text" inputMode="numeric" maxLength={10} name="nisn" value={formData.nisn || ''} onChange={handleChange} placeholder="10 digit angka" className="ui-input tabular-nums" /></div>
              <div><label htmlFor="pub-jk" className="ui-label">Jenis Kelamin</label><select id="pub-jk" name="jenis_kelamin" value={formData.jenis_kelamin || ''} onChange={handleChange} className="ui-input"><option value="Laki-laki">Laki-laki</option><option value="Perempuan">Perempuan</option></select></div>
              <div><label htmlFor="pub-tpl" className="ui-label">Tempat Lahir</label><input id="pub-tpl" type="text" name="tempat_lahir" value={formData.tempat_lahir || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label htmlFor="pub-tgl" className="ui-label">Tanggal Lahir (DD/MM/YYYY)</label><IndoDateInput showCalendarIcon id="pub-tgl" name="tanggal_lahir" value={formData.tanggal_lahir || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label htmlFor="pub-hp-santri" className="ui-label">No. HP / WhatsApp Santri</label><input id="pub-hp-santri" type="tel" inputMode="tel" name="no_hp_santri" value={formData.no_hp_santri || ''} onChange={handleChange} placeholder="08xxxxxxxxxx" className="ui-input tabular-nums" /></div>

              <div className="sm:col-span-2 lg:col-span-3 pb-2 border-b border-slate-200/80 text-emerald-950 font-extrabold text-sm sm:text-base mt-4 flex flex-wrap items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-800 text-white text-xs font-black flex items-center justify-center shrink-0">2</span>
                Administrasi &amp; Pondok 
                {jenisPengajuan === 'Baru' && <span className="ui-badge ui-badge-amber">Diisi Admin setelah diterima</span>}
              </div>
              <div><label className="ui-label">NIS (Bila Ada)</label><input disabled={jenisPengajuan === 'Baru'} type="text" name="nis" value={formData.nis || ''} onChange={handleChange} className="ui-input tabular-nums" /></div>
              <div><label className="ui-label">Tahun Masuk</label><input disabled={jenisPengajuan === 'Baru'} type="text" name="tahun_masuk" value={formData.tahun_masuk || ''} onChange={handleChange} placeholder="Contoh: 2024" className="ui-input tabular-nums" /></div>
              <div><label className="ui-label">Kelas</label><input disabled={jenisPengajuan === 'Baru'} type="text" name="kelas" value={formData.kelas || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">Asrama</label><input disabled={jenisPengajuan === 'Baru'} type="text" name="asrama" value={formData.asrama || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">Status</label><select disabled={jenisPengajuan === 'Baru'} name="status" value={formData.status || 'Aktif'} onChange={handleChange} className="ui-input"><option value="Aktif">Aktif</option><option value="Alumni/Lulus">Alumni / Lulus</option><option value="Keluar/Pindah">Keluar/Pindah</option></select></div>
              <div><label className="ui-label">Tahun Keluar</label><input disabled={jenisPengajuan === 'Baru'} type="text" name="tahun_keluar" value={formData.tahun_keluar || ''} onChange={handleChange} className="ui-input tabular-nums" /></div>

              <div className="sm:col-span-2 lg:col-span-3 pb-2 border-b border-slate-200/80 text-emerald-950 font-extrabold text-sm sm:text-base mt-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-800 text-white text-xs font-black flex items-center justify-center shrink-0">3</span>
                Alamat Lengkap
              </div>
              <div className="sm:col-span-2 lg:col-span-3"><label htmlFor="pub-alamat" className="ui-label">Jalan / Dusun / RT / RW *</label><input id="pub-alamat" required type="text" name="alamat_jalan" value={formData.alamat_jalan || ''} onChange={handleChange} className="ui-input" /></div>
              
              {wilayahError ? (
                <>
                  <div className="sm:col-span-2 lg:col-span-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 font-medium">
                    Layanan daftar wilayah sedang tidak dapat dijangkau. Silakan ketik alamat wilayah secara manual di bawah ini.
                  </div>
                  <div><label htmlFor="pub-prov-m" className="ui-label">Provinsi</label><input id="pub-prov-m" type="text" name="provinsi" value={formData.provinsi || ''} onChange={handleChange} className="ui-input" /></div>
                  <div><label htmlFor="pub-kab-m" className="ui-label">Kabupaten / Kota</label><input id="pub-kab-m" type="text" name="kabupaten_kota" value={formData.kabupaten_kota || ''} onChange={handleChange} className="ui-input" /></div>
                  <div><label htmlFor="pub-kec-m" className="ui-label">Kecamatan</label><input id="pub-kec-m" type="text" name="kecamatan" value={formData.kecamatan || ''} onChange={handleChange} className="ui-input" /></div>
                  <div><label htmlFor="pub-desa-m" className="ui-label">Desa / Kelurahan</label><input id="pub-desa-m" type="text" name="desa_kelurahan" value={formData.desa_kelurahan || ''} onChange={handleChange} className="ui-input" /></div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="pub-prov" className="ui-label">Provinsi</label>
                    <select id="pub-prov" value={provId} onChange={(e) => { const id = e.target.value; setProvId(id); setRegId(''); setDistId(''); setVillId(''); setFormData({...formData, provinsi: id ? e.target.options[e.target.selectedIndex].text : '', kabupaten_kota: '', kecamatan: '', desa_kelurahan: ''}); }} className="ui-input">
                      <option value="">-- Pilih Provinsi --</option>
                      {provinces.map((p:any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pub-kab" className="ui-label">Kabupaten / Kota</label>
                    <select id="pub-kab" value={regId} disabled={!provId} onChange={(e) => { const id = e.target.value; setRegId(id); setDistId(''); setVillId(''); setFormData({...formData, kabupaten_kota: id ? e.target.options[e.target.selectedIndex].text : '', kecamatan: '', desa_kelurahan: ''}); }} className="ui-input">
                      <option value="">-- Pilih Kabupaten --</option>
                      {regencies.map((r:any) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pub-kec" className="ui-label">Kecamatan</label>
                    <select id="pub-kec" value={distId} disabled={!regId} onChange={(e) => { const id = e.target.value; setDistId(id); setVillId(''); setFormData({...formData, kecamatan: id ? e.target.options[e.target.selectedIndex].text : '', desa_kelurahan: ''}); }} className="ui-input">
                      <option value="">-- Pilih Kecamatan --</option>
                      {districts.map((d:any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="pub-desa" className="ui-label">Desa / Kelurahan</label>
                    <select id="pub-desa" value={villId} disabled={!distId} onChange={(e) => { const id = e.target.value; setVillId(id); setFormData({...formData, desa_kelurahan: id ? e.target.options[e.target.selectedIndex].text : ''}); }} className="ui-input">
                      <option value="">-- Pilih Desa --</option>
                      {villages.map((v:any) => <option key={v.id} value={v.id}>{v.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div><label className="ui-label">Kode Pos</label><input type="text" name="kode_pos" value={formData.kode_pos || ''} onChange={handleChange} className="ui-input tabular-nums" /></div>

              <div className="sm:col-span-2 lg:col-span-3 pb-2 border-b border-slate-200/80 text-emerald-950 font-extrabold text-sm sm:text-base mt-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-800 text-white text-xs font-black flex items-center justify-center shrink-0">4</span>
                Data Orang Tua / Wali
              </div>
              <div><label className="ui-label">Nama Ayah</label><input type="text" name="nama_ayah" value={formData.nama_ayah || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">Pekerjaan Ayah</label><input type="text" name="pekerjaan_ayah" value={formData.pekerjaan_ayah || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">Nama Ibu</label><input type="text" name="nama_ibu" value={formData.nama_ibu || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">Pekerjaan Ibu</label><input type="text" name="pekerjaan_ibu" value={formData.pekerjaan_ibu || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">Nama Wali (Opsional)</label><input type="text" name="nama_wali" value={formData.nama_wali || ''} onChange={handleChange} className="ui-input" /></div>
              <div><label className="ui-label">No. WhatsApp Orang Tua / Wali</label><input type="tel" inputMode="tel" name="no_hp_wali" value={formData.no_hp_wali || ''} onChange={handleChange} className="ui-input tabular-nums" /></div>

              <div className="sm:col-span-2 lg:col-span-3 pb-2 border-b border-slate-200/80 text-emerald-950 font-extrabold text-sm sm:text-base mt-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-emerald-800 text-white text-xs font-black flex items-center justify-center shrink-0">5</span>
                Informasi Tambahan
              </div>
              <div className="sm:col-span-2 lg:col-span-3"><label className="ui-label">Catatan Khusus (Riwayat Medis, dll)</label><textarea name="catatan" value={formData.catatan || ''} onChange={handleChange} rows={3} className="ui-input"></textarea></div>

              <div className="sm:col-span-2 lg:col-span-3 mt-5 pt-4 border-t border-slate-200/80 flex items-center justify-between gap-4 shrink-0">
                <p className="text-xs text-slate-600">Pastikan data yang bertanda (*) sudah terisi dengan benar sebelum mengirim.</p>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-xs font-bold text-emerald-900">
                    {isSubmitting ? 'Mengirim…' : 'Kirim Pengajuan'}
                  </span>
                  <IconButton 
                    disabled={isSubmitting} 
                    type="submit" 
                    size="lg"
                    variant="emerald"
                    icon={isSubmitting ? <RefreshCw className="w-5 h-5 animate-spin"/> : <Send className="w-5 h-5"/>}
                    title="Kirim seluruh data pengajuan pendaftaran santri"
                    label={isSubmitting ? 'Mengirim...' : 'Kirim Pengajuan'}
                  />
                </div>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}