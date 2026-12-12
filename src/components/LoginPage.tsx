import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { ShieldCheck, Users, Banknote, ClipboardList, GraduationCap, Loader2 } from 'lucide-react';

const FEATURES = [
  { icon: Users, title: 'Buku Induk Santri', desc: 'Data santri terpusat, rapi, dan mudah dicari.' },
  { icon: ClipboardList, title: 'Absensi & Perizinan', desc: 'Catat kehadiran, takziran, dan izin pulang.' },
  { icon: GraduationCap, title: 'Nilai & Raport', desc: 'Dari input nilai hingga cetak raport semester.' },
  { icon: Banknote, title: 'Keuangan', desc: 'Pantau tagihan dan pembayaran dengan jelas.' },
];

export default function LoginPage() {
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    const redirectUrl = window.location.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl }
    });
    if (error) {
      alert('Gagal Login: ' + error.message);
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
            <p className="text-sm font-semibold text-emerald-100/90">Sistem Manajemen Pondok & Madrasah</p>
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
          © {new Date().getFullYear()} Pondok & Madrasah Daruttauhid Al-'Alawiyyah Jepara
        </p>
      </aside>

      {/* ===== Panel Login ===== */}
      <main className="relative flex items-center justify-center p-5 sm:p-8">
        {/* dekorasi ringan untuk layar kecil */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden">
          <div className="absolute -top-24 -right-20 h-72 w-72 rounded-full bg-amber-300/30 blur-[90px]" />
          <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-emerald-400/25 blur-[90px]" />
        </div>

        <div className="relative w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="rounded-[2rem] border border-slate-200/80 bg-white/90 p-8 sm:p-10 shadow-pop backdrop-blur-xl text-center">
            <div className="relative mx-auto mb-6 w-fit">
              <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-400 via-amber-300 to-amber-500 p-1 shadow-xl shadow-amber-500/25">
                <img
                  src="/logo.jpg"
                  alt="Logo Daruttauhid"
                  className="h-full w-full rounded-[20px] bg-white object-cover"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              </div>
              <div className="absolute -bottom-2 -right-2 rounded-full border-2 border-white bg-emerald-800 p-2 text-amber-300 shadow-md">
                <ShieldCheck className="h-4 w-4" />
              </div>
            </div>

            <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-800">
              Manajemen Pondok & Madrasah
            </span>
            <h1 className="mt-3 font-display text-2xl sm:text-[1.75rem] font-bold leading-snug tracking-tight text-slate-900">
              Daruttauhid Al-'Alawiyyah
            </h1>
            <p className="mt-1 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-700">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Jepara, Jawa Tengah
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            </p>

            <div className="my-7 h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent" />

            <h2 className="text-lg font-extrabold text-slate-900">Selamat datang kembali</h2>
            <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">
              Masuk menggunakan akun Google yang terdaftar untuk mengakses sistem.
            </p>

            {/* Tombol ikon-saja sesuai standar Santriva, dengan keterangan teks di bawahnya */}
            <div className="mt-7 flex flex-col items-center gap-3">
              <button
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
                  <img src="https://www.svgrepo.com/show/475656/google-color.svg" alt="" className="relative h-8 w-8" />
                )}
              </button>
              <p className="text-sm font-bold text-slate-700">
                {loading ? 'Menghubungkan ke akun Google…' : 'Ketuk ikon Google untuk masuk'}
              </p>
            </div>

            <div className="mt-8 flex w-full items-center justify-center gap-2 border-t border-slate-100 pt-5 text-[11px] font-semibold text-slate-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Otorisasi & keamanan terenkripsi
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
