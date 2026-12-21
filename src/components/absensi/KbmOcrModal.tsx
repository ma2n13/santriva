import { useState, useRef, useEffect } from 'react';
import {
  Camera, Upload, Sparkles, X, Check, AlertTriangle, Calendar,
  CheckCircle2, KeyRound, Save, RefreshCw, Image as ImageIcon
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import { getGeminiApiKey, setGeminiApiKey } from '../../lib/gemini';
import { formatSantriName } from '../../utils/nameFormat';
import type { Santri, Pengguna } from '../../types';
import {
  KBM_HOURS,
  STATUS_META,
  type KbmStatus,
  type KbmRecord,
  type KbmStudentSplit,
  getStudentClassForHour,
  saveAttendanceRecords
} from '../../services/kbmAbsensiService';
import {
  parseAttendanceSheetImage,
  type OcrAttendanceDay,
  type OcrParseResult
} from '../../services/kbmOcrService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  selectedKelas: string;
  studentsInView: Santri[];
  allActiveStudents: Santri[];
  studentSplits: Record<string, KbmStudentSplit>;
  currentUser?: Pengguna | null;
  onApplied: (appliedDates: string[], appliedCount: number) => void;
}

export function KbmOcrModal({
  isOpen,
  onClose,
  selectedDate,
  selectedKelas,
  studentsInView,
  allActiveStudents,
  studentSplits,
  currentUser,
  onApplied
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState<string>(() => getGeminiApiKey());
  const [showApiKeyBox, setShowApiKeyBox] = useState<boolean>(() => !getGeminiApiKey());

  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [ocrResult, setOcrResult] = useState<OcrParseResult | null>(null);
  const [days, setDays] = useState<OcrAttendanceDay[]>([]);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [applyAllDays, setApplyAllDays] = useState(false);

  // Cleanup ObjectURL saat URL berubah atau komponen unmount (cegah memory leak)
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const candidateStudents = studentsInView.length > 0 ? studentsInView : allActiveStudents;

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    setSelectedFile(file);
    setErrorMsg(null);
    setOcrResult(null);
    setDays([]);
    setActiveDayIdx(0);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveApiKey = () => {
    setGeminiApiKey(apiKeyInput);
    setShowApiKeyBox(false);
    setErrorMsg(null);
  };

  const handleRunOcr = async () => {
    if (!selectedFile) {
      setErrorMsg('Pilih atau ambil foto lembar absensi terlebih dahulu.');
      return;
    }
    const key = apiKeyInput.trim() || getGeminiApiKey();
    if (!key) {
      setShowApiKeyBox(true);
      setErrorMsg('Masukkan API Key Gemini terlebih dahulu untuk menjalankan OCR AI.');
      return;
    }
    if (apiKeyInput.trim()) setGeminiApiKey(apiKeyInput.trim());

    setScanning(true);
    setErrorMsg(null);
    try {
      const result = await parseAttendanceSheetImage(
        selectedFile,
        candidateStudents,
        selectedDate,
        key
      );
      setOcrResult(result);
      setDays(result.days);
      setActiveDayIdx(0);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memproses OCR foto absensi.');
    } finally {
      setScanning(false);
    }
  };

  const handleCycleCellStatus = (dayIdx: number, rowIdx: number, jam: number) => {
    setDays(prev =>
      prev.map((d, di) => {
        if (di !== dayIdx) return d;
        return {
          ...d,
          rows: d.rows.map((r, ri) => {
            if (ri !== rowIdx) return r;
            const cur = r.hours[jam] || 'H';
            const next: KbmStatus = cur === 'H' ? 'T' : cur === 'T' ? 'S' : cur === 'S' ? 'I' : cur === 'I' ? 'A' : 'H';
            return {
              ...r,
              hours: { ...r.hours, [jam]: next }
            };
          })
        };
      })
    );
  };

  const handleChangeMatchedSantri = (dayIdx: number, rowIdx: number, santriId: string) => {
    const found = allActiveStudents.find(s => s.id === santriId);
    setDays(prev =>
      prev.map((d, di) => {
        if (di !== dayIdx) return d;
        return {
          ...d,
          rows: d.rows.map((r, ri) => {
            if (ri !== rowIdx) return r;
            return {
              ...r,
              matched_santri_id: santriId,
              matched_santri_name: found?.nama_lengkap || '',
              match_confidence: found ? 100 : 0
            };
          })
        };
      })
    );
  };

  const handleChangeDayDate = (dayIdx: number, newDateIso: string) => {
    setDays(prev => prev.map((d, di) => (di === dayIdx ? { ...d, date_iso: newDateIso } : d)));
  };

  const handleApplyRecords = async () => {
    const targetDays = applyAllDays ? days : days[activeDayIdx] ? [days[activeDayIdx]] : [];
    if (targetDays.length === 0) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      const recordsToSave: KbmRecord[] = [];
      const appliedDates: string[] = [];

      for (const day of targetDays) {
        if (!day.date_iso) continue;
        appliedDates.push(day.date_iso);
        for (const row of day.rows) {
          if (!row.matched_santri_id) continue;
          const studentObj = allActiveStudents.find(s => s.id === row.matched_santri_id);
          if (!studentObj) continue;

          for (const jam of KBM_HOURS) {
            const status = row.hours[jam] || 'H';
            const currentClass = getStudentClassForHour(studentObj, studentSplits[studentObj.id], jam);
            recordsToSave.push({
              id: `${day.date_iso}_${studentObj.id}_${jam}`,
              tgl: day.date_iso,
              jam_ke: jam,
              santri_id: studentObj.id,
              nama_santri: formatSantriName(studentObj.nama_lengkap),
              kelas: currentClass,
              status,
              recorded_by: `${currentUser?.nama_lengkap || 'Guru/Staff'} (OCR Foto)`
            });
          }
        }
      }

      if (recordsToSave.length === 0) {
        setErrorMsg('Belum ada baris santri yang terhubung dengan data Buku Induk. Pilih santri pada kolom Pencocokan terlebih dahulu.');
        setSaving(false);
        return;
      }

      await saveAttendanceRecords(recordsToSave);
      onApplied(appliedDates, recordsToSave.length);
      onClose();
    } catch (err: any) {
      setErrorMsg('Gagal menyimpan hasil OCR ke presensi: ' + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  const activeDay = days[activeDayIdx] || null;
  const matchedCount = activeDay ? activeDay.rows.filter(r => Boolean(r.matched_santri_id)).length : 0;

  return (
    <div className="ui-overlay overflow-y-auto">
      <div className="ui-modal w-full max-w-6xl flex flex-col max-h-[94vh]">
        
        {/* HEADER */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shadow-md shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight">
                OCR Foto Absensi KBM Kelas (AI Vision)
              </h3>
              <p className="text-xs text-emerald-200/90">
                Unggah foto lembar absen kertas (NO, NAMA, Jam 1-7) untuk mengisi presensi otomatis • Kelas: <strong>{selectedKelas === 'all' ? 'Semua Kelas' : selectedKelas}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <IconButton
              icon={<KeyRound className="w-4 h-4" />}
              label="Atur API Key Gemini AI"
              variant="amber"
              size="sm"
              onClick={() => setShowApiKeyBox(prev => !prev)}
            />
            <IconButton
              icon={<X className="w-5 h-5" />}
              label="Tutup Jendela OCR"
              variant="ghost"
              size="sm"
              className="text-white/80 hover:text-white hover:bg-white/10"
              onClick={onClose}
            />
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          
          {/* KONFIGURASI API KEY OPSIONAL */}
          {showApiKeyBox && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <label className="text-xs font-extrabold text-amber-950 block mb-1">
                  Gemini AI API Key (Untuk Memindai Tulisan Tangan pada Foto Absen)
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={e => setApiKeyInput(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full text-xs px-3 py-2 rounded-xl border border-amber-300 bg-white outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end">
                <IconButton
                  icon={<Save className="w-4 h-4" />}
                  label="Simpan API Key Gemini"
                  variant="emerald"
                  size="sm"
                  onClick={handleSaveApiKey}
                />
              </div>
            </div>
          )}

          {/* AREA UPLOAD / AMBIL FOTO */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 bg-gray-50 border-2 border-dashed border-emerald-200 rounded-2xl p-4 space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={e => handleFilePicked(e.target.files?.[0])}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={e => handleFilePicked(e.target.files?.[0])}
              />

              {previewUrl ? (
                <div className="space-y-2">
                  <div className="relative rounded-xl overflow-hidden border border-gray-200 bg-black/5 max-h-64 flex items-center justify-center">
                    <img
                      src={previewUrl}
                      alt="Pratinjau Foto Absensi"
                      className="max-h-64 w-full object-contain"
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 truncate">
                    Berkas: <strong>{selectedFile?.name}</strong>
                  </p>
                </div>
              ) : (
                <div className="py-8 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-gray-800">
                    Unggah atau Foto Lembar Absensi KBM
                  </p>
                  <p className="text-[11px] text-gray-500 max-w-xs mx-auto leading-relaxed">
                    Mendukung tabel harian 7 jam pelajaran (tanda titik = Hadir, A = Alpha, S = Sakit, I = Izin). Pastikan foto terang dan lurus.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 pt-1">
                <IconButton
                  icon={<Upload className="w-4 h-4" />}
                  label="Pilih Foto dari Galeri / Komputer"
                  variant="sky"
                  size="md"
                  onClick={() => fileInputRef.current?.click()}
                />
                <IconButton
                  icon={<Camera className="w-4 h-4" />}
                  label="Ambil Foto Langsung dari Kamera"
                  variant="dark"
                  size="md"
                  onClick={() => cameraInputRef.current?.click()}
                />
                <IconButton
                  icon={scanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  label={scanning ? 'Sedang Memindai Foto Absen...' : 'Mulai Scan OCR AI Sekarang'}
                  variant="gradient-amber"
                  size="md"
                  disabled={!selectedFile || scanning}
                  onClick={handleRunOcr}
                />
              </div>

              {scanning && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                  <span>AI sedang membaca baris nama santri, tanggal, dan tanda kehadiran jam 1 s/d 7...</span>
                </div>
              )}

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* HASIL OCR & TABEL REVIEW INTERAKTIF */}
            <div className="lg:col-span-7 space-y-3">
              {!ocrResult ? (
                <div className="p-6 rounded-2xl bg-emerald-50/40 border border-emerald-100 text-xs text-emerald-950 space-y-2.5">
                  <h4 className="font-black text-sm flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    Cara Kerja OCR Foto Absensi Santriva
                  </h4>
                  <ol className="list-decimal list-inside space-y-1.5 text-gray-700 leading-relaxed">
                    <li>Klik ikon <strong>Unggah</strong> atau <strong>Kamera</strong> untuk memilih foto lembar absensi kelas.</li>
                    <li>Klik ikon <strong>Scan OCR AI</strong> (bintang kuning) agar AI membaca seluruh nama, tanggal, dan kode jam 1–7 (<code>.</code>=Hadir, <code>A</code>=Alpha, <code>S</code>=Sakit, <code>I</code>=Izin).</li>
                    <li>Periksa hasil pencocokan nama santri &amp; klik kotak status jam jika ingin mengoreksi secara cepat.</li>
                    <li>Klik ikon <strong>Simpan Hasil OCR</strong> untuk langsung memasukkan presensi ke database Santriva.</li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Info & Tab Hari Terdeteksi */}
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="font-bold text-emerald-950">
                        Terbaca {days.length} hari • {matchedCount}/{activeDay?.rows.length || 0} santri cocok otomatis
                      </span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-emerald-800 border border-emerald-200">
                      Model: {ocrResult.model_used}
                    </span>
                  </div>

                  {/* Pilih Tab Hari */}
                  {days.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {days.map((d, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveDayIdx(idx)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            activeDayIdx === idx
                              ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                          }`}
                        >
                          {d.day_label} ({d.rows.length})
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Tanggal Target Hari Aktif */}
                  {activeDay && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 p-2.5 rounded-xl border border-gray-200 text-xs">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-emerald-800" />
                        <span className="font-bold text-gray-600">Tanggal Simpan:</span>
                        <IndoDateInput
                          value={activeDay.date_iso}
                          onChange={e => handleChangeDayDate(activeDayIdx, e.target.value)}
                          className="px-2 py-1 rounded-lg border border-gray-300 bg-white font-bold text-gray-800 text-xs w-[96px]"
                        />
                      </div>

                      {days.length > 1 && (
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyAllDays}
                            onChange={e => setApplyAllDays(e.target.checked)}
                            className="w-3.5 h-3.5 accent-emerald-700"
                          />
                          Simpan semua {days.length} hari sekaligus
                        </label>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* TABEL REVIEW PRESENSI PER BARIS SANTRI */}
          {activeDay && (
            <div className="border border-gray-200 rounded-2xl overflow-hidden shadow-2xs">
              <div className="overflow-x-auto max-h-[38vh]">
                <table className="w-full text-left border-collapse text-xs min-w-[720px]">
                  <thead className="bg-emerald-950 text-white sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-2 text-center w-10">No</th>
                      <th className="py-2.5 px-3 w-48">Nama Terbaca (OCR)</th>
                      <th className="py-2.5 px-3 w-56">Cocokkan Santri Buku Induk</th>
                      {KBM_HOURS.map(jam => (
                        <th key={jam} className="py-2.5 px-1.5 text-center w-10">
                          J{jam}
                        </th>
                      ))}
                      <th className="py-2.5 px-2 w-28">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {activeDay.rows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-emerald-50/30">
                        <td className="py-2 px-2 text-center font-bold text-gray-500">{row.row_no}</td>
                        <td className="py-2 px-3">
                          <div className={`font-bold text-gray-900 ${row.is_italic_putri ? 'italic' : ''}`}>
                            {row.extracted_name}
                          </div>
                          {row.match_confidence > 0 && (
                            <span className={`text-[10px] font-bold ${row.match_confidence >= 75 ? 'text-emerald-700' : 'text-amber-700'}`}>
                              Kecocokan: {row.match_confidence}%
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={row.matched_santri_id}
                            onChange={e => handleChangeMatchedSantri(activeDayIdx, rowIdx, e.target.value)}
                            className={`w-full text-xs px-2 py-1 rounded-lg border outline-none ${
                              row.matched_santri_id
                                ? 'border-emerald-300 bg-emerald-50/40 text-emerald-950 font-semibold'
                                : 'border-rose-300 bg-rose-50 text-rose-800 font-semibold'
                            }`}
                          >
                            <option value="">-- Abaikan / Pilih Santri --</option>
                            {allActiveStudents.map(s => (
                              <option key={s.id} value={s.id}>
                                {formatSantriName(s.nama_lengkap)} ({s.kelas || '-'})
                              </option>
                            ))}
                          </select>
                        </td>
                        {KBM_HOURS.map(jam => {
                          const st = row.hours[jam] || 'H';
                          const meta = STATUS_META[st];
                          return (
                            <td key={jam} className="py-2 px-1 text-center">
                              <button
                                type="button"
                                title={`Klik untuk ubah status Jam ${jam} (saat ini: ${meta.label})`}
                                aria-label={`Ubah status Jam ${jam}`}
                                onClick={() => handleCycleCellStatus(activeDayIdx, rowIdx, jam)}
                                className={`w-7 h-7 rounded-lg text-[11px] font-black border transition cursor-pointer ${meta.badge}`}
                              >
                                {st}
                              </button>
                            </td>
                          );
                        })}
                        <td className="py-2 px-2 text-[10.5px] text-gray-500">
                          {row.raw_notes || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-gray-500">
            Klik huruf status (<strong>H / S / I / A</strong>) pada tabel untuk mengoreksi sebelum disimpan.
          </p>
          <div className="flex items-center gap-2">
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Batal & Tutup"
              variant="gray"
              size="md"
              onClick={onClose}
            />
            <IconButton
              icon={saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              label={
                saving
                  ? 'Menyimpan Presensi OCR...'
                  : applyAllDays
                  ? `Terapkan & Simpan Semua ${days.length} Hari ke Absensi KBM`
                  : 'Terapkan & Simpan Hasil OCR ke Absensi KBM'
              }
              variant="emerald"
              size="md"
              disabled={!activeDay || matchedCount === 0 || saving}
              onClick={handleApplyRecords}
            />
          </div>
        </div>

      </div>
    </div>
  );
}
