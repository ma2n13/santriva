import type { Santri } from '../types';
import { formatSantriName } from './nameFormat';
import { formatSantriStatus } from './statusFormat';
import { parseDualCatatanPayload } from './catatanFormat';
import { sanitizeSpreadsheetCell } from './security';

export type BukuIndukExportFormat = 'xls' | 'xlsx';

export interface BukuIndukExportFilterContext {
  statusFilter: string;
  searchColumn: string;
  searchQuery: string;
  totalRows: number;
  totalPages: number;
  date?: Date;
}

export interface BukuIndukFilenameRecommendation {
  /** Nama file tanpa ekstensi (aman untuk Windows/macOS/Linux) */
  baseName: string;
  /** Ringkasan cakupan data yang mudah dibaca pengguna */
  scopeSummary: string;
  /** True bila ada filter status atau kata kunci pencarian aktif */
  isFiltered: boolean;
}

const SEARCH_COLUMN_LABELS: Record<string, string> = {
  all: 'Pencarian',
  nama_lengkap: 'Nama',
  nis: 'NIS',
  kelas: 'Kelas',
  asrama: 'Label',
  desa_kelurahan: 'Desa',
  alamat_jalan: 'Alamat',
  status: 'Status',
};

function sanitizeFilenameSlug(raw: string, maxLen = 48): string {
  return String(raw || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
}

function formatDateIsoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function stripHtmlToPlainText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

import { formatDateShortID, formatDateTimeShortID } from './dateFormat';

function formatTanggalIndo(val: string | null | undefined): string {
  return formatDateShortID(val, '');
}

/**
 * Menyusun nama file rekomendasi otomatis untuk ekspor Buku Induk Santri
 * berdasarkan kondisi filter status & kata kunci pencarian yang sedang aktif.
 */
export function buildBukuIndukExportRecommendation(
  ctx: BukuIndukExportFilterContext
): BukuIndukFilenameRecommendation {
  const dateTag = formatDateIsoLocal(ctx.date ?? new Date());
  const trimmedQuery = ctx.searchQuery.trim();
  const hasStatusFilter = Boolean(ctx.statusFilter && ctx.statusFilter !== 'all');
  const hasSearch = trimmedQuery.length > 0;
  const isFiltered = hasStatusFilter || hasSearch;

  const slugParts: string[] = ['Buku_Induk_Santri'];
  const summaryParts: string[] = [];

  if (!isFiltered) {
    slugParts.push('Semua');
    summaryParts.push('Semua Data Buku Induk');
  } else {
    if (hasStatusFilter) {
      const statusLabel = formatSantriStatus(ctx.statusFilter);
      const statusSlug = sanitizeFilenameSlug(statusLabel, 24);
      if (statusSlug) slugParts.push(`Status_${statusSlug}`);
      summaryParts.push(`Status: ${statusLabel}`);
    }
    if (hasSearch) {
      const colLabel = SEARCH_COLUMN_LABELS[ctx.searchColumn] || 'Cari';
      const querySlug = sanitizeFilenameSlug(trimmedQuery, 36);
      if (ctx.searchColumn === 'all') {
        slugParts.push(`Cari_${querySlug}`);
        summaryParts.push(`Pencarian: "${trimmedQuery}"`);
      } else {
        // Hindari pengulangan kata "Kelas_Kelas_7_PUTRA" bila query sudah diawali label kolom
        const prefixLower = colLabel.toLowerCase();
        const startsWithPrefix = trimmedQuery.toLowerCase().startsWith(prefixLower);
        slugParts.push(startsWithPrefix ? querySlug : `${colLabel}_${querySlug}`);
        summaryParts.push(`${colLabel}: "${trimmedQuery}"`);
      }
    }
  }

  slugParts.push(dateTag);

  const pageInfo = `${Math.max(1, ctx.totalPages)} halaman`;
  const scopeSummary = `${summaryParts.join(' • ')} (${ctx.totalRows} santri, ${pageInfo})`;

  return {
    baseName: slugParts.filter(Boolean).join('_'),
    scopeSummary,
    isFiltered,
  };
}

/**
 * Menormalkan nama file input pengguna agar bebas karakter ilegal dan memiliki ekstensi yang benar.
 */
export function normalizeExportFilename(rawName: string, fallbackBaseName: string, format: BukuIndukExportFormat): string {
  const withoutExt = String(rawName || '')
    .trim()
    .replace(/\.(xlsx?|csv)$/i, '');
  const safeBase = sanitizeFilenameSlug(withoutExt, 120) || fallbackBaseName;
  return `${safeBase}.${format}`;
}

interface ExportColumnDef {
  header: string;
  key: string;
  width: number;
  isText?: boolean;
}

function getExportColumns(includeInternalNotes: boolean): ExportColumnDef[] {
  const cols: ExportColumnDef[] = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Kode Unik', key: 'kode_unik', width: 16, isText: true },
    { header: 'Nama Lengkap', key: 'nama_lengkap', width: 30 },
    { header: 'Nama Arab', key: 'nama_arab', width: 26 },
    { header: 'NIS', key: 'nis', width: 15, isText: true },
    { header: 'NISN', key: 'nisn', width: 15, isText: true },
    { header: 'NIK', key: 'nik', width: 20, isText: true },
    { header: 'Jenis Kelamin', key: 'jenis_kelamin', width: 14 },
    { header: 'Tempat Lahir', key: 'tempat_lahir', width: 18 },
    { header: 'Tanggal Lahir', key: 'tanggal_lahir', width: 15, isText: true },
    { header: 'Kelas', key: 'kelas', width: 18 },
    { header: 'Asrama / Label', key: 'asrama', width: 24 },
    { header: 'Status', key: 'status', width: 15 },
    { header: 'Tahun Masuk', key: 'tahun_masuk', width: 13, isText: true },
    { header: 'Tahun Keluar', key: 'tahun_keluar', width: 13, isText: true },
    { header: 'Tanggal Masuk', key: 'tanggal_masuk', width: 15, isText: true },
    { header: 'No. HP Santri', key: 'no_hp_santri', width: 18, isText: true },
    { header: 'Nama Ayah', key: 'nama_ayah', width: 24 },
    { header: 'Pekerjaan Ayah', key: 'pekerjaan_ayah', width: 20 },
    { header: 'Nama Ibu', key: 'nama_ibu', width: 24 },
    { header: 'Pekerjaan Ibu', key: 'pekerjaan_ibu', width: 20 },
    { header: 'Nama Wali', key: 'nama_wali', width: 24 },
    { header: 'No. HP Wali', key: 'no_hp_wali', width: 18, isText: true },
    { header: 'Alamat Jalan / Dusun', key: 'alamat_jalan', width: 32 },
    { header: 'Desa / Kelurahan', key: 'desa_kelurahan', width: 20 },
    { header: 'Kecamatan', key: 'kecamatan', width: 18 },
    { header: 'Kabupaten / Kota', key: 'kabupaten_kota', width: 20 },
    { header: 'Provinsi', key: 'provinsi', width: 18 },
    { header: 'Kode Pos', key: 'kode_pos', width: 12, isText: true },
    { header: 'Catatan Umum', key: 'catatan_umum', width: 30 },
  ];

  if (includeInternalNotes) {
    cols.push({ header: 'Catatan Internal', key: 'catatan_internal', width: 30 });
  }

  return cols;
}

