import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { 
  X, Tags, Plus, Edit, Trash2, Search, Check, AlertCircle, 
  UserPlus, UserMinus, Users, CheckCircle2, Loader2, ArrowRightLeft, Tag
} from 'lucide-react';
import { IconButton } from './IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { useDraggableModal } from '../../hooks/useDraggableModal';

interface LabelManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLabelsUpdated?: () => void;
}

interface SantriItem {
  id: string;
  name: string;
  tag: string;
  phone?: string | null;
  kode_unik?: string | null;
}

const customOrder = [
  "Kelas 7", "Kelas 7 PUTRA", "Kelas 7 PUTRI",
  "Kelas 8", "Kelas 8 PUTRA", "Kelas 8 PUTRI",
  "Kelas 9", "Kelas 9 PUTRA", "Kelas 9 PUTRI",
  "Kelas 10", "Kelas 10 PUTRA", "Kelas 10 PUTRI",
  "Kelas 11", "Kelas 11 PUTRA", "Kelas 11 PUTRI",
  "Kelas 12", "Kelas 12 PUTRA", "Kelas 12 PUTRI"
];

function sortLabels(arr: string[]): string[] {
  return [...arr].sort((a, b) => {
    const indexA = customOrder.indexOf(a);
    const indexB = customOrder.indexOf(b);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b, 'id');
  });
}

function parseTags(tagString?: string | null): string[] {
  if (!tagString) return [];
  return tagString.split(',').map(t => {
    const s = t.trim();
    if (!s) return '';
    if (s.toLowerCase().startsWith('kelas')) {
      return 'Kelas ' + s.substring(5).trim().toUpperCase();
    }
    return s.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
  }).filter(Boolean);
}

function isTagNotDeleted(tag?: string | null): boolean {
  if (!tag) return false;
  const norm = tag.toLowerCase().trim();
  const compact = norm.replace(/\s+/g, '');
  // Pembersihan otomatis label uji coba / rusak
  if (norm.includes('smp 06') && norm.includes('bhakti')) return false;
  try {
    const deleted: string[] = JSON.parse(localStorage.getItem('santriva_deleted_labels') || '[]');
    return !deleted.some(d => {
      const dNorm = d.toLowerCase().trim();
      return dNorm === norm || dNorm.replace(/\s+/g, '') === compact;
    });
  } catch {
    return true;
  }
}

function getStoredCustomLabels(): string[] {
  try {
    const raw: string[] = JSON.parse(localStorage.getItem('santriva_custom_labels') || '[]');
    const cleaned = raw.filter(isTagNotDeleted);
    if (cleaned.length !== raw.length) {
      localStorage.setItem('santriva_custom_labels', JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return [];
  }
}

function saveStoredCustomLabels(labels: string[]) {
  try {
    const cleaned = labels.filter(isTagNotDeleted);
    localStorage.setItem('santriva_custom_labels', JSON.stringify(cleaned));
  } catch {
    // ignore
  }
}

export default function LabelManagementModal({
  isOpen,
  onClose,
  onLabelsUpdated
}: LabelManagementModalProps) {
  const [allSantri, setAllSantri] = useState<SantriItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [labels, setLabels] = useState<string[]>([]);
  const [selectedLabel, setSelectedLabel] = useState<string>('');
  const [labelSearch, setLabelSearch] = useState('');

  // Tambah Label Baru
  const [newLabelInput, setNewLabelInput] = useState('');
  const [isAddingLabel, setIsAddingLabel] = useState(false);

  // Edit Label (Rename)
  const [editingLabelOld, setEditingLabelOld] = useState<string | null>(null);
  const [editingLabelNew, setEditingLabelNew] = useState('');
  const [isSavingRename, setIsSavingRename] = useState(false);

  // Santri Tab di dalam modal: 'terdaftar' | 'tambah_santri'
  const [activeSantriTab, setActiveSantriTab] = useState<'terdaftar' | 'tambah_santri'>('terdaftar');
  const [santriSearch, setSantriSearch] = useState('');
  const [selectedSantriIdsToAdd, setSelectedSantriIdsToAdd] = useState<string[]>([]);
  const [isSavingSantriToLabel, setIsSavingSantriToLabel] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Pindah Masal Santri Antar Label (Poin 3)
  const [isMassMoveModalOpen, setIsMassMoveModalOpen] = useState(false);
  const [massMoveSource, setMassMoveSource] = useState('');
  const [massMoveTarget, setMassMoveTarget] = useState('');
  const [massMoveCustomTarget, setMassMoveCustomTarget] = useState('');
  const [massMoveMode, setMassMoveMode] = useState<'replace' | 'copy'>('replace');
  const [massMoveSelectedIds, setMassMoveSelectedIds] = useState<string[]>([]);
  const [massMoveSearch, setMassMoveSearch] = useState('');
  const [isExecutingMassMove, setIsExecutingMassMove] = useState(false);

  // Atur Label Perorangan Santri (Poin 4)
  const [editingSantriForLabels, setEditingSantriForLabels] = useState<SantriItem | null>(null);
  const [singleSantriLabels, setSingleSantriLabels] = useState<string[]>([]);
  const [newSingleTagInput, setNewSingleTagInput] = useState('');
  const [isSavingSingleSantri, setIsSavingSingleSantri] = useState(false);

  // Draggable modal hooks untuk semua jendela pop-up di manajemen label
  const { handleProps: mainDragHandle, modalStyle: mainModalStyle } = useDraggableModal(isOpen);
  const { handleProps: massDragHandle, modalStyle: massModalStyle } = useDraggableModal(isMassMoveModalOpen);
  const { handleProps: singleDragHandle, modalStyle: singleModalStyle } = useDraggableModal(Boolean(editingSantriForLabels));

  const showNotif = (type: 'success' | 'error', text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  // 1. Fetch seluruh santri & bangun daftar label unik
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      // Ambil dari bayarSupabase santri
      const { data: bSantri, error: bErr } = await bayarSupabase
        .from('santri')
        .select('id, name, tag, phone, kode_unik')
        .order('name', { ascending: true });

      if (bErr) throw bErr;
      const bList: SantriItem[] = (bSantri || []).map((s: any) => ({
        id: s.id,
        name: formatSantriName(s.name || ''),
        tag: s.tag || '',
        phone: s.phone || '',
        kode_unik: s.kode_unik || ''
      }));

      // Ambil juga kelas dan label asrama dari santri Buku Induk lokal
      const { data: localSantri } = await supabase.from('santri').select('kelas, asrama');
      const localClasses = (localSantri || []).map((s: any) => s.kelas).filter(Boolean).filter(isTagNotDeleted);
      const localAsramaTags = (localSantri || []).flatMap((s: any) => parseTags(s.asrama)).filter(isTagNotDeleted);

      const customStored = getStoredCustomLabels();
      const santriTags = bList.flatMap(s => parseTags(s.tag)).filter(isTagNotDeleted);
      const combined = Array.from(new Set([...customOrder, ...localClasses, ...localAsramaTags, ...santriTags, ...customStored]))
        .filter(isTagNotDeleted);
      const sorted = sortLabels(combined.filter(Boolean));

      setAllSantri(bList);
      setLabels(sorted);
      if (!selectedLabel && sorted.length > 0) {
        setSelectedLabel(sorted[0]);
      } else if (selectedLabel && !sorted.includes(selectedLabel)) {
        setSelectedLabel(sorted[0] || '');
      }
    } catch (err: any) {
      console.error('Gagal memuat data santri/label:', err);
      showNotif('error', 'Gagal memuat data: ' + (err.message || err));
    } finally {
      setLoading(false);
    }
  }, [selectedLabel]);

  useEffect(() => {
    if (isOpen) {
      loadData();
      setSelectedSantriIdsToAdd([]);
      setNotification(null);
    }
  }, [isOpen, loadData]);

  // Hitung jumlah santri per label
  const labelCounts = useMemo(() => {
    const map = new Map<string, number>();
    labels.forEach(l => map.set(l, 0));
    allSantri.forEach(s => {
      const tags = parseTags(s.tag);
      tags.forEach(t => {
        map.set(t, (map.get(t) || 0) + 1);
      });
    });
    return map;
  }, [labels, allSantri]);

  // Filter daftar label
  const filteredLabels = useMemo(() => {
    if (!labelSearch.trim()) return labels;
    const q = labelSearch.toLowerCase().trim();
    return labels.filter(l => l.toLowerCase().includes(q));
  }, [labels, labelSearch]);

  // Santri yang saat ini sudah memiliki label yang sedang dipilih
  const santriInSelectedLabel = useMemo(() => {
    if (!selectedLabel) return [];
    return allSantri.filter(s => parseTags(s.tag).includes(selectedLabel));
  }, [allSantri, selectedLabel]);

  // Santri yang BELUM memiliki label ini (calon untuk ditambahkan)
  const candidateSantriToAdd = useMemo(() => {
    if (!selectedLabel) return [];
    const notHaving = allSantri.filter(s => !parseTags(s.tag).includes(selectedLabel));
    if (!santriSearch.trim()) return notHaving;
    const q = santriSearch.toLowerCase().trim();
    return notHaving.filter(s => 
      s.name.toLowerCase().includes(q) || 
      (s.phone && s.phone.includes(q)) ||
      (s.tag && s.tag.toLowerCase().includes(q))
    );
  }, [allSantri, selectedLabel, santriSearch]);

  // Filter santri terdaftar
  const filteredSantriInSelectedLabel = useMemo(() => {
    if (!santriSearch.trim()) return santriInSelectedLabel;
    const q = santriSearch.toLowerCase().trim();
    return santriInSelectedLabel.filter(s => 
      s.name.toLowerCase().includes(q) || 
      (s.phone && s.phone.includes(q))
    );
  }, [santriInSelectedLabel, santriSearch]);

  // Aksi: Tambah Label Baru
  const handleAddNewLabel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newLabelInput.trim();
    if (!trimmed) return;

    // Format Title Case jika bukan kelas
    let finalLabel = trimmed;
    if (finalLabel.toLowerCase().startsWith('kelas')) {
      finalLabel = 'Kelas ' + finalLabel.substring(5).trim().toUpperCase();
    } else {
      finalLabel = finalLabel.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }

    if (labels.some(l => l.toLowerCase() === finalLabel.toLowerCase())) {
      showNotif('error', `Label "${finalLabel}" sudah terdaftar.`);
      setSelectedLabel(finalLabel);
      setNewLabelInput('');
      setIsAddingLabel(false);
      return;
    }

    const updatedStored = [...getStoredCustomLabels(), finalLabel];
    saveStoredCustomLabels(updatedStored);

    const updatedLabels = sortLabels([...labels, finalLabel]);
    setLabels(updatedLabels);
    setSelectedLabel(finalLabel);
    setNewLabelInput('');
    setIsAddingLabel(false);
    showNotif('success', `Label "${finalLabel}" berhasil dibuat! Silakan tambahkan santri ke label ini.`);
    onLabelsUpdated?.();
  };

  // Aksi: Rename / Ubah Nama Label
  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLabelOld || !editingLabelNew.trim()) return;

    let finalNewName = editingLabelNew.trim();
    if (finalNewName.toLowerCase().startsWith('kelas')) {
      finalNewName = 'Kelas ' + finalNewName.substring(5).trim().toUpperCase();
    }

    if (finalNewName.toLowerCase() === editingLabelOld.toLowerCase()) {
      setEditingLabelOld(null);
      return;
    }

    setIsSavingRename(true);
    try {
      const oldNorm = editingLabelOld.toLowerCase().trim();
      // 1. Update di bayarSupabase santri
      const affected = allSantri.filter(s => parseTags(s.tag).some(t => t.toLowerCase().trim() === oldNorm));
      for (const s of affected) {
        const curTags = parseTags(s.tag);
        const updated = curTags.map(t => t.toLowerCase().trim() === oldNorm ? finalNewName : t);
        await bayarSupabase
          .from('santri')
          .update({ tag: updated.join(', ') })
          .eq('id', s.id);
      }

      // 2. Update di supabase santri (asrama & kelas)
      try {
        const { data: sAll } = await supabase.from('santri').select('id, asrama, kelas');
        if (sAll) {
          for (const s of sAll) {
            let needsUpdate = false;
            const updateObj: any = {};
            if (s.asrama) {
              const asramaTags = parseTags(s.asrama);
              if (asramaTags.some(t => t.toLowerCase().trim() === oldNorm)) {
                updateObj.asrama = asramaTags.map(t => t.toLowerCase().trim() === oldNorm ? finalNewName : t).join(', ');
                needsUpdate = true;
              }
            }
            if (s.kelas && s.kelas.toLowerCase().trim() === oldNorm) {
              updateObj.kelas = finalNewName;
              needsUpdate = true;
            }
            if (needsUpdate) {
              await supabase.from('santri').update(updateObj).eq('id', s.id);
            }
          }
        }
      } catch (sbErr) {
        console.warn('Update rename supabase santri:', sbErr);
      }

      // 3. Simpan di custom labels jika ada
      const stored = getStoredCustomLabels().map(l => l.toLowerCase().trim() === oldNorm ? finalNewName : l);
      saveStoredCustomLabels(stored);

      showNotif('success', `Label "${editingLabelOld}" berhasil diubah menjadi "${finalNewName}" pada ${affected.length} santri.`);
      setEditingLabelOld(null);
      setEditingLabelNew('');
      setSelectedLabel(finalNewName);
      await loadData();
      onLabelsUpdated?.();
    } catch (err: any) {
      showNotif('error', 'Gagal mengubah label: ' + (err.message || err));
    } finally {
      setIsSavingRename(false);
    }
  };

  // Aksi: Hapus Label (Pembersihan tuntas di bayarSupabase, Supabase Buku Induk, dan localStorage)
  const handleDeleteLabel = async (labelToDelete: string) => {
    const count = labelCounts.get(labelToDelete) || 0;
    if (!window.confirm(`Hapus label "${labelToDelete}"? Label ini akan dicopot dari ${count} santri.`)) {
      return;
    }

    try {
      setLoading(true);
      const targetNorm = labelToDelete.toLowerCase().trim();
      const targetCompact = targetNorm.replace(/\s+/g, '');

      // 1. Copot dari bayarSupabase santri
      const affected = allSantri.filter(s => {
        const cur = parseTags(s.tag);
        return cur.some(t => t.toLowerCase().trim() === targetNorm || t.toLowerCase().replace(/\s+/g, '') === targetCompact);
      });
      for (const s of affected) {
        const curTags = parseTags(s.tag);
        const updated = curTags.filter(t => t.toLowerCase().trim() !== targetNorm && t.toLowerCase().replace(/\s+/g, '') !== targetCompact);
        await bayarSupabase
          .from('santri')
          .update({ tag: updated.join(', ') || 'Tanpa Label' })
          .eq('id', s.id);
      }

      // 2. Copot juga dari supabase.from('santri') (Buku Induk)
      try {
        const { data: sAll } = await supabase.from('santri').select('id, asrama, kelas');
        if (sAll) {
          for (const s of sAll) {
            let needsUpdate = false;
            const updateObj: any = {};
            if (s.asrama) {
              const asramaTags = parseTags(s.asrama);
              if (asramaTags.some(t => t.toLowerCase().trim() === targetNorm || t.toLowerCase().replace(/\s+/g, '') === targetCompact)) {
                updateObj.asrama = asramaTags.filter(t => t.toLowerCase().trim() !== targetNorm && t.toLowerCase().replace(/\s+/g, '') !== targetCompact).join(', ');
                needsUpdate = true;
              }
            }
            if (s.kelas && (s.kelas.toLowerCase().trim() === targetNorm || s.kelas.toLowerCase().replace(/\s+/g, '') === targetCompact)) {
              updateObj.kelas = null;
              needsUpdate = true;
            }
            if (needsUpdate) {
              await supabase.from('santri').update(updateObj).eq('id', s.id);
            }
          }
        }
      } catch (sbErr) {
        console.warn('Copot label dari supabase santri:', sbErr);
      }

      // 3. Hapus dari localStorage santriva_custom_labels (case-insensitive & whitespace-flexible)
      const stored = getStoredCustomLabels().filter(l => {
        const lNorm = l.toLowerCase().trim();
        const lCompact = lNorm.replace(/\s+/g, '');
        return lNorm !== targetNorm && lCompact !== targetCompact;
      });
      saveStoredCustomLabels(stored);

      // 4. Masukkan ke blacklist santriva_deleted_labels agar tidak bangkit lagi dari cache lama
      try {
        const deleted: string[] = JSON.parse(localStorage.getItem('santriva_deleted_labels') || '[]');
        if (!deleted.includes(labelToDelete)) {
          deleted.push(labelToDelete);
          localStorage.setItem('santriva_deleted_labels', JSON.stringify(deleted));
        }
      } catch {}

      showNotif('success', `Label "${labelToDelete}" berhasil dihapus.`);
      if (selectedLabel === labelToDelete) {
        setSelectedLabel(labels.find(l => l !== labelToDelete) || '');
      }
      await loadData();
      onLabelsUpdated?.();
    } catch (err: any) {
      showNotif('error', 'Gagal menghapus label: ' + (err.message || err));
    } finally {
      setLoading(false);
    }
  };

  // Aksi: Tambahkan santri-santri terpilih ke label ini
  const handleAddSelectedSantriToLabel = async () => {
    if (!selectedLabel || selectedSantriIdsToAdd.length === 0) return;

    setIsSavingSantriToLabel(true);
    try {
      const targets = allSantri.filter(s => selectedSantriIdsToAdd.includes(s.id));
      for (const s of targets) {
        const curTags = parseTags(s.tag);
        if (!curTags.includes(selectedLabel)) {
          const nextTags = [...curTags, selectedLabel];
          await bayarSupabase
            .from('santri')
            .update({ tag: nextTags.join(', ') })
            .eq('id', s.id);

          // Perbarui juga asrama & kelas di Buku Induk
          const supabaseUpdate: any = { asrama: nextTags.join(', ') };
          if (selectedLabel.toLowerCase().startsWith('kelas')) {
            supabaseUpdate.kelas = selectedLabel;
          } else {
            const numMatch = selectedLabel.match(/\d+/);
            if (numMatch) supabaseUpdate.kelas = numMatch[0];
          }
          await supabase
            .from('santri')
            .update(supabaseUpdate)
            .or(`id.eq.${s.id},kode_unik.eq.${s.kode_unik || 'none'},nama_lengkap.ilike.${s.name}`);
        }
      }

      showNotif('success', `Berhasil menambahkan ${targets.length} santri ke label "${selectedLabel}"!`);
      setSelectedSantriIdsToAdd([]);
      setActiveSantriTab('terdaftar');
      await loadData();
      onLabelsUpdated?.();
    } catch (err: any) {
      showNotif('error', 'Gagal menambahkan santri ke label: ' + (err.message || err));
    } finally {
      setIsSavingSantriToLabel(false);
    }
  };

  // Aksi: Hapus santri individu dari label (sinkron bayarSupabase & supabase)
  const handleRemoveSantriFromLabel = async (santri: SantriItem) => {
    try {
      const curTags = parseTags(santri.tag);
      const targetNorm = selectedLabel.toLowerCase().trim();
      const nextTags = curTags.filter(t => t.toLowerCase().trim() !== targetNorm);
      const tagString = nextTags.join(', ') || 'Tanpa Label';

      // 1. Update di bayarSupabase
      await bayarSupabase
        .from('santri')
        .update({ tag: tagString })
        .eq('id', santri.id);

      // 2. Update di supabase (Buku Induk)
      try {
        const { data: sData } = await supabase
          .from('santri')
          .select('id, asrama, kelas')
          .or(`id.eq.${santri.id},kode_unik.eq.${santri.kode_unik || 'none'},nama_lengkap.ilike.${santri.name}`)
          .limit(1);

        if (sData && sData[0]) {
          const rec = sData[0];
          const updateObj: any = { asrama: tagString };
          if (rec.kelas && rec.kelas.toLowerCase().trim() === targetNorm) {
            const nextClass = nextTags.find(t => /\d+/.test(t));
            updateObj.kelas = nextClass ? nextClass.match(/\d+/)![0] : null;
          }
          await supabase.from('santri').update(updateObj).eq('id', rec.id);
        }
      } catch (sbErr) {
        console.warn('Update remove santri supabase:', sbErr);
      }

      showNotif('success', `${santri.name} telah dikeluarkan dari label "${selectedLabel}".`);
      await loadData();
      onLabelsUpdated?.();
    } catch (err: any) {
      showNotif('error', 'Gagal mencopot label dari santri: ' + (err.message || err));
    }
  };

  const handleToggleSelectCandidate = (id: string) => {
    setSelectedSantriIdsToAdd(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllCandidates = () => {
    if (selectedSantriIdsToAdd.length === candidateSantriToAdd.length) {
      setSelectedSantriIdsToAdd([]);
    } else {
      setSelectedSantriIdsToAdd(candidateSantriToAdd.map(s => s.id));
    }
  };

  // Santri yang ada di label asal mass move
  const santriInMassMoveSource = useMemo(() => {
    if (!massMoveSource) return [];
    return allSantri.filter(s => parseTags(s.tag).includes(massMoveSource));
  }, [allSantri, massMoveSource]);

  const filteredSantriInMassMove = useMemo(() => {
    if (!massMoveSearch.trim()) return santriInMassMoveSource;
    const q = massMoveSearch.toLowerCase().trim();
    return santriInMassMoveSource.filter(s =>
      s.name.toLowerCase().includes(q) ||
      (s.phone && s.phone.includes(q))
    );
  }, [santriInMassMoveSource, massMoveSearch]);

  // Handler: Buka Modal Pindah Masal Santri (Poin 3)
  const handleOpenMassMove = (defaultSource?: string) => {
    const src = defaultSource || selectedLabel || labels[0] || '';
    setMassMoveSource(src);
    const possibleTargets = labels.filter(l => l !== src);
    setMassMoveTarget(possibleTargets[0] || '');
    setMassMoveCustomTarget('');
    setMassMoveMode('replace');
    setMassMoveSearch('');
    const studentsInSrc = allSantri.filter(s => parseTags(s.tag).includes(src)).map(s => s.id);
    setMassMoveSelectedIds(studentsInSrc);
    setIsMassMoveModalOpen(true);
  };

  const handleSourceChangeInMassMove = (newSource: string) => {
    setMassMoveSource(newSource);
    const possibleTargets = labels.filter(l => l !== newSource);
    setMassMoveTarget(possibleTargets[0] || '');
    const studentsInSrc = allSantri.filter(s => parseTags(s.tag).includes(newSource)).map(s => s.id);
    setMassMoveSelectedIds(studentsInSrc);
  };

  const handleToggleSelectSantriForMassMove = (id: string) => {
    setMassMoveSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllForMassMove = (allIds: string[]) => {
    if (massMoveSelectedIds.length === allIds.length) {
      setMassMoveSelectedIds([]);
    } else {
      setMassMoveSelectedIds(allIds);
    }
  };

  const handleExecuteMassMove = async () => {
    const finalTarget = (massMoveTarget === '__custom__' ? massMoveCustomTarget.trim() : massMoveTarget.trim());
    if (!finalTarget) {
      showNotif('error', 'Silakan pilih atau masukkan label tujuan.');
      return;
    }
    if (finalTarget.toLowerCase() === massMoveSource.toLowerCase()) {
      showNotif('error', 'Label tujuan tidak boleh sama dengan label asal.');
      return;
    }
    if (massMoveSelectedIds.length === 0) {
      showNotif('error', 'Pilih minimal satu santri yang ingin dipindahkan.');
      return;
    }

    setIsExecutingMassMove(true);
    try {
      let formattedTarget = finalTarget;
      if (formattedTarget.toLowerCase().startsWith('kelas')) {
        formattedTarget = 'Kelas ' + formattedTarget.substring(5).trim().toUpperCase();
      } else {
        formattedTarget = formattedTarget.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      }

      if (!labels.includes(formattedTarget)) {
        const stored = [...getStoredCustomLabels(), formattedTarget];
        saveStoredCustomLabels(stored);
      }

      const targets = allSantri.filter(s => massMoveSelectedIds.includes(s.id));
      for (const s of targets) {
        const curTags = parseTags(s.tag);
        let nextTags: string[];
        if (massMoveMode === 'replace') {
          nextTags = curTags.filter(t => t !== massMoveSource);
          if (!nextTags.includes(formattedTarget)) nextTags.push(formattedTarget);
        } else {
          nextTags = curTags.includes(formattedTarget) ? curTags : [...curTags, formattedTarget];
        }

        const tagString = nextTags.join(', ') || 'Tanpa Label';

        // Update di bayarSupabase
        await bayarSupabase
          .from('santri')
          .update({ tag: tagString })
          .eq('id', s.id);

        // Update di supabase (Buku Induk)
        const supabaseUpdate: any = { asrama: tagString };
        if (formattedTarget.toLowerCase().startsWith('kelas')) {
          supabaseUpdate.kelas = formattedTarget;
        } else {
          const numMatch = formattedTarget.match(/\d+/);
          if (numMatch) {
            supabaseUpdate.kelas = numMatch[0];
          }
        }

        await supabase
          .from('santri')
          .update(supabaseUpdate)
          .or(`id.eq.${s.id},kode_unik.eq.${s.kode_unik || 'none'},nama_lengkap.ilike.${s.name}`);
      }

      showNotif('success', `Berhasil ${massMoveMode === 'replace' ? 'memindahkan' : 'menyalin'} ${targets.length} santri dari "${massMoveSource}" ke "${formattedTarget}"!`);
      setIsMassMoveModalOpen(false);
      setSelectedLabel(formattedTarget);
      await loadData();
      onLabelsUpdated?.();
    } catch (err: any) {
      showNotif('error', 'Gagal memindahkan santri masal: ' + (err.message || err));
    } finally {
      setIsExecutingMassMove(false);
    }
  };

  // Handler: Buka Modal Atur Label Perorangan Santri (Poin 4)
  const handleOpenSantriLabelEditor = (santri: SantriItem) => {
    setEditingSantriForLabels(santri);
    setSingleSantriLabels(parseTags(santri.tag));
    setNewSingleTagInput('');
  };

  const handleToggleSingleSantriLabel = (label: string) => {
    setSingleSantriLabels(prev =>
      prev.includes(label) ? prev.filter(l => l !== label) : [...prev, label]
    );
  };

  const handleAddCustomTagToSingleSantri = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSingleTagInput.trim();
    if (!trimmed) return;
    let finalTag = trimmed;
    if (finalTag.toLowerCase().startsWith('kelas')) {
      finalTag = 'Kelas ' + finalTag.substring(5).trim().toUpperCase();
    } else {
      finalTag = finalTag.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }
    if (!singleSantriLabels.includes(finalTag)) {
      setSingleSantriLabels(prev => [...prev, finalTag]);
    }
    if (!labels.includes(finalTag)) {
      const stored = [...getStoredCustomLabels(), finalTag];
      saveStoredCustomLabels(stored);
      setLabels(sortLabels([...labels, finalTag]));
    }
    setNewSingleTagInput('');
  };

  const handleSaveSingleSantriLabels = async () => {
    if (!editingSantriForLabels) return;
    setIsSavingSingleSantri(true);
    try {
      const finalTagString = singleSantriLabels.join(', ') || 'Tanpa Label';

      // Update di bayarSupabase
      await bayarSupabase
        .from('santri')
        .update({ tag: finalTagString })
        .eq('id', editingSantriForLabels.id);

      // Update di supabase
      const supabaseUpdate: any = { asrama: finalTagString };
      const classTag = singleSantriLabels.find(t => /\d+/.test(t));
      if (classTag) {
        const num = classTag.match(/\d+/)![0];
        supabaseUpdate.kelas = num;
      }

      await supabase
        .from('santri')
        .update(supabaseUpdate)
        .or(`id.eq.${editingSantriForLabels.id},kode_unik.eq.${editingSantriForLabels.kode_unik || 'none'},nama_lengkap.ilike.${editingSantriForLabels.name}`);

      showNotif('success', `Label untuk santri ${editingSantriForLabels.name} berhasil diperbarui!`);
      setEditingSantriForLabels(null);
      await loadData();
      onLabelsUpdated?.();
    } catch (err: any) {
      showNotif('error', 'Gagal memperbarui label santri: ' + (err.message || err));
    } finally {
      setIsSavingSingleSantri(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="ui-overlay">
      <div 
        style={mainModalStyle}
        className="ui-modal w-full max-w-5xl h-[92vh] max-h-[820px] flex flex-col"
      >
        
        {/* Header Modal Draggable */}
        <div 
          {...mainDragHandle}
          className="p-4 sm:p-5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex justify-between items-center shrink-0 cursor-move select-none"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xs">
              <Tags className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black font-display tracking-tight flex items-center gap-2">
                Manajemen Label &amp; Kelas Santri
              </h2>
              <p className="text-xs text-emerald-200/90 font-medium">
                Buat label baru, ubah nama label, serta tambahkan atau kelola santri di setiap label.
              </p>
            </div>
          </div>

          <IconButton
            onClick={onClose}
            icon={<X className="w-5 h-5 text-white" />}
            label="Tutup"
            title="Tutup Modal"
            variant="ghost"
            className="text-white hover:bg-white/20"
            size="sm"
            iconOnly
          />
        </div>

        {/* Notifikasi Floating */}
        {notification && (
          <div className={`px-4 py-2.5 text-xs font-bold flex items-center justify-between shrink-0 animate-in slide-in-from-top ${
            notification.type === 'success' 
              ? 'bg-emerald-100 text-emerald-900 border-b border-emerald-300' 
              : 'bg-rose-100 text-rose-900 border-b border-rose-300'
          }`}>
            <span className="flex items-center gap-2">
              {notification.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {notification.text}
            </span>
            <button onClick={() => setNotification(null)} className="text-gray-500 hover:text-gray-800 text-xs font-black">✕</button>
          </div>
        )}

        {/* Isi Modal: Split Layout 2 Kolom */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-canvas">
          
          {/* ======================================================== */}
          {/* KOLOM KIRI: DAFTAR LABEL & TAMBAH LABEL (W-full / W-80) */}
          {/* ======================================================== */}
          <div className="w-full md:w-80 flex flex-col bg-white shrink-0 h-1/2 md:h-full">
            
            {/* Header Kolom Kiri: Search & Button Tambah */}
            <div className="p-3.5 border-b border-gray-100 space-y-2.5 shrink-0 bg-slate-50/60">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Tags size={14} className="text-emerald-700" />
                  Daftar Label ({labels.length})
                </span>
                <IconButton
                  onClick={() => setIsAddingLabel(!isAddingLabel)}
                  icon={<Plus size={15} />}
                  label="Tambah Label"
                  title="Tambah Label Baru"
                  variant={isAddingLabel ? "gray" : "emerald"}
                  size="sm"
                  iconOnly
                />
              </div>

              {/* Form Tambah Label Baru */}
              {isAddingLabel && (
                <form onSubmit={handleAddNewLabel} className="bg-emerald-50/80 p-2.5 rounded-2xl border border-emerald-200 space-y-2 animate-in fade-in">
                  <label className="block text-[11px] font-bold text-emerald-900">Nama Label Baru:</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    placeholder="Contoh: Tahfidz, Kelas 10B, Putra"
                    value={newLabelInput}
                    onChange={e => setNewLabelInput(e.target.value)}
                    className="w-full text-xs font-bold border border-emerald-300 rounded-xl px-3 py-2 outline-none bg-white text-emerald-950 focus:ring-2 focus:ring-emerald-500/30"
                  />
                  <div className="flex justify-end gap-1.5">
                    <IconButton
                      type="button"
                      onClick={() => { setIsAddingLabel(false); setNewLabelInput(''); }}
                      icon={<X size={14} />}
                      label="Batal"
                      title="Batal"
                      variant="gray"
                      size="sm"
                      iconOnly
                    />
                    <IconButton
                      type="submit"
                      icon={<Check size={14} />}
                      label="Simpan"
                      title="Simpan Label Baru"
                      variant="emerald"
                      size="sm"
                      iconOnly
                    />
                  </div>
                </form>
              )}

              {/* Input Pencarian Label */}
              <div className="relative">
                <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari label..."
                  value={labelSearch}
                  onChange={e => setLabelSearch(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-xl outline-none focus:border-emerald-500 font-medium"
                />
                {labelSearch && (
                  <button onClick={() => setLabelSearch('')} className="absolute right-2.5 top-2 text-gray-400 hover:text-gray-600 text-xs">✕</button>
                )}
              </div>
            </div>

            {/* List Label */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-thin">
              {loading ? (
                <div className="p-8 text-center text-xs font-bold text-gray-400 animate-pulse flex items-center justify-center gap-2">
                  <Loader2 size={16} className="animate-spin text-emerald-600" /> Memuat daftar label...
                </div>
              ) : filteredLabels.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-400 font-bold">
                  Tidak ada label yang cocok.
                </div>
              ) : (
                filteredLabels.map(lbl => {
                  const isSelected = selectedLabel === lbl;
                  const count = labelCounts.get(lbl) || 0;
                  const isEditingThis = editingLabelOld === lbl;

                  return (
                    <div
                      key={lbl}
                      className={`group rounded-2xl p-2.5 transition-all border flex items-center justify-between gap-2 select-none cursor-pointer ${
                        isSelected 
                          ? 'bg-emerald-800 text-white border-emerald-900 shadow-sm' 
                          : 'bg-white hover:bg-emerald-50/60 text-gray-800 border-gray-100'
                      }`}
                      onClick={() => {
                        if (!isEditingThis) {
                          setSelectedLabel(lbl);
                          setSelectedSantriIdsToAdd([]);
                          setActiveSantriTab('terdaftar');
                        }
                      }}
                    >
                      {/* Konten Label / Form Rename Inline */}
                      {isEditingThis ? (
                        <form onSubmit={handleSaveRename} onClick={e => e.stopPropagation()} className="flex items-center gap-1.5 w-full">
                          <input
                            type="text"
                            required
                            autoFocus
                            value={editingLabelNew}
                            onChange={e => setEditingLabelNew(e.target.value)}
                            className="text-xs font-bold px-2 py-1 bg-white text-gray-900 rounded-lg border border-sky-400 outline-none flex-1 min-w-0"
                          />
                          <IconButton
                            type="submit"
                            icon={isSavingRename ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                            label="Simpan"
                            title="Simpan Perubahan Nama"
                            variant="sky"
                            size="sm"
                            iconOnly
                            disabled={isSavingRename}
                          />
                          <IconButton
                            type="button"
                            onClick={() => setEditingLabelOld(null)}
                            icon={<X size={12} />}
                            label="Batal"
                            title="Batal"
                            variant="gray"
                            size="sm"
                            iconOnly
                          />
                        </form>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-amber-300' : 'bg-emerald-600'}`} />
                            <span className="font-bold text-xs truncate">{lbl}</span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-600'
                            }`}>
                              {count}
                            </span>

                            {/* Tombol Aksi Rename & Delete: Tampil saat hover atau terpilih */}
                            <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                              <IconButton
                                onClick={() => {
                                  setEditingLabelOld(lbl);
                                  setEditingLabelNew(lbl);
                                }}
                                icon={<Edit size={12} className={isSelected ? "text-emerald-100" : "text-sky-700"} />}
                                label="Ubah Nama"
                                title={`Ubah nama label "${lbl}"`}
                                variant="ghost"
                                size="sm"
                                iconOnly
                                className="p-1 min-h-0 h-6 w-6 rounded-md hover:bg-black/10"
                              />
                              <IconButton
                                onClick={() => handleDeleteLabel(lbl)}
                                icon={<Trash2 size={12} className={isSelected ? "text-rose-200" : "text-rose-600"} />}
                                label="Hapus Label"
                                title={`Hapus label "${lbl}"`}
                                variant="ghost"
                                size="sm"
                                iconOnly
                                className="p-1 min-h-0 h-6 w-6 rounded-md hover:bg-black/10"
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* ======================================================== */}
          {/* KOLOM KANAN: KELOLA SANTRI DALAM LABEL TERPILIH          */}
          {/* ======================================================== */}
          <div className="flex-1 flex flex-col h-1/2 md:h-full bg-white overflow-hidden">
            
            {/* Header Kolom Kanan: Info Label Terpilih & Tabs */}
            <div className="p-4 border-b border-gray-100 bg-slate-50/80 shrink-0 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md border border-emerald-200">
                      Label Aktif
                    </span>
                    <h3 className="text-base sm:text-lg font-black text-gray-900 font-display">
                      {selectedLabel || 'Pilih Label'}
                    </h3>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Total santri terdaftar: <b className="text-emerald-950 font-bold">{santriInSelectedLabel.length} santri</b>
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Tab Switcher: Terdaftar vs Tambah Santri */}
                  <div className="flex items-center gap-1 bg-gray-200/70 p-1 rounded-2xl w-fit shrink-0">
                    <button
                      type="button"
                      onClick={() => { setActiveSantriTab('terdaftar'); setSantriSearch(''); }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                        activeSantriTab === 'terdaftar' 
                          ? 'bg-white text-emerald-950 shadow-xs' 
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      <Users size={14} />
                      Santri Terdaftar ({santriInSelectedLabel.length})
                    </button>

                    <button
                      type="button"
                      onClick={() => { setActiveSantriTab('tambah_santri'); setSantriSearch(''); }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                        activeSantriTab === 'tambah_santri' 
                          ? 'bg-emerald-800 text-white shadow-xs' 
                          : 'text-emerald-800 hover:bg-emerald-100/50'
                      }`}
                    >
                      <UserPlus size={14} />
                      + Tambah Santri
                    </button>
                  </div>

                  {/* Tombol Pindah Masal Santri (Poin 3) */}
                  <IconButton
                    type="button"
                    onClick={() => handleOpenMassMove(selectedLabel)}
                    icon={<ArrowRightLeft size={14} className="text-amber-800" />}
                    label="Pindah Masal Santri"
                    title="Pindahkan santri secara masal ke label lain"
                    variant="amber"
                    size="sm"
                    iconOnly
                  />
                </div>
              </div>

              {/* Bar Pencarian Santri */}
              <div className="relative">
                <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  placeholder={
                    activeSantriTab === 'terdaftar' 
                      ? `Cari santri di label "${selectedLabel}"...` 
                      : `Cari santri untuk dimasukkan ke "${selectedLabel}"...`
                  }
                  value={santriSearch}
                  onChange={e => setSantriSearch(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 bg-white border border-gray-200 rounded-xl outline-none focus:border-emerald-500 font-medium"
                />
                {santriSearch && (
                  <button onClick={() => setSantriSearch('')} className="absolute right-2.5 top-2 text-gray-400 hover:text-gray-600 text-xs">✕</button>
                )}
              </div>
            </div>

            {/* TAB 1: SANTRI TERDAFTAR */}
            {activeSantriTab === 'terdaftar' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-thin">
                {filteredSantriInSelectedLabel.length === 0 ? (
                  <div className="p-12 text-center text-gray-400 space-y-2">
                    <Users size={32} className="mx-auto text-gray-300 stroke-[1.5]" />
                    <p className="font-bold text-sm text-gray-500">
                      {santriSearch ? 'Tidak ada santri yang cocok dengan pencarian.' : `Belum ada santri di label "${selectedLabel}".`}
                    </p>
                    <p className="text-xs text-gray-400 max-w-sm mx-auto">
                      Klik tab <b>"+ Tambah Santri"</b> di atas untuk memasukkan santri ke dalam label ini.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {filteredSantriInSelectedLabel.map(s => (
                      <div 
                        key={s.id} 
                        className="bg-white border border-gray-100 hover:border-emerald-200 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs hover:shadow-xs transition-all"
                      >
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => handleOpenSantriLabelEditor(s)}
                            className="font-bold text-xs text-gray-900 hover:text-emerald-700 hover:underline text-left truncate flex items-center gap-1 group/btn cursor-pointer"
                            title={`Klik untuk mengatur label ${s.name}`}
                          >
                            <span className="truncate">{s.name}</span>
                            <Tag size={11} className="text-gray-400 group-hover/btn:text-emerald-600 shrink-0 opacity-60" />
                          </button>
                          <p className="text-[10px] text-gray-400 font-mono">{s.phone || 'Tanpa No WA'}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {parseTags(s.tag).filter(t => t !== selectedLabel).slice(0, 2).map(ot => (
                              <span key={ot} className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.2 rounded font-semibold">
                                {ot}
                              </span>
                            ))}
                          </div>
                        </div>

                        <IconButton
                          onClick={() => handleRemoveSantriFromLabel(s)}
                          icon={<UserMinus size={14} className="text-rose-600" />}
                          label="Copot"
                          title={`Keluarkan ${s.name} dari label "${selectedLabel}"`}
                          variant="gray"
                          size="sm"
                          iconOnly
                          className="hover:bg-rose-50 hover:border-rose-200"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: TAMBAH SANTRI KE LABEL */}
            {activeSantriTab === 'tambah_santri' && (
              <div className="flex-1 flex flex-col overflow-hidden">
                
                {/* Bar Pilih Semua & Indikator Pilihan */}
                <div className="px-4 py-2 bg-emerald-50/60 border-b border-emerald-100 flex items-center justify-between shrink-0 text-xs">
                  <label className="flex items-center gap-2 font-bold text-emerald-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={candidateSantriToAdd.length > 0 && selectedSantriIdsToAdd.length === candidateSantriToAdd.length}
                      onChange={handleSelectAllCandidates}
                      className="accent-emerald-700 w-4 h-4 rounded cursor-pointer"
                    />
                    Pilih Semua ({candidateSantriToAdd.length} santri tersedia)
                  </label>

                  <span className="font-bold text-emerald-800">
                    {selectedSantriIdsToAdd.length} santri dipilih
                  </span>
                </div>

                {/* List Calon Santri untuk Ditambahkan */}
                <div className="flex-1 overflow-y-auto p-4 space-y-1.5 scrollbar-thin">
                  {candidateSantriToAdd.length === 0 ? (
                    <div className="p-12 text-center text-gray-400">
                      <p className="font-bold text-sm">Semua santri yang cocok sudah memiliki label ini.</p>
                    </div>
                  ) : (
                    candidateSantriToAdd.map(s => {
                      const isChecked = selectedSantriIdsToAdd.includes(s.id);
                      return (
                        <div
                          key={s.id}
                          onClick={() => handleToggleSelectCandidate(s.id)}
                          className={`p-2.5 rounded-2xl border transition-all flex items-center justify-between gap-3 select-none cursor-pointer ${
                            isChecked 
                              ? 'bg-emerald-50/90 border-emerald-300 shadow-2xs' 
                              : 'bg-white border-gray-100 hover:bg-gray-50/80'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}} // handled by div
                              className="accent-emerald-700 w-4 h-4 rounded shrink-0 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenSantriLabelEditor(s);
                                }}
                                className="font-bold text-xs text-gray-900 hover:text-emerald-700 hover:underline text-left truncate flex items-center gap-1 group/btn cursor-pointer"
                                title={`Klik untuk mengatur label ${s.name}`}
                              >
                                <span className="truncate">{s.name}</span>
                                <Tag size={11} className="text-gray-400 group-hover/btn:text-emerald-600 shrink-0 opacity-60" />
                              </button>
                              <p className="text-[10px] text-gray-400 font-mono">{s.phone || 'Tanpa No WA'}</p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1 max-w-[200px] justify-end shrink-0">
                            {parseTags(s.tag).slice(0, 2).map(t => (
                              <span key={t} className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded font-semibold">
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Bottom Bar: Tombol Eksekusi Tambah ke Label */}
                <div className="p-3.5 bg-slate-50 border-t border-gray-200 flex items-center justify-between shrink-0">
                  <span className="text-xs text-gray-600 font-bold">
                    Target: <b className="text-emerald-900">{selectedLabel}</b>
                  </span>

                  <div className="flex items-center gap-2">
                    <IconButton
                      type="button"
                      onClick={() => setSelectedSantriIdsToAdd([])}
                      label="Batal Pilih"
                      variant="gray"
                      size="md"
                      solid
                      disabled={selectedSantriIdsToAdd.length === 0}
                    />

                    <IconButton
                      type="button"
                      onClick={handleAddSelectedSantriToLabel}
                      icon={isSavingSantriToLabel ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
                      label={isSavingSantriToLabel ? "Menyimpan..." : `Tambahkan (${selectedSantriIdsToAdd.length}) Santri`}
                      title={`Tambahkan ${selectedSantriIdsToAdd.length} santri terpilih ke label "${selectedLabel}"`}
                      variant="emerald"
                      size="md"
                      solid
                      disabled={isSavingSantriToLabel || selectedSantriIdsToAdd.length === 0}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL PINDAH MASAL SANTRI ANTAR LABEL (POIN 3)           */}
      {/* ======================================================== */}
      {isMassMoveModalOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 z-60 animate-in fade-in">
          <div 
            style={massModalStyle}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden border border-emerald-100 animate-in zoom-in-95"
          >
            
            {/* Header Draggable */}
            <div 
              {...massDragHandle}
              className="p-4 sm:p-5 bg-gradient-to-r from-amber-600 to-amber-700 text-white flex justify-between items-center shrink-0 cursor-move select-none"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/20">
                  <ArrowRightLeft className="w-5 h-5 text-amber-100" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black font-display">
                    Pindah Masal Santri Antar Label
                  </h3>
                  <p className="text-xs text-amber-100 font-medium">
                    Pindahkan santri sekaligus (misal kenaikan kelas atau mutasi rombel).
                  </p>
                </div>
              </div>
              <IconButton
                type="button"
                onClick={() => setIsMassMoveModalOpen(false)}
                icon={<X className="w-5 h-5 text-white" />}
                label="Tutup"
                title="Tutup Modal"
                variant="ghost"
                className="text-white hover:bg-white/20"
                size="sm"
                iconOnly
              />
            </div>

            {/* Form Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs font-sans">
              
              {/* 1. Label Asal & Label Tujuan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Label Asal (Sumber)
                  </label>
                  <select
                    value={massMoveSource}
                    onChange={e => handleSourceChangeInMassMove(e.target.value)}
                    className="w-full border border-gray-200 p-2.5 rounded-xl font-bold bg-gray-50 focus:bg-white focus:ring-2 focus:ring-amber-500 outline-none cursor-pointer"
                  >
                    {labels.map(l => (
                      <option key={l} value={l}>
                        {l} ({labelCounts.get(l) || 0} santri)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Label Tujuan
                  </label>
                  <select
                    value={massMoveTarget}
                    onChange={e => setMassMoveTarget(e.target.value)}
                    className="w-full border border-gray-200 p-2.5 rounded-xl font-bold bg-gray-50 focus:bg-white focus:ring-2 focus:ring-amber-500 outline-none cursor-pointer"
                  >
                    <option value="" disabled>-- Pilih Label Tujuan --</option>
                    {labels.filter(l => l !== massMoveSource).map(l => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                    <option value="__custom__">+ Buat Label Baru...</option>
                  </select>
                </div>
              </div>

              {/* Input Label Baru Jika Memilih Buat Baru */}
              {massMoveTarget === '__custom__' && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded-2xl animate-in fade-in space-y-1">
                  <label className="block text-[11px] font-extrabold text-amber-900">
                    Nama Label Baru:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Kelas 8A, Tahfidz Putra, dsb"
                    value={massMoveCustomTarget}
                    onChange={e => setMassMoveCustomTarget(e.target.value)}
                    className="w-full p-2 border border-amber-300 rounded-xl bg-white font-bold text-xs outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              {/* 2. Metode Pemindahan */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">
                  Metode Pemindahan
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className={`p-3 rounded-2xl border cursor-pointer flex flex-col justify-between transition-all ${
                    massMoveMode === 'replace'
                      ? 'bg-amber-50 border-amber-300 shadow-2xs'
                      : 'bg-white border-gray-200 hover:bg-gray-50'
                  }`}>
                    <div className="flex items-center gap-2 mb-1">
                      <input
                        type="radio"
                        name="massMoveMode"
                        value="replace"
                        checked={massMoveMode === 'replace'}
                        onChange={() => setMassMoveMode('replace')}
                        className="accent-amber-600"
                      />
                      <span className="font-extrabold text-xs text-gray-900">Pindah Total (Ganti)</span>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-tight">
                      Copot label asal &amp; pasang label tujuan (Kenaikan kelas).
                    </p>
                  </label>

                  <label className={`p-3 rounded-2xl border cursor-pointer flex flex-col justify-between transition-all ${
                    massMoveMode === 'copy'
                      ? 'bg-amber-50 border-amber-300 shadow-2xs'
                      : 'bg-white border-gray-200 hover:bg-gray-50'
                  }`}>
                    <div className="flex items-center gap-2 mb-1">
                      <input
                        type="radio"
                        name="massMoveMode"
                        value="copy"
                        checked={massMoveMode === 'copy'}
                        onChange={() => setMassMoveMode('copy')}
                        className="accent-amber-600"
                      />
                      <span className="font-extrabold text-xs text-gray-900">Salin (Tambah Label)</span>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-tight">
                      Tetap simpan label asal dan tambahkan label tujuan.
                    </p>
                  </label>
                </div>
              </div>

              {/* 3. Daftar Santri Terpilih */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-bold text-gray-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={santriInMassMoveSource.length > 0 && massMoveSelectedIds.length === santriInMassMoveSource.length}
                      onChange={() => handleSelectAllForMassMove(santriInMassMoveSource.map(s => s.id))}
                      className="accent-amber-600 w-4 h-4 rounded cursor-pointer"
                    />
                    Pilih Semua ({santriInMassMoveSource.length} santri)
                  </label>
                  <span className="font-bold text-amber-800 text-[11px]">
                    {massMoveSelectedIds.length} santri terpilih
                  </span>
                </div>

                {/* Search filter di list santri */}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Cari santri di daftar ini..."
                    value={massMoveSearch}
                    onChange={e => setMassMoveSearch(e.target.value)}
                    className="w-full text-xs pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:ring-1 focus:ring-amber-500 font-medium"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-2xl p-2 space-y-1 bg-gray-50/50">
                  {filteredSantriInMassMove.length === 0 ? (
                    <div className="p-4 text-center text-gray-400 font-medium text-xs">
                      Tidak ada santri yang cocok.
                    </div>
                  ) : (
                    filteredSantriInMassMove.map(s => {
                      const isChecked = massMoveSelectedIds.includes(s.id);
                      return (
                        <div
                          key={s.id}
                          onClick={() => handleToggleSelectSantriForMassMove(s.id)}
                          className={`p-2 rounded-xl border flex items-center justify-between cursor-pointer select-none transition-all ${
                            isChecked
                              ? 'bg-amber-100/70 border-amber-300 text-amber-950 font-bold'
                              : 'bg-white border-gray-100 hover:bg-gray-50 text-gray-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="accent-amber-600 w-3.5 h-3.5 rounded cursor-pointer"
                            />
                            <span className="truncate">{s.name}</span>
                          </div>
                          <span className="text-[10px] text-gray-400 shrink-0 font-mono">
                            {s.phone || '-'}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-gray-200 flex items-center justify-between shrink-0">
              <IconButton
                type="button"
                onClick={() => setIsMassMoveModalOpen(false)}
                label="Batal"
                variant="gray"
                size="md"
                solid
              />

              <IconButton
                type="button"
                onClick={handleExecuteMassMove}
                icon={isExecutingMassMove ? <Loader2 size={16} className="animate-spin" /> : <ArrowRightLeft size={16} />}
                label={isExecutingMassMove ? "Memindahkan..." : `Eksekusi Pindah (${massMoveSelectedIds.length}) Santri`}
                title="Jalankan pemindahan masal"
                variant="amber"
                size="md"
                solid
                disabled={isExecutingMassMove || massMoveSelectedIds.length === 0}
              />
            </div>

          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL ATUR LABEL PERORANGAN SANTRI (POIN 4)              */}
      {/* ======================================================== */}
      {editingSantriForLabels && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 z-60 animate-in fade-in">
          <div 
            style={singleModalStyle}
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden border border-emerald-100 animate-in zoom-in-95"
          >
            
            {/* Header Draggable */}
            <div 
              {...singleDragHandle}
              className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex justify-between items-center shrink-0 cursor-move select-none"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/20">
                  <Tag className="w-5 h-5 text-emerald-200" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black font-display">
                    Atur Label Santri
                  </h3>
                  <p className="text-xs text-emerald-100 font-bold truncate max-w-[280px]">
                    {editingSantriForLabels.name}
                  </p>
                </div>
              </div>
              <IconButton
                type="button"
                onClick={() => setEditingSantriForLabels(null)}
                icon={<X className="w-5 h-5 text-white" />}
                label="Tutup"
                title="Tutup Modal"
                variant="ghost"
                className="text-white hover:bg-white/20"
                size="sm"
                iconOnly
              />
            </div>

            {/* Form Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs font-sans">
              
              {/* 1. Label Terpasang Saat Ini */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase">
                  Label Terpasang:
                </label>
                {singleSantriLabels.length === 0 ? (
                  <p className="text-xs text-gray-400 italic bg-gray-50 p-2.5 rounded-xl border border-dashed border-gray-200">
                    Belum ada label terpasang pada santri ini.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 p-2 bg-emerald-50/50 border border-emerald-100 rounded-2xl">
                    {singleSantriLabels.map(lbl => (
                      <span 
                        key={lbl} 
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold bg-emerald-800 text-white shadow-2xs"
                      >
                        {lbl}
                        <button 
                          type="button" 
                          onClick={() => handleToggleSingleSantriLabel(lbl)} 
                          className="hover:text-amber-300 font-black ml-0.5"
                          title={`Hapus label "${lbl}"`}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Pilihan Label yang Tersedia di Sistem (Bisa Langsung Klik untuk Aktifkan/Nonaktifkan) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-gray-700 uppercase">
                  Pilih Dari Daftar Label:
                </label>
                <p className="text-[11px] text-gray-400">
                  Klik pada label di bawah untuk menyalakan atau mematikannya.
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto p-2 border border-gray-200 rounded-2xl bg-gray-50/50">
                  {labels.map(lbl => {
                    const isAttached = singleSantriLabels.includes(lbl);
                    return (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => handleToggleSingleSantriLabel(lbl)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          isAttached
                            ? 'bg-emerald-800 text-white shadow-xs scale-102 ring-2 ring-emerald-500/30'
                            : 'bg-white text-gray-700 border border-gray-200 hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        {isAttached ? <Check size={13} className="text-emerald-300" /> : <Plus size={13} className="text-gray-400" />}
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Tambah Label Baru Langsung */}
              <form onSubmit={handleAddCustomTagToSingleSantri} className="space-y-1.5 pt-2 border-t border-gray-100">
                <label className="block text-xs font-bold text-gray-700 uppercase">
                  Tambah Label Kustom Baru:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Ketik label baru jika belum ada di daftar..."
                    value={newSingleTagInput}
                    onChange={e => setNewSingleTagInput(e.target.value)}
                    className="flex-1 text-xs border border-gray-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-emerald-500 font-medium bg-gray-50/50 focus:bg-white"
                  />
                  <IconButton
                    type="submit"
                    icon={<Plus size={14} />}
                    label="Tambah Label"
                    title="Tambahkan label baru ini ke santri"
                    variant="emerald"
                    size="sm"
                    iconOnly
                  />
                </div>
              </form>

            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 border-t border-gray-200 flex items-center justify-between shrink-0">
              <IconButton
                type="button"
                onClick={() => setEditingSantriForLabels(null)}
                label="Batal"
                variant="gray"
                size="md"
                solid
              />

              <IconButton
                type="button"
                onClick={handleSaveSingleSantriLabels}
                icon={isSavingSingleSantri ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                label={isSavingSingleSantri ? "Menyimpan..." : "Simpan Perubahan Label"}
                title="Simpan perubahan label santri ini"
                variant="emerald"
                size="md"
                solid
                disabled={isSavingSingleSantri}
              />
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
