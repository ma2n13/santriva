import type ExcelJS from 'exceljs';
import { 
  type JadwalSlot, 
  type MasterGuru, 
  type DayOfWeek,
  KBM_CLASSES,
  KBM_HOURS_DEF 
} from '../types/jadwal';
import { escapeHtml } from '../utils/security';

const GREEN_HEADER = 'FF009944'; // Warna hijau tua khas Daruttauhid
const GREEN_KBM_BERSAMA = 'FF92D050'; // Warna hijau muda KBM Bersama
const GRAY_BORDER = 'FF000000'; // Border hitam tipis
const SOFT_GRAY = 'FFF2F2F2';

/**
 * Ekspor Jadwal Pelajaran Resmi ke Excel (.xlsx) dengan Format, Warna, Font & Layout Persis Dokumen Asli Daruttauhid
 */
export async function exportJadwalToExcelOfficial(
  slots: JadwalSlot[],
  _teachers?: MasterGuru[],
  tahunAjaran = '2026/2027'
): Promise<void> {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([
    import('exceljs'),
    import('file-saver')
  ]);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Santriva - MTs-MA Terpadu Daruttauhid';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Jadwal Pelajaran', {
    pageSetup: { orientation: 'landscape', paperSize: 9 } // A4 Landscape
  });

  // Atur lebar kolom: Col 1: Waktu (14), Col 2-8: Kelas (7.5), Col 9: Gap (2.5), Col 10-16: Kelas (7.5), Col 17: Ket (30)
  ws.columns = [
    { key: 'waktu', width: 14 },
    { key: 'c1', width: 7.5 },
    { key: 'c2', width: 7.5 },
    { key: 'c3', width: 7.5 },
    { key: 'c4', width: 7.5 },
    { key: 'c5', width: 7.5 },
    { key: 'c6', width: 7.5 },
    { key: 'c7', width: 7.5 },
    { key: 'gap', width: 3 },
    { key: 'd1', width: 7.5 },
    { key: 'd2', width: 7.5 },
    { key: 'd3', width: 7.5 },
    { key: 'd4', width: 7.5 },
    { key: 'd5', width: 7.5 },
    { key: 'd6', width: 7.5 },
    { key: 'd7', width: 7.5 },
    { key: 'ket', width: 32 }
  ];

  let currentRow = 1;

  // 1. BANNER UTAMA (Hijau Tua, Teks Putih Bold)
  const titleRow1 = ws.getRow(currentRow++);
  titleRow1.height = 24;
  titleRow1.getCell(1).value = 'JADWAL PELAJARAN MTs-MA. TERPADU DARUTTAUHID';
  ws.mergeCells(`A${currentRow - 1}:P${currentRow - 1}`);
  applyHeaderStyle(titleRow1.getCell(1), 13);

  const titleRow2 = ws.getRow(currentRow++);
  titleRow2.height = 20;
  titleRow2.getCell(1).value = `Tahun Ajaran ${tahunAjaran}`;
  ws.mergeCells(`A${currentRow - 1}:P${currentRow - 1}`);
  applyHeaderStyle(titleRow2.getCell(1), 11);

  currentRow++; // Gap row

  // Slot lookup map
  const slotMap = new Map<string, JadwalSlot>();
  slots.forEach(s => slotMap.set(`${s.hari}_${s.jam_ke}_${s.kelas}`, s));

  // Pasangan 2 hari per blok
  const dayPairs: [DayOfWeek, DayOfWeek, string, string][] = [
    ['Sabtu', 'Ahad', 'Warna hijau menunjukkan kelas A dan B KBM bersama.', ''],
    ['Senin', 'Selasa', 'Kepala MA Terpadu Daruttauhid', 'Ustadz Kamal Muqoddas, S.S., S.Pd.'],
    ['Rabu', 'Kamis', 'Kepala MTs Terpadu Daruttauhid', 'Ustadz Muhammad Zaenal Mabrur, S.M.']
  ];

  dayPairs.forEach(([day1, day2, note1, note2]) => {
    // Header Baris 1: WAKTU | NAMA HARI 1 (Merged 7 Kelas) | [gap] | NAMA HARI 2 (Merged 7 Kelas) | KETERANGAN
    const dayHeaderRow = ws.getRow(currentRow++);
    dayHeaderRow.height = 22;

    dayHeaderRow.getCell(1).value = 'WAKTU';
    applyBorder(dayHeaderRow.getCell(1), true);
    dayHeaderRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    dayHeaderRow.getCell(1).font = { bold: true, size: 10, name: 'Arial' };

    dayHeaderRow.getCell(2).value = day1.toUpperCase();
    ws.mergeCells(`B${currentRow - 1}:H${currentRow - 1}`);
    applyDayHeaderStyle(dayHeaderRow.getCell(2));

    dayHeaderRow.getCell(10).value = day2.toUpperCase();
    ws.mergeCells(`J${currentRow - 1}:P${currentRow - 1}`);
    applyDayHeaderStyle(dayHeaderRow.getCell(10));

    if (note1) {
      dayHeaderRow.getCell(17).value = note1;
      dayHeaderRow.getCell(17).font = { italic: true, size: 9, name: 'Arial', bold: note1.includes('Kepala') };
    }

    // Header Baris 2: Subheader Kelas (VII s.d. XII)
    const classRow = ws.getRow(currentRow++);
    classRow.height = 19;
    classRow.getCell(1).value = '';
    applyBorder(classRow.getCell(1), false);

    KBM_CLASSES.forEach((cls, idx) => {
      const c1 = classRow.getCell(2 + idx);
      c1.value = cls;
      applyClassHeaderStyle(c1);

      const c2 = classRow.getCell(10 + idx);
      c2.value = cls;
      applyClassHeaderStyle(c2);
    });

    if (note2) {
      classRow.getCell(17).value = note2;
      classRow.getCell(17).font = { bold: true, size: 9, name: 'Arial' };
    }

    // Baris Jam 1 - 4
    for (let j = 1; j <= 4; j++) {
      const hDef = KBM_HOURS_DEF[j - 1];
      const row = ws.getRow(currentRow++);
      row.height = 19;

      row.getCell(1).value = hDef.waktu;
      applyBorder(row.getCell(1), false);
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(1).font = { size: 9, name: 'Arial' };

      // Day 1 cells
      KBM_CLASSES.forEach((cls, idx) => {
        const cell = row.getCell(2 + idx);
        const slot = slotMap.get(`${day1}_${j}_${cls}`);
        fillScheduleCell(cell, slot);
      });

      // Day 2 cells
      KBM_CLASSES.forEach((cls, idx) => {
        const cell = row.getCell(10 + idx);
        const slot = slotMap.get(`${day2}_${j}_${cls}`);
        fillScheduleCell(cell, slot);
      });
    }

    // Baris ISTIRAHAT
    const breakRow = ws.getRow(currentRow++);
    breakRow.height = 18;
    breakRow.getCell(1).value = '09.55-10.15';
    applyBorder(breakRow.getCell(1), false);
    breakRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    breakRow.getCell(1).font = { size: 9, name: 'Arial', bold: true };

    breakRow.getCell(2).value = 'ISTIRAHAT';
    ws.mergeCells(`B${currentRow - 1}:H${currentRow - 1}`);
    applyCenterBanner(breakRow.getCell(2));

    breakRow.getCell(10).value = 'ISTIRAHAT';
    ws.mergeCells(`J${currentRow - 1}:P${currentRow - 1}`);
    applyCenterBanner(breakRow.getCell(10));

    // Baris Jam 5 - 7
    for (let j = 5; j <= 7; j++) {
      const hDef = KBM_HOURS_DEF[j - 1];
      const row = ws.getRow(currentRow++);
      row.height = 19;

      row.getCell(1).value = hDef.waktu;
      applyBorder(row.getCell(1), false);
      row.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
      row.getCell(1).font = { size: 9, name: 'Arial' };

      // Day 1 cells
      KBM_CLASSES.forEach((cls, idx) => {
        const cell = row.getCell(2 + idx);
        const slot = slotMap.get(`${day1}_${j}_${cls}`);
        fillScheduleCell(cell, slot);
      });

      // Day 2 cells
      KBM_CLASSES.forEach((cls, idx) => {
        const cell = row.getCell(10 + idx);
        const slot = slotMap.get(`${day2}_${j}_${cls}`);
        fillScheduleCell(cell, slot);
      });
    }

    // Baris DHUHUR BERJAMAAH
    const dhuhurRow = ws.getRow(currentRow++);
    dhuhurRow.height = 18;
    dhuhurRow.getCell(1).value = '';
    applyBorder(dhuhurRow.getCell(1), false);

    dhuhurRow.getCell(2).value = 'DHUHUR BERJAMAAH';
    ws.mergeCells(`B${currentRow - 1}:H${currentRow - 1}`);
    applyCenterBanner(dhuhurRow.getCell(2));

    dhuhurRow.getCell(10).value = 'DHUHUR BERJAMAAH';
    ws.mergeCells(`J${currentRow - 1}:P${currentRow - 1}`);
    applyCenterBanner(dhuhurRow.getCell(10));

    currentRow++; // Gap antar hari
  });

  // Tulis Buffer dan Simpan File
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, `JADWAL_PELAJARAN_MTS_MA_DARUTTAUHID_${tahunAjaran.replace('/', '-')}.xlsx`);
}

