import React, { useState, useEffect } from 'react';
import { X, Check, Trash2, AlertTriangle, Clock, Calendar } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import type { JadwalSlot, MasterGuru, MasterGuruMapel } from '../../types/jadwal';

interface Props {
  slot: JadwalSlot | null;
  teachers: MasterGuru[];
  mapels: MasterGuruMapel[];
  onClose: () => void;
  onSave: (updated: JadwalSlot) => void;
  onDelete?: (slotId: string) => void;
}

export default function JadwalSlotDetailModal({
  slot,
  teachers,
  mapels,
  onClose,
  onSave,
  onDelete
}: Props) {
  const { handleProps, modalStyle } = useDraggableModal(Boolean(slot));

  const [selectedKodeGuru, setSelectedKodeGuru] = useState<string>(slot?.kode_guru || '');
  const [selectedIndexMapel, setSelectedIndexMapel] = useState<number>(slot?.index_mapel || 1);
  const [isKbmBersama, setIsKbmBersama] = useState<boolean>(slot?.is_kbm_bersama || false);
  const [ruangan, setRuangan] = useState<string>(slot?.ruangan || '');
  const [catatan, setCatatan] = useState<string>(slot?.catatan || '');

  useEffect(() => {
    if (!slot) return;
    setSelectedKodeGuru(slot.kode_guru || '');
    setSelectedIndexMapel(slot.index_mapel || 1);
    setIsKbmBersama(Boolean(slot.is_kbm_bersama));
    setRuangan(slot.ruangan || '');
    setCatatan(slot.catatan || '');
  }, [slot]);

  if (!slot) return null;

  // Filter mapel yang tersedia untuk guru yang dipilih
  const availableMapels = mapels.filter(m => m.kode_guru.toUpperCase() === selectedKodeGuru.toUpperCase());
  const selectedTeacher = teachers.find(t => t.kode.toUpperCase() === selectedKodeGuru.toUpperCase());

  const handleTeacherChange = (newKode: string) => {
    setSelectedKodeGuru(newKode);
    const teacherMapels = mapels.filter(m => m.kode_guru.toUpperCase() === newKode.toUpperCase());
    if (teacherMapels.length > 0) {
      setSelectedIndexMapel(teacherMapels[0].index_mapel);
    } else {
      setSelectedIndexMapel(1);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const teacherObj = teachers.find(t => t.kode.toUpperCase() === selectedKodeGuru.toUpperCase());
    const mapelObj = availableMapels.find(m => m.index_mapel === Number(selectedIndexMapel));

    const kodeSlot = `${selectedKodeGuru}${selectedIndexMapel}`;
    const namaGuru = teacherObj ? teacherObj.nama_guru : `Guru ${selectedKodeGuru}`;
    const namaMapel = mapelObj ? mapelObj.nama_mapel : `Mapel ${kodeSlot}`;

    const updated: JadwalSlot = {
      ...slot,
      kode_guru: selectedKodeGuru,
      index_mapel: Number(selectedIndexMapel),
      kode_slot: kodeSlot,
      nama_guru: namaGuru,
      nama_mapel: namaMapel,
      is_kbm_bersama: isKbmBersama,
      ruangan: ruangan.trim() || undefined,
      catatan: catatan.trim() || undefined,
      updated_at: new Date().toISOString()
    };

    onSave(updated);
  };

  return (
    <div className="ui-overlay" onClick={onClose}>
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-lg"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="ui-modal-header cursor-move select-none"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center font-black text-sm shrink-0 tabular-nums">
              {slot.kode_slot || '+'}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="ui-badge ui-badge-amber !text-[10px] uppercase tracking-wider">
                  Kelas {slot.kelas}
                </span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {slot.hari}, Jam ke-{slot.jam_ke}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mt-0.5 leading-snug font-display truncate">
                Detail &amp; Edit Slot Jadwal
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup Modal"
            variant="ghost"
            size="sm"
          />
        </div>

        {/* Content Form dengan Sticky Footer */}
        <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-4">
          {/* Info Waktu & Hari */}
          <div className="p-3 bg-emerald-50/70 rounded-2xl border border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-emerald-900 tabular-nums">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-700" />
              <span>Hari: <strong>{slot.hari}</strong></span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>Pukul: <strong>{slot.waktu}</strong></span>
            </div>
          </div>

          {/* Pilih Guru / Ustadz */}
          <div>
            <label className="ui-label">
              Guru / Ustadz Pengampu *
            </label>
            <select
              value={selectedKodeGuru}
              onChange={e => handleTeacherChange(e.target.value)}
              required
              className="ui-input font-semibold"
            >
              <option value="" disabled>-- Pilih Guru Pengampu --</option>
              {teachers.map(t => (
                <option key={t.kode} value={t.kode}>
                  [{t.kode}] {t.nama_guru} {t.hari_mengajar ? `(${t.hari_mengajar})` : ''}
                </option>
              ))}
            </select>
            {selectedTeacher && (
              <p className="ui-helper-text">
                Ketersediaan: <strong>{selectedTeacher.hari_mengajar || 'Setiap Hari'}</strong> | Jam: <strong>{selectedTeacher.waktu_mengajar || 'FULL'}</strong>
              </p>
            )}
          </div>

          {/* Pilih Mata Pelajaran */}
          <div>
            <label className="ui-label">
              Mata Pelajaran (Nomor Index Mapel)
            </label>
            {availableMapels.length > 0 ? (
              <select
                value={selectedIndexMapel}
                onChange={e => setSelectedIndexMapel(Number(e.target.value))}
                required
                className="ui-input font-semibold"
              >
                {availableMapels.map(m => (
                  <option key={m.id} value={m.index_mapel}>
                    Mapel {m.index_mapel}: {m.nama_mapel} ({m.kategori || 'Pesantren'})
                  </option>
                ))}
              </select>
            ) : (
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>Belum ada master mapel terdaftar untuk kode guru ini. Kode slot otomatis: <strong>{selectedKodeGuru}1</strong></span>
              </div>
            )}
          </div>

          {/* Toggle KBM Bersama */}
          <div className="p-3 bg-slate-50 hover:bg-emerald-50/50 rounded-2xl border border-slate-200 transition-colors focus-within:ring-4 focus-within:ring-emerald-500/15">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isKbmBersama}
                onChange={e => setIsKbmBersama(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-emerald-700 rounded border-slate-300 cursor-pointer"
              />
              <div>
                <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                  KBM Bersama / Gabungan (Paralel)
                </span>
                <span className="text-xs text-slate-500 block leading-relaxed mt-0.5">
                  Centang jika jam ini diikuti bersama dengan rombel paralel (contoh: IX A &amp; IX B belajar bersama di aula/masjid).
                </span>
              </div>
            </label>
          </div>

          {/* Ruangan & Catatan Opsional */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label">
                Ruangan (Opsional)
              </label>
              <input
                type="text"
                placeholder="cth: Kelas VII, Masjid, Lab"
                value={ruangan}
                onChange={e => setRuangan(e.target.value)}
                className="ui-input"
              />
            </div>
            <div>
              <label className="ui-label">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                placeholder="cth: Materi Bab 3, Kitab Fathul Qorib"
                value={catatan}
                onChange={e => setCatatan(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>
          </div>

          {/* Sticky Footer */}
          <div className="ui-modal-footer !justify-between">
            {onDelete ? (
              <IconButton
                type="button"
                onClick={() => {
                  if (confirm(`Yakin ingin mengosongkan slot jadwal ${slot.hari} jam ke-${slot.jam_ke} kelas ${slot.kelas}?`)) {
                    onDelete(slot.id);
                    onClose();
                  }
                }}
                icon={<Trash2 className="w-4 h-4" />}
                label="Kosongkan Slot"
                variant="rose"
                size="md"
              />
            ) : <div />}

            <div className="flex items-center gap-2">
              <IconButton
                type="button"
                onClick={onClose}
                icon={<X className="w-4 h-4" />}
                label="Batal"
                variant="gray"
                size="md"
              />
              <IconButton
                type="submit"
                icon={<Check className="w-4 h-4" />}
                label="Simpan Perubahan Slot"
                variant="emerald"
                size="md"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
