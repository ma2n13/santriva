import { useState, useEffect, useMemo } from 'react';
import {
  KeyRound, X, Copy, Check, Download, Save, RefreshCw, Search,
  CheckCircle2, AlertTriangle, ShieldCheck
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { IconButton } from './IconButton';
import { showToast } from './toastBus';

interface UserRow {
  id: string;
  nama_lengkap: string;
  email: string;
  username?: string | null;
  phone?: string | null;
  master_role?: { nama_role?: string } | null;
  roles?: string[];
}

interface PresetItem {
  id: string;
  nama_lengkap: string;
  email: string;
  phone?: string | null;
  roleLabel: string;
  username: string;
  password: string;
  selected: boolean;
  status?: 'idle' | 'ok' | 'error';
  message?: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  users: UserRow[];
  onUpdated?: () => void;
}

/**
 * Membuat preset username 5 angka yang rapi, mudah diingat, dan dikelompokkan berdasarkan role:
 * - 10001.. : Super Admin / Admin
 * - 20001.. : Kepala Madrasah / Waka / Wali Kelas
 * - 30001.. : Guru / Guru Mapel
 * - 40001.. : Bendahara
 * - 50001.. : Pentakzir / Petugas Absen / Staff lainnya
 */
function generateFiveDigitUsername(roleLabel: string, used: Set<string>): string {
  const rl = (roleLabel || '').toLowerCase();
  let prefix = 50000;
  if (rl.includes('admin')) prefix = 10000;
  else if (rl.includes('kepala') || rl.includes('waka') || rl.includes('wali kelas')) prefix = 20000;
  else if (rl.includes('guru')) prefix = 30000;
  else if (rl.includes('bendahara')) prefix = 40000;

  let seq = 1;
  while (seq < 9999) {
    const candidate = String(prefix + seq).padStart(5, '0');
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
    seq++;
  }
  const fallback = String(90000 + Math.floor(Math.random() * 9000));
  used.add(fallback);
  return fallback;
}

export default function PresetCredentialsModal({ isOpen, onClose, users, onUpdated }: Props) {
  const [globalDefaultPassword, setGlobalDefaultPassword] = useState('12345');
  const [items, setItems] = useState<PresetItem[]>([]);
  const [search, setSearch] = useState('');
  const [processing, setProcessing] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [serverErrorNote, setServerErrorNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const used = new Set<string>();
    // Catat dulu username 5 angka yang sudah ada agar tidak bentrok
    users.forEach(u => {
      const ex = (u.username || '').trim();
      if (/^\d{5}$/.test(ex)) used.add(ex);
    });

    const initial: PresetItem[] = users.map(u => {
      const roleLabel =
        Array.isArray(u.roles) && u.roles.length > 0
          ? u.roles.join(', ')
          : u.master_role?.nama_role || 'Staff';
      const existingU = (u.username || '').trim();
      const uname = /^\d{5}$/.test(existingU)
        ? existingU
        : generateFiveDigitUsername(roleLabel, used);
      return {
        id: u.id,
        nama_lengkap: u.nama_lengkap || u.email,
        email: u.email,
        phone: u.phone || null,
        roleLabel,
        username: uname,
        password: globalDefaultPassword,
        selected: !/^\d{5}$/.test(existingU),
        status: 'idle'
      };
    });
    setItems(initial);
    setServerErrorNote(null);
  }, [isOpen, users]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      i =>
        i.nama_lengkap.toLowerCase().includes(q) ||
        i.username.toLowerCase().includes(q) ||
        i.email.toLowerCase().includes(q) ||
        i.roleLabel.toLowerCase().includes(q)
    );
  }, [items, search]);

  if (!isOpen) return null;

  const selectedItems = items.filter(i => i.selected);

  const handleApplyGlobalPassword = () => {
    if (!globalDefaultPassword || globalDefaultPassword.length < 4) {
      showToast('Password default minimal 4 karakter.', 'error');
      return;
    }
    setItems(prev => prev.map(i => ({ ...i, password: globalDefaultPassword })));
    showToast(`Password default "${globalDefaultPassword}" diterapkan ke semua baris.`, 'success');
  };

  const handleToggleSelectAll = () => {
    const allFilteredSelected = filteredItems.every(fi => fi.selected);
    const filteredIds = new Set(filteredItems.map(fi => fi.id));
    setItems(prev =>
      prev.map(i => (filteredIds.has(i.id) ? { ...i, selected: !allFilteredSelected } : i))
    );
  };

  const handleProvisionSelected = async () => {
    if (selectedItems.length === 0) {
      showToast('Pilih minimal 1 pengguna terlebih dahulu.', 'info');
      return;
    }
    setProcessing(true);
    setServerErrorNote(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      // 1. Panggil Vercel Serverless Admin Provisioning API (buat/update auth.users + pengguna)
      const res = await fetch('/api/admin-provision-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
        },
        body: JSON.stringify({
          users: selectedItems.map(u => ({
            id: u.id,
            email: u.email,
            nama_lengkap: u.nama_lengkap,
            username: u.username,
            password: u.password,
            phone: u.phone
          }))
        })
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Mode dev lokal (vite dev tanpa vercel dev) -> simpan username ke tabel pengguna saja & tampilkan info
        let savedLocal = 0;
        for (const u of selectedItems) {
          const { error } = await supabase
            .from('pengguna')
            .update({ username: u.username })
            .eq('id', u.id);
          if (!error) savedLocal++;
        }
        setServerErrorNote(
          `Username berhasil disimpan ke tabel pengguna (${savedLocal}/${selectedItems.length}). Untuk membuat/menyetel password otomatis di Supabase Auth, jalankan fitur ini pada deployment Vercel (yang sudah memiliki SUPABASE_SERVICE_ROLE_KEY).`
        );
        onUpdated?.();
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setServerErrorNote(data.error || 'Gagal menerapkan preset ke server.');
        showToast(data.error || 'Gagal memproses preset login.', 'error');
        return;
      }

      const resultByEmail = new Map<string, any>();
      (data.results || []).forEach((r: any) => resultByEmail.set(String(r.email).toLowerCase(), r));

      setItems(prev =>
        prev.map(i => {
          const r = resultByEmail.get(i.email.toLowerCase());
          if (!r) return i;
          return {
            ...i,
            status: r.ok ? 'ok' : 'error',
            message: r.ok ? (r.action === 'created' ? 'Akun baru dibuat' : 'Password diperbarui') : r.error
          };
        })
      );

      showToast(
        `Berhasil menerapkan preset login untuk ${data.successCount}/${data.total} pengguna!`,
        data.failedCount > 0 ? 'info' : 'success'
      );
      onUpdated?.();
    } catch (err: any) {
      setServerErrorNote(err?.message || 'Gagal menghubungi server provisioning.');
    } finally {
      setProcessing(false);
    }
  };

  const buildShareText = (list: PresetItem[]) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://santriva.vercel.app';
    return (
      `DAFTAR AKUN LOGIN AWAL SANTRIVA\n` +
      `Link Login: ${origin}\n` +
      `(Setelah masuk, silakan ubah password dan tautkan Akun Google di menu Edit Profil)\n\n` +
      list
        .map(
          (u, idx) =>
            `${idx + 1}. ${u.nama_lengkap} (${u.roleLabel})\n` +
            `   Username: ${u.username}\n` +
            `   Password: ${u.password}`
        )
        .join('\n\n')
    );
  };

  const handleCopyAll = async () => {
    const target = selectedItems.length > 0 ? selectedItems : items;
    try {
      await navigator.clipboard.writeText(buildShareText(target));
      setCopiedAll(true);
      showToast(`Daftar ${target.length} username & password berhasil disalin!`, 'success');
      setTimeout(() => setCopiedAll(false), 2500);
    } catch {
      showToast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  const handleDownloadCsv = () => {
    const target = selectedItems.length > 0 ? selectedItems : items;
    const header = 'No,Nama Lengkap,Role,Email,Username Default,Password Default\n';
    const body = target
      .map(
        (u, idx) =>
          `${idx + 1},"${u.nama_lengkap.replace(/"/g, '""')}","${u.roleLabel.replace(/"/g, '""')}","${u.email}","${u.username}","${u.password}"`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Preset_Login_Santriva_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('File CSV daftar username & password berhasil diunduh.', 'success');
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/30 text-amber-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">
                Preset Username &amp; Password Default Pengguna
              </h3>
              <p className="text-[11px] text-emerald-100 truncate">
                Username 5 angka mudah diingat (10xxx Admin, 20xxx Pimpinan/Wali, 30xxx Guru, 40xxx Bendahara, 50xxx Staff) • Password default: 12345.
              </p>
            </div>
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

        {/* Toolbar Preset Global */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari user / username..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-amber-200">
              <span className="text-[11px] font-bold text-amber-900">Password Default:</span>
              <input
                type="text"
                value={globalDefaultPassword}
                onChange={e => setGlobalDefaultPassword(e.target.value)}
                className="w-28 text-xs font-mono font-bold text-slate-900 outline-none bg-transparent"
              />
              <IconButton
                onClick={handleApplyGlobalPassword}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
                label="Terapkan Password Default ini ke Semua Baris"
                variant="amber"
                size="sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <IconButton
              onClick={handleCopyAll}
              icon={copiedAll ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              label="Salin Daftar Username & Password untuk Dibagikan"
              variant={copiedAll ? 'emerald' : 'gray'}
              size="sm"
            />
            <IconButton
              onClick={handleDownloadCsv}
              icon={<Download className="w-4 h-4" />}
              label="Unduh Daftar Username & Password (.CSV)"
              variant="sky"
              size="sm"
            />
            <IconButton
              onClick={handleProvisionSelected}
              disabled={processing || selectedItems.length === 0}
              icon={processing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              label={`Terapkan Preset ke Server (${selectedItems.length} User Terpilih)`}
              variant="emerald"
              size="sm"
            />
          </div>
        </div>

        {serverErrorNote && (
          <div className="mx-5 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{serverErrorNote}</span>
          </div>
        )}

        {/* Tabel Daftar User */}
        <div className="p-4 overflow-y-auto flex-1">
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold text-slate-600 uppercase">
                <tr>
                  <th className="p-2.5 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredItems.length > 0 && filteredItems.every(i => i.selected)}
                      onChange={handleToggleSelectAll}
                      title="Pilih semua user"
                      aria-label="Pilih semua user"
                    />
                  </th>
                  <th className="p-2.5">Nama &amp; Role</th>
                  <th className="p-2.5 w-44">Username Default</th>
                  <th className="p-2.5 w-36">Password Default</th>
                  <th className="p-2.5 w-32 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map(item => (
                  <tr key={item.id} className={item.selected ? 'bg-emerald-50/20' : 'bg-white'}>
                    <td className="p-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        onChange={e =>
                          setItems(prev =>
                            prev.map(x => (x.id === item.id ? { ...x, selected: e.target.checked } : x))
                          )
                        }
                        aria-label={`Pilih ${item.nama_lengkap}`}
                      />
                    </td>
                    <td className="p-2.5">
                      <div className="font-extrabold text-slate-900">{item.nama_lengkap}</div>
                      <div className="text-[10.5px] text-slate-500 truncate max-w-[240px]">
                        {item.roleLabel} &bull; {item.email}
                      </div>
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.username}
                        onChange={e => {
                          const v = e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '');
                          setItems(prev => prev.map(x => (x.id === item.id ? { ...x, username: v } : x)));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs font-bold text-emerald-950 outline-none focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={item.password}
                        onChange={e => {
                          const v = e.target.value;
                          setItems(prev => prev.map(x => (x.id === item.id ? { ...x, password: v } : x)));
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs font-bold text-slate-800 outline-none focus:border-emerald-600"
                      />
                    </td>
                    <td className="p-2.5 text-center">
                      {item.status === 'ok' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                          <CheckCircle2 className="w-3 h-3" /> {item.message || 'Aktif'}
                        </span>
                      ) : item.status === 'error' ? (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold"
                          title={item.message}
                        >
                          Gagal
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-semibold">
                          {item.selected ? 'Siap Diterapkan' : 'Lewati'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Terpilih: <strong>{selectedItems.length}</strong> dari {items.length} user. Setelah login, user bisa mengubah password serta menautkan Akun Google di Edit Profil.
          </span>
        </div>
      </div>
    </div>
  );
}
