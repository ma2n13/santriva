import { useEffect, useState, useCallback } from 'react';
import {
  CloudUpload, Download, RefreshCw, CheckCircle2, AlertTriangle,
  HardDrive, ShieldCheck, BookOpen, ChevronUp, X, Server, XCircle,
  CalendarClock, Wallet, Copy
} from 'lucide-react';
import { IconButton } from './IconButton';
import { IndoDateInput } from './IndoDateInput';
import { supabase } from '../../lib/supabase';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { formatDateLongID, formatDateTimeShortID } from '../../utils/dateFormat';
import { showToast } from './toastBus';

type BackupScope = 'full' | 'finance';

interface BackupHistoryItem {
  timestamp: string;
  scope?: BackupScope;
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
    MEGA_TOTP_SECRET?: boolean;
  };
}

interface CloudRunResult {
  ok: boolean;
  scope: BackupScope;
  period: string;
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

async function fetchAllClientRows(client: typeof supabase, table: string): Promise<any[]> {
  const all: any[] = [];
  const pageSize = 1000;
  let from = 0;

  while (from < 100_000) {
    const { data, error } = await client.from(table).select('*').range(from, from + pageSize - 1);
    if (error) {
      console.warn(`[MegaBackupManager] Gagal mengambil tabel ${table} pada offset ${from}:`, error.message);
      break;
    }
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

export default function MegaBackupManager() {
  const [selectedScope, setSelectedScope] = useState<BackupScope>('full');
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
    const targetFolderPreview =
      selectedScope === 'finance'
        ? `/Santriva_Backups/Mingguan_Keuangan/${selectedDate}/`
        : `/Santriva_Backups/Bulanan_Full/${selectedMonth}/`;

    setProgressMsg(`Menghubungkan ke server Vercel & mengunggah ${selectedScope === 'finance' ? 'Backup Keuangan' : 'Full Keseluruhan Database'} ke ${targetFolderPreview}...`);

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
        body: JSON.stringify({
          mode: selectedScope,
          month: selectedMonth,
          date: selectedDate
        })
      });

      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        const msg =
          'Endpoint server /api/manual-mega-backup tidak aktif di mode localhost. Buka aplikasi dari URL Vercel produksi (yang sudah diisi Environment Variables Mega.nz).';
        setLastCloudResult({
          ok: false,
          scope: selectedScope,
          period: selectedScope === 'finance' ? selectedDate : selectedMonth,
          warnings: [],
          error: msg
        });
        showToast(msg, 'error');
        return;
      }

