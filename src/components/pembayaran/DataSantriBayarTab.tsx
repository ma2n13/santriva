import React, { useState, useEffect, useMemo } from 'react';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { 
  Plus, Edit, Trash2, Search, X, QrCode, Share2, Tags, Filter, 
  Copy, CheckCircle2, Contact, RefreshCw, Loader2 
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { IconButton } from '../common/IconButton';
import LabelManagementModal from '../common/LabelManagementModal';
import { formatSantriName } from '../../utils/nameFormat';
import { generateKodeUnik } from '../../utils/kodeUnik';
import { syncSantriCentral } from '../../services/santriSyncService';
import {
  formatSingleTagLabel,
  parseActiveTags,
  sortLabels,
  isSantriEligibleForPembayaran,
  useActiveLabels
} from '../../services/labelService';
import { formatFriendlyError } from '../../utils/security';
import { useModalA11y } from '../../hooks/useModalA11y';

export default function DataSantriBayarTab({ initialSearch = '' }: { initialSearch?: string }) {
  const [santri, setSantri] = useState<any[]>([]);
  const [unpaidBySantriId, setUnpaidBySantriId] = useState<Map<string, number>>(new Map());
  const [labelRevision, setLabelRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const { labels: activeSystemLabels } = useActiveLabels();
  
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedLabels, setSelectedLabels] = useState<string[]>([]);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [isCopyModalOpen, setIsCopyModalOpen] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [copyLabels, setCopyLabels] = useState<string[]>([]);
  
  const [selectedSantri, setSelectedSantri] = useState<any>(null);
  const [formMode, setFormMode] = useState<'single' | 'mass'>('single');
  const [formData, setFormData] = useState<{
    id: string | null;
    name: string;
    tags: string[];
    newTag: string;
    phone: string;
  }>({ id: null, name: '', tags: [], newTag: '', phone: '' });
  const [massNames, setMassNames] = useState('');
  const [isSavingSantri, setIsSavingSantri] = useState(false);

  const { dialogProps: santriModalDialogProps } = useModalA11y(isModalOpen, () => {
    if (!isSavingSantri) setIsModalOpen(false);
  });
  const { dialogProps: qrModalDialogProps } = useModalA11y(isQRModalOpen, () => setIsQRModalOpen(false));

  const parseTags = (tagString?: string): string[] => {
    return parseActiveTags(tagString);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const pageSize = 1000;

      // Ambil seluruh santri berpaginasi agar tidak terpotong batas 1.000 baris PostgREST
      const allSantri: any[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await bayarSupabase
          .from('santri')
          .select('*')
          .order('name', { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        allSantri.push(...data);
        if (data.length < pageSize) break;
      }

      // Ambil ringkasan tagihan berpaginasi untuk mengetahui santri yang masih memiliki tunggakan
      const unpaidMap = new Map<string, number>();
      for (let from = 0; ; from += pageSize) {
        const { data: billPage, error: billErr } = await bayarSupabase
          .from('bills')
          .select('santri_id, amount, paid_amount')
          .range(from, from + pageSize - 1);
        if (billErr) throw billErr;
        if (!billPage || billPage.length === 0) break;
        billPage.forEach((b: any) => {
          const sisa = Math.max(0, Number(b.amount || 0) - Number(b.paid_amount || 0));
          if (sisa > 0 && b.santri_id) {
            unpaidMap.set(b.santri_id, (unpaidMap.get(b.santri_id) || 0) + sisa);
          }
        });
        if (billPage.length < pageSize) break;
      }

      setSantri(allSantri);
      setUnpaidBySantriId(unpaidMap);
      setLabelRevision(v => v + 1);
    } catch (error: any) {
      alert('Gagal mengambil data santri: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    const handleLabelsUpdated = () => {
      setLabelRevision(v => v + 1);
      fetchData();
    };
    window.addEventListener('santriva_labels_updated', handleLabelsUpdated);
    return () => {
      window.removeEventListener('santriva_labels_updated', handleLabelsUpdated);
    };
  }, []);

  // Hanya tampilkan santri yang mempunyai label aktif ATAU tidak punya label tapi masih punya tunggakan
  const visibleSantri = useMemo(() => {
    void labelRevision;
    return santri.filter(s =>
      isSantriEligibleForPembayaran(s.tag, unpaidBySantriId.get(s.id) || 0)
    );
  }, [santri, unpaidBySantriId, labelRevision]);

  const labels = useMemo(() => {
    void labelRevision;
    return sortLabels(Array.from(new Set(visibleSantri.flatMap((s: any) => parseActiveTags(s.tag)))));
  }, [visibleSantri, labelRevision]);

  const modalAvailableLabels = useMemo(() => {
    return sortLabels(Array.from(new Set([...activeSystemLabels, ...labels])));
  }, [activeSystemLabels, labels]);

  useEffect(() => {
    setSelectedLabels(prev => prev.filter(l => labels.includes(l)));
    setCopyLabels(prev => prev.filter(l => labels.includes(l)));
  }, [labels]);

  const handlePickContact = async () => {
    const supported = 'contacts' in navigator && 'ContactsManager' in window;
    if (supported) {
      try {
        const props = ['tel', 'name'];
        const opts = { multiple: false };
        const contacts = await (navigator as any).contacts.select(props, opts);
        if (contacts.length > 0 && contacts[0].tel && contacts[0].tel.length > 0) {
          let number = contacts[0].tel[0].replace(/\D/g, '');
          if (number.startsWith('0')) number = '62' + number.substring(1);
          setFormData({ ...formData, phone: number });
        }
      } catch (ex) {
        console.error(ex);
      }
    } else {
      alert('Fitur akses kontak didukung di browser Chrome Android.');
    }
  };

  const handleSaveSantri = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingSantri) return;
    const finalTags = [...formData.tags];
    if (formData.newTag.trim()) finalTags.push(formatSingleTagLabel(formData.newTag.trim()));
    const finalTagString = Array.from(new Set(finalTags.map(formatSingleTagLabel).filter(Boolean))).join(', ');
    
    if (!finalTagString) return alert('Pilih atau buat minimal satu label/kelas!');

    setIsSavingSantri(true);
    try {
      if (formMode === 'single') {
        let phoneData = formData.phone ? formData.phone.replace(/\D/g, '') : '';
        if (phoneData.startsWith('0')) phoneData = '62' + phoneData.substring(1);
        const formattedName = formatSantriName(formData.name);

        if (formData.id) {
          const { error } = await bayarSupabase.from('santri').update({ 
            name: formattedName, 
            tag: finalTagString, 
            phone: phoneData 
          }).eq('id', formData.id);
          if (error) throw error;
        } else {
          // Generate kode_unik baku 8 karakter (tanpa awalan STR-)
          const kodeUnik = generateKodeUnik();
          const { error } = await bayarSupabase.from('santri').insert([{ 
            name: formattedName, 
            tag: finalTagString, 
            phone: phoneData,
            kode_unik: kodeUnik
          }]);
          if (error) throw error;
        }
      } else {
        const lines = massNames.split('\n').map(n => n.trim()).filter(Boolean);
        const inserts = lines.map(line => {
          const parts = line.split(',');
          let phoneData = parts[1] ? parts[1].replace(/\D/g, '') : '';
          if (phoneData.startsWith('0')) phoneData = '62' + phoneData.substring(1);
          const rawName = parts[0]?.trim() || '';
          const kodeUnik = generateKodeUnik();
          return { 
            name: formatSantriName(rawName), 
            phone: phoneData, 
            tag: finalTagString,
            kode_unik: kodeUnik
          };
        }).filter(row => row.name);
        if (inserts.length > 0) {
          const { error } = await bayarSupabase.from('santri').insert(inserts);
          if (error) throw error;
        }
      }
      setIsModalOpen(false);
      alert('Data santri berhasil disimpan.');
      fetchData();
    } catch (error: unknown) {
      alert(formatFriendlyError(error, 'Gagal menyimpan data santri. Silakan coba lagi.'));
    } finally {
      setIsSavingSantri(false);
    }
  };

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

  const handleDeleteSantri = async (id: string, name: string) => {
    if (!window.confirm(`Yakin ingin menghapus ${name} beserta tagihannya?`)) return;
    await bayarSupabase.from('bills').delete().eq('santri_id', id);
    await bayarSupabase.from('santri').delete().eq('id', id);
    fetchData();
  };

  const [isSyncing, setIsSyncing] = useState(false);

  const handleSyncFromBukuInduk = async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    try {
      const res = await syncSantriCentral();
      alert(`Sinkronisasi Master Santri Berhasil!\n\n• Santri baru diimpor ke Buku Induk: ${res.importedToBukuInduk}\n• Data diperbarui di Buku Induk (kelas/asrama/kontak): ${res.updatedInBukuInduk}\n• Direplikasi ke database Pembayaran: ${res.syncedToBayar}`);
      await fetchData();
    } catch (err: any) {
      alert(`Gagal sinkronisasi data santri: ${err.message || err}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleOpenCopyModal = () => {
    setCopyLabels([...selectedLabels]);
    setCopySuccess(false);
    setIsCopyModalOpen(true);
  };

  const getCopyText = () => {
    const targetSantri = copyLabels.length === 0 ? visibleSantri : visibleSantri.filter(s => {
      const sTags = parseTags(s.tag);
      return copyLabels.every(l => sTags.includes(l));
    });
    const sortedTarget = [...targetSantri].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return sortedTarget.map(s => `${s.name} : ${window.location.origin}/s/${s.kode_unik}`).join('\n');
  };

  const executeCopy = async () => {
    const text = getCopyText();
    if (!text) return alert('Tidak ada data santri yang disalin.');
    await navigator.clipboard.writeText(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const filteredSantri = useMemo(() => {
    return visibleSantri.filter(s => {
      const sTags = parseTags(s.tag);
      const searchLower = searchQuery.toLowerCase();
      
      const matchSearch = (s.name || '').toLowerCase().includes(searchLower) || 
                          (s.phone && s.phone.includes(searchLower)) || 
                          sTags.some(t => t.toLowerCase().includes(searchLower));
                          
      const matchLabels = selectedLabels.length === 0 || selectedLabels.every(l => sTags.includes(l));
      return matchSearch && matchLabels;
    });
  }, [visibleSantri, searchQuery, selectedLabels]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-emerald-950 font-display">Data Santri &amp; Tautan Tagihan</h2>
          <p className="text-xs text-gray-500 mt-0.5">Kelola data santri, label/kelas pembayaran, nomor WhatsApp wali, serta salin link publik.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <IconButton 
            onClick={handleSyncFromBukuInduk}
            icon={isSyncing ? <Loader2 size={18} className="animate-spin text-white" /> : <RefreshCw size={18} className="text-white" />}
            label={isSyncing ? "Menyinkronkan..." : "Sinkron Buku Induk"}
            variant="emerald"
            size="md"
            disabled={isSyncing}
          />
          <IconButton 
            onClick={() => setIsLabelModalOpen(true)}
            icon={<Tags size={18} className="text-white" />}
            label="Kelola Label"
            variant="dark"
            size="md"
          />
          <IconButton 
            onClick={handleOpenCopyModal}
            icon={<Copy size={18} className="text-white" />}
            label="Salin Link Massal"
            variant="sky"
            size="md"
          />
          <IconButton 
            onClick={() => { 
              setFormMode('single'); 
              setFormData({ id: null, name: '', tags: [...selectedLabels], newTag: '', phone: '' }); 
              setIsModalOpen(true); 
            }}
            icon={<Plus size={18} className="text-white" />}
            label="Tambah Santri"
            variant="emerald"
            size="md"
          />
        </div>
      </div>

      {/* Filter Horizontal */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center border border-slate-200 bg-white rounded-xl px-3.5 py-2.5 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition-all">
          <Search className="text-slate-400 mr-2.5 shrink-0" size={18} />
          <input 
            type="text" 
            placeholder="Cari nama santri atau nomor WhatsApp..." 
            aria-label="Cari nama santri atau nomor WhatsApp"
            value={searchQuery} 
            onChange={(e) => setSearchQuery(e.target.value)} 
            className="w-full outline-none bg-transparent font-medium text-slate-700 text-sm" 
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery('')} title="Hapus pencarian" aria-label="Hapus pencarian" className="text-slate-400 hover:text-slate-600 p-1">
              <X size={16} />
            </button>
          )}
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
          {labels.map(l => (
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

      {/* Tabel Santri */}
      <div className="ui-card overflow-hidden">
        <div className="bg-slate-50/70 px-5 sm:px-6 py-4 border-b border-slate-100 flex justify-between items-center select-none">
          <h3 className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">Daftar Santri Terdaftar</h3>
          <span className="ui-badge ui-badge-slate whitespace-nowrap">
            {filteredSantri.length} Santri
          </span>
        </div>

        {loading ? (
          <div className="ui-empty py-14"><span className="text-sm font-semibold animate-pulse">Memuat data santri...</span></div>
        ) : filteredSantri.length === 0 ? (
          <div className="ui-empty py-14">
            <p className="text-sm font-bold text-slate-700">Tidak ada data santri yang cocok</p>
            <p className="text-xs text-slate-500">Coba ubah filter label atau kata kunci pencarian.</p>
          </div>
        ) : (
          <>
            {/* Header List Desktop */}
            <div className="hidden sm:flex items-center px-6 py-3.5 bg-slate-50/50 border-b border-slate-200/80 text-[11px] font-extrabold text-slate-500 uppercase tracking-wider">
              <div className="flex-[2]">Nama Lengkap</div>
              <div className="flex-1">No. WhatsApp Wali</div>
              <div className="flex-[2]">Label / Kelas</div>
              <div className="w-32 text-center">Aksi</div>
            </div>

            {/* List Body Responsive */}
            <div className="divide-y divide-slate-100">
              {filteredSantri.map((item) => (
                <div key={item.id} className="flex flex-col sm:flex-row sm:items-center px-4 sm:px-6 py-4 hover:bg-slate-50/80 transition gap-3 sm:gap-4">
                  {/* Tampilan Mobile: Nama & WA Di Atas */}
                  <div className="flex justify-between items-start sm:hidden">
                    <div className="font-bold text-slate-800 text-sm">{item.name}</div>
                    <div className="text-slate-500 font-medium text-xs">{item.phone || '-'}</div>
                  </div>

                  {/* Tampilan Desktop */}
                  <div className="hidden sm:block flex-[2] font-bold text-slate-800 text-sm">{item.name}</div>
                  <div className="hidden sm:block flex-1 text-slate-600 font-medium text-sm">{item.phone || '-'}</div>
                  
                  {/* Kolom Label */}
                  <div className="flex-[2]">
                    <div className="flex flex-wrap gap-1">
                      {parseTags(item.tag).length > 0 ? (
                        parseTags(item.tag).map(t => (
                          <span key={t} className="text-[10px] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider text-slate-600">
                            {t}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider text-rose-700">
                          Tanpa Label • Tunggakan Rp {(unpaidBySantriId.get(item.id) || 0).toLocaleString('id-ID')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Kolom Aksi: PURE ICON-ONLY on Table Row! */}
                  <div className="w-full sm:w-32 flex justify-start sm:justify-center items-center gap-1.5">
                    <IconButton
                      label="Buka QR & Portal Santri"
                      icon={<QrCode size={15} className="text-emerald-700" />}
                      iconOnly={true}
                      variant="gray"
                      size="sm"
                      onClick={() => { setSelectedSantri(item); setIsQRModalOpen(true); }}
                    />
                    <IconButton
                      label="Edit Data Santri"
                      icon={<Edit size={15} className="text-amber-700" />}
                      iconOnly={true}
                      variant="gray"
                      size="sm"
                      onClick={() => { 
                        setFormMode('single'); 
                        setFormData({ id: item.id, name: item.name, tags: parseTags(item.tag), newTag: '', phone: item.phone || '' }); 
                        setIsModalOpen(true); 
                      }}
                    />
                    <IconButton
                      label="Hapus Santri"
                      icon={<Trash2 size={15} className="text-rose-600" />}
                      iconOnly={true}
                      variant="gray"
                      size="sm"
                      onClick={() => handleDeleteSantri(item.id, item.name)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal Salin Link Massal */}
      {isCopyModalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 max-h-[90vh] flex flex-col border-t-8 border-sky-500">
            <div className="flex justify-between items-center mb-5 shrink-0">
              <h3 className="font-black text-xl text-slate-800 flex items-center">
                <Copy className="mr-2 text-sky-600"/> Salin Link Massal untuk Wali
              </h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                iconOnly={true} 
                variant="ghost" 
                onClick={() => setIsCopyModalOpen(false)} 
              />
            </div>
            
            <div className="mb-4 shrink-0">
              <p className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Filter Target Salin:</p>
              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
                <button 
                  onClick={() => setCopyLabels([])} 
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                    copyLabels.length === 0 ? 'bg-sky-600 text-white border-sky-600 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Semua Santri
                </button>
                {labels.map(l => (
                  <button 
                    key={l} 
                    onClick={() => setCopyLabels(handleToggleSmartLabel(copyLabels, l))} 
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                      copyLabels.includes(l) ? 'bg-sky-600 text-white border-sky-600 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {l} {copyLabels.includes(l) && '✓'}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-5 flex-1 min-h-[180px] flex flex-col">
              <p className="text-xs text-slate-500 mb-2 shrink-0">
                Format link disesuaikan: <b>Nama : Link</b>.
              </p>
              <textarea 
                readOnly 
                value={getCopyText()} 
                className="w-full flex-1 border border-slate-200 rounded-2xl p-4 text-xs bg-slate-50 outline-none whitespace-pre focus:ring-2 focus:ring-emerald-500/20 font-mono resize-none text-slate-700"
              />
            </div>

            <div className="flex justify-end shrink-0 pt-4 border-t border-slate-100">
              <IconButton
                label={copySuccess ? "Berhasil Disalin ke Clipboard!" : "Salin ke Clipboard"}

                variant={copySuccess ? "emerald" : "sky"}
                size="md"
                icon={copySuccess ? <CheckCircle2 size={16} /> : <Copy size={16} />}
                onClick={executeCopy}
                className="w-full justify-center"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Manajemen Label & Kelas Terpadu */}
      <LabelManagementModal
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
        onLabelsUpdated={fetchData}
      />

      {/* Modal Tambah/Edit Santri */}
      {isModalOpen && (
        <div {...santriModalDialogProps} aria-label={formData.id ? 'Edit Data Santri' : 'Tambah Santri'} className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden max-h-[90dvh] flex flex-col border-t-8 border-emerald-800">
            <div className="flex justify-between items-center p-6 border-b border-slate-100 shrink-0">
              <h3 className="font-black text-xl text-slate-800">{formData.id ? 'Edit Data Santri' : 'Tambah Santri'}</h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                iconOnly={true} 
                variant="ghost" 
                onClick={() => setIsModalOpen(false)} 
              />
            </div>
            <div className="p-6 overflow-y-auto">
              {!formData.id && (
                <div className="flex gap-2 mb-6 bg-slate-100 p-1.5 rounded-2xl">
                  <button 
                    type="button" 
                    onClick={() => setFormMode('single')} 
                    className={`flex-1 py-2 text-sm font-bold rounded-xl transition ${
                      formMode === 'single' ? 'bg-white shadow-xs text-slate-800' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Individu
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setFormMode('mass')} 
                    className={`flex-1 py-2 text-sm font-bold rounded-xl transition ${
                      formMode === 'mass' ? 'bg-white shadow-xs text-slate-800' : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Massal
                  </button>
                </div>
              )}

              <form onSubmit={handleSaveSantri} className="space-y-4">
                {formMode === 'single' ? (
                  <>
                    <div>
                      <label htmlFor="bayar-santri-name" className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">Nama Lengkap Santri</label>
                      <input 
                        id="bayar-santri-name"
                        required 
                        disabled={isSavingSantri}
                        value={formData.name} 
                        onChange={e => setFormData({ ...formData, name: e.target.value })} 
                        className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold text-slate-700 transition" 
                        placeholder="Misal: Ahmad Zaki" 
                      />
                    </div>
                    <div>
                      <label htmlFor="bayar-santri-phone" className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">No. WhatsApp Wali (Opsional)</label>
                      <div className="flex gap-2 items-center w-full">
                        <input 
                          id="bayar-santri-phone"
                          type="tel" 
                          disabled={isSavingSantri}
                          value={formData.phone} 
                          onChange={e => setFormData({ ...formData, phone: e.target.value })} 
                          className="flex-1 min-w-0 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold text-slate-700 transition" 
                          placeholder="Contoh: 08123456789" 
                        />
                        <button 
                          type="button" 
                          onClick={handlePickContact} 
                          className="shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 px-4 py-3 rounded-xl font-bold transition flex items-center justify-center shadow-xs" 
                          title="Ambil dari Kontak HP"
                          aria-label="Ambil nomor dari Kontak HP"
                        >
                          <Contact size={20} />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <label htmlFor="bayar-santri-mass" className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">Daftar Nama &amp; WA (Format: Nama, No WA)</label>
                    <textarea 
                      id="bayar-santri-mass"
                      required 
                      rows={6} 
                      disabled={isSavingSantri}
                      placeholder="Ahmad Zaki, 0812345678&#10;Budi Santoso, +628987654&#10;Muhammad Ali" 
                      value={massNames} 
                      onChange={e => setMassNames(e.target.value)} 
                      className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/20 font-medium text-slate-700 transition leading-relaxed" 
                    />
                    <p className="text-[11px] text-slate-600 mt-1.5 font-semibold">Gunakan tanda koma (,) untuk memisahkan Nama dan Nomor WA.</p>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-2 uppercase tracking-widest">Pilih Label / Kelas</label>
                  <div className="flex flex-wrap gap-2 mb-3 bg-slate-50 p-3 rounded-xl border border-slate-200 max-h-36 overflow-y-auto">
                    {modalAvailableLabels.map(l => (
                      <label key={l} className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <input 
                          type="checkbox" 
                          checked={formData.tags.includes(l)} 
                          onChange={(e) => {
                            if (e.target.checked) setFormData({ ...formData, tags: [...formData.tags, l] });
                            else setFormData({ ...formData, tags: formData.tags.filter(t => t !== l) });
                          }} 
                          className="accent-emerald-700 w-4 h-4 rounded" 
                        />
                        {l}
                      </label>
                    ))}
                  </div>
                  <input 
                    placeholder="+ Tambah Label Baru (Ketik di sini)" 
                    value={formData.newTag} 
                    onChange={e => setFormData({ ...formData, newTag: e.target.value })} 
                    className="w-full border border-sky-200 rounded-xl px-4 py-2.5 bg-sky-50/50 outline-none focus:ring-2 focus:ring-sky-500/20 font-bold text-sky-900 transition text-sm" 
                  />
                </div>

                <div className="flex justify-end gap-2 pt-4 mt-2 border-t border-slate-100">
                  <IconButton
                    type="button"
                    label="Batal"
                    variant="gray"
                    size="md"
                    disabled={isSavingSantri}
                    onClick={() => setIsModalOpen(false)}
                  />
                  <IconButton
                    type="submit"
                    label={isSavingSantri ? 'Menyimpan...' : 'Simpan Data'}
                    variant="emerald"
                    size="md"
                    disabled={isSavingSantri}
                    icon={isSavingSantri ? <Loader2 size={16} className="animate-spin" /> : undefined}
                  />
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal QR Code */}
      {isQRModalOpen && selectedSantri && (
        <div {...qrModalDialogProps} aria-labelledby="qr-modal-title" className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 w-full max-w-sm max-h-[90dvh] overflow-y-auto text-center relative shadow-2xl border-t-8 border-emerald-800">
            <IconButton 
              label="Tutup" 
              icon={<X size={18}/>} 
              variant="ghost" 
              onClick={() => setIsQRModalOpen(false)} 
              className="absolute top-4 right-4"
            />
            <h3 id="qr-modal-title" className="font-black text-xl mb-6 text-slate-800">Tautan &amp; QR Portal Santri</h3>
            <div className="flex justify-center mb-6 p-5 bg-white border-2 border-slate-100 rounded-3xl shadow-xs inline-block">
              <QRCodeSVG value={`${window.location.origin}/s/${selectedSantri.kode_unik}`} size={180} />
            </div>
            <p className="text-lg text-slate-800 mb-1 font-black">{selectedSantri.name}</p>
            <p className="text-[11px] text-slate-600 font-bold uppercase mb-6 tracking-widest">
              {parseTags(selectedSantri.tag).join(', ') || 'Tanpa Label'} {selectedSantri.phone ? `• ${selectedSantri.phone}` : ''}
            </p>
            <IconButton
              label="Salin Link Portal Santri"
              variant="emerald"
              size="lg"
              icon={<Share2 size={18} />}
              onClick={async () => { 
                await navigator.clipboard.writeText(`${window.location.origin}/s/${selectedSantri.kode_unik}`); 
                alert('Tautan Portal Santri (Keuangan & Akademik) berhasil disalin!'); 
              }}
              className="w-full justify-center"
            />
          </div>
        </div>
      )}
    </div>
  );
}
