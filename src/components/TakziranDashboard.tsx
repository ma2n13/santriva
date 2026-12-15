import React, { useState, useEffect, useCallback, useMemo, memo } from 'react';
import { supabase } from '../lib/supabase';
import { 
  PenTool, History, Settings, Search, CheckCircle, 
  Save, Plus, Trash2, ShieldAlert, AlertCircle, 
  BarChart3, ArrowUpDown, Tag, Edit3, X, Check,
  RefreshCw, Database, CopyCheck, CheckSquare
} from 'lucide-react';
import AiWaMessageModal from './AiWaMessageModal';
import TopViolators from './takziran/TopViolators';
import SantriAccordionItem from './takziran/SantriAccordionItem';
import GrafikAnalytics from './takziran/GrafikAnalytics';
import LegacySyncModal from './takziran/LegacySyncModal';
import DuplicateReviewModal from './DuplicateReviewModal';
import { formatSantriName } from '../utils/nameFormat';
import { IconButton } from './common/IconButton';
import { getUserLabelsForRole } from '../utils/roleUtils';
import {
  SANTRI_TAG_GROUPS,
  type SantriTagGroupKey,
  extractTagGroupsFromStrings,
  doesSantriMatchTagGroup,
  getJenisTargetTags,
  doesJenisMatchTagGroups,
  insertMasterJenisWithTags,
  updateMasterJenisWithTags
} from '../utils/santriTagGroups';

const getTodayDate = () => new Date().toISOString().split('T')[0];
const getThirtyDaysAgoDate = () => {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().split('T')[0];
};

const SantriInputCard = memo(({ 
  santri, 
  isSelected, 
  onToggle 
}: { 
  santri: any; 
  isSelected: boolean; 
  onToggle: (id: string) => void;
}) => {
  return (
    <div 
      onClick={() => onToggle(santri.id)}
      className={`px-2 py-2 rounded-xl text-center cursor-pointer select-none border transition-all duration-150 flex flex-col items-center justify-center min-h-[50px] ${
        isSelected 
          ? 'bg-emerald-800 text-white font-bold border-emerald-800 shadow-md ring-2 ring-emerald-600/40 transform scale-[1.01]' 
          : 'bg-white border-gray-200 text-gray-800 hover:border-emerald-400 hover:bg-emerald-50/40 shadow-xs'
      }`}
    >
      <span className="w-full text-[11px] sm:text-xs font-bold leading-tight break-words text-balance">
        {formatSantriName(santri.nama_lengkap)}
      </span>
      {(santri.kelas || santri.asrama) && (
        <span className={`text-[10px] sm:text-[10px] truncate max-w-full mt-0.5 ${isSelected ? 'text-emerald-200' : 'text-gray-400'}`}>
          {santri.kelas ? `Kls ${santri.kelas}` : ''}{santri.kelas && santri.asrama ? ' • ' : ''}{santri.asrama || ''}
        </span>
      )}
    </div>
  );
}, (prevProps, nextProps) => prevProps.isSelected === nextProps.isSelected && prevProps.santri.id === nextProps.santri.id);

interface TakziranDashboardProps {
  canInput?: boolean;
  currentUser?: any;
}

