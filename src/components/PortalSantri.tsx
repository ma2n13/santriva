import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import { db } from '../lib/firebasePerizinan';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { 
  User, CreditCard, Award, FileText, Save, CheckCircle2, 
  AlertTriangle, ShieldCheck, ShieldAlert, BookOpen, Edit, Camera, Clock, X,
  Receipt, MessageCircle, LogOut, RefreshCw,
  Check, Copy
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { IndoDateInput } from './common/IndoDateInput';
import { formatDateLongID, formatDateShortID } from '../utils/dateFormat';
import { parseDualCatatanPayload, sanitizeHtml } from '../utils/catatanFormat';
import { formatSantriStatus } from '../utils/statusFormat';
import { formatSantriName, normalizeName, findBestFuzzyMatch } from '../utils/nameFormat';
import { parseTagToKelasAndAsrama } from '../services/santriSyncService';
import { quotePostgrestValue, formatFriendlyError } from '../utils/security';
import { getLocalRecords, type KbmRecord } from '../services/kbmAbsensiService';
import WaliAttendanceCalendar from './portal/WaliAttendanceCalendar';
import WaliPengaduanTab from './portal/WaliPengaduanTab';

type PortalTab = 'profil' | 'keuangan' | 'kegiatan' | 'perizinan' | 'prestasi' | 'pengaduan';

export default function PortalSantri() {
  const { kode } = useParams<{ kode: string }>();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<PortalTab>(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['profil', 'keuangan', 'kegiatan', 'perizinan', 'prestasi', 'pengaduan'].includes(tabParam)) {
      return tabParam as PortalTab;
    }
    return 'profil';
  });

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [santri, setSantri] = useState<any>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  
  // Data Pembayaran & Tagihan (bayarSupabase)
  const [bills, setBills] = useState<any[]>([]);
  const [matchedBendahara, setMatchedBendahara] = useState<any[]>([]);
  const [kategoriFilter, setKategoriFilter] = useState<string>('Semua');

  // Data Kedisiplinan & Takziran
  const [logs, setLogs] = useState<any[]>([]);
  const [masterJenis, setMasterJenis] = useState<any[]>([]);
  const [kbmRecords, setKbmRecords] = useState<KbmRecord[]>([]);
  const [catatanList, setCatatanList] = useState<any[]>([]);
  const [prestasiList, setPrestasiList] = useState<any[]>([]);
  const [hasPendingRequest, setHasPendingRequest] = useState(false);

  // Data Perizinan Pulang
  const [perizinanLogs, setPerizinanLogs] = useState<any[]>([]);
  
  // Form Usulan Perubahan Data
  const [editForm, setEditForm] = useState<any>({});
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initForm = (data: any) => {
    setEditForm({
      nama_lengkap: data.nama_lengkap || '',
      tempat_lahir: data.tempat_lahir || '',
      tanggal_lahir: data.tanggal_lahir || '',
      jenis_kelamin: data.jenis_kelamin || 'Laki-laki',
      nama_ayah: data.nama_ayah || '',
      nama_ibu: data.nama_ibu || '',
      nama_wali: data.nama_wali || '',
      no_hp_wali: data.no_hp_wali || '',
      alamat_jalan: data.alamat_jalan || '',
      desa_kelurahan: data.desa_kelurahan || '',
      kecamatan: data.kecamatan || '',
      kabupaten_kota: data.kabupaten_kota || '',
      foto_profil: data.foto_profil || ''
    });
  };

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['profil', 'keuangan', 'kegiatan', 'perizinan', 'prestasi', 'pengaduan'].includes(tabParam)) {
      setActiveTab(tabParam as PortalTab);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!kode) { setLoading(false); return; }

    let active = true;
    const fetchPortalData = async () => {
      setLoading(true);
      setFetchError(null);
      try {
        let sData: any = null;
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        
        // 1. Cari di Buku Induk (Santriva Supabase)
        if (uuidRegex.test(kode)) {
          const { data, error } = await supabase.from('santri').select('*').eq('id', kode).maybeSingle();
          if (error) throw error;
          sData = data;
        }
        if (!sData) {
          const { data, error } = await supabase.from('santri').select('*').ilike('kode_unik', kode.trim()).maybeSingle();
          if (error) throw error;
          sData = data;
        }
        if (!sData) {
          const { data, error } = await supabase.from('santri').select('*').eq('nis', kode).maybeSingle();
          if (error) throw error;
          sData = data;
        }

        // 2. Jika belum ditemukan di Buku Induk, cari read-only di bayarSupabase santri (fallback link lama santri-bayar)
        let bayarSantriId: string | null = null;
        if (!sData) {
          const { data: bSantri } = await bayarSupabase.from('santri').select('*').eq('kode_unik', kode).maybeSingle();
          if (bSantri) {
            bayarSantriId = bSantri.id;
            let foundInMain: any = null;
            const { data: byId } = await supabase.from('santri').select('*').eq('id', bSantri.id).maybeSingle();
            if (byId) {
              foundInMain = byId;
            } else {
              const firstWord = (bSantri.name || '').trim().split(/\s+/)[0] || '';
              if (firstWord.length >= 2) {
                const { data: candidates } = await supabase
                  .from('santri')
                  .select('*')
                  .ilike('nama_lengkap', `%${firstWord}%`)
                  .limit(25);
                const norm = normalizeName(bSantri.name);
                foundInMain = (candidates || []).find(m => normalizeName(m.nama_lengkap) === norm) || 
                  findBestFuzzyMatch(bSantri.name, candidates || [], 'nama_lengkap');
              }
            }
            
            if (foundInMain) {
              // Tampilkan data utama (jangan tulis ke DB dari halaman publik read-only)
              sData = { ...foundInMain, kode_unik: foundInMain.kode_unik || bSantri.kode_unik };
            } else {
              const parsedTag = parseTagToKelasAndAsrama(bSantri.tag);
              sData = {
                id: bSantri.id,
                nama_lengkap: formatSantriName(bSantri.name),
                kelas: parsedTag.kelas,
                asrama: parsedTag.asrama,
                jenis_kelamin: parsedTag.jenis_kelamin || 'Laki-laki',
                no_hp_wali: bSantri.phone,
                status: 'Aktif',
                kode_unik: bSantri.kode_unik,
                status_sinkronisasi: 'Tersinkron'
              };
            }
          }
        }

        if (!active) return;
        if (!sData) {
          setSantri(null);
          return;
        }
        
        setSantri(sData);
        initForm(sData);

        // 3. Cek usulan perubahan santri yang masih menunggu (Pending, kecualikan pengaduan)
        const { count } = await supabase
          .from('pengajuan_santri')
          .select('*', { count: 'exact', head: true })
          .eq('santri_id', sData.id)
          .eq('status_pengajuan', 'Menunggu')
          .neq('jenis_pengajuan', 'Pengaduan');
        setHasPendingRequest((count || 0) > 0);

        // 4. Fetch Tagihan Riil dari Modul Pembayaran (bayarSupabase)
        try {
          let matchedBayarSantri: any = null;

          // A. Cari santri di bayarSupabase berdasarkan kode_unik yang sama (quoted aman)
          const kodeOrParts: string[] = [];
          if (sData.kode_unik) kodeOrParts.push(`kode_unik.eq.${quotePostgrestValue(sData.kode_unik)}`);
          if (kode && kode !== sData.kode_unik) kodeOrParts.push(`kode_unik.eq.${quotePostgrestValue(kode)}`);

          const { data: bByKode } = kodeOrParts.length > 0
            ? await bayarSupabase
                .from('santri')
                .select('id, kode_unik, name, tag')
                .or(kodeOrParts.join(','))
                .maybeSingle()
            : { data: null };

          if (bByKode) {
            matchedBayarSantri = bByKode;
          } else {
            // B. Cari kandidat santri di bayarSupabase bertarget (hindari full-table scan + tanpa write publik)
            const firstWord = String(sData.nama_lengkap || '').trim().split(/\s+/)[0] || '';
            const { data: candidateBayarList } = firstWord.length >= 2
              ? await bayarSupabase
                  .from('santri')
                  .select('id, kode_unik, name, tag')
                  .ilike('name', `%${firstWord}%`)
                  .limit(40)
              : { data: [] };

            if (candidateBayarList && candidateBayarList.length > 0) {
              matchedBayarSantri = findBestFuzzyMatch(sData.nama_lengkap, candidateBayarList, 'name');
            }
          }

          const targetSantriId = matchedBayarSantri?.id || bayarSantriId || sData.id;
          const { data: billsData } = await bayarSupabase
            .from('bills')
            .select('*')
            .eq('santri_id', targetSantriId)
            .order('created_at', { ascending: false });

          setBills(billsData || []);
        } catch (bErr) {
          console.warn("Gagal ambil tagihan bayarSupabase:", bErr);
        }

        // 5. Cocokkan Kontak Bendahara Pengampu Kelas Santri Ini
        try {
          const sKelas = (sData.kelas || '').toLowerCase();
          let allBendahara: any[] = [];

          const { data: bTable } = await bayarSupabase.from('bendahara').select('*');
          if (bTable) allBendahara = [...bTable];

          const { data: uRoles } = await bayarSupabase.from('user_roles').select('*').eq('role', 'bendahara');
          if (uRoles) {
            uRoles.forEach((ur: any) => {
              if (!allBendahara.some(b => (b.name || '').toLowerCase() === (ur.name || '').toLowerCase())) {
                allBendahara.push(ur);
              }
            });
          }

          if (allBendahara.length > 0) {
            const matches = allBendahara.filter((b: any) => {
              const bLabels = (b.labels || []).map((l: string) => l.toLowerCase().trim());
              return bLabels.some((l: string) => sKelas.includes(l) || l.includes(sKelas));
            });
            setMatchedBendahara(matches.length > 0 ? matches : allBendahara);
          }
        } catch (bendErr) {
          console.warn("Gagal ambil bendahara:", bendErr);
        }

        // 6. Fetch Log Kedisiplinan & Takziran (Seluruh Riwayat agar Kalender Bulanan Lengkap)
        const [{ data: logData }, { data: jenisData }] = await Promise.all([
          supabase
            .from('log_pelanggaran')
            .select('*, master_jenis(id, nama, tipe)')
            .eq('santri_id', sData.id)
            .order('tgl_melanggar', { ascending: false }),
          supabase
            .from('master_jenis')
            .select('*')
            .order('nama')
        ]);

        setLogs(logData || []);
        setMasterJenis(jenisData || []);

        // 6b. Fetch Absensi Sekolah / KBM (Jam ke-1 s/d 7) dari lokal & Supabase
        try {
          const mergedKbm = new Map<string, KbmRecord>();
          const localKbm = getLocalRecords();
          Object.values(localKbm).forEach(r => {
            if (r.santri_id === sData.id) {
              mergedKbm.set(r.id, r);
            }
          });

          const { data: remoteKbm, error: kbmErr } = await supabase
            .from('kbm_absensi')
            .select('*')
            .eq('santri_id', sData.id);

          if (!kbmErr && remoteKbm) {
            (remoteKbm as KbmRecord[]).forEach(r => {
              mergedKbm.set(r.id, r);
            });
          }

          setKbmRecords(Array.from(mergedKbm.values()));
        } catch (kbmLoadErr) {
          console.warn('Gagal memuat absensi KBM santri:', kbmLoadErr);
          setKbmRecords([]);
        }

        // 7. Fetch Catatan & Prestasi
        const { data: catData } = await supabase
          .from('santri_catatan')
          .select('*')
          .eq('santri_id', sData.id)
          .eq('tampil_ke_wali', true)
          .order('created_at', { ascending: false });
          
        let allNotes = catData || [];
        if (sData.catatan) {
          const parsedDirect = parseDualCatatanPayload(sData.catatan);
          if (parsedDirect.public && parsedDirect.public.replace(/<[^>]*>/g, '').trim()) {
            if (!allNotes.some(n => n.isi === parsedDirect.public)) {
              allNotes = [{ id: 'direct-note', isi: parsedDirect.public, created_at: sData.created_at, tampil_ke_wali: true }, ...allNotes];
            }
          }
        }
        setCatatanList(allNotes);

        const { data: presData } = await supabase
          .from('santri_prestasi')
          .select('*')
          .eq('santri_id', sData.id)
          .order('created_at', { ascending: false });
        setPrestasiList(presData || []);

        // 8. Fetch Riwayat Perizinan Pulang
        try {
          const q = query(
            collection(db, "logs"), 
            where("studentName", "==", formatSantriName(sData.nama_lengkap))
          );
          const snap = await getDocs(q);
          const pLogs: any[] = [];
          snap.forEach((d: any) => pLogs.push({ id: d.id, ...d.data() }));
          
          pLogs.sort((a, b) => new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime());
          setPerizinanLogs(pLogs);
        } catch (pErr) {
          console.warn("Gagal ambil perizinan logs:", pErr);
        }

      } catch (err: unknown) {
        if (!active) return;
        console.error("Gagal memuat portal:", err);
        setFetchError(formatFriendlyError(err, 'Gagal terhubung ke server Portal Santri. Periksa koneksi internet Anda lalu coba lagi.'));
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchPortalData();
    return () => { active = false; };
  }, [kode, retryTick]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 400; 
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;
        
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.7);
        setEditForm({ ...editForm, foto_profil: compressedBase64 });
      };
    };
  };

  const handleSubmitUsulan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!santri) return;
    setIsSaving(true);
    
    try {
      const sanitizedEditForm = {
        ...editForm,
        ...(editForm.nama_lengkap ? { nama_lengkap: formatSantriName(editForm.nama_lengkap) } : {})
      };
      const payload = {
        santri_id: santri.id,
        jenis_pengajuan: 'Update',
        status_pengajuan: 'Menunggu',
        data_pengajuan: sanitizedEditForm
      };

      const { error } = await supabase.from('pengajuan_santri').insert([payload]);
      if (error) throw error;
      
      setSavedSuccess(true);
      setHasPendingRequest(true);
      setIsEditing(false);
      setTimeout(() => setSavedSuccess(false), 5000);
    } catch (err: any) {
      alert('Gagal mengirim usulan: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(num);
  };

  const copyPortalLink = () => {
    const currentUrl = `${window.location.origin}/s/${santri?.kode_unik || kode}`;
    navigator.clipboard.writeText(currentUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    });
  };

  // Kalkulasi Keuangan
  const totalTagihan = bills.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
  const totalTerbayar = bills.reduce((acc, curr) => acc + (Number(curr.paid_amount) || 0), 0);
  const totalTunggakan = Math.max(0, totalTagihan - totalTerbayar);
  const hasTunggakan = totalTunggakan > 0;

  // Konfirmasi WA ke Bendahara Kelas Binaan
  const handleKonfirmasiWa = (billItem?: any) => {
    let targetPhone = '6285290133131';
    let bendaharaName = 'Ustadz Bendahara';

    if (matchedBendahara.length > 0) {
      const b = matchedBendahara[0];
      if (b.phone) {
        let cleaned = String(b.phone).replace(/\D/g, '');
        if (cleaned.startsWith('0')) cleaned = '62' + cleaned.substring(1);
        if (cleaned.startsWith('8')) cleaned = '62' + cleaned;
        targetPhone = cleaned;
      }
      bendaharaName = b.name || bendaharaName;
    }

    const nama = santri?.nama_lengkap || 'Santri';
    const kelas = santri?.kelas || 'Pondok';
    const nis = santri?.nis ? ` (NIS: ${santri.nis})` : '';

    let pesan = `Assalamu'alaikum Warahmatullahi Wabarakatuh, ${bendaharaName}.\n\nSaya wali santri dari:\nNama: *${nama}*${nis}\nKelas: *${kelas}*\n`;
    if (billItem) {
      const sisa = Math.max(0, (billItem.amount || 0) - (billItem.paid_amount || 0));
      pesan += `\nPerihal: Konfirmasi Pembayaran Tagihan *${billItem.title}*\nNominal: *${formatRupiah(billItem.amount)}*\nTerbayar: *${formatRupiah(billItem.paid_amount || 0)}*\nSisa Tagihan: *${formatRupiah(sisa)}*\n`;
    } else {
      pesan += `\nPerihal: Pengecekan & Pembayaran Syahriah / Tagihan Pondok\nTotal Tunggakan: *${formatRupiah(totalTunggakan)}*\n`;
    }
    pesan += `\nMohon petunjuk informasi rekening dan verifikasi pembayaran. Jazakumullah khair.`;

    window.open(`https://wa.me/${targetPhone}?text=${encodeURIComponent(pesan)}`, '_blank', 'noopener,noreferrer');
  };

  const kategoriOptions = ['Semua', ...Array.from(new Set(bills.map(t => t.title?.split(' ')[0]).filter(Boolean)))];
  const filteredBills = kategoriFilter === 'Semua'
    ? bills
    : bills.filter(t => t.title?.startsWith(kategoriFilter));

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4 font-sans" role="status" aria-live="polite">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-[3px] border-emerald-200 border-t-emerald-800 rounded-full animate-spin mx-auto" />
          <p className="text-emerald-950 text-sm font-bold tracking-wide">Menghubungkan ke Portal Santri Terpadu…</p>
        </div>
      </div>
    );
  }

  if (fetchError && !santri) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4 font-sans">
        <div className="bg-surface p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop max-w-md w-full text-center space-y-4 border border-rose-200/80 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8 text-rose-600" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 font-display">Kendala Koneksi Server</h2>
          <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">{fetchError}</p>
          <div className="flex flex-col items-center gap-2 pt-2">
            <IconButton
              onClick={() => setRetryTick(t => t + 1)}
              icon={<RefreshCw className="w-5 h-5" />}
              label="Coba Muat Ulang Portal"
              variant="emerald"
              size="lg"
            />
            <span className="text-xs font-bold text-slate-600">Ketuk untuk mencoba lagi</span>
          </div>
        </div>
      </div>
    );
  }

  if (!santri) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4 font-sans">
        <div className="bg-surface p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop max-w-md w-full text-center space-y-4 border border-slate-200/80 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8 text-amber-500" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-emerald-950 font-display">Akses Tidak Ditemukan</h2>
          <p className="text-slate-600 text-xs sm:text-sm leading-relaxed">
            Tautan santri tidak terdaftar atau terjadi pembaruan data. Mohon hubungi pihak pengurus pondok Daruttauhid Al-'Alawiyyah Jepara.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas pb-12 font-sans selection:bg-amber-200">
      
      {/* HEADER UTAMA: Identitas Pondok Elegan & Padat */}
      <div className="bg-gradient-to-b from-[#032219] via-[#043325] to-[#021812] text-white pt-8 pb-20 sm:pt-10 sm:pb-22 px-4 sm:px-6 shadow-2xl relative overflow-hidden border-b-4 border-amber-400">
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden opacity-25 pointer-events-none">
          <div className="absolute -top-20 -right-20 w-72 h-72 bg-amber-400 rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 left-10 w-48 h-48 bg-emerald-500 rounded-full blur-3xl"></div>
        </div>

        <div className="max-w-4xl mx-auto relative z-10 flex flex-col items-center text-center space-y-3">
          <div className="relative">
            <img 
              src="/logo.jpg" 
              alt="Logo Pondok Daruttauhid" 
              className="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl border-2 border-amber-400/90 shadow-[0_0_25px_rgba(251,191,36,0.35)] object-cover bg-white"
              onError={(e) => { e.currentTarget.style.display = 'none'; }} 
            />
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-300 bg-emerald-950/80 border border-emerald-700/60 px-3 py-1 rounded-full mb-1.5">
              Pondok Pesantren &amp; Madrasah
            </span>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight mb-0.5 text-white font-display">
              Daruttauhid Al-'Alawiyyah
            </h1>
            <p className="text-emerald-300/90 font-bold text-[11px] tracking-widest uppercase">
              Jepara &bull; Portal Santri Terpadu
            </p>
          </div>
        </div>
      </div>

      {/* KARTU PROFIL SANTRI TERPADU */}
      <div className="max-w-4xl mx-auto px-3 sm:px-6 -mt-12 relative z-20 mb-4">
        <div className="ui-card rounded-2xl sm:rounded-3xl shadow-pop p-4 sm:p-6 flex flex-col sm:flex-row items-center gap-4 sm:gap-5 backdrop-blur-xl">
          <div className="relative shrink-0">
            {santri.foto_profil ? (
              <img src={santri.foto_profil} alt="Foto Profil" className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-4 border-amber-200 shadow-md" />
            ) : (
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-tr from-emerald-800 to-emerald-600 text-white border-4 border-amber-200 flex items-center justify-center text-3xl font-black shadow-md">
                {(santri.nama_lengkap || '?').charAt(0).toUpperCase()}
              </div>
            )}
            <span className="absolute -bottom-1.5 -right-1.5 bg-amber-500 text-white p-1.5 rounded-xl shadow-md border-2 border-white">
              <ShieldCheck className="w-3.5 h-3.5" />
            </span>
          </div>
          
          <div className="text-center sm:text-left flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
              <span className="text-xs font-bold text-amber-700">Wali dari:</span>
              <span className="ui-badge ui-badge-emerald uppercase">
                {formatSantriStatus(santri.status)}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-emerald-950 leading-tight truncate">
              {formatSantriName(santri.nama_lengkap)}
            </h2>

            {/* Pill Labels: Kelas & Asrama */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 mt-2.5">
              <span className="bg-emerald-50 text-emerald-900 text-xs font-bold px-2.5 py-1 rounded-xl border border-emerald-200/80 tabular-nums">
                NIS: {santri.nis || '-'}
              </span>
              <span className="bg-emerald-800 text-white text-xs font-bold px-2.5 py-1 rounded-xl shadow-xs">
                {santri.kelas ? (santri.kelas.toLowerCase().startsWith('kelas') ? santri.kelas : `Kelas: ${santri.kelas}`) : 'Kelas: Belum Diatur'}
              </span>
              <span className="bg-amber-50 text-amber-900 text-xs font-bold px-2.5 py-1 rounded-xl border border-amber-200">
                {santri.asrama ? `Asrama: ${santri.asrama}` : 'Asrama: Belum Diatur'}
              </span>
            </div>
          </div>

          {/* Quick Copy Link Action */}
          <div className="shrink-0 flex sm:flex-col gap-2">
            <IconButton
              onClick={copyPortalLink}
              icon={copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              label={copiedLink ? 'Tautan Disalin!' : 'Salin Tautan Portal'}
              variant={copiedLink ? 'gradient-emerald' : 'gray'}
              size="sm"
            />
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-6">
        
        {/* NAVIGASI TAB TERPADU */}
        <div role="tablist" aria-label="Menu Portal Santri" className="bg-white/95 backdrop-blur-md rounded-2xl shadow-card p-1.5 flex items-center gap-1 overflow-x-auto scrollbar-none border border-slate-200/80 mb-4 sticky top-2.5 z-30">
          {[
            { id: 'profil', label: 'Data Santri', icon: User },
            { 
              id: 'keuangan', 
              label: 'Pembayaran', 
              icon: CreditCard, 
              badge: hasTunggakan ? 'Ada Tagihan' : (bills.length > 0 ? 'Lunas' : undefined),
              badgeType: hasTunggakan ? 'danger' : 'success'
            },
            { 
              id: 'kegiatan', 
              label: 'Kedisiplinan', 
              icon: BookOpen, 
              badge: logs.length ? String(logs.length) : undefined, 
              badgeType: 'neutral' 
            },
            { 
              id: 'perizinan', 
              label: 'Perizinan', 
              icon: LogOut,
              badge: perizinanLogs.length ? String(perizinanLogs.length) : undefined,
              badgeType: 'neutral'
            },
            { id: 'prestasi', label: 'Prestasi & Catatan', icon: Award },
            { id: 'pengaduan', label: 'Pengaduan', icon: ShieldAlert }
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id as PortalTab)}
                title={tab.label}
                className={`shrink-0 px-3.5 py-2.5 sm:px-4 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center transition-all select-none whitespace-nowrap gap-1.5 sm:gap-2 ${
                  isActive 
                    ? 'bg-emerald-800 text-white shadow-md shadow-emerald-950/20' 
                    : 'text-gray-600 hover:bg-emerald-50 hover:text-emerald-900 bg-transparent'
                }`}
              >
                <tab.icon className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap font-bold">
                  {tab.label}
                </span>
                {tab.badge ? (
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-black shrink-0 inline-flex items-center leading-none ${
                    tab.badgeType === 'danger'
                      ? 'bg-rose-500 text-white'
                      : tab.badgeType === 'success'
                      ? 'bg-emerald-200 text-emerald-900'
                      : (isActive ? 'bg-amber-400 text-emerald-950' : 'bg-gray-100 text-gray-700')
                  }`}>
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* NOTIFIKASI SUKSES PENGIRIMAN USULAN */}
        {savedSuccess && (
          <div className="mb-6 bg-emerald-50 border border-emerald-200 text-emerald-900 p-4 rounded-2xl text-sm font-bold flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 shadow-sm">
            <div className="bg-emerald-100 p-2 rounded-full"><CheckCircle2 className="w-5 h-5 text-emerald-700" /></div>
            Alhamdulillah, usulan perubahan data telah berhasil dikirim dan menunggu verifikasi Admin.
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 1: DATA SANTRI & USULAN PERUBAHAN WALI               */}
        {/* ========================================================= */}
        {activeTab === 'profil' && (
          <div className="space-y-4 animate-in fade-in duration-300">
            {!isEditing ? (
              <div className="ui-card p-4 sm:p-6 space-y-4">
                <div className="flex justify-between items-start border-b border-slate-100 pb-3.5">
                  <div>
                    <h3 className="text-lg font-black text-emerald-950 font-display">Data Administrasi Santri</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Data pokok santri terpusat di Buku Induk Pondok &amp; Madrasah</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Nama Lengkap</p><p className="font-extrabold text-slate-900 text-sm">{formatSantriName(santri.nama_lengkap)}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">NIS / NISN</p><p className="font-bold text-slate-800 text-xs sm:text-sm tabular-nums">{santri.nis || '-'} / {santri.nisn || '-'}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Tempat, Tanggal Lahir</p><p className="font-bold text-slate-800 text-xs sm:text-sm tabular-nums">{santri.tempat_lahir || '-'}, {santri.tanggal_lahir ? formatDateShortID(santri.tanggal_lahir) : '-'}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Jenis Kelamin</p><p className="font-bold text-slate-800 text-xs sm:text-sm">{santri.jenis_kelamin || 'Laki-laki'}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Kelas Binaan</p><p className="font-bold text-emerald-800 text-xs sm:text-sm">{santri.kelas || 'Belum Ditentukan'}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Asrama / Kamar</p><p className="font-bold text-amber-800 text-xs sm:text-sm">{santri.asrama || 'Belum Ditentukan'}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Nama Orang Tua</p><p className="font-bold text-slate-800 text-xs sm:text-sm">Ayah: {santri.nama_ayah || '-'} <br/>Ibu: {santri.nama_ibu || '-'}</p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Wali &amp; Kontak WhatsApp</p><p className="font-bold text-slate-800 text-xs sm:text-sm">{santri.nama_wali || 'Wali Santri'}<br/><span className="text-emerald-700 font-extrabold tabular-nums">{santri.no_hp_wali || 'Belum ada nomor WA'}</span></p></div>
                  <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100 sm:col-span-2 lg:col-span-3"><p className="text-slate-500 text-[10.5px] font-bold uppercase tracking-wider mb-0.5">Alamat Rumah Lengkap</p><p className="font-bold text-slate-800 text-xs sm:text-sm leading-relaxed">{santri.alamat_jalan || '-'}, {santri.desa_kelurahan || ''}, Kec. {santri.kecamatan || ''}, {santri.kabupaten_kota || ''}</p></div>
                </div>

                <div className="pt-4 border-t border-slate-100">
                  {hasPendingRequest ? (
                    <div className="bg-amber-50 text-amber-900 p-3.5 rounded-xl flex items-center justify-between text-xs sm:text-sm border border-amber-200">
                      <div className="flex items-center gap-2.5">
                        <Clock className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
                        <span className="font-bold">Usulan perbaikan data Anda sedang dalam antrean verifikasi pengurus.</span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500 font-medium">Ada data yang perlu diperbaiki? Ajukan koreksi ke Admin.</span>
                      <IconButton 
                        onClick={() => setIsEditing(true)} 
                        icon={<Edit className="w-4 h-4"/>}
                        label="Ajukan Koreksi / Perbarui Data"
                        variant="emerald"
                        size="md"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* FORM USULAN PERBAIKAN DATA WALI */
              <form onSubmit={handleSubmitUsulan} className="ui-card border-amber-200 p-4 sm:p-6 space-y-4">
                <div className="flex justify-between items-start border-b border-slate-100 pb-3.5">
                  <div>
                    <h3 className="text-lg font-black text-emerald-950 flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-amber-500" /> Form Usulan Koreksi Data
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Perubahan akan langsung ditinjau oleh Admin Buku Induk Pondok.</p>
                  </div>
                  <IconButton 
                    type="button" 
                    onClick={() => { setIsEditing(false); initForm(santri); }} 
                    icon={<X className="w-4 h-4"/>}
                    label="Tutup"
                    variant="ghost"
                    size="sm"
                  />
                </div>

                {/* Upload Foto Profil Ringan */}
                <div className="flex flex-col sm:flex-row items-center gap-4 bg-amber-50/40 p-4 rounded-2xl border border-amber-200/60">
                  <div className="relative group cursor-pointer shrink-0" onClick={() => fileInputRef.current?.click()}>
                     {editForm.foto_profil ? (
                        <img src={editForm.foto_profil} alt="Preview" className="w-20 h-20 rounded-2xl object-cover border-4 border-white shadow-md group-hover:opacity-80 transition-opacity" />
                     ) : (
                        <div className="w-20 h-20 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center border-4 border-white shadow-md group-hover:bg-emerald-200 transition-colors">
                          <Camera className="w-7 h-7" />
                        </div>
                     )}
                     <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                       <Camera className="w-5 h-5 text-white" />
                     </div>
                  </div>
                  <div className="text-center sm:text-left">
                    <h4 className="font-bold text-emerald-950 text-sm">Foto Profil Santri</h4>
                    <p className="text-xs text-slate-500 mt-0.5 mb-2.5">Foto santri otomatis dikompres agar hemat kuota.</p>
                    <input type="file" id="foto_profil" accept="image/*" ref={fileInputRef} onChange={handlePhotoUpload} className="hidden" />
                    <IconButton 
                      type="button" 
                      onClick={() => fileInputRef.current?.click()} 
                      icon={<Camera className="w-4 h-4"/>}
                      label="Pilih Foto Baru"
                      variant="emerald"
                      size="sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="ui-label uppercase">Nama Lengkap Sesuai KK <span className="text-rose-500">*</span></label>
                    <input required type="text" value={editForm.nama_lengkap} onChange={e => setEditForm({...editForm, nama_lengkap: e.target.value})} className="ui-input" />
                  </div>
                  <div>
                    <label className="ui-label uppercase">Tempat Lahir</label>
                    <input type="text" value={editForm.tempat_lahir} onChange={e => setEditForm({...editForm, tempat_lahir: e.target.value})} className="ui-input" />
                  </div>
                  <div>
                    <label className="ui-label uppercase">Tanggal Lahir (DD/MM/YYYY)</label>
                    <IndoDateInput showCalendarIcon value={editForm.tanggal_lahir} onChange={e => setEditForm({...editForm, tanggal_lahir: e.target.value})} className="ui-input" />
                  </div>
                  <div>
                    <label className="ui-label uppercase">Nama Wali Utama</label>
                    <input type="text" value={editForm.nama_wali} onChange={e => setEditForm({...editForm, nama_wali: e.target.value})} className="ui-input" />
                  </div>
                  <div>
                    <label className="ui-label uppercase">No. WhatsApp Wali</label>
                    <input type="tel" inputMode="tel" value={editForm.no_hp_wali} onChange={e => setEditForm({...editForm, no_hp_wali: e.target.value})} className="ui-input tabular-nums" placeholder="08xxxxxxxxxx" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="ui-label uppercase">Alamat Rumah Lengkap</label>
                    <input required type="text" value={editForm.alamat_jalan} onChange={e => setEditForm({...editForm, alamat_jalan: e.target.value})} className="ui-input" placeholder="Dusun / RT / RW / Jalan" />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <IconButton 
                    type="button" 
                    onClick={() => { setIsEditing(false); initForm(santri); }} 
                    icon={<X className="w-4 h-4" />}
                    label="Batalkan"
                    variant="gray"
                  />
                  <IconButton 
                    type="submit" 
                    disabled={isSaving} 
                    icon={<Save className="w-4 h-4" />}
                    label={isSaving ? 'Mengirim...' : 'Kirim Usulan Koreksi'}
                    variant="emerald"
                  />
                </div>
              </form>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: KEUANGAN & PEMBAYARAN (Terintegrasi bayarSupabase) */}
        {/* ========================================================= */}
        {activeTab === 'keuangan' && (
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* Kartu Ringkasan Metrik Keuangan */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="ui-card p-4">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Total Kewajiban</span>
                <p className="text-lg sm:text-xl font-black text-slate-900 mt-1 tabular-nums">{formatRupiah(totalTagihan)}</p>
                <span className="text-[10.5px] text-slate-500 font-semibold">{bills.length} Pos Tagihan Terdata</span>
              </div>
              <div className="ui-card p-4 border-emerald-200 bg-emerald-50/35">
                <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">Sudah Dibayar</span>
                <p className="text-lg sm:text-xl font-black text-emerald-700 mt-1 tabular-nums">{formatRupiah(totalTerbayar)}</p>
                <span className="text-[10.5px] text-emerald-600 font-semibold">Tercatat di Kas Pondok</span>
              </div>
              <div className={`ui-card p-4 ${hasTunggakan ? 'bg-rose-50/50 border-rose-200' : 'bg-emerald-50/50 border-emerald-200'}`}>
                <span className={`text-[11px] font-bold uppercase tracking-wide ${hasTunggakan ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {hasTunggakan ? 'Sisa Tunggakan' : 'Status Tagihan'}
                </span>
                <p className={`text-lg sm:text-xl font-black mt-1 tabular-nums ${hasTunggakan ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {hasTunggakan ? formatRupiah(totalTunggakan) : 'Alhamdulillah Lunas'}
                </p>
                <span className="text-[10.5px] text-slate-500 font-semibold">
                  {hasTunggakan ? 'Perlu Diselesaikan' : 'Semua Tagihan Tertib'}
                </span>
              </div>
            </div>

            {/* Banner Kontak Bendahara Kelas Binaan */}
            <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-[#021812] text-white p-4 sm:p-5 rounded-2xl shadow-md border border-emerald-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold bg-amber-400 text-emerald-950 px-2 py-0.5 rounded uppercase">
                    Bendahara Pengampu
                  </span>
                  <p className="font-extrabold text-sm text-white">
                    {matchedBendahara[0]?.name || 'Ustadz Fahrudin (Bendahara)'}
                  </p>
                </div>
                <p className="text-xs text-emerald-200/85">
                  Untuk konfirmasi transfer, pertanyaan rincian SPP, atau keringanan biaya, silakan hubungi langsung bendahara kelas ananda.
                </p>
              </div>

              <IconButton
                onClick={() => handleKonfirmasiWa()}
                icon={<MessageCircle className="w-4 h-4" />}
                label="Hubungi Bendahara via WhatsApp"
                variant="whatsapp"
                size="md"
              />
            </div>

            {/* Daftar Tagihan */}
            <div className="ui-card p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3.5">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-emerald-950 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-emerald-700" />
                    Rincian Pos Tagihan &amp; Riwayat
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Daftar kewajiban syahriyah, seragam, kitab, dan kegiatan</p>
                </div>

                {kategoriOptions.length > 2 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-bold">Filter:</span>
                    <select
                      value={kategoriFilter}
                      onChange={e => setKategoriFilter(e.target.value)}
                      aria-label="Filter kategori tagihan"
                      className="ui-input !w-auto !py-1.5 text-xs font-bold"
                    >
                      {kategoriOptions.map(k => <option key={k} value={k}>{k}</option>)}
                    </select>
                  </div>
                )}
              </div>

              {filteredBills.length === 0 ? (
                <div className="ui-empty bg-emerald-50/30 rounded-2xl border border-dashed border-emerald-200">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 opacity-80" />
                  <p className="font-extrabold text-emerald-950 text-sm">Tidak Ada Tagihan Aktif</p>
                  <p className="text-xs text-slate-500">Seluruh tagihan ananda saat ini telah tercatat tertib.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredBills.map((b: any) => {
                    const amount = Number(b.amount) || 0;
                    const paid = Number(b.paid_amount) || 0;
                    const sisa = Math.max(0, amount - paid);
                    const isLunas = sisa === 0 && amount > 0;
                    const isCicil = paid > 0 && sisa > 0;

                    return (
                      <div
                        key={b.id}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 ${
                          isLunas 
                            ? 'bg-emerald-50/40 border-emerald-200' 
                            : isCicil 
                            ? 'bg-amber-50/40 border-amber-200' 
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`ui-badge ${
                              isLunas 
                                ? 'ui-badge-emerald' 
                                : isCicil 
                                ? 'ui-badge-amber' 
                                : 'ui-badge-rose'
                            }`}>
                              {isLunas ? 'Lunas' : isCicil ? 'Cicilan' : 'Belum Bayar'}
                            </span>
                            <h4 className="font-extrabold text-sm text-slate-900">{b.title}</h4>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-semibold pt-0.5 tabular-nums">
                            <span>Nominal: <strong className="text-slate-900 font-bold">{formatRupiah(amount)}</strong></span>
                            <span>Terbayar: <strong className="text-emerald-700 font-bold">{formatRupiah(paid)}</strong></span>
                            {sisa > 0 && (
                              <span>Sisa: <strong className="text-rose-600 font-black">{formatRupiah(sisa)}</strong></span>
                            )}
                          </div>
                        </div>

                        {!isLunas && (
                          <IconButton
                            onClick={() => handleKonfirmasiWa(b)}
                            icon={<MessageCircle className="w-3.5 h-3.5" />}
                            label="Konfirmasi Pembayaran via WhatsApp"
                            variant="whatsapp"
                            size="sm"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: KEDISIPLINAN & TAKZIRAN (KALENDER ABSENSI)         */}
        {/* ========================================================= */}
        {activeTab === 'kegiatan' && (
          <WaliAttendanceCalendar
            santri={santri}
            logs={logs}
            masterJenis={masterJenis}
            kbmRecords={kbmRecords}
          />
        )}

        {/* ========================================================= */}
        {/* TAB 4: PERIZINAN PULANG SANTRI                            */}
        {/* ========================================================= */}
        {activeTab === 'perizinan' && (
          <div className="ui-card p-4 sm:p-6 animate-in fade-in duration-300 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-3.5">
              <div>
                <h3 className="text-lg font-black text-emerald-950">Riwayat Perizinan Pulang</h3>
                <p className="text-xs text-slate-500 mt-0.5">Catatan izin keluar/pulang pondok dan ketertiban waktu kembali</p>
              </div>
              <span className="ui-badge ui-badge-emerald">
                {perizinanLogs.length} Riwayat Izin
              </span>
            </div>

            {perizinanLogs.length === 0 ? (
              <div className="ui-empty bg-emerald-50/30 rounded-2xl border border-dashed border-emerald-200">
                <LogOut className="w-10 h-10 text-emerald-600 rotate-180 opacity-70" />
                <p className="font-black text-emerald-950 text-sm">Belum Ada Riwayat Perizinan</p>
                <p className="text-xs text-slate-500">Ananda menetap tertib di asrama pondok pesantren.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {perizinanLogs.map((pLog: any) => {
                  const hasReturned = !!pLog.actualReturnDate;
                  const endDay = String(pLog.endDate || '').slice(0, 10);
                  const returnDay = String(pLog.actualReturnDate || '').slice(0, 10);
                  const nowLocal = new Date();
                  const todayDay = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
                  const isLate = endDay
                    ? (hasReturned ? returnDay > endDay : todayDay > endDay)
                    : false;

                  return (
                    <div key={pLog.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white transition-all space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`ui-badge ${
                          hasReturned 
                            ? (isLate ? 'ui-badge-amber' : 'ui-badge-emerald')
                            : 'ui-badge-sky'
                        }`}>
                          {hasReturned ? (isLate ? 'Kembali (Terlambat)' : 'Kembali (Tepat Waktu)') : 'Sedang Izin Pulang'}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          Dicatat: {pLog.createdBy || 'Pengurus'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs pt-0.5 tabular-nums">
                        <div>
                          <p className="text-slate-400 font-bold uppercase text-[10px]">Tanggal Keluar</p>
                          <p className="font-extrabold text-slate-800">{pLog.startDate ? formatDateShortID(pLog.startDate) : '-'}</p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-bold uppercase text-[10px]">Rencana Kembali</p>
                          <p className="font-extrabold text-slate-800">{pLog.endDate ? formatDateShortID(pLog.endDate) : '-'}</p>
                        </div>
                        <div>
                          <p className="text-slate-400 font-bold uppercase text-[10px]">Realisasi Kembali</p>
                          <p className="font-extrabold text-emerald-800">{pLog.actualReturnDate ? formatDateShortID(pLog.actualReturnDate) : 'Masih di Rumah'}</p>
                        </div>
                      </div>

                      {pLog.reason && (
                        <p className="text-xs text-slate-600 italic bg-white p-2 rounded-lg border border-slate-100">
                          Keperluan: "{pLog.reason}"
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 5: PRESTASI & CATATAN KHUSUS                          */}
        {/* ========================================================= */}
        {activeTab === 'prestasi' && (
          <div className="ui-card p-4 sm:p-6 animate-in fade-in duration-300 space-y-4">
            <div className="border-b border-slate-100 pb-3.5">
              <h3 className="text-lg font-black text-emerald-950">Prestasi &amp; Catatan Khusus</h3>
              <p className="text-xs text-slate-500 mt-0.5">Penghargaan, capaian hafalan, dan catatan pembina untuk ananda</p>
            </div>

            {/* PRESTASI */}
            <div>
              <h4 className="font-extrabold text-xs sm:text-sm text-emerald-900 uppercase tracking-wide mb-2.5 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" /> Prestasi &amp; Penghargaan
              </h4>
              {prestasiList.length === 0 ? (
                <div className="p-5 bg-slate-50 rounded-2xl text-center text-xs text-slate-500 italic border border-slate-100">
                  Belum ada catatan prestasi yang dicatat sistem.
                </div>
              ) : (
                <div className="space-y-2">
                  {prestasiList.map((pr: any) => (
                    <div key={pr.id} className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 flex items-center gap-2.5">
                      <Award className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="font-extrabold text-xs sm:text-sm text-amber-950">{pr.prestasi}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* CATATAN PEMBINA */}
            <div className="pt-3.5 border-t border-slate-100">
              <h4 className="font-extrabold text-xs sm:text-sm text-emerald-900 uppercase tracking-wide mb-2.5 flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" /> Catatan Pembina
              </h4>
              {catatanList.length === 0 ? (
                <div className="p-5 bg-slate-50 rounded-2xl text-center text-xs text-slate-500 italic border border-slate-100">
                  Belum ada catatan khusus dari pembina asrama.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {catatanList.map((c: any) => (
                    <div key={c.id} className="p-3.5 bg-emerald-50/40 rounded-xl border border-emerald-200">
                      <div className="text-xs text-slate-700 leading-relaxed font-medium rich-text-display" dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.isi) }} />
                      <span className="text-[10.5px] text-slate-400 block mt-1.5 font-bold tabular-nums">
                        {formatDateShortID(c.created_at)} ({formatDateLongID(c.created_at)})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: PENGADUAN WALI SANTRI */}
        {activeTab === 'pengaduan' && (
          <WaliPengaduanTab santri={santri} />
        )}

      </div>
    </div>
  );
}