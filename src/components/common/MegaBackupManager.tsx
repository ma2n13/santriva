import { useEffect, useState, useCallback } from 'react';
import {
  CloudUpload, Download, RefreshCw, CheckCircle2, AlertTriangle,
  HardDrive, ShieldCheck, BookOpen, ChevronUp, X, Server, XCircle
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
  filesCount?: number;
  targetFolder?: string;
  counts: Record<string, number>;
  status: 'Berhasil' | 'Sebagian';
}

interface ServerEnvCheck {
  checked: boolean;
  loading: boolean;
  isLocalDev: boolean;
  ready: boolean;
  error?: string;
  env?: {
    MEGA_EMAIL: boolean;
    MEGA_PASSWORD: boolean;
    SUPABASE_SERVICE_ROLE_KEY: boolean;
    BAYAR_SUPABASE_SERVICE_ROLE_KEY: boolean;
  };
}

interface CloudRunResult {
  ok: boolean;
  month: string;
  targetFolder?: string;
  filesCount?: number;
  totalKb?: number;
  durationMs?: number;
  warnings: string[];
  error?: string;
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
  const [runningCloud, setRunningCloud] = useState(false);
  const [runningLocal, setRunningLocal] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [lastCloudResult, setLastCloudResult] = useState<CloudRunResult | null>(null);
  const [history, setHistory] = useState<BackupHistoryItem[]>(() => loadBackupHistory());
  const [showRestoreGuide, setShowRestoreGuide] = useState(false);
  const [envStatus, setEnvStatus] = useState<ServerEnvCheck>({
    checked: false,
    loading: false,
    isLocalDev: false,
    ready: false
  });

  const checkServerStatus = useCallback(async () => {
    setEnvStatus(prev => ({ ...prev, loading: true }));
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        setEnvStatus({ checked: true, loading: false, isLocalDev: false, ready: false, error: 'Belum ada sesi login aktif.' });
        return;
      }

      const res = await fetch('/api/manual-mega-backup', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` }
      });

      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        setEnvStatus({
          checked: true,
          loading: false,
          isLocalDev: true,
          ready: false,
          error: 'Sedang berjalan di mode lokal (localhost). Untuk upload langsung ke Mega.nz, buka aplikasi dari domain Vercel produksi.'
        });
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setEnvStatus({
          checked: true,
          loading: false,
          isLocalDev: false,
          ready: false,
          error: data?.error || `HTTP ${res.status}`
        });
        return;
      }

      setEnvStatus({
        checked: true,
        loading: false,
        isLocalDev: false,
        ready: Boolean(data.ready),
        env: data.env
      });
    } catch (err: any) {
      setEnvStatus({
        checked: true,
        loading: false,
        isLocalDev: false,
        ready: false,
        error: err?.message || 'Tidak dapat menghubungi server backup.'
      });
    }
  }, []);

  useEffect(() => {
    checkServerStatus();
  }, [checkServerStatus]);

  // 1. UPLOAD LANGSUNG KE CLOUD MEGA.NZ VIA VERCEL SERVERLESS API
  const handleManualMegaCloudBackup = async () => {
    setRunningCloud(true);
    setLastCloudResult(null);
    setProgressMsg(`Menghubungkan ke server Vercel & mengunggah folder /Santriva_Backups/${selectedMonth}/ ke Mega.nz...`);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        showToast('Sesi login tidak ditemukan. Silakan login ulang.', 'error');
        return;
      }

      const res = await fetch('/api/manual-mega-backup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ month: selectedMonth })
      });

      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        const msg =
          'Endpoint server /api/manual-mega-backup tidak aktif di mode localhost. Buka aplikasi dari URL Vercel produksi (yang sudah diisi Environment Variables Mega.nz).';
        setLastCloudResult({ ok: false, month: selectedMonth, warnings: [], error: msg });
        showToast(msg, 'error');
        return;
      }

      const data = await res.json();
      if (!res.ok && res.status !== 207) {
        const errMsg = data?.error || `Upload Mega.nz gagal (HTTP ${res.status})`;
        setLastCloudResult({
          ok: false,
          month: selectedMonth,
          warnings: Array.isArray(data?.warnings) ? data.warnings : [],
          error: errMsg
        });
        showToast(errMsg, 'error');
        return;
      }

      const totalKb = Math.max(1, Math.round((data.totalBytes || 0) / 1024));
      const filesCount = Array.isArray(data.filesUploaded) ? data.filesUploaded.length : 0;
      const warnings: string[] = Array.isArray(data.warnings) ? data.warnings : [];
      const uploadedOk = Boolean(data.megaUploaded);

      setLastCloudResult({
        ok: uploadedOk,
        month: data.month || selectedMonth,
        targetFolder: data.targetFolder || `/Santriva_Backups/${selectedMonth}/`,
        filesCount,
        totalKb,
        durationMs: data.durationMs,
        warnings,
        error: !uploadedOk && warnings.length === 0 ? 'Upload Mega.nz belum lengkap.' : undefined
      });

      const updatedHistory = saveBackupHistory({
        timestamp: new Date().toISOString(),
        month: data.month || selectedMonth,
        mode: 'mega_cloud',
        totalKb,
        filesCount,
        targetFolder: data.targetFolder,
        counts: data.counts || {},
        status: uploadedOk ? 'Berhasil' : 'Sebagian'
      });
      setHistory(updatedHistory);

      if (uploadedOk) {
        showToast(
          `Backup Cloud Mega.nz berhasil! ${filesCount} file (${totalKb} KB) tersimpan di ${data.targetFolder}`,
          'success'
        );
      } else {
        showToast(`Backup selesai dengan catatan: ${warnings[0] || 'Cek rincian peringatan di bawah.'}`, 'info');
      }
      checkServerStatus();
    } catch (err: any) {
      const msg = err?.message || 'Gagal menghubungi server backup Mega.nz.';
      setLastCloudResult({ ok: false, month: selectedMonth, warnings: [], error: msg });
      showToast(msg, 'error');
    } finally {
      setRunningCloud(false);
      setProgressMsg(null);
    }
  };

  // 2. CADANGAN OFFLINE: UNDUH ARSIP LOKAL (.json.gz) KE KOMPUTER
  const handleManualLocalBackup = async () => {
    setRunningLocal(true);
    setProgressMsg('Mengumpulkan absensi KBM, takziran 1 semester, raport, dan seluruh database pembayaran untuk arsip lokal...');
    try {
      const [y, m] = selectedMonth.split('-').map(Number);
      const monthStart = `${selectedMonth}-01`;
      const lastDay = new Date(y, m, 0).getDate();
      const monthEnd = `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;

      const semType = m >= 7 ? 'Ganjil' : 'Genap';
      const ta = m >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
      const semCfg = getSemesterPeriodConfig(ta, semType);

      const kbmRecords = await fetchAttendanceRange(monthStart, monthEnd);

      const { data: takziranLogs } = await supabase
        .from('log_pelanggaran')
        .select('*')
        .gte('tgl_melanggar', semCfg.periode_mulai)
        .lte('tgl_melanggar', semCfg.periode_selesai);

      const [{ data: raportData }, { data: nilaiData }] = await Promise.all([
        supabase.from('raport_semester').select('*'),
        supabase.from('nilai_pelajaran').select('*')
      ]);

      const [{ data: bayarSantri }, { data: bayarBills }, { data: bayarPayments }, { data: santriTagihan }] =
        await Promise.all([
          bayarSupabase.from('santri').select('*'),
          bayarSupabase.from('bills').select('*'),
          bayarSupabase.from('payments').select('*'),
          supabase.from('santri_tagihan').select('*')
        ]);

      setProgressMsg('Mengemas arsip lokal terkompresi (.json.gz)...');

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
      showToast(`Arsip lokal (${totalKb} KB) berhasil diunduh ke perangkat Anda.`, 'success');
    } catch (err: any) {
      showToast(`Gagal mengunduh arsip lokal: ${err?.message || err}`, 'error');
    } finally {
      setRunningLocal(false);
      setProgressMsg(null);
    }
  };

