import { useState, useEffect, useMemo } from 'react';
import {
  KeyRound, X, Copy, Check, Download, Save, RefreshCw, Search,
  CheckCircle2, AlertTriangle, ShieldCheck
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { IconButton } from './IconButton';
import { showToast } from './toastBus';
import { sanitizeSpreadsheetCell } from '../../utils/security';
import { normalizeAuthPassword } from '../../utils/authPassword';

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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROVISION_FALLBACK_URL = 'https://santriva.vercel.app/api/admin-provision-user';

function isValidUuid(v?: string | null): boolean {
  return Boolean(v && UUID_RE.test(v.trim()));
}

async function callProvisionApi(
  method: 'GET' | 'POST',
  accessToken?: string,
  payload?: unknown
): Promise<{ res: Response; data: any } | null> {
  const headers: Record<string, string> = {
    ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
  };
  const init: RequestInit = {
    method,
    headers,
    ...(method === 'POST' ? { body: JSON.stringify(payload) } : {})
  };

  const urls = ['/api/admin-provision-user'];
  if (typeof window !== 'undefined' && !window.location.origin.includes('santriva.vercel.app')) {
    urls.push(PROVISION_FALLBACK_URL);
  }

  for (const url of urls) {
    try {
      const res = await fetch(url, init);
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const data = await res.json();
        return { res, data };
      }
    } catch {
      // lanjut ke fallback berikutnya
    }
  }
  return null;
}

