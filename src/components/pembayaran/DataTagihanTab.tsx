import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { supabase } from '../../lib/supabase';
import { 
  Plus, Trash2, Search, X, CheckCircle, Wallet, CalendarDays, 
  AlertTriangle, Filter, ChevronDown, Loader2, Send, Download, Copy,
  ArrowUpDown
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { IconButton } from '../common/IconButton';
import {
  parseActiveTags,
  sortLabels,
  hasActiveRealLabel,
  isSantriEligibleForPembayaran
} from '../../services/labelService';
import { sanitizeSpreadsheetCell, formatFriendlyError } from '../../utils/security';
import { useModalA11y } from '../../hooks/useModalA11y';

const WhatsAppIcon = ({ size = 20, className = "" }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
  </svg>
);

const formatNumber = (num: any) => {
  if (!num) return '';
  const cleanNum = num.toString().replace(/\D/g, '');
  return cleanNum.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

const unformatNumber = (str: any) => {
  if (!str) return 0;
  return parseInt(str.toString().replace(/\./g, ''), 10) || 0;
};

const sendWhatsApp = async (phone: string, message: string) => {
  if (!phone) return false;
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) cleaned = '62' + cleaned.substring(1);
  if (cleaned.startsWith('8')) cleaned = '62' + cleaned;
  if (!cleaned.startsWith('62')) return false;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) {
      alert('Sesi login tidak ditemukan. Silakan masuk kembali sebelum mengirim WA.');
      return false;
    }

    const response = await fetch('/api/send-wa', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ target: cleaned, message }),
    });

    const result = await response.json().catch(() => ({}));
    if (response.ok && result.status === true) return true;

    alert(`Gagal kirim WA ke ${cleaned}\nAlasan: ${result.reason || result.detail || `HTTP ${response.status}`}`);
    return false;
  } catch (error) {
    alert(formatFriendlyError(error, `Gagal menghubungi gateway WhatsApp untuk nomor ${cleaned}.`));
    return false;
  }
};

