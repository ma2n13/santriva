import { useState, useEffect, useMemo } from 'react';
import {
  GitMerge,
  X,
  Target,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Check
} from 'lucide-react';
import type { Santri } from '../types';
import { IconButton } from './common/IconButton';
import { formatSantriName } from '../utils/nameFormat';
import { formatDateDisplayID } from '../utils/dateFormat';
import { parseDualCatatanPayload, serializeDualCatatanPayload } from '../utils/catatanFormat';
import { mergeSelectedSantri } from '../services/duplicateService';
import { syncSingleSantriToBayar } from '../services/santriSyncService';
import { useModalA11y } from '../hooks/useModalA11y';

interface SantriMergeModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSantri: (Santri & { catatan?: string })[];
  onMerged: (message: string) => void;
}

const FIELD_DEFINITIONS: { key: keyof Santri | 'catatan'; label: string }[] = [
  { key: 'nama_lengkap', label: 'Nama Lengkap' },
  { key: 'status', label: 'Status' },
  { key: 'nis', label: 'NIS' },
  { key: 'nisn', label: 'NISN' },
  { key: 'nik', label: 'NIK' },
  { key: 'jenis_kelamin', label: 'Jenis Kelamin' },
  { key: 'tempat_lahir', label: 'Tempat Lahir' },
  { key: 'tanggal_lahir', label: 'Tanggal Lahir' },
  { key: 'no_hp_santri', label: 'No. HP Santri' },
  { key: 'kelas', label: 'Kelas' },
  { key: 'tahun_masuk', label: 'Tahun Masuk' },
  { key: 'tahun_keluar', label: 'Tahun Keluar' },
  { key: 'tanggal_masuk', label: 'Waktu Pencatatan' },
  { key: 'provinsi', label: 'Provinsi' },
  { key: 'kabupaten_kota', label: 'Kabupaten / Kota' },
  { key: 'kecamatan', label: 'Kecamatan' },
  { key: 'desa_kelurahan', label: 'Desa / Kelurahan' },
  { key: 'alamat_jalan', label: 'Alamat Jalan' },
  { key: 'kode_pos', label: 'Kode Pos' },
  { key: 'nama_ayah', label: 'Nama Ayah' },
  { key: 'pekerjaan_ayah', label: 'Pekerjaan Ayah' },
  { key: 'nama_ibu', label: 'Nama Ibu' },
  { key: 'pekerjaan_ibu', label: 'Pekerjaan Ibu' },
  { key: 'nama_wali', label: 'Nama Wali' },
  { key: 'no_hp_wali', label: 'No. HP Wali' }
];

const isFilled = (val: unknown): boolean => {
  if (val === null || val === undefined) return false;
  const s = String(val).trim();
  return s !== '' && s !== '-';
};

const countFilledFields = (s: Partial<Santri> & { catatan?: string }): number => {
  let count = 0;
  FIELD_DEFINITIONS.forEach(f => {
    if (isFilled((s as any)[f.key])) count++;
  });
  if (isFilled(s.asrama)) count++;
  const dualNote = parseDualCatatanPayload(s.catatan);
  const note = [dualNote.internal, dualNote.public].join(' ').replace(/<[^>]*>/g, '').trim();
  if (note) count++;
  return count;
};

const parseTagsSafe = (tagStr: string | null | undefined): string[] => {
  if (!tagStr) return [];
  return tagStr.split(',').map(t => t.trim()).filter(Boolean);
};

