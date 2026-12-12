import { useState, useMemo } from 'react';
import {
  X, History, RotateCcw, Save, Clock, User, Layers,
  PlusCircle, MinusCircle, RefreshCw, CheckCircle2
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { KBM_DAYS, KBM_CLASSES, KBM_HOURS_DEF, type DayOfWeek } from '../../types/jadwal';
import type { JadwalVersionEntry } from '../../services/jadwalHistoryService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  versions: JadwalVersionEntry[];
  onCreateManualSnapshot: (label: string) => Promise<void>;
  onRestoreVersion: (version: JadwalVersionEntry) => Promise<void>;
}

const ACTION_BADGE_MAP: Record<string, { label: string; cls: string }> = {
  initial: { label: 'Awal', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  edit_slot: { label: 'Edit Slot', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  add_slot: { label: 'Tambah Slot', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  delete_slot: { label: 'Hapus Slot', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  swap_slot: { label: 'Tukar Slot', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  import_excel: { label: 'Import Excel/CSV', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  import_image: { label: 'Import Gambar AI', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  ai_planner: { label: 'AI Planner', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  manual_snapshot: { label: 'Snapshot Manual', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  restore: { label: 'Pemulihan Versi', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  reset: { label: 'Reset Default', cls: 'bg-rose-100 text-rose-900 border-rose-300' }
};

export function JadwalHistoryModal({
  isOpen,
  onClose,
  tahunAjaran,
  semester,
  versions,
  onCreateManualSnapshot,
  onRestoreVersion
}: Props) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [previewDay, setPreviewDay] = useState<DayOfWeek>('Sabtu');
  const [viewMode, setViewMode] = useState<'diff' | 'matriks'>('matriks');
  const [snapshotNote, setSnapshotNote] = useState('');
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const activeVersion = useMemo(() => {
    if (versions.length === 0) return null;
    return versions.find(v => v.id === selectedId) || versions[0];
  }, [versions, selectedId]);

  const activeSlotLookup = useMemo(() => {
    const map = new Map<string, typeof versions[0]['slots'][0]>();
    if (!activeVersion) return map;
    activeVersion.slots.forEach(s => {
      map.set(`${s.hari}_${s.jam_ke}_${s.kelas}`, s);
    });
    return map;
  }, [activeVersion]);

  if (!isOpen) return null;

  const handleSaveSnapshot = async () => {
    const label = snapshotNote.trim() || `Arsip Jadwal ${new Date().toLocaleDateString('id-ID')}`;
    setSavingSnapshot(true);
    try {
      await onCreateManualSnapshot(label);
      setSnapshotNote('');
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleRestore = async () => {
    if (!activeVersion) return;
    if (!confirm(`Pulihkan jadwal pelajaran ke "${activeVersion.version_label}" (${activeVersion.total_slots} slot)?\n\nVersi saat ini tetap tersimpan di log riwayat.`)) {
      return;
    }
    setRestoring(true);
    try {
      await onRestoreVersion(activeVersion);
      onClose();
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="ui-overlay" onClick={onClose}>
      <div
        className="ui-modal w-full max-w-6xl flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shadow-md shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black truncate">
                Log &amp; Riwayat Versi Jadwal Pelajaran
              </h3>
              <p className="text-xs text-emerald-200 truncate">
                TA {tahunAjaran} ({semester}) • {versions.length} versi tercatat otomatis setiap perubahan
              </p>
            </div>
          </div>

          <IconButton
            onClick={onClose}
            icon={<X className="w-5 h-5" />}
            label="Tutup Log Riwayat Jadwal"
            variant="ghost"
            size="sm"
            className="text-white/80 hover:text-white hover:bg-white/10"
          />
        </div>

        {/* BAR SIMPAN SNAPSHOT MANUAL */}
        <div className="px-4 sm:px-5 py-3 bg-emerald-50/70 border-b border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex-1 flex items-center gap-2">
            <input
              type="text"
              value={snapshotNote}
              onChange={e => setSnapshotNote(e.target.value)}
              placeholder="Catatan versi baru (cth: Revisi Ramadhan / Perubahan Guru Fikih)..."
              className="flex-1 text-xs sm:text-sm px-3.5 py-2 bg-white border border-emerald-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <IconButton
              onClick={handleSaveSnapshot}
              disabled={savingSnapshot}
              icon={savingSnapshot ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              label="Simpan Snapshot Versi Jadwal Saat Ini"
              variant="emerald"
              size="md"
            />
          </div>
        </div>

        {/* BODY: KIRI DAFTAR VERSI, KANAN PRATINJAU MATRIKS & DIFF */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* KOLOM KIRI: LIST VERSI */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto max-h-56 lg:max-h-none p-3 space-y-2 bg-slate-50/60">
            {versions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Belum ada riwayat versi jadwal tersimpan.
              </div>
            ) : (
              versions.map((v, idx) => {
                const isSelected = activeVersion?.id === v.id;
                const badge = ACTION_BADGE_MAP[v.action_type] || ACTION_BADGE_MAP.edit_slot;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedId(v.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-500/20 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-emerald-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-black px-2 py-0.5 rounded-lg bg-emerald-900 text-white">
                          v{v.version_number}
                        </span>
                        {idx === 0 && (
                          <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                            Aktif
                          </span>
                        )}
                      </div>
                      <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-slate-900 line-clamp-2 leading-snug">
                      {v.version_label}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1.5 text-[10.5px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(v.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3" />
                        {v.created_by}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 text-[10px] font-bold">
                      <span className="text-slate-600 inline-flex items-center gap-1">
                        <Layers className="w-3 h-3" /> {v.total_slots} slot
                      </span>
                      {v.changed_count > 0 && <span className="text-sky-700">~{v.changed_count} ubah</span>}
                      {v.added_count > 0 && <span className="text-emerald-700">+{v.added_count} baru</span>}
                      {v.removed_count > 0 && <span className="text-rose-700">-{v.removed_count} hapus</span>}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* KOLOM KANAN: DETAIL VERSI */}
          <div className="lg:col-span-8 flex flex-col overflow-hidden bg-white">
            {activeVersion ? (
              <>
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div>
                    <h4 className="text-sm font-black text-emerald-950">
                      {activeVersion.version_label}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Disimpan oleh <strong>{activeVersion.created_by}</strong> • {activeVersion.total_slots} slot jadwal
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1 text-xs">
                      <button
                        type="button"
                        onClick={() => setViewMode('matriks')}
                        className={`px-2.5 py-1 rounded-lg font-bold transition ${
                          viewMode === 'matriks' ? 'bg-emerald-800 text-white shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Matriks Jadwal
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('diff')}
                        className={`px-2.5 py-1 rounded-lg font-bold transition ${
                          viewMode === 'diff' ? 'bg-emerald-800 text-white shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Rincian Perubahan ({activeVersion.change_details.length})
                      </button>
                    </div>

                    <IconButton
                      onClick={handleRestore}
                      disabled={restoring}
                      icon={restoring ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                      label={`Pulihkan Jadwal ke Versi v${activeVersion.version_number}`}
                      variant="amber"
                      size="sm"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {viewMode === 'matriks' ? (
                    <>
                      {/* Filter Hari */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                        {KBM_DAYS.map(d => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setPreviewDay(d)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                              previewDay === d
                                ? 'bg-emerald-800 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>

                      {/* Tabel Matriks Versi */}
                      <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                        <table className="w-full text-center text-[11px] border-collapse min-w-[600px]">
                          <thead className="bg-emerald-950 text-white font-bold">
                            <tr>
                              <th className="p-2 border border-emerald-900 w-20">Jam</th>
                              {KBM_CLASSES.map(cls => (
                                <th key={cls} className="p-2 border border-emerald-900">{cls}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {KBM_HOURS_DEF.map(h => (
                              <tr key={h.jam_ke} className="hover:bg-emerald-50/20">
                                <td className="p-2 border border-slate-100 bg-slate-50 font-bold text-slate-700 text-left">
                                  <div>Jam {h.jam_ke}</div>
                                  <div className="text-[9px] text-slate-400 font-normal">{h.waktu}</div>
                                </td>
                                {KBM_CLASSES.map(cls => {
                                  const slot = activeSlotLookup.get(`${previewDay}_${h.jam_ke}_${cls}`);
                                  return (
                                    <td
                                      key={cls}
                                      className={`p-1.5 border border-slate-100 ${
                                        slot?.is_kbm_bersama ? 'bg-emerald-50/70' : ''
                                      }`}
                                    >
                                      {slot ? (
                                        <div className="space-y-0.5">
                                          <span className="inline-block px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-black text-[9.5px]">
                                            {slot.kode_slot}
                                          </span>
                                          <div className="font-bold text-slate-900 text-[10px] truncate max-w-[90px] mx-auto" title={slot.nama_mapel}>
                                            {slot.nama_mapel}
                                          </div>
                                          <div className="text-[9px] text-slate-500 truncate max-w-[90px] mx-auto" title={slot.nama_guru}>
                                            {slot.nama_guru}
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="text-slate-300">-</span>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      {activeVersion.change_details.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                          <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                          <span>Snapshot penuh tanpa perubahan sel dibandingkan versi sebelumnya.</span>
                        </div>
                      ) : (
                        activeVersion.change_details.map((ch, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                              ch.type === 'added'
                                ? 'bg-emerald-50/60 border-emerald-200'
                                : ch.type === 'removed'
                                ? 'bg-rose-50/60 border-rose-200'
                                : 'bg-sky-50/60 border-sky-200'
                            }`}
                          >
                            {ch.type === 'added' ? (
                              <PlusCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : ch.type === 'removed' ? (
                              <MinusCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            ) : (
                              <RefreshCw className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="font-extrabold text-slate-900">
                                {ch.hari} • Jam ke-{ch.jam_ke} • Kelas {ch.kelas}
                              </div>
                              {ch.before && (
                                <p className="text-[11px] text-rose-700 line-through mt-0.5">
                                  Sebelum: {ch.before}
                                </p>
                              )}
                              {ch.after && (
                                <p className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                                  Sesudah: {ch.after}
                                </p>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-16 text-center text-xs text-slate-400">
                Pilih salah satu versi jadwal di sebelah kiri untuk melihat rinciannya.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