export default function TakziranDashboard({ canInput = true, currentUser }: TakziranDashboardProps) {
  const [activeSection, setActiveSection] = useState<SantriTagGroupKey>(() => {
    const isSuperAdmin =
      currentUser?.master_role?.nama_role === 'Super Admin' ||
      currentUser?.master_role?.permissions?.includes('kelola_pengguna') ||
      false;
    if (!isSuperAdmin && currentUser) {
      const roleLabelsAbsen = getUserLabelsForRole(currentUser, 'Petugas Absen');
      const roleLabelsTakzir = getUserLabelsForRole(currentUser, 'Pentakzir');
      const fallbackLabels = Array.isArray(currentUser.labels) ? currentUser.labels : [];
      const assigned = extractTagGroupsFromStrings([...roleLabelsAbsen, ...roleLabelsTakzir, ...fallbackLabels]);
      if (assigned.length > 0) return assigned[0];
    }
    return 'putra';
  });
  const [activeTab, setActiveTab] = useState<'input' | 'takziran' | 'riwayat' | 'grafik' | 'pengaturan'>(
    canInput ? 'input' : 'takziran'
  );
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Data master & log
  const [jenisList, setJenisList] = useState<any[]>([]);
  const [santriList, setSantriList] = useState<any[]>([]);
  const [allLogs, setAllLogs] = useState<any[]>([]);
  const [catatanList, setCatatanList] = useState<any[]>([]);
  const [prestasiList, setPrestasiList] = useState<any[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);

  // Form Input Massal
  const [formData, setFormData] = useState({ jenis_id: '', tgl_melanggar: getTodayDate(), keterangan: '' });
  const [selectedSantri, setSelectedSantri] = useState<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inputSearchQuery, setInputSearchQuery] = useState('');
  const [inputFilterKelas, setInputFilterKelas] = useState('');

  // Filter & Search untuk Tab Takziran & Riwayat
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortMode, setSortMode] = useState<'alpha' | 'count'>('alpha');
  const [expandedSantri, setExpandedSantri] = useState<Record<string, boolean>>({});

  // Filter Grafik
  const [grafikStart, setGrafikStart] = useState(getThirtyDaysAgoDate());
  const [grafikEnd, setGrafikEnd] = useState(getTodayDate());

  // Master Jenis State
  const [newJenisNama, setNewJenisNama] = useState('');
  const [isAddingJenis, setIsAddingJenis] = useState(false);
  const [editingJenis, setEditingJenis] = useState<{ id: string; nama: string } | null>(null);

  // Modal AI WA
  const [aiModalTarget, setAiModalTarget] = useState<{ santri: any; logs: any[] } | null>(null);

  // Modal Sinkronisasi Legacy santri-app
  const [showSyncModal, setShowSyncModal] = useState(false);

  // Modal Review Duplikat & Standarisasi Nama
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);

  // Helper Toast
  const showToast = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setNotification({ type, msg });
    setTimeout(() => setNotification(null), 3500);
  }, []);

  // Fetch Semua Data Utama
  const fetchAllData = useCallback(async () => {
    try {
      const [jenisRes, santriRes, logsRes, catatanRes, prestasiRes] = await Promise.all([
        supabase.from('master_jenis').select('*').order('nama'),
        supabase.from('santri').select('id, kode_unik, nama_lengkap, kelas, asrama, no_hp_wali, status').eq('status', 'Aktif').order('nama_lengkap'),
        supabase.from('log_pelanggaran').select('*, santri(id, nama_lengkap, kelas, asrama), master_jenis(id, nama)').order('tgl_melanggar', { ascending: false }),
        supabase.from('santri_catatan').select('*').order('created_at', { ascending: false }),
        supabase.from('santri_prestasi').select('*').order('created_at', { ascending: false })
      ]);

      setJenisList(jenisRes.data || []);
      setSantriList(santriRes.data || []);
      setAllLogs(logsRes.data || []);
      setCatatanList(catatanRes.data || []);
      setPrestasiList(prestasiRes.data || []);
    } catch (err: any) {
      console.error('Error fetching data:', err);
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();

    // Supabase Realtime channel
    const channel = supabase.channel('takziran_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'log_pelanggaran' }, () => {
        fetchAllData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'santri_catatan' }, () => {
        fetchAllData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'santri_prestasi' }, () => {
        fetchAllData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'master_jenis' }, () => {
        fetchAllData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchAllData]);

  // Petugas & Admin identification
  const currentUserName = currentUser?.nama_lengkap || 'Pengurus';
  const isAdmin = currentUser?.master_role?.nama_role === 'Super Admin' || currentUser?.master_role?.permissions?.includes('kelola_pengguna') || false;
  const canDelete = isAdmin || canInput;
  const canTazir = true;

  // Bagi seluruh santri, log, dan master kegiatan ke 3 Bagian Utama:
  // Putra (tag mengandung putra), Putri Lor (Banat Pusat), dan Putri Kidul
  const activeSectionDef = SANTRI_TAG_GROUPS.find(g => g.key === activeSection) || SANTRI_TAG_GROUPS[0];

  const santriBySection = useMemo(() => {
    const grouped: Record<SantriTagGroupKey, any[]> = {
      putra: [],
      putri_lor: [],
      putri_kidul: []
    };
    santriList.forEach(s => {
      SANTRI_TAG_GROUPS.forEach(g => {
        if (doesSantriMatchTagGroup(s, g.key)) {
          grouped[g.key].push(s);
        }
      });
    });
    return grouped;
  }, [santriList]);

  const santriIdsBySection = useMemo(() => {
    return {
      putra: new Set<string>(santriBySection.putra.map(s => s.id)),
      putri_lor: new Set<string>(santriBySection.putri_lor.map(s => s.id)),
      putri_kidul: new Set<string>(santriBySection.putri_kidul.map(s => s.id))
    };
  }, [santriBySection]);

  const logsBySection = useMemo(() => {
    const grouped: Record<SantriTagGroupKey, any[]> = {
      putra: [],
      putri_lor: [],
      putri_kidul: []
    };
    allLogs.forEach(l => {
      const sId = l.santri_id || l.santri?.id;
      SANTRI_TAG_GROUPS.forEach(g => {
        if (
          (sId && santriIdsBySection[g.key].has(sId)) ||
          doesSantriMatchTagGroup(l.santri, g.key)
        ) {
          grouped[g.key].push(l);
        }
      });
    });
    return grouped;
  }, [allLogs, santriIdsBySection]);

  const pendingCountsBySection = useMemo(() => {
    return {
      putra: logsBySection.putra.filter(l => l.status_tazir === 'Belum').length,
      putri_lor: logsBySection.putri_lor.filter(l => l.status_tazir === 'Belum').length,
      putri_kidul: logsBySection.putri_kidul.filter(l => l.status_tazir === 'Belum').length
    };
  }, [logsBySection]);

  const sectionSantriList = santriBySection[activeSection];
  const sectionLogs = logsBySection[activeSection];

  // Daftar Master Kegiatan khusus untuk bagian utama aktif
  const sectionJenisList = useMemo(() => {
    return jenisList.filter(j => doesJenisMatchTagGroups(j, [activeSection]));
  }, [jenisList, activeSection]);

  const handleChangeSection = useCallback((nextSection: SantriTagGroupKey) => {
    setActiveSection(nextSection);
    setSelectedSantri({});
    setSelectedTags([]);
    setInputFilterKelas('');
    setInputSearchQuery('');
    setSearchQuery('');
    setEditingJenis(null);
    setFormData(prev => ({ ...prev, jenis_id: '' }));
  }, []);

  // Grouping logs, catatan, prestasi per santri_id (dalam bagian utama aktif)
  const groupedLogs = useMemo(() => {
    const map: Record<string, any[]> = {};
    sectionLogs.forEach(l => {
      const sId = l.santri_id || l.santri?.id;
      if (sId) {
        (map[sId] = map[sId] || []).push(l);
      }
    });
    return map;
  }, [sectionLogs]);

  const groupedCatatan = useMemo(() => {
    const map: Record<string, any[]> = {};
    catatanList.forEach(c => {
      if (c.santri_id) {
        (map[c.santri_id] = map[c.santri_id] || []).push(c);
      }
    });
    return map;
  }, [catatanList]);

  const groupedPrestasi = useMemo(() => {
    const map: Record<string, any[]> = {};
    prestasiList.forEach(p => {
      if (p.santri_id) {
        (map[p.santri_id] = map[p.santri_id] || []).push(p);
      }
    });
    return map;
  }, [prestasiList]);

  // Ekstrak Semua Tag Unik (Kelas & Asrama / Label) dalam bagian utama aktif
  const allUniqueTags = useMemo(() => {
    const tags = new Set<string>();
    sectionSantriList.forEach(s => {
      if (s.kelas) tags.add(`Kls ${s.kelas}`);
      if (s.asrama) {
        s.asrama.split(',').forEach((t: string) => {
          const trimmed = t.trim();
          if (trimmed) tags.add(trimmed);
        });
      }
    });
    return Array.from(tags).sort();
  }, [sectionSantriList]);

  const toggleTag = useCallback((tag: string) => {
    setSelectedTags(prev => (prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]));
  }, []);

  // Filtered Santri untuk Tab Takziran dan Tab Riwayat (dalam bagian utama aktif)
  const filteredSantriList = useMemo(() => {
    let list = [...sectionSantriList];

    // Filter Pencarian Teks
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(s => {
        const matchName = s.nama_lengkap.toLowerCase().includes(q);
        const matchKelas = s.kelas?.toLowerCase().includes(q);
        const matchAsrama = s.asrama?.toLowerCase().includes(q);
        const sLogs = groupedLogs[s.id] || [];
        const matchViolation = sLogs.some(
          l => (l.master_jenis?.nama || l.jenis || '').toLowerCase().includes(q) || (l.keterangan || '').toLowerCase().includes(q)
        );
        return matchName || matchKelas || matchAsrama || matchViolation;
      });
    }

    // Filter Tag (Kelas & Asrama / Label)
    if (selectedTags.length > 0) {
      list = list.filter(s => {
        const asramaTags = (s.asrama || '').split(',').map((t: string) => t.trim()).filter(Boolean);
        const studentTags = [`Kls ${s.kelas}`, ...asramaTags].filter(Boolean);
        return selectedTags.some(tag => studentTags.includes(tag));
      });
    }

    // Filter Tab Takziran (Hanya santri dengan pelanggaran belum takzir)
    if (activeTab === 'takziran') {
      list = list.filter(s => {
        const sLogs = groupedLogs[s.id] || [];
        return sLogs.some(l => l.status_tazir === 'Belum');
      });
    }

    // Sorting
    return list.sort((a, b) => {
      if (sortMode === 'count') {
        const aLogs = groupedLogs[a.id] || [];
        const bLogs = groupedLogs[b.id] || [];
        const countA = activeTab === 'takziran' ? aLogs.filter(l => l.status_tazir === 'Belum').length : aLogs.length;
        const countB = activeTab === 'takziran' ? bLogs.filter(l => l.status_tazir === 'Belum').length : bLogs.length;
        if (countA !== countB) return countB - countA;
      }
      return a.nama_lengkap.localeCompare(b.nama_lengkap);
    });
  }, [sectionSantriList, searchQuery, selectedTags, activeTab, groupedLogs, sortMode]);

  // Santri filter untuk Tab Input Massal (dalam bagian utama aktif)
  const inputFilteredSantri = useMemo(() => {
    return sectionSantriList.filter(s => {
      const matchName = s.nama_lengkap.toLowerCase().includes(inputSearchQuery.toLowerCase());
      const matchKelas = inputFilterKelas ? s.kelas === inputFilterKelas : true;
      return matchName && matchKelas;
    });
  }, [sectionSantriList, inputSearchQuery, inputFilterKelas]);

  const listKelasInput = useMemo(
    () => Array.from(new Set(sectionSantriList.map(s => s.kelas).filter(Boolean))),
    [sectionSantriList]
  );
  const selectedCount = useMemo(() => Object.values(selectedSantri).filter(Boolean).length, [selectedSantri]);

  const handleToggleSantriInput = useCallback((id: string) => {
    setSelectedSantri(prev => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleSelectAllVisible = useCallback(() => {
    setSelectedSantri(prev => {
      const next = { ...prev };
      inputFilteredSantri.forEach(s => {
        next[s.id] = true;
      });
      return next;
    });
  }, [inputFilteredSantri]);

  const handleClearSelection = useCallback(() => {
    setSelectedSantri({});
  }, []);

  const handleToggleExpandSantri = useCallback((santriId: string) => {
    setExpandedSantri(prev => ({ ...prev, [santriId]: !prev[santriId] }));
  }, []);

  // Handler Submit Input Massal
  const handleSubmitMassal = async () => {
    if (!formData.jenis_id) return showToast('Pilih jenis kegiatan/pelanggaran!', 'error');
    if (selectedCount === 0) return showToast('Pilih minimal 1 santri!', 'error');

    setIsSubmitting(true);
    try {
      const payload = Object.keys(selectedSantri)
        .filter(id => selectedSantri[id])
        .map(id => ({
          santri_id: id,
          jenis_id: formData.jenis_id,
          tgl_melanggar: formData.tgl_melanggar,
          keterangan: formData.keterangan || null,
          status_tazir: 'Belum',
          input_by: currentUserName
        }));

      const { error } = await supabase.from('log_pelanggaran').insert(payload);
      if (error) throw error;

      showToast(`Alhamdulillah, berhasil mencatat kehadiran ${selectedCount} santri!`);
      setSelectedSantri({});
      setFormData(prev => ({ ...prev, keterangan: '' }));
      fetchAllData();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handler Takzir
  const handleTazirSingle = useCallback(async (logId: string) => {
    try {
      const { error } = await supabase
        .from('log_pelanggaran')
        .update({ status_tazir: 'Sudah', tazir_by: currentUserName })
        .eq('id', logId);

      if (error) throw error;
      setAllLogs(prev =>
        prev.map(l => (l.id === logId ? { ...l, status_tazir: 'Sudah', tazir_by: currentUserName } : l))
      );
      showToast('Status takziran berhasil diperbarui!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [currentUserName, showToast]);

  const handleTazirBulk = useCallback(async (_santriId: string, logIds: string[]) => {
    try {
      const { error } = await supabase
        .from('log_pelanggaran')
        .update({ status_tazir: 'Sudah', tazir_by: currentUserName })
        .in('id', logIds);

      if (error) throw error;
      setAllLogs(prev =>
        prev.map(l => (logIds.includes(l.id) ? { ...l, status_tazir: 'Sudah', tazir_by: currentUserName } : l))
      );
      showToast(`Berhasil menyelesaikan ${logIds.length} takziran santri!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [currentUserName, showToast]);

  // Handler Hapus Log
  const handleDeleteLog = useCallback(async (logId: string) => {
    try {
      const { error } = await supabase.from('log_pelanggaran').delete().eq('id', logId);
      if (error) throw error;
      setAllLogs(prev => prev.filter(l => l.id !== logId));
      showToast('Log pelanggaran berhasil dihapus.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  const handleDeleteManyLogs = useCallback(async (logIds: string[]) => {
    try {
      const { error } = await supabase.from('log_pelanggaran').delete().in('id', logIds);
      if (error) throw error;
      setAllLogs(prev => prev.filter(l => !logIds.includes(l.id)));
      showToast(`${logIds.length} log berhasil dihapus.`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  const handleDeleteAllLogs = useCallback(async (santriId: string, nama: string) => {
    if (!confirm(`PERINGATAN: Apakah Anda yakin ingin menghapus SELURUH riwayat absensi ${nama}? Data tidak dapat dikembalikan!`)) {
      return;
    }
    try {
      const { error } = await supabase.from('log_pelanggaran').delete().eq('santri_id', santriId);
      if (error) throw error;
      setAllLogs(prev => prev.filter(l => (l.santri_id || l.santri?.id) !== santriId));
      showToast(`Seluruh riwayat pelanggaran ${nama} telah dihapus.`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  // Handler Catatan Santri
  const handleAddNote = useCallback(async (santriId: string, text: string) => {
    try {
      const { data, error } = await supabase
        .from('santri_catatan')
        .insert([{ santri_id: santriId, isi: text }])
        .select()
        .single();

      if (error) throw error;
      setCatatanList(prev => [data, ...prev]);
      showToast('Catatan santri berhasil ditambahkan!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  const handleUpdateNote = useCallback(async (noteId: string, text: string) => {
    try {
      const { error } = await supabase.from('santri_catatan').update({ isi: text }).eq('id', noteId);
      if (error) throw error;
      setCatatanList(prev => prev.map(c => (c.id === noteId ? { ...c, isi: text } : c)));
      showToast('Catatan diperbarui.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  const handleDeleteNote = useCallback(async (noteId: string) => {
    try {
      const { error } = await supabase.from('santri_catatan').delete().eq('id', noteId);
      if (error) throw error;
      setCatatanList(prev => prev.filter(c => c.id !== noteId));
      showToast('Catatan dihapus.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  // Handler Prestasi Santri
  const handleAddPrestasi = useCallback(async (santriId: string, text: string) => {
    try {
      const { data, error } = await supabase
        .from('santri_prestasi')
        .insert([{ santri_id: santriId, prestasi: text }])
        .select()
        .single();

      if (error) throw error;
      setPrestasiList(prev => [data, ...prev]);
      showToast('Prestasi santri berhasil ditambahkan!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  const handleUpdatePrestasi = useCallback(async (prestasiId: string, text: string) => {
    try {
      const { error } = await supabase.from('santri_prestasi').update({ prestasi: text }).eq('id', prestasiId);
      if (error) throw error;
      setPrestasiList(prev => prev.map(p => (p.id === prestasiId ? { ...p, prestasi: text } : p)));
      showToast('Prestasi diperbarui.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  const handleDeletePrestasi = useCallback(async (prestasiId: string) => {
    try {
      const { error } = await supabase.from('santri_prestasi').delete().eq('id', prestasiId);
      if (error) throw error;
      setPrestasiList(prev => prev.filter(p => p.id !== prestasiId));
      showToast('Prestasi dihapus.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  }, [showToast]);

  // Handler Master Jenis (otomatis terikat ke Bagian Utama yang sedang aktif)
  const handleAddJenis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJenisNama.trim()) return;
    setIsAddingJenis(true);
    try {
      const { data, error } = await insertMasterJenisWithTags(
        supabase,
        newJenisNama.trim(),
        [activeSection]
      );

      if (error) throw error;
      if (data) {
        setJenisList(prev => [...prev, data].sort((a, b) => a.nama.localeCompare(b.nama)));
      }
      setNewJenisNama('');
      showToast(`Jenis kegiatan baru berhasil ditambahkan ke bagian ${activeSectionDef.label}!`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setIsAddingJenis(false);
    }
  };

  const handleUpdateJenis = async () => {
    if (!editingJenis || !editingJenis.nama.trim()) return;
    try {
      const existing = jenisList.find(j => j.id === editingJenis.id);
      const currentTags = getJenisTargetTags(existing);
      const res = await updateMasterJenisWithTags(supabase, editingJenis.id, {
        nama: editingJenis.nama.trim(),
        targetTags: currentTags
      });

      if (res.error) throw res.error;
      setJenisList(prev =>
        prev
          .map(j =>
            j.id === editingJenis.id
              ? {
                  ...j,
                  nama: editingJenis.nama.trim(),
                  target_tags: res.target_tags,
                  tipe: res.tipe
                }
              : j
          )
          .sort((a, b) => a.nama.localeCompare(b.nama))
      );
      setEditingJenis(null);
      showToast('Jenis kegiatan diperbarui!');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteJenis = async (jenis: any) => {
    const id = jenis.id;
    const currentTags = getJenisTargetTags(jenis);
    const allGroupKeys: SantriTagGroupKey[] = ['putra', 'putri_lor', 'putri_kidul'];
    const effectiveTags = currentTags.length === 0 ? allGroupKeys : currentTags;
    const remainingTags = effectiveTags.filter(t => t !== activeSection);

    // Jika kegiatan masih digunakan di bagian utama lain, cukup keluarkan dari bagian aktif
    if (remainingTags.length > 0) {
      if (
        !confirm(
          `Hapus "${jenis.nama}" dari daftar kegiatan bagian ${activeSectionDef.label}?\n(Kegiatan ini tetap tersedia di bagian lainnya.)`
        )
      ) {
        return;
      }
      try {
        const res = await updateMasterJenisWithTags(supabase, id, { targetTags: remainingTags });
        if (res.error) throw res.error;
        setJenisList(prev =>
          prev.map(j =>
            j.id === id ? { ...j, target_tags: res.target_tags, tipe: res.tipe } : j
          )
        );
        if (formData.jenis_id === id) {
          setFormData(prev => ({ ...prev, jenis_id: '' }));
        }
        showToast(`"${jenis.nama}" dihapus dari bagian ${activeSectionDef.label}.`);
      } catch (err: any) {
        showToast(err.message, 'error');
      }
      return;
    }

    // Kegiatan hanya ada di bagian ini saja: lepas referensi foreign key log_pelanggaran agar tidak error FK
    try {
      const { count: refCount, error: countErr } = await supabase
        .from('log_pelanggaran')
        .select('id', { count: 'exact', head: true })
        .eq('jenis_id', id);

      if (countErr) throw countErr;

      const confirmMsg =
        refCount && refCount > 0
          ? `Jenis kegiatan "${jenis.nama}" masih terhubung dengan ${refCount} riwayat pelanggaran.\n\nLanjutkan hapus dari Daftar Master Kegiatan? (Riwayat pelanggaran lama akan dilepas referensinya agar tetap aman.)`
          : `Hapus jenis kegiatan "${jenis.nama}"?`;

      if (!confirm(confirmMsg)) return;

      if (refCount && refCount > 0) {
        const { error: detachErr } = await supabase
          .from('log_pelanggaran')
          .update({ jenis_id: null })
          .eq('jenis_id', id);

        if (detachErr) throw detachErr;
      }

      const { error: deleteErr } = await supabase.from('master_jenis').delete().eq('id', id);
      if (deleteErr) throw deleteErr;

      setJenisList(prev => prev.filter(j => j.id !== id));
      if (formData.jenis_id === id) {
        setFormData(prev => ({ ...prev, jenis_id: '' }));
      }
      if (refCount && refCount > 0) {
        setAllLogs(prev =>
          prev.map(l =>
            l.jenis_id === id
              ? { ...l, jenis_id: null, master_jenis: l.master_jenis || { id, nama: jenis.nama } }
              : l
          )
        );
      }
      showToast(`Jenis kegiatan "${jenis.nama}" berhasil dihapus.`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // Callback klik santri di Top 10 Leaderboard
  const handleSelectSantriFromTop = useCallback((santriId: string, nama: string) => {
    setSearchQuery(nama);
    setActiveTab('riwayat');
    setExpandedSantri(prev => ({ ...prev, [santriId]: true }));
  }, []);

  // Jumlah tunggakan aktif pada bagian utama yang dipilih
  const totalPendingTazir = pendingCountsBySection[activeSection];

  return (
    <div className="w-full ui-card rounded-2xl sm:rounded-3xl overflow-hidden min-h-[calc(100vh-5rem)] flex flex-col">
      {/* HEADER NAVIGASI DASHBOARD KOMPAK */}
      <div className="bg-gradient-to-r from-[#032219] via-[#043325] to-[#021812] text-white px-4 pt-3 sm:px-5 sm:pt-3.5 pb-0 shadow-xs border-b border-emerald-800">
        <div className="flex flex-wrap justify-between items-center mb-2.5 gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-800/80 rounded-xl border border-emerald-700/80 shadow-inner">
              <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-xl font-extrabold tracking-tight text-white font-display flex items-center gap-2">
                Absensi &amp; Kedisiplinan Santri
              </h2>
              <p className="hidden sm:block text-[11px] text-emerald-200/85 font-medium">
                Kehadiran, Takziran, Kalender, Analitik &amp; Asisten AI WhatsApp
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              onClick={() => setShowDuplicateModal(true)}
              label="Review Duplikat"
              icon={<CopyCheck className="w-3.5 h-3.5 text-emerald-400" />}
              variant="gradient-emerald"
              size="sm"
            />

            <IconButton
              onClick={() => setShowSyncModal(true)}
              label="Sinkronisasi santri-app"
              icon={<RefreshCw className="w-3.5 h-3.5 text-amber-400" />}
              variant="gradient-amber"
              size="sm"
            />
          </div>
        </div>

        {/* 3 BAGIAN UTAMA: PUTRA, PUTRI LOR (BANAT PUSAT), PUTRI KIDUL */}
        <div
          role="tablist"
          aria-label="Bagian Utama Absensi & Kedisiplinan Santri"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3"
        >
          {SANTRI_TAG_GROUPS.map(group => {
            const isSelected = activeSection === group.key;
            const pendingCount = pendingCountsBySection[group.key];
            const sectionSantriCount = santriBySection[group.key].length;
            return (
              <button
                key={group.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                title={group.description}
                onClick={() => handleChangeSection(group.key)}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-amber-400 text-emerald-950 border-amber-300 shadow-md'
                    : 'bg-white/10 text-emerald-50 border-white/15 hover:bg-white/15'
                }`}
              >
                <div className="min-w-0">
                  <span className="block text-xs sm:text-sm font-black truncate">
                    {group.label}
                  </span>
                  <span
                    className={`block text-[10px] font-semibold ${
                      isSelected ? 'text-emerald-900/80' : 'text-emerald-200/80'
                    }`}
                  >
                    {sectionSantriCount} santri aktif
                  </span>
                </div>
                {pendingCount > 0 && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-black shrink-0 ${
                      isSelected
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-500/90 text-white'
                    }`}
                    title={`${pendingCount} tunggakan takziran`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* SUB-BAGIAN TAB BUTTONS (Jelas dan mudah dipahami pada desktop maupun mobile) */}
        <div role="tablist" aria-label={`Sub-Bagian ${activeSectionDef.label}`} className="flex gap-1.5 overflow-x-auto scrollbar-none text-xs sm:text-sm font-bold">
          {canInput && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'input'}
              onClick={() => setActiveTab('input')}
              title="Input Massal"
              className={`flex items-center gap-2 px-3.5 py-2.5 sm:py-3 rounded-t-xl whitespace-nowrap transition-all select-none ${
                activeTab === 'input'
                  ? 'bg-canvas text-emerald-950 shadow-xs'
                  : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'
              }`}
            >
              <PenTool className="w-4 h-4 shrink-0" />
              <span className={activeTab === 'input' ? 'inline' : 'hidden sm:inline'}>
                Input Massal
              </span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'takziran'}
            onClick={() => setActiveTab('takziran')}
            title="Takziran Aktif"
            className={`relative flex items-center gap-2 px-3.5 py-2.5 sm:py-3 rounded-t-xl whitespace-nowrap transition-all select-none ${
              activeTab === 'takziran'
                ? 'bg-canvas text-emerald-950 shadow-xs'
                : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className={activeTab === 'takziran' ? 'inline' : 'hidden sm:inline'}>
              Takziran
            </span>
            {totalPendingTazir > 0 && (
              <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.2 rounded-full font-black shrink-0">
                {totalPendingTazir}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'riwayat'}
            onClick={() => setActiveTab('riwayat')}
            title="Riwayat & Kalender"
            className={`flex items-center gap-2 px-3.5 py-2.5 sm:py-3 rounded-t-xl whitespace-nowrap transition-all select-none ${
              activeTab === 'riwayat'
                ? 'bg-canvas text-emerald-950 shadow-xs'
                : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span className={activeTab === 'riwayat' ? 'inline' : 'hidden sm:inline'}>
              Riwayat &amp; Kalender
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grafik'}
            onClick={() => setActiveTab('grafik')}
            title="Grafik & Analitik"
            className={`flex items-center gap-2 px-3.5 py-2.5 sm:py-3 rounded-t-xl whitespace-nowrap transition-all select-none ${
              activeTab === 'grafik'
                ? 'bg-canvas text-emerald-950 shadow-xs'
                : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className={activeTab === 'grafik' ? 'inline' : 'hidden sm:inline'}>
              Grafik &amp; Analitik
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pengaturan'}
            onClick={() => setActiveTab('pengaturan')}
            title="Master Kegiatan"
            className={`flex items-center gap-2 px-3.5 py-2.5 sm:py-3 rounded-t-xl whitespace-nowrap transition-all select-none ${
              activeTab === 'pengaturan'
                ? 'bg-canvas text-emerald-950 shadow-xs'
                : 'text-emerald-100/85 hover:bg-emerald-800/60 hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className={activeTab === 'pengaturan' ? 'inline' : 'hidden sm:inline'}>
              Master Kegiatan
            </span>
          </button>
        </div>
      </div>

      {/* NOTIFIKASI TOAST */}
      {notification && (
        <div className="fixed top-6 inset-x-0 z-50 flex justify-center pointer-events-none px-4" role="status">
          <div
            className={`px-5 py-3 rounded-2xl shadow-pop text-xs sm:text-sm font-bold text-white flex items-center gap-2.5 animate-in fade-in slide-in-from-top-4 duration-200 ${
              notification.type === 'success' ? 'bg-emerald-700' : 'bg-rose-600'
            }`}
          >
            {notification.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            {notification.msg}
          </div>
        </div>
      )}

      {/* KONTEN UTAMA */}
      <div className="p-3 sm:p-6 flex-1 bg-canvas pb-24 sm:pb-8">
        {loadingInitial ? (
          <div className="py-20 text-center font-bold text-emerald-700 animate-pulse text-sm">
            Memuat data absensi & santri...
          </div>
        ) : (
          <>
            {/* ============================================================== */}
            {/* TAB 1: INPUT MASSAL (ATTENDANCE CHECK-OFF)                     */}
            {/* ============================================================== */}
            {activeTab === 'input' && canInput && (
              <div className="max-w-4xl mx-auto w-full bg-white p-3.5 sm:p-5 rounded-2xl border border-gray-200 shadow-sm flex flex-col gap-3">
                {/* PANDUAN PENTING BANNER */}
                <div className="bg-amber-100/90 border-l-4 border-amber-500 text-amber-950 p-2.5 sm:p-3 rounded-lg shadow-xs text-xs font-medium flex items-start gap-2">
                  <span className="text-amber-600 text-base shrink-0 leading-none">⚠️</span>
                  <span className="leading-relaxed">
                    <b className="uppercase">Panduan Penting:</b> Silakan <b>KLIK</b> pada nama santri yang <b>TIDAK HADIR</b> atau <b>MELANGGAR</b>. Santri yang hadir/tertib tidak perlu Anda klik.
                  </span>
                </div>

                {/* FORM BARIS ATAS: JENIS KEGIATAN, TANGGAL, KELAS */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-none">
                  {/* Jenis Kegiatan */}
                  <div className="relative">
                    <select
                      value={formData.jenis_id}
                      onChange={e => setFormData(p => ({ ...p, jenis_id: e.target.value }))}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs font-bold text-gray-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600 transition-all cursor-pointer"
                    >
                      <option value="">-- Pilih Jenis Kegiatan --</option>
                      {sectionJenisList.map(j => (
                        <option key={j.id} value={j.id}>
                          {j.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Tanggal */}
                  <div className="relative">
                    <input
                      type="date"
                      value={formData.tgl_melanggar}
                      onChange={e => setFormData(p => ({ ...p, tgl_melanggar: e.target.value }))}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs font-bold text-gray-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600 transition-all cursor-pointer"
                    />
                  </div>

                  {/* Filter Kelas */}
                  <div className="relative">
                    <select
                      value={inputFilterKelas}
                      onChange={e => setInputFilterKelas(e.target.value)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs font-bold text-gray-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600 transition-all cursor-pointer"
                    >
                      <option value="">Semua Kelas</option>
                      {listKelasInput.map((k: any) => (
                        <option key={k} value={k}>
                          Kelas {k}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* CARI SANTRI + QUICK ACTIONS (PILIH SEMUA & RESET) */}
                <div className="flex gap-2 items-center flex-none">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      value={inputSearchQuery}
                      onChange={e => setInputSearchQuery(e.target.value)}
                      placeholder="Cari Santri..."
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg pl-9 pr-8 py-2 text-xs text-gray-800 placeholder:text-gray-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 transition-colors"
                    />
                    {inputSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setInputSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 font-bold text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <IconButton
                    type="button"
                    onClick={handleSelectAllVisible}
                    label="Pilih Semua"
                    icon={<CheckSquare className="w-3.5 h-3.5" />}
                    variant="gray"
                    size="sm"
                  />

                  {selectedCount > 0 && (
                    <IconButton
                      type="button"
                      onClick={handleClearSelection}
                      label="Reset Pilihan"
                      icon={<X className="w-3.5 h-3.5" />}
                      variant="rose"
                      size="sm"
                    />
                  )}
                </div>

                {/* GRID NAMA SANTRI (2 Kolom di HP, 3 di SM, 4 di MD) */}
                <div className="bg-gray-50/70 rounded-xl border border-gray-200 p-2 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 content-start gap-1.5 sm:gap-2 max-h-[50vh] sm:max-h-[55vh] custom-scrollbar">
                  {inputFilteredSantri.map(santri => (
                    <SantriInputCard
                      key={santri.id}
                      santri={santri}
                      isSelected={!!selectedSantri[santri.id]}
                      onToggle={handleToggleSantriInput}
                    />
                  ))}
                  {inputFilteredSantri.length === 0 && (
                    <div className="col-span-full text-center text-gray-400 text-xs py-12 italic">
                      Santri tidak ditemukan
                    </div>
                  )}
                </div>

                {/* FORM BARIS BAWAH: CATATAN + TOMBOL SIMPAN */}
                <div className="pt-2 border-t border-gray-200 flex flex-col sm:flex-row gap-2 flex-none">
                  <input
                    type="text"
                    placeholder="Catatan (Opsional)..."
                    value={formData.keterangan}
                    onChange={e => setFormData(p => ({ ...p, keterangan: e.target.value }))}
                    className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-600 font-medium"
                  />
                  <IconButton
                    type="button"
                    onClick={handleSubmitMassal}
                    disabled={isSubmitting || selectedCount === 0}
                    label={isSubmitting ? 'Menyimpan...' : 'Simpan Absen'}
                    solid={true}
                    icon={<Save className="w-4 h-4" />}
                    variant="emerald"
                    badge={selectedCount > 0 ? selectedCount : null}
                    badgeColor="bg-emerald-950"
                  />
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 2: TAKZIRAN & TAB 3: RIWAYAT & KALENDER                    */}
            {/* ============================================================== */}
            {(activeTab === 'takziran' || activeTab === 'riwayat') && (
              <div className="max-w-6xl mx-auto space-y-4">
                {/* TOP 10 LEADERBOARD CAROUSEL (Hanya pada Tab Riwayat saat tidak sedang search) */}
                {activeTab === 'riwayat' && !searchQuery.trim() && selectedTags.length === 0 && (
                  <TopViolators logs={sectionLogs} onSelectSantri={handleSelectSantriFromTop} />
                )}

                {/* SEARCH BAR & SORT TOGGLE & TAG FILTER BAR */}
                <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        placeholder="Cari nama santri, kelas, asrama, atau keterangan..."
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-gray-200 bg-gray-50 outline-none font-semibold text-xs focus:bg-white focus:ring-2 focus:ring-emerald-500"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery('')}
                          className="absolute right-3.5 top-2.5 text-gray-400 hover:text-red-500 font-bold text-xs"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <IconButton
                      onClick={() => setSortMode(prev => (prev === 'count' ? 'alpha' : 'count'))}
                      label={`Urutan: ${sortMode === 'count' ? 'Terbanyak' : 'A-Z'}`}
                      icon={<ArrowUpDown className="w-3.5 h-3.5 text-emerald-700" />}
                      variant="gray"
                      size="sm"
                    />
                  </div>

                  {/* TagFilterBar: Chips Kelas & Asrama */}
                  {allUniqueTags.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 text-xs pt-1 border-t border-gray-100">
                      <Tag className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mr-1 shrink-0">
                        Filter:
                      </span>
                      {allUniqueTags.map(tag => {
                        const isActive = selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            onClick={() => toggleTag(tag)}
                            className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer ${
                              isActive
                                ? 'bg-emerald-700 text-white shadow-xs'
                                : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                      {selectedTags.length > 0 && (
                        <IconButton
                          onClick={() => setSelectedTags([])}
                          label="Reset Filter"
                          icon={<X className="w-3 h-3 text-red-600" />}
                          variant="ghost"
                          size="sm"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* DAFTAR SANTRI ACCORDION */}
                <div className="space-y-3">
                  {filteredSantriList.map(santri => {
                    const sLogs = groupedLogs[santri.id] || [];
                    return (
                      <SantriAccordionItem
                        key={santri.id}
                        santri={santri}
                        santriLogs={sLogs}
                        notes={groupedCatatan[santri.id] || []}
                        prestasiItems={groupedPrestasi[santri.id] || []}
                        filterTazir={activeTab === 'takziran'}
                        isExpanded={!!expandedSantri[santri.id]}
                        onToggleExpand={handleToggleExpandSantri}
                        types={sectionJenisList}
                        isAdmin={isAdmin}
                        canDelete={canDelete}
                        canTazir={canTazir}
                        onTazirSingle={handleTazirSingle}
                        onTazirBulk={handleTazirBulk}
                        onDeleteLog={handleDeleteLog}
                        onDeleteManyLogs={handleDeleteManyLogs}
                        onDeleteAllLogs={handleDeleteAllLogs}
                        onAddNote={handleAddNote}
                        onUpdateNote={handleUpdateNote}
                        onDeleteNote={handleDeleteNote}
                        onAddPrestasi={handleAddPrestasi}
                        onUpdatePrestasi={handleUpdatePrestasi}
                        onDeletePrestasi={handleDeletePrestasi}
                        onOpenAiWaModal={(s, l) => setAiModalTarget({ santri: s, logs: l })}
                      />
                    );
                  })}

                  {filteredSantriList.length === 0 && (
                    <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-300">
                      <CheckCircle className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                      <h4 className="text-base font-bold text-gray-700">
                        {activeTab === 'takziran'
                          ? 'Alhamdulillah, Tidak Ada Tunggakan Takziran!'
                          : 'Tidak Ada Data Santri Sesuai Kriteria.'}
                      </h4>
                      <p className="text-xs text-gray-400 mt-1">
                        {activeTab === 'takziran'
                          ? 'Semua santri dalam keadaan tertib atau telah ditakzir.'
                          : 'Coba ubah kata kunci pencarian atau reset filter tag.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 4: GRAFIK & ANALITIK TREND PELANGGARAN                     */}
            {/* ============================================================== */}
            {activeTab === 'grafik' && (
              <GrafikAnalytics
                logs={sectionLogs}
                startDate={grafikStart}
                endDate={grafikEnd}
                setStartDate={setGrafikStart}
                setEndDate={setGrafikEnd}
              />
            )}

            {/* ============================================================== */}
            {/* TAB 5: MASTER KEGIATAN & JENIS PELANGGARAN                     */}
            {/* ============================================================== */}
            {activeTab === 'pengaturan' && (
              <div className="max-w-3xl mx-auto space-y-4">
                {/* KARTU SINKRONISASI LEGACY SANTRI-APP (RINGKAS & SEJAJAR) */}
                <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-[#021812] text-white px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl shadow-md border border-emerald-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="p-2 bg-amber-400/20 text-amber-300 rounded-xl border border-amber-400/30 shrink-0">
                      <Database className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-xs sm:text-sm text-white tracking-wide leading-snug">
                        Sinkronisasi Data dari santri-app
                      </h3>
                      <p className="text-[11px] sm:text-xs text-emerald-200/80 leading-snug mt-0.5">
                        Pindahkan 9.380 riwayat takziran, tandai 120 santri aktif, dan salin seluruh label/tag
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <IconButton
                      onClick={() => setShowSyncModal(true)}
                      label="Buka Panel Sinkronisasi"
                      icon={<RefreshCw className="w-4 h-4" />}
                      variant="gradient-amber"
                      size="md"
                    />
                  </div>
                </div>

                {/* KARTU REVIEW DUPLIKAT & STANDARISASI FORMAT NAMA (RINGKAS & SEJAJAR) */}
                <div className="bg-gradient-to-br from-[#0c2b22] via-[#083a2d] to-[#042018] text-white px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl shadow-md border border-emerald-700/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="p-2 bg-emerald-400/20 text-emerald-300 rounded-xl border border-emerald-400/30 shrink-0">
                      <CopyCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-extrabold text-xs sm:text-sm text-white tracking-wide leading-snug">
                        Pemeriksaan Duplikat &amp; Standarisasi Format Nama
                      </h3>
                      <p className="text-[11px] sm:text-xs text-emerald-200/80 leading-snug mt-0.5">
                        Cari nama dobel, gabungkan riwayat absensi santri, dan ubah massal seluruh nama database menjadi Title Case (Ahmad Said).
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <IconButton
                      onClick={() => setShowDuplicateModal(true)}
                      label="Review Duplikat & Format"
                      icon={<CopyCheck className="w-4 h-4 text-emerald-400" />}
                      variant="gradient-emerald"
                      size="md"
                    />
                  </div>
                </div>

                {/* TAMBAH JENIS KEGIATAN BARU */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-xs border border-gray-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                    <h3 className="font-extrabold text-sm text-gray-800 uppercase tracking-wide">
                      Tambah Jenis Kegiatan Baru
                    </h3>
                    <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${activeSectionDef.badgeClass}`}>
                      Bagian: {activeSectionDef.label}
                    </span>
                  </div>
                  <form onSubmit={handleAddJenis} className="flex gap-2">
                    <input
                      type="text"
                      value={newJenisNama}
                      onChange={e => setNewJenisNama(e.target.value)}
                      placeholder={`Cth: Sholat Subuh Berjamaah (${activeSectionDef.shortLabel})...`}
                      className="flex-1 border border-gray-200 p-2.5 rounded-xl bg-gray-50 outline-none text-xs font-semibold focus:bg-white focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                    <IconButton
                      disabled={isAddingJenis}
                      type="submit"
                      label="Tambah Jenis"
                      icon={<Plus className="w-4 h-4" />}
                      variant="emerald"
                    />
                  </form>
                </div>

                {/* DAFTAR MASTER KEGIATAN */}
                <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-xs border border-gray-200">
                  <div className="flex justify-between items-center mb-4 gap-2">
                    <h3 className="font-extrabold text-sm text-gray-800 uppercase tracking-wide">
                      Daftar Master Kegiatan — {activeSectionDef.label} ({sectionJenisList.length})
                    </h3>
                  </div>

                  <div className="divide-y divide-gray-100 max-h-96 overflow-y-auto custom-scrollbar">
                    {sectionJenisList.map(j => (
                      <div key={j.id} className="py-3 flex justify-between items-center text-xs gap-3">
                        {editingJenis && editingJenis.id === j.id ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              autoFocus
                              type="text"
                              value={editingJenis.nama}
                              onChange={e => setEditingJenis({ id: editingJenis.id, nama: e.target.value })}
                              onKeyDown={e => e.key === 'Enter' && handleUpdateJenis()}
                              className="flex-1 p-2 bg-white border border-emerald-400 rounded-lg text-xs outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <div className="flex items-center gap-1 shrink-0 flex-nowrap">
                              <IconButton
                                onClick={handleUpdateJenis}
                                icon={<Check className="w-4 h-4" />}
                                label="Simpan"
                                iconOnly={true}
                                variant="emerald"
                                size="sm"
                              />
                              <IconButton
                                onClick={() => setEditingJenis(null)}
                                icon={<X className="w-4 h-4" />}
                                label="Batal"
                                iconOnly={true}
                                variant="gray"
                                size="sm"
                              />
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="font-bold text-gray-800 flex-1">{j.nama}</span>
                            <div className="flex items-center gap-1 shrink-0 flex-nowrap">
                              <IconButton
                                onClick={() => setEditingJenis({ id: j.id, nama: j.nama })}
                                icon={<Edit3 className="w-4 h-4" />}
                                label="Edit"
                                iconOnly={true}
                                variant="sky"
                                size="sm"
                              />
                              <IconButton
                                onClick={() => handleDeleteJenis(j)}
                                icon={<Trash2 className="w-4 h-4" />}
                                label="Hapus"
                                iconOnly={true}
                                variant="rose"
                                size="sm"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    ))}

                    {sectionJenisList.length === 0 && (
                      <div className="p-8 text-center text-gray-400 text-xs italic">
                        Belum ada data master jenis kegiatan untuk bagian {activeSectionDef.label}.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* MODAL GENERATOR PESAN AI WA */}
      {aiModalTarget && (
        <AiWaMessageModal
          isOpen={!!aiModalTarget}
          onClose={() => setAiModalTarget(null)}
          santri={aiModalTarget.santri}
          logs={aiModalTarget.logs}
          periode={new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
        />
      )}

      {/* MODAL SINKRONISASI LEGACY SANTRI-APP */}
      <LegacySyncModal
        isOpen={showSyncModal}
        onClose={() => setShowSyncModal(false)}
        onComplete={() => {
          fetchAllData();
          showToast('Sinkronisasi data legacy santri-app berhasil!');
        }}
        currentSantriCount={santriList.length}
        currentLogsCount={allLogs.length}
      />

      {/* MODAL REVIEW DUPLIKAT & STANDARISASI FORMAT NAMA */}
      <DuplicateReviewModal
        isOpen={showDuplicateModal}
        onClose={() => setShowDuplicateModal(false)}
        onDataChanged={fetchAllData}
      />
    </div>
  );
}