import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { bayarSupabase } from '../lib/bayarSupabase';
import type { Santri } from '../types';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { 
  Search, Users, User, Plus, UserPlus, X, Save, Upload, FileText, FileSpreadsheet, Download, RotateCcw,
  ChevronUp, ChevronDown, CheckCircle, AlertCircle, RefreshCw, AlertTriangle,
  Trash2, Edit, CheckSquare, Clock, Link as LinkIcon, Bell, CopyCheck,
  ChevronLeft, ChevronRight, Globe2, Lock, MessageCircle, Tags,
  GraduationCap, MapPin, Check, Sparkles, GitMerge, History
} from 'lucide-react';
import { formatSantriName } from '../utils/nameFormat';
import { generateKodeUnik } from '../utils/kodeUnik';
import DuplicateReviewModal from './DuplicateReviewModal';
import SantriDetailView from './SantriDetailView';
import SantriMergeModal from './SantriMergeModal';
import { IconButton, IconButtonLink } from './common/IconButton';
import { IndoDateInput, IndoDateTimeInput } from './common/IndoDateInput';
import LabelManagementModal from './common/LabelManagementModal';
import { SimpleRichTextEditor } from './common/SimpleRichTextEditor';
import { parseDualCatatanPayload, serializeDualCatatanPayload } from '../utils/catatanFormat';
import { formatDateDisplayID } from '../utils/dateFormat';
import { formatSantriStatus, isSantriStatusActive } from '../utils/statusFormat';
import { syncSingleSantriToBayar, parseTagToKelasAndAsrama } from '../services/santriSyncService';
import { formatSingleTagLabel } from '../services/labelService';
import SantriWhatsAppModal from './SantriWhatsAppModal';
import { SantriRaportArchiveModal } from './raport/SantriRaportArchiveModal';
import { formatPhoneNumber } from '../utils/phoneFormat';
import { formatFriendlyError } from '../utils/security';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  buildBukuIndukExportRecommendation,
  exportBukuIndukToExcel,
  normalizeExportFilename,
  type BukuIndukExportFormat
} from '../utils/exportBukuInduk';
import {
  getAllSantriArabicNames,
  saveSantriArabicName,
  fallbackTransliterateNameToArabic
} from '../services/academicSettingsService';

// =========================================================================
// CUSTOM HOOK: Debounce (Menghilangkan Lag Saat Mengetik Pencarian)
// =========================================================================
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);
    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);
  return debouncedValue;
}

// =========================================================================
// HELPER FUNCTIONS
// =========================================================================
const getCurrentDateTimeLocal = () => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
};

const getSafeDatetimeLocal = (val: string | undefined | null) => {
  if (!val) return '';
  if (val.length === 10) return `${val}T00:00`; 
  if (val.includes('T')) return val.substring(0, 16); 
  return val;
};

const formatDateDisplay = (val: string | null | undefined) => formatDateDisplayID(val, '-');

