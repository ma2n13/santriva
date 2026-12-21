import { KBM_DAYS, KBM_HOURS_DEF, type DayOfWeek, type JadwalSlot } from '../types/jadwal';
import { formatDateLongID } from './dateFormat';

export interface JurnalKelasPrintOptions {
  classes: string[]; // daftar kelas yang dicetak (mis. ['VII'] atau KBM_CLASSES)
  slots: JadwalSlot[];
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  modeTanggal: 'template' | 'dated';
  startDateIso?: string; // dipakai jika modeTanggal === 'dated'
  jumlahMinggu?: number; // 1..4 minggu (6 hari KBM per minggu = 3 hal F4/minggu)
}

interface DayEntry {
  kelas: string;
  hari: DayOfWeek;
  tanggalLabel: string;
  mingguKe?: number;
}

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jsDayToKbmDay(dayIdx: number): DayOfWeek | null {
  // 0=Ahad, 1=Senin, 2=Selasa, 3=Rabu, 4=Kamis, 5=Jumat(Libur), 6=Sabtu
  if (dayIdx === 6) return 'Sabtu';
  if (dayIdx === 0) return 'Ahad';
  if (dayIdx === 1) return 'Senin';
  if (dayIdx === 2) return 'Selasa';
  if (dayIdx === 3) return 'Rabu';
  if (dayIdx === 4) return 'Kamis';
  return null;
}

