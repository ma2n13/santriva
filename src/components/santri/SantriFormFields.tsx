import React, { useState, useEffect, useMemo } from 'react';
import {
  User,
  Users,
  Plus,
  X,
  FileText,
  Clock,
  Globe2,
  Lock,
  Tags,
  GraduationCap,
  MapPin,
  Check,
  Sparkles,
} from 'lucide-react';
import type { Santri } from '../../types';
import { IconButton } from '../common/IconButton';
import { IndoDateInput, IndoDateTimeInput } from '../common/IndoDateInput';
import { SimpleRichTextEditor } from '../common/SimpleRichTextEditor';
import { parseDualCatatanPayload, serializeDualCatatanPayload } from '../../utils/catatanFormat';
import { formatSantriStatus } from '../../utils/statusFormat';
import { parseTagToKelasAndAsrama } from '../../services/santriSyncService';
import { formatSingleTagLabel } from '../../services/labelService';
import { fallbackTransliterateNameToArabic } from '../../services/academicSettingsService';
import {
  API_WILAYAH,
  CUSTOM_CLASS_ORDER,
  getCurrentDateTimeLocal,
  getSafeDatetimeLocal,
  parseTagString,
  sortSystemTags,
} from '../../utils/santriFormHelpers';

export interface SantriFormFieldsProps {
  dataTarget: Partial<Santri> & { catatan?: string };
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  onRegionChange: (updates: Partial<Santri>) => void;
  availableTags?: string[];
  onTagsUpdated?: (newTag: string) => void;
}

