import { useState, useEffect } from 'react';
import { 
  X, UserCheck, Check, RefreshCw, Phone, 
  CheckCircle2 
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { 
  analyzeTeacherUserAccounts, 
  executeTeacherUserSync, 
  type TeacherUserSyncItem 
} from '../../services/teacherAccountSyncService';
import type { MasterGuru } from '../../types/jadwal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  teachers: MasterGuru[];
  onSyncCompleted: () => void;
}

export default function TeacherUserSyncModal({
  isOpen,
  onClose,
  teachers,
  onSyncCompleted
}: Props) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [items, setItems] = useState<TeacherUserSyncItem[]>([]);
  const [matchedCount, setMatchedCount] = useState<number>(0);
  const [newCount, setNewCount] = useState<number>(0);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    async function loadAnalysis() {
      setLoading(true);
      try {
        const res = await analyzeTeacherUserAccounts(teachers);
        setItems(res.items);
        setMatchedCount(res.matchedCount);
        setNewCount(res.newCount);
      } catch (err) {
        console.error('Error analyzing teacher accounts:', err);
      } finally {
        setLoading(false);
      }
    }
    loadAnalysis();
  }, [isOpen, teachers]);

  if (!isOpen) return null;

  const handleExecuteSync = async () => {
    setSyncing(true);
    setSuccessMsg(null);
    try {
      const res = await executeTeacherUserSync(items);
      setSuccessMsg(`Berhasil menyinkronkan ${res.successCount} akun dewan guru dengan role Guru Mapel dan nomor telepon phonebook!`);
      onSyncCompleted();
    } catch (err: any) {
      alert('Gagal menyinkronkan akun guru: ' + err?.message);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="ui-overlay" role="dialog" aria-modal="true">
      <div 
        style={modalStyle}
        className="ui-modal max-w-3xl w-full flex flex-col"
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="bg-white border-b border-slate-100 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 cursor-move select-none shrink-0"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="ui-badge ui-badge-amber !text-[10px] uppercase tracking-wider">
                Manajemen Akun User &amp; Phonebook
              </span>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1 leading-snug">
                Sinkronisasi Akun User Guru &amp; Role Guru Mapel
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            tooltip={true}
            variant="ghost"
            size="md"
          />
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 text-sm">
          {/* Ringkasan Status */}
          <div className="p-4 bg-emerald-50/70 border border-emerald-100 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="font-black text-emerald-950 text-sm">
                Status Analisa {teachers.length} Dewan Guru &amp; Piket:
              </h4>
              <p className="text-slate-600 mt-0.5">
                • <strong>{matchedCount} guru</strong> terdeteksi sudah memiliki akun pengguna (siap digabungkan role).
                <br />
                • <strong>{newCount} guru</strong> belum memiliki akun (siap dibuatkan akun baru dengan role Guru Mapel).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="ui-badge ui-badge-emerald">
                Phonebook: Terhubung
              </span>
            </div>
          </div>

          {successMsg && (
            <div className="p-3.5 bg-emerald-100 border border-emerald-300 text-emerald-950 rounded-2xl flex items-center gap-2.5 font-bold animate-in fade-in">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Tabel Review Penggabungan Akun */}
          <div className="ui-table-wrap">
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold tracking-wider sticky top-0 z-10 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 w-14 text-center">Kode</th>
                    <th className="p-2.5">Nama Guru</th>
                    <th className="p-2.5">No. Telepon / WA</th>
                    <th className="p-2.5">Status Akun</th>
                    <th className="p-2.5">Tindakan Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-slate-500 font-semibold">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                        Menganalisa data pengguna dan phonebook...
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-emerald-50/30">
                        <td className="p-2.5 text-center font-black text-emerald-950 bg-emerald-50 rounded">
                          {item.kode}
                        </td>
                        <td className="p-2.5 font-bold text-slate-900">
                          {item.namaGuru}
                          {item.matchedUserEmail && (
                            <span className="text-[10px] text-slate-400 block font-normal">
                              {item.matchedUserEmail}
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-semibold text-slate-700">
                          {item.phone ? (
                            <span className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 px-1.5 py-0.2 rounded font-mono">
                              <Phone className="w-3 h-3 text-emerald-600" />
                              {item.phone}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Belum ada nomor</span>
                          )}
                        </td>
                        <td className="p-2.5">
                          {item.action === 'already_synced' ? (
                            <span className="ui-badge ui-badge-emerald">
                              Sudah Aktif
                            </span>
                          ) : item.action === 'merge_role' ? (
                            <span className="ui-badge ui-badge-sky">
                              Ada Akun (Gabung Role)
                            </span>
                          ) : (
                            <span className="ui-badge ui-badge-amber">
                              Buat Akun Baru
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-bold text-emerald-900">
                          {item.selectedRoleToApply}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            tooltip={true}
            variant="gray"
          />

          <IconButton
            disabled={syncing || loading}
            onClick={handleExecuteSync}
            icon={syncing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            label={syncing ? 'Menyinkronkan...' : `Sinkronkan & Buat Akun ${items.length} Guru`}
            tooltip={true}
            variant="emerald"
          />
        </div>
      </div>
    </div>
  );
}
