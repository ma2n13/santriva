import { useState, useEffect, useCallback, useMemo, useDeferredValue } from 'react';
import { 
  CopyCheck, GitMerge, Trash2, CheckCircle2, AlertCircle, 
  Search, RefreshCw, X, Loader2, Sparkles, Filter, CheckSquare, 
  Square, Layers, Eye, EyeOff, Info, User, MapPin, 
  Award, BookOpen, Clock, ShieldCheck, Undo2, Target
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { 
  findDuplicateSantri, mergeSantri, deleteDuplicateSantri, 
  batchMergeSantri, batchDeleteSantri,
  standardizeAllDatabaseNames, 
  ignoreDuplicateGroup, unignoreDuplicateGroup, ignoreSingleSantri,
  type DuplicateGroup, type DuplicateItem 
} from '../services/duplicateService';
import { formatSantriName } from '../utils/nameFormat';
import { IconButton } from './common/IconButton';
import { useDraggableModal } from '../hooks/useDraggableModal';

interface DuplicateReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataChanged: () => void;
}

import { formatDateShortID } from '../utils/dateFormat';

const formatDateDisplay = (val: string | null | undefined) => formatDateShortID(val, '-');

export default function DuplicateReviewModal({
  isOpen,
  onClose,
  onDataChanged
}: DuplicateReviewModalProps) {
  const { handleProps: mainDragHandle, modalStyle: mainModalStyle } = useDraggableModal(isOpen);
  const [activeTab, setActiveTab] = useState<'review' | 'ignored' | 'standardize'>('review');
  const [loading, setLoading] = useState(true);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateGroup[]>([]);
  const [filterActiveOnly, setFilterActiveOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Pilihan Data Tujuan Penggabungan per kelompok: key = normalizedName, value = targetId
  const [selectedPrimaries, setSelectedPrimaries] = useState<Record<string, string>>({});

  // Checkbox pilihan beberapa duplikat (ID santri yang dipilih untuk digabung / dihapus)
  const [selectedDuplicateIds, setSelectedDuplicateIds] = useState<Set<string>>(new Set());

  // Status proses aksi
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // State Modal Dialog Pemilihan Tujuan Penggabungan Khusus (jika ingin gabung ke nama non-utama)
  const [mergeTargetModal, setMergeTargetModal] = useState<{ sourceItem: DuplicateItem; group: DuplicateGroup } | null>(null);
  const [selectedMergeDestinationId, setSelectedMergeDestinationId] = useState<string>('');

  // State Standarisasi Nama
  const [isStandardizing, setIsStandardizing] = useState(false);
  const [standardizeProgress, setStandardizeProgress] = useState<{ current: number; total: number; currentName: string } | null>(null);
  const [standardizeResult, setStandardizeResult] = useState<{ totalChecked: number; totalUpdated: number } | null>(null);

  // State Modal Detail Santri
  const [detailModalItem, setDetailModalItem] = useState<DuplicateItem | null>(null);
  const [detailModalGroup, setDetailModalGroup] = useState<DuplicateGroup | null>(null);
  const [detailLogs, setDetailLogs] = useState<any[]>([]);
  const [detailCatatan, setDetailCatatan] = useState<any[]>([]);
  const [detailPrestasi, setDetailPrestasi] = useState<any[]>([]);
  const [loadingDetailExtra, setLoadingDetailExtra] = useState(false);
  const [detailSelectedDestinationId, setDetailSelectedDestinationId] = useState<string>('');

  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setNotification({ type, msg });
    setTimeout(() => setNotification(null), 4000);
  }, []);

  // Fetch Duplikat secara instan (menggunakan bulk query relasi)
  const loadDuplicates = useCallback(async () => {
    setLoading(true);
    try {
      const groups = await findDuplicateSantri();
      setDuplicateGroups(groups);

      // Default pilih item teratas (skor tertinggi / aktif) sebagai Target Utama
      const defaultPrimaries: Record<string, string> = {};
      groups.forEach(g => {
        if (g.items.length > 0) {
          defaultPrimaries[g.normalizedName] = g.items[0].santri.id;
        }
      });
      setSelectedPrimaries(defaultPrimaries);
      setSelectedDuplicateIds(new Set());
    } catch (err: any) {
      showToast(err.message || 'Gagal memuat daftar nama dobel', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOpen) {
      loadDuplicates();
      setStandardizeResult(null);
    }
  }, [isOpen, loadDuplicates]);

  // Filter kelompok duplikat berdasarkan toggle aktif & search bar
  const filteredGroups = useMemo(() => {
    let list = [...duplicateGroups];
    if (filterActiveOnly) {
      list = list.filter(g => g.hasActive);
    }
    if (deferredSearchQuery.trim()) {
      const q = deferredSearchQuery.toLowerCase().trim();
      list = list.filter(g => 
        g.displayName.toLowerCase().includes(q) || 
        g.items.some(it => it.santri.nama_lengkap.toLowerCase().includes(q))
      );
    }
    return list;
  }, [duplicateGroups, filterActiveOnly, deferredSearchQuery]);

  // Kelompok aktif (bukan diabaikan) dan kelompok yang diabaikan
  const unignoredGroups = useMemo(() => filteredGroups.filter(g => !g.isIgnored), [filteredGroups]);
  const ignoredGroups = useMemo(() => filteredGroups.filter(g => g.isIgnored), [filteredGroups]);

  // Helper untuk toggle centang duplikat tunggal
  const toggleSelectDuplicate = (id: string) => {
    setSelectedDuplicateIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Helper untuk ganti Tujuan Penggabungan (bisa siapa saja di grup)
  const handleSetTarget = (normalizedName: string, newTargetId: string) => {
    setSelectedPrimaries(prev => ({ ...prev, [normalizedName]: newTargetId }));
    // Hapus dari centang pilihan jika sebelumnya tercentang
    setSelectedDuplicateIds(prev => {
      const next = new Set(prev);
      next.delete(newTargetId);
      return next;
    });
  };

  // Helper centang semua duplikat dalam satu grup
  const handleToggleGroupSelect = (group: DuplicateGroup) => {
    const targetId = selectedPrimaries[group.normalizedName] || group.items[0]?.santri.id;
    const dupItems = group.items.filter(i => i.santri.id !== targetId);
    const allSelected = dupItems.every(i => selectedDuplicateIds.has(i.santri.id));

    setSelectedDuplicateIds(prev => {
      const next = new Set(prev);
      dupItems.forEach(i => {
        if (allSelected) next.delete(i.santri.id);
        else next.add(i.santri.id);
      });
      return next;
    });
  };

  // Helper centang semua duplikat rekomendasi di seluruh grup aktif yang tampil
  const handleSelectAllRecommended = () => {
    setSelectedDuplicateIds(prev => {
      const next = new Set(prev);
      unignoredGroups.forEach(g => {
        const targetId = selectedPrimaries[g.normalizedName] || g.items[0]?.santri.id;
        g.items.forEach(i => {
          if (i.santri.id !== targetId) {
            next.add(i.santri.id);
          }
        });
      });
      return next;
    });
  };

  // Helper hapus pilihan semua centang
  const handleClearSelection = () => {
    setSelectedDuplicateIds(new Set());
  };

  // Buka Modal Detail Santri & Muat Riwayat Log, Catatan, Prestasi
  const handleOpenDetail = async (item: DuplicateItem, group: DuplicateGroup) => {
    setDetailModalItem(item);
    setDetailModalGroup(group);
    setDetailLogs([]);
    setDetailCatatan([]);
    setDetailPrestasi([]);
    setLoadingDetailExtra(true);

    // Default tujuan penggabungan: santri lain pertama di grup
    const otherSantri = group.items.filter(i => i.santri.id !== item.santri.id);
    if (otherSantri.length > 0) {
      setDetailSelectedDestinationId(otherSantri[0].santri.id);
    }

    try {
      const [logsRes, catRes, presRes] = await Promise.all([
        supabase
          .from('log_pelanggaran')
          .select('*, master_jenis(nama, tipe)')
          .eq('santri_id', item.santri.id)
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('santri_catatan')
          .select('*')
          .eq('santri_id', item.santri.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('santri_prestasi')
          .select('*')
          .eq('santri_id', item.santri.id)
          .order('created_at', { ascending: false })
      ]);

      setDetailLogs(logsRes.data || []);
      setDetailCatatan(catRes.data || []);
      setDetailPrestasi(presRes.data || []);
    } catch (e) {
      console.warn('Gagal memuat relasi detail santri:', e);
    } finally {
      setLoadingDetailExtra(false);
    }
  };

  const handleCloseDetail = () => {
    setDetailModalItem(null);
    setDetailModalGroup(null);
  };

  // UPDATE STATE OPTIMIS LOKAL (Tanpa loading ulang lambat)
  const removeProcessedItemsLocally = (
    targetId: string, 
    removedIds: string[], 
    normalizedName: string,
    addedLogs: number = 0
  ) => {
    setDuplicateGroups(prevGroups => {
      return prevGroups
        .map(g => {
          if (g.normalizedName !== normalizedName) return g;

          const targetItem = g.items.find(i => i.santri.id === targetId);
          const updatedTarget: DuplicateItem | undefined = targetItem ? {
            ...targetItem,
            logsCount: targetItem.logsCount + addedLogs,
            santri: {
              ...targetItem.santri,
              status: 'Aktif'
            }
          } : undefined;

          const remainingItems = g.items
            .filter(i => !removedIds.includes(i.santri.id))
            .map(i => (i.santri.id === targetId && updatedTarget ? updatedTarget : i));

          return {
            ...g,
            items: remainingItems,
            hasActive: remainingItems.some(i => i.santri.status === 'Aktif')
          };
        })
        .filter(g => g.items.length > 1); // Jika tinggal 1, grup selesai diselesaikan!
    });

    // Bersihkan dari selectedDuplicateIds
    setSelectedDuplicateIds(prev => {
      const next = new Set(prev);
      removedIds.forEach(id => next.delete(id));
      return next;
    });
  };

  // Handler Gabungkan 1 Santri ke Santri Tertentu (Bisa Nama Utama atau Non-Utama)
  const handleMergeToTarget = async (group: DuplicateGroup, sourceId: string, targetId: string) => {
    if (sourceId === targetId) {
      return showToast('Santri asal dan santri tujuan tidak boleh sama.', 'error');
    }

    const sourceItem = group.items.find(i => i.santri.id === sourceId);
    const targetItem = group.items.find(i => i.santri.id === targetId);

    const confirmMsg = `Konfirmasi Penggabungan Fleksibel:\n\n` +
      `Data yang Akan Digabung & Dihapus:\n• ${formatSantriName(sourceItem?.santri.nama_lengkap)} (${sourceItem?.santri.status}, Kls ${sourceItem?.santri.kelas || '-'}, ${sourceItem?.logsCount} logs)\n\n` +
      `Akan Digabungkan ke Data Tujuan:\n• ${formatSantriName(targetItem?.santri.nama_lengkap)} (${targetItem?.santri.status}, Kls ${targetItem?.santri.kelas || '-'}, ${targetItem?.logsCount} logs)\n\n` +
      `Seluruh riwayat takziran & tagihan akan dialihkan ke Data Tujuan. Lanjutkan?`;

    if (!confirm(confirmMsg)) return;

    setProcessingId(sourceId);
    try {
      const res = await mergeSantri(targetId, sourceId);
      removeProcessedItemsLocally(targetId, [sourceId], group.normalizedName, sourceItem?.logsCount || 0);
      showToast(res.message, 'success');
      onDataChanged();
      setMergeTargetModal(null);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Handler Klik Tombol Gabungkan pada Baris: jika grup punya > 2 santri, buka modal pilih tujuan
  const handleRowMergeClick = (group: DuplicateGroup, item: DuplicateItem) => {
    const otherItems = group.items.filter(i => i.santri.id !== item.santri.id);
    if (otherItems.length === 1) {
      // Hanya ada 1 santri lain di kelompok ini, langsung gabungkan ke santri tersebut
      handleMergeToTarget(group, item.santri.id, otherItems[0].santri.id);
    } else {
      // Ada 2 atau lebih santri lain, buka dialog pemilihan tujuan penggabungan
      const currentTarget = selectedPrimaries[group.normalizedName] || otherItems[0].santri.id;
      const initialDest = currentTarget !== item.santri.id ? currentTarget : otherItems[0].santri.id;
      setSelectedMergeDestinationId(initialDest);
      setMergeTargetModal({ sourceItem: item, group });
    }
  };

  // Handler Gabungkan Beberapa Duplikat Terpilih dalam satu grup ke Tujuan yang Ditentukan
  const handleGroupBatchMerge = async (group: DuplicateGroup) => {
    const targetId = selectedPrimaries[group.normalizedName] || group.items[0]?.santri.id;
    const selectedInGroup = group.items
      .filter(i => i.santri.id !== targetId && selectedDuplicateIds.has(i.santri.id))
      .map(i => i.santri.id);

    if (selectedInGroup.length === 0) {
      return showToast('Pilih setidaknya satu data duplikat untuk digabung.', 'error');
    }

    const targetItem = group.items.find(i => i.santri.id === targetId);
    const totalLogsToMove = group.items
      .filter(i => selectedInGroup.includes(i.santri.id))
      .reduce((sum, i) => sum + i.logsCount, 0);

    const confirmMsg = `Gabungkan ${selectedInGroup.length} data terpilih ke Data Tujuan:\n• "${formatSantriName(targetItem?.santri.nama_lengkap)}" (${targetItem?.santri.status}, Kls ${targetItem?.santri.kelas || '-'})?\n\nTotal ${totalLogsToMove} log riwayat akan dipindahkan ke data tujuan.`;
    if (!confirm(confirmMsg)) return;

    setIsBatchProcessing(true);
    try {
      const res = await batchMergeSantri(targetId, selectedInGroup);
      removeProcessedItemsLocally(targetId, selectedInGroup, group.normalizedName, totalLogsToMove);
      showToast(res.message, 'success');
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsBatchProcessing(false);
    }
  };

  // Handler Hapus Duplikat Tunggal (Instan & Optimis)
  const handleDeleteSingle = async (group: DuplicateGroup, item: DuplicateItem) => {
    const targetId = selectedPrimaries[group.normalizedName] || group.items[0].santri.id;
    const confirmMsg = item.logsCount > 0
      ? `PERINGATAN: Santri "${item.santri.nama_lengkap}" memiliki ${item.logsCount} riwayat log takziran!\n\nJika dihapus, log tersebut akan hilang permanen.\nSaran: Gunakan "Gabungkan Data" agar riwayat takzirannya tetap aman.\n\nYakin tetap ingin menghapus?`
      : `Hapus rekaman duplikat "${item.santri.nama_lengkap}" (${item.santri.status})?`;

    if (!confirm(confirmMsg)) return;

    setProcessingId(item.santri.id);
    try {
      await deleteDuplicateSantri(item.santri.id, true);
      removeProcessedItemsLocally(targetId, [item.santri.id], group.normalizedName, 0);
      showToast(`Data duplikat "${formatSantriName(item.santri.nama_lengkap)}" berhasil dihapus.`, 'success');
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Handler Hapus Beberapa Duplikat Terpilih dalam satu grup
  const handleGroupBatchDelete = async (group: DuplicateGroup) => {
    const targetId = selectedPrimaries[group.normalizedName] || group.items[0]?.santri.id;
    const selectedInGroup = group.items
      .filter(i => i.santri.id !== targetId && selectedDuplicateIds.has(i.santri.id))
      .map(i => i.santri.id);

    if (selectedInGroup.length === 0) {
      return showToast('Pilih setidaknya satu data duplikat untuk dihapus.', 'error');
    }

    const hasLogs = group.items.some(i => selectedInGroup.includes(i.santri.id) && i.logsCount > 0);
    const confirmMsg = hasLogs
      ? `PERINGATAN: Beberapa dari ${selectedInGroup.length} santri yang dipilih memiliki riwayat log takziran!\n\nYakin tetap ingin menghapus seluruh ${selectedInGroup.length} santri terpilih?`
      : `Hapus ${selectedInGroup.length} data santri duplikat yang dipilih dari kelompok ini?`;

    if (!confirm(confirmMsg)) return;

    setIsBatchProcessing(true);
    try {
      const res = await batchDeleteSantri(selectedInGroup, true);
      removeProcessedItemsLocally(targetId, selectedInGroup, group.normalizedName, 0);
      showToast(res.message, 'success');
      onDataChanged();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsBatchProcessing(false);
    }
  };

  // Handler Gabungkan Seluruh Duplikat Terpilih di Semua Kelompok
  const handleGlobalBatchMerge = async () => {
    if (selectedDuplicateIds.size === 0) return;

    const count = selectedDuplicateIds.size;
    const confirmMsg = `Konfirmasi Gabung Massal:\n\nApakah Anda yakin ingin menggabungkan seluruh ${count} santri duplikat terpilih ke Data Tujuan masing-masing kelompoknya?\n\nSeluruh riwayat pelanggaran dan absensi akan otomatis dialihkan ke data tujuan.`;
    if (!confirm(confirmMsg)) return;

    setIsBatchProcessing(true);
    let totalMerged = 0;
    try {
      for (const group of unignoredGroups) {
        const targetId = selectedPrimaries[group.normalizedName] || group.items[0]?.santri.id;
        const dupsToMerge = group.items
          .filter(i => i.santri.id !== targetId && selectedDuplicateIds.has(i.santri.id))
          .map(i => i.santri.id);

        if (dupsToMerge.length > 0) {
          const totalLogs = group.items
            .filter(i => dupsToMerge.includes(i.santri.id))
            .reduce((sum, i) => sum + i.logsCount, 0);

          await batchMergeSantri(targetId, dupsToMerge);
          removeProcessedItemsLocally(targetId, dupsToMerge, group.normalizedName, totalLogs);
          totalMerged += dupsToMerge.length;
        }
      }
      showToast(`Berhasil menggabungkan total ${totalMerged} santri duplikat ke data tujuan!`, 'success');
      onDataChanged();
    } catch (err: any) {
      showToast(err.message || 'Gagal menggabungkan sebagian data', 'error');
    } finally {
      setIsBatchProcessing(false);
    }
  };

  // =========================================================================
  // FITUR ABAIKAN: Abaikan Kelompok / Santri agar tidak muncul lagi sebagai duplikat
  // =========================================================================
  const handleIgnoreGroup = async (group: DuplicateGroup): Promise<boolean> => {
    const confirmMsg = `Abaikan kelompok nama "${group.displayName}"?\n\nData santri dalam kelompok ini akan ditandai sebagai individu yang berbeda (bukan duplikat) dan tidak akan ditampilkan lagi dalam daftar review duplikat. Anda dapat membatalkannya kapan saja di tab "Nama Diabaikan".`;
    if (!confirm(confirmMsg)) return false;

    try {
      const santriIds = group.items.map(i => i.santri.id);
      await ignoreDuplicateGroup(group.normalizedName, santriIds);
      
      // Update state lokal optimis
      setDuplicateGroups(prev => prev.map(g => g.normalizedName === group.normalizedName ? { ...g, isIgnored: true } : g));
      showToast(`Kelompok nama "${group.displayName}" berhasil diabaikan dari daftar duplikat.`, 'success');
      return true;
    } catch (err: any) {
      showToast('Gagal mengabaikan kelompok: ' + err.message, 'error');
      return false;
    }
  };

  const handleUnignoreGroup = async (group: DuplicateGroup) => {
    try {
      const santriIds = group.items.map(i => i.santri.id);
      await unignoreDuplicateGroup(group.normalizedName, santriIds);
      
      // Update state lokal optimis
      setDuplicateGroups(prev => prev.map(g => g.normalizedName === group.normalizedName ? { ...g, isIgnored: false } : g));
      showToast(`Kelompok nama "${group.displayName}" dipulihkan kembali ke daftar review duplikat.`, 'success');
    } catch (err: any) {
      showToast('Gagal memulihkan kelompok: ' + err.message, 'error');
    }
  };

  const handleIgnoreSingle = async (item: DuplicateItem, group: DuplicateGroup) => {
    if (!confirm(`Abaikan santri "${formatSantriName(item.santri.nama_lengkap)}" (${item.santri.status}) dari daftar duplikat?`)) return;

    try {
      await ignoreSingleSantri(item.santri.id);
      
      // Hapus santri dari grup secara lokal
      setDuplicateGroups(prev => {
        return prev.map(g => {
          if (g.normalizedName !== group.normalizedName) return g;
          const remaining = g.items.filter(i => i.santri.id !== item.santri.id);
          return {
            ...g,
            items: remaining,
            isIgnored: remaining.length <= 1 ? true : g.isIgnored
          };
        }).filter(g => g.items.length > 1);
      });

      showToast(`Santri "${formatSantriName(item.santri.nama_lengkap)}" berhasil diabaikan dari duplikat.`, 'success');
    } catch (err: any) {
      showToast('Gagal mengabaikan santri: ' + err.message, 'error');
    }
  };

  // Handler Standarisasi Semua Nama Database
  const handleStandardizeAll = async () => {
    if (!confirm('Proses ini akan memeriksa seluruh nama di database Buku Induk dan menyesuaikan penulisannya menjadi standar Title Case (cth: "Ahmad Said", bukan "AHMAD SAID"). Lanjutkan?')) return;

    setIsStandardizing(true);
    setStandardizeResult(null);

    try {
      const res = await standardizeAllDatabaseNames((curr, tot, name) => {
        setStandardizeProgress({ current: curr, total: tot, currentName: name });
      });
      setStandardizeResult(res);
      showToast(`Berhasil menstandarisasikan ${res.totalUpdated} nama santri!`, 'success');
      onDataChanged();
      await loadDuplicates();
    } catch (err: any) {
      showToast(err.message || 'Gagal standarisasi nama', 'error');
    } finally {
      setIsStandardizing(false);
      setStandardizeProgress(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="ui-overlay">
      <div 
        style={mainModalStyle}
        className="ui-modal max-w-4xl w-full flex flex-col"
      >
        
        {/* HEADER MODAL DRAGGABLE */}
        <div 
          {...mainDragHandle}
          className="bg-gradient-to-r from-[#032219] via-[#043325] to-[#021812] text-white p-5 sm:p-6 pb-0 border-b border-emerald-800 shrink-0 cursor-move select-none"
        >
          <div className="flex justify-between items-start mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-800/80 rounded-2xl border border-emerald-700 shadow-inner">
                <CopyCheck className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <h3 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2">
                  Pemeriksaan &amp; Review Nama Dobel
                </h3>
                <p className="text-xs text-emerald-200/80 font-medium">
                  Review santri nama ganda, tentukan tujuan penggabungan bebas, abaikan yang bukan duplikat, atau klik nama untuk melihat detail
                </p>
              </div>
            </div>
            <IconButton
              onClick={onClose}
              icon={<X className="w-5 h-5" />}
              label="Tutup"
              variant="ghost"
              size="sm"
            />
          </div>

          {/* TAB NAVIGASI MODAL */}
          <div role="tablist" aria-label="Tab Pemeriksaan Duplikat" className="flex gap-1.5 text-xs font-bold overflow-x-auto scrollbar-none">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'review'}
              onClick={() => setActiveTab('review')}
              title={`Review Nama Dobel (${unignoredGroups.length})`}
              aria-label={`Review Nama Dobel (${unignoredGroups.length})`}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'review'
                  ? 'bg-canvas text-emerald-950 shadow-xs'
                  : 'text-emerald-200 hover:bg-emerald-800/50 hover:text-white'
              }`}
            >
              <CopyCheck className="w-4 h-4 text-amber-500 shrink-0" />
              <span>Review Nama Dobel ({unignoredGroups.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ignored'}
              onClick={() => setActiveTab('ignored')}
              title={`Nama Diabaikan (${ignoredGroups.length})`}
              aria-label={`Nama Diabaikan (${ignoredGroups.length})`}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'ignored'
                  ? 'bg-canvas text-emerald-950 shadow-xs'
                  : 'text-emerald-200 hover:bg-emerald-800/50 hover:text-white'
              }`}
            >
              <EyeOff className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Nama Diabaikan ({ignoredGroups.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'standardize'}
              onClick={() => setActiveTab('standardize')}
              title="Standarisasi Format Nama (Title Case)"
              aria-label="Standarisasi Format Nama (Title Case)"
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-t-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'standardize'
                  ? 'bg-canvas text-emerald-950 shadow-xs'
                  : 'text-emerald-200 hover:bg-emerald-800/50 hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Standarisasi Nama</span>
            </button>
          </div>
        </div>

        {/* TOAST NOTIFIKASI */}
        {notification && (
          <div className={`px-6 py-2.5 text-xs font-bold flex items-center justify-between transition-all ${
            notification.type === 'success' ? 'bg-emerald-100 text-emerald-900 border-b border-emerald-200' : 'bg-red-100 text-red-900 border-b border-red-200'
          }`}>
            <div className="flex items-center gap-2">
              {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
              <span>{notification.msg}</span>
            </div>
            <button onClick={() => setNotification(null)} className="text-xs hover:underline cursor-pointer" aria-label="Tutup notifikasi">✕</button>
          </div>
        )}

        {/* BODY TAB 1: REVIEW & PENGGABUNGAN NAMA DOBEL */}
        {activeTab === 'review' && (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 bg-canvas flex-1">
            {/* FILTER & PENCARIAN */}
            <div className="ui-card p-3.5 flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Cari nama santri dobel..."
                  className="ui-input !pl-9 !py-2 !text-xs"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                <IconButton
                  onClick={() => setFilterActiveOnly(prev => !prev)}
                  label={filterActiveOnly ? 'Santri Aktif Saja' : 'Seluruh Duplikat'}
                  icon={<Filter className="w-3.5 h-3.5" />}
                  variant={filterActiveOnly ? 'emerald' : 'gray'}
                  size="sm"
                />

                <IconButton
                  onClick={loadDuplicates}
                  disabled={loading || isBatchProcessing}
                  label={loading ? 'Memuat...' : 'Muat Ulang'}
                  icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
                  variant="gray"
                  size="sm"
                />
              </div>
            </div>

            {/* FLOATING / STICKY BATCH TOOLBAR APABILA ADA ITEM YANG DICENTANG */}
            {selectedDuplicateIds.size > 0 && (
              <div className="sticky top-0 z-10 bg-amber-500 text-slate-950 p-3 rounded-2xl shadow-lg border border-amber-400 flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 bg-amber-600 rounded-xl text-white">
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-black text-xs sm:text-sm">
                      {selectedDuplicateIds.size} Duplikat Terpilih
                    </span>
                    <span className="text-[11px] text-amber-950/80 block sm:inline sm:ml-2">
                      (Centang pilihan duplikat sesuai kebutuhan)
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <IconButton
                    onClick={handleGlobalBatchMerge}
                    disabled={isBatchProcessing}
                    label={isBatchProcessing ? 'Menggabungkan...' : `Gabungkan ${selectedDuplicateIds.size} Terpilih ke Tujuan`}
                    icon={isBatchProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitMerge className="w-4 h-4" />}
                    variant="dark"
                    size="sm"
                  />

                  <IconButton
                    onClick={handleClearSelection}
                    disabled={isBatchProcessing}
                    label="Batal Pilih"
                    icon={<X className="w-4 h-4" />}
                    variant="gray"
                    size="sm"
                  />
                </div>
              </div>
            )}

            {/* QUICK SELECTION ACTIONS */}
            {!loading && unignoredGroups.length > 0 && selectedDuplicateIds.size === 0 && (
              <div className="flex items-center justify-between px-2 text-xs text-gray-500">
                <span>Ditemukan <strong>{unignoredGroups.length}</strong> kelompok santri ganda (Klik nama untuk detail atau ubah tujuan penggabungan)</span>
                <div className="flex items-center gap-2">
                  <IconButton
                    onClick={handleSelectAllRecommended}
                    label="Pilih Semua Duplikat Otomatis"
                    icon={<Layers className="w-3.5 h-3.5 text-amber-600" />}
                    variant="ghost"
                    size="sm"
                  />
                </div>
              </div>
            )}

            {/* DAFTAR KELOMPOK NAMA DOBEL */}
            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center text-gray-400 space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                <span className="text-xs font-bold">Menganalisis nama ganda secara instan...</span>
              </div>
            ) : unignoredGroups.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-gray-300">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
                <h4 className="font-extrabold text-sm text-gray-800">
                  {filterActiveOnly ? 'Tidak Ditemukan Nama Dobel pada Santri Aktif!' : 'Tidak Ada Nama Dobel yang Ditemukan!'}
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  Seluruh nama santri pada filter ini telah bersih dan unik.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {unignoredGroups.map(group => {
                  const currentTargetId = selectedPrimaries[group.normalizedName] || group.items[0]?.santri.id;
                  const targetItem = group.items.find(i => i.santri.id === currentTargetId) || group.items[0];
                  
                  // Filter item selain target tujuan saat ini
                  const nonTargetItems = group.items.filter(i => i.santri.id !== currentTargetId);
                  const selectedInThisGroup = nonTargetItems.filter(i => selectedDuplicateIds.has(i.santri.id));
                  const isAllGroupSelected = nonTargetItems.length > 0 && selectedInThisGroup.length === nonTargetItems.length;

                  return (
                    <div 
                      key={group.normalizedName} 
                      className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden transition-all"
                    >
                      {/* GROUP HEADER DENGAN PILIHAN TUJUAN & BATCH ACTIONS */}
                      <div className="bg-gradient-to-r from-emerald-50 via-gray-50 to-amber-50/40 px-4 py-3 border-b border-gray-200 flex flex-wrap justify-between items-center gap-2">
                        <div className="flex items-center gap-2.5">
                          {/* Checkbox pilih semua duplikat di grup ini */}
                          <button
                            type="button"
                            onClick={() => handleToggleGroupSelect(group)}
                            className="text-gray-500 hover:text-emerald-700 cursor-pointer p-0.5 rounded transition-colors"
                            title={isAllGroupSelected ? 'Batalkan pilihan di kelompok ini' : 'Pilih semua duplikat di kelompok ini'}
                            aria-label={isAllGroupSelected ? 'Batalkan pilihan di kelompok ini' : 'Pilih semua duplikat di kelompok ini'}
                          >
                            {isAllGroupSelected ? (
                              <CheckSquare className="w-4 h-4 text-emerald-600" />
                            ) : selectedInThisGroup.length > 0 ? (
                              <div className="w-4 h-4 bg-emerald-600 text-white rounded flex items-center justify-center text-[10px] font-bold">
                                -
                              </div>
                            ) : (
                              <Square className="w-4 h-4 text-gray-400" />
                            )}
                          </button>

                          <span className="font-black text-sm text-emerald-950 font-display">
                            {group.displayName}
                          </span>
                          <span className="text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300/80 px-2 py-0.5 rounded-full">
                            {group.items.length} Data
                          </span>

                          <span className="text-[11px] text-gray-500 hidden sm:inline">
                            • Tujuan: <strong className="text-emerald-800">{formatSantriName(targetItem.santri.nama_lengkap)}</strong> (Kls {targetItem.santri.kelas || '-'})
                          </span>
                        </div>

                        {/* TOMBOL AKSI KELOMPOK */}
                        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                          {selectedInThisGroup.length > 0 && (
                            <>
                              <IconButton
                                onClick={() => handleGroupBatchMerge(group)}
                                disabled={isBatchProcessing || !!processingId}
                                title={`Gabungkan ${selectedInThisGroup.length} santri terpilih ke target tujuan`}
                                label="Gabung"
                                icon={isBatchProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitMerge className="w-3.5 h-3.5" />}
                                variant="emerald"
                                size="sm"
                              />

                              <IconButton
                                onClick={() => handleGroupBatchDelete(group)}
                                disabled={isBatchProcessing || !!processingId}
                                title={`Hapus ${selectedInThisGroup.length} santri terpilih`}
                                label="Hapus"
                                icon={<Trash2 className="w-3.5 h-3.5" />}
                                variant="rose"
                                size="sm"
                              />
                            </>
                          )}

                          {/* OPSI ABAIKAN: Tandai kelompok ini bukan duplikat */}
                          <IconButton
                            onClick={() => handleIgnoreGroup(group)}
                            label="Abaikan"
                            title="Tandai kelompok ini bukan duplikat (abaikan dari review)"
                            icon={<EyeOff className="w-3.5 h-3.5 text-gray-400 hover:text-gray-700" />}
                            variant="ghost"
                            size="sm"
                          />
                        </div>
                      </div>

                      {/* ITEM CARDS (DATA TUJUAN & DUPLIKAT LAIN) */}
                      <div className="p-3 sm:p-4 space-y-2.5">
                        {group.items.map(item => {
                          const isTarget = currentTargetId === item.santri.id;
                          const isSelected = selectedDuplicateIds.has(item.santri.id);
                          const isProcessing = processingId === item.santri.id;

                          return (
                            <div 
                              key={item.santri.id}
                              className={`p-3.5 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                                isTarget 
                                  ? 'bg-emerald-50/70 border-emerald-400 ring-2 ring-emerald-500/20 shadow-xs' 
                                  : isSelected
                                  ? 'bg-amber-50/50 border-amber-300 ring-1 ring-amber-400/30'
                                  : 'bg-white border-gray-200 hover:border-gray-300'
                              }`}
                            >
                              {/* SISI KIRI: CHECKBOX / PIN TARGET & INFORMASI SANTRI */}
                              <div className="flex items-start gap-3 flex-1">
                                {!isTarget ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleSelectDuplicate(item.santri.id)}
                                    className="mt-1 text-gray-500 hover:text-emerald-700 cursor-pointer p-0.5 rounded transition-colors"
                                    title={isSelected ? 'Batalkan pilihan nama ini' : 'Pilih nama ini untuk digabung/dihapus'}
                                    aria-label={isSelected ? 'Batalkan pilihan nama ini' : 'Pilih nama ini untuk digabung/dihapus'}
                                  >
                                    {isSelected ? (
                                      <CheckSquare className="w-4 h-4 text-emerald-600" />
                                    ) : (
                                      <Square className="w-4 h-4 text-gray-400" />
                                    )}
                                  </button>
                                ) : (
                                  <div className="mt-1 p-0.5 text-emerald-600" title="Target Tujuan Penggabungan (Disimpan)">
                                    <Target className="w-4 h-4 text-emerald-700" />
                                  </div>
                                )}

                                <div className="space-y-1 text-xs flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {/* NAMA SANTRI DAPAT DIKLIK UNTUK MELIHAT DETAIL LENGKAP */}
                                    <button
                                      type="button"
                                      onClick={() => handleOpenDetail(item, group)}
                                      className="font-extrabold text-gray-900 text-sm hover:text-emerald-700 hover:underline cursor-pointer flex items-center gap-1.5 group/name text-left transition-colors"
                                      title="Klik untuk melihat detail lengkap santri ini"
                                      aria-label={`Lihat rincian detail santri ${formatSantriName(item.santri.nama_lengkap)}`}
                                    >
                                      <span>{formatSantriName(item.santri.nama_lengkap)}</span>
                                      <Info className="w-3.5 h-3.5 text-gray-400 group-hover/name:text-emerald-600 shrink-0 transition-colors" />
                                    </button>

                                    <span className="font-mono text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.2 rounded border">
                                      {item.santri.kode_unik}
                                    </span>
                                    {isTarget ? (
                                      <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2 py-0.2 rounded-md shadow-xs flex items-center gap-1">
                                        <Target className="w-3 h-3" /> Target Tujuan (Disimpan)
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-gray-500 bg-gray-100 px-1.5 py-0.2 rounded">
                                        Dapat Digabung
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-600">
                                    <span className={`px-2 py-0.5 rounded font-bold ${
                                      item.santri.status === 'Aktif' 
                                        ? 'bg-emerald-100 text-emerald-900' 
                                        : item.santri.status === 'AKTIF TANPA ROMBEL' 
                                        ? 'bg-amber-100 text-amber-900' 
                                        : 'bg-gray-100 text-gray-700'
                                    }`}>
                                      Status: {item.santri.status}
                                    </span>
                                    {item.santri.kelas && (
                                      <span className="bg-blue-50 text-blue-900 px-2 py-0.5 rounded font-semibold border border-blue-200/60">
                                        {/^kelas\s+/i.test(item.santri.kelas) ? item.santri.kelas : `Kelas ${item.santri.kelas}`}
                                      </span>
                                    )}
                                    {item.santri.asrama && (
                                      <span className="bg-purple-50 text-purple-900 px-2 py-0.5 rounded font-semibold border border-purple-200/60">
                                        {item.santri.asrama}
                                      </span>
                                    )}
                                    {item.santri.nis && (
                                      <span className="text-gray-500 font-mono">NIS: {item.santri.nis}</span>
                                    )}
                                  </div>

                                  {/* STATISTIK LOG / RIWAYAT */}
                                  <div className="flex items-center gap-3 pt-0.5 text-[11px] font-semibold text-gray-500">
                                    <span className={item.logsCount > 0 ? 'text-emerald-700 font-bold' : ''}>
                                      • {item.logsCount} Log Riwayat
                                    </span>
                                    <span>• {item.catatanCount} Catatan</span>
                                    <span>• {item.prestasiCount} Prestasi</span>
                                  </div>
                                </div>
                              </div>

                              {/* TOMBOL TINDAKAN BARIS */}
                              <div className="flex items-center gap-1.5 self-end md:self-center shrink-0 flex-nowrap">
                                {/* Tombol Lihat Detail */}
                                <IconButton
                                  onClick={() => handleOpenDetail(item, group)}
                                  title="Lihat Detail Lengkap Santri"
                                  label="Detail"
                                  icon={<Eye className="w-3.5 h-3.5 text-emerald-700" />}
                                  variant="ghost"
                                  size="sm"
                                />

                                {/* Tombol Jadikan Target Tujuan Penggabungan (Fleksibel, bisa siapa saja) */}
                                {!isTarget && (
                                  <IconButton
                                    onClick={() => handleSetTarget(group.normalizedName, item.santri.id)}
                                    title="Jadikan Sebagai Target Tujuan Penggabungan"
                                    label="Jadikan Target"
                                    icon={<Target className="w-3.5 h-3.5 text-amber-500" />}
                                    variant="ghost"
                                    size="sm"
                                  />
                                )}

                                {!isTarget && (
                                  <>
                                    {/* Tombol Gabungkan: bisa gabung ke target saat ini atau pilih target jika > 2 */}
                                    <IconButton
                                      onClick={() => handleRowMergeClick(group, item)}
                                      disabled={!!processingId || isBatchProcessing}
                                      label="Gabungkan"
                                      title={`Gabungkan data ini ke ${formatSantriName(targetItem.santri.nama_lengkap)}`}
                                      icon={isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GitMerge className="w-3.5 h-3.5" />}
                                      variant="emerald"
                                      size="sm"
                                    />

                                    {/* Tombol Hapus */}
                                    <IconButton
                                      onClick={() => handleDeleteSingle(group, item)}
                                      disabled={!!processingId || isBatchProcessing}
                                      title="Hapus duplikat ini secara permanen"
                                      label="Hapus"
                                      icon={<Trash2 className="w-3.5 h-3.5" />}
                                      variant="rose"
                                      size="sm"
                                    />

                                    {/* Tombol Abaikan Santri Ini */}
                                    <IconButton
                                      onClick={() => handleIgnoreSingle(item, group)}
                                      label="Abaikan"
                                      title="Tandai santri ini bukan duplikat (abaikan dari review)"
                                      icon={<EyeOff className="w-3.5 h-3.5 text-gray-400" />}
                                      variant="ghost"
                                      size="sm"
                                    />
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* BODY TAB 2: DAFTAR NAMA DIABAIKAN (BUKAN DUPLIKAT) */}
        {activeTab === 'ignored' && (
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 bg-gray-50 flex-1">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex items-start gap-3">
              <EyeOff className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-extrabold text-sm text-amber-900">
                  Daftar Nama yang Diabaikan (Bukan Duplikat)
                </h4>
                <p className="mt-1 text-gray-600 leading-relaxed">
                  Kelompok nama di bawah ini telah ditandai sebagai santri yang berbeda meskipun memiliki nama yang sama. Kelompok ini tidak akan muncul di daftar review duplikat. Anda dapat membatalkan status abaikan kapan saja untuk menampilkannya kembali.
                </p>
              </div>
            </div>

            {ignoredGroups.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-gray-300">
                <CheckCircle2 className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                <h4 className="font-extrabold text-sm text-gray-700">
                  Belum Ada Nama yang Diabaikan
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  Jika ada santri yang memiliki nama sama namun merupakan individu berbeda, klik tombol icon <em>Abaikan</em> pada kelompok tersebut.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {ignoredGroups.map(group => (
                  <div key={group.normalizedName} className="bg-white rounded-2xl border border-gray-200 shadow-xs p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-sm text-gray-900 font-display">
                          {group.displayName}
                        </span>
                        <span className="text-[10px] font-extrabold bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full border">
                          {group.items.length} Santri Berbeda
                        </span>
                        <span className="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded border border-amber-300">
                          Diabaikan
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-gray-600 pt-1">
                        {group.items.map(it => (
                          <span key={it.santri.id} className="bg-gray-50 border px-2 py-0.5 rounded-md text-[11px]">
                            {formatSantriName(it.santri.nama_lengkap)} ({it.santri.status}, Kls {it.santri.kelas || '-'})
                          </span>
                        ))}
                      </div>
                    </div>

                    <IconButton
                      onClick={() => handleUnignoreGroup(group)}
                      label="Batal Abaikan (Tampilkan Kembali)"
                      icon={<Undo2 className="w-4 h-4 text-emerald-600" />}
                      variant="emerald"
                      size="sm"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* BODY TAB 3: STANDARISASI FORMAT NAMA */}
        {activeTab === 'standardize' && (
          <div className="p-6 overflow-y-auto space-y-6 bg-gray-50 flex-1">
            <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-600">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="font-extrabold text-base text-gray-900">
                    Standar Penulisan Nama Santri: Title Case
                  </h4>
                  <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                    Sistem kini menetapkan standar resmi penulisan nama seperti <strong className="text-emerald-800">Ahmad Said</strong> (bukan kapital semua seperti <span className="font-mono text-red-600">AHMAD SAID</span> atau huruf kecil semua).
                  </p>
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2 text-xs">
                <h5 className="font-bold text-emerald-900 uppercase tracking-wide">
                  Aturan Otomatis yang Diterapkan:
                </h5>
                <ul className="list-disc list-inside space-y-1 text-emerald-950 font-medium">
                  <li><strong>Tampilan Otomatis:</strong> Di seluruh modul (Buku Induk, Absensi, Takziran, Wali Portal, Admin Review), nama otomatis ditampilkan dalam standar Title Case.</li>
                  <li><strong>Penyimpanan Otomatis:</strong> Setiap pendaftaran santri baru, edit data, maupun impor file Excel akan otomatis disesuaikan format namanya sebelum disimpan.</li>
                  <li><strong>Penanganan Khusus:</strong> Nama dengan tanda petik/apostrof internal (seperti <em>Ma'arif</em>, <em>Syifa'ul</em>, <em>Syafi'i</em>) dan partikel <em>Al-</em> tetap mempertahankan ejaan aslinya yang benar.</li>
                </ul>
              </div>

              {/* INDIKATOR PROGRES STANDARISASI DATABASE */}
              {isStandardizing && standardizeProgress && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2 text-xs animate-pulse">
                  <div className="flex justify-between items-center font-bold text-amber-900">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
                      Menstandarisasikan: {standardizeProgress.currentName}
                    </span>
                    <span className="font-mono">
                      {standardizeProgress.current} / {standardizeProgress.total}
                    </span>
                  </div>
                  <div className="w-full bg-amber-200 rounded-full h-2 overflow-hidden">
                    <div 
                      className="bg-amber-600 h-2 rounded-full transition-all duration-200" 
                      style={{ width: `${Math.round((standardizeProgress.current / standardizeProgress.total) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* LAPORAN SUKSES */}
              {standardizeResult && (
                <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex items-center gap-3 text-emerald-900 text-xs font-bold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>
                    Berhasil memeriksa {standardizeResult.totalChecked} santri dan memperbarui {standardizeResult.totalUpdated} nama menjadi standar Title Case!
                  </span>
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <IconButton
                  onClick={handleStandardizeAll}
                  disabled={isStandardizing}
                  label={isStandardizing ? 'Menstandarisasikan Database...' : 'Mulai Standarisasi Semua Nama'}
                  icon={isStandardizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-400" />}
                  variant="emerald"
                />
              </div>
            </div>
          </div>
        )}

        {/* MODAL FOOTER */}
        <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end shrink-0">
          <IconButton
            onClick={onClose}
            label="Tutup"
            icon={<X className="w-4 h-4" />}
            variant="gray"
          />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* DIALOG: PILIH TUJUAN PENGGABUNGAN (JIKA GABUNG KE NON-UTAMA / FLEKSIBEL) */}
      {/* ========================================================================= */}
      {mergeTargetModal && (() => {
        const { sourceItem, group } = mergeTargetModal;
        const candidateTargets = group.items.filter(i => i.santri.id !== sourceItem.santri.id);

        return (
          <div className="ui-overlay !z-[65]">
            <div className="ui-modal max-w-lg">
              <div className="ui-modal-header">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl shrink-0">
                    <Target className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-black text-sm text-slate-900 truncate">
                      Pilih Santri Tujuan Penggabungan
                    </h4>
                    <p className="text-[11px] text-slate-500 truncate">
                      Data "{formatSantriName(sourceItem.santri.nama_lengkap)}" akan digabungkan ke data pilihan Anda
                    </p>
                  </div>
                </div>
                <IconButton
                  onClick={() => setMergeTargetModal(null)}
                  icon={<X className="w-4 h-4" />}
                  label="Tutup"
                  variant="ghost"
                  size="sm"
                />
              </div>

              <div className="ui-modal-body space-y-2 text-xs">
                <p className="font-bold text-slate-700">Pilih salah satu santri sebagai penerima (Target):</p>
                <div className="space-y-2">
                  {candidateTargets.map(candidate => {
                    const isSelected = selectedMergeDestinationId === candidate.santri.id;

                    return (
                      <div
                        key={candidate.santri.id}
                        onClick={() => setSelectedMergeDestinationId(candidate.santri.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-slate-900">
                            <span className="truncate">{formatSantriName(candidate.santri.nama_lengkap)}</span>
                            <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-500 shrink-0">
                              {candidate.santri.kode_unik}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            <span>Status: <strong>{candidate.santri.status}</strong></span>
                            <span>• Kelas: <strong>{candidate.santri.kelas || '-'}</strong></span>
                            <span>• {candidate.logsCount} logs</span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {isSelected ? (
                            <span className="ui-badge ui-badge-emerald">
                              Tujuan
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold">
                              Pilih
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="ui-modal-footer">
                <IconButton
                  onClick={() => setMergeTargetModal(null)}
                  label="Batal"
                  icon={<X className="w-4 h-4" />}
                  variant="gray"
                  size="sm"
                />

                <IconButton
                  onClick={() => handleMergeToTarget(group, sourceItem.santri.id, selectedMergeDestinationId)}
                  disabled={!selectedMergeDestinationId}
                  label="Gabungkan ke Santri Terpilih"
                  icon={<GitMerge className="w-4 h-4" />}
                  variant="emerald"
                  size="sm"
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* MODAL DIALOG: DETAIL LENGKAP SANTRI (DIBUKA SAAT NAMA DIKLIK)             */}
      {/* ========================================================================= */}
      {detailModalItem && detailModalGroup && (() => {
        const currentTargetId = selectedPrimaries[detailModalGroup.normalizedName] || detailModalGroup.items[0]?.santri.id;
        const isTarget = detailModalItem.santri.id === currentTargetId;
        const otherCandidates = detailModalGroup.items.filter(i => i.santri.id !== detailModalItem.santri.id);
        const s = detailModalItem.santri;

        return (
          <div className="ui-overlay !z-[60]">
            <div className="ui-modal max-w-3xl border-emerald-900/30">
              
              {/* HEADER DETAIL STICKY */}
              <div className="sticky top-0 z-20 bg-gradient-to-r from-[#032219] via-[#043325] to-[#021812] text-white px-4 py-3.5 sm:px-5 flex items-start justify-between gap-3 border-b border-emerald-800 shrink-0">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-black text-white font-display truncate">
                      {formatSantriName(s.nama_lengkap)}
                    </h3>
                    <span className="font-mono text-[10px] bg-white/10 text-emerald-200 px-2 py-0.5 rounded border border-white/20">
                      {s.kode_unik}
                    </span>
                    {isTarget ? (
                      <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-white px-2 py-0.5 rounded-md shadow-xs flex items-center gap-1">
                        <Target className="w-3 h-3" /> Target Penggabungan (Disimpan)
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-amber-200 bg-amber-900/60 border border-amber-600/40 px-2 py-0.5 rounded">
                        Dapat Digabung
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-200/80 font-medium truncate">
                    Kelompok: <strong>{detailModalGroup.displayName}</strong> • Status: <span className="text-white font-bold">{s.status}</span>
                  </p>
                </div>

                <IconButton
                  onClick={handleCloseDetail}
                  icon={<X className="w-4 h-4 text-white" />}
                  label="Tutup"
                  variant="ghost"
                  className="text-white hover:bg-white/20"
                  size="sm"
                />
              </div>

              {/* BODY DETAIL SANTRI */}
              <div className="ui-modal-body space-y-3.5 bg-canvas text-xs">
                {/* OPSI PILIH TUJUAN PENGGABUNGAN FLEKSIBEL DI LAYAR DETAIL */}
                {!isTarget && otherCandidates.length > 0 && (
                  <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2.5 text-amber-950">
                    <div className="flex items-center gap-2 font-black text-sm text-amber-900">
                      <Target className="w-4 h-4 text-amber-700" />
                      <span>Pilih Santri Tujuan Penggabungan:</span>
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed">
                      Anda dapat menggabungkan rekaman santri ini ke santri tujuan mana saja di kelompok ini (tidak harus ke data utama):
                    </p>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                      <select
                        value={detailSelectedDestinationId}
                        onChange={e => setDetailSelectedDestinationId(e.target.value)}
                        className="flex-1 p-2.5 rounded-xl border border-amber-300 bg-white font-bold text-xs text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        {otherCandidates.map(candidate => (
                          <option key={candidate.santri.id} value={candidate.santri.id}>
                            {formatSantriName(candidate.santri.nama_lengkap)} ({candidate.santri.status}, Kls {candidate.santri.kelas || '-'}, {candidate.logsCount} logs)
                          </option>
                        ))}
                      </select>

                      <IconButton
                        onClick={() => {
                          handleMergeToTarget(detailModalGroup, detailModalItem.santri.id, detailSelectedDestinationId || otherCandidates[0].santri.id);
                          handleCloseDetail();
                        }}
                        title="Gabungkan data rekaman ke santri tujuan yang dipilih"
                        label="Gabungkan"
                        icon={<GitMerge className="w-4 h-4 text-amber-300" />}
                        variant="emerald"
                        size="md"
                      />
                    </div>
                  </div>
                )}

                {/* GRID INFORMASI LENGKAP */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* KARTU 1: AKADEMIK & ASRAMA */}
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2 font-black text-emerald-950 border-b border-gray-100 pb-2">
                      <BookOpen className="w-4 h-4 text-emerald-700" />
                      <span>Data Akademik &amp; Pondok</span>
                    </div>
                    <div className="space-y-1.5 text-gray-700">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Status Santri:</span>
                        <strong className="text-gray-900">{s.status || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Kelas:</span>
                        <strong className="text-gray-900">{s.kelas ? (/^kelas\s+/i.test(s.kelas) ? s.kelas : `Kelas ${s.kelas}`) : '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Asrama / Kamar:</span>
                        <strong className="text-gray-900">{s.asrama || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">NIS / NISN:</span>
                        <strong className="font-mono text-gray-900">{s.nis || '-'} / {s.nisn || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">NIK:</span>
                        <strong className="font-mono text-gray-900">{s.nik || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Tgl / Thn Masuk:</span>
                        <span className="text-gray-900 font-medium">{formatDateDisplay(s.tanggal_masuk)} {s.tahun_masuk ? `(${s.tahun_masuk})` : ''}</span>
                      </div>
                    </div>
                  </div>

                  {/* KARTU 2: BIODATA & KONTAK */}
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2 font-black text-emerald-950 border-b border-gray-100 pb-2">
                      <User className="w-4 h-4 text-emerald-700" />
                      <span>Biodata Pribadi &amp; Kontak</span>
                    </div>
                    <div className="space-y-1.5 text-gray-700">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Jenis Kelamin:</span>
                        <strong className="text-gray-900">{s.jenis_kelamin || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Tempat Lahir:</span>
                        <strong className="text-gray-900">{s.tempat_lahir || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Tanggal Lahir:</span>
                        <strong className="text-gray-900">{formatDateDisplay(s.tanggal_lahir)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">No. HP Santri:</span>
                        <span className="font-mono text-gray-900">{s.no_hp_santri || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">No. HP Wali:</span>
                        <span className="font-mono text-gray-900">{s.no_hp_wali || '-'}</span>
                      </div>
                    </div>
                  </div>

                  {/* KARTU 3: ORANG TUA & WALI */}
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2 font-black text-emerald-950 border-b border-gray-100 pb-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Data Orang Tua &amp; Wali</span>
                    </div>
                    <div className="space-y-1.5 text-gray-700">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Nama Ayah:</span>
                        <strong className="text-gray-900">{s.nama_ayah || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Pekerjaan Ayah:</span>
                        <span className="text-gray-900">{s.pekerjaan_ayah || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Nama Ibu:</span>
                        <strong className="text-gray-900">{s.nama_ibu || '-'}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Pekerjaan Ibu:</span>
                        <span className="text-gray-900">{s.pekerjaan_ibu || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Nama Wali:</span>
                        <strong className="text-gray-900">{s.nama_wali || '-'}</strong>
                      </div>
                    </div>
                  </div>

                  {/* KARTU 4: ALAMAT DOMISILI */}
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2.5">
                    <div className="flex items-center gap-2 font-black text-emerald-950 border-b border-gray-100 pb-2">
                      <MapPin className="w-4 h-4 text-emerald-700" />
                      <span>Alamat Domisili</span>
                    </div>
                    <div className="space-y-1.5 text-gray-700">
                      <div>
                        <span className="text-gray-500 block text-[11px]">Jalan / Dukuh:</span>
                        <span className="text-gray-900 font-semibold">{s.alamat_jalan || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Desa/Kelurahan:</span>
                        <span className="text-gray-900 font-semibold">{s.desa_kelurahan || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Kecamatan:</span>
                        <span className="text-gray-900 font-semibold">{s.kecamatan || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Kabupaten/Kota:</span>
                        <span className="text-gray-900 font-semibold">{s.kabupaten_kota || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Provinsi (Kodepos):</span>
                        <span className="text-gray-900 font-semibold">{s.provinsi || '-'} {s.kode_pos ? `(${s.kode_pos})` : ''}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* KARTU 5: RIWAYAT TAKZIRAN & ABSENSI */}
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <div className="flex items-center gap-2 font-black text-emerald-950">
                      <Clock className="w-4 h-4 text-emerald-700" />
                      <span>Riwayat Takziran &amp; Absensi</span>
                    </div>
                    <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-full">
                      {detailModalItem.logsCount} Riwayat Terdaftar
                    </span>
                  </div>

                  {loadingDetailExtra ? (
                    <div className="py-6 flex items-center justify-center text-gray-400 gap-2 font-bold text-xs">
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                      <span>Memuat log riwayat takziran...</span>
                    </div>
                  ) : detailLogs.length === 0 ? (
                    <div className="py-4 text-center text-gray-500 italic text-xs">
                      Tidak ada riwayat pelanggaran atau absensi tercatat pada rekaman ini.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-48 overflow-y-auto">
                      <table className="w-full text-[11px] text-left">
                        <thead className="bg-gray-50 text-gray-600 font-bold border-b border-gray-100 sticky top-0">
                          <tr>
                            <th className="py-1.5 px-2">Tanggal</th>
                            <th className="py-1.5 px-2">Kegiatan / Pelanggaran</th>
                            <th className="py-1.5 px-2">Status Takziran</th>
                            <th className="py-1.5 px-2">Keterangan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {detailLogs.map((log: any) => (
                            <tr key={log.id} className="hover:bg-gray-50/80">
                              <td className="py-1.5 px-2 font-mono whitespace-nowrap text-gray-600">
                                {formatDateDisplay(log.tgl_melanggar || log.tanggal || log.created_at)}
                              </td>
                              <td className="py-1.5 px-2 font-bold text-gray-800">
                                {log.master_jenis?.nama || log.jenis_kegiatan || '-'}
                              </td>
                              <td className="py-1.5 px-2">
                                {(() => {
                                  const statusTazir = log.status_tazir || log.status_takziran || 'Belum';
                                  const isDone = statusTazir === 'Selesai' || statusTazir === 'Sudah';
                                  return (
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                      isDone
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}>
                                      {statusTazir}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-1.5 px-2 text-gray-600 truncate max-w-xs">
                                {log.keterangan || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* KARTU 6: CATATAN & PRESTASI */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2">
                    <div className="flex items-center gap-2 font-black text-emerald-950 border-b border-gray-100 pb-2">
                      <Info className="w-4 h-4 text-emerald-700" />
                      <span>Catatan Buku Induk &amp; Khusus</span>
                    </div>
                    <div className="text-xs text-gray-700 leading-relaxed space-y-1">
                      <p>{s.catatan || <span className="text-gray-400 italic">Tidak ada catatan di buku induk.</span>}</p>
                      {detailCatatan.map((c: any) => {
                        const rawText = String(c.isi || c.catatan || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                        return (
                          <div key={c.id} className="p-2 bg-gray-50 rounded-lg border text-[11px] text-gray-600">
                            {rawText || '-'}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-2">
                    <div className="flex items-center gap-2 font-black text-emerald-950 border-b border-gray-100 pb-2">
                      <Award className="w-4 h-4 text-amber-500" />
                      <span>Prestasi Santri</span>
                    </div>
                    <div className="text-xs text-gray-700 space-y-1.5">
                      {detailPrestasi.length === 0 ? (
                        <p className="text-gray-400 italic">Belum ada prestasi tercatat.</p>
                      ) : (
                        detailPrestasi.map((p: any) => (
                          <div key={p.id} className="p-2 bg-amber-50/70 border border-amber-200 rounded-lg text-[11px] font-semibold text-amber-900">
                            🏆 {p.prestasi}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* FOOTER AKSI DETAIL SANTRI STICKY */}
              <div className="ui-modal-footer justify-between">
                <div className="flex items-center gap-2 flex-nowrap shrink-0">
                  <IconButton
                    onClick={() => {
                      handleSetTarget(detailModalGroup.normalizedName, detailModalItem.santri.id);
                      showToast(`Santri "${formatSantriName(detailModalItem.santri.nama_lengkap)}" dijadikan sebagai Target Tujuan.`, 'success');
                    }}
                    title="Jadikan santri ini sebagai target tujuan penggabungan"
                    label="Jadikan Target"
                    icon={<Target className="w-4 h-4" />}
                    variant="amber"
                    size="md"
                  />

                  {!isTarget && (
                    <IconButton
                      onClick={() => {
                        handleDeleteSingle(detailModalGroup, detailModalItem);
                        handleCloseDetail();
                      }}
                      title="Hapus duplikat ini secara permanen"
                      label="Hapus"
                      icon={<Trash2 className="w-4 h-4" />}
                      variant="rose"
                      size="md"
                    />
                  )}

                  <IconButton
                    onClick={async () => {
                      const ok = await handleIgnoreGroup(detailModalGroup);
                      if (ok) handleCloseDetail();
                    }}
                    title="Tandai seluruh kelompok ini bukan duplikat (abaikan dari review)"
                    label="Abaikan Kelompok"
                    icon={<EyeOff className="w-4 h-4 text-gray-500" />}
                    variant="ghost"
                    size="md"
                  />
                </div>

                <IconButton
                  onClick={handleCloseDetail}
                  title="Tutup dialog detail santri"
                  label="Tutup"
                  icon={<X className="w-4 h-4" />}
                  variant="gray"
                  size="md"
                />
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
}
