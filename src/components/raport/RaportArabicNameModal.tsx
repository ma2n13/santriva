import { useState, useEffect } from 'react';
import { X, Sparkles, Check, CheckCircle2, RefreshCw, AlertTriangle, Languages } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import type { RaportSemesterRecord } from '../../types/raport';
import { formatSantriName } from '../../utils/nameFormat';
import {
  generateArabicNamesWithAI,
  saveSantriArabicName,
  getSantriArabicName
} from '../../services/academicSettingsService';
import { updateRaportRecord } from '../../services/raportService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  kelas: string;
  records: RaportSemesterRecord[];
  onUpdated: (updatedRecords: RaportSemesterRecord[]) => void;
}

export function RaportArabicNameModal({ isOpen, onClose, kelas, records, onUpdated }: Props) {
  const [nameMap, setNameMap] = useState<Record<string, { nama_arab: string; verified: boolean; source: string }>>({});
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const init: Record<string, { nama_arab: string; verified: boolean; source: string }> = {};
    records.forEach(r => {
      const stored = getSantriArabicName(r.santri_id, r.nama_lengkap);
      init[r.santri_id] = {
        nama_arab: r.nama_arab || stored.nama_arab || '',
        verified: Boolean(r.nama_arab_verified || stored.verified),
        source: stored.source || 'transliteration'
      };
    });
    setNameMap(init);
  }, [isOpen, records]);

  if (!isOpen) return null;

  const handleGenerateAiAll = async () => {
    setGenerating(true);
    try {
      const generated = await generateArabicNamesWithAI(
        records.map(r => ({
          id: r.santri_id,
          nama_lengkap: formatSantriName(r.nama_lengkap),
          jenis_kelamin: kelas.toLowerCase().includes('putri') ? 'Perempuan' : 'Laki-laki'
        }))
      );
      setNameMap(prev => {
        const next = { ...prev };
        for (const [id, entry] of Object.entries(generated)) {
          if (!next[id]?.verified) {
            next[id] = {
              nama_arab: entry.nama_arab,
              verified: false,
              source: entry.source
            };
          }
        }
        return next;
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleVerifyAll = () => {
    setNameMap(prev => {
      const next: typeof prev = {};
      for (const [id, v] of Object.entries(prev)) {
        next[id] = { ...v, verified: true };
      }
      return next;
    });
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const updatedRecords: RaportSemesterRecord[] = [];
      for (const rec of records) {
        const entry = nameMap[rec.santri_id];
        if (entry) {
          saveSantriArabicName(rec.santri_id, entry.nama_arab, entry.verified, 'manual');
          const nextRec: RaportSemesterRecord = {
            ...rec,
            nama_arab: entry.nama_arab.trim(),
            nama_arab_verified: entry.verified
          };
          await updateRaportRecord(nextRec);
          updatedRecords.push(nextRec);
        } else {
          updatedRecords.push(rec);
        }
      }
      onUpdated(updatedRecords);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const verifiedCount = Object.values(nameMap).filter(v => v.verified).length;

  return (
    <div className="ui-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="ui-modal w-full max-w-4xl flex flex-col" onClick={e => e.stopPropagation()}>
        
        {/* HEADER */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shadow-md shrink-0">
              <Languages className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-lg font-black font-display truncate">
                Verifikasi Nama Arab Santri ({kelas})
              </h3>
              <p className="text-xs text-emerald-200 tabular-nums truncate">
                Terverifikasi: <strong>{verifiedCount} / {records.length} Santri</strong> • Tercetak di Raport Semester
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              icon={generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              label={generating ? 'Membuat Saran AI...' : 'Buat Rekomendasi Nama Arab dengan AI'}
              variant="gradient-amber"
              size="sm"
              disabled={generating}
              onClick={handleGenerateAiAll}
            />
            <IconButton
              icon={<X className="w-5 h-5" />}
              label="Tutup Jendela"
              variant="ghost"
              size="sm"
              className="text-white/80 hover:text-white hover:bg-white/10"
              onClick={onClose}
            />
          </div>
        </div>

        {/* INSTRUKSI WAJIB UNTUK WALI KELAS (TASK 13) */}
        <div className="px-4 sm:px-5 py-2.5 bg-amber-50 border-b border-amber-200 flex items-start gap-2.5 text-xs text-amber-950 shrink-0">
          <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="block text-amber-950">Instruksi Penting untuk Wali Kelas:</strong>
            Harap periksa huruf, mad, dan ejaan Arab setiap santri sebelum dicentang terverifikasi, karena nama tersebut akan langsung dicantumkan pada dokumen resmi Raport Semester.
          </div>
        </div>

        {/* DAFTAR NAMA SANTRI (MOBILE CARDS + DESKTOP TABLE) */}
        <div className="ui-modal-body">
          {/* Mobile Cards (< sm) */}
          <div className="sm:hidden space-y-2.5">
            {records.map((rec, idx) => {
              const row = nameMap[rec.santri_id] || { nama_arab: '', verified: false, source: 'transliteration' };
              return (
                <div key={rec.id} className="ui-card p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <strong className="text-xs font-extrabold text-emerald-950 block truncate">
                        <span className="text-slate-400 mr-1 tabular-nums">{idx + 1}.</span>
                        {formatSantriName(rec.nama_lengkap)}
                      </strong>
                      <span className="text-[10.5px] text-slate-400 font-mono tabular-nums">NIS: {rec.nis || '-'}</span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200">
                      <input
                        type="checkbox"
                        checked={row.verified}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setNameMap(prev => ({
                            ...prev,
                            [rec.santri_id]: { ...row, verified: checked }
                          }));
                        }}
                        className="w-4 h-4 accent-emerald-700 cursor-pointer"
                      />
                      <span className={`text-[11px] font-bold ${row.verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {row.verified ? 'Valid' : 'Cek'}
                      </span>
                    </label>
                  </div>
                  <input
                    type="text"
                    dir="rtl"
                    value={row.nama_arab}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNameMap(prev => ({
                        ...prev,
                        [rec.santri_id]: { ...row, nama_arab: val, source: 'manual' }
                      }));
                    }}
                    className="ui-input text-right font-serif !text-base font-bold text-emerald-950"
                    placeholder="اكتب الاسم بالعربية..."
                  />
                </div>
              );
            })}
          </div>

          {/* Desktop Table (>= sm) */}
          <div className="hidden sm:block ui-table-wrap">
            <table className="ui-table min-w-[560px]">
              <thead>
                <tr>
                  <th className="text-center w-10">No</th>
                  <th>Nama Lengkap (Latin)</th>
                  <th className="text-right font-serif" dir="rtl">الاسم بالعربية (Edit jika perlu)</th>
                  <th className="text-center w-28">Sudah Dicek</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {records.map((rec, idx) => {
                  const row = nameMap[rec.santri_id] || { nama_arab: '', verified: false, source: 'transliteration' };
                  return (
                    <tr key={rec.id} className="hover:bg-emerald-50/20">
                      <td className="text-center font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                      <td>
                        <strong className="text-emerald-950 block">{formatSantriName(rec.nama_lengkap)}</strong>
                        <span className="text-[10px] text-slate-400 font-mono tabular-nums">NIS: {rec.nis || '-'}</span>
                      </td>
                      <td>
                        <input
                          type="text"
                          dir="rtl"
                          value={row.nama_arab}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNameMap(prev => ({
                              ...prev,
                              [rec.santri_id]: { ...row, nama_arab: val, source: 'manual' }
                            }));
                          }}
                          className="ui-input text-right font-serif !text-base font-bold text-emerald-950 !py-1.5"
                          placeholder="اكتب الاسم بالعربية..."
                        />
                      </td>
                      <td className="text-center">
                        <label className="inline-flex items-center justify-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.verified}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setNameMap(prev => ({
                                ...prev,
                                [rec.santri_id]: { ...row, verified: checked }
                              }));
                            }}
                            className="w-4 h-4 accent-emerald-700 cursor-pointer"
                          />
                          <span className={`text-[11px] font-bold ${row.verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {row.verified ? 'Valid' : 'Cek'}
                          </span>
                        </label>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* FOOTER */}
        <div className="ui-modal-footer !justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <IconButton
              icon={<CheckCircle2 className="w-4 h-4" />}
              label="Tandai Semua Nama Sudah Diperiksa"
              variant="sky"
              size="sm"
              onClick={handleVerifyAll}
            />
            <span className="text-[11px] text-slate-500 tabular-nums truncate">
              {verifiedCount}/{records.length} diverifikasi
            </span>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Batal"
              variant="gray"
              size="md"
              onClick={onClose}
            />
            <IconButton
              icon={saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              label={saving ? 'Menyimpan Nama Arab...' : 'Simpan Semua Nama Arab Santri'}
              variant="emerald"
              size="md"
              disabled={saving}
              onClick={handleSaveAll}
            />
          </div>
        </div>

      </div>
    </div>
  );
}
