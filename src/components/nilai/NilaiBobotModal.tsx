import { useState, useEffect } from 'react';
import { X, Sliders, Check, RotateCcw, Sparkles, CheckSquare, Square } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { DEFAULT_BOBOT_NILAI } from '../../services/nilaiService';
import type { BobotNilaiConfig } from '../../types/nilai';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentBobot: BobotNilaiConfig;
  onSave: (newBobot: BobotNilaiConfig) => void;
  namaMapel?: string;
}

export function NilaiBobotModal({ isOpen, onClose, currentBobot, onSave, namaMapel }: Props) {
  const [aktifUh, setAktifUh] = useState(currentBobot.aktif_uh !== false);
  const [uh, setUh] = useState(currentBobot.persen_uh ?? 30);

  const [aktifUas, setAktifUas] = useState(currentBobot.aktif_uas !== false);
  const [uas, setUas] = useState(currentBobot.persen_uas ?? 50);

  const [aktifKehadiran, setAktifKehadiran] = useState(currentBobot.aktif_kehadiran !== false);
  const [kehadiran, setKehadiran] = useState(currentBobot.persen_kehadiran ?? 20);

  const [aktifTugas, setAktifTugas] = useState(!!currentBobot.aktif_tugas);
  const [tugas, setTugas] = useState(currentBobot.persen_tugas ?? 0);

  useEffect(() => {
    if (isOpen) {
      setAktifUh(currentBobot.aktif_uh !== false);
      setUh(currentBobot.persen_uh ?? 30);
      setAktifUas(currentBobot.aktif_uas !== false);
      setUas(currentBobot.persen_uas ?? 50);
      setAktifKehadiran(currentBobot.aktif_kehadiran !== false);
      setKehadiran(currentBobot.persen_kehadiran ?? 20);
      setAktifTugas(!!currentBobot.aktif_tugas);
      setTugas(currentBobot.persen_tugas ?? 0);
    }
  }, [isOpen, currentBobot]);

  if (!isOpen) return null;

  const total = (aktifUh ? uh : 0) + (aktifUas ? uas : 0) + (aktifKehadiran ? kehadiran : 0) + (aktifTugas ? tugas : 0);
  const isValid = total === 100;

  const handleReset = () => {
    setAktifUh(true);
    setUh(DEFAULT_BOBOT_NILAI.persen_uh);
    setAktifUas(true);
    setUas(DEFAULT_BOBOT_NILAI.persen_uas);
    setAktifKehadiran(true);
    setKehadiran(DEFAULT_BOBOT_NILAI.persen_kehadiran);
    setAktifTugas(false);
    setTugas(0);
  };

  const handleApplyPreset = (pUh: number, pUas: number, pKehadiran: number, pTugas = 0) => {
    setAktifUh(pUh > 0);
    setUh(pUh);
    setAktifUas(pUas > 0);
    setUas(pUas);
    setAktifKehadiran(pKehadiran > 0);
    setKehadiran(pKehadiran);
    setAktifTugas(pTugas > 0);
    setTugas(pTugas);
  };

  const handleAutoBalance = () => {
    const activeItems: Array<{ key: string; val: number }> = [];
    if (aktifUh) activeItems.push({ key: 'uh', val: uh });
    if (aktifUas) activeItems.push({ key: 'uas', val: uas });
    if (aktifKehadiran) activeItems.push({ key: 'kehadiran', val: kehadiran });
    if (aktifTugas) activeItems.push({ key: 'tugas', val: tugas });

    if (activeItems.length === 0) return;

    const currentSum = activeItems.reduce((acc, c) => acc + c.val, 0);
    if (currentSum === 0) {
      // Bagi rata
      const perItem = Math.floor(100 / activeItems.length);
      const remainder = 100 - (perItem * activeItems.length);
      activeItems.forEach((item, idx) => {
        const newVal = perItem + (idx === 0 ? remainder : 0);
        if (item.key === 'uh') setUh(newVal);
        if (item.key === 'uas') setUas(newVal);
        if (item.key === 'kehadiran') setKehadiran(newVal);
        if (item.key === 'tugas') setTugas(newVal);
      });
      return;
    }

    // Skala proporsional ke 100
    let allocated = 0;
    activeItems.forEach((item, idx) => {
      if (idx === activeItems.length - 1) {
        const remaining = 100 - allocated;
        if (item.key === 'uh') setUh(remaining);
        if (item.key === 'uas') setUas(remaining);
        if (item.key === 'kehadiran') setKehadiran(remaining);
        if (item.key === 'tugas') setTugas(remaining);
      } else {
        const rounded = Math.round((item.val / currentSum) * 100);
        allocated += rounded;
        if (item.key === 'uh') setUh(rounded);
        if (item.key === 'uas') setUas(rounded);
        if (item.key === 'kehadiran') setKehadiran(rounded);
        if (item.key === 'tugas') setTugas(rounded);
      }
    });
  };

  const handleSave = () => {
    if (!isValid) return;
    onSave({
      persen_uh: aktifUh ? uh : 0,
      persen_uas: aktifUas ? uas : 0,
      persen_kehadiran: aktifKehadiran ? kehadiran : 0,
      persen_tugas: aktifTugas ? tugas : 0,
      aktif_uh: aktifUh,
      aktif_uas: aktifUas,
      aktif_kehadiran: aktifKehadiran,
      aktif_tugas: aktifTugas
    });
    onClose();
  };

  return (
    <div className="ui-overlay">
      <div className="ui-modal w-full max-w-lg flex flex-col">
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Sliders className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-black">Konfigurasi Komponen &amp; Bobot Nilai</h3>
              <p className="text-xs text-emerald-200">
                {namaMapel ? `Pelajaran: ${namaMapel}` : 'Kalkulasi Otomatis Nilai Akhir Raport'}
              </p>
            </div>
          </div>
          <IconButton 
            onClick={onClose} 
            icon={<X className="w-4 h-4" />} 
            label="Tutup" 
            variant="ghost" 
            className="text-white hover:bg-white/10" 
          />
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-4 text-xs overflow-y-auto scrollbar-thin">
          <p className="text-slate-600 leading-relaxed">
            Guru berhak menentukan komponen penilaian apa saja yang digunakan serta komposisi persentasenya. Total bobot penilaian harus berjumlah tepat <span className="font-black text-emerald-800">100%</span>.
          </p>

          {/* Preset Cepat */}
          <div className="space-y-1.5 bg-slate-50/80 p-3 rounded-2xl border border-slate-200/80">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">
              Pilihan Preset Komposisi Cepat:
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleApplyPreset(30, 50, 20)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200 transition-colors shadow-2xs"
              >
                UH 30% + UAS 50% + Kehadiran 20%
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(40, 40, 20)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-emerald-50 text-emerald-900 border border-emerald-200 transition-colors shadow-2xs"
              >
                UH 40% + UAS 40% + Kehadiran 20%
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(50, 50, 0)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-emerald-50 text-slate-800 border border-slate-200 transition-colors shadow-2xs"
              >
                UH 50% + UAS 50% (Tanpa Kehadiran)
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(0, 60, 40)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white hover:bg-emerald-50 text-slate-800 border border-slate-200 transition-colors shadow-2xs"
              >
                UAS 60% + Kehadiran 40%
              </button>
            </div>
          </div>

          {/* Daftar Komponen Penilaian */}
          <div className="space-y-3 pt-1">
            
            {/* 1. Ulangan Harian (UH / Formatif) */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              aktifUh ? 'bg-emerald-50/40 border-emerald-300' : 'bg-slate-50 border-slate-200 opacity-60'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={() => setAktifUh(!aktifUh)}
                  className="flex items-center gap-2 font-bold text-slate-900 text-xs text-left"
                >
                  {aktifUh ? (
                    <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span>Ulangan Harian (Formatif UH 1 - 3)</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!aktifUh}
                    value={aktifUh ? uh : 0}
                    onChange={e => setUh(Math.min(100, Math.max(0, Number(e.target.value))))}
                    className="w-14 p-1 text-center font-black text-sm text-emerald-900 bg-white border border-emerald-300 rounded-lg outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                  <span className="font-bold text-xs text-slate-500">%</span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                disabled={!aktifUh}
                value={aktifUh ? uh : 0}
                onChange={e => setUh(Number(e.target.value))}
                className="w-full accent-emerald-700 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>

            {/* 2. Ujian Akhir Semester (PAS / UAS) */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              aktifUas ? 'bg-sky-50/40 border-sky-300' : 'bg-slate-50 border-slate-200 opacity-60'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={() => setAktifUas(!aktifUas)}
                  className="flex items-center gap-2 font-bold text-slate-900 text-xs text-left"
                >
                  {aktifUas ? (
                    <CheckSquare className="w-4 h-4 text-sky-700 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span>Ujian Akhir Semester (PAS / UAS Sumatif)</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!aktifUas}
                    value={aktifUas ? uas : 0}
                    onChange={e => setUas(Math.min(100, Math.max(0, Number(e.target.value))))}
                    className="w-14 p-1 text-center font-black text-sm text-sky-900 bg-white border border-sky-300 rounded-lg outline-none focus:ring-2 focus:ring-sky-700"
                  />
                  <span className="font-bold text-xs text-slate-500">%</span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                disabled={!aktifUas}
                value={aktifUas ? uas : 0}
                onChange={e => setUas(Number(e.target.value))}
                className="w-full accent-sky-700 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>

            {/* 3. Kehadiran Santri (Presensi KBM Semester) */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              aktifKehadiran ? 'bg-amber-50/50 border-amber-300' : 'bg-slate-50 border-slate-200 opacity-60'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={() => setAktifKehadiran(!aktifKehadiran)}
                  className="flex items-center gap-2 font-bold text-slate-900 text-xs text-left"
                >
                  {aktifKehadiran ? (
                    <CheckSquare className="w-4 h-4 text-amber-700 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span>Kehadiran Santri Selama Semester (%)</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!aktifKehadiran}
                    value={aktifKehadiran ? kehadiran : 0}
                    onChange={e => setKehadiran(Math.min(100, Math.max(0, Number(e.target.value))))}
                    className="w-14 p-1 text-center font-black text-sm text-amber-900 bg-white border border-amber-300 rounded-lg outline-none focus:ring-2 focus:ring-amber-700"
                  />
                  <span className="font-bold text-xs text-slate-500">%</span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                disabled={!aktifKehadiran}
                value={aktifKehadiran ? kehadiran : 0}
                onChange={e => setKehadiran(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>

            {/* 4. Tugas / Praktik / Hafalan Tambahan */}
            <div className={`p-3.5 rounded-2xl border transition-all ${
              aktifTugas ? 'bg-purple-50/50 border-purple-300' : 'bg-slate-50 border-slate-200 opacity-60'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <button
                  type="button"
                  onClick={() => setAktifTugas(!aktifTugas)}
                  className="flex items-center gap-2 font-bold text-slate-900 text-xs text-left"
                >
                  {aktifTugas ? (
                    <CheckSquare className="w-4 h-4 text-purple-700 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span>Tugas / Praktik / Hafalan Tambahan</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!aktifTugas}
                    value={aktifTugas ? tugas : 0}
                    onChange={e => setTugas(Math.min(100, Math.max(0, Number(e.target.value))))}
                    className="w-14 p-1 text-center font-black text-sm text-purple-900 bg-white border border-purple-300 rounded-lg outline-none focus:ring-2 focus:ring-purple-700"
                  />
                  <span className="font-bold text-xs text-slate-500">%</span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                disabled={!aktifTugas}
                value={aktifTugas ? tugas : 0}
                onChange={e => setTugas(Number(e.target.value))}
                className="w-full accent-purple-600 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>

          </div>

          {/* Indikator Total & Auto-Balance */}
          <div className={`p-3.5 rounded-2xl border flex items-center justify-between font-bold ${
            isValid ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}>
            <div>
              <span className="block text-[11px] uppercase tracking-wider text-slate-500">Total Komposisi</span>
              <span className="text-base font-black">
                {total}% {isValid ? '✓ Pas 100%' : '(Belum 100%)'}
              </span>
            </div>
            {!isValid && (
              <IconButton
                type="button"
                onClick={handleAutoBalance}
                icon={<Sparkles className="w-4 h-4" />}
                label="Ratakan ke 100% Otomatis"
                variant="amber"
                size="sm"
              />
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <IconButton 
            onClick={handleReset} 
            icon={<RotateCcw className="w-3.5 h-3.5" />} 
            label="Reset Default (30-50-20)" 
            variant="gray" 
            size="sm"
          />

          <IconButton 
            disabled={!isValid} 
            onClick={handleSave} 
            icon={<Check className="w-4 h-4" />} 
            label="Terapkan Bobot Penilaian" 
            variant="emerald" 
          />
        </div>
      </div>
    </div>
  );
}