export default function SantriFormFields({
  dataTarget,
  onChange,
  onRegionChange,
  availableTags = [],
  onTagsUpdated,
}: SantriFormFieldsProps) {
  const [provinces, setProvinces] = useState<any[]>([]);
  const [regencies, setRegencies] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);

  const [provId, setProvId] = useState('');
  const [regId, setRegId] = useState('');
  const [distId, setDistId] = useState('');
  const [villId, setVillId] = useState('');

  useEffect(() => {
    fetch(`${API_WILAYAH}/provinces.json`).then(res => res.json()).then(data => setProvinces(data)).catch(err => console.error('API Wilayah Error:', err));
  }, []);
  useEffect(() => {
    if (dataTarget.provinsi && provinces.length > 0) {
      const p = provinces.find((x: any) => x.name.toUpperCase() === dataTarget.provinsi?.toUpperCase());
      if (p) setProvId(p.id);
    } else if (!dataTarget.provinsi) setProvId('');
  }, [dataTarget.provinsi, provinces]);
  useEffect(() => {
    if (provId) {
      fetch(`${API_WILAYAH}/regencies/${provId}.json`).then(res => res.json()).then(data => setRegencies(data)).catch(err => console.error('API Wilayah Error:', err));
    } else setRegencies([]);
  }, [provId]);
  useEffect(() => {
    if (dataTarget.kabupaten_kota && regencies.length > 0) {
      const r = regencies.find((x: any) => x.name.toUpperCase() === dataTarget.kabupaten_kota?.toUpperCase());
      if (r) setRegId(r.id);
    } else if (!dataTarget.kabupaten_kota) setRegId('');
  }, [dataTarget.kabupaten_kota, regencies]);
  useEffect(() => {
    if (regId) {
      fetch(`${API_WILAYAH}/districts/${regId}.json`).then(res => res.json()).then(data => setDistricts(data)).catch(err => console.error('API Wilayah Error:', err));
    } else setDistricts([]);
  }, [regId]);
  useEffect(() => {
    if (dataTarget.kecamatan && districts.length > 0) {
      const d = districts.find((x: any) => x.name.toUpperCase() === dataTarget.kecamatan?.toUpperCase());
      if (d) setDistId(d.id);
    } else if (!dataTarget.kecamatan) setDistId('');
  }, [dataTarget.kecamatan, districts]);
  useEffect(() => {
    if (distId) {
      fetch(`${API_WILAYAH}/villages/${distId}.json`).then(res => res.json()).then(data => setVillages(data)).catch(err => console.error('API Wilayah Error:', err));
    } else setVillages([]);
  }, [distId]);
  useEffect(() => {
    if (dataTarget.desa_kelurahan && villages.length > 0) {
      const v = villages.find((x: any) => x.name.toUpperCase() === dataTarget.desa_kelurahan?.toUpperCase());
      if (v) setVillId(v.id);
    } else if (!dataTarget.desa_kelurahan) setVillId('');
  }, [dataTarget.desa_kelurahan, villages]);

  const handleProvChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const name = id ? e.target.options[e.target.selectedIndex].text : '';
    setProvId(id);
    onRegionChange({ provinsi: id ? name : '', kabupaten_kota: '', kecamatan: '', desa_kelurahan: '' });
  };
  const handleRegChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const name = id ? e.target.options[e.target.selectedIndex].text : '';
    setRegId(id);
    onRegionChange({ kabupaten_kota: id ? name : '', kecamatan: '', desa_kelurahan: '' });
  };
  const handleDistChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const name = id ? e.target.options[e.target.selectedIndex].text : '';
    setDistId(id);
    onRegionChange({ kecamatan: id ? name : '', desa_kelurahan: '' });
  };
  const handleVillChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    const name = id ? e.target.options[e.target.selectedIndex].text : '';
    setVillId(id);
    onRegionChange({ desa_kelurahan: id ? name : '' });
  };

  const handleSetToday = () => {
    onChange({ target: { name: 'tanggal_masuk', value: getCurrentDateTimeLocal() } } as unknown as React.ChangeEvent<HTMLInputElement>);
  };

  // Tag & Label Management
  const [newCustomTagInput, setNewCustomTagInput] = useState('');
  const [showManualTextInput, setShowManualTextInput] = useState(false);

  const selectedTags = useMemo(() => {
    const rawTags = parseTagString(dataTarget.asrama);
    if (dataTarget.kelas && dataTarget.kelas.trim()) {
      const currentClassTag = dataTarget.kelas.trim();
      const nonNumbered = rawTags.filter(t => !/\d+/.test(t));
      return [...nonNumbered, currentClassTag];
    }
    return rawTags;
  }, [dataTarget.asrama, dataTarget.kelas]);

  const systemTags = useMemo(() => {
    try {
      const deletedLabels: string[] = JSON.parse(localStorage.getItem('santriva_deleted_labels') || '[]');
      const isNotDeleted = (t: string) => {
        if (!t) return false;
        const norm = t.toLowerCase().trim();
        const compact = norm.replace(/\s+/g, '');
        if (norm.includes('smp 06') && norm.includes('bhakti')) return false;
        return !deletedLabels.some(d => {
          const dNorm = d.toLowerCase().trim();
          return dNorm === norm || dNorm.replace(/\s+/g, '') === compact;
        });
      };

      const rawStored: string[] = JSON.parse(localStorage.getItem('santriva_custom_labels') || '[]');
      const stored = Array.from(new Set(rawStored.map(formatSingleTagLabel).filter(Boolean).filter(isNotDeleted)));
      const combined = Array.from(new Set([
        ...CUSTOM_CLASS_ORDER,
        ...(availableTags || []),
        ...stored,
        ...selectedTags,
      ])).filter(isNotDeleted);
      return sortSystemTags(combined.filter(Boolean));
    } catch {
      return sortSystemTags(Array.from(new Set([
        ...CUSTOM_CLASS_ORDER,
        ...(availableTags || []),
        ...selectedTags,
      ])));
    }
  }, [availableTags, selectedTags]);

  const numberedClassTags = useMemo(() => systemTags.filter(t => /\d+/.test(t)), [systemTags]);
  const nonNumberedTags = useMemo(() => systemTags.filter(t => !/\d+/.test(t)), [systemTags]);
  const hasNumberedTagInStudent = useMemo(() => selectedTags.some(t => /\d+/.test(t)), [selectedTags]);

  const handleSyncClassFromTags = () => {
    const numberedTag = selectedTags.find(t => /\d+/.test(t));
    if (numberedTag) {
      const parsed = parseTagToKelasAndAsrama(numberedTag, dataTarget.jenis_kelamin);
      if (parsed.kelas) {
        onRegionChange({
          kelas: parsed.kelas,
          ...(parsed.jenis_kelamin ? { jenis_kelamin: parsed.jenis_kelamin } : {}),
        });
      }
    }
  };

  const handleToggleTag = (tagToToggle: string) => {
    const isSelected = selectedTags.includes(tagToToggle);

    if (isSelected) {
      const updated = selectedTags.filter(t => t !== tagToToggle);
      const updates: Partial<Santri> = { asrama: updated.join(', ') };
      if (/\d+/.test(tagToToggle)) {
        const remainingNumbered = updated.find(t => /\d+/.test(t));
        if (remainingNumbered) {
          const parsed = parseTagToKelasAndAsrama(remainingNumbered, dataTarget.jenis_kelamin);
          if (parsed.kelas) updates.kelas = parsed.kelas;
        } else {
          updates.kelas = '';
        }
      }
      onRegionChange(updates);
    } else {
      const hasNumber = /\d+/.test(tagToToggle);
      let updated: string[];
      const updates: Partial<Santri> = {};

      if (hasNumber) {
        const nonNumbered = selectedTags.filter(t => !/\d+/.test(t));
        updated = [...nonNumbered, tagToToggle];
        const parsed = parseTagToKelasAndAsrama(tagToToggle, dataTarget.jenis_kelamin);
        if (parsed.kelas) updates.kelas = parsed.kelas;
        if (parsed.jenis_kelamin) updates.jenis_kelamin = parsed.jenis_kelamin;
      } else {
        updated = [...selectedTags, tagToToggle];
      }

      updates.asrama = updated.join(', ');
      onRegionChange(updates);
    }
  };

  const handleRemoveTag = (tagToRemove: string) => handleToggleTag(tagToRemove);

  const handleAsramaTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const tags = parseTagString(val);
    const numbered = tags.filter(t => /\d+/.test(t));
    const updates: Partial<Santri> = { asrama: val };
    if (numbered.length > 0) {
      const lastNumbered = numbered[numbered.length - 1];
      const parsed = parseTagToKelasAndAsrama(lastNumbered, dataTarget.jenis_kelamin);
      if (parsed.kelas) updates.kelas = parsed.kelas;
      if (parsed.jenis_kelamin) updates.jenis_kelamin = parsed.jenis_kelamin;
    }
    onRegionChange(updates);
  };

  const handleCreateAndAddCustomTag = () => {
    const trimmed = newCustomTagInput.trim();
    if (!trimmed) return;
    const finalTag = formatSingleTagLabel(trimmed);
    try {
      const rawStored: string[] = JSON.parse(localStorage.getItem('santriva_custom_labels') || '[]');
      const stored = Array.from(new Set(rawStored.map(formatSingleTagLabel).filter(Boolean)));
      if (!stored.includes(finalTag)) {
        stored.push(finalTag);
        localStorage.setItem('santriva_custom_labels', JSON.stringify(stored));
      }
    } catch {
      // abaikan error penyimpanan localStorage
    }
    handleToggleTag(finalTag);
    setNewCustomTagInput('');
    onTagsUpdated?.(finalTag);
  };

  const cardStyle = 'ui-card p-3.5 sm:p-4 space-y-3 hover:border-emerald-200 transition-all';
  const cardHeaderStyle = 'flex items-center gap-2 pb-2.5 border-b border-slate-100 text-xs sm:text-sm font-black text-slate-900 tracking-tight uppercase';
  const inputStyle = 'ui-input';
  const labelStyle = 'ui-label';

  return (
    <div className="space-y-4 text-sm font-sans">
      {/* KARTU 1: IDENTITAS PRIBADI SANTRI */}
      <div className={cardStyle}>
        <div className={cardHeaderStyle}>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
            <User className="w-4 h-4" />
          </div>
          <span className="font-display">Identitas Pribadi Santri</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="sm:col-span-2 lg:col-span-5">
            <label className={labelStyle}>
              Nama Lengkap <span className="text-rose-500">*</span>
            </label>
            <input
              required
              type="text"
              name="nama_lengkap"
              placeholder="Contoh: Muhammad Ihsan Fadilah"
              value={dataTarget.nama_lengkap || ''}
              onChange={onChange}
              className={`${inputStyle} font-bold text-emerald-950`}
            />
          </div>

          <div className="sm:col-span-1 lg:col-span-4">
            <label className={labelStyle}>Nama Bahasa Arab (Raport)</label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="rtl"
                name="nama_arab"
                placeholder="مثال: محمد إحسان فضيلة"
                value={dataTarget.nama_arab || ''}
                onChange={onChange}
                className={`${inputStyle} text-right font-serif text-sm sm:text-base font-bold text-emerald-950`}
              />
              <IconButton
                type="button"
                onClick={() => {
                  const suggestion = fallbackTransliterateNameToArabic(dataTarget.nama_lengkap || '');
                  if (suggestion) {
                    onChange({ target: { name: 'nama_arab', value: suggestion } } as any);
                  }
                }}
                icon={<Sparkles className="w-4 h-4" />}
                label="Isi Rekomendasi Nama Arab Otomatis"
                variant="amber"
                size="sm"
              />
            </div>
          </div>

          <div className="sm:col-span-1 lg:col-span-3">
            <label className={labelStyle}>Jenis Kelamin</label>
            <select name="jenis_kelamin" value={dataTarget.jenis_kelamin || 'Laki-laki'} onChange={onChange} className={inputStyle}>
              <option value="Laki-laki">Laki-laki (Putra)</option>
              <option value="Perempuan">Perempuan (Putri)</option>
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className={labelStyle}>NIS (No. Induk Santri)</label>
            <input type="text" name="nis" placeholder="Contoh: 2024001" value={dataTarget.nis || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div className="lg:col-span-4">
            <label className={labelStyle}>NISN</label>
            <input type="text" name="nisn" placeholder="Nomor NISN Nasional" value={dataTarget.nisn || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div className="lg:col-span-4">
            <label className={labelStyle}>NIK (No. KTP/KK)</label>
            <input type="text" name="nik" placeholder="16 digit NIK" value={dataTarget.nik || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div className="lg:col-span-4">
            <label className={labelStyle}>Tempat Lahir</label>
            <input type="text" name="tempat_lahir" placeholder="Kota/Kabupaten lahir" value={dataTarget.tempat_lahir || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div className="lg:col-span-4">
            <label className={labelStyle}>Tanggal Lahir</label>
            <IndoDateInput name="tanggal_lahir" value={dataTarget.tanggal_lahir || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div className="lg:col-span-4">
            <label className={labelStyle}>No. HP Santri</label>
            <input type="text" name="no_hp_santri" placeholder="Contoh: 08123456789" value={dataTarget.no_hp_santri || ''} onChange={onChange} className={inputStyle} />
          </div>
        </div>
      </div>

      {/* KARTU 2: ADMINISTRASI AKADEMIK & MANAJEMEN LABEL */}
      <div className={cardStyle}>
        <div className={cardHeaderStyle}>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <span className="font-display">Administrasi Akademik &amp; Label Santri</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
          <div>
            <label className="flex justify-between items-center text-xs font-bold text-gray-700 mb-1">
              <span>Waktu Pencatatan</span>
              <button
                type="button"
                onClick={handleSetToday}
                className="text-[10px] text-emerald-700 font-extrabold hover:underline flex items-center gap-0.5"
                title="Setel ke waktu saat ini"
              >
                <Clock className="w-3 h-3" /> Sekarang
              </button>
            </label>
            <IndoDateTimeInput name="tanggal_masuk" value={getSafeDatetimeLocal(dataTarget.tanggal_masuk)} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={labelStyle}>Tahun Masuk</label>
            <input type="text" name="tahun_masuk" placeholder="Contoh: 2024" value={dataTarget.tahun_masuk || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={labelStyle}>Status Santri</label>
            <select name="status" value={formatSantriStatus(dataTarget.status)} onChange={onChange} className={inputStyle}>
              <option value="Aktif">Aktif</option>
              <option value="Alumni/Lulus">Alumni / Lulus</option>
              <option value="Keluar/Pindah">Keluar/Pindah</option>
            </select>
          </div>

          <div>
            <label className={labelStyle}>Tahun Keluar</label>
            <input type="text" name="tahun_keluar" placeholder="Diisi saat keluar/lulus" value={dataTarget.tahun_keluar || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div className="sm:col-span-2 md:col-span-4 bg-emerald-50/70 p-3.5 rounded-2xl border border-emerald-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Tingkat Kelas Santri
              </span>
              <span className="text-[11px] text-emerald-700 font-medium">
                Otomatis terisi saat memilih label kelas (7, 8, 9, dst), namun tetap bebas Anda edit, ubah, atau kosongkan.
              </span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-end">
              <input
                type="text"
                name="kelas"
                value={dataTarget.kelas || ''}
                onChange={e => {
                  const val = e.target.value;
                  const rawTags = parseTagString(dataTarget.asrama);
                  const nonNumbered = rawTags.filter(t => !/\d+/.test(t));
                  const newAsrama = val.trim() ? [...nonNumbered, val.trim()].join(', ') : nonNumbered.join(', ');
                  onRegionChange({ kelas: val, asrama: newAsrama });
                }}
                placeholder="Kosong"
                title="Tingkat Kelas (Bisa diedit atau dikosongkan)"
                className="w-full sm:w-28 border border-emerald-300 rounded-xl px-3 py-1.5 text-xs sm:text-sm font-black text-center text-emerald-950 bg-white focus:ring-2 focus:ring-emerald-500 outline-none shadow-2xs"
              />
              {dataTarget.kelas ? (
                <IconButton
                  type="button"
                  onClick={() => {
                    const rawTags = parseTagString(dataTarget.asrama);
                    const nonNumbered = rawTags.filter(t => !/\d+/.test(t));
                    onRegionChange({ kelas: '', asrama: nonNumbered.join(', ') });
                  }}
                  icon={<X className="w-3.5 h-3.5" />}
                  label="Kosongkan"
                  title="Hapus / Kosongkan Kelas"
                  size="sm"
                  variant="gray"
                />
              ) : hasNumberedTagInStudent ? (
                <IconButton
                  type="button"
                  onClick={handleSyncClassFromTags}
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  label="Isi dari Label"
                  title="Isi otomatis kelas dari label terpilih"
                  size="sm"
                  variant="emerald"
                />
              ) : null}
            </div>
          </div>
        </div>

        {/* SUB-KARTU: PENGATURAN LABEL */}
        <div className="bg-gradient-to-br from-emerald-50/60 via-teal-50/30 to-slate-50 p-4 sm:p-5 rounded-2xl border border-emerald-200/90 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pb-2 border-b border-emerald-200/60">
            <span className="text-xs font-black text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
              <Tags className="w-4 h-4 text-emerald-700" />
              Pilihan Label Santri (Rombel &amp; Karakteristik)
            </span>
            <span className="text-[11px] font-extrabold text-emerald-900 bg-white px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs w-fit">
              {selectedTags.length} Label Terpilih
            </span>
          </div>

          <p className="text-[11px] text-gray-600 leading-relaxed">
            Santri dapat memiliki beberapa label sekaligus (misal: <i>Kelas 7</i> + <i>Pondok Wetan</i> + <i>Tahfidz</i>).
            Namun khusus label tingkat kelas (mengandung angka), hanya boleh <b>1 tingkat kelas aktif</b> (sistem akan otomatis menggantikan kelas sebelumnya).
          </p>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-gray-500 uppercase tracking-wide">
              Label Terpasang:
            </label>
            {selectedTags.length === 0 ? (
              <p className="text-xs text-gray-400 italic bg-white/70 p-3 rounded-2xl border border-dashed border-gray-200">
                Belum ada label terpasang pada santri ini. Silakan klik label di bawah untuk memasang.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 p-2 bg-white/80 rounded-2xl border border-emerald-100 shadow-2xs">
                {selectedTags.map(tag => {
                  const isNumbered = /\d+/.test(tag);
                  return (
                    <span
                      key={tag}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold shadow-2xs transition-all ${
                        isNumbered
                          ? 'bg-emerald-800 text-white border border-emerald-900'
                          : 'bg-teal-700 text-white border border-teal-800'
                      }`}
                    >
                      <span>{tag}</span>
                      <span className="text-[10px] font-normal opacity-80">
                        {isNumbered ? '(Kelas)' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="hover:text-amber-300 font-black ml-0.5 text-xs cursor-pointer"
                        title={`Hapus label "${tag}"`}
                      >
                        ✕
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {numberedClassTags.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-extrabold text-emerald-950 uppercase tracking-wide">
                Tingkat Kelas (Pilih Salah Satu):
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 scrollbar-thin">
                {numberedClassTags.map(clsTag => {
                  const isSelected = selectedTags.includes(clsTag);
                  return (
                    <button
                      key={clsTag}
                      type="button"
                      onClick={() => handleToggleTag(clsTag)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-emerald-800 text-white border-emerald-900 font-black shadow-xs ring-2 ring-emerald-500/30'
                          : 'bg-white hover:bg-emerald-100/70 text-gray-700 border-gray-200 hover:border-emerald-300'
                      }`}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Plus className="w-3.5 h-3.5 text-gray-400" />}
                      {clsTag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {nonNumberedTags.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <label className="block text-[11px] font-extrabold text-teal-950 uppercase tracking-wide">
                Label Tambahan, Asrama, &amp; Karakteristik (Bisa Pilih Banyak):
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1 scrollbar-thin">
                {nonNumberedTags.map(extraTag => {
                  const isSelected = selectedTags.includes(extraTag);
                  return (
                    <button
                      key={extraTag}
                      type="button"
                      onClick={() => handleToggleTag(extraTag)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-teal-800 text-white border-teal-900 font-black shadow-xs ring-2 ring-teal-500/30'
                          : 'bg-white hover:bg-teal-50 text-gray-700 border-gray-200 hover:border-teal-300'
                      }`}
                    >
                      {isSelected ? <Check className="w-3.5 h-3.5 text-teal-300" /> : <Plus className="w-3.5 h-3.5 text-gray-400" />}
                      {extraTag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-emerald-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1">
              <input
                type="text"
                placeholder="+ Buat label baru ke seluruh sistem..."
                value={newCustomTagInput}
                onChange={e => setNewCustomTagInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateAndAddCustomTag();
                  }
                }}
                className="text-xs px-3 py-1.5 border border-gray-200 rounded-xl outline-none focus:border-emerald-500 bg-white flex-1 max-w-xs font-medium"
              />
              <IconButton
                type="button"
                onClick={handleCreateAndAddCustomTag}
                disabled={!newCustomTagInput.trim()}
                icon={<Plus className="w-3.5 h-3.5" />}
                label="Tambah Label"
                variant="emerald"
                size="sm"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowManualTextInput(!showManualTextInput)}
              className="text-[11px] font-bold text-emerald-800 hover:underline shrink-0"
            >
              {showManualTextInput ? 'Sembunyikan Text Manual' : 'Ketik Manual (Koma)'}
            </button>
          </div>

          {showManualTextInput && (
            <div className="pt-2 border-t border-dashed border-gray-200 animate-in fade-in">
              <label className="block text-[11px] font-bold text-gray-600 mb-1">Teks Manual Label (Pisahkan dengan koma):</label>
              <input
                type="text"
                name="asrama"
                value={dataTarget.asrama || ''}
                onChange={handleAsramaTextChange}
                placeholder="Ketik manual label (pisahkan dengan koma)"
                className="w-full border border-gray-300 p-2 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-500 bg-white outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* KARTU 3: ASAL DAERAH & ALAMAT LENGKAP */}
      <div className={cardStyle}>
        <div className={cardHeaderStyle}>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <span className="font-display">Daerah Asal &amp; Alamat Lengkap</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
          <div>
            <label className={labelStyle}>Provinsi</label>
            <select value={provId} onChange={handleProvChange} className={inputStyle}>
              <option value="">-- Pilih Provinsi --</option>
              {provinces.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>

          <div>
            <label className={labelStyle}>Kabupaten / Kota</label>
            <select value={regId} onChange={handleRegChange} disabled={!provId} className={`${inputStyle} disabled:bg-gray-100 disabled:text-gray-400`}>
              <option value="">-- Pilih Kabupaten --</option>
              {regencies.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>

          <div>
            <label className={labelStyle}>Kecamatan</label>
            <select value={distId} onChange={handleDistChange} disabled={!regId} className={`${inputStyle} disabled:bg-gray-100 disabled:text-gray-400`}>
              <option value="">-- Pilih Kecamatan --</option>
              {districts.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          <div>
            <label className={labelStyle}>Desa / Kelurahan</label>
            <select value={villId} onChange={handleVillChange} disabled={!distId} className={`${inputStyle} disabled:bg-gray-100 disabled:text-gray-400`}>
              <option value="">-- Pilih Desa --</option>
              {villages.map((v: any) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>

          <div className="sm:col-span-2 md:col-span-3">
            <label className={labelStyle}>Alamat Jalan / Dusun / RT / RW (Ketik Manual)</label>
            <input
              type="text"
              name="alamat_jalan"
              value={dataTarget.alamat_jalan || ''}
              onChange={onChange}
              placeholder="Contoh: Jl. Pesantren No. 12, RT 02 RW 03, Dusun Krajan"
              className={inputStyle}
            />
          </div>

          <div>
            <label className={labelStyle}>Kode Pos</label>
            <input type="text" name="kode_pos" placeholder="5 digit kode pos" value={dataTarget.kode_pos || ''} onChange={onChange} className={inputStyle} />
          </div>
        </div>
      </div>

      {/* KARTU 4: DATA ORANG TUA & WALI SANTRI */}
      <div className={cardStyle}>
        <div className={cardHeaderStyle}>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <span className="font-display">Data Orang Tua &amp; Wali Santri</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
          <div>
            <label className={labelStyle}>Nama Ayah</label>
            <input type="text" name="nama_ayah" placeholder="Nama lengkap ayah" value={dataTarget.nama_ayah || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={labelStyle}>Pekerjaan Ayah</label>
            <input type="text" name="pekerjaan_ayah" placeholder="Pekerjaan ayah" value={dataTarget.pekerjaan_ayah || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={labelStyle}>Nama Ibu</label>
            <input type="text" name="nama_ibu" placeholder="Nama lengkap ibu" value={dataTarget.nama_ibu || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={labelStyle}>Pekerjaan Ibu</label>
            <input type="text" name="pekerjaan_ibu" placeholder="Pekerjaan ibu" value={dataTarget.pekerjaan_ibu || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={labelStyle}>Nama Wali (Jika Ada)</label>
            <input type="text" name="nama_wali" placeholder="Nama wali jika diasuh wali" value={dataTarget.nama_wali || ''} onChange={onChange} className={inputStyle} />
          </div>

          <div>
            <label className={`${labelStyle} text-emerald-800`}>No. HP Wali (WA Utama)*</label>
            <input type="text" name="no_hp_wali" placeholder="No WhatsApp untuk info santri" value={dataTarget.no_hp_wali || ''} onChange={onChange} className={`${inputStyle} border-emerald-300 bg-emerald-50/20`} />
          </div>
        </div>
      </div>

      {/* KARTU 5: CATATAN KHUSUS SANTRI */}
      <div className={cardStyle}>
        <div className={cardHeaderStyle}>
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="flex-1 flex items-center justify-between">
            <span className="font-display">Catatan Santri (Khusus &amp; Umum)</span>
            <span className="text-[11px] font-normal text-gray-500 lowercase">opsional</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(() => {
            const dualNotes = parseDualCatatanPayload(dataTarget.catatan);
            return (
              <>
                <div className="space-y-2 p-3.5 rounded-2xl bg-amber-50/40 border border-amber-200/80">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-amber-700" />
                      Catatan Khusus (Internal / Guru / Pengurus)
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                      Rahasia Internal
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800/80">
                    Hanya dapat dilihat oleh Admin, Pengurus, dan Dewan Guru.
                  </p>
                  <SimpleRichTextEditor
                    value={dualNotes.internal}
                    onChange={newInternalHtml => {
                      const newPayload = serializeDualCatatanPayload(newInternalHtml, dualNotes.public);
                      onChange({ target: { name: 'catatan', value: newPayload } } as any);
                    }}
                    placeholder="Tuliskan catatan khusus internal (guru/pengurus) di sini..."
                    showVisibilityToggle={false}
                  />
                </div>

                <div className="space-y-2 p-3.5 rounded-2xl bg-emerald-50/40 border border-emerald-200/80">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <Globe2 className="w-3.5 h-3.5 text-emerald-700" />
                      Catatan Umum (Wali Santri / Publik)
                    </label>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      Tampil ke Wali
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800/80">
                    Dapat dibaca oleh Orang Tua / Wali Santri melalui tautan Portal Santri.
                  </p>
                  <SimpleRichTextEditor
                    value={dualNotes.public}
                    onChange={newPublicHtml => {
                      const newPayload = serializeDualCatatanPayload(dualNotes.internal, newPublicHtml);
                      onChange({ target: { name: 'catatan', value: newPayload } } as any);
                    }}
                    placeholder="Tuliskan catatan umum untuk wali santri / publik di sini..."
                    showVisibilityToggle={false}
                  />
                </div>
              </>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
