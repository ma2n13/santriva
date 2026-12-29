import { useState, useRef, useEffect } from 'react';
import { Printer, ArrowLeft, Edit3, FileText } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { IconButton } from '../common/IconButton';
import { supabase } from '../../lib/supabase';
import type { RaportSemesterRecord } from '../../types/raport';
import { MADRASAH_INFO, toArabicDigits, scoreToArabicWords, getPredikatRaport, formatRataRata } from '../../data/initialRaportData';
import { formatSantriName } from '../../utils/nameFormat';
import { formatDateLongID } from '../../utils/dateFormat';
import {
  getArabicSubjectName,
  formatArabicRanking,
  getKopImageForKelas,
  getJenjangFromKelas,
  getSantriArabicName,
  getSemesterPeriodConfig,
  syncSemesterConfigFromRemote,
  getActiveKkm,
  type SemesterPeriodConfig
} from '../../services/academicSettingsService';

export type PaperSizeOption = 'A4' | 'F4';

interface Props {
  raport?: RaportSemesterRecord;
  raports?: RaportSemesterRecord[];
  onBack: () => void;
  onEditAnalisa?: (raport: RaportSemesterRecord) => void;
}

const PAPER_DIMENSIONS: Record<PaperSizeOption, { widthMm: number; heightMm: number; label: string; cssSize: string }> = {
  A4: { widthMm: 210, heightMm: 297, label: 'A4 (210 × 297 mm)', cssSize: '210mm 297mm' },
  F4: { widthMm: 215, heightMm: 330, label: 'F4 / Folio (215 × 330 mm)', cssSize: '215mm 330mm' }
};

