import React from 'react';
import {
  Tags,
  Search,
  Check,
  X,
  Plus,
  Minus,
  Replace,
  Loader2,
  Tag,
  SlidersHorizontal,
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import type { BulkActionMode } from '../../utils/bulkTaggingHelpers';

export interface BulkTaggingTagPanelProps {
  availableTags: string[];
  filteredAvailableTags: string[];
  classTags: string[];
  otherTags: string[];
  tagCounts: Map<string, number>;
  selectedTagCoverage: Map<string, number>;
  selectedSantriCount: number;
  selectedBulkTags: string[];
  setSelectedBulkTags: (tags: string[]) => void;
  onToggleBulkTag: (tag: string) => void;
  tagSearch: string;
  setTagSearch: (v: string) => void;
  loading: boolean;
  newLabelInput: string;
  setNewLabelInput: (v: string) => void;
  onCreateNewLabel: (e: React.FormEvent) => void;
  bulkActionMode: BulkActionMode;
  setBulkActionMode: (mode: BulkActionMode) => void;
  autoReplaceGradeTag: boolean;
  setAutoReplaceGradeTag: (v: boolean) => void;
  isApplyingBulk: boolean;
  onApplyBulkTagging: () => void;
}

export function BulkTaggingTagPanel({
  availableTags,
  filteredAvailableTags,
  classTags,
  otherTags,
  tagCounts,
  selectedTagCoverage,
  selectedSantriCount,
  selectedBulkTags,
  setSelectedBulkTags,
  onToggleBulkTag,
  tagSearch,
  setTagSearch,
  loading,
  newLabelInput,
  setNewLabelInput,
  onCreateNewLabel,
  bulkActionMode,
  setBulkActionMode,
  autoReplaceGradeTag,
  setAutoReplaceGradeTag,
  isApplyingBulk,
  onApplyBulkTagging,
}: BulkTaggingTagPanelProps) {
  return (
    <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-4">
      <div className="ui-card p-4 space-y-4">
        {/* Header Panel Tag */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
              <Tags className="w-4 h-4 text-emerald-700" />
              Semua Tag Manajemen Label ({availableTags.length})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Klik satu atau beberapa tag untuk diterapkan secara massal ke santri tercentang.
            </p>
          </div>

          {selectedBulkTags.length > 0 && (
            <IconButton
              type="button"
              onClick={() => setSelectedBulkTags([])}
              icon={<X className="w-3.5 h-3.5" />}
              label="Kosongkan Tag Terpilih"
              badge={selectedBulkTags.length}
              badgeColor="bg-emerald-700"
              variant="gray"
              size="sm"
            />
          )}
        </div>

        {/* Pencarian Tag */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={tagSearch}
            onChange={e => setTagSearch(e.target.value)}
            placeholder="Cari tag di Manajemen Label..."
            className="ui-input pl-9 pr-8 py-2 text-xs"
          />
          {tagSearch && (
            <button
              type="button"
              onClick={() => setTagSearch('')}
              title="Hapus kata kunci tag"
              aria-label="Hapus kata kunci tag"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Daftar Semua Tag (Terkelompok: Kelas & Asrama/Lainnya) */}
        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            Memuat daftar tag...
          </div>
        ) : (
          <div className="space-y-3.5 max-h-[38vh] overflow-y-auto pr-1 scrollbar-thin">
            {classTags.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-900">
                  Tag Kelas &amp; Tingkat ({classTags.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {classTags.map(tag => {
                    const isSelected = selectedBulkTags.includes(tag);
                    const totalCount = tagCounts.get(tag) || 0;
                    const coveredCount = selectedTagCoverage.get(tag) || 0;
                    return (
                      <label
                        key={tag}
                        title={`${tag} · Total ${totalCount} santri${
                          selectedSantriCount > 0
                            ? ` (${coveredCount}/${selectedSantriCount} santri terpilih sudah memiliki tag ini)`
                            : ''
                        }`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer select-none transition-all ${
                          isSelected
                            ? 'bg-emerald-800 text-white border-emerald-900 shadow-xs ring-2 ring-emerald-500/25'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={isSelected}
                          onChange={() => onToggleBulkTag(tag)}
                        />
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <Tag className="w-3 h-3 text-emerald-600/70 shrink-0" />
                        )}
                        <span>{tag}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-md font-extrabold ${
                            isSelected ? 'bg-white/15 text-emerald-100' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {totalCount}
                        </span>
                        {coveredCount > 0 && (
                          <span
                            className={`text-[10px] px-1 py-0.2 rounded-md font-black ${
                              isSelected ? 'bg-amber-400 text-emerald-950' : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            ✓{coveredCount}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {otherTags.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-teal-900">
                  Tag Asrama, Program &amp; Lainnya ({otherTags.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {otherTags.map(tag => {
                    const isSelected = selectedBulkTags.includes(tag);
                    const totalCount = tagCounts.get(tag) || 0;
                    const coveredCount = selectedTagCoverage.get(tag) || 0;
                    return (
                      <label
                        key={tag}
                        title={`${tag} · Total ${totalCount} santri${
                          selectedSantriCount > 0
                            ? ` (${coveredCount}/${selectedSantriCount} santri terpilih sudah memiliki tag ini)`
                            : ''
                        }`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer select-none transition-all ${
                          isSelected
                            ? 'bg-teal-800 text-white border-teal-900 shadow-xs ring-2 ring-teal-500/25'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-teal-50 hover:border-teal-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={isSelected}
                          onChange={() => onToggleBulkTag(tag)}
                        />
                        {isSelected ? (
                          <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        ) : (
                          <Tag className="w-3 h-3 text-teal-600/70 shrink-0" />
                        )}
                        <span>{tag}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-md font-extrabold ${
                            isSelected ? 'bg-white/15 text-teal-100' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {totalCount}
                        </span>
                        {coveredCount > 0 && (
                          <span
                            className={`text-[10px] px-1 py-0.2 rounded-md font-black ${
                              isSelected ? 'bg-amber-400 text-teal-950' : 'bg-teal-100 text-teal-800'
                            }`}
                          >
                            ✓{coveredCount}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {filteredAvailableTags.length === 0 && (
              <p className="text-center text-xs text-slate-400 py-4 font-semibold">
                Tidak ada tag yang cocok dengan &quot;{tagSearch}&quot;.
              </p>
            )}
          </div>
        )}

        {/* Form Buat Label Baru Langsung ke Manajemen Label */}
        <form onSubmit={onCreateNewLabel} className="pt-3 border-t border-slate-100 flex items-center gap-2">
          <input
            type="text"
            value={newLabelInput}
            onChange={e => setNewLabelInput(e.target.value)}
            placeholder="+ Buat tag baru ke Manajemen Label..."
            className="ui-input py-2 text-xs flex-1"
          />
          <IconButton
            type="submit"
            disabled={!newLabelInput.trim()}
            icon={<Plus className="w-4 h-4" />}
            label="Tambahkan Label Baru ke Manajemen Label"
            variant="emerald"
            size="sm"
          />
        </form>

        {/* Pengaturan Mode Aksi Massal */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
            Mode Aksi Tagging Massal
          </p>

          <div className="grid grid-cols-3 gap-2">
            <label
              className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center cursor-pointer transition-all select-none ${
                bulkActionMode === 'add'
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-500/20'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="bulkActionMode"
                className="sr-only"
                checked={bulkActionMode === 'add'}
                onChange={() => setBulkActionMode('add')}
              />
              <Plus className={`w-4 h-4 ${bulkActionMode === 'add' ? 'text-emerald-700' : 'text-slate-400'}`} />
              <span className="text-[11px] font-extrabold">Tambah</span>
            </label>

            <label
              className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center cursor-pointer transition-all select-none ${
                bulkActionMode === 'remove'
                  ? 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-500/20'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="bulkActionMode"
                className="sr-only"
                checked={bulkActionMode === 'remove'}
                onChange={() => setBulkActionMode('remove')}
              />
              <Minus className={`w-4 h-4 ${bulkActionMode === 'remove' ? 'text-rose-600' : 'text-slate-400'}`} />
              <span className="text-[11px] font-extrabold">Copot</span>
            </label>

            <label
              className={`flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border text-center cursor-pointer transition-all select-none ${
                bulkActionMode === 'replace'
                  ? 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-500/20'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="bulkActionMode"
                className="sr-only"
                checked={bulkActionMode === 'replace'}
                onChange={() => setBulkActionMode('replace')}
              />
              <Replace className={`w-4 h-4 ${bulkActionMode === 'replace' ? 'text-amber-700' : 'text-slate-400'}`} />
              <span className="text-[11px] font-extrabold">Ganti Total</span>
            </label>
          </div>

          {bulkActionMode === 'add' && (
            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer text-[11px] text-slate-600 font-medium">
              <input
                type="checkbox"
                checked={autoReplaceGradeTag}
                onChange={e => setAutoReplaceGradeTag(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                Otomatis gantikan tag kelas lama jika menambah tag kelas baru (menjaga 1 santri tetap 1 tingkat kelas).
              </span>
            </label>
          )}

          {/* Ringkasan Eksekusi + Tombol Terapkan */}
          <div className="p-3 rounded-2xl bg-slate-900 text-white flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wide">
                {bulkActionMode === 'add'
                  ? 'Tambahkan Tag Massal'
                  : bulkActionMode === 'remove'
                    ? 'Copot Tag Massal'
                    : 'Ganti Seluruh Tag Massal'}
              </p>
              <p className="text-xs text-slate-200 leading-snug">
                {selectedSantriCount === 0 || selectedBulkTags.length === 0 ? (
                  <span className="text-slate-400">
                    Pilih santri ({selectedSantriCount}) &amp; pilih tag ({selectedBulkTags.length})
                  </span>
                ) : (
                  <>
                    <strong>{selectedBulkTags.join(', ')}</strong> →{' '}
                    <strong className="text-emerald-300">{selectedSantriCount} santri</strong>
                  </>
                )}
              </p>
            </div>

            <IconButton
              type="button"
              onClick={onApplyBulkTagging}
              disabled={isApplyingBulk || selectedSantriCount === 0 || selectedBulkTags.length === 0}
              icon={
                isApplyingBulk ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : bulkActionMode === 'remove' ? (
                  <Minus className="w-5 h-5" />
                ) : bulkActionMode === 'replace' ? (
                  <Replace className="w-5 h-5" />
                ) : (
                  <Check className="w-5 h-5" />
                )
              }
              label={
                bulkActionMode === 'add'
                  ? `Terapkan: Tambah ${selectedBulkTags.length} Tag ke ${selectedSantriCount} Santri`
                  : bulkActionMode === 'remove'
                    ? `Terapkan: Copot ${selectedBulkTags.length} Tag dari ${selectedSantriCount} Santri`
                    : `Terapkan: Ganti Seluruh Tag pada ${selectedSantriCount} Santri`
              }
              badge={selectedSantriCount > 0 && selectedBulkTags.length > 0 ? selectedSantriCount : null}
              badgeColor={bulkActionMode === 'remove' ? 'bg-rose-600' : 'bg-amber-500'}
              variant={bulkActionMode === 'remove' ? 'rose' : bulkActionMode === 'replace' ? 'amber' : 'emerald'}
              size="lg"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