const parseDateForSort = (dateStr: any) => {
  if (!dateStr) return '';
  const str = String(dateStr).trim();
  if (str.includes('/')) {
    const parts = str.split(/[ /:-]/);
    if (parts.length >= 3 && parts[0].length <= 2 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  return str;
};

const initialFormState: Partial<Santri> & { catatan?: string } = {
  nama_lengkap: '', nis: '', nisn: '', nik: '',
  jenis_kelamin: 'Laki-laki', tempat_lahir: '', tanggal_lahir: '', no_hp_santri: '',
  kelas: '', asrama: '', status: 'Aktif',
  tanggal_masuk: getCurrentDateTimeLocal(),
  tahun_masuk: '', 
  tahun_keluar: '', alamat_jalan: '', desa_kelurahan: '', kecamatan: '',
  kabupaten_kota: '', provinsi: '', kode_pos: '', nama_ayah: '',
  pekerjaan_ayah: '', nama_ibu: '', pekerjaan_ibu: '', nama_wali: '', no_hp_wali: '',
  catatan: ''
};

const API_WILAYAH = 'https://www.emsifa.com/api-wilayah-indonesia/api';

const CUSTOM_CLASS_ORDER = [
  "Kelas 7", "Kelas 7 PUTRA", "Kelas 7 PUTRI",
  "Kelas 8", "Kelas 8 PUTRA", "Kelas 8 PUTRI",
  "Kelas 9", "Kelas 9 PUTRA", "Kelas 9 PUTRI",
  "Kelas 10", "Kelas 10 PUTRA", "Kelas 10 PUTRI",
  "Kelas 11", "Kelas 11 PUTRA", "Kelas 11 PUTRI",
  "Kelas 12", "Kelas 12 PUTRA", "Kelas 12 PUTRI"
];

function sortSystemTags(arr: string[]): string[] {
  return [...arr].sort((a, b) => {
    const indexA = CUSTOM_CLASS_ORDER.indexOf(a);
    const indexB = CUSTOM_CLASS_ORDER.indexOf(b);
    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;
    return a.localeCompare(b, 'id');
  });
}

function parseTagString(tagStr?: string | null): string[] {
  if (!tagStr) return [];
  return tagStr.split(',').map(t => formatSingleTagLabel(t)).filter(Boolean);
}

// =========================================================================
// 1. KOMPONEN FORM (TAMPILAN RAPI, CANTIK, & TERSTRUKTUR DENGAN KARTU)
// =========================================================================
const FormFields = ({ 
  dataTarget, 
  onChange, 
  onRegionChange,
  availableTags = [],
  onTagsUpdated
}: { 
  dataTarget: Partial<Santri> & { catatan?: string }, 
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void, 
  onRegionChange: (updates: Partial<Santri>) => void,
  availableTags?: string[],
  onTagsUpdated?: (newTag: string) => void
}) => {
  const [provinces, setProvinces] = useState<any[]>([]);
  const [regencies, setRegencies] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [villages, setVillages] = useState<any[]>([]);

  const [provId, setProvId] = useState('');
  const [regId, setRegId] = useState('');
  const [distId, setDistId] = useState('');
  const [villId, setVillId] = useState('');

  useEffect(() => { fetch(`${API_WILAYAH}/provinces.json`).then(res => res.json()).then(data => setProvinces(data)).catch(err => console.error("API Wilayah Error:", err)); }, []);
  useEffect(() => { if (dataTarget.provinsi && provinces.length > 0) { const p = provinces.find((x: any) => x.name.toUpperCase() === dataTarget.provinsi?.toUpperCase()); if (p) setProvId(p.id); } else if (!dataTarget.provinsi) setProvId(''); }, [dataTarget.provinsi, provinces]);
  useEffect(() => { if (provId) { fetch(`${API_WILAYAH}/regencies/${provId}.json`).then(res => res.json()).then(data => setRegencies(data)).catch(err => console.error("API Wilayah Error:", err)); } else setRegencies([]); }, [provId]);
  useEffect(() => { if (dataTarget.kabupaten_kota && regencies.length > 0) { const r = regencies.find((x: any) => x.name.toUpperCase() === dataTarget.kabupaten_kota?.toUpperCase()); if (r) setRegId(r.id); } else if (!dataTarget.kabupaten_kota) setRegId(''); }, [dataTarget.kabupaten_kota, regencies]);
  useEffect(() => { if (regId) { fetch(`${API_WILAYAH}/districts/${regId}.json`).then(res => res.json()).then(data => setDistricts(data)).catch(err => console.error("API Wilayah Error:", err)); } else setDistricts([]); }, [regId]);
  useEffect(() => { if (dataTarget.kecamatan && districts.length > 0) { const d = districts.find((x: any) => x.name.toUpperCase() === dataTarget.kecamatan?.toUpperCase()); if (d) setDistId(d.id); } else if (!dataTarget.kecamatan) setDistId(''); }, [dataTarget.kecamatan, districts]);
  useEffect(() => { if (distId) { fetch(`${API_WILAYAH}/villages/${distId}.json`).then(res => res.json()).then(data => setVillages(data)).catch(err => console.error("API Wilayah Error:", err)); } else setVillages([]); }, [distId]);
  useEffect(() => { if (dataTarget.desa_kelurahan && villages.length > 0) { const v = villages.find((x: any) => x.name.toUpperCase() === dataTarget.desa_kelurahan?.toUpperCase()); if (v) setVillId(v.id); } else if (!dataTarget.desa_kelurahan) setVillId(''); }, [dataTarget.desa_kelurahan, villages]);

  const handleProvChange = (e: React.ChangeEvent<HTMLSelectElement>) => { const id = e.target.value; const name = id ? e.target.options[e.target.selectedIndex].text : ''; setProvId(id); onRegionChange({ provinsi: id ? name : '', kabupaten_kota: '', kecamatan: '', desa_kelurahan: '' }); };
  const handleRegChange = (e: React.ChangeEvent<HTMLSelectElement>) => { const id = e.target.value; const name = id ? e.target.options[e.target.selectedIndex].text : ''; setRegId(id); onRegionChange({ kabupaten_kota: id ? name : '', kecamatan: '', desa_kelurahan: '' }); };
  const handleDistChange = (e: React.ChangeEvent<HTMLSelectElement>) => { const id = e.target.value; const name = id ? e.target.options[e.target.selectedIndex].text : ''; setDistId(id); onRegionChange({ kecamatan: id ? name : '', desa_kelurahan: '' }); };
  const handleVillChange = (e: React.ChangeEvent<HTMLSelectElement>) => { const id = e.target.value; const name = id ? e.target.options[e.target.selectedIndex].text : ''; setVillId(id); onRegionChange({ desa_kelurahan: id ? name : '' }); };

  const handleSetToday = () => { onChange({ target: { name: 'tanggal_masuk', value: getCurrentDateTimeLocal() } } as unknown as React.ChangeEvent<HTMLInputElement>); };

  // Tag & Label Management
  const [newCustomTagInput, setNewCustomTagInput] = useState('');
  const [showManualTextInput, setShowManualTextInput] = useState(false);

  // Label terpasang pada santri ini (selaras penuh dengan Tingkat Kelas Santri)
  const selectedTags = useMemo(() => {
    const rawTags = parseTagString(dataTarget.asrama);
    if (dataTarget.kelas && dataTarget.kelas.trim()) {
      const currentClassTag = dataTarget.kelas.trim();
      const nonNumbered = rawTags.filter(t => !/\d+/.test(t));
      return [...nonNumbered, currentClassTag];
    }
    return rawTags;
  }, [dataTarget.asrama, dataTarget.kelas]);

  // Seluruh label yang ada di sistem (sinkron dengan pengaturan manajemen label)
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
        ...selectedTags
      ])).filter(isNotDeleted);
      return sortSystemTags(combined.filter(Boolean));
    } catch {
      return sortSystemTags(Array.from(new Set([
        ...CUSTOM_CLASS_ORDER,
        ...(availableTags || []),
        ...selectedTags
      ])));
    }
  }, [availableTags, selectedTags]);

  // Pisahkan tag berangka (tingkat kelas) dan tag non-angka (asrama, program, dsb)
  const numberedClassTags = useMemo(() => {
    return systemTags.filter(t => /\d+/.test(t));
  }, [systemTags]);

  const nonNumberedTags = useMemo(() => {
    return systemTags.filter(t => !/\d+/.test(t));
  }, [systemTags]);

  // Cek apakah santri memiliki tag berangka (tingkat kelas)
  const hasNumberedTagInStudent = useMemo(() => {
    return selectedTags.some(t => /\d+/.test(t));
  }, [selectedTags]);

  // Sinkronisasi manual jika pengguna ingin mengisi kelas dari label yang sudah ada
  const handleSyncClassFromTags = () => {
    const numberedTag = selectedTags.find(t => /\d+/.test(t));
    if (numberedTag) {
      const parsed = parseTagToKelasAndAsrama(numberedTag, dataTarget.jenis_kelamin);
      if (parsed.kelas) {
        onRegionChange({ 
          kelas: parsed.kelas,
          ...(parsed.jenis_kelamin ? { jenis_kelamin: parsed.jenis_kelamin } : {})
        });
      }
    }
  };

  // Poin 2: Logika Pemilihan Multi-Tag dengan Batasan 1 Tag Berangka (Kelas)
  const handleToggleTag = (tagToToggle: string) => {
    const isSelected = selectedTags.includes(tagToToggle);

    if (isSelected) {
      // Copot label yang sudah ada
      const updated = selectedTags.filter(t => t !== tagToToggle);
      const updates: Partial<Santri> = {
        asrama: updated.join(', ')
      };

      // Jika tag berangka dicopot, periksa apakah masih ada tag berangka lain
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
      // Pasang label baru
      const hasNumber = /\d+/.test(tagToToggle);
      let updated: string[];
      const updates: Partial<Santri> = {};

      if (hasNumber) {
        // Tag baru mengandung angka (misal: "Kelas 7", "Kelas 8B", "10")
        // Aturan: Hanya boleh 1 tag berangka. Gantikan tag berangka lama dengan yang baru ini.
        const nonNumbered = selectedTags.filter(t => !/\d+/.test(t));
        updated = [...nonNumbered, tagToToggle];

        // Otomatis update field kelas dan gender sesuai pedoman Santriva
        const parsed = parseTagToKelasAndAsrama(tagToToggle, dataTarget.jenis_kelamin);
        if (parsed.kelas) {
          updates.kelas = parsed.kelas;
        }
        if (parsed.jenis_kelamin) {
          updates.jenis_kelamin = parsed.jenis_kelamin;
        }
      } else {
        // Tag non-angka (misal: "Pondok Wetan", "Putra", "Tahfidz")
        // Bebas dipilih banyak sekaligus dan tidak menghapus tag kelas yang sudah ada!
        updated = [...selectedTags, tagToToggle];
      }

      updates.asrama = updated.join(', ');
      onRegionChange(updates);
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    handleToggleTag(tagToRemove);
  };

  const handleAsramaTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const tags = parseTagString(val);
    const numbered = tags.filter(t => /\d+/.test(t));
    const updates: Partial<Santri> = { asrama: val };
    if (numbered.length > 0) {
      const lastNumbered = numbered[numbered.length - 1];
      const parsed = parseTagToKelasAndAsrama(lastNumbered, dataTarget.jenis_kelamin);
      if (parsed.kelas) {
        updates.kelas = parsed.kelas;
      }
      if (parsed.jenis_kelamin) {
        updates.jenis_kelamin = parsed.jenis_kelamin;
      }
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

  const cardStyle = "bg-white p-4 sm:p-5 rounded-3xl border border-gray-200/80 shadow-xs space-y-4 hover:border-emerald-200 transition-all";
  const cardHeaderStyle = "flex items-center gap-2.5 pb-3 border-b border-gray-100 text-xs sm:text-sm font-black text-gray-900 tracking-tight uppercase";
  const inputStyle = "w-full border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-gray-900 bg-gray-50/60 focus:bg-white focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 outline-none transition-all placeholder:text-gray-400 placeholder:font-normal";
  const labelStyle = "block text-xs font-bold text-gray-700 mb-1";

  return (
    <div className="space-y-4 text-sm font-sans">
      
      {/* ======================================================== */}
      {/* KARTU 1: IDENTITAS PRIBADI SANTRI                        */}
      {/* ======================================================== */}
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
            <label className={labelStyle}>
              Nama Bahasa Arab (Raport)
            </label>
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

      {/* ======================================================== */}
      {/* KARTU 2: ADMINISTRASI AKADEMIK & MANAJEMEN LABEL         */}
      {/* ======================================================== */}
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

          {/* Banner Field Kelas (Tersinkron Otomatis & Bebas Diedit/Dikosongkan) */}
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
                onChange={(e) => {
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

        {/* ======================================================== */}
        {/* SUB-KARTU: PENGATURAN LABEL LENGKAP & TERSINKRON          */}
        {/* ======================================================== */}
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

          {/* 1. Label Terpasang Saat Ini */}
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

          {/* 2. Pilihan Label Kelas (Hanya 1 Boleh Aktif) */}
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

          {/* 3. Pilihan Label Non-Angka (Bisa Pilih Banyak) */}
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

          {/* 4. Form Tambah Label Baru ke Seluruh Sistem */}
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

          {/* Input Manual Comma-separated (Opsional) */}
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

      {/* ======================================================== */}
      {/* KARTU 3: ASAL DAERAH & ALAMAT LENGKAP                    */}
      {/* ======================================================== */}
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

      {/* ======================================================== */}
      {/* KARTU 4: DATA ORANG TUA & WALI SANTRI                    */}
      {/* ======================================================== */}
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

      {/* ======================================================== */}
      {/* KARTU 5: CATATAN KHUSUS SANTRI                           */}
      {/* ======================================================== */}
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
                    onChange={(newInternalHtml) => {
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
                    onChange={(newPublicHtml) => {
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
};


// =========================================================================
// 2. KOMPONEN BARIS TABEL (React.memo)
// =========================================================================
const SantriTableRow = React.memo(({
  s, isSelected, onSelect, onEdit, onCopyLink, onOpenWa
}: {
  s: Santri & { catatan?: string },
  isSelected: boolean,
  onSelect: (id: string) => void,
  onEdit: (s: Santri & { catatan?: string }) => void,
  onCopyLink: (kode: string) => void,
  onOpenWa?: (s: Santri & { catatan?: string }) => void
}) => {
  return (
    <tr className={`transition-colors ${isSelected ? 'bg-emerald-100/50' : 'hover:bg-emerald-50'}`}>
      <td className="p-3 text-center"><input type="checkbox" className="w-4 h-4 cursor-pointer" checked={isSelected} onChange={() => onSelect(s.id)} /></td>
      <td className="p-3 whitespace-nowrap">
        <div className="flex items-center gap-2 flex-nowrap shrink-0">
          <button
            type="button"
            onClick={() => onEdit(s)}
            className="font-bold text-emerald-700 hover:underline text-left cursor-pointer"
          >
            {formatSantriName(s.nama_lengkap)}
          </button>
          <IconButton 
            onClick={() => onOpenWa?.(s)} 
            icon={<MessageCircle className="w-4 h-4 text-emerald-600"/>}
            title={s.no_hp_wali || s.no_hp_santri ? `Kirim WhatsApp (${s.no_hp_wali || s.no_hp_santri})` : "Kirim WhatsApp (Isi nomor terlebih dahulu)"}
            aria-label="Kirim WhatsApp ke santri atau wali"
            label="WhatsApp"
            iconOnly={true}
            variant="ghost"
            size="sm"
          />
          <IconButton 
            onClick={() => onCopyLink(s.kode_unik || '')} 
            icon={<LinkIcon className="w-4 h-4"/>}
            title="Salin Link Portal Santri"
            aria-label="Salin Link Portal Santri"
            label="Salin Link"
            iconOnly={true}
            variant="ghost"
            size="sm"
          />
        </div>
      </td>
      <td className="p-3">{s.nis || '-'}</td>
      <td className="p-3"><span className="bg-gray-100 px-2 py-1 rounded">{s.kelas || '-'}</span></td>
      <td className="p-3">
        {s.asrama ? (
          <div className="flex flex-wrap gap-1 max-w-[200px]">
            {s.asrama.split(',').map((tag: string) => formatSingleTagLabel(tag)).filter(Boolean).map((tag: string, i: number) => (
              <span key={i} className="inline-block px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {tag}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-gray-400">-</span>
        )}
      </td>
      <td className="p-3"><span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${formatSantriStatus(s.status) === 'Aktif' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{formatSantriStatus(s.status)}</span></td>
      <td className="p-3">{s.jenis_kelamin === 'Laki-laki' ? 'L' : 'P'}</td>
      <td className="p-3 font-semibold text-emerald-700">{formatDateDisplay(s.tahun_masuk)}</td>
      <td className="p-3 font-semibold text-rose-700">{formatDateDisplay(s.tahun_keluar)}</td>
      <td className="p-3">{s.tempat_lahir || '-'}</td>
      <td className="p-3">{formatDateDisplay(s.tanggal_lahir)}</td>
      <td className="p-3">
        {s.no_hp_santri ? (
          <button 
            type="button" 
            onClick={() => onOpenWa?.(s)}
            className="hover:underline flex items-center gap-1 text-emerald-800 font-mono transition-colors"
            title="Kirim pesan WhatsApp ke santri"
          >
            <span>{s.no_hp_santri}</span>
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenWa?.(s)}
            className="text-[10px] text-gray-400 hover:text-emerald-700 hover:underline"
            title="Klik untuk isi nomor HP Santri dan kirim WhatsApp"
          >
            + No HP
          </button>
        )}
      </td>
      <td className="p-3">{s.provinsi || '-'}</td>
      <td className="p-3">{s.kabupaten_kota || '-'}</td>
      <td className="p-3">{s.kecamatan || '-'}</td>
      <td className="p-3">{s.desa_kelurahan || '-'}</td>
      <td className="p-3 truncate max-w-[150px]" title={s.alamat_jalan || ''}>{s.alamat_jalan || '-'}</td>
      <td className="p-3">{s.kode_pos || '-'}</td>
      <td className="p-3">{s.nama_ayah || '-'}</td>
      <td className="p-3">{s.pekerjaan_ayah || '-'}</td>
      <td className="p-3">{s.nama_ibu || '-'}</td>
      <td className="p-3">{s.pekerjaan_ibu || '-'}</td>
      <td className="p-3">{s.nama_wali || '-'}</td>
      <td className="p-3">
        {s.no_hp_wali ? (
          <button 
            type="button" 
            onClick={() => onOpenWa?.(s)}
            className="hover:underline flex items-center gap-1 text-emerald-800 font-mono transition-colors"
            title="Kirim pesan WhatsApp ke wali santri"
          >
            <span>{s.no_hp_wali}</span>
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenWa?.(s)}
            className="text-[10px] text-gray-400 hover:text-emerald-700 hover:underline"
            title="Klik untuk isi nomor HP Wali dan kirim WhatsApp"
          >
            + No Wali
          </button>
        )}
      </td>
      <td className="p-3 truncate max-w-[180px]">
        {(() => {
          const dual = parseDualCatatanPayload(s.catatan);
          const internalPlain = dual.internal.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
          const publicPlain = dual.public.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
          if (!internalPlain && !publicPlain) return '-';
          const combinedTitle = [
            internalPlain ? `[Khusus/Internal]: ${internalPlain}` : '',
            publicPlain ? `[Umum/Publik]: ${publicPlain}` : ''
          ].filter(Boolean).join('\n');
          return (
            <div className="flex items-center gap-1 flex-wrap" title={combinedTitle}>
              {internalPlain && (
                <span className="bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-0.5 shrink-0">
                  <Lock className="w-2.5 h-2.5 text-amber-700" /> Khusus
                </span>
              )}
              {publicPlain && (
                <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-0.5 shrink-0">
                  <Globe2 className="w-2.5 h-2.5 text-emerald-700" /> Umum
                </span>
              )}
              <span className="truncate max-w-[85px] text-xs text-gray-600">{internalPlain || publicPlain}</span>
            </div>
          );
        })()}
      </td>
      <td className="p-3 font-medium text-emerald-900">{formatDateDisplay(s.tanggal_masuk)}</td>
      <td className="p-3"><span className={`px-2 py-1 rounded text-[10px] font-bold ${s.status_sinkronisasi === 'Tersinkron' ? 'bg-blue-100 text-blue-700' : s.status_sinkronisasi === 'Dimodifikasi Manual' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>{s.status_sinkronisasi || 'Belum Sinkron'}</span></td>
    </tr>
  );
});


// =========================================================================
// 3. DATA DAN TIPE
// =========================================================================
type ImportAction = 'skip' | 'replace' | 'keep_both';
interface ImportConflict { id: number; importedData: Partial<Santri> & { catatan?: string }; existingData: Santri & { catatan?: string }; action: ImportAction; }

const DB_MAP_FIELDS = [
  { key: 'nama_lengkap', label: 'Nama Lengkap (Wajib)' }, { key: 'nis', label: 'NIS / No Induk' }, { key: 'nisn', label: 'NISN' }, { key: 'nik', label: 'NIK' },
  { key: 'jenis_kelamin', label: 'Jenis Kelamin (L/P)' }, { key: 'tempat_lahir', label: 'Tempat Lahir' }, { key: 'tanggal_lahir', label: 'Tanggal Lahir' },
  { key: 'kelas', label: 'Kelas' }, { key: 'asrama', label: 'Label' }, { key: 'status', label: 'Status (Aktif/Keluar/Pindah)' }, { key: 'alamat_jalan', label: 'Alamat' },
  { key: 'provinsi', label: 'Provinsi' }, { key: 'kabupaten_kota', label: 'Kabupaten/Kota' }, { key: 'kecamatan', label: 'Kecamatan' }, { key: 'desa_kelurahan', label: 'Desa/Kelurahan' },
  { key: 'nama_ayah', label: 'Nama Ayah' }, { key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' }, { key: 'nama_ibu', label: 'Nama Ibu' }, { key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' },
  { key: 'catatan', label: 'Catatan Khusus' }, { key: 'tanggal_masuk', label: 'Tgl/Waktu Pencatatan (Masuk)' }, { key: 'tahun_masuk', label: 'Tahun Masuk' }, { key: 'tahun_keluar', label: 'Tahun Keluar' }
];

const BULK_EDIT_FIELDS = [
  { key: 'kelas', label: 'Kelas' }, { key: 'asrama', label: 'Label' }, { key: 'status', label: 'Status (Aktif/Alumni/Keluar/Pindah)' }, { key: 'tanggal_masuk', label: 'Waktu Pencatatan' },
  { key: 'tahun_masuk', label: 'Tahun Masuk' }, { key: 'tahun_keluar', label: 'Tahun Keluar' }, { key: 'jenis_kelamin', label: 'Jenis Kelamin' }, { key: 'provinsi', label: 'Provinsi' },
  { key: 'kabupaten_kota', label: 'Kabupaten / Kota' }, { key: 'kecamatan', label: 'Kecamatan' }, { key: 'desa_kelurahan', label: 'Desa / Kelurahan' }, { key: 'alamat_jalan', label: 'Alamat (Jalan/RT/RW)' },
  { key: 'kode_pos', label: 'Kode Pos' }, { key: 'tempat_lahir', label: 'Tempat Lahir' }, { key: 'tanggal_lahir', label: 'Tanggal Lahir' }, { key: 'nama_ayah', label: 'Nama Ayah' },
  { key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' }, { key: 'nama_ibu', label: 'Nama Ibu' }, { key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' }, { key: 'nama_wali', label: 'Nama Wali' },
  { key: 'no_hp_wali', label: 'No. HP Wali (WA)' }, { key: 'no_hp_santri', label: 'No. HP Santri' }, { key: 'catatan', label: 'Catatan Khusus' },
];

export default function SantriPage({ canEdit = true }: { canEdit?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<(Santri & { catatan?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [searchColumn, setSearchColumn] = useState('all');
  const [statusFilter, setStatusFilter] = useState<string>(() => searchParams.get('status') || 'all');
  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>({ key: 'nama_lengkap', direction: 'asc' });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 100; 

  useEffect(() => {
    const urlStatus = searchParams.get('status');
    const urlQ = searchParams.get('q');
    if (urlStatus) {
      setStatusFilter(urlStatus);
      setCurrentPage(1);
    }
    if (urlQ !== null) {
      setSearchQuery(urlQ);
      setCurrentPage(1);
    }
  }, [searchParams]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkEditModalOpen, setIsBulkEditModalOpen] = useState(false);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const { dialogProps: bulkEditDialogProps } = useModalA11y(isBulkEditModalOpen, () => {
    if (!isBulkSubmitting) setIsBulkEditModalOpen(false);
  });
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportFilename, setExportFilename] = useState('');
  const [exportFormat, setExportFormat] = useState<BukuIndukExportFormat>('xls');
  const [includeInternalNotes, setIncludeInternalNotes] = useState(canEdit);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const { dialogProps: exportDialogProps } = useModalA11y(isExportModalOpen, () => {
    if (!isExportingExcel) setIsExportModalOpen(false);
  });
  const [bulkEditField, setBulkEditField] = useState('kelas');
  const [bulkEditValue, setBulkEditValue] = useState('');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedSantri, setSelectedSantri] = useState<(Santri & { catatan?: string }) | null>(null);
  const [detailSnapshot, setDetailSnapshot] = useState<(Santri & { catatan?: string }) | null>(null);
  const [isDetailEditMode, setIsDetailEditMode] = useState(false);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [formData, setFormData] = useState<Partial<Santri> & { catatan?: string }>(initialFormState);
  
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info', text: string } | null>(null);
  const messageTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const showMessage = useCallback((type: 'success' | 'error' | 'info', text: string, duration = 5000) => {
    setMessage({ type, text });
    if (messageTimeoutRef.current) clearTimeout(messageTimeoutRef.current);
    messageTimeoutRef.current = setTimeout(() => setMessage(null), duration);
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isMappingModalOpen, setIsMappingModalOpen] = useState(false);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvDataRaw, setCsvDataRaw] = useState<any[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  
  const [isImportWizardOpen, setIsImportWizardOpen] = useState(false);
  const [importReady, setImportReady] = useState<(Partial<Santri> & { catatan?: string })[]>([]);
  const [importConflicts, setImportConflicts] = useState<ImportConflict[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [failedImports, setFailedImports] = useState<{payload: any, error: string}[]>([]);
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);

  // Modal Kirim Pesan WhatsApp ke Santri / Wali
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [selectedSantriForWa, setSelectedSantriForWa] = useState<(Santri & { catatan?: string }) | null>(null);
  const [archiveRaportSantri, setArchiveRaportSantri] = useState<Santri | null>(null);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [allAvailableTags, setAllAvailableTags] = useState<string[]>([]);

  // Sinkronisasi seluruh tag sistem dari bayarSupabase, Supabase, dan localStorage
  const loadAllSystemTags = useCallback(async () => {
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
      const normalizedStored = rawStored.map(formatSingleTagLabel).filter(Boolean);
      const stored = Array.from(new Set(normalizedStored.filter(isNotDeleted)));
      if (stored.length !== rawStored.length || stored.some((val, idx) => val !== rawStored[idx])) {
        localStorage.setItem('santriva_custom_labels', JSON.stringify(stored));
      }

      let bayarTags: string[] = [];
      try {
        const { data: bSantri } = await bayarSupabase.from('santri').select('tag');
        if (bSantri) {
          bayarTags = bSantri.flatMap((s: any) => parseTagString(s.tag)).filter(isNotDeleted);
        }
      } catch (bErr) {
        console.warn("Could not fetch tags from bayarSupabase:", bErr);
      }
      const localTags = data.flatMap(s => parseTagString(s.asrama)).filter(isNotDeleted);
      const localClasses = data.map(s => s.kelas ? (s.kelas.toLowerCase().startsWith('kelas') ? s.kelas : `Kelas ${s.kelas}`) : '').filter(Boolean).filter(isNotDeleted);
      const combined = Array.from(new Set([...CUSTOM_CLASS_ORDER, ...stored, ...bayarTags, ...localTags, ...localClasses])).filter(isNotDeleted);
      setAllAvailableTags(sortSystemTags(combined.filter(Boolean)));
    } catch (err) {
      console.warn("loadAllSystemTags error:", err);
    }
  }, [data]);

  useEffect(() => {
    loadAllSystemTags();
  }, [loadAllSystemTags]);

  const handleOpenWaModal = useCallback((santriObj: Santri & { catatan?: string }) => {
    setSelectedSantriForWa(santriObj);
    setIsWaModalOpen(true);
  }, []);

  const handleSaveSantriPhone = async (santriId: string, phoneType: 'wali' | 'santri', newPhone: string) => {
    const formatted = formatPhoneNumber(newPhone);
    const updatePayload: any = phoneType === 'wali' 
      ? { no_hp_wali: formatted } 
      : { no_hp_santri: formatted };

    // 1. Simpan ke Supabase tabel santri
    const { error } = await supabase.from('santri').update(updatePayload).eq('id', santriId);
    if (error) throw error;

    // 2. Update state lokal
    setData(prev => prev.map(item => {
      if (item.id === santriId) {
        return { ...item, ...updatePayload };
      }
      return item;
    }));

    if (selectedSantriForWa && selectedSantriForWa.id === santriId) {
      setSelectedSantriForWa(prev => prev ? { ...prev, ...updatePayload } : null);
    }

    // 3. Sinkronkan ke santri-bayar jika santri ditemukan
    const currentItem = data.find(d => d.id === santriId);
    if (currentItem) {
      syncSingleSantriToBayar({ ...currentItem, ...updatePayload }).catch(console.error);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    let allData: (Santri & { catatan?: string })[] = [];
    let hasMore = true;
    let page = 0;
    const limit = 1000;

    try {
      while(hasMore) {
        const { data: santriData, error } = await supabase.from('santri').select('*').range(page * limit, (page + 1) * limit - 1);
        if (error) throw error;
        if (santriData) allData = [...allData, ...santriData];
        if (santriData.length < limit) hasMore = false;
        page++;
      }

      // Sinkronkan nama_arab yang sudah ada di Raport ke data santri Buku Induk (Task 7)
      const arabicMap = getAllSantriArabicNames();
      const toBackfillInDb: Array<{ id: string; nama_arab: string }> = [];
      allData = allData.map(s => {
        if (s.nama_arab && s.nama_arab.trim()) {
          if (!arabicMap[s.id]?.nama_arab) {
            saveSantriArabicName(s.id, s.nama_arab.trim(), true, 'manual');
          }
          return s;
        }
        const fromRaport = arabicMap[s.id]?.nama_arab;
        if (fromRaport && fromRaport.trim()) {
          toBackfillInDb.push({ id: s.id, nama_arab: fromRaport.trim() });
          return { ...s, nama_arab: fromRaport.trim() };
        }
        return s;
      });
      setData(allData);

      // Backfill oportunistik ke tabel santri Supabase (jika kolom nama_arab sudah tersedia)
      if (toBackfillInDb.length > 0) {
        Promise.allSettled(
          toBackfillInDb.slice(0, 50).map(item =>
            supabase.from('santri').update({ nama_arab: item.nama_arab }).eq('id', item.id)
          )
        ).catch(() => {});
      }

      // Mengambil jumlah antrean review
      const { count } = await supabase.from('pengajuan_santri').select('id', { count: 'exact', head: true }).eq('status_pengajuan', 'Menunggu');
      setPendingReviewCount(count || 0);

    } catch (err: any) {
      showMessage('error', 'Gagal memuat data: ' + err.message);
    }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const getUniqueValuesFor = (field: string) => {
    return [...new Set(data.map(s => (s as any)[field]).filter(v => v !== null && v !== ''))].sort();
  };

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      // Filter Status (misalnya dari klik Card Total Siswa Aktif di Dashboard)
      if (statusFilter !== 'all') {
        const normalizedStatus = formatSantriStatus(item.status);
        if (statusFilter.toLowerCase() === 'aktif') {
          if (!isSantriStatusActive(item.status)) return false;
        } else if (normalizedStatus.toLowerCase() !== formatSantriStatus(statusFilter).toLowerCase()) {
          return false;
        }
      }

      if (!debouncedSearchQuery) return true;
      const lowerQuery = debouncedSearchQuery.toLowerCase();
      
      // Logika Filter Kolom Spesifik
      if (searchColumn === 'all') {
        return Object.values(item).some((val) => String(val || '').toLowerCase().includes(lowerQuery))
          || formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      } else if (searchColumn === 'status') {
        return formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      } else {
        return String((item as any)[searchColumn] || '').toLowerCase().includes(lowerQuery);
      }
    });
  }, [data, debouncedSearchQuery, searchColumn, statusFilter]);

  const sortedData = useMemo(() => {
    const sortableItems = [...filteredData];
    if (sortConfig !== null) {
      sortableItems.sort((a: any, b: any) => {
        let aVal = a[sortConfig.key] || ''; let bVal = b[sortConfig.key] || '';
        if (['tanggal_masuk', 'tanggal_lahir', 'tahun_masuk', 'tahun_keluar'].includes(sortConfig.key as string)) {
          aVal = parseDateForSort(aVal); bVal = parseDateForSort(bVal);
        } else {
          aVal = String(aVal).toLowerCase(); bVal = String(bVal).toLowerCase();
        }
        if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return sortableItems;
  }, [filteredData, sortConfig]);

  const totalPages = Math.ceil(sortedData.length / itemsPerPage);
  const paginatedData = sortedData.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Hitung data ekspor langsung berdasarkan query live (lintas seluruh halaman, tanpa jeda debounce)
  const exportTargetRows = useMemo(() => {
    const liveTrimmed = searchQuery.trim();
    if (liveTrimmed === debouncedSearchQuery.trim()) {
      return sortedData;
    }
    const lowerQuery = liveTrimmed.toLowerCase();
    const filteredLive = data.filter((item) => {
      if (statusFilter !== 'all') {
        const normalizedStatus = formatSantriStatus(item.status);
        if (statusFilter.toLowerCase() === 'aktif') {
          if (!isSantriStatusActive(item.status)) return false;
        } else if (normalizedStatus.toLowerCase() !== formatSantriStatus(statusFilter).toLowerCase()) {
          return false;
        }
      }
      if (!lowerQuery) return true;
      if (searchColumn === 'all') {
        return Object.values(item).some((val) => String(val || '').toLowerCase().includes(lowerQuery))
          || formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      }
      if (searchColumn === 'status') {
        return formatSantriStatus(item.status).toLowerCase().includes(lowerQuery);
      }
      return String((item as any)[searchColumn] || '').toLowerCase().includes(lowerQuery);
    });

    if (!sortConfig) return filteredLive;
    return [...filteredLive].sort((a: any, b: any) => {
      let aVal = a[sortConfig.key] || '';
      let bVal = b[sortConfig.key] || '';
      if (['tanggal_masuk', 'tanggal_lahir', 'tahun_masuk', 'tahun_keluar'].includes(sortConfig.key)) {
        aVal = parseDateForSort(aVal);
        bVal = parseDateForSort(bVal);
      } else {
        aVal = String(aVal).toLowerCase();
        bVal = String(bVal).toLowerCase();
      }
      if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [data, sortedData, searchQuery, debouncedSearchQuery, searchColumn, statusFilter, sortConfig]);

  const exportRecommendation = useMemo(() => {
    return buildBukuIndukExportRecommendation({
      statusFilter,
      searchColumn,
      searchQuery,
      totalRows: exportTargetRows.length,
      totalPages: Math.max(1, Math.ceil(exportTargetRows.length / itemsPerPage)),
    });
  }, [statusFilter, searchColumn, searchQuery, exportTargetRows.length, itemsPerPage]);

  const handleOpenExportModal = () => {
    if (exportTargetRows.length === 0) {
      showMessage('info', 'Tidak ada data santri yang cocok untuk diekspor.');
      return;
    }
    setExportFilename(exportRecommendation.baseName);
    setIncludeInternalNotes(canEdit);
    setIsExportModalOpen(true);
  };

  const handleExecuteExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isExportingExcel || exportTargetRows.length === 0) return;
    setIsExportingExcel(true);
    try {
      const finalFileName = normalizeExportFilename(
        exportFilename,
        exportRecommendation.baseName,
        exportFormat
      );
      await exportBukuIndukToExcel({
        rows: exportTargetRows,
        fileName: finalFileName,
        format: exportFormat,
        scopeSummary: exportRecommendation.scopeSummary,
        includeInternalNotes: canEdit && includeInternalNotes,
      });
      setIsExportModalOpen(false);
      showMessage(
        'success',
        `Berhasil mengekspor ${exportTargetRows.length} santri ke "${finalFileName}".`,
        6000
      );
    } catch (err) {
      showMessage('error', formatFriendlyError(err, 'Gagal mengekspor data Buku Induk ke Excel.'));
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
    setSortConfig({ key, direction });
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) setSelectedIds([...new Set([...selectedIds, ...paginatedData.map(s => s.id)])]);
    else setSelectedIds(selectedIds.filter(id => !paginatedData.map(s => s.id).includes(id)));
  };

  const handleSelectOne = useCallback((id: string) => {
    setSelectedIds((prev: string[]) => {
      if (prev.includes(id)) return prev.filter((i: string) => i !== id);
      return [...prev, id];
    });
  }, []);

  const selectedSantriList = useMemo(
    () => data.filter(s => selectedIds.includes(s.id)),
    [data, selectedIds]
  );

  const handleEditClick = useCallback((s: Santri & { catatan?: string }) => {
    setSelectedSantri({ ...s });
    setDetailSnapshot({ ...s });
    setIsDetailEditMode(false);
  }, []);

  const handleEnterEditMode = useCallback(() => {
    if (!selectedSantri || !canEdit) return;
    let asrama = selectedSantri.asrama || '';
    if (selectedSantri.kelas && selectedSantri.kelas.trim()) {
      const rawTags = parseTagString(asrama);
      const hasClassTag = rawTags.some(t => t.toLowerCase() === selectedSantri.kelas!.toLowerCase());
      if (!hasClassTag) {
        const nonNumbered = rawTags.filter(t => !/\d+/.test(t));
        asrama = [...nonNumbered, selectedSantri.kelas.trim()].join(', ');
      }
    }
    setDetailSnapshot({ ...selectedSantri });
    setSelectedSantri({ ...selectedSantri, asrama });
    setIsDetailEditMode(true);
  }, [selectedSantri, canEdit]);

  const handleCancelEditMode = useCallback(() => {
    if (detailSnapshot) {
      setSelectedSantri({ ...detailSnapshot });
    }
    setIsDetailEditMode(false);
  }, [detailSnapshot]);

  const handleCloseDetailModal = useCallback(() => {
    setSelectedSantri(null);
    setDetailSnapshot(null);
    setIsDetailEditMode(false);
  }, []);
  
  const handleCopyLink = useCallback((kode: string) => {
    const url = `${window.location.origin}/s/${kode}`;
    navigator.clipboard.writeText(url);
    showMessage('info', `Link Portal berhasil di-copy! (${url})`, 3000);
  }, [showMessage]);

  const handleBulkDelete = async () => {
    if (isBulkSubmitting) return;
    if (!window.confirm(`Yakin ingin menghapus ${selectedIds.length} santri secara permanen?`)) return;
    setIsBulkSubmitting(true);
    try {
      const { error } = await supabase.from('santri').delete().in('id', selectedIds);
      if (error) {
        showMessage('error', formatFriendlyError(error, 'Gagal menghapus data santri terpilih.'));
      } else {
        showMessage('success', `${selectedIds.length} data berhasil dihapus.`);
        setSelectedIds([]);
        fetchData();
      }
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  const handleBulkEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBulkSubmitting) return;
    if (!window.confirm(`Yakin mengubah kolom [${bulkEditField}] menjadi "${bulkEditValue}" untuk ${selectedIds.length} santri?`)) return;
    setIsBulkSubmitting(true);
    try {
      const payload = { [bulkEditField]: bulkEditValue, status_sinkronisasi: 'Dimodifikasi Manual' };
      const { error } = await supabase.from('santri').update(payload).in('id', selectedIds);
      if (!error) {
        showMessage('success', `${selectedIds.length} data diseragamkan.`);
        setIsBulkEditModalOpen(false);
        setBulkEditValue('');
        setSelectedIds([]);
        fetchData();
      } else {
        showMessage('error', formatFriendlyError(error, 'Gagal memperbarui data massal.'));
      }
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  const handleParsedData = (headers: string[], rawRows: any[]) => {
    if (!headers || headers.length === 0) {
      showMessage('error', 'Gagal membaca header kolom dari berkas.');
      return;
    }
    setCsvHeaders(headers);
    setCsvDataRaw(rawRows);
    const initialMap: Record<string, string> = {};
    DB_MAP_FIELDS.forEach(dbField => {
      const matched = headers.find(h => {
        const hLow = h.toLowerCase().trim();
        const labelLow = dbField.label.toLowerCase().trim();
        const keyLow = dbField.key.toLowerCase().trim();
        
        if (hLow === labelLow || hLow === keyLow) return true;
        if (hLow.includes(dbField.key.replace('_', ' '))) return true;
        if (labelLow.includes(hLow)) return true;
        
        if (dbField.key === 'nama_lengkap') {
          return hLow.includes('nama') && !hLow.includes('ayah') && !hLow.includes('ibu') && !hLow.includes('wali');
        }
        if (dbField.key === 'tanggal_masuk') return hLow.includes('masuk');
        if (dbField.key === 'catatan') return hLow.includes('catatan');
        if (dbField.key === 'alamat_jalan') return hLow.includes('alamat');
        return false;
      });
      if (matched) initialMap[dbField.key] = matched;
    });
    setColumnMapping(initialMap);
    setIsMappingModalOpen(true);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    const isExcel = fileName.endsWith('.xlsx') || fileName.endsWith('.xls');

    if (isExcel) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const buffer = evt.target?.result as ArrayBuffer;
          const workbook = XLSX.read(buffer, { type: 'array' });
          const firstSheetName = workbook.SheetNames[0];
          if (!firstSheetName) {
            showMessage('error', 'File Excel kosong atau tidak memiliki lembar kerja (sheet).');
            return;
          }
          const worksheet = workbook.Sheets[firstSheetName];
          const rawRows: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });
          if (!rawRows || rawRows.length === 0) {
            showMessage('error', 'Tidak ada baris data yang ditemukan dalam file Excel.');
            return;
          }
          const headers = Object.keys(rawRows[0] || {});
          handleParsedData(headers, rawRows);
        } catch (err: any) {
          console.error("Gagal membaca Excel:", err);
          showMessage('error', 'Gagal memproses file Excel: ' + (err.message || 'Format tidak didukung'));
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      // Parser CSV via PapaParse
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          if (!results.meta.fields) {
            showMessage('error', 'Gagal membaca header file CSV.');
            return;
          }
          handleParsedData(results.meta.fields, results.data);
        },
        error: (err) => {
          showMessage('error', 'Gagal membaca CSV: ' + err.message);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }
      });
    }
  };

  const processMappingAndShowConflicts = () => {
    if (!columnMapping['nama_lengkap']) { alert("Kolom 'Nama Lengkap' wajib dipasangkan!"); return; }
    const newReady: (Partial<Santri> & { catatan?: string })[] = [];
    const newConflicts: ImportConflict[] = [];

    csvDataRaw.forEach((row: any, index) => {
      const mappedSantri: Partial<Santri> & { catatan?: string } = { ...initialFormState, status_sinkronisasi: 'Belum Sinkron' };
      let hasData = false;
      Object.keys(columnMapping).forEach(dbKey => {
        const csvHeader = columnMapping[dbKey];
        if (csvHeader && row[csvHeader] !== undefined && row[csvHeader] !== null) {
          let val = row[csvHeader] instanceof Date 
            ? row[csvHeader].toISOString().split('T')[0] 
            : String(row[csvHeader]).trim();
          if (val) {
             if (dbKey === 'jenis_kelamin') val = val.toUpperCase().startsWith('P') ? 'Perempuan' : 'Laki-laki';
             (mappedSantri as any)[dbKey] = val; hasData = true;
          }
        }
      });
      if (!hasData || !mappedSantri.nama_lengkap) return; 
      if (!mappedSantri.tanggal_masuk) mappedSantri.tanggal_masuk = getCurrentDateTimeLocal();

      const existing = data.find(d => d.nama_lengkap?.toLowerCase().trim() === mappedSantri.nama_lengkap?.toLowerCase().trim());
      if (existing) newConflicts.push({ id: index, importedData: mappedSantri, existingData: existing, action: 'skip' });
      else newReady.push(mappedSantri);
    });

    setImportReady(newReady); setImportConflicts(newConflicts);
    setIsMappingModalOpen(false); setIsImportWizardOpen(true);
  };

  const sanitizePayload = (obj: any) => {
    const result = { ...obj };
    Object.keys(result).forEach(key => {
      if (typeof result[key] === 'string') {
        result[key] = result[key].trim();
        if (result[key] === '' || result[key] === '-' || result[key].toLowerCase() === 'n/a') result[key] = null;
      }
      if (key === 'nama_lengkap' && result[key]) {
        result[key] = formatSantriName(result[key]);
      }
      if (['nis', 'nisn', 'nik'].includes(key) && result[key]) {
        const val = result[key].toUpperCase();
        if (val === '-' || val === '0' || val === '_' || val === 'NULL' || val === 'N/A' || val === 'TIDAK ADA') result[key] = null;
      }
      if (['tanggal_lahir', 'tanggal_masuk'].includes(key) && result[key]) {
        let dateStr = result[key];
        if (dateStr.includes('/')) {
          const parts = dateStr.split(/[ /]/); 
          if (parts.length >= 3 && parts[0].length <= 2 && parts[2].length === 4) dateStr = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
        const parsedDate = new Date(dateStr);
        if (isNaN(parsedDate.getTime())) { result[key] = null; } 
        else {
          if (key === 'tanggal_lahir') result[key] = parsedDate.toISOString().split('T')[0];
          else if (key === 'tanggal_masuk') result[key] = parsedDate.toISOString();
        }
      }
      if (result[key] === undefined) delete result[key];
    });

    if (result.kelas && typeof result.kelas === 'string' && result.kelas.trim()) {
      const kStr = result.kelas.trim();
      const rawTags = (result.asrama || '').split(',').map((p: string) => p.trim()).filter(Boolean);
      const nonNumbered = rawTags.filter((t: string) => !/\d+/.test(t));
      result.asrama = [...nonNumbered, kStr].join(', ');
    }

    return result;
  };

  const executeImport = async () => {
    setIsImporting(true); let successCount = 0; const fails: {payload: any, error: string}[] = [];
    for (const santri of importReady) {
      const payload: any = sanitizePayload({ ...santri, kode_unik: generateKodeUnik() });
      const { error } = await supabase.from('santri').insert([payload]);
      if (!error) successCount++; else fails.push({ payload, error: error.message });
    }
    for (const conflict of importConflicts) {
      if (conflict.action === 'replace') {
        const payload: any = sanitizePayload({ ...conflict.importedData });
        const { error } = await supabase.from('santri').update(payload).eq('id', conflict.existingData.id);
        if (!error) successCount++; else fails.push({ payload, error: error.message });
      } else if (conflict.action === 'keep_both') {
        const payload: any = sanitizePayload({ ...conflict.importedData, kode_unik: generateKodeUnik() });
        const { error } = await supabase.from('santri').insert([payload]);
        if (!error) successCount++; else fails.push({ payload, error: error.message });
      }
    }
    setIsImporting(false); setIsImportWizardOpen(false);
    if (fails.length > 0) setFailedImports(fails);
    else showMessage('success', `Berhasil memproses ${successCount} data santri tanpa masalah.`, 8000);
    fetchData(); 
  };

  const handleCopyFailedReport = () => {
    const report = failedImports.map((item, idx) => 
      `${idx + 1}. Nama: ${item.payload?.nama_lengkap || '-'} | NIS: ${item.payload?.nis || '-'} | NIK: ${item.payload?.nik || '-'}\n   Alasan Error: ${item.error}`
    ).join('\n\n');
    navigator.clipboard.writeText(report);
    showMessage('success', 'Rincian error berhasil disalin ke clipboard! Silakan periksa dan perbaiki file spreadsheet Anda.', 6000);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (selectedSantri) {
      setSelectedSantri(prev => prev ? ({ ...prev, [name]: value, status_sinkronisasi: 'Dimodifikasi Manual' }) : null);
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleRegionChange = (updates: Partial<Santri>) => {
    if (selectedSantri) setSelectedSantri(prev => ({ ...prev!, ...updates, status_sinkronisasi: 'Dimodifikasi Manual' }));
    else setFormData(prev => ({ ...prev, ...updates }));
  };

  const handleSubmitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = sanitizePayload({
      ...formData,
      status: formatSantriStatus(formData.status),
      kode_unik: generateKodeUnik(),
      status_sinkronisasi: 'Belum Sinkron'
    });
    let { data: inserted, error } = await supabase.from('santri').insert([payload]).select();
    if (error && String(error.message || '').toLowerCase().includes('nama_arab')) {
      const { nama_arab: _ignore, ...fallbackPayload } = payload as any;
      const retry = await supabase.from('santri').insert([fallbackPayload]).select();
      inserted = retry.data;
      error = retry.error;
    }
    if (!error) {
      if (inserted && inserted[0] && formData.nama_arab?.trim()) {
        saveSantriArabicName(inserted[0].id, formData.nama_arab.trim(), true, 'manual');
      }
      const dual = parseDualCatatanPayload(formData.catatan);
      if (inserted && inserted[0]) {
        const rowsToInsert: any[] = [];
        if (dual.internal.replace(/<[^>]*>/g, '').trim()) {
          rowsToInsert.push({ santri_id: inserted[0].id, isi: dual.internal, tampil_ke_wali: false });
        }
        if (dual.public.replace(/<[^>]*>/g, '').trim()) {
          rowsToInsert.push({ santri_id: inserted[0].id, isi: dual.public, tampil_ke_wali: true });
        }
        if (rowsToInsert.length > 0) {
          try {
            await supabase.from('santri_catatan').insert(rowsToInsert);
          } catch (catErr) {
            console.warn("Sinkronisasi catatan baru ke santri_catatan:", catErr);
          }
        }
      }
      showMessage('success', `Data berhasil disimpan!`); 
      setFormData({ ...initialFormState, tanggal_masuk: getCurrentDateTimeLocal() }); 
      setIsAddModalOpen(false); 
      fetchData(); 
      if (inserted && inserted[0]) syncSingleSantriToBayar(inserted[0]).catch(console.error);
    } 
    else showMessage('error', 'Gagal menyimpan: ' + error.message);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!selectedSantri) return;
    const normalizedPayload = sanitizePayload({
      ...selectedSantri,
      status: formatSantriStatus(selectedSantri.status)
    });
    let { error } = await supabase.from('santri').update(normalizedPayload).eq('id', selectedSantri.id);
    if (error && String(error.message || '').toLowerCase().includes('nama_arab')) {
      const { nama_arab: _ignore, ...fallbackPayload } = normalizedPayload as any;
      const retry = await supabase.from('santri').update(fallbackPayload).eq('id', selectedSantri.id);
      error = retry.error;
    }
    if (!error) {
      if (selectedSantri.nama_arab && selectedSantri.nama_arab.trim()) {
        saveSantriArabicName(selectedSantri.id, selectedSantri.nama_arab.trim(), true, 'manual');
      }
      const dual = parseDualCatatanPayload(selectedSantri.catatan);
      try {
        const syncVisibilityNote = async (htmlContent: string, tampilKeWali: boolean) => {
          const hasText = htmlContent.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim().length > 0;
          const { data: existingCat } = await supabase
            .from('santri_catatan')
            .select('id')
            .eq('santri_id', selectedSantri.id)
            .eq('tampil_ke_wali', tampilKeWali)
            .limit(1);
          if (hasText) {
            if (existingCat && existingCat.length > 0) {
              await supabase.from('santri_catatan').update({ isi: htmlContent }).eq('id', existingCat[0].id);
            } else {
              await supabase.from('santri_catatan').insert([{
                santri_id: selectedSantri.id,
                isi: htmlContent,
                tampil_ke_wali: tampilKeWali
              }]);
            }
          } else if (existingCat && existingCat.length > 0) {
            await supabase.from('santri_catatan').delete().eq('id', existingCat[0].id);
          }
        };
        await syncVisibilityNote(dual.internal, false);
        await syncVisibilityNote(dual.public, true);
      } catch (catErr) {
        console.warn("Sinkronisasi catatan edit ke santri_catatan:", catErr);
      }
      showMessage('success', `Data berhasil diperbarui!`); 
      syncSingleSantriToBayar({ ...selectedSantri, status: formatSantriStatus(selectedSantri.status) }).catch(console.error);
      setSelectedSantri(null);
      setDetailSnapshot(null);
      setIsDetailEditMode(false);
      fetchData(); 
    } 
    else showMessage('error', 'Gagal memperbarui: ' + error.message);
  };

  return (
    <div className="w-full ui-card rounded-2xl sm:rounded-3xl p-3 sm:p-4 min-h-[calc(100vh-5rem)]">
      
      {/* HEADER & TOMBOL AKSI KOMPAK (BEBAS OFFSIDE DI SEMUA UKURAN LAYAR) */}
      <div className="flex flex-wrap items-center justify-between mb-3.5 gap-2.5 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight font-display whitespace-nowrap">Buku Induk Santri</h2>
              <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                {filteredData.length} Santri
              </span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  const next = e.target.value;
                  setStatusFilter(next);
                  setCurrentPage(1);
                  const nextParams = new URLSearchParams(searchParams);
                  if (next === 'all') nextParams.delete('status');
                  else nextParams.set('status', next);
                  setSearchParams(nextParams, { replace: true });
                }}
                aria-label="Filter Status Santri"
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border outline-none cursor-pointer transition ${
                  statusFilter !== 'all'
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                <option value="all">Semua Status</option>
                <option value="Aktif">Aktif</option>
                <option value="Alumni/Lulus">Alumni / Lulus</option>
                <option value="Keluar/Pindah">Keluar/Pindah</option>
              </select>
            </div>
          </div>
        </div>

        {/* SEARCH BAR MODERN DENGAN FILTER KOLOM (Fleksibel & Tidak Mendorong Tombol Keluar) */}
        <div className="flex flex-1 min-w-[210px] max-w-md shadow-xs rounded-xl">
          <select
            value={searchColumn}
            onChange={(e) => {setSearchColumn(e.target.value); setCurrentPage(1);}}
            aria-label="Kolom Pencarian"
            className="border border-slate-200 rounded-l-xl bg-slate-50 text-xs font-semibold px-2.5 py-2 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none cursor-pointer border-r-0 text-slate-700 shrink-0"
          >
            <option value="all">Semua Kolom</option>
            <option value="nama_lengkap">Nama</option>
            <option value="nis">NIS</option>
            <option value="kelas">Kelas</option>
            <option value="asrama">Label</option>
            <option value="desa_kelurahan">Desa</option>
            <option value="alamat_jalan">Alamat</option>
            <option value="status">Status</option>
          </select>
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input 
              type="text" 
              placeholder="Cari nama, NIS, kelas, desa..." 
              aria-label="Cari santri"
              value={searchQuery} 
              onChange={(e) => {setSearchQuery(e.target.value); setCurrentPage(1);}} 
              className="pl-8 pr-3 py-2 w-full min-w-0 border border-slate-200 rounded-r-xl text-xs font-medium focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15 outline-none bg-white transition-colors" 
            />
          </div>
        </div>

        {/* TOMBOL AKSI: Pure Icon-Only, Ukuran Seragam & Rapi di Dalam Kartu */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          <IconButton
            onClick={handleOpenExportModal}
            disabled={loading || exportTargetRows.length === 0}
            label={
              exportRecommendation.isFiltered
                ? `Ekspor Excel Hasil Filter (${exportTargetRows.length} Santri - Semua Halaman)`
                : `Ekspor Excel Semua Buku Induk (${exportTargetRows.length} Santri - Semua Halaman)`
            }
            icon={<FileSpreadsheet className="w-4 h-4" />}
            variant="emerald"
            size="sm"
            badge={exportRecommendation.isFiltered && exportTargetRows.length > 0 ? exportTargetRows.length : null}
            badgeColor="bg-amber-600"
          />

          <IconButtonLink 
            to="/review" 
            label="Review Pengajuan Wali"
            icon={<Bell className="w-4 h-4" />}
            variant="amber"
            size="sm"
            tooltip={true}
            badge={pendingReviewCount > 0 ? pendingReviewCount : null}
          />

          {canEdit && (
            <>
              <IconButton 
                onClick={() => setIsDuplicateModalOpen(true)} 
                label="Review Duplikat"
                icon={<CopyCheck className="w-4 h-4" />}
                variant="amber"
                size="sm"
                tooltip={true}
              />

              <IconButton 
                onClick={() => setIsLabelModalOpen(true)} 
                label="Kelola Label & Kelas"
                title="Manajemen Label & Kelas Santri"
                icon={<Tags className="w-4 h-4" />}
                variant="dark"
                size="sm"
                tooltip={true}
              />

              <input type="file" accept=".csv, .xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
              <IconButton 
                onClick={() => {setMessage(null); fileInputRef.current?.click();}} 
                label="Import Excel"
                icon={<Upload className="w-4 h-4" />}
                variant="sky"
                size="sm"
                tooltip={true}
              />

              <IconButton 
                onClick={() => {setMessage(null); setIsAddModalOpen(true);}} 
                label="Tambah Santri"
                icon={<Plus className="w-4 h-4" />}
                variant="emerald"
                size="sm"
                tooltip={true}
              />
            </>
          )}
        </div>
      </div>


      {/* FLOATING ACTION BAR */}
      {canEdit && selectedIds.length > 0 && (
        <div className="bg-emerald-50/90 border border-emerald-200 p-3.5 rounded-2xl flex flex-wrap justify-between items-center gap-3 mb-4 shadow-soft animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
            <CheckSquare className="w-5 h-5"/> {selectedIds.length} Data Terpilih
          </div>
          <div className="flex gap-2">
            {selectedIds.length >= 2 && (
              <IconButton
                onClick={() => setIsMergeModalOpen(true)}
                label={`Gabungkan ${selectedIds.length} Data Terpilih`}
                icon={<GitMerge className="w-3.5 h-3.5" />}
                variant="emerald"
                size="sm"
              />
            )}
            <IconButton 
              onClick={() => {setBulkEditValue(''); setIsBulkEditModalOpen(true);}} 
              label="Ubah Massal"
              icon={<Edit className="w-3.5 h-3.5"/>}
              variant="amber"
              size="sm"
            />
            <IconButton 
              onClick={handleBulkDelete} 
              label="Hapus Massal"
              icon={<Trash2 className="w-3.5 h-3.5"/>}
              variant="rose"
              size="sm"
            />
            <IconButton
              onClick={() => setSelectedIds([])}
              label="Batalkan Pilihan"
              icon={<X className="w-3.5 h-3.5" />}
              variant="ghost"
              size="sm"
            />
          </div>
        </div>
      )}

      {message && !isAddModalOpen && !selectedSantri && !isBulkEditModalOpen && (
        <div className={`mb-4 p-3 rounded flex items-center gap-2 text-sm ${message.type === 'success' ? 'bg-emerald-100 text-emerald-800' : message.type === 'info' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4"/> : message.type === 'info' ? <CheckSquare className="w-4 h-4"/> : <AlertCircle className="w-4 h-4"/>} {message.text}
        </div>
      )}

      {/* PETUNJUK GESER TABEL PADA LAYAR HP */}
      <div className="md:hidden flex items-center justify-between text-[11px] font-semibold text-emerald-800 bg-emerald-50/90 px-3 py-2 rounded-xl border border-emerald-200/70 mb-3 shadow-xs">
        <span className="flex items-center gap-1.5">
          <span>👉</span> Geser tabel ke samping untuk melihat seluruh data
        </span>
        <span className="bg-emerald-200/70 px-2 py-0.5 rounded-md font-bold text-[10px] shrink-0">27 Kolom</span>
      </div>

      {/* TABEL UTAMA (27 KOLOM KEMBALI) */}
      <div className="overflow-x-auto border border-slate-200/80 rounded-2xl max-h-[70vh] shadow-soft bg-white">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50/95 backdrop-blur text-slate-600 font-extrabold uppercase tracking-wider text-[11px] sticky top-0 z-10">
            <tr>
              <th className="p-3 border-b border-slate-200 text-center w-10">
                <input type="checkbox" aria-label="Pilih semua santri pada halaman ini" className="w-4 h-4 cursor-pointer" checked={paginatedData.length > 0 && paginatedData.every(s => selectedIds.includes(s.id))} onChange={handleSelectAll} />
              </th>
              {[
                'Nama Lengkap', 'NIS', 'Kelas', 'Label', 'Status', 'L/P', 'Tahun Masuk', 'Tahun Keluar', 
                'Tempat Lahir', 'Tgl Lahir', 'HP Santri', 'Provinsi', 'Kabupaten/Kota', 'Kecamatan', 'Desa', 'Alamat', 'Kode Pos', 
                'Nama Ayah', 'Pek. Ayah', 'Nama Ibu', 'Pek. Ibu', 'Nama Wali', 'HP Wali', 'Catatan Khusus', 'Waktu Pencatatan', 'Status Sinkron'
              ].map((col, idx) => {
                const keys: Record<string, string> = {
                  'Nama Lengkap': 'nama_lengkap', 'NIS': 'nis', 'Kelas': 'kelas', 'Label': 'asrama', 'Status': 'status', 'L/P': 'jenis_kelamin', 'Tahun Masuk': 'tahun_masuk', 'Tahun Keluar': 'tahun_keluar', 'Tempat Lahir': 'tempat_lahir', 'Tgl Lahir': 'tanggal_lahir', 'HP Santri': 'no_hp_santri', 'Provinsi': 'provinsi', 'Kabupaten/Kota': 'kabupaten_kota', 'Kecamatan': 'kecamatan', 'Desa': 'desa_kelurahan', 'Alamat': 'alamat_jalan', 'Kode Pos': 'kode_pos', 'Nama Ayah': 'nama_ayah', 'Pek. Ayah': 'pekerjaan_ayah', 'Nama Ibu': 'nama_ibu', 'Pek. Ibu': 'pekerjaan_ibu', 'Nama Wali': 'nama_wali', 'HP Wali': 'no_hp_wali', 'Catatan Khusus': 'catatan', 'Waktu Pencatatan': 'tanggal_masuk', 'Status Sinkron': 'status_sinkronisasi'
                };
                const sortKey = keys[col];
                return (
                  <th key={idx} className="p-3 border-b border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors" onClick={() => sortKey && handleSort(sortKey)}>
                    <div className="flex items-center gap-1">{col} {sortConfig?.key === sortKey && (sortConfig.direction === 'asc' ? <ChevronUp className="w-3.5 h-3.5 text-emerald-700"/> : <ChevronDown className="w-3.5 h-3.5 text-emerald-700"/>)}</div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? <tr><td colSpan={27} className="p-10 text-center text-slate-500"><div className="flex justify-center items-center gap-2"><RefreshCw className="animate-spin w-5 h-5 text-emerald-700"/> Memuat data santri...</div></td></tr> : null}
            {!loading && paginatedData.length === 0 ? (
              <tr>
                <td colSpan={27} className="p-12 text-center text-slate-500">
                  <div className="flex flex-col items-center gap-2">
                    <Users className="w-9 h-9 text-slate-300" />
                    <p className="text-sm font-bold text-slate-700">Tidak ada data santri ditemukan</p>
                    <p className="text-xs text-slate-500">Coba ubah kata kunci pencarian atau filter status di atas.</p>
                  </div>
                </td>
              </tr>
            ) : null}
            {!loading && paginatedData.map((s) => (
              <SantriTableRow 
                key={s.id} 
                s={s} 
                isSelected={selectedIds.includes(s.id)} 
                onSelect={handleSelectOne} 
                onEdit={handleEditClick} 
                onCopyLink={handleCopyLink} 
                onOpenWa={handleOpenWaModal}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-center mt-4 gap-3 text-xs sm:text-sm text-gray-600">
        <div>Halaman <span className="font-bold text-emerald-950">{currentPage}</span> dari <span className="font-bold text-emerald-950">{totalPages || 1}</span></div>
        <div className="flex gap-2 w-full sm:w-auto justify-end">
          <IconButton 
            disabled={currentPage === 1} 
            onClick={() => setCurrentPage(p => p - 1)} 
            label="Sebelumnya"
            icon={<ChevronLeft className="w-4 h-4" />}
            variant="gray"
            size="sm"
          />
          <IconButton 
            disabled={currentPage === totalPages || totalPages === 0} 
            onClick={() => setCurrentPage(p => p + 1)} 
            label="Selanjutnya"
            icon={<ChevronRight className="w-4 h-4" />}
            variant="gray"
            size="sm"
          />
        </div>
      </div>

      {/* MODAL UBAH MASSAL */}
      {isBulkEditModalOpen && (
        <div {...bulkEditDialogProps} aria-label="Edit Massal Santri" className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md flex flex-col rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b flex justify-between items-center bg-amber-50">
              <h3 className="text-lg font-bold text-amber-800 flex items-center gap-2"><Edit className="w-5 h-5"/> Ubah {selectedIds.length} Data Massal</h3>
              <IconButton 
                type="button" 
                onClick={() => setIsBulkEditModalOpen(false)} 
                icon={<X className="w-5 h-5"/>}
                label="Tutup"
                iconOnly={true}
                variant="ghost"
                size="sm"
              />
            </div>
            <form onSubmit={handleBulkEditSubmit} className="p-6">
              <div className="mb-4">
                <label className="block text-sm font-bold text-gray-700 mb-2">Pilih Kolom yang akan diseragamkan:</label>
                <select value={bulkEditField} onChange={(e) => {setBulkEditField(e.target.value); setBulkEditValue('');}} className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500 bg-gray-50 max-h-48 overflow-y-auto">
                  {BULK_EDIT_FIELDS.map(field => (
                    <option key={field.key} value={field.key}>{field.label}</option>
                  ))}
                </select>
              </div>
              <div className="mb-4 relative">
                <label className="flex justify-between items-center text-sm font-bold text-gray-700 mb-2">
                  <span>Ketik / Pilih Nilai Baru:</span>
                  {bulkEditField === 'tanggal_masuk' && (
                    <IconButton 
                      type="button" 
                      onClick={() => setBulkEditValue(getCurrentDateTimeLocal())} 
                      icon={<Clock className="w-3 h-3"/>}
                      label="Saat Ini"
                      variant="emerald"
                      size="sm"
                    />
                  )}
                </label>
                {bulkEditField === 'status' ? (
                   <select required value={bulkEditValue} onChange={(e) => setBulkEditValue(e.target.value)} className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500 bg-white"><option value="">-- Pilih Status --</option><option value="Aktif">Aktif</option><option value="Alumni/Lulus">Alumni / Lulus</option><option value="Keluar/Pindah">Keluar/Pindah</option></select>
                ) : bulkEditField === 'jenis_kelamin' ? (
                   <select required value={bulkEditValue} onChange={(e) => setBulkEditValue(e.target.value)} className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500 bg-white"><option value="">-- Pilih --</option><option value="Laki-laki">Laki-laki</option><option value="Perempuan">Perempuan</option></select>
                ) : bulkEditField === 'tanggal_masuk' ? (
                   <input required type="datetime-local" value={bulkEditValue} onChange={(e) => setBulkEditValue(e.target.value)} className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500" />
                ) : bulkEditField === 'tanggal_lahir' ? (
                   <IndoDateInput required value={bulkEditValue} onChange={(e) => setBulkEditValue(e.target.value)} className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500" />
                ) : bulkEditField === 'catatan' ? (
                   <textarea required rows={3} value={bulkEditValue} onChange={(e) => setBulkEditValue(e.target.value)} placeholder="Tulis catatan..." className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500"></textarea>
                ) : (
                  <>
                    <input required type="text" list={`suggestions-${bulkEditField}`} value={bulkEditValue} onChange={(e) => setBulkEditValue(e.target.value)} placeholder={`Pilih/ketik ${bulkEditField.replace('_',' ')} baru...`} className="w-full border p-2 rounded focus:ring-2 focus:ring-amber-500" />
                    <datalist id={`suggestions-${bulkEditField}`}>
                      {getUniqueValuesFor(bulkEditField).map(val => <option key={String(val)} value={String(val)} />)}
                    </datalist>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <IconButton 
                  type="button" 
                  disabled={isBulkSubmitting}
                  onClick={() => setIsBulkEditModalOpen(false)} 
                  label="Batal"
                  icon={<X className="w-4 h-4" />}
                  variant="gray"
                />
                <IconButton 
                  type="submit" 
                  disabled={isBulkSubmitting}
                  label={isBulkSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                  icon={isBulkSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  variant="amber"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MAPPING & IMPORT */}
      {isMappingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b bg-blue-50 flex justify-between items-center"><h3 className="text-lg font-bold text-blue-800">Pencocokan Kolom Excel</h3></div>
            <div className="p-6 overflow-y-auto flex-1 bg-gray-50 text-sm">
              <div className="grid grid-cols-1 gap-3">
                {DB_MAP_FIELDS.map(dbField => (
                  <div key={dbField.key} className="flex items-center gap-4 bg-white p-2 rounded border">
                    <div className="w-1/2 font-semibold text-gray-700">{dbField.label}</div>
                    <div className="w-1/2">
                      <select value={columnMapping[dbField.key] || ''} onChange={(e) => setColumnMapping({...columnMapping, [dbField.key]: e.target.value})} className="w-full border p-1.5 rounded focus:ring-1 focus:ring-blue-500 bg-gray-50">
                        <option value="">-- Abaikan --</option>{csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-4 border-t bg-white flex justify-end gap-3">
              <IconButton 
                type="button" 
                onClick={() => setIsMappingModalOpen(false)} 
                label="Batal"
                solid={true}
                icon={<X className="w-4 h-4" />}
                variant="gray"
              />
              <IconButton 
                type="button" 
                onClick={processMappingAndShowConflicts} 
                label="Lanjut"
                solid={true}
                icon={<ChevronRight className="w-4 h-4" />}
                variant="sky"
              />
            </div>
          </div>
        </div>
      )}

      {isImportWizardOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b flex justify-between items-center bg-blue-50"><h3 className="text-lg font-bold text-blue-800 flex items-center gap-2"><FileText className="w-5 h-5"/> Review Import Data Santri</h3><IconButton onClick={() => setIsImportWizardOpen(false)} label="Tutup Review Import" icon={<X className="w-5 h-5"/>} variant="ghost" size="sm" /></div>
            <div className="p-6 overflow-y-auto flex-1 bg-gray-50">
              <div className="flex gap-4 mb-6">
                <div className="flex-1 bg-white p-4 rounded-xl border border-gray-200 shadow-sm"><p className="text-sm text-gray-500">Data Baru (Aman diimpor)</p><p className="text-3xl font-bold text-emerald-600">{importReady.length}</p></div>
                <div className="flex-1 p-4 rounded-xl border border-amber-200 shadow-sm bg-amber-50"><p className="text-sm text-amber-700">Duplikat Nama Ditemukan</p><p className="text-3xl font-bold text-amber-600 flex items-center gap-2"><AlertTriangle className="w-6 h-6"/> {importConflicts.length}</p></div>
              </div>
              {importConflicts.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                  <div className="px-4 py-3 bg-gray-100 border-b font-bold text-gray-700 text-sm">Tindakan untuk Data Duplikat</div>
                  <div className="divide-y max-h-96 overflow-y-auto">
                    {importConflicts.map((conflict) => (
                      <div key={conflict.id} className="p-4 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center hover:bg-gray-50">
                        <div className="flex-1">
                          <p className="font-bold text-gray-800 text-base">{conflict.importedData.nama_lengkap}</p>
                          <div className="text-xs text-gray-500 mt-1 space-y-1"><p><span className="font-semibold">DB Lama:</span> NIS: {conflict.existingData.nis || '-'} | Alamat: {conflict.existingData.alamat_jalan || '-'}</p><p><span className="font-semibold text-blue-600">File Baru:</span> NIS: {conflict.importedData.nis || '-'} | Alamat: {conflict.importedData.alamat_jalan || '-'}</p></div>
                        </div>
                        <div className="flex bg-gray-100 p-1 rounded-lg border">
                          <label className={`cursor-pointer px-3 py-1.5 text-xs font-semibold rounded-md ${conflict.action === 'skip' ? 'bg-white shadow text-gray-800' : 'text-gray-500'}`}><input type="radio" className="hidden" checked={conflict.action === 'skip'} onChange={() => setImportConflicts(prev => prev.map(c => c.id === conflict.id ? { ...c, action: 'skip' } : c))} />Abaikan</label>
                          <label className={`cursor-pointer px-3 py-1.5 text-xs font-semibold rounded-md ${conflict.action === 'replace' ? 'bg-amber-100 shadow text-amber-800' : 'text-gray-500'}`}><input type="radio" className="hidden" checked={conflict.action === 'replace'} onChange={() => setImportConflicts(prev => prev.map(c => c.id === conflict.id ? { ...c, action: 'replace' } : c))} />Timpa</label>
                          <label className={`cursor-pointer px-3 py-1.5 text-xs font-semibold rounded-md ${conflict.action === 'keep_both' ? 'bg-blue-100 shadow text-blue-800' : 'text-gray-500'}`}><input type="radio" className="hidden" checked={conflict.action === 'keep_both'} onChange={() => setImportConflicts(prev => prev.map(c => c.id === conflict.id ? { ...c, action: 'keep_both' } : c))} />Simpan Keduanya</label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t bg-white flex justify-end gap-3">
              <IconButton 
                disabled={isImporting} 
                onClick={() => setIsImportWizardOpen(false)} 
                label="Batal"
                icon={<X className="w-4 h-4" />}
                variant="gray"
              />
              <IconButton 
                disabled={isImporting} 
                onClick={executeImport} 
                label={isImporting ? 'Memproses Data...' : 'Mulai Eksekusi Import'}
                icon={isImporting ? <RefreshCw className="w-4 h-4 animate-spin"/> : <Upload className="w-4 h-4"/>}
                variant="sky"
              />
            </div>
          </div>
        </div>
      )}

      {failedImports.length > 0 && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl flex flex-col rounded-2xl shadow-2xl overflow-hidden ring-4 ring-rose-500/30">
            <div className="px-6 py-4 border-b flex justify-between items-center bg-rose-50"><h3 className="text-lg font-bold text-rose-800 flex items-center gap-2"><AlertTriangle className="w-6 h-6"/> {failedImports.length} Data Ditolak Server</h3></div>
            <div className="p-6 overflow-y-auto max-h-[60vh]">
              <p className="text-gray-700 mb-4 leading-relaxed text-sm">Server menolak <b>{failedImports.length} baris data</b> karena alasan teknis berikut (misalnya format tanggal tidak valid atau batasan kolom):</p>
              <div className="bg-rose-50 border border-rose-200 rounded p-3 text-xs mb-4 max-h-40 overflow-y-auto"><ul className="list-disc pl-4 text-rose-800 space-y-1">{failedImports.slice(0, 15).map((f, i) => (<li key={i}><b>{f.payload.nama_lengkap}</b> (NIS: {f.payload.nis || '-'}, NIK: {f.payload.nik || '-'})<br/><span className="text-[11px] text-rose-600 font-mono">Pesan DB: {f.error}</span></li>))}{failedImports.length > 15 && <li className="font-bold">...dan {failedImports.length - 15} baris lainnya</li>}</ul></div>
              <div className="space-y-2">
                <button onClick={handleCopyFailedReport} className="w-full text-left px-4 py-3 bg-blue-50 border border-blue-300 hover:bg-blue-100 rounded-lg transition-colors group"><span className="block font-bold text-blue-800 group-hover:text-blue-900">1. Salin Rincian Error ke Clipboard</span><span className="text-xs text-blue-600 block mt-1">Gunakan untuk memeriksa dan memperbaiki data pada file Excel/CSV sumber Anda.</span></button>
                <button onClick={() => setFailedImports([])} className="w-full text-left px-4 py-3 bg-gray-50 border border-gray-300 hover:bg-gray-100 rounded-lg transition-colors group"><span className="block font-bold text-gray-700 group-hover:text-gray-900">2. Tutup Notifikasi</span><span className="text-xs text-gray-500 block mt-1">Data lain yang tidak bermasalah telah berhasil tersimpan di sistem.</span></button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL TAMBAH SANTRI BARU                                 */}
      {/* ======================================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in">
          <div className="bg-white w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden border border-emerald-100 ring-4 ring-emerald-500/10 animate-in zoom-in-95">
            {/* Header Modern */}
            <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xs">
                  <UserPlus className="w-6 h-6 text-emerald-300" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black font-display tracking-tight text-white">
                    Tambah Data Santri Baru
                  </h3>
                  <p className="text-xs text-emerald-200/90 font-medium">
                    Masukkan data lengkap santri baru ke dalam Buku Induk.
                  </p>
                </div>
              </div>

              <IconButton 
                type="button" 
                onClick={() => setIsAddModalOpen(false)} 
                icon={<X className="w-5 h-5 text-white"/>}
                label="Tutup"
                title="Tutup Modal"
                variant="ghost"
                className="text-white hover:bg-white/20"
                size="sm"
              />
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto bg-[#F8FAF9] scrollbar-thin">
              <form id="addForm" onSubmit={handleSubmitAdd}>
                <FormFields 
                  dataTarget={formData} 
                  onChange={handleInputChange} 
                  onRegionChange={handleRegionChange} 
                  availableTags={allAvailableTags}
                  onTagsUpdated={(newTag) => {
                    setAllAvailableTags(prev => sortSystemTags(Array.from(new Set([...prev, newTag]))));
                  }}
                />
              </form>
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-white flex items-center justify-between shrink-0">
              <span className="text-xs text-gray-400 font-medium hidden sm:inline">
                Tanda bintang (*) menandakan kolom wajib diisi.
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <IconButton 
                  type="button" 
                  onClick={() => setIsAddModalOpen(false)} 
                  label="Batal"
                  solid={true}
                  icon={<X className="w-4 h-4" />}
                  variant="gray"
                />
                <IconButton 
                  type="submit" 
                  form="addForm" 
                  label="Simpan Santri"
                  solid={true}
                  icon={<Save className="w-4 h-4"/>}
                  variant="emerald"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL DETAIL & EDIT DATA SANTRI                          */}
      {/* ======================================================== */}
      {selectedSantri && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in">
          <div className="bg-white w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl shadow-2xl overflow-hidden border border-emerald-100 ring-4 ring-emerald-500/10 animate-in zoom-in-95">
            {/* Header Modern */}
            <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xs shrink-0">
                  <User className="w-6 h-6 text-emerald-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-black font-display tracking-tight text-white">
                      {isDetailEditMode ? 'Edit Data Santri' : 'Detail Data Santri'}
                    </h3>
                    {selectedSantri.status && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        selectedSantri.status === 'Aktif' 
                          ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30' 
                          : 'bg-rose-400/20 text-rose-200 border border-rose-400/30'
                      }`}>
                        {selectedSantri.status}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-200/90 font-medium truncate max-w-[280px] sm:max-w-md">
                    {formatSantriName(selectedSantri.nama_lengkap)}
                    {selectedSantri.nis ? ` • NIS: ${selectedSantri.nis}` : ''}
                    {selectedSantri.kelas ? ` • ${selectedSantri.kelas}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isDetailEditMode && (
                  <IconButton
                    type="button"
                    onClick={() => setArchiveRaportSantri(selectedSantri)}
                    icon={<History className="w-4 h-4 text-sky-300" />}
                    label="Arsip Riwayat Raport Santri (Lintas Semester)"
                    variant="ghost"
                    className="text-white hover:bg-white/20"
                    size="sm"
                  />
                )}
                {!isDetailEditMode && canEdit && (
                  <IconButton
                    type="button"
                    onClick={handleEnterEditMode}
                    icon={<Edit className="w-4 h-4 text-amber-300" />}
                    label="Edit Data Santri"
                    variant="ghost"
                    className="text-white hover:bg-white/20"
                    size="sm"
                  />
                )}
                <IconButton 
                  type="button" 
                  onClick={handleCloseDetailModal} 
                  icon={<X className="w-5 h-5 text-white"/>}
                  label="Tutup"
                  title="Tutup Modal"
                  variant="ghost"
                  className="text-white hover:bg-white/20"
                  size="sm"
                />
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto bg-[#F8FAF9] scrollbar-thin">
              {isDetailEditMode ? (
                <form id="editForm" onSubmit={handleSubmitEdit}>
                  <FormFields 
                    dataTarget={selectedSantri} 
                    onChange={handleInputChange} 
                    onRegionChange={handleRegionChange} 
                    availableTags={allAvailableTags}
                    onTagsUpdated={(newTag) => {
                      setAllAvailableTags(prev => sortSystemTags(Array.from(new Set([...prev, newTag]))));
                    }}
                  />
                </form>
              ) : (
                <SantriDetailView santri={selectedSantri} />
              )}
            </div>

            {/* Footer */}
            <div className="px-5 sm:px-6 py-3.5 border-t border-gray-100 bg-white flex items-center justify-between shrink-0">
              <span className="text-xs text-gray-400 font-medium hidden sm:inline">
                {isDetailEditMode
                  ? 'Pastikan data telah diperiksa dengan benar sebelum menyimpan perubahan.'
                  : 'Menampilkan kolom yang terisi dalam mode baca-saja.'}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                {isDetailEditMode ? (
                  <>
                    <IconButton 
                      type="button" 
                      onClick={handleCancelEditMode} 
                      label="Batal Edit"
                      icon={<X className="w-4 h-4" />}
                      variant="gray"
                    />
                    <IconButton 
                      type="submit" 
                      form="editForm" 
                      label="Simpan Perubahan"
                      icon={<Save className="w-4 h-4"/>}
                      variant="emerald"
                    />
                  </>
                ) : (
                  <>
                    {canEdit && (
                      <IconButton
                        type="button"
                        onClick={handleEnterEditMode}
                        label="Edit Data Santri"
                        icon={<Edit className="w-4 h-4" />}
                        variant="amber"
                      />
                    )}
                    <IconButton 
                      type="button" 
                      onClick={handleCloseDetailModal} 
                      label="Tutup"
                      icon={<X className="w-4 h-4" />}
                      variant="gray"
                    />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GABUNG DATA SANTRI TERPILIH */}
      <SantriMergeModal
        isOpen={isMergeModalOpen}
        onClose={() => setIsMergeModalOpen(false)}
        selectedSantri={selectedSantriList}
        onMerged={(mergedMessage) => {
          setIsMergeModalOpen(false);
          setSelectedIds([]);
          showMessage('success', mergedMessage, 7000);
          fetchData();
        }}
      />

      {/* MODAL REVIEW NAMA DOBEL & STANDARISASI TITLE CASE */}
      <DuplicateReviewModal
        isOpen={isDuplicateModalOpen}
        onClose={() => setIsDuplicateModalOpen(false)}
        onDataChanged={fetchData}
      />

      {/* MODAL KIRIM WHATSAPP KE SANTRI / WALI */}
      <SantriWhatsAppModal
        isOpen={isWaModalOpen}
        onClose={() => setIsWaModalOpen(false)}
        santri={selectedSantriForWa}
        onSavePhone={handleSaveSantriPhone}
      />

      {/* MODAL ARSIP RIWAYAT MULTI-RAPORT SANTRI */}
      {archiveRaportSantri && (
        <SantriRaportArchiveModal
          isOpen={!!archiveRaportSantri}
          santriId={archiveRaportSantri.id}
          santriName={archiveRaportSantri.nama_lengkap}
          santriNis={archiveRaportSantri.nis}
          santriKelas={archiveRaportSantri.kelas}
          onClose={() => setArchiveRaportSantri(null)}
        />
      )}

      {/* MODAL EKSPOR EXCEL BUKU INDUK SANTRI (SEMUA HALAMAN / HASIL FILTER) */}
      {isExportModalOpen && (
        <div
          {...exportDialogProps}
          aria-labelledby="export-buku-induk-title"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => { if (!isExportingExcel) setIsExportModalOpen(false); }}
        >
          <div
            className="bg-white w-full max-w-lg max-h-[90dvh] flex flex-col rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50/80 via-white to-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-emerald-800 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="export-buku-induk-title" className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                    Ekspor Buku Induk Santri
                  </h3>
                  <p className="text-xs text-slate-600 truncate">
                    Mencakup seluruh halaman data yang sedang ditampilkan
                  </p>
                </div>
              </div>
              <IconButton
                onClick={() => setIsExportModalOpen(false)}
                disabled={isExportingExcel}
                label="Tutup Modal Ekspor"
                icon={<X className="w-4 h-4" />}
                variant="ghost"
                size="sm"
              />
            </div>

            <form onSubmit={handleExecuteExport} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
              {/* Ringkasan Cakupan Data */}
              <div className={`p-3.5 rounded-2xl border ${
                exportRecommendation.isFiltered
                  ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-emerald-50/70 border-emerald-200'
              }`}>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`ui-badge ${
                    exportRecommendation.isFiltered ? 'ui-badge-amber' : 'ui-badge-emerald'
                  }`}>
                    {exportRecommendation.isFiltered ? 'Hasil Filter / Pencarian Aktif' : 'Semua Data Buku Induk'}
                  </span>
                  <span className="text-xs font-extrabold text-slate-800">
                    {exportTargetRows.length} Santri
                  </span>
                </div>
                <p className="text-xs text-slate-700 font-medium leading-relaxed">
                  {exportRecommendation.scopeSummary}
                </p>
              </div>

              {/* Nama File Rekomendasi (dapat disesuaikan) */}
              <div>
                <label htmlFor="export-buku-induk-filename" className="ui-label">
                  Nama File Rekomendasi
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 flex items-center">
                    <input
                      id="export-buku-induk-filename"
                      type="text"
                      required
                      disabled={isExportingExcel}
                      value={exportFilename}
                      onChange={(e) => setExportFilename(e.target.value)}
                      placeholder={exportRecommendation.baseName}
                      className="ui-input !pr-14 font-semibold"
                    />
                    <span className="absolute right-3 text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg pointer-events-none">
                      .{exportFormat}
                    </span>
                  </div>
                  <IconButton
                    type="button"
                    disabled={isExportingExcel || exportFilename === exportRecommendation.baseName}
                    onClick={() => setExportFilename(exportRecommendation.baseName)}
                    label="Kembalikan ke Nama File Rekomendasi"
                    icon={<RotateCcw className="w-4 h-4" />}
                    variant="gray"
                    size="md"
                  />
                </div>
                <p className="text-[11px] text-slate-600 mt-1.5">
                  Nama file otomatis menyesuaikan filter/pencarian aktif dan tanggal hari ini.
                </p>
              </div>

              {/* Pilihan Format File */}
              <div>
                <label htmlFor="export-buku-induk-format" className="ui-label">
                  Format File Excel
                </label>
                <select
                  id="export-buku-induk-format"
                  disabled={isExportingExcel}
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as BukuIndukExportFormat)}
                  className="ui-input cursor-pointer"
                >
                  <option value="xls">Excel 97–2003 (.xls) — Rekomendasi Kompatibilitas Luas</option>
                  <option value="xlsx">Excel Modern (.xlsx) — Header Berwarna &amp; Auto-Filter</option>
                </select>
              </div>

              {/* Opsi Catatan Internal (khusus pengguna yang berhak edit) */}
              {canEdit && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={isExportingExcel}
                    checked={includeInternalNotes}
                    onChange={(e) => setIncludeInternalNotes(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-emerald-700 shrink-0"
                  />
                  <span className="text-xs text-slate-700 leading-relaxed">
                    <strong className="block text-slate-900">Sertakan kolom Catatan Internal Pengurus</strong>
                    Matikan opsi ini jika file Excel akan dibagikan ke pihak luar atau wali santri.
                  </span>
                </label>
              )}

              {/* Footer Aksi */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-600 truncate" title={normalizeExportFilename(exportFilename, exportRecommendation.baseName, exportFormat)}>
                  File: <strong className="text-slate-900">{normalizeExportFilename(exportFilename, exportRecommendation.baseName, exportFormat)}</strong>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <IconButton
                    type="button"
                    disabled={isExportingExcel}
                    onClick={() => setIsExportModalOpen(false)}
                    label="Batal Ekspor"
                    icon={<X className="w-4 h-4" />}
                    variant="gray"
                    size="md"
                  />
                  <IconButton
                    type="submit"
                    disabled={isExportingExcel || exportTargetRows.length === 0}
                    label={isExportingExcel ? 'Mengekspor Excel...' : `Unduh ${exportFormat.toUpperCase()} (${exportTargetRows.length} Santri)`}
                    icon={isExportingExcel ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    variant="emerald"
                    size="md"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MANAJEMEN LABEL & KELAS */}
      <LabelManagementModal
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
        onLabelsUpdated={() => {
          fetchData();
          loadAllSystemTags();
        }}
      />
    </div>
  );
}