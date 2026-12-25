import { useState, useEffect, useRef } from 'react';
import {
  X, Plus, Trash2, Save, Calculator, Check, Sparkles,
  BookOpen, ShieldCheck, HeartHandshake, Users, UserCheck, RefreshCw,
  ScanLine, Upload, Camera, KeyRound, AlertTriangle, FileText, Award, RotateCcw
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { getGeminiApiKey, setGeminiApiKey, syncGeminiKeysFromSupabase } from '../../lib/gemini';
import { parseRaportDocumentsWithOcr } from '../../services/raportOcrService';
import type {
  RaportSemesterRecord,
  NilaiMapelItem,
  AiReviewSection,
  KeputusanKenaikan
} from '../../types/raport';
import {
  getPredikatRaport,
  scoreToArabicWords,
  roundRataRata,
  formatRataRata
} from '../../data/initialRaportData';
import {
  updateRaportRecord,
  generateRaportAiAnalysis
} from '../../services/raportService';
import {
  getArabicSubjectName,
  saveMapelArabicOverride,
  getSantriArabicName,
  getNextClassSuggestion,
  getActiveKkm
} from '../../services/academicSettingsService';
import {
  getCachedWaliKelasForClass,
  resolveWaliKelasForClass,
  resolveEffectiveWaliKelasName
} from '../../services/waliKelasResolver';

interface Props {
  raport: RaportSemesterRecord;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updated: RaportSemesterRecord) => void;
  initialTab?: 'nilai' | 'analisa' | 'ocr';
}

export function RaportNilaiModal({ raport, isOpen, onClose, onSaved, initialTab = 'nilai' }: Props) {
  const [activeTab, setActiveTab] = useState<'nilai' | 'analisa' | 'ocr'>(initialTab);
  const ocrFileRef = useRef<HTMLInputElement>(null);
  const ocrCameraRef = useRef<HTMLInputElement>(null);

  // State OCR dalam modal Edit Raport (berlaku untuk raport semester sekarang maupun lampau)
  const [ocrFiles, setOcrFiles] = useState<File[]>([]);
  const [ocrPreviews, setOcrPreviews] = useState<Array<{ url: string; name: string; isPdf: boolean }>>([]);
  const [ocrScanning, setOcrScanning] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrModelUsed, setOcrModelUsed] = useState<string | undefined>(raport?.ocr_model_used);
  const [didUseOcr, setDidUseOcr] = useState(false);
  const [ocrApiKeyInput, setOcrApiKeyInput] = useState<string>(() => getGeminiApiKey());
  const [showOcrApiKeyBox, setShowOcrApiKeyBox] = useState<boolean>(() => !getGeminiApiKey());
  const [kbmSummaryState, setKbmSummaryState] = useState(raport?.kbm_summary);
  const [pondokSummaryState, setPondokSummaryState] = useState(raport?.pondok_summary);
  const [peringkatState, setPeringkatState] = useState<number>(raport?.peringkat || 0);
  const [manualPeringkatState, setManualPeringkatState] = useState<boolean>(Boolean(raport?.manual_peringkat));
  const [totalSantriKelasState, setTotalSantriKelasState] = useState<number>(raport?.total_santri_kelas || 0);
  const [tanggalMasehiState, setTanggalMasehiState] = useState<string>(raport?.tanggal_raport_masehi || '');
  const [tanggalHijriState, setTanggalHijriState] = useState<string>(raport?.tanggal_raport_hijri || '');

  // Tab 1: Nilai Mata Pelajaran
  const [items, setItems] = useState<NilaiMapelItem[]>(() => (raport ? [...raport.nilai_items] : []));
  const [newNamaAr, setNewNamaAr] = useState('');
  const [newNamaId, setNewNamaId] = useState('');

  // Tab 2: Analisa Edukatif & Saran Pembinaan + Nama Arab + Kenaikan Kelas (Task 8)
  const [aiReview, setAiReview] = useState<AiReviewSection>(() => ({
    ...(raport?.ai_review || {
      analisa_akademik: '',
      evaluasi_kedisiplinan: '',
      masukan_santri: '',
      saran_orangtua: '',
      catatan_wali_kelas: '',
      status_tinjauan: 'Draft'
    })
  }));
  const [waliKelasNama, setWaliKelasNama] = useState(() =>
    resolveEffectiveWaliKelasName(
      raport?.wali_kelas_nama,
      getCachedWaliKelasForClass(raport?.kelas || '')
    )
  );
  const [namaArab, setNamaArab] = useState(
    () => raport?.nama_arab || getSantriArabicName(raport?.santri_id || '', raport?.nama_lengkap).nama_arab
  );
  const [namaArabVerified, setNamaArabVerified] = useState(Boolean(raport?.nama_arab_verified));

  const nextClassInfo = getNextClassSuggestion(raport?.kelas || 'Kelas 7 PUTRA');
  const [keputusanStatus, setKeputusanStatus] = useState<KeputusanKenaikan['status']>(
    raport?.keputusan_kenaikan?.status || ''
  );
  const [keputusanKelasTujuan, setKeputusanKelasTujuan] = useState(
    raport?.keputusan_kenaikan?.kelas_tujuan || nextClassInfo.kelasNaik
  );
  const [keputusanCatatan, setKeputusanCatatan] = useState(raport?.keputusan_kenaikan?.catatan || '');

  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sinkronkan state ketika raport berganti atau modal dibuka
  useEffect(() => {
    if (!isOpen || !raport) return;
    let active = true;
    setActiveTab(initialTab);
    if (raport.nilai_items) {
      setItems(
        raport.nilai_items.map(i => ({
          ...i,
          nama_ar: getArabicSubjectName(i.nama_id, i.nama_ar)
        }))
      );
    }
    setAiReview({
      ...(raport.ai_review || {
        analisa_akademik: '',
        evaluasi_kedisiplinan: '',
        masukan_santri: '',
        saran_orangtua: '',
        catatan_wali_kelas: '',
        status_tinjauan: 'Draft'
      })
    });
    const cachedWali = getCachedWaliKelasForClass(raport.kelas);
    setWaliKelasNama(resolveEffectiveWaliKelasName(raport.wali_kelas_nama, cachedWali));
    setNamaArab(raport.nama_arab || getSantriArabicName(raport.santri_id, raport.nama_lengkap).nama_arab);
    setNamaArabVerified(Boolean(raport.nama_arab_verified));
    const sug = getNextClassSuggestion(raport.kelas);
    setKeputusanStatus(raport.keputusan_kenaikan?.status || '');
    setKeputusanKelasTujuan(
      raport.keputusan_kenaikan?.kelas_tujuan ||
        (raport.keputusan_kenaikan?.status === 'tinggal' ? sug.kelasTinggal : sug.kelasNaik)
    );
    setKeputusanCatatan(raport.keputusan_kenaikan?.catatan || '');
    setKbmSummaryState(raport.kbm_summary);
    setPondokSummaryState(raport.pondok_summary);
    setPeringkatState(raport.peringkat || 0);
    setManualPeringkatState(Boolean(raport.manual_peringkat));
    setTotalSantriKelasState(raport.total_santri_kelas || 0);
    setTanggalMasehiState(raport.tanggal_raport_masehi || '');
    setTanggalHijriState(raport.tanggal_raport_hijri || '');
    setOcrModelUsed(raport.ocr_model_used);
    setDidUseOcr(false);
    setOcrError(null);
    resolveWaliKelasForClass(raport.kelas).then(assigned => {
      if (!active || !assigned) return;
      setWaliKelasNama(prev => resolveEffectiveWaliKelasName(prev, assigned));
    });
    syncGeminiKeysFromSupabase().then(() => {
      if (!active) return;
      const synced = getGeminiApiKey();
      if (synced) {
        setOcrApiKeyInput(prev => prev || synced);
        setShowOcrApiKeyBox(false);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, raport, initialTab]);

  useEffect(() => {
    return () => {
      ocrPreviews.forEach(p => URL.revokeObjectURL(p.url));
    };
  }, [ocrPreviews]);

  if (!isOpen) return null;

  const handleOcrFilesPicked = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const arr = Array.from(fileList);
    setOcrFiles(prev => [...prev, ...arr]);
    setOcrPreviews(prev => [
      ...prev,
      ...arr.map(f => ({
        url: URL.createObjectURL(f),
        name: f.name,
        isPdf: f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      }))
    ]);
    setOcrError(null);
  };

  const handleRunInlineOcr = async () => {
    if (ocrFiles.length === 0) {
      setOcrError('Pilih foto atau file PDF raport terlebih dahulu.');
      return;
    }
    const key = ocrApiKeyInput.trim() || getGeminiApiKey();
    if (!key) {
      setShowOcrApiKeyBox(true);
      setOcrError('Masukkan API Key Gemini AI terlebih dahulu.');
      return;
    }
    if (ocrApiKeyInput.trim()) setGeminiApiKey(ocrApiKeyInput.trim());

    setOcrScanning(true);
    setOcrError(null);
    try {
      const result = await parseRaportDocumentsWithOcr(ocrFiles, {
        defaultTahunAjaran: raport.tahun_ajaran,
        defaultSemester: raport.semester,
        defaultKelas: raport.kelas,
        apiKeyOverride: key
      });

      // Pilih semester yang cocok dengan raport ini (atau ambil semester pertama yang terbaca)
      const matchedSem =
        result.semesters.find(s => s.semester === raport.semester) || result.semesters[0];

      if (matchedSem) {
        setItems(matchedSem.nilai_items);
        if (result.extracted_name_arab) {
          setNamaArab(result.extracted_name_arab);
          setNamaArabVerified(true);
        }
        if (matchedSem.peringkat > 0) {
          setPeringkatState(matchedSem.peringkat);
          setManualPeringkatState(true);
        }
        if (matchedSem.total_santri_kelas > 0) setTotalSantriKelasState(matchedSem.total_santri_kelas);
        if (matchedSem.kbm_summary) setKbmSummaryState(matchedSem.kbm_summary);
        if (matchedSem.pondok_summary) setPondokSummaryState(matchedSem.pondok_summary);
        if (matchedSem.wali_kelas_nama) setWaliKelasNama(matchedSem.wali_kelas_nama);
        if (matchedSem.tanggal_raport_masehi) setTanggalMasehiState(matchedSem.tanggal_raport_masehi);
        if (matchedSem.tanggal_raport_hijri) setTanggalHijriState(matchedSem.tanggal_raport_hijri);
        if (matchedSem.catatan_wali_kelas) {
          setAiReview(prev => ({ ...prev, catatan_wali_kelas: matchedSem.catatan_wali_kelas }));
        }
        if (raport.semester === 'Genap' && matchedSem.keputusan_kenaikan?.status) {
          setKeputusanStatus(matchedSem.keputusan_kenaikan.status);
          if (matchedSem.keputusan_kenaikan.kelas_tujuan) {
            setKeputusanKelasTujuan(matchedSem.keputusan_kenaikan.kelas_tujuan);
          }
        }
        setOcrModelUsed(result.model_used);
        setDidUseOcr(true);
        setActiveTab('nilai');
        showToast(
          `OCR berhasil mengisi ${matchedSem.nilai_items.length} nilai mata pelajaran untuk Semester ${raport.semester}! Periksa lalu klik Simpan.`,
          'success'
        );
        if (matchedSem.discrepancy_warning) {
          showToast(matchedSem.discrepancy_warning, 'warning');
        }
      }
    } catch (err: any) {
      setOcrError(err?.message || 'Gagal memindai raport dengan OCR AI.');
    } finally {
      setOcrScanning(false);
    }
  };

  const handleArabicNameChange = (index: number, newAr: string) => {
    const updated = [...items];
    updated[index] = { ...updated[index], nama_ar: newAr };
    setItems(updated);
    if (updated[index].nama_id && newAr.trim()) {
      saveMapelArabicOverride(updated[index].nama_id, newAr);
    }
  };

  const activeKkm = getActiveKkm(undefined, raport?.tahun_ajaran, raport?.semester);

  const handleScoreChange = (index: number, valStr: string) => {
    let score = parseFloat(valStr);
    if (isNaN(score)) score = 0;
    if (score < 0) score = 0;
    if (score > 100) score = 100;

    const pred = getPredikatRaport(score, activeKkm);
    const updated = [...items];
    updated[index] = {
      ...updated[index],
      nilai_angka: score,
      predikat_ar: pred.ar,
      predikat_id: pred.id,
      nilai_huruf_ar: scoreToArabicWords(score)
    };
    setItems(updated);
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNamaAr.trim() || !newNamaId.trim()) return;

    const newItem: NilaiMapelItem = {
      mapel_id: `mapel_custom_${Date.now()}`,
      nama_ar: newNamaAr.trim(),
      nama_id: newNamaId.trim(),
      nilai_angka: 80,
      predikat_ar: 'جيد جداً',
      predikat_id: 'Sangat Baik',
      nilai_huruf_ar: scoreToArabicWords(80)
    };

    setItems([...items, newItem]);
    setNewNamaAr('');
    setNewNamaId('');
  };

  const handleRemoveSubject = (index: number) => {
    if (confirm('Apakah Anda yakin ingin menghapus mata pelajaran ini dari raport santri?')) {
      setItems(items.filter((_, idx) => idx !== index));
    }
  };

  const handleRegenerateAi = async () => {
    setIsGeneratingAi(true);
    try {
      const generated = await generateRaportAiAnalysis({
        santri: {
          id: raport.santri_id,
          nama_lengkap: raport.nama_lengkap,
          kelas: raport.kelas
        },
        nilaiItems: items,
        kbmSummary: raport.kbm_summary,
        pondokSummary: raport.pondok_summary,
        semester: raport.semester,
        tahunAjaran: raport.tahun_ajaran
      });
      setAiReview({
        ...generated,
        catatan_wali_kelas: aiReview.catatan_wali_kelas || generated.catatan_wali_kelas
      });
    } catch (err) {
      console.error('Error regenerate AI:', err);
      alert('Gagal menghasilkan analisa AI. Silakan coba kembali.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    const total = items.reduce((acc, curr) => acc + curr.nilai_angka, 0);
    const rata = items.length > 0 ? roundRataRata(total / items.length) : 0;

    const updatedRecord: RaportSemesterRecord = {
      ...raport,
      nama_arab: namaArab.trim(),
      nama_arab_verified: namaArabVerified,
      nilai_items: items,
      total_nilai: total,
      rata_rata: rata,
      peringkat: peringkatState || raport.peringkat,
      manual_peringkat: manualPeringkatState,
      total_santri_kelas: totalSantriKelasState || raport.total_santri_kelas,
      kbm_summary: kbmSummaryState || raport.kbm_summary,
      pondok_summary: pondokSummaryState || raport.pondok_summary,
      tanggal_raport_masehi: tanggalMasehiState || raport.tanggal_raport_masehi,
      tanggal_raport_hijri: tanggalHijriState || raport.tanggal_raport_hijri,
      ai_review: {
        ...aiReview,
        ditinjau_oleh: waliKelasNama,
        ditinjau_at: new Date().toISOString(),
        input_source: didUseOcr ? 'ocr' : (raport.input_source || 'manual'),
        preserve_manual_summary: true,
        manual_peringkat: manualPeringkatState,
        ...(ocrModelUsed ? { ocr_model_used: ocrModelUsed } : {})
      },
      wali_kelas_nama: waliKelasNama,
      wali_kelas_nip: '',
      keputusan_kenaikan: raport.semester === 'Genap'
        ? {
            status: keputusanStatus,
            kelas_tujuan: keputusanStatus === 'tinggal'
              ? nextClassInfo.kelasTinggal
              : keputusanKelasTujuan.trim() || nextClassInfo.kelasNaik,
            catatan: keputusanCatatan.trim()
          }
        : raport.keputusan_kenaikan,
      status: aiReview.status_tinjauan === 'Disetujui' ? 'Final' : raport.status,
      input_source: didUseOcr ? 'ocr' : (raport.input_source || 'manual'),
      preserve_manual_summary: true,
      ocr_model_used: ocrModelUsed,
      updated_at: new Date().toISOString()
    };

    await updateRaportRecord(updatedRecord);
    setSaving(false);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onSaved(updatedRecord);
      onClose();
    }, 550);
  };

  const totalNilai = items.reduce((acc, curr) => acc + curr.nilai_angka, 0);
  const rataRata = items.length > 0 ? formatRataRata(totalNilai / items.length) : '0,00';

  return (
    <div className="ui-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="ui-modal w-full max-w-4xl flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER MODAL */}
        <div className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-sm sm:text-lg font-display truncate">Edit Nilai &amp; Analisa Edukatif Raport</h3>
                <span className="text-[11px] bg-amber-400/20 text-amber-200 px-2 py-0.5 rounded-full border border-amber-400/30 shrink-0">
                  {raport.kelas} - {raport.semester}
                </span>
              </div>
              <p className="text-xs text-emerald-200 font-medium truncate tabular-nums">
                Santri: <strong className="text-white">{raport.nama_lengkap}</strong> (NIS: {raport.nis || '-'})
              </p>
            </div>
          </div>

          <IconButton
            icon={<X className="w-5 h-5" />}
            label="Tutup Jendela"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-white/80 hover:text-white hover:bg-white/10 shrink-0"
          />
        </div>

        {/* TAB SWITCHER: NILAI MAPEL vs ANALISA EDUKATIF & SARAN PEMBINAAN */}
        <div className="px-4 sm:px-6 py-2.5 bg-emerald-50/80 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div role="tablist" aria-label="Tab Edit Raport" className="ui-tabs !p-1">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'nilai'}
              onClick={() => setActiveTab('nilai')}
              className={`ui-tab cursor-pointer tabular-nums ${
                activeTab === 'nilai' ? 'ui-tab-active' : 'ui-tab-inactive'
              }`}
            >
              <Calculator className="w-3.5 h-3.5 shrink-0" />
              <span>Nilai Mapel ({items.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'analisa'}
              onClick={() => setActiveTab('analisa')}
              className={`ui-tab cursor-pointer ${
                activeTab === 'analisa' ? 'ui-tab-active' : 'ui-tab-inactive'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Analisa AI</span>
              <span className="hidden sm:inline">Analisa Edukatif &amp; Saran</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'ocr'}
              onClick={() => setActiveTab('ocr')}
              className={`ui-tab cursor-pointer ${
                activeTab === 'ocr' ? 'ui-tab-active' : 'ui-tab-inactive'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5 shrink-0" />
              <span>Scan OCR</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs tabular-nums">
            <span>Total: <strong className="text-emerald-950">{totalNilai}</strong></span>
            <span>
              Rata-rata:{' '}
              <strong className="text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-200">
                {rataRata}
              </strong>
            </span>
          </div>
        </div>

        {/* BODY */}
        <div className="ui-modal-body space-y-4">
          {activeTab === 'ocr' ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                <p className="text-xs text-emerald-950 font-medium">
                  Unggah foto buku raport atau file PDF untuk mengisi otomatis nilai Semester <strong>{raport.semester} TA {raport.tahun_ajaran}</strong> ({raport.nama_lengkap}).
                </p>
                <IconButton
                  icon={<KeyRound className="w-4 h-4" />}
                  label="Atur API Key Gemini AI"
                  variant="amber"
                  size="sm"
                  onClick={() => setShowOcrApiKeyBox(p => !p)}
                />
              </div>

              {showOcrApiKeyBox && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <input
                    type="password"
                    value={ocrApiKeyInput}
                    onChange={e => setOcrApiKeyInput(e.target.value)}
                    placeholder="Masukkan API Key Gemini AI (AIzaSy...)"
                    className="flex-1 text-xs px-3 py-2 rounded-xl border border-amber-300 bg-white outline-none font-mono"
                  />
                  <IconButton
                    icon={<Save className="w-4 h-4" />}
                    label="Simpan API Key Gemini"
                    variant="emerald"
                    size="sm"
                    onClick={() => {
                      setGeminiApiKey(ocrApiKeyInput);
                      setShowOcrApiKeyBox(false);
                      showToast('API Key Gemini tersimpan.', 'success');
                    }}
                  />
                </div>
              )}

              <div className="bg-slate-50 border-2 border-dashed border-emerald-300 rounded-2xl p-4 space-y-3">
                <input
                  ref={ocrFileRef}
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  className="hidden"
                  onChange={e => {
                    handleOcrFilesPicked(e.target.files);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={ocrCameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={e => {
                    handleOcrFilesPicked(e.target.files);
                    e.target.value = '';
                  }}
                />

                {ocrPreviews.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {ocrPreviews.map((p, idx) => (
                      <div key={idx} className="relative rounded-xl border border-slate-200 bg-white p-1.5">
                        {p.isPdf ? (
                          <div className="h-40 flex flex-col items-center justify-center bg-rose-50 rounded-lg text-rose-700 gap-1">
                            <FileText className="w-7 h-7" />
                            <span className="text-[11px] font-bold truncate max-w-full px-2">{p.name}</span>
                          </div>
                        ) : (
                          <img src={p.url} alt={`Raport ${idx + 1}`} className="h-40 w-full object-contain rounded-lg bg-slate-100" />
                        )}
                        <div className="absolute top-2 right-2">
                          <IconButton
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            label={`Hapus ${p.name}`}
                            variant="rose"
                            size="sm"
                            onClick={() => {
                              URL.revokeObjectURL(p.url);
                              setOcrFiles(prev => prev.filter((_, i) => i !== idx));
                              setOcrPreviews(prev => prev.filter((_, i) => i !== idx));
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-6 text-center space-y-1.5">
                    <ScanLine className="w-8 h-8 text-emerald-700 mx-auto" />
                    <p className="text-xs font-bold text-slate-800">Pilih Foto Buku Raport atau Berkas PDF</p>
                    <p className="text-[11px] text-slate-500">
                      Otomatis membaca angka Latin maupun Arab-Hindi (٠-٩) serta mencocokkan kolom Semester {raport.semester}.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2">
                  <IconButton
                    icon={<Upload className="w-4 h-4" />}
                    label="Pilih Foto atau PDF Raport"
                    variant="sky"
                    size="md"
                    onClick={() => ocrFileRef.current?.click()}
                  />
                  <IconButton
                    icon={<Camera className="w-4 h-4" />}
                    label="Ambil Foto Raport dari Kamera"
                    variant="dark"
                    size="md"
                    onClick={() => ocrCameraRef.current?.click()}
                  />
                  <IconButton
                    icon={ocrScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    label={ocrScanning ? 'Sedang Memindai OCR...' : 'Scan OCR & Isi Otomatis Nilai Raport'}
                    variant="gradient-amber"
                    size="md"
                    disabled={ocrFiles.length === 0 || ocrScanning}
                    onClick={handleRunInlineOcr}
                  />
                </div>

                {ocrScanning && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                    <span>Memindai foto raport dengan Gemini Vision...</span>
                  </div>
                )}
                {ocrError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{ocrError}</span>
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'nilai' ? (
            <>
              {/* PENGATURAN PERINGKAT KELAS (BISA DIEDIT MANUAL) */}
              <div className="bg-amber-50/70 border border-amber-200/90 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-amber-950">Peringkat Kelas (Bisa Diedit Manual)</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        manualPeringkatState
                          ? 'bg-amber-200/80 text-amber-950 border-amber-400'
                          : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      }`}>
                        {manualPeringkatState ? 'Dikunci Manual' : 'Otomatis dari Rata-rata'}
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-900/85 mt-0.5">
                      Ubah angka peringkat jika mempertimbangkan kehadiran/kedisiplinan. Peringkat manual tidak tertimpa urutan otomatis.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold text-slate-700 whitespace-nowrap" htmlFor="raport-rank-input">
                      Rank #
                    </label>
                    <input
                      id="raport-rank-input"
                      type="number"
                      min={1}
                      max={999}
                      value={peringkatState || ''}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setPeringkatState(Number.isFinite(val) && val > 0 ? val : 0);
                        setManualPeringkatState(Number.isFinite(val) && val > 0);
                      }}
                      className="w-16 text-center font-black text-sm py-1.5 px-2 bg-white border border-amber-300 rounded-xl focus:ring-2 focus:ring-amber-500 text-amber-950 outline-none tabular-nums"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold text-slate-700 whitespace-nowrap" htmlFor="raport-total-santri-input">
                      dari
                    </label>
                    <input
                      id="raport-total-santri-input"
                      type="number"
                      min={1}
                      max={999}
                      value={totalSantriKelasState || ''}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setTotalSantriKelasState(Number.isFinite(val) && val > 0 ? val : 0);
                      }}
                      className="w-16 text-center font-bold text-sm py-1.5 px-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 text-slate-800 outline-none tabular-nums"
                    />
                  </div>
                  {manualPeringkatState && (
                    <IconButton
                      icon={<RotateCcw className="w-4 h-4" />}
                      label="Kembalikan Peringkat ke Mode Otomatis"
                      variant="gray"
                      size="sm"
                      onClick={() => setManualPeringkatState(false)}
                    />
                  )}
                </div>
              </div>

              {/* MOBILE CARDS NILAI MAPEL (< sm) */}
              <div className="sm:hidden space-y-2.5">
                {items.map((item, idx) => (
                  <div key={item.mapel_id} className="ui-card p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="text-xs font-extrabold text-slate-900 block truncate">
                          <span className="text-slate-400 mr-1 tabular-nums">{idx + 1}.</span>
                          {item.nama_id}
                        </strong>
                      </div>
                      <IconButton
                        icon={<Trash2 className="w-4 h-4" />}
                        label="Hapus Mapel"
                        variant="ghost"
                        size="sm"
                        iconOnly={true}
                        onClick={() => handleRemoveSubject(idx)}
                        className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 shrink-0"
                      />
                    </div>
                    <input
                      type="text"
                      dir="rtl"
                      value={item.nama_ar}
                      onChange={(e) => handleArabicNameChange(idx, e.target.value)}
                      aria-label={`Nama Arab ${item.nama_id}`}
                      className="ui-input text-right font-serif !text-sm font-bold text-emerald-950 !py-1.5"
                    />
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-500">Nilai:</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          value={item.nilai_angka}
                          onChange={(e) => handleScoreChange(idx, e.target.value)}
                          aria-label={`Nilai ${item.nama_id}`}
                          className="w-20 text-center font-extrabold text-sm py-1.5 px-2 bg-emerald-50/60 border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white text-emerald-950 outline-none tabular-nums"
                        />
                      </div>
                      <span dir="rtl" className={`inline-block px-2 py-1 rounded-lg font-serif font-bold text-xs ${
                        item.nilai_angka < activeKkm ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                        item.nilai_angka >= 90 ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                        item.nilai_angka >= 80 ? 'bg-teal-100 text-teal-800 border border-teal-300' :
                        item.nilai_angka >= 70 ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                        'bg-amber-100 text-amber-800 border border-amber-300'
                      }`}>
                        {getPredikatRaport(item.nilai_angka, activeKkm).ar}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* DESKTOP TABLE NILAI MAPEL (>= sm) */}
              <div className="hidden sm:block ui-table-wrap">
                <table className="ui-table min-w-[620px]">
                  <thead>
                    <tr>
                      <th className="text-center w-10">No</th>
                      <th>Nama Pelajaran</th>
                      <th className="text-right font-serif text-sm text-emerald-950" dir="rtl">
                        المادة الدراسية (Mapel Arab)
                      </th>
                      <th className="text-center w-24">Nilai</th>
                      <th className="text-center w-24 font-serif" dir="rtl">التقدير</th>
                      <th className="text-right font-serif text-slate-600 hidden md:table-cell" dir="rtl">
                        الدرجة بالحروف
                      </th>
                      <th className="text-center w-12">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {items.map((item, idx) => (
                      <tr key={item.mapel_id} className="hover:bg-emerald-50/30 transition-colors">
                        <td className="text-center font-bold text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="font-medium text-slate-800">{item.nama_id}</td>
                        <td>
                          <input
                            type="text"
                            dir="rtl"
                            value={item.nama_ar}
                            onChange={(e) => handleArabicNameChange(idx, e.target.value)}
                            title="Klik untuk memeriksa atau menyempurnakan terjemahan Bahasa Arab mata pelajaran"
                            className="w-full text-right font-serif text-sm sm:text-base font-bold text-emerald-950 bg-transparent hover:bg-emerald-50/70 focus:bg-white border border-transparent hover:border-emerald-200 focus:border-emerald-500 rounded-lg px-2 py-1 outline-none transition"
                          />
                        </td>
                        <td className="text-center">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            value={item.nilai_angka}
                            onChange={(e) => handleScoreChange(idx, e.target.value)}
                            className="w-20 text-center font-extrabold text-sm py-1.5 px-2 bg-emerald-50/60 border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white text-emerald-950 transition-all outline-none tabular-nums"
                          />
                        </td>
                        <td className="text-center" dir="rtl">
                          <span className={`inline-block px-2 py-1 rounded-lg font-serif font-bold text-xs ${
                            item.nilai_angka < activeKkm ? 'bg-rose-100 text-rose-800 border border-rose-300' :
                            item.nilai_angka >= 90 ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                            item.nilai_angka >= 80 ? 'bg-teal-100 text-teal-800 border border-teal-300' :
                            item.nilai_angka >= 70 ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                            'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}>
                            {getPredikatRaport(item.nilai_angka, activeKkm).ar}
                          </span>
                        </td>
                        <td className="text-right font-serif text-xs text-slate-600 hidden md:table-cell" dir="rtl">
                          {item.nilai_huruf_ar}
                        </td>
                        <td className="text-center">
                          <IconButton
                            icon={<Trash2 className="w-4 h-4" />}
                            label="Hapus Mapel"
                            variant="ghost"
                            size="sm"
                            iconOnly={true}
                            onClick={() => handleRemoveSubject(idx)}
                            className="text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* FORM TAMBAH MAPEL BARU */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-emerald-700" /> Tambah Mata Pelajaran Baru
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="ui-label">
                      Nama Indonesia (cth: Tafsir Al-Qur'an)
                    </label>
                    <input
                      type="text"
                      placeholder="Nama Mapel Bahasa Indonesia"
                      value={newNamaId}
                      onChange={(e) => setNewNamaId(e.target.value)}
                      className="ui-input"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="ui-label">
                      Nama Arab (cth: التَّفْسِيْرُ)
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      placeholder="اسم المادة بالعربية"
                      value={newNamaAr}
                      onChange={(e) => setNewNamaAr(e.target.value)}
                      className="ui-input text-right font-serif"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <IconButton
                      icon={<Plus className="w-4 h-4" />}
                      label="Tambah Mapel"
                      variant="emerald"
                      onClick={handleAddSubject}
                      disabled={!newNamaAr.trim() || !newNamaId.trim()}
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* TAB 2: ANALISA EDUKATIF & SARAN PEMBINAAN */
            <div className="space-y-4">
              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-amber-950 font-medium flex-1">
                  Edit seluruh narasi <strong>Analisa Edukatif &amp; Saran Pembinaan</strong> yang akan dicetak pada lembar Raport Semester.
                </p>
                <IconButton
                  icon={<RefreshCw className={`w-4 h-4 ${isGeneratingAi ? 'animate-spin' : ''}`} />}
                  label={isGeneratingAi ? 'Menghasilkan Analisa AI...' : 'Generate Ulang Narasi dengan AI'}
                  variant="amber"
                  size="sm"
                  disabled={isGeneratingAi}
                  onClick={handleRegenerateAi}
                />
              </div>

              {/* NAMA ARAB SANTRI */}
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-extrabold text-emerald-950 uppercase tracking-wide">
                    Nama Bahasa Arab Santri (Dicantumkan di Raport)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={namaArabVerified}
                      onChange={(e) => setNamaArabVerified(e.target.checked)}
                      className="w-4 h-4 accent-emerald-700"
                    />
                    Sudah Diperiksa &amp; Benar
                  </label>
                </div>
                <input
                  type="text"
                  dir="rtl"
                  value={namaArab}
                  onChange={(e) => setNamaArab(e.target.value)}
                  className="w-full text-right font-serif text-base font-bold text-emerald-950 px-3 py-2 bg-white border border-emerald-300 rounded-xl outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              {/* 1. ANALISA AKADEMIK */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-700" /> 1. Analisa Capaian Akademik &amp; KBM
                </label>
                <textarea
                  rows={3}
                  value={aiReview.analisa_akademik}
                  onChange={(e) => setAiReview({ ...aiReview, analisa_akademik: e.target.value })}
                  className="w-full text-xs sm:text-sm p-3 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 outline-none leading-relaxed"
                />
              </div>

              {/* 2. EVALUASI KEDISIPLINAN */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700" /> 2. Evaluasi Kedisiplinan &amp; Keaktifan di Pondok
                </label>
                <textarea
                  rows={3}
                  value={aiReview.evaluasi_kedisiplinan}
                  onChange={(e) => setAiReview({ ...aiReview, evaluasi_kedisiplinan: e.target.value })}
                  className="w-full text-xs sm:text-sm p-3 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 outline-none leading-relaxed"
                />
              </div>

              {/* 3. MASUKAN SANTRI */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                  <HeartHandshake className="w-4 h-4 text-amber-700" /> 3. Masukan &amp; Motivasi Khusus untuk Santri
                </label>
                <textarea
                  rows={3}
                  value={aiReview.masukan_santri}
                  onChange={(e) => setAiReview({ ...aiReview, masukan_santri: e.target.value })}
                  className="w-full text-xs sm:text-sm p-3 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 outline-none leading-relaxed"
                />
              </div>

              {/* 4. SARAN ORANG TUA */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-700" /> 4. Panduan &amp; Saran Sinergi untuk Orang Tua / Wali
                </label>
                <textarea
                  rows={3}
                  value={aiReview.saran_orangtua}
                  onChange={(e) => setAiReview({ ...aiReview, saran_orangtua: e.target.value })}
                  className="w-full text-xs sm:text-sm p-3 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 outline-none leading-relaxed"
                />
              </div>

              {/* 5. CATATAN WALI KELAS */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-800" /> 5. Catatan Tambahan Wali Kelas
                </label>
                <textarea
                  rows={2}
                  value={aiReview.catatan_wali_kelas || ''}
                  onChange={(e) => setAiReview({ ...aiReview, catatan_wali_kelas: e.target.value })}
                  className="w-full text-xs sm:text-sm p-3 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 outline-none leading-relaxed"
                />
              </div>

              {/* KEPUTUSAN KENAIKAN KELAS (KHUSUS GENAP) */}
              {raport.semester === 'Genap' && (
                <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3.5 space-y-2.5">
                  <label className="text-xs font-extrabold text-sky-950 uppercase tracking-wide block">
                    Keputusan Kenaikan Kelas (Semester Genap)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={keputusanStatus}
                      onChange={(e) => {
                        const st = e.target.value as KeputusanKenaikan['status'];
                        setKeputusanStatus(st);
                        if (st === 'naik' || st === 'lulus') setKeputusanKelasTujuan(nextClassInfo.kelasNaik);
                        else if (st === 'tinggal') setKeputusanKelasTujuan(nextClassInfo.kelasTinggal);
                      }}
                      className="text-xs sm:text-sm font-bold py-2 px-3 bg-white border border-sky-300 rounded-xl outline-none"
                    >
                      <option value="">-- Pilih Keputusan Kenaikan --</option>
                      <option value="naik">Naik ke {nextClassInfo.kelasNaik}</option>
                      <option value="tinggal">Tinggal di {nextClassInfo.kelasTinggal}</option>
                      {nextClassInfo.isTingkatAkhir && <option value="lulus">Lulus ({nextClassInfo.kelasNaik})</option>}
                    </select>
                    <input
                      type="text"
                      value={keputusanKelasTujuan}
                      onChange={(e) => setKeputusanKelasTujuan(e.target.value)}
                      placeholder={nextClassInfo.kelasNaik}
                      className="text-xs sm:text-sm py-2 px-3 bg-white border border-sky-300 rounded-xl outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={keputusanCatatan}
                    onChange={(e) => setKeputusanCatatan(e.target.value)}
                    placeholder="Catatan keputusan rapat (opsional)..."
                    className="w-full text-xs py-2 px-3 bg-white border border-sky-200 rounded-xl outline-none"
                  />
                </div>
              )}

              {/* IDENTITAS PENGESAH & STATUS */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="ui-label">Nama Wali Kelas</label>
                  <input
                    type="text"
                    value={waliKelasNama}
                    onChange={(e) => setWaliKelasNama(e.target.value)}
                    placeholder="Nama Wali Kelas (otomatis jika sudah ditetapkan)"
                    className="ui-input !text-xs sm:!text-sm"
                  />
                </div>
                <div>
                  <label className="ui-label">Status Tinjauan</label>
                  <select
                    value={aiReview.status_tinjauan}
                    onChange={(e) => setAiReview({ ...aiReview, status_tinjauan: e.target.value as AiReviewSection['status_tinjauan'] })}
                    className="ui-input !text-xs sm:!text-sm font-bold"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Ditinjau">Ditinjau Wali Kelas</option>
                    <option value="Disetujui">Disetujui &amp; Siap Cetak</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER ACTIONS */}
        <div className="ui-modal-footer !justify-between">
          <div className="flex items-center gap-2">
            {savedSuccess ? (
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 bg-emerald-100 px-3 py-1.5 rounded-xl border border-emerald-300">
                <Check className="w-4 h-4 text-emerald-600" /> Perubahan Raport Tersimpan!
              </span>
            ) : (
              <span className="text-xs text-slate-500 hidden sm:inline">
                Simpan untuk menerapkan perubahan Nilai &amp; Analisa Edukatif sekaligus
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              icon={<X className="w-4 h-4" />}
              label="Batal"
              variant="gray"
              onClick={onClose}
              disabled={saving}
            />
            <IconButton
              icon={<Save className="w-4 h-4" />}
              label={saving ? 'Menyimpan...' : 'Simpan Nilai & Analisa Raport'}
              variant="emerald"
              onClick={handleSave}
              disabled={saving}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
