import {
  Search,
  Check,
  X,
  Plus,
  Loader2,
  ArrowLeftRight,
  Tag,
  Edit3,
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import {
  getSantriActiveTags,
  type SantriRecord,
  type BulkMatchRow,
} from '../../utils/bulkTaggingHelpers';

export interface BulkTaggingSantriCardProps {
  santri: SantriRecord;
  rowMeta?: BulkMatchRow;
  isChecked: boolean;
  onToggleSelect: (santriId: string) => void;
  availableTags: string[];
  isEditing: boolean;
  isSavingThis: boolean;
  onOpenIndividualEditor: (santri: SantriRecord) => void;
  onCloseIndividualEditor: () => void;
  individualTagSearch: string;
  setIndividualTagSearch: (v: string) => void;
  individualTagsDraft: string[];
  onToggleIndividualDraftTag: (tag: string) => void;
  onSaveIndividualTags: (santri: SantriRecord) => void;
  onQuickRemoveTag: (santri: SantriRecord, tag: string) => void;
  resolvingLineIndex: number | null;
  setResolvingLineIndex: (v: number | null) => void;
  manualPickQuery: string;
  setManualPickQuery: (v: string) => void;
  manualPickCandidates: SantriRecord[];
  onAssignSantriToRow: (lineIndex: number, santri: SantriRecord) => void;
}

export function BulkTaggingSantriCard({
  santri,
  rowMeta: meta,
  isChecked,
  onToggleSelect,
  availableTags,
  isEditing,
  isSavingThis,
  onOpenIndividualEditor,
  onCloseIndividualEditor,
  individualTagSearch,
  setIndividualTagSearch,
  individualTagsDraft,
  onToggleIndividualDraftTag,
  onSaveIndividualTags,
  onQuickRemoveTag,
  resolvingLineIndex,
  setResolvingLineIndex,
  manualPickQuery,
  setManualPickQuery,
  manualPickCandidates,
  onAssignSantriToRow,
}: BulkTaggingSantriCardProps) {
  const currentTags = getSantriActiveTags(santri);
  const filteredDraftTags = individualTagSearch.trim()
    ? availableTags.filter(t => t.toLowerCase().includes(individualTagSearch.trim().toLowerCase()))
    : availableTags;

  return (
    <div
      className={`rounded-2xl border transition-all p-3 sm:p-3.5 ${
        isChecked
          ? 'bg-emerald-50/60 border-emerald-300 shadow-xs'
          : 'bg-white border-slate-200/90 hover:border-emerald-200'
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Checkbox Seleksi Massal */}
        <label className="pt-0.5 shrink-0 cursor-pointer flex items-center" title={`Pilih ${santri.nama_lengkap} untuk tagging massal`}>
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => onToggleSelect(santri.id)}
            className="w-4 h-4 rounded border-slate-300 cursor-pointer"
            aria-label={`Pilih ${santri.nama_lengkap}`}
          />
        </label>

        {/* Info Santri & Tag Terpasang */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Baris Meta Pencarian Massal */}
          {meta && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-mono font-bold text-slate-400">#{meta.lineIndex + 1}</span>
              <span className="text-slate-500">
                Dicari: <strong className="text-slate-700">{meta.query}</strong>
              </span>
              {meta.isManualOverride ? (
                <span className="ui-badge ui-badge-sky">Dipilih Manual</span>
              ) : meta.matchKind === 'exact' ? (
                <span className="ui-badge ui-badge-emerald">Cocok Persis</span>
              ) : meta.matchKind === 'partial' ? (
                <span className="ui-badge ui-badge-sky">Cocok Sebagian ({meta.score}%)</span>
              ) : (
                <span className="ui-badge ui-badge-amber">Mirip {meta.score}%</span>
              )}
            </div>
          )}

          {/* Identitas Santri */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                  {santri.nama_lengkap}
                </h4>
                {santri.jenis_kelamin && (
                  <span
                    className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border ${
                      santri.jenis_kelamin === 'Perempuan'
                        ? 'bg-pink-50 text-pink-700 border-pink-200'
                        : 'bg-sky-50 text-sky-700 border-sky-200'
                    }`}
                  >
                    {santri.jenis_kelamin === 'Perempuan' ? 'P' : 'L'}
                  </span>
                )}
                {santri.status && santri.status !== 'Aktif' && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                    {santri.status}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                {santri.nis ? `NIS: ${santri.nis}` : santri.kode_unik ? `Kode: ${santri.kode_unik}` : 'Santri Buku Induk'}
                {santri.kelas ? ` · Kelas: ${santri.kelas}` : ''}
              </p>
            </div>

            {/* Aksi Individual & Tukar Kandidat */}
            <div className="flex items-center gap-1.5 shrink-0">
              {meta && (
                <IconButton
                  type="button"
                  onClick={() => {
                    setResolvingLineIndex(resolvingLineIndex === meta.lineIndex ? null : meta.lineIndex);
                    setManualPickQuery('');
                  }}
                  icon={<ArrowLeftRight className="w-3.5 h-3.5" />}
                  label="Ganti / Pilih Kandidat Santri Lain untuk Baris Ini"
                  variant={resolvingLineIndex === meta.lineIndex ? 'amber' : 'gray'}
                  size="sm"
                />
              )}
              <IconButton
                type="button"
                onClick={() => onOpenIndividualEditor(santri)}
                disabled={isSavingThis}
                icon={
                  isSavingThis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isEditing ? (
                    <X className="w-3.5 h-3.5" />
                  ) : (
                    <Edit3 className="w-3.5 h-3.5" />
                  )
                }
                label={isEditing ? 'Tutup Editor Tag Individual' : `Edit Tag ${santri.nama_lengkap} Secara Individual`}
                variant={isEditing ? 'dark' : 'emerald'}
                size="sm"
              />
            </div>
          </div>

          {/* Daftar Tag Saat Ini */}
          <div className="flex flex-wrap items-center gap-1.5">
            {currentTags.length === 0 ? (
              <span className="text-[11px] italic text-slate-400 bg-slate-50 border border-dashed border-slate-200 px-2.5 py-0.5 rounded-lg">
                Belum memiliki tag
              </span>
            ) : (
              currentTags.map(tag => {
                const isClassTag = /\d+/.test(tag);
                return (
                  <span
                    key={tag}
                    className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-lg text-[11px] font-bold border ${
                      isClassTag
                        ? 'bg-emerald-800 text-white border-emerald-900'
                        : 'bg-teal-50 text-teal-900 border-teal-200'
                    }`}
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      disabled={isSavingThis}
                      onClick={() => onQuickRemoveTag(santri, tag)}
                      title={`Copot tag "${tag}" dari ${santri.nama_lengkap}`}
                      aria-label={`Copot tag ${tag} dari ${santri.nama_lengkap}`}
                      className={`p-0.5 rounded-md transition-colors ${
                        isClassTag
                          ? 'text-emerald-200 hover:bg-white/15 hover:text-white'
                          : 'text-teal-600 hover:bg-teal-200/70 hover:text-teal-950'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })
            )}
          </div>

          {/* Panel Tukar Kandidat */}
          {meta && resolvingLineIndex === meta.lineIndex && (
            <div className="mt-2 p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold text-amber-950 uppercase tracking-wide">
                  Ganti Santri untuk &quot;{meta.query}&quot;
                </p>
                <IconButton
                  type="button"
                  onClick={() => setResolvingLineIndex(null)}
                  icon={<X className="w-3.5 h-3.5" />}
                  label="Tutup Pilihan Kandidat"
                  variant="ghost"
                  size="sm"
                />
              </div>

              {meta.alternatives.length > 1 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-amber-800">Kandidat Mirip:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {meta.alternatives.map(alt => (
                      <label
                        key={alt.santri.id}
                        onClick={() => onAssignSantriToRow(meta.lineIndex, alt.santri)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                          alt.santri.id === santri.id
                            ? 'bg-amber-500 text-amber-950 border-amber-600'
                            : 'bg-white text-slate-700 border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        <span>{alt.santri.nama_lengkap}</span>
                        <span className="text-[10px] opacity-75">
                          ({alt.santri.kelas || 'Tanpa Kelas'} · {alt.score}%)
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manualPickQuery}
                    onChange={e => setManualPickQuery(e.target.value)}
                    placeholder="Atau ketik nama/NIS santri dari seluruh database..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-amber-300 rounded-xl outline-none focus:border-emerald-500 font-medium"
                  />
                </div>
                {manualPickQuery.trim() && (
                  <div className="max-h-36 overflow-y-auto divide-y divide-amber-100 bg-white rounded-xl border border-amber-200">
                    {manualPickCandidates.length === 0 ? (
                      <p className="p-2.5 text-xs text-slate-400 text-center">Tidak ada santri yang cocok.</p>
                    ) : (
                      manualPickCandidates.map(cand => (
                        <div
                          key={cand.id}
                          onClick={() => onAssignSantriToRow(meta.lineIndex, cand)}
                          className="px-3 py-1.5 hover:bg-emerald-50 cursor-pointer flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-bold text-slate-800 truncate">{cand.nama_lengkap}</span>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {cand.kelas || 'Tanpa Kelas'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Panel Inline Tagging Individual */}
          {isEditing && (
            <div className="mt-2 p-3 rounded-xl bg-slate-50 border border-emerald-200 space-y-2.5 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-950">
                  <Tag className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Atur Tag Individual: {santri.nama_lengkap}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <IconButton
                    type="button"
                    onClick={onCloseIndividualEditor}
                    icon={<X className="w-3.5 h-3.5" />}
                    label="Batal Edit Tag Individual"
                    variant="gray"
                    size="sm"
                  />
                  <IconButton
                    type="button"
                    disabled={isSavingThis}
                    onClick={() => onSaveIndividualTags(santri)}
                    icon={isSavingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    label="Simpan Perubahan Tag Santri Ini"
                    variant="emerald"
                    size="sm"
                  />
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={individualTagSearch}
                  onChange={e => setIndividualTagSearch(e.target.value)}
                  placeholder="Filter tag manajemen label..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-500 font-medium"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-1 scrollbar-thin">
                {filteredDraftTags.map(tag => {
                  const active = individualTagsDraft.some(t => t.toLowerCase() === tag.toLowerCase());
                  return (
                    <label
                      key={tag}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border cursor-pointer select-none transition-all ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={active}
                        onChange={() => onToggleIndividualDraftTag(tag)}
                      />
                      {active ? (
                        <Check className="w-3 h-3 text-emerald-300 shrink-0" />
                      ) : (
                        <Plus className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                      <span>{tag}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