function buildDayEntriesForClass(
  kelas: string,
  modeTanggal: 'template' | 'dated',
  startDateIso?: string,
  jumlahMinggu = 1
): DayEntry[] {
  const weeks = Math.min(8, Math.max(1, jumlahMinggu));
  if (modeTanggal === 'template') {
    const entries: DayEntry[] = [];
    for (let w = 1; w <= weeks; w++) {
      KBM_DAYS.forEach(hari => {
        entries.push({
          kelas,
          hari,
          tanggalLabel: '.................................... 20....',
          mingguKe: weeks > 1 ? w : undefined
        });
      });
    }
    return entries;
  }

  // Mode tanggal otomatis (melompati hari Jumat libur mingguan)
  const targetTotalDays = weeks * 6;
  const cursor = startDateIso ? new Date(`${startDateIso}T00:00:00`) : new Date();
  if (isNaN(cursor.getTime())) {
    return buildDayEntriesForClass(kelas, 'template', undefined, weeks);
  }

  const entries: DayEntry[] = [];
  let guard = 0;
  while (entries.length < targetTotalDays && guard < 120) {
    guard++;
    const kbmDay = jsDayToKbmDay(cursor.getDay());
    if (kbmDay) {
      entries.push({
        kelas,
        hari: kbmDay,
        tanggalLabel: formatDateLongID(cursor)
      });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return entries;
}

function matchSlotClass(slotKelas: string, targetKelas: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/kelas|\s+/g, '');
  return norm(slotKelas) === norm(targetKelas);
}

function renderSingleDayBlock(
  entry: DayEntry,
  slots: JadwalSlot[],
  tahunAjaran: string,
  semester: string,
  position: 'top' | 'bottom'
): string {
  const daySlots = slots.filter(s => s.hari === entry.hari && matchSlotClass(s.kelas, entry.kelas));

  const rowsHtml = KBM_HOURS_DEF.map(hour => {
    const slot = daySlots.find(s => s.jam_ke === hour.jam_ke);
    return `
      <tr>
        <td class="col-jam">${hour.jam_ke}</td>
        <td class="col-waktu">${escapeHtml(hour.waktu)}</td>
        <td class="col-mapel">
          ${slot ? `<div class="mapel-name">${escapeHtml(slot.nama_mapel)}</div>` : '<span class="muted">-</span>'}
        </td>
        <td class="col-guru">
          ${slot ? `<div class="guru-name">${escapeHtml(slot.nama_guru)}</div>` : '<span class="muted">-</span>'}
        </td>
        <td class="col-materi">&nbsp;</td>
        <td class="col-absen">&nbsp;</td>
        <td class="col-paraf">&nbsp;</td>
      </tr>
    `;
  }).join('');

  return `
    <div class="day-block ${position === 'top' ? 'day-block-top' : 'day-block-bottom'}">
      <div class="day-header">
        <div class="day-brand">
          <div class="day-title">JURNAL MENGAJAR &amp; KEGIATAN KELAS</div>
          <div class="day-sub">MTs / MA Terpadu Daruttauhid Al-'Alawiyyah Jepara &bull; TA ${escapeHtml(tahunAjaran)} (${escapeHtml(semester)})</div>
        </div>
        <div class="day-meta">
          <span class="badge-kelas">KELAS ${escapeHtml(entry.kelas)}</span>
          <span class="badge-hari">${escapeHtml(entry.hari.toUpperCase())}</span>
        </div>
      </div>

      <div class="date-strip">
        <div>Hari / Tanggal : <strong>${escapeHtml(entry.hari)}, ${escapeHtml(entry.tanggalLabel)}</strong>${entry.mingguKe ? ` <span class="muted">(Pekan ke-${entry.mingguKe})</span>` : ''}</div>
        <div>H: ____ &nbsp; T: ____ &nbsp; S: ____ &nbsp; I: ____ &nbsp; A: ____</div>
      </div>

      <table class="jurnal-table">
        <thead>
          <tr>
            <th style="width:24px">Jam</th>
            <th style="width:66px">Waktu</th>
            <th style="width:128px">Mata Pelajaran</th>
            <th style="width:128px">Guru Pengampu</th>
            <th>Materi / Pokok Bahasan &amp; Tugas</th>
            <th style="width:58px">T/S/I/A</th>
            <th style="width:46px">Paraf</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div class="day-footer">
        <div class="catatan-box">
          <strong>Catatan / Kejadian Khusus:</strong>
        </div>
        <div class="sign-mini">
          <div>Ketua Kelas / Piket</div>
          <div class="sign-dot">( .......................... )</div>
        </div>
        <div class="sign-mini">
          <div>Mengetahui, Wali Kelas</div>
          <div class="sign-dot">( .......................... )</div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Mencetak Jurnal Kelas sesuai jadwal pelajaran pada kertas F4 (215mm × 330mm Portrait),
 * dengan tepat 2 hari pada setiap halaman F4.
 */
export function printJurnalKelasF4(options: JurnalKelasPrintOptions): void {
  const {
    classes,
    slots,
    tahunAjaran,
    semester,
    modeTanggal,
    startDateIso,
    jumlahMinggu = 1
  } = options;

  if (!classes || classes.length === 0) {
    alert('Pilih minimal satu kelas terlebih dahulu.');
    return;
  }

  const allPagesHtml: string[] = [];

  classes.forEach(kelas => {
    const entries = buildDayEntriesForClass(kelas, modeTanggal, startDateIso, jumlahMinggu);
    // Kelompokkan TEPAT 2 hari per halaman F4
    for (let i = 0; i < entries.length; i += 2) {
      const topEntry = entries[i];
      const bottomEntry = entries[i + 1];
      allPagesHtml.push(`
        <section class="f4-page">
          ${renderSingleDayBlock(topEntry, slots, tahunAjaran, semester, 'top')}
          ${
            bottomEntry
              ? `<div class="cut-divider"></div>${renderSingleDayBlock(bottomEntry, slots, tahunAjaran, semester, 'bottom')}`
              : ''
          }
        </section>
      `);
    }
  });

  const win = window.open('', '_blank', 'width=980,height=900');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup untuk mencetak Jurnal Kelas F4.');
    return;
  }

  const docTitle =
    classes.length === 1
      ? `Jurnal_Kelas_${classes[0].replace(/\s+/g, '_')}_F4_${semester}`
      : `Jurnal_Semua_Kelas_F4_${semester}`;

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page {
      size: 215mm 330mm;
      margin: 9mm 10mm 9mm 10mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #e2e8f0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #064e3b;
      color: #fff;
      padding: 10px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 2px 10px rgba(0,0,0,0.18);
    }
    .toolbar button {
      background: #f59e0b;
      color: #022c22;
      border: none;
      border-radius: 10px;
      padding: 7px 14px;
      font-weight: 800;
      font-size: 12px;
      cursor: pointer;
    }
    .f4-page {
      width: 195mm;
      min-height: 310mm;
      margin: 12px auto;
      background: #fff;
      padding: 4mm;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.14);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
    }
    .f4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .day-block {
      height: 147mm;
      display: flex;
      flex-direction: column;
      border: 1.5px solid #065f46;
      border-radius: 6px;
      padding: 3.5mm 4mm;
      overflow: hidden;
    }
    .cut-divider {
      border-top: 1px dashed #94a3b8;
      margin: 2.5mm 0;
    }
    .day-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #065f46;
      padding-bottom: 2mm;
      margin-bottom: 1.8mm;
    }
    .day-title {
      font-size: 11.5pt;
      font-weight: 900;
      color: #064e3b;
      letter-spacing: 0.02em;
    }
    .day-sub {
      font-size: 7.5pt;
      color: #475569;
      font-weight: 600;
    }
    .day-meta {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .badge-kelas {
      background: #064e3b;
      color: #fff;
      font-size: 8.5pt;
      font-weight: 800;
      padding: 2.5px 8px;
      border-radius: 5px;
    }
    .badge-hari {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
      font-size: 8.5pt;
      font-weight: 900;
      padding: 2px 8px;
      border-radius: 5px;
    }
    .date-strip {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.5pt;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 4px;
      padding: 1.4mm 2.5mm;
      margin-bottom: 2mm;
    }
    .jurnal-table {
      width: 100%;
      border-collapse: collapse;
      flex: 1;
      font-size: 8pt;
      table-layout: fixed;
    }
    .jurnal-table thead th {
      background: #065f46;
      color: #fff;
      font-weight: 800;
      padding: 1.6mm 1.2mm;
      border: 1px solid #064e3b;
      text-align: center;
      font-size: 7.5pt;
    }
    .jurnal-table tbody td {
      border: 1px solid #94a3b8;
      padding: 1.4mm 1.5mm;
      vertical-align: middle;
      height: 13.5mm;
    }
    .jurnal-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .col-jam { text-align: center; font-weight: 900; color: #064e3b; }
    .col-waktu { text-align: center; font-size: 7pt; color: #475569; font-weight: 600; }
    .mapel-name { font-weight: 800; color: #0f172a; font-size: 8pt; line-height: 1.2; }
    .guru-name { font-weight: 600; color: #334155; font-size: 7.3pt; line-height: 1.2; }
    .muted { color: #94a3b8; font-size: 7.5pt; }
    .day-footer {
      display: grid;
      grid-template-columns: 1fr 125px 125px;
      gap: 6px;
      margin-top: 2mm;
      padding-top: 1.5mm;
      border-top: 1px solid #cbd5e1;
      font-size: 7.5pt;
    }
    .catatan-box {
      border: 1px dashed #cbd5e1;
      border-radius: 4px;
      padding: 1.5mm 2mm;
      min-height: 14mm;
      color: #475569;
    }
    .sign-mini {
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 14mm;
      font-weight: 600;
      color: #334155;
    }
    .sign-dot {
      font-weight: 700;
      color: #0f172a;
    }
    @media print {
      body { background: #fff; }
      .toolbar { display: none !important; }
      .f4-page {
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Pratinjau Cetak Jurnal Kelas — Kertas F4 (215 × 330 mm) • 2 Hari per Halaman • Total ${allPagesHtml.length} Halaman</span>
    <button type="button" onclick="window.print()">Cetak / Simpan PDF (F4)</button>
  </div>
  ${allPagesHtml.join('')}
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
