import React, { useState } from 'react';
import { 
  X, Sparkles, CheckCircle2, Clock, BookOpen, 
  RefreshCw, Check, ShieldCheck, Layers, Download, FileText, 
  Calendar, Edit3
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { exportJadwalToExcelOfficial, exportJadwalToPdfOfficial } from '../../services/jadwalExportService';
import { 
  generateAiSchedule, 
  type GeneratedScheduleResult, 
  type AiPlanProgress 
} from '../../services/aiSchedulePlannerService';
import { 
  KBM_DAYS, 
  KBM_CLASSES, 
  KBM_HOURS_DEF,
  type MasterGuru, 
  type MasterGuruMapel, 
  type BebanMengajarGuru, 
  type JadwalSlot,
  type DayOfWeek
} from '../../types/jadwal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  teachers: MasterGuru[];
  mapels: MasterGuruMapel[];
  bebanList: BebanMengajarGuru[];
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  onApplyGeneratedSchedule: (slots: JadwalSlot[]) => void;
}

export default function AiSchedulePlannerModal({
  isOpen,
  onClose,
  teachers,
  mapels,
  bebanList,
  tahunAjaran,
  semester,
  onApplyGeneratedSchedule
}: Props) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<AiPlanProgress | null>(null);
  const [result, setResult] = useState<GeneratedScheduleResult | null>(null);

  // Preview & Edit State
  const [previewDay, setPreviewDay] = useState<DayOfWeek>('Sabtu');
  const [editingSlot, setEditingSlot] = useState<JadwalSlot | null>(null);

  if (!isOpen) return null;

  const handleStartAiPlanning = async () => {
    setIsRunning(true);
    setResult(null);

    try {
      const generated = await generateAiSchedule(
        teachers,
        mapels,
        bebanList,
        tahunAjaran,
        semester,
        p => setProgress(p)
      );
      setResult(generated);
    } catch (err: any) {
      console.error('Gagal menjalankan AI Planner:', err);
      alert('Terjadi kesalahan saat menyusun jadwal: ' + err?.message);
    } finally {
      setIsRunning(false);
    }
  };

  const handleApply = () => {
    if (!result || result.slots.length === 0) return;
    if (confirm(`Terapkan ${result.slots.length} slot rancangan AI ini ke jadwal aktif TA ${tahunAjaran} (${semester})?`)) {
      onApplyGeneratedSchedule(result.slots);
      onClose();
    }
  };

  // Handler update slot pada hasil preview AI
  const handleUpdateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot || !result) return;
    const updatedSlots = result.slots.map(s => s.id === editingSlot.id ? editingSlot : s);
    setResult({
      ...result,
      slots: updatedSlots
    });
    setEditingSlot(null);
  };

  return (
    <div className="ui-overlay">
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-5xl flex flex-col"
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-5 sm:p-6 flex items-center justify-between cursor-move select-none"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 text-emerald-950 flex items-center justify-center shadow-lg shrink-0">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
                AI Constraint Solver • Drag Header untuk Geser
              </span>
              <h3 className="text-base sm:text-lg font-black text-white mt-0.5 leading-snug">
                Perancang Jadwal Berbasis AI
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            tooltip={true}
            variant="ghost"
            className="text-white hover:text-amber-300 hover:bg-white/10"
            size="sm"
          />
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Aturan & Pedoman Penjadwalan */}
          <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl space-y-2">
            <h4 className="font-black text-emerald-950 flex items-center gap-2 text-xs uppercase tracking-wide">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Aturan &amp; Batasan Otomatis yang Diterapkan:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
              <div className="p-2.5 bg-white rounded-xl border border-emerald-100 flex items-start gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-950 block">Jam 1 s.d. 4 (Pagi)</strong>
                  <span>Khusus Pelajaran Kitab Pesantren / Diniyyah (Nahwu, Shorof, Fikih, Hadits, dll).</span>
                </div>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-emerald-100 flex items-start gap-2">
                <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-950 block">Jam 5 s.d. 7 (Siang)</strong>
                  <span>Khusus Pelajaran Kurikulum Depag / Kemenag / Umum (B. Indo, MTK, IPA, IPS, dll).</span>
                </div>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-emerald-100 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-950 block">Kesiapan Mengajar Guru</strong>
                  <span>Hanya menempatkan guru pada hari &amp; jam sesuai kesediaan waktu masing-masing.</span>
                </div>
              </div>
              <div className="p-2.5 bg-white rounded-xl border border-emerald-100 flex items-start gap-2">
                <Layers className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-emerald-950 block">Bebas Bentrok &amp; KBM Bersama</strong>
                  <span>Menjamin 0 bentrok guru &amp; mensinkronkan paralel IX A &amp; IX B secara cerdas.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Stepper Progress saat AI Berjalan */}
          {isRunning && progress && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between font-bold text-slate-700">
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />
                  {progress.message}
                </span>
                <span className="text-emerald-900 font-black">{progress.percentage}%</span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div 
                  className="bg-gradient-to-r from-emerald-600 to-teal-500 h-full rounded-full transition-all duration-300"
                  style={{ width: `${progress.percentage}%` }}
                />
              </div>
            </div>
          )}

          {/* Kartu Hasil Rancangan AI */}
          {result && (
            <div className="space-y-4 animate-in slide-in-from-top-2">
              <div className="p-4 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white rounded-2xl flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300">
                    Hasil Penyusunan AI
                  </span>
                  <h4 className="text-base font-black text-white mt-0.5">
                    {result.slots.length} Slot Terjadwal Sempurna
                  </h4>
                  <p className="text-xs text-emerald-200 mt-0.5">
                    Waktu komputasi: {result.executionTimeMs} ms • Bentrok: <strong>{result.conflictsCount} Bentrok (100% Bersih!)</strong>
                  </p>
                </div>
                
                {/* Tombol Unduh Excel & PDF Rancangan AI Langsung */}
                <div className="flex flex-wrap items-center gap-2">
                  <IconButton
                    type="button"
                    onClick={() => exportJadwalToExcelOfficial(result.slots, teachers, tahunAjaran)}
                    icon={<Download className="w-3.5 h-3.5" />}
                    label="Unduh Excel Resmi"
                    variant="emerald"
                    size="sm"
                  />
                  <IconButton
                    type="button"
                    onClick={() => exportJadwalToPdfOfficial(result.slots, teachers, tahunAjaran)}
                    icon={<FileText className="w-3.5 h-3.5 text-emerald-800" />}
                    label="Unduh PDF Resmi"
                    variant="gray"
                    size="sm"
                  />
                </div>
              </div>

              {/* Rincian Alokasi Per Kelas */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-white space-y-2.5">
                <span className="font-black text-slate-900 uppercase tracking-wide block text-xs">
                  Rincian Pembagian Jam Per Rombel (Target 42 Jam / Minggu):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(result.summaryPerClass).map(([cls, info]) => (
                    <div key={cls} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <span className="font-black text-emerald-950 text-xs block">Kelas {cls}</span>
                      <span className="text-[11px] text-slate-600 block mt-0.5">
                        Kitab: <strong>{info.pesantren} Jam</strong>
                      </span>
                      <span className="text-[11px] text-slate-600 block">
                        Depag: <strong>{info.depag} Jam</strong>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded inline-block mt-1">
                        Total {info.total} Jam
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* PREVIEW INTERAKTIF RANCANGAN JADWAL AI (BISA DIKLIK & DIEDIT) */}
              <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-xs">
                <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-800" />
                    <span className="font-black text-slate-900 text-xs uppercase tracking-wide">
                      Preview Matriks Jadwal AI (Klik Slot untuk Edit)
                    </span>
                  </div>
                  {/* Tab Pilihan Hari */}
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {KBM_DAYS.map(day => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setPreviewDay(day)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          previewDay === day
                            ? 'bg-emerald-800 text-white shadow-xs font-black'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto p-2">
                  <table className="w-full text-center border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-emerald-50/70 border-b border-emerald-200 text-emerald-950 font-black">
                        <th className="p-2 w-20 text-left border-r border-emerald-200">Jam</th>
                        {KBM_CLASSES.map(cls => (
                          <th key={cls} className="p-2 border-r border-emerald-200 last:border-r-0 min-w-[100px]">
                            Kelas {cls}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {KBM_HOURS_DEF.map(hour => {
                        const isAfterJam4 = hour.jam_ke === 5;
                        return (
                          <React.Fragment key={hour.jam_ke}>
                            {isAfterJam4 && (
                              <tr className="bg-amber-50 text-amber-900 font-extrabold text-[10px]">
                                <td className="p-1 text-left border-r border-amber-200 font-mono">09.55-10.15</td>
                                <td colSpan={KBM_CLASSES.length} className="p-1 uppercase tracking-wider">
                                  ☕ Istirahat &amp; Rehat Dhuha
                                </td>
                              </tr>
                            )}
                            <tr className="hover:bg-slate-50/60">
                              <td className="p-2 text-left font-black border-r border-slate-200 bg-slate-50/40 text-slate-700">
                                <span>Jam {hour.jam_ke}</span>
                                <span className="block text-[10px] text-slate-400 font-normal">{hour.waktu}</span>
                              </td>
                              {KBM_CLASSES.map(cls => {
                                const slot = result.slots.find(s => s.hari === previewDay && s.jam_ke === hour.jam_ke && s.kelas === cls);
                                return (
                                  <td
                                    key={cls}
                                    onClick={() => slot && setEditingSlot(slot)}
                                    className={`p-1.5 border-r border-slate-100 last:border-r-0 cursor-pointer transition-colors ${
                                      slot?.is_kbm_bersama 
                                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950' 
                                        : slot 
                                        ? 'hover:bg-amber-50/70' 
                                        : 'bg-slate-50/30'
                                    }`}
                                    title={slot ? `Klik untuk edit slot ${slot.kode_slot} - ${slot.nama_mapel} (${slot.nama_guru})` : 'Slot kosong'}
                                  >
                                    {slot ? (
                                      <div className="flex flex-col items-center">
                                        <span className={`px-1.5 py-0.2 rounded font-black text-[10px] ${
                                          slot.is_kbm_bersama ? 'bg-emerald-700 text-white' : 'bg-amber-400 text-emerald-950'
                                        }`}>
                                          {slot.kode_slot}
                                        </span>
                                        <span className="font-bold text-slate-900 truncate max-w-[95px] mt-0.5">
                                          {slot.nama_mapel}
                                        </span>
                                        <span className="text-[10px] text-slate-500 truncate max-w-[95px]">
                                          {slot.nama_guru}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="text-slate-300 italic text-[10px]">-</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* MODAL POPUP EDIT SLOT PREVIEW AI */}
              {editingSlot && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl space-y-3 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-emerald-950 text-xs flex items-center gap-1.5">
                      <Edit3 className="w-4 h-4 text-emerald-700" />
                      Edit Slot Preview AI: {editingSlot.hari} • Jam {editingSlot.jam_ke} • Kelas {editingSlot.kelas}
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setEditingSlot(null)}
                      className="text-slate-400 hover:text-slate-700 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <form onSubmit={handleUpdateSlot} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Kode Slot / Guru</label>
                      <input
                        type="text"
                        value={editingSlot.kode_slot}
                        onChange={e => setEditingSlot({ ...editingSlot, kode_slot: e.target.value })}
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Nama Mapel</label>
                      <input
                        type="text"
                        value={editingSlot.nama_mapel}
                        onChange={e => setEditingSlot({ ...editingSlot, nama_mapel: e.target.value })}
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 font-bold text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Nama Guru</label>
                      <input
                        type="text"
                        value={editingSlot.nama_guru}
                        onChange={e => setEditingSlot({ ...editingSlot, nama_guru: e.target.value })}
                        className="w-full p-2 bg-white rounded-xl border border-slate-300 font-bold text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center justify-end gap-2 pt-1">
                      <IconButton
                        type="button"
                        onClick={() => setEditingSlot(null)}
                        label="Batal"
                        variant="gray"
                        size="sm"
                      />
                      <IconButton
                        type="submit"
                        icon={<Check className="w-3.5 h-3.5" />}
                        label="Simpan Perubahan Slot"
                        variant="emerald"
                        size="sm"
                      />
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Batal"
            tooltip={true}
            variant="gray"
          />

          <div className="flex items-center gap-2">
            <IconButton
              disabled={isRunning}
              onClick={handleStartAiPlanning}
              icon={isRunning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              label={isRunning ? 'Menyusun...' : result ? 'Rancang Ulang AI' : 'Mulai Rancang Jadwal AI'}
              tooltip={true}
              variant="amber"
            />

            {result && (
              <IconButton
                onClick={handleApply}
                icon={<Check className="w-4 h-4" />}
                label={`Terapkan ${result.slots.length} Jadwal ke Santriva`}
                tooltip={true}
                variant="emerald"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