  const busy = runningCloud || runningLocal;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
            <CloudUpload className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Backup Otomatis Bulanan &amp; Upload Manual ke Cloud Mega.nz
            </h3>
            <p className="text-[11px] text-slate-500">
              Otomatis tiap tanggal 1 pukul 02:00 WIB (Vercel Schedule) + tombol upload manual langsung ke akun Mega.nz Anda.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-extrabold ${
              envStatus.ready
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {envStatus.ready ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" /> Server Mega.nz Siap
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" /> {envStatus.loading ? 'Mengecek Server...' : 'Perlu Konfigurasi Vercel'}
              </>
            )}
          </span>
          <IconButton
            onClick={checkServerStatus}
            disabled={envStatus.loading}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${envStatus.loading ? 'animate-spin' : ''}`} />}
            label="Cek Ulang Status Koneksi Server Mega.nz"
            variant="ghost"
            size="sm"
          />
        </div>
      </div>

      {/* Status 4 Environment Variable Server Vercel */}
      {envStatus.checked && (
        <div
          className={`p-3 rounded-xl border text-[11px] space-y-2 ${
            envStatus.ready
              ? 'bg-emerald-50/50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50/70 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-1.5 font-extrabold">
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>Status Environment Variables di Server Vercel:</span>
          </div>
          {envStatus.env ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
              {(
                [
                  ['MEGA_EMAIL', envStatus.env.MEGA_EMAIL],
                  ['MEGA_PASSWORD', envStatus.env.MEGA_PASSWORD],
                  ['SUPABASE_SERVICE_ROLE_KEY', envStatus.env.SUPABASE_SERVICE_ROLE_KEY],
                  ['BAYAR_SUPABASE_SERVICE_ROLE_KEY', envStatus.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY]
                ] as const
              ).map(([key, ok]) => (
                <div
                  key={key}
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 font-mono text-[10px] font-bold ${
                    ok
                      ? 'bg-white border-emerald-200 text-emerald-800'
                      : 'bg-white border-rose-200 text-rose-700'
                  }`}
                >
                  {ok ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                  <span className="truncate">{key}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] font-medium">{envStatus.error}</p>
          )}
          {!envStatus.ready && envStatus.env && (
            <p className="text-[10.5px] text-amber-900">
              Tambahkan variabel yang bertanda merah di <strong>Vercel Dashboard → Settings → Environment Variables</strong>, lalu klik <strong>Deployments → Redeploy</strong> agar tombol Upload Langsung ke Mega.nz aktif.
            </p>
          )}
        </div>
      )}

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

      {/* Kontrol Backup Manual: Utama = Upload Langsung ke Mega.nz, Sekunder = Unduh Lokal */}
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
            Awan Hijau = Upload langsung ke Mega.nz • Panah Bawah = Unduh salinan lokal (.json.gz)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <IconButton
            onClick={handleManualMegaCloudBackup}
            disabled={busy}
            icon={runningCloud ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
            label={runningCloud ? 'Mengunggah ke Mega.nz...' : 'Upload Backup Langsung ke Cloud Mega.nz Sekarang'}
            variant="emerald"
            size="md"
          />
          <IconButton
            onClick={handleManualLocalBackup}
            disabled={busy}
            icon={runningLocal ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            label={runningLocal ? 'Menyiapkan Arsip Lokal...' : 'Unduh Salinan Arsip Lokal (.json.gz) ke Komputer'}
            variant="gray"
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

      {/* Hasil Eksekusi Upload Cloud Mega.nz Terakhir */}
      {lastCloudResult && (
        <div
          className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
            lastCloudResult.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-950'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="font-extrabold flex items-center gap-1.5">
              {lastCloudResult.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>
                {lastCloudResult.ok
                  ? `Berhasil diunggah langsung ke Mega.nz (${lastCloudResult.targetFolder})`
                  : `Upload Mega.nz gagal / belum lengkap (${lastCloudResult.month})`}
              </span>
            </div>
            <IconButton
              onClick={() => setLastCloudResult(null)}
              icon={<X className="w-3.5 h-3.5" />}
              label="Tutup Pesan Status"
              variant="ghost"
              size="sm"
            />
          </div>
          {lastCloudResult.ok && (
            <p className="text-[11px] text-emerald-800 font-medium">
              {lastCloudResult.filesCount} file terstruktur berhasil diunggah ({lastCloudResult.totalKb} KB
              {lastCloudResult.durationMs ? ` dalam ${(lastCloudResult.durationMs / 1000).toFixed(1)} detik` : ''}).
              Silakan cek folder <code>{lastCloudResult.targetFolder}</code> di akun Mega.nz Anda.
            </p>
          )}
          {lastCloudResult.error && <p className="text-[11px] font-bold text-rose-800">{lastCloudResult.error}</p>}
          {lastCloudResult.warnings.length > 0 && (
            <ul className="list-disc pl-5 text-[11px] space-y-0.5 text-amber-900">
              {lastCloudResult.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}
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

      {/* Panduan Langkah-Langkah Restore Mega -> Supabase */}
      {showRestoreGuide && (
        <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-2.5 text-xs text-slate-700 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-emerald-950 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-emerald-700" />
              Panduan Langkah-Langkah Restore Database dari Mega.nz ke Supabase
            </h4>
            <IconButton
              onClick={() => setShowRestoreGuide(false)}
              icon={<X className="w-3.5 h-3.5" />}
              label="Tutup Panduan Restore"
              variant="ghost"
              size="sm"
            />
          </div>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            <li><strong>Unduh Arsip dari Mega.nz:</strong> Masuk ke <code>mega.nz</code> → buka folder <code>/Santriva_Backups/YYYY-MM/</code> → unduh file <code>.json.gz</code> (absensi, takziran, raport, pembayaran) serta <code>manifest.json.gz</code>.</li>
            <li><strong>Ekstrak File GZIP:</strong> Gunakan 7-Zip / WinRAR atau perintah <code>gunzip</code> sehingga menjadi file <code>.json</code> (dan <code>.html</code> untuk dokumen cetak PDF).</li>
            <li><strong>Siapkan Secret Key:</strong> Buka Supabase Dashboard → Settings → API Keys → salin <code>Secret keys</code> (<code>sb_secret_...</code>) untuk Santriva Utama dan Santri-Bayar.</li>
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
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      h.mode === 'mega_cloud'
                        ? 'bg-sky-100 text-sky-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {h.mode === 'mega_cloud' ? 'Cloud Mega.nz' : 'Arsip Lokal'}
                  </span>
                  <span className="font-extrabold text-slate-800">Periode {h.month}</span>
                  <span className="text-[11px] text-slate-500">
                    ({formatDateTimeShortID(h.timestamp)} • {h.totalKb} KB
                    {h.filesCount ? ` • ${h.filesCount} file` : ''})
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    h.status === 'Berhasil' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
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
