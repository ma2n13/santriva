import { useState, useEffect } from 'react';
import {
  X, Plus, Trash2, Save, Calculator, Check, Sparkles,
  BookOpen, ShieldCheck, HeartHandshake, Users, UserCheck, RefreshCw
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import type {
  RaportSemesterRecord,
  NilaiMapelItem,
  AiReviewSection,
  KeputusanKenaikan
} from '../../types/raport';
import {
  getPredikatRaport,
  scoreToArabicWords
} from '../../data/initialRaportData';
import {
  updateRaportRecord,
  generateRaportAiAnalysis
} from '../../services/raportService';
import {
  getArabicSubjectName,
  saveMapelArabicOverride,
  getSantriArabicName,
  getNextClassSuggestion
} from '../../services/academicSettingsService';

interface Props {
  raport: RaportSemesterRecord;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updated: RaportSemesterRecord) => void;
  initialTab?: 'nilai' | 'analisa';
}

export function RaportNilaiModal({ raport, isOpen, onClose, onSaved, initialTab = 'nilai' }: Props) {
  const [activeTab, setActiveTab] = useState<'nilai' | 'analisa'>(initialTab);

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
  const [waliKelasNama, setWaliKelasNama] = useState(raport?.wali_kelas_nama || 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.');
  const [waliKelasNip, setWaliKelasNip] = useState(raport?.wali_kelas_nip || '19840212 201201 1 003');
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
    setWaliKelasNama(raport.wali_kelas_nama || 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.');
    setWaliKelasNip(raport.wali_kelas_nip || '19840212 201201 1 003');
    setNamaArab(raport.nama_arab || getSantriArabicName(raport.santri_id, raport.nama_lengkap).nama_arab);
    setNamaArabVerified(Boolean(raport.nama_arab_verified));
    const sug = getNextClassSuggestion(raport.kelas);
    setKeputusanStatus(raport.keputusan_kenaikan?.status || '');
    setKeputusanKelasTujuan(
      raport.keputusan_kenaikan?.kelas_tujuan ||
        (raport.keputusan_kenaikan?.status === 'tinggal' ? sug.kelasTinggal : sug.kelasNaik)
    );
    setKeputusanCatatan(raport.keputusan_kenaikan?.catatan || '');
  }, [isOpen, raport, initialTab]);

  if (!isOpen) return null;

  const handleArabicNameChange = (index: number, newAr: string) => {
    const updated = [...items];
    updated[index] = { ...updated[index], nama_ar: newAr };
    setItems(updated);
    if (updated[index].nama_id && newAr.trim()) {
      saveMapelArabicOverride(updated[index].nama_id, newAr);
    }
  };

  const handleScoreChange = (index: number, valStr: string) => {
    let score = parseFloat(valStr);
    if (isNaN(score)) score = 0;
    if (score < 0) score = 0;
    if (score > 100) score = 100;

    const pred = getPredikatRaport(score);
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
    const rata = items.length > 0 ? Number((total / items.length).toFixed(1)) : 0;

    const updatedRecord: RaportSemesterRecord = {
      ...raport,
      nama_arab: namaArab.trim(),
      nama_arab_verified: namaArabVerified,
      nilai_items: items,
      total_nilai: total,
      rata_rata: rata,
      ai_review: {
        ...aiReview,
        ditinjau_oleh: waliKelasNama,
        ditinjau_at: new Date().toISOString()
      },
      wali_kelas_nama: waliKelasNama,
      wali_kelas_nip: waliKelasNip,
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
  const rataRata = items.length > 0 ? (totalNilai / items.length).toFixed(1) : '0';

  return (
    <div className="ui-overlay overflow-y-auto" onClick={onClose}>
      <div
        className="ui-modal w-full max-w-4xl flex flex-col max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER MODAL */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Calculator className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-sm sm:text-lg truncate">Edit Nilai &amp; Analisa Edukatif Raport</h3>
                <span className="text-[11px] bg-amber-400/20 text-amber-200 px-2 py-0.5 rounded-full border border-amber-400/30">
                  {raport.kelas} - {raport.semester}
                </span>
              </div>
              <p className="text-xs text-emerald-200 font-medium truncate">
                Santri: <strong className="text-white">{raport.nama_lengkap}</strong> (NIS: {raport.nis || '-'})
              </p>
            </div>
          </div>

          <IconButton
            icon={<X className="w-5 h-5" />}
            label="Tutup Jendela"
            variant="ghost"
            onClick={onClose}
            className="text-white/80 hover:text-white hover:bg-white/10"
          />
        </div>

        {/* TAB SWITCHER: NILAI MAPEL vs ANALISA EDUKATIF & SARAN PEMBINAAN */}
        <div className="px-4 sm:px-6 py-2.5 bg-emerald-50/80 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="bg-white p-1 rounded-xl border border-emerald-200/80 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('nilai')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                activeTab === 'nilai'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-emerald-950'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Nilai Mapel ({items.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analisa')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                activeTab === 'analisa'
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-emerald-950'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Analisa Edukatif &amp; Saran Pembinaan</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs">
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
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {activeTab === 'nilai' ? (
            <>
              <div className="border border-slate-200 rounded-2xl overflow-hidden overflow-x-auto shadow-xs">
                <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[620px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold">
                    <tr>
                      <th className="py-3 px-3 text-center w-10">No</th>
                      <th className="py-3 px-3">Nama Pelajaran</th>
                      <th className="py-3 px-3 text-right font-serif text-sm text-emerald-950" dir="rtl">
                        المادة الدراسية (Mapel Arab)
                      </th>
                      <th className="py-3 px-3 text-center w-24">Nilai</th>
                      <th className="py-3 px-3 text-center w-24 font-serif" dir="rtl">التقدير</th>
                      <th className="py-3 px-3 text-right font-serif text-slate-600 hidden md:table-cell" dir="rtl">
                        الدرجة بالحروف
                      </th>
                      <th className="py-3 px-3 text-center w-12">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {items.map((item, idx) => (
                      <tr key={item.mapel_id} className="hover:bg-emerald-50/30 transition-colors">
                        <td className="py-2 px-3 text-center font-bold text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 font-medium text-slate-800">{item.nama_id}</td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            dir="rtl"
                            value={item.nama_ar}
                            onChange={(e) => handleArabicNameChange(idx, e.target.value)}
                            title="Klik untuk memeriksa atau menyempurnakan terjemahan Bahasa Arab mata pelajaran"
                            className="w-full text-right font-serif text-sm sm:text-base font-bold text-emerald-950 bg-transparent hover:bg-emerald-50/70 focus:bg-white border border-transparent hover:border-emerald-200 focus:border-emerald-500 rounded-lg px-2 py-1 outline-none transition"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            value={item.nilai_angka}
                            onChange={(e) => handleScoreChange(idx, e.target.value)}
                            className="w-20 text-center font-extrabold text-sm py-1.5 px-2 bg-emerald-50/60 border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:bg-white text-emerald-950 transition-all outline-hidden"
                          />
                        </td>
                        <td className="py-2 px-3 text-center" dir="rtl">
                          <span className={`inline-block px-2 py-1 rounded-lg font-serif font-bold text-xs ${
                            item.nilai_angka >= 90 ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                            item.nilai_angka >= 80 ? 'bg-teal-100 text-teal-800 border border-teal-300' :
                            item.nilai_angka >= 70 ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                            item.nilai_angka >= 60 ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                            'bg-rose-100 text-rose-800 border border-rose-300'
                          }`}>
                            {item.predikat_ar}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-serif text-xs text-slate-600 hidden md:table-cell" dir="rtl">
                          {item.nilai_huruf_ar}
                        </td>
                        <td className="py-2 px-3 text-center">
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
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-emerald-700" /> Tambah Mata Pelajaran Baru
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nama Indonesia (cth: Tafsir Al-Qur'an)
                    </label>
                    <input
                      type="text"
                      placeholder="Nama Mapel Bahasa Indonesia"
                      value={newNamaId}
                      onChange={(e) => setNewNamaId(e.target.value)}
                      className="w-full text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-hidden"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nama Arab (cth: التَّفْسِيْرُ)
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      placeholder="اسم المادة بالعربية"
                      value={newNamaAr}
                      onChange={(e) => setNewNamaAr(e.target.value)}
                      className="w-full text-right font-serif text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-hidden"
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
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Nama Wali Kelas</label>
                  <input
                    type="text"
                    value={waliKelasNama}
                    onChange={(e) => setWaliKelasNama(e.target.value)}
                    className="w-full text-xs sm:text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">NIP / Kode Guru</label>
                  <input
                    type="text"
                    value={waliKelasNip}
                    onChange={(e) => setWaliKelasNip(e.target.value)}
                    className="w-full text-xs sm:text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status Tinjauan</label>
                  <select
                    value={aiReview.status_tinjauan}
                    onChange={(e) => setAiReview({ ...aiReview, status_tinjauan: e.target.value as AiReviewSection['status_tinjauan'] })}
                    className="w-full text-xs sm:text-sm font-bold py-2 px-3 bg-white border border-slate-300 rounded-xl outline-none"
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
        <div className="px-4 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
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
