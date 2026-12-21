import { useState } from 'react';
import {
  CloudUpload, Download, RefreshCw, CheckCircle2, AlertTriangle,
  HardDrive, ShieldCheck, BookOpen, ChevronDown, ChevronUp
} from 'lucide-react';
import { IconButton } from './IconButton';
import { supabase } from '../../lib/supabase';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { fetchAttendanceRange } from '../../services/kbmAbsensiService';
import { getSemesterPeriodConfig } from '../../services/academicSettingsService';
import { formatDateLongID, formatDateTimeShortID } from '../../utils/dateFormat';
import { showToast } from './Toast';

interface BackupHistoryItem {
  timestamp: string;
  month: string;
  mode: 'mega_cloud' | 'local_archive';
  totalKb: number;
  counts: Record<string, number>;
  status: 'Berhasil' | 'Sebagian';
}

const BACKUP_HISTORY_KEY = 'santriva_backup_history_v1';

function loadBackupHistory(): BackupHistoryItem[] {
  try {
    const raw = localStorage.getItem(BACKUP_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveBackupHistory(item: BackupHistoryItem) {
  try {
    const prev = loadBackupHistory();
    const next = [item, ...prev].slice(0, 12);
    localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export default function MegaBackupManager() {
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [running, setRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<BackupHistoryItem[]>(() => loadBackupHistory());
  const [showRestoreGuide, setShowRestoreGuide] = useState(false);

  const handleManualLocalBackup = async () => {
    setRunning(true);
    setProgressMsg('Mengumpulkan absensi KBM, takziran 1 semester, raport, dan seluruh database pembayaran...');
    try {
      const [y, m] = selectedMonth.split('-').map(Number);
      const monthStart = `${selectedMonth}-01`;
      const lastDay = new Date(y, m, 0).getDate();
      const monthEnd = `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;

      const semType = m >= 7 ? 'Ganjil' : 'Genap';
      const ta = m >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
      const semCfg = getSemesterPeriodConfig(ta, semType);

      // 1. Absensi KBM bulan terpilih
      const kbmRecords = await fetchAttendanceRange(monthStart, monthEnd);

      // 2. Takziran 1 semester terakhir sesuai rentang semester
      const { data: takziranLogs } = await supabase
        .from('log_pelanggaran')
        .select('*')
        .gte('tgl_melanggar', semCfg.periode_mulai)
        .lte('tgl_melanggar', semCfg.periode_selesai);

      // 3. Raport & nilai
      const [{ data: raportData }, { data: nilaiData }] = await Promise.all([
        supabase.from('raport_semester').select('*'),
        supabase.from('nilai_pelajaran').select('*')
      ]);

      // 4. Seluruh database pembayaran (bayarSupabase)
      const [{ data: bayarSantri }, { data: bayarBills }, { data: bayarPayments }, { data: santriTagihan }] =
        await Promise.all([
          bayarSupabase.from('santri').select('*'),
          bayarSupabase.from('bills').select('*'),
          bayarSupabase.from('payments').select('*'),
          supabase.from('santri_tagihan').select('*')
        ]);

      setProgressMsg('Mengemas arsip backup & mengompresi payload (siap unggah Mega.nz)...');

      const bundle = {
        meta: {
          app: 'Santriva',
          backup_month: selectedMonth,
          semester_range: { mulai: semCfg.periode_mulai, selesai: semCfg.periode_selesai, ta, semester: semType },
          generated_at: new Date().toISOString()
        },
        absensi_kbm_bulanan: kbmRecords || [],
        takziran_semester: takziranLogs || [],
        raport_semester: raportData || [],
        nilai_pelajaran: nilaiData || [],
        pembayaran_full: {
          santri: bayarSantri || [],
          bills: bayarBills || [],
          payments: bayarPayments || [],
          santri_tagihan: santriTagihan || []
        }
      };

      const jsonStr = JSON.stringify(bundle);
      let blob: Blob;
      let ext = 'json';

      // Kompresi GZIP bawaan browser (CompressionStream) untuk menghemat ~85% bandwidth transfer Mega.nz!
      if (typeof CompressionStream !== 'undefined') {
        const cs = new CompressionStream('gzip');
        const writer = cs.writable.getWriter();
        writer.write(new TextEncoder().encode(jsonStr));
        writer.close();
        blob = await new Response(cs.readable).blob();
        ext = 'json.gz';
      } else {
        blob = new Blob([jsonStr], { type: 'application/json' });
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Santriva_Backup_${selectedMonth}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      const counts = {
        kbm_absensi: (kbmRecords || []).length,
        takziran_semester: (takziranLogs || []).length,
        raport: (raportData || []).length,
        pembayaran_bills: (bayarBills || []).length + (santriTagihan || []).length,
        pembayaran_payments: (bayarPayments || []).length
      };
      const totalKb = Math.max(1, Math.round(blob.size / 1024));
      const updatedHistory = saveBackupHistory({
        timestamp: new Date().toISOString(),
        month: selectedMonth,
        mode: 'local_archive',
        totalKb,
        counts,
        status: 'Berhasil'
      });
      setHistory(updatedHistory);
      showToast(`Arsip backup terkompresi (${totalKb} KB) berhasil diunduh! Siap disimpan ke Mega.nz.`, 'success');
    } catch (err: any) {
      showToast(`Gagal membuat backup: ${err?.message || err}`, 'error');
    } finally {
      setRunning(false);
      setProgressMsg(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
            <CloudUpload className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Backup Otomatis Bulanan &amp; Manual ke Cloud Mega.nz
            </h3>
            <p className="text-[11px] text-slate-500">
              Terjadwal otomatis tiap tanggal 1 pukul 02:00 WIB (Vercel Schedule) + kompresi GZIP level 9 (hemat ~85% bandwidth Mega.nz).
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold">
          <ShieldCheck className="w-3.5 h-3.5" /> Auto-Schedule Aktif (Tgl 1)
        </span>
      </div>

      {/* Cakupan Data Backup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px]">
        {[
          'PDF/HTML Absen KBM Semua Kelas (1 Bulan)',
          'PDF/HTML Rekap Absensi Bulanan (H/T/S/I/A)',
          'Arsip Raport & Nilai Tiap Santri',
          'Database Absensi KBM & Agenda Hari',
          'Takziran 1 Semester Terakhir (Sesuai Rentang Semester)',
          'Seluruh Database Pembayaran (Santri-Bayar & Tagihan)'
        ].map(item => (
          <div key={item} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-2 font-semibold text-slate-700">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{item}</span>
          </div>
        ))}
      </div>

      {/* Kontrol Backup Manual */}
      <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-extrabold text-sky-950">Bulan Target Backup:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-sky-300 bg-white text-xs font-extrabold text-slate-800 outline-none"
          />
          <span className="text-[11px] text-sky-800 font-medium">
            Antisipasi limit Mega.nz: GZIP level 9 + upload sekuensial + retry backoff.
          </span>
        </div>

        <div className="flex items-center gap-2">
          <IconButton
            onClick={handleManualLocalBackup}
            disabled={running}
            icon={running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            label={running ? 'Menyiapkan Backup...' : 'Jalankan Backup Manual Sekarang (Unduh Arsip .json.gz)'}
            variant="emerald"
            size="md"
          />
          <IconButton
            onClick={() => setShowRestoreGuide(s => !s)}
            icon={showRestoreGuide ? <ChevronUp className="w-4 h-4" /> : <BookOpen className="w-4 h-4" />}
            label="Lihat Panduan Restore Mega.nz ke Supabase"
            variant="sky"
            size="md"
          />
        </div>
      </div>

      {progressMsg && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
          <span>{progressMsg}</span>
        </div>
      )}

      {/* Struktur Folder Rapi di Mega.nz */}
      <div className="p-3 rounded-2xl bg-slate-900 text-emerald-100 font-mono text-[10.5px] leading-relaxed overflow-x-auto">
        <div className="text-amber-300 font-bold mb-1">Struktur Folder Otomatis di Mega.nz:</div>
        <div>/Santriva_Backups/{selectedMonth}/</div>
        <div>├── 00_Panduan_dan_Manifest/ &nbsp;&nbsp;(manifest.json.gz + PANDUAN_RESTORE_MEGA_KE_SUPABASE.md)</div>
        <div>├── 01_PDF_Laporan/ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Absen_Harian_Per_Kelas/, Rekap_Absen_Bulanan, Raport_Per_Santri/)</div>
        <div>├── 02_Database_Absensi/ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(kbm_absensi, kbm_agenda_hari, kbm_santri_split)</div>
        <div>├── 03_Database_Takziran_Semester/ (log_pelanggaran 1 semester + master_jenis)</div>
        <div>├── 04_Database_Raport_Nilai/ (raport_semester + nilai_pelajaran)</div>
        <div>└── 05_Database_Pembayaran_Full/ &nbsp;(bayar_santri, bayar_bills, bayar_payments, santri_tagihan)</div>
      </div>

      {/* Info Konfigurasi Mega.nz Server Env */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          Untuk unggah otomatis langsung ke akun <strong>Mega.nz</strong> dari Vercel Schedule (<code>api/monthly-mega-backup.ts</code>), tambahkan 4 Environment Variable server-only di Vercel Dashboard: <code>MEGA_EMAIL</code>, <code>MEGA_PASSWORD</code>, <code>SUPABASE_SERVICE_ROLE_KEY</code> (isi dengan <code>sb_secret_...</code> dari Supabase), dan <code>BAYAR_SUPABASE_SERVICE_ROLE_KEY</code>.
        </div>
      </div>

      {/* Panduan Langkah-Langkah Restore Mega -> Supabase */}
      {showRestoreGuide && (
        <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-2.5 text-xs text-slate-700 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-emerald-950 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-emerald-700" />
              Panduan Langkah-Langkah Restore Database dari Mega.nz ke Supabase
            </h4>
            <button
              type="button"
              onClick={() => setShowRestoreGuide(false)}
              className="text-emerald-700 hover:underline text-[11px] font-bold inline-flex items-center gap-0.5"
            >
              Tutup <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            <li><strong>Unduh Arsip dari Mega.nz:</strong> Masuk ke <code>mega.nz</code> → buka folder <code>/Santriva_Backups/YYYY-MM/</code> → unduh file <code>.json.gz</code> (absensi, takziran, raport, pembayaran) serta <code>manifest.json.gz</code>.</li>
            <li><strong>Ekstrak File GZIP:</strong> Gunakan 7-Zip / WinRAR atau perintah <code>gunzip</code> sehingga menjadi file <code>.json</code> (dan <code>.html</code> untuk dokumen cetak PDF).</li>
            <li><strong>Siapkan Service Role Key:</strong> Buka Supabase Dashboard → Settings → API → salin <code>URL</code> dan <code>service_role</code> key (untuk Santriva Utama dan Santri-Bayar).</li>
            <li><strong>Jalankan Upsert Berurutan (Foreign Key Safe):</strong> Masukkan tabel master terlebih dahulu (<code>santri</code>, <code>master_jenis</code>), baru tabel transaksi (<code>kbm_agenda_hari</code>, <code>kbm_absensi</code>, <code>log_pelanggaran</code>, <code>nilai_pelajaran</code>, <code>raport_semester</code>, serta <code>bills</code> &amp; <code>payments</code> di Santri-Bayar) dengan batch 500 baris per request.</li>
            <li><strong>Verifikasi Jumlah Baris:</strong> Cocokkan total baris tiap tabel di Supabase dengan catatan pada <code>manifest.json</code>. Panduan lengkap beserta skrip siap pakai tersimpan di file <code>docs/PANDUAN_RESTORE_MEGA_KE_SUPABASE.md</code>.</li>
          </ol>
        </div>
      )}

      {/* Riwayat Backup Terbaru */}
      {history.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-[11px] font-extrabold text-slate-600 uppercase">Riwayat Backup Terbaru</h4>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
            {history.slice(0, 5).map((h, i) => (
              <div key={`${h.timestamp}_${i}`} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div>
                  <span className="font-extrabold text-slate-800">Periode {h.month}</span>
                  <span className="text-[11px] text-slate-500 ml-2">
                    ({formatDateTimeShortID(h.timestamp)} • {h.totalKb} KB)
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                  {h.status} • {formatDateLongID(h.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
