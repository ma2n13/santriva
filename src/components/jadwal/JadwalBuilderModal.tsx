import React, { useState, useEffect } from 'react';
import { X, Check, Copy, ArrowLeftRight, Plus } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { KBM_DAYS, KBM_CLASSES, KBM_HOURS_DEF } from '../../types/jadwal';
import type { JadwalSlot, MasterGuru, MasterGuruMapel, DayOfWeek } from '../../types/jadwal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentTahunAjaran: string;
  currentSemester: 'Ganjil' | 'Genap';
  teachers: MasterGuru[];
  mapels: MasterGuruMapel[];
  allSlots: JadwalSlot[];
  onAddSlot: (newSlot: JadwalSlot) => void;
  onDuplicate: (targetTA: string, targetSem: 'Ganjil' | 'Genap') => void;
  onSwapSlots: (slotIdA: string, slotIdB: string) => void;
}

export default function JadwalBuilderModal({
  isOpen,
  onClose,
  currentTahunAjaran,
  currentSemester,
  teachers,
  mapels,
  allSlots,
  onAddSlot,
  onDuplicate,
  onSwapSlots
}: Props) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  const [activeTab, setActiveTab] = useState<'add' | 'duplicate' | 'swap'>('add');

  // State Tab Add
  const [day, setDay] = useState<DayOfWeek>('Sabtu');
  const [jamKe, setJamKe] = useState<number>(1);
  const [kelas, setKelas] = useState<string>('VII');
  const [selectedGuru, setSelectedGuru] = useState<string>(teachers[0]?.kode || '');
  const [selectedMapelIdx, setSelectedMapelIdx] = useState<number>(1);
  const [isKbmBersama, setIsKbmBersama] = useState<boolean>(false);

  // State Tab Duplicate
  const [targetTA, setTargetTA] = useState<string>('2027/2028');
  const [targetSem, setTargetSem] = useState<'Ganjil' | 'Genap'>('Genap');

  // State Tab Swap
  const [swapSlotIdA, setSwapSlotIdA] = useState<string>('');
  const [swapSlotIdB, setSwapSlotIdB] = useState<string>('');

  useEffect(() => {
    if (isOpen && !selectedGuru && teachers[0]?.kode) {
      setSelectedGuru(teachers[0].kode);
    }
  }, [isOpen, teachers, selectedGuru]);

  if (!isOpen) return null;

  const availableMapels = mapels.filter(m => m.kode_guru.toUpperCase() === selectedGuru.toUpperCase());

  const handleTeacherChange = (kode: string) => {
    setSelectedGuru(kode);
    const tMapels = mapels.filter(m => m.kode_guru.toUpperCase() === kode.toUpperCase());
    if (tMapels.length > 0) setSelectedMapelIdx(tMapels[0].index_mapel);
    else setSelectedMapelIdx(1);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hourDef = KBM_HOURS_DEF.find(h => h.jam_ke === jamKe) || KBM_HOURS_DEF[0];
    const teacherObj = teachers.find(t => t.kode.toUpperCase() === selectedGuru.toUpperCase());
    const mapelObj = availableMapels.find(m => m.index_mapel === Number(selectedMapelIdx));

    const kodeSlot = `${selectedGuru}${selectedMapelIdx}`;
    const namaGuru = teacherObj ? teacherObj.nama_guru : `Guru ${selectedGuru}`;
    const namaMapel = mapelObj ? mapelObj.nama_mapel : `Mapel ${kodeSlot}`;

    const slotId = `${currentTahunAjaran}_${currentSemester}_${day}_${jamKe}_${kelas.replace(' ', '_')}`;

    const newSlot: JadwalSlot = {
      id: slotId,
      tahun_ajaran: currentTahunAjaran,
      semester: currentSemester,
      hari: day,
      jam_ke: jamKe,
      waktu: hourDef.waktu,
      kelas,
      kode_slot: kodeSlot,
      kode_guru: selectedGuru,
      index_mapel: Number(selectedMapelIdx),
      nama_guru: namaGuru,
      nama_mapel: namaMapel,
      is_kbm_bersama: isKbmBersama,
      updated_at: new Date().toISOString()
    };

    onAddSlot(newSlot);
    onClose();
  };

  const handleDuplicateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTA.trim()) return;
    onDuplicate(targetTA.trim(), targetSem);
    onClose();
  };

  const handleSwapSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!swapSlotIdA || !swapSlotIdB || swapSlotIdA === swapSlotIdB) {
      alert('Pilih dua slot yang berbeda untuk ditukar posisinya.');
      return;
    }
    onSwapSlots(swapSlotIdA, swapSlotIdB);
    onClose();
  };

  return (
    <div className="ui-overlay">
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-lg flex flex-col"
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-5 sm:p-6 flex items-center justify-between cursor-move select-none"
        >
          <div>
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
              Perencana Jadwal
            </span>
            <h3 className="text-base sm:text-lg font-black text-white mt-0.5 leading-snug">
              Alat Perencanaan &amp; Builder Jadwal
            </h3>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            tooltip={true}
            className="text-white hover:text-amber-300 hover:bg-white/10"
            size="sm"
          />
        </div>

        {/* Tab Selector */}
        <div className="flex border-b border-slate-100 bg-slate-50/80 p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('add')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'add'
                ? 'bg-white text-emerald-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Slot</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('duplicate')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'duplicate'
                ? 'bg-white text-emerald-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplikasi TA/Sem</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('swap')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'swap'
                ? 'bg-white text-emerald-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Tukar Jadwal (Swap)</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {activeTab === 'add' && (
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="ui-label">Hari</label>
                  <select
                    value={day}
                    onChange={e => setDay(e.target.value as DayOfWeek)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    {KBM_DAYS.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label className="ui-label">Jam Ke</label>
                  <select
                    value={jamKe}
                    onChange={e => setJamKe(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    {KBM_HOURS_DEF.map(h => (
                      <option key={h.jam_ke} value={h.jam_ke}>{h.label} ({h.waktu})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="ui-label">Kelas</label>
                  <select
                    value={kelas}
                    onChange={e => setKelas(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    {KBM_CLASSES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="ui-label">Guru Pengampu</label>
                <select
                  value={selectedGuru}
                  onChange={e => handleTeacherChange(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                >
                  {teachers.map(t => (
                    <option key={t.kode} value={t.kode}>
                      [{t.kode}] {t.nama_guru} {t.hari_mengajar ? `(${t.hari_mengajar})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="ui-label">Mata Pelajaran</label>
                <select
                  value={selectedMapelIdx}
                  onChange={e => setSelectedMapelIdx(Number(e.target.value))}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                >
                  {availableMapels.length > 0 ? (
                    availableMapels.map(m => (
                      <option key={m.id} value={m.index_mapel}>
                        Mapel {m.index_mapel}: {m.nama_mapel} ({m.kategori || 'Pesantren'})
                      </option>
                    ))
                  ) : (
                    <option value={1}>Mapel {selectedGuru}1</option>
                  )}
                </select>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isKbmBersama}
                    onChange={e => setIsKbmBersama(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    KBM Bersama (Gabungan Paralel IX A &amp; IX B)
                  </span>
                </label>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <IconButton onClick={onClose} icon={<X className="w-4 h-4" />} label="Batal" variant="gray" tooltip={true} />
                <IconButton type="submit" icon={<Check className="w-4 h-4" />} label="Pasang Slot Jadwal" variant="emerald" tooltip={true} />
              </div>
            </form>
          )}

          {activeTab === 'duplicate' && (
            <form onSubmit={handleDuplicateSubmit} className="space-y-4">
              <div className="p-3.5 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-900 leading-relaxed">
                Fitur ini akan menyalin seluruh slot jadwal dari periode saat ini (<strong>{currentTahunAjaran} - {currentSemester}</strong>) ke periode target baru, sehingga Anda tidak perlu menyusun dari nol.
              </div>

              <div>
                <label className="ui-label">Target Tahun Ajaran Baru</label>
                <input
                  type="text"
                  required
                  placeholder="cth: 2027/2028"
                  value={targetTA}
                  onChange={e => setTargetTA(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold outline-none"
                />
              </div>

              <div>
                <label className="ui-label">Target Semester</label>
                <select
                  value={targetSem}
                  onChange={e => setTargetSem(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold outline-none"
                >
                  <option value="Ganjil">Semester Ganjil</option>
                  <option value="Genap">Semester Genap</option>
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <IconButton onClick={onClose} icon={<X className="w-4 h-4" />} label="Batal" variant="gray" tooltip={true} />
                <IconButton type="submit" icon={<Copy className="w-4 h-4" />} label="Salin &amp; Duplikasi Jadwal" variant="amber" tooltip={true} />
              </div>
            </form>
          )}

          {activeTab === 'swap' && (
            <form onSubmit={handleSwapSubmit} className="space-y-4">
              <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
                Tukar posisi mengajar antara dua jadwal dengan cepat tanpa mengubah data lainnya.
              </div>

              <div>
                <label className="ui-label">Pilih Slot Pertama (A)</label>
                <select
                  value={swapSlotIdA}
                  onChange={e => setSwapSlotIdA(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                >
                  <option value="">-- Pilih Slot A --</option>
                  {allSlots.slice(0, 150).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.hari} Jam {s.jam_ke} - Kelas {s.kelas}: [{s.kode_slot}] {s.nama_mapel} ({s.nama_guru})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="ui-label">Pilih Slot Kedua (B)</label>
                <select
                  value={swapSlotIdB}
                  onChange={e => setSwapSlotIdB(e.target.value)}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium"
                >
                  <option value="">-- Pilih Slot B --</option>
                  {allSlots.slice(0, 150).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.hari} Jam {s.jam_ke} - Kelas {s.kelas}: [{s.kode_slot}] {s.nama_mapel} ({s.nama_guru})
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <IconButton onClick={onClose} icon={<X className="w-4 h-4" />} label="Batal" variant="gray" tooltip={true} />
                <IconButton type="submit" icon={<ArrowLeftRight className="w-4 h-4" />} label="Tukar Posisi Jadwal" variant="emerald" tooltip={true} />
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