function mapSantriRows(
  rows: (Santri & { catatan?: string })[],
  includeInternalNotes: boolean
): Record<string, string | number>[] {
  return rows.map((s, idx) => {
    const dualNotes = parseDualCatatanPayload(s.catatan);
    const cell = (v: unknown) => sanitizeSpreadsheetCell(v == null ? '' : String(v).trim());

    const row: Record<string, string | number> = {
      no: idx + 1,
      kode_unik: cell(s.kode_unik),
      nama_lengkap: cell(formatSantriName(s.nama_lengkap || '')),
      nama_arab: cell(s.nama_arab),
      nis: cell(s.nis),
      nisn: cell(s.nisn),
      nik: cell(s.nik),
      jenis_kelamin: cell(s.jenis_kelamin),
      tempat_lahir: cell(s.tempat_lahir),
      tanggal_lahir: cell(formatTanggalIndo(s.tanggal_lahir)),
      kelas: cell(s.kelas),
      asrama: cell(s.asrama),
      status: cell(formatSantriStatus(s.status)),
      tahun_masuk: cell(s.tahun_masuk),
      tahun_keluar: cell(s.tahun_keluar),
      tanggal_masuk: cell(formatTanggalIndo(s.tanggal_masuk)),
      no_hp_santri: cell(s.no_hp_santri),
      nama_ayah: cell(s.nama_ayah),
      pekerjaan_ayah: cell(s.pekerjaan_ayah),
      nama_ibu: cell(s.nama_ibu),
      pekerjaan_ibu: cell(s.pekerjaan_ibu),
      nama_wali: cell(s.nama_wali),
      no_hp_wali: cell(s.no_hp_wali),
      alamat_jalan: cell(s.alamat_jalan),
      desa_kelurahan: cell(s.desa_kelurahan),
      kecamatan: cell(s.kecamatan),
      kabupaten_kota: cell(s.kabupaten_kota),
      provinsi: cell(s.provinsi),
      kode_pos: cell(s.kode_pos),
      catatan_umum: cell(stripHtmlToPlainText(dualNotes.public)),
    };

    if (includeInternalNotes) {
      row.catatan_internal = cell(stripHtmlToPlainText(dualNotes.internal));
    }

    return row;
  });
}