export default function SantriMergeModal({
  isOpen,
  onClose,
  selectedSantri,
  onMerged
}: SantriMergeModalProps) {
  const [primaryId, setPrimaryId] = useState<string>('');
  const [fieldChoices, setFieldChoices] = useState<Record<string, string>>({});
  const [isMerging, setIsMerging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { dialogProps } = useModalA11y(Boolean(isOpen && selectedSantri.length >= 2), () => {
    if (!isMerging) onClose();
  });

  // Tentukan default data utama setiap kali modal dibuka
  useEffect(() => {
    if (!isOpen || selectedSantri.length === 0) return;
    setErrorMsg(null);
    const sorted = [...selectedSantri].sort((a, b) => {
      const scoreA = (a.status === 'Aktif' ? 100 : 0) + countFilledFields(a);
      const scoreB = (b.status === 'Aktif' ? 100 : 0) + countFilledFields(b);
      return scoreB - scoreA;
    });
    setPrimaryId(sorted[0].id);
    setFieldChoices({});
  }, [isOpen, selectedSantri]);

  const primaryRecord = useMemo(
    () => selectedSantri.find(s => s.id === primaryId) || selectedSantri[0],
    [selectedSantri, primaryId]
  );

  // Deteksi kolom yang memiliki >1 nilai berbeda yang terisi
  const conflicts = useMemo(() => {
    if (!primaryRecord || selectedSantri.length < 2) return [];
    const result: {
      key: string;
      label: string;
      options: { value: string; display: string; fromNames: string[] }[];
    }[] = [];

    FIELD_DEFINITIONS.forEach(({ key, label }) => {
      const valueMap = new Map<string, { value: string; display: string; fromNames: string[] }>();

      selectedSantri.forEach(s => {
        const raw = (s as any)[key];
        if (!isFilled(raw)) return;
        const valStr = String(raw).trim();
        const normKey = key === 'nama_lengkap' ? formatSantriName(valStr).toLowerCase() : valStr.toLowerCase();
        const display = key === 'nama_lengkap' ? formatSantriName(valStr) : valStr;
        const existing = valueMap.get(normKey);
        const ownerLabel = formatSantriName(s.nama_lengkap);
        if (existing) {
          if (!existing.fromNames.includes(ownerLabel)) existing.fromNames.push(ownerLabel);
        } else {
          valueMap.set(normKey, { value: display, display, fromNames: [ownerLabel] });
        }
      });

      if (valueMap.size > 1) {
        result.push({
          key,
          label,
          options: Array.from(valueMap.values())
        });
      }
    });

    return result;
  }, [selectedSantri, primaryRecord]);

  // Hitung nilai final per kolom untuk pratinjau & payload penggabungan
  const resolvedValues = useMemo(() => {
    if (!primaryRecord) return {} as Partial<Santri> & { catatan?: string };
    const others = selectedSantri.filter(s => s.id !== primaryRecord.id);
    const out: Record<string, any> = {};

    FIELD_DEFINITIONS.forEach(({ key }) => {
      if (fieldChoices[key] !== undefined) {
        out[key] = fieldChoices[key];
        return;
      }
      const pVal = (primaryRecord as any)[key];
      if (isFilled(pVal)) {
        out[key] = key === 'nama_lengkap' ? formatSantriName(String(pVal)) : String(pVal).trim();
        return;
      }
      const donor = others.find(o => isFilled((o as any)[key]));
      if (donor) {
        const dVal = (donor as any)[key];
        out[key] = key === 'nama_lengkap' ? formatSantriName(String(dVal)) : String(dVal).trim();
      }
    });

    // Gabungkan label/asrama
    const allTags = [primaryRecord, ...others].flatMap(r => parseTagsSafe(r.asrama));
    const nonNumbered = Array.from(new Set(allTags.filter(t => !/\d+/.test(t))));
    const finalKelas = out.kelas ? String(out.kelas).trim() : '';
    const firstNumbered = allTags.find(t => /\d+/.test(t));
    const mergedTags = [...nonNumbered];
    if (finalKelas) {
      mergedTags.push(finalKelas);
    } else if (firstNumbered) {
      mergedTags.push(firstNumbered);
    }
    if (mergedTags.length > 0) {
      out.asrama = mergedTags.join(', ');
    }

    // Gabungkan catatan internal dan publik secara terpisah
    const dualNotes = [primaryRecord, ...others].map(r => parseDualCatatanPayload(r.catatan));
    const uniqueInternal: string[] = [];
    const uniquePublic: string[] = [];
    dualNotes.forEach(n => {
      const intTrim = n.internal.trim();
      const pubTrim = n.public.trim();
      if (intTrim && intTrim.replace(/<[^>]*>/g, '').trim() && !uniqueInternal.includes(intTrim)) {
        uniqueInternal.push(intTrim);
      }
      if (pubTrim && pubTrim.replace(/<[^>]*>/g, '').trim() && !uniquePublic.includes(pubTrim)) {
        uniquePublic.push(pubTrim);
      }
    });
    if (uniqueInternal.length > 0 || uniquePublic.length > 0) {
      out.catatan = serializeDualCatatanPayload(uniqueInternal.join('<br/>'), uniquePublic.join('<br/>'));
    }

    return out as Partial<Santri> & { catatan?: string };
  }, [selectedSantri, primaryRecord, fieldChoices]);

  if (!isOpen || selectedSantri.length < 2) return null;

  const handleConfirmMerge = async () => {
    if (!primaryRecord) return;
    setIsMerging(true);
    setErrorMsg(null);
    try {
      const res = await mergeSelectedSantri(
        primaryRecord.id,
        selectedSantri.map(s => s.id),
        resolvedValues
      );
      await syncSingleSantriToBayar(res.updatedSantri).catch(console.error);
      onMerged(res.message);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menggabungkan data santri.');
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="ui-overlay" {...dialogProps} aria-label="Gabungkan Data Santri">
      <div className="ui-modal max-w-4xl">
        {/* Header Sticky */}
        <div className="sticky top-0 z-20 px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 text-white flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-xs shrink-0">
              <GitMerge className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black font-display tracking-tight text-white truncate">
                Gabungkan {selectedSantri.length} Data Santri
              </h3>
              <p className="text-xs text-emerald-200/90 font-medium truncate">
                Pilih Data Utama dan tentukan nilai kolom jika terdapat perbedaan.
              </p>
            </div>
          </div>

          <IconButton
            type="button"
            onClick={onClose}
            disabled={isMerging}
            icon={<X className="w-4 h-4 text-white" />}
            label="Tutup"
            variant="ghost"
            className="text-white hover:bg-white/20"
            size="sm"
          />
        </div>

        {/* Body */}
        <div className="ui-modal-body bg-canvas space-y-4 scrollbar-thin text-xs sm:text-sm">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2" role="alert">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Langkah 1: Pilih Data Utama */}
          <div className="ui-card p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Target className="w-4 h-4 text-emerald-700" />
              <span className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-tight">
                1. Pilih Data Utama (Dipertahankan)
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Data lain yang tidak dipilih sebagai utama akan digabungkan ke Data Utama lalu dihapus. Kolom yang kosong pada Data Utama akan otomatis dilengkapi dari data lain.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {selectedSantri.map(s => {
                const isPrimary = s.id === primaryRecord?.id;
                const filledCount = countFilledFields(s);

                return (
                  <label
                    key={s.id}
                    className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-2.5 ${
                      isPrimary
                        ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20'
                        : 'bg-slate-50/70 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="primarySantri"
                      className="sr-only"
                      checked={isPrimary}
                      onChange={() => {
                        setPrimaryId(s.id);
                        setFieldChoices({});
                      }}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-slate-900 truncate">
                          {formatSantriName(s.nama_lengkap)}
                        </span>
                        <span
                          className={`ui-badge ${
                            s.status === 'Aktif' ? 'ui-badge-emerald' : 'ui-badge-rose'
                          }`}
                        >
                          {s.status || 'Aktif'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-2.5 gap-y-0.5 tabular-nums">
                        {s.nis && <span>NIS: <strong className="font-mono">{s.nis}</strong></span>}
                        {s.kelas && <span>Kelas: <strong>{s.kelas}</strong></span>}
                        {s.no_hp_wali && <span>HP Wali: <strong className="font-mono">{s.no_hp_wali}</strong></span>}
                        <span className="text-emerald-700 font-semibold">{filledCount} kolom terisi</span>
                      </div>
                      {s.alamat_jalan && (
                        <p className="text-[11px] text-slate-500 truncate">{s.alamat_jalan}</p>
                      )}
                    </div>

                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 ${
                        isPrimary
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white border border-slate-200 text-slate-500'
                      }`}
                    >
                      {isPrimary ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> Utama
                        </>
                      ) : (
                        'Digabung'
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Langkah 2: Resolusi Perbedaan Nilai Kolom (jika ada) */}
          {conflicts.length > 0 && (
            <div className="bg-amber-50/70 p-3.5 sm:p-4 rounded-2xl border border-amber-200 shadow-xs space-y-2.5">
              <div className="flex items-center gap-2 pb-2 border-b border-amber-200/70">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span className="text-xs sm:text-sm font-black text-amber-950 uppercase tracking-tight">
                  2. Pilih Nilai Kolom yang Berbeda ({conflicts.length} Kolom)
                </span>
              </div>

              <div className="space-y-2.5">
                {conflicts.map(conflict => {
                  const selectedVal = (resolvedValues as any)[conflict.key] || conflict.options[0]?.value;
                  return (
                    <div
                      key={conflict.key}
                      className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1.5"
                    >
                      <span className="block text-xs font-extrabold text-slate-800">
                        {conflict.label}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {conflict.options.map(opt => {
                          const active = selectedVal === opt.value;
                          return (
                            <label
                              key={opt.value}
                              className={`cursor-pointer px-3 py-1.5 rounded-xl border text-xs transition-all flex items-center gap-1.5 ${
                                active
                                  ? 'bg-emerald-800 text-white border-emerald-900 font-bold shadow-xs'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`conflict-${conflict.key}`}
                                className="sr-only"
                                checked={active}
                                onChange={() =>
                                  setFieldChoices(prev => ({
                                    ...prev,
                                    [conflict.key]: opt.value
                                  }))
                                }
                              />
                              {active && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                              <span>{conflict.key.includes('tanggal') ? formatDateDisplayID(opt.display, opt.display) : opt.display}</span>
                              <span
                                className={`text-[10px] ${
                                  active ? 'text-emerald-200' : 'text-slate-400'
                                }`}
                              >
                                ({opt.fromNames.join(', ')})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Langkah 3: Ringkasan Hasil Penggabungan */}
          <div className="ui-card p-3.5 sm:p-4 space-y-2.5">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Sparkles className="w-4 h-4 text-emerald-700" />
              <span className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-tight">
                {conflicts.length > 0 ? '3. ' : '2. '}Pratinjau Data Gabungan (Hanya Kolom Terisi)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {FIELD_DEFINITIONS.filter(f => isFilled((resolvedValues as any)[f.key])).map(f => (
                <div
                  key={f.key}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <span className="block text-[10px] font-bold text-slate-500 uppercase">
                    {f.label}
                  </span>
                  <span className="text-xs font-bold text-slate-900 break-words tabular-nums">
                    {f.key.includes('tanggal')
                      ? formatDateDisplayID(String((resolvedValues as any)[f.key]), String((resolvedValues as any)[f.key]))
                      : String((resolvedValues as any)[f.key])}
                  </span>
                </div>
              ))}
              {isFilled(resolvedValues.asrama) && (
                <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100 sm:col-span-2 lg:col-span-3">
                  <span className="block text-[10px] font-bold text-emerald-800 uppercase">
                    Gabungan Label / Asrama
                  </span>
                  <span className="text-xs font-bold text-emerald-950">
                    {resolvedValues.asrama}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Sticky */}
        <div className="ui-modal-footer justify-between">
          <span className="text-[11px] text-slate-500 font-medium">
            Riwayat pelanggaran, catatan, prestasi, tagihan, raport, nilai &amp; absensi akan dipindahkan ke Data Utama.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <IconButton
              type="button"
              onClick={onClose}
              disabled={isMerging}
              label="Batal"
              icon={<X className="w-4 h-4" />}
              variant="gray"
            />
            <IconButton
              type="button"
              onClick={handleConfirmMerge}
              disabled={isMerging}
              label={isMerging ? 'Menggabungkan Data...' : 'Gabungkan Data Terpilih'}
              icon={
                isMerging ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <GitMerge className="w-4 h-4" />
                )
              }
              variant="emerald"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
