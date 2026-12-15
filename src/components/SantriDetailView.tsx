import React from 'react';
import {
  User,
  GraduationCap,
  MapPin,
  Users,
  FileText,
  Globe2,
  Lock,
  Tags
} from 'lucide-react';
import type { Santri } from '../types';
import { formatSantriName } from '../utils/nameFormat';
import { parseDualCatatanPayload, sanitizeHtml } from '../utils/catatanFormat';
import { formatSantriStatus } from '../utils/statusFormat';
import { getAllSantriArabicNames } from '../services/academicSettingsService';
import { formatSingleTagLabel } from '../services/labelService';

interface SantriDetailViewProps {
  santri: Partial<Santri> & { catatan?: string };
}

interface DetailFieldItem {
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
}

const isFilled = (val: unknown): boolean => {
  if (val === null || val === undefined) return false;
  const trimmed = String(val).trim();
  return trimmed !== '' && trimmed !== '-';
};

const formatDateDisplay = (val: string | null | undefined): string => {
  if (!val) return '';
  if (val.includes('T')) {
    const [datePart, timePart] = val.split('T');
    const [y, m, d] = datePart.split('-');
    if (y && m && d) return `${d}/${m}/${y} ${timePart.substring(0, 5)}`;
  }
  if (val.includes('-')) {
    const parts = val.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
  }
  return val;
};

const parseTags = (tagStr?: string | null): string[] => {
  if (!tagStr) return [];
  return tagStr
    .split(',')
    .map(t => t.trim())
    .filter(t => t !== '' && t !== '-')
    .map(t => formatSingleTagLabel(t));
};

