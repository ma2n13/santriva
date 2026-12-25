import React from 'react';
import { Plus, Edit3, Trash2, Save, X, CheckSquare, Square } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { PERMISSIONS_LIST } from '../../utils/pengaturanUsersHelpers';

export interface PengaturanRoleTabProps {
  roles: any[];
  isFormOpen: boolean;
  editId: string;
  namaRole: string;
  selectedPerms: string[];
  isSaving: boolean;
  onNamaRoleChange: (val: string) => void;
  onTogglePerm: (permId: string) => void;
  onOpenForm: (role?: any) => void;
  onCloseForm: () => void;
  onSaveRole: (e: React.FormEvent) => void;
  onDeleteRole: (id: string, nama: string) => void;
}

export function PengaturanRoleTab({
  roles,
  isFormOpen,
  editId,
  namaRole,
  selectedPerms,
  isSaving,
  onNamaRoleChange,
  onTogglePerm,
  onOpenForm,
  onCloseForm,
  onSaveRole,
  onDeleteRole
}: PengaturanRoleTabProps) {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-extrabold text-slate-900 font-display">Master Hak Akses (Role)</h3>
        {!isFormOpen && (
          <IconButton
            onClick={() => onOpenForm()}
            icon={<Plus className="w-4 h-4" />}
            label="Buat Role Baru"
            variant="amber"
            size="sm"
          />
        )}
      </div>

      {isFormOpen ? (
        <form onSubmit={onSaveRole} className="bg-canvas p-5 sm:p-6 rounded-2xl border border-amber-200 mb-6 animate-in fade-in">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-emerald-950">{editId ? 'Edit Role' : 'Tambah Role Baru'}</h3>
            <IconButton
              type="button"
              onClick={onCloseForm}
              icon={<X className="w-5 h-5" />}
              label="Tutup Form"
              iconOnly={true}
              variant="ghost"
            />
          </div>
          <div className="mb-5">
            <label className="ui-label">Nama Role</label>
            <input
              required
              type="text"
              value={namaRole}
              onChange={e => onNamaRoleChange(e.target.value)}
              className="ui-input"
              placeholder="Cth: Bendahara, Pengurus Takziran..."
            />
          </div>
          <label className="ui-label mb-3">Tentukan Hak Akses (Centang yang diizinkan)</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
            {PERMISSIONS_LIST.map(p => {
              const isChecked = selectedPerms.includes(p.id);
              return (
                <div
                  key={p.id}
                  onClick={() => onTogglePerm(p.id)}
                  className={`p-3 rounded-xl border-2 cursor-pointer flex items-center gap-3 transition-colors ${
                    isChecked ? 'bg-emerald-50 border-emerald-500 text-emerald-900' : 'bg-white border-gray-100 text-gray-500 hover:border-emerald-200'
                  }`}
                >
                  {isChecked ? <CheckSquare className="w-5 h-5 text-emerald-600" /> : <Square className="w-5 h-5" />}
                  <span className="text-sm font-bold">{p.label}</span>
                </div>
              );
            })}
          </div>
          <div className="flex justify-center">
            <IconButton
              disabled={isSaving}
              type="submit"
              icon={<Save className="w-4 h-4" />}
              label={isSaving ? 'Menyimpan...' : 'Simpan Role'}
              solid={true}
              variant="emerald"
              size="md"
            />
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {roles.map(r => (
            <div key={r.id} className="ui-card p-4 flex flex-col justify-between bg-slate-50/60">
              <div>
                <h3 className="font-black text-base text-emerald-950">{r.nama_role}</h3>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {r.permissions?.length > 0 ? r.permissions.map((p: string) => (
                    <span key={p} className="bg-white border border-emerald-200/80 text-emerald-800 text-[10.5px] font-bold px-2 py-0.5 rounded-md">
                      {PERMISSIONS_LIST.find(x => x.id === p)?.label || p}
                    </span>
                  )) : <span className="text-xs text-slate-400 italic">Tidak memiliki hak akses apa pun.</span>}
                </div>
              </div>
              <div className="flex justify-end gap-1.5 mt-4 pt-3 border-t border-slate-200/80">
                <IconButton
                  onClick={() => onOpenForm(r)}
                  icon={<Edit3 className="w-4 h-4" />}
                  label="Edit Role"
                  variant="amber"
                  size="sm"
                />
                {r.nama_role !== 'Super Admin' && (
                  <IconButton
                    onClick={() => onDeleteRole(r.id, r.nama_role)}
                    icon={<Trash2 className="w-4 h-4" />}
                    label="Hapus Role"
                    variant="rose"
                    size="sm"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
