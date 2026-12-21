import { formatDateLongID, formatDateShortID, formatDateTimeShortID } from './dateFormat';
import { formatSantriName } from './nameFormat';
import {
  KBM_HOURS,
  type KbmRecord,
  type KbmMonthlyStudentRecap,
  type KbmStatus
} from '../services/kbmAbsensiService';
import type { Santri } from '../types';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openStyledPrintWindow(title: string, bodyHtml: string, landscape = false) {
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak PDF.');
    return;
  }

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page {
      size: A4 ${landscape ? 'landscape' : 'portrait'};
      margin: 12mm 11mm 14mm 11mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #fff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 3px solid #065f46;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand-badge {
      width: 44px; height: 44px; border-radius: 12px;
      background: linear-gradient(135deg, #064e3b, #059669);
      color: #fde68a; font-weight: 900; font-size: 18px;
      display: flex; align-items: center; justify-content: center;
    }
    .brand h1 { margin: 0; font-size: 16px; font-weight: 900; color: #064e3b; letter-spacing: -0.01em; }
    .brand p { margin: 2px 0 0; font-size: 11px; color: #475569; font-weight: 600; }
    .meta-box {
      text-align: right; font-size: 10.5px; color: #334155;
      background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px;
      padding: 6px 10px; line-height: 1.45;
    }
    .meta-box strong { color: #065f46; }
    .kpi-grid {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 12px;
    }
    .kpi {
      border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; background: #f8fafc;
    }
    .kpi-label { font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 16px; font-weight: 900; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    thead th {
      background: #064e3b; color: #ffffff; font-weight: 800;
      padding: 6px 5px; border: 1px solid #065f46; text-align: center;
    }
    thead th.left { text-align: left; padding-left: 8px; }
    tbody td {
      padding: 5px; border: 1px solid #e2e8f0; vertical-align: middle; text-align: center;
    }
    tbody td.left { text-align: left; padding-left: 8px; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    .pill {
      display: inline-block; min-width: 20px; padding: 2px 5px; border-radius: 6px;
      font-weight: 800; font-size: 9.5px; line-height: 1.2;
    }
    .st-H { background: #d1fae5; color: #065f46; }
    .st-T { background: #ede9fe; color: #5b21b6; }
    .st-S { background: #fef3c7; color: #92400e; }
    .st-I { background: #e0f2fe; color: #075985; }
    .st-A { background: #ffe4e6; color: #be123c; }
    .bar-wrap { width: 64px; height: 6px; background: #e2e8f0; border-radius: 999px; overflow: hidden; display: inline-block; vertical-align: middle; margin-left: 4px; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .legend {
      margin-top: 10px; display: flex; flex-wrap: wrap; justify-content: space-between;
      align-items: center; font-size: 9.5px; color: #475569; gap: 8px;
      background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 6px 10px;
    }
    .footer-sign {
      margin-top: 20px; display: flex; justify-content: space-between;
      font-size: 10.5px; page-break-inside: avoid;
    }
    .sign-box { text-align: center; width: 210px; }
    .sign-line { margin-top: 46px; border-bottom: 1px solid #334155; padding-bottom: 2px; font-weight: 700; }
  </style>
</head>
<body>
  ${bodyHtml}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function printKbmDailyPdf(params: {
  selectedDate: string;
  selectedKelas: string;
  students: Santri[];
  attendanceRecords: Record<string, KbmRecord>;
  activeHours: number[];
  inputterSummary: string;
}) {
  const { selectedDate, selectedKelas, students, attendanceRecords, activeHours, inputterSummary } = params;
  const dateLong = formatDateLongID(selectedDate, { withWeekday: true });
  const printedAt = formatDateTimeShortID(new Date());

  let totalH = 0, totalT = 0, totalS = 0, totalI = 0, totalA = 0;

  const rowsHtml = students.map((s, idx) => {
    let h = 0, t = 0, sa = 0, iz = 0, a = 0;
    const hourCells = KBM_HOURS.map(jam => {
      if (!activeHours.includes(jam)) return '<td style="color:#cbd5e1">-</td>';
      const rec = attendanceRecords[`${selectedDate}_${s.id}_${jam}`];
      const st: KbmStatus = rec?.status || 'H';
      if (st === 'H') { h++; totalH++; }
      else if (st === 'T') { t++; totalT++; }
      else if (st === 'S') { sa++; totalS++; }
      else if (st === 'I') { iz++; totalI++; }
      else if (st === 'A') { a++; totalA++; }
      return `<td><span class="pill st-${st}">${st}</span></td>`;
    }).join('');

    return `<tr>
      <td>${idx + 1}</td>
      <td class="left"><strong>${escapeHtml(formatSantriName(s.nama_lengkap))}</strong></td>
      <td>${escapeHtml(s.kelas || '-')}</td>
      ${hourCells}
      <td><strong>${h}</strong>H ${t ? `${t}T ` : ''}${sa ? `${sa}S ` : ''}${iz ? `${iz}I ` : ''}${a ? `<span style="color:#be123c">${a}A</span>` : ''}</td>
    </tr>`;
  }).join('');

  const body = `
    <div class="header">
      <div class="brand">
        <div class="brand-badge">DT</div>
        <div>
          <h1>PRESENSI HARIAN KBM KELAS</h1>
          <p>Pondok Pesantren &amp; Madrasah Terpadu Daruttauhid Al-'Alawiyyah Jepara</p>
        </div>
      </div>
      <div class="meta-box">
        <div>Tanggal: <strong>${escapeHtml(dateLong)}</strong></div>
        <div>Kelas: <strong>${escapeHtml(selectedKelas === 'all' ? 'Semua Kelas (7–12)' : selectedKelas)}</strong></div>
        <div>Penginput: <strong>${escapeHtml(inputterSummary || '-')}</strong></div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Total Santri</div><div class="kpi-val">${students.length}</div></div>
      <div class="kpi"><div class="kpi-label">Hadir / Terlambat</div><div class="kpi-val" style="color:#065f46">${totalH} H / ${totalT} T</div></div>
      <div class="kpi"><div class="kpi-label">Sakit / Izin</div><div class="kpi-val" style="color:#92400e">${totalS} S / ${totalI} I</div></div>
      <div class="kpi"><div class="kpi-label">Alpha</div><div class="kpi-val" style="color:#be123c">${totalA} A</div></div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:28px">No</th>
          <th class="left">Nama Santri</th>
          <th style="width:95px">Kelas</th>
          ${KBM_HOURS.map(j => `<th style="width:32px">J${j}</th>`).join('')}
          <th style="width:100px">Ringkasan</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="legend">
      <div><strong>Keterangan:</strong> <span class="pill st-H">H</span> Hadir Tepat Waktu &nbsp; <span class="pill st-T">T</span> Terlambat &nbsp; <span class="pill st-S">S</span> Sakit &nbsp; <span class="pill st-I">I</span> Izin &nbsp; <span class="pill st-A">A</span> Alpha</div>
      <div>Dicetak: ${escapeHtml(printedAt)}</div>
    </div>

    <div class="footer-sign">
      <div class="sign-box">
        <div>Mengetahui,<br/>Waka Kurikulum / BK</div>
        <div class="sign-line">( ....................................... )</div>
      </div>
      <div class="sign-box">
        <div>Jepara, ${escapeHtml(formatDateLongID(selectedDate))}<br/>Petugas / Guru Penginput</div>
        <div class="sign-line">${escapeHtml(inputterSummary || '( ....................................... )')}</div>
      </div>
    </div>
  `;

  openStyledPrintWindow(`Presensi_Harian_KBM_${formatDateShortID(selectedDate).replace(/\//g, '-')}`, body, false);
}

export function printKbmMonthlyRecapPdf(params: {
  monthName: string;
  year: number;
  selectedKelas: string;
  recaps: KbmMonthlyStudentRecap[];
  totalActiveDays: number;
  totalEffectiveHours: number;
  holidaysCount: number;
  includeSickAndPermitAsAbsent: boolean;
}) {
  const {
    monthName, year, selectedKelas, recaps,
    totalActiveDays, totalEffectiveHours, holidaysCount, includeSickAndPermitAsAbsent
  } = params;
  const printedAt = formatDateTimeShortID(new Date());
  const avgPct = recaps.length > 0
    ? Math.round(recaps.reduce((acc, r) => acc + r.persentase_kehadiran, 0) / recaps.length)
    : 0;

  const rowsHtml = recaps.map((item, idx) => {
    const pct = item.persentase_kehadiran;
    const fillColor = pct >= 85 ? '#059669' : pct >= 75 ? '#d97706' : '#e11d48';
    return `<tr>
      <td>${idx + 1}</td>
      <td class="left"><strong>${escapeHtml(formatSantriName(item.nama_lengkap))}</strong></td>
      <td>${escapeHtml(item.kelas_utama)}</td>
      <td><span class="pill st-H">${item.hadir}</span></td>
      <td><span class="pill st-T">${item.terlambat || 0}</span></td>
      <td><span class="pill st-S">${item.sakit}</span></td>
      <td><span class="pill st-I">${item.izin}</span></td>
      <td><span class="pill st-A">${item.alpha}</span></td>
      <td>
        <strong>${pct}%</strong>
        <span class="bar-wrap"><span class="bar-fill" style="width:${pct}%;background:${fillColor}"></span></span>
      </td>
      <td>${escapeHtml(item.status_evaluasi)}</td>
    </tr>`;
  }).join('');

  const body = `
    <div class="header">
      <div class="brand">
        <div class="brand-badge">DT</div>
        <div>
          <h1>REKAPITULASI BULANAN ABSENSI KBM</h1>
          <p>Pondok Pesantren &amp; Madrasah Terpadu Daruttauhid Al-'Alawiyyah Jepara</p>
        </div>
      </div>
      <div class="meta-box">
        <div>Periode: <strong>${escapeHtml(monthName)} ${year}</strong></div>
        <div>Kelas: <strong>${escapeHtml(selectedKelas === 'all' ? 'Semua Kelas (7–12)' : selectedKelas)}</strong></div>
        <div>Mode Hitung: <strong>${includeSickAndPermitAsAbsent ? 'Ketat (S & I mengurangi)' : 'Standar (Alpha mengurangi)'}</strong></div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Hari KBM Efektif</div><div class="kpi-val">${totalActiveDays} Hari</div></div>
      <div class="kpi"><div class="kpi-label">Jam Wajib KBM</div><div class="kpi-val">${totalEffectiveHours} Jam</div></div>
      <div class="kpi"><div class="kpi-label">Rata-rata Kehadiran</div><div class="kpi-val" style="color:#065f46">${avgPct}%</div></div>
      <div class="kpi"><div class="kpi-label">Santri / Libur</div><div class="kpi-val">${recaps.length} / ${holidaysCount} Hr</div></div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width:28px">No</th>
          <th class="left">Nama Santri</th>
          <th style="width:95px">Kelas</th>
          <th style="width:42px">H</th>
          <th style="width:42px">T</th>
          <th style="width:42px">S</th>
          <th style="width:42px">I</th>
          <th style="width:42px">A</th>
          <th style="width:110px">Kehadiran</th>
          <th style="width:76px">Evaluasi</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="legend">
      <div><strong>Keterangan Jam Pelajaran:</strong> H = Hadir Tepat Waktu &bull; T = Terlambat &bull; S = Sakit &bull; I = Izin &bull; A = Alpha</div>
      <div>Dicetak: ${escapeHtml(printedAt)}</div>
    </div>

    <div class="footer-sign">
      <div class="sign-box">
        <div>Mengetahui,<br/>Kepala Madrasah</div>
        <div class="sign-line">( ....................................... )</div>
      </div>
      <div class="sign-box">
        <div>Jepara, ${escapeHtml(formatDateLongID(new Date()))}<br/>Waka Kurikulum / Petugas Absen</div>
        <div class="sign-line">( ....................................... )</div>
      </div>
    </div>
  `;

  openStyledPrintWindow(`Rekap_Bulanan_KBM_${monthName}_${year}`, body, false);
}
