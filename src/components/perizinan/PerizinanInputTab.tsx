import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronDown, ArrowRight, AlertCircle, AlertTriangle, Info,
  Save, X, History, UserCheck, Calendar
} from 'lucide-react';
import { format, differenceInDays, parseISO, startOfDay } from 'date-fns';
import { formatDateShort } from '../../utils/perizinanDateHelpers';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import { formatSantriName } from '../../utils/nameFormat';
import { isSantriStatusActive } from '../../utils/statusFormat';
import { formatSingleTagLabel } from '../../services/labelService';
import type { PerizinanStudent, PerizinanLog } from '../../hooks/usePerizinanData';

function getStudentDisplayLabels(student: PerizinanStudent): string[] {
  const tags: string[] = [];
  const seen = new Set<string>();
  const addTag = (raw?: string | null) => {
    if (!raw) return;
    raw.split(',').forEach(part => {
      const trimmed = part.trim();
      if (!trimmed) return;
      const formatted = /^\d+[a-z]?$/i.test(trimmed)
        ? formatSingleTagLabel(`Kelas ${trimmed}`)
        : formatSingleTagLabel(trimmed);
      if (!formatted) return;
      const key = formatted.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tags.push(formatted);
      }
    });
  };
  addTag(student.kelas);
  addTag(student.asrama);
  return tags;
}

interface InputTabProps {
  students: PerizinanStudent[];
  activeSectionLabel?: string;
  logs: PerizinanLog[];
  editModeId: string | null;
  setEditModeId: (id: string | null) => void;
  editingLog: { log: PerizinanLog; forceRealization?: boolean } | null;
  setEditingLog: (val: any) => void;
  isPengurus: () => boolean;
  isAdmin: () => boolean;
  handleSaveLog: (
    e: React.FormEvent,
    payload: {
      selectedStudent: string;
      startDate: string;
      endDate: string;
      status: string;
      reason?: string;
      actualReturnDate?: string;
      editModeId?: string | null;
    }
  ) => Promise<boolean>;
  setHistoryModal: (val: { open: boolean; studentName: string | null }) => void;
  getStudentHistoryTimeline: (name: string) => PerizinanLog[];
  activeTab: string;
  setActiveTab: (t: string) => void;
  tabBeforeEdit: string | null;
  setTabBeforeEdit: (t: string | null) => void;
}

export const PerizinanInputTab: React.FC<InputTabProps> = ({
  students,
  activeSectionLabel,
  editModeId,
  setEditModeId,
  editingLog,
  setEditingLog,
  handleSaveLog,
  setHistoryModal,
  getStudentHistoryTimeline,
  setActiveTab,
  tabBeforeEdit,
  setTabBeforeEdit
}) => {
  const [selectedStudent, setSelectedStudent] = useState('');
  const [startDate, setStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState('Izin');
  const [reason, setReason] = useState('');
  const [actualReturnDate, setActualReturnDate] = useState('');
  const [showRealization, setShowRealization] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (editingLog?.log) {
      const { log, forceRealization } = editingLog;
      setSelectedStudent(formatSantriName(log.studentName));
      setStartDate(log.startDate);
      setEndDate(log.endDate);
      setStatus(log.status || 'Izin');
      setReason(log.reason || '');

      if (forceRealization) {
        setActualReturnDate(format(new Date(), 'yyyy-MM-dd'));
        setShowRealization(true);
      } else {
        setActualReturnDate(log.actualReturnDate || '');
        setShowRealization(!!log.actualReturnDate);
      }
    }
  }, [editingLog]);

  const activeStudents = useMemo(() => {
    // Tampilkan seluruh santri berstatus Aktif (termasuk Aktif / Aktif Tanpa Rombel) sesuai bagian labelnya
    return students.filter(s => isSantriStatusActive(s.status));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const searchTerm = selectedStudent.trim().toLowerCase();
    if (!searchTerm) return activeStudents;
    return activeStudents.filter(s => {
      const labelsText = getStudentDisplayLabels(s).join(' ').toLowerCase();
      return (
        s.name.toLowerCase().includes(searchTerm) ||
        labelsText.includes(searchTerm) ||
        (s.kelas && s.kelas.toLowerCase().includes(searchTerm)) ||
        (s.asrama && s.asrama.toLowerCase().includes(searchTerm))
      );
    });
  }, [activeStudents, selectedStudent]);

  const lastLogInfo = useMemo(() => {
    if (!selectedStudent) return null;
    const history = getStudentHistoryTimeline(selectedStudent);
    if (history.length === 0) return null;

    const lastLog = history[0];
    const today = startOfDay(new Date());
    try {
      const lastReturnDate = lastLog.actualReturnDate
        ? startOfDay(parseISO(lastLog.actualReturnDate))
        : startOfDay(parseISO(lastLog.endDate));

      let lateDays = 0;
      let isLateReturn = false;

      if (lastLog.actualReturnDate) {
        lateDays = differenceInDays(startOfDay(parseISO(lastLog.actualReturnDate)), startOfDay(parseISO(lastLog.endDate)));
        isLateReturn = lateDays > 0;
      } else {
        const plan = startOfDay(parseISO(lastLog.endDate));
        if (today > plan) {
          lateDays = differenceInDays(today, plan);
          isLateReturn = true;
        }
      }

      return {
        lastReturnDate,
        durationUntilNow: differenceInDays(today, lastReturnDate),
        returnStatus: lastLog.actualReturnDate ? 'Sudah Kembali' : 'Belum Kembali',
        leaveType: lastLog.status,
        isLateReturn,
        lateDays
      };
    } catch {
      return null;
    }
  }, [selectedStudent, getStudentHistoryTimeline]);

  const resetForm = () => {
    setEditModeId(null);
    if (setEditingLog) setEditingLog(null);
    setSelectedStudent('');
    setStartDate(format(new Date(), 'yyyy-MM-dd'));
    setEndDate('');
    setReason('');
    setActualReturnDate('');
    setStatus('Izin');
    setShowRealization(false);

    if (tabBeforeEdit) {
      setActiveTab(tabBeforeEdit);
      setTabBeforeEdit(null);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent.trim()) return;

    // Validasi apakah santri ada di daftar santri aktif sesuai bagian labelnya (kecuali saat edit riwayat log lama)
    const activeStudentMatch = activeStudents.find(
      s => s.name.toLowerCase() === selectedStudent.trim().toLowerCase()
    );

    if (!activeStudentMatch && !editModeId) {
      alert(`Santri "${selectedStudent}" tidak ditemukan dalam daftar santri berstatus AKTIF di Buku Induk. Silakan pilih santri aktif yang terdaftar.`);
      return;
    }

    const success = await handleSaveLog(e, {
      selectedStudent: formatSantriName(selectedStudent),
      startDate,
      endDate,
      status,
      reason,
      actualReturnDate,
      editModeId
    });
    if (success) resetForm();
  };

  return (
    <div className="max-w-xl mx-auto animate-in fade-in duration-300 pb-12">
      <div className="ui-card p-5 sm:p-6 rounded-3xl">
        
        {/* Header Form */}
        <div className="flex justify-between items-center gap-3 mb-5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {editModeId ? 'Edit Catatan Kepulangan' : 'Input Izin Pulang Santri'}
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {editModeId ? 'Perbarui data catatan atau konfirmasi kembali' : 'Catat perizinan pulang santri secara individu'}
              </p>
            </div>
          </div>

          {editModeId && (
            <IconButton
              type="button"
              onClick={resetForm}
              icon={<X className="w-4 h-4" />}
              label="Batal Edit"
              variant="rose"
              size="sm"
              title="Batal Edit"
              aria-label="Batal Edit"
            />
          )}
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          
          {/* Autocomplete Nama Santri */}
          <div className="relative" ref={wrapperRef}>
            <label className="ui-label">Nama Santri</label>
            <input
              type="text"
              required
              aria-label="Nama Santri"
              className="ui-input"
              value={selectedStudent}
              onChange={(e) => {
                setSelectedStudent(e.target.value);
                setDropdownOpen(true);
              }}
              onFocus={() => setDropdownOpen(true)}
              placeholder="Ketik nama santri aktif atau kelas..."
              disabled={editModeId !== null}
            />

            {dropdownOpen && !editModeId && (
              <div className="absolute z-40 w-full mt-1.5 bg-white rounded-2xl shadow-pop border border-slate-200/80 max-h-72 overflow-y-auto divide-y divide-slate-50">
                <div className="sticky top-0 z-10 px-4 py-2 bg-slate-50/95 backdrop-blur-xs border-b border-slate-100 flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>
                    Menampilkan {filteredStudents.length} dari {activeStudents.length} santri aktif
                    {activeSectionLabel ? ` • ${activeSectionLabel}` : ''}
                  </span>
                </div>
                {filteredStudents.length > 0 ? (
                  filteredStudents.map((s, i) => {
                    const displayLabels = getStudentDisplayLabels(s);
                    return (
                      <div
                        key={s.id || i}
                        className="px-4 py-2.5 text-sm hover:bg-emerald-50 hover:text-emerald-900 cursor-pointer transition-colors flex items-center justify-between gap-2"
                        onClick={() => {
                          setSelectedStudent(s.name);
                          setDropdownOpen(false);
                        }}
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-800">{s.name}</span>
                          {displayLabels.length > 0 && (
                            <span className="ml-2 text-[11px] text-slate-500 font-medium">
                              {displayLabels.join(' • ')}
                            </span>
                          )}
                        </div>
                        <span className="ui-badge ui-badge-emerald shrink-0">
                          {s.status?.toUpperCase().includes('TANPA ROMBEL') ? 'Aktif (Non-Rombel)' : (s.status || 'Aktif')}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="p-4 text-center text-xs text-slate-500">
                    Tidak ditemukan santri aktif dengan nama "{selectedStudent}".
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Banner Riwayat Terakhir jika santri sudah dipilih */}
          {selectedStudent && lastLogInfo && !editModeId && (
            <div
              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 animate-in fade-in duration-200 ${
                lastLogInfo.leaveType === 'Tanpa Izin' || lastLogInfo.isLateReturn
                  ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                  : 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="text-xs space-y-0.5">
                <p className="font-bold flex items-center gap-1.5">
                  {lastLogInfo.leaveType === 'Tanpa Izin' || lastLogInfo.isLateReturn ? (
                    <AlertTriangle size={14} className="text-rose-600" />
                  ) : (
                    <Info size={14} className="text-emerald-700" />
                  )}
                  <span>Status Terakhir: <strong>{lastLogInfo.returnStatus}</strong> ({lastLogInfo.leaveType})</span>
                </p>
                {lastLogInfo.isLateReturn && (
                  <p className="font-black text-rose-600 flex items-center gap-1">
                    <AlertCircle size={12} /> Pernah Telat: {lastLogInfo.lateDays} Hari
                  </p>
                )}
                <p className="text-[11px] opacity-80">
                  Terakhir Balik: {formatDateShort(lastLogInfo.lastReturnDate.toISOString())}
                </p>
              </div>

              <IconButton
                type="button"
                onClick={() => setHistoryModal({ open: true, studentName: selectedStudent })}
                icon={<History className="w-3.5 h-3.5" />}
                label="Lihat Riwayat"
                variant={lastLogInfo.isLateReturn ? 'rose' : 'emerald'}
                size="sm"
                title="Lihat Riwayat Santri"
                aria-label="Lihat Riwayat Santri"
              />
            </div>
          )}

          {/* Pilihan Status Izin / Tanpa Izin */}
          <div>
            <label className="ui-label">
              Status Kepulangan
            </label>
            <div role="radiogroup" aria-label="Status Kepulangan" className="grid grid-cols-2 gap-2.5">
              {['Izin', 'Tanpa Izin'].map(opt => (
                <button
                  type="button"
                  key={opt}
                  role="radio"
                  aria-checked={status === opt}
                  onClick={() => setStatus(opt)}
                  className={`min-h-[42px] py-2.5 text-center rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20 ${
                    status === opt
                      ? opt === 'Izin'
                        ? 'bg-emerald-800 text-white border-emerald-900 shadow-soft'
                        : 'bg-rose-600 text-white border-rose-700 shadow-soft'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {/* Tanggal Pulang & Rencana Balik */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label">
                Tanggal Pulang (DD/MM/YYYY)
              </label>
              <IndoDateInput
                showCalendarIcon
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="ui-input"
              />
            </div>
            <div>
              <label className="ui-label">
                Rencana Balik Pondok (DD/MM/YYYY){status === 'Tanpa Izin' ? ' (Opsional)' : ''}
              </label>
              <IndoDateInput
                showCalendarIcon
                required={status !== 'Tanpa Izin'}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          {/* Alasan / Keperluan */}
          <div>
            <label className="ui-label">
              Alasan / Keperluan (Opsional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="ui-input"
              placeholder="Contoh: Sakit, Acara Keluarga, dll."
            />
          </div>

          {/* Accordion Realisasi Tanggal Balik */}
          <div className="pt-1">
            <div className="flex items-center justify-between gap-3 mb-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2">
              <span className="text-xs font-semibold text-slate-600">
                {showRealization
                  ? 'Tanggal balik realisasi'
                  : 'Isi tanggal balik realisasi (jika sudah kembali ke pondok)'}
              </span>
              <IconButton
                type="button"
                onClick={() => setShowRealization(!showRealization)}
                icon={showRealization ? <ChevronDown size={14} /> : <ArrowRight size={14} />}
                label={showRealization ? 'Sembunyikan Tanggal Balik Realisasi' : 'Isi Tanggal Balik Realisasi'}
                variant="gray"
                size="sm"
                title={showRealization ? 'Sembunyikan Tanggal Balik Realisasi' : 'Isi Tanggal Balik Realisasi'}
                aria-label={showRealization ? 'Sembunyikan Tanggal Balik Realisasi' : 'Isi Tanggal Balik Realisasi'}
              />
            </div>

            {showRealization && (
              <div className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200 animate-in fade-in duration-200">
                <label className="ui-label text-amber-900">
                  Realisasi Kembali Pondok (DD/MM/YYYY)
                </label>
                <IndoDateInput
                  showCalendarIcon
                  value={actualReturnDate}
                  onChange={(e) => setActualReturnDate(e.target.value)}
                  className="ui-input border-amber-300"
                />
              </div>
            )}
          </div>

          {/* Tombol Simpan Form (Icon Reveal sesuai aturan GEMINI.md) */}
          <div className="pt-4 flex justify-end border-t border-slate-100">
            <IconButton
              type="submit"
              icon={editModeId ? <Save className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
              label={editModeId ? "Simpan Perubahan Catatan" : "Simpan Catatan Izin"}
              variant={editModeId ? "amber" : "emerald"}
              size="lg"
              title={editModeId ? "Simpan Perubahan Catatan" : "Simpan Catatan Izin"}
              aria-label={editModeId ? "Simpan Perubahan Catatan" : "Simpan Catatan Izin"}
            />
          </div>
        </form>
      </div>
    </div>
  );
};

export default PerizinanInputTab;
