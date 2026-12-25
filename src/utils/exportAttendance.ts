import type ExcelJS from 'exceljs';
import { escapeHtml, sanitizeSpreadsheetCell } from './security';
import { KBM_HOURS, type KbmRecord } from '../services/kbmAbsensiService';

const INDO_DAY_NAMES = ['Ahd', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export interface ExportAttendanceOptions {
  nama: string;
  kelas?: string | null;
  asrama?: string | null;
  logs: any[];
  types: { id: string; nama: string }[];
  currentDate: Date;
}

export interface ExportWaliCalendarOptions extends ExportAttendanceOptions {
  kbmRecords: KbmRecord[];
}

/**
 * Generate dan download file Excel (.xlsx) untuk riwayat absensi bulanan santri
 */
export async function exportAttendanceToExcel({
  nama,
  kelas,
  asrama,
  logs,
  types,
  currentDate
}: ExportAttendanceOptions): Promise<void> {
  const XLSX = await import('xlsx');
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthStr = currentDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });

  // Filter log hanya pada bulan yang dipilih
  const startStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const endStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLogs = logs.filter(l => l.tgl_melanggar >= startStr && l.tgl_melanggar <= endStr);

  // Buat Baris Header
  const dayHeaders = Array.from({ length: daysInMonth }, (_, i) => {
    const d = new Date(year, month, i + 1);
    const dayName = INDO_DAY_NAMES[d.getDay()];
    return `${i + 1}\n(${dayName})`;
  });

  const headers = ['Jenis Kegiatan / Pelanggaran', ...dayHeaders, 'Total'];

  // Buat Data Baris untuk tiap Master Jenis
  const rows: (string | number)[][] = [];

  // Baris Info Santri & Bulan
  rows.push([sanitizeSpreadsheetCell(`Riwayat Absensi: ${nama}`)]);
  rows.push([sanitizeSpreadsheetCell(`Kelas: ${kelas || '-'} | Asrama: ${asrama || '-'} | Periode: ${monthStr}`)]);
  rows.push([]); // Baris kosong pemisah
  rows.push(headers);

  let grandTotal = 0;

  types.forEach(type => {
    const row: (string | number)[] = [sanitizeSpreadsheetCell(type.nama)];
    let typeTotal = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const found = monthLogs.find(l => {
        const matchesJenis = (l.jenis_id && l.jenis_id === type.id) || (l.master_jenis?.nama === type.nama);
        return matchesJenis && l.tgl_melanggar === dateStr;
      });

      if (found) {
        row.push(found.status_tazir === 'Sudah' ? 'X (Ditakzir)' : 'X (Belum)');
        typeTotal++;
      } else {
        row.push('');
      }
    }

    row.push(typeTotal);
    grandTotal += typeTotal;
    rows.push(row);
  });

  // Baris Total per hari
  const totalRow: (string | number)[] = ['TOTAL HARIAN'];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayCount = monthLogs.filter(l => l.tgl_melanggar === dateStr).length;
    totalRow.push(dayCount > 0 ? dayCount : 0);
  }
  totalRow.push(grandTotal);
  rows.push(totalRow);

  // Buat Worksheet & Workbook
  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Atur lebar kolom
  const colWidths = [{ wch: 32 }, ...Array(daysInMonth).fill({ wch: 8 }), { wch: 10 }];
  ws['!cols'] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Absensi');

  const fileName = `Riwayat_${nama.replace(/\s+/g, '_')}_${currentDate.toLocaleString('id-ID', { month: 'short' })}_${year}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * Membuka jendela cetak (Print / Save as PDF) dengan format landscape yang elegan
 */
export function exportAttendanceToPrint({
  nama,
  kelas,
  asrama,
  logs,
  types,
  currentDate
}: ExportAttendanceOptions) {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthStr = currentDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });

  const startStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const endStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLogs = logs.filter(l => l.tgl_melanggar >= startStr && l.tgl_melanggar <= endStr);

  const daysArray = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const d = new Date(year, month, day);
    const dayName = INDO_DAY_NAMES[d.getDay()];
    const isSunday = d.getDay() === 0;
    return { day, dayName, isSunday };
  });

  const printWindow = window.open('', '_blank', 'width=1100,height=750');
  if (!printWindow) {
    alert('Jendela pop-up diblokir oleh browser. Izinkan pop-up untuk mencetak.');
    return;
  }

  const tableRows = types.map(type => {
    let typeTotal = 0;
    const cells = daysArray.map(({ day }) => {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const found = monthLogs.find(l => {
        const matchesJenis = (l.jenis_id && l.jenis_id === type.id) || (l.master_jenis?.nama === type.nama);
        return matchesJenis && l.tgl_melanggar === dateStr;
      });

      if (found) {
        typeTotal++;
        const bg = found.status_tazir === 'Sudah' ? '#f59e0b' : '#dc2626';
        return `<td style="background-color: ${bg}; color: white; font-weight: bold; text-align: center; font-size: 10px;">X</td>`;
      }
      return `<td style="text-align: center; color: #cbd5e1; font-size: 9px;">-</td>`;
    }).join('');

    return `
      <tr>
        <td style="font-weight: 600; font-size: 11px; padding: 6px 8px; border: 1px solid #cbd5e1;">${escapeHtml(type.nama)}</td>
        ${cells}
        <td style="font-weight: bold; text-align: center; font-size: 11px; background-color: #f1f5f9; border: 1px solid #cbd5e1;">${typeTotal}</td>
      </tr>
    `;
  }).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="utf-8">
      <title>Riwayat Absensi - ${escapeHtml(nama)}</title>
      <style>
        @page { size: landscape; margin: 12mm; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; margin: 0; padding: 10px; }
        .header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 12px; border-bottom: 2px solid #065f46; padding-bottom: 8px; }
        h1 { margin: 0; font-size: 18px; color: #065f46; }
        .meta { font-size: 12px; color: #475569; margin-top: 4px; }
        .legend { font-size: 10px; display: flex; gap: 12px; align-items: center; }
        .legend-item { display: inline-flex; align-items: center; gap: 4px; }
        .box { width: 12px; height: 12px; border-radius: 2px; display: inline-block; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10px; }
        th { background: #064e3b; color: white; padding: 5px 3px; font-weight: bold; border: 1px solid #042f2e; text-align: center; }
        th.sunday { color: #fca5a5; }
        td { border: 1px solid #cbd5e1; height: 24px; padding: 2px; }
        .footer { margin-top: 15px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>Lembar Catatan Absensi & Kedisiplinan Santri</h1>
          <div class="meta">
            <b>Nama:</b> ${escapeHtml(nama)} &nbsp;|&nbsp; <b>Kelas:</b> ${escapeHtml(kelas || '-')} &nbsp;|&nbsp; <b>Asrama:</b> ${escapeHtml(asrama || '-')} &nbsp;|&nbsp; <b>Periode:</b> ${escapeHtml(monthStr)}
          </div>
        </div>
        <div class="legend">
          <span class="legend-item"><span class="box" style="background:#dc2626;"></span> Belum Takzir (X)</span>
          <span class="legend-item"><span class="box" style="background:#f59e0b;"></span> Sudah Ditakzir (X)</span>
          <span class="legend-item"><span class="box" style="background:#f1f5f9; border: 1px solid #cbd5e1;"></span> Tertib (-)</span>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="text-align: left; padding-left: 8px; width: 160px;">Jenis Kegiatan</th>
            ${daysArray.map(d => `
              <th class="${d.isSunday ? 'sunday' : ''}">
                <div>${d.day}</div>
                <div style="font-size: 8px; opacity: 0.9;">${d.dayName}</div>
              </th>
            `).join('')}
            <th style="width: 45px;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>

      <div class="footer">
        <div>Dicetak melalui Sistem SIM Santri Santriva</div>
        <div>Tanggal cetak: ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
      </div>

      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Ekspor Kalender Absensi Portal Wali (Kegiatan Pondok + Absensi Sekolah Jam 1-7)
 * ke file Excel (.xlsx) berformat warna rapi menggunakan ExcelJS.
 */
export async function exportWaliCalendarToExcel({
  nama,
  kelas,
  asrama,
  logs,
  types,
  kbmRecords,
  currentDate
}: ExportWaliCalendarOptions): Promise<void> {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthOnly = currentDate.toLocaleString('id-ID', { month: 'long' });
  const monthStr = `${monthOnly} ${year}`;

  const startStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const endStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLogs = logs.filter(l => {
    const tgl = String(l.tgl_melanggar || '').substring(0, 10);
    return tgl >= startStr && tgl <= endStr;
  });

  const kbmMap = new Map<string, KbmRecord>();
  (kbmRecords || []).forEach(r => {
    if (r.tgl >= startStr && r.tgl <= endStr) {
      kbmMap.set(`${r.tgl}_${r.jam_ke}`, r);
    }
  });

  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Kalender Absensi', {
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
  });

  const totalCols = daysInMonth + 2;

  // Judul & Meta
  const titleRow = ws.addRow([`Riwayat Absensi: ${nama}`]);
  titleRow.font = { bold: true, size: 14, color: { argb: 'FF064E3B' } };
  ws.mergeCells(1, 1, 1, totalCols);

  const metaRow = ws.addRow([`Kelas: ${kelas || '-'} | Asrama: ${asrama || '-'} | Bulan: ${monthStr}`]);
  metaRow.font = { size: 10, color: { argb: 'FF475569' } };
  ws.mergeCells(2, 1, 2, totalCols);

  ws.addRow([]);

  // Header Tanggal
  const dayMeta = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const d = new Date(year, month, day);
    const dayName = INDO_DAY_NAMES[d.getDay()];
    return { day, dayName, isFriday: d.getDay() === 5 };
  });

  const headerRow = ws.addRow([
    'Kegiatan / Jam Sekolah',
    ...dayMeta.map(d => `${d.day}\n${d.dayName}`),
    'Total'
  ]);
  headerRow.height = 30;
  headerRow.eachCell((cell, colNumber) => {
    const isFriday = colNumber > 1 && colNumber <= daysInMonth + 1 && dayMeta[colNumber - 2]?.isFriday;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isFriday ? 'FFBE123C' : 'FF1E293B' }
    };
    cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 1 ? 'left' : 'center',
      wrapText: true
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } }
    };
  });

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
  };

  // SECTION 1: KEGIATAN PONDOK
  const sec1 = ws.addRow(['ABSENSI KEGIATAN PONDOK']);
  ws.mergeCells(sec1.number, 1, sec1.number, totalCols);
  sec1.height = 20;
  sec1.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sec1.getCell(1).font = { bold: true, size: 9, color: { argb: 'FF1E293B' } };
  sec1.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

  let totalKegiatanAbsen = 0;
  types.forEach(type => {
    let typeCount = 0;
    const rowValues: (string | number)[] = [type.nama];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const found = monthLogs.find(l => {
        const matchesJenis = (l.jenis_id && l.jenis_id === type.id) || (l.master_jenis?.nama === type.nama);
        return matchesJenis && String(l.tgl_melanggar || '').substring(0, 10) === dateStr;
      });
      if (found) {
        rowValues.push('X');
        typeCount++;
      } else {
        rowValues.push('');
      }
    }

    totalKegiatanAbsen += typeCount;
    rowValues.push(typeCount);
    const row = ws.addRow(rowValues);
    row.height = 20;
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber === 1) {
        cell.font = { bold: true, size: 9, color: { argb: 'FF334155' } };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else if (colNumber === totalCols) {
        cell.font = { bold: true, size: 9, color: { argb: typeCount > 0 ? 'FFBE123C' : 'FF64748B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (cell.value === 'X') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF43F5E' } };
        cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      }
    });
  });

  // SECTION 2: ABSENSI SEKOLAH JAM 1 - 7
  const sec2 = ws.addRow(['ABSENSI SEKOLAH / KBM (JAM KE-1 S/D 7)']);
  ws.mergeCells(sec2.number, 1, sec2.number, totalCols);
  sec2.height = 20;
  sec2.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
  sec2.getCell(1).font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
  sec2.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

  let totalKbmH = 0;
  let totalKbmS = 0;
  let totalKbmI = 0;
  let totalKbmA = 0;

  KBM_HOURS.forEach(hour => {
    let hourAbsentCount = 0;
    const rowValues: (string | number)[] = [`Sekolah - Jam ke-${hour}`];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const rec = kbmMap.get(`${dateStr}_${hour}`);
      if (rec) {
        rowValues.push(rec.status);
        if (rec.status === 'H') totalKbmH++;
        else if (rec.status === 'S') totalKbmS++;
        else if (rec.status === 'I') totalKbmI++;
        else if (rec.status === 'A') {
          totalKbmA++;
          hourAbsentCount++;
        }
      } else {
        rowValues.push('');
      }
    }

    rowValues.push(hourAbsentCount);
    const row = ws.addRow(rowValues);
    row.height = 20;
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      if (colNumber === 1) {
        cell.font = { bold: true, size: 9, color: { argb: 'FF065F46' } };
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      } else if (colNumber === totalCols) {
        cell.font = { bold: true, size: 9, color: { argb: hourAbsentCount > 0 ? 'FFBE123C' : 'FF64748B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (cell.value === 'H') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FF047857' } };
        } else if (cell.value === 'S') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCD34D' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FF78350F' } };
        } else if (cell.value === 'I') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0EA5E9' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
        } else if (cell.value === 'A') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF43F5E' } };
          cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
        }
      }
    });
  });

  // Ringkasan bawah
  ws.addRow([]);
  const summaryRow = ws.addRow([
    `Ringkasan Bulan ${monthStr}: Ketidakhadiran Kegiatan = ${totalKegiatanAbsen} | Sekolah: Hadir = ${totalKbmH}, Sakit = ${totalKbmS}, Izin = ${totalKbmI}, Alpha = ${totalKbmA}`
  ]);
  ws.mergeCells(summaryRow.number, 1, summaryRow.number, totalCols);
  summaryRow.font = { bold: true, size: 9, color: { argb: 'FF334155' } };

  // Lebar kolom
  ws.getColumn(1).width = 30;
  for (let i = 2; i <= daysInMonth + 1; i++) {
    ws.getColumn(i).width = 5.2;
  }
  ws.getColumn(totalCols).width = 7;

  const buffer = await wb.xlsx.writeBuffer();
  const safeName = nama.replace(/[^a-zA-Z0-9\s_-]/g, '').trim().replace(/\s+/g, '_');
  const fileName = `Riwayat_${safeName}_${monthOnly}_${year}.xlsx`;
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName);
}

/**
 * Ekspor / Cetak PDF Landscape Kalender Absensi Portal Wali
 * (Kegiatan Pondok + Absensi Sekolah Jam 1-7) dengan tampilan seperti takziran.vercel.app
 */
export function exportWaliCalendarToPdf({
  nama,
  kelas,
  asrama,
  logs,
  types,
  kbmRecords,
  currentDate
}: ExportWaliCalendarOptions): void {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthStr = currentDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });

  const startStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  const endStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const monthLogs = logs.filter(l => {
    const tgl = String(l.tgl_melanggar || '').substring(0, 10);
    return tgl >= startStr && tgl <= endStr;
  });

  const kbmMap = new Map<string, KbmRecord>();
  (kbmRecords || []).forEach(r => {
    if (r.tgl >= startStr && r.tgl <= endStr) {
      kbmMap.set(`${r.tgl}_${r.jam_ke}`, r);
    }
  });

  const daysArray = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const d = new Date(year, month, day);
    return {
      day,
      dayName: INDO_DAY_NAMES[d.getDay()],
      isFriday: d.getDay() === 5
    };
  });

  const printWindow = window.open('', '_blank', 'width=1180,height=780');
  if (!printWindow) {
    alert('Jendela pop-up diblokir oleh browser. Izinkan pop-up untuk menyimpan PDF.');
    return;
  }

  let totalKegiatanAbsen = 0;
  const kegiatanRows = types.map((type, idx) => {
    let typeTotal = 0;
    const cells = daysArray.map(({ day }) => {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const found = monthLogs.find(l => {
        const matchesJenis = (l.jenis_id && l.jenis_id === type.id) || (l.master_jenis?.nama === type.nama);
        return matchesJenis && String(l.tgl_melanggar || '').substring(0, 10) === dateStr;
      });
      if (found) {
        typeTotal++;
        return `<td class="cell-x">X</td>`;
      }
      return `<td class="cell-empty"></td>`;
    }).join('');

    totalKegiatanAbsen += typeTotal;
    return `
      <tr class="${idx % 2 === 1 ? 'row-alt' : ''}">
        <td class="label-cell">${escapeHtml(type.nama)}</td>
        ${cells}
        <td class="total-cell">${typeTotal}</td>
      </tr>
    `;
  }).join('');

  let totalKbmH = 0;
  let totalKbmS = 0;
  let totalKbmI = 0;
  let totalKbmA = 0;

  const kbmRows = KBM_HOURS.map((hour, idx) => {
    let hourAlpha = 0;
    const cells = daysArray.map(({ day, isFriday }) => {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const rec = kbmMap.get(`${dateStr}_${hour}`);
      if (rec) {
        if (rec.status === 'H') {
          totalKbmH++;
          return `<td class="cell-h">H</td>`;
        }
        if (rec.status === 'S') {
          totalKbmS++;
          return `<td class="cell-s">S</td>`;
        }
        if (rec.status === 'I') {
          totalKbmI++;
          return `<td class="cell-i">I</td>`;
        }
        if (rec.status === 'A') {
          totalKbmA++;
          hourAlpha++;
          return `<td class="cell-x">A</td>`;
        }
      }
      return `<td class="${isFriday ? 'cell-friday' : 'cell-empty'}"></td>`;
    }).join('');

    return `
      <tr class="${idx % 2 === 1 ? 'row-alt' : ''}">
        <td class="label-cell label-kbm">Sekolah - Jam ke-${hour}</td>
        ${cells}
        <td class="total-cell">${hourAlpha}</td>
      </tr>
    `;
  }).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="utf-8">
      <title>Riwayat_${escapeHtml(nama.replace(/\s+/g, '_'))}_${escapeHtml(monthStr.replace(/\s+/g, '_'))}</title>
      <style>
        @page { size: A4 landscape; margin: 10mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; margin: 0; padding: 6px; }
        .header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 10px; border-bottom: 2px solid #1e293b; padding-bottom: 8px; gap: 12px; }
        h1 { margin: 0; font-size: 16px; color: #0f172a; }
        .meta { font-size: 11px; color: #475569; margin-top: 3px; }
        .legend { font-size: 9px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
        .legend-item { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; color: #334155; }
        .swatch { width: 12px; height: 12px; border-radius: 3px; display: inline-flex; align-items: center; justify-content: center; font-size: 8px; font-weight: 800; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9px; }
        th { background: #1e293b; color: #ffffff; padding: 4px 1px; font-weight: 700; border: 1px solid #334155; text-align: center; }
        th.friday { background: #be123c; color: #ffffff; }
        td { border: 1px solid #cbd5e1; height: 19px; text-align: center; padding: 1px; }
        .row-alt { background: #f8fafc; }
        .label-cell { text-align: left; padding: 2px 6px; font-weight: 600; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .label-kbm { color: #065f46; }
        .section-row td { background: #e2e8f0; color: #0f172a; font-weight: 800; text-align: left; padding: 3px 6px; font-size: 8.5px; letter-spacing: 0.05em; text-transform: uppercase; }
        .section-row.kbm td { background: #d1fae5; color: #065f46; }
        .cell-x { background: #f43f5e !important; color: #ffffff; font-weight: 800; }
        .cell-h { background: #ecfdf5 !important; color: #047857; font-weight: 700; }
        .cell-s { background: #fcd34d !important; color: #78350f; font-weight: 800; }
        .cell-i { background: #0ea5e9 !important; color: #ffffff; font-weight: 800; }
        .cell-friday { background: #fff1f2; }
        .total-cell { font-weight: 800; background: #f1f5f9; color: #0f172a; }
        .footer { margin-top: 10px; display: flex; justify-content: space-between; font-size: 9.5px; color: #475569; }
      </style>
    </head>
    <body>
      <div class="header">
        <div>
          <h1>Riwayat Absensi: ${escapeHtml(nama)}</h1>
          <div class="meta">
            <b>Bulan:</b> ${escapeHtml(monthStr)} &nbsp;|&nbsp; <b>Kelas:</b> ${escapeHtml(kelas || '-')} &nbsp;|&nbsp; <b>Asrama:</b> ${escapeHtml(asrama || '-')}
          </div>
        </div>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:#f43f5e;color:#fff;">X</span> Tidak Hadir Kegiatan</span>
          <span class="legend-item"><span class="swatch" style="background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;">H</span> Hadir Sekolah</span>
          <span class="legend-item"><span class="swatch" style="background:#fcd34d;color:#78350f;">S</span> Sakit</span>
          <span class="legend-item"><span class="swatch" style="background:#0ea5e9;color:#fff;">I</span> Izin</span>
          <span class="legend-item"><span class="swatch" style="background:#f43f5e;color:#fff;">A</span> Alpha Sekolah</span>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="text-align:left; padding-left:6px; width: 155px;">Kegiatan / Jam</th>
            ${daysArray.map(d => `
              <th class="${d.isFriday ? 'friday' : ''}">
                <div>${d.day}</div>
                <div style="font-size:7px; opacity:0.9;">${d.dayName}</div>
              </th>
            `).join('')}
            <th style="width: 34px;">Jml</th>
          </tr>
        </thead>
        <tbody>
          <tr class="section-row"><td colspan="${daysInMonth + 2}">Absensi Kegiatan Pondok</td></tr>
          ${kegiatanRows || `<tr><td colspan="${daysInMonth + 2}" style="color:#94a3b8;font-style:italic;">Belum ada daftar kegiatan untuk kategori santri ini.</td></tr>`}
          <tr class="section-row kbm"><td colspan="${daysInMonth + 2}">Absensi Sekolah / KBM (Jam ke-1 s/d Jam ke-7)</td></tr>
          ${kbmRows}
        </tbody>
      </table>

      <div class="footer">
        <div><b>Ringkasan:</b> Kegiatan Tidak Hadir: ${totalKegiatanAbsen} &nbsp;|&nbsp; Sekolah — Hadir: ${totalKbmH}, Sakit: ${totalKbmS}, Izin: ${totalKbmI}, Alpha: ${totalKbmA}</div>
        <div>PP Daruttauhid Al-'Alawiyyah Jepara &bull; Dicetak ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </div>

      <script>
        window.onload = function() {
          window.print();
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}
