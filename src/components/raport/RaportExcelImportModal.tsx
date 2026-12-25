import { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  FileSpreadsheet,
  Upload,
  Check,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  Layers,
  Filter,
  Info,
  Sparkles,
  Edit3,
  ScanLine
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { ALL_SANTRIVA_CLASSES } from '../../utils/classMapping';
import { formatSantriName } from '../../utils/nameFormat';
import { formatRataRata } from '../../data/initialRaportData';
import {
  fetchAllSantriForRaportPicker,
  getAvailableTahunAjaranOptions
} from '../../services/raportService';
import {
  parseRaportExcelWorkbook,
  executeBulkRaportExcelImport,
  type ParsedExcelWorkbookResult,
  type ParsedExcelSheetResult,
  type BulkRaportImportSummary
} from '../../services/raportExcelImportService';
import type { Santri } from '../../types';
import type { SemesterType } from '../../types/raport';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  defaultTahunAjaran?: string;
  defaultSemester?: SemesterType;
  defaultWaliKelas?: string;
  onSwitchToInputMode?: (mode: 'manual' | 'ocr') => void;
  onImportCompleted: (
    summary: BulkRaportImportSummary,
    period: { tahunAjaran: string; semester: SemesterType }
  ) => void;
}

export function RaportExcelImportModal({
  isOpen,
  onClose,
  defaultTahunAjaran = '2026/2027',
  defaultSemester = 'Ganjil',
  defaultWaliKelas,
  onSwitchToInputMode,
  onImportCompleted
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [allSantri, setAllSantri] = useState<Santri[]>([]);
  const [loadingSantri, setLoadingSantri] = useState(false);
  const [tahunOptions, setTahunOptions] = useState<string[]>([
    '2027/2028',
    '2026/2027',
    '2025/2026',
    '2024/2025',
    '2023/2024',
    '2022/2023'
  ]);

  // Workbook state
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [workbook, setWorkbook] = useState<ParsedExcelWorkbookResult | null>(null);
  const [sheets, setSheets] = useState<ParsedExcelSheetResult[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedSubjectsBySheet, setSelectedSubjectsBySheet] = useState<Record<string, string[]>>({});
  const [showSubjectsPanel, setShowSubjectsPanel] = useState(false);

  // Import configuration
  const [tahunAjaran, setTahunAjaran] = useState(defaultTahunAjaran);
  const [semester, setSemester] = useState<SemesterType>(defaultSemester);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [skipAllZeroSubjects, setSkipAllZeroSubjects] = useState(true);
  const [skipZeroScoresOnPartial, setSkipZeroScoresOnPartial] = useState(true);
  const [useExcelRankingAsManual, setUseExcelRankingAsManual] = useState(true);
  const [importAttendance, setImportAttendance] = useState(true);
  const [raportStatus, setRaportStatus] = useState<'Draft' | 'Final'>('Draft');

  // Review filter
  const [rowSearch, setRowSearch] = useState('');
  const [matchFilter, setMatchFilter] = useState<'all' | 'matched' | 'unmatched'>('all');

  // Import execution
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; label: string } | null>(null);
  const [importResult, setImportResult] = useState<BulkRaportImportSummary | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTahunAjaran(defaultTahunAjaran);
    setSemester(defaultSemester);
    setParseError(null);
    setImportResult(null);

    setLoadingSantri(true);
    Promise.all([fetchAllSantriForRaportPicker(), getAvailableTahunAjaranOptions()])
      .then(([santriList, years]) => {
        setAllSantri(santriList);
        if (years.length > 0) setTahunOptions(years);
      })
      .catch(() => {})
      .finally(() => setLoadingSantri(false));
  }, [isOpen, defaultTahunAjaran, defaultSemester]);

  const sortedSantriOptions = useMemo(() => {
    return [...allSantri].sort((a, b) =>
      (a.nama_lengkap || '').localeCompare(b.nama_lengkap || '', 'id')
    );
  }, [allSantri]);

  const activeSheet = sheets[activeSheetIdx] || null;

  const filteredStudents = useMemo(() => {
    if (!activeSheet) return [];
    const q = rowSearch.trim().toLowerCase();
    return activeSheet.students.filter(st => {
      if (matchFilter === 'matched' && !st.matchedSantriId) return false;
      if (matchFilter === 'unmatched' && st.matchedSantriId) return false;
      if (!q) return true;
      return (
        st.formattedName.toLowerCase().includes(q) ||
        (st.matchedSantriName || '').toLowerCase().includes(q) ||
        st.targetKelas.toLowerCase().includes(q)
      );
    });
  }, [activeSheet, rowSearch, matchFilter]);

  const selectionStats = useMemo(() => {
    let selectedSheetsCount = 0;
    let selectedRows = 0;
    let readyMatchedRows = 0;
    let selectedUnmatchedRows = 0;

    sheets.forEach(sh => {
      if (!sh.selected) return;
      selectedSheetsCount++;
      sh.students.forEach(st => {
        if (!st.selected) return;
        selectedRows++;
        if (st.matchedSantriId) readyMatchedRows++;
        else selectedUnmatchedRows++;
      });
    });

    return { selectedSheetsCount, selectedRows, readyMatchedRows, selectedUnmatchedRows };
  }, [sheets]);

  if (!isOpen) return null;

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setParsing(true);
    setParseError(null);
    setImportResult(null);
    setRowSearch('');
    setMatchFilter('all');

    try {
      let santriPool = allSantri;
      if (santriPool.length === 0) {
        santriPool = await fetchAllSantriForRaportPicker();
        setAllSantri(santriPool);
      }

      const parsed = await parseRaportExcelWorkbook(file, santriPool);
      setWorkbook(parsed);
      setSheets(parsed.sheets);
      setActiveSheetIdx(0);

      // Inisialisasi daftar kolom mapel aktif per sheet
      const initSubjMap: Record<string, string[]> = {};
      parsed.sheets.forEach(sh => {
        initSubjMap[sh.sheetName] = sh.subjects
          .filter(sub => (skipAllZeroSubjects ? !sub.isAllZero : true))
          .map(sub => sub.key);
      });
      setSelectedSubjectsBySheet(initSubjMap);

      if (parsed.detectedTahunAjaran) {
        setTahunAjaran(parsed.detectedTahunAjaran);
        if (!tahunOptions.includes(parsed.detectedTahunAjaran)) {
          setTahunOptions(prev =>
            [parsed.detectedTahunAjaran!, ...prev].sort((a, b) => b.localeCompare(a))
          );
        }
      }
      if (parsed.detectedSemester) {
        setSemester(parsed.detectedSemester);
      }

      if (parsed.sheets.length === 0) {
        setParseError(
          parsed.warnings[0] ||
            'Tidak ada sheet nilai santri yang terdeteksi pada file Excel ini.'
        );
      } else {
        const totalRows = parsed.sheets.reduce((acc, s) => acc + s.students.length, 0);
        const totalMatched = parsed.sheets.reduce(
          (acc, s) => acc + s.students.filter(st => st.matchedSantriId).length,
          0
        );
        showToast(
          `Berhasil membaca ${parsed.sheets.length} sheet (${totalMatched}/${totalRows} santri cocok dengan Buku Induk).`,
          'success'
        );
      }
    } catch (err: any) {
      setParseError(`Gagal membaca file Excel: ${err?.message || err}`);
    } finally {
      setParsing(false);
    }
  };

  const handleToggleSkipAllZero = (checked: boolean) => {
    setSkipAllZeroSubjects(checked);
    const nextMap: Record<string, string[]> = {};
    sheets.forEach(sh => {
      nextMap[sh.sheetName] = sh.subjects
        .filter(sub => (checked ? !sub.isAllZero : true))
        .map(sub => sub.key);
    });
    setSelectedSubjectsBySheet(nextMap);
  };

  const handleToggleSheetSelected = (idx: number) => {
    setSheets(prev => prev.map((sh, i) => (i === idx ? { ...sh, selected: !sh.selected } : sh)));
  };

  const handleToggleSubjectKey = (sheetName: string, subjectKey: string) => {
    setSelectedSubjectsBySheet(prev => {
      const current = prev[sheetName] || [];
      const exists = current.includes(subjectKey);
      return {
        ...prev,
        [sheetName]: exists ? current.filter(k => k !== subjectKey) : [...current, subjectKey]
      };
    });
  };

  const handleUpdateStudentRow = (
    sheetIdx: number,
    rowKey: string,
    updater: (row: ParsedExcelSheetResult['students'][number]) => ParsedExcelSheetResult['students'][number]
  ) => {
    setSheets(prev =>
      prev.map((sh, i) =>
        i !== sheetIdx
          ? sh
          : {
              ...sh,
              students: sh.students.map(st => (st.rowKey === rowKey ? updater(st) : st))
            }
      )
    );
  };

  const handleManualSantriSelect = (sheetIdx: number, rowKey: string, santriId: string) => {
    const found = allSantri.find(s => s.id === santriId) || null;
    handleUpdateStudentRow(sheetIdx, rowKey, row => {
      if (!found) {
        return {
          ...row,
          matchedSantriId: null,
          matchedSantriName: null,
          matchedSantriNis: null,
          matchedSantriKelas: null,
          matchConfidence: 'unmatched',
          selected: false
        };
      }
      // Jika sheet MIXED, sesuaikan gender kelas target dengan jenis kelamin santri Buku Induk
      let nextKelas = row.targetKelas;
      const sh = sheets[sheetIdx];
      if (sh && sh.detectedGender === 'MIXED') {
        const jk = String(found.jenis_kelamin || '').toUpperCase();
        const gender = jk.includes('PEREMPUAN') || jk === 'P' ? 'PUTRI' : 'PUTRA';
        const lvl = sh.detectedTingkat || 7;
        const candidate = `Kelas ${lvl} ${gender}`;
        if (ALL_SANTRIVA_CLASSES.includes(candidate as any)) {
          nextKelas = candidate;
        }
      }
      return {
        ...row,
        matchedSantriId: found.id,
        matchedSantriName: formatSantriName(found.nama_lengkap),
        matchedSantriNis: found.nis || null,
        matchedSantriKelas: found.kelas || null,
        matchConfidence: 'exact',
        targetKelas: nextKelas,
        selected: true
      };
    });
  };

  const handleToggleAllRowsInActiveSheet = () => {
    if (!activeSheet) return;
    const matchedRows = activeSheet.students.filter(s => s.matchedSantriId);
    const allChecked = matchedRows.length > 0 && matchedRows.every(s => s.selected);
    setSheets(prev =>
      prev.map((sh, idx) =>
        idx !== activeSheetIdx
          ? sh
          : {
              ...sh,
              students: sh.students.map(st =>
                st.matchedSantriId ? { ...st, selected: !allChecked } : st
              )
            }
      )
    );
  };

  const handleExecuteImport = async () => {
    if (!workbook || selectionStats.readyMatchedRows === 0) {
      showToast('Pilih minimal 1 santri yang sudah cocok dengan Buku Induk sebelum mengimpor.', 'warning');
      return;
    }

    setImporting(true);
    setImportResult(null);
    setProgress({ current: 0, total: selectionStats.selectedRows, label: 'Menyiapkan data...' });

    try {
      const summary = await executeBulkRaportExcelImport(
        sheets,
        allSantri,
        {
          tahunAjaran,
          semester,
          mode: importMode,
          skipAllZeroSubjects,
          skipZeroScoresOnPartial,
          useExcelRankingAsManual,
          importAttendance,
          raportStatus,
          selectedSubjectKeysBySheet: selectedSubjectsBySheet,
          waliKelasDefault: defaultWaliKelas
        },
        (current, total, label) => {
          setProgress({ current, total, label });
        }
      );

      setImportResult(summary);
      showToast(
        `Import selesai: ${summary.successCount} raport berhasil disimpan (${summary.savedClasses.length} kelas).`,
        summary.errorCount > 0 ? 'warning' : 'success'
      );
      onImportCompleted(summary, { tahunAjaran, semester });
    } catch (err: any) {
      setParseError(`Terjadi kesalahan saat mengimpor raport: ${err?.message || err}`);
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  return (
    <div className="ui-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="ui-modal w-full max-w-6xl max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-sm sm:text-lg font-display truncate">
                  Input/Import Raport — Import Excel Massal (.xlsx / .xls)
                </h3>
                {workbook && (
                  <span className="text-[11px] bg-amber-400/20 text-amber-200 px-2 py-0.5 rounded-full border border-amber-400/30 truncate max-w-[220px]">
                    {workbook.fileName}
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-200 truncate">
                Mendukung 1 kelas atau banyak kelas, format 1-baris maupun HARIAN/PAS/RAPOR, nilai lengkap atau sebagian.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {workbook && (
              <IconButton
                icon={<Upload className="w-4 h-4" />}
                label="Ganti / Unggah File Excel Lain"
                variant="amber"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              />
            )}
            <IconButton
              icon={<X className="w-5 h-5" />}
              label="Tutup Jendela Import Excel"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="text-white/80 hover:text-white hover:bg-white/10"
            />
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={e => {
            handleFileSelected(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* MODE SWITCHER BAR (UNIFIED INPUT/IMPORT RAPORT) */}
        {onSwitchToInputMode && (
          <div className="px-4 sm:px-6 py-2.5 bg-emerald-50/70 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div role="tablist" aria-label="Metode Input/Import Raport" className="ui-tabs !p-1">
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => {
                  onClose();
                  onSwitchToInputMode('manual');
                }}
                className="ui-tab ui-tab-inactive cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 shrink-0" />
                <span>Input Manual / Review</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => {
                  onClose();
                  onSwitchToInputMode('ocr');
                }}
                className="ui-tab ui-tab-inactive cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5 shrink-0" />
                <span>Scan OCR (Foto / PDF)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={true}
                className="ui-tab ui-tab-active cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>Import Excel Massal</span>
              </button>
            </div>
          </div>
        )}

        {/* BODY */}
        <div className="ui-modal-body space-y-4">
          {parseError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {importResult && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 space-y-1.5">
              <div className="flex items-center gap-2 font-extrabold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span>
                  Import Raport Massal Selesai — {importResult.successCount} Raport Berhasil Disimpan!
                </span>
              </div>
              <p className="text-xs text-emerald-900">
                Kelas diperbarui: <strong>{importResult.savedClasses.join(', ') || '-'}</strong>
                {importResult.skippedUnmatchedCount > 0 && ` • ${importResult.skippedUnmatchedCount} belum cocok Buku Induk dilewati`}
                {importResult.skippedNoScoreCount > 0 && ` • ${importResult.skippedNoScoreCount} tanpa nilai dilewati`}
                {importResult.errorCount > 0 && ` • ${importResult.errorCount} gagal`}
              </p>
            </div>
          )}

          {/* UPLOAD DROPZONE */}
          {!workbook ? (
            <div
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              onClick={() => !parsing && fileInputRef.current?.click()}
              className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50/70 rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-all space-y-3"
            >
              {parsing || loadingSantri ? (
                <div className="flex flex-col items-center gap-3 py-4">
                  <RefreshCw className="w-8 h-8 text-emerald-700 animate-spin" />
                  <p className="text-sm font-bold text-emerald-950">
                    {parsing ? 'Membaca struktur sheet, formula, dan mencocokkan nama santri...' : 'Memuat Buku Induk santri aktif...'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center justify-center">
                    <FileSpreadsheet className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="text-base font-extrabold text-emerald-950">
                      Pilih atau Seret File Excel Leger / Raport ke Sini
                    </h4>
                    <p className="text-xs text-slate-600 mt-1 max-w-xl mx-auto">
                      Format didukung otomatis: Leger 1 kelas (1 baris header + S/I/A), Workbook banyak kelas (kelas VII–XII dengan sub-kolom HARIAN/PAS/RAPOR), campuran Putra &amp; Putri (deteksi Buku Induk &amp; cetak miring), serta nilai parsial/raport saja.
                    </p>
                  </div>
                  <div className="pt-1 flex justify-center">
                    <IconButton
                      type="button"
                      icon={<Upload className="w-4 h-4" />}
                      label="Pilih File Excel (.xlsx / .xls)"
                      variant="emerald"
                      size="md"
                      onClick={e => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {/* PENGATURAN PERIODE & OPSI IMPORT */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="lg:col-span-3">
                  <label className="ui-label">Tahun Ajaran</label>
                  <select
                    value={tahunAjaran}
                    onChange={e => setTahunAjaran(e.target.value)}
                    aria-label="Pilih Tahun Ajaran Import"
                    className="ui-input !bg-white text-xs font-bold tabular-nums"
                  >
                    {tahunOptions.map(ta => (
                      <option key={ta} value={ta}>{ta}</option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className="ui-label">Semester</label>
                  <select
                    value={semester}
                    onChange={e => setSemester(e.target.value as SemesterType)}
                    aria-label="Pilih Semester Import"
                    className="ui-input !bg-white text-xs font-bold"
                  >
                    <option value="Ganjil">Ganjil (Gasal)</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
                <div className="lg:col-span-4">
                  <label className="ui-label">Mode Penulisan Nilai</label>
                  <select
                    value={importMode}
                    onChange={e => setImportMode(e.target.value as 'merge' | 'replace')}
                    aria-label="Mode Penulisan Nilai Raport"
                    className="ui-input !bg-white text-xs font-bold"
                  >
                    <option value="merge">Gabungkan (Update mapel Excel, jaga mapel lain)</option>
                    <option value="replace">Timpa Penuh (Ganti semua mapel dengan Excel)</option>
                  </select>
                </div>
                <div className="lg:col-span-3">
                  <label className="ui-label">Status Raport</label>
                  <select
                    value={raportStatus}
                    onChange={e => setRaportStatus(e.target.value as 'Draft' | 'Final')}
                    aria-label="Status Raport Setelah Import"
                    className="ui-input !bg-white text-xs font-bold"
                  >
                    <option value="Draft">Draft (Dapat ditinjau ulang)</option>
                    <option value="Final">Final (Siap Cetak)</option>
                  </select>
                </div>

                {/* CHECKBOX OPSI LANJUTAN */}
                <div className="lg:col-span-12 flex flex-wrap items-center gap-x-5 gap-y-2 pt-1.5 border-t border-slate-200 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipAllZeroSubjects}
                      onChange={e => handleToggleSkipAllZero(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    Lewati mapel yg seluruh nilainya 0
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipZeroScoresOnPartial}
                      onChange={e => setSkipZeroScoresOnPartial(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    Lewati sel 0 pada format parsial (HARIAN/PAS/RAPOR)
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useExcelRankingAsManual}
                      onChange={e => setUseExcelRankingAsManual(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    Kunci Ranking dari Excel (Manual)
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importAttendance}
                      onChange={e => setImportAttendance(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    Impor Absensi S / I / A
                  </label>
                </div>
              </div>

              {workbook.skippedSheets.length > 0 && (
                <div className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900 flex items-center gap-2">
                  <Info className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>
                    Sheet kosong/bantuan dilewati otomatis: <strong>{workbook.skippedSheets.join(', ')}</strong>
                  </span>
                </div>
              )}

              {/* SHEET SELECTOR TABS */}
              {sheets.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                      <Layers className="w-4 h-4 text-emerald-700" />
                      <span>Pilih Sheet yang Akan Diimpor ({selectionStats.selectedSheetsCount}/{sheets.length})</span>
                    </div>
                    {activeSheet && (
                      <div className="flex items-center gap-2 text-[11px] text-slate-600">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                          Format: {activeSheet.detectedFormat === 'grouped_2row' ? '2-Baris (HARIAN/PAS/RAPOR)' : '1-Baris Langsung'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold border border-slate-200">
                          {activeSheet.detectedGender === 'MIXED' ? 'Campuran Putra & Putri' : `Khusus ${activeSheet.detectedGender}`}
                        </span>
                        <IconButton
                          icon={<Filter className="w-3.5 h-3.5" />}
                          label={showSubjectsPanel ? 'Sembunyikan Pilihan Kolom Mapel' : 'Pilih / Filter Kolom Mata Pelajaran Sheet Ini'}
                          variant={showSubjectsPanel ? 'emerald' : 'gray'}
                          size="sm"
                          onClick={() => setShowSubjectsPanel(p => !p)}
                        />
                      </div>
                    )}
                  </div>

                  <div role="tablist" aria-label="Daftar Sheet Excel" className="flex flex-wrap gap-2">
                    {sheets.map((sh, idx) => {
                      const matchedCnt = sh.students.filter(s => s.matchedSantriId).length;
                      const isActive = idx === activeSheetIdx;
                      return (
                        <div
                          key={sh.sheetName}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                            isActive
                              ? 'bg-emerald-900 text-white border-emerald-900 shadow-xs'
                              : sh.selected
                              ? 'bg-white text-slate-800 border-emerald-200 hover:bg-emerald-50'
                              : 'bg-slate-100 text-slate-400 border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={sh.selected}
                            onChange={() => handleToggleSheetSelected(idx)}
                            aria-label={`Sertakan sheet ${sh.sheetName}`}
                            className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
                          />
                          <button
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setActiveSheetIdx(idx)}
                            className="inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>{sh.sheetName}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                                isActive
                                  ? 'bg-white/20 text-amber-200'
                                  : matchedCnt === sh.students.length
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {matchedCnt}/{sh.students.length}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* PANEL FILTER KOLOM MAPEL SHEET AKTIF */}
              {activeSheet && showSubjectsPanel && (
                <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-emerald-950">
                      Mata Pelajaran Terdeteksi di Sheet "{activeSheet.sheetName}" ({(selectedSubjectsBySheet[activeSheet.sheetName] || []).length}/{activeSheet.subjects.length} aktif)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeSheet.subjects.map(sub => {
                      const activeKeys = selectedSubjectsBySheet[activeSheet.sheetName] || [];
                      const isOn = activeKeys.includes(sub.key);
                      return (
                        <label
                          key={sub.key}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                            isOn
                              ? 'bg-white border-emerald-400 text-emerald-950 shadow-2xs'
                              : 'bg-slate-100 border-slate-200 text-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isOn}
                            onChange={() => handleToggleSubjectKey(activeSheet.sheetName, sub.key)}
                            className="w-3.5 h-3.5 accent-emerald-700"
                          />
                          <span>{sub.nama_id}</span>
                          {sub.isAllZero ? (
                            <span className="text-[9.5px] px-1 rounded bg-amber-100 text-amber-800">0 semua</span>
                          ) : (
                            <span className="text-[9.5px] text-emerald-700 tabular-nums">({sub.nonZeroCount})</span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* REVIEW TABEL SANTRI SHEET AKTIF */}
              {activeSheet && (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={rowSearch}
                        onChange={e => setRowSearch(e.target.value)}
                        placeholder={`Cari santri di sheet ${activeSheet.sheetName}...`}
                        className="ui-input !pl-8 !py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={matchFilter}
                        onChange={e => setMatchFilter(e.target.value as any)}
                        aria-label="Filter kecocokan Buku Induk"
                        className="ui-input !py-1.5 !w-auto text-xs font-bold cursor-pointer"
                      >
                        <option value="all">Semua ({activeSheet.students.length})</option>
                        <option value="matched">
                          Cocok ({activeSheet.students.filter(s => s.matchedSantriId).length})
                        </option>
                        <option value="unmatched">
                          Belum Cocok ({activeSheet.students.filter(s => !s.matchedSantriId).length})
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="ui-table-wrap max-h-[340px] overflow-auto">
                    <table className="ui-table min-w-[820px]">
                      <thead className="sticky top-0 z-10">
                        <tr>
                          <th className="w-9 text-center">
                            <input
                              type="checkbox"
                              checked={
                                activeSheet.students.filter(s => s.matchedSantriId).length > 0 &&
                                activeSheet.students.filter(s => s.matchedSantriId).every(s => s.selected)
                              }
                              onChange={handleToggleAllRowsInActiveSheet}
                              aria-label="Pilih semua santri cocok di sheet ini"
                              className="w-4 h-4 accent-emerald-700 cursor-pointer"
                            />
                          </th>
                          <th className="w-10 text-center">No</th>
                          <th>Nama di Excel</th>
                          <th className="min-w-[230px]">Cocokkan Santri Buku Induk</th>
                          <th className="w-40">Kelas Target</th>
                          <th className="w-24 text-center">Nilai Terisi</th>
                          <th className="w-20 text-center">Rata2</th>
                          {activeSheet.hasRankingCol && <th className="w-16 text-center">Rank</th>}
                          {activeSheet.hasAttendanceCols && <th className="w-24 text-center">S / I / A</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredStudents.map((st, idx) => {
                          const activeSubjKeys =
                            selectedSubjectsBySheet[activeSheet.sheetName] ||
                            activeSheet.subjects.map(s => s.key);
                          const validScores = activeSubjKeys
                            .map(k => st.scores[k])
                            .filter((v): v is number => {
                              if (v === null || v === undefined) return false;
                              if (skipZeroScoresOnPartial && v === 0 && activeSheet.detectedFormat === 'grouped_2row') {
                                return false;
                              }
                              return true;
                            });
                          const computedAvg =
                            validScores.length > 0
                              ? formatRataRata(validScores.reduce((a, b) => a + b, 0) / validScores.length)
                              : '-';

                          return (
                            <tr
                              key={st.rowKey}
                              className={
                                !st.matchedSantriId
                                  ? 'bg-rose-50/40'
                                  : st.selected
                                  ? 'bg-emerald-50/25'
                                  : 'opacity-60'
                              }
                            >
                              <td className="text-center">
                                <input
                                  type="checkbox"
                                  checked={st.selected}
                                  disabled={!st.matchedSantriId}
                                  onChange={() =>
                                    handleUpdateStudentRow(activeSheetIdx, st.rowKey, r => ({
                                      ...r,
                                      selected: !r.selected
                                    }))
                                  }
                                  aria-label={`Pilih ${st.formattedName}`}
                                  className="w-4 h-4 accent-emerald-700 cursor-pointer disabled:opacity-30"
                                />
                              </td>
                              <td className="text-center text-xs font-bold text-slate-400 tabular-nums">
                                {idx + 1}
                              </td>
                              <td>
                                <span
                                  className={`text-xs font-bold text-slate-900 block ${
                                    st.isItalicName ? 'italic' : ''
                                  }`}
                                >
                                  {st.formattedName}
                                </span>
                                <span className="text-[10px] text-slate-400 block">
                                  Baris {st.rowNumber}
                                  {st.isItalicName ? ' • Miring (Putri)' : ''}
                                </span>
                              </td>
                              <td>
                                <select
                                  value={st.matchedSantriId || ''}
                                  onChange={e =>
                                    handleManualSantriSelect(activeSheetIdx, st.rowKey, e.target.value)
                                  }
                                  aria-label={`Pilih santri Buku Induk untuk ${st.formattedName}`}
                                  className={`w-full text-[11px] font-bold rounded-lg px-2 py-1.5 border outline-none cursor-pointer ${
                                    st.matchConfidence === 'exact'
                                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                                      : st.matchConfidence === 'fuzzy'
                                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                                      : 'bg-rose-50 border-rose-300 text-rose-800'
                                  }`}
                                >
                                  <option value="">-- Belum Cocok (Pilih Santri) --</option>
                                  {sortedSantriOptions.map(s => (
                                    <option key={s.id} value={s.id}>
                                      {formatSantriName(s.nama_lengkap)} ({s.kelas || '-'})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td>
                                <select
                                  value={st.targetKelas}
                                  onChange={e =>
                                    handleUpdateStudentRow(activeSheetIdx, st.rowKey, r => ({
                                      ...r,
                                      targetKelas: e.target.value
                                    }))
                                  }
                                  aria-label={`Kelas target untuk ${st.formattedName}`}
                                  className="w-full text-[11px] font-bold bg-white border border-slate-300 rounded-lg px-2 py-1.5 outline-none cursor-pointer"
                                >
                                  {ALL_SANTRIVA_CLASSES.map(cls => (
                                    <option key={cls} value={cls}>{cls}</option>
                                  ))}
                                </select>
                              </td>
                              <td className="text-center tabular-nums">
                                <span className="text-xs font-extrabold text-emerald-900 bg-emerald-100/70 px-2 py-0.5 rounded-lg">
                                  {validScores.length} mapel
                                </span>
                              </td>
                              <td className="text-center tabular-nums font-black text-xs text-slate-800">
                                {computedAvg}
                              </td>
                              {activeSheet.hasRankingCol && (
                                <td className="text-center tabular-nums">
                                  {st.excelRanking ? (
                                    <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-black text-xs">
                                      #{st.excelRanking}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300 text-xs">-</span>
                                  )}
                                </td>
                              )}
                              {activeSheet.hasAttendanceCols && (
                                <td className="text-center tabular-nums text-[11px] font-mono text-slate-700">
                                  {st.sakit ?? 0} / {st.izin ?? 0} / {st.alpha ?? 0}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* PROGRESS BAR SAAT IMPORT */}
              {importing && progress && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-950 tabular-nums">
                    <span className="flex items-center gap-2 truncate">
                      <Sparkles className="w-4 h-4 text-emerald-700 animate-pulse shrink-0" />
                      <span className="truncate">Menyimpan: {progress.label}</span>
                    </span>
                    <span>
                      {progress.current} / {progress.total}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-emerald-200/70 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-700 transition-all duration-150"
                      style={{
                        width: `${progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0}%`
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}
        <div className="ui-modal-footer !justify-between flex-wrap gap-2">
          <div className="text-xs text-slate-600 font-semibold tabular-nums">
            {workbook ? (
              <span>
                Siap diimpor:{' '}
                <strong className="text-emerald-900">{selectionStats.readyMatchedRows} santri</strong>{' '}
                dari <strong>{selectionStats.selectedSheetsCount} sheet</strong> ({tahunAjaran} • {semester})
              </span>
            ) : (
              <span>Unggah file Excel (.xlsx / .xls) untuk memulai pratinjau.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Tutup"
              variant="gray"
              onClick={onClose}
              disabled={importing}
            />
            {workbook && (
              <IconButton
                icon={importing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                label={
                  importing
                    ? 'Sedang Mengimpor Raport...'
                    : `Import ${selectionStats.readyMatchedRows} Raport ke Santriva`
                }
                variant="emerald"
                onClick={handleExecuteImport}
                disabled={importing || selectionStats.readyMatchedRows === 0}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
