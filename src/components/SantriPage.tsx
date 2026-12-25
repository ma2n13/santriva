import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import type { Santri } from '../types';
import {
  Search, Users, User, Plus, UserPlus, X, Save, Upload, FileSpreadsheet,
  ChevronUp, ChevronDown, CheckCircle, AlertCircle, RefreshCw,
  Trash2, Edit, CheckSquare, Bell, CopyCheck,
  ChevronLeft, ChevronRight, Tags, GitMerge, History
} from 'lucide-react';
import { formatSantriName } from '../utils/nameFormat';
import { generateKodeUnik } from '../utils/kodeUnik';
import { IconButton, IconButtonLink } from './common/IconButton';
import { parseDualCatatanPayload } from '../utils/catatanFormat';
import { formatSantriStatus, isSantriStatusActive } from '../utils/statusFormat';
import { syncSingleSantriToBayar } from '../services/santriSyncService';
import { formatSingleTagLabel } from '../services/labelService';
import { formatPhoneNumber } from '../utils/phoneFormat';
import { formatFriendlyError } from '../utils/security';
import {
  buildBukuIndukExportRecommendation,
  exportBukuIndukToExcel,
  normalizeExportFilename,
  type BukuIndukExportFormat
} from '../utils/exportBukuInduk';
import {
  getAllSantriArabicNames,
  saveSantriArabicName,
} from '../services/academicSettingsService';
import {
  useDebounce,
  getCurrentDateTimeLocal,
  parseDateForSort,
  initialFormState,
  CUSTOM_CLASS_ORDER,
  sortSystemTags,
  parseTagString,
  DB_MAP_FIELDS,
  type ImportConflict,
} from '../utils/santriFormHelpers';
import { SantriTableRow } from './santri/SantriTableRow';

const DuplicateReviewModal = lazy(() => import('./DuplicateReviewModal'));
const SantriDetailView = lazy(() => import('./SantriDetailView'));
const SantriMergeModal = lazy(() => import('./SantriMergeModal'));
const LabelManagementModal = lazy(() => import('./common/LabelManagementModal'));
const SantriWhatsAppModal = lazy(() => import('./SantriWhatsAppModal'));
const SantriRaportArchiveModal = lazy(() =>
  import('./raport/SantriRaportArchiveModal').then(m => ({ default: m.SantriRaportArchiveModal }))
);
const SantriFormFields = lazy(() => import('./santri/SantriFormFields'));
const SantriBulkEditModal = lazy(() =>
  import('./santri/SantriModals').then(m => ({ default: m.SantriBulkEditModal }))
);
const SantriMappingModal = lazy(() =>
  import('./santri/SantriModals').then(m => ({ default: m.SantriMappingModal }))
);
const SantriImportWizardModal = lazy(() =>
  import('./santri/SantriModals').then(m => ({ default: m.SantriImportWizardModal }))
);
const SantriFailedImportsModal = lazy(() =>
  import('./santri/SantriModals').then(m => ({ default: m.SantriFailedImportsModal }))
);
const SantriExportModal = lazy(() =>
  import('./santri/SantriModals').then(m => ({ default: m.SantriExportModal }))
);

