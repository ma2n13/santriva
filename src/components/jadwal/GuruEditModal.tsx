import { useState, useEffect } from 'react';
import { X, Check, Plus, Trash2, BookOpen, Clock, Calendar, User, Link2 } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import {
  fetchAllLinkableUsers,
  syncTeacherUserLinksFromSupabase,
  getTeacherLinkByKode,
  saveTeacherUserLink,
  removeTeacherUserLink,
  type LinkableUserOption
} from '../../services/teacherAccountSyncService';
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
  const [linkableUsers, setLinkableUsers] = useState<LinkableUserOption[]>([]);
  const [linkedUserEmail, setLinkedUserEmail] = useState<string>('');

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

    // Muat daftar akun pengguna Santriva dan tautan guru saat ini
    const existingLocal = guru?.kode ? getTeacherLinkByKode(guru.kode) : null;
    setLinkedUserEmail(existingLocal?.user_email || '');
    Promise.all([fetchAllLinkableUsers(), syncTeacherUserLinksFromSupabase()])
      .then(([users, linksMap]) => {
        setLinkableUsers(users);
        if (guru?.kode) {
          const synced = getTeacherLinkByKode(guru.kode, linksMap);
          setLinkedUserEmail(synced?.user_email || '');
        }
      })
      .catch(() => {});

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

  const handleSubmit = async (e: React.FormEvent) => {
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

    // Simpan atau hapus tautan akun user Santriva untuk guru ini
    try {
      if (linkedUserEmail.trim()) {
        const chosenUser = linkableUsers.find(
          u => u.email.toLowerCase() === linkedUserEmail.trim().toLowerCase()
        );
        await saveTeacherUserLink({
          kode_guru: cleanKode,
          nama_guru: namaGuru.trim(),
          user_id: chosenUser?.id,
          user_email: linkedUserEmail.trim().toLowerCase(),
          user_name: chosenUser?.nama_lengkap || linkedUserEmail.trim()
        });
      } else {
        await removeTeacherUserLink(cleanKode);
      }
    } catch { /* ignore */ }

    onSaveGuru(updatedGuru, newMapelsList, updatedBeban);
    onClose();
  };

  return (
    <div className="ui-overlay" onClick={onClose}>
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 cursor-move select-none shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center font-black text-base shadow-md shrink-0">
              {kode || <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
                Master Guru &amp; Beban Mengajar
              </span>
              <h3 className="text-sm sm:text-base font-extrabold text-white mt-0.5 leading-snug truncate font-display">
                {isNew ? 'Tambah Guru & Alokasi Mengajar Baru' : `Edit Guru: ${namaGuru}`}
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            className="text-white hover:text-amber-300 hover:bg-white/10"
            size="sm"
          />
        </div>

        {/* Form dengan Body Scrollable & Sticky Footer */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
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
                className="ui-input font-black text-center uppercase"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="ui-label">
                Nama Lengkap Ustadz/Guru *
              </label>
              <input
                type="text"
                required
                placeholder="Nama lengkap beserta gelar"
                value={namaGuru}
                onChange={e => setNamaGuru(e.target.value)}
                className="ui-input font-semibold"
              />
            </div>
          </div>

          {/* Ketersediaan Hari & Waktu */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label flex items-center gap-1">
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
              <label className="ui-label flex items-center gap-1">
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
                type="tel"
                placeholder="08xxxxxxxxxx"
                value={kontakWa}
                onChange={e => setKontakWa(e.target.value)}
                className="ui-input tabular-nums"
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

          {/* Tautkan ke Akun User Santriva */}
          <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-1.5">
            <label className="ui-label flex items-center gap-1.5 text-emerald-950 !mb-0">
              <Link2 className="w-3.5 h-3.5 text-emerald-700" />
              Tautkan ke Akun User Santriva (Opsional)
            </label>
            <select
              value={linkedUserEmail}
              onChange={e => setLinkedUserEmail(e.target.value)}
              aria-label="Tautkan guru ke akun user Santriva"
              className="ui-input !bg-white text-xs font-semibold cursor-pointer"
            >
              <option value="">-- Tidak Ditautkan ke Akun User --</option>
              {linkableUsers.map(u => (
                <option key={u.email} value={u.email}>
                  {u.nama_lengkap} ({u.email}){u.roles.length > 0 ? ` — ${u.roles.join(', ')}` : ''}
                </option>
              ))}
            </select>
            <p className="text-[10.5px] text-emerald-900/80">
              Jika ditautkan, saat akun user tersebut login akan otomatis dikenali sebagai guru ini di Jadwal &amp; Input Nilai.
            </p>
          </div>

          {/* Rincian Mata Pelajaran & Alokasi Beban Mengajar */}
          <div className="pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <span className="text-xs font-extrabold text-emerald-950 uppercase tracking-wide">
                  Rincian Mapel &amp; Beban Jam
                </span>
                <span className="ui-badge ui-badge-emerald tabular-nums">
                  Total {totalCalculatedJam} Jam
                </span>
              </div>
              <IconButton
                type="button"
                onClick={handleAddMapel}
                icon={<Plus className="w-3.5 h-3.5" />}
                label="Tambah Mapel / Beban"
                variant="emerald"
                size="sm"
              />
            </div>

            <div className="space-y-2.5">
              {teacherMapels.map((m, idx) => {
                const bDetail = bebanDetails[idx] || { index: m.index, mapel: m.nama, target_kelas: 'VII', jam: 2 };

                return (
                  <div key={idx} className="p-3 bg-slate-50/90 rounded-2xl border border-slate-200 space-y-2.5">
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-900 font-black text-xs flex items-center justify-center shrink-0 tabular-nums">
                        {m.index}
                      </span>
                      <input
                        type="text"
                        required
                        placeholder={`Nama Mapel ${m.index} (cth: Nahwu, Fikih)`}
                        value={m.nama}
                        onChange={e => handleMapelNameChange(idx, e.target.value)}
                        className="ui-input !py-1.5 flex-1 min-w-[140px] !bg-white text-xs font-bold"
                      />
                      <select
                        value={m.kategori}
                        onChange={e => handleMapelKategoriChange(idx, e.target.value as any)}
                        className="ui-input !py-1.5 !w-auto !bg-white text-xs font-bold cursor-pointer"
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
                          size="sm"
                        />
                      )}
                    </div>

                    {/* Target Kelas & Jam Mengajar */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:pl-8">
                      <div className="sm:col-span-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase block mb-0.5">
                          Target Kelas Sasaran
                        </label>
                        <input
                          type="text"
                          placeholder="cth: VII, VIII, IX A & IX B"
                          value={bDetail.target_kelas}
                          onChange={e => handleBebanClassChange(idx, e.target.value)}
                          className="ui-input !py-1.5 !bg-white text-xs font-medium"
                        />
                      </div>
                      <div className="sm:col-span-1">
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
                            className="ui-input !py-1.5 !bg-white text-xs font-black text-center tabular-nums"
                          />
                          <span className="text-[10px] font-bold text-slate-500 shrink-0">Jam</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="ui-modal-footer !justify-between">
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
                label="Simpan Data Guru & Beban"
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