function applyHeaderStyle(cell: ExcelJS.Cell, fontSize = 12) {
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: GREEN_HEADER }
  };
  cell.font = {
    name: 'Arial',
    size: fontSize,
    bold: true,
    color: { argb: 'FFFFFFFF' }
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
}

function applyDayHeaderStyle(cell: ExcelJS.Cell) {
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: GREEN_HEADER }
  };
  cell.font = {
    name: 'Arial',
    size: 11,
    bold: true,
    color: { argb: 'FFFFFFFF' }
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  applyBorder(cell, true);
}

function applyClassHeaderStyle(cell: ExcelJS.Cell) {
  cell.font = {
    name: 'Arial',
    size: 9.5,
    bold: true,
    color: { argb: 'FF000000' }
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  applyBorder(cell, true);
}

function applyCenterBanner(cell: ExcelJS.Cell) {
  cell.font = {
    name: 'Arial',
    size: 9.5,
    bold: true,
    color: { argb: 'FF000000' }
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  cell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: SOFT_GRAY }
  };
  applyBorder(cell, true);
}

function fillScheduleCell(cell: ExcelJS.Cell, slot?: JadwalSlot) {
  cell.value = slot ? slot.kode_slot : '';
  cell.font = {
    name: 'Arial',
    size: 9.5,
    bold: true,
    color: { argb: 'FF000000' }
  };
  cell.alignment = { vertical: 'middle', horizontal: 'center' };
  applyBorder(cell, true);

  // Jika KBM Bersama (Kelas Paralel IX A & IX B)
  if (slot && slot.is_kbm_bersama) {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: GREEN_KBM_BERSAMA }
    };
  }
}