function formatPrintTimestamp(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy}, ${hh}:${min}`;
}

function escapeCssContent(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

interface SantriLatinMeta {
  tempat_lahir?: string | null;
  tanggal_lahir?: string | null;
  nama_ayah?: string | null;
  nama_ibu?: string | null;
  nama_wali?: string | null;
  pekerjaan_ayah?: string | null;
  pekerjaan_ibu?: string | null;
  alamat_jalan?: string | null;
  desa_kelurahan?: string | null;
  kecamatan?: string | null;
  kabupaten_kota?: string | null;
  provinsi?: string | null;
}

function buildLatinIdentity(raport: RaportSemesterRecord, meta?: SantriLatinMeta) {
  const tempat = raport.tempat_lahir || meta?.tempat_lahir || '';
  const tglRaw = raport.tanggal_lahir || meta?.tanggal_lahir || '';
  const tglFormatted = tglRaw ? formatDateLongID(tglRaw, { fallback: '' }) : '';
  const ttl = [tempat, tglFormatted].filter(Boolean).join(', ') || '-';

  const ortuParts: string[] = [];
  if (raport.nama_orangtua_wali) {
    ortuParts.push(raport.nama_orangtua_wali);
  } else {
    if (meta?.nama_ayah) ortuParts.push(meta.nama_ayah);
    if (meta?.nama_ibu && meta.nama_ibu !== meta.nama_ayah) ortuParts.push(meta.nama_ibu);
    if (ortuParts.length === 0 && meta?.nama_wali) ortuParts.push(meta.nama_wali);
  }
  const namaOrtu = ortuParts.filter(Boolean).join(' / ') || '-';

  const alamat =
    raport.alamat_lengkap ||
    [meta?.alamat_jalan, meta?.desa_kelurahan, meta?.kecamatan, meta?.kabupaten_kota, meta?.provinsi]
      .filter(v => v && String(v).trim() && String(v).trim() !== '-')
      .join(', ') ||
    '-';

  const pekerjaanParts: string[] = [];
  if (raport.pekerjaan_orangtua) {
    pekerjaanParts.push(raport.pekerjaan_orangtua);
  } else {
    if (meta?.pekerjaan_ayah) pekerjaanParts.push(meta.pekerjaan_ayah);
    if (meta?.pekerjaan_ibu && meta.pekerjaan_ibu !== meta.pekerjaan_ayah) pekerjaanParts.push(meta.pekerjaan_ibu);
  }
  const pekerjaan = pekerjaanParts.filter(Boolean).join(' / ') || '-';

  return { ttl, namaOrtu, alamat, pekerjaan };
}

function renderSingleRaportSheet(
  raport: RaportSemesterRecord,
  paperSize: PaperSizeOption,
  index: number,
  isLast: boolean,
  previewTimestamp: string,
  santriMetaMap: Record<string, SantriLatinMeta>,
  periodConfigMap: Record<string, SemesterPeriodConfig>
) {
  const formattedName = formatSantriName(raport.nama_lengkap);
  const arabicName =
    raport.nama_arab?.trim() || getSantriArabicName(raport.santri_id, formattedName).nama_arab || formattedName;
  const kopSrc = getKopImageForKelas(raport.kelas);
  const jenjang = getJenjangFromKelas(raport.kelas);
  const isPutri = (raport.kelas || '').toLowerCase().includes('putri') || (raport.kelas || '').toLowerCase().includes('b');
  const isGenap = raport.semester === 'Genap';

  const periodKey = `${raport.tahun_ajaran}_${raport.semester}`;
  const periodCfg = periodConfigMap[periodKey] || getSemesterPeriodConfig(raport.tahun_ajaran, raport.semester);
  const defaultKkm = getActiveKkm(undefined, raport.tahun_ajaran, raport.semester);
  const latinMeta = buildLatinIdentity(raport, santriMetaMap[raport.santri_id]);
  const hasBelowKkm = raport.nilai_items.some(
    item => item.nilai_angka < getActiveKkm(item.nama_id, raport.tahun_ajaran, raport.semester)
  );
  const isHistoricalOcr = Boolean(raport.is_historical || raport.input_source === 'ocr');
  const tanggalMasehi = isHistoricalOcr
    ? (raport.tanggal_raport_masehi || periodCfg.tanggal_raport_masehi)
    : (periodCfg.tanggal_raport_masehi || raport.tanggal_raport_masehi);
  const tanggalHijriRaw = isHistoricalOcr
    ? (raport.tanggal_raport_hijri || periodCfg.tanggal_raport_hijri)
    : (periodCfg.tanggal_raport_hijri || raport.tanggal_raport_hijri);
  const tanggalHijri = toArabicDigits(tanggalHijriRaw || '');

  const rankingArabic = formatArabicRanking(raport.peringkat, raport.total_santri_kelas || 1, isPutri);
  const paper = PAPER_DIMENSIONS[paperSize];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const raportPdfUrl = `${origin}/raport/pdf/${encodeURIComponent(raport.id)}`;
  const portalCode = raport.kode_unik?.trim() || raport.santri_id;
  const portalWaliUrl = `${origin}/s/${encodeURIComponent(portalCode)}`;

  const kenaikan = raport.keputusan_kenaikan;
  let kenaikanIdText = '';
  let kenaikanArText = '';
  if (isGenap && kenaikan?.status) {
    if (kenaikan.status === 'naik') {
      kenaikanIdText = `NAIK KE ${kenaikan.kelas_tujuan || 'KELAS BERIKUTNYA'}`;
      kenaikanArText = `نَاجِحٌ وَيُرَقَّى إِلَى ${kenaikan.kelas_tujuan || 'الفَصْلِ التَّالِي'}`;
    } else if (kenaikan.status === 'tinggal') {
      kenaikanIdText = `TINGGAL DI ${kenaikan.kelas_tujuan || raport.kelas}`;
      kenaikanArText = `يَبْقَى فِي ${kenaikan.kelas_tujuan || raport.kelas}`;
    } else if (kenaikan.status === 'lulus') {
      kenaikanIdText = `LULUS (${kenaikan.kelas_tujuan || jenjang})`;
      kenaikanArText = `نَاجِحٌ وَمُتَخَرِّجٌ`;
    }
  }

  return (
    <section
      key={raport.id}
      style={{
        width: `${paper.widthMm}mm`,
        minHeight: `${paper.heightMm - 28}mm`
      }}
      className={`raport-sheet raport-sheet-p-${index} mx-auto bg-white shadow-xl print:shadow-none px-8 py-7 sm:px-10 sm:py-8 print:px-0 print:py-0 relative rounded-xl print:rounded-none mb-8 print:mb-0 ${
        !isLast ? 'raport-page-break' : ''
      }`}
    >
      <div className="relative z-10">
        {/* ========================================== */}
        {/* KOP RESMI MTs / MA SESUAI JENJANG (TANPA GARIS BORDER LUAR) */}
        {/* ========================================== */}
        <div className="pb-3 mb-3.5 border-b-[2.5px] border-double border-emerald-950">
          <img
            src={kopSrc}
            alt={`Kop Resmi ${jenjang === 'MA' ? 'Madrasah Aliyah (MA)' : 'Madrasah Tsanawiyyah (MTs)'} Terpadu Daruttauhid`}
            className="w-full h-auto max-h-[34mm] object-contain mx-auto block"
          />
        </div>

        {/* ========================================== */}
        {/* JUDUL RAPORT DALAM BAHASA ARAB & INDONESIA */}
        {/* ========================================== */}
        <div className="text-center my-3">
          <h2 className="font-serif text-xl sm:text-2xl font-black text-emerald-950 tracking-wider leading-tight" dir="rtl">
            كَشْفُ دَرَجَاتِ التَّقْيِيْمِ الفَصْلِيِّ
          </h2>
          <p className="text-xs sm:text-[13px] font-bold text-slate-800 uppercase tracking-widest mt-1">
            LAPORAN HASIL PENILAIAN SEMESTER &amp; KEDISIPLINAN SANTRI ({jenjang})
          </p>
          {/* Urutan sesuai permintaan: Tahun Ajaran di kiri • Bahasa Arab di kanan */}
          <div className="inline-flex items-center justify-center gap-2 mt-1.5 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
            <span>Tahun Ajaran: {raport.tahun_ajaran} ({raport.semester})</span>
            <span>•</span>
            <span className="font-serif text-[13px]" dir="rtl">{raport.semester_ar}</span>
          </div>
        </div>

        {/* ========================================== */}
        {/* IDENTITAS SANTRI: LATIN RATA KIRI, ARAB RATA KANAN */}
        {/* ========================================== */}
        <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-xl px-4 py-3 my-3.5 text-[12.5px] leading-relaxed">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 items-start">
            {/* KOLOM KIRI: LATIN RATA KIRI */}
            <div className="space-y-1 text-left">
              <div className="flex items-baseline text-left">
                <span className="w-28 text-slate-600 font-medium shrink-0">Nama Santri</span>
                <span className="mr-1.5">:</span>
                <strong className="text-emerald-950 font-bold text-[13px]">{formattedName}</strong>
              </div>
              <div className="flex items-baseline text-left">
                <span className="w-28 text-slate-600 font-medium shrink-0">NIS / NISN</span>
                <span className="mr-1.5">:</span>
                <span className="font-mono text-slate-800 font-semibold text-[12px]">{raport.nis || '-'} / {raport.nisn || '-'}</span>
              </div>
              <div className="flex items-baseline text-left">
                <span className="w-28 text-slate-600 font-medium shrink-0">Kelas / Jenjang</span>
                <span className="mr-1.5">:</span>
                <span className="text-slate-800 font-semibold">{raport.kelas} ({jenjang})</span>
              </div>
            </div>

            {/* KOLOM KANAN: ARAB RATA KANAN */}
            <div className="space-y-1 text-right font-serif" dir="rtl">
              <div className="flex items-baseline justify-start text-right">
                <span className="text-slate-600 ml-2 font-serif text-[13px] shrink-0">اسم {isPutri ? 'التلميذة' : 'التلميذ'} :</span>
                <strong className="text-emerald-950 font-bold text-[15px]">{arabicName}</strong>
              </div>
              <div className="flex items-baseline justify-start text-right">
                <span className="text-slate-600 ml-2 font-serif text-[13px] shrink-0">الفصل / العام :</span>
                <span className="text-slate-800 font-bold text-[13.5px]">{raport.kelas} / {toArabicDigits(raport.tahun_ajaran)}</span>
              </div>
              <div className="flex items-baseline justify-start text-right">
                <span className="text-slate-600 ml-2 font-serif text-[13px] shrink-0">الفصل الدراسي :</span>
                <span className="text-emerald-900 font-bold text-[13.5px]">{raport.semester_ar}</span>
              </div>
            </div>
          </div>

          {/* DATA IDENTITAS SANTRI LENGKAP (TULISAN LATIN) + PERINGATAN VERIFIKASI ORANG TUA/WALI */}
          {/* Kolom 1: Tempat Tanggal Lahir (atas) -> Alamat (bawah) | Kolom 2: Nama Orang Tua/Wali (atas) -> Pekerjaan (bawah) */}
          <div className="mt-2.5 pt-2.5 border-t border-emerald-200/80 grid grid-cols-2 gap-x-6 items-start text-[11.5px] text-left">
            <div className="space-y-1 text-left">
              <div className="flex items-baseline">
                <span className="w-32 text-slate-600 font-medium shrink-0">Tempat, Tgl Lahir</span>
                <span className="mr-1.5">:</span>
                <span className="text-slate-900 font-semibold">{latinMeta.ttl}</span>
              </div>
              <div className="flex items-baseline">
                <span className="w-32 text-slate-600 font-medium shrink-0">Alamat</span>
                <span className="mr-1.5">:</span>
                <span className="text-slate-900 font-semibold">{latinMeta.alamat}</span>
              </div>
            </div>
            <div className="space-y-1 text-left">
              <div className="flex items-baseline">
                <span className="w-32 text-slate-600 font-medium shrink-0">Nama Orang Tua/Wali</span>
                <span className="mr-1.5">:</span>
                <span className="text-slate-900 font-semibold">{latinMeta.namaOrtu}</span>
              </div>
              <div className="flex items-baseline">
                <span className="w-32 text-slate-600 font-medium shrink-0">Pekerjaan</span>
                <span className="mr-1.5">:</span>
                <span className="text-slate-900 font-semibold">{latinMeta.pekerjaan}</span>
              </div>
            </div>
          </div>
          <p className="mt-2 pt-1.5 border-t border-dashed border-emerald-200/80 text-[10px] text-amber-900 font-medium italic text-left leading-snug">
            Perhatian Orang Tua/Wali Santri: Mohon periksa kembali data identitas santri di atas. Apabila terdapat data yang kurang tepat, harap segera menghubungi Wali Kelas agar dapat segera diperbarui.
          </p>
        </div>

        {/* ========================================== */}
        {/* BAGIAN 1: TABEL NILAI 2 BAHASA (JUDUL DI TENGAH, TANPA KKM) */}
        {/* ========================================== */}
        <div className="my-4">
          <h3 className="font-serif text-[15px] font-black text-emerald-950 text-center mb-2" dir="rtl">
            أَوَّلًا : كَشْفُ دَرَجَاتِ المَوَادِّ الدِّرَاسِيَّةِ (Nilai Hasil Belajar)
          </h3>

          <div className="border border-emerald-950 rounded-lg overflow-hidden">
            <table className="w-full border-collapse text-[12px]">
              <thead className="bg-emerald-950 text-white font-serif">
                <tr className="border-b border-emerald-800">
                  <th className="py-2 px-2 text-center w-10 border-r border-emerald-800">الرقم</th>
                  <th className="py-2 px-3 text-left border-r border-emerald-800 font-sans text-[11.5px]">
                    Mata Pelajaran (Indonesia)
                  </th>
                  <th className="py-2 px-3 text-right border-r border-emerald-800 text-[13px]" dir="rtl">
                    المَادَّةُ الدِّرَاسِيَّةُ (العربية)
                  </th>
                  <th className="py-2 px-2 text-center w-16 border-r border-emerald-800">الدرجة</th>
                  <th className="py-2 px-2 text-center w-24 border-r border-emerald-800">التقدير</th>
                  <th className="py-2 px-2.5 text-right w-36" dir="rtl">بالحروف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 bg-white">
                {raport.nilai_items.map((item, idx) => {
                  const namaArab = getArabicSubjectName(item.nama_id, item.nama_ar);
                  const mapelKkm = getActiveKkm(item.nama_id, raport.tahun_ajaran, raport.semester);
                  const isBelowKkm = item.nilai_angka < mapelKkm;
                  const livePred = getPredikatRaport(item.nilai_angka, mapelKkm);
                  return (
                    <tr key={item.mapel_id} className={idx % 2 === 0 ? 'bg-white' : 'bg-emerald-50/20'}>
                      <td className="py-1.5 px-2 text-center font-serif font-bold text-slate-700 border-r border-slate-300">
                        {toArabicDigits(idx + 1)}
                      </td>
                      <td className="py-1.5 px-3 text-left text-slate-800 font-semibold border-r border-slate-300">
                        {item.nama_id}
                      </td>
                      <td className="py-1.5 px-3 text-right font-serif text-[14px] font-bold text-emerald-950 border-r border-slate-300" dir="rtl">
                        {namaArab}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-center font-serif font-black text-[15px] border-r border-slate-300 ${
                          isBelowKkm ? 'text-red-600 bg-red-50/60' : 'text-slate-900'
                        }`}
                        style={isBelowKkm ? { color: '#dc2626' } : undefined}
                        dir="rtl"
                      >
                        {toArabicDigits(item.nilai_angka)}
                      </td>
                      <td className="py-1.5 px-2 text-center border-r border-slate-300" dir="rtl">
                        <span
                          className={`inline-block font-serif font-bold text-[12px] px-2 py-0.5 rounded ${
                            isBelowKkm ? 'bg-red-100 text-red-700 font-black' :
                            item.nilai_angka >= 90 ? 'bg-emerald-100 text-emerald-900 font-black' :
                            item.nilai_angka >= 80 ? 'bg-teal-50 text-teal-900 font-black' :
                            item.nilai_angka >= 70 ? 'bg-blue-50 text-blue-900 font-bold' :
                            'bg-amber-50 text-amber-900 font-bold'
                          }`}
                          style={isBelowKkm ? { color: '#b91c1c' } : undefined}
                        >
                          {livePred.ar}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-serif text-[12.5px] text-emerald-950" dir="rtl">
                        {item.nilai_huruf_ar || scoreToArabicWords(item.nilai_angka)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* FOOTER TOTAL, RATA-RATA, DAN PERINGKAT (BAHASA ARAB SAJA) */}
              <tfoot className="bg-emerald-50/80 font-bold border-t-2 border-emerald-950 text-[12px]">
                <tr className="border-b border-slate-300">
                  <td colSpan={3} className="py-2 px-3 text-right font-serif text-[13px] border-r border-slate-300 text-emerald-950" dir="rtl">
                    المَجْمُوْعُ الكُلِّيُّ (Total Nilai Kumulatif)
                  </td>
                  <td className="py-2 px-2 text-center font-serif font-black text-[14.5px] text-emerald-950 border-r border-slate-300" dir="rtl">
                    {toArabicDigits(raport.total_nilai)}
                  </td>
                  <td colSpan={2} className="py-2 px-3 text-slate-700 text-right font-serif text-[13px]" dir="rtl">
                    {scoreToArabicWords(raport.total_nilai)}
                  </td>
                </tr>

                <tr className="border-b border-slate-300">
                  <td colSpan={3} className="py-2 px-3 text-right font-serif text-[13px] border-r border-slate-300 text-emerald-950" dir="rtl">
                    المُعَدَّلُ العَامُّ (Rata-rata Nilai)
                  </td>
                  <td
                    className={`py-2 px-2 text-center font-serif font-black text-[15px] border-r border-slate-300 ${
                      raport.rata_rata < defaultKkm ? 'text-red-600 bg-red-50' : 'text-emerald-800 bg-emerald-100/80'
                    }`}
                    style={raport.rata_rata < defaultKkm ? { color: '#dc2626' } : undefined}
                    dir="rtl"
                  >
                    {toArabicDigits(formatRataRata(raport.rata_rata))}
                  </td>
                  <td
                    colSpan={2}
                    className={`py-2 px-3 font-serif font-bold text-right text-[13.5px] ${
                      raport.rata_rata < defaultKkm ? 'text-red-700' : 'text-emerald-900'
                    }`}
                    style={raport.rata_rata < defaultKkm ? { color: '#b91c1c' } : undefined}
                    dir="rtl"
                  >
                    {raport.rata_rata < defaultKkm
                      ? 'رَاسِبٌ'
                      : raport.rata_rata >= 90
                      ? 'مُمْتَازٌ'
                      : raport.rata_rata >= 80
                      ? 'جَيِّدٌ جِدًّا'
                      : raport.rata_rata >= 70
                      ? 'جَيِّدٌ'
                      : 'مَقْبُوْلٌ'}
                  </td>
                </tr>

                <tr>
                  <td colSpan={3} className="py-2 px-3 text-right font-serif text-[13px] border-r border-slate-300 text-emerald-950" dir="rtl">
                    الرُّتْبَةُ فِي الفَصْلِ
                  </td>
                  <td className="py-2 px-2 text-center font-black text-[13px] text-amber-800 bg-amber-50 border-r border-slate-300">
                    {toArabicDigits(raport.peringkat)}
                  </td>
                  <td colSpan={2} className="py-2 px-3 text-emerald-950 font-serif font-bold text-right text-[13.5px]" dir="rtl">
                    {rankingArabic}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {hasBelowKkm && (
            <p className="mt-1.5 text-[10px] font-semibold text-red-600 text-left" style={{ color: '#dc2626' }}>
              * Catatan: Nilai yang dicetak berwarna merah menunjukkan nilai di bawah Kriteria Ketuntasan Minimal (KKM: {defaultKkm}).
            </p>
          )}
        </div>

        {/* ======================================================== */}
        {/* BAGIAN 2: KEAKTIFAN KBM & KEDISIPLINAN PONDOK (JUDUL DI TENGAH) */}
        {/* ======================================================== */}
        <div className="my-4 print-break-inside-avoid">
          <h3 className="font-serif text-[15px] font-black text-emerald-950 text-center mb-2" dir="rtl">
            ثَانِيًا : المَوَاظَبَةُ وَالانْضِبَاطُ (Keaktifan KBM &amp; Kegiatan Pondok)
          </h3>

          <div className="grid grid-cols-2 gap-3 text-[12px]">
            {/* KARTU KEHADIRAN KBM KELAS */}
            <div className="border border-emerald-300 rounded-xl p-3 bg-emerald-50/30">
              <div className="flex items-center justify-between border-b border-emerald-200 pb-1.5 mb-2">
                <span className="font-bold text-emerald-950">1. Keaktifan Belajar (KBM)</span>
                <span className="font-serif font-bold text-[12.5px] text-emerald-800" dir="rtl">المواظبة في الفصل</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Hadir</span>
                  <strong className="text-emerald-700 text-sm font-black">{raport.kbm_summary?.hadir || 0}</strong>
                </div>
                <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Sakit</span>
                  <strong className="text-amber-700 text-sm font-black">{raport.kbm_summary?.sakit || 0}</strong>
                </div>
                <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Izin</span>
                  <strong className="text-blue-700 text-sm font-black">{raport.kbm_summary?.izin || 0}</strong>
                </div>
                <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-500 block">Alpha</span>
                  <strong className="text-rose-700 text-sm font-black">{raport.kbm_summary?.alpha || 0}</strong>
                </div>
              </div>
              <div className="mt-2 text-[11px] text-slate-600 flex items-center justify-between bg-white px-2.5 py-1 rounded-md border border-emerald-100">
                <span>Persentase Kehadiran:</span>
                <strong className="text-emerald-800 font-black">{raport.kbm_summary?.persentase ?? 100}%</strong>
              </div>
              <p className="mt-1.5 text-[9.5px] text-slate-500 italic leading-snug text-left">
                * Keterangan: Angka di atas menunjukkan jumlah <strong>jam pelajaran</strong> (bukan hari), karena presensi dilakukan pada setiap jam pelajaran.
              </p>
            </div>

            {/* KARTU KEDISIPLINAN PONDOK */}
            <div className="border border-amber-300 rounded-xl p-3 bg-amber-50/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-amber-200 pb-1.5 mb-2">
                  <span className="font-bold text-amber-950">2. Kedisiplinan Pondok (Takziran)</span>
                  <span className="font-serif font-bold text-[12.5px] text-amber-800" dir="rtl">الانضباط في المعهد</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 block">Total Catatan</span>
                    <strong className="text-slate-900 text-sm font-black">{raport.pondok_summary?.total_pelanggaran || 0}</strong>
                  </div>
                  <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 block">Takzir Tuntas</span>
                    <strong className="text-emerald-700 text-sm font-black">{raport.pondok_summary?.selesai_tazir || 0}</strong>
                  </div>
                  <div className="bg-white p-1.5 rounded-lg border border-slate-200">
                    <span className="text-[10px] text-slate-500 block">Belum Selesai</span>
                    <strong className="text-rose-700 text-sm font-black">{raport.pondok_summary?.belum_tazir || 0}</strong>
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-slate-700 leading-snug bg-white px-2.5 py-1.5 rounded-md border border-amber-100">
                {raport.pondok_summary?.catatan_takziran || 'Santri istiqamah dan aktif mengikuti kegiatan pondok pesantren.'}
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================== */}
        {/* BAGIAN 3: ANALISA EDUKATIF & SARAN PEMBINAAN (JUDUL DI TENGAH, TANPA "Ditinjau oleh Wali Kelas") */}
        {/* ========================================================== */}
        <div className="my-4 print-break-inside-avoid">
          <h3 className="font-serif text-[15px] font-black text-emerald-950 text-center mb-2.5" dir="rtl">
            ثَالِثًا : التَّقْرِيْرُ التَّرْبَوِيُّ وَالتَّوْجِيْهَاتُ (Analisa Edukatif &amp; Saran Pembinaan)
          </h3>

          <div className="space-y-2 text-[12px] leading-relaxed">
            <div className="bg-white border border-slate-300 rounded-xl p-3 print-break-inside-avoid">
              <strong className="text-emerald-950 font-bold block mb-1">
                1. Analisa Capaian Akademik &amp; KBM:
              </strong>
              <p className="text-slate-700 text-justify">
                {raport.ai_review?.analisa_akademik || 'Santri menunjukkan ketekunan belajar dan pemahaman materi yang memadai.'}
              </p>
            </div>

            <div className="bg-white border border-slate-300 rounded-xl p-3 print-break-inside-avoid">
              <strong className="text-teal-950 font-bold block mb-1">
                2. Evaluasi Kedisiplinan &amp; Keaktifan di Pondok:
              </strong>
              <p className="text-slate-700 text-justify">
                {raport.ai_review?.evaluasi_kedisiplinan || 'Santri aktif mengikuti sholat berjamaah dan kegiatan harian pesantren.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 print-break-inside-avoid">
              <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-3">
                <strong className="text-emerald-950 font-bold block mb-1">
                  3. Masukan &amp; Motivasi untuk Santri:
                </strong>
                <p className="text-emerald-900 text-justify italic">
                  "{raport.ai_review?.masukan_santri || 'Tingkatkan terus keikhlasan, kesabaran dalam menghafal nadhom, serta menjaga adab kepada guru.'}"
                </p>
              </div>

              <div className="bg-amber-50/40 border border-amber-200 rounded-xl p-3">
                <strong className="text-amber-950 font-bold block mb-1">
                  4. Saran Sinergi untuk Orang Tua / Wali:
                </strong>
                <p className="text-amber-950 text-justify">
                  {raport.ai_review?.saran_orangtua || 'Mohon tetap mendampingi shalat berjamaah tepat waktu dan membatasi pemakaian gawai selama liburan.'}
                </p>
              </div>
            </div>

            {raport.ai_review?.catatan_wali_kelas && (
              <div className="bg-slate-50 border border-slate-300 rounded-xl p-3 print-break-inside-avoid">
                <strong className="text-slate-900 font-bold block mb-1">
                  Catatan Tambahan Wali Kelas:
                </strong>
                <p className="text-slate-700 text-justify">
                  {raport.ai_review.catatan_wali_kelas}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================== */}
        {/* KEPUTUSAN KENAIKAN KELAS (KHUSUS SEMESTER GENAP)           */}
        {/* ========================================================== */}
        {isGenap && (
          <div className="my-4 p-3 rounded-xl border-2 border-emerald-900 bg-emerald-50/60 print-break-inside-avoid">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <div className="text-left">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 block">
                  Keputusan Rapat Dewan Guru (Semester Genap):
                </span>
                <p className="font-black text-emerald-950 text-sm mt-0.5">
                  {kenaikanIdText
                    ? `Berdasarkan pencapaian kompetensi semester ganjil dan genap, santri dinyatakan: ${kenaikanIdText}`
                    : 'Keputusan kenaikan kelas belum ditetapkan oleh Wali Kelas.'}
                </p>
                {kenaikan?.catatan && (
                  <p className="text-xs text-slate-700 mt-0.5">{kenaikan.catatan}</p>
                )}
              </div>
              {kenaikanArText && (
                <div className="text-right font-serif font-bold text-emerald-950 text-[15px]" dir="rtl">
                  {kenaikanArText}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* BAGIAN 4: PENANGGALAN SEJAJAR VERTIKAL & TANDA TANGAN SEJAJAR */}
        {/* ======================================================== */}
        <div className="mt-6 pt-4 border-t border-slate-300 text-[12.5px] print-break-inside-avoid">
          {/* Tempat & Tanggal sejajar secara vertikal: Indonesia rata kiri, Arab rata kanan */}
          <div className="flex items-center justify-between gap-4 mb-5">
            <span className="font-semibold text-slate-800 text-left text-[12.5px]">
              {tanggalMasehi}
            </span>
            <span className="font-serif font-bold text-slate-900 text-right text-[14.5px]" dir="rtl">
              {tanggalHijri}
            </span>
          </div>

          {/* Tanda Tangan sejajar secara vertikal (items-start + fixed header & signature heights) */}
          <div className={`grid gap-6 text-center items-start ${isGenap ? 'grid-cols-3' : 'grid-cols-2 max-w-2xl mx-auto'}`}>
            {/* WALI SANTRI */}
            <div className="flex flex-col items-center">
              <div className="h-11 flex flex-col justify-start">
                <p className="font-serif font-bold text-slate-800 text-[14px]" dir="rtl">وَلِيُّ أَمْرِ التِّلْمِيْذِ</p>
                <p className="text-[11.5px] text-slate-600">Orang Tua / Wali Santri</p>
              </div>
              <div className="h-16" />
              <p className="w-full max-w-[210px] border-b border-slate-400 pb-1 font-bold text-slate-800 text-[12.5px]">
                ( ....................................... )
              </p>
              <p className="text-[10.5px] text-transparent select-none mt-0.5">.</p>
            </div>

            {/* PENGASUH (KHUSUS SEMESTER GENAP) */}
            {isGenap && (
              <div className="relative flex flex-col items-center">
                <div className="h-11 flex flex-col justify-start">
                  <p className="font-serif font-bold text-slate-800 text-[14px]" dir="rtl">مُدِيْرُ المَعْهَدِ</p>
                  <p className="text-[11.5px] text-slate-600">Pengasuh Pondok Pesantren</p>
                </div>
                <div className="h-16" />
                <p className="w-full max-w-[210px] font-bold text-emerald-950 border-b border-slate-400 pb-1 text-[12.5px]">
                  {raport.kepala_madrasah_nama || MADRASAH_INFO.kepala_madrasah || 'KH. Mundziri Jauhari'}
                </p>
                <p className="text-[10.5px] text-slate-500 mt-0.5">
                  Pengasuh / Mudirul Ma'had
                </p>
              </div>
            )}

            {/* WALI KELAS */}
            <div className="flex flex-col items-center">
              <div className="h-11 flex flex-col justify-start">
                <p className="font-serif font-bold text-slate-800 text-[14px]" dir="rtl">رَئِيْسُ الفَصْلِ</p>
                <p className="text-[11.5px] text-slate-600">Wali Kelas</p>
              </div>
              <div className="h-16" />
              <p className="w-full max-w-[210px] font-bold text-emerald-950 border-b border-slate-400 pb-1 text-[12.5px]">
                {raport.wali_kelas_nama || 'Ustadz Ahmad Sirojudin Abbas, S.E., M.Pd.'}
              </p>
              <p className="text-[10.5px] text-slate-500 mt-0.5">
                {'\u00A0'}
              </p>
            </div>
          </div>

          {/* DUA KARTU TERPISAH: (1) LINK & QR PDF RAPORT DAN (2) LINK & QR PORTAL WALI SANTRI */}
          <div className="mt-6 pt-3.5 border-t border-dashed border-slate-300 grid grid-cols-2 gap-3 print-break-inside-avoid">
            {/* KARTU 1: LINK & BARCODE PDF RAPORT */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-2.5 flex items-center justify-between gap-2.5">
              <div className="text-left space-y-1 min-w-0 flex-1">
                <span className="inline-block px-2 py-0.5 rounded bg-emerald-900 text-white text-[9px] font-extrabold uppercase tracking-wider">
                  1. Link &amp; QR PDF Raport
                </span>
                <p className="text-[9.5px] text-slate-600 leading-snug">
                  Pindai QR atau buka tautan ini khusus untuk melihat &amp; verifikasi <strong>Salinan Digital Raport PDF</strong> ini:
                </p>
                <a
                  href={raportPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[9px] font-mono text-emerald-800 underline break-all block leading-tight"
                >
                  {raportPdfUrl}
                </a>
              </div>
              <div className="p-1.5 bg-white border border-emerald-200 rounded-lg shrink-0 flex flex-col items-center justify-center">
                <QRCodeSVG value={raportPdfUrl} size={58} level="M" />
                <span className="text-[8px] font-extrabold text-emerald-900 mt-0.5 uppercase tracking-tight">PDF Raport</span>
              </div>
            </div>

            {/* KARTU 2: LINK & BARCODE PORTAL WALI SANTRI */}
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-2.5 flex items-center justify-between gap-2.5">
              <div className="text-left space-y-1 min-w-0 flex-1">
                <span className="inline-block px-2 py-0.5 rounded bg-amber-700 text-white text-[9px] font-extrabold uppercase tracking-wider">
                  2. Link &amp; QR Portal Wali Santri
                </span>
                <p className="text-[9.5px] text-slate-600 leading-snug">
                  Pindai QR atau buka tautan ini untuk memantau <strong>Portal Wali Santri</strong> (presensi, takziran, &amp; keuangan):
                </p>
                <a
                  href={portalWaliUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[9px] font-mono text-amber-800 underline break-all block leading-tight"
                >
                  {portalWaliUrl}
                </a>
              </div>
              <div className="p-1.5 bg-white border border-amber-200 rounded-lg shrink-0 flex flex-col items-center justify-center">
                <QRCodeSVG value={portalWaliUrl} size={58} level="M" />
                <span className="text-[8px] font-extrabold text-amber-900 mt-0.5 uppercase tracking-tight">Portal Wali</span>
              </div>
            </div>
          </div>

          {/* PRATINJAU FOOTNOTE CETAK (HANYA DI LAYAR; SAAT PRINT DIRENDER OLEH @PAGE @BOTTOM-CENTER) */}
          <div className="mt-5 pt-2 border-t border-slate-200 text-center text-[10px] text-slate-500 font-medium print:hidden">
            1/1 | Raport {formattedName} | Semester {raport.semester} {raport.tahun_ajaran} | dicetak pada: {previewTimestamp}
          </div>
        </div>
      </div>
    </section>
  );
}

export function RaportPdfPrintView({ raport, raports, onBack, onEditAnalisa }: Props) {
  const [paperSize, setPaperSize] = useState<PaperSizeOption>('A4');
  const [santriMetaMap, setSantriMetaMap] = useState<Record<string, SantriLatinMeta>>({});
  const [periodConfigMap, setPeriodConfigMap] = useState<Record<string, SemesterPeriodConfig>>({});
  const printableContainerRef = useRef<HTMLDivElement>(null);

  const list: RaportSemesterRecord[] = raports && raports.length > 0
    ? raports
    : raport
    ? [raport]
    : [];

  // Sinkronkan penanggalan raport resmi terbaru dari pengaturan admin (Supabase academic_settings)
  const uniquePeriodsKey = Array.from(
    new Set(list.map(r => `${r.tahun_ajaran}_${r.semester}`))
  ).join('|');

  useEffect(() => {
    if (!uniquePeriodsKey) return;
    let active = true;
    const entries = uniquePeriodsKey.split('|').map(k => {
      const [ta, sem] = k.split('_');
      return { key: k, ta, sem: (sem === 'Genap' ? 'Genap' : 'Ganjil') as RaportSemesterRecord['semester'] };
    });

    Promise.all(
      entries.map(async e => ({
        key: e.key,
        cfg: await syncSemesterConfigFromRemote(e.ta, e.sem)
      }))
    ).then(results => {
      if (!active) return;
      const next: Record<string, SemesterPeriodConfig> = {};
      results.forEach(r => {
        next[r.key] = r.cfg;
      });
      setPeriodConfigMap(next);
    });

    return () => { active = false; };
  }, [uniquePeriodsKey]);

  // Ambil data identitas Latin santri langsung dari Buku Induk agar selalu lengkap di Raport PDF
  useEffect(() => {
    const ids = Array.from(new Set(list.map(r => r.santri_id).filter(Boolean)));
    if (ids.length === 0) return;
    let active = true;
    supabase
      .from('santri')
      .select('id, tempat_lahir, tanggal_lahir, nama_ayah, nama_ibu, nama_wali, pekerjaan_ayah, pekerjaan_ibu, alamat_jalan, desa_kelurahan, kecamatan, kabupaten_kota, provinsi')
      .in('id', ids)
      .then(({ data }) => {
        if (!active || !data) return;
        const map: Record<string, SantriLatinMeta> = {};
        data.forEach((row: any) => {
          map[row.id] = row;
        });
        setSantriMetaMap(map);
      });
    return () => { active = false; };
  }, [list.map(r => r.santri_id).join(',')]);

  const isBulk = list.length > 1;
  const firstRaport = list[0];

  /**
   * Eksport / Print PDF Terisolasi:
   * - Margin kertas rapi 14mm atas/bawah dan 12mm kiri/kanan pada SETIAP halaman (termasuk halaman 2+)
   * - Tanpa garis border kertas, tanpa sidebar/menu browser
   * - Mendukung ukuran A4 & F4 (Folio), individual maupun massal dalam 1 file PDF
   */
  const handlePrintCleanPdf = () => {
    const contentEl = printableContainerRef.current;
    if (!contentEl) {
      window.print();
      return;
    }

    const paper = PAPER_DIMENSIONS[paperSize];
    const printedAt = formatPrintTimestamp(new Date());
    const docTitle = isBulk
      ? `Raport_Massal_${(firstRaport?.kelas || 'Kelas').replace(/\s+/g, '_')}_${firstRaport?.semester || ''}_${paperSize}`
      : `Raport_${formatSantriName(firstRaport?.nama_lengkap || 'Santri').replace(/\s+/g, '_')}_${firstRaport?.semester || ''}_${paperSize}`;

    const buildFootnoteContent = (rec: RaportSemesterRecord) => {
      const nama = escapeCssContent(formatSantriName(rec.nama_lengkap || 'Santri'));
      const sem = escapeCssContent(rec.semester || 'Ganjil');
      const ta = escapeCssContent(rec.tahun_ajaran || '');
      return `counter(page) "/" counter(pages) " | Raport ${nama} | Semester ${sem} ${ta} | dicetak pada: ${printedAt}"`;
    };

    const defaultFootnote = firstRaport
      ? buildFootnoteContent(firstRaport)
      : `counter(page) "/" counter(pages) " | Raport Santri | dicetak pada: ${printedAt}"`;

    // Buat named @page per santri agar saat cetak massal, setiap halaman santri memiliki nama santri masing-masing di footnote
    const perStudentPageCss = list
      .map((rec, idx) => {
        const footnoteExpr = buildFootnoteContent(rec);
        return `
    @page raport_p_${idx} {
      size: ${paper.cssSize};
      margin: 14mm 12mm 16mm 12mm;
      @top-left { content: none; }
      @top-center { content: none; }
      @top-right { content: none; }
      @bottom-left { content: none; }
      @bottom-right { content: none; }
      @bottom-center {
        content: ${footnoteExpr};
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        font-size: 8pt;
        font-weight: 600;
        color: #475569;
        border-top: 0.5pt solid #cbd5e1;
        padding-top: 2mm;
        width: 100%;
        text-align: center;
        vertical-align: top;
      }
    }
    .raport-sheet-p-${idx} {
      page: raport_p_${idx};
    }`;
      })
      .join('\n');

    const headStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map(el => el.outerHTML)
      .join('\n');

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow?.document;
    if (!iframeDoc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    iframeDoc.open();
    iframeDoc.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${docTitle}</title>
  <base href="${window.location.origin}/" />
  ${headStyles}
  <style>
    @page {
      size: ${paper.cssSize};
      margin: 14mm 12mm 16mm 12mm;
      @top-left { content: none; }
      @top-center { content: none; }
      @top-right { content: none; }
      @bottom-left { content: none; }
      @bottom-right { content: none; }
      @bottom-center {
        content: ${defaultFootnote};
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        font-size: 8pt;
        font-weight: 600;
        color: #475569;
        border-top: 0.5pt solid #cbd5e1;
        padding-top: 2mm;
        width: 100%;
        text-align: center;
        vertical-align: top;
      }
    }
    ${perStudentPageCss}
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print\\:hidden {
      display: none !important;
    }
    .raport-sheet {
      width: 100% !important;
      max-width: none !important;
      min-height: auto !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      box-shadow: none !important;
      border-radius: 0 !important;
    }
    .raport-page-break {
      page-break-after: always !important;
      break-after: page !important;
    }
    .print-break-inside-avoid {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    table {
      page-break-inside: auto !important;
    }
    tr {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    thead {
      display: table-header-group !important;
    }
    tfoot {
      display: table-row-group !important;
    }
  </style>
</head>
<body class="bg-white text-slate-900 font-sans">
  ${contentEl.innerHTML}
</body>
</html>`);
    iframeDoc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }
    };

    const imgs = Array.from(iframeDoc.images);
    let loaded = 0;
    const totalImgs = imgs.length;

    const proceedWhenReady = () => {
      const fontsReady = (iframeDoc as any).fonts?.ready || Promise.resolve();
      fontsReady.then(() => setTimeout(triggerPrint, 250));
    };

    if (totalImgs === 0) {
      proceedWhenReady();
    } else {
      let triggered = false;
      const onImgDone = () => {
        loaded++;
        if (loaded >= totalImgs && !triggered) {
          triggered = true;
          proceedWhenReady();
        }
      };
      imgs.forEach(img => {
        if (img.complete) onImgDone();
        else {
          img.onload = onImgDone;
          img.onerror = onImgDone;
        }
      });
      setTimeout(() => {
        if (!triggered) {
          triggered = true;
          proceedWhenReady();
        }
      }, 2000);
    }
  };

  if (list.length === 0) {
    return (
      <div className="p-8 text-center">
        <p className="text-sm font-bold text-slate-600 mb-3">Tidak ada data raport untuk dicetak.</p>
        <IconButton icon={<ArrowLeft className="w-4 h-4" />} label="Kembali" variant="gray" onClick={onBack} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-4 px-2 sm:px-4 print:p-0 print:bg-white text-slate-900 font-sans">
      {/* FLOATING ACTION TOOLBAR (TIDAK IKUT TERCETAK) */}
      <div className="max-w-5xl mx-auto mb-4 bg-white/95 backdrop-blur-md p-3 sm:p-3.5 rounded-2xl shadow-md border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 print:hidden sticky top-2.5 z-40">
        <div className="flex items-center gap-2.5 min-w-0">
          <IconButton
            icon={<ArrowLeft className="w-4 h-4" />}
            label="Kembali ke Daftar Raport"
            variant="gray"
            size="md"
            onClick={onBack}
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-emerald-950 flex items-center gap-1.5 truncate font-display">
              <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="truncate tabular-nums">
                {isBulk ? `Eksport PDF Massal (${list.length} Santri)` : 'Pratinjau Cetak & Eksport PDF'}
              </span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 truncate tabular-nums">
              {isBulk
                ? `${firstRaport.kelas} • Semester ${firstRaport.semester} (${firstRaport.tahun_ajaran})`
                : `${formatSantriName(firstRaport.nama_lengkap)} • ${firstRaport.kelas} • Semester ${firstRaport.semester}`}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-xs min-w-0">
            <span className="font-bold text-slate-600 hidden sm:inline">Kertas:</span>
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as PaperSizeOption)}
              aria-label="Pilih ukuran kertas cetak PDF"
              className="bg-white border border-emerald-300 rounded-lg px-2 py-1 font-extrabold text-emerald-950 outline-none cursor-pointer text-xs max-w-[175px] sm:max-w-none"
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="F4">F4 / Folio (215 × 330 mm)</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isBulk && onEditAnalisa && (
              <IconButton
                icon={<Edit3 className="w-4 h-4" />}
                label="Edit Analisa Edukatif & Saran Pembinaan"
                variant="amber"
                size="md"
                onClick={() => onEditAnalisa(firstRaport)}
              />
            )}

            <IconButton
              icon={<Printer className="w-4 h-4" />}
              label={
                isBulk
                  ? `Eksport ${list.length} Raport ke 1 File PDF (${paperSize})`
                  : `Eksport / Cetak Raport PDF (${paperSize})`
              }
              variant="emerald"
              size="md"
              onClick={handlePrintCleanPdf}
            />
          </div>
        </div>
      </div>

      {/* AREA LEMBAR RAPORT BERSIH */}
      <div ref={printableContainerRef} className="overflow-x-auto pb-8 print:overflow-visible print:pb-0">
        {(() => {
          const previewTs = formatPrintTimestamp(new Date());
          return list.map((rec, idx) =>
            renderSingleRaportSheet(rec, paperSize, idx, idx === list.length - 1, previewTs, santriMetaMap, periodConfigMap)
          );
        })()}
      </div>
    </div>
  );
}
