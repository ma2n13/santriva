import React, { useState, useEffect } from 'react';
import {
  User, X, Save, Phone, Mail, MapPin, Lock, Link2, CheckCircle2,
  KeyRound, ShieldCheck, AlertCircle, Calendar
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { IconButton } from './IconButton';
import { IndoDateInput } from './IndoDateInput';
import { showToast } from './toastBus';
import { formatPhoneNumber } from '../../utils/phoneFormat';
import { normalizeAuthPassword } from '../../utils/authPassword';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userProfile: any;
  onProfileUpdated?: (updated: any) => void;
}

const LOCAL_EXT_PROFILE_KEY = 'santriva_user_ext_profile_v1';

function getLocalExtProfile(uid: string): Record<string, any> {
  try {
    const raw = localStorage.getItem(LOCAL_EXT_PROFILE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    return map[uid] || {};
  } catch {
    return {};
  }
}

function saveLocalExtProfile(uid: string, patch: Record<string, any>) {
  try {
    const raw = localStorage.getItem(LOCAL_EXT_PROFILE_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[uid] = { ...(map[uid] || {}), ...patch };
    localStorage.setItem(LOCAL_EXT_PROFILE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export default function UserProfileModal({ isOpen, onClose, userProfile, onProfileUpdated }: Props) {
  const [namaLengkap, setNamaLengkap] = useState('');
  const [username, setUsername] = useState('');
  const [alamat, setAlamat] = useState('');
  const [tanggalLahir, setTanggalLahir] = useState('');
  const [phone, setPhone] = useState('');
  const [googleEmail, setGoogleEmail] = useState('');
  const [isGoogleLinked, setIsGoogleLinked] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !userProfile) return;
    const ext = getLocalExtProfile(userProfile.id);
    setNamaLengkap(userProfile.nama_lengkap || '');
    setUsername(userProfile.username || ext.username || '');
    setAlamat(userProfile.alamat || ext.alamat || '');
    setTanggalLahir(userProfile.tanggal_lahir || ext.tanggal_lahir || '');
    setPhone(userProfile.phone || ext.phone || '');
    setGoogleEmail(userProfile.google_email || userProfile.email || '');
    setNewPassword('');
    setConfirmPassword('');
    setErrorMsg(null);

    supabase.auth.getUser().then(({ data }) => {
      const identities = data?.user?.identities || [];
      const hasGoogle = identities.some((id: any) => id.provider === 'google');
      setIsGoogleLinked(hasGoogle || Boolean(userProfile.google_email));
      const gIdentity = identities.find((id: any) => id.provider === 'google');
      if (gIdentity?.identity_data?.email) {
        setGoogleEmail(String(gIdentity.identity_data.email));
      }
    });
  }, [isOpen, userProfile]);

  if (!isOpen || !userProfile) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = namaLengkap.trim();
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    const cleanPhone = phone.trim() ? formatPhoneNumber(phone.trim()) : '';

    if (!cleanName) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const extPatch = {
        nama_lengkap: cleanName,
        username: cleanUsername || null,
        alamat: alamat.trim() || null,
        tanggal_lahir: tanggalLahir || null,
        phone: cleanPhone || null,
        google_email: googleEmail.trim() || null
      };

      // Coba simpan kolom lengkap ke tabel pengguna
      const { error } = await supabase
        .from('pengguna')
        .update(extPatch)
        .eq('id', userProfile.id);

      if (error) {
        // Jika kolom extended belum dimigrasi, simpan minimal nama_lengkap ke DB + sisanya ke user_metadata & localStorage
        const { error: basicErr } = await supabase
          .from('pengguna')
          .update({ nama_lengkap: cleanName })
          .eq('id', userProfile.id);
        if (basicErr) throw basicErr;
      }

      // Sinkronkan juga ke Supabase Auth user_metadata agar tetap terbaca lintas perangkat
      await supabase.auth.updateUser({
        data: {
          nama_lengkap: cleanName,
          username: cleanUsername || undefined,
          alamat: alamat.trim() || undefined,
          tanggal_lahir: tanggalLahir || undefined,
          phone: cleanPhone || undefined,
          google_email: googleEmail.trim() || undefined
        }
      });

      // Simpan cache lokal sebagai fallback instan
      saveLocalExtProfile(userProfile.id, extPatch);

      // Update cache telepon lokal agar terintegrasi dengan modul lain
      if (cleanPhone && userProfile.email) {
        try {
          const map = JSON.parse(localStorage.getItem('santriva_user_phones_v1') || '{}');
          map[userProfile.email.toLowerCase()] = cleanPhone;
          localStorage.setItem('santriva_user_phones_v1', JSON.stringify(map));
        } catch {
          // ignore
        }
      }

      onProfileUpdated?.({ ...userProfile, ...extPatch });
      showToast('Profil pengguna berhasil diperbarui!', 'success');
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan profil pengguna.');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkGoogle = async () => {
    setLinkingGoogle(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: {
          redirectTo: window.location.origin
        }
      });
      if (error) {
        // Fallback jika fitur Manual Linking belum diaktifkan di Supabase Dashboard
        showToast(
          'Jika penautan Google langsung belum aktif di Supabase Auth, pastikan opsi "Manual Linking" aktif di Supabase Dashboard > Auth > Settings.',
          'info'
        );
        setErrorMsg(error.message);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menautkan akun Google.');
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleUpdatePassword = async () => {
    setErrorMsg(null);
    if (!newPassword || newPassword.length < 5) {
      setErrorMsg('Password baru minimal 5 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.');
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: normalizeAuthPassword(newPassword) });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password berhasil diperbarui! Anda sekarang bisa login dengan username & password baru.', 'success');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memperbarui password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold truncate">Edit Profil &amp; Tautan Login</h3>
              <p className="text-[11px] text-emerald-100 truncate">
                {userProfile.email} &bull; {userProfile.master_role?.nama_role || 'Staff'}
              </p>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup Edit Profil"
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/15 hover:text-white"
          />
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* FORM PROFIL UTAMA */}
          <form id="user-profile-form" onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={e => setNamaLengkap(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1">
                  Username (5 Angka untuk Login)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))}
                  placeholder="cth: 30001"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-mono font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" /> Tanggal Lahir
                </label>
                <IndoDateInput
                  showCalendarIcon
                  value={tanggalLahir}
                  onChange={e => setTanggalLahir(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-emerald-700" /> Nomor Telepon / WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-mono font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-slate-600 uppercase mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" /> Alamat Lengkap
              </label>
              <textarea
                rows={2}
                value={alamat}
                onChange={e => setAlamat(e.target.value)}
                placeholder="Desa/Kelurahan, Kecamatan, Kabupaten/Kota..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs sm:text-sm font-medium"
              />
            </div>

            <div className="flex justify-end">
              <IconButton
                type="submit"
                disabled={saving}
                icon={<Save className="w-4 h-4" />}
                label={saving ? 'Menyimpan Profil...' : 'Simpan Perubahan Profil'}
                variant="emerald"
                size="md"
              />
            </div>
          </form>

          {/* TAUTAN AKUN GOOGLE (LOGIN CEPAT) */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-3">
            <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" /> Tautan Akun Google (Untuk Login Cepat)
            </h4>

            <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span className="text-xs font-extrabold text-slate-900">Akun Google</span>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {isGoogleLinked ? (googleEmail || userProfile.email) : 'Belum ditautkan — klik tombol di kanan untuk menautkan akun Google Anda'}
                </p>
              </div>
              {isGoogleLinked ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                  <CheckCircle2 className="w-3 h-3" /> Tertaut
                </span>
              ) : (
                <IconButton
                  onClick={handleLinkGoogle}
                  disabled={linkingGoogle}
                  icon={<Link2 className="w-3.5 h-3.5" />}
                  label="Tautkan Akun Google Sekarang"
                  variant="sky"
                  size="sm"
                />
              )}
            </div>
          </div>

          {/* UBAH PASSWORD */}
          <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-3">
            <h4 className="text-xs font-extrabold text-amber-950 uppercase tracking-wide flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-700" /> Ubah / Setel Password Login
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Password Baru</label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white outline-none text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Konfirmasi Password</label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white outline-none text-xs font-semibold"
                />
              </div>
              <IconButton
                onClick={handleUpdatePassword}
                disabled={savingPassword}
                icon={<KeyRound className="w-4 h-4" />}
                label={savingPassword ? 'Menyimpan Password...' : 'Simpan Password Baru'}
                variant="amber"
                size="md"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
