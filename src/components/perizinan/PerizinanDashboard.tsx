import React, { useState, useEffect, useCallback } from 'react';
import {
  Home, Activity, Edit2, Users,
  CheckCircle, AlertCircle, Info, RefreshCw, Download, LogOut
} from 'lucide-react';
import { format } from 'date-fns';
import { usePerizinanData, type PerizinanLog } from '../../hooks/usePerizinanData';
import { PerizinanDashboardTab } from './PerizinanDashboardTab';
import { PerizinanTimelineTab } from './PerizinanTimelineTab';
import { PerizinanInputTab } from './PerizinanInputTab';
import { PerizinanBulkInputTab } from './PerizinanBulkInputTab';
import { PerizinanHistoryModal } from './PerizinanHistoryModal';
import { IconButton } from '../common/IconButton';

const ToastNotification: React.FC<{ message: string; type: 'success' | 'error' | 'info'; onClose: () => void }> = React.memo(({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3500);
    return () => clearTimeout(timer);
  }, [onClose]);

  const styles =
    type === 'success'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : type === 'error'
      ? 'bg-rose-50 text-rose-800 border-rose-200'
      : 'bg-slate-800 text-white border-slate-700';

  return (
    <div
      className={`fixed top-6 left-1/2 -translate-x-1/2 z-[150] px-5 py-3 rounded-2xl shadow-pop border flex items-center gap-3 animate-in fade-in slide-in-from-top-4 w-fit max-w-[90vw] ${styles}`}
      role="status"
    >
      <div className="shrink-0">
        {type === 'success' ? (
          <CheckCircle size={18} className="text-emerald-700" />
        ) : type === 'error' ? (
          <AlertCircle size={18} className="text-rose-600" />
        ) : (
          <Info size={18} />
        )}
      </div>
      <span className="text-xs sm:text-sm font-bold">{message}</span>
    </div>
  );
});

export const PerizinanDashboard: React.FC<{ userProfile?: any }> = ({ userProfile: santrivaUser }) => {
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
    <div className="page-enter w-full bg-white shadow-card rounded-3xl border border-slate-200/80 p-4 sm:p-6 min-h-[calc(100vh-6rem)] relative">
      
      {/* Toast Popups */}
      {toasts.map(t => (
        <ToastNotification
          key={t.id}
          message={t.message}
          type={t.type}
          onClose={() => removeToast(t.id)}
        />
      ))}



      {/* HEADER UTAMA MODUL PERIZINAN */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-5 gap-4 border-b border-slate-100 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft">
            <LogOut className="w-5 h-5 rotate-180" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight font-display">
              Perizinan Pulang Santri
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5 flex flex-wrap items-center gap-2">
              <span>Database Kepulangan &amp; Izin:</span>
              <strong className="ui-badge ui-badge-emerald">
                {logs.length} Catatan Aktif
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

      {/* TAB NAVIGATION BAR */}
      <div role="tablist" aria-label="Menu Perizinan" className="flex items-center gap-1 p-1 bg-slate-100/80 rounded-2xl mb-6 w-full sm:w-fit border border-slate-200/80 overflow-x-auto">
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
                onClick={() => setActiveTab(tab.id as any)}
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
              logs={logs}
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
              logs={logs}
              timelineDaysLimit={timelineDaysLimit}
              setTimelineDaysLimit={setTimelineDaysLimit}
              timelineSearchTerm={timelineSearchTerm}
              setTimelineSearchTerm={setTimelineSearchTerm}
              setHistoryModal={setHistoryModal}
            />
          )}

          {activeTab === 'input' && isPengurus() && (
            <PerizinanInputTab
              students={students}
              logs={logs}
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
              students={students}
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
  );
};

export default PerizinanDashboard;
