import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Trash2,
  RotateCcw,
  History,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Database
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { ALL_SANTRIVA_CLASSES } from '../../utils/classMapping';
import { getAvailableTahunAjaranOptions } from '../../services/raportService';
import {
  previewClassGradeCleanup,
  executeClassGradeCleanup,
  restoreGradeCleanupBackup,
  syncGradeCleanupBackupsFromSupabase,
  deleteGradeCleanupBackup,
  type GradeCleanupScope,
  type GradeCleanupBackupSnapshot,
  type GradeCleanupPreview
} from '../../services/gradeCleanupService';
import type { SemesterType } from '../../types/raport';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  defaultTahunAjaran: string;
  defaultSemester: SemesterType;
  defaultKelas?: string;
  /** Opsional: bila dibuka dari Dashboard Input Nilai Guru untuk 1 mapel spesifik */
  defaultMapelId?: string;
  defaultNamaMapel?: string;
  /** Default tab yang dibuka */
  initialTab?: 'clean' | 'restore';
  createdBy?: string;
  onDataChanged: () => void;
}

function formatDateTimeId(iso: string): string {
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

function scopeLabel(scope: GradeCleanupScope): string {
  if (scope === 'both') return 'Raport & Nilai Mapel';
  if (scope === 'raport') return 'Nilai Raport Saja';
  return 'Nilai Mapel Guru Saja';
}

export function GradeCleanupRestoreModal({
  isOpen,
  onClose,
  defaultTahunAjaran,
  defaultSemester,
  defaultKelas,
  defaultMapelId,
  defaultNamaMapel,
  initialTab = 'clean',
  createdBy,
  onDataChanged
}: Props) {
  const [activeTab, setActiveTab] = useState<'clean' | 'restore'>(initialTab);
  const [tahunOptions, setTahunOptions] = useState<string[]>([
    '2027/2028',
    '2026/2027',
    '2025/2026',
    '2024/2025',
    '2023/2024',
    '2022/2023'
  ]);
  const [tahunAjaran, setTahunAjaran] = useState(defaultTahunAjaran);
  const [semester, setSemester] = useState<SemesterType>(defaultSemester);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(() =>
    defaultKelas && ALL_SANTRIVA_CLASSES.includes(defaultKelas as any) ? [defaultKelas] : ['Kelas 9 PUTRA']
  );
  const [scope, setScope] = useState<GradeCleanupScope>('both');
  const [onlyThisMapel, setOnlyThisMapel] = useState<boolean>(Boolean(defaultMapelId));

  // Preview & execution state
  const [preview, setPreview] = useState<GradeCleanupPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; label: string } | null>(null);
  const [lastCleanedSnapshot, setLastCleanedSnapshot] = useState<GradeCleanupBackupSnapshot | null>(null);

  // Backup history state
  const [backups, setBackups] = useState<GradeCleanupBackupSnapshot[]>([]);
  const [loadingBackups, setLoadingBackups] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setTahunAjaran(defaultTahunAjaran);
    setSemester(defaultSemester);
    setSelectedClasses(
      defaultKelas && ALL_SANTRIVA_CLASSES.includes(defaultKelas as any) ? [defaultKelas] : ['Kelas 9 PUTRA']
    );
    setOnlyThisMapel(Boolean(defaultMapelId));
    setLastCleanedSnapshot(null);

    getAvailableTahunAjaranOptions()
      .then(list => {
        if (list.length > 0) setTahunOptions(list);
      })
      .catch(() => {});

    setLoadingBackups(true);
    syncGradeCleanupBackupsFromSupabase()
      .then(setBackups)
      .catch(() => {})
      .finally(() => setLoadingBackups(false));
  }, [isOpen, initialTab, defaultTahunAjaran, defaultSemester, defaultKelas, defaultMapelId]);

  // Live preview counts
  useEffect(() => {
    if (!isOpen || activeTab !== 'clean') return;
    let cancelled = false;
    setLoadingPreview(true);
    previewClassGradeCleanup({
      tahunAjaran,
      semester,
      classes: selectedClasses,
      scope,
      mapelId: onlyThisMapel ? defaultMapelId : undefined,
      namaMapel: onlyThisMapel ? defaultNamaMapel : undefined
    })
      .then(res => {
        if (!cancelled) setPreview(res);
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, tahunAjaran, semester, selectedClasses, scope, onlyThisMapel, defaultMapelId, defaultNamaMapel]);

  const classPresetValue = useMemo(() => {
    if (selectedClasses.length === ALL_SANTRIVA_CLASSES.length) return 'all';
    if (selectedClasses.length === 0) return 'none';
    if (
      selectedClasses.length === 6 &&
      selectedClasses.every(c => c.endsWith('PUTRA'))
    ) {
      return 'putra';
    }
    if (
      selectedClasses.length === 6 &&
      selectedClasses.every(c => c.endsWith('PUTRI'))
    ) {
      return 'putri';
    }
    if (defaultKelas && selectedClasses.length === 1 && selectedClasses[0] === defaultKelas) {
      return 'current';
    }
    return 'custom';
  }, [selectedClasses, defaultKelas]);

  if (!isOpen) return null;

  const handlePresetChange = (val: string) => {
    if (val === 'all') setSelectedClasses([...ALL_SANTRIVA_CLASSES]);
    else if (val === 'putra') setSelectedClasses(ALL_SANTRIVA_CLASSES.filter(c => c.endsWith('PUTRA')));
    else if (val === 'putri') setSelectedClasses(ALL_SANTRIVA_CLASSES.filter(c => c.endsWith('PUTRI')));
    else if (val === 'current' && defaultKelas) setSelectedClasses([defaultKelas]);
    else if (val === 'none') setSelectedClasses([]);
  };

  const toggleClass = (cls: string) => {
    setSelectedClasses(prev =>
      prev.includes(cls) ? prev.filter(x => x !== cls) : [...prev, cls]
    );
  };

  const handleExecuteClean = async () => {
    if (selectedClasses.length === 0) {
      showToast('Pilih minimal 1 kelas yang akan dibersihkan.', 'warning');
      return;
    }
    const mapelNote = onlyThisMapel && defaultNamaMapel ? `\nMata Pelajaran: ${defaultNamaMapel}` : '';
    const confirmed = confirm(
      `Bersihkan data nilai (${scopeLabel(scope)}) untuk ${selectedClasses.length} kelas:\n${selectedClasses.join(', ')}\nPeriode: TA ${tahunAjaran} (${semester})${mapelNote}\n\nSalinan cadangan (backup) akan disimpan otomatis sebelum dihapus sehingga bisa dikembalikan kapan saja. Lanjutkan?`
    );
    if (!confirmed) return;

    setProcessing(true);
    setProgress({ current: 0, total: 100, label: 'Membuat salinan backup nilai...' });
    try {
      const res = await executeClassGradeCleanup(
        {
          tahunAjaran,
          semester,
          classes: selectedClasses,
          scope,
          mapelId: onlyThisMapel ? defaultMapelId : undefined,
          namaMapel: onlyThisMapel ? defaultNamaMapel : undefined,
          createdBy
        },
        (current, total, label) => setProgress({ current, total, label })
      );

      setLastCleanedSnapshot(res.snapshot);
      const updatedBackups = await syncGradeCleanupBackupsFromSupabase();
      setBackups(updatedBackups);

      showToast(
        `Nilai berhasil dibersihkan (${res.clearedRaportCount} raport, ${res.clearedNilaiCount} nilai mapel). Cadangan pemulihan tersimpan otomatis!`,
        'success'
      );
      onDataChanged();
    } catch (err: any) {
      showToast(`Gagal membersihkan nilai: ${err?.message || err}`, 'error');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  const handleRestoreBackup = async (snapshot: GradeCleanupBackupSnapshot) => {
    if (
      !confirm(
        `Kembalikan ${snapshot.raport_count} data raport dan ${snapshot.nilai_count} data nilai mapel untuk ${snapshot.classes.join(', ')} (TA ${snapshot.tahun_ajaran} ${snapshot.semester})?`
      )
    ) {
      return;
    }

    setProcessing(true);
    setProgress({ current: 0, total: 100, label: 'Mengembalikan data nilai dari cadangan...' });
    try {
      const res = await restoreGradeCleanupBackup(snapshot.id, (current, total, label) =>
        setProgress({ current, total, label })
      );
      const updatedBackups = await syncGradeCleanupBackupsFromSupabase();
      setBackups(updatedBackups);
      if (lastCleanedSnapshot?.id === snapshot.id) {
        setLastCleanedSnapshot(null);
      }

      showToast(
        `Alhamdulillah! ${res.restoredRaportCount} raport & ${res.restoredNilaiCount} nilai mapel berhasil dikembalikan.`,
        'success'
      );
      onDataChanged();
    } catch (err: any) {
      showToast(`Gagal mengembalikan data nilai: ${err?.message || err}`, 'error');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  const handleDeleteBackup = async (snapshot: GradeCleanupBackupSnapshot) => {
    if (
      !confirm(
        `Hapus permanen salinan cadangan (${snapshot.classes.join(', ')} - ${formatDateTimeId(snapshot.created_at)})? Setelah dihapus permanen, cadangan ini tidak bisa dipulihkan lagi.`
      )
    ) {
      return;
    }
    const next = await deleteGradeCleanupBackup(snapshot.id);
    setBackups(next);
    if (lastCleanedSnapshot?.id === snapshot.id) setLastCleanedSnapshot(null);
    showToast('Salinan cadangan telah dihapus.', 'info');
  };

  return (
    <div className="ui-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="ui-modal w-full max-w-3xl max-h-[90vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-rose-950 via-rose-900 to-amber-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-lg font-display truncate">
                Bersihkan Nilai Kelas &amp; Pemulihan Cadangan
              </h3>
              <p className="text-xs text-rose-200 truncate">
                Hapus nilai per kelas/banyak kelas dengan backup otomatis agar dapat dikembalikan kapan saja.
              </p>
            </div>
          </div>

          <IconButton
            icon={<X className="w-5 h-5" />}
            label="Tutup Jendela"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-white/80 hover:text-white hover:bg-white/10 shrink-0"
          />
        </div>

        {/* TAB SWITCHER */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div role="tablist" aria-label="Mode Pembersihan dan Pemulihan Nilai" className="ui-tabs !p-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'clean'}
              onClick={() => setActiveTab('clean')}
              className={`ui-tab cursor-pointer ${
                activeTab === 'clean' ? 'ui-tab-active' : 'ui-tab-inactive'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Bersihkan Nilai Kelas</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'restore'}
              onClick={() => setActiveTab('restore')}
              className={`ui-tab cursor-pointer tabular-nums ${
                activeTab === 'restore' ? 'ui-tab-active' : 'ui-tab-inactive'
              }`}
            >
              <History className="w-3.5 h-3.5 shrink-0" />
              <span>Kembalikan Nilai ({backups.length})</span>
            </button>
          </div>

          {activeTab === 'restore' && (
            <IconButton
              icon={<RefreshCw className={`w-4 h-4 ${loadingBackups ? 'animate-spin' : ''}`} />}
              label="Muat Ulang Riwayat Cadangan"
              variant="gray"
              size="sm"
              onClick={() => {
                setLoadingBackups(true);
                syncGradeCleanupBackupsFromSupabase()
                  .then(setBackups)
                  .finally(() => setLoadingBackups(false));
              }}
            />
          )}
        </div>

        {/* BODY */}
        <div className="ui-modal-body space-y-4">
          {processing && progress && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-amber-950 tabular-nums">
                <span className="flex items-center gap-2 truncate">
                  <RefreshCw className="w-4 h-4 text-amber-700 animate-spin shrink-0" />
                  <span className="truncate">{progress.label}</span>
                </span>
                <span>
                  {progress.current}/{progress.total}
                </span>
              </div>
              <div className="w-full h-2 bg-amber-200/70 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-600 transition-all duration-150"
                  style={{
                    width: `${progress.total > 0 ? Math.min(100, Math.round((progress.current / progress.total) * 100)) : 0}%`
                  }}
                />
              </div>
            </div>
          )}

          {activeTab === 'clean' ? (
            <>
              {/* BANNER UNDO INSTAN SETELAH PEMBERSIHAN */}
              {lastCleanedSnapshot && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-emerald-950 min-w-0">
                      <strong className="block">
                        Data nilai {lastCleanedSnapshot.classes.join(', ')} telah dibersihkan!
                      </strong>
                      <span className="text-emerald-800">
                        Salah hapus? Klik tombol panah putar di samping untuk langsung mengembalikan ({lastCleanedSnapshot.raport_count} raport, {lastCleanedSnapshot.nilai_count} nilai mapel).
                      </span>
                    </div>
                  </div>
                  <IconButton
                    icon={<RotateCcw className="w-4 h-4" />}
                    label="Kembalikan Nilai yang Baru Saja Dihapus"
                    variant="emerald"
                    size="sm"
                    disabled={processing}
                    onClick={() => handleRestoreBackup(lastCleanedSnapshot)}
                  />
                </div>
              )}

              {/* PERIODE & CAKUPAN */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="ui-label">Tahun Ajaran</label>
                  <select
                    value={tahunAjaran}
                    onChange={e => setTahunAjaran(e.target.value)}
                    aria-label="Tahun Ajaran yang Akan Dibersihkan"
                    className="ui-input !bg-white text-xs font-bold tabular-nums"
                  >
                    {tahunOptions.map(ta => (
                      <option key={ta} value={ta}>{ta}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ui-label">Semester</label>
                  <select
                    value={semester}
                    onChange={e => setSemester(e.target.value as SemesterType)}
                    aria-label="Semester yang Akan Dibersihkan"
                    className="ui-input !bg-white text-xs font-bold"
                  >
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
                <div>
                  <label className="ui-label">Data yang Dibersihkan</label>
                  <select
                    value={scope}
                    onChange={e => setScope(e.target.value as GradeCleanupScope)}
                    aria-label="Cakupan Data Nilai yang Akan Dibersihkan"
                    className="ui-input !bg-white text-xs font-bold"
                  >
                    <option value="both">Keduanya (Raport &amp; Nilai Mapel)</option>
                    <option value="raport">Nilai Raport Saja</option>
                    <option value="nilai_mapel">Nilai Input Guru Mapel Saja</option>
                  </select>
                </div>

                {defaultMapelId && defaultNamaMapel && (
                  <div className="sm:col-span-3 pt-2 border-t border-slate-200">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-950 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onlyThisMapel}
                        onChange={e => setOnlyThisMapel(e.target.checked)}
                        className="w-4 h-4 accent-emerald-700"
                      />
                      <span>
                        Hanya bersihkan mata pelajaran <strong>{defaultNamaMapel}</strong> (hapus centang jika ingin membersihkan seluruh mapel di kelas terpilih)
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* PILIH KELAS */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                      Pilih Kelas ({selectedClasses.length}/{ALL_SANTRIVA_CLASSES.length} dipilih)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Kelas 9A = <strong>Kelas 9 PUTRA</strong>, Kelas 9B = <strong>Kelas 9 PUTRI</strong>, dst.
                    </p>
                  </div>
                  <select
                    value={classPresetValue}
                    onChange={e => handlePresetChange(e.target.value)}
                    aria-label="Pilihan Cepat Kelas"
                    className="ui-input !py-1.5 !w-auto text-xs font-bold cursor-pointer"
                  >
                    <option value="custom" disabled>Pilih Cepat...</option>
                    {defaultKelas && <option value="current">Hanya Kelas Ini ({defaultKelas})</option>}
                    <option value="putra">Semua Kelas PUTRA (7–12)</option>
                    <option value="putri">Semua Kelas PUTRI (7–12)</option>
                    <option value="all">Semua Kelas (12 Kelas)</option>
                    <option value="none">Kosongkan Pilihan</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {ALL_SANTRIVA_CLASSES.map(cls => {
                    const checked = selectedClasses.includes(cls);
                    return (
                      <label
                        key={cls}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                          checked
                            ? 'bg-rose-50 border-rose-400 text-rose-950 shadow-2xs'
                            : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleClass(cls)}
                          className="w-3.5 h-3.5 accent-rose-600 shrink-0"
                        />
                        <span className="truncate">{cls}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* PRATINJAU DAMPAK & JAMINAN BACKUP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Pratinjau Data Terdampak</span>
                  </div>
                  {loadingPreview ? (
                    <p className="text-xs text-amber-800">Menghitung data nilai...</p>
                  ) : preview ? (
                    <ul className="text-xs text-amber-950 space-y-0.5 tabular-nums">
                      <li>
                        • Raport tersimpan: <strong>{preview.raportCount}</strong> santri ({preview.raportWithScoresCount} memiliki nilai mapel)
                      </li>
                      <li>
                        • Nilai input guru mapel: <strong>{preview.nilaiCount}</strong> catatan nilai
                      </li>
                    </ul>
                  ) : (
                    <p className="text-xs text-amber-800">Pilih minimal 1 kelas.</p>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Aman dengan Backup Otomatis</span>
                  </div>
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Sebelum dibersihkan, seluruh nilai lama otomatis dicadangkan. Anda dapat mengembalikannya kapan saja dari tab <strong>Kembalikan Nilai</strong>.
                  </p>
                </div>
              </div>
            </>
          ) : (
            /* TAB 2: KEMBALIKAN NILAI TERHAPUS */
            <div className="space-y-3">
              {loadingBackups ? (
                <div className="py-12 text-center text-slate-500 flex flex-col items-center gap-2">
                  <RefreshCw className="w-6 h-6 animate-spin text-emerald-700" />
                  <span className="text-xs font-semibold">Memuat riwayat cadangan pembersihan...</span>
                </div>
              ) : backups.length === 0 ? (
                <div className="ui-empty py-10">
                  <History className="w-8 h-8 text-slate-400" />
                  <p className="text-sm font-bold text-slate-700">Belum Ada Riwayat Penghapusan Nilai</p>
                  <p className="text-xs text-slate-500 max-w-sm">
                    Setiap kali Anda membersihkan nilai kelas, salinan cadangan lengkap otomatis muncul di sini agar bisa dikembalikan dalam 1 klik.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {backups.map(snap => (
                    <div
                      key={snap.id}
                      className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-slate-900">
                            TA {snap.tahun_ajaran} ({snap.semester})
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-200">
                            {scopeLabel(snap.scope)}
                          </span>
                          {snap.nama_mapel && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                              Mapel: {snap.nama_mapel}
                            </span>
                          )}
                          {snap.restored_at && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Dipulihkan {formatDateTimeId(snap.restored_at)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-emerald-950 break-words">
                          Kelas: {snap.classes.join(', ')}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          Dihapus: <strong>{formatDateTimeId(snap.created_at)}</strong> oleh {snap.created_by} •{' '}
                          <strong>{snap.raport_count}</strong> raport &amp; <strong>{snap.nilai_count}</strong> nilai mapel
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <IconButton
                          icon={<RotateCcw className="w-4 h-4" />}
                          label={`Kembalikan (Restore) Nilai ${snap.classes.join(', ')}`}
                          variant="emerald"
                          size="sm"
                          disabled={processing}
                          onClick={() => handleRestoreBackup(snap)}
                        />
                        <IconButton
                          icon={<Trash2 className="w-4 h-4" />}
                          label="Hapus Permanen Salinan Cadangan Ini"
                          variant="rose"
                          size="sm"
                          disabled={processing}
                          onClick={() => handleDeleteBackup(snap)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="ui-modal-footer !justify-between">
          <IconButton
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="gray"
            onClick={onClose}
            disabled={processing}
          />

          {activeTab === 'clean' && (
            <div className="flex items-center gap-2">
              {backups.length > 0 && (
                <IconButton
                  icon={<History className="w-4 h-4" />}
                  label={`Buka Riwayat & Kembalikan Nilai Terhapus (${backups.length})`}
                  variant="sky"
                  badge={backups.length}
                  onClick={() => setActiveTab('restore')}
                  disabled={processing}
                />
              )}
              <IconButton
                icon={processing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                label={
                  processing
                    ? 'Sedang Membersihkan Nilai...'
                    : `Bersihkan Nilai ${selectedClasses.length} Kelas Terpilih`
                }
                variant="rose"
                disabled={processing || selectedClasses.length === 0}
                onClick={handleExecuteClean}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
