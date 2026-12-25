import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  ShieldCheck, Users, Banknote, ClipboardList, GraduationCap,
  Loader2, User, Lock, LogIn, Eye, EyeOff, AlertCircle
} from 'lucide-react';
import { formatFriendlyError } from '../utils/security';
import { normalizeAuthPassword } from '../utils/authPassword';
import { IconButton } from './common/IconButton';

const FEATURES = [
  { icon: Users, title: 'Buku Induk Santri', desc: 'Data santri terpusat, rapi, dan mudah dicari.' },
  { icon: ClipboardList, title: 'Absensi & Perizinan', desc: 'Catat kehadiran, takziran, dan izin pulang.' },
  { icon: GraduationCap, title: 'Nilai & Raport', desc: 'Dari input nilai hingga cetak raport semester.' },
  { icon: Banknote, title: 'Keuangan', desc: 'Pantau tagihan dan pembayaran dengan jelas.' },
];

type LoginMethod = 'username' | 'google';

export default function LoginPage() {
  const [method, setMethod] = useState<LoginMethod>('username');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Username & Password state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const resolveEmailForIdentifier = async (rawId: string): Promise<string | null> => {
    const clean = rawId.trim();
    if (!clean) return null;
    if (clean.includes('@')) return clean.toLowerCase();

    // 1. Coba RPC keamanan resolve_login_identifier
    try {
      const { data: rpcEmail, error: rpcErr } = await supabase.rpc('resolve_login_identifier', {
        p_identifier: clean
      });
      if (!rpcErr && typeof rpcEmail === 'string' && rpcEmail.includes('@')) {
        return rpcEmail.toLowerCase();
      }
    } catch {
      // fallback di bawah
    }

    // 2. Fallback query langsung ke tabel pengguna (kolom username)
    try {
      const { data: byUser } = await supabase
        .from('pengguna')
        .select('email')
        .ilike('username', clean)
        .maybeSingle();
      if (byUser?.email) return String(byUser.email).toLowerCase();
    } catch {
      // ignore
    }

    // 3. Fallback pola email internal default (username@santriva.local)
    return `${clean.toLowerCase().replace(/[^a-z0-9._-]/g, '')}@santriva.local`;
  };

  const handleUsernameLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim() || !password) {
      setErrorMsg('Masukkan username dan password terlebih dahulu.');
      return;
    }

    setLoading(true);
    try {
      const resolvedEmail = await resolveEmailForIdentifier(identifier);
      if (!resolvedEmail) {
        setErrorMsg('Username atau email tidak ditemukan.');
        setLoading(false);
        return;
      }

      const normalizedPwd = normalizeAuthPassword(password);
      let { error } = await supabase.auth.signInWithPassword({
        email: resolvedEmail,
        password: normalizedPwd
      });

      // Fallback kompatibilitas jika password asli di Auth belum memakai normalisasi
      if (error && normalizedPwd !== password) {
        const retry = await supabase.auth.signInWithPassword({
          email: resolvedEmail,
          password
        });
        error = retry.error;
      }

      if (error) {
        setErrorMsg(
          error.message.toLowerCase().includes('invalid login')
            ? 'Username atau password salah. Pastikan akun sudah diaktifkan oleh Admin (password awal: 12345).'
            : formatFriendlyError(error, 'Gagal masuk dengan username & password.')
        );
      }
    } catch (err: any) {
      setErrorMsg(formatFriendlyError(err, 'Terjadi gangguan saat login.'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const redirectUrl = `${window.location.origin}/`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirectUrl }
      });
      if (error) {
        setErrorMsg(formatFriendlyError(error, 'Gagal menghubungkan ke layanan login Google. Silakan coba lagi.'));
        setLoading(false);
      }
    } catch (err) {
      setErrorMsg(formatFriendlyError(err, 'Gagal menghubungkan ke layanan login Google. Silakan coba lagi.'));
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr] bg-canvas font-sans">
      {/* ===== Panel Brand (desktop) ===== */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#031d16] via-[#053326] to-[#021812] p-12 text-white">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-32 -right-24 h-[28rem] w-[28rem] rounded-full bg-amber-500/20 blur-[110px]" />
          <div className="absolute -bottom-40 -left-24 h-[30rem] w-[30rem] rounded-full bg-emerald-500/25 blur-[120px]" />
          <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#34d399_1px,transparent_1px)] [background-size:26px_26px]" />
        </div>

        <div className="relative flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-amber-400 via-amber-300 to-amber-500 p-0.5 shadow-lg shadow-amber-500/30">
            <img src="/logo.jpg" alt="Logo Daruttauhid" className="h-full w-full rounded-[14px] bg-white object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
          </div>
          <div className="leading-tight">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">Santriva</p>
            <p className="text-sm font-semibold text-emerald-100/90">Sistem Manajemen Pondok &amp; Madrasah</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <h2 className="font-display text-4xl xl:text-5xl font-bold leading-[1.15] tracking-tight">
            Kelola pondok dengan <span className="text-amber-300">lebih tertata</span>, ringkas, dan menyenangkan.
          </h2>
          <p className="mt-4 text-base text-emerald-100/75 leading-relaxed">
            Satu pintu untuk seluruh administrasi pesantren dan madrasah — dari data santri sampai keuangan.
          </p>

          <ul className="mt-9 grid grid-cols-2 gap-3">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm transition hover:bg-white/10">
                <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="text-sm font-bold">{title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-emerald-100/70">{desc}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-emerald-100/50">
          © {new Date().getFullYear()} Pondok &amp; Madrasah Daruttauhid Al-'Alawiyyah Jepara
        </p>
      </aside>

      {/* ===== Panel Login (2 Metode: Username + Password & Akun Google) ===== */}
      <main className="relative flex items-center justify-center p-4 sm:p-8">
        <div className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden">
          <div className="absolute -top-24 -right-20 h-72 w-72 rounded-full bg-amber-300/30 blur-[90px]" />
          <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-emerald-400/25 blur-[90px]" />
        </div>

        <div className="relative w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white/95 p-5 sm:p-7 shadow-pop backdrop-blur-xl">
            <div className="text-center">
              <div className="relative mx-auto mb-4 w-fit">
                <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-400 via-amber-300 to-amber-500 p-1 shadow-lg shadow-amber-500/25">
                  <img
                    src="/logo.jpg"
                    alt="Logo Daruttauhid"
                    className="h-full w-full rounded-[18px] bg-white object-cover"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                </div>
                <div className="absolute -bottom-1.5 -right-1.5 rounded-full border-2 border-white bg-emerald-800 p-1.5 text-amber-300 shadow-md">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </div>
              </div>

              <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-emerald-800">
                Manajemen Pondok &amp; Madrasah
              </span>
              <h1 className="mt-2 font-display text-xl sm:text-2xl font-bold leading-snug tracking-tight text-slate-900">
                Daruttauhid Al-'Alawiyyah
              </h1>
            </div>

            {/* 2 METODE LOGIN SWITCHER */}
            <div
              role="tablist"
              aria-label="Metode Login"
              className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80"
            >
              {[
                { id: 'username' as const, label: 'Username & Password', icon: User },
                { id: 'google' as const, label: 'Akun Google', icon: ShieldCheck }
              ].map(tab => {
                const active = method === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={`Masuk dengan ${tab.label}`}
                    aria-label={`Masuk dengan ${tab.label}`}
                    onClick={() => {
                      setMethod(tab.id);
                      setErrorMsg(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-extrabold transition-all ${
                      active
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    <tab.icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {errorMsg && (
              <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2" role="alert">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* MODE 1: USERNAME & PASSWORD */}
            {method === 'username' && (
              <form onSubmit={handleUsernameLogin} className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="login-identifier" className="ui-label uppercase">
                    Username (5 Angka) atau Email
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={e => setIdentifier(e.target.value)}
                      placeholder="Contoh: 30001"
                      className="ui-input pl-9 py-2.5 bg-slate-50/70 focus:bg-white font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="ui-label uppercase">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Password default: 12345"
                      className="ui-input pl-9 pr-11 py-2.5 bg-slate-50/70 focus:bg-white font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(s => !s)}
                      title={showPass ? 'Sembunyikan Password' : 'Lihat Password'}
                      aria-label={showPass ? 'Sembunyikan Password' : 'Lihat Password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Gunakan username 5 angka &amp; password awal (12345) dari Admin. Setelah masuk, Anda dapat mengubah password &amp; menautkan Akun Google di menu Edit Profil.
                  </p>
                  <IconButton
                    type="submit"
                    disabled={loading}
                    icon={loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
                    label="Masuk dengan Username & Password"
                    variant="emerald"
                    size="lg"
                    className="h-12 w-12 shrink-0"
                  />
                </div>
              </form>
            )}

            {/* MODE 2: AKUN GOOGLE YANG TELAH DITAUTKAN */}
            {method === 'google' && (
              <div className="mt-6 flex flex-col items-center gap-3 text-center">
                <p className="max-w-xs text-xs leading-relaxed text-slate-500">
                  Masuk menggunakan Akun Google yang telah terdaftar atau ditautkan pada menu Edit Profil.
                </p>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  title="Masuk dengan Akun Google"
                  aria-label="Masuk dengan Akun Google"
                  className="group relative inline-flex h-16 w-16 items-center justify-center rounded-full border border-slate-200 bg-white shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-pop focus-visible:ring-4 focus-visible:ring-emerald-500/30 active:scale-95 disabled:opacity-70"
                >
                  {!loading && <span className="absolute inset-0 rounded-full ring-4 ring-emerald-500/10 animate-pulse" />}
                  {loading ? (
                    <Loader2 className="h-7 w-7 animate-spin text-emerald-700" />
                  ) : (
                    <svg className="relative h-8 w-8" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
                      <path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
                      <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
                      <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
                    </svg>
                  )}
                </button>
                <p className="text-xs font-bold text-slate-700">
                  {loading ? 'Menghubungkan ke akun Google…' : 'Ketuk ikon Google untuk masuk'}
                </p>
              </div>
            )}

            <div className="mt-6 flex w-full items-center justify-center gap-2 border-t border-slate-100 pt-4 text-xs font-semibold text-slate-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Otorisasi &amp; keamanan terenkripsi
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
