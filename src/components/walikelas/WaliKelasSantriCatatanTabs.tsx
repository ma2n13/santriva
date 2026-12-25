import {
  Users,
  Search,
  X,
  Eye,
  MessageSquare,
  Save,
  CheckCircle2
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatRataRata } from '../../data/initialRaportData';
import type { WaliKelasStudentSummary } from '../../types/walikelas';

export type WaliKelasFilterCategory = 'semua' | 'perhatian' | 'berprestasi' | 'tunggakan' | 'takzir';

export interface WaliKelasSantriTabProps {
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  filterCategory: WaliKelasFilterCategory;
  onFilterCategoryChange: (cat: WaliKelasFilterCategory) => void;
  filteredStudents: WaliKelasStudentSummary[];
  onOpenDetail: (student: WaliKelasStudentSummary) => void;
  onOpenWaWali: (student: WaliKelasStudentSummary) => void;
}

export function WaliKelasSantriTab({
  searchQuery,
  onSearchQueryChange,
  filterCategory,
  onFilterCategoryChange,
  filteredStudents,
  onOpenDetail,
  onOpenWaWali
}: WaliKelasSantriTabProps) {
  return (
    <div className="space-y-3.5">
      {/* Toolbar Search & Kategori Filter */}
      <div className="ui-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => onSearchQueryChange(e.target.value)}
            placeholder="Cari santri berdasarkan nama / NIS..."
            className="ui-input !pl-9 !pr-8 !py-1.5 !text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="Hapus pencarian"
              title="Hapus pencarian"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
          <span className="text-[11px] font-bold text-slate-500 shrink-0">Filter:</span>
          {(['semua', 'perhatian', 'berprestasi', 'tunggakan', 'takzir'] as const).map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => onFilterCategoryChange(cat)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all border whitespace-nowrap cursor-pointer ${
                filterCategory === cat
                  ? 'bg-emerald-800 text-white border-emerald-800 shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {cat === 'semua' ? 'Semua' :
               cat === 'perhatian' ? 'Perhatian' :
               cat === 'berprestasi' ? 'Berprestasi' :
               cat === 'tunggakan' ? 'Tunggakan' : 'Takzir Aktif'}
            </button>
          ))}
        </div>
      </div>

      {/* Tabel Desktop & Card List Mobile Master Santri */}
      <div className="ui-card overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="ui-empty">
            <Users className="w-8 h-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">Tidak ada data santri yang sesuai</p>
            <p className="text-xs text-slate-500">Ubah kata kunci pencarian atau pilih filter kategori lain.</p>
          </div>
        ) : (
          <>
            {/* MOBILE / TABLET CARD LIST (< lg) */}
            <div className="lg:hidden divide-y divide-slate-100">
              {filteredStudents.map((s, idx) => {
                const isKritis = s.perhatian.level === 'kritis';
                return (
                  <div key={s.santri.id} className={`p-3.5 space-y-2.5 ${isKritis ? 'bg-rose-50/30' : 'bg-white'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-slate-400 tabular-nums">{idx + 1}.</span>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(s)}
                            className="text-left font-bold text-sm text-emerald-950 hover:text-emerald-700 hover:underline cursor-pointer truncate"
                          >
                            {formatSantriName(s.santri.nama_lengkap)}
                          </button>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono tabular-nums block mt-0.5">
                          NIS: {s.santri.nis || '-'} • Asrama {s.santri.asrama || 'Pondok'}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 ${
                        s.perhatian.level === 'kritis' ? 'bg-rose-600 text-white' :
                        s.perhatian.level === 'perhatian' ? 'bg-amber-400 text-emerald-950' :
                        s.perhatian.level === 'istimewa' ? 'bg-emerald-400 text-emerald-950' :
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {s.perhatian.badge_label}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-100 text-center tabular-nums">
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Rerata</span>
                        <strong className="text-xs font-black text-slate-900">{s.akademik.rata_rata > 0 ? formatRataRata(s.akademik.rata_rata) : '-'}</strong>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Hadir</span>
                        <strong className={`text-xs font-black ${s.kehadiran.persentase < 75 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {s.kehadiran.persentase}%
                        </strong>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Takzir</span>
                        <strong className={`text-xs font-black ${s.ketertiban.takzir_belum > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {s.ketertiban.takzir_belum > 0 ? `${s.ketertiban.takzir_belum}` : 'Tertib'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-bold uppercase text-slate-400 block">Bayar</span>
                        <strong className={`text-[10.5px] font-black ${
                          s.keuangan.status_bayar === 'Lunas' ? 'text-emerald-700' :
                          s.keuangan.status_bayar === 'Ada Tunggakan' ? 'text-rose-600' : 'text-slate-600'
                        }`}>
                          {s.keuangan.status_bayar === 'Ada Tunggakan' ? 'Tunggak' : s.keuangan.status_bayar}
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <IconButton
                        onClick={() => onOpenDetail(s)}
                        icon={<Eye className="w-4 h-4" />}
                        label="Buka Detail Santri 360"
                        variant="gray"
                        size="sm"
                      />
                      <IconButton
                        onClick={() => onOpenWaWali(s)}
                        icon={<MessageSquare className="w-4 h-4" />}
                        label="WhatsApp Wali Santri"
                        variant="whatsapp"
                        size="sm"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DESKTOP TABLE (>= lg) */}
            <div className="hidden lg:block ui-table-wrap !border-0 !rounded-none !shadow-none">
              <table className="ui-table min-w-[850px]">
                <thead>
                  <tr>
                    <th className="w-10 text-center">No</th>
                    <th className="w-24 text-center">NIS</th>
                    <th>Nama Santri</th>
                    <th className="text-center w-24">Rerata Nilai</th>
                    <th className="text-center w-24">Kehadiran</th>
                    <th className="text-center w-24">Takziran</th>
                    <th className="text-center w-28">Pembayaran</th>
                    <th className="text-center w-28">Status</th>
                    <th className="text-center w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {filteredStudents.map((s, idx) => {
                    const isKritis = s.perhatian.level === 'kritis';
                    return (
                      <tr
                        key={s.santri.id}
                        className={`hover:bg-emerald-50/20 transition-colors ${isKritis ? 'bg-rose-50/30' : ''}`}
                      >
                        <td className="text-center text-slate-400 font-bold tabular-nums">{idx + 1}</td>
                        <td className="text-center font-mono text-slate-500 text-[11px] tabular-nums">{s.santri.nis || '-'}</td>
                        <td className="font-bold text-slate-900">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(s)}
                            className="text-left font-bold text-emerald-950 hover:text-emerald-700 hover:underline cursor-pointer"
                          >
                            {formatSantriName(s.santri.nama_lengkap)}
                          </button>
                          <span className="text-[10px] text-slate-400 block font-normal">
                            Asrama {s.santri.asrama || 'Pondok'} • {s.santri.jenis_kelamin || '-'}
                          </span>
                        </td>
                        <td className="text-center font-extrabold text-slate-900 tabular-nums">
                          {s.akademik.rata_rata > 0 ? formatRataRata(s.akademik.rata_rata) : '-'}
                        </td>
                        <td className="text-center tabular-nums">
                          <span className={`inline-block px-2 py-0.5 rounded-md font-bold text-[11px] ${
                            s.kehadiran.persentase < 75 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-900'
                          }`}>
                            {s.kehadiran.persentase}%
                          </span>
                        </td>
                        <td className="text-center font-bold tabular-nums">
                          {s.ketertiban.takzir_belum > 0 ? (
                            <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[10.5px]">
                              {s.ketertiban.takzir_belum} Pending
                            </span>
                          ) : (
                            <span className="text-emerald-800 text-[10.5px]">Tertib</span>
                          )}
                        </td>
                        <td className="text-center font-bold">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                            s.keuangan.status_bayar === 'Lunas' ? 'bg-emerald-100 text-emerald-800' :
                            s.keuangan.status_bayar === 'Ada Tunggakan' ? 'bg-rose-100 text-rose-800' :
                            'bg-slate-100 text-slate-600'
                          }`}>
                            {s.keuangan.status_bayar}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            s.perhatian.level === 'kritis' ? 'bg-rose-600 text-white' :
                            s.perhatian.level === 'perhatian' ? 'bg-amber-400 text-emerald-950' :
                            s.perhatian.level === 'istimewa' ? 'bg-emerald-400 text-emerald-950' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {s.perhatian.badge_label}
                          </span>
                        </td>
                        <td className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            <IconButton
                              onClick={() => onOpenDetail(s)}
                              icon={<Eye className="w-3.5 h-3.5" />}
                              label="Buka Detail Santri 360"
                              variant="gray"
                              size="sm"
                            />
                            <IconButton
                              onClick={() => onOpenWaWali(s)}
                              icon={<MessageSquare className="w-3.5 h-3.5" />}
                              label="WhatsApp Wali Santri"
                              variant="whatsapp"
                              size="sm"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export interface WaliKelasCatatanTabProps {
  students: WaliKelasStudentSummary[];
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  catatanInputs: Record<string, string>;
  onCatatanChange: (santriId: string, val: string) => void;
  savingCatatanId: string | null;
  savedCatatanSuccessId: string | null;
  onSaveCatatanRow: (student: WaliKelasStudentSummary) => void;
}

export function WaliKelasCatatanTab({
  students,
  searchQuery,
  onSearchQueryChange,
  catatanInputs,
  onCatatanChange,
  savingCatatanId,
  savedCatatanSuccessId,
  onSaveCatatanRow
}: WaliKelasCatatanTabProps) {
  const filtered = students.filter(s => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.santri.nama_lengkap || '').toLowerCase().includes(q) ||
      (s.santri.nis || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-3.5">
      <div className="ui-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h3 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2 flex-wrap">
            <Save className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-800 shrink-0" />
            <span>Catatan Bimbingan &amp; Raport Wali Kelas</span>
            <span className="ui-badge-emerald tabular-nums">
              Terisi {students.filter(s => (catatanInputs[s.santri.id] || '').trim().length > 0).length} / {students.length}
            </span>
          </h3>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
            Catatan yang Anda simpan di sini otomatis tercetak pada lembar Raport Semester santri.
          </p>
        </div>
        <div className="relative w-full sm:w-56 shrink-0">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => onSearchQueryChange(e.target.value)}
            placeholder="Cari santri..."
            className="ui-input !pl-8 !pr-7 !py-1.5 !text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="Hapus pencarian"
              title="Hapus pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5">
        {filtered.map(s => {
          const isSaving = savingCatatanId === s.santri.id;
          const isSuccess = savedCatatanSuccessId === s.santri.id;

          return (
            <div key={s.santri.id} className="ui-card p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <strong className="text-sm font-extrabold text-slate-900 truncate">
                    {formatSantriName(s.santri.nama_lengkap)}
                  </strong>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    NIS {s.santri.nis || '-'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    s.perhatian.level === 'kritis' ? 'bg-rose-500 text-white' : 'bg-slate-100 text-slate-700'
                  }`}>
                    {s.perhatian.badge_label}
                  </span>
                </div>

                <IconButton
                  onClick={() => onSaveCatatanRow(s)}
                  disabled={isSaving}
                  icon={isSuccess ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  label={isSaving ? 'Menyimpan...' : isSuccess ? 'Tersimpan!' : 'Simpan Catatan'}
                  variant="emerald"
                  size="sm"
                />
              </div>

              <textarea
                rows={2}
                value={catatanInputs[s.santri.id] ?? ''}
                onChange={e => onCatatanChange(s.santri.id, e.target.value)}
                placeholder="Tuliskan catatan perkembangan dan pesan bimbingan wali kelas..."
                className="ui-input !text-xs !py-2 !px-3"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