      const data = await res.json();
      if (!res.ok && res.status !== 207) {
        const errMsg = data?.error || `Upload Mega.nz gagal (HTTP ${res.status})`;
        setLastCloudResult({
          ok: false,
          scope: selectedScope,
          period: selectedScope === 'finance' ? selectedDate : selectedMonth,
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
      const period = data.period || (selectedScope === 'finance' ? selectedDate : selectedMonth);

      setLastCloudResult({
        ok: uploadedOk,
        scope: data.scope || selectedScope,
        period,
        targetFolder: data.targetFolder || targetFolderPreview,
        filesCount,
        totalKb,
        durationMs: data.durationMs,
        warnings,
        error: !uploadedOk && warnings.length === 0 ? 'Upload Mega.nz belum lengkap.' : undefined
      });

      const updatedHistory = saveBackupHistory({
        timestamp: new Date().toISOString(),
        scope: data.scope || selectedScope,
        month: period,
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
      setLastCloudResult({
        ok: false,
        scope: selectedScope,
        period: selectedScope === 'finance' ? selectedDate : selectedMonth,
        warnings: [],
        error: msg
      });
      showToast(msg, 'error');
    } finally {
      setRunningCloud(false);
      setProgressMsg(null);
    }
  };

  // 2. CADANGAN OFFLINE: UNDUH ARSIP LOKAL (.json.gz) KE KOMPUTER
  const handleManualLocalBackup = async () => {
    setRunningLocal(true);
    const period = selectedScope === 'finance' ? selectedDate : selectedMonth;
    setProgressMsg(
      selectedScope === 'finance'
        ? 'Mengumpulkan seluruh database pembayaran & keuangan untuk arsip lokal...'
        : 'Mengumpulkan keseluruhan database Santriva & Santri-Bayar untuk arsip lokal...'
    );
    try {
      let bundle: Record<string, any>;
      let counts: Record<string, number> = {};

      if (selectedScope === 'finance') {
        const [bayarSantri, bayarTagihanRutin, bayarBills, bayarPayments, bayarBendahara, bayarUserRoles, santriTagihan] =
          await Promise.all([
            fetchAllClientRows(bayarSupabase, 'santri'),
            fetchAllClientRows(bayarSupabase, 'tagihan_rutin'),
            fetchAllClientRows(bayarSupabase, 'bills'),
            fetchAllClientRows(bayarSupabase, 'payments'),
            fetchAllClientRows(bayarSupabase, 'bendahara'),
            fetchAllClientRows(bayarSupabase, 'user_roles'),
            fetchAllClientRows(supabase, 'santri_tagihan')
          ]);

        bundle = {
          meta: { app: 'Santriva', scope: 'finance', period, generated_at: new Date().toISOString() },
          keuangan: {
            bayar_santri: bayarSantri,
            bayar_tagihan_rutin: bayarTagihanRutin,
            bayar_bills: bayarBills,
            bayar_payments: bayarPayments,
            bayar_bendahara: bayarBendahara,
            bayar_user_roles: bayarUserRoles,
            santri_tagihan: santriTagihan
          }
        };
        counts = {
          bayar_bills: bayarBills.length,
          bayar_payments: bayarPayments.length,
          santri_tagihan: santriTagihan.length
        };
      } else {
        const [
          santri, pengguna, masterRole, manageUsers, pengajuanSantri, pengaduanWali,
          academicSettings, appSettings, masterGuru, masterGuruMapel, jadwalPelajaran,
          absensiGuru, izinGuru, kbmAbsensi, kbmAgenda, kbmSplit, nilaiPelajaran, raportSemester,
          masterJenis, logPelanggaran, santriCatatan, santriPrestasi, perizinanPulang, santriTagihan,
          bayarSantri, bayarTagihanRutin, bayarBills, bayarPayments, bayarBendahara, bayarUserRoles
        ] = await Promise.all([
          fetchAllClientRows(supabase, 'santri'),
          fetchAllClientRows(supabase, 'pengguna'),
          fetchAllClientRows(supabase, 'master_role'),
          fetchAllClientRows(supabase, 'manage_users'),
          fetchAllClientRows(supabase, 'pengajuan_santri'),
          fetchAllClientRows(supabase, 'pengaduan_wali'),
          fetchAllClientRows(supabase, 'academic_settings'),
          fetchAllClientRows(supabase, 'app_settings'),
          fetchAllClientRows(supabase, 'master_guru'),
          fetchAllClientRows(supabase, 'master_guru_mapel'),
          fetchAllClientRows(supabase, 'jadwal_pelajaran'),
          fetchAllClientRows(supabase, 'absensi_guru'),
          fetchAllClientRows(supabase, 'izin_guru'),
          fetchAllClientRows(supabase, 'kbm_absensi'),
          fetchAllClientRows(supabase, 'kbm_agenda_hari'),
          fetchAllClientRows(supabase, 'kbm_santri_split'),
          fetchAllClientRows(supabase, 'nilai_pelajaran'),
          fetchAllClientRows(supabase, 'raport_semester'),
          fetchAllClientRows(supabase, 'master_jenis'),
          fetchAllClientRows(supabase, 'log_pelanggaran'),
          fetchAllClientRows(supabase, 'santri_catatan'),
          fetchAllClientRows(supabase, 'santri_prestasi'),
          fetchAllClientRows(supabase, 'perizinan_pulang'),
          fetchAllClientRows(supabase, 'santri_tagihan'),
          fetchAllClientRows(bayarSupabase, 'santri'),
          fetchAllClientRows(bayarSupabase, 'tagihan_rutin'),
          fetchAllClientRows(bayarSupabase, 'bills'),
          fetchAllClientRows(bayarSupabase, 'payments'),
          fetchAllClientRows(bayarSupabase, 'bendahara'),
          fetchAllClientRows(bayarSupabase, 'user_roles')
        ]);

        bundle = {
          meta: { app: 'Santriva', scope: 'full', period, generated_at: new Date().toISOString() },
          santriva_utama: {
            santri, pengguna, master_role: masterRole, manage_users: manageUsers,
            pengajuan_santri: pengajuanSantri, pengaduan_wali: pengaduanWali,
            academic_settings: academicSettings, app_settings: appSettings,
            master_guru: masterGuru, master_guru_mapel: masterGuruMapel, jadwal_pelajaran: jadwalPelajaran,
            absensi_guru: absensiGuru, izin_guru: izinGuru, kbm_absensi: kbmAbsensi,
            kbm_agenda_hari: kbmAgenda, kbm_santri_split: kbmSplit, nilai_pelajaran: nilaiPelajaran,
            raport_semester: raportSemester, master_jenis: masterJenis, log_pelanggaran: logPelanggaran,
            santri_catatan: santriCatatan, santri_prestasi: santriPrestasi, perizinan_pulang: perizinanPulang,
            santri_tagihan: santriTagihan
          },
          santri_bayar: {
            santri: bayarSantri, tagihan_rutin: bayarTagihanRutin, bills: bayarBills,
            payments: bayarPayments, bendahara: bayarBendahara, user_roles: bayarUserRoles
          }
        };
        counts = {
          santri: santri.length,
          kbm_absensi: kbmAbsensi.length,
          log_pelanggaran: logPelanggaran.length,
          raport_semester: raportSemester.length,
          bayar_payments: bayarPayments.length
        };
      }

      setProgressMsg('Mengemas arsip lokal terkompresi (.json.gz)...');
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
      a.download =
        selectedScope === 'finance'
          ? `Santriva_Backup_Keuangan_${period}.${ext}`
          : `Santriva_Backup_FullDB_${period}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      const totalKb = Math.max(1, Math.round(blob.size / 1024));
      const updatedHistory = saveBackupHistory({
        timestamp: new Date().toISOString(),
        scope: selectedScope,
        month: period,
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
    <div className="ui-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
            <CloudUpload className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Backup Cloud Mega.nz — Full Bulanan &amp; Keuangan Mingguan
            </h3>
            <p className="text-[11px] text-slate-500">
              Keseluruhan database di-backup otomatis <strong>1× sebulan</strong>, khusus pembayaran/keuangan di-backup otomatis <strong>1× seminggu</strong>.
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

      {/* 2 Jadwal Otomatis Aktif */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-emerald-950">Backup Full Keseluruhan Database — 1× Sebulan</div>
            <div className="text-[11px] text-emerald-800 font-semibold">Otomatis tiap tanggal 1 pukul 02:00 WIB</div>
            <div className="text-[10.5px] text-slate-600 mt-0.5">
              Seluruh 31 tabel Supabase Utama + Santri-Bayar + Laporan PDF (Absen &amp; Raport) ke <code>/Santriva_Backups/Bulanan_Full/YYYY-MM/</code>.
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-amber-950">Backup Khusus Pembayaran / Keuangan — 1× Seminggu</div>
            <div className="text-[11px] text-amber-800 font-semibold">Otomatis tiap hari Minggu pukul 02:00 WIB</div>
            <div className="text-[10.5px] text-slate-600 mt-0.5">
              Seluruh tabel <code>santri-bayar</code> (<code>santri</code>, <code>tagihan_rutin</code>, <code>bills</code>, <code>payments</code>, <code>bendahara</code>, <code>user_roles</code>) + <code>santri_tagihan</code> ke <code>/Santriva_Backups/Mingguan_Keuangan/YYYY-MM-DD/</code>.
            </div>
          </div>
        </div>
      </div>

      {/* Status 4 Environment Variable Server Vercel */}
      {envStatus.checked && (
        <div
          className={`p-3 rounded-xl border text-[11px] space-y-2 ${
            envStatus.ready
              ? 'bg-emerald-50/40 border-emerald-200 text-emerald-950'
              : 'bg-amber-50/70 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-1.5 font-extrabold">
            <Server className="w-3.5 h-3.5 shrink-0" />
            <span>Status Environment Variables di Server Vercel:</span>
          </div>
          {envStatus.env ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5">
              {(
                [
                  ['MEGA_EMAIL', envStatus.env.MEGA_EMAIL],
                  ['MEGA_PASSWORD', envStatus.env.MEGA_PASSWORD],
                  ['SUPABASE_SERVICE_ROLE_KEY', envStatus.env.SUPABASE_SERVICE_ROLE_KEY],
                  ['BAYAR_SUPABASE_SERVICE_ROLE_KEY', envStatus.env.BAYAR_SUPABASE_SERVICE_ROLE_KEY],
                  ['MEGA_TOTP_SECRET (2FA, disarankan)', Boolean(envStatus.env.MEGA_TOTP_SECRET)]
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
        </div>
      )}

      {/* Kontrol Backup Manual */}
      <div className="p-3.5 rounded-2xl bg-sky-50/50 border border-sky-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="text-xs font-extrabold text-sky-950">Jenis Backup:</label>
          <select
            value={selectedScope}
            onChange={e => setSelectedScope(e.target.value as BackupScope)}
            className="ui-input !w-auto !py-1.5 !border-sky-300 !bg-white text-xs font-extrabold text-slate-800"
          >
            <option value="full">Full Keseluruhan Database (Bulanan)</option>
            <option value="finance">Khusus Pembayaran &amp; Keuangan (Mingguan)</option>
          </select>

          {selectedScope === 'full' ? (
            <input
              type="month"
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="ui-input !w-auto !py-1.5 !border-sky-300 !bg-white text-xs font-extrabold text-slate-800 tabular-nums"
              title="Bulan Target Backup Full"
            />
          ) : (
            <IndoDateInput
              showCalendarIcon
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="ui-input !w-auto !py-1.5 !border-sky-300 !bg-white text-xs font-extrabold text-slate-800"
              title="Tanggal Target Backup Keuangan (DD/MM/YYYY)"
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          <IconButton
            onClick={handleManualMegaCloudBackup}
            disabled={busy}
            icon={runningCloud ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
            label={
              runningCloud
                ? 'Mengunggah ke Mega.nz...'
                : selectedScope === 'finance'
                  ? 'Upload Backup Keuangan Langsung ke Cloud Mega.nz Sekarang'
                  : 'Upload Backup Full Database Langsung ke Cloud Mega.nz Sekarang'
            }
            variant="emerald"
            size="md"
          />
          <IconButton
            onClick={handleManualLocalBackup}
            disabled={busy}
            icon={runningLocal ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            label={
              runningLocal
                ? 'Menyiapkan Arsip Lokal...'
                : 'Unduh Salinan Arsip Lokal (.json.gz) ke Komputer'
            }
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
                  : `Upload Mega.nz gagal / belum lengkap (${lastCloudResult.period})`}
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
        {selectedScope === 'full' ? (
          <>
            <div className="text-amber-300 font-bold mb-1">Struktur Folder Backup Bulanan (Full Database) di Mega.nz:</div>
            <div>/Santriva_Backups/Bulanan_Full/{selectedMonth}/</div>
            <div>├── 00_Panduan_dan_Manifest/ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(manifest_full.json.gz + PANDUAN_RESTORE_MEGA_KE_SUPABASE.md)</div>
            <div>├── 01_PDF_Laporan/ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(Absen_Harian_Per_Kelas/, Rekap_Absen_Bulanan, Raport_Per_Santri/)</div>
            <div>├── 02_Database_Master_dan_Sistem/ &nbsp;&nbsp;(santri, pengguna, master_role, manage_users, pengajuan, pengaduan, settings, logs)</div>
            <div>├── 03_Database_Akademik_dan_KBM/ &nbsp;&nbsp;&nbsp;(master_guru, jadwal, absensi_guru, kbm_absensi FULL, nilai, raport)</div>
            <div>├── 04_Database_Kesantrian_dan_Takziran/ (master_jenis, log_pelanggaran FULL, catatan, prestasi, perizinan_pulang)</div>
            <div>└── 05_Database_Pembayaran_Full/ &nbsp;&nbsp;&nbsp;&nbsp;(bayar_santri, tagihan_rutin, bills, payments, bendahara, user_roles, santri_tagihan)</div>
          </>
        ) : (
          <>
            <div className="text-amber-300 font-bold mb-1">Struktur Folder Backup Mingguan (Khusus Keuangan) di Mega.nz:</div>
            <div>/Santriva_Backups/Mingguan_Keuangan/{selectedDate}/</div>
            <div>├── 00_Panduan_dan_Manifest/ (manifest_keuangan.json.gz + PANDUAN_RESTORE_KEUANGAN.md)</div>
            <div>├── 01_Laporan_Keuangan/ &nbsp;&nbsp;&nbsp;&nbsp;(Ringkasan_Keuangan_{selectedDate}.html.gz)</div>
            <div>└── 02_Database_Keuangan/ &nbsp;&nbsp;&nbsp;(bayar_santri, tagihan_rutin, bills, payments, bendahara, user_roles, santri_tagihan)</div>
          </>
        )}
      </div>

      {/* Panduan Langkah-Langkah & Jalan Pintas Restore Mega -> Supabase */}
      {showRestoreGuide && (
        <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-3 text-xs text-slate-700 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-emerald-950 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-emerald-700" />
              Panduan &amp; Jalan Pintas Restore Database dari Mega.nz ke Supabase
            </h4>
            <IconButton
              onClick={() => setShowRestoreGuide(false)}
              icon={<X className="w-3.5 h-3.5" />}
              label="Tutup Panduan Restore"
              variant="ghost"
              size="sm"
            />
          </div>

          {/* Jalan Pintas 1: Prompt AI */}
          <div className="p-3 rounded-xl bg-white border border-emerald-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-emerald-900">Jalan Pintas #1 (Paling Mudah) — Prompt AI / Antigravity</span>
              <IconButton
                onClick={() => {
                  const target = selectedScope === 'finance' ? selectedDate : selectedMonth;
                  const promptText =
                    selectedScope === 'finance'
                      ? `Tolong bantu saya restore KHUSUS data pembayaran & keuangan dari folder backup Mega.nz di D:\\restore-santriva\\${target} menggunakan scripts/restore-from-mega.mjs --scope finance. Jalankan --dry-run dulu untuk verifikasi SHA-256 & jumlah baris, lalu tunggu konfirmasi saya sebelum eksekusi live.`
                      : `Tolong bantu saya restore FULL database Santriva dari folder backup Mega.nz di D:\\restore-santriva\\${target} menggunakan scripts/restore-from-mega.mjs --scope full. Jalankan --dry-run dulu untuk verifikasi SHA-256 & jumlah baris, lalu tunggu konfirmasi saya sebelum eksekusi live.`;
                  navigator.clipboard?.writeText(promptText);
                  showToast('Prompt AI Restore berhasil disalin!', 'success');
                }}
                icon={<Copy className="w-3.5 h-3.5" />}
                label="Salin Prompt AI Restore Siap Pakai"
                variant="emerald"
                size="sm"
              />
            </div>
            <p className="text-[11px] text-slate-600">
              Unduh folder backup dari Mega.nz ke <code>D:\restore-santriva\{selectedScope === 'finance' ? selectedDate : selectedMonth}</code>, klik ikon salin di kanan, lalu tempel prompt ke Antigravity.
            </p>
          </div>

          {/* Jalan Pintas 2: 1 Perintah Skrip Otomatis */}
          <div className="p-3 rounded-xl bg-white border border-sky-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-sky-900">Jalan Pintas #2 — 1 Perintah Skrip Otomatis (Tanpa Ekstrak .gz Manual)</span>
              <IconButton
                onClick={() => {
                  const target = selectedScope === 'finance' ? selectedDate : selectedMonth;
                  const cmd = `$env:SUPABASE_SECRET_KEY = "sb_secret_KEY_UTAMA"\n$env:BAYAR_SECRET_KEY = "sb_secret_KEY_BAYAR"\nnode scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${target}" --scope ${selectedScope} --dry-run\nnode scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${target}" --scope ${selectedScope}`;
                  navigator.clipboard?.writeText(cmd);
                  showToast('Perintah PowerShell Restore berhasil disalin!', 'success');
                }}
                icon={<Copy className="w-3.5 h-3.5" />}
                label="Salin Perintah PowerShell Restore"
                variant="sky"
                size="sm"
              />
            </div>
            <pre className="p-2 rounded-lg bg-slate-900 text-sky-100 font-mono text-[10px] overflow-x-auto">{`node scripts/restore-from-mega.mjs --dir "D:\\restore-santriva\\${selectedScope === 'finance' ? selectedDate : selectedMonth}" --scope ${selectedScope} --dry-run`}</pre>
          </div>

          {/* Jalan Pintas 3: Query SQL Verifikasi */}
          <div className="p-3 rounded-xl bg-white border border-amber-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-amber-900">Jalan Pintas #3 — Query SQL Audit Baris &amp; Nominal (Supabase SQL Editor)</span>
              <IconButton
                onClick={() => {
                  const sql =
                    selectedScope === 'finance'
                      ? `SELECT 'santri' AS tabel, count(*) AS baris, NULL::numeric AS nominal FROM public.santri\nUNION ALL SELECT 'tagihan_rutin', count(*), NULL FROM public.tagihan_rutin\nUNION ALL SELECT 'bills', count(*), COALESCE(SUM(amount),0) FROM public.bills\nUNION ALL SELECT 'payments', count(*), COALESCE(SUM(amount),0) FROM public.payments;`
                      : `SELECT 'santri' AS tabel, count(*) AS baris FROM public.santri\nUNION ALL SELECT 'kbm_absensi', count(*) FROM public.kbm_absensi\nUNION ALL SELECT 'log_pelanggaran', count(*) FROM public.log_pelanggaran\nUNION ALL SELECT 'nilai_pelajaran', count(*) FROM public.nilai_pelajaran\nUNION ALL SELECT 'raport_semester', count(*) FROM public.raport_semester\nUNION ALL SELECT 'santri_tagihan', count(*) FROM public.santri_tagihan;`;
                  navigator.clipboard?.writeText(sql);
                  showToast('Query SQL Verifikasi berhasil disalin!', 'success');
                }}
                icon={<Copy className="w-3.5 h-3.5" />}
                label="Salin Query SQL Verifikasi Supabase"
                variant="amber"
                size="sm"
              />
            </div>
            <p className="text-[11px] text-slate-600">
              Panduan lengkap beserta Query Reset Sequence, Import JSON via SQL, &amp; Troubleshooting tersimpan di <code>docs/PANDUAN_RESTORE_MEGA_KE_SUPABASE.md</code>.
            </p>
          </div>
        </div>
      )}

      {/* Riwayat Backup Terbaru */}
      {history.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-[11px] font-extrabold text-slate-600 uppercase">Riwayat Backup Terbaru</h4>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-xs">
            {history.slice(0, 6).map((h, i) => (
              <div key={`${h.timestamp}_${i}`} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      h.mode === 'mega_cloud' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {h.mode === 'mega_cloud' ? 'Cloud Mega.nz' : 'Arsip Lokal'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      h.scope === 'finance' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {h.scope === 'finance' ? 'Keuangan' : 'Full DB'}
                  </span>
                  <span className="font-extrabold text-slate-800">{h.month}</span>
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
