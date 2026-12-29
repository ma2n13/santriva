import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Link, useLocation, Navigate, useParams } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { 
  Users, ClipboardList, CheckSquare, UserPlus, Menu, X,
  ShieldAlert, LogOut, XCircle, Send, Clock, PanelLeftClose, PanelLeft,
  Calendar, Bell, Banknote, GraduationCap, UserCheck, LayoutDashboard, Award,
  BookOpen, Eye, Tags, RefreshCw, UserCog
} from 'lucide-react';

// Import Halaman secara Lazy Loading untuk Performa Cepat & Code Splitting
const DashboardSantriva = lazy(() => import('./components/dashboard/DashboardSantriva'));
const SantriPage = lazy(() => import('./components/SantriPage'));
const PortalSantri = lazy(() => import('./components/PortalSantri'));
const TakziranDashboard = lazy(() => import('./components/TakziranDashboard'));
const PublicPendaftaran = lazy(() => import('./components/PublicPendaftaran'));
const AdminReview = lazy(() => import('./components/AdminReview'));
const LoginPage = lazy(() => import('./components/LoginPage'));
const PengaturanSistem = lazy(() => import('./components/PengaturanSistem'));
const PerizinanDashboard = lazy(() => import('./components/perizinan/PerizinanDashboard'));
const PembayaranDashboard = lazy(() => import('./components/pembayaran/PembayaranDashboard'));
const KbmAbsensiDashboard = lazy(() => import('./components/absensi/KbmAbsensiDashboard'));
const JadwalDashboard = lazy(() => import('./components/jadwal/JadwalDashboard'));
const PresensiGuruDashboard = lazy(() => import('./components/jadwal/PresensiGuruDashboard'));
const GuruMapelDashboard = lazy(() => import('./components/gurumapel/GuruMapelDashboard'));
const WaliKelasDashboard = lazy(() => import('./components/walikelas/WaliKelasDashboard'));
const PublicRaportPdfPage = lazy(() => import('./components/raport/PublicRaportPdfPage'));
const BulkTaggingPage = lazy(() => import('./components/BulkTaggingPage'));
import { IconButton, IconButtonLink } from './components/common/IconButton';
import { formatDateLongID } from './utils/dateFormat';
const UserSimulationModal = lazy(() =>
  import('./components/common/UserSimulationModal').then(m => ({ default: m.UserSimulationModal }))
);
const UserProfileModal = lazy(() => import('./components/common/UserProfileModal'));
import { srcSupabase } from './services/legacySyncService';
import { bayarSupabase } from './lib/bayarSupabase';
import { ensureLegacyRolesExist, syncUsersFromLegacy, syncUsersFromSantriBayar, ROLE_DEFINITIONS } from './services/userSyncService';
import { parseUserRoles, getCombinedPermissions, hasAnyRole } from './utils/roleUtils';
import { useModalA11y } from './hooks/useModalA11y';
import { formatFriendlyError } from './utils/security';

function PageLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center p-8 gap-4" role="status" aria-live="polite">
      <div className="relative w-11 h-11">
        <div className="absolute inset-0 rounded-full border-[3px] border-emerald-100" />
        <div className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-emerald-700 animate-spin" />
      </div>
      <span className="text-sm font-semibold text-emerald-900/80 tracking-wide">Memuat halaman…</span>
    </div>
  );
}

// ==========================================
// KOMPONEN LOGO PONDOK (Bisa diatur ukurannya, lebih besar & mewah)
// ==========================================
function PondokLogoEmblem({ size = 'lg', className = '' }: { size?: 'sm' | 'md' | 'lg' | 'xl', className?: string }) {
  const sizeClasses = {
    sm: 'w-9 h-9 rounded-xl p-0.5',
    md: 'w-11 h-11 rounded-2xl p-0.5',
    lg: 'w-14 h-14 rounded-2xl p-1',
    xl: 'w-16 h-16 rounded-[1.25rem] p-1'
  }[size];

  const imgRadius = {
    sm: 'rounded-[10px]',
    md: 'rounded-[14px]',
    lg: 'rounded-[13px]',
    xl: 'rounded-[16px]'
  }[size];

  return (
    <div className={`relative shrink-0 ${className}`}>
      <div className={`${sizeClasses} bg-gradient-to-tr from-amber-400 via-amber-300 to-amber-500 shadow-lg shadow-amber-500/25 flex items-center justify-center`}>
        <img 
          src="/logo.jpg" 
          alt="Logo Pondok Daruttauhid" 
          className={`w-full h-full ${imgRadius} object-cover bg-white`} 
          onError={(e) => { e.currentTarget.style.display = 'none'; }} 
        />
      </div>
    </div>
  );
}

// ==========================================
// KOMPONEN TEKS HEADER (Cukup Tulisan Saja Tanpa Logo)
// ==========================================
function InstitutionTextHeader({ light = false, mobile = false }: { light?: boolean, mobile?: boolean }) {
  if (mobile) {
    return (
      <div className="flex flex-col text-left min-w-0 flex-1 overflow-hidden">
        <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200/80 inline-block w-fit leading-none truncate max-w-full">
          Santriva • Pondok &amp; Madrasah
        </span>
        <div className="flex items-center gap-1 mt-1 leading-none min-w-0">
          <span className="text-xs sm:text-sm font-black text-slate-900 tracking-tight font-display truncate">
            Daruttauhid Al-'Alawiyyah
          </span>
          <span className="hidden min-[390px]:inline-block text-[9.5px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300/60 shrink-0">
            Jepara
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col text-left">
      <div className="flex items-center gap-1.5 leading-none">
        <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border inline-block w-fit ${
          light 
            ? 'text-emerald-300 bg-emerald-950/80 border-emerald-700/60' 
            : 'text-emerald-800 bg-emerald-50 border-emerald-200/80'
        }`}>
          Manajemen Pondok &amp; Madrasah
        </span>
      </div>
      <div className="flex items-center gap-2 mt-1 leading-none">
        <h1 className={`text-sm sm:text-base font-extrabold tracking-tight font-display ${light ? 'text-white' : 'text-gray-900'}`}>
          Daruttauhid Al-'Alawiyyah
        </h1>
        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
          light
            ? 'text-amber-300 bg-amber-400/20 border-amber-400/30'
            : 'text-amber-800 bg-amber-100/90 border-amber-300/60'
        }`}>
          Jepara
        </span>
      </div>
    </div>
  );
}

