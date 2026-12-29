import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Home, Activity, Edit2, Users,
  RefreshCw, Download, LogOut
} from 'lucide-react';
import { format, parseISO, isWithinInterval, isValid } from 'date-fns';
import { usePerizinanData, type PerizinanLog } from '../../hooks/usePerizinanData';
import { PerizinanDashboardTab } from './PerizinanDashboardTab';
import { PerizinanTimelineTab } from './PerizinanTimelineTab';
import { PerizinanInputTab } from './PerizinanInputTab';
import { PerizinanBulkInputTab } from './PerizinanBulkInputTab';
import { PerizinanHistoryModal } from './PerizinanHistoryModal';
import { IconButton } from '../common/IconButton';
import { showToast } from '../common/toastBus';
import { formatSantriName } from '../../utils/nameFormat';
import {
  SANTRI_TAG_GROUPS,
  doesSantriMatchTagGroup,
  type SantriTagGroupKey
} from '../../utils/santriTagGroups';

export const PerizinanDashboard: React.FC<{ userProfile?: any }> = ({ userProfile: santrivaUser }) => {
  const [activeSection, setActiveSection] = useState<'semua' | SantriTagGroupKey>('semua');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'timeline' | 'input' | 'bulk_input'>('dashboard');
  const [timelineDaysLimit, setTimelineDaysLimit] = useState(7);
  const [timelineSearchTerm, setTimelineSearchTerm] = useState('');

  // Form State
  const [editModeId, setEditModeId] = useState<string | null>(null);
  const [editingLog, setEditingLog] = useState<{ log: PerizinanLog; forceRealization?: boolean } | null>(null);
  const [tabBeforeEdit, setTabBeforeEdit] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // History Modal
  const [historyModal, setHistoryModal] = useState<{ open: boolean; studentName: string | null }>({
    open: false,
    studentName: null
  });

  const {
    students,
    studentTagMap,
    logs,
    loading,
    toasts,
    removeToast,
    addToast,
    fetchData,
    isPengurus,
    isAdmin,
    handleSaveLog,
    handleDeleteLog,
    handleBulkUpdateRealization,
    handleSaveBulk,
    getStudentHistoryTimeline
  } = usePerizinanData(santrivaUser);

  // Salurkan notifikasi Perizinan ke ToastHost global agar konsisten & bebas bentrok z-index
  useEffect(() => {
    if (toasts.length === 0) return;
    toasts.forEach(t => {
      showToast(t.message, t.type);
      removeToast(t.id);
    });
  }, [toasts, removeToast]);

  // Lookup tag kelas/asrama santri berdasarkan nama untuk membagi 3 bagian utama
  const resolvedTagLookup = useMemo(() => {
    const map: Record<string, { kelas?: string | null; asrama?: string | null; jenis_kelamin?: string | null }> = { ...studentTagMap };
    students.forEach(s => {
      const key = formatSantriName(s.name || '').trim().toLowerCase();
      if (key) {
        map[key] = { kelas: s.kelas, asrama: s.asrama, jenis_kelamin: s.jenis_kelamin };
      }
    });
    return map;
  }, [studentTagMap, students]);

  // Bagi santri dan log kepulangan ke 3 bagian utama: Putra, Putri Lor (Banat Pusat), Putri Kidul
  const studentsBySection = useMemo(() => {
    const grouped: Record<SantriTagGroupKey, typeof students> = {
      putra: [],
      putri_lor: [],
      putri_kidul: []
    };
    students.forEach(s => {
      SANTRI_TAG_GROUPS.forEach(g => {
        if (doesSantriMatchTagGroup(s, g.key)) {
          grouped[g.key].push(s);
        }
      });
    });
    return grouped;
  }, [students]);

  const logsBySection = useMemo(() => {
    const grouped: Record<SantriTagGroupKey, PerizinanLog[]> = {
      putra: [],
      putri_lor: [],
      putri_kidul: []
    };
    logs.forEach(log => {
      const key = formatSantriName(log.studentName || '').trim().toLowerCase();
      const meta = resolvedTagLookup[key];
      const matchedGroups = SANTRI_TAG_GROUPS.filter(g => doesSantriMatchTagGroup(meta, g.key));
      if (matchedGroups.length > 0) {
        matchedGroups.forEach(g => grouped[g.key].push(log));
      } else {
        // Pastikan log dari catatan-kepulangan tanpa tag Supabase tetap tampil (tidak hilang)
        grouped.putra.push(log);
      }
    });
    return grouped;
  }, [logs, resolvedTagLookup]);

  // Jumlah santri yang sedang berizin pulang pada tanggal terpilih per bagian utama (untuk badge bagian)
  const homecomingCountsBySection = useMemo(() => {
    const rawCheck = startDate ? parseISO(startDate) : new Date();
    const checkDate = isValid(rawCheck) ? rawCheck : new Date();
    const isHomeOnDate = (log: PerizinanLog) => {
      if (!log.startDate) return false;
      const start = parseISO(log.startDate);
      if (!isValid(start)) return false;

      if (log.actualReturnDate) {
        const actual = parseISO(log.actualReturnDate);
        return isValid(actual) && checkDate >= start && checkDate < actual;
      }

      if (!log.endDate) return checkDate >= start;
      const end = parseISO(log.endDate);
      if (!isValid(end)) return checkDate >= start;

      return isWithinInterval(checkDate, { start, end }) || checkDate > end;
    };

    return {
      semua: logs.filter(isHomeOnDate).length,
      putra: logsBySection.putra.filter(isHomeOnDate).length,
      putri_lor: logsBySection.putri_lor.filter(isHomeOnDate).length,
      putri_kidul: logsBySection.putri_kidul.filter(isHomeOnDate).length
    };
  }, [logs, logsBySection, startDate]);

  const activeSectionDef = activeSection === 'semua'
    ? { key: 'semua', label: 'Semua Bagian (Sinkron catatan-kepulangan)', description: 'Menampilkan seluruh data kepulangan yang tersinkronisasi 100% dengan catatan-kepulangan' }
    : (SANTRI_TAG_GROUPS.find(g => g.key === activeSection) || SANTRI_TAG_GROUPS[0]);
  const sectionStudents = activeSection === 'semua' ? students : studentsBySection[activeSection];
  const sectionLogs = activeSection === 'semua' ? logs : logsBySection[activeSection];

  const handleChangeSection = (nextSection: 'semua' | SantriTagGroupKey) => {
    setActiveSection(nextSection);
    setTimelineDaysLimit(7);
    setEditModeId(null);
    setEditingLog(null);
    setTabBeforeEdit(null);
  };

  const handleEditLog = useCallback((log: PerizinanLog, forceRealization = false) => {
    setEditModeId(log.id);
    setEditingLog({ log, forceRealization });
    if (activeTab !== 'input' && activeTab !== 'bulk_input') {
      setTabBeforeEdit(activeTab);
    }
    setActiveTab('input');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  const handleExportJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(logs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `catatan_kepulangan_${format(new Date(), 'yyyy-MM-dd')}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    addToast("Data kepulangan berhasil diunduh dalam format JSON", "success");
  };

  return (
    <div className="ui-page page-enter">
      <div className="ui-card ui-card-body relative">

      {/* HEADER UTAMA MODUL PERIZINAN */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft">
            <LogOut className="w-5 h-5 rotate-180" />
          </div>
          <div className="min-w-0">
            <h2 className="ui-page-title font-display">
              Perizinan Pulang Santri
            </h2>
            <p className="ui-page-subtitle font-medium flex flex-wrap items-center gap-2">
              <span className="truncate">Bagian {activeSectionDef.label}:</span>
              <strong className="ui-badge ui-badge-emerald tabular-nums">
                {sectionLogs.length} Catatan Aktif
              </strong>
            </p>
          </div>
        </div>

        {/* Action Buttons Header */}
        <div className="flex flex-wrap items-center gap-2">
          <IconButton
            onClick={fetchData}
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
            label="Segarkan Data"
            variant="gray"
            size="md"
            title="Segarkan Data Perizinan"
            aria-label="Segarkan Data Perizinan"
          />

          <IconButton
            onClick={handleExportJson}
            icon={<Download className="w-4 h-4" />}
            label="Unduh Cadangan JSON"
            variant="gray"
            size="md"
            title="Unduh Cadangan Catatan Perizinan (JSON)"
            aria-label="Unduh Cadangan Catatan Perizinan (JSON)"
          />
        </div>
      </div>

      {/* 4 PILIHAN BAGIAN: SEMUA BAGIAN + PUTRA, PUTRI LOR, PUTRI KIDUL */}
      <div
        role="tablist"
        aria-label="Bagian Utama Perizinan Pulang Santri"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'semua'}
          title="Semua Bagian — Data 100% sama dengan aplikasi catatan-kepulangan"
          onClick={() => handleChangeSection('semua')}
          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
            activeSection === 'semua'
              ? 'bg-gradient-to-r from-emerald-800 to-emerald-700 text-white border-emerald-800 shadow-md'
              : 'bg-slate-50 hover:bg-emerald-50/60 text-slate-700 border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="min-w-0">
            <span className="block text-xs sm:text-sm font-extrabold truncate">
              Semua Bagian
            </span>
            <span
              className={`block text-[10px] font-semibold mt-0.5 ${
                activeSection === 'semua' ? 'text-emerald-100' : 'text-slate-500'
              }`}
            >
              {logs.length} riwayat &bull; {students.length} santri
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
              activeSection === 'semua'
                ? 'bg-amber-400 text-emerald-950'
                : 'bg-white text-emerald-800 border border-slate-200'
            }`}
            title={`${homecomingCountsBySection.semua} santri pulang pada tanggal terpilih`}
          >
            {homecomingCountsBySection.semua}
          </span>
        </button>

        {SANTRI_TAG_GROUPS.map(group => {
          const isSelected = activeSection === group.key;
          const activeHomeCount = homecomingCountsBySection[group.key];
          const totalSectionLogs = logsBySection[group.key].length;
          return (
            <button
              key={group.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              title={group.description}
              onClick={() => handleChangeSection(group.key)}
              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                isSelected
                  ? 'bg-gradient-to-r from-emerald-800 to-emerald-700 text-white border-emerald-800 shadow-md'
                  : 'bg-slate-50 hover:bg-emerald-50/60 text-slate-700 border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-extrabold truncate">
                  {group.label}
                </span>
                <span
                  className={`block text-[10px] font-semibold mt-0.5 ${
                    isSelected ? 'text-emerald-100' : 'text-slate-500'
                  }`}
                >
                  {totalSectionLogs} riwayat &bull; {studentsBySection[group.key].length} santri
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-black shrink-0 ${
                  isSelected
                    ? 'bg-amber-400 text-emerald-950'
                    : 'bg-white text-emerald-800 border border-slate-200'
                }`}
                title={`${activeHomeCount} santri pulang pada tanggal terpilih`}
              >
                {activeHomeCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* SUB-BAGIAN TAB NAVIGATION BAR */}
      <div role="tablist" aria-label={`Menu Perizinan ${activeSectionDef.label}`} className="flex items-center gap-1 p-1 bg-slate-100/80 rounded-2xl mb-6 w-full sm:w-fit border border-slate-200/80 overflow-x-auto">
        {[
          { id: 'dashboard', label: 'Beranda', icon: Home, show: true },
          { id: 'timeline', label: 'Lini Masa', icon: Activity, show: true },
          { id: 'input', label: 'Catat Izin', icon: Edit2, show: isPengurus() },
          { id: 'bulk_input', label: 'Catat Masal', icon: Users, show: isPengurus() }
        ].map(
          tab =>
            tab.show && (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-label={tab.label}
                title={tab.label}
                onClick={() => {
                  const nextTab = tab.id as any;
                  if (activeTab === 'input' && nextTab !== 'input' && editModeId) {
                    setEditModeId(null);
                    setEditingLog(null);
                    setTabBeforeEdit(null);
                  }
                  setActiveTab(nextTab);
                }}
                className={`flex items-center justify-center gap-2 px-3.5 sm:px-4 min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20 ${
                  activeTab === tab.id
                    ? 'bg-emerald-800 text-white shadow-soft'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <tab.icon className="w-4 h-4 shrink-0" />
                <span className={activeTab === tab.id ? 'inline' : 'hidden sm:inline'}>{tab.label}</span>
              </button>
            )
        )}
      </div>

      {/* MAIN TAB CONTENT */}
      {loading ? (
        <div className="ui-empty py-20 text-emerald-800" role="status" aria-live="polite">
          <RefreshCw className="animate-spin mb-3 w-8 h-8" />
          <span className="text-sm font-semibold text-slate-600">
            Memuat data perizinan...
          </span>
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <PerizinanDashboardTab
              key={activeSection}
              logs={sectionLogs}
              startDate={startDate}
              setStartDate={setStartDate}
              isPengurus={isPengurus}
              isAdmin={isAdmin}
              handleEditLog={handleEditLog}
              handleDeleteLog={handleDeleteLog}
              setHistoryModal={setHistoryModal}
              handleBulkUpdateRealization={handleBulkUpdateRealization}
            />
          )}

          {activeTab === 'timeline' && (
            <PerizinanTimelineTab
              logs={sectionLogs}
              timelineDaysLimit={timelineDaysLimit}
              setTimelineDaysLimit={setTimelineDaysLimit}
              timelineSearchTerm={timelineSearchTerm}
              setTimelineSearchTerm={setTimelineSearchTerm}
              setHistoryModal={setHistoryModal}
            />
          )}

          {activeTab === 'input' && isPengurus() && (
            <PerizinanInputTab
              key={activeSection}
              students={sectionStudents}
              activeSectionLabel={activeSectionDef.label}
              logs={sectionLogs}
              editModeId={editModeId}
              setEditModeId={setEditModeId}
              editingLog={editingLog}
              setEditingLog={setEditingLog}
              isPengurus={isPengurus}
              isAdmin={isAdmin}
              handleSaveLog={handleSaveLog}
              setHistoryModal={setHistoryModal}
              getStudentHistoryTimeline={getStudentHistoryTimeline}
              activeTab={activeTab}
              setActiveTab={(t: string) => setActiveTab(t as any)}
              tabBeforeEdit={tabBeforeEdit}
              setTabBeforeEdit={setTabBeforeEdit}
            />
          )}

          {activeTab === 'bulk_input' && isPengurus() && (
            <PerizinanBulkInputTab
              key={activeSection}
              students={sectionStudents}
              handleSaveBulk={handleSaveBulk}
            />
          )}
        </>
      )}

      {/* Riwayat Lengkap Santri Modal */}
      <PerizinanHistoryModal
        historyModal={historyModal}
        setHistoryModal={setHistoryModal}
        getStudentHistoryTimeline={getStudentHistoryTimeline}
        isPengurus={isPengurus}
        isAdmin={isAdmin}
        handleEditLog={handleEditLog}
        handleDeleteLog={handleDeleteLog}
      />
      </div>
    </div>
  );
};

export default PerizinanDashboard;