export interface ExportBukuIndukOptions {
  rows: (Santri & { catatan?: string })[];
  fileName: string;
  format: BukuIndukExportFormat;
  scopeSummary: string;
  includeInternalNotes?: boolean;
}

/**
 * Mengekspor seluruh baris Buku Induk Santri (lintas semua halaman yang cocok dengan filter/pencarian)
 * ke file `.xls` (BIFF8) atau `.xlsx` (ExcelJS berformat rapi).
 */
export async function exportBukuIndukToExcel({
  rows,
  fileName,
  format,
  scopeSummary,
  includeInternalNotes = false,
}: ExportBukuIndukOptions): Promise<void> {
  const columns = getExportColumns(includeInternalNotes);
  const mappedRows = mapSantriRows(rows, includeInternalNotes);

  if (format === 'xls') {
    const [XLSX, { saveAs }] = await Promise.all([
      import('xlsx'),
      import('file-saver')
    ]);
    const headerRow = columns.map(c => c.header);
    const dataRows = mappedRows.map(r => columns.map(c => r[c.key] ?? ''));
    const aoa: (string | number)[][] = [
      ['BUKU INDUK SANTRI — PONDOK & MADRASAH DARUTTAUHID AL-\'ALAWIYYAH JEPARA'],
      [sanitizeSpreadsheetCell(`Cakupan: ${scopeSummary} | Diekspor: ${new Date().toLocaleString('id-ID')}`)],
      [],
      headerRow,
      ...dataRows,
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = columns.map(c => ({ wch: c.width }));
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: Math.min(8, columns.length - 1) } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: Math.min(8, columns.length - 1) } },
    ];

    // Pastikan kolom angka-identitas (NIK, NIS, NISN, No. HP, Kode Pos) tetap berformat teks
    columns.forEach((col, colIdx) => {
      if (!col.isText) return;
      for (let r = 4; r < aoa.length; r++) {
        const addr = XLSX.utils.encode_cell({ r, c: colIdx });
        const cellObj = ws[addr];
        if (cellObj && cellObj.v !== '') {
          cellObj.t = 's';
          cellObj.z = '@';
        }
      }
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Buku Induk Santri');
    const outBuffer = XLSX.write(wb, { bookType: 'biff8', type: 'array' });
    const blob = new Blob([outBuffer], { type: 'application/vnd.ms-excel' });
    saveAs(blob, fileName);
    return;
  }

  // Format .xlsx menggunakan ExcelJS (styling rapi, header freeze, border, format teks NIK/HP)
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Santriva - PP Daruttauhid Al-Alawiyyah Jepara';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Buku Induk Santri', {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 4 }],
  });

  // Baris Judul & Metadata
  sheet.addRow(['BUKU INDUK SANTRI — PONDOK & MADRASAH DARUTTAUHID AL-\'ALAWIYYAH JEPARA']);
  sheet.addRow([sanitizeSpreadsheetCell(`Cakupan: ${scopeSummary} | Diekspor: ${formatDateTimeShortID(new Date())}`)]);
  sheet.addRow([]);

  sheet.mergeCells(1, 1, 1, 8);
  sheet.mergeCells(2, 1, 2, 8);
  const titleCell = sheet.getCell(1, 1);
  titleCell.font = { bold: true, size: 13, color: { argb: 'FF064E3B' } };
  const subCell = sheet.getCell(2, 1);
  subCell.font = { italic: true, size: 10, color: { argb: 'FF475569' } };

  // Header Tabel (Baris 4)
  const headerRow = sheet.addRow(columns.map(c => c.header));
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF047857' } },
      left: { style: 'thin', color: { argb: 'FF047857' } },
      bottom: { style: 'medium', color: { argb: 'FF022C22' } },
      right: { style: 'thin', color: { argb: 'FF047857' } },
    };
  });

  // Baris Data
  mappedRows.forEach((rowObj, idx) => {
    const excelRow = sheet.addRow(columns.map(c => rowObj[c.key] ?? ''));
    const isEven = idx % 2 === 1;
    excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = columns[colNumber - 1];
      if (colDef?.isText) {
        cell.numFmt = '@';
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: colDef?.key === 'no' ? 'center' : 'left',
        wrapText: colDef?.key === 'catatan_umum' || colDef?.key === 'catatan_internal' || colDef?.key === 'alamat_jalan',
      };
      if (isEven) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  columns.forEach((col, i) => {
    sheet.getColumn(i + 1).width = col.width;
  });

  sheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: columns.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, fileName);
}
