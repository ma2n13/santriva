import { useState, useEffect, useMemo } from 'react';
import {
  Calendar, Save, CheckCircle2, Languages, Sparkles, RefreshCw, Clock, Search, Award, X
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import type { SemesterType } from '../../types/raport';
import {
  getSemesterPeriodConfig,
  saveSemesterPeriodConfig,
  syncSemesterConfigFromRemote,
  formatMasehiDateForRaport,
  formatHijriDateForRaport,
  toEasternArabicDigits,
  DEFAULT_SUBJECT_ARABIC_DICT,
  getMapelArabicOverrides,
  saveMapelArabicOverride,
  getArabicSubjectName,
  translateSubjectsWithAI,
  type SemesterPeriodConfig
} from '../../services/academicSettingsService';
import { getLocalJadwalSlots } from '../../services/jadwalPelajaranService';

interface Props {
  initialTahunAjaran?: string;
  initialSemester?: SemesterType;
  onSaved?: (config: SemesterPeriodConfig) => void;
}

export function AcademicSettingsPanel({
  initialTahunAjaran = '2026/2027',
  initialSemester = 'Ganjil',
  onSaved
}: Props) {
  const [tahunAjaran, setTahunAjaran] = useState(initialTahunAjaran);
  const [semester, setSemester] = useState<SemesterType>(initialSemester);
  const [config, setConfig] = useState<SemesterPeriodConfig>(() =>
    getSemesterPeriodConfig(initialTahunAjaran, initialSemester)
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Terjemahan Bahasa Arab Mata Pelajaran
  const [mapelSearch, setMapelSearch] = useState('');
  const [overrides, setOverrides] = useState<Record<string, string>>(() => getMapelArabicOverrides());
  const [translatingAi, setTranslatingAi] = useState(false);

  useEffect(() => {
    let active = true;
    syncSemesterConfigFromRemote(tahunAjaran, semester).then(cfg => {
      if (active) setConfig(cfg);
    });
    return () => { active = false; };
  }, [tahunAjaran, semester]);

  // Daftar seluruh nama mapel dari jadwal + kamus bawaan
  const allSubjectNames = useMemo(() => {
    const set = new Set<string>();
    try {
      const slots = getLocalJadwalSlots();
      slots.forEach(s => {
        if (s.nama_mapel && s.nama_mapel.trim()) set.add(s.nama_mapel.trim());
      });
    } catch {
      // ignore
    }
    if (set.size === 0) {
      Object.keys(DEFAULT_SUBJECT_ARABIC_DICT).forEach(k => {
        set.add(k.replace(/\b\w/g, c => c.toUpperCase()));
      });
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, []);

  const filteredSubjects = useMemo(() => {
    if (!mapelSearch.trim()) return allSubjectNames;
    const q = mapelSearch.toLowerCase();
    return allSubjectNames.filter(
      name => name.toLowerCase().includes(q) || getArabicSubjectName(name).includes(mapelSearch)
    );
  }, [allSubjectNames, mapelSearch, overrides]);

  const handleDateIsoChange = (newIso: string) => {
    setConfig(prev => ({
      ...prev,
      tanggal_raport_iso: newIso,
      tanggal_raport_masehi: formatMasehiDateForRaport(newIso, prev.kota_id || 'Jepara'),
      tanggal_raport_hijri: formatHijriDateForRaport(newIso, prev.kota_ar || 'جفارا')
    }));
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      await saveSemesterPeriodConfig({
        ...config,
        tahun_ajaran: tahunAjaran,
        semester
      });
      setSavedNotice(`Pengaturan periode & penanggalan raport ${tahunAjaran} (${semester}) berhasil disimpan!`);
      onSaved?.({ ...config, tahun_ajaran: tahunAjaran, semester });
      setTimeout(() => setSavedNotice(null), 4000);
    } finally {
      setSaving(false);
    }
  };

  const handleAiTranslateAll = async () => {
    setTranslatingAi(true);
    try {
      await translateSubjectsWithAI(allSubjectNames);
      setOverrides(getMapelArabicOverrides());
      setSavedNotice('Terjemahan Bahasa Arab mata pelajaran berhasil diperbarui.');
      setTimeout(() => setSavedNotice(null), 3500);
    } finally {
      setTranslatingAi(false);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* ============================================================ */}
      {/* BAGIAN 1: PERIODE SEMESTER & PENANGGALAN RAPORT (TASKS 10&11)*/}
      {/* ============================================================ */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-emerald-950 font-display">
                Pengaturan Periode Semester &amp; Penanggalan Raport (Admin)
              </h3>
              <p className="text-xs text-slate-500">
                Menentukan rentang tanggal perhitungan Absensi KBM &amp; Takziran serta tanggal resmi cetak pada seluruh Raport.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={tahunAjaran}
              onChange={(e) => setTahunAjaran(e.target.value)}
              aria-label="Pilih Tahun Ajaran"
              className="ui-input !w-auto !py-1.5 !px-3 !text-xs font-bold tabular-nums"
            >
              <option value="2026/2027">TA 2026/2027</option>
              <option value="2025/2026">TA 2025/2026</option>
              <option value="2027/2028">TA 2027/2028</option>
            </select>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              aria-label="Pilih Semester"
              className="ui-input !w-auto !py-1.5 !px-3 !text-xs font-bold"
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          </div>
        </div>

        {/* PERIODE SEMESTER (TASK 11) */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-sky-50/50 border border-sky-200 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-sky-950 uppercase tracking-wide">
            <Clock className="w-4 h-4 text-sky-700 shrink-0" />
            1. Rentang Periode Semester {semester} ({tahunAjaran})
          </div>
          <p className="text-[11px] text-sky-800">
            Penghitungan rekap Absensi KBM dan Catatan Takziran Pondok pada Raport &amp; Dashboard Wali Kelas otomatis mengikuti rentang tanggal di bawah ini.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label">
                Tanggal Mulai Semester
              </label>
              <IndoDateInput
                value={config.periode_mulai}
                onChange={(e) => setConfig(prev => ({ ...prev, periode_mulai: e.target.value }))}
                className="ui-input !text-xs sm:!text-sm font-bold"
              />
            </div>
            <div>
              <label className="ui-label">
                Tanggal Selesai Semester
              </label>
              <IndoDateInput
                value={config.periode_selesai}
                onChange={(e) => setConfig(prev => ({ ...prev, periode_selesai: e.target.value }))}
                className="ui-input !text-xs sm:!text-sm font-bold"
              />
            </div>
          </div>
        </div>

        {/* PENANGGALAN RAPORT (TASKS 10 & 15) */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
          <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950 uppercase tracking-wide">
            <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
            2. Penanggalan Resmi Raport Semester {semester}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="ui-label">
                Pilih Tanggal Pembagian Raport
              </label>
              <IndoDateInput
                value={config.tanggal_raport_iso}
                onChange={(e) => handleDateIsoChange(e.target.value)}
                className="ui-input !text-xs sm:!text-sm font-bold"
              />
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Otomatis menghitung tanggal Masehi &amp; Hijriyah
              </span>
            </div>

            <div>
              <label className="ui-label">
                Teks Tanggal Indonesia (Bisa diedit)
              </label>
              <input
                type="text"
                value={config.tanggal_raport_masehi}
                onChange={(e) => setConfig(prev => ({ ...prev, tanggal_raport_masehi: e.target.value }))}
                placeholder="Jepara, 12 Desember 2026 M"
                className="ui-input !text-xs sm:!text-sm font-bold"
              />
            </div>

            <div>
              <label className="ui-label">
                Teks Tanggal Arab / Hijriyah (Bisa diedit)
              </label>
              <input
                type="text"
                dir="rtl"
                value={config.tanggal_raport_hijri}
                onChange={(e) => setConfig(prev => ({ ...prev, tanggal_raport_hijri: toEasternArabicDigits(e.target.value) }))}
                placeholder="جفارا، ١٠ رجب ١٤٤٨ هـ"
                className="ui-input text-right font-serif !text-sm font-bold"
              />
            </div>
          </div>

          <div className="pt-2.5 border-t border-emerald-200/70">
            <div className="text-xs text-emerald-950 space-y-0.5 bg-white/80 border border-emerald-200/70 rounded-xl px-3 py-2 inline-block">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block">Pratinjau di Raport:</span>
              <div className="font-serif font-bold text-sm" dir="rtl">{toEasternArabicDigits(config.tanggal_raport_hijri)}</div>
              <div className="font-semibold text-xs">{config.tanggal_raport_masehi}</div>
            </div>
          </div>
        </div>

        {/* PENENTUAN NILAI KKM (ADMIN & WAKA KURIKULUM) */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950 uppercase tracking-wide">
              <Award className="w-4 h-4 text-amber-700 shrink-0" />
              3. Kriteria Ketuntasan Minimal (KKM) — Semester {semester} ({tahunAjaran})
            </div>
            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
              Akses: Admin &amp; Waka Kurikulum
            </span>
          </div>
          <p className="text-[11px] text-amber-900">
            Satu nilai KKM berlaku untuk <strong>seluruh mata pelajaran</strong>. Nilai ini otomatis tampil sebagai pengumuman pada modul Input Nilai Guru Mapel, memicu konfirmasi saat ada nilai di bawah KKM, serta menandai nilai merah di Raport PDF.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-44">
              <label className="ui-label">
                Nilai KKM (Semua Pelajaran)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={config.kkm_default ?? 40}
                onChange={(e) => {
                  const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                  setConfig(prev => ({ ...prev, kkm_default: val, kkm_per_mapel: {} }));
                }}
                className="ui-input text-center font-black !text-sm text-amber-950 tabular-nums"
              />
            </div>
            <p className="text-[11px] text-slate-600 flex-1 min-w-[200px] tabular-nums">
              Nilai KKM aktif: <strong>{config.kkm_default ?? 40}</strong> untuk semua pelajaran (standar 40 kecuali diubah). Klik tombol Simpan di bawah untuk menerapkan ke seluruh sistem.
            </p>
          </div>
        </div>

        {/* FOOTER SIMPAN PENGATURAN PERIODE, PENANGGALAN & KKM */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex-1 min-w-[200px]">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3 py-1.5 rounded-xl">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {savedNotice}
              </span>
            ) : (
              <span className="text-[11px] text-slate-500">
                Menyimpan rentang periode, tanggal raport (Masehi/Hijriyah), dan KKM sekaligus.
              </span>
            )}
          </div>
          <IconButton
            icon={saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            label={saving ? 'Menyimpan...' : 'Simpan Periode, KKM & Penanggalan Raport'}
            variant="emerald"
            size="md"
            disabled={saving}
            onClick={handleSaveConfig}
          />
        </div>
      </div>

      {/* ============================================================ */}
      {/* BAGIAN 2: KAMUS TERJEMAHAN BAHASA ARAB MAPEL (TASK 9)        */}
      {/* ============================================================ */}
      <div className="ui-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Languages className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-emerald-950 font-display tabular-nums">
                Terjemahan Bahasa Arab Mapel ({allSubjectNames.length} Mapel)
              </h3>
              <p className="text-xs text-slate-500">
                Periksa &amp; sesuaikan terjemahan Bahasa Arab setiap mata pelajaran yang tampil di Raport.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1 sm:flex-initial sm:w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={mapelSearch}
                onChange={(e) => setMapelSearch(e.target.value)}
                placeholder="Cari mapel..."
                className="ui-input !pl-8 !pr-7 !py-1.5 !text-xs"
              />
              {mapelSearch && (
                <button
                  type="button"
                  onClick={() => setMapelSearch('')}
                  aria-label="Hapus pencarian mapel"
                  title="Hapus pencarian mapel"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <IconButton
              icon={translatingAi ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              label={translatingAi ? 'Menerjemahkan dengan AI...' : 'Terjemahkan Ulang Semua Mapel dengan AI'}
              variant="gradient-amber"
              size="sm"
              disabled={translatingAi}
              onClick={handleAiTranslateAll}
            />
          </div>
        </div>

        {/* Mobile Cards (< sm) */}
        <div className="sm:hidden max-h-96 overflow-y-auto space-y-2 pr-0.5">
          {filteredSubjects.map((name, idx) => {
            const arValue = getArabicSubjectName(name);
            return (
              <div key={name} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                <span className="text-xs font-bold text-slate-800 block">
                  <span className="text-slate-400 mr-1 tabular-nums">{idx + 1}.</span>
                  {name}
                </span>
                <input
                  type="text"
                  dir="rtl"
                  value={arValue}
                  aria-label={`Terjemahan Arab ${name}`}
                  onChange={(e) => {
                    saveMapelArabicOverride(name, e.target.value);
                    setOverrides(getMapelArabicOverrides());
                  }}
                  className="ui-input text-right font-serif !text-sm font-bold text-emerald-950 !py-1.5"
                />
              </div>
            );
          })}
        </div>

        {/* Desktop Table (>= sm) */}
        <div className="hidden sm:block max-h-80 overflow-auto ui-table-wrap">
          <table className="ui-table min-w-[520px]">
            <thead>
              <tr>
                <th className="w-10 text-center">No</th>
                <th>Nama Pelajaran (Indonesia)</th>
                <th className="text-right font-serif" dir="rtl">الترجمة العربية (Klik untuk Edit)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredSubjects.map((name, idx) => {
                const arValue = getArabicSubjectName(name);
                return (
                  <tr key={name} className="hover:bg-emerald-50/20">
                    <td className="text-center font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="font-bold text-slate-800">{name}</td>
                    <td>
                      <input
                        type="text"
                        dir="rtl"
                        value={arValue}
                        onChange={(e) => {
                          saveMapelArabicOverride(name, e.target.value);
                          setOverrides(getMapelArabicOverrides());
                        }}
                        className="w-full text-right font-serif text-sm font-bold text-emerald-950 px-2.5 py-1 rounded-lg border border-transparent hover:border-emerald-200 focus:border-emerald-500 focus:bg-white bg-emerald-50/20 outline-none transition"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