export default function SantriPage({ canEdit = true }: { canEdit?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<(Santri & { catatan?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [searchColumn, setSearchColumn] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>(() => searchParams.get('status') || 'all');
  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({ key: 'nama_lengkap', direction: 'asc' });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 100; 

  useEffect(() => {
    const urlStatus = searchParams.get('status');
    const urlQ = searchParams.get('q');
    if (urlStatus) {
      setStatusFilter(urlStatus);
      setCurrentPage(1);
    }
    if (urlQ !== null) {
      setSearchQuery(urlQ);
      setCurrentPage(1);
    }
  }, [searchParams]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkEditModalOpen, setIsBulkEditModalOpen] = useState(false);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFilename, setExportFilename] = useState('');
  const [exportFormat, setExportFormat] = useState<BukuIndukExportFormat>('xls');
  const [includeInternalNotes, setIncludeInternalNotes] = useState(canEdit);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [bulkEditField, setBulkEditField] = useState('kelas');
  const [bulkEditValue, setBulkEditValue] = useState('');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedSantri, setSelectedSantri] = useState<(Santri & { catatan?: string }) | null>(null);
  const [detailSnapshot, setDetailSnapshot] = useState<(Santri & { catatan?: string }) | null>(null);
  const [isDetailEditMode, setIsDetailEditMode] = useState(false);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<Santri> & { catatan?: string }>(initialFormState);
  
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info', text: string } | null>(null);
  const messageTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const showMessage = useCallback((type: 'success' | 'error' | 'info', text: string, duration = 5000) => {
    setMessage({ type, text });
    if (messageTimeoutRef.current) clearTimeout(messageTimeoutRef.current);
    messageTimeoutRef.current = setTimeout(() => setMessage(null), duration);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isMappingModalOpen, setIsMappingModalOpen] = useState(false);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvDataRaw, setCsvDataRaw] = useState<any[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  
  const [isImportWizardOpen, setIsImportWizardOpen] = useState(false);
  const [importReady, setImportReady] = useState<(Partial<Santri> & { catatan?: string })[]>([]);
  const [importConflicts, setImportConflicts] = useState<ImportConflict[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [failedImports, setFailedImports] = useState<{payload: any, error: string}[]>([]);
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);

  // Modal Kirim Pesan WhatsApp ke Santri / Wali
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [selectedSantriForWa, setSelectedSantriForWa] = useState<(Santri & { catatan?: string }) | null>(null);
  const [archiveRaportSantri, setArchiveRaportSantri] = useState<Santri | null>(null);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [allAvailableTags, setAllAvailableTags] = useState<string[]>([]);

  // Sinkronisasi seluruh tag sistem dari bayarSupabase, Supabase, dan localStorage
  const loadAllSystemTags = useCallback(async () => {
    try {
      const deletedLabels: string[] = JSON.parse(localStorage.getItem('santriva_deleted_labels') || '[]');
      const isNotDeleted = (t: string) => {
        if (!t) return false;
        const norm = t.toLowerCase().trim();
        const compact = norm.replace(/\s+/g, '');
        if (norm.includes('smp 06') && norm.includes('bhakti')) return false;
        return !deletedLabels.some(d => {
          const dNorm = d.toLowerCase().trim();
          return dNorm === norm || dNorm.replace(/\s+/g, '') === compact;
        });
      };

      const rawStored: string[] = JSON.parse(localStorage.getItem('santriva_custom_labels') || '[]');
      const normalizedStored = rawStored.map(formatSingleTagLabel).filter(Boolean);
      const stored = Array.from(new Set(normalizedStored.filter(isNotDeleted)));
      if (stored.length !== rawStored.length || stored.some((val, idx) => val !== rawStored[idx])) {
        localStorage.setItem('santriva_custom_labels', JSON.stringify(stored));
      }

      let bayarTags: string[] = [];
      try {
        const { data: bSantri } = await bayarSupabase.from('santri').select('tag');
        if (bSantri) {
          bayarTags = bSantri.flatMap((s: any) => parseTagString(s.tag)).filter(isNotDeleted);
        }
      } catch (bErr) {
        console.warn("Could not fetch tags from bayarSupabase:", bErr);
      }
      const localTags = data.flatMap(s => parseTagString(s.asrama)).filter(isNotDeleted);
      const localClasses = data.map(s => s.kelas ? (s.kelas.toLowerCase().startsWith('kelas') ? s.kelas : `Kelas ${s.kelas}`) : '').filter(Boolean).filter(isNotDeleted);
      const combined = Array.from(new Set([...CUSTOM_CLASS_ORDER, ...stored, ...bayarTags, ...localTags, ...localClasses])).filter(isNotDeleted);
      setAllAvailableTags(sortSystemTags(combined.filter(Boolean)));
    } catch (err) {
      console.warn("loadAllSystemTags error:", err);
    }
  }, [data]);

  useEffect(() => {
    loadAllSystemTags();
  }, [loadAllSystemTags]);

  const handleOpenWaModal = useCallback((santriObj: Santri & { catatan?: string }) => {
    setSelectedSantriForWa(santriObj);
    setIsWaModalOpen(true);
  }, []);

  const handleSaveSantriPhone = async (santriId: string, phoneType: 'wali' | 'santri', newPhone: string) => {
    const formatted = formatPhoneNumber(newPhone);
    const updatePayload: any = phoneType === 'wali' 
      ? { no_hp_wali: formatted } 
      : { no_hp_santri: formatted };

    // 1. Simpan ke Supabase tabel santri
    const { error } = await supabase.from('santri').update(updatePayload).eq('id', santriId);
    if (error) throw error;

    // 2. Update state lokal
    setData(prev => prev.map(item => {
      if (item.id === santriId) {
        return { ...item, ...updatePayload };
      }
      return item;
    }));

    if (selectedSantriForWa && selectedSantriForWa.id === santriId) {
      setSelectedSantriForWa(prev => prev ? { ...prev, ...updatePayload } : null);
    }

    // 3. Sinkronkan ke santri-bayar jika santri ditemukan
    const currentItem = data.find(d => d.id === santriId);
    if (currentItem) {
      syncSingleSantriToBayar({ ...currentItem, ...updatePayload }).catch(console.error);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    let allData: (Santri & { catatan?: string })[] = [];
    let hasMore = true;
    let page = 0;
    const limit = 1000;

    try {
      while(hasMore) {
        const { data: santriData, error } = await supabase.from('santri').select('*').range(page * limit, (page + 1) * limit - 1);
        if (error) throw error;
        if (santriData) allData = [...allData, ...santriData];
        if (santriData.length < limit) hasMore = false;
        page++;
      }

      // Sinkronkan nama_arab yang sudah ada di Raport ke data santri Buku Induk (Task 7)
      const arabicMap = getAllSantriArabicNames();
      const toBackfillInDb: Array<{ id: string; nama_arab: string }> = [];
      allData = allData.map(s => {
        if (s.nama_arab && s.nama_arab.trim()) {
          if (!arabicMap[s.id]?.nama_arab) {
            saveSantriArabicName(s.id, s.nama_arab.trim(), true, 'manual');
          }
          return s;
        }
        const fromRaport = arabicMap[s.id]?.nama_arab;
        if (fromRaport && fromRaport.trim()) {
          toBackfillInDb.push({ id: s.id, nama_arab: fromRaport.trim() });
          return { ...s, nama_arab: fromRaport.trim() };
        }
        return s;
      });
      setData(allData);

      // Backfill oportunistik ke tabel santri Supabase (jika kolom nama_arab sudah tersedia)
      if (toBackfillInDb.length > 0) {
        Promise.allSettled(
          toBackfillInDb.slice(0, 50).map(item =>
            supabase.from('santri').update({ nama_arab: item.nama_arab }).eq('id', item.id)
          )
        ).catch(() => {});
      }

      // Mengambil jumlah antrean review
      const { count } = await supabase.from('pengajuan_santri').select('id', { count: 'exact', head: true }).eq('status_pengajuan', 'Menunggu');
      setPendingReviewCount(count || 0);

    } catch (err: any) {
      showMessage('error', 'Gagal memuat data: ' + err.message);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const getUniqueValuesFor = (field: string) => {
    return [...new Set(data.map(s => (s as any)[field]).filter(v => v !== null && v !== ''))].sort();
  };

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      // Filter Status (misalnya dari klik Card Total Siswa Aktif di Dashboard)
      if (statusFilter !== 'all') {
        const normalizedStatus = formatSantriStatus(item.status);
        if (statusFilter.toLowerCase() === 'aktif') {
          if (!isSantriStatusActive(item.status)) return false;
        } else if (normalizedStatus.toLowerCase() !== formatSantriStatus(statusFilter).toLowerCase()) {
          return false;
        }
      }

      if (!debouncedSearchQuery) return true;
      const lowerQuery = debouncedSearchQuery.toLowerCase();
      
      // Logika Filter Kolom Spesifik
      if (searchColumn === 'all') {
        return Object.values(item).some((val) => String(val || '').toLowerCase().includes(lowerQuery))
          || formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      } else if (searchColumn === 'status') {
        return formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      } else {
        return String((item as any)[searchColumn] || '').toLowerCase().includes(lowerQuery);
      }
    });
  }, [data, debouncedSearchQuery, searchColumn, statusFilter]);

  const sortedData = useMemo(() => {
    const sortableItems = [...filteredData];
    if (sortConfig !== null) {
      sortableItems.sort((a: any, b: any) => {
        let aVal = a[sortConfig.key] || ''; let bVal = b[sortConfig.key] || '';
        if (['tanggal_masuk', 'tanggal_lahir', 'tahun_masuk', 'tahun_keluar'].includes(sortConfig.key as string)) {
          aVal = parseDateForSort(aVal); bVal = parseDateForSort(bVal);
        } else {
          aVal = String(aVal).toLowerCase(); bVal = String(bVal).toLowerCase();
        }
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredData, sortConfig]);

  const totalPages = Math.ceil(sortedData.length / itemsPerPage);
  const paginatedData = sortedData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Hitung data ekspor langsung berdasarkan query live (lintas seluruh halaman, tanpa jeda debounce)
  const exportTargetRows = useMemo(() => {
    const liveTrimmed = searchQuery.trim();
    if (liveTrimmed === debouncedSearchQuery.trim()) {
      return sortedData;
    }
    const lowerQuery = liveTrimmed.toLowerCase();
    const filteredLive = data.filter((item) => {
      if (statusFilter !== 'all') {
        const normalizedStatus = formatSantriStatus(item.status);
        if (statusFilter.toLowerCase() === 'aktif') {
          if (!isSantriStatusActive(item.status)) return false;
        } else if (normalizedStatus.toLowerCase() !== formatSantriStatus(statusFilter).toLowerCase()) {
          return false;
        }
      }
      if (!lowerQuery) return true;
      if (searchColumn === 'all') {
        return Object.values(item).some((val) => String(val || '').toLowerCase().includes(lowerQuery))
          || formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      }
      if (searchColumn === 'status') {
        return formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      }
      return String((item as any)[searchColumn] || '').toLowerCase().includes(lowerQuery);
    });

    if (!sortConfig) return filteredLive;
    return [...filteredLive].sort((a: any, b: any) => {
      let aVal = a[sortConfig.key] || '';
      let bVal = b[sortConfig.key] || '';
      if (['tanggal_masuk', 'tanggal_lahir', 'tahun_masuk', 'tahun_keluar'].includes(sortConfig.key)) {
        aVal = parseDateForSort(aVal);
        bVal = parseDateForSort(bVal);
      } else {
        aVal = String(aVal).toLowerCase();
        bVal = String(bVal).toLowerCase();
      }
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortedData, searchQuery, debouncedSearchQuery, searchColumn, statusFilter, sortConfig]);

  const exportRecommendation = useMemo(() => {
    return buildBukuIndukExportRecommendation({
      statusFilter,
      searchColumn,
      searchQuery,
      totalRows: exportTargetRows.length,
      totalPages: Math.max(1, Math.ceil(exportTargetRows.length / itemsPerPage)),
    });
  }, [statusFilter, searchColumn, searchQuery, exportTargetRows.length, itemsPerPage]);

  const handleOpenExportModal = () => {
    if (exportTargetRows.length === 0) {
      showMessage('info', 'Tidak ada data santri yang cocok untuk diekspor.');
      return;
    }
    setExportFilename(exportRecommendation.baseName);
    setIncludeInternalNotes(canEdit);
    setIsExportModalOpen(true);
  };

  const handleExecuteExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExportingExcel || exportTargetRows.length === 0) return;
    setIsExportingExcel(true);
    try {
      const finalFileName = normalizeExportFilename(
        exportFilename,
        exportRecommendation.baseName,
        exportFormat
      );
      await exportBukuIndukToExcel({
        rows: exportTargetRows,
        fileName: finalFileName,
        format: exportFormat,
        scopeSummary: exportRecommendation.scopeSummary,
        includeInternalNotes: canEdit && includeInternalNotes,
      });
      setIsExportModalOpen(false);
      showMessage(
        'success',
        `Berhasil mengekspor ${exportTargetRows.length} santri ke "${finalFileName}".`,
        6000
      );
    } catch (err) {
      showMessage('error', formatFriendlyError(err, 'Gagal mengekspor data Buku Induk ke Excel.'));
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) setSelectedIds([...new Set([...selectedIds, ...paginatedData.map(s => s.id)])]);
    else setSelectedIds(selectedIds.filter(id => !paginatedData.map(s => s.id).includes(id)));
  };

  const handleSelectOne = useCallback((id: string) => {
    setSelectedIds((prev: string[]) => {
      if (prev.includes(id)) return prev.filter((i: string) => i !== id);
      return [...prev, id];
    });
  }, []);

  const selectedSantriList = useMemo(
    () => data.filter(s => selectedIds.includes(s.id)),
    [data, selectedIds]
  );

  const handleEditClick = useCallback((s: Santri & { catatan?: string }) => {
    setSelectedSantri({ ...s });
    setDetailSnapshot({ ...s });
    setIsDetailEditMode(false);
  }, []);

  const handleEnterEditMode = useCallback(() => {
    if (!selectedSantri || !canEdit) return;
    let asrama = selectedSantri.asrama || '';
    if (selectedSantri.kelas && selectedSantri.kelas.trim()) {
      const rawTags = parseTagString(asrama);
      const hasClassTag = rawTags.some(t => t.toLowerCase() === selectedSantri.kelas!.toLowerCase());
      if (!hasClassTag) {
        const nonNumbered = rawTags.filter(t => !/\d+/.test(t));
        asrama = [...nonNumbered, selectedSantri.kelas.trim()].join(', ');
      }
    }
    setDetailSnapshot({ ...selectedSantri });
    setSelectedSantri({ ...selectedSantri, asrama });
    setIsDetailEditMode(true);
  }, [selectedSantri, canEdit]);

  const handleCancelEditMode = useCallback(() => {
    if (detailSnapshot) {
      setSelectedSantri({ ...detailSnapshot });
    }
    setIsDetailEditMode(false);
  }, [detailSnapshot]);

  const handleCloseDetailModal = useCallback(() => {
    setSelectedSantri(null);
    setDetailSnapshot(null);
    setIsDetailEditMode(false);
  }, []);
  
  const handleCopyLink = useCallback((kode: string) => {
    const url = `${window.location.origin}/s/${kode}`;
    navigator.clipboard.writeText(url);
    showMessage('info', `Link Portal berhasil di-copy! (${url})`, 3000);
  }, [showMessage]);

  const handleBulkDelete = async () => {
    if (isBulkSubmitting) return;
    if (!window.confirm(`Yakin ingin menghapus ${selectedIds.length} santri secara permanen?`)) return;
    setIsBulkSubmitting(true);
    try {
      const { error } = await supabase.from('santri').delete().in('id', selectedIds);
      if (error) {
        showMessage('error', formatFriendlyError(error, 'Gagal menghapus data santri terpilih.'));
      } else {
        showMessage('success', `${selectedIds.length} data berhasil dihapus.`);
        setSelectedIds([]);
        fetchData();
      }
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  const handleBulkEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBulkSubmitting) return;
    if (!window.confirm(`Yakin mengubah kolom [${bulkEditField}] menjadi "${bulkEditValue}" untuk ${selectedIds.length} santri?`)) return;
    setIsBulkSubmitting(true);
    try {
      const payload = { [bulkEditField]: bulkEditValue, status_sinkronisasi: 'Dimodifikasi Manual' };
      const { error } = await supabase.from('santri').update(payload).in('id', selectedIds);
      if (!error) {
        showMessage('success', `${selectedIds.length} data diseragamkan.`);
        setIsBulkEditModalOpen(false);
        setBulkEditValue('');
        setSelectedIds([]);
        fetchData();
      } else {
        showMessage('error', formatFriendlyError(error, 'Gagal memperbarui data massal.'));
      }
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  const handleParsedData = (headers: string[], rawRows: any[]) => {
    if (!headers || headers.length === 0) {
      showMessage('error', 'Gagal membaca header kolom dari berkas.');
      return;
    }
    setCsvHeaders(headers);
    setCsvDataRaw(rawRows);
    const initialMap: Record<string, string> = {};
    DB_MAP_FIELDS.forEach(dbField => {
      const matched = headers.find(h => {
        const hLow = h.toLowerCase().trim();
        const labelLow = dbField.label.toLowerCase().trim();
        const keyLow = dbField.key.toLowerCase().trim();
        
        if (hLow === labelLow || hLow === keyLow) return true;
        if (hLow.includes(dbField.key.replace('_', ' '))) return true;
        if (labelLow.includes(hLow)) return true;
        
        if (dbField.key === 'nama_lengkap') {
          return hLow.includes('nama') && !hLow.includes('ayah') && !hLow.includes('ibu') && !hLow.includes('wali');
        }
        if (dbField.key === 'tanggal_masuk') return hLow.includes('masuk');
        if (dbField.key === 'catatan') return hLow.includes('catatan');
        if (dbField.key === 'alamat_jalan') return hLow.includes('alamat');
        return false;
      });
      if (matched) initialMap[dbField.key] = matched;
    });
    setColumnMapping(initialMap);
    setIsMappingModalOpen(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    const isExcel = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');

    if (isExcel) {
      const XLSX = await import('xlsx');
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const buffer = evt.target?.result as ArrayBuffer;
          const workbook = XLSX.read(buffer, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          if (!firstSheetName) {
            showMessage('error', 'File Excel kosong atau tidak memiliki lembar kerja (sheet).');
            return;
          }
          const worksheet = workbook.Sheets[firstSheetName];
          const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });
          if (!rawRows || rawRows.length === 0) {
            showMessage('error', 'Tidak ada baris data yang ditemukan dalam file Excel.');
            return;
          }
          const headers = Object.keys(rawRows[0] || {});
          handleParsedData(headers, rawRows);
        } catch (err: any) {
          console.error("Gagal membaca Excel:", err);
          showMessage('error', 'Gagal memproses file Excel: ' + (err.message || 'Format tidak didukung'));
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      // Parser CSV via PapaParse (dimuat on-demand saat impor CSV)
      const { default: Papa } = await import('papaparse');
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          if (!results.meta.fields) {
            showMessage('error', 'Gagal membaca header file CSV.');
            return;
          }
          handleParsedData(results.meta.fields, results.data);
        },
        error: (err) => {
          showMessage('error', 'Gagal membaca CSV: ' + err.message);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      });
    }
  };

  const processMappingAndShowConflicts = () => {
    if (!columnMapping['nama_lengkap']) { alert("Kolom 'Nama Lengkap' wajib dipasangkan!"); return; }
    const newReady: (Partial<Santri> & { catatan?: string })[] = [];
    const newConflicts: ImportConflict[] = [];

    csvDataRaw.forEach((row: any, index) => {
      const mappedSantri: Partial<Santri> & { catatan?: string } = { ...initialFormState, status_sinkronisasi: 'Belum Sinkron' };
      let hasData = false;
      Object.keys(columnMapping).forEach(dbKey => {
        const csvHeader = columnMapping[dbKey];
        if (csvHeader && row[csvHeader] !== undefined && row[csvHeader] !== null) {
          let val = row[csvHeader] instanceof Date 
            ? row[csvHeader].toISOString().split('T')[0] 
            : String(row[csvHeader]).trim();
          if (val) {
             if (dbKey === 'jenis_kelamin') val = val.toUpperCase().startsWith('P') ? 'Perempuan' : 'Laki-laki';
             (mappedSantri as any)[dbKey] = val; hasData = true;
          }
        }
      });
      if (!hasData || !mappedSantri.nama_lengkap) return; 
      if (!mappedSantri.tanggal_masuk) mappedSantri.tanggal_masuk = getCurrentDateTimeLocal();

      const existing = data.find(d => d.nama_lengkap?.toLowerCase().trim() === mappedSantri.nama_lengkap?.toLowerCase().trim());
      if (existing) newConflicts.push({ id: index, importedData: mappedSantri, existingData: existing, action: 'skip' });
      else newReady.push(mappedSantri);
    });

    setImportReady(newReady); setImportConflicts(newConflicts);
    setIsMappingModalOpen(false); setIsImportWizardOpen(true);
  };

  const sanitizePayload = (obj: any) => {
    const result = { ...obj };
    Object.keys(result).forEach(key => {
      if (typeof result[key] === 'string') {
        result[key] = result[key].trim();
        if (result[key] === '' || result[key] === '-' || result[key].toLowerCase() === 'n/a') result[key] = null;
      }
      if (key === 'nama_lengkap' && result[key]) {
        result[key] = formatSantriName(result[key]);
      }
      if (['nis', 'nisn', 'nik'].includes(key) && result[key]) {
        const val = result[key].toUpperCase();
        if (val === '-' || val === '0' || val === '_' || val === 'NULL' || val === 'N/A' || val === 'TIDAK ADA') result[key] = null;
      }
      if (['tanggal_lahir', 'tanggal_masuk'].includes(key) && result[key]) {
        let dateStr = result[key];
        if (dateStr.includes('/')) {
          const parts = dateStr.split(/[ /]/); 
          if (parts.length >= 3 && parts[0].length <= 2 && parts[2].length === 4) dateStr = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
        const parsedDate = new Date(dateStr);
        if (isNaN(parsedDate.getTime())) { result[key] = null; } 
        else {
          if (key === 'tanggal_lahir') result[key] = parsedDate.toISOString().split('T')[0];
          else if (key === 'tanggal_masuk') result[key] = parsedDate.toISOString();
        }
      }
      if (result[key] === undefined) delete result[key];
    });

    if (result.kelas && typeof result.kelas === 'string' && result.kelas.trim()) {
      const kStr = result.kelas.trim();
      const rawTags = (result.asrama || '').split(',').map((p: string) => p.trim()).filter(Boolean);
      const nonNumbered = rawTags.filter((t: string) => !/\d+/.test(t));
      result.asrama = [...nonNumbered, kStr].join(', ');
    }

    return result;
  };

  const executeImport = async () => {
    setIsImporting(true); let successCount = 0; const fails: {payload: any, error: string}[] = [];
    for (const santri of importReady) {
      const payload: any = sanitizePayload({ ...santri, kode_unik: generateKodeUnik() });
      const { error } = await supabase.from('santri').insert([payload]);
      if (!error) successCount++; else fails.push({ payload, error: error.message });
    }
    for (const conflict of importConflicts) {
      if (conflict.action === 'replace') {
        const payload: any = sanitizePayload({ ...conflict.importedData });
        const { error } = await supabase.from('santri').update(payload).eq('id', conflict.existingData.id);
        if (!error) successCount++; else fails.push({ payload, error: error.message });
      } else if (conflict.action === 'keep_both') {
        const payload: any = sanitizePayload({ ...conflict.importedData, kode_unik: generateKodeUnik() });
        const { error } = await supabase.from('santri').insert([payload]);
        if (!error) successCount++; else fails.push({ payload, error: error.message });
      }
    }
    setIsImporting(false); setIsImportWizardOpen(false);
    if (fails.length > 0) setFailedImports(fails);
    else showMessage('success', `Berhasil memproses ${successCount} data santri tanpa masalah.`, 8000);
    fetchData(); 
  };

  const handleCopyFailedReport = () => {
    const report = failedImports.map((item, idx) => 
      `${idx + 1}. Nama: ${item.payload?.nama_lengkap || '-'} | NIS: ${item.payload?.nis || '-'} | NIK: ${item.payload?.nik || '-'}\n   Alasan Error: ${item.error}`
    ).join('\n\n');
    navigator.clipboard.writeText(report);
    showMessage('success', 'Rincian error berhasil disalin ke clipboard! Silakan periksa dan perbaiki file spreadsheet Anda.', 6000);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (selectedSantri) {
      setSelectedSantri(prev => prev ? ({ ...prev, [name]: value, status_sinkronisasi: 'Dimodifikasi Manual' }) : null);
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleRegionChange = (updates: Partial<Santri>) => {
    if (selectedSantri) setSelectedSantri(prev => ({ ...prev!, ...updates, status_sinkronisasi: 'Dimodifikasi Manual' }));
    else setFormData(prev => ({ ...prev, ...updates }));
  };

  const handleSubmitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = sanitizePayload({
      ...formData,
      status: formatSantriStatus(formData.status),
      kode_unik: generateKodeUnik(),
      status_sinkronisasi: 'Belum Sinkron'
    });
    let { data: inserted, error } = await supabase.from('santri').insert([payload]).select();
    if (error && String(error.message || '').toLowerCase().includes('nama_arab')) {
      const { nama_arab: _ignore, ...fallbackPayload } = payload as any;
      void _ignore;
      const retry = await supabase.from('santri').insert([fallbackPayload]).select();
      inserted = retry.data;
      error = retry.error;
    }
    if (!error) {
      if (inserted && inserted[0] && formData.nama_arab?.trim()) {
        saveSantriArabicName(inserted[0].id, formData.nama_arab.trim(), true, 'manual');
      }
      const dual = parseDualCatatanPayload(formData.catatan);
      if (inserted && inserted[0]) {
        const rowsToInsert: any[] = [];
        if (dual.internal.replace(/<[^>]*>/g, '').trim()) {
          rowsToInsert.push({ santri_id: inserted[0].id, isi: dual.internal, tampil_ke_wali: false });
        }
        if (dual.public.replace(/<[^>]*>/g, '').trim()) {
          rowsToInsert.push({ santri_id: inserted[0].id, isi: dual.public, tampil_ke_wali: true });
        }
        if (rowsToInsert.length > 0) {
          try {
            await supabase.from('santri_catatan').insert(rowsToInsert);
          } catch (catErr) {
            console.warn("Sinkronisasi catatan baru ke santri_catatan:", catErr);
          }
        }
      }
      showMessage('success', `Data berhasil disimpan!`); 
      setFormData({ ...initialFormState, tanggal_masuk: getCurrentDateTimeLocal() }); 
      setIsAddModalOpen(false); 
      fetchData(); 
      if (inserted && inserted[0]) syncSingleSantriToBayar(inserted[0]).catch(console.error);
    } 
    else showMessage('error', 'Gagal menyimpan: ' + error.message);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!selectedSantri) return;
    const normalizedPayload = sanitizePayload({
      ...selectedSantri,
      status: formatSantriStatus(selectedSantri.status)
    });
    let { error } = await supabase.from('santri').update(normalizedPayload).eq('id', selectedSantri.id);
    if (error && String(error.message || '').toLowerCase().includes('nama_arab')) {
      const { nama_arab: _ignore, ...fallbackPayload } = normalizedPayload as any;
      void _ignore;
      const retry = await supabase.from('santri').update(fallbackPayload).eq('id', selectedSantri.id);
      error = retry.error;
    }
    if (!error) {
      if (selectedSantri.nama_arab && selectedSantri.nama_arab.trim()) {
        saveSantriArabicName(selectedSantri.id, selectedSantri.nama_arab.trim(), true, 'manual');
      }
      const dual = parseDualCatatanPayload(selectedSantri.catatan);
      try {
        const syncVisibilityNote = async (htmlContent: string, tampilKeWali: boolean) => {
          const hasText = htmlContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim().length > 0;
          const { data: existingCat } = await supabase
            .from('santri_catatan')
            .select('id')
            .eq('santri_id', selectedSantri.id)
            .eq('tampil_ke_wali', tampilKeWali)
            .limit(1);
          if (hasText) {
            if (existingCat && existingCat.length > 0) {
              await supabase.from('santri_catatan').update({ isi: htmlContent }).eq('id', existingCat[0].id);
            } else {
              await supabase.from('santri_catatan').insert([{
                santri_id: selectedSantri.id,
                isi: htmlContent,
                tampil_ke_wali: tampilKeWali
              }]);
            }
          } else if (existingCat && existingCat.length > 0) {
            await supabase.from('santri_catatan').delete().eq('id', existingCat[0].id);
          }
        };
        await syncVisibilityNote(dual.internal, false);
        await syncVisibilityNote(dual.public, true);
      } catch (catErr) {
        console.warn("Sinkronisasi catatan edit ke santri_catatan:", catErr);
      }
      showMessage('success', `Data berhasil diperbarui!`); 
      syncSingleSantriToBayar({ ...selectedSantri, status: formatSantriStatus(selectedSantri.status) }).catch(console.error);
      setSelectedSantri(null);
      setDetailSnapshot(null);
      setIsDetailEditMode(false);
      fetchData(); 
    } 
    else showMessage('error', 'Gagal memperbarui: ' + error.message);
  };

  return (
    <div className="w-full ui-card rounded-2xl sm:rounded-3xl p-3 sm:p-4 min-h-[calc(100vh-5rem)]">
      
      {/* HEADER & TOMBOL AKSI KOMPAK (BEBAS OFFSIDE DI SEMUA UKURAN LAYAR) */}
      <div className="flex flex-wrap items-center justify-between mb-3.5 gap-2.5 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight font-display whitespace-nowrap">Buku Induk Santri</h2>
              <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                {filteredData.length} Santri
              </span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setStatusFilter(next);
                  setCurrentPage(1);
                  const nextParams = new URLSearchParams(searchParams);
                  if (next === 'all') nextParams.delete('status');
                  else nextParams.set('status', next);
                  setSearchParams(nextParams, { replace: true });
                }}
                aria-label="Filter Status Santri"
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border outline-none cursor-pointer transition ${
                  statusFilter !== 'all'
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                <option value="all">Semua Status</option>
                <option value="Aktif">Aktif</option>
                <option value="Alumni/Lulus">Alumni / Lulus</option>
                <option value="Keluar/Pindah">Keluar/Pindah</option>
              </select>
            </div>
          </div>
        </div>

        {/* SEARCH BAR MODERN DENGAN FILTER KOLOM (Fleksibel & Tidak Mendorong Tombol Keluar) */}
        <div className="flex flex-1 min-w-[210px] max-w-md shadow-xs rounded-xl">
          <select
            value={searchColumn}
            onChange={(e) => {setSearchColumn(e.target.value); setCurrentPage(1);}}
            aria-label="Kolom Pencarian"
            className="border border-slate-200 rounded-l-xl bg-slate-50 text-xs font-semibold px-2.5 py-2 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none cursor-pointer border-r-0 text-slate-700 shrink-0"
          >
            <option value="all">Semua Kolom</option>
            <option value="nama_lengkap">Nama</option>
            <option value="nis">NIS</option>
            <option value="kelas">Kelas</option>
            <option value="asrama">Label</option>
            <option value="desa_kelurahan">Desa</option>
            <option value="alamat_jalan">Alamat</option>
            <option value="status">Status</option>
          </select>
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input 
              type="text" 
              placeholder="Cari nama, NIS, kelas, desa..." 
              aria-label="Cari santri"
              value={searchQuery} 
              onChange={(e) => {setSearchQuery(e.target.value); setCurrentPage(1);}} 
              className="pl-8 pr-3 py-2 w-full min-w-0 border border-slate-200 rounded-r-xl text-xs font-medium focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none bg-white transition-colors" 
            />
          </div>
        </div>

        {/* TOMBOL AKSI: Pure Icon-Only, Ukuran Seragam & Rapi di Dalam Kartu */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          <IconButton
            onClick={handleOpenExportModal}
            disabled={loading || exportTargetRows.length === 0}
            label={
              exportRecommendation.isFiltered
                ? `Ekspor Excel Hasil Filter (${exportTargetRows.length} Santri - Semua Halaman)`
                : `Ekspor Excel Semua Buku Induk (${exportTargetRows.length} Santri - Semua Halaman)`
            }
            icon={<FileSpreadsheet className="w-4 h-4" />}
            variant="emerald"
            size="sm"
            badge={exportRecommendation.isFiltered && exportTargetRows.length > 0 ? exportTargetRows.length : null}
            badgeColor="bg-amber-600"
          />

          <IconButtonLink 
            to="/review" 
            label="Review Pengajuan Wali"
            icon={<Bell className="w-4 h-4" />}
            variant="amber"
            size="sm"
            tooltip={true}
            badge={pendingReviewCount > 0 ? pendingReviewCount : null}
          />

          {canEdit && (
            <>
              <IconButton 
                onClick={() => setIsDuplicateModalOpen(true)} 
                label="Review Duplikat"
                icon={<CopyCheck className="w-4 h-4" />}
                variant="amber"
                size="sm"
                tooltip={true}
              />

              <IconButton 
                onClick={() => setIsLabelModalOpen(true)} 
                label="Kelola Label & Kelas"
                title="Manajemen Label & Kelas Santri"
                icon={<Tags className="w-4 h-4" />}
                variant="dark"
                size="sm"
                tooltip={true}
              />

              <input type="file" accept=".csv, .xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
              <IconButton 
                onClick={() => {setMessage(null); fileInputRef.current?.click();}} 
                label="Import Excel"
                icon={<Upload className="w-4 h-4" />}
                variant="sky"
                size="sm"
                tooltip={true}
              />

              <IconButton 
                onClick={() => {setMessage(null); setIsAddModalOpen(true);}} 
                label="Tambah Santri"
                icon={<Plus className="w-4 h-4" />}
                variant="emerald"
                size="sm"
                tooltip={true}
              />
            </>
          )}
        </div>
      </div>


      {/* FLOATING ACTION BAR */}
      {canEdit && selectedIds.length > 0 && (
        <div className="bg-emerald-50/90 border border-emerald-200 p-3.5 rounded-2xl flex flex-wrap justify-between items-center gap-3 mb-4 shadow-soft animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <CheckSquare className="w-5 h-5"/> {selectedIds.length} Data Terpilih
          </div>
          <div className="flex gap-2">
            {selectedIds.length >= 2 && (
              <IconButton
                onClick={() => setIsMergeModalOpen(true)}
                label={`Gabungkan ${selectedIds.length} Data Terpilih`}
                icon={<GitMerge className="w-3.5 h-3.5" />}
                variant="emerald"
                size="sm"
              />
            )}
            <IconButton 
              onClick={() => {setBulkEditValue(''); setIsBulkEditModalOpen(true);}} 
              label="Ubah Massal"
              icon={<Edit className="w-3.5 h-3.5"/>}
              variant="amber"
              size="sm"
            />
            <IconButton 
              onClick={handleBulkDelete} 
              label="Hapus Massal"
              icon={<Trash2 className="w-3.5 h-3.5"/>}
              variant="rose"
              size="sm"
            />
            <IconButton
              onClick={() => setSelectedIds([])}
              label="Batalkan Pilihan"
              icon={<X className="w-3.5 h-3.5" />}
              variant="ghost"
              size="sm"
            />
          </div>
        </div>
      )}

      {message && !isAddModalOpen && !selectedSantri && !isBulkEditModalOpen && (
        <div className={`mb-4 p-3 rounded flex items-center gap-2 text-sm ${message.type === 'success' ? 'bg-emerald-100 text-emerald-800' : message.type === 'info' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4"/> : message.type === 'info' ? <CheckSquare className="w-4 h-4"/> : <AlertCircle className="w-4 h-4"/>} {message.text}
        </div>
      )}

      {/* PETUNJUK GESER TABEL PADA LAYAR HP */}
      <div className="md:hidden flex items-center justify-between text-[11px] font-semibold text-emerald-800 bg-emerald-50/90 px-3 py-2 rounded-xl border border-emerald-200/70 mb-3 shadow-xs">
        <span className="flex items-center gap-1.5">
          <span>👉</span> Geser tabel ke samping untuk melihat seluruh data
        </span>
        <span className="bg-emerald-200/70 px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0">27 Kolom</span>
      </div>

      {/* TABEL UTAMA (27 KOLOM KEMBALI) */}
      <div className="ui-table-wrap max-h-[72vh]">
        <table className="ui-table text-xs whitespace-nowrap">
          <thead>
            <tr>
              <th className="!px-2.5 !py-2.5 text-center w-10">
                <input type="checkbox" aria-label="Pilih semua santri pada halaman ini" className="w-4 h-4 cursor-pointer" checked={paginatedData.length > 0 && paginatedData.every(s => selectedIds.includes(s.id))} onChange={handleSelectAll} />
              </th>
              {[
                'Nama Lengkap', 'NIS', 'Kelas', 'Label', 'Status', 'L/P', 'Tahun Masuk', 'Tahun Keluar', 
                'Tempat Lahir', 'Tgl Lahir', 'HP Santri', 'Provinsi', 'Kabupaten/Kota', 'Kecamatan', 'Desa', 'Alamat', 'Kode Pos', 
                'Nama Ayah', 'Pek. Ayah', 'Nama Ibu', 'Pek. Ibu', 'Nama Wali', 'HP Wali', 'Catatan Khusus', 'Waktu Pencatatan', 'Status Sinkron'
              ].map((col, idx) => {
                const keys: Record<string, string> = {
                  'Nama Lengkap': 'nama_lengkap', 'NIS': 'nis', 'Kelas': 'kelas', 'Label': 'asrama', 'Status': 'status', 'L/P': 'jenis_kelamin', 'Tahun Masuk': 'tahun_masuk', 'Tahun Keluar': 'tahun_keluar', 'Tempat Lahir': 'tempat_lahir', 'Tgl Lahir': 'tanggal_lahir', 'HP Santri': 'no_hp_santri', 'Provinsi': 'provinsi', 'Kabupaten/Kota': 'kabupaten_kota', 'Kecamatan': 'kecamatan', 'Desa': 'desa_kelurahan', 'Alamat': 'alamat_jalan', 'Kode Pos': 'kode_pos', 'Nama Ayah': 'nama_ayah', 'Pek. Ayah': 'pekerjaan_ayah', 'Nama Ibu': 'nama_ibu', 'Pek. Ibu': 'pekerjaan_ibu', 'Nama Wali': 'nama_wali', 'HP Wali': 'no_hp_wali', 'Catatan Khusus': 'catatan', 'Waktu Pencatatan': 'tanggal_masuk', 'Status Sinkron': 'status_sinkronisasi'
                };
                const sortKey = keys[col];
                return (
                  <th key={idx} className="!px-2.5 !py-2.5 cursor-pointer hover:bg-slate-100 transition-colors" onClick={() => sortKey && handleSort(sortKey)}>
                    <div className="flex items-center gap-1">{col} {sortConfig?.key === sortKey && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-emerald-700"/> : <ChevronDown className="w-3.5 h-3.5 text-emerald-700"/>)}</div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? <tr><td colSpan={27} className="p-10 text-center text-slate-500"><div className="flex justify-center items-center gap-2"><RefreshCw className="animate-spin w-5 h-5 text-emerald-700"/> Memuat data santri...</div></td></tr> : null}
            {!loading && paginatedData.length === 0 ? (
              <tr>
                <td colSpan={27} className="p-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="w-9 h-9 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">Tidak ada data santri ditemukan</p>
                    <p className="text-xs text-slate-500">Coba ubah kata kunci pencarian atau filter status di atas.</p>
                  </div>
                </td>
              </tr>
            ) : null}
            {!loading && paginatedData.map((s) => (
              <SantriTableRow 
                key={s.id} 
                s={s} 
                isSelected={selectedIds.includes(s.id)} 
                onSelect={handleSelectOne} 
                onEdit={handleEditClick} 
                onCopyLink={handleCopyLink} 
                onOpenWa={handleOpenWaModal}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-center mt-4 gap-3 text-xs sm:text-sm text-gray-600">
        <div>Halaman <span className="font-bold text-emerald-950">{currentPage}</span> dari <span className="font-bold text-emerald-950">{totalPages || 1}</span></div>
        <div className="flex gap-2 w-full sm:w-auto justify-end">
          <IconButton 
            disabled={currentPage === 1} 
            onClick={() => setCurrentPage(p => p - 1)} 
            label="Sebelumnya"
            icon={<ChevronLeft className="w-4 h-4" />}
            variant="gray"
            size="sm"
          />
          <IconButton 
            disabled={currentPage === totalPages || totalPages === 0} 
            onClick={() => setCurrentPage(p => p + 1)} 
            label="Selanjutnya"
            icon={<ChevronRight className="w-4 h-4" />}
            variant="gray"
            size="sm"
          />
        </div>
      </div>

      {/* MODALS UBAH MASSAL & IMPORT EXCEL (Lazy-Loaded) */}
      <Suspense fallback={null}>
        {isBulkEditModalOpen && (
          <SantriBulkEditModal
            isOpen={isBulkEditModalOpen}
            onClose={() => setIsBulkEditModalOpen(false)}
            selectedCount={selectedIds.length}
            bulkEditField={bulkEditField}
            setBulkEditField={setBulkEditField}
            bulkEditValue={bulkEditValue}
            setBulkEditValue={setBulkEditValue}
            isBulkSubmitting={isBulkSubmitting}
            getUniqueValuesFor={getUniqueValuesFor}
            onSubmit={handleBulkEditSubmit}
          />
        )}

        {isMappingModalOpen && (
          <SantriMappingModal
            isOpen={isMappingModalOpen}
            onClose={() => setIsMappingModalOpen(false)}
            csvHeaders={csvHeaders}
            columnMapping={columnMapping}
            setColumnMapping={setColumnMapping}
            onContinue={processMappingAndShowConflicts}
          />
        )}

        {isImportWizardOpen && (
          <SantriImportWizardModal
            isOpen={isImportWizardOpen}
            onClose={() => setIsImportWizardOpen(false)}
            importReady={importReady}
            importConflicts={importConflicts}
            setImportConflicts={setImportConflicts}
            isImporting={isImporting}
            onExecuteImport={executeImport}
          />
        )}

        {failedImports.length > 0 && (
          <SantriFailedImportsModal
            failedImports={failedImports}
            onClose={() => setFailedImports([])}
            onCopyReport={handleCopyFailedReport}
          />
        )}
      </Suspense>

      {/* ======================================================== */}
      {/* MODAL TAMBAH SANTRI BARU                                 */}
      {/* ======================================================== */}
      {isAddModalOpen && (
        <div className="ui-overlay">
          <div className="ui-modal max-w-5xl border-emerald-100 ring-4 ring-emerald-500/10">
            {/* Header Sticky */}
            <div className="sticky top-0 z-20 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex justify-between items-center gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xs shrink-0">
                  <UserPlus className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black font-display tracking-tight text-white truncate">
                    Tambah Data Santri Baru
                  </h3>
                  <p className="text-xs text-emerald-200/90 font-medium truncate">
                    Masukkan data lengkap santri baru ke dalam Buku Induk.
                  </p>
                </div>
              </div>

              <IconButton 
                type="button" 
                onClick={() => setIsAddModalOpen(false)} 
                icon={<X className="w-4 h-4 text-white"/>}
                label="Tutup Modal"
                variant="ghost"
                className="text-white hover:bg-white/20"
                size="sm"
              />
            </div>

            {/* Body */}
            <div className="ui-modal-body bg-canvas scrollbar-thin">
              <form id="addForm" onSubmit={handleSubmitAdd}>
                <Suspense fallback={<div className="py-10 text-center text-xs text-slate-500">Memuat formulir santri...</div>}>
                  <SantriFormFields
                    dataTarget={formData}
                    onChange={handleInputChange}
                    onRegionChange={handleRegionChange}
                    availableTags={allAvailableTags}
                    onTagsUpdated={newTag => {
                      setAllAvailableTags(prev => sortSystemTags(Array.from(new Set([...prev, newTag]))));
                    }}
                  />
                </Suspense>
              </form>
            </div>

            {/* Footer Sticky */}
            <div className="ui-modal-footer justify-between">
              <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                Tanda bintang (*) menandakan kolom wajib diisi.
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <IconButton 
                  type="button" 
                  onClick={() => setIsAddModalOpen(false)} 
                  label="Batal"
                  icon={<X className="w-4 h-4" />}
                  variant="gray"
                />
                <IconButton 
                  type="submit" 
                  form="addForm" 
                  label="Simpan Santri"
                  icon={<Save className="w-4 h-4"/>}
                  variant="emerald"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL DETAIL & EDIT DATA SANTRI                          */}
      {/* ======================================================== */}
      {selectedSantri && (
        <div className="ui-overlay">
          <div className="ui-modal max-w-5xl border-emerald-100 ring-4 ring-emerald-500/10">
            {/* Header Sticky */}
            <div className="sticky top-0 z-20 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex justify-between items-center gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xs shrink-0">
                  <User className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-black font-display tracking-tight text-white">
                      {isDetailEditMode ? 'Edit Data Santri' : 'Detail Data Santri'}
                    </h3>
                    {selectedSantri.status && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        selectedSantri.status === 'Aktif' 
                          ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30' 
                          : 'bg-rose-400/20 text-rose-200 border border-rose-400/30'
                      }`}>
                        {selectedSantri.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-200/90 font-medium truncate max-w-[240px] sm:max-w-md">
                    {formatSantriName(selectedSantri.nama_lengkap)}
                    {selectedSantri.nis ? ` • NIS: ${selectedSantri.nis}` : ''}
                    {selectedSantri.kelas ? ` • ${selectedSantri.kelas}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isDetailEditMode && (
                  <IconButton
                    type="button"
                    onClick={() => setArchiveRaportSantri(selectedSantri)}
                    icon={<History className="w-4 h-4 text-sky-300" />}
                    label="Arsip Riwayat Raport Santri (Lintas Semester)"
                    variant="ghost"
                    className="text-white hover:bg-white/20"
                    size="sm"
                  />
                )}
                {!isDetailEditMode && canEdit && (
                  <IconButton
                    type="button"
                    onClick={handleEnterEditMode}
                    icon={<Edit className="w-4 h-4 text-amber-300" />}
                    label="Edit Data Santri"
                    variant="ghost"
                    className="text-white hover:bg-white/20"
                    size="sm"
                  />
                )}
                <IconButton 
                  type="button" 
                  onClick={handleCloseDetailModal} 
                  icon={<X className="w-4 h-4 text-white"/>}
                  label="Tutup Modal"
                  variant="ghost"
                  className="text-white hover:bg-white/20"
                  size="sm"
                />
              </div>
            </div>

            {/* Body */}
            <div className="ui-modal-body bg-canvas scrollbar-thin">
              {isDetailEditMode ? (
                <form id="editForm" onSubmit={handleSubmitEdit}>
                  <Suspense fallback={<div className="py-10 text-center text-xs text-slate-500">Memuat formulir edit santri...</div>}>
                    <SantriFormFields
                      dataTarget={selectedSantri}
                      onChange={handleInputChange}
                      onRegionChange={handleRegionChange}
                      availableTags={allAvailableTags}
                      onTagsUpdated={newTag => {
                        setAllAvailableTags(prev => sortSystemTags(Array.from(new Set([...prev, newTag]))));
                      }}
                    />
                  </Suspense>
                </form>
              ) : (
                <Suspense fallback={<div className="py-10 text-center text-xs text-slate-500">Memuat detail santri...</div>}>
                  <SantriDetailView santri={selectedSantri} />
                </Suspense>
              )}
            </div>

            {/* Footer Sticky */}
            <div className="ui-modal-footer justify-between">
              <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                {isDetailEditMode
                  ? 'Pastikan data telah diperiksa dengan benar sebelum menyimpan perubahan.'
                  : 'Menampilkan kolom yang terisi dalam mode baca-saja.'}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                {isDetailEditMode ? (
                  <>
                    <IconButton 
                      type="button" 
                      onClick={handleCancelEditMode} 
                      label="Batal Edit"
                      icon={<X className="w-4 h-4" />}
                      variant="gray"
                    />
                    <IconButton 
                      type="submit" 
                      form="editForm" 
                      label="Simpan Perubahan"
                      icon={<Save className="w-4 h-4"/>}
                      variant="emerald"
                    />
                  </>
                ) : (
                  <>
                    {canEdit && (
                      <IconButton
                        type="button"
                        onClick={handleEnterEditMode}
                        label="Edit Data Santri"
                        icon={<Edit className="w-4 h-4" />}
                        variant="amber"
                      />
                    )}
                    <IconButton 
                      type="button" 
                      onClick={handleCloseDetailModal} 
                      label="Tutup"
                      icon={<X className="w-4 h-4" />}
                      variant="gray"
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GABUNG DATA SANTRI, DUPLIKAT, WA & ARSIP RAPORT (Lazy-Loaded) */}
      <Suspense fallback={null}>
        {isMergeModalOpen && (
          <SantriMergeModal
            isOpen={isMergeModalOpen}
            onClose={() => setIsMergeModalOpen(false)}
            selectedSantri={selectedSantriList}
            onMerged={(mergedMessage) => {
              setIsMergeModalOpen(false);
              setSelectedIds([]);
              showMessage('success', mergedMessage, 7000);
              fetchData();
            }}
          />
        )}

        {isDuplicateModalOpen && (
          <DuplicateReviewModal
            isOpen={isDuplicateModalOpen}
            onClose={() => setIsDuplicateModalOpen(false)}
            onDataChanged={fetchData}
          />
        )}

        {isWaModalOpen && (
          <SantriWhatsAppModal
            isOpen={isWaModalOpen}
            onClose={() => setIsWaModalOpen(false)}
            santri={selectedSantriForWa}
            onSavePhone={handleSaveSantriPhone}
          />
        )}

        {archiveRaportSantri && (
          <SantriRaportArchiveModal
            isOpen={!!archiveRaportSantri}
            santriId={archiveRaportSantri.id}
            santriName={archiveRaportSantri.nama_lengkap}
            santriNis={archiveRaportSantri.nis}
            santriKelas={archiveRaportSantri.kelas}
            onClose={() => setArchiveRaportSantri(null)}
          />
        )}
      </Suspense>

      {/* MODAL EKSPOR EXCEL BUKU INDUK SANTRI (Lazy-Loaded) */}
      {isExportModalOpen && (
        <Suspense fallback={null}>
          <SantriExportModal
            isOpen={isExportModalOpen}
            onClose={() => setIsExportModalOpen(false)}
            isExportingExcel={isExportingExcel}
            exportRecommendation={exportRecommendation}
            exportTargetCount={exportTargetRows.length}
            exportFilename={exportFilename}
            setExportFilename={setExportFilename}
            exportFormat={exportFormat}
            setExportFormat={setExportFormat}
            canEdit={canEdit}
            includeInternalNotes={includeInternalNotes}
            setIncludeInternalNotes={setIncludeInternalNotes}
            onSubmit={handleExecuteExport}
          />
        </Suspense>
      )}

      {/* MODAL MANAJEMEN LABEL & KELAS */}
      {isLabelModalOpen && (
        <Suspense fallback={null}>
          <LabelManagementModal
            isOpen={isLabelModalOpen}
            onClose={() => setIsLabelModalOpen(false)}
            onLabelsUpdated={() => {
              fetchData();
              loadAllSystemTags();
            }}
          />
        </Suspense>
      )}
    </div>
  );
}