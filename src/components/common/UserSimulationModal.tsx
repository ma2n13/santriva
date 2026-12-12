import { useState, useEffect, useMemo } from 'react';
import { X, Search, Eye, ShieldCheck, RefreshCw, UserCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { IconButton } from './IconButton';
import { parseUserRoles, getCombinedPermissions, parseUserRoleLabels } from '../../utils/roleUtils';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  realUserProfile: any;
  currentSimulatedUser: any | null;
  onSelectSimulateUser: (resolvedUserProfile: any) => void;
  onStopSimulation: () => void;
}

export function UserSimulationModal({
  isOpen,
  onClose,
  realUserProfile,
  currentSimulatedUser,
  onSelectSimulateUser,
  onStopSimulation
}: Props) {
  const [users, setUsers] = useState<any[]>([]);
  const [masterRoles, setMasterRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    try {
      const [{ data: uData }, { data: rData }] = await Promise.all([
        supabase
          .from('pengguna')
          .select('*, master_role(id, nama_role, permissions)')
          .order('nama_lengkap', { ascending: true }),
        supabase.from('master_role').select('*')
      ]);

      const rolesList = rData || [];
      setMasterRoles(rolesList);

      const resolved = (uData || []).map((u: any) => {
        const parsedRoles = parseUserRoles(u, rolesList);
        const combinedPerms = getCombinedPermissions(parsedRoles, rolesList);
        const roleLabels = parseUserRoleLabels(u);
        return {
          ...u,
          roles: parsedRoles,
          role_labels: roleLabels,
          master_role: {
            id: u.role_id || rolesList[0]?.id || '',
            nama_role: parsedRoles.join(' • ') || u.master_role?.nama_role || 'Staff',
            permissions: combinedPerms
          }
        };
      });
      setUsers(resolved);
    } catch (err) {
      console.warn('Gagal memuat daftar pengguna untuk simulasi:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadUsers();
    }
  }, [isOpen]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return users;
    return users.filter(u =>
      String(u.nama_lengkap || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.master_role?.nama_role || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="ui-overlay"
      onClick={onClose}
    >
      <div
        className="ui-modal w-full max-w-2xl max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="px-5 py-4 bg-white border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 truncate">Simulasi Pengguna (Super Admin View-As)</h3>
              <p className="text-xs text-slate-500">
                Lihat dan uji tampilan, menu, serta hak akses aplikasi sebagai pengguna tertentu
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              label="Muat Ulang Daftar Pengguna"
              variant="ghost"
              size="sm"
              onClick={loadUsers}
            />
            <IconButton
              icon={<X className="w-5 h-5" />}
              label="Tutup Jendela Simulasi"
              variant="ghost"
              size="sm"
              onClick={onClose}
            />
          </div>
        </div>

        {/* STATUS SIMULASI AKTIF */}
        {currentSimulatedUser && (
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-3 text-xs">
            <div className="text-amber-950">
              <span className="font-bold">Sedang simulasi sebagai:</span>{' '}
              <strong className="text-slate-900">{currentSimulatedUser.nama_lengkap}</strong>{' '}
              <span className="text-amber-800">({currentSimulatedUser.master_role?.nama_role})</span>
            </div>
            <IconButton
              icon={<ShieldCheck className="w-4 h-4" />}
              label="Hentikan Simulasi & Kembali ke Akun Super Admin"
              variant="rose"
              size="sm"
              onClick={() => {
                onStopSimulation();
                onClose();
              }}
            />
          </div>
        )}

        {/* SEARCH BAR */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label="Cari pengguna"
              placeholder="Cari nama, email, atau role (cth: Wali Kelas, Bendahara)..."
              className="ui-input pl-10"
            />
          </div>
        </div>

        {/* DAFTAR PENGGUNA */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="ui-empty" role="status">
              <div className="w-7 h-7 border-2 border-emerald-200 border-t-emerald-700 rounded-full animate-spin" />
              <span className="text-sm font-medium text-slate-600">Memuat daftar pengguna...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="ui-empty">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Search className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700">Pengguna tidak ditemukan</p>
              <p className="text-xs text-slate-500">Coba kata kunci lain, misalnya nama atau email.</p>
            </div>
          ) : (
            filteredUsers.map(u => {
              const isSelf = u.id === realUserProfile?.id;
              const isCurrentlySimulated = currentSimulatedUser?.id === u.id;
              return (
                <div
                  key={u.id}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                    isCurrentlySimulated
                      ? 'bg-emerald-50/70 border-emerald-300 ring-2 ring-emerald-500/15'
                      : 'bg-white border-slate-200/80 hover:border-emerald-200 hover:bg-emerald-50/30'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-sm flex items-center justify-center shrink-0">
                      {String(u.nama_lengkap || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="text-sm text-slate-900 truncate">
                          {u.nama_lengkap || u.email}
                        </strong>
                        {isSelf && (
                          <span className="ui-badge ui-badge-emerald !text-[10px] !py-0">
                            Akun Anda
                          </span>
                        )}
                        {isCurrentlySimulated && (
                          <span className="ui-badge ui-badge-amber !text-[10px] !py-0">
                            Aktif Disimulasikan
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{u.email}</p>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="ui-badge ui-badge-sky !text-[10px] !py-0">
                          {u.master_role?.nama_role || 'Staff'}
                        </span>
                        <span className={`ui-badge !text-[10px] !py-0 ${
                          u.status_akun === 'Aktif' ? 'ui-badge-emerald' : 'ui-badge-amber'
                        }`}>
                          {u.status_akun || 'Aktif'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isSelf && !currentSimulatedUser ? (
                      <span className="ui-badge ui-badge-slate !text-[10px]">Akun Aktif</span>
                    ) : isSelf && currentSimulatedUser ? (
                      <IconButton
                        icon={<ShieldCheck className="w-4 h-4" />}
                        label="Kembali ke Akun Asli Super Admin"
                        variant="emerald"
                        size="sm"
                        onClick={() => {
                          onStopSimulation();
                          onClose();
                        }}
                      />
                    ) : (
                      <IconButton
                        icon={<UserCheck className="w-4 h-4" />}
                        label={`Simulasikan Aplikasi sebagai ${u.nama_lengkap || u.email}`}
                        variant={isCurrentlySimulated ? 'emerald' : 'dark'}
                        size="sm"
                        onClick={() => {
                          onSelectSimulateUser(u);
                          onClose();
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* FOOTER */}
        <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span>Total {users.length} akun terdaftar ({masterRoles.length} role)</span>
          <IconButton
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="gray"
            size="sm"
            onClick={onClose}
          />
        </div>
      </div>
    </div>
  );
}
