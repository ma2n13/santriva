import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { CheckCircle, XCircle, ArrowLeft, Clock, Eye, Edit3, AlertTriangle, ShieldAlert } from 'lucide-react';
import { formatSantriName } from '../utils/nameFormat';
import { formatDateShortID } from '../utils/dateFormat';
import { generateKodeUnik } from '../utils/kodeUnik';
import { IconButton, IconButtonLink } from './common/IconButton';
import { IndoDateInput, IndoDateTimeInput } from './common/IndoDateInput';
import AdminPengaduanPanel from './portal/AdminPengaduanPanel';

// Mendefinisikan urutan dan ejaan label yang benar, termasuk huruf kapital untuk singkatan
const REVIEW_FIELDS = [
  { key: 'nama_lengkap', label: 'Nama Lengkap' },
  { key: 'nik', label: 'NIK' },
  { key: 'nisn', label: 'NISN' },
  { key: 'jenis_kelamin', label: 'Jenis Kelamin' },
  { key: 'tempat_lahir', label: 'Tempat Lahir' },
  { key: 'tanggal_lahir', label: 'Tanggal Lahir' },
  { key: 'no_hp_santri', label: 'No. HP Santri / WA' },
  
  { key: 'nis', label: 'NIS (Nomor Induk Santri)' },
  { key: 'tanggal_masuk', label: 'Waktu Pencatatan (Masuk)' },
  { key: 'tahun_masuk', label: 'Tahun Masuk' },
  { key: 'kelas', label: 'Kelas' },
  { key: 'asrama', label: 'Asrama' },
  { key: 'status', label: 'Status' },
  { key: 'tahun_keluar', label: 'Tahun Keluar' },
  
  { key: 'alamat_jalan', label: 'Alamat (Jalan/RT/RW)' },
  { key: 'provinsi', label: 'Provinsi' },
  { key: 'kabupaten_kota', label: 'Kabupaten/Kota' },
  { key: 'kecamatan', label: 'Kecamatan' },
  { key: 'desa_kelurahan', label: 'Desa/Kelurahan' },
  { key: 'kode_pos', label: 'Kode Pos' },
  
  { key: 'nama_ayah', label: 'Nama Ayah' },
  { key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' },
  { key: 'nama_ibu', label: 'Nama Ibu' },
  { key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' },
  { key: 'nama_wali', label: 'Nama Wali' },
  { key: 'no_hp_wali', label: 'No. HP Wali / Ortu' },
  
  { key: 'catatan', label: 'Catatan Khusus' }
];

export default function AdminReview({ currentUser }: { currentUser?: any }) {
  const [activeTab, setActiveTab] = useState<'pengajuan' | 'pengaduan'>('pengajuan');
  const [pengajuanList, setPengajuanList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  
  // State untuk menyimpan data yang sedang diedit oleh admin
  const [editData, setEditData] = useState<Record<string, any> | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('pengajuan_santri')
        .select('*').eq('status_pengajuan', 'Menunggu').neq('jenis_pengajuan', 'Pengaduan').order('created_at', { ascending: false });
      if (error) console.warn('Gagal memuat pengajuan santri:', error.message);
      setPengajuanList(data || []);
    } catch (err) {
      console.error('Error memuat pengajuan santri:', err);
      setPengajuanList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Saat item dipilih, siapkan datanya di panel edit
  const handleSelectItem = (p: any) => {
    setSelectedItem(p);
    // Mengambil data dari JSON pengajuan dan memastikan semua field tersedia untuk diedit
    const dataToEdit = { ...p.data_pengajuan };
    setEditData(dataToEdit);
  };

  const handleEditChange = (key: string, value: string) => {
    if (editData) {
      setEditData({ ...editData, [key]: value });
    }
  };

  const handleApprove = async () => {
    if (!selectedItem || !editData) return;
    if (!window.confirm('Yakin setujui data ini masuk ke Buku Induk?')) return;
    
    setIsSubmitting(true);
    try {
      // 1. Ambil data hasil editan admin
      const finalData: Record<string, any> = { ...editData };
      
      // 2. Cegah error: Hapus field bawaan pengajuan & non-kolom santri yang dilarang masuk ke tabel santri utama
      delete finalData.id;
      delete finalData.kode_unik;
      delete finalData.created_at;
      delete finalData.updated_at;
      delete finalData.foto_profil;
      delete finalData.santri_id;
      delete finalData.jenis_pengajuan;
      delete finalData.status_pengajuan;
      delete finalData.catatan_admin;

      // 3. Bersihkan string kosong menjadi null (PENTING untuk mencegah error duplicate pada NIS/NIK kosong)
      Object.keys(finalData).forEach(k => {
        if (typeof finalData[k] === 'string') {
          finalData[k] = finalData[k].trim();
          if (finalData[k] === '') {
            finalData[k] = null;
          }
        }
      });

      if (finalData.nama_lengkap) {
        finalData.nama_lengkap = formatSantriName(finalData.nama_lengkap);
      }

      // 4. Eksekusi melalui RPC PostgreSQL Transaksional (ACID)
      const { error: rpcErr } = await supabase.rpc('approve_santri_submission', {
        p_submission_id: selectedItem.id,
        p_final_data: finalData
      });

      if (rpcErr) {
        // Fallback jika stored procedure belum dimigrasi di database Supabase user (error code 42883)
        const isMissingRpc = rpcErr.code === '42883' || (rpcErr.message?.toLowerCase().includes('function') && rpcErr.message?.toLowerCase().includes('does not exist'));
        if (isMissingRpc) {
          console.warn("RPC approve_santri_submission belum terpasang, menjalankan mutasi fallback...");
          if (selectedItem.jenis_pengajuan === 'Baru') {
            const kodeBaru = generateKodeUnik();
            const payload = { ...finalData, kode_unik: kodeBaru, status_sinkronisasi: 'Belum Sinkron' };
            const { error: insErr } = await supabase.from('santri').insert([payload]);
            if (insErr) throw new Error(insErr.message);
          } else {
            const { error: updErr } = await supabase.from('santri').update(finalData).eq('id', selectedItem.santri_id);
            if (updErr) throw new Error(updErr.message);
          }
          const { error: errUpdateStatus } = await supabase.from('pengajuan_santri').update({ 
            status_pengajuan: 'Disetujui', 
            data_pengajuan: finalData 
          }).eq('id', selectedItem.id);
          if (errUpdateStatus) throw new Error(errUpdateStatus.message);
        } else {
          throw new Error(rpcErr.message);
        }
      }

      alert('Alhamdulillah! Data Berhasil Disetujui dan Masuk ke Buku Induk Santri.');
      setSelectedItem(null);
      setEditData(null);
      fetchData();
    } catch (err: any) { 
      // Munculkan peringatan mengapa database menolak data ini
      alert('GAGAL MENYIMPAN KE BUKU INDUK!\n\nAlasan Server: ' + err.message + '\n\nSilakan perbaiki data yang bermasalah (misalnya ada NIS/NIK yang kembar dengan santri lain) lalu klik Setujui kembali.'); 
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!selectedItem) return;
    const alasan = window.prompt('Alasan penolakan (kosongkan jika tidak ada):');
    if (alasan === null) return; // Jika user menekan 'Cancel' pada prompt
    
    setIsSubmitting(true);
    try {
      const { error: rpcErr } = await supabase.rpc('reject_santri_submission', {
        p_submission_id: selectedItem.id,
        p_catatan_admin: alasan || null
      });

      if (rpcErr) {
        // Fallback jika stored procedure belum dimigrasi
        const isMissingRpc = rpcErr.code === '42883' || (rpcErr.message?.toLowerCase().includes('function') && rpcErr.message?.toLowerCase().includes('does not exist'));
        if (isMissingRpc) {
          const { error: updErr } = await supabase.from('pengajuan_santri').update({ 
            status_pengajuan: 'Ditolak', 
            catatan_admin: alasan 
          }).eq('id', selectedItem.id);
          if (updErr) throw new Error(updErr.message);
        } else {
          throw new Error(rpcErr.message);
        }
      }
      
      alert('Data Ditolak!');
      setSelectedItem(null); 
      setEditData(null);
      fetchData();
    } catch (err: any) { 
      alert('Gagal Menolak: ' + err.message); 
    } finally {
      setIsSubmitting(false);
    }
  };

  // Helper untuk format value pada input datetime
  const getSafeDatetimeLocal = (val: string | undefined | null) => {
    if (!val) return '';
    if (val.length === 10) return `${val}T00:00`; 
    if (val.includes('T')) return val.substring(0, 16); 
    return val;
  };

  return (
    <div className="ui-page page-enter">
      <div className="ui-card ui-card-body">
        <div className="ui-page-header border-b border-slate-100 pb-3.5 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <IconButtonLink to="/" label="Kembali ke Beranda" icon={<ArrowLeft className="w-4 h-4"/>} variant="gray" size="sm" />
            <div className="min-w-0">
              <h2 className="ui-page-title truncate">Review Pengajuan &amp; Pengaduan</h2>
              <p className="ui-page-subtitle">Validasi pendaftaran santri baru, usulan pembaruan, dan pengaduan wali.</p>
            </div>
          </div>
          <div role="tablist" aria-label="Kategori Review" className="ui-tabs">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pengajuan'}
              title="Lihat Antrean Pengajuan Data Santri"
              aria-label="Lihat Antrean Pengajuan Data Santri"
              onClick={() => setActiveTab('pengajuan')}
              className={`ui-tab ${activeTab === 'pengajuan' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
            >
              Pengajuan Data ({pengajuanList.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pengaduan'}
              title="Lihat Daftar Pengaduan Wali Santri"
              aria-label="Lihat Daftar Pengaduan Wali Santri"
              onClick={() => setActiveTab('pengaduan')}
              className={`ui-tab ${
                activeTab === 'pengaduan' ? 'bg-rose-700 text-white shadow-xs' : 'ui-tab-inactive'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" /> Pengaduan Wali
            </button>
          </div>
        </div>

        {activeTab === 'pengaduan' ? (
          <AdminPengaduanPanel currentUser={currentUser} />
        ) : loading ? (
          <div className="ui-empty">
            <div className="w-8 h-8 rounded-full border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
            <p className="text-sm font-medium">Memuat antrean pengajuan...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            
            {/* Daftar Tunggu (Kiri) */}
            <div className="lg:col-span-4 lg:border-r lg:border-slate-100 lg:pr-4 space-y-2.5 max-h-[76vh] overflow-y-auto">
              {pengajuanList.length === 0 && (
                <div className="text-center py-10 px-4 bg-emerald-50/70 rounded-2xl border border-emerald-100">
                  <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-2"/>
                  <p className="text-emerald-800 text-sm font-semibold">Alhamdulillah, tidak ada antrean.<br/>Semua data sudah direview!</p>
                </div>
              )}
              {pengajuanList.map((p) => (
                <div 
                  key={p.id} 
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectItem(p)} 
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSelectItem(p); } }}
                  className={`p-3.5 rounded-2xl cursor-pointer border transition-all ${selectedItem?.id === p.id ? 'bg-emerald-50 border-emerald-400 shadow-soft ring-2 ring-emerald-500/20' : 'bg-white border-slate-200/80 hover:bg-slate-50 hover:border-emerald-200 hover:shadow-soft'}`}
                >
                  <div className="flex justify-between items-center gap-2 mb-1.5">
                    <span className={`ui-badge ${p.jenis_pengajuan === 'Baru' ? 'ui-badge-emerald' : 'ui-badge-amber'}`}>
                      {p.jenis_pengajuan}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums flex items-center gap-1"><Clock className="w-3 h-3"/> {formatDateShortID(p.created_at)}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm truncate">
                    {p.data_pengajuan?.nama_lengkap ? formatSantriName(p.data_pengajuan.nama_lengkap) : '(Tanpa Nama)'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{p.data_pengajuan?.alamat_jalan || p.data_pengajuan?.desa_kelurahan || 'Alamat tidak diisi'}</p>
                </div>
              ))}
            </div>

            {/* Panel Detail & Edit (Kanan) */}
            <div className="lg:col-span-8">
              {!selectedItem || !editData ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-500 bg-slate-50/70 rounded-2xl border border-dashed border-slate-300 min-h-[260px] lg:min-h-[380px]">
                  <Eye className="w-10 h-10 mb-2.5 text-slate-300"/> 
                  <p className="text-sm font-medium text-slate-500">Pilih daftar pengajuan di sebelah kiri untuk meninjau dan memvalidasi.</p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card flex flex-col max-h-[78vh] overflow-hidden">
                  <div className="px-4 py-3 sm:px-5 border-b border-slate-100 bg-white shrink-0">
                    <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <Edit3 className="w-4 h-4 text-emerald-700"/> Edit &amp; Validasi Data
                    </h3>
                    <div className="flex items-start gap-2 mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5"/>
                      <span>Pastikan kolom unik (NIS/NIK) tidak bentrok dengan data santri yang sudah ada!</span>
                    </div>
                  </div>
                  
                  {/* Scrollable Form Area */}
                  <div className="overflow-y-auto flex-1 px-4 py-3.5 sm:px-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                      {REVIEW_FIELDS.map((field) => {
                        const val = editData[field.key] || '';
                        
                        return (
                          <div key={field.key} className={`flex flex-col ${field.key === 'catatan' || field.key === 'alamat_jalan' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
                            <label className="ui-label">
                              {field.label}
                            </label>
                            {field.key === 'catatan' ? (
                              <textarea
                                value={val}
                                onChange={(e) => handleEditChange(field.key, e.target.value)}
                                rows={2}
                                className="ui-input"
                              />
                            ) : field.key === 'jenis_kelamin' ? (
                              <select
                                value={val}
                                onChange={(e) => handleEditChange(field.key, e.target.value)}
                                className="ui-input"
                              >
                                <option value="Laki-laki">Laki-laki</option>
                                <option value="Perempuan">Perempuan</option>
                              </select>
                            ) : field.key === 'status' ? (
                              <select
                                value={val}
                                onChange={(e) => handleEditChange(field.key, e.target.value)}
                                className="ui-input"
                              >
                                <option value="Aktif">Aktif</option>
                                <option value="Alumni/Lulus">Alumni / Lulus</option>
                                <option value="Keluar/Pindah">Keluar/Pindah</option>
                              </select>
                            ) : field.key === 'tanggal_masuk' ? (
                              <IndoDateTimeInput
                                showCalendarIcon
                                value={getSafeDatetimeLocal(val)}
                                onChange={(e) => handleEditChange(field.key, e.target.value)}
                                className="ui-input"
                              />
                            ) : field.key.includes('tanggal') ? (
                              <IndoDateInput
                                showCalendarIcon
                                value={val}
                                onChange={(e) => handleEditChange(field.key, e.target.value)}
                                className="ui-input"
                              />
                            ) : (
                              <input
                                type="text"
                                value={val}
                                onChange={(e) => handleEditChange(field.key, e.target.value)}
                                className="ui-input"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Sticky Action Buttons Footer */}
                  <div className="ui-modal-footer justify-between">
                    <span className="text-[11px] font-medium text-slate-500">Periksa data sebelum menyetujui ke Buku Induk.</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <IconButton
                        disabled={isSubmitting}
                        onClick={handleReject}
                        label="Tolak Pengajuan"
                        icon={<XCircle className="w-4 h-4"/>}
                        variant="rose"
                        size="md"
                      />
                      <IconButton
                        disabled={isSubmitting}
                        onClick={handleApprove}
                        label={isSubmitting ? 'Menyimpan...' : 'Setujui & Simpan ke Buku Induk'}
                        icon={<CheckCircle className="w-4 h-4"/>}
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
    </div>
  );
}