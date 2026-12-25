import React from 'react';
import {
  Clock,
  X,
  Check,
  Layers,
  Search,
  CheckCircle2,
  Phone,
  RefreshCw,
  Save,
  UserCheck,
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { formatSantriName } from '../../utils/nameFormat';
import { formatWhatsAppUrl } from '../../utils/phoneFormat';
import { formatDateLongID, formatDateTimeShortID } from '../../utils/dateFormat';
import {
  KBM_HOURS,
  STATUS_META,
  type KbmStatus,
  type KbmStudentSplit,
  type KbmDayAgenda,
  type KbmStatusDetailItem,
} from '../../services/kbmAbsensiService';
import type { Santri } from '../../types';

// ==========================================
// MODAL 1: ATUR AGENDA HARI / JAM KHUSUS
// ==========================================
export interface KbmAgendaModalProps {
  isOpen: boolean;
  onClose: () => void;
  agendaFormDate: string;
  setAgendaFormDate: (v: string) => void;
  agendaFormStatus: 'normal' | 'libur' | 'khusus';
  setAgendaFormStatus: (v: 'normal' | 'libur' | 'khusus') => void;
  agendaFormHours: number[];
  setAgendaFormHours: (v: number[]) => void;
  agendaFormDesc: string;
  setAgendaFormDesc: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function KbmAgendaModal({
  isOpen,
  onClose,
  agendaFormDate,
  setAgendaFormDate,
  agendaFormStatus,
  setAgendaFormStatus,
  agendaFormHours,
  setAgendaFormHours,
  agendaFormDesc,
  setAgendaFormDesc,
  onSubmit,
}: KbmAgendaModalProps) {
  const { handleProps: agendaDragHandle, modalStyle: agendaModalStyle } = useDraggableModal(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Atur Status Jam KBM" className="ui-overlay">
      <div style={agendaModalStyle} className="ui-modal max-w-md">
        <div {...agendaDragHandle} className="ui-modal-header cursor-move select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">Atur Status Jam KBM</h3>
              <p className="text-[11px] text-slate-500 truncate">Antisipasi hari libur atau rapat guru</p>
            </div>
          </div>
          <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Tutup modal status jam KBM" variant="ghost" size="sm" />
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-3.5">
            <div>
              <label className="ui-label uppercase">Tanggal (DD/MM/YYYY)</label>
              <IndoDateInput
                showCalendarIcon
                required
                value={agendaFormDate}
                onChange={e => setAgendaFormDate(e.target.value)}
                className="ui-input font-bold"
              />
            </div>

            <div>
              <label className="ui-label uppercase">Status Hari KBM</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAgendaFormStatus('normal');
                    setAgendaFormHours([1, 2, 3, 4, 5, 6, 7]);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                    agendaFormStatus === 'normal'
                      ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                  }`}
                >
                  Normal (7 Jam)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAgendaFormStatus('khusus');
                    if (agendaFormHours.length === 0) setAgendaFormHours([1, 2, 3, 4]);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                    agendaFormStatus === 'khusus'
                      ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                  }`}
                >
                  Jam Khusus
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAgendaFormStatus('libur');
                    setAgendaFormHours([]);
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all ${
                    agendaFormStatus === 'libur'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-white'
                  }`}
                >
                  Libur Penuh
                </button>
              </div>
            </div>

            {agendaFormStatus === 'khusus' && (
              <div>
                <label className="ui-label uppercase">Pilih Jam yang Masuk / Aktif</label>
                <div className="flex gap-1.5">
                  {KBM_HOURS.map(jam => {
                    const isActive = agendaFormHours.includes(jam);
                    return (
                      <button
                        key={jam}
                        type="button"
                        onClick={() => {
                          if (isActive) {
                            setAgendaFormHours(agendaFormHours.filter(j => j !== jam));
                          } else {
                            setAgendaFormHours([...agendaFormHours, jam].sort());
                          }
                        }}
                        className={`flex-1 py-2 text-xs font-black rounded-xl border transition-all tabular-nums ${
                          isActive
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-slate-100 text-slate-400 border-slate-200'
                        }`}
                      >
                        {jam}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-400 mt-1">Klik nomor jam untuk mengaktifkan / menonaktifkan.</p>
              </div>
            )}

            <div>
              <label className="ui-label uppercase">Keterangan / Agenda</label>
              <input
                type="text"
                placeholder="Misal: Rapat Asatidz jam 5-7, Libur Tasya'ur, dll."
                value={agendaFormDesc}
                onChange={e => setAgendaFormDesc(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          <div className="ui-modal-footer">
            <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Batal" variant="gray" />
            <IconButton type="submit" icon={<Check className="w-4 h-4" />} label="Simpan Pengaturan" variant="emerald" />
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// MODAL 2: ATUR KELAS KHUSUS (JAM 1-4 vs 5-7)
// ==========================================
export interface KbmSplitModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingSplit: KbmStudentSplit | null;
  santriList: Santri[];
  searchedActiveSantri: Santri[];
  splitSantriId: string;
  setSplitSantriId: (v: string) => void;
  splitSearchText: string;
  setSplitSearchText: (v: string) => void;
  splitKelas14: string;
  setSplitKelas14: (v: string) => void;
  splitKelas57: string;
  setSplitKelas57: (v: string) => void;
  classList: string[];
  onSubmit: (e: React.FormEvent) => void;
}

export function KbmSplitModal({
  isOpen,
  onClose,
  editingSplit,
  santriList,
  searchedActiveSantri,
  splitSantriId,
  setSplitSantriId,
  splitSearchText,
  setSplitSearchText,
  splitKelas14,
  setSplitKelas14,
  splitKelas57,
  setSplitKelas57,
  classList,
  onSubmit,
}: KbmSplitModalProps) {
  const { handleProps: splitDragHandle, modalStyle: splitModalStyle } = useDraggableModal(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Atur Santri Lintas Jam" className="ui-overlay">
      <div style={splitModalStyle} className="ui-modal max-w-md">
        <div {...splitDragHandle} className="ui-modal-header cursor-move select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {editingSplit ? 'Edit Pembagian Jam Siswa' : 'Atur Santri Lintas Jam'}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">Kelas jam 1-4 berbeda dengan jam 5-7</p>
            </div>
          </div>
          <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Tutup modal santri lintas jam" variant="ghost" size="sm" />
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                Pilih Santri (Status Aktif)
              </label>

              {editingSplit ? (
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs font-bold text-emerald-950 flex items-center justify-between">
                  <span>{formatSantriName(santriList.find(s => s.id === splitSantriId)?.nama_lengkap || '')}</span>
                  <span className="text-[10px] bg-emerald-200/60 px-2 py-0.5 rounded text-emerald-800 font-bold">Terkunci</span>
                </div>
              ) : (
                <div className="relative">
                  <div className="relative">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Ketik nama atau kelas santri aktif..."
                      value={splitSearchText}
                      onChange={e => {
                        setSplitSearchText(e.target.value);
                        if (splitSantriId) setSplitSantriId('');
                      }}
                      className="w-full pl-9 pr-8 py-2.5 border border-gray-200 rounded-xl text-xs sm:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 outline-none bg-gray-50/60 focus:bg-white transition-all"
                    />
                    {splitSearchText && (
                      <button
                        type="button"
                        onClick={() => { setSplitSearchText(''); setSplitSantriId(''); }}
                        className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-700 text-xs font-bold"
                        title="Hapus pencarian"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {splitSantriId && (
                    <div className="mt-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between animate-in fade-in">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <p className="text-xs font-extrabold text-emerald-950">
                            {formatSantriName(santriList.find(s => s.id === splitSantriId)?.nama_lengkap || '')}
                          </p>
                          <p className="text-[10px] text-emerald-700">
                            Kelas asal: {santriList.find(s => s.id === splitSantriId)?.kelas || 'Tanpa Kelas'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setSplitSantriId(''); setSplitSearchText(''); }}
                        className="text-[11px] font-bold text-rose-600 hover:underline"
                      >
                        Ganti Santri
                      </button>
                    </div>
                  )}

                  {!splitSantriId && splitSearchText.trim().length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-emerald-300 rounded-2xl shadow-xl z-30 divide-y divide-gray-100 animate-in fade-in">
                      {searchedActiveSantri.length === 0 ? (
                        <div className="p-4 text-xs text-gray-400 text-center font-bold">
                          Tidak ada santri aktif dengan kata kunci &quot;{splitSearchText}&quot;
                        </div>
                      ) : (
                        searchedActiveSantri.slice(0, 30).map(s => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSplitSantriId(s.id);
                              setSplitSearchText(formatSantriName(s.nama_lengkap));
                              setSplitKelas14(s.kelas || '');
                              setSplitKelas57(s.kelas || '');
                            }}
                            className="w-full text-left p-2.5 hover:bg-emerald-50/80 transition-colors flex items-center justify-between group"
                          >
                            <div className="min-w-0 pr-2">
                              <span className="font-bold text-xs text-gray-900 group-hover:text-emerald-900 block truncate">
                                {formatSantriName(s.nama_lengkap)}
                              </span>
                              <span className="text-[10px] text-gray-500">
                                Kelas: <b className="text-gray-700">{s.kelas || '-'}</b> {s.nis ? `• NIS: ${s.nis}` : ''}
                              </span>
                            </div>
                            <span className="shrink-0 text-[10px] font-extrabold text-emerald-700 bg-emerald-100/70 px-2.5 py-1 rounded-xl group-hover:bg-emerald-700 group-hover:text-white transition-all">
                              Pilih
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-emerald-800 uppercase mb-1">
                  Kelas Jam 1 - 4
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: 10 IPA"
                  value={splitKelas14}
                  onChange={e => setSplitKelas14(e.target.value)}
                  list="kbm-class-suggestions-split"
                  className="w-full border border-emerald-300 p-2.5 rounded-xl font-bold text-xs sm:text-sm bg-emerald-50/30 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 shadow-xs"
                />
                <p className="text-[10px] text-gray-400 mt-0.5">Pagi / Sesi awal</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-800 uppercase mb-1">
                  Kelas Jam 5 - 7
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: 12 Takhasus"
                  value={splitKelas57}
                  onChange={e => setSplitKelas57(e.target.value)}
                  list="kbm-class-suggestions-split"
                  className="w-full border border-amber-300 p-2.5 rounded-xl font-bold text-xs sm:text-sm bg-amber-50/30 outline-none focus:bg-white focus:ring-2 focus:ring-amber-500 shadow-xs"
                />
                <p className="text-[10px] text-gray-400 mt-0.5">Siang / Sesi akhir</p>
              </div>
            </div>

            <datalist id="kbm-class-suggestions-split">
              {classList.map(k => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </div>

          <div className="ui-modal-footer">
            <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Batal" variant="gray" />
            <IconButton type="submit" icon={<Check className="w-4 h-4" />} label="Simpan Pengaturan" variant="emerald" />
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// MODAL 0: DETAIL DATA & KELAS SANTRI
// ==========================================
export interface KbmStudentDetailModalProps {
  student: Santri | null;
  onClose: () => void;
  detailIsSplit: boolean;
  setDetailIsSplit: (v: boolean) => void;
  detailKelas14: string;
  setDetailKelas14: (v: string) => void;
  detailKelas57: string;
  setDetailKelas57: (v: string) => void;
  savingDetailSplit: boolean;
  classList: string[];
  onSubmit: (e: React.FormEvent) => void;
}

export function KbmStudentDetailModal({
  student,
  onClose,
  detailIsSplit,
  setDetailIsSplit,
  detailKelas14,
  setDetailKelas14,
  detailKelas57,
  setDetailKelas57,
  savingDetailSplit,
  classList,
  onSubmit,
}: KbmStudentDetailModalProps) {
  const { handleProps: detailDragHandle, modalStyle: detailModalStyle } = useDraggableModal(Boolean(student), onClose);
  if (!student) return null;

  const phoneNumber = (student as any).no_hp || (student as any).no_wa || student.no_hp_wali || student.no_hp_santri;

  return (
    <div className="ui-overlay">
      <div style={detailModalStyle} className="ui-modal max-w-lg">
        <div {...detailDragHandle} className="ui-modal-header cursor-move select-none">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-800 to-teal-600 text-white flex items-center justify-center font-black text-sm shadow-sm shrink-0">
              {student.nama_lengkap.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-slate-900 leading-tight truncate">
                {formatSantriName(student.nama_lengkap)}
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                Data Buku Induk Santri &amp; Pengaturan Kelas KBM
              </p>
            </div>
          </div>
          <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Tutup detail santri" variant="ghost" size="sm" />
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">NIS</span>
                <span className="text-xs font-black text-slate-800 tabular-nums">{student.nis || '-'}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">NISN</span>
                <span className="text-xs font-black text-slate-800 tabular-nums">{student.nisn || '-'}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Kelas Induk</span>
                <span className="text-xs font-black text-emerald-800">{student.kelas || 'Belum diatur'}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Asrama</span>
                <span className="text-xs font-bold text-slate-700">{student.asrama || '-'}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Wali Santri</span>
                <span className="text-xs font-bold text-slate-800 truncate block">{student.nama_wali || '-'}</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Status Santri</span>
                <span className="ui-badge ui-badge-emerald mt-0.5">{student.status || 'Aktif'}</span>
              </div>
              {phoneNumber && (
                <div className="bg-emerald-50/60 p-3 rounded-xl border border-emerald-200/80 col-span-2 sm:col-span-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase block">Kontak / WhatsApp Wali</span>
                    <span className="text-xs font-black text-emerald-950 font-mono tabular-nums">{phoneNumber}</span>
                  </div>
                  <a
                    href={formatWhatsAppUrl(
                      phoneNumber || '',
                      `Assalamu'alaikum, terkait santri ananda ${formatSantriName(student.nama_lengkap)} di MTs-MA Daruttauhid.`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    title="Hubungi Wali via WhatsApp"
                    aria-label="Hubungi Wali via WhatsApp"
                    className="inline-flex items-center justify-center p-2.5 min-h-[38px] min-w-[38px] rounded-xl bg-[#128C7E] text-white hover:bg-[#0e7468] transition-colors shadow-xs shrink-0"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="bg-emerald-50/50 p-3.5 rounded-2xl border border-emerald-100">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={detailIsSplit}
                    onChange={e => setDetailIsSplit(e.target.checked)}
                    className="w-4 h-4 text-emerald-800 rounded focus:ring-emerald-500 mt-0.5 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-black text-emerald-950 block">
                      Ikuti Kelas Berbeda di Jam 1-4 dan Jam 5-7 (Lintas Jam)
                    </span>
                    <span className="text-[11px] text-emerald-800/80 leading-relaxed block mt-0.5">
                      Centang jika santri ini pada jam 1-4 masuk kelas tertentu dan pada jam 5-7 berpindah ke kelas lain.
                    </span>
                  </div>
                </label>

                {detailIsSplit && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3.5 pt-3 border-t border-emerald-200/60 animate-in fade-in">
                    <div>
                      <label className="ui-label text-emerald-900 uppercase">Kelas Jam 1 - 4</label>
                      <input
                        type="text"
                        required={detailIsSplit}
                        placeholder="Contoh: Kelas 10 PUTRA"
                        value={detailKelas14}
                        onChange={e => setDetailKelas14(e.target.value)}
                        list="kbm-class-suggestions-detail"
                        className="ui-input border-emerald-300 font-bold"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">Sesi pagi</p>
                    </div>

                    <div>
                      <label className="ui-label text-amber-900 uppercase">Kelas Jam 5 - 7</label>
                      <input
                        type="text"
                        required={detailIsSplit}
                        placeholder="Contoh: Kelas 12 PUTRA"
                        value={detailKelas57}
                        onChange={e => setDetailKelas57(e.target.value)}
                        list="kbm-class-suggestions-detail"
                        className="ui-input border-amber-300 font-bold"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">Sesi siang / sore</p>
                    </div>
                  </div>
                )}
              </div>

              <datalist id="kbm-class-suggestions-detail">
                {classList.map(k => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="ui-modal-footer">
            <IconButton type="button" onClick={onClose} icon={<X className="w-4 h-4" />} label="Batal" variant="gray" />
            <IconButton
              type="submit"
              disabled={savingDetailSplit}
              icon={savingDetailSplit ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              label={savingDetailSplit ? 'Menyimpan...' : 'Simpan Pengaturan Kelas'}
              variant="emerald"
            />
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// MODAL 3: SCOPE SIMPAN PRESENSI
// ==========================================
export interface KbmSaveScopeModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  selectedKelas: string;
  displayedStudentsCount: number;
  modifiedHours: number[];
  teacherHoursForSelectedClass: number[];
  dayAgenda: KbmDayAgenda | null;
  onExecuteSave: (scope: 'hours_only' | 'full_day') => void;
}

export function KbmSaveScopeModal({
  isOpen,
  onClose,
  selectedDate,
  selectedKelas,
  displayedStudentsCount,
  modifiedHours,
  teacherHoursForSelectedClass,
  dayAgenda,
  onExecuteSave,
}: KbmSaveScopeModalProps) {
  if (!isOpen) return null;

  const targetHours =
    modifiedHours.length > 0
      ? modifiedHours
      : teacherHoursForSelectedClass.length > 0
      ? teacherHoursForSelectedClass
      : dayAgenda?.jam_aktif || [1, 2, 3, 4, 5, 6, 7];

  return (
    <div className="ui-overlay !z-[85]">
      <div className="ui-modal max-w-md">
        <div className="sticky top-0 z-20 px-4 py-3.5 bg-emerald-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Save className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="text-sm font-extrabold truncate">Pilih Cakupan Simpan Presensi</h3>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/15 hover:text-white"
          />
        </div>
        <div className="ui-modal-body space-y-3 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Tanggal <strong>{formatDateLongID(selectedDate, { withWeekday: true })}</strong> • Kelas <strong>{selectedKelas === 'all' ? 'Semua Kelas' : selectedKelas}</strong> ({displayedStudentsCount} santri).
          </p>
          <div
            role="button"
            tabIndex={0}
            onClick={() => onExecuteSave('hours_only')}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onExecuteSave('hours_only'); } }}
            className="w-full p-3.5 rounded-2xl border-2 border-sky-200 bg-sky-50/70 hover:bg-sky-100/80 text-left transition cursor-pointer space-y-0.5"
          >
            <span className="font-extrabold text-sky-950 block text-xs sm:text-sm">
              1. Simpan Hanya Jam Pelajaran yang Diinput
            </span>
            <span className="text-[11px] text-sky-800 block">
              Jam target: <strong>Jam ke-{targetHours.join(', ')}</strong> (tidak menimpa jam guru lain).
            </span>
          </div>
          <div
            role="button"
            tabIndex={0}
            onClick={() => onExecuteSave('full_day')}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onExecuteSave('full_day'); } }}
            className="w-full p-3.5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 text-left transition cursor-pointer space-y-0.5"
          >
            <span className="font-extrabold text-emerald-950 block text-xs sm:text-sm">
              2. Simpan Semua Jam Pelajaran (1 Hari Penuh)
            </span>
            <span className="text-[11px] text-emerald-800 block">
              Menyimpan seluruh jam aktif hari ini ({(dayAgenda?.jam_aktif || [1, 2, 3, 4, 5, 6, 7]).join(', ')}) sekaligus.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MODAL 4: INFO PENGINPUT PRESENSI PER JAM
