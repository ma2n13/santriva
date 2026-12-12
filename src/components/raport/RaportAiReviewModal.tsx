import { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Bot,
  UserCheck,
  Save,
  CheckCircle2,
  RefreshCw,
  BookOpen,
  ShieldCheck,
  HeartHandshake,
  Users
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import type { RaportSemesterRecord, AiReviewSection } from '../../types/raport';
import {
  generateRaportAiAnalysis,
  updateRaportRecord
} from '../../services/raportService';
import {
  getSantriArabicName,
  getNextClassSuggestion
} from '../../services/academicSettingsService';
import type { KeputusanKenaikan } from '../../types/raport';

interface Props {
  raport: RaportSemesterRecord;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (updated: RaportSemesterRecord) => void;
}

export function RaportAiReviewModal({ raport, isOpen, onClose, onSaved }: Props) {
  const [aiReview, setAiReview] = useState<AiReviewSection>(() => ({
    ...(raport?.ai_review || {
      analisa_akademik: '',
      evaluasi_kedisiplinan: '',
      masukan_santri: '',
      saran_orangtua: '',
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
  const [isGenerating, setIsGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState(false);

  // Sinkronkan state ketika data raport berubah atau modal dibuka
  useEffect(() => {
    if (raport?.ai_review) {
      setAiReview({ ...raport.ai_review });
      setWaliKelasNama(raport.wali_kelas_nama || 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.');
      setWaliKelasNip(raport.wali_kelas_nip || '19840212 201201 1 003');
      setNamaArab(raport.nama_arab || getSantriArabicName(raport.santri_id, raport.nama_lengkap).nama_arab);
      setNamaArabVerified(Boolean(raport.nama_arab_verified));
      const suggestion = getNextClassSuggestion(raport.kelas);
      setKeputusanStatus(raport.keputusan_kenaikan?.status || '');
      setKeputusanKelasTujuan(
        raport.keputusan_kenaikan?.kelas_tujuan ||
          (raport.keputusan_kenaikan?.status === 'tinggal' ? suggestion.kelasTinggal : suggestion.kelasNaik)
      );
      setKeputusanCatatan(raport.keputusan_kenaikan?.catatan || '');
    }
  }, [raport]);

  if (!isOpen) return null;

  // Trigger AI Generator ulang
  const handleRegenerateAi = async () => {
    setIsGenerating(true);
    try {
      const generated = await generateRaportAiAnalysis({
        santri: {
          id: raport.santri_id,
          nama_lengkap: raport.nama_lengkap,
          kelas: raport.kelas
        },
        nilaiItems: raport.nilai_items,
        kbmSummary: raport.kbm_summary,
        pondokSummary: raport.pondok_summary,
        semester: raport.semester,
        tahunAjaran: raport.tahun_ajaran
      });

      setAiReview({
        ...generated,
        catatan_wali_kelas: aiReview.catatan_wali_kelas || generated.catatan_wali_kelas
      });
    } catch (e) {
      console.error('Error regenerate AI:', e);
      alert('Gagal menghasilkan analisa AI. Silakan coba kembali.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Simpan perubahan hasil review wali kelas
  const handleSave = async () => {
    setSaving(true);
    const updatedRecord: RaportSemesterRecord = {
      ...raport,
      nama_arab: namaArab.trim(),
      nama_arab_verified: namaArabVerified,
      keputusan_kenaikan: raport.semester === 'Genap'
        ? {
            status: keputusanStatus,
            kelas_tujuan: keputusanStatus === 'tinggal'
              ? nextClassInfo.kelasTinggal
              : keputusanKelasTujuan.trim() || nextClassInfo.kelasNaik,
            catatan: keputusanCatatan.trim()
          }
        : raport.keputusan_kenaikan,
      ai_review: {
        ...aiReview,
        ditinjau_oleh: waliKelasNama,
        ditinjau_at: new Date().toISOString()
      },
      wali_kelas_nama: waliKelasNama,
      wali_kelas_nip: waliKelasNip,
      status: aiReview.status_tinjauan === 'Disetujui' ? 'Final' : 'Ditinjau',
      updated_at: new Date().toISOString()
    };

    await updateRaportRecord(updatedRecord);
    setSaving(false);
    setSuccessMsg(true);
    setTimeout(() => {
      setSuccessMsg(false);
      onSaved(updatedRecord);
      onClose();
    }, 600);
  };

  return (
    <div className="ui-overlay overflow-y-auto">
      <div className="ui-modal w-full max-w-4xl flex flex-col">
        
        {/* HEADER MODAL */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base sm:text-lg">
                  Tinjauan Analisa AI &amp; Saran Wali Kelas
                </h3>
                <span className="text-xs bg-emerald-500/30 text-emerald-200 px-2.5 py-0.5 rounded-full border border-emerald-400/40">
                  {raport.kelas} - {raport.semester}
                </span>
              </div>
              <p className="text-xs text-emerald-200/90 font-medium">
                Santri: <strong className="text-white">{raport.nama_lengkap}</strong> | Rata-rata: <span className="text-amber-300 font-bold">{raport.rata_rata}</span>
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

        {/* SUMMARY BAR: INTEGRASI DATA SANTRI */}
        <div className="bg-emerald-50/80 border-b border-emerald-100 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white px-3 py-1 rounded-xl border border-emerald-200 shadow-2xs flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-slate-500">Akademik:</span>
              <strong className="text-emerald-950">Rata-rata {raport.rata_rata} (Rank #{raport.peringkat})</strong>
            </div>

            <div className="bg-white px-3 py-1 rounded-xl border border-emerald-200 shadow-2xs flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-teal-700" />
              <span className="text-slate-500">Kehadiran KBM:</span>
              <strong className="text-emerald-950">{raport.kbm_summary?.persentase || 100}% Hadir</strong>
            </div>

            <div className="bg-white px-3 py-1 rounded-xl border border-emerald-200 shadow-2xs flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-700" />
              <span className="text-slate-500">Disiplin Pondok:</span>
              <strong className="text-emerald-950">
                {raport.pondok_summary?.total_pelanggaran || 0} Catatan ({raport.pondok_summary?.predikat_disiplin_id || 'Tertib'})
              </strong>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              icon={<RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />}
              label={isGenerating ? 'Menghasilkan AI...' : 'Generate Ulang Analisa AI'}
              variant="gradient-amber"
              size="sm"
              onClick={handleRegenerateAi}
              disabled={isGenerating}
            />
          </div>
        </div>

        {/* MODAL BODY: EDITABLE REVIEW FORMS */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-3.5 flex items-start gap-3">
            <Bot className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 leading-relaxed">
              <p className="font-bold text-amber-950">Asisten Edukasi AI Terintegrasi</p>
              AI telah membaca rekapitulasi nilai mata pelajaran, persentase kehadiran KBM, serta riwayat takziran kegiatan santri. <strong>Wali kelas berhak meninjau, menyempurnakan, dan mengubah</strong> seluruh narasi penjelasan di bawah ini sebelum dicetak ke dalam format raport resmi.
            </div>
          </div>

          {/* SECTION 0: NAMA ARAB SANTRI (TASK 13) */}
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-emerald-950 uppercase tracking-wide">
                Rekomendasi Nama Santri dalam Bahasa Arab (Akan Tercetak di Raport)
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
              placeholder="اكتب اسم التلميذ بالعربية..."
              className="w-full text-right font-serif text-base font-bold text-emerald-950 px-3.5 py-2 bg-white border border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none"
            />
            <p className="text-[11px] text-emerald-800">
              Mohon Wali Kelas memeriksa ejaan Arab nama <strong>{raport.nama_lengkap}</strong> sebelum dicetak ke raport resmi.
            </p>
          </div>

          {/* SECTION 1: ANALISA AKADEMIK */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-700" /> 1. Analisa Capaian Akademik &amp; KBM (Bahasa Indonesia)
              </label>
              <span className="text-[11px] text-slate-500">Tercetak di Raport</span>
            </div>
            <textarea
              rows={3}
              value={aiReview.analisa_akademik}
              onChange={(e) => setAiReview({ ...aiReview, analisa_akademik: e.target.value })}
              placeholder="Deskripsikan capaian belajar, penguasaan kitab, dan keaktifan di kelas..."
              className="w-full text-xs sm:text-sm p-3.5 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none transition-all shadow-2xs leading-relaxed"
            />
          </div>

          {/* SECTION 2: EVALUASI KEDISIPLINAN PONDOK */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700" /> 2. Evaluasi Kedisiplinan &amp; Keaktifan Pondok (Data Takziran)
              </label>
              <span className="text-[11px] text-slate-500">Tercetak di Raport</span>
            </div>
            <textarea
              rows={3}
              value={aiReview.evaluasi_kedisiplinan}
              onChange={(e) => setAiReview({ ...aiReview, evaluasi_kedisiplinan: e.target.value })}
              placeholder="Deskripsikan kepatuhan sholat jamaah, kegiatan asrama, roan, dan penyelesaian takzir..."
              className="w-full text-xs sm:text-sm p-3.5 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none transition-all shadow-2xs leading-relaxed"
            />
          </div>

          {/* SECTION 3: MASUKAN KHUSUS UNTUK SANTRI */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4 text-amber-700" /> 3. Masukan &amp; Motivasi Khusus untuk Santri
              </label>
              <span className="text-[11px] text-slate-500">Tercetak di Raport</span>
            </div>
            <textarea
              rows={3}
              value={aiReview.masukan_santri}
              onChange={(e) => setAiReview({ ...aiReview, masukan_santri: e.target.value })}
              placeholder="Tuliskan nasihat, penguatan adab/akhlak, dan motivasi langsung kepada santri..."
              className="w-full text-xs sm:text-sm p-3.5 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none transition-all shadow-2xs leading-relaxed"
            />
          </div>

          {/* SECTION 4: SARAN UNTUK ORANG TUA / WALI */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-700" /> 4. Panduan &amp; Saran Sinergi untuk Orang Tua / Wali
              </label>
              <span className="text-[11px] text-slate-500">Tercetak di Raport</span>
            </div>
            <textarea
              rows={3}
              value={aiReview.saran_orangtua}
              onChange={(e) => setAiReview({ ...aiReview, saran_orangtua: e.target.value })}
              placeholder="Arahan bagi orang tua selama liburan: memantau shalat berjamaah, muraja'ah Al-Qur'an, dsb..."
              className="w-full text-xs sm:text-sm p-3.5 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none transition-all shadow-2xs leading-relaxed"
            />
          </div>

          {/* SECTION 5: CATATAN PENUTUP WALI KELAS */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-emerald-950 uppercase tracking-wide flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-800" /> 5. Catatan Khusus Wali Kelas
            </label>
            <textarea
              rows={2}
              value={aiReview.catatan_wali_kelas || ''}
              onChange={(e) => setAiReview({ ...aiReview, catatan_wali_kelas: e.target.value })}
              placeholder="Pesan personal wali kelas untuk santri..."
              className="w-full text-xs sm:text-sm p-3.5 bg-white border border-slate-300 rounded-2xl focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 outline-none transition-all shadow-2xs leading-relaxed"
            />
          </div>

          {/* SECTION 6: KEPUTUSAN KENAIKAN KELAS (KHUSUS SEMESTER GENAP - TASK 18) */}
          {raport.semester === 'Genap' && (
            <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-extrabold text-sky-950 uppercase tracking-wide">
                  Keputusan Kenaikan Kelas (Semester Genap)
                </label>
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-300">
                  Tercetak di Raport Genap
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Status Kenaikan
                  </label>
                  <select
                    value={keputusanStatus}
                    onChange={(e) => {
                      const st = e.target.value as KeputusanKenaikan['status'];
                      setKeputusanStatus(st);
                      if (st === 'naik') setKeputusanKelasTujuan(nextClassInfo.kelasNaik);
                      else if (st === 'tinggal') setKeputusanKelasTujuan(nextClassInfo.kelasTinggal);
                      else if (st === 'lulus') setKeputusanKelasTujuan(nextClassInfo.kelasNaik);
                    }}
                    className="w-full text-xs sm:text-sm font-bold py-2 px-3 bg-white border border-sky-300 rounded-xl focus:ring-2 focus:ring-sky-600 outline-none"
                  >
                    <option value="">-- Pilih Keputusan Kenaikan --</option>
                    <option value="naik">Naik ke {nextClassInfo.kelasNaik}</option>
                    <option value="tinggal">Tinggal di {nextClassInfo.kelasTinggal}</option>
                    {nextClassInfo.isTingkatAkhir && (
                      <option value="lulus">Lulus ({nextClassInfo.kelasNaik})</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kelas Tujuan / Keterangan
                  </label>
                  <input
                    type="text"
                    value={keputusanKelasTujuan}
                    onChange={(e) => setKeputusanKelasTujuan(e.target.value)}
                    placeholder={nextClassInfo.kelasNaik}
                    className="w-full text-xs sm:text-sm py-2 px-3 bg-white border border-sky-300 rounded-xl focus:ring-2 focus:ring-sky-600 outline-none"
                  />
                </div>
              </div>
              <input
                type="text"
                value={keputusanCatatan}
                onChange={(e) => setKeputusanCatatan(e.target.value)}
                placeholder="Catatan tambahan keputusan rapat (opsional)..."
                className="w-full text-xs py-2 px-3 bg-white border border-sky-200 rounded-xl focus:ring-2 focus:ring-sky-600 outline-none"
              />
            </div>
          )}

          {/* IDENTITAS PENGESAHAN WALI KELAS & STATUS TINJAUAN */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Nama Wali Kelas (Pengesah)
              </label>
              <input
                type="text"
                value={waliKelasNama}
                onChange={(e) => setWaliKelasNama(e.target.value)}
                className="w-full text-xs sm:text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                NIP / Kode Guru
              </label>
              <input
                type="text"
                value={waliKelasNip}
                onChange={(e) => setWaliKelasNip(e.target.value)}
                className="w-full text-xs sm:text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Status Tinjauan Raport
              </label>
              <select
                value={aiReview.status_tinjauan}
                onChange={(e) => setAiReview({ ...aiReview, status_tinjauan: e.target.value as AiReviewSection['status_tinjauan'] })}
                className="w-full text-xs sm:text-sm py-2 px-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none font-bold"
              >
                <option value="Draft">Draft (Masih dalam Penyesuaian)</option>
                <option value="Ditinjau">Ditinjau Wali Kelas</option>
                <option value="Disetujui">Disetujui &amp; Siap Cetak (Final)</option>
              </select>
            </div>
          </div>

        </div>

        {/* MODAL FOOTER */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            {successMsg ? (
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 bg-emerald-100 px-3 py-1.5 rounded-xl border border-emerald-300 ">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Hasil Tinjauan Berhasil Disimpan!
              </span>
            ) : (
              <span className="text-xs text-slate-500">
                Model: <strong>{aiReview.model_used || 'Gemini AI'}</strong>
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
              label={saving ? 'Menyimpan...' : 'Simpan Tinjauan Wali Kelas'}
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
