import React, { useState, useEffect } from 'react';
import { 
  X, Upload, FileSpreadsheet, CheckCircle2, AlertCircle, 
  HelpCircle, Download, RefreshCw, Image as ImageIcon, Camera,
  Sparkles, KeyRound, Save
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { getGeminiApiKey, setGeminiApiKey } from '../../lib/gemini';
import { 
  parseExcelJadwal, 
  downloadJadwalTemplateExcel 
} from '../../services/jadwalPelajaranService';
import { parseImageJadwalWithAI } from '../../services/jadwalOcrService';
import type { 
  MasterGuru, 
  MasterGuruMapel, 
  JadwalSlot, 
  ImportPreviewItem 
} from '../../types/jadwal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  knownTeachers: MasterGuru[];
  knownMapels: MasterGuruMapel[];
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  onImportSuccess: (importedSlots: JadwalSlot[], source?: 'excel' | 'image') => void;
}

export default function JadwalImportModal({
  isOpen,
  onClose,
  knownTeachers,
  knownMapels,
  tahunAjaran,
  semester,
  onImportSuccess
}: Props) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  const [importMode, setImportMode] = useState<'excel' | 'image'>('excel');
  const [file, setFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => getGeminiApiKey());
  const [showApiKeyBox, setShowApiKeyBox] = useState<boolean>(() => !getGeminiApiKey());

  const [parsing, setParsing] = useState(false);
  const [parsedSlots, setParsedSlots] = useState<JadwalSlot[]>([]);
  const [previewItems, setPreviewItems] = useState<ImportPreviewItem[]>([]);
  const [detectedFormat, setDetectedFormat] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [step, setStep] = useState<'upload' | 'preview'>('upload');

  useEffect(() => {
    if (!isOpen) {
      setStep('upload');
      setErrors([]);
      setWarnings([]);
      setParsedSlots([]);
      setPreviewItems([]);
      setFile(null);
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
        setImagePreviewUrl(null);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setParsing(true);
    setErrors([]);
    setWarnings([]);

    try {
      const res = await parseExcelJadwal(selected, knownTeachers, knownMapels, tahunAjaran, semester);
      setParsedSlots(res.slots);
      setPreviewItems(res.previewItems);
      setDetectedFormat(res.detectedFormat);
      setErrors(res.errors);
      setWarnings(res.warnings);

      if (res.slots.length > 0) {
        setStep('preview');
      }
    } catch (err: any) {
      console.error('Error parsing file:', err);
      setErrors([`Gagal memproses file: ${err?.message || 'Format tidak didukung'}`]);
    } finally {
      setParsing(false);
    }
  };

  const handleImageFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    setErrors([]);
    setWarnings([]);
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImagePreviewUrl(URL.createObjectURL(selected));
  };

  const handleRunImageOcr = async () => {
    if (!file) {
      setErrors(['Pilih atau ambil foto gambar jadwal terlebih dahulu.']);
      return;
    }
    const key = apiKeyInput.trim() || getGeminiApiKey();
    if (!key) {
      setShowApiKeyBox(true);
      setErrors(['Masukkan Gemini API Key terlebih dahulu agar AI dapat membaca gambar jadwal.']);
      return;
    }
    if (apiKeyInput.trim()) setGeminiApiKey(apiKeyInput.trim());

    setParsing(true);
    setErrors([]);
    setWarnings([]);

    try {
      const res = await parseImageJadwalWithAI(
        file,
        knownTeachers,
        knownMapels,
        tahunAjaran,
        semester,
        key
      );
      setParsedSlots(res.slots);
      setPreviewItems(res.previewItems);
      setDetectedFormat(res.detectedFormat);
      setErrors(res.errors);
      setWarnings(res.warnings);

      if (res.slots.length > 0) {
        setStep('preview');
      }
    } catch (err: any) {
      setErrors([err?.message || 'Gagal membaca gambar jadwal pelajaran.']);
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = () => {
    if (parsedSlots.length === 0) return;
    onImportSuccess(parsedSlots, importMode);
    onClose();
  };

  return (
    <div className="ui-overlay" onClick={onClose}>
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-3xl flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-4 sm:p-6 flex items-center justify-between gap-3 cursor-move select-none shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-400 text-emerald-950 flex items-center justify-center shadow-md shrink-0">
              {importMode === 'image' ? <ImageIcon className="w-5 h-5" /> : <FileSpreadsheet className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 bg-amber-400/20 px-2 py-0.5 rounded">
                Import Wizard (Excel / CSV / Gambar AI)
              </span>
              <h3 className="text-sm sm:text-lg font-black text-white mt-0.5 leading-snug truncate">
                Import Jadwal Pelajaran
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {importMode === 'excel' ? (
              <IconButton
                onClick={downloadJadwalTemplateExcel}
                icon={<Download className="w-4 h-4" />}
                label="Download Template Excel"
                variant="gray"
                tooltip={true}
                size="sm"
              />
            ) : (
              <IconButton
                onClick={() => setShowApiKeyBox(prev => !prev)}
                icon={<KeyRound className="w-4 h-4" />}
                label="Atur API Key Gemini AI"
                variant="amber"
                tooltip={true}
                size="sm"
              />
            )}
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
        </div>

        {/* Mode Switcher Tabs: Excel/CSV vs Gambar OCR AI */}
        {step === 'upload' && (
          <div className="px-4 sm:px-6 pt-4 shrink-0">
            <div className="bg-slate-100 p-1 rounded-2xl flex items-center gap-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => { setImportMode('excel'); setErrors([]); setFile(null); }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
                  importMode === 'excel'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel / CSV (.xlsx, .csv)</span>
              </button>
              <button
                type="button"
                onClick={() => { setImportMode('image'); setErrors([]); setFile(null); }}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
                  importMode === 'image'
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>Gambar / Foto Jadwal (OCR AI)</span>
              </button>
            </div>
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {step === 'upload' ? (
            importMode === 'excel' ? (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl text-xs text-emerald-950 leading-relaxed space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-emerald-900">
                    <HelpCircle className="w-4 h-4 text-emerald-700" />
                    Format Excel / CSV yang Didukung:
                  </p>
                  <ul className="list-disc list-inside space-y-1 text-slate-700 ml-1">
                    <li><strong>Format Dokumen Asli Daruttauhid</strong>: File Excel atau CSV berisi matriks jadwal per hari (Sabtu s/d Kamis) dan kelas VII s/d XII.</li>
                    <li><strong>Format Tabel Datar (Flat)</strong>: Kolom <code>HARI</code>, <code>JAM KE</code>, <code>KELAS</code>, <code>KODE SLOT</code>, <code>KODE GURU</code>, <code>INDEX MAPEL</code>.</li>
                  </ul>
                </div>

                {/* Upload Dropzone Excel/CSV */}
                <label className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50/60 rounded-3xl p-8 sm:p-10 flex flex-col items-center justify-center text-center cursor-pointer transition-all group">
                  <input
                    type="file"
                    accept=".xlsx, .xls, .csv"
                    className="hidden"
                    onChange={handleExcelFileChange}
                  />
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-inner">
                    {parsing ? <RefreshCw className="w-8 h-8 animate-spin" /> : <Upload className="w-8 h-8" />}
                  </div>
                  <h4 className="text-sm sm:text-base font-black text-slate-900">
                    {parsing ? 'Membaca data file...' : 'Klik atau Tarik File Excel / CSV ke Sini'}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm">
                    Mendukung file .xlsx, .xls, dan .csv hasil penyusunan jadwal di luar aplikasi Santriva.
                  </p>
                </label>

                {errors.length > 0 && (
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-rose-900">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      <span>Terjadi Kesalahan:</span>
                    </div>
                    {errors.map((err, i) => (
                      <p key={i} className="ml-6">{err}</p>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* MODE IMPORT GAMBAR / FOTO JADWAL (OCR AI - TASK 4) */
              <div className="space-y-4">
                {showApiKeyBox && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-end gap-2.5">
                    <div className="flex-1">
                      <label className="text-xs font-extrabold text-amber-950 block mb-1">
                        Gemini AI API Key (Diperlukan untuk Membaca Gambar Jadwal)
                      </label>
                      <input
                        type="password"
                        value={apiKeyInput}
                        onChange={e => setApiKeyInput(e.target.value)}
                        placeholder="AIzaSy..."
                        className="w-full text-xs px-3 py-2 rounded-xl border border-amber-300 bg-white outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                      />
                    </div>
                    <IconButton
                      onClick={() => { setGeminiApiKey(apiKeyInput); setShowApiKeyBox(false); }}
                      icon={<Save className="w-4 h-4" />}
                      label="Simpan API Key Gemini"
                      variant="emerald"
                      size="sm"
                    />
                  </div>
                )}

                <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-950 leading-relaxed space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-700" />
                    Import Jadwal Langsung dari Foto / Screenshot Tabel Jadwal
                  </p>
                  <p className="text-slate-700">
                    Unggah foto jadwal pelajaran (JPG/PNG/WebP). AI Vision akan membaca Hari, Jam 1–7, Kelas (VII–XII), Kode Slot/Guru, dan Mata Pelajaran secara otomatis lalu menampilkan pratinjau sebelum disimpan.
                  </p>
                </div>

                <div className="border-2 border-dashed border-amber-300 bg-amber-50/20 rounded-3xl p-5 text-center space-y-3">
                  {imagePreviewUrl ? (
                    <div className="space-y-2">
                      <img
                        src={imagePreviewUrl}
                        alt="Pratinjau Gambar Jadwal"
                        className="max-h-60 mx-auto rounded-2xl border border-slate-200 object-contain"
                      />
                      <p className="text-xs text-slate-600 font-semibold truncate">{file?.name}</p>
                    </div>
                  ) : (
                    <div className="py-5 space-y-2">
                      <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                        <ImageIcon className="w-7 h-7" />
                      </div>
                      <p className="text-sm font-black text-slate-800">Pilih Gambar / Ambil Foto Tabel Jadwal</p>
                      <p className="text-xs text-slate-500">Format JPG, PNG, atau WebP dengan tulisan terbaca jelas</p>
                    </div>
                  )}

                  <div className="flex items-center justify-center gap-2.5">
                    <label className="inline-flex">
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageFilePicked} />
                      <span
                        title="Pilih Gambar Jadwal dari Galeri / Komputer"
                        aria-label="Pilih Gambar Jadwal"
                        className="inline-flex items-center justify-center p-2.5 min-h-[40px] min-w-[40px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white shadow-sm cursor-pointer transition"
                      >
                        <Upload className="w-4 h-4" />
                      </span>
                    </label>
                    <label className="inline-flex">
                      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleImageFilePicked} />
                      <span
                        title="Ambil Foto Jadwal dengan Kamera"
                        aria-label="Ambil Foto Jadwal"
                        className="inline-flex items-center justify-center p-2.5 min-h-[40px] min-w-[40px] rounded-xl bg-slate-800 hover:bg-black text-white shadow-sm cursor-pointer transition"
                      >
                        <Camera className="w-4 h-4" />
                      </span>
                    </label>
                    <IconButton
                      onClick={handleRunImageOcr}
                      disabled={!file || parsing}
                      icon={parsing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      label={parsing ? 'Sedang Memindai Gambar Jadwal...' : 'Scan Gambar Jadwal dengan OCR AI'}
                      variant="amber"
                      size="md"
                    />
                  </div>
                </div>

                {errors.length > 0 && (
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-rose-900">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      <span>Gagal Memindai Gambar:</span>
                    </div>
                    {errors.map((err, i) => (
                      <p key={i} className="ml-6">{err}</p>
                    ))}
                  </div>
                )}
              </div>
            )
          ) : (
            /* Step Preview */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-emerald-50/80 border border-emerald-200 rounded-2xl">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                    Hasil Analisis: {file?.name}
                  </span>
                  <p className="text-sm font-black text-emerald-950">
                    Terdeteksi {parsedSlots.length} slot jadwal pelajaran
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    Sumber: <strong>{detectedFormat === 'ocr_gambar_ai' ? 'OCR Gambar AI' : detectedFormat === 'matriks_daruttauhid' ? 'Matriks Mingguan Daruttauhid' : 'Tabel Flat'}</strong> | Target: TA {tahunAjaran} ({semester})
                  </p>
                </div>
                <IconButton
                  onClick={() => setStep('upload')}
                  icon={<Upload className="w-4 h-4" />}
                  label="Ganti File / Gambar Lain"
                  variant="gray"
                  tooltip={true}
                  size="sm"
                />
              </div>

              {warnings.length > 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-0.5 max-h-32 overflow-y-auto">
                  <span className="font-bold block">Peringatan / Catatan Parser:</span>
                  {warnings.map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                </div>
              )}

              {/* Table Preview */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-72 overflow-y-auto overflow-x-auto shadow-xs">
                <table className="w-full text-left text-xs min-w-[600px]">
                  <thead className="bg-slate-100 text-slate-700 uppercase font-black tracking-wider sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">Hari</th>
                      <th className="p-2.5">Jam</th>
                      <th className="p-2.5">Kelas</th>
                      <th className="p-2.5">Kode</th>
                      <th className="p-2.5">Guru Pengampu</th>
                      <th className="p-2.5">Mata Pelajaran</th>
                      <th className="p-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewItems.slice(0, 60).map((item, idx) => (
                      <tr key={idx} className="hover:bg-emerald-50/40">
                        <td className="p-2.5 font-bold text-slate-800">{item.hari}</td>
                        <td className="p-2.5 font-medium text-slate-600">{item.jam_ke} ({item.waktu})</td>
                        <td className="p-2.5 font-bold text-emerald-800">{item.kelas}</td>
                        <td className="p-2.5 font-black text-amber-700 bg-amber-50/60 rounded px-1.5">{item.kode_slot}</td>
                        <td className="p-2.5 text-slate-800 font-medium">{item.nama_guru}</td>
                        <td className="p-2.5 text-slate-700">{item.nama_mapel}</td>
                        <td className="p-2.5">
                          {item.is_kbm_bersama ? (
                            <span className="text-[10px] font-bold bg-teal-100 text-teal-800 px-1.5 py-0.5 rounded">
                              KBM Bersama
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                              Siap Simpan
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {previewItems.length > 60 && (
                <p className="text-[11px] text-slate-500 italic text-center">
                  Menampilkan 60 dari total {previewItems.length} slot yang siap diimport.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-between shrink-0">
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Batal"
            variant="gray"
            tooltip={true}
          />

          {step === 'preview' && (
            <IconButton
              onClick={handleConfirmImport}
              icon={<CheckCircle2 className="w-4 h-4" />}
              label={`Konfirmasi & Simpan ${parsedSlots.length} Jadwal ke Santriva`}
              variant="emerald"
              tooltip={true}
            />
          )}
        </div>
      </div>
    </div>
  );
}