// ==========================================
export interface KbmInputterInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  todayInputtersByHour: Record<number, { by: Set<string>; lastAt?: string; count: number }>;
}

export function KbmInputterInfoModal({
  isOpen,
  onClose,
  selectedDate,
  todayInputtersByHour,
}: KbmInputterInfoModalProps) {
  if (!isOpen) return null;

  return (
    <div className="ui-overlay !z-[85]">
      <div className="ui-modal max-w-md">
        <div className="sticky top-0 z-20 px-4 py-3.5 bg-sky-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <UserCheck className="w-4 h-4 text-sky-300 shrink-0" />
            <h3 className="text-sm font-extrabold truncate">Info Penginput Presensi ({formatDateLongID(selectedDate)})</h3>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/15 hover:text-white"
          />
        </div>
        <div className="ui-modal-body space-y-2 text-xs">
          {KBM_HOURS.map(jam => {
            const info = todayInputtersByHour[jam];
            const names = info ? Array.from(info.by) : [];
            return (
              <div key={jam} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
                <div>
                  <span className="font-extrabold text-slate-900">Jam Pelajaran ke-{jam}</span>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {names.length > 0 ? `Diinput oleh: ${names.join(', ')}` : 'Belum ada data tersimpan'}
                  </p>
                </div>
                <div className="text-right text-[10px] text-slate-500 font-semibold shrink-0 tabular-nums">
                  {info?.count ? `${info.count} santri` : '-'}
                  {info?.lastAt && <div className="font-mono">{formatDateTimeShortID(info.lastAt)}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MODAL 5: RINCIAN TANGGAL & JAM STATUS H/T/S/I/A
// ==========================================
export interface KbmStatusDetailModalProps {
  modalData: {
    studentName: string;
    kelas: string;
    status: KbmStatus;
    items: KbmStatusDetailItem[];
  } | null;
  onClose: () => void;
}

export function KbmStatusDetailModal({ modalData, onClose }: KbmStatusDetailModalProps) {
  if (!modalData) return null;

  return (
    <div className="ui-overlay !z-[85]">
      <div className="ui-modal max-w-lg">
        <div className="sticky top-0 z-20 px-4 py-3.5 bg-emerald-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold truncate">
              Riwayat {STATUS_META[modalData.status].label} ({modalData.status})
            </h3>
            <p className="text-[11px] text-emerald-100 truncate">
              {modalData.studentName} • {modalData.kelas} • Total {modalData.items.length} jam pelajaran
            </p>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup Rincian Status"
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/15 hover:text-white"
          />
        </div>
        <div className="ui-modal-body">
          {modalData.items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              Tidak ada catatan {STATUS_META[modalData.status].label} pada bulan ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden text-xs">
              {modalData.items.map((row, idx) => (
                <div key={`${row.tgl}_${row.jam_ke}_${idx}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50">
                  <div>
                    <span className="font-extrabold text-slate-900 block">
                      {formatDateLongID(row.tgl, { withWeekday: true })}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Jam ke-{row.jam_ke}{row.kelas ? ` • ${row.kelas}` : ''}{row.recorded_by ? ` • Penginput: ${row.recorded_by}` : ''}
                    </span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${STATUS_META[modalData.status].badge}`}>
                    {modalData.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
