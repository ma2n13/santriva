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
  type TeacherUserSyncItem,
  type LinkableUserOption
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
  const [allUsers, setAllUsers] = useState<LinkableUserOption[]>([]);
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
        setAllUsers(res.allUsers || []);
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

  const handleAssignExistingUser = (idx: number, userEmail: string) => {
    setItems(prev => {
      const next = [...prev];
      const target = { ...next[idx] };
      if (!userEmail) {
        target.matchedUserId = undefined;
        target.matchedUserEmail = `guru.${target.kode.toLowerCase()}@daruttauhid.sch.id`;
        target.matchedUserName = target.namaGuru;
        target.currentRoles = [];
        target.action = 'create_new';
        target.selectedRoleToApply = 'Guru Mapel';
        target.isExplicitLink = false;
      } else {
        const u = allUsers.find(x => x.email.toLowerCase() === userEmail.toLowerCase());
        const currentRole = u?.roles?.join(', ') || 'Staff';
        const hasGuruMapel = currentRole.toLowerCase().includes('guru mapel');
        target.matchedUserId = u?.id;
        target.matchedUserEmail = u?.email || userEmail;
        target.matchedUserName = u?.nama_lengkap || userEmail;
        target.currentRoles = u?.roles || [];
        target.action = hasGuruMapel ? 'already_synced' : 'merge_role';
        target.selectedRoleToApply = hasGuruMapel ? currentRole : `${currentRole} • Guru Mapel`;
        target.isExplicitLink = true;
      }
      next[idx] = target;
      setMatchedCount(next.filter(i => i.action !== 'create_new').length);
      setNewCount(next.filter(i => i.action === 'create_new').length);
      return next;
    });
  };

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
    <div className="ui-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div 
        style={modalStyle}
        className="ui-modal max-w-3xl w-full"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Modal Draggable */}
        <div 
          {...handleProps}
          className="ui-modal-header cursor-move select-none"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="ui-badge ui-badge-amber !text-[10px] uppercase tracking-wider">
                Manajemen Akun User &amp; Phonebook
              </span>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5 leading-snug font-display truncate">
                Sinkronisasi Akun User Guru &amp; Role Guru Mapel
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            size="sm"
          />
        </div>

        {/* Content Body */}
        <div className="ui-modal-body space-y-4 text-sm">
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
          <div className="ui-table-wrap max-h-72 overflow-y-auto">
            <table className="ui-table min-w-[580px]">
              <thead>
                <tr>
                  <th className="w-14 text-center">Kode</th>
                  <th>Nama Guru di Jadwal</th>
                  <th>Tautkan ke Akun User</th>
                  <th>No. WA</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-slate-500 font-semibold">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                      Menganalisa data pengguna dan phonebook...
                    </td>
                  </tr>
                ) : (
                  items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="text-center">
                        <span className="font-black text-emerald-950 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg text-xs">
                          {item.kode}
                        </span>
                      </td>
                      <td className="font-bold text-slate-900">
                        {item.namaGuru}
                        <span className="text-[10px] text-emerald-700 block font-semibold">
                          {item.selectedRoleToApply}
                        </span>
                      </td>
                      <td>
                        <select
                          value={item.action === 'create_new' ? '' : (item.matchedUserEmail || '').toLowerCase()}
                          onChange={e => handleAssignExistingUser(idx, e.target.value)}
                          aria-label={`Tautkan user untuk ${item.namaGuru}`}
                          className="w-full max-w-[230px] text-[11px] font-semibold bg-white border border-slate-300 rounded-lg px-2 py-1.5 outline-none focus:border-emerald-500 cursor-pointer"
                        >
                          <option value="">+ Buat Akun Baru (guru.{item.kode.toLowerCase()})</option>
                          {allUsers.map(u => (
                            <option key={u.email} value={u.email.toLowerCase()}>
                              {u.nama_lengkap} ({u.email})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="font-semibold text-slate-700 tabular-nums">
                        {item.phone ? (
                          <span className="inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded font-mono text-[11px]">
                            <Phone className="w-3 h-3 text-emerald-600" />
                            {item.phone}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">-</span>
                        )}
                      </td>
                      <td>
                        {item.action === 'already_synced' ? (
                          <span className="ui-badge ui-badge-emerald">
                            {item.isExplicitLink ? 'Tertaut' : 'Aktif'}
                          </span>
                        ) : item.action === 'merge_role' ? (
                          <span className="ui-badge ui-badge-sky">
                            Taut &amp; Gabung
                          </span>
                        ) : (
                          <span className="ui-badge ui-badge-amber">
                            Akun Baru
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="ui-modal-footer !justify-between">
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