export default function DataTagihanTab({ onSwitchToSantri }: { onSwitchToSantri?: (name?: string) => void }) {
  const location = useLocation();

  const [bills, setBills] = useState<any[]>([]);
  const [santri, setSantri] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [labelRevision, setLabelRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]); 
  const [expandedNames, setExpandedNames] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<'name_asc' | 'name_desc' | 'arrears_desc' | 'arrears_asc'>('arrears_desc');
  const [onlyUnpaid, setOnlyUnpaid] = useState<boolean>(false);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isWAModalOpen, setIsWAModalOpen] = useState(false);
  const [partialPayModal, setPartialPayModal] = useState<{
    isOpen: boolean;
    billId: string | null;
    currentPaid: number;
    amount: number;
    input: string;
  }>({ isOpen: false, billId: null, currentPaid: 0, amount: 0, input: '' });
  
  const [targetType, setTargetType] = useState<'semua' | 'label' | 'individu'>('semua'); 
  const [targetLabels, setTargetLabels] = useState<string[]>([]);
  const [targetSantriIds, setTargetSantriIds] = useState<string[]>([]);
  const [billData, setBillData] = useState({ title: '', amount: '' });
  
  const [searchSantriIndividu, setSearchSantriIndividu] = useState('');
  const [scheduledMonths, setScheduledMonths] = useState<string[]>([]);
  const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());
  const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  const [isBlasting, setIsBlasting] = useState(false);
  const [blastProgress, setBlastProgress] = useState({ current: 0, total: 0, status: '' });
  const stopBlastRef = useRef(false);
  const [isCreatingBills, setIsCreatingBills] = useState(false);
  const [isSavingPartialPay, setIsSavingPartialPay] = useState(false);

  // Hentikan antrean WA blast otomatis saat komponen unmount
  useEffect(() => {
    return () => {
      stopBlastRef.current = true;
    };
  }, []);

  const { dialogProps: partialPayDialogProps } = useModalA11y(partialPayModal.isOpen, () => {
    if (!isSavingPartialPay) setPartialPayModal(prev => ({ ...prev, isOpen: false }));
  });
  const { dialogProps: waModalDialogProps } = useModalA11y(isWAModalOpen, () => setIsWAModalOpen(false));
  const { dialogProps: addBillDialogProps } = useModalA11y(isModalOpen, () => {
    if (!isCreatingBills) setIsModalOpen(false);
  });

  const parseTags = (tagString?: string): string[] => {
    return parseActiveTags(tagString);
  };

  const fetchData = async (searchParam?: string) => {
    try {
      const pageSize = 1000;
      const allBills: any[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data: pageData, error: bErr } = await bayarSupabase
          .from('bills')
          .select('*, santri(name, tag, phone, kode_unik)')
          .order('created_at', { ascending: false })
          .range(from, from + pageSize - 1);
        if (bErr) throw bErr;
        if (!pageData || pageData.length === 0) break;
        allBills.push(...pageData);
        if (pageData.length < pageSize) break;
      }
      setBills(allBills);

      const allSantri: any[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data: sPage, error: sErr } = await bayarSupabase
          .from('santri')
          .select('*')
          .order('name', { ascending: true })
          .range(from, from + pageSize - 1);
        if (sErr) throw sErr;
        if (!sPage || sPage.length === 0) break;
        allSantri.push(...sPage);
        if (sPage.length < pageSize) break;
      }
      setSantri(allSantri);

      const { data: tData } = await bayarSupabase.from('tagihan_rutin').select('*').order('title', { ascending: true });
      setTemplates(tData || []);
      setLabelRevision(v => v + 1);
      
      if (searchParam) {
        setSelectedLabels([]);
      }
    } catch (error) { 
      console.error(error);
      alert(formatFriendlyError(error, 'Gagal memuat data tagihan pembayaran.'));
    }
  };

  const processBlastQueue = async (targetsRaw: any[]) => {
    const targets = targetsRaw.filter(t => t.santri && t.santri.phone && t.santri.phone.length > 8);
    if (targets.length === 0) return alert('Tidak ada target valid yang memiliki nomor WhatsApp.');

    setIsBlasting(true);
    stopBlastRef.current = false;
    setBlastProgress({ current: 0, total: targets.length, status: 'Memulai antrean...' });

    for (let i = 0; i < targets.length; i++) {
      if (stopBlastRef.current) break;

      const item = targets[i];
      const santriInfo = item.santri;
      
      const allBillsForSantri = bills.filter(b => b.santri_id === item.santri_id);
      let totalTunggakan = allBillsForSantri.reduce((acc, b) => acc + (b.amount - b.paid_amount), 0);
      if (!item.id) totalTunggakan += (item.amount - item.paid_amount);
      
      const sisaTagihanItem = item.amount - item.paid_amount;
      const baseUrl = window.location.origin;
      
      const message = item.title
        ? `Assalamu'alaikum wr. wb.\nBapak/Ibu Wali Santri *${santriInfo.name}*\n\nDengan hormat kami sampaikan bahwa saat ini terdapat tagihan *${item.title}* sebesar *Rp${sisaTagihanItem.toLocaleString('id-ID')}*. Adapun total tunggakan yang perlu dilunasi adalah sebesar *Rp${totalTunggakan.toLocaleString('id-ID')}*.\n\nRincian tagihan dapat dilihat melalui link Portal Santri berikut:\n${baseUrl}/s/${santriInfo.kode_unik}?tab=keuangan\n\n_Mohon simpan nomor ini agar link dapat dibuka._\n\nTerima kasih atas perhatian dan kerja samanya.\nWassalamu'alaikum wr. wb.`
        : `Assalamu'alaikum wr. wb.\nBapak/Ibu Wali Santri *${santriInfo.name}*\n\nDengan hormat kami sampaikan bahwa saat ini terdapat total tunggakan tagihan yang perlu dilunasi sebesar *Rp${totalTunggakan.toLocaleString('id-ID')}*.\n\nRincian tagihan dapat dilihat melalui link Portal Santri berikut:\n${baseUrl}/s/${santriInfo.kode_unik}?tab=keuangan\n\n_Mohon simpan nomor ini agar link dapat dibuka._\n\nTerima kasih atas perhatian dan kerja samanya.\nWassalamu'alaikum wr. wb.`;

      setBlastProgress(p => ({ ...p, current: i + 1, status: `Mengirim ke ${santriInfo.name}...` }));
      await sendWhatsApp(santriInfo.phone, message);

      if (i < targets.length - 1) {
        const delayMin = 15;
        const delayMax = 35;
        const randomDelay = Math.floor(Math.random() * (delayMax - delayMin + 1)) + delayMin;

        setBlastProgress(p => ({ ...p, status: `Menunggu jeda acak ${randomDelay} detik (Anti-Blokir)...` }));
        for (let s = randomDelay; s > 0; s--) {
          if (stopBlastRef.current) break;
          setBlastProgress(p => ({ ...p, status: `Jeda acak: ${s} detik tersisa...` }));
          await new Promise(r => setTimeout(r, 1000));
        }
      }
    }
    setIsBlasting(false);
    alert('Proses pengiriman WhatsApp selesai!');
    fetchData();
  };

  const autoGenerateBills = async () => {
    try {
      const { data: tData } = await bayarSupabase.from('tagihan_rutin').select('*');
      if (!tData || tData.length === 0) return;
      const currentMonthStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
      
      for (const t of tData) {
        const ungenerated = (t.scheduled_months || []).filter((m: string) => m <= currentMonthStr && !(t.generated_months || []).includes(m));
        if (ungenerated.length > 0) {
          const allSantri: any[] = [];
          for (let from = 0; ; from += 1000) {
            const { data: page } = await bayarSupabase.from('santri').select('*').range(from, from + 999);
            if (!page || page.length === 0) break;
            allSantri.push(...page);
            if (page.length < 1000) break;
          }
          const tLabels = t.target_label ? parseActiveTags(t.target_label) : [];
          
          for (const m of ungenerated) {
            const targets = t.target_type === 'semua' 
              ? allSantri.filter((s: any) => hasActiveRealLabel(s.tag))
              : t.target_type === 'label' 
                ? allSantri.filter((s: any) => {
                    const sTags = parseTags(s.tag);
                    return tLabels.length === 0 ? sTags.length > 0 : tLabels.some((l: string) => sTags.includes(l));
                  }) 
                : allSantri.filter((s: any) => (t.target_santri_ids || []).includes(s.id));
            
            const dateObj = new Date(m + '-01');
            const monthName = dateObj.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
            
            const generatedTitle = `${t.title} ${monthName}`;
            const newBills = targets.map((s: any) => ({ santri_id: s.id, title: generatedTitle, amount: t.amount, paid_amount: 0 }));
            
            if (newBills.length > 0) {
              await bayarSupabase.from('bills').insert(newBills);
              if (window.confirm(`Tagihan otomatis "${generatedTitle}" berhasil dibuat. Kirim WA ke ${targets.length} santri sekarang? (Jeda acak anti-blokir)`)) {
                processBlastQueue(newBills.map((b: any, i: number) => ({ ...b, santri: targets[i] })));
              }
            }
          }
          await bayarSupabase.from('tagihan_rutin').update({ generated_months: [...(t.generated_months || []), ...ungenerated] }).eq('id', t.id);
        }
      }
    } catch (e) { 
      console.error(e); 
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const searchParam = params.get('search');
    
    if (searchParam) {
      setSearchQuery(searchParam);
      setSelectedLabels([]); 
      setExpandedNames(prev => ({ ...prev, [searchParam]: true })); 
    }

    const initData = async () => {
      setLoading(true);
      await autoGenerateBills(); 
      await fetchData(searchParam || undefined); 
      setLoading(false);
    };
    initData();

    const handleLabelsUpdated = () => {
      setLabelRevision(v => v + 1);
      fetchData();
    };
    window.addEventListener('santriva_labels_updated', handleLabelsUpdated);
    return () => {
      window.removeEventListener('santriva_labels_updated', handleLabelsUpdated);
    };
  }, [location.search]);

  // Peta total tunggakan per santri untuk aturan visibilitas modul Pembayaran
  const unpaidBySantriId = useMemo(() => {
    const map = new Map<string, number>();
    bills.forEach(b => {
      const sisa = Math.max(0, Number(b.amount || 0) - Number(b.paid_amount || 0));
      if (sisa > 0 && b.santri_id) {
        map.set(b.santri_id, (map.get(b.santri_id) || 0) + sisa);
      }
    });
    return map;
  }, [bills]);

  // Hanya tampilkan santri yang mempunyai label aktif ATAU tidak punya label tapi masih punya tunggakan
  const eligibleSantri = useMemo(() => {
    void labelRevision;
    return santri.filter(s =>
      isSantriEligibleForPembayaran(s.tag, unpaidBySantriId.get(s.id) || 0)
    );
  }, [santri, unpaidBySantriId, labelRevision]);

  const eligibleBills = useMemo(() => {
    void labelRevision;
    return bills.filter(b =>
      isSantriEligibleForPembayaran(b.santri?.tag, unpaidBySantriId.get(b.santri_id) || 0)
    );
  }, [bills, unpaidBySantriId, labelRevision]);

  const getTargetedSantri = () => {
    if (targetType === 'semua') return eligibleSantri;
    if (targetType === 'label') {
      return eligibleSantri.filter(s => {
        const sTags = parseTags(s.tag);
        return targetLabels.length === 0 || targetLabels.some(l => sTags.includes(l));
      });
    }
    return eligibleSantri.filter(s => targetSantriIds.includes(s.id));
  };

  const resetTargetForm = () => {
    setTargetType('semua');
    setTargetLabels([]);
    setTargetSantriIds([]);
    setSearchSantriIndividu('');
    setBillData({ title: '', amount: '' });
    setScheduledMonths([]);
    setCalendarYear(new Date().getFullYear());
  };

  const executeWABlastFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const targets = getTargetedSantri();
    if (targets.length === 0) return alert('Pilih target minimal 1 santri!');

    const targetIds = targets.map(t => t.id);
    const unpaidBills = bills.filter(b => b.paid_amount < b.amount && targetIds.includes(b.santri_id) && b.santri?.phone);

    if (unpaidBills.length === 0) return alert('Tidak ada tunggakan ber-nomor WA pada target yang dipilih.');

    const uniqueTargets: any[] = [];
    const seenSantriIds = new Set();
    unpaidBills.forEach(b => {
      if (!seenSantriIds.has(b.santri_id)) {
        uniqueTargets.push({ santri_id: b.santri_id, title: '', amount: 0, paid_amount: 0, santri: b.santri });
        seenSantriIds.add(b.santri_id);
      }
    });

    if (window.confirm(`Kirim WA Pengingat ke ${uniqueTargets.length} wali santri? (Estimasi waktu menyesuaikan jeda acak anti-blokir)`)) {
      setIsWAModalOpen(false);
      processBlastQueue(uniqueTargets);
    }
  };

  const handleCreateBills = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingBills) return;
    const targets = getTargetedSantri();
    if (targets.length === 0) return alert('Pilih minimal satu target santri!');
    
    const amountVal = unformatNumber(billData.amount);
    if (amountVal <= 0) return alert('Nominal tagihan tidak valid!');

    const newBills = targets.map(s => ({ santri_id: s.id, title: billData.title.trim(), amount: amountVal, paid_amount: 0 }));

    setIsCreatingBills(true);
    try {
      const { error } = await bayarSupabase.from('bills').insert(newBills);
      if (error) {
        alert(formatFriendlyError(error, 'Gagal membuat tagihan baru. Silakan coba lagi.'));
        return;
      }

      setIsModalOpen(false);
      resetTargetForm();

      if (window.confirm(`Tagihan berhasil dibuat untuk ${targets.length} santri. Otomatis kirim WA ke semua nomor ber-tagihan ini? (Jeda acak anti-blokir)`)) {
        processBlastQueue(newBills.map((b, i) => ({ ...b, santri: targets[i] })));
      } else {
        fetchData();
      }
    } catch (err) {
      alert(formatFriendlyError(err, 'Terjadi kesalahan saat membuat tagihan.'));
    } finally {
      setIsCreatingBills(false);
    }
  };

  const handleMassDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = getTargetedSantri();
    if (targets.length === 0) return alert('Pilih target santri terlebih dahulu!');
    
    const targetIds = targets.map(s => s.id);
    const specificTitle = billData.title.trim();
    
    let confirmMsg = `YAKIN MENGHAPUS `;
    if (specificTitle) confirmMsg += `hanya tagihan bernama "${specificTitle}" `;
    else confirmMsg += `SEMUA jenis tagihan `;
    confirmMsg += `untuk ${targets.length} santri yang dipilih? (Tindakan ini permanen)`;

    if (!window.confirm(confirmMsg)) return;
    
    try {
      if (targetIds.length > 0) {
        let query = bayarSupabase.from('bills').delete().in('santri_id', targetIds);
        if (specificTitle) {
          query = query.ilike('title', `%${specificTitle}%`);
        }
        await query;
      }
      setIsDeleteModalOpen(false); 
      resetTargetForm(); 
      fetchData();
      alert('Penghapusan massal berhasil!');
    } catch (error) {
      alert('Gagal menghapus data tagihan.');
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scheduledMonths.length === 0) return alert('Pilih minimal satu bulan di kalender!');
    if (getTargetedSantri().length === 0) return alert('Pilih target penerima!');

    const amountVal = unformatNumber(billData.amount);
    if (amountVal <= 0) return alert('Nominal tagihan tidak valid!');

    const data = { 
      title: billData.title, 
      amount: amountVal, 
      target_type: targetType, 
      target_label: targetLabels.join(','),
      target_santri_ids: targetSantriIds,
      scheduled_months: scheduledMonths, 
      generated_months: []
    };
    await bayarSupabase.from('tagihan_rutin').insert([data]);
    setIsTemplateModalOpen(false); 
    resetTargetForm(); 
    await autoGenerateBills(); 
    fetchData();
  };

  const deleteTemplate = async (id: string) => {
    if (!window.confirm('Hapus template jadwal tagihan rutin ini?')) return;
    await bayarSupabase.from('tagihan_rutin').delete().eq('id', id); 
    fetchData();
  };

  const handlePayLunas = async (billId: string, amount: number) => {
    if (!window.confirm('Tandai tagihan ini sebagai LUNAS?')) return;
    await bayarSupabase.from('bills').update({ paid_amount: amount }).eq('id', billId); 
    fetchData();
  };

  const toggleCalendarMonth = (monthVal: string) => {
    if (scheduledMonths.includes(monthVal)) {
      setScheduledMonths(scheduledMonths.filter(m => m !== monthVal));
    } else {
      setScheduledMonths([...scheduledMonths, monthVal].sort());
    }
  };

  const toggleNameGroup = (name: string) => setExpandedNames(p => ({ ...p, [name]: !p[name] }));

  const handleToggleSmartLabel = (currentSelected: string[], clickedLabel: string) => {
    if (currentSelected.includes(clickedLabel)) {
      return currentSelected.filter(l => l !== clickedLabel);
    } else {
      const isKelas = clickedLabel.toLowerCase().startsWith('kelas');
      let nextLabels = [...currentSelected];

      if (isKelas) {
        nextLabels = nextLabels.filter(l => !l.toLowerCase().startsWith('kelas'));
      } else {
        nextLabels = nextLabels.filter(l => l.toLowerCase().startsWith('kelas'));
      }
      nextLabels.push(clickedLabel);
      return nextLabels;
    }
  };

  const toggleFilterLabel = (lbl: string) => setSelectedLabels(handleToggleSmartLabel(selectedLabels, lbl));

  const handleCopyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      alert('Pesan WhatsApp berhasil disalin ke clipboard!');
    } catch (err) {
      console.error('Gagal menyalin:', err);
      alert('Gagal menyalin pesan.');
    }
  };

  const handleExportData = async () => {
    if (filteredBills.length === 0) return alert('Tidak ada data tagihan yang ditampilkan untuk diekspor.');

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Data Tagihan');

      worksheet.columns = [
        { header: 'Nama Santri', key: 'name', width: 25 },
        { header: 'No WA Wali', key: 'phone', width: 16 },
        { header: 'Label/Kelas', key: 'tag', width: 18 },
        { header: 'Judul Tagihan', key: 'title', width: 28 },
        { header: 'Nominal Tagihan', key: 'amount', width: 18 },
        { header: 'Sudah Dibayar', key: 'paid', width: 18 },
        { header: 'Sisa Tagihan', key: 'remaining', width: 18 },
        { header: 'Status', key: 'status', width: 15 }
      ];

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF059669' }
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

      filteredBills.forEach((b: any) => {
        worksheet.addRow({
          name: sanitizeSpreadsheetCell(b.santri?.name || 'Anonim'),
          phone: sanitizeSpreadsheetCell(b.santri?.phone || '-'),
          tag: sanitizeSpreadsheetCell(parseTags(b.santri?.tag).join(', ') || '-'),
          title: sanitizeSpreadsheetCell(b.title || ''),
          amount: b.amount,
          paid: b.paid_amount,
          remaining: b.amount - b.paid_amount,
          status: b.paid_amount >= b.amount ? 'Lunas' : 'Tunggakan'
        });
      });

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
          row.getCell('amount').numFmt = '"Rp"#,##0';
          row.getCell('paid').numFmt = '"Rp"#,##0';
          row.getCell('remaining').numFmt = '"Rp"#,##0';
        }

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
          if (rowNumber > 1) {
            cell.alignment = { vertical: 'middle' };
          }
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(blob, `Data_Tagihan_${new Date().getTime()}.xlsx`);
    } catch (error) {
      console.error(error);
      alert('Gagal mengekspor data ke Excel.');
    }
  };

  const uniqueLabels = useMemo(() => {
    void labelRevision;
    return sortLabels([...new Set(eligibleSantri.flatMap(s => parseTags(s.tag)))]);
  }, [eligibleSantri, labelRevision]);

  useEffect(() => {
    setSelectedLabels(prev => prev.filter(l => uniqueLabels.includes(l)));
  }, [uniqueLabels]);

  const filteredBills = useMemo(() => {
    return eligibleBills.filter(b => {
      const sTags = parseTags(b.santri?.tag);
      const searchLower = searchQuery.toLowerCase();

      const matchSearch = (b.santri?.name || '').toLowerCase().includes(searchLower) || 
                          b.title.toLowerCase().includes(searchLower) ||
                          sTags.some(t => t.toLowerCase().includes(searchLower));
                          
      const matchLabel = selectedLabels.length === 0 || selectedLabels.every(l => sTags.includes(l));
      return matchSearch && matchLabel;
    });
  }, [eligibleBills, searchQuery, selectedLabels]);

  const groupedData = useMemo(() => {
    const grouped: Record<string, any[]> = {};
    filteredBills.forEach(b => {
      const name = b.santri?.name || 'Anonim';
      if (!grouped[name]) grouped[name] = [];
      grouped[name].push(b);
    });
    return grouped;
  }, [filteredBills]);

  // Statistik Total Tunggakan Keseluruhan & Sesuai Filter (Task 5)
  const arrearsSummary = useMemo(() => {
    let globalUnpaid = 0;
    let globalPaid = 0;
    let globalUnpaidCount = 0;
    const globalUnpaidStudents = new Set<string>();

    eligibleBills.forEach(b => {
      const amt = Number(b.amount || 0);
      const paid = Number(b.paid_amount || 0);
      const sisa = Math.max(0, amt - paid);
      globalPaid += paid;
      if (sisa > 0) {
        globalUnpaid += sisa;
        globalUnpaidCount++;
        globalUnpaidStudents.add(b.santri_id || b.santri?.name || 'Anonim');
      }
    });

    let filteredUnpaid = 0;
    let filteredPaid = 0;
    let filteredUnpaidCount = 0;
    const filteredUnpaidStudents = new Set<string>();

    filteredBills.forEach(b => {
      const amt = Number(b.amount || 0);
      const paid = Number(b.paid_amount || 0);
      const sisa = Math.max(0, amt - paid);
      filteredPaid += paid;
      if (sisa > 0) {
        filteredUnpaid += sisa;
        filteredUnpaidCount++;
        filteredUnpaidStudents.add(b.santri_id || b.santri?.name || 'Anonim');
      }
    });

    return {
      globalUnpaid,
      globalPaid,
      globalUnpaidCount,
      globalUnpaidStudentsCount: globalUnpaidStudents.size,
      filteredUnpaid,
      filteredPaid,
      filteredUnpaidCount,
      filteredUnpaidStudentsCount: filteredUnpaidStudents.size
    };
  }, [eligibleBills, filteredBills]);

  // Urutkan daftar santri berdasarkan tunggakan atau nama (Task 5)
  const sortedGroupedEntries = useMemo(() => {
    const entries = Object.entries(groupedData).map(([name, billsSantri]) => {
      const unpaidBills = billsSantri.filter(b => Number(b.paid_amount || 0) < Number(b.amount || 0));
      const totalArrears = unpaidBills.reduce((sum, b) => sum + Math.max(0, Number(b.amount || 0) - Number(b.paid_amount || 0)), 0);
      return { name, billsSantri, unpaidBills, unpaidCount: unpaidBills.length, totalArrears };
    });

    const filtered = onlyUnpaid ? entries.filter(e => e.totalArrears > 0) : entries;

    return filtered.sort((a, b) => {
      if (sortBy === 'arrears_desc') {
        if (b.totalArrears !== a.totalArrears) return b.totalArrears - a.totalArrears;
        return a.name.localeCompare(b.name, 'id');
      }
      if (sortBy === 'arrears_asc') {
        if (a.totalArrears !== b.totalArrears) return a.totalArrears - b.totalArrears;
        return a.name.localeCompare(b.name, 'id');
      }
      if (sortBy === 'name_desc') {
        return b.name.localeCompare(a.name, 'id');
      }
      return a.name.localeCompare(b.name, 'id');
    });
  }, [groupedData, sortBy, onlyUnpaid]);

  const renderTargetSelector = () => (
    <div className="border-t border-slate-100 pt-4 sm:pt-5 mt-4 sm:mt-5">
      <label className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">Target Penerima / Santri</label>
      <div className="grid grid-cols-3 gap-2 mb-3 sm:mb-4 bg-slate-100 p-1.5 rounded-2xl">
        {(['semua', 'label', 'individu'] as const).map(type => (
          <button 
            key={type} 
            type="button" 
            onClick={() => setTargetType(type)} 
            className={`py-2 text-[10px] sm:text-xs font-bold capitalize transition-all rounded-xl ${
              targetType === type ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      {targetType === 'label' && (
        <div className="flex flex-wrap gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 max-h-48 overflow-y-auto">
          {uniqueLabels.length === 0 ? (
            <p className="text-xs italic text-slate-400">Belum ada label/kelas terdaftar</p>
          ) : (
            uniqueLabels.map(l => (
              <label key={l} className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-200/50 p-1.5 rounded-lg transition w-full sm:w-auto sm:min-w-[120px]">
                <input 
                  type="checkbox" 
                  checked={targetLabels.includes(l)} 
                  onChange={(e) => {
                    if (e.target.checked) setTargetLabels([...targetLabels, l]);
                    else setTargetLabels(targetLabels.filter(t => t !== l));
                  }} 
                  className="accent-emerald-600 w-4 h-4 rounded" 
                />
                {l}
              </label>
            ))
          )}
        </div>
      )}

      {targetType === 'individu' && (
        <div>
          <input 
            type="text" 
            placeholder="🔍 Cari nama / label..." 
            value={searchSantriIndividu} 
            onChange={e => setSearchSantriIndividu(e.target.value)} 
            className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-2.5 sm:py-3 mb-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium transition" 
          />
          <div className="max-h-40 sm:max-h-48 overflow-y-auto border border-slate-200 rounded-2xl p-2 bg-slate-50 space-y-1">
            {eligibleSantri
              .filter(s => {
                const q = searchSantriIndividu.toLowerCase();
                const activeTagsText = parseTags(s.tag).join(', ').toLowerCase();
                return (s.name || '').toLowerCase().includes(q) || activeTagsText.includes(q);
              })
              .map(s => {
                const activeTagsLabel = parseTags(s.tag).join(', ');
                return (
                <label key={s.id} className="flex items-center gap-3 text-sm p-2.5 hover:bg-white border border-transparent hover:border-slate-200 rounded-xl cursor-pointer transition shadow-xs">
                  <input 
                    type="checkbox" 
                    className="accent-emerald-600 w-4 h-4 cursor-pointer rounded" 
                    checked={targetSantriIds.includes(s.id)} 
                    onChange={(e) => {
                      if (e.target.checked) setTargetSantriIds([...targetSantriIds, s.id]);
                      else setTargetSantriIds(targetSantriIds.filter(id => id !== s.id));
                    }} 
                  />
                  <div>
                    <div className="font-bold text-slate-800 text-xs sm:text-sm">{s.name}</div>
                    <div className="text-[10px] sm:text-[10px] text-slate-400 font-bold uppercase tracking-wider">{activeTagsLabel || 'Tanpa Label (Menunggak)'}</div>
                  </div>
                </label>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Modal Progress WA Blast */}
      {isBlasting && (
        <div className="ui-overlay !z-[100]">
          <div className="ui-modal p-8 flex flex-col items-center max-w-sm w-full text-center">
            <div className="relative mb-6">
              <Loader2 className="animate-spin text-emerald-600" size={60} />
              <div className="absolute inset-0 flex items-center justify-center font-black text-xs text-slate-800">
                {Math.round((blastProgress.current / (blastProgress.total || 1)) * 100)}%
              </div>
            </div>
            <h3 className="font-black text-xl text-slate-900 font-display mb-1">Mengirim Pesan WA</h3>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">
              {blastProgress.current} dari {blastProgress.total} Pesan
            </p>
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 w-full mb-6 text-xs font-semibold text-slate-600 leading-relaxed">
              {blastProgress.status}
            </div>
            <IconButton
              type="button"
              onClick={() => { stopBlastRef.current = true; }}
              icon={<X size={18} />}
              label="Hentikan Antrean Pengiriman"
              variant="rose"
              size="md"
            />
          </div>
        </div>
      )}

      {/* Baris Tombol Aksi Utama */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-emerald-950 font-display">Data &amp; Catatan Tagihan</h2>
          <p className="text-xs text-gray-500 mt-0.5">Kelola tagihan santri, cicilan pembayaran, tagihan rutin bulanan, dan blast pesan WA.</p>
        </div>

        {/* Tombol Aksi: Desktop Icon Reveal / Mobile Responsive */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <IconButton 
            onClick={() => { resetTargetForm(); setIsWAModalOpen(true); }}
            icon={<WhatsAppIcon size={18} className="text-white" />}
            label="Kirim WA Masal"
            variant="emerald"
            size="md"
          />
          <IconButton 
            onClick={() => { resetTargetForm(); setIsTemplateModalOpen(true); }}
            icon={<CalendarDays size={18} className="text-white" />}
            label="Tagihan Rutin"
            variant="sky"
            size="md"
          />
          <IconButton 
            onClick={() => { resetTargetForm(); setIsModalOpen(true); }}
            icon={<Plus size={18} className="text-white" />}
            label="Tambah Tagihan"
            variant="amber"
            size="md"
          />
          <IconButton 
            onClick={() => { resetTargetForm(); setIsDeleteModalOpen(true); }}
            icon={<Trash2 size={18} className="text-red-600" />}
            label="Hapus Massal"
            variant="gray"
            size="md"
          />
          <IconButton 
            onClick={handleExportData}
            icon={<Download size={18} className="text-white" />}
            label="Export Excel"
            variant="amber"
            size="md"
          />
        </div>
      </div>

      {/* Jadwal Tagihan Otomatis Banner jika ada */}
      {templates.length > 0 && (
        <div className="bg-sky-50/80 border border-sky-100 p-5 sm:p-6 rounded-3xl shadow-xs">
          <h3 className="font-black text-sky-900 mb-4 flex items-center text-sm sm:text-base">
            <CalendarDays size={18} className="mr-2 text-sky-600" /> Jadwal Tagihan Otomatis Aktif
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {templates.map(t => (
              <div key={t.id} className="bg-white border border-sky-100/70 p-4 sm:p-5 rounded-2xl shadow-xs relative">
                <button 
                  onClick={() => deleteTemplate(t.id)} 
                  className="absolute top-4 right-4 text-slate-300 hover:text-red-500 p-1.5 rounded-lg hover:bg-red-50 transition"
                  title="Hapus template jadwal"
                  aria-label="Hapus template jadwal"
                >
                  <Trash2 size={15}/>
                </button>
                <p className="font-black text-slate-800 text-base">{t.title}</p>
                <p className="text-xs text-slate-500 mb-3 mt-1 font-medium">
                  <span className="font-black text-sky-600">Rp {t.amount.toLocaleString('id-ID')}</span> • Target: <span className="uppercase font-black text-slate-700">{t.target_type}</span>
                </p>
                <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  {t.scheduled_months?.map((m: string) => {
                    const isGenerated = t.generated_months?.includes(m);
                    return (
                      <span 
                        key={m} 
                        className={`text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wider border ${
                          isGenerated ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {new Date(m + '-01').toLocaleDateString('id-ID', { month: 'short', year: '2-digit' })}{isGenerated ? ' ✓' : ' ⏳'}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ringkasan Total Tunggakan Semua Santri (Task 5) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-rose-50 to-white border border-rose-200/80 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
              Total Tunggakan (Semua Santri)
            </span>
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-rose-800 tracking-tight">
            Rp {arrearsSummary.globalUnpaid.toLocaleString('id-ID')}
          </div>
          <p className="text-[11px] text-rose-600/90 font-semibold mt-1">
            {arrearsSummary.globalUnpaidStudentsCount} santri • {arrearsSummary.globalUnpaidCount} tagihan belum lunas
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-amber-50 to-white border border-amber-200/80 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              Tunggakan Sesuai Filter
            </span>
            <Filter className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-900 tracking-tight">
            Rp {arrearsSummary.filteredUnpaid.toLocaleString('id-ID')}
          </div>
          <p className="text-[11px] text-amber-700 font-semibold mt-1">
            {arrearsSummary.filteredUnpaidStudentsCount} santri • {arrearsSummary.filteredUnpaidCount} tagihan tampil
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-50 to-white border border-emerald-200/80 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
              Total Sudah Dibayar
            </span>
            <Wallet className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-900 tracking-tight">
            Rp {arrearsSummary.globalPaid.toLocaleString('id-ID')}
          </div>
          <p className="text-[11px] text-emerald-700 font-semibold mt-1">
            Filter aktif: Rp {arrearsSummary.filteredPaid.toLocaleString('id-ID')}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Rasio Pelunasan Global
          </span>
          {(() => {
            const totalAll = arrearsSummary.globalPaid + arrearsSummary.globalUnpaid;
            const pct = totalAll > 0 ? Math.round((arrearsSummary.globalPaid / totalAll) * 100) : 100;
            return (
              <div className="mt-1 space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <strong className="text-xl sm:text-2xl font-black text-slate-900">{pct}%</strong>
                  <span className="text-[11px] font-bold text-slate-500">Lunas</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Filter Bar Horizontal */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 flex items-center border border-slate-200 bg-white rounded-xl px-3.5 py-2.5 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition-all">
            <Search className="text-slate-400 mr-2.5 shrink-0" size={18} />
            <input 
              type="text" 
              placeholder="Cari santri atau judul tagihan..." 
              aria-label="Cari santri atau judul tagihan"
              value={searchQuery} 
              onChange={(e) => setSearchQuery(e.target.value)} 
              className="w-full outline-none bg-transparent text-sm font-medium text-slate-700" 
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} title="Hapus pencarian" aria-label="Hapus pencarian" className="text-slate-400 hover:text-slate-600 p-1">
                <X size={16} />
              </button>
            )}
          </div>

          {/* Kontrol Urutkan Berdasarkan Tunggakan / Nama */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700">
              <ArrowUpDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                aria-label="Urutkan daftar tagihan santri"
                className="bg-transparent outline-none font-bold text-slate-800 cursor-pointer text-xs"
              >
                <option value="arrears_desc">Tunggakan Terbesar → Terkecil</option>
                <option value="arrears_asc">Tunggakan Terkecil → Terbesar</option>
                <option value="name_asc">Nama Santri (A → Z)</option>
                <option value="name_desc">Nama Santri (Z → A)</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOnlyUnpaid(prev => !prev)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border transition whitespace-nowrap ${
                onlyUnpaid
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700'
              }`}
            >
              {onlyUnpaid ? 'Hanya Menunggak ✓' : 'Hanya Menunggak'}
            </button>
          </div>
        </div>
        
        <div className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 scrollbar-thin">
          <Filter className="text-slate-400 shrink-0 mr-1" size={16} />
          <button 
            onClick={() => setSelectedLabels([])} 
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all border ${
              selectedLabels.length === 0 ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Semua Label
          </button>
          {uniqueLabels.map(l => (
            <button 
              key={l} 
              onClick={() => toggleFilterLabel(l)} 
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all border ${
                selectedLabels.includes(l) ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {l} {selectedLabels.includes(l) && '✓'}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Akordion Tagihan per Santri */}
      <div className="space-y-3 sm:space-y-4">
        {loading ? (
          <div className="text-center py-12 font-bold text-slate-400 animate-pulse">Memuat data tagihan...</div>
        ) : sortedGroupedEntries.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-3xl border border-slate-100 text-slate-400 font-bold">
            Tidak ada data tagihan yang sesuai kriteria pencarian.
          </div>
        ) : (
          sortedGroupedEntries.map(({ name, billsSantri, unpaidCount, totalArrears }) => {
            const isNameExpanded = !!expandedNames[name] || (searchQuery.trim() !== '' && name.toLowerCase().includes(searchQuery.toLowerCase()));
            
            return (
              <div key={name} className="bg-white rounded-2xl shadow-xs border border-emerald-100/80 overflow-hidden transition-all">
                {/* Header Santri */}
                <div 
                  onClick={() => toggleNameGroup(name)} 
                  className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="bg-slate-100 p-1.5 rounded-full text-slate-500">
                      {!isNameExpanded ? <Plus size={14} /> : <ChevronDown size={14} />}
                    </div>
                    <span 
                      className="font-black text-slate-800 text-sm sm:text-base hover:text-emerald-700 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (name !== 'Anonim' && onSwitchToSantri) onSwitchToSantri(name);
                      }}
                      title="Lihat santri"
                    >
                      {name}
                    </span>
                  </div>
                  
                  <div className="flex gap-2 items-center">
                    <span className="bg-slate-50 border border-slate-200 text-slate-600 text-[10px] font-bold px-2.5 py-1 rounded-lg uppercase hidden sm:block">
                      {billsSantri.length} Tagihan
                    </span>

                    {unpaidCount > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="bg-rose-50 text-rose-700 text-[10px] font-black px-2.5 sm:px-3 py-1 rounded-lg uppercase tracking-tight border border-rose-200 flex items-center gap-1">
                          <span className="hidden sm:inline">{unpaidCount} TUNGGAKAN •</span> Rp {totalArrears.toLocaleString('id-ID')}
                        </span>
                        
                        {/* Tombol Copy WA Santri: Icon Only agar rapi */}
                        <IconButton
                          label="Copy Pesan WA Tunggakan"
                          icon={<Copy size={13} className="text-emerald-800" />}
                          iconOnly={true}
                          variant="gray"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            const santriInfo = billsSantri[0]?.santri;
                            if (!santriInfo) return;
                            const baseUrl = window.location.origin;
                            const msg = `Assalamu'alaikum wr. wb.\nBapak/Ibu Wali Santri *${santriInfo.name}*\n\nDengan hormat kami sampaikan bahwa saat ini terdapat total tunggakan tagihan yang perlu dilunasi sebesar *Rp${totalArrears.toLocaleString('id-ID')}*.\n\nRincian tagihan dapat dilihat melalui link Portal Santri berikut:\n${baseUrl}/s/${santriInfo.kode_unik}?tab=keuangan\n\n_Mohon simpan nomor ini agar link dapat dibuka._\n\nTerima kasih atas perhatian dan kerja samanya.\nWassalamu'alaikum wr. wb.`;
                            handleCopyMessage(msg);
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Body Tagihan Santri */}
                {isNameExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/40">
                    <div className="hidden sm:flex items-center px-6 py-3 border-b border-slate-100 bg-white text-xs font-bold text-slate-400 uppercase tracking-widest">
                      <div className="flex-[2]">Judul Tagihan</div>
                      <div className="flex-[1.5] text-right">Nominal</div>
                      <div className="w-28 text-center">Status</div>
                      <div className="flex-[2.5] text-center">Aksi</div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {billsSantri.map(bill => {
                        const isLunas = bill.paid_amount >= bill.amount;
                        const sisaTagihanItem = bill.amount - bill.paid_amount;
                        const baseUrl = window.location.origin;
                        const specificMsg = `Assalamu'alaikum wr. wb.\nBapak/Ibu Wali Santri *${bill.santri?.name}*\n\nDengan hormat kami sampaikan bahwa saat ini terdapat tagihan *${bill.title}* sebesar *Rp${sisaTagihanItem.toLocaleString('id-ID')}*. Adapun total tunggakan yang perlu dilunasi adalah sebesar *Rp${totalArrears.toLocaleString('id-ID')}*.\n\nRincian tagihan dapat dilihat melalui link Portal Santri berikut:\n${baseUrl}/s/${bill.santri?.kode_unik}?tab=keuangan\n\n_Mohon simpan nomor ini agar link dapat dibuka._\n\nTerima kasih atas perhatian dan kerja samanya.\nWassalamu'alaikum wr. wb.`;

                        return (
                          <div key={bill.id} className="flex flex-col sm:flex-row sm:items-center px-4 sm:px-6 py-4 hover:bg-slate-100/60 transition gap-3 sm:gap-4">
                            {/* Judul & Status Mobile */}
                            <div className="flex justify-between items-start sm:hidden">
                              <div className="font-bold text-slate-800 text-sm">{bill.title}</div>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${
                                isLunas ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                              }`}>
                                {isLunas ? 'Lunas' : 'Tunggakan'}
                              </span>
                            </div>

                            {/* Judul Desktop */}
                            <div className="hidden sm:block flex-[2] font-bold text-slate-800 text-sm pr-4">
                              {bill.title}
                            </div>

                            {/* Kolom Nominal */}
                            <div className="flex-[1.5] flex sm:block items-center justify-between sm:text-right">
                              <span className="text-[10px] text-slate-400 font-bold uppercase sm:hidden">Nominal:</span>
                              <div className="text-right">
                                <div className="font-black text-slate-800 text-sm">
                                  Rp {bill.amount.toLocaleString('id-ID')}
                                </div>
                                {!isLunas && (
                                  <div className="text-[10px] text-emerald-700 font-bold uppercase mt-0.5">
                                    Sisa: Rp {(bill.amount - bill.paid_amount).toLocaleString('id-ID')}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Status Desktop */}
                            <div className="hidden sm:flex w-28 justify-center">
                              <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                                isLunas ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-700 border border-rose-200'
                              }`}>
                                {isLunas ? 'Lunas' : 'Tunggakan'}
                              </span>
                            </div>

                            {/* Kolom Aksi Row: PURE ICON-ONLY on Table Row! */}
                            <div className="flex-[2.5] flex justify-start sm:justify-center items-center gap-1.5 flex-wrap">
                              {!isLunas && (
                                <IconButton
                                  label="Copy Pesan WA Tagihan Ini"
                                  icon={<Copy size={13} className="text-slate-700" />}
                                  iconOnly={true}
                                  variant="gray"
                                  size="sm"
                                  onClick={() => handleCopyMessage(specificMsg)}
                                />
                              )}

                              {!isLunas && (
                                <IconButton
                                  label="Kirim WA Langsung"
                                  icon={<WhatsAppIcon size={14} className="text-emerald-700" />}
                                  iconOnly={true}
                                  variant="gray"
                                  size="sm"
                                  onClick={() => {
                                    if (window.confirm(`Kirim WA Pengingat ke ${bill.santri?.name}?`)) {
                                      setBlastProgress({ current: 1, total: 1, status: 'Mengirim...' });
                                      setIsBlasting(true);
                                      stopBlastRef.current = false;
                                      sendWhatsApp(bill.santri?.phone, specificMsg).then(() => {
                                        setIsBlasting(false);
                                        alert('Pesan WA berhasil terkirim!');
                                      });
                                    }
                                  }}
                                />
                              )}

                              {!isLunas && (
                                <IconButton
                                  label="Tandai Lunas"
                                  icon={<CheckCircle size={14} className="text-white" />}
                                  labelMode="reveal"
                                  variant="emerald"
                                  size="sm"
                                  onClick={() => handlePayLunas(bill.id, bill.amount)}
                                />
                              )}

                              {!isLunas && (
                                <IconButton
                                  label="Bayar Sebagian (Cicil)"
                                  icon={<Wallet size={14} className="text-sky-700" />}
                                  iconOnly={true}
                                  variant="gray"
                                  size="sm"
                                  onClick={() => setPartialPayModal({
                                    isOpen: true,
                                    billId: bill.id,
                                    currentPaid: bill.paid_amount,
                                    amount: bill.amount,
                                    input: ''
                                  })}
                                />
                              )}

                              <IconButton
                                label="Hapus Tagihan"
                                icon={<Trash2 size={13} className="text-rose-600" />}
                                iconOnly={true}
                                variant="gray"
                                size="sm"
                                onClick={async () => {
                                  if (window.confirm('Hapus tagihan ini secara permanen?')) {
                                    await bayarSupabase.from('bills').delete().eq('id', bill.id);
                                    fetchData();
                                  }
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Modal Bayar Sebagian (Cicil) */}
      {partialPayModal.isOpen && (
        <div {...partialPayDialogProps} aria-labelledby="partial-pay-title" className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm max-h-[90dvh] flex flex-col overflow-hidden border-t-8 border-sky-500">
            <div className="flex justify-between items-center p-6 pb-4 shrink-0 border-b border-slate-100">
              <h3 id="partial-pay-title" className="font-black text-lg text-slate-800">Bayar Sebagian (Cicil)</h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                variant="ghost" 
                disabled={isSavingPartialPay}
                onClick={() => setPartialPayModal({ ...partialPayModal, isOpen: false })} 
              />
            </div>

            <div className="p-6 pt-4 overflow-y-auto flex-1">
              <div className="mb-4 text-xs sm:text-sm text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                Sisa Tunggakan: <span className="font-black text-slate-900">Rp {Math.max(0, partialPayModal.amount - partialPayModal.currentPaid).toLocaleString('id-ID')}</span>
              </div>

              <form onSubmit={async (e) => {
                e.preventDefault();
                if (isSavingPartialPay) return;
                const sisa = Math.max(0, partialPayModal.amount - partialPayModal.currentPaid);
                const val = unformatNumber(partialPayModal.input);
                if (val <= 0) {
                  alert('Nominal pembayaran harus lebih dari Rp 0.');
                  return;
                }
                if (val > sisa) {
                  alert(`Nominal cicilan (Rp ${val.toLocaleString('id-ID')}) tidak boleh melebihi sisa tunggakan (Rp ${sisa.toLocaleString('id-ID')}).`);
                  return;
                }
                setIsSavingPartialPay(true);
                try {
                  const newPaid = partialPayModal.currentPaid + val;
                  const { error } = await bayarSupabase
                    .from('bills')
                    .update({ paid_amount: newPaid })
                    .eq('id', partialPayModal.billId);
                  if (error) {
                    alert(formatFriendlyError(error, 'Gagal menyimpan cicilan pembayaran. Silakan coba lagi.'));
                    return;
                  }
                  setPartialPayModal({ ...partialPayModal, isOpen: false });
                  alert('Pembayaran cicilan berhasil disimpan.');
                  fetchData();
                } catch (err) {
                  alert(formatFriendlyError(err, 'Gagal menyimpan cicilan pembayaran.'));
                } finally {
                  setIsSavingPartialPay(false);
                }
              }}>
                <label htmlFor="partial-pay-input" className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">
                  Nominal Cicilan Dibayar (Rp)
                </label>
                <input 
                  id="partial-pay-input"
                  required 
                  type="text" 
                  inputMode="numeric" 
                  autoFocus 
                  disabled={isSavingPartialPay}
                  value={partialPayModal.input} 
                  onChange={e => setPartialPayModal({ ...partialPayModal, input: formatNumber(e.target.value) })} 
                  className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-sky-500/20 font-black text-slate-800 text-lg transition mb-5" 
                  placeholder="Misal: 100.000"
                />
                
                <div className="flex justify-end gap-2">
                  <IconButton
                    type="button"
                    label="Batal"
                    variant="gray"
                    size="md"
                    disabled={isSavingPartialPay}
                    onClick={() => setPartialPayModal({ ...partialPayModal, isOpen: false })}
                  />
                  <IconButton
                    type="submit"
                    label={isSavingPartialPay ? 'Menyimpan...' : 'Simpan Pembayaran'}
                    variant="sky"
                    size="md"
                    disabled={isSavingPartialPay}
                    icon={isSavingPartialPay ? <Loader2 size={16} className="animate-spin" /> : <Wallet size={16} />}
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal WA Blast */}
      {isWAModalOpen && (
        <div {...waModalDialogProps} aria-labelledby="wa-blast-title" className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden max-h-[90dvh] flex flex-col border-t-8 border-emerald-500">
            <div className="flex justify-between items-center p-5 sm:p-6 border-b border-slate-100 shrink-0">
              <h3 id="wa-blast-title" className="font-black text-lg sm:text-xl text-slate-800 flex items-center">
                <WhatsAppIcon className="mr-2 text-emerald-600" /> Kirim WA Masal
              </h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                variant="ghost" 
                onClick={() => setIsWAModalOpen(false)} 
              />
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto">
              <form onSubmit={executeWABlastFilter} className="space-y-4">
                <p className="text-xs text-slate-700 leading-relaxed font-medium bg-emerald-50 p-3.5 rounded-xl border border-emerald-100">
                  Sistem akan mengirim pesan WA Pengingat <b>HANYA</b> kepada santri yang <b>memiliki tunggakan</b> pada target yang Anda pilih.
                </p>
                {renderTargetSelector()}
                <div className="flex justify-end gap-2 pt-4 mt-2 border-t border-slate-100">
                  <IconButton
                    type="button"
                    label="Batal"
                    variant="gray"
                    size="md"
                    onClick={() => setIsWAModalOpen(false)}
                  />
                  <IconButton
                    type="submit"
                    label="Mulai Kirim WA"
                    variant="emerald"
                    size="md"
                    icon={<Send size={15} />}
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Manual */}
      {isModalOpen && (
        <div {...addBillDialogProps} aria-labelledby="add-bill-title" className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden max-h-[90dvh] flex flex-col border-t-8 border-emerald-800">
            <div className="flex justify-between items-center p-5 sm:p-6 border-b border-slate-100 shrink-0">
              <h3 id="add-bill-title" className="font-black text-lg sm:text-xl text-slate-800">Tambah Tagihan</h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                variant="ghost" 
                disabled={isCreatingBills}
                onClick={() => setIsModalOpen(false)} 
              />
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto">
              <form onSubmit={handleCreateBills} className="space-y-4">
                <div>
                  <label htmlFor="bill-title-input" className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">Judul Tagihan</label>
                  <input 
                    id="bill-title-input"
                    required 
                    disabled={isCreatingBills}
                    placeholder="Misal: Uang Seragam / SPP" 
                    value={billData.title} 
                    onChange={e => setBillData({ ...billData, title: e.target.value })} 
                    className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold text-slate-700 text-sm sm:text-base transition" 
                  />
                </div>
                
                <div>
                  <label htmlFor="bill-amount-input" className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">Nominal (Rp)</label>
                  <input 
                    id="bill-amount-input"
                    required 
                    type="text" 
                    inputMode="numeric" 
                    disabled={isCreatingBills}
                    placeholder="150.000" 
                    value={billData.amount} 
                    onChange={e => setBillData({ ...billData, amount: formatNumber(e.target.value) })} 
                    className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold text-slate-700 text-sm sm:text-base transition" 
                  />
                </div>
                
                {renderTargetSelector()}
                <div className="flex justify-end gap-2 pt-4 mt-2 border-t border-slate-100">
                  <IconButton
                    type="button"
                    label="Batal"
                    variant="gray"
                    size="md"
                    disabled={isCreatingBills}
                    onClick={() => { setIsModalOpen(false); resetTargetForm(); }}
                  />
                  <IconButton
                    type="submit"
                    label={isCreatingBills ? 'Menyimpan...' : 'Buat Tagihan'}
                    variant="emerald"
                    size="md"
                    disabled={isCreatingBills}
                    icon={isCreatingBills ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tagihan Rutin */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden max-h-[90vh] flex flex-col border-t-8 border-sky-500">
            <div className="flex justify-between items-center p-5 sm:p-6 border-b border-slate-100 shrink-0">
              <h3 className="font-black text-lg sm:text-xl text-sky-900 flex items-center">
                <CalendarDays className="mr-2"/> Jadwal Tagihan Rutin Bulanan
              </h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                iconOnly={true} 
                variant="ghost" 
                onClick={() => setIsTemplateModalOpen(false)} 
              />
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto">
              <form onSubmit={handleSaveTemplate} className="space-y-5">
                <div className="bg-sky-50 p-3.5 sm:p-4 rounded-xl border border-sky-100 text-[11px] sm:text-xs text-sky-900 font-medium leading-relaxed">
                  Sistem akan otomatis membuat tagihan dan mengirimkan notifikasi WA pada bulan berjalan sesuai jadwal yang Anda pilih.
                </div>
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="block text-[10px] sm:text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Judul Tagihan</label>
                    <input 
                      required 
                      placeholder="SPP Syahriyah" 
                      value={billData.title} 
                      onChange={e => setBillData({ ...billData, title: e.target.value })} 
                      className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-2.5 sm:py-3 outline-none focus:ring-2 focus:ring-sky-500/20 font-bold text-slate-700 text-sm sm:text-base transition" 
                    />
                  </div>
                  
                  <div>
                    <label className="block text-[10px] sm:text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Nominal</label>
                    <input 
                      required 
                      type="text" 
                      inputMode="numeric" 
                      placeholder="100.000" 
                      value={billData.amount} 
                      onChange={e => setBillData({ ...billData, amount: formatNumber(e.target.value) })} 
                      className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-2.5 sm:py-3 outline-none focus:ring-2 focus:ring-sky-500/20 font-bold text-slate-700 text-sm sm:text-base transition" 
                    />
                  </div>
                </div>
                
                <div className="border border-slate-200 rounded-3xl p-4 sm:p-5 bg-white shadow-xs">
                  <label className="block text-sm font-black text-slate-800 mb-4 text-center">Pilih Bulan Jadwal Pembuatan Tagihan</label>
                  <div className="flex justify-between items-center bg-slate-50 rounded-2xl p-2 mb-4 sm:mb-5 border border-slate-100">
                    <button 
                      type="button" 
                      onClick={() => setCalendarYear(y => y - 1)} 
                      className="px-4 py-1.5 sm:px-5 sm:py-2 bg-white shadow-xs rounded-xl font-black text-slate-600 hover:text-sky-600 transition"
                    >
                      &lt;
                    </button>
                    <span className="font-black text-lg sm:text-xl text-slate-800 tracking-wider">{calendarYear}</span>
                    <button 
                      type="button" 
                      onClick={() => setCalendarYear(y => y + 1)} 
                      className="px-4 py-1.5 sm:px-5 sm:py-2 bg-white shadow-xs rounded-xl font-black text-slate-600 hover:text-sky-600 transition"
                    >
                      &gt;
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
                    {monthNames.map((m, i) => {
                      const monthVal = `${calendarYear}-${String(i + 1).padStart(2, '0')}`;
                      const isSelected = scheduledMonths.includes(monthVal);
                      return (
                        <button 
                          key={m} 
                          type="button" 
                          onClick={() => toggleCalendarMonth(monthVal)} 
                          className={`py-2 sm:py-2.5 text-[10px] sm:text-xs font-bold rounded-xl transition-all ${
                            isSelected ? 'bg-sky-600 text-white shadow-sm scale-105' : 'bg-slate-50 text-slate-600 border border-slate-100 hover:border-slate-300 hover:bg-white'
                          }`}
                        >
                          {m.substring(0,3)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {renderTargetSelector()}
                <div className="flex justify-end gap-2 pt-4 mt-2 border-t border-slate-100">
                  <IconButton
                    type="button"
                    label="Batal"

                    variant="gray"
                    size="md"
                    onClick={() => setIsTemplateModalOpen(false)}
                  />
                  <IconButton
                    type="submit"
                    label="Simpan Jadwal"

                    variant="sky"
                    size="md"
                    icon={<CalendarDays size={16} />}
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hapus Massal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden max-h-[90vh] flex flex-col border-t-8 border-rose-500">
            <div className="flex justify-between items-center p-5 sm:p-6 border-b border-slate-100 shrink-0">
              <h3 className="font-black text-lg sm:text-xl text-rose-600 flex items-center">
                <AlertTriangle className="mr-2"/> Hapus Tagihan Massal
              </h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                iconOnly={true} 
                variant="ghost" 
                onClick={() => setIsDeleteModalOpen(false)} 
              />
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto">
              <form onSubmit={handleMassDelete} className="space-y-4">
                <p className="text-[11px] sm:text-xs bg-rose-50 text-rose-700 p-3.5 sm:p-4 rounded-xl border border-rose-100 font-medium leading-relaxed">
                  <b>PERINGATAN:</b> Aksi ini akan menghapus riwayat tagihan target yang dipilih secara permanen dari basis data.
                </p>
                
                <div>
                  <label className="block text-[10px] sm:text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">
                    Nama Tagihan Spesifik (Opsional)
                  </label>
                  <input 
                    placeholder="Misal: Uang Seragam" 
                    value={billData.title} 
                    onChange={e => setBillData({ ...billData, title: e.target.value })} 
                    className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-2.5 sm:py-3 outline-none focus:ring-2 focus:ring-rose-500/20 font-bold text-slate-700 text-sm sm:text-base transition" 
                  />
                  <p className="text-[10px] text-slate-400 mt-1.5">
                    Jika diisi, hanya tagihan ini yang dihapus. <b>Jika dikosongkan, SEMUA tagihan target akan dihapus.</b>
                  </p>
                </div>

                {renderTargetSelector()}
                
                <div className="flex justify-end gap-2 pt-4 mt-2 border-t border-slate-100">
                  <IconButton
                    type="button"
                    label="Batal"

                    variant="gray"
                    size="md"
                    onClick={() => setIsDeleteModalOpen(false)}
                  />
                  <IconButton
                    type="submit"
                    label="Hapus Permanen"

                    variant="rose"
                    size="md"
                    icon={<Trash2 size={15} />}
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