export default function PresetCredentialsModal({ isOpen, onClose, users, onUpdated }: Props) {
  const [globalDefaultPassword, setGlobalDefaultPassword] = useState('12345');
  const [items, setItems] = useState<PresetItem[]>([]);
  const [search, setSearch] = useState('');
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [serverErrorNote, setServerErrorNote] = useState<string | null>(null);
  const [authActiveEmails, setAuthActiveEmails] = useState<Set<string> | null>(null);

  // Ambil daftar email yang password-nya sudah aktif di Supabase Auth
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        const apiRes = await callProvisionApi('GET', token);
        if (!cancelled && apiRes?.res.ok && Array.isArray(apiRes.data?.provisionedEmails)) {
          const set = new Set<string>(apiRes.data.provisionedEmails.map((e: string) => e.toLowerCase()));
          setAuthActiveEmails(set);
          setItems(prev =>
            prev.map(i => ({
              ...i,
              selected: i.status === 'ok' ? false : !set.has((i.email || '').toLowerCase())
            }))
          );
        }
      } catch {
        // abaikan jika endpoint GET belum terdeploy
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const used = new Set<string>();
    // Catat dulu username 5 angka yang sudah ada agar tidak bentrok
    users.forEach(u => {
      const ex = (u.username || '').trim();
      if (/^\d{5}$/.test(ex)) used.add(ex);
    });

    setItems(prev => {
      const prevById = new Map(prev.map(p => [p.id, p]));
      const assigned = new Set<string>(used);
      return users.map(u => {
        const old = prevById.get(u.id);
        const roleLabel =
          Array.isArray(u.roles) && u.roles.length > 0
            ? u.roles.join(', ')
            : u.master_role?.nama_role || 'Staff';
        const existingU = (u.username || '').trim();
        let uname: string;
        if (/^\d{5}$/.test(existingU)) {
          uname = existingU;
          assigned.add(uname);
        } else if (old?.username && !assigned.has(old.username)) {
          uname = old.username;
          assigned.add(uname);
        } else {
          uname = generateFiveDigitUsername(roleLabel, assigned);
        }
        const hasAuthPwd = authActiveEmails ? authActiveEmails.has((u.email || '').toLowerCase()) : false;
        return {
          id: u.id,
          nama_lengkap: u.nama_lengkap || u.email,
          email: u.email,
          phone: u.phone || null,
          roleLabel,
          username: uname,
          password: old?.password || globalDefaultPassword,
          selected: old ? old.selected : (authActiveEmails ? !hasAuthPwd : true),
          status: old?.status || 'idle',
          message: old?.message
        };
      });
    });
    setServerErrorNote(null);
  }, [isOpen, users, authActiveEmails]);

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

    // Validasi tidak ada username ganda di antara item yang dipilih
    const seenUsernames = new Map<string, string>();
    for (const u of selectedItems) {
      const cleanU = (u.username || '').trim().toLowerCase();
      if (!cleanU) {
        setServerErrorNote(`Username untuk "${u.nama_lengkap}" masih kosong.`);
        return;
      }
      if (seenUsernames.has(cleanU)) {
        setServerErrorNote(
          `Username "${cleanU}" dipakai ganda oleh "${seenUsernames.get(cleanU)}" dan "${u.nama_lengkap}". Pastikan tiap pengguna memiliki username unik.`
        );
        return;
      }
      seenUsernames.set(cleanU, u.nama_lengkap);
    }

    setProcessing(true);
    setProgressText(`Memproses 0/${selectedItems.length} pengguna...`);
    setServerErrorNote(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const currentUser = sessionData?.session?.user;
      const currentEmail = (currentUser?.email || '').toLowerCase();

      // Pisahkan akun yang sedang login (self) agar tidak mencabut sesi sendiri di tengah batch
      const selfItem = selectedItems.find(u => (u.email || '').toLowerCase() === currentEmail) || null;
      const otherItems = selectedItems.filter(u => (u.email || '').toLowerCase() !== currentEmail);

      // Proses pengguna lain per 10 orang melalui server provisioning API
      const BATCH_SIZE = 10;
      let totalSuccess = 0;
      let totalFailed = 0;
      let processedCount = 0;
      const newlyActiveEmails = new Set<string>(authActiveEmails || []);

      for (let i = 0; i < otherItems.length; i += BATCH_SIZE) {
        const batch = otherItems.slice(i, i + BATCH_SIZE);
        setProgressText(`Memproses ${Math.min(processedCount + batch.length, selectedItems.length)}/${selectedItems.length} pengguna...`);

        const apiRes = await callProvisionApi('POST', accessToken, {
          users: batch.map(u => ({
            id: isValidUuid(u.id) ? u.id : undefined,
            email: u.email,
            nama_lengkap: u.nama_lengkap,
            username: u.username,
            password: u.password,
            phone: u.phone,
            roleLabel: u.roleLabel
          }))
        });

        if (!apiRes) {
          setServerErrorNote(
            'Server provisioning password (/api/admin-provision-user) tidak dapat dijangkau. Password BELUM tersimpan ke Supabase Auth sehingga login username & password tidak akan bisa dipakai. Pastikan Anda terhubung ke internet atau jalankan dari deployment Vercel.'
          );
          showToast('Gagal menghubungi server aktivasi password.', 'error');
          return;
        }

        const { res, data } = apiRes;
        if (!res.ok) {
          setServerErrorNote(data?.error || 'Gagal menerapkan preset ke server.');
          showToast(data?.error || 'Gagal memproses preset login.', 'error');
          return;
        }

        const resultByEmail = new Map<string, any>();
        (data.results || []).forEach((r: any) => {
          const emailKey = String(r.email || '').toLowerCase();
          resultByEmail.set(emailKey, r);
          if (r.ok) {
            totalSuccess++;
            if (emailKey) newlyActiveEmails.add(emailKey);
          } else {
            totalFailed++;
          }
        });

        processedCount += batch.length;

        setItems(prev =>
          prev.map(item => {
            const r = resultByEmail.get(String(item.email || '').toLowerCase());
            if (!r) return item;
            return {
              ...item,
              selected: !r.ok,
              status: r.ok ? 'ok' : 'error',
              message: r.ok ? (r.action === 'created' ? 'Akun baru dibuat' : 'Password diperbarui') : r.error
            };
          })
        );
      }

      // Perbarui akun Admin yang sedang login lewat client-side updateUser agar sesi login TIDAK dicabut!
      if (selfItem && currentUser) {
        setProgressText(`Menyimpan akun Anda sendiri (${selfItem.username})...`);
        const cleanU = selfItem.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
        const rawPwd = String(selfItem.password || '').trim();
        let selfOk = false;
        let selfMsg = '';

        if (!cleanU || rawPwd.length < 4) {
          selfMsg = 'Username wajib diisi dan password minimal 4 karakter.';
        } else {
          try {
            const { error: pwdErr } = await supabase.auth.updateUser({
              password: normalizeAuthPassword(rawPwd),
              data: {
                nama_lengkap: selfItem.nama_lengkap,
                username: cleanU,
                password_provisioned_at: new Date().toISOString()
              }
            });
            if (pwdErr) throw pwdErr;

            // Sinkronkan username ke tabel public.pengguna
            const { error: rpcErr } = await supabase.rpc('update_own_profile', {
              p_nama_lengkap: selfItem.nama_lengkap,
              p_username: cleanU
            });
            if (rpcErr) {
              const { error: tblErr } = await supabase
                .from('pengguna')
                .update({ username: cleanU })
                .eq('id', currentUser.id);
              if (tblErr) throw tblErr;
            }

            selfOk = true;
            selfMsg = 'Password diperbarui';
            newlyActiveEmails.add(currentEmail);
          } catch (err: any) {
            selfMsg = err?.message || 'Gagal memperbarui akun sendiri.';
          }
        }

        if (selfOk) totalSuccess++;
        else totalFailed++;

        setItems(prev =>
          prev.map(item =>
            (item.email || '').toLowerCase() === currentEmail
              ? {
                  ...item,
                  selected: !selfOk,
                  status: selfOk ? 'ok' : 'error',
                  message: selfMsg
                }
              : item
          )
        );
      }

      setAuthActiveEmails(newlyActiveEmails);
      showToast(
        `Berhasil mengaktifkan username & password untuk ${totalSuccess}/${selectedItems.length} pengguna!`,
        totalFailed > 0 ? 'info' : 'success'
      );
      if (totalFailed > 0) {
        setServerErrorNote(
          `${totalSuccess} akun berhasil diaktifkan, ${totalFailed} akun gagal. Arahkan kursor pada label "Gagal" untuk melihat detail error.`
        );
      }
      onUpdated?.();
    } catch (err: any) {
      setServerErrorNote(err?.message || 'Gagal menghubungi server provisioning.');
    } finally {
      setProcessing(false);
      setProgressText(null);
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
    const safeCsv = (v: unknown) => sanitizeSpreadsheetCell(String(v ?? '')).replace(/"/g, '""');
    const body = target
      .map(
        (u, idx) =>
          `${idx + 1},"${safeCsv(u.nama_lengkap)}","${safeCsv(u.roleLabel)}","${safeCsv(u.email)}","${safeCsv(u.username)}","${safeCsv(u.password)}"`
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
    <div className="ui-overlay !z-[85]" onClick={onClose}>
      <div className="ui-modal w-full max-w-4xl" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/30 text-amber-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate font-display">
                Preset Username &amp; Password Default Pengguna
              </h3>
              <p className="text-[11px] text-emerald-100 truncate">
                Username 5 angka (10xxx Admin, 20xxx Pimpinan/Wali, 30xxx Guru, 40xxx Bendahara, 50xxx Staff) • Password default: 12345.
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
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari user / username..."
                className="ui-input !pl-8 !py-1.5 text-xs font-semibold"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-amber-200">
              <span className="text-[11px] font-bold text-amber-900">Password Default:</span>
              <input
                type="text"
                value={globalDefaultPassword}
                onChange={e => setGlobalDefaultPassword(e.target.value)}
                className="w-24 text-xs font-mono font-bold text-slate-900 outline-none bg-transparent"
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
          <div className="mx-4 sm:mx-5 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{serverErrorNote}</span>
          </div>
        )}

        {/* Tabel Daftar User */}
        <div className="ui-modal-body">
          <div className="ui-table-wrap">
            <table className="ui-table min-w-[640px]">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      type="checkbox"
                      checked={filteredItems.length > 0 && filteredItems.every(i => i.selected)}
                      onChange={handleToggleSelectAll}
                      title="Pilih semua user"
                      aria-label="Pilih semua user"
                    />
                  </th>
                  <th>Nama &amp; Role</th>
                  <th className="w-40">Username Default</th>
                  <th className="w-36">Password Default</th>
                  <th className="w-32 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map(item => (
                  <tr key={item.id} className={item.selected ? 'bg-emerald-50/20' : 'bg-white'}>
                    <td className="text-center">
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
                    <td>
                      <div className="font-extrabold text-slate-900">{item.nama_lengkap}</div>
                      <div className="text-[10.5px] text-slate-500 truncate max-w-[240px]">
                        {item.roleLabel} &bull; {item.email}
                      </div>
                    </td>
                    <td>
                      <input
                        type="text"
                        value={item.username}
                        onChange={e => {
                          const v = e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '');
                          setItems(prev => prev.map(x => (x.id === item.id ? { ...x, username: v } : x)));
                        }}
                        className="ui-input !py-1.5 !px-2.5 font-mono text-xs font-bold text-emerald-950 tabular-nums"
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={item.password}
                        onChange={e => {
                          const v = e.target.value;
                          setItems(prev => prev.map(x => (x.id === item.id ? { ...x, password: v } : x)));
                        }}
                        className="ui-input !py-1.5 !px-2.5 font-mono text-xs font-bold text-slate-800"
                      />
                    </td>
                    <td className="text-center">
                      {item.status === 'ok' ? (
                        <span className="ui-badge ui-badge-emerald !text-[10px]">
                          <CheckCircle2 className="w-3 h-3" /> {item.message || 'Aktif'}
                        </span>
                      ) : item.status === 'error' ? (
                        <span
                          className="ui-badge ui-badge-rose !text-[10px]"
                          title={item.message}
                        >
                          Gagal
                        </span>
                      ) : authActiveEmails?.has((item.email || '').toLowerCase()) ? (
                        <span className="ui-badge ui-badge-emerald !text-[10px]">
                          <CheckCircle2 className="w-3 h-3" /> Password Aktif
                        </span>
                      ) : (
                        <span className="ui-badge ui-badge-amber !text-[10px]">
                          {item.selected ? 'Belum Aktif' : 'Lewati'}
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
        <div className="ui-modal-footer !justify-between text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            {progressText ? (
              <strong className="text-emerald-800">{progressText}</strong>
            ) : (
              <>
                Terpilih: <strong>{selectedItems.length}</strong> dari {items.length} user. Setelah login, user bisa mengubah password serta menautkan Akun Google di Edit Profil.
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
