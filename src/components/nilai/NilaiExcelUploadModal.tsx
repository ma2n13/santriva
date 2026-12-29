import React, { useState, useRef } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  AlertCircle
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { parseNilaiExcelFile } from '../../services/nilaiService';
import { getPredikatRaport, scoreToArabicWords } from '../../data/initialRaportData';
import type { NilaiSiswaItem, NilaiUploadResult, BobotNilaiConfig } from '../../types/nilai';
import { formatSantriName } from '../../utils/nameFormat';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  existingGrades: NilaiSiswaItem[];
  bobot: BobotNilaiConfig;
  namaMapel: string;
  kelas: string;
  onApplyGrades: (updatedGrades: NilaiSiswaItem[]) => void;
}

export function NilaiExcelUploadModal({
  isOpen,
  onClose,
  existingGrades,
  bobot,
  namaMapel,
  kelas,
  onApplyGrades
}: Props) {
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<NilaiUploadResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setParseError(null);
    setParsing(true);

    try {
      const parsed = await parseNilaiExcelFile({
        file: selected,
        existingGrades,
        bobot
      });
      setResult(parsed);
    } catch (err: any) {
      console.error('Gagal membaca file Excel:', err);
      setParseError(err.message || 'File Excel tidak valid atau rusak.');
    } finally {
      setParsing(false);
    }
  };

  const handleApply = () => {
    if (!result) return;

    // Gabungkan hasil parsing ke existingGrades
    const resultMap = new Map(result.rows.filter(r => r.matched).map(r => [r.santri_id, r]));

    const updated = existingGrades.map(current => {
      const parsedRow = resultMap.get(current.santri_id);
      if (!parsedRow) return current;
      const pred = getPredikatRaport(parsedRow.nilai_raport);

      return {
        ...current,
        uh1: parsedRow.uh1,
        uh2: parsedRow.uh2,
        uh3: parsedRow.uh3,
        rata_uh: parsedRow.rata_uh,
        uas: parsedRow.uas,
        kehadiran: parsedRow.kehadiran !== undefined && parsedRow.kehadiran !== null ? parsedRow.kehadiran : current.kehadiran,
        nilai_raport: parsedRow.nilai_raport,
        predikat_ar: pred.ar,
        predikat_id: pred.id,
        nilai_huruf_ar: scoreToArabicWords(parsedRow.nilai_raport),
        catatan: parsedRow.catatan || current.catatan,
        updated_at: new Date().toISOString()
      };
    });

    onApplyGrades(updated);
    onClose();
  };

  return (
    <div className="ui-overlay">
      <div className="ui-modal w-full max-w-4xl flex flex-col">
        
        {/* Header Modal */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight">Upload Nilai dari Excel</h3>
              <p className="text-xs text-emerald-200">
                Mata Pelajaran: <span className="text-amber-300 font-bold">{namaMapel}</span> • Kelas: <span className="text-amber-300 font-bold">{kelas}</span>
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

        {/* Isi Modal */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4">
          
          {/* File Selector Dropzone */}
          {!result && (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-emerald-300 hover:border-emerald-600 bg-emerald-50/50 hover:bg-emerald-50 rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all duration-200 flex flex-col items-center justify-center gap-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx, .xls"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
                {parsing ? (
                  <div className="w-6 h-6 border-3 border-emerald-300 border-t-emerald-700 rounded-full animate-spin" />
                ) : (
                  <Upload className="w-7 h-7" />
                )}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800">
                  {parsing ? 'Membaca data file Excel...' : 'Klik untuk memilih file Excel nilai (.xlsx / .xls)'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Gunakan file template nilai yang telah diunduh dari sistem ini agar kolom terdeteksi otomatis.
                </p>
              </div>
            </div>
          )}

          {/* Pesan Kesalahan */}
          {parseError && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3 text-red-800 text-xs">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
              <div>
                <span className="font-bold">Gagal membaca berkas:</span>
                <p className="mt-0.5">{parseError}</p>
              </div>
            </div>
          )}

          {/* Hasil Analisa Upload */}
          {result && (
            <div className="space-y-4">
              {/* Ringkasan Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  <div>
                    <span className="text-[10px] font-bold text-emerald-800 uppercase">Santri Cocok</span>
                    <p className="text-lg font-black text-emerald-950">{result.matchedCount} Santri</p>
                  </div>
                </div>

                <div className={`p-3 rounded-xl border flex items-center gap-3 ${
                  result.unmatchedCount > 0 ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}>
                  <AlertTriangle className={`w-6 h-6 shrink-0 ${result.unmatchedCount > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
                  <div>
                    <span className="text-[10px] font-bold uppercase">Tidak Ditemukan</span>
                    <p className="text-lg font-black">{result.unmatchedCount} Baris</p>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase">File Berkas</span>
                    <p className="text-xs font-bold text-slate-800 truncate max-w-[150px]">{result.fileName}</p>
                  </div>
                  <IconButton
                    onClick={() => {
                      setResult(null);
                    }}
                    icon={<Upload className="w-3.5 h-3.5" />}
                    label="Ganti File"
                    size="sm"
                    variant="gray"
                  />
                </div>
              </div>

              {result.warningMessage && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{result.warningMessage}</span>
                </div>
              )}

              {/* Tabel Preview */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 text-xs font-bold text-slate-700 flex justify-between items-center">
                  <span>Pratinjau Nilai Santri ({result.rows.length} Data)</span>
                  <span className="text-[10px] text-slate-500 font-normal">Periksa nilai sebelum diterapkan ke tabel</span>
                </div>
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-700 uppercase font-black text-[10px] sticky top-0 z-10 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5 text-center">No</th>
                        <th className="p-2.5">Nama Santri</th>
                        <th className="p-2.5 text-center">NIS</th>
                        <th className="p-2.5 text-center">UH 1</th>
                        <th className="p-2.5 text-center">UH 2</th>
                        <th className="p-2.5 text-center">UH 3</th>
                        <th className="p-2.5 text-center">PAS (UAS)</th>
                        <th className="p-2.5 text-center">Kehadiran</th>
                        <th className="p-2.5 text-center bg-amber-100/70 text-amber-950">Nilai Raport</th>
                        <th className="p-2.5 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                      {result.rows.map((row, idx) => (
                        <tr key={idx} className={row.matched ? 'hover:bg-emerald-50/40' : 'bg-red-50/40'}>
                          <td className="p-2.5 text-center text-slate-400 font-semibold">{idx + 1}</td>
                          <td className="p-2.5 font-bold text-slate-900">{formatSantriName(row.nama_santri)}</td>
                          <td className="p-2.5 text-center text-slate-500 font-mono">{row.nis}</td>
                          <td className="p-2.5 text-center">{row.uh1 !== null ? row.uh1 : '-'}</td>
                          <td className="p-2.5 text-center">{row.uh2 !== null ? row.uh2 : '-'}</td>
                          <td className="p-2.5 text-center">{row.uh3 !== null ? row.uh3 : '-'}</td>
                          <td className="p-2.5 text-center">{row.uas !== null ? row.uas : '-'}</td>
                          <td className="p-2.5 text-center font-bold text-emerald-800">{row.kehadiran !== null && row.kehadiran !== undefined ? `${row.kehadiran}%` : '-'}</td>
                          <td className="p-2.5 text-center font-black bg-amber-50/70">
                            <div className="flex items-center justify-center gap-1.5">
                              {row.old_nilai_raport !== undefined && row.old_nilai_raport !== row.nilai_raport && (
                                <span className="text-slate-400 line-through text-[10px]">{row.old_nilai_raport}</span>
                              )}
                              <span className="text-emerald-800 text-sm">{row.nilai_raport}</span>
                            </div>
                          </td>
                          <td className="p-2.5 text-center">
                            {row.matched ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md text-[10px] font-bold inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Cocok
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-red-100 text-red-800 rounded-md text-[10px] font-bold inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3 text-red-600" /> Dilewati
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer Modal */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <IconButton 
            onClick={onClose} 
            icon={<X className="w-4 h-4" />} 
            label="Batal" 
            variant="gray" 
          />

          {result && (
            <IconButton 
              onClick={handleApply} 
              icon={<CheckCircle2 className="w-4 h-4" />} 
              label={`Terapkan ${result.matchedCount} Nilai ke Tabel`} 
              variant="emerald" 
              size="md"
            />
          )}
        </div>

      </div>
    </div>
  );
}