// ==========================================
// KOMPONEN: Form Pendaftaran Pengguna Baru
// ==========================================
function FormPendaftaranAkun({ user, onRegistered }: { user: any, onRegistered: () => void }) {
  const [nama, setNama] = useState(user.user_metadata?.full_name || '');
  const [usulanRole, setUsulanRole] = useState('');
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [roleLoadError, setRoleLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    supabase.from('master_role').select('nama_role').neq('nama_role', 'Super Admin')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setRoleLoadError('Gagal memuat daftar role. Muat ulang halaman.');
        } else {
          setRoles(data || []);
        }
      });
    return () => { active = false; };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from('pengguna').upsert([{
      id: user.id, 
      email: user.email, 
      nama_lengkap: nama.trim(), 
      usulan_role: usulanRole,
      status_akun: 'Menunggu'
    }]);
    setLoading(false);
    
    if (error) alert(formatFriendlyError(error, 'Gagal mengirim pengajuan akun. Silakan coba lagi.'));
    else onRegistered();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas p-4 font-sans">
      <div className="bg-surface max-w-md w-full p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop border border-slate-200/80 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex flex-col items-center gap-2.5 mb-5 text-center">
          <PondokLogoEmblem size="lg" />
          <InstitutionTextHeader />
        </div>
        
        <div className="text-center mb-5">
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-2 border border-amber-200">
            <UserPlus className="w-6 h-6" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-emerald-950">Lengkapi Profil Pengguna</h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Akun Google Anda belum terdaftar di sistem Manajemen Pondok dan Madrasah Daruttauhid Al-'Alawiyyah Jepara. Silakan isi form pengajuan hak akses berikut.
          </p>
        </div>
        
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {roleLoadError && (
            <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">{roleLoadError}</p>
          )}
          <div>
            <label htmlFor="reg-email" className="ui-label">Email Google</label>
            <input id="reg-email" type="text" disabled value={user.email} className="ui-input" />
          </div>
          <div>
            <label htmlFor="reg-nama" className="ui-label">Nama Lengkap Anda</label>
            <input id="reg-nama" required type="text" value={nama} onChange={e => setNama(e.target.value)} className="ui-input" />
          </div>
          <div>
            <label htmlFor="reg-role" className="ui-label">Posisi / Role yang Diajukan</label>
            <select id="reg-role" required value={usulanRole} onChange={e => setUsulanRole(e.target.value)} className="ui-input cursor-pointer">
              <option value="" disabled>-- Pilih Posisi Anda --</option>
              {roles.map(r => <option key={r.nama_role} value={r.nama_role}>{r.nama_role}</option>)}
            </select>
          </div>
          <div className="flex flex-col items-center gap-1.5 pt-2">
            <IconButton 
              disabled={loading} 
              type="submit" 
              icon={loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              label={loading ? 'Mengirim...' : 'Kirim Pengajuan Akses'}
              variant="emerald"
              size="lg"
            />
            <span className="text-xs font-bold text-slate-600">
              {loading ? 'Mengirim pengajuan…' : 'Kirim Pengajuan Akses'}
            </span>
          </div>
        </form>
        <div className="flex flex-col items-center gap-1 mt-4 pt-3 border-t border-slate-100">
          <IconButton 
            onClick={() => supabase.auth.signOut()} 
            icon={<LogOut className="w-4 h-4" />}
            label="Batalkan & Keluar"
            variant="rose"
          />
          <span className="text-[11px] font-semibold text-slate-500">Batalkan &amp; Keluar</span>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// KOMPONEN: Layar Menunggu Verifikasi
// ==========================================
function MenungguVerifikasi() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-center p-4 sm:p-6 font-sans">
      <div className="bg-surface max-w-lg w-full p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop border border-slate-200/80 flex flex-col items-center animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex flex-col items-center gap-2 mb-5">
          <PondokLogoEmblem size="lg" />
          <InstitutionTextHeader />
        </div>
        <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mb-4 border-2 border-amber-200 shadow-inner">
          <Clock className="w-8 h-8 text-amber-500 animate-pulse" />
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-emerald-950">Pengajuan Sedang Diverifikasi</h2>
        <p className="text-slate-600 mt-2.5 text-xs sm:text-sm leading-relaxed max-w-sm">
          Pendaftaran akun Anda telah kami terima di sistem Manajemen Pondok dan Madrasah Daruttauhid Al-'Alawiyyah Jepara dan saat ini sedang menunggu persetujuan dari Super Admin.
        </p>
        <div className="mt-6 flex flex-col items-center gap-1.5">
          <IconButton 
            onClick={() => supabase.auth.signOut()} 
            icon={<LogOut className="w-4 h-4"/>}
            label="Keluar Akun"
            variant="rose"
            size="lg"
          />
          <span className="text-[11px] font-semibold text-slate-500">Keluar Akun</span>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// KOMPONEN: Layar Akun Ditolak
// ==========================================
function AkunDitolak() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas text-center p-4 sm:p-6 font-sans">
      <div className="bg-surface max-w-lg w-full p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop border border-rose-200/80 flex flex-col items-center animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex flex-col items-center gap-2 mb-5">
          <PondokLogoEmblem size="lg" />
          <InstitutionTextHeader />
        </div>
        <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mb-4 border-2 border-rose-200">
          <XCircle className="w-8 h-8 text-rose-500" />
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-rose-950">Akses Ditolak</h2>
        <p className="text-slate-600 mt-2.5 text-xs sm:text-sm leading-relaxed max-w-sm">
          Mohon maaf, pengajuan akses Anda ke sistem Manajemen Pondok dan Madrasah Daruttauhid Al-'Alawiyyah Jepara telah ditolak oleh Admin. Hubungi pihak pengurus pondok jika ini merupakan kekeliruan.
        </p>
        <div className="mt-6 flex flex-col items-center gap-1.5">
          <IconButton 
            onClick={() => supabase.auth.signOut()} 
            icon={<LogOut className="w-4 h-4"/>}
            label="Keluar Akun"
            variant="rose"
            size="lg"
          />
          <span className="text-[11px] font-semibold text-slate-500">Keluar Akun</span>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// KOMPONEN: Layout Admin Modern & Lapang (Icon-first Collapsible Sidebar)
// ==========================================
function AdminLayout({
  children,
  userProfile,
  realUserProfile,
  isRealSuperAdmin,
  simulatedUser,
  onOpenSimulationModal,
  onStopSimulation,
  onOpenProfileModal
}: {
  children: React.ReactNode;
  userProfile: any;
  realUserProfile: any;
  isRealSuperAdmin: boolean;
  simulatedUser: any | null;
  onOpenSimulationModal: () => void;
  onStopSimulation: () => void;
  onOpenProfileModal: () => void;
}) {
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [hoveredMenu, setHoveredMenu] = useState<{ label: string; badge?: number; top: number; active?: boolean } | null>(null);
  const { dialogProps: mobileDrawerDialogProps } = useModalA11y(isMobileMenuOpen, () => setIsMobileMenuOpen(false));

  // State sidebar collapsed: default TRUE agar layar terasa lapang & tidak sempit
  const [isCollapsed, setIsCollapsed] = useState(() => {
    const saved = localStorage.getItem('sidebar_collapsed_pref');
    return saved !== null ? saved === 'true' : true;
  });

  const toggleSidebar = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('sidebar_collapsed_pref', String(next));
      return next;
    });
  };

  const hasPerm = useCallback(
    (perm: string) => userProfile?.master_role?.permissions?.includes(perm) || false,
    [userProfile]
  );
  const isActiveSuperAdmin = Boolean(
    (!simulatedUser && isRealSuperAdmin) ||
    hasAnyRole(userProfile, ['Super Admin', 'Admin'])
  );
  const canAccessWaliKelas = Boolean(
    isActiveSuperAdmin ||
    hasPerm('akses_induk') ||
    hasPerm('akses_kbm') ||
    hasPerm('akses_jadwal') ||
    hasPerm('akses_raport') ||
    hasAnyRole(userProfile, ['Wali Kelas', 'Guru', 'Guru BK'])
  );

  useEffect(() => {
    if (hasPerm('validasi_pengajuan')) {
      supabase.from('pengajuan_santri')
        .select('id', { count: 'exact', head: true })
        .eq('status_pengajuan', 'Menunggu')
        .then(({ count }) => setPendingReviewCount(count || 0));
    }
  }, [hasPerm, location.pathname]);

  const menuItems = [
    { 
      path: '/', 
      label: 'Dashboard Utama', 
      shortLabel: 'Beranda',
      group: 'Utama',
      icon: <LayoutDashboard className="w-5 h-5 shrink-0" />, 
      show: true 
    },
    { 
      path: '/santri', 
      label: 'Buku Induk Santri', 
      shortLabel: 'Santri',
      group: 'Kesantrian',
      icon: <Users className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_induk') 
    },
    { 
      path: '/pembayaran', 
      label: 'Pembayaran & Keuangan', 
      shortLabel: 'Keuangan',
      group: 'Kesantrian',
      icon: <Banknote className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_keuangan') 
    },
    { 
      path: '/perizinan', 
      label: 'Perizinan Pulang', 
      shortLabel: 'Perizinan',
      group: 'Kesantrian',
      icon: <LogOut className="w-5 h-5 shrink-0 rotate-180" />, 
      show: hasPerm('akses_induk') || hasPerm('akses_takziran') 
    },
    { 
      path: '/takziran', 
      label: 'Absensi & Takziran', 
      shortLabel: 'Takziran',
      group: 'Kesantrian',
      icon: <ClipboardList className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_takziran') 
    },
    { 
      path: '/absensi', 
      label: 'Absensi KBM Kelas', 
      shortLabel: 'KBM',
      group: 'Akademik',
      icon: <GraduationCap className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal') || hasAnyRole(userProfile, ['Guru', 'Guru Mapel', 'Waka BK', 'Guru BK', 'BK', 'Wali Kelas'])
    },
    { 
      path: '/jadwal', 
      label: 'Jadwal Pelajaran & KBM', 
      shortLabel: 'Jadwal',
      group: 'Akademik',
      icon: <Calendar className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal')
    },
    { 
      path: '/presensi-guru', 
      label: 'Presensi Mengajar Guru', 
      shortLabel: 'Presensi Guru',
      group: 'Akademik',
      icon: <UserCheck className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal')
    },
    { 
      path: '/guru-mapel', 
      label: 'Guru Mapel', 
      shortLabel: 'Guru Mapel',
      group: 'Akademik',
      icon: <BookOpen className="w-5 h-5 shrink-0" />, 
      show: hasPerm('akses_induk') || hasPerm('akses_kbm') || hasPerm('akses_jadwal') || hasAnyRole(userProfile, ['Guru', 'Guru Mapel', 'Wali Kelas'])
    },
    { 
      path: '/wali-kelas', 
      label: 'Wali Kelas & Raport', 
      shortLabel: 'Wali Kelas',
      group: 'Akademik',
      icon: <Award className="w-5 h-5 shrink-0" />, 
      show: canAccessWaliKelas
    },
    { 
      path: '/review', 
      label: 'Review Pengajuan', 
      shortLabel: 'Review',
      group: 'Administrasi',
      icon: <CheckSquare className="w-5 h-5 shrink-0" />, 
      badge: pendingReviewCount,
      show: hasPerm('validasi_pengajuan') 
    },
    { 
      path: '/tagging-massal', 
      label: 'Tagging Massal Santri', 
      shortLabel: 'Tag Massal',
      group: 'Administrasi',
      icon: <Tags className="w-5 h-5 shrink-0" />, 
      show: isActiveSuperAdmin 
    },
    { 
      path: '/pengaturan', 
      label: 'Pengaturan Sistem', 
      shortLabel: 'Pengaturan',
      group: 'Administrasi',
      icon: <ShieldAlert className="w-5 h-5 shrink-0" />, 
      show: hasPerm('kelola_pengguna') 
    },
  ].filter(item => item.show);

  const mobilePrimaryItems = menuItems.length > 5 ? menuItems.slice(0, 4) : menuItems;
  const hiddenMobileBadge = menuItems
    .slice(4)
    .reduce((sum, item) => sum + (item.badge || 0), 0);

  const activeMenuItem = menuItems.find(item => item.path === location.pathname) || menuItems[0];

  const currentDateDisplay = formatDateLongID(new Date(), { withWeekday: true });

  return (
    <div className="flex h-screen max-h-screen bg-canvas overflow-hidden font-sans print:block print:h-auto print:max-h-none print:overflow-visible print:bg-white">
      
      {/* ========================================== */}
      {/* SIDEBAR DESKTOP: ICON-FIRST DENGAN SCROLL VERTICAL SEMPURNA */}
      {/* ========================================== */}
      <aside 
        className={`hidden md:flex print:hidden flex-col h-screen max-h-screen bg-gradient-to-b from-[#032219] via-[#043325] to-[#021812] text-white shadow-2xl z-30 transition-all duration-300 ease-in-out border-r border-emerald-900/60 relative select-none ${
          isCollapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {/* Header Sidebar: Logo Pondok sejajar dengan Topbar h-14 */}
        <div className={`h-14 flex items-center border-b border-emerald-800/40 shrink-0 ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}>
          <button 
            type="button"
            onClick={toggleSidebar}
            title={isCollapsed ? 'Klik untuk memperluas menu' : 'Klik untuk menciutkan menu'}
            aria-label={isCollapsed ? 'Perluas menu sidebar' : 'Ciutkan menu sidebar'}
            className="group relative flex items-center gap-2.5 transition-transform hover:scale-[1.02] active:scale-95 min-w-0"
          >
            <PondokLogoEmblem size="sm" />
            {!isCollapsed && (
              <div className="text-left min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 leading-none">Santriva</p>
                <p className="text-xs font-black text-white truncate mt-0.5 leading-tight">Daruttauhid</p>
              </div>
            )}

            {/* Tooltip pada logo saat icon mode */}
            {isCollapsed && (
              <div className="absolute left-[calc(100%+14px)] top-1/2 -translate-y-1/2 px-3 py-2 bg-emerald-950/95 backdrop-blur-md text-white text-xs font-bold rounded-xl shadow-2xl border border-emerald-700/60 whitespace-nowrap opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-all duration-200 z-50">
                <span>Pondok &amp; Madrasah Daruttauhid</span>
                <p className="text-[10px] text-amber-300 font-normal">Klik untuk perluas sidebar</p>
                <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-emerald-950 border-l border-b border-emerald-700/60 rotate-45" />
              </div>
            )}
          </button>

          {/* Tombol ciutkan ketika expanded */}
          {!isCollapsed && (
            <button 
              type="button"
              onClick={toggleSidebar}
              title="Ciutkan Menu ke Mode Icon"
              aria-label="Ciutkan Menu ke Mode Icon"
              className="inline-flex items-center justify-center p-2 text-emerald-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>
        
        {/* Navigasi Menu Icon (Scrollable secara Vertikal, Dikelompokkan Rapi) */}
        <nav className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden py-3 px-2 sm:px-3 space-y-1 scrollbar-thin" aria-label="Menu Navigasi Utama">
          {menuItems.map((item, idx) => {
            const isActive = location.pathname === item.path;
            const hasBadge = (item.badge || 0) > 0;
            const prevGroup = idx > 0 ? menuItems[idx - 1].group : null;
            const showGroupHeader = item.group !== prevGroup;

            return (
              <React.Fragment key={item.path}>
                {showGroupHeader && (
                  isCollapsed ? (
                    idx > 0 && <div className="my-2 mx-3 h-px bg-emerald-800/50" />
                  ) : (
                    <p className={`px-3 text-[10px] font-extrabold text-emerald-400/75 uppercase tracking-widest ${idx > 0 ? 'pt-3.5 pb-1' : 'pb-1'}`}>
                      {item.group}
                    </p>
                  )
                )}
                <div 
                  className="relative"
                  onMouseEnter={(e) => {
                    if (isCollapsed) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setHoveredMenu({
                        label: item.label,
                        badge: item.badge,
                        active: isActive,
                        top: rect.top + rect.height / 2
                      });
                    }
                  }}
                  onMouseLeave={() => setHoveredMenu(null)}
                >
                  <Link 
                    to={item.path} 
                    title={item.label}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center rounded-xl transition-all duration-200 font-bold ${
                      isCollapsed 
                        ? 'w-11 h-11 mx-auto justify-center' 
                        : 'px-3.5 py-2.5 gap-3 w-full'
                    } ${
                      isActive 
                        ? 'bg-amber-400 text-emerald-950 shadow-lg shadow-amber-400/25 font-black' 
                        : 'text-emerald-100/80 hover:bg-emerald-800/60 hover:text-white hover:translate-x-0.5'
                    }`}
                  >
                    <div className="relative shrink-0 flex items-center justify-center">
                      {item.icon}
                      {hasBadge && isCollapsed ? (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-emerald-950 animate-pulse" />
                      ) : null}
                    </div>

                    {!isCollapsed && (
                      <div className="flex-1 flex items-center justify-between min-w-0">
                        <span className="text-xs sm:text-sm font-semibold truncate tracking-tight">{item.label}</span>
                        {hasBadge ? (
                          <span className="bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                            {item.badge}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </Link>
                </div>
              </React.Fragment>
            );
          })}
        </nav>

        {/* FLOATING HOVER TOOLTIP KETERANGAN MENU (Di luar nav scroll container agar bebas dari clipping) */}
        {isCollapsed && hoveredMenu && (
          <div 
            style={{ top: `${hoveredMenu.top}px` }}
            className="fixed left-[76px] -translate-y-1/2 px-3 py-2 bg-emerald-950/95 backdrop-blur-md text-white text-xs font-semibold rounded-xl shadow-2xl border border-emerald-600/50 whitespace-nowrap pointer-events-none z-50 flex items-center gap-2 animate-in fade-in duration-150"
          >
            <span className="font-bold">{hoveredMenu.label}</span>
            {hoveredMenu.badge ? (
              <span className="bg-rose-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                {hoveredMenu.badge}
              </span>
            ) : null}
            {hoveredMenu.active && (
              <span className="text-[10px] text-amber-300 font-bold bg-amber-400/20 px-1.5 py-0.5 rounded">
                Aktif
              </span>
            )}
            <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-2 h-2 bg-emerald-950 border-l border-b border-emerald-600/50 rotate-45" />
          </div>
        )}

        {/* Footer Sidebar: User Profile & Tombol Keluar Sejajar (Icon-Only & Rapi) */}
        <div className="p-2.5 border-t border-emerald-800/40 bg-black/25 shrink-0 relative z-40">
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              {/* Avatar Profil (klik untuk buka pengaturan profil) */}
              <button
                type="button"
                onClick={onOpenProfileModal}
                className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-amber-600 flex items-center justify-center text-white font-bold text-sm shadow-md cursor-pointer border border-emerald-600/50 hover:scale-105 transition-transform"
                title={`Edit Profil: ${userProfile?.nama_lengkap || 'Profil'} (${userProfile?.master_role?.nama_role || 'Staff'})`}
                aria-label="Edit Profil Pengguna"
              >
                {userProfile?.nama_lengkap ? userProfile.nama_lengkap.charAt(0).toUpperCase() : 'U'}
              </button>

              {/* Tombol Keluar (Icon-Only) */}
              <IconButton 
                onClick={() => supabase.auth.signOut()} 
                icon={<LogOut className="w-4 h-4" />}
                label="Keluar Akun"
                variant="rose"
                size="sm"
              />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 p-2 bg-emerald-950/70 rounded-2xl border border-emerald-800/80">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-700 to-amber-600 flex items-center justify-center text-white font-bold text-sm shadow-md shrink-0 border border-emerald-600/50">
                  {userProfile?.nama_lengkap ? userProfile.nama_lengkap.charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-white font-bold truncate leading-tight" title={userProfile?.nama_lengkap}>
                    {userProfile?.nama_lengkap || 'Pengguna'}
                  </p>
                  <span className="text-[10px] font-black text-amber-300 uppercase bg-amber-400/20 px-1.5 py-0.5 rounded inline-block mt-0.5 truncate max-w-full">
                    {userProfile?.master_role?.nama_role || 'Staff'}
                  </span>
                </div>
              </div>

              {/* Tombol Keluar Sejajar dengan Nama Anggota */}
              <IconButton 
                onClick={() => supabase.auth.signOut()} 
                icon={<LogOut className="w-4 h-4" />}
                label="Keluar Akun"
                variant="rose"
                size="sm"
              />
            </div>
          )}
        </div>
      </aside>

      {/* ========================================== */}
      {/* AREA UTAMA, TOPBAR & RESPONSIVE MOBILE */}
      {/* ========================================== */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden min-w-0 print:block print:h-auto print:overflow-visible">

        {/* BANNER MODE SIMULASI PENGGUNA (KHUSUS SUPER ADMIN - TASK 21) */}
        {isRealSuperAdmin && simulatedUser && (
          <div className="print:hidden mt-14 md:mt-0 bg-gradient-to-r from-indigo-900 via-purple-800 to-amber-600 text-white px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 sm:gap-3 z-30 shrink-0 shadow-md">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <Eye className="w-4 h-4 text-amber-300 shrink-0 animate-pulse" />
              <div className="truncate">
                <span className="font-black uppercase tracking-wider text-amber-200 mr-1.5">Mode Simulasi:</span>
                <span>Melihat sebagai </span>
                <strong className="underline">{simulatedUser.nama_lengkap}</strong>
                <span className="text-purple-200 ml-1">({simulatedUser.master_role?.nama_role || 'Staff'})</span>
                <span className="hidden lg:inline text-white/75 ml-2">• Akun asli: {realUserProfile?.nama_lengkap}</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <IconButton
                onClick={onOpenSimulationModal}
                icon={<Users className="w-3.5 h-3.5" />}
                label="Ganti Pengguna Simulasi"
                variant="amber"
                size="sm"
              />
              <IconButton
                onClick={onStopSimulation}
                icon={<X className="w-3.5 h-3.5" />}
                label="Keluar Mode Simulasi & Kembali ke Super Admin"
                variant="rose"
                size="sm"
              />
            </div>
          </div>
        )}
        
        {/* DESKTOP TOPBAR KOMPAK & ELEGAN */}
        <header className="hidden md:flex print:hidden h-14 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs items-center justify-between px-4 lg:px-5 z-20 shrink-0">
          {/* Sisi Kiri Topbar */}
          <div className="flex items-center gap-3 min-w-0">
            <IconButton 
              onClick={toggleSidebar} 
              icon={isCollapsed ? <PanelLeft className="w-4 h-4 text-emerald-800" /> : <PanelLeftClose className="w-4 h-4 text-slate-600" />}
              label={isCollapsed ? 'Perluas Menu' : 'Ciutkan Menu'}
              iconOnly={true}
              variant="ghost"
              size="sm"
            />

            {/* Judul halaman aktif + nama lembaga ringkas */}
            <div className="border-l border-slate-200 pl-3 flex items-center gap-2.5 min-w-0">
              {activeMenuItem && (
                <span className="hidden sm:flex w-8 h-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-100 shrink-0">
                  {activeMenuItem.icon}
                </span>
              )}
              <div className="min-w-0 leading-tight">
                <h1 className="text-sm font-extrabold text-slate-900 truncate">{activeMenuItem?.label || 'Santriva'}</h1>
                <p className="text-[10.5px] font-semibold text-slate-500 truncate">Daruttauhid Al-'Alawiyyah · Jepara</p>
              </div>
            </div>
          </div>

          {/* Sisi Kanan Topbar */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Tanggal Hari Ini */}
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 bg-slate-50 rounded-full border border-slate-200/80 text-xs font-semibold text-slate-600">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>{currentDateDisplay}</span>
            </div>

            {/* Quick Link Review Pengajuan jika ada yang menunggu */}
            {(pendingReviewCount > 0 && hasPerm('validasi_pengajuan')) ? (
              <Link 
                to="/review" 
                className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-full text-xs font-bold transition-all shadow-xs"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600" />
                </span>
                <Bell className="w-3.5 h-3.5 text-amber-700" />
                <span>{pendingReviewCount} Pengajuan Baru</span>
              </Link>
            ) : null}

            {/* User Capsule + Edit Profil */}
            <div className="flex items-center gap-2 pl-2.5 border-l border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-800 to-amber-600 flex items-center justify-center text-white font-black text-xs shadow-xs shrink-0">
                {userProfile?.nama_lengkap ? userProfile.nama_lengkap.charAt(0).toUpperCase() : 'U'}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold text-slate-900 leading-tight truncate max-w-[140px]">
                  {userProfile?.nama_lengkap}
                </p>
                <p className="text-[10px] font-bold text-emerald-700 uppercase leading-none mt-0.5 truncate max-w-[140px]">
                  {userProfile?.master_role?.nama_role || 'Staff'}
                </p>
              </div>
              <IconButton
                onClick={onOpenProfileModal}
                icon={<UserCog className="w-4 h-4" />}
                label="Edit Profil & Tautan Akun (Google / No. HP / Password)"
                variant="gray"
                size="sm"
              />
            </div>

            {/* Tombol Simulasi Pengguna (Khusus Super Admin - Task 21) */}
            {isRealSuperAdmin && (
              <IconButton
                onClick={onOpenSimulationModal}
                icon={<Eye className="w-4 h-4" />}
                label={simulatedUser ? `Simulasi Aktif: ${simulatedUser.nama_lengkap} (Klik untuk ganti)` : 'Simulasi Pengguna (Lihat sebagai User Lain)'}
                variant={simulatedUser ? 'amber' : 'dark'}
                size="sm"
              />
            )}

            {/* Quick Sign Out */}
            <IconButton 
              onClick={() => supabase.auth.signOut()} 
              icon={<LogOut className="w-4 h-4" />}
              label="Keluar Akun"
              variant="rose"
              size="sm"
            />
          </div>
        </header>

        {/* ========================================== */}
        {/* TOPBAR MOBILE (Ringkas h-14, Bebas Overflow 360px+) */}
        {/* ========================================== */}
        <div className="md:hidden print:hidden fixed top-0 left-0 right-0 h-14 bg-white/95 backdrop-blur-md text-slate-900 flex items-center justify-between gap-2 px-2.5 sm:px-3.5 z-40 border-b border-slate-200/90 shadow-xs">
          <InstitutionTextHeader mobile />
          
          <div className="flex items-center gap-1.5 shrink-0">
            <IconButton
              onClick={onOpenProfileModal}
              icon={<UserCog className="w-4 h-4" />}
              label="Edit Profil & Tautan Akun"
              variant="gray"
              size="sm"
            />
            {isRealSuperAdmin && (
              <IconButton
                onClick={onOpenSimulationModal}
                icon={<Eye className="w-4 h-4" />}
                label="Simulasi Pengguna (Super Admin)"
                variant={simulatedUser ? 'amber' : 'dark'}
                size="sm"
              />
            )}
            {(pendingReviewCount > 0 && hasPerm('validasi_pengajuan')) ? (
              <IconButtonLink
                to="/review"
                icon={<Bell className="w-4 h-4" />}
                label={`${pendingReviewCount} Pengajuan Menunggu Review`}
                badge={pendingReviewCount}
                badgeColor="bg-rose-600"
                variant="amber"
                size="sm"
              />
            ) : null}

            <IconButton
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              icon={isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              label={isMobileMenuOpen ? 'Tutup Menu Navigasi' : 'Buka Menu Navigasi'}
              variant="gradient-emerald"
              size="sm"
            />
          </div>
        </div>

        {/* ========================================== */}
        {/* MOBILE DRAWER (Menu Geser Samping Lengkap & Scrollable) */}
        {/* ========================================== */}
        {isMobileMenuOpen && (
          <div {...mobileDrawerDialogProps} aria-label="Menu Navigasi Mobile" className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex">
            <div className="w-[84%] max-w-xs bg-gradient-to-b from-[#032219] via-[#043325] to-[#021812] text-white p-4 flex flex-col justify-between shadow-2xl h-full max-h-screen overflow-hidden animate-in slide-in-from-left duration-200">
              {/* Header Drawer Mobile */}
              <div className="flex items-center justify-between pb-4 border-b border-emerald-800/80 shrink-0">
                <div className="flex items-center gap-3">
                  <PondokLogoEmblem size="lg" />
                  <div>
                    <span className="text-[10px] font-bold tracking-widest uppercase text-amber-300">Pondok &amp; Madrasah</span>
                    <p className="text-sm font-black text-white">Daruttauhid</p>
                  </div>
                </div>
                <IconButton
                  onClick={() => setIsMobileMenuOpen(false)}
                  icon={<X className="w-5 h-5" />}
                  label="Tutup Menu"
                  variant="ghost"
                  size="sm"
                  className="text-slate-200 hover:text-white hover:bg-white/15"
                />
              </div>
              
              {/* Navigasi Mobile (Scrollable secara halus, dikelompokkan rapi) */}
              <nav className="flex-1 min-h-0 overflow-y-auto py-3 space-y-1 scrollbar-thin" aria-label="Menu Mobile">
                {menuItems.map((item, idx) => {
                  const isActive = location.pathname === item.path;
                  const hasBadge = (item.badge || 0) > 0;
                  const prevGroup = idx > 0 ? menuItems[idx - 1].group : null;
                  const showGroupHeader = item.group !== prevGroup;
                  return (
                    <React.Fragment key={item.path}>
                      {showGroupHeader && (
                        <p className={`px-3 text-[10px] font-extrabold text-emerald-400/75 uppercase tracking-widest ${idx > 0 ? 'pt-3 pb-1' : 'pb-1'}`}>
                          {item.group}
                        </p>
                      )}
                      <Link 
                        to={item.path} 
                        onClick={() => setIsMobileMenuOpen(false)} 
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold transition-all ${
                          isActive 
                            ? 'bg-amber-400 text-emerald-950 shadow-md font-black' 
                            : 'text-emerald-100 hover:bg-emerald-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {item.icon}
                          <span className="text-xs sm:text-sm">{item.label}</span>
                        </div>
                        {hasBadge ? (
                          <span className="bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    </React.Fragment>
                  );
                })}
              </nav>

              {/* Footer Mobile (Selalu Tampak) */}
              <div className="pt-3 border-t border-emerald-800/60 space-y-2 shrink-0">
                <div className="p-2.5 bg-emerald-950/80 rounded-xl border border-emerald-800">
                  <p className="text-xs font-bold text-white truncate">{userProfile?.nama_lengkap}</p>
                  <p className="text-[10px] text-amber-300 font-bold uppercase mt-0.5">{userProfile?.master_role?.nama_role || 'Staff'}</p>
                </div>
                <div className="flex justify-center">
                  <IconButton 
                    onClick={() => supabase.auth.signOut()} 
                    icon={<LogOut className="w-4 h-4"/>}
                    label="Keluar Akun"
                    variant="rose"
                  />
                </div>
              </div>
            </div>
            <div className="flex-1" onClick={() => setIsMobileMenuOpen(false)} />
          </div>
        )}

        {/* ========================================== */}
        {/* AREA KONTEN UTAMA (Padat, Lega & Bebas Overflow) */}
        {/* ========================================== */}
        <main className={`flex-1 overflow-y-auto overflow-x-hidden px-2.5 sm:px-4 lg:px-5 ${isRealSuperAdmin && simulatedUser ? 'pt-3 md:pt-4' : 'pt-[66px] md:pt-4'} pb-20 md:pb-5 bg-canvas print:p-0 print:pt-0 print:pb-0 print:overflow-visible print:bg-white`}>
          <div key={location.pathname} className="w-full max-w-full mx-auto page-enter">
            {children}
          </div>
        </main>

        {/* ========================================== */}
        {/* BOTTOM NAVIGATION BAR MOBILE (Maks 4 Utama + Menu Lengkap) */}
        {/* ========================================== */}
        <nav aria-label="Navigasi Cepat Mobile" className="md:hidden print:hidden fixed bottom-0 left-0 right-0 min-h-[60px] pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-lg border-t border-slate-200/90 shadow-[0_-4px_25px_rgba(0,0,0,0.06)] z-40 flex items-center justify-around px-1">
          {mobilePrimaryItems.map(item => {
            const isActive = location.pathname === item.path;
            const hasBadge = (item.badge || 0) > 0;
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all relative min-w-0 ${
                  isActive 
                    ? 'text-emerald-950 font-black' 
                    : 'text-slate-500 hover:text-slate-800 font-semibold'
                }`}
              >
                <div className="relative">
                  <div className={`p-1.5 rounded-xl transition-all ${
                    isActive 
                      ? 'bg-amber-400 text-emerald-950 shadow-md shadow-amber-400/30 -translate-y-0.5' 
                      : 'text-slate-500'
                  }`}>
                    {item.icon}
                  </div>
                  {hasBadge ? (
                    <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full ring-2 ring-white">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className={`text-[10px] tracking-tight mt-0.5 truncate max-w-[68px] ${
                  isActive ? 'font-bold text-emerald-950' : 'font-medium'
                }`}>
                  {item.shortLabel || item.label}
                </span>
              </Link>
            );
          })}
          {menuItems.length > 5 && (
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              title="Buka semua menu lainnya"
              aria-label="Buka semua menu lainnya"
              className="flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all relative text-slate-500 hover:text-emerald-900"
            >
              <div className="relative">
                <div className={`p-1.5 rounded-xl transition-all ${
                  isMobileMenuOpen ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-600'
                }`}>
                  <Menu className="w-5 h-5 shrink-0" />
                </div>
                {hiddenMobileBadge > 0 && (
                  <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full ring-2 ring-white">
                    {hiddenMobileBadge}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium tracking-tight mt-0.5">Lainnya</span>
            </button>
          )}
        </nav>

      </div>
    </div>
  );
}


function TagihanRedirect() {
  const { kode_unik } = useParams<{ kode_unik: string }>();
  return <Navigate to={`/s/${kode_unik || ''}?tab=keuangan`} replace />;
}

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const lastFetchedUidRef = useRef<string | null>(null);
  const [simulatedUser, setSimulatedUser] = useState<any | null>(() => {
    try {
      const raw = sessionStorage.getItem('santriva_simulated_user_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [isSimulationModalOpen, setIsSimulationModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const handleStartSimulation = (targetProfile: any) => {
    setSimulatedUser(targetProfile);
    try {
      sessionStorage.setItem('santriva_simulated_user_v1', JSON.stringify(targetProfile));
    } catch {
      // ignore
    }
  };

  const handleStopSimulation = () => {
    setSimulatedUser(null);
    try {
      sessionStorage.removeItem('santriva_simulated_user_v1');
    } catch {
      // ignore
    }
  };

  const fetchUserProfile = useCallback(async (user: any, force = false) => {
    if (!user?.id) {
      setLoadingAuth(false);
      return;
    }
    if (!force && lastFetchedUidRef.current === user.id) {
      return;
    }
    lastFetchedUidRef.current = user.id;
    setAuthError(null);

    try {
      // 1. Cek berdasarkan UUID user
      const { data: initialData, error: fetchErr } = await supabase
        .from('pengguna')
        .select('*, master_role(nama_role, permissions)')
        .eq('id', user.id)
        .maybeSingle();
      let data = initialData;

      if (fetchErr) throw fetchErr;

      // 2. Jika belum ditemukan berdasarkan ID, cari berdasarkan Email (migrasi dari santri-app)
      if (!data && user.email) {
        const { data: byEmail, error: byEmailErr } = await supabase
          .from('pengguna')
          .select('*, master_role(nama_role, permissions)')
          .ilike('email', user.email)
          .maybeSingle();

        if (byEmailErr) throw byEmailErr;

        if (byEmail) {
          // Pertahankan status_akun asli (jangan pernah auto-aktifkan akun Menunggu/Ditolak!)
          if (byEmail.id !== user.id) {
            const { error: linkErr } = await supabase
              .from('pengguna')
              .update({ id: user.id })
              .eq('id', byEmail.id);
            if (!linkErr) {
              await supabase.from('manage_users').update({ id: user.id }).ilike('email', user.email);
            }
          }
          data = { ...byEmail, id: user.id };
        } else {
          // 3. Jika belum ada di pengguna lokal, periksa manage_users di santri-app (srcSupabase) atau lokal
          let mu: any = null;
          try {
            const { data: srcMu } = await srcSupabase
              .from('manage_users')
              .select('*')
              .ilike('email', user.email)
              .maybeSingle();
            if (srcMu) {
              mu = srcMu;
            }
          } catch (e) {
            console.warn('Gagal cek manage_users santri-app:', e);
          }

          if (!mu) {
            const { data: localMu } = await supabase
              .from('manage_users')
              .select('*')
              .ilike('email', user.email)
              .maybeSingle();
            mu = localMu;
          }

          // Cek juga dari user_roles santri-bayar (hanya yang sudah disetujui / approved!)
          if (!mu) {
            try {
              const { data: bayarUser } = await bayarSupabase
                .from('user_roles')
                .select('*')
                .ilike('email', user.email)
                .maybeSingle();
              if (bayarUser && (!bayarUser.status || bayarUser.status === 'approved')) {
                mu = {
                  email: bayarUser.email,
                  nickname: bayarUser.name || bayarUser.email?.split('@')[0],
                  role: bayarUser.role || 'bendahara'
                };
              }
            } catch (e) {
              console.warn('Gagal cek user_roles santri-bayar:', e);
            }
          }

          // Fallback untuk email super admin utama pondok
          if (!mu && (user.email === 'daruttauhidpotroyudan@gmail.com' || user.email === 'ma2n13@gmail.com')) {
            mu = {
              email: user.email,
              nickname: 'Admin',
              role: 'admin'
            };
          }

          if (mu) {
            // Pastikan seluruh role legacy & bendahara tersedia di master_role target
            const roleNameToId = await ensureLegacyRolesExist(supabase);

            const roleKey = String(mu.role || '').toLowerCase().trim();
            const roleName = ROLE_DEFINITIONS[roleKey]?.roleName
              || (roleKey === 'admin' ? 'Super Admin'
              : roleKey === 'bendahara' ? 'Bendahara'
              : roleKey === 'pentakzir' ? 'Pentakzir'
              : roleKey === 'wali_kelas' ? 'Wali Kelas'
              : roleKey === 'guru_bk' || roleKey === 'bk' ? 'Guru BK'
              : roleKey === 'petugas_absen' ? 'Petugas Absen'
              : 'Guru');

            const roleId = roleNameToId.get(roleName) || null;

            const { data: roleRow } = await supabase
              .from('master_role')
              .select('*')
              .eq('nama_role', roleName)
              .maybeSingle();

            const newPayload = {
              id: user.id,
              email: user.email,
              nama_lengkap: mu.nickname || user.user_metadata?.full_name || user.email,
              role_id: roleId,
              status_akun: 'Aktif',
              usulan_role: roleName
            };

            const { error: upsertErr } = await supabase.from('pengguna').upsert([newPayload]);
            if (upsertErr) {
              // Jika RLS ketat menolak self-activate, baca ulang atau biarkan mendaftar secara resmi
              console.warn('Upsert migrasi pengguna ditolak:', upsertErr.message);
            } else {
              data = { ...newPayload, master_role: roleRow };
            }

            // Jika user adalah Super Admin, otomatis sinkronkan seluruh pengguna di background
            if (!upsertErr && roleKey === 'admin') {
              syncUsersFromLegacy(undefined, supabase).catch(console.error);
              syncUsersFromSantriBayar(undefined, supabase).catch(console.error);
            }
          }
        }
      }

      if (data) {
        try {
          const { data: allMasterRoles } = await supabase.from('master_role').select('*');
          const userRoles = parseUserRoles(data, allMasterRoles || []);
          const combinedPerms = getCombinedPermissions(userRoles, allMasterRoles || []);
          data.roles = userRoles;
          data.master_role = {
            id: data.role_id || (allMasterRoles?.[0]?.id || ''),
            nama_role: userRoles.join(' • '),
            permissions: combinedPerms
          };
        } catch (permErr) {
          console.warn('Gagal memproses gabungan permissions multi-role:', permErr);
        }
      }

      if (data && user.email) {
        supabase.from('manage_users').update({
          last_seen: new Date().toISOString(),
          last_action: 'Aktif di Sesi Santriva'
        }).ilike('email', user.email).then(() => {}, () => {});
      }

      setUserProfile(data);
    } catch (e) {
      console.error('Error fetching user profile:', e);
      lastFetchedUidRef.current = null;
      setAuthError(formatFriendlyError(e, 'Gagal memuat profil pengguna dari server.'));
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let initialResolved = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      initialResolved = true;
      setSession(nextSession);
      if (nextSession) {
        fetchUserProfile(nextSession.user, event === 'SIGNED_IN');
      } else {
        lastFetchedUidRef.current = null;
        setUserProfile(null);
        setAuthError(null);
        handleStopSimulation();
        setLoadingAuth(false);
      }
    });

    supabase.auth.getSession()
      .then(({ data: { session: currentSession } }) => {
        if (!active || initialResolved) return;
        setSession(currentSession);
        if (currentSession) fetchUserProfile(currentSession.user);
        else setLoadingAuth(false);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Auth init error:', err);
        setAuthError(formatFriendlyError(err, 'Gagal menghubungkan layanan autentikasi.'));
        setLoadingAuth(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  const renderProtectedRoutes = () => {
    if (loadingAuth) {
      return (
        <div className="h-screen flex flex-col items-center justify-center gap-5 bg-canvas" role="status" aria-live="polite">
          <PondokLogoEmblem size="xl" className="animate-pulse" />
          <div className="flex flex-col items-center gap-2">
            <div className="w-40 h-1.5 rounded-full bg-emerald-100 overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-emerald-600 to-amber-400 animate-[pulse_1.2s_ease-in-out_infinite]" />
            </div>
            <span className="text-sm font-semibold text-emerald-900/80">Menghubungkan ke server…</span>
          </div>
        </div>
      );
    }

    if (authError && session) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-canvas p-4 sm:p-6 text-center font-sans">
          <div className="bg-surface max-w-md w-full p-6 sm:p-8 rounded-2xl sm:rounded-3xl shadow-pop border border-rose-200 space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-black text-slate-900">Koneksi Server Terganggu</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{authError}</p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <IconButton
                onClick={() => { setLoadingAuth(true); fetchUserProfile(session.user, true); }}
                icon={<RefreshCw className="w-4 h-4" />}
                label="Coba Muat Ulang Profil"
                variant="emerald"
                size="lg"
              />
              <IconButton
                onClick={() => supabase.auth.signOut()}
                icon={<LogOut className="w-4 h-4" />}
                label="Keluar Akun"
                variant="rose"
                size="lg"
              />
            </div>
            <p className="text-xs text-slate-500">Tekan tombol hijau untuk mencoba lagi atau tombol merah untuk keluar.</p>
          </div>
        </div>
      );
    }

    if (!session) return <LoginPage />;
    
    // Tampilkan Form Jika data belum ada, ATAU data lama tapi belum punya usulan_role & belum disetujui
    if (!userProfile || (!userProfile.usulan_role && !userProfile.role_id)) {
      return <FormPendaftaranAkun user={session.user} onRegistered={() => fetchUserProfile(session.user, true)} />;
    }

    // Blokir jika ditolak
    if (userProfile.status_akun === 'Ditolak') return <AkunDitolak />;

    // Jika status BUKAN 'Aktif' atau TIDAK PUNYA Role, larang masuk!
    if (userProfile.status_akun !== 'Aktif' || !userProfile.role_id) {
      return <MenungguVerifikasi />;
    }

    // Jika lolos semua pengecekan, berarti status == 'Aktif' DAN punya role_id
    const isRealSuperAdmin = Boolean(
      (userProfile?.roles || []).some((r: string) => r.toLowerCase().includes('super admin')) ||
      String(userProfile?.master_role?.nama_role || '').toLowerCase().includes('super admin') ||
      userProfile?.email === 'daruttauhidpotroyudan@gmail.com' ||
      userProfile?.email === 'ma2n13@gmail.com'
    );

    const activeProfile = isRealSuperAdmin && simulatedUser ? simulatedUser : userProfile;
    const hasPerm = (perm: string) => activeProfile?.master_role?.permissions?.includes(perm) || false;
    const isActiveSuperAdmin = Boolean(
      (!simulatedUser && isRealSuperAdmin) ||
      (activeProfile?.roles || []).some((r: string) => r.toLowerCase().includes('super admin')) ||
      String(activeProfile?.master_role?.nama_role || '').toLowerCase().includes('super admin')
    );

    return (
      <>
        <AdminLayout
          userProfile={activeProfile}
          realUserProfile={userProfile}
          isRealSuperAdmin={isRealSuperAdmin}
          simulatedUser={isRealSuperAdmin ? simulatedUser : null}
          onOpenSimulationModal={() => setIsSimulationModalOpen(true)}
          onStopSimulation={handleStopSimulation}
          onOpenProfileModal={() => setIsProfileModalOpen(true)}
        >
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              <Route path="/" element={<DashboardSantriva userProfile={activeProfile} />} />
              {hasPerm('akses_induk') && (
                <>
                  <Route path="/santri" element={<SantriPage canEdit={hasPerm('edit_induk')} />} />
                  <Route path="/buku-induk" element={<Navigate to="/santri" replace />} />
                </>
              )}
              {hasPerm('akses_keuangan') && <Route path="/pembayaran" element={<PembayaranDashboard userProfile={activeProfile} />} />}
              {(hasPerm('akses_induk') || hasPerm('akses_takziran')) && <Route path="/perizinan" element={<PerizinanDashboard userProfile={activeProfile} />} />}
              {hasPerm('akses_takziran') && <Route path="/takziran" element={<TakziranDashboard canInput={hasPerm('input_takziran')} currentUser={activeProfile} />} />}
              {(hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal') || hasAnyRole(activeProfile, ['Guru', 'Guru Mapel', 'Waka BK', 'Guru BK', 'BK', 'Wali Kelas'])) && (
                <Route path="/absensi" element={<KbmAbsensiDashboard currentUser={activeProfile} />} />
              )}
              {(hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal')) && (
                <Route path="/jadwal" element={<JadwalDashboard currentUser={activeProfile} />} />
              )}
              {(hasPerm('akses_induk') || hasPerm('akses_takziran') || hasPerm('akses_kbm') || hasPerm('akses_jadwal')) && (
                <Route path="/presensi-guru" element={<PresensiGuruDashboard currentUser={activeProfile} />} />
              )}
              {(hasPerm('akses_induk') || hasPerm('akses_kbm') || hasPerm('akses_jadwal') || hasAnyRole(activeProfile, ['Guru', 'Guru Mapel', 'Wali Kelas'])) && (
                <>
                  <Route path="/guru-mapel" element={<GuruMapelDashboard userProfile={activeProfile} />} />
                  <Route path="/nilai" element={<Navigate to="/guru-mapel?tab=nilai" replace />} />
                </>
              )}
              {(isActiveSuperAdmin || hasPerm('akses_induk') || hasPerm('akses_kbm') || hasPerm('akses_jadwal') || hasPerm('akses_raport') || hasAnyRole(activeProfile, ['Wali Kelas', 'Guru', 'Guru BK'])) && (
                <>
                  <Route path="/wali-kelas" element={<WaliKelasDashboard userProfile={activeProfile} />} />
                  <Route path="/raport" element={<Navigate to="/wali-kelas" replace />} />
                </>
              )}
              {hasPerm('validasi_pengajuan') && <Route path="/review" element={<AdminReview currentUser={activeProfile} />} />}
              {isActiveSuperAdmin && (
                <Route path="/tagging-massal" element={<BulkTaggingPage isSuperAdmin={isActiveSuperAdmin} />} />
              )}
              {hasPerm('kelola_pengguna') && (
                <Route
                  path="/pengaturan"
                  element={
                    <PengaturanSistem
                      isRealSuperAdmin={isRealSuperAdmin}
                      onSimulateUser={handleStartSimulation}
                    />
                  }
                />
              )}
              <Route path="*" element={
                <div className="ui-empty max-w-md mx-auto mt-16 ui-card">
                  <span className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center"><ShieldAlert className="w-7 h-7" /></span>
                  <h2 className="text-lg font-extrabold text-slate-900">Halaman tidak dapat diakses</h2>
                  <p className="text-sm">Anda tidak memiliki hak akses ke halaman ini, atau halaman tidak ditemukan. Gunakan menu di samping untuk kembali.</p>
                </div>
              } />
            </Routes>
          </Suspense>
        </AdminLayout>

        {isRealSuperAdmin && isSimulationModalOpen && (
          <Suspense fallback={null}>
            <UserSimulationModal
              isOpen={isSimulationModalOpen}
              onClose={() => setIsSimulationModalOpen(false)}
              realUserProfile={userProfile}
              currentSimulatedUser={simulatedUser}
              onSelectSimulateUser={handleStartSimulation}
              onStopSimulation={handleStopSimulation}
            />
          </Suspense>
        )}

        {isProfileModalOpen && (
          <Suspense fallback={null}>
            <UserProfileModal
              isOpen={isProfileModalOpen}
              onClose={() => setIsProfileModalOpen(false)}
              userProfile={userProfile}
              onProfileUpdated={(updated) => setUserProfile(updated)}
            />
          </Suspense>
        )}
      </>
    );
  };

  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoadingFallback />}>
        <Routes>
          <Route path="/pendaftaran" element={<PublicPendaftaran />} />
          <Route path="/s/:kode" element={<PortalSantri />} />
          <Route path="/tagihan/:kode_unik" element={<TagihanRedirect />} />
          <Route path="/raport/pdf/:raportId" element={<PublicRaportPdfPage />} />
          <Route path="/*" element={renderProtectedRoutes()} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}