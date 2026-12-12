import { useState, useEffect } from 'react';
import { X, Check, Plus, Trash2, BookOpen, Clock, Calendar, User } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import type { MasterGuru, MasterGuruMapel, BebanMengajarGuru, BebanMengajarDetail } from '../../types/jadwal';

interface Props {
  guru: MasterGuru | null;
  mapels: MasterGuruMapel[];
  beban?: BebanMengajarGuru | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveGuru: (guru: MasterGuru, newMapels: MasterGuruMapel[], beban?: BebanMengajarGuru) => void;
  onDeleteGuru?: (id: string) => void;
}

export default function GuruEditModal({
  guru,
  mapels,
  beban,
  isOpen,
  onClose,
  onSaveGuru,
  onDeleteGuru
}: Props) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  const isNew = !guru || !guru.kode;

  const [kode, setKode] = useState<string>(guru?.kode || '');
  const [namaGuru, setNamaGuru] = useState<string>(guru?.nama_guru || '');
  const [hariMengajar, setHariMengajar] = useState<string>(guru?.hari_mengajar || 'Selasa, Rabu, Kamis');
  const [waktuMengajar, setWaktuMengajar] = useState<string>(guru?.waktu_mengajar || 'FULL');
  const [kontakWa, setKontakWa] = useState<string>(guru?.kontak_wa || '');
  const [catatan, setCatatan] = useState<string>(guru?.catatan || '');

  const [teacherMapels, setTeacherMapels] = useState<Array<{ index: number; nama: string; kategori: 'Pesantren' | 'Kemenag' | 'Umum' }>>([
    { index: 1, nama: '', kategori: 'Pesantren' }
  ]);
  const [bebanDetails, setBebanDetails] = useState<BebanMengajarDetail[]>([
    { index: 1, mapel: '', target_kelas: 'VII - XII', jam: 2 }
  ]);

  useEffect(() => {
    if (!isOpen) return;
    setKode(guru?.kode || '');
    setNamaGuru(guru?.nama_guru || '');
    setHariMengajar(guru?.hari_mengajar || 'Selasa, Rabu, Kamis');
    setWaktuMengajar(guru?.waktu_mengajar || 'FULL');
    setKontakWa(guru?.kontak_wa || '');
    setCatatan(guru?.catatan || '');

    const initialTeacherMapels = (guru && guru.kode)
      ? mapels.filter(m => m.kode_guru.toUpperCase() === guru.kode.toUpperCase())
      : [];

    const mappedMapels = initialTeacherMapels.length > 0
      ? initialTeacherMapels.map(m => ({ index: m.index_mapel, nama: m.nama_mapel, kategori: (m.kategori || 'Pesantren') as 'Pesantren' | 'Kemenag' | 'Umum' }))
      : [{ index: 1, nama: '', kategori: 'Pesantren' as const }];
    setTeacherMapels(mappedMapels);

    const mappedBeban: BebanMengajarDetail[] = (beban && beban.details && beban.details.length > 0)
      ? beban.details
      : (mappedMapels.length > 0 && mappedMapels[0].nama)
      ? mappedMapels.map(m => ({ index: m.index, mapel: m.nama, target_kelas: 'VII - XII', jam: 2 }))
      : [{ index: 1, mapel: '', target_kelas: 'VII - XII', jam: 2 }];
    setBebanDetails(mappedBeban);
  }, [isOpen, guru, mapels, beban]);

  if (!isOpen) return null;

  const handleAddMapel = () => {
    const nextIndex = teacherMapels.length + 1;
    setTeacherMapels([...teacherMapels, { index: nextIndex, nama: '', kategori: 'Pesantren' }]);
    setBebanDetails([...bebanDetails, { index: nextIndex, mapel: '', target_kelas: 'VII, VIII', jam: 2 }]);
  };

  const handleRemoveMapel = (indexToRemove: number) => {
    const filteredM = teacherMapels.filter((_, idx) => idx !== indexToRemove);
    const reindexedM = filteredM.map((m, idx) => ({ ...m, index: idx + 1 }));
    setTeacherMapels(reindexedM.length > 0 ? reindexedM : [{ index: 1, nama: '', kategori: 'Pesantren' }]);

    const filteredB = bebanDetails.filter((_, idx) => idx !== indexToRemove);
    const reindexedB = filteredB.map((b, idx) => ({ ...b, index: idx + 1 }));
    setBebanDetails(reindexedB.length > 0 ? reindexedB : [{ index: 1, mapel: '', target_kelas: 'VII - XII', jam: 2 }]);
  };

  const handleMapelNameChange = (idx: number, val: string) => {
    const updatedM = [...teacherMapels];
    updatedM[idx].nama = val;
    setTeacherMapels(updatedM);

    const updatedB = [...bebanDetails];
    if (updatedB[idx]) {
      updatedB[idx].mapel = val;
      setBebanDetails(updatedB);
    }
  };

  const handleMapelKategoriChange = (idx: number, val: 'Pesantren' | 'Kemenag' | 'Umum') => {
    const updated = [...teacherMapels];
    updated[idx].kategori = val;
    setTeacherMapels(updated);
  };

  const handleBebanClassChange = (idx: number, val: string) => {
    const updated = [...bebanDetails];
    if (updated[idx]) {
      updated[idx].target_kelas = val;
      setBebanDetails(updated);
    }
  };

  const handleBebanJamChange = (idx: number, val: number) => {
    const updated = [...bebanDetails];
    if (updated[idx]) {
      updated[idx].jam = Math.max(0, val);
      setBebanDetails(updated);
    }
  };

  const totalCalculatedJam = bebanDetails.reduce((sum, b) => sum + (Number(b.jam) || 0), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kode.trim() || !namaGuru.trim()) return;

    const cleanKode = kode.trim().toUpperCase();

    const updatedGuru: MasterGuru = {
      id: guru?.id || `guru_${cleanKode.toLowerCase()}`,
      kode: cleanKode,
      nama_guru: namaGuru.trim(),
      hari_mengajar: hariMengajar.trim(),
      waktu_mengajar: waktuMengajar.trim(),
      kontak_wa: kontakWa.trim() || undefined,
      catatan: catatan.trim() || undefined,
      status_aktif: true
    };

    const newMapelsList: MasterGuruMapel[] = teacherMapels
      .filter(m => m.nama.trim() !== '')
      .map(m => ({
        id: `mapel_${cleanKode.toLowerCase()}_${m.index}`,
        kode_guru: cleanKode,
        index_mapel: m.index,
        nama_mapel: m.nama.trim(),
        kategori: m.kategori
      }));

    const updatedBeban: BebanMengajarGuru = {
      no: beban?.no || 1,
      kode: cleanKode,
      nama_guru: namaGuru.trim(),
      details: bebanDetails.filter(b => b.mapel.trim() !== ''),
      total_jam: totalCalculatedJam
    };

    onSaveGuru(updatedGuru, newMapelsList, updatedBeban);
    onClose();
  };

  return (
    <div className="ui-overlay">
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-2xl flex flex-col"
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-5 sm:p-6 flex items-center justify-between cursor-move select-none"
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-400 text-emerald-950 flex items-center justify-center font-black text-lg shadow-md shrink-0">
              {kode || <User className="w-6 h-6" />}
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
                Master Guru &amp; Beban Mengajar
              </span>
              <h3 className="text-base sm:text-lg font-black text-white mt-0.5 leading-snug">
                {isNew ? 'Tambah Guru & Alokasi Mengajar Baru' : `Edit Guru & Beban Mengajar: ${namaGuru}`}
              </h3>
            </div>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="ui-label">
                Kode Guru *
              </label>
              <input
                type="text"
                required
                maxLength={5}
                placeholder="cth: MM, DD"
                value={kode}
                onChange={e => setKode(e.target.value.toUpperCase())}
                className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-black text-center text-sm outline-none uppercase"
              />
            </div>
            <div className="col-span-2">
              <label className="ui-label">
                Nama Lengkap Ustadz/Guru *
              </label>
              <input
                type="text"
                required
                placeholder="Nama lengkap beserta gelar"
                value={namaGuru}
                onChange={e => setNamaGuru(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          {/* Ketersediaan Hari & Waktu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                Hari Mengajar
              </label>
              <input
                type="text"
                placeholder="cth: FULL, Selain Senin, dsb"
                value={hariMengajar}
                onChange={e => setHariMengajar(e.target.value)}
                className="ui-input"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                Waktu Mengajar
              </label>
              <input
                type="text"
                placeholder="cth: FULL, 1 sd 4, 5 sd 7"
                value={waktuMengajar}
                onChange={e => setWaktuMengajar(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label">
                No. WhatsApp / Telepon
              </label>
              <input
                type="text"
                placeholder="08xxxxxxxxxx"
                value={kontakWa}
                onChange={e => setKontakWa(e.target.value)}
                className="ui-input"
              />
            </div>
            <div>
              <label className="ui-label">
                Catatan Tambahan
              </label>
              <input
                type="text"
                placeholder="cth: Pengasuh, Kepala Madrasah"
                value={catatan}
                onChange={e => setCatatan(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          {/* Rincian Mata Pelajaran & Alokasi Beban Mengajar */}
          <div className="pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-black text-emerald-950 uppercase tracking-wide">
                  Rincian Mapel, Target Kelas &amp; Beban Jam
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-950 font-black text-xs">
                  Total {totalCalculatedJam} Jam
                </span>
              </div>
              <IconButton
                type="button"
                onClick={handleAddMapel}
                icon={<Plus className="w-3.5 h-3.5" />}
                label="Tambah Mapel / Beban"
                variant="emerald"
                tooltip={true}
                size="sm"
              />
            </div>

            <div className="space-y-2.5">
              {teacherMapels.map((m, idx) => {
                const bDetail = bebanDetails[idx] || { index: m.index, mapel: m.nama, target_kelas: 'VII', jam: 2 };

                return (
                  <div key={idx} className="p-3 bg-slate-50/90 rounded-2xl border border-slate-200 space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-900 font-black text-xs flex items-center justify-center shrink-0">
                        {m.index}
                      </span>
                      <input
                        type="text"
                        required
                        placeholder={`Nama Mapel ${m.index} (cth: Nahwu, Fikih)`}
                        value={m.nama}
                        onChange={e => handleMapelNameChange(idx, e.target.value)}
                        className="flex-1 p-2 rounded-xl border border-slate-200 bg-white text-xs font-bold outline-none"
                      />
                      <select
                        value={m.kategori}
                        onChange={e => handleMapelKategoriChange(idx, e.target.value as any)}
                        className="p-2 rounded-xl border border-slate-200 bg-white text-xs font-bold outline-none text-slate-700 cursor-pointer"
                      >
                        <option value="Pesantren">Pesantren</option>
                        <option value="Kemenag">Kemenag</option>
                        <option value="Umum">Umum</option>
                      </select>
                      {teacherMapels.length > 1 && (
                        <IconButton
                          type="button"
                          onClick={() => handleRemoveMapel(idx)}
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                          label="Hapus Mapel Ini"
                          variant="rose"
                          tooltip={true}
                          size="sm"
                        />
                      )}
                    </div>

                    {/* Target Kelas & Jam Mengajar */}
                    <div className="grid grid-cols-3 gap-2 pl-8">
                      <div className="col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">
                          Target Kelas Sasaran
                        </label>
                        <input
                          type="text"
                          placeholder="cth: VII, VIII, IX A & IX B"
                          value={bDetail.target_kelas}
                          onChange={e => handleBebanClassChange(idx, e.target.value)}
                          className="w-full p-2 rounded-xl border border-slate-200 bg-white text-xs font-medium outline-none"
                        />
                      </div>
                      <div className="col-span-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">
                          Alokasi Jam
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            max={40}
                            value={bDetail.jam}
                            onChange={e => handleBebanJamChange(idx, parseInt(e.target.value, 10) || 0)}
                            className="w-full p-2 rounded-xl border border-slate-200 bg-white text-xs font-black text-center outline-none"
                          />
                          <span className="text-[10px] font-bold text-slate-500">Jam</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            {!isNew && onDeleteGuru ? (
              <IconButton
                type="button"
                onClick={() => {
                  if (confirm(`Hapus guru ${namaGuru} (${kode}) dari daftar master?`)) {
                    onDeleteGuru(guru!.id);
                    onClose();
                  }
                }}
                icon={<Trash2 className="w-4 h-4" />}
                label="Hapus Guru"
                variant="rose"
                tooltip={true}
              />
            ) : <div />}

            <div className="flex items-center gap-2">
              <IconButton
                type="button"
                onClick={onClose}
                icon={<X className="w-4 h-4" />}
                label="Batal"
                variant="gray"
                tooltip={true}
              />
              <IconButton
                type="submit"
                icon={<Check className="w-4 h-4" />}
                label="Simpan Data Guru & Beban"
                variant="emerald"
                tooltip={true}
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
