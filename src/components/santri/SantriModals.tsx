import React from 'react';
import {
  Edit,
  X,
  Clock,
  RefreshCw,
  Save,
  ChevronRight,
  FileText,
  AlertTriangle,
  Upload,
  FileSpreadsheet,
  RotateCcw,
  Download,
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput, IndoDateTimeInput } from '../common/IndoDateInput';
import { useModalA11y } from '../../hooks/useModalA11y';
import {
  BULK_EDIT_FIELDS,
  DB_MAP_FIELDS,
  getCurrentDateTimeLocal,
  type ImportConflict,
} from '../../utils/santriFormHelpers';
import {
  normalizeExportFilename,
  type BukuIndukExportFormat,
} from '../../utils/exportBukuInduk';
import type { Santri } from '../../types';

// =========================================================================
// 1. MODAL UBAH MASSAL SANTRI
// =========================================================================
export interface SantriBulkEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCount: number;
  bulkEditField: string;
  setBulkEditField: (v: string) => void;
  bulkEditValue: string;
  setBulkEditValue: (v: string) => void;
  isBulkSubmitting: boolean;
  getUniqueValuesFor: (field: string) => any[];
  onSubmit: (e: React.FormEvent) => void;
}

export function SantriBulkEditModal({
  isOpen,
  onClose,
  selectedCount,
  bulkEditField,
  setBulkEditField,
  bulkEditValue,
  setBulkEditValue,
  isBulkSubmitting,
  getUniqueValuesFor,
  onSubmit,
}: SantriBulkEditModalProps) {
  const { dialogProps } = useModalA11y(isOpen, () => {
    if (!isBulkSubmitting) onClose();
  });
  if (!isOpen) return null;

  return (
    <div {...dialogProps} aria-label="Edit Massal Santri" className="ui-overlay">
      <div className="ui-modal max-w-md">
        <div className="ui-modal-header bg-amber-50/70">
          <h3 className="text-base font-extrabold text-amber-900 flex items-center gap-2">
            <Edit className="w-4 h-4" /> Ubah {selectedCount} Data Massal
          </h3>
          <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Tutup" variant="ghost" size="sm" />
        </div>
        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-3.5">
            <div>
              <label className="ui-label">Pilih Kolom yang akan diseragamkan</label>
              <select
                value={bulkEditField}
                onChange={e => { setBulkEditField(e.target.value); setBulkEditValue(''); }}
                className="ui-input"
              >
                {BULK_EDIT_FIELDS.map(field => (
                  <option key={field.key} value={field.key}>{field.label}</option>
                ))}
              </select>
            </div>
            <div className="relative">
              <div className="flex justify-between items-center mb-1">
                <label className="ui-label !mb-0">Ketik / Pilih Nilai Baru</label>
                {bulkEditField === 'tanggal_masuk' && (
                  <IconButton
                    type="button"
                    onClick={() => setBulkEditValue(getCurrentDateTimeLocal())}
                    icon={<Clock className="w-3.5 h-3.5" />}
                    label="Gunakan Waktu Saat Ini"
                    variant="emerald"
                    size="sm"
                  />
                )}
              </div>
              {bulkEditField === 'status' ? (
                <select required value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} className="ui-input">
                  <option value="">-- Pilih Status --</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Alumni/Lulus">Alumni / Lulus</option>
                  <option value="Keluar/Pindah">Keluar/Pindah</option>
                </select>
              ) : bulkEditField === 'jenis_kelamin' ? (
                <select required value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} className="ui-input">
                  <option value="">-- Pilih --</option>
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              ) : bulkEditField === 'tanggal_masuk' ? (
                <IndoDateTimeInput showCalendarIcon required value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} className="ui-input" />
              ) : bulkEditField === 'tanggal_lahir' ? (
                <IndoDateInput showCalendarIcon required value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} className="ui-input" />
              ) : bulkEditField === 'catatan' ? (
                <textarea required rows={3} value={bulkEditValue} onChange={e => setBulkEditValue(e.target.value)} placeholder="Tulis catatan..." className="ui-input" />
              ) : (
                <>
                  <input
                    required
                    type="text"
                    list={`suggestions-${bulkEditField}`}
                    value={bulkEditValue}
                    onChange={e => setBulkEditValue(e.target.value)}
                    placeholder={`Pilih/ketik ${bulkEditField.replace('_', ' ')} baru...`}
                    className="ui-input"
                  />
                  <datalist id={`suggestions-${bulkEditField}`}>
                    {getUniqueValuesFor(bulkEditField).map(val => <option key={String(val)} value={String(val)} />)}
                  </datalist>
                </>
              )}
            </div>
          </div>
          <div className="ui-modal-footer">
            <IconButton type="button" disabled={isBulkSubmitting} onClick={onClose} label="Batal" icon={<X className="w-4 h-4" />} variant="gray" />
            <IconButton
              type="submit"
              disabled={isBulkSubmitting}
              label={isBulkSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
              icon={isBulkSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              variant="emerald"
            />
          </div>
        </form>
      </div>
    </div>
  );
}

// =========================================================================
// 2. MODAL PENCOCOKAN KOLOM EXCEL (IMPORT)
// =========================================================================
export interface SantriMappingModalProps {
  isOpen: boolean;
  onClose: () => void;
  csvHeaders: string[];
  columnMapping: Record<string, string>;
  setColumnMapping: (m: Record<string, string>) => void;
  onContinue: () => void;
}

export function SantriMappingModal({
  isOpen,
  onClose,
  csvHeaders,
  columnMapping,
  setColumnMapping,
  onContinue,
}: SantriMappingModalProps) {
  if (!isOpen) return null;

  return (
    <div className="ui-overlay">
      <div className="ui-modal max-w-2xl">
        <div className="ui-modal-header bg-sky-50/70">
          <h3 className="text-base font-extrabold text-sky-900">Pencocokan Kolom Excel</h3>
          <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Tutup" variant="ghost" size="sm" />
        </div>
        <div className="ui-modal-body bg-canvas text-xs sm:text-sm">
          <div className="grid grid-cols-1 gap-2">
            {DB_MAP_FIELDS.map(dbField => (
              <div key={dbField.key} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 bg-white p-2.5 rounded-xl border border-slate-200/80">
                <div className="sm:w-1/2 font-bold text-slate-700 text-xs">{dbField.label}</div>
                <div className="sm:w-1/2">
                  <select
                    value={columnMapping[dbField.key] || ''}
                    onChange={e => setColumnMapping({ ...columnMapping, [dbField.key]: e.target.value })}
                    className="ui-input !py-1.5"
                  >
                    <option value="">-- Abaikan --</option>
                    {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="ui-modal-footer">
          <IconButton type="button" onClick={onClose} label="Batal" icon={<X className="w-4 h-4" />} variant="gray" />
          <IconButton type="button" onClick={onContinue} label="Lanjutkan ke Review Import" icon={<ChevronRight className="w-4 h-4" />} variant="sky" />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 3. MODAL REVIEW KONFLIK & EKSEKUSI IMPORT
// =========================================================================
export interface SantriImportWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  importReady: (Partial<Santri> & { catatan?: string })[];
  importConflicts: ImportConflict[];
  setImportConflicts: React.Dispatch<React.SetStateAction<ImportConflict[]>>;
  isImporting: boolean;
  onExecuteImport: () => void;
}

export function SantriImportWizardModal({
  isOpen,
  onClose,
  importReady,
  importConflicts,
  setImportConflicts,
  isImporting,
  onExecuteImport,
}: SantriImportWizardModalProps) {
  if (!isOpen) return null;

  return (
    <div className="ui-overlay">
      <div className="ui-modal max-w-5xl">
        <div className="ui-modal-header bg-sky-50/70">
          <h3 className="text-base font-extrabold text-sky-900 flex items-center gap-2">
            <FileText className="w-4 h-4" /> Review Import Data Santri
          </h3>
          <IconButton onClick={onClose} label="Tutup Review Import" icon={<X className="w-4 h-4" />} variant="ghost" size="sm" />
        </div>
        <div className="ui-modal-body bg-canvas space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="ui-card p-3.5">
              <p className="text-xs font-bold text-slate-500">Data Baru (Aman diimpor)</p>
              <p className="text-2xl font-black text-emerald-600 tabular-nums mt-0.5">{importReady.length}</p>
            </div>
            <div className="ui-card p-3.5 border-amber-200 bg-amber-50/70">
              <p className="text-xs font-bold text-amber-700">Duplikat Nama Ditemukan</p>
              <p className="text-2xl font-black text-amber-600 tabular-nums flex items-center gap-2 mt-0.5">
                <AlertTriangle className="w-5 h-5" /> {importConflicts.length}
              </p>
            </div>
          </div>
          {importConflicts.length > 0 && (
            <div className="ui-card overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-extrabold text-slate-700 text-xs uppercase tracking-wide">
                Tindakan untuk Data Duplikat
              </div>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {importConflicts.map(conflict => (
                  <div key={conflict.id} className="p-3.5 flex flex-col md:flex-row gap-3 justify-between items-start md:items-center hover:bg-slate-50">
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-slate-900 text-sm">{conflict.importedData.nama_lengkap}</p>
                      <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                        <p><span className="font-semibold">DB Lama:</span> NIS: {conflict.existingData.nis || '-'} | Alamat: {conflict.existingData.alamat_jalan || '-'}</p>
                        <p><span className="font-semibold text-sky-700">File Baru:</span> NIS: {conflict.importedData.nis || '-'} | Alamat: {conflict.importedData.alamat_jalan || '-'}</p>
                      </div>
                    </div>
                    <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
                      <label className={`cursor-pointer px-2.5 py-1 text-xs font-bold rounded-lg ${conflict.action === 'skip' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'}`}>
                        <input type="radio" className="hidden" checked={conflict.action === 'skip'} onChange={() => setImportConflicts(prev => prev.map(c => c.id === conflict.id ? { ...c, action: 'skip' } : c))} />
                        Abaikan
                      </label>
                      <label className={`cursor-pointer px-2.5 py-1 text-xs font-bold rounded-lg ${conflict.action === 'replace' ? 'bg-amber-100 shadow-xs text-amber-900' : 'text-slate-500'}`}>
                        <input type="radio" className="hidden" checked={conflict.action === 'replace'} onChange={() => setImportConflicts(prev => prev.map(c => c.id === conflict.id ? { ...c, action: 'replace' } : c))} />
                        Timpa
                      </label>
                      <label className={`cursor-pointer px-2.5 py-1 text-xs font-bold rounded-lg ${conflict.action === 'keep_both' ? 'bg-sky-100 shadow-xs text-sky-900' : 'text-slate-500'}`}>
                        <input type="radio" className="hidden" checked={conflict.action === 'keep_both'} onChange={() => setImportConflicts(prev => prev.map(c => c.id === conflict.id ? { ...c, action: 'keep_both' } : c))} />
                        Simpan Keduanya
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="ui-modal-footer">
          <IconButton disabled={isImporting} onClick={onClose} label="Batal" icon={<X className="w-4 h-4" />} variant="gray" />
          <IconButton
            disabled={isImporting}
            onClick={onExecuteImport}
            label={isImporting ? 'Memproses Data...' : 'Mulai Eksekusi Import'}
            icon={isImporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            variant="emerald"
          />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 4. MODAL LAPORAN DATA IMPORT DITOLAK SERVER
// =========================================================================
export interface SantriFailedImportsModalProps {
  failedImports: { payload: any; error: string }[];
  onClose: () => void;
  onCopyReport: () => void;
}

export function SantriFailedImportsModal({
  failedImports,
  onClose,
  onCopyReport,
}: SantriFailedImportsModalProps) {
  if (failedImports.length === 0) return null;

  return (
    <div className="ui-overlay !z-[60]">
      <div className="ui-modal max-w-xl ring-4 ring-rose-500/20">
        <div className="ui-modal-header bg-rose-50/80">
          <h3 className="text-base font-extrabold text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" /> {failedImports.length} Data Ditolak Server
          </h3>
          <IconButton onClick={onClose} label="Tutup Notifikasi" icon={<X className="w-4 h-4" />} variant="ghost" size="sm" />
        </div>
        <div className="ui-modal-body space-y-3">
          <p className="text-slate-700 leading-relaxed text-xs sm:text-sm">
            Server menolak <b>{failedImports.length} baris data</b> karena alasan teknis berikut (misalnya format tanggal tidak valid atau batasan kolom):
          </p>
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs max-h-48 overflow-y-auto">
            <ul className="list-disc pl-4 text-rose-800 space-y-1">
              {failedImports.slice(0, 15).map((f, i) => (
                <li key={i}>
                  <b>{f.payload.nama_lengkap}</b> (NIS: {f.payload.nis || '-'}, NIK: {f.payload.nik || '-'})<br />
                  <span className="text-[11px] text-rose-600 font-mono">Pesan DB: {f.error}</span>
                </li>
              ))}
              {failedImports.length > 15 && <li className="font-bold">...dan {failedImports.length - 15} baris lainnya</li>}
            </ul>
          </div>
          <p className="text-xs text-slate-500">
            Data lain yang tidak bermasalah telah berhasil tersimpan di sistem. Anda dapat menyalin rincian error ke clipboard untuk perbaikan file sumber.
          </p>
        </div>
        <div className="ui-modal-footer">
          <IconButton onClick={onCopyReport} icon={<FileText className="w-4 h-4" />} label="Salin Rincian Error ke Clipboard" variant="sky" />
          <IconButton onClick={onClose} icon={<X className="w-4 h-4" />} label="Tutup Notifikasi" variant="gray" />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 5. MODAL EKSPOR EXCEL BUKU INDUK SANTRI
// =========================================================================
export interface SantriExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  isExportingExcel: boolean;
  exportRecommendation: {
    baseName: string;
    isFiltered: boolean;
    scopeSummary: string;
  };
  exportTargetCount: number;
  exportFilename: string;
  setExportFilename: (v: string) => void;
  exportFormat: BukuIndukExportFormat;
  setExportFormat: (v: BukuIndukExportFormat) => void;
  canEdit: boolean;
  includeInternalNotes: boolean;
  setIncludeInternalNotes: (v: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function SantriExportModal({
  isOpen,
  onClose,
  isExportingExcel,
  exportRecommendation,
  exportTargetCount,
  exportFilename,
  setExportFilename,
  exportFormat,
  setExportFormat,
  canEdit,
  includeInternalNotes,
  setIncludeInternalNotes,
  onSubmit,
}: SantriExportModalProps) {
  const { dialogProps } = useModalA11y(isOpen, () => {
    if (!isExportingExcel) onClose();
  });
  if (!isOpen) return null;

  return (
    <div
      {...dialogProps}
      aria-labelledby="export-buku-induk-title"
      className="ui-overlay"
      onClick={() => { if (!isExportingExcel) onClose(); }}
    >
      <div className="ui-modal max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="ui-modal-header bg-gradient-to-r from-emerald-50/80 via-white to-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-800 text-white flex items-center justify-center shrink-0 shadow-xs">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 id="export-buku-induk-title" className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                Ekspor Buku Induk Santri
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Mencakup seluruh halaman data yang sedang ditampilkan
              </p>
            </div>
          </div>
          <IconButton onClick={onClose} disabled={isExportingExcel} label="Tutup Modal Ekspor" icon={<X className="w-4 h-4" />} variant="ghost" size="sm" />
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-3.5">
            <div className={`p-3.5 rounded-2xl border ${exportRecommendation.isFiltered ? 'bg-amber-50/70 border-amber-200' : 'bg-emerald-50/70 border-emerald-200'}`}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className={`ui-badge ${exportRecommendation.isFiltered ? 'ui-badge-amber' : 'ui-badge-emerald'}`}>
                  {exportRecommendation.isFiltered ? 'Hasil Filter / Pencarian Aktif' : 'Semua Data Buku Induk'}
                </span>
                <span className="text-xs font-extrabold text-slate-800">{exportTargetCount} Santri</span>
              </div>
              <p className="text-xs text-slate-700 font-medium leading-relaxed">{exportRecommendation.scopeSummary}</p>
            </div>

            <div>
              <label htmlFor="export-buku-induk-filename" className="ui-label">Nama File Rekomendasi</label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <input
                    id="export-buku-induk-filename"
                    type="text"
                    required
                    disabled={isExportingExcel}
                    value={exportFilename}
                    onChange={e => setExportFilename(e.target.value)}
                    placeholder={exportRecommendation.baseName}
                    className="ui-input !pr-14 font-semibold"
                  />
                  <span className="absolute right-3 text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg pointer-events-none">
                    .{exportFormat}
                  </span>
                </div>
                <IconButton
                  type="button"
                  disabled={isExportingExcel || exportFilename === exportRecommendation.baseName}
                  onClick={() => setExportFilename(exportRecommendation.baseName)}
                  label="Kembalikan ke Nama File Rekomendasi"
                  icon={<RotateCcw className="w-4 h-4" />}
                  variant="gray"
                  size="md"
                />
              </div>
              <p className="text-[11px] text-slate-600 mt-1.5">
                Nama file otomatis menyesuaikan filter/pencarian aktif dan tanggal hari ini.
              </p>
            </div>

            <div>
              <label htmlFor="export-buku-induk-format" className="ui-label">Format File Excel</label>
              <select
                id="export-buku-induk-format"
                disabled={isExportingExcel}
                value={exportFormat}
                onChange={e => setExportFormat(e.target.value as BukuIndukExportFormat)}
                className="ui-input cursor-pointer"
              >
                <option value="xls">Excel 97–2003 (.xls) — Rekomendasi Kompatibilitas Luas</option>
                <option value="xlsx">Excel Modern (.xlsx) — Header Berwarna &amp; Auto-Filter</option>
              </select>
            </div>

            {canEdit && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isExportingExcel}
                  checked={includeInternalNotes}
                  onChange={e => setIncludeInternalNotes(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded accent-emerald-700 shrink-0"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong className="block text-slate-900">Sertakan kolom Catatan Internal Pengurus</strong>
                  Matikan opsi ini jika file Excel akan dibagikan ke pihak luar atau wali santri.
                </span>
              </label>
            )}
          </div>

          <div className="ui-modal-footer justify-between">
            <span className="text-xs text-slate-600 truncate" title={normalizeExportFilename(exportFilename, exportRecommendation.baseName, exportFormat)}>
              File: <strong className="text-slate-900">{normalizeExportFilename(exportFilename, exportRecommendation.baseName, exportFormat)}</strong>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <IconButton type="button" disabled={isExportingExcel} onClick={onClose} label="Batal Ekspor" icon={<X className="w-4 h-4" />} variant="gray" size="md" />
              <IconButton
                type="submit"
                disabled={isExportingExcel || exportTargetCount === 0}
                label={isExportingExcel ? 'Mengekspor Excel...' : `Unduh ${exportFormat.toUpperCase()} (${exportTargetCount} Santri)`}
                icon={isExportingExcel ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                variant="emerald"
                size="md"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