function applyBorder(cell: ExcelJS.Cell, _full = true) {
  cell.border = {
    top: { style: 'thin', color: { argb: GRAY_BORDER } },
    left: { style: 'thin', color: { argb: GRAY_BORDER } },
    bottom: { style: 'thin', color: { argb: GRAY_BORDER } },
    right: { style: 'thin', color: { argb: GRAY_BORDER } }
  };
}

/**
 * Ekspor Jadwal Pelajaran Resmi ke PDF dengan Tampilan dan Layout 100% Persis Gambar Asli
 * Menggunakan High-Definition Print Engine (A4 Landscape, Vector Sharp, Cetak Langsung / Unduh PDF)
 */
export function exportJadwalToPdfOfficial(
  slots: JadwalSlot[],
  _teachers?: MasterGuru[],
  tahunAjaran = '2026/2027'
): void {
  const slotMap = new Map<string, JadwalSlot>();
  slots.forEach(s => slotMap.set(`${s.hari}_${s.jam_ke}_${s.kelas}`, s));

  const dayPairs: [DayOfWeek, DayOfWeek, string, string][] = [
    ['Sabtu', 'Ahad', 'Warna hijau menunjukkan kelas A dan B KBM bersama.', ''],
    ['Senin', 'Selasa', 'Kepala MA Terpadu Daruttauhid', 'Ustadz Kamal Muqoddas, S.S., S.Pd.'],
    ['Rabu', 'Kamis', 'Kepala MTs Terpadu Daruttauhid', 'Ustadz Muhammad Zaenal Mabrur, S.M.']
  ];

  const htmlContent = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Jadwal Pelajaran MTs-MA Terpadu Daruttauhid - ${tahunAjaran}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 8mm 6mm 8mm 6mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: Arial, Helvetica, sans-serif;
    }
    body {
      background: #fff;
      color: #000;
      font-size: 11px;
      padding: 4px;
    }
    .main-title {
      background-color: #009944;
      color: #ffffff;
      text-align: center;
      padding: 5px 0;
      font-weight: bold;
      border: 1px solid #000;
      border-bottom: none;
    }
    .main-title h1 {
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.5px;
    }
    .main-title h2 {
      font-size: 11px;
      font-weight: bold;
      margin-top: 1px;
    }
    .grid-container {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
    }
    .grid-container th, .grid-container td {
      border: 1px solid #000;
      text-align: center;
      vertical-align: middle;
      padding: 3px 2px;
      font-size: 10px;
    }
    .day-header {
      background-color: #009944;
      color: #ffffff;
      font-weight: bold;
      font-size: 12px;
      letter-spacing: 1px;
    }
    .class-header {
      font-weight: bold;
      font-size: 10.5px;
      background-color: #ffffff;
    }
    .time-cell {
      font-size: 9px;
      font-weight: bold;
      white-space: nowrap;
      width: 82px;
      background-color: #ffffff;
    }
    .gap-col {
      width: 6px;
      border-top: none !important;
      border-bottom: none !important;
      background: transparent;
    }
    .kbm-bersama {
      background-color: #92D050 !important;
      font-weight: bold;
    }
    .banner-row {
      background-color: #ffffff;
      font-weight: bold;
      letter-spacing: 2px;
      font-size: 9.5px;
      padding: 3px 0;
    }
    .note-cell {
      text-align: left;
      font-size: 8.5px;
      padding-left: 6px;
      border: none !important;
      vertical-align: top;
      width: 170px;
    }
    .signature-title {
      font-weight: bold;
      font-size: 9px;
      margin-top: 2px;
    }
    .signature-name {
      font-weight: bold;
      font-size: 9px;
      margin-top: 25px;
    }
    @media print {
      body {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  <div class="main-title">
    <h1>JADWAL PELAJARAN MTs-MA. TERPADU DARUTTAUHID</h1>
    <h2>Tahun Ajaran ${escapeHtml(tahunAjaran)}</h2>
  </div>

  <table class="grid-container">
    ${dayPairs.map(([d1, d2, n1, n2], pairIdx) => `
      <!-- DAY HEADER -->
      <tr>
        <th class="time-cell" rowspan="2">WAKTU</th>
        <th class="day-header" colspan="7">${escapeHtml(d1.toUpperCase())}</th>
        <th class="gap-col" rowspan="11"></th>
        <th class="day-header" colspan="7">${escapeHtml(d2.toUpperCase())}</th>
        <th class="note-cell" rowspan="10">
          ${pairIdx === 0 ? `<div style="font-size:8.5px; margin-top:2px;">${escapeHtml(n1)}</div>` : ''}
          ${pairIdx > 0 ? `
            <div class="signature-title">${escapeHtml(n1)}</div>
            <div class="signature-name">${escapeHtml(n2)}</div>
          ` : ''}
        </th>
      </tr>
      <tr>
        ${KBM_CLASSES.map(c => `<th class="class-header">${escapeHtml(c)}</th>`).join('')}
        ${KBM_CLASSES.map(c => `<th class="class-header">${escapeHtml(c)}</th>`).join('')}
      </tr>

      <!-- JAM 1 - 4 -->
      ${[1, 2, 3, 4].map(j => {
        const hDef = KBM_HOURS_DEF[j - 1];
        return `
          <tr>
            <td class="time-cell">${escapeHtml(hDef.waktu)}</td>
            ${KBM_CLASSES.map(c => {
              const s = slotMap.get(`${d1}_${j}_${c}`);
              const isGreen = s && s.is_kbm_bersama;
              return `<td class="${isGreen ? 'kbm-bersama' : ''}"><strong>${s ? escapeHtml(s.kode_slot) : ''}</strong></td>`;
            }).join('')}
            ${KBM_CLASSES.map(c => {
              const s = slotMap.get(`${d2}_${j}_${c}`);
              const isGreen = s && s.is_kbm_bersama;
              return `<td class="${isGreen ? 'kbm-bersama' : ''}"><strong>${s ? escapeHtml(s.kode_slot) : ''}</strong></td>`;
            }).join('')}
          </tr>
        `;
      }).join('')}

      <!-- ISTIRAHAT -->
      <tr>
        <td class="time-cell">09.55-10.15</td>
        <td class="banner-row" colspan="7">ISTIRAHAT</td>
        <td class="banner-row" colspan="7">ISTIRAHAT</td>
      </tr>

      <!-- JAM 5 - 7 -->
      ${[5, 6, 7].map(j => {
        const hDef = KBM_HOURS_DEF[j - 1];
        return `
          <tr>
            <td class="time-cell">${escapeHtml(hDef.waktu)}</td>
            ${KBM_CLASSES.map(c => {
              const s = slotMap.get(`${d1}_${j}_${c}`);
              const isGreen = s && s.is_kbm_bersama;
              return `<td class="${isGreen ? 'kbm-bersama' : ''}"><strong>${s ? escapeHtml(s.kode_slot) : ''}</strong></td>`;
            }).join('')}
            ${KBM_CLASSES.map(c => {
              const s = slotMap.get(`${d2}_${j}_${c}`);
              const isGreen = s && s.is_kbm_bersama;
              return `<td class="${isGreen ? 'kbm-bersama' : ''}"><strong>${s ? escapeHtml(s.kode_slot) : ''}</strong></td>`;
            }).join('')}
          </tr>
        `;
      }).join('')}

      <!-- DHUHUR BERJAMAAH -->
      <tr>
        <td class="time-cell" style="font-size:7.5px;">12.15-Selesai</td>
        <td class="banner-row" colspan="7">DHUHUR BERJAMAAH</td>
        <td class="banner-row" colspan="7">DHUHUR BERJAMAAH</td>
      </tr>
      <tr style="height: 6px;"><td colspan="17" style="border:none; height:6px;"></td></tr>
    `).join('')}
  </table>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 300);
    };
  </script>
</body>
</html>
  `;

  const printWindow = window.open('', '_blank');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  } else {
    alert('Pop-up terblokir oleh browser. Harap izinkan pop-up untuk mencetak atau mengunduh PDF.');
  }
}