export default function SantriDetailView({ santri }: SantriDetailViewProps) {
  const cardStyle =
    'bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-card space-y-4';
  const cardHeaderStyle =
    'flex items-center gap-2.5 pb-3 border-b border-slate-100 text-sm font-bold text-slate-900 tracking-tight';

  // 1. Identitas Pribadi
  const identityFields: DetailFieldItem[] = [];
  if (isFilled(santri.nama_lengkap)) {
    identityFields.push({
      label: 'Nama Lengkap',
      value: (
        <span className="font-black text-emerald-950 text-sm">
          {formatSantriName(santri.nama_lengkap)}
        </span>
      ),
      fullWidth: true
    });
  }
  const resolvedNamaArab =
    (santri.nama_arab && santri.nama_arab.trim()) ||
    (santri.id ? getAllSantriArabicNames()[santri.id]?.nama_arab : '') ||
    '';
  if (isFilled(resolvedNamaArab)) {
    identityFields.push({
      label: 'Nama Bahasa Arab (Raport)',
      value: (
        <span className="font-serif font-bold text-emerald-950 text-base block text-right" dir="rtl">
          {resolvedNamaArab}
        </span>
      ),
      fullWidth: true
    });
  }
  if (isFilled(santri.kode_unik)) {
    identityFields.push({
      label: 'Kode Unik Portal',
      value: <span className="font-mono">{santri.kode_unik}</span>
    });
  }
  if (isFilled(santri.jenis_kelamin)) {
    identityFields.push({ label: 'Jenis Kelamin', value: santri.jenis_kelamin });
  }
  if (isFilled(santri.nis)) {
    identityFields.push({
      label: 'NIS',
      value: <span className="font-mono">{santri.nis}</span>
    });
  }
  if (isFilled(santri.nisn)) {
    identityFields.push({
      label: 'NISN',
      value: <span className="font-mono">{santri.nisn}</span>
    });
  }
  if (isFilled(santri.nik)) {
    identityFields.push({
      label: 'NIK',
      value: <span className="font-mono">{santri.nik}</span>
    });
  }
  if (isFilled(santri.tempat_lahir)) {
    identityFields.push({ label: 'Tempat Lahir', value: santri.tempat_lahir });
  }
  if (isFilled(santri.tanggal_lahir)) {
    identityFields.push({
      label: 'Tanggal Lahir',
      value: formatDateDisplay(santri.tanggal_lahir)
    });
  }
  if (isFilled(santri.no_hp_santri)) {
    identityFields.push({
      label: 'No. HP Santri',
      value: <span className="font-mono">{santri.no_hp_santri}</span>
    });
  }

  // 2. Administrasi Akademik & Label
  const academicFields: DetailFieldItem[] = [];
  if (isFilled(santri.status)) {
    const formattedStatus = formatSantriStatus(santri.status);
    academicFields.push({
      label: 'Status Santri',
      value: (
        <span
          className={`ui-badge ${
            formattedStatus === 'Aktif'
              ? 'ui-badge-emerald'
              : 'ui-badge-rose'
          }`}
        >
          {formattedStatus}
        </span>
      )
    });
  }
  if (isFilled(santri.kelas)) {
    academicFields.push({
      label: 'Tingkat Kelas',
      value: (
        <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold">
          {santri.kelas}
        </span>
      )
    });
  }
  if (isFilled(santri.tahun_masuk)) {
    academicFields.push({ label: 'Tahun Masuk', value: santri.tahun_masuk });
  }
  if (isFilled(santri.tahun_keluar)) {
    academicFields.push({ label: 'Tahun Keluar', value: santri.tahun_keluar });
  }
  if (isFilled(santri.tanggal_masuk)) {
    academicFields.push({
      label: 'Waktu Pencatatan',
      value: formatDateDisplay(santri.tanggal_masuk)
    });
  }
  if (isFilled(santri.status_sinkronisasi)) {
    academicFields.push({
      label: 'Status Sinkronisasi',
      value: santri.status_sinkronisasi
    });
  }
  if (isFilled(santri.emis_id)) {
    academicFields.push({
      label: 'EMIS ID',
      value: <span className="font-mono">{santri.emis_id}</span>
    });
  }

  const labelTags = parseTags(santri.asrama);
  if (labelTags.length > 0) {
    academicFields.push({
      label: 'Label / Asrama',
      fullWidth: true,
      value: (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {labelTags.map((tag, idx) => {
            const isNumbered = /\d+/.test(tag);
            return (
              <span
                key={`${tag}-${idx}`}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold ${
                  isNumbered
                    ? 'bg-emerald-800 text-white'
                    : 'bg-teal-50 text-teal-900 border border-teal-200'
                }`}
              >
                <Tags className="w-3 h-3 opacity-80" />
                {tag}
              </span>
            );
          })}
        </div>
      )
    });
  }

  // 3. Daerah Asal & Alamat
  const addressFields: DetailFieldItem[] = [];
  if (isFilled(santri.provinsi)) {
    addressFields.push({ label: 'Provinsi', value: santri.provinsi });
  }
  if (isFilled(santri.kabupaten_kota)) {
    addressFields.push({ label: 'Kabupaten / Kota', value: santri.kabupaten_kota });
  }
  if (isFilled(santri.kecamatan)) {
    addressFields.push({ label: 'Kecamatan', value: santri.kecamatan });
  }
  if (isFilled(santri.desa_kelurahan)) {
    addressFields.push({ label: 'Desa / Kelurahan', value: santri.desa_kelurahan });
  }
  if (isFilled(santri.alamat_jalan)) {
    addressFields.push({
      label: 'Alamat Jalan / Dusun / RT / RW',
      value: santri.alamat_jalan,
      fullWidth: true
    });
  }
  if (isFilled(santri.kode_pos)) {
    addressFields.push({
      label: 'Kode Pos',
      value: <span className="font-mono">{santri.kode_pos}</span>
    });
  }

  // 4. Data Orang Tua & Wali
  const familyFields: DetailFieldItem[] = [];
  if (isFilled(santri.nama_ayah)) {
    familyFields.push({ label: 'Nama Ayah', value: santri.nama_ayah });
  }
  if (isFilled(santri.pekerjaan_ayah)) {
    familyFields.push({ label: 'Pekerjaan Ayah', value: santri.pekerjaan_ayah });
  }
  if (isFilled(santri.nama_ibu)) {
    familyFields.push({ label: 'Nama Ibu', value: santri.nama_ibu });
  }
  if (isFilled(santri.pekerjaan_ibu)) {
    familyFields.push({ label: 'Pekerjaan Ibu', value: santri.pekerjaan_ibu });
  }
  if (isFilled(santri.nama_wali)) {
    familyFields.push({ label: 'Nama Wali', value: santri.nama_wali });
  }
  if (isFilled(santri.no_hp_wali)) {
    familyFields.push({
      label: 'No. HP Wali (WA Utama)',
      value: <span className="font-mono text-emerald-800">{santri.no_hp_wali}</span>
    });
  }

  // 5. Catatan Santri (Khusus Internal & Umum Publik)
  const dualNotes = parseDualCatatanPayload(santri.catatan);
  const hasInternalNote =
    Boolean(dualNotes.internal) &&
    dualNotes.internal.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim() !== '';
  const hasPublicNote =
    Boolean(dualNotes.public) &&
    dualNotes.public.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim() !== '';
  const hasNoteContent = hasInternalNote || hasPublicNote;

  const renderFieldGrid = (fields: DetailFieldItem[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
      {fields.map((item, idx) => (
        <div
          key={`${item.label}-${idx}`}
          className={`p-3 rounded-xl bg-slate-50/80 border border-slate-100 ${
            item.fullWidth ? 'sm:col-span-2 md:col-span-3' : ''
          }`}
        >
          <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1">
            {item.label}
          </span>
          <div className="text-sm font-semibold text-slate-900 break-words">
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );

  const hasAnySection =
    identityFields.length > 0 ||
    academicFields.length > 0 ||
    addressFields.length > 0 ||
    familyFields.length > 0 ||
    hasNoteContent;

  if (!hasAnySection) {
    return (
      <div className="ui-empty">
        <FileText className="w-8 h-8 text-slate-300" />
        <p className="text-sm text-slate-500">Belum ada kolom data yang terisi untuk santri ini.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm font-sans select-text">
      {identityFields.length > 0 && (
        <div className={cardStyle}>
          <div className={cardHeaderStyle}>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <User className="w-4 h-4" />
            </div>
            <span className="font-display">Identitas Pribadi Santri</span>
          </div>
          {renderFieldGrid(identityFields)}
        </div>
      )}

      {academicFields.length > 0 && (
        <div className={cardStyle}>
          <div className={cardHeaderStyle}>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <span className="font-display">Administrasi Akademik &amp; Label Santri</span>
          </div>
          {renderFieldGrid(academicFields)}
        </div>
      )}

      {addressFields.length > 0 && (
        <div className={cardStyle}>
          <div className={cardHeaderStyle}>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <span className="font-display">Daerah Asal &amp; Alamat Lengkap</span>
          </div>
          {renderFieldGrid(addressFields)}
        </div>
      )}

      {familyFields.length > 0 && (
        <div className={cardStyle}>
          <div className={cardHeaderStyle}>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <span className="font-display">Data Orang Tua &amp; Wali Santri</span>
          </div>
          {renderFieldGrid(familyFields)}
        </div>
      )}

      {hasNoteContent && (
        <div className={cardStyle}>
          <div className={cardHeaderStyle}>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <span className="font-display">Catatan Santri</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hasInternalNote && (
              <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                    Catatan Khusus (Internal / Guru / Pengurus)
                  </span>
                  <span className="ui-badge ui-badge-amber shrink-0">
                    <Lock className="w-3 h-3 text-amber-700" /> Internal
                  </span>
                </div>
                <div
                  className="text-sm text-slate-800 leading-relaxed prose prose-sm max-w-none rich-text-display"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(dualNotes.internal) }}
                />
              </div>
            )}
            {hasPublicNote && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                    Catatan Umum (Wali Santri / Publik)
                  </span>
                  <span className="ui-badge ui-badge-emerald shrink-0">
                    <Globe2 className="w-3 h-3 text-emerald-700" /> Publik
                  </span>
                </div>
                <div
                  className="text-sm text-slate-800 leading-relaxed prose prose-sm max-w-none rich-text-display"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(dualNotes.public) }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
