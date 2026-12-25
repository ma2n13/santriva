import React from 'react';
import {
  X, Contact, Link2, Check, Search, Square, CheckSquare, Trash2, Loader2, Save
} from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { getRoleBadgeStyle } from '../../utils/roleUtils';
import type { TeacherUserLink } from '../../services/teacherAccountSyncService';
import type { EditUserFormState } from '../../utils/pengaturanUsersHelpers';

export interface PengaturanEditUserModalProps {
  isOpen: boolean;
  isAddMode: boolean;
  editUserForm: EditUserFormState;
  setEditUserForm: React.Dispatch<React.SetStateAction<EditUserFormState>>;
  roles: any[];
  teachersList: any[];
  teacherUserLinks: Record<string, TeacherUserLink>;
  activeRoleForLabels: string;
  setActiveRoleForLabels: (role: string) => void;
  labelSearch: string;
  setLabelSearch: (val: string) => void;
  filteredModalLabels: string[];
  isAllRoleLabelsSelected: boolean;
  isSavingUser: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onPickContact: () => void;
  onToggleAllLabelsForRole: (role: string) => void;
  onDeleteUser: (user: EditUserFormState) => void;
}

export function PengaturanEditUserModal({
  isOpen,
  isAddMode,
  editUserForm,
  setEditUserForm,
  roles,
  teachersList,
  teacherUserLinks,
  activeRoleForLabels,
  setActiveRoleForLabels,
  labelSearch,
  setLabelSearch,
  filteredModalLabels,
  isAllRoleLabelsSelected,
  isSavingUser,
  onClose,
  onSubmit,
  onPickContact,
  onToggleAllLabelsForRole,
  onDeleteUser
}: PengaturanEditUserModalProps) {
  if (!isOpen) return null;

  return (
    <div className="ui-overlay">
      <div className="ui-modal max-w-lg border-t-4 border-t-emerald-700">
        <div className="ui-modal-header">
          <div className="min-w-0">
            <h3 className="font-black text-base sm:text-lg text-slate-900 truncate">
              {isAddMode ? 'Tambah User Baru' : 'Edit Informasi Pengguna'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {isAddMode ? 'Tambahkan pengguna staf pondok baru ke sistem' : editUserForm.originalEmail || editUserForm.email}
            </p>
          </div>
          <IconButton
            label="Tutup"
            icon={<X className="w-4 h-4" />}
            variant="ghost"
            size="sm"
            onClick={onClose}
          />
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="ui-modal-body space-y-3.5">
            <div>
              <label className="ui-label uppercase">
                Nama Lengkap Pengguna <span className="text-rose-500">*</span>
              </label>
              <input
                required
                value={editUserForm.nama_lengkap}
                onChange={e => setEditUserForm({ ...editUserForm, nama_lengkap: e.target.value })}
                placeholder="Contoh: Fahrudin Muhammad, Ustadz Ahmad..."
                className="ui-input font-semibold"
              />
            </div>

            <div>
              <label className="ui-label uppercase">
                Alamat Email (Login Google/Email) <span className="text-rose-500">*</span>
              </label>
              <input
                required
                type="email"
                value={editUserForm.email}
                onChange={e => setEditUserForm({ ...editUserForm, email: e.target.value })}
                placeholder="Contoh: nama@gmail.com"
                className="ui-input font-mono text-xs"
              />
            </div>

            <div>
              <label className="ui-label uppercase">
                Nomor WhatsApp / Kontak HP
              </label>
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={editUserForm.phone}
                  onChange={e => setEditUserForm({ ...editUserForm, phone: e.target.value })}
                  placeholder="Contoh: 62812345678"
                  className="ui-input flex-1 font-mono tabular-nums"
                />
                <IconButton
                  type="button"
                  onClick={onPickContact}
                  icon={<Contact size={18} />}
                  label="Pilih Kontak"
                  title="Pilih dari kontak HP"
                  aria-label="Pilih dari kontak HP"
                  iconOnly={true}
                  variant="emerald"
                  size="md"
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Digunakan untuk kontak konfirmasi pembayaran wali santri jika pengguna bertindak sebagai bendahara.
              </p>
            </div>

            {/* Tautan User dengan Nama Guru di Jadwal */}
            <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-1.5">
              <label className="ui-label uppercase flex items-center gap-1.5 text-sky-950 !mb-0">
                <Link2 className="w-3.5 h-3.5 text-sky-700" />
                Tautkan dengan Nama Guru di Jadwal (Opsional)
              </label>
              <select
                value={editUserForm.linked_teacher_kode}
                onChange={e => setEditUserForm({ ...editUserForm, linked_teacher_kode: e.target.value })}
                aria-label="Tautkan user dengan nama guru di jadwal"
                className="ui-input !bg-white text-xs font-semibold cursor-pointer"
              >
                <option value="">-- Tidak Ditautkan ke Guru di Jadwal --</option>
                {[...teachersList]
                  .sort((a: any, b: any) => String(a.kode || '').localeCompare(String(b.kode || ''), 'id'))
                  .map((t: any) => {
                    const existing = teacherUserLinks[String(t.kode || '').toUpperCase()];
                    const isOther =
                      existing &&
                      existing.user_email.toLowerCase() !== (editUserForm.email || '').toLowerCase() &&
                      existing.user_email.toLowerCase() !== (editUserForm.originalEmail || '').toLowerCase();
                    return (
                      <option key={t.kode} value={t.kode}>
                        [{t.kode}] {t.nama_guru}
                        {isOther ? ` (terkait: ${existing.user_name})` : ''}
                      </option>
                    );
                  })}
              </select>
              <p className="text-[10px] text-sky-900/80">
                Menghubungkan akun pengguna ini secara pasti dengan nama guru di Jadwal Pelajaran &amp; Input Nilai (meskipun penulisan nama berbeda).
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1.5 uppercase tracking-wider">
                Role / Posisi Hak Akses (Bisa Memilih Lebih Dari Satu) <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                {roles.map(r => {
                  const isChecked = editUserForm.roles.includes(r.nama_role);
                  const badge = getRoleBadgeStyle(r.nama_role);
                  return (
                    <button
                      key={r.id || r.nama_role}
                      type="button"
                      onClick={() => {
                        setEditUserForm(prev => {
                          const exists = prev.roles.includes(r.nama_role);
                          const nextRoles = exists
                            ? prev.roles.filter(x => x !== r.nama_role)
                            : [...prev.roles, r.nama_role];
                          const finalRoles = nextRoles.length > 0 ? nextRoles : [r.nama_role];
                          const firstRoleObj = roles.find(ro => ro.nama_role === finalRoles[0]);

                          const nextRoleLabels = { ...prev.role_labels };
                          if (!exists && !nextRoleLabels[r.nama_role]) {
                            nextRoleLabels[r.nama_role] = [];
                          }

                          if (activeRoleForLabels === r.nama_role && exists) {
                            const remaining = finalRoles[0] || 'Guru';
                            setActiveRoleForLabels(remaining);
                          } else if (!exists) {
                            setActiveRoleForLabels(r.nama_role);
                          }

                          return {
                            ...prev,
                            roles: finalRoles,
                            role_labels: nextRoleLabels,
                            role_id: firstRoleObj?.id || prev.role_id
                          };
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                        isChecked
                          ? `${badge.bg} ${badge.text} ${badge.border} ring-2 ring-emerald-500/20 shadow-xs`
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 opacity-60'
                      }`}
                    >
                      <div className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                        isChecked ? 'bg-emerald-700 text-white border-emerald-700' : 'border-slate-300 bg-white'
                      }`}>
                        {isChecked && <Check className="w-2.5 h-2.5" />}
                      </div>
                      {r.nama_role}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                Seorang pengguna dapat memiliki lebih dari satu role (contoh: Guru sekaligus Bendahara). Hak akses otomatis digabung dan kelas binaan dapat diatur per-role di bawah.
              </p>
            </div>

            <div>
              <label className="ui-label uppercase">
                Status Akun
              </label>
              <select
                value={editUserForm.status_akun}
                onChange={e => setEditUserForm({ ...editUserForm, status_akun: e.target.value })}
                className="ui-input !bg-slate-50 focus:!bg-white font-bold text-xs"
              >
                <option value="Aktif">Aktif (Diberi Akses)</option>
                <option value="Menunggu">Menunggu Verifikasi</option>
                <option value="Ditolak">Ditolak / Dinonaktifkan</option>
              </select>
            </div>

            {/* PENGATURAN KELAS / LABEL BINAAN PER ROLE */}
            <div className="pt-2 border-t border-slate-200">
              <div className="flex justify-between items-center mb-1">
                <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  Kelas / Santri Binaan Tiap Role
                </label>
                <span className="text-[10px] text-emerald-800 font-extrabold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {(editUserForm.role_labels[activeRoleForLabels] || []).length} label dipilih
                </span>
              </div>
              <p className="text-[10px] text-slate-400 mb-2">
                Pilih tab role di bawah untuk menentukan santri / kelas binaan khusus untuk role tersebut:
              </p>

              {/* Tab Switcher Role */}
              <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl mb-2.5 border border-slate-200">
                {editUserForm.roles.map(r => {
                  const isSelectedTab = activeRoleForLabels === r;
                  const count = (editUserForm.role_labels[r] || []).length;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setActiveRoleForLabels(r)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        isSelectedTab
                          ? 'bg-white text-emerald-950 shadow-xs border border-slate-200 ring-2 ring-emerald-500/20'
                          : 'text-slate-600 hover:bg-slate-200/60 border border-transparent'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${isSelectedTab ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                      <span>{r}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        count > 0
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-500'
                      }`}>
                        {count > 0 ? `${count} binaan` : 'Semua'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Banner Status Role Aktif */}
              <div className="flex items-center justify-between px-3 py-2 bg-emerald-50/80 border border-emerald-200/80 rounded-xl mb-2.5 text-xs text-emerald-950">
                <div>
                  Mengatur santri binaan untuk: <strong className="font-bold underline text-emerald-800">{activeRoleForLabels}</strong>
                </div>
                {(editUserForm.role_labels[activeRoleForLabels] || []).length === 0 ? (
                  <span className="text-[10px] italic text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded">
                    Mengelola seluruh santri (tanpa batasan)
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-emerald-800">
                    {(editUserForm.role_labels[activeRoleForLabels] || []).length} label spesifik
                  </span>
                )}
              </div>

              {/* Kontrol Pencarian & Pilih Semua / Kosongkan */}
              <div className="flex items-center gap-2 mb-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={labelSearch}
                    onChange={(e) => setLabelSearch(e.target.value)}
                    placeholder={`Cari label untuk ${activeRoleForLabels}...`}
                    className="ui-input !pl-8 !pr-7 !py-1.5 !text-xs"
                  />
                  {labelSearch && (
                    <button
                      type="button"
                      onClick={() => setLabelSearch('')}
                      aria-label="Hapus filter pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                      title="Hapus filter pencarian"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <IconButton
                  type="button"
                  onClick={() => onToggleAllLabelsForRole(activeRoleForLabels)}
                  icon={isAllRoleLabelsSelected ? <Square className="w-3.5 h-3.5 text-white" /> : <CheckSquare className="w-3.5 h-3.5 text-white" />}
                  label={isAllRoleLabelsSelected ? 'Kosongkan' : 'Pilih Semua'}
                  title={
                    isAllRoleLabelsSelected
                      ? `Kosongkan semua label untuk ${activeRoleForLabels}`
                      : `Pilih semua label untuk ${activeRoleForLabels}`
                  }
                  solid={true}
                  variant={isAllRoleLabelsSelected ? 'rose' : 'emerald'}
                  size="sm"
                  className="font-bold shrink-0 shadow-xs"
                />
              </div>

              {/* Daftar Pilihan Label / Kelas Checkbox */}
              <div className="flex flex-wrap gap-1.5 p-3 bg-slate-50 rounded-xl border border-slate-200 max-h-44 overflow-y-auto">
                {filteredModalLabels.length === 0 ? (
                  <p className="text-xs italic text-slate-400 py-3 text-center w-full">
                    {labelSearch ? `Tidak ada label yang cocok dengan "${labelSearch}"` : 'Belum ada label di sistem'}
                  </p>
                ) : (
                  filteredModalLabels.map(l => {
                    const currentRoleLabels = editUserForm.role_labels[activeRoleForLabels] || [];
                    const isChecked = currentRoleLabels.includes(l);
                    return (
                      <label
                        key={l}
                        className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                          isChecked
                            ? 'bg-emerald-100 border-emerald-300 text-emerald-900 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...currentRoleLabels, l]
                              : currentRoleLabels.filter(x => x !== l);
                            setEditUserForm(prev => {
                              const nextRoleLabels = {
                                ...prev.role_labels,
                                [activeRoleForLabels]: next
                              };
                              return {
                                ...prev,
                                role_labels: nextRoleLabels,
                                labels: Array.from(new Set(Object.values(nextRoleLabels).flat()))
                              };
                            });
                          }}
                          className="accent-emerald-700 w-3.5 h-3.5 rounded"
                        />
                        {l}
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="ui-modal-footer justify-between">
            {!isAddMode && editUserForm.email && (
              <IconButton
                type="button"
                label="Hapus Akun Pengguna"
                variant="rose"
                size="md"
                icon={<Trash2 className="w-4 h-4" />}
                onClick={() => {
                  onClose();
                  onDeleteUser(editUserForm);
                }}
              />
            )}
            <div className="flex justify-end gap-2 ml-auto">
              <IconButton
                type="button"
                label="Batal"
                icon={<X className="w-4 h-4" />}
                variant="gray"
                size="md"
                onClick={onClose}
              />
              <IconButton
                disabled={isSavingUser}
                type="submit"
                icon={isSavingUser ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                label={isSavingUser ? 'Menyimpan...' : (isAddMode ? 'Tambah User' : 'Simpan Perubahan')}
                variant="emerald"
                size="md"
              />
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
