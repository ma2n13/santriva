import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { X, ShieldCheck, Check, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { IconButton } from './IconButton';
import { 
  parseUserRoles, 
  getCombinedPermissions, 
  getRoleBadgeStyle, 
  getPrimaryRoleKey 
} from '../../utils/roleUtils';
import { ROLE_DEFINITIONS } from '../../services/userSyncService';

interface MultiRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
  availableRoles: any[];
  onRolesUpdated: () => void;
}

export default function MultiRoleModal({
  isOpen,
  onClose,
  user,
  availableRoles,
  onRolesUpdated
}: MultiRoleModalProps) {
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Seluruh role yang dapat dipilih: gabungkan availableRoles dari database & ROLE_DEFINITIONS
  const allSelectableRoles = React.useMemo(() => {
    const list: { id: string; nama_role: string; permissions: string[] }[] = [];
    const seen = new Set<string>();

    availableRoles.forEach(r => {
      if (r.nama_role && !seen.has(r.nama_role.toLowerCase())) {
        list.push({
          id: r.id,
          nama_role: r.nama_role,
          permissions: r.permissions || []
        });
        seen.add(r.nama_role.toLowerCase());
      }
    });

    Object.values(ROLE_DEFINITIONS).forEach((def, idx) => {
      if (!seen.has(def.roleName.toLowerCase())) {
        list.push({
          id: `def-${idx}`,
          nama_role: def.roleName,
          permissions: def.permissions
        });
        seen.add(def.roleName.toLowerCase());
      }
    });

    return list;
  }, [availableRoles]);

  useEffect(() => {
    if (isOpen && user) {
      const currentRoles = parseUserRoles(user, availableRoles);
      setSelectedRoles(currentRoles);
      setErrorMsg(null);
    }
  }, [isOpen, user, availableRoles]);

  if (!isOpen || !user) return null;

  const toggleRole = (roleName: string) => {
    setSelectedRoles(prev => {
      if (prev.includes(roleName)) {
        // Minimal harus memiliki 1 role
        if (prev.length === 1) {
          setErrorMsg('Pengguna wajib memiliki minimal satu role aktif!');
          return prev;
        }
        setErrorMsg(null);
        return prev.filter(r => r !== roleName);
      } else {
        setErrorMsg(null);
        return [...prev, roleName];
      }
    });
  };

  const combinedPermissions = getCombinedPermissions(selectedRoles, allSelectableRoles);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedRoles.length === 0) {
      setErrorMsg('Pilih minimal satu role untuk pengguna ini.');
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);

    try {
      const joinedRoles = selectedRoles.join(', ');
      const primaryRoleKey = getPrimaryRoleKey(selectedRoles);
      const primaryRoleObj = allSelectableRoles.find(r => r.nama_role.toLowerCase() === selectedRoles[0].toLowerCase());
      const primaryRoleId = primaryRoleObj?.id?.startsWith('def-') ? null : (primaryRoleObj?.id || null);

      // 1. Update tabel pengguna di Supabase
      if (user.id || user.email) {
        const updatePayload: any = {
          usulan_role: joinedRoles,
          status_akun: 'Aktif'
        };
        if (primaryRoleId) updatePayload.role_id = primaryRoleId;

        if (user.id) {
          await supabase.from('pengguna').update(updatePayload).eq('id', user.id);
        } else {
          await supabase.from('pengguna').update(updatePayload).ilike('email', user.email);
        }
      }

      // 2. Update tabel manage_users lokal
      if (user.email) {
        await supabase
          .from('manage_users')
          .update({
            role: primaryRoleKey,
            assigned_types: selectedRoles
          })
          .ilike('email', user.email);
      }

      // 3. Sinkronkan ke santri-bayar (user_roles) jika bendahara atau admin
      try {
        const bayarRole = selectedRoles.some(r => r.toLowerCase() === 'super admin') 
          ? 'admin' 
          : selectedRoles.some(r => r.toLowerCase() === 'bendahara') 
            ? 'bendahara' 
            : 'guru';

        await bayarSupabase
          .from('user_roles')
          .update({
            role: bayarRole,
            status: 'approved'
          })
          .ilike('email', user.email);
      } catch (errB) {
        console.warn('Gagal update user_roles bayar:', errB);
      }

      onRolesUpdated();
      onClose();
    } catch (err: any) {
      setErrorMsg('Gagal menyimpan role: ' + (err.message || err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="ui-overlay">
      <div className="ui-modal w-full max-w-lg flex flex-col">
        
        {/* Header Modal */}
        <div className="px-5 py-4 bg-white border-b border-slate-100 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                Atur Multi-Role Pengguna
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Pilih satu atau beberapa role sekaligus untuk akun ini.
              </p>
            </div>
          </div>

          <IconButton
            onClick={onClose}
            icon={<X className="w-5 h-5" />}
            label="Tutup"
            title="Tutup Modal"
            variant="ghost"
            size="sm"
          />
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0">
         <div className="p-5 overflow-y-auto space-y-4 flex-1">
          
          {/* User Preview Box */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-extrabold text-sm text-slate-900 truncate">{user.nama_lengkap}</p>
              <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">{user.email}</p>
            </div>
            <span className="ui-badge ui-badge-emerald shrink-0">
              {selectedRoles.length} Role Terpilih
            </span>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-in fade-in">
              <AlertCircle size={15} className="shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Role Checkboxes Grid */}
          <div>
            <p className="ui-label">
              Pilihan Role / Jabatan <span className="font-medium text-slate-500">(bisa pilih lebih dari satu)</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {allSelectableRoles.map(r => {
                const isSelected = selectedRoles.includes(r.nama_role);
                const style = getRoleBadgeStyle(r.nama_role);

                return (
                  <div
                    key={r.nama_role}
                    onClick={() => toggleRole(r.nama_role)}
                    role="checkbox"
                    aria-checked={isSelected}
                    tabIndex={0}
                    onKeyDown={(ev) => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); toggleRole(r.nama_role); } }}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between select-none outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20 ${
                      isSelected 
                        ? `${style.bg} ${style.border} border-2 shadow-xs ring-2 ring-emerald-500/20` 
                        : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-5 h-5 rounded-lg flex items-center justify-center border transition-all ${
                        isSelected 
                          ? 'bg-emerald-800 border-emerald-900 text-white shadow-2xs' 
                          : 'border-slate-300 bg-white'
                      }`}>
                        {isSelected && <Check size={13} className="stroke-[3]" />}
                      </div>
                      <span className={`text-xs font-bold ${isSelected ? style.text : 'text-slate-800'}`}>
                        {r.nama_role}
                      </span>
                    </div>

                    {isSelected && (
                      <span className="text-[10px] font-extrabold uppercase text-emerald-800 bg-white/80 px-1.5 py-0.5 rounded-md border border-emerald-200">
                        Aktif
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pratinjau Hak Akses Gabungan */}
          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                <Sparkles size={14} className="text-amber-600" />
                Hak Akses Gabungan ({combinedPermissions.length} Modul):
              </span>
            </div>
            
            <div className="flex flex-wrap gap-1.5 pt-1">
              {combinedPermissions.length === 0 ? (
                <span className="text-xs text-slate-500 italic">Belum ada hak akses</span>
              ) : (
                combinedPermissions.map(p => (
                  <span key={p} className="text-[11px] bg-white border border-emerald-200 text-emerald-900 px-2 py-0.5 rounded-lg font-bold capitalize">
                    ✓ {p.replace(/_/g, ' ')}
                  </span>
                ))
              )}
            </div>
          </div>

         </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 shrink-0">
            <IconButton
              type="button"
              onClick={onClose}
              icon={<X size={16} />}
              label="Batal"
              variant="gray"
              size="md"
            />
            <IconButton
              type="submit"
              icon={isSaving ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
              label={isSaving ? "Menyimpan..." : "Simpan Role"}
              title="Simpan Perubahan Role Pengguna"
              variant="emerald"
              size="md"
              disabled={isSaving}
            />
          </div>
        </form>
      </div>
    </div>
  );
}
