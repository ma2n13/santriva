import { useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from 'react';
import { supabase } from '../lib/supabase';
import { 
  ShieldAlert, Users, Edit3, Trash2, Save, X,
  XCircle, RefreshCw, Loader2, ShieldCheck, Database, History,
  Phone, Copy, Check, AlertTriangle, UserPlus, Clock, Search,
  Tags, ArrowUp, ArrowDown, ArrowUpDown, GraduationCap, Calendar, Eye, KeyRound, Link2
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { WhatsAppIcon } from './common/WhatsAppIcon';
const LabelManagementModal = lazy(() => import('./common/LabelManagementModal'));
const PresetCredentialsModal = lazy(() => import('./common/PresetCredentialsModal'));
const TeacherUserSyncModal = lazy(() => import('./jadwal/TeacherUserSyncModal'));
const AcademicSettingsPanel = lazy(() =>
  import('./raport/AcademicSettingsPanel').then(m => ({ default: m.AcademicSettingsPanel }))
);
const GeminiKeysManager = lazy(() => import('./common/GeminiKeysManager'));
const MegaBackupManager = lazy(() => import('./common/MegaBackupManager'));
import { getLocalMasterGuru, fetchMasterGuru } from '../services/jadwalPelajaranService';
import { 
  KNOWN_TEACHER_PHONES,
  getLocalTeacherUserLinks,
  syncTeacherUserLinksFromSupabase,
  saveTeacherUserLink,
  removeTeacherUserLinkByEmail,
  getTeacherLinkForUser,
  type TeacherUserLink
} from '../services/teacherAccountSyncService';
import { srcSupabase } from '../services/legacySyncService';
import { bayarSupabase } from '../lib/bayarSupabase';
import { 
  syncUsersFromLegacy, 
  syncUsersFromSantriBayar,
  syncAllSystemUsers,
  ensureLegacyRolesExist, 
  ROLE_DEFINITIONS 
} from '../services/userSyncService';
import { quotePostgrestValue } from '../utils/security';
import { syncSantriCentral } from '../services/santriSyncService';
import { clearWaliKelasResolverCache } from '../services/waliKelasResolver';
const UserActivityModal = lazy(() =>
  import('./UserActivityModal').then(m => ({ default: m.UserActivityModal }))
);
const UserWhatsAppModal = lazy(() => import('./UserWhatsAppModal'));
import { formatPhoneNumber } from '../utils/phoneFormat';
import { 
  parseUserRoles, 
  parseUserRoleLabels,
  getCombinedPermissions,
  setStoredRoleLabels,
  getRoleBadgeStyle, 
  getPrimaryRoleKey 
} from '../utils/roleUtils';
import {
  customOrder,
  generateSafeUserId,
  parseLabels,
  getStoredPhoneMap,
  setStoredPhone,
  markUserDeleted,
  isUserDeleted,
  normalizeGuruName,
  withTimeout,
  deduplicateAndMergeUsers,
  getActivityStatus,
  type EditUserFormState
} from '../utils/pengaturanUsersHelpers';

const PengaturanRoleTab = lazy(() =>
  import('./pengaturan/PengaturanRoleTab').then(m => ({ default: m.PengaturanRoleTab }))
);
const PengaturanEditUserModal = lazy(() =>
  import('./pengaturan/PengaturanEditUserModal').then(m => ({ default: m.PengaturanEditUserModal }))
);

interface PengaturanSistemProps {
  isRealSuperAdmin?: boolean;
  onSimulateUser?: (resolvedUserProfile: any) => void;
}

export default function PengaturanSistem({ isRealSuperAdmin = false, onSimulateUser }: PengaturanSistemProps) {
  const [activeTab, setActiveTab] = useState<'role' | 'pengguna' | 'akademik' | 'ai_backup'>('pengguna');
  const [isPresetCredsModalOpen, setIsPresetCredsModalOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [roles, setRoles] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [allLabels, setAllLabels] = useState<string[]>([]);
  const [labelSearch, setLabelSearch] = useState('');
  
  const filteredModalLabels = useMemo(() => {
    if (!labelSearch.trim()) return allLabels;
    const q = labelSearch.toLowerCase().trim();
    return allLabels.filter(l => l.toLowerCase().includes(q));
  }, [allLabels, labelSearch]);
  
  const [isSyncingUsers, setIsSyncingUsers] = useState(false);
  const [isSyncingBayar, setIsSyncingBayar] = useState(false);
  const [isSyncingAllUsers, setIsSyncingAllUsers] = useState(false);
  const [isSyncingSantri, setIsSyncingSantri] = useState(false);
  const [hasFkeyConstraint, setHasFkeyConstraint] = useState<boolean>(() => {
    return localStorage.getItem('has_pengguna_fkey_constraint') === 'true';
  });
  const [sqlCopied, setSqlCopied] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);
  const [legacySourceCount, setLegacySourceCount] = useState<number>(0);
  const [bayarSourceCount, setBayarSourceCount] = useState<number>(0);
  
  // Banner visibility
  const [showSyncBanner, setShowSyncBanner] = useState<boolean>(() => {
    return localStorage.getItem('hide_legacy_user_sync_banner') !== 'true';
  });

  // Filter & Search Pengguna
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const deferredUserSearchQuery = useDeferredValue(userSearchQuery);
  const [userSortOption, setUserSortOption] = useState<
    'name-asc' | 'name-desc' | 'role-asc' | 'role-desc' | 'activity-recent' | 'activity-oldest'
  >('name-asc');

  // Modal 40 Aktivitas Pengguna
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [selectedUserForActivity, setSelectedUserForActivity] = useState<any | null>(null);

  // Modal WhatsApp Pengguna
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [selectedUserForWa, setSelectedUserForWa] = useState<any | null>(null);

  // Modal Sinkronisasi Dewan Guru ke User
  const [isTeacherSyncModalOpen, setIsTeacherSyncModalOpen] = useState(false);
  const [teachersList, setTeachersList] = useState<any[]>(() => getLocalMasterGuru());
  const [teacherUserLinks, setTeacherUserLinks] = useState<Record<string, TeacherUserLink>>(() => getLocalTeacherUserLinks());

  // Modal Manajemen Label & Kelas
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);

  // Modal Edit / Tambah Seluruh Data Pengguna
  const [isEditUserModalOpen, setIsEditUserModalOpen] = useState(false);
  const [isAddMode, setIsAddMode] = useState(false);
  const [editUserForm, setEditUserForm] = useState<EditUserFormState>({
    id: '',
    originalEmail: '',
    email: '',
    nama_lengkap: '',
    phone: '',
    role_id: '',
    roles: ['Guru'],
    role_labels: { 'Guru': [] },
    status_akun: 'Aktif',
    labels: [],
    linked_teacher_kode: ''
  });
  const [activeRoleForLabels, setActiveRoleForLabels] = useState<string>('Guru');
  const [isSavingUser, setIsSavingUser] = useState(false);
  
  // State Form Role
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editId, setEditId] = useState('');
  const [namaRole, setNamaRole] = useState('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const fetchRoles = async () => {
    try {
      const { data } = await supabase.from('master_role').select('*').order('nama_role');
      const existing = data || [];
      const roleNames = new Set(existing.map(r => r.nama_role));
      const missingRoles: any[] = [];

      Object.values(ROLE_DEFINITIONS).forEach((def, idx) => {
        if (!roleNames.has(def.roleName)) {
          missingRoles.push({
            id: `legacy-${idx}`,
            nama_role: def.roleName,
            permissions: def.permissions,
            isVirtual: true
          });
        }
      });

      if (missingRoles.length > 0) {
        ensureLegacyRolesExist(supabase).then(() => {
          supabase.from('master_role').select('*').order('nama_role').then(({ data: updated }) => {
            if (updated && updated.length >= 6) setRoles(updated);
          });
        }).catch(() => {});
      }

      setRoles([...existing, ...missingRoles]);
    } catch (e) {
      console.warn('Gagal fetchRoles:', e);
    }
  };

  const fetchLabels = async () => {
    try {
      // Ambil dari cache jika ada
      const cached = sessionStorage.getItem('santriva_cached_labels');
      if (cached) {
        try { setAllLabels(JSON.parse(cached)); } catch { /* ignore */ }
      }

      // Ambil kelas lokal santriva dengan cepat
      const { data: localSantri } = await supabase.from('santri').select('kelas').limit(300);
      const localKelas = (localSantri || []).map((s: any) => s.kelas).filter(Boolean);

      // Ambil tag bayarSupabase dengan timeout 2000ms agar tidak menggantung
      const { data: sData } = await withTimeout<any>(
        bayarSupabase.from('santri').select('tag').limit(200),
        2000,
        { data: null }
      );
      const rawTags = (sData || []).flatMap((s: any) => (s.tag || '').split(',').map((t: string) => t.trim()).filter(Boolean));

      const combined = [...customOrder, ...rawTags, ...localKelas];
      const unique = [...new Set(combined)].sort((a, b) => {
        const indexA = customOrder.indexOf(a);
        const indexB = customOrder.indexOf(b);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return a.localeCompare(b);
      });
      setAllLabels(unique);
      sessionStorage.setItem('santriva_cached_labels', JSON.stringify(unique));
    } catch (e) {
      console.warn('Gagal fetchLabels:', e);
    }
  };

  const fetchUsers = async () => {
    try {
      const phoneMap = getStoredPhoneMap();

      // Render instan dari cache jika ada (0ms loading!)
      try {
        const cached = sessionStorage.getItem('santriva_cached_users');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setUsers(parsed);
          }
        }
      } catch { /* ignore */ }

      // Query database lokal dan remote secara paralel dengan batas waktu timeout
      const [
        localDataRes, 
        localMuDataRes, 
        srcDataRes, 
        bayarDataRes, 
        bendaharaDataRes
      ] = await Promise.all([
        supabase.from('pengguna').select('*, master_role(nama_role)').order('created_at', { ascending: false }),
        supabase.from('manage_users').select('*'),
        withTimeout<any>(srcSupabase.from('manage_users').select('*'), 2500, { data: null }),
        withTimeout<any>(bayarSupabase.from('user_roles').select('*'), 2500, { data: null }),
        withTimeout<any>(bayarSupabase.from('bendahara').select('*'), 2500, { data: null })
      ]);

      // 1. Data lokal pengguna
      let localUsers: any[] = [];
      if (localDataRes.data) {
        localUsers = localDataRes.data.map(u => {
          const normEmail = (u.email || '').toLowerCase();
          const pVal = u.phone || u.no_hp || phoneMap[normEmail] || '';
          if (pVal) setStoredPhone(normEmail, pVal);
          return {
            ...u,
            phone: pVal,
            labels: parseLabels(u.labels || u.assigned_tags)
          };
        });
      }

      // 1b. Data lokal manage_users
      const localMuList = localMuDataRes.data || [];
      if (localMuList.length > 0) {
        const localEmails = new Set(localUsers.map(u => (u.email || '').toLowerCase()));
        localMuList.forEach(mu => {
          const emailNorm = (mu.email || '').toLowerCase();
          if (!localEmails.has(emailNorm)) {
            const roleConfig = ROLE_DEFINITIONS[mu.role] || { roleName: 'Guru', permissions: [] };
            const matchedRole = roles.find(r => r.nama_role === roleConfig.roleName);
            const phoneVal = mu.phone || mu.no_hp || phoneMap[emailNorm] || '';
            if (phoneVal) setStoredPhone(emailNorm, phoneVal);
            localUsers.push({
              id: mu.id,
              email: mu.email,
              nama_lengkap: mu.nickname || mu.email,
              phone: phoneVal,
              usulan_role: roleConfig.roleName,
              status_akun: 'Aktif',
              role_id: matchedRole?.id || null,
              last_seen: mu.last_seen || null,
              last_action: mu.last_action || null,
              labels: parseLabels(mu.assigned_tags),
              isFromManageUsers: true,
              master_role: { nama_role: roleConfig.roleName }
            });
            localEmails.add(emailNorm);
          }
        });

        // Hubungkan metadata last_seen, assigned_tags, dan phone
        const muMap = new Map<string, any>();
        localMuList.forEach(mu => {
          if (mu.email) muMap.set(mu.email.toLowerCase(), mu);
        });
        localUsers.forEach(u => {
          if (u.email) {
            const normEmail = u.email.toLowerCase();
            const mu = muMap.get(normEmail);
            if (mu) {
              if (!u.last_seen && mu.last_seen) u.last_seen = mu.last_seen;
              if (!u.last_action && mu.last_action) u.last_action = mu.last_action;
              if (!u.phone && (mu.phone || mu.no_hp)) {
                u.phone = mu.phone || mu.no_hp;
                setStoredPhone(normEmail, u.phone);
              }
              if (mu.assigned_tags) {
                u.assigned_tags = mu.assigned_tags;
              }
              if (Array.isArray(mu.assigned_types) && mu.assigned_types.length > 0) {
                u.assigned_types = mu.assigned_types;
              }
              const parsedMuTags = parseLabels(mu.assigned_tags);
              if (parsedMuTags.length > 0) {
                u.labels = parsedMuTags;
              }
            }
          }
        });
      }

      // 2. Data pengguna legacy & santri-bayar
      const srcUsers: any[] = (srcDataRes as any)?.data || [];
      if (srcUsers.length > 0) setLegacySourceCount(srcUsers.length);

      const bayarUsers: any[] = (bayarDataRes as any)?.data || [];
      if (bayarUsers.length > 0) setBayarSourceCount(bayarUsers.length);

      const bendaharaTable: any[] = (bendaharaDataRes as any)?.data || [];

      // Map pencarian cepat
      const localByEmail = new Map<string, any>();
      localUsers.forEach(u => {
        if (u.email) localByEmail.set(u.email.toLowerCase(), u);
      });

      // Hubungkan bendahara bayarUsers ke localUsers
      bayarUsers.forEach(bu => {
        if (bu.email) {
          const norm = bu.email.toLowerCase();
          const localMatch = localByEmail.get(norm);
          if (localMatch) {
            const buPhone = bu.phone || '';
            if (buPhone) {
              localMatch.phone = buPhone;
              setStoredPhone(norm, buPhone);
            }
            const parsedBuLabels = parseLabels(bu.labels);
            if (parsedBuLabels.length > 0) {
              if (!localMatch.labels || localMatch.labels.length === 0) {
                localMatch.labels = parsedBuLabels;
              } else {
                localMatch.labels = Array.from(new Set([...localMatch.labels, ...parsedBuLabels]));
              }
            }
            localMatch.isBayarUser = true;
          }
        }
      });

      const mergedUsers = [...localUsers];

      // Tambahkan pengguna santri-app yang belum tersinkron
      srcUsers.forEach(su => {
        const emailNorm = (su.email || '').toLowerCase();
        const existing = localByEmail.get(emailNorm);
        if (existing) {
          if (!existing.last_seen && su.last_seen) existing.last_seen = su.last_seen;
          if (!existing.last_action && su.last_action) existing.last_action = su.last_action;
          if (!existing.phone && (su.phone || su.no_hp)) {
            existing.phone = su.phone || su.no_hp;
            setStoredPhone(emailNorm, existing.phone);
          }
        } else {
          const roleConfig = ROLE_DEFINITIONS[su.role] || { roleName: 'Guru', permissions: [] };
          const pVal = su.phone || su.no_hp || phoneMap[emailNorm] || '';
          if (pVal) setStoredPhone(emailNorm, pVal);
          mergedUsers.push({
            id: su.id,
            email: su.email,
            nama_lengkap: su.nickname || su.email,
            phone: pVal,
            usulan_role: roleConfig.roleName,
            status_akun: 'Aktif',
            role_id: null,
            last_seen: su.last_seen || null,
            last_action: su.last_action || null,
            labels: parseLabels(su.assigned_tags),
            isLegacyUnsynced: true,
            master_role: { nama_role: roleConfig.roleName }
          });
        }
      });

      // Tambahkan pengguna santri-bayar yang belum tersinkron
      bayarUsers.forEach(bu => {
        const emailNorm = (bu.email || '').toLowerCase();
        if (!localByEmail.has(emailNorm)) {
          const roleName = bu.role === 'admin' ? 'Super Admin' : 'Bendahara';
          const pVal = bu.phone || phoneMap[emailNorm] || '';
          if (pVal) setStoredPhone(emailNorm, pVal);
          mergedUsers.push({
            id: bu.email,
            email: bu.email,
            nama_lengkap: bu.name || bu.email,
            usulan_role: roleName,
            status_akun: bu.status === 'approved' ? 'Aktif' : 'Menunggu',
            role_id: null,
            isBayarUnsynced: true,
            isBayarUser: true,
            phone: pVal,
            labels: parseLabels(bu.labels),
            master_role: { nama_role: roleName }
          });
        }
      });

      // Sinkronkan seluruh data dari tabel bendahara santri-bayar ke daftar pengguna
      bendaharaTable.forEach(b => {
        const bName = (b.name || '').toLowerCase().trim();
        const matched = mergedUsers.find(u => 
          (u.nama_lengkap || '').toLowerCase().trim() === bName ||
          (b.phone && u.phone && u.phone.replace(/\D/g, '') === b.phone.replace(/\D/g, ''))
        );
        const parsedBTableLabels = parseLabels(b.labels);
        if (matched) {
          if (b.phone) {
            matched.phone = b.phone;
            if (matched.email) setStoredPhone(matched.email, b.phone);
          }
          if (parsedBTableLabels.length > 0) {
            if (!matched.labels || matched.labels.length === 0) {
              matched.labels = parsedBTableLabels;
            } else {
              matched.labels = Array.from(new Set([...matched.labels, ...parsedBTableLabels]));
            }
          }
          matched.isBendaharaUser = true;
        } else if (b.name) {
          const fallbackEmail = `${bName.replace(/[^a-z0-9]/g, '.')}@pondok.id`;
          if (b.phone) setStoredPhone(fallbackEmail, b.phone);
          mergedUsers.push({
            id: `bendahara-${b.id || Date.now()}`,
            email: fallbackEmail,
            nama_lengkap: b.name,
            phone: b.phone || '',
            labels: parsedBTableLabels,
            usulan_role: 'Bendahara',
            status_akun: 'Aktif',
            role_id: roles.find(r => r.nama_role === 'Bendahara')?.id || null,
            isBendaharaUser: true,
            master_role: { nama_role: 'Bendahara' }
          });
        }
      });

      // 5. Integrasi & Sinkronisasi Seluruh Dewan Guru (Master Guru KBM)
      try {
        const teachers = getLocalMasterGuru();
        setTeachersList(teachers);
        teachers.forEach(t => {
          const expectedEmail = `guru.${t.kode.toLowerCase()}@daruttauhid.sch.id`;
          const phone = KNOWN_TEACHER_PHONES[t.kode] || t.kontak_wa || '';
          const normTName = normalizeGuruName(t.nama_guru);
          const wordsT = normTName.split(' ').filter(w => w.length >= 3 && w !== 'muhammad' && w !== 'ahmad');

          // Cari apakah sudah ada di mergedUsers
          const matched = mergedUsers.find(u => {
            const uEmail = (u.email || '').toLowerCase();
            if (uEmail === expectedEmail.toLowerCase()) return true;
            const uName = normalizeGuruName(u.nama_lengkap || u.nickname || '');
            if (uName && normTName && (uName.includes(normTName) || normTName.includes(uName))) return true;
            const matchWords = wordsT.filter(w => uName.includes(w));
            return matchWords.length >= 2 || (wordsT.length === 1 && matchWords.length === 1 && uName.length < 15);
          });

          if (matched) {
            // Gabungkan role Guru Mapel
            const existingRoles = Array.isArray(matched.roles) ? matched.roles : [matched.master_role?.nama_role || matched.usulan_role || 'Staff'];
            if (!existingRoles.some((r: string) => r.toLowerCase().includes('guru mapel'))) {
              matched.roles = [...existingRoles, 'Guru Mapel'];
              matched.usulan_role = matched.usulan_role ? `${matched.usulan_role} • Guru Mapel` : 'Guru Mapel';
            }
            if (!matched.phone && phone) {
              matched.phone = phone;
              if (matched.email) setStoredPhone(matched.email, phone);
            }
            matched.kode_guru = t.kode;
            matched.isGuruMapel = true;
          } else if (!isUserDeleted(expectedEmail) && !isUserDeleted(`guru-${t.kode.toLowerCase()}`)) {
            // Otomatis daftarkan guru ke sistem
            if (phone) setStoredPhone(expectedEmail, phone);
            mergedUsers.push({
              id: `guru-${t.kode.toLowerCase()}`,
              email: expectedEmail,
              nama_lengkap: t.nama_guru,
              phone: phone,
              usulan_role: 'Guru Mapel',
              roles: ['Guru Mapel'],
              status_akun: 'Aktif',
              kode_guru: t.kode,
              isGuruMapel: true,
              isGuruMapelAuto: true,
              labels: [`Guru ${t.kode}`, 'KBM Daruttauhid'],
              master_role: { nama_role: 'Guru Mapel' }
            });
          }
        });
      } catch (gErr) {
        console.warn('Gagal sinkron guru kbm:', gErr);
      }

      // Pastikan semua user memiliki nomor hp dari cache lokal jika belum terisi dari database
      const latestPhoneMap = getStoredPhoneMap();
      mergedUsers.forEach(u => {
        if (u.email) {
          const norm = u.email.toLowerCase();
          if (u.phone) {
            setStoredPhone(norm, u.phone);
          } else if (latestPhoneMap[norm]) {
            u.phone = latestPhoneMap[norm];
          }
        }
      });

      // Filter proteksi pengguna yang sudah dihapus permanen oleh admin
      const filteredByDeleted = mergedUsers.filter(u => {
        if (isUserDeleted(u.email) || isUserDeleted(u.id)) return false;
        return true;
      });

      // Gabungkan akun dan hapus duplikasi role (Poin 2)
      const finalActiveUsers = deduplicateAndMergeUsers(filteredByDeleted);

      // Simpan ke cache sesi agar load berikutnya instan
      try {
        sessionStorage.setItem('santriva_cached_users', JSON.stringify(finalActiveUsers));
      } catch { /* ignore */ }

      setUsers(finalActiveUsers);
    } catch (e) {
      console.warn('Gagal fetchUsers:', e);
    }
  };

  useEffect(() => {
    fetchRoles();
    fetchUsers();
    fetchLabels();
    fetchMasterGuru().then(list => { if (list.length > 0) setTeachersList(list); }).catch(() => {});
    syncTeacherUserLinksFromSupabase().then(setTeacherUserLinks).catch(() => {});
    setCurrentTime(Date.now());
  }, []);

  const inactiveUsersCount = useMemo(() => {
    return users.filter(u => getActivityStatus(u, currentTime).isInactive24h).length;
  }, [users, currentTime]);

  const filteredUsers = useMemo(() => {
    // 1. Filter Pencarian Lengkap: nama, email, nomor whatsapp, role, atau kelas
    let result = users.filter(u => {
      if (deferredUserSearchQuery.trim()) {
        const q = deferredUserSearchQuery.toLowerCase().trim();
        const qDigits = q.replace(/\D/g, '');
        const nameMatch = (u.nama_lengkap || '').toLowerCase().includes(q);
        const emailMatch = (u.email || '').toLowerCase().includes(q);
        const phoneMatch = (u.phone || '').toLowerCase().includes(q) || 
          (qDigits.length > 2 && (u.phone || '').replace(/\D/g, '').includes(qDigits));

        const uRoles = parseUserRoles(u, roles);
        const roleMatch = uRoles.some(r => r.toLowerCase().includes(q));

        // Pencarian kelas / label binaan di seluruh role pengguna
        const roleLabelsMap = parseUserRoleLabels(u, uRoles);
        const allAssignedLabels: string[] = [
          ...(Array.isArray(u.labels) ? u.labels : []),
          ...(Array.isArray(u.kelas_binaan) ? u.kelas_binaan : []),
          ...Object.values(roleLabelsMap).flat()
        ];
        const classMatch = allAssignedLabels.some(l => typeof l === 'string' && l.toLowerCase().includes(q));

        if (!nameMatch && !emailMatch && !phoneMatch && !roleMatch && !classMatch) {
          return false;
        }
      }
      return true;
    });

    // 2. Pengurutan (Sorting): Pengguna & Kontak, Posisi / Role & Binaan, Status & Keaktifan
    result = [...result].sort((a, b) => {
      if (userSortOption === 'name-asc' || userSortOption === 'name-desc') {
        const nameA = (a.nama_lengkap || a.email || '').toLowerCase();
        const nameB = (b.nama_lengkap || b.email || '').toLowerCase();
        const cmp = nameA.localeCompare(nameB, 'id');
        return userSortOption === 'name-asc' ? cmp : -cmp;
      }

      if (userSortOption === 'role-asc' || userSortOption === 'role-desc') {
        const rolesA = parseUserRoles(a, roles).join(', ').toLowerCase();
        const rolesB = parseUserRoles(b, roles).join(', ').toLowerCase();
        if (rolesA !== rolesB) {
          const cmp = rolesA.localeCompare(rolesB, 'id');
          return userSortOption === 'role-asc' ? cmp : -cmp;
        }
        const nameA = (a.nama_lengkap || a.email || '').toLowerCase();
        const nameB = (b.nama_lengkap || b.email || '').toLowerCase();
        return nameA.localeCompare(nameB, 'id');
      }

      if (userSortOption === 'activity-recent' || userSortOption === 'activity-oldest') {
        const timeA = (a.last_seen || a.created_at) ? new Date(a.last_seen || a.created_at).getTime() : 0;
        const timeB = (b.last_seen || b.created_at) ? new Date(b.last_seen || b.created_at).getTime() : 0;
        const validA = !isNaN(timeA) ? timeA : 0;
        const validB = !isNaN(timeB) ? timeB : 0;
        if (userSortOption === 'activity-recent') {
          // Paling dekat aktifnya (paling baru timestampnya) di urutan teratas
          return validB - validA;
        } else {
          // Paling lama tidak aktif (belum pernah login / terlama tidak aktif) di urutan teratas
          return validA - validB;
        }
      }

      return 0;
    });

    return result;
  }, [users, deferredUserSearchQuery, userSortOption, roles]);

  const handleToggleSort = (field: 'name' | 'role' | 'activity') => {
    if (field === 'name') {
      setUserSortOption(prev => prev === 'name-asc' ? 'name-desc' : 'name-asc');
    } else if (field === 'role') {
      setUserSortOption(prev => prev === 'role-asc' ? 'role-desc' : 'role-asc');
    } else if (field === 'activity') {
      setUserSortOption(prev => prev === 'activity-recent' ? 'activity-oldest' : 'activity-recent');
    }
  };

  // =================== EDIT LENGKAP SEMUA INFORMASI PENGGUNA ===================
  const openEditUserModal = (u: any) => {
    setIsAddMode(false);
    const phoneMap = getStoredPhoneMap();
    const userPhone = u.phone || phoneMap[(u.email || '').toLowerCase()] || '';
    const userRoles = parseUserRoles(u, roles);
    const userRoleLabels = parseUserRoleLabels(u, userRoles);
    const roleId = u.role_id || roles.find(r => r.nama_role === userRoles[0])?.id || '';
    const combinedFlatLabels = Array.from(new Set(Object.values(userRoleLabels).flat()));
    const existingTeacherLink = getTeacherLinkForUser(u, teacherUserLinks);

    setEditUserForm({
      id: u.id || '',
      originalEmail: u.email || '',
      email: u.email || '',
      nama_lengkap: u.nama_lengkap || '',
      phone: userPhone,
      role_id: roleId,
      roles: userRoles,
      role_labels: userRoleLabels,
      status_akun: u.status_akun || 'Aktif',
      labels: combinedFlatLabels,
      linked_teacher_kode: existingTeacherLink?.kode_guru || ''
    });
    setActiveRoleForLabels(userRoles[0] || 'Guru');
    setLabelSearch('');
    setIsEditUserModalOpen(true);
  };

  const openAddUserModal = () => {
    setIsAddMode(true);
    setEditUserForm({
      id: '',
      originalEmail: '',
      email: '',
      nama_lengkap: '',
      phone: '',
      role_id: roles.find(r => r.nama_role === 'Guru')?.id || (roles[0]?.id || ''),
      roles: ['Guru'],
      role_labels: { 'Guru': [] },
      status_akun: 'Aktif',
      labels: [],
      linked_teacher_kode: ''
    });
    setActiveRoleForLabels('Guru');
    setLabelSearch('');
    setIsEditUserModalOpen(true);
  };

  const handlePickContactForEdit = async () => {
    const supported = 'contacts' in navigator && 'ContactsManager' in window;
    if (supported) {
      try {
        const props = ['tel', 'name'];
        const opts = { multiple: false };
        const contacts = await (navigator as any).contacts.select(props, opts);
        if (contacts.length > 0 && contacts[0].tel && contacts[0].tel.length > 0) {
          let number = contacts[0].tel[0].replace(/\D/g, '');
          if (number.startsWith('0')) number = '62' + number.substring(1);
          setEditUserForm(prev => ({
            ...prev,
            phone: number,
            nama_lengkap: prev.nama_lengkap || contacts[0].name?.[0] || prev.nama_lengkap
          }));
        }
      } catch {
        // user cancelled
      }
    } else {
      alert('Fitur akses kontak hanya didukung di browser Chrome Android.');
    }
  };

  const isAllRoleLabelsSelected = useMemo(() => {
    const current = editUserForm.role_labels[activeRoleForLabels] || [];
    const pool = filteredModalLabels.length > 0 ? filteredModalLabels : allLabels;
    if (pool.length === 0) return false;
    return pool.every(l => current.includes(l));
  }, [editUserForm.role_labels, activeRoleForLabels, filteredModalLabels, allLabels]);

  const handleToggleAllLabelsForRole = (roleTarget: string) => {
    const pool = filteredModalLabels.length > 0 ? filteredModalLabels : allLabels;
    setEditUserForm(prev => {
      const current = prev.role_labels[roleTarget] || [];
      const allSelected = pool.length > 0 && pool.every(l => current.includes(l));
      
      let updated: string[];
      if (allSelected) {
        // Kosongkan label yang ada di pool
        const removeSet = new Set(pool);
        updated = current.filter(l => !removeSet.has(l));
      } else {
        // Pilih semua label dari pool
        updated = Array.from(new Set([...current, ...pool]));
      }

      const nextRoleLabels = {
        ...prev.role_labels,
        [roleTarget]: updated
      };
      return {
        ...prev,
        role_labels: nextRoleLabels,
        labels: Array.from(new Set(Object.values(nextRoleLabels).flat()))
      };
    });
  };

  const handleSaveUserFull = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserForm.nama_lengkap.trim() || !editUserForm.email.trim()) {
      alert('Nama lengkap dan alamat email wajib diisi!');
      return;
    }

    setIsSavingUser(true);
    try {
      const selectedUserRoles = editUserForm.roles && editUserForm.roles.length > 0 ? editUserForm.roles : ['Guru'];
      const joinedRoles = selectedUserRoles.join(', ');
      const primaryRoleKey = getPrimaryRoleKey(selectedUserRoles);
      const primaryRoleObj = roles.find(r => r.nama_role.toLowerCase() === selectedUserRoles[0].toLowerCase());
      const primaryRoleId = primaryRoleObj?.id?.startsWith('legacy-') ? null : (primaryRoleObj?.id || null);

      const cleanPhone = editUserForm.phone ? editUserForm.phone.replace(/\D/g, '') : '';
      const formattedPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.substring(1) : cleanPhone;

      // Bersihkan role_labels hanya untuk role yang sedang dipilih
      const cleanedRoleLabels: Record<string, string[]> = {};
      selectedUserRoles.forEach(r => {
        cleanedRoleLabels[r] = parseLabels(editUserForm.role_labels[r] || []);
      });
      const combinedLabels = Array.from(new Set(Object.values(cleanedRoleLabels).flat()));

      // 0. Simpan nomor telepon dan role_labels ke persistent storage map lokal
      setStoredPhone(editUserForm.email, formattedPhone);
      setStoredRoleLabels(editUserForm.email, cleanedRoleLabels);
      if (editUserForm.originalEmail) {
        setStoredPhone(editUserForm.originalEmail, formattedPhone);
        setStoredRoleLabels(editUserForm.originalEmail, cleanedRoleLabels);
      }
      clearWaliKelasResolverCache();

      // 1. Simpan ke manage_users Santriva lokal
      const { data: exMu } = await supabase.from('manage_users').select('id').ilike('email', editUserForm.originalEmail || editUserForm.email).maybeSingle();
      const targetMuId = generateSafeUserId(exMu?.id, editUserForm.id);

      const muPayload: any = {
        id: targetMuId,
        email: editUserForm.email,
        nickname: editUserForm.nama_lengkap,
        role: primaryRoleKey,
        assigned_types: selectedUserRoles,
        assigned_tags: {
          ...cleanedRoleLabels,
          _all: combinedLabels
        }
      };

      const isMissingColumnErr = (err: any, col: string) => {
        const msg = String(err?.message || '').toLowerCase();
        return Boolean(err) && (err?.code === 'PGRST204' || msg.includes(col.toLowerCase()));
      };

      if (exMu?.id) {
        let { error: errMuUp } = await supabase.from('manage_users').update(muPayload).eq('id', exMu.id);
        if (errMuUp && isMissingColumnErr(errMuUp, 'assigned_tags')) {
          muPayload.assigned_tags = combinedLabels;
          const retry = await supabase.from('manage_users').update(muPayload).eq('id', exMu.id);
          errMuUp = retry.error;
        }
        if (errMuUp) {
          console.warn('Update manage_users error, retrying upsert:', errMuUp);
          await supabase.from('manage_users').upsert([muPayload]);
        }
      } else {
        let { error: errMuIn } = await supabase.from('manage_users').insert([muPayload]);
        if (errMuIn && isMissingColumnErr(errMuIn, 'assigned_tags')) {
          muPayload.assigned_tags = combinedLabels;
          const retry = await supabase.from('manage_users').insert([muPayload]);
          errMuIn = retry.error;
        }
        if (errMuIn) {
          console.warn('Insert manage_users error, retrying upsert:', errMuIn);
          await supabase.from('manage_users').upsert([muPayload]);
        }
      }

      // 2. Simpan ke pengguna Santriva
      const { data: exP } = await supabase.from('pengguna').select('id').ilike('email', editUserForm.originalEmail || editUserForm.email).maybeSingle();
      const targetPId = generateSafeUserId(exP?.id, editUserForm.id);

      const penggunaPayload: any = {
        id: targetPId,
        email: editUserForm.email,
        nama_lengkap: editUserForm.nama_lengkap,
        role_id: primaryRoleId,
        status_akun: editUserForm.status_akun,
        usulan_role: joinedRoles,
        phone: formattedPhone
      };

      if (exP?.id) {
        let { error: errPUp } = await supabase.from('pengguna').update(penggunaPayload).eq('id', exP.id);
        if (errPUp && errPUp.message?.includes('column "phone" of relation "pengguna" does not exist')) {
          delete penggunaPayload.phone;
          const retry = await supabase.from('pengguna').update(penggunaPayload).eq('id', exP.id);
          errPUp = retry.error;
        }
        if (errPUp) {
          await supabase.from('pengguna').upsert([penggunaPayload]);
        }
      } else {
        let { error: errPIn } = await supabase.from('pengguna').insert([penggunaPayload]);
        if (errPIn && errPIn.message?.includes('column "phone" of relation "pengguna" does not exist')) {
          delete penggunaPayload.phone;
          const retry = await supabase.from('pengguna').insert([penggunaPayload]);
          errPIn = retry.error;
        }
        if (errPIn) {
          await supabase.from('pengguna').upsert([penggunaPayload]);
        }
      }

      // 3. Sinkronkan ke santri-bayar (user_roles)
      try {
        const bayarRole = selectedUserRoles.some(r => r.toLowerCase() === 'super admin') 
          ? 'admin' 
          : (selectedUserRoles.some(r => r.toLowerCase() === 'bendahara') ? 'bendahara' : 'guru');
        const bendaharaSpecificLabels = cleanedRoleLabels['Bendahara'] || combinedLabels;

        const urPayload = {
          email: editUserForm.email,
          name: editUserForm.nama_lengkap,
          role: bayarRole,
          phone: formattedPhone,
          labels: bendaharaSpecificLabels,
          status: editUserForm.status_akun === 'Aktif' ? 'approved' : 'pending'
        };

        const emailOrParts = [
          `email.ilike.${quotePostgrestValue(editUserForm.email)}`,
          editUserForm.originalEmail && editUserForm.originalEmail !== editUserForm.email
            ? `email.ilike.${quotePostgrestValue(editUserForm.originalEmail)}`
            : ''
        ].filter(Boolean);

        const { data: exUrList } = await bayarSupabase
          .from('user_roles')
          .select('*')
          .or(emailOrParts.join(','))
          .limit(1);

        if (exUrList && exUrList.length > 0) {
          await bayarSupabase
            .from('user_roles')
            .update(urPayload)
            .ilike('email', exUrList[0].email);
        } else {
          await bayarSupabase
            .from('user_roles')
            .insert([urPayload]);
        }
      } catch (errBayar) {
        console.warn('Gagal simpan user_roles santri-bayar:', errBayar);
      }

      // 4. Sinkronkan ke santri-bayar (tabel bendahara) jika ada nomor WA atau bertindak sebagai bendahara
      if (formattedPhone || selectedUserRoles.includes('Bendahara') || combinedLabels.length > 0) {
        const bendaharaSpecificLabels = cleanedRoleLabels['Bendahara'] || combinedLabels;
        try {
          const { data: exB } = await bayarSupabase.from('bendahara').select('*').ilike('name', editUserForm.nama_lengkap).maybeSingle();
          if (exB) {
            await bayarSupabase.from('bendahara').update({
              phone: formattedPhone,
              labels: bendaharaSpecificLabels
            }).ilike('name', editUserForm.nama_lengkap);
          } else if (formattedPhone) {
            await bayarSupabase.from('bendahara').insert([{
              name: editUserForm.nama_lengkap,
              phone: formattedPhone,
              labels: bendaharaSpecificLabels
            }]);
          }
        } catch (errBendahara) {
          console.warn('Gagal update tabel bendahara santri-bayar:', errBendahara);
        }
      }

      // Simpan atau hapus tautan User <-> Nama Guru di Jadwal
      try {
        if (editUserForm.linked_teacher_kode.trim()) {
          const chosenTeacher = teachersList.find(
            (t: any) => String(t.kode || '').toUpperCase() === editUserForm.linked_teacher_kode.trim().toUpperCase()
          );
          const nextLinks = await saveTeacherUserLink({
            kode_guru: editUserForm.linked_teacher_kode.trim().toUpperCase(),
            nama_guru: chosenTeacher?.nama_guru || editUserForm.nama_lengkap,
            user_id: targetPId,
            user_email: editUserForm.email,
            user_name: editUserForm.nama_lengkap
          });
          setTeacherUserLinks(nextLinks);
        } else {
          let nextLinks = await removeTeacherUserLinkByEmail(editUserForm.email);
          if (editUserForm.originalEmail && editUserForm.originalEmail.toLowerCase() !== editUserForm.email.toLowerCase()) {
            nextLinks = await removeTeacherUserLinkByEmail(editUserForm.originalEmail);
          }
          setTeacherUserLinks(nextLinks);
        }
      } catch (linkErr) {
        console.warn('Gagal memperbarui tautan guru jadwal:', linkErr);
      }

      clearWaliKelasResolverCache();

      // Update state secara optimis/langsung agar UI seketika menampilkan perubahan
      setUsers(prev => prev.map(u => {
        const isMatch = (u.email && u.email.toLowerCase() === editUserForm.email.toLowerCase()) ||
                        (editUserForm.originalEmail && u.email && u.email.toLowerCase() === editUserForm.originalEmail.toLowerCase()) ||
                        (editUserForm.id && u.id === editUserForm.id);
        if (isMatch) {
          return {
            ...u,
            email: editUserForm.email,
            nama_lengkap: editUserForm.nama_lengkap,
            phone: formattedPhone,
            role_id: editUserForm.role_id,
            status_akun: editUserForm.status_akun,
            labels: combinedLabels,
            role_labels: cleanedRoleLabels,
            usulan_role: joinedRoles,
            roles: selectedUserRoles,
            master_role: { nama_role: joinedRoles }
          };
        }
        return u;
      }));

      setIsEditUserModalOpen(false);
      alert('Alhamdulillah! Seluruh informasi pengguna, hak akses, dan kelas binaan berhasil diperbarui.');
      await fetchUsers();
    } catch (err: any) {
      alert('Gagal menyimpan data pengguna: ' + err.message);
    } finally {
      setIsSavingUser(false);
    }
  };

  // =================== MANAJEMEN ROLE ===================
  const handleTogglePerm = (permId: string) => setSelectedPerms(prev => prev.includes(permId) ? prev.filter(p => p !== permId) : [...prev, permId]);

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaRole.trim()) return;
    setIsSaving(true);
    try {
      const { error } = editId
        ? await supabase.from('master_role').update({ nama_role: namaRole.trim(), permissions: selectedPerms }).eq('id', editId)
        : await supabase.from('master_role').insert([{ nama_role: namaRole.trim(), permissions: selectedPerms }]);
      if (error) throw error;
      setIsFormOpen(false);
      fetchRoles();
    } catch (err: any) { alert(err.message || 'Gagal menyimpan role.'); }
    finally { setIsSaving(false); }
  };

  const handleDeleteRole = async (id: string, nama: string) => {
    if (nama === 'Super Admin') return alert('Super Admin tidak boleh dihapus!');
    if (confirm(`Hapus role ${nama}?`)) {
      const { error } = await supabase.from('master_role').delete().eq('id', id);
      if (error) {
        alert(`Gagal menghapus role: ${error.message}`);
        return;
      }
      fetchRoles(); fetchUsers();
    }
  };

  const openForm = (role?: any) => {
    if (role) { setEditId(role.id); setNamaRole(role.nama_role); setSelectedPerms(role.permissions || []); } 
    else { setEditId(''); setNamaRole(''); setSelectedPerms([]); }
    setIsFormOpen(true);
  };

  // =================== MANAJEMEN PENGGUNA (APPROVAL & ROLE) ===================
  const handleQuickSyncSingleUser = async (userObj: any) => {
    const matchedRole = roles.find(r => r.nama_role === userObj.usulan_role);
    const roleName = userObj.usulan_role || 'Guru';
    const manageRoleKey = roleName === 'Super Admin' ? 'admin'
      : roleName === 'Bendahara' ? 'bendahara'
      : roleName === 'Pentakzir' ? 'pentakzir'
      : roleName === 'Wali Kelas' ? 'wali_kelas'
      : 'guru';

    try {
      // 1. Simpan ke manage_users Santriva (selalu berhasil tersimpan di database Santriva)
      const { data: exMu } = await supabase.from('manage_users').select('id').ilike('email', userObj.email).maybeSingle();
      const targetMuId = exMu?.id || (userObj.id && !userObj.id.includes('@') ? userObj.id : (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2)));

      const { error: errMu } = await supabase.from('manage_users').upsert([{
        id: targetMuId,
        email: userObj.email,
        nickname: userObj.nama_lengkap || userObj.email,
        role: manageRoleKey,
        created_at: new Date().toISOString()
      }]);

      if (errMu) {
        console.warn('Peringatan saat simpan ke manage_users:', errMu.message);
      }

      // 2. Simpan ke tabel pengguna Santriva
      const { data: exP } = await supabase.from('pengguna').select('id').ilike('email', userObj.email).maybeSingle();
      const targetPId = exP?.id || (userObj.id && !userObj.id.includes('@') ? userObj.id : (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2)));

      const { error: errPengguna } = await supabase.from('pengguna').upsert([{
        id: targetPId,
        email: userObj.email,
        nama_lengkap: userObj.nama_lengkap,
        role_id: matchedRole?.id || null,
        status_akun: 'Aktif',
        usulan_role: userObj.usulan_role
      }]);

      if (errPengguna && errPengguna.message?.includes('pengguna_id_fkey')) {
        setHasFkeyConstraint(true);
        localStorage.setItem('has_pengguna_fkey_constraint', 'true');
        alert(
          `Alhamdulillah! Akun "${userObj.nama_lengkap}" (${userObj.email}) berhasil disimpan ke database Santriva (tabel manage_users)!\n\n` +
          `Pengguna ini sekarang sudah terdaftar dan siap login.\n\n` +
          `Catatan: Database Supabase Anda masih memiliki foreign key 'pengguna_id_fkey'.\n` +
          `Jalankan SQL berikut di Supabase SQL Editor agar data profil juga tersinkron langsung ke tabel pengguna:\n\n` +
          `ALTER TABLE public.pengguna DROP CONSTRAINT IF EXISTS pengguna_id_fkey;`
        );
      } else if (errPengguna) {
        throw errPengguna;
      } else {
        alert(`Alhamdulillah! Pengguna "${userObj.nama_lengkap}" berhasil disimpan ke database Santriva.`);
      }

      await fetchUsers();
    } catch (err: any) {
      alert('Gagal menyimpan pengguna: ' + err.message);
    }
  };

  const handleRejectUser = async (userId: string | undefined | null, email: string) => {
    if (confirm('Yakin ingin menolak dan mencabut akses pengguna ini?')) {
      if (userId && !userId.includes('@')) {
        await supabase.from('pengguna').update({ role_id: null, status_akun: 'Ditolak' }).eq('id', userId);
      } else if (email) {
        await supabase.from('pengguna').update({ role_id: null, status_akun: 'Ditolak' }).ilike('email', email);
      }
      // Perbarui juga di santri-bayar jika ada
      if (email) {
        await bayarSupabase.from('user_roles').update({ status: 'pending' }).ilike('email', email);
      }
      fetchUsers();
    }
  };

  const handleDeleteUserPermanently = async (userObj: any) => {
    const displayName = userObj.nama_lengkap || userObj.email;
    if (!confirm(`Hapus permanen akun "${displayName}" (${userObj.email || ''}) dari sistem Santriva?\n\nPengguna ini tidak akan dapat login lagi dan seluruh datanya akan dihapus.`)) {
      return;
    }

    try {
      // 1. Blacklist permanen agar tidak muncul lagi dari legacy sync
      markUserDeleted(userObj.email, userObj.id);

      // 2. Hapus dari tabel lokal Supabase
      if (userObj.id && !userObj.id.includes('@')) {
        await supabase.from('pengguna').delete().eq('id', userObj.id);
      }
      if (userObj.email) {
        await supabase.from('pengguna').delete().eq('email', userObj.email);
        await supabase.from('manage_users').delete().eq('email', userObj.email);
      }

      // 3. Hapus dari santri-bayar jika ada
      if (userObj.email) {
        try {
          await bayarSupabase.from('user_roles').delete().eq('email', userObj.email);
          await bayarSupabase.from('bendahara').delete().eq('email', userObj.email);
        } catch { /* ignore */ }
      }

      // 4. Hapus kontak lokal
      if (userObj.email) {
        setStoredPhone(userObj.email, '');
      }

      // 5. Update state instan
      setUsers(prev => prev.filter(u => 
        (u.email?.toLowerCase() !== userObj.email?.toLowerCase()) && (u.id !== userObj.id)
      ));

      alert(`Pengguna "${displayName}" berhasil dihapus permanen dari sistem.`);
    } catch (e: any) {
      console.error('Gagal menghapus pengguna:', e);
      alert('Gagal menghapus pengguna: ' + e.message);
    }
  };

  const handleDismissBanner = () => {
    localStorage.setItem('hide_legacy_user_sync_banner', 'true');
    setShowSyncBanner(false);
  };

  const handleOpenActivityModal = (userObj: any) => {
    setSelectedUserForActivity(userObj);
    setIsActivityModalOpen(true);
  };

  const handleOpenUserWaModal = (userObj: any) => {
    setSelectedUserForWa(userObj);
    setIsWaModalOpen(true);
  };

  const handleSaveUserPhoneOnly = async (email: string, phone: string) => {
    const formattedPhone = formatPhoneNumber(phone);
    if (!email) return;

    // 0. Cache ke localStorage
    setStoredPhone(email, formattedPhone);

    // 1. Simpan ke manage_users
    try {
      const { data: exMu } = await supabase.from('manage_users').select('id, email').ilike('email', email).maybeSingle();
      if (exMu?.id) {
        const { error: errMu } = await supabase.from('manage_users').update({ phone: formattedPhone }).eq('id', exMu.id);
        if (errMu && !errMu.message?.includes('column "phone"')) {
          console.warn('Update manage_users phone warning:', errMu);
        }
      }
    } catch (e) {
      console.warn('Error saving phone to manage_users:', e);
    }

    // 2. Simpan ke pengguna
    try {
      const { data: exP } = await supabase.from('pengguna').select('id, email').ilike('email', email).maybeSingle();
      if (exP?.id) {
        const { error: errP } = await supabase.from('pengguna').update({ phone: formattedPhone }).eq('id', exP.id);
        if (errP && !errP.message?.includes('column "phone"')) {
          console.warn('Update pengguna phone warning:', errP);
        }
      }
    } catch (e) {
      console.warn('Error saving phone to pengguna:', e);
    }

    // 3. Simpan ke user_roles di santri-bayar
    try {
      await bayarSupabase.from('user_roles').update({ phone: formattedPhone }).ilike('email', email);
    } catch (e) {
      console.warn('Error updating phone in santri-bayar user_roles:', e);
    }

    // 4. Update tabel bendahara di santri-bayar jika cocok
    const userName = selectedUserForWa?.nama_lengkap;
    if (userName) {
      try {
        await bayarSupabase.from('bendahara').update({ phone: formattedPhone }).ilike('name', userName);
      } catch (e) {
        console.warn('Error updating phone in santri-bayar bendahara:', e);
      }
    }

    // Update state users secara optimis
    setUsers(prev => prev.map(u => {
      const isMatch = (u.email && u.email.toLowerCase() === email.toLowerCase()) ||
                      (selectedUserForWa?.id && u.id === selectedUserForWa.id);
      if (isMatch) {
        return { ...u, phone: formattedPhone };
      }
      return u;
    }));

    if (selectedUserForWa && (selectedUserForWa.email?.toLowerCase() === email.toLowerCase() || selectedUserForWa.id === selectedUserForWa?.id)) {
      setSelectedUserForWa((prev: any) => prev ? { ...prev, phone: formattedPhone } : null);
    }
  };

  const handleCopySqlScript = async () => {
    const sql = `ALTER TABLE public.pengguna DROP CONSTRAINT IF EXISTS pengguna_id_fkey;`;
    await navigator.clipboard.writeText(sql);
    setSqlCopied(true);
    setTimeout(() => setSqlCopied(false), 3000);
  };

  const handleSyncAllSystemUsers = async () => {
    if (!confirm('Sinkronkan dan simpan otomatis seluruh pengguna & role (santri-app & santri-bayar) ke database Santriva?')) return;
    setIsSyncingAllUsers(true);
    setSyncStatusMsg('Menyambungkan ke database santri-app & santri-bayar...');
    try {
      const result = await syncAllSystemUsers((curr, tot, msg) => {
        setSyncStatusMsg(`Menyimpan (${curr}/${tot}): ${msg}`);
      });
      if (result.hasFkeyConstraint) {
        setHasFkeyConstraint(true);
        localStorage.setItem('has_pengguna_fkey_constraint', 'true');
      }
      alert(
        `Alhamdulillah! Berhasil menyinkronkan & menyimpan ${result.totalSynced} akun pengguna ke database Santriva!\n\n` +
        `• Akun dari santri-app: ${result.legacyStats.syncedCount}\n` +
        `• Akun dari santri-bayar: ${result.bayarStats.syncedCount}\n\n` +
        `Seluruh akun kini telah tersimpan di sistem Santriva dan siap digunakan.`
      );
      await Promise.all([fetchRoles(), fetchUsers()]);
    } catch (err: any) {
      alert('Gagal menyinkronkan pengguna: ' + err.message);
    } finally {
      setIsSyncingAllUsers(false);
      setSyncStatusMsg(null);
    }
  };

  const handleSyncLegacyUsers = async () => {
    if (!confirm('Sinkronkan dan simpan seluruh pengguna dari santri-app ke database Santriva?')) return;
    setIsSyncingUsers(true);
    setSyncStatusMsg('Menyambungkan ke database santri-app...');
    try {
      const stats = await syncUsersFromLegacy((curr, tot, email) => {
        setSyncStatusMsg(`Menyimpan (${curr}/${tot}): ${email}`);
      });
      if (stats.hasFkeyConstraint) {
        setHasFkeyConstraint(true);
        localStorage.setItem('has_pengguna_fkey_constraint', 'true');
      }
      alert(`Alhamdulillah! Berhasil menyinkronkan & menyimpan ${stats.syncedCount} pengguna dari santri-app ke database Santriva!`);
      await Promise.all([fetchRoles(), fetchUsers()]);
    } catch (err: any) {
      alert('Gagal menyinkronkan pengguna: ' + err.message);
    } finally {
      setIsSyncingUsers(false);
      setSyncStatusMsg(null);
    }
  };

  const handleSyncBayarUsers = async () => {
    if (!confirm('Sinkronkan dan simpan seluruh akun bendahara & admin dari santri-bayar ke database Santriva?')) return;
    setIsSyncingBayar(true);
    setSyncStatusMsg('Menyambungkan ke database santri-bayar...');
    try {
      const stats = await syncUsersFromSantriBayar((curr, tot, email) => {
        setSyncStatusMsg(`Menyimpan (${curr}/${tot}): ${email}`);
      });
      if (stats.hasFkeyConstraint) {
        setHasFkeyConstraint(true);
        localStorage.setItem('has_pengguna_fkey_constraint', 'true');
      }
      alert(`Alhamdulillah! Berhasil menyinkronkan & menyimpan ${stats.syncedCount} akun Bendahara & Admin dari santri-bayar ke database Santriva!`);
      await Promise.all([fetchRoles(), fetchUsers()]);
    } catch (err: any) {
      alert('Gagal menyinkronkan pengguna santri-bayar: ' + err.message);
    } finally {
      setIsSyncingBayar(false);
      setSyncStatusMsg(null);
    }
  };

  const handleSyncSantri = async () => {
    if (!confirm('Sinkronkan seluruh data santri, label kelas, asrama, nomor WA wali, dan kode unik antara Buku Induk dan Modul Pembayaran?')) return;
    setIsSyncingSantri(true);
    setSyncStatusMsg('Memulai sinkronisasi data santri terpusat...');
    try {
      const stats = await syncSantriCentral((curr, total, msg) => {
        setSyncStatusMsg(`${msg} (${curr}/${total})`);
      });
      alert(
        `Alhamdulillah, Sinkronisasi Santri Terpusat Berhasil!\n\n` +
        `• Diimpor ke Buku Induk: ${stats.importedToBukuInduk} santri baru\n` +
        `• Diperbarui di Buku Induk (Kelas, HP Wali, Kode Unik): ${stats.updatedInBukuInduk} santri\n` +
        `• Tersinkron ke Modul Pembayaran: ${stats.syncedToBayar} santri\n` +
        `• Total Santri Terpusat di Buku Induk: ${stats.totalBukuInduk + stats.importedToBukuInduk} santri`
      );
      await fetchLabels();
    } catch (err: any) {
      alert('Gagal sinkronisasi santri: ' + err.message);
    } finally {
      setIsSyncingSantri(false);
      setSyncStatusMsg(null);
    }
  };

  return (
    <div className="ui-page">
    <div className="ui-card rounded-2xl sm:rounded-3xl p-3 sm:p-4 space-y-3.5 min-h-[calc(100vh-5rem)]">
      {/* Header Pengaturan Sistem Kompak */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight font-display">
              Pengaturan Sistem
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Kelola pengguna, hak akses (role), periode semester &amp; konfigurasi raport.
            </p>
          </div>
        </div>

        <div role="tablist" aria-label="Tab Pengaturan Sistem" className="ui-tabs w-full md:w-auto">
          <button 
            type="button"
            role="tab"
            aria-selected={activeTab === 'pengguna'}
            onClick={() => setActiveTab('pengguna')} 
            title="User"
            className={`flex items-center justify-center gap-2 px-4 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'pengguna' ? 'bg-emerald-800 text-white shadow-soft' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>User</span>
            {users.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                activeTab === 'pengguna' ? 'bg-amber-400 text-emerald-950' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {users.length}
              </span>
            )}
          </button>
          <button 
            type="button"
            role="tab"
            aria-selected={activeTab === 'role'}
            onClick={() => setActiveTab('role')} 
            title="Master Hak Akses (Role)"
            className={`flex items-center justify-center gap-2 px-4 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'role' ? 'bg-emerald-800 text-white shadow-soft' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Hak Akses</span>
          </button>
          <button 
            type="button"
            role="tab"
            aria-selected={activeTab === 'akademik'}
            onClick={() => setActiveTab('akademik')} 
            title="Pengaturan Akademik, Periode Semester & Penanggalan Raport"
            className={`flex items-center justify-center gap-2 px-4 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'akademik' ? 'bg-emerald-800 text-white shadow-soft' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Akademik &amp; Raport</span>
          </button>
          <button 
            type="button"
            role="tab"
            aria-selected={activeTab === 'ai_backup'}
            onClick={() => setActiveTab('ai_backup')} 
            title="Multi API Key Gemini AI & Backup Cloud Mega.nz"
            className={`flex items-center justify-center gap-2 px-4 min-h-[38px] rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
              activeTab === 'ai_backup' ? 'bg-emerald-800 text-white shadow-soft' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Database className="w-4 h-4 shrink-0" />
            <span>AI &amp; Backup Cloud</span>
          </button>
        </div>
      </div>

      {activeTab === 'ai_backup' && (
        <Suspense fallback={<div className="ui-card p-8 text-center text-xs font-semibold text-slate-500">Memuat panel AI &amp; Backup...</div>}>
          <div className="space-y-5 animate-in fade-in duration-200">
            <GeminiKeysManager />
            <MegaBackupManager />
          </div>
        </Suspense>
      )}

      {activeTab === 'akademik' && (
        <Suspense fallback={<div className="ui-card p-8 text-center text-xs font-semibold text-slate-500">Memuat pengaturan akademik...</div>}>
          <AcademicSettingsPanel />
        </Suspense>
      )}

      {activeTab === 'role' && (
        <Suspense fallback={<div className="ui-card p-8 text-center text-xs font-semibold text-slate-500">Memuat daftar role...</div>}>
          <PengaturanRoleTab
            roles={roles}
            isFormOpen={isFormOpen}
            editId={editId}
            namaRole={namaRole}
            selectedPerms={selectedPerms}
            isSaving={isSaving}
            onNamaRoleChange={setNamaRole}
            onTogglePerm={handleTogglePerm}
            onOpenForm={openForm}
            onCloseForm={() => setIsFormOpen(false)}
            onSaveRole={handleSaveRole}
            onDeleteRole={handleDeleteRole}
          />
        </Suspense>
      )}

      {activeTab === 'pengguna' && (
        <div className="space-y-4">
          {/* BANNER RINGKASAN INTEGRASI PENGGUNA (santri-app & santri-bayar) */}
          {showSyncBanner && (
            <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950 text-white rounded-2xl p-5 shadow-md border border-emerald-800 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 animate-in fade-in">
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0" />
                  <h3 className="font-black text-base text-white font-display">
                    Integrasi Akun Santriva, santri-app &amp; santri-bayar
                  </h3>
                  <span className="text-[10px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full">
                    {users.length} Akun Terdaftar
                  </span>
                  {legacySourceCount > 0 && (
                    <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Database className="w-3 h-3" /> {legacySourceCount} santri-app
                    </span>
                  )}
                  {bayarSourceCount > 0 && (
                    <span className="text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-400/30 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {bayarSourceCount} santri-bayar
                    </span>
                  )}
                </div>
                <p className="text-xs text-emerald-200/80 leading-relaxed max-w-2xl">
                  Kelola kewenangan seluruh staff: <strong>Super Admin</strong>, <strong>Bendahara</strong> (lengkap dengan no WA dan kelas binaan), <strong>Pentakzir</strong>, <strong>Petugas Absen</strong>, dan <strong>Wali Kelas</strong> dalam satu pintu terintegrasi.
                </p>
                {syncStatusMsg && (
                  <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5 animate-pulse pt-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {syncStatusMsg}
                  </p>
                )}
              </div>

              <div className="flex flex-row flex-nowrap items-center gap-1.5 shrink-0">
                <IconButton
                  onClick={handleSyncAllSystemUsers}
                  disabled={isSyncingAllUsers}
                  title="Sinkronkan seluruh pengguna & role (santri-app & santri-bayar) ke Santriva"
                  aria-label="Sinkronkan seluruh pengguna & role ke Santriva"
                  label="Sinkron Semua Akun"
                  icon={isSyncingAllUsers ? <Loader2 className="w-4 h-4 animate-spin text-amber-300" /> : <RefreshCw className="w-4 h-4 text-amber-300" />}
                  variant="amber"
                  size="md"
                  iconOnly={true}
                />
                <IconButton
                  onClick={handleSyncSantri}
                  disabled={isSyncingSantri}
                  title="Sinkronkan master santri & label kelas antara Buku Induk dan Pembayaran"
                  aria-label="Sinkronkan master santri & label kelas"
                  label="Sinkron Master Santri"
                  icon={isSyncingSantri ? <Loader2 className="w-4 h-4 animate-spin text-emerald-300" /> : <Users className="w-4 h-4 text-emerald-300" />}
                  variant="emerald"
                  size="md"
                  iconOnly={true}
                />
                <IconButton
                  onClick={handleSyncBayarUsers}
                  disabled={isSyncingBayar}
                  title="Sinkronkan bendahara & admin dari santri-bayar"
                  aria-label="Sinkronkan bendahara & admin dari santri-bayar"
                  label="Sinkron Bendahara"
                  icon={isSyncingBayar ? <Loader2 className="w-4 h-4 animate-spin text-sky-300" /> : <Phone className="w-4 h-4 text-sky-300" />}
                  variant="sky"
                  size="md"
                  iconOnly={true}
                />
                <IconButton
                  onClick={handleSyncLegacyUsers}
                  disabled={isSyncingUsers}
                  title="Sinkronkan pengguna dari santri-app"
                  aria-label="Sinkronkan pengguna dari santri-app"
                  label="Sinkron santri-app"
                  icon={isSyncingUsers ? <Loader2 className="w-4 h-4 animate-spin text-amber-400" /> : <RefreshCw className="w-4 h-4 text-emerald-300" />}
                  variant="amber"
                  size="md"
                  iconOnly={true}
                />
                <IconButton
                  onClick={handleDismissBanner}
                  title="Sembunyikan banner informasi sinkronisasi"
                  aria-label="Sembunyikan banner informasi sinkronisasi"
                  label="Tutup"
                  icon={<X className="w-4 h-4 text-gray-700" />}
                  iconOnly={true}
                  variant="gray"
                  size="md"
                />
              </div>
            </div>
          )}

          {/* Banner Peringatan Constraint Database (jika aktif) */}
          {hasFkeyConstraint && (
            <div className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-4.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-amber-950 text-xs shadow-xs animate-in fade-in">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-sm text-amber-900">Perhatian Database: Pelepasan Constraint Pengguna (Foreign Key)</p>
                  <p className="text-amber-800 leading-relaxed">
                    Seluruh pengguna &amp; role telah <strong>aman tersimpan di database Santriva</strong> (tabel <code>manage_users</code>) dan siap digunakan untuk login.
                    Agar profil pengguna juga dapat disimpan langsung ke tabel <code>pengguna</code> sebelum user melakukan login Google/Email pertama kali, jalankan 1 perintah SQL berikut di <strong>Supabase Dashboard &gt; SQL Editor</strong>:
                  </p>
                  <div className="pt-1">
                    <code className="inline-block bg-white px-3 py-1.5 rounded-lg border border-amber-300 font-mono text-[11px] text-emerald-950 font-bold select-all">
                      ALTER TABLE public.pengguna DROP CONSTRAINT IF EXISTS pengguna_id_fkey;
                    </code>
                  </div>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <IconButton
                  onClick={handleCopySqlScript}
                  icon={sqlCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-amber-800" />}
                  label={sqlCopied ? "Tersalin!" : "Salin Perintah SQL"}
                  variant="gray"
                  size="sm"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-emerald-950 font-display">Daftar Akun Pengguna &amp; Hak Akses</h2>
              <p className="text-xs text-gray-500 mt-1">Kelola data profil, multi-role pengguna, nomor WhatsApp, kelas binaan bendahara, serta pantau keaktifan anggota dalam 24 jam terakhir.</p>
            </div>

            <div className="flex flex-row flex-nowrap items-center gap-2 shrink-0">
              <IconButton
                onClick={() => setIsPresetCredsModalOpen(true)}
                icon={<KeyRound className="w-4 h-4" />}
                label="Preset Username & Password Default"
                title="Atur Preset Username & Password Default untuk Setiap User"
                variant="sky"
                size="sm"
                iconOnly={true}
              />
              <IconButton
                onClick={() => setIsTeacherSyncModalOpen(true)}
                icon={<GraduationCap className="w-4 h-4 text-white" />}
                label="Sinkron Dewan Guru"
                title="Sinkronkan Dewan Guru ke Akun User Santriva"
                variant="amber"
                size="sm"
                iconOnly={true}
              />
              <IconButton
                onClick={openAddUserModal}
                icon={<UserPlus className="w-4 h-4" />}
                label="Tambah User"
                title="Tambah Pengguna Baru"
                variant="emerald"
                size="sm"
                iconOnly={true}
              />
              <IconButton
                onClick={() => setIsLabelModalOpen(true)}
                icon={<Tags className="w-4 h-4" />}
                label="Kelola Label &amp; Kelas"
                title="Manajemen Label &amp; Kelas Santri"
                variant="dark"
                size="sm"
                iconOnly={true}
              />
              {!showSyncBanner && (
                <IconButton
                  onClick={() => setShowSyncBanner(true)}
                  icon={<Database className="w-4 h-4 text-emerald-700" />}
                  label="Info Integrasi Pengguna"
                  title="Tampilkan Banner Info Integrasi"
                  variant="gray"
                  size="sm"
                  iconOnly={true}
                />
              )}
            </div>
          </div>

          {/* Search Bar Fleksibel Panjang */}
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-row items-center justify-between gap-2.5 shadow-2xs">
            {/* Search Input Fleksibel Panjang */}
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-emerald-700/60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Cari nama pengguna, email, nomor WhatsApp, role (Guru, Bendahara, dll), atau kelas..."
                value={userSearchQuery}
                onChange={(e) => setUserSearchQuery(e.target.value)}
                className="ui-input !pl-9 !pr-8"
              />
              {userSearchQuery && (
                <button
                  type="button"
                  onClick={() => setUserSearchQuery('')}
                  aria-label="Hapus kata kunci pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded-md cursor-pointer"
                  title="Hapus kata kunci pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Counter Jumlah Pengguna */}
            <span className="ui-badge-emerald px-2.5 py-2 rounded-xl shrink-0 whitespace-nowrap tabular-nums text-xs font-bold">
              {filteredUsers.length} <span className="text-slate-500 font-medium">/ {users.length}</span>
            </span>
          </div>

          {/* Banner Peringatan Jika Terdapat Pengguna Tidak Aktif > 24 Jam */}
          {inactiveUsersCount > 0 && (
            <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-950 text-xs shadow-xs animate-in fade-in">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 border border-amber-200">
                  <Clock className="w-5 h-5 text-amber-700 animate-pulse" />
                </div>
                <div>
                  <p className="font-bold text-sm text-amber-900">
                    Peringatan: {inactiveUsersCount} Pengguna Tidak Aktif Selama Lebih Dari 24 Jam
                  </p>
                  <p className="text-amber-800 leading-relaxed mt-0.5">
                    Terdapat staf atau pengurus yang belum melakukan aktivitas di sistem selama 24 jam terakhir. Periksa status dan aktivitas login pada daftar di bawah.
                  </p>
                </div>
              </div>
              <span className="shrink-0 px-3 py-1 bg-amber-200/80 border border-amber-300 font-extrabold text-amber-950 rounded-xl text-xs">
                {inactiveUsersCount} Pengguna
              </span>
            </div>
          )}
          
          <div className="ui-table-wrap">
            <table className="ui-table min-w-[760px]">
              <thead className="bg-emerald-50 text-emerald-900 text-xs uppercase font-bold border-b-2 border-emerald-100 select-none">
                <tr>
                  <th 
                    onClick={() => handleToggleSort('name')}
                    className="px-4 py-3.5 rounded-tl-xl cursor-pointer hover:bg-emerald-100/70 transition-colors group"
                    title="Klik untuk mengurutkan berdasarkan Pengguna & Kontak"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Pengguna &amp; Kontak</span>
                      {userSortOption === 'name-asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-emerald-800" />
                      ) : userSortOption === 'name-desc' ? (
                        <ArrowDown className="w-3.5 h-3.5 text-emerald-800" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600/40 group-hover:text-emerald-800" />
                      )}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleToggleSort('role')}
                    className="px-4 py-3.5 cursor-pointer hover:bg-emerald-100/70 transition-colors group"
                    title="Klik untuk mengurutkan berdasarkan Posisi / Role & Binaan"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Posisi / Role &amp; Binaan</span>
                      {userSortOption === 'role-asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-emerald-800" />
                      ) : userSortOption === 'role-desc' ? (
                        <ArrowDown className="w-3.5 h-3.5 text-emerald-800" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600/40 group-hover:text-emerald-800" />
                      )}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleToggleSort('activity')}
                    className="px-4 py-3.5 text-center cursor-pointer hover:bg-emerald-100/70 transition-colors group"
                    title="Klik untuk mengurutkan berdasarkan Status & Keaktifan"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>Status &amp; Keaktifan</span>
                      {userSortOption === 'activity-recent' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-emerald-800" />
                      ) : userSortOption === 'activity-oldest' ? (
                        <ArrowDown className="w-3.5 h-3.5 text-emerald-800" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5 text-emerald-600/40 group-hover:text-emerald-800" />
                      )}
                    </div>
                  </th>
                  <th className="px-4 py-3.5 rounded-tr-xl min-w-[200px]">Tindakan / Hak Akses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-gray-500 text-sm">
                      <p className="font-bold">Memuat daftar akun pengguna...</p>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-gray-400 text-sm">
                      <p className="font-bold">Tidak ada pengguna yang cocok dengan pencarian / filter.</p>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map(u => {
                    const activity = getActivityStatus(u, currentTime);
                    const userRolesList = parseUserRoles(u, roles);
                    const userRoleLabels = parseUserRoleLabels(u, userRolesList);

                    return (
                      <tr key={u.id || u.email} className="hover:bg-slate-50/80 transition-colors">
                        {/* Kolom 1: Informasi Pengguna & Kontak WA */}
                        <td className="px-4 py-4">
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-800 to-amber-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-xs border border-emerald-200/50 mt-0.5">
                              {u.nama_lengkap ? u.nama_lengkap.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-gray-900 text-sm block leading-tight">{u.nama_lengkap}</span>
                              <span className="text-xs text-gray-500 font-mono block mt-0.5">{u.email}</span>
                              {(() => {
                                const linkedGuru = getTeacherLinkForUser(u, teacherUserLinks);
                                if (!linkedGuru) return null;
                                return (
                                  <span
                                    title={`Tertaut dengan Guru di Jadwal: [${linkedGuru.kode_guru}] ${linkedGuru.nama_guru}`}
                                    className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-[10.5px] font-bold"
                                  >
                                    <Link2 className="w-3 h-3 text-sky-600 shrink-0" />
                                    <span className="truncate max-w-[200px]">
                                      Guru [{linkedGuru.kode_guru}] • {linkedGuru.nama_guru}
                                    </span>
                                  </span>
                                );
                              })()}

                              {/* Info Kontak WhatsApp yang Jelas & Menonjol */}
                              <div className="mt-2">
                                {u.phone ? (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenUserWaModal(u)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold transition-all shadow-2xs group"
                                    title={`Klik untuk kirim pesan WhatsApp ke ${u.phone}`}
                                  >
                                    <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366] shrink-0 group-hover:scale-110 transition-transform" />
                                    <span className="font-mono text-[11px] text-emerald-800 tracking-tight">{u.phone}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenUserWaModal(u)}
                                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-semibold transition-all"
                                    title="Nomor WA belum ada. Klik untuk input nomor dan kirim pesan"
                                  >
                                    <WhatsAppIcon className="w-3 h-3 text-amber-600 shrink-0" />
                                    <span>+ Isi No WA</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Kolom 2: Multi-Role & Kelas Binaan Per-Role */}
                        <td className="px-4 py-4">
                          <div className="space-y-2.5 max-w-[320px]">
                            {userRolesList.map(rName => {
                              const style = getRoleBadgeStyle(rName);
                              const roleSpecificLabels = userRoleLabels[rName] || [];
                              return (
                                <div key={rName} className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-black ${style.badge}`}>
                                      {rName}
                                    </span>
                                    {roleSpecificLabels.length === 0 ? (
                                      <span className="text-[10px] text-gray-400 italic">Semua santri</span>
                                    ) : (
                                      <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                                        {roleSpecificLabels.length} binaan
                                      </span>
                                    )}
                                  </div>

                                  {/* Tag / Kelas binaan spesifik untuk role ini */}
                                  {roleSpecificLabels.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pl-1">
                                      {roleSpecificLabels.slice(0, 4).map((l: string) => (
                                        <span key={l} className="text-[10px] bg-slate-100 border border-slate-200 text-slate-700 px-1.5 py-0.5 rounded-md font-semibold">
                                          {l}
                                        </span>
                                      ))}
                                      {roleSpecificLabels.length > 4 && (
                                        <span 
                                          className="text-[10px] bg-gray-200 border border-gray-300 text-gray-700 px-1.5 py-0.5 rounded-md font-bold cursor-help"
                                          title={roleSpecificLabels.slice(4).join(', ')}
                                        >
                                          +{roleSpecificLabels.length - 4}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        {/* Kolom 3: Status & Keaktifan */}
                        <td className="px-4 py-4 text-center">
                          <div className="flex flex-col items-center justify-center gap-1.5">
                            {/* Tanda simpel keaktifan 24 jam: bulatan hijau atau merah */}
                            <div 
                              className="inline-flex items-center gap-2 cursor-help" 
                              title={activity.isInactive24h ? `Tidak aktif > 24 jam (${activity.timeText})` : `Aktif dalam 24 jam (${activity.timeText})`}
                            >
                              <span 
                                className={`w-3 h-3 rounded-full shrink-0 shadow-xs ring-4 ${
                                  activity.isInactive24h 
                                    ? 'bg-rose-500 ring-rose-100' 
                                    : 'bg-emerald-500 ring-emerald-100 animate-pulse'
                                }`} 
                              />
                              <span className="text-[11px] text-gray-500 font-medium">
                                {activity.timeText.replace(/^(Aktif: |Terakhir aktif: )/, '')}
                              </span>
                            </div>

                            {/* Peringatan hanya jika Menunggu verifikasi atau Ditolak */}
                            {u.status_akun === 'Menunggu' && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                                Menunggu
                              </span>
                            )}
                            {u.status_akun === 'Ditolak' && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
                                Ditolak
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Kolom 4: Aksi & Kelola Hak Akses */}
                        <td className="px-4 py-4 whitespace-nowrap min-w-[200px]">
                          <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
                            
                            {/* Tombol Simulasi Pengguna (Khusus Super Admin - Task 21) */}
                            {isRealSuperAdmin && onSimulateUser && (
                              <IconButton
                                onClick={() => {
                                  const parsedRoles = parseUserRoles(u, roles);
                                  const combinedPerms = getCombinedPermissions(parsedRoles, roles);
                                  const roleLabels = parseUserRoleLabels(u, parsedRoles);
                                  onSimulateUser({
                                    ...u,
                                    roles: parsedRoles,
                                    role_labels: roleLabels,
                                    master_role: {
                                      id: u.role_id || roles[0]?.id || '',
                                      nama_role: parsedRoles.join(' • ') || u.master_role?.nama_role || 'Staff',
                                      permissions: combinedPerms
                                    }
                                  });
                                }}
                                icon={<Eye className="w-4 h-4 text-purple-700" />}
                                title={`Simulasikan aplikasi sebagai ${u.nama_lengkap || u.email}`}
                                aria-label={`Simulasikan aplikasi sebagai ${u.nama_lengkap || u.email}`}
                                label="Simulasi User"
                                iconOnly={true}
                                variant="gray"
                                size="sm"
                              />
                            )}

                            {/* Tombol Kirim WhatsApp */}
                            <IconButton
                              onClick={() => handleOpenUserWaModal(u)}
                              icon={<WhatsAppIcon className="w-4 h-4 text-white" />}
                              title={u.phone ? `Kirim WhatsApp (${u.phone})` : "Kirim WhatsApp (Isi nomor terlebih dahulu)"}
                              aria-label={`Kirim pesan WhatsApp ke ${u.nama_lengkap}`}
                              label="WhatsApp"
                              iconOnly={true}
                              variant="whatsapp"
                              size="sm"
                            />

                            {/* Tombol Edit Seluruh Informasi Pengguna */}
                            <IconButton
                              onClick={() => openEditUserModal(u)}
                              icon={<Edit3 className="w-4 h-4 text-sky-700" />}
                              title="Edit Seluruh Data & Hak Akses Pengguna Ini"
                              aria-label="Edit Seluruh Data & Hak Akses Pengguna Ini"
                              label="Edit Profil"
                              iconOnly={true}
                              variant="gray"
                              size="sm"
                            />

                            {/* Tombol 40 Aktivitas Terakhir */}
                            <IconButton
                              onClick={() => handleOpenActivityModal(u)}
                              icon={<History className="w-4 h-4 text-emerald-800" />}
                              title="Lihat 40 Riwayat Aktivitas Terakhir Pengguna Ini"
                              aria-label="Lihat 40 Riwayat Aktivitas Terakhir Pengguna Ini"
                              label="40 Aktivitas"
                              iconOnly={true}
                              variant="gray"
                              size="sm"
                            />

                            {(u.isLegacyUnsynced || u.isBayarUnsynced) && (
                              <IconButton
                                onClick={() => handleQuickSyncSingleUser(u)}
                                icon={<Save className="w-4 h-4 text-white"/>}
                                title="Simpan pengguna ini ke database Santriva"
                                aria-label="Simpan pengguna ini ke database Santriva"
                                label="Simpan"
                                iconOnly={true}
                                variant="emerald"
                                size="sm"
                              />
                            )}

                            <IconButton
                              onClick={() => handleRejectUser(u.id, u.email)}
                              icon={<XCircle className="w-4 h-4 text-white"/>}
                              title="Tolak atau Cabut Akses Pengguna"
                              aria-label="Tolak atau Cabut Akses Pengguna"
                              label="Cabut Akses"
                              iconOnly={true}
                              variant="amber"
                              size="sm"
                            />

                            <IconButton
                              onClick={() => handleDeleteUserPermanently(u)}
                              icon={<Trash2 className="w-4 h-4 text-white"/>}
                              title="Hapus Pengguna Ini Secara Permanen dari Sistem"
                              aria-label="Hapus Pengguna Ini Secara Permanen"
                              label="Hapus User"
                              iconOnly={true}
                              variant="rose"
                              size="sm"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Edit / Tambah Seluruh Data Pengguna (Lazy-Loaded) */}
      {isEditUserModalOpen && (
        <Suspense fallback={null}>
          <PengaturanEditUserModal
            isOpen={isEditUserModalOpen}
            isAddMode={isAddMode}
            editUserForm={editUserForm}
            setEditUserForm={setEditUserForm}
            roles={roles}
            teachersList={teachersList}
            teacherUserLinks={teacherUserLinks}
            activeRoleForLabels={activeRoleForLabels}
            setActiveRoleForLabels={setActiveRoleForLabels}
            labelSearch={labelSearch}
            setLabelSearch={setLabelSearch}
            filteredModalLabels={filteredModalLabels}
            isAllRoleLabelsSelected={isAllRoleLabelsSelected}
            isSavingUser={isSavingUser}
            onClose={() => setIsEditUserModalOpen(false)}
            onSubmit={handleSaveUserFull}
            onPickContact={handlePickContactForEdit}
            onToggleAllLabelsForRole={handleToggleAllLabelsForRole}
            onDeleteUser={handleDeleteUserPermanently}
          />
        </Suspense>
      )}

      {/* Modal Lazy-Loaded untuk Performa Pengaturan Sistem */}
      <Suspense fallback={null}>
        {isTeacherSyncModalOpen && (
          <TeacherUserSyncModal
            isOpen={isTeacherSyncModalOpen}
            onClose={() => setIsTeacherSyncModalOpen(false)}
            teachers={teachersList}
            onSyncCompleted={() => {
              fetchUsers();
              syncTeacherUserLinksFromSupabase().then(setTeacherUserLinks).catch(() => {});
            }}
          />
        )}

        {isActivityModalOpen && (
          <UserActivityModal
            isOpen={isActivityModalOpen}
            user={selectedUserForActivity}
            onClose={() => setIsActivityModalOpen(false)}
          />
        )}

        {isWaModalOpen && (
          <UserWhatsAppModal
            isOpen={isWaModalOpen}
            user={selectedUserForWa}
            onClose={() => setIsWaModalOpen(false)}
            onSavePhone={handleSaveUserPhoneOnly}
          />
        )}

        {isLabelModalOpen && (
          <LabelManagementModal
            isOpen={isLabelModalOpen}
            onClose={() => setIsLabelModalOpen(false)}
            onLabelsUpdated={() => {
              fetchUsers();
              fetchLabels();
            }}
          />
        )}

        {isPresetCredsModalOpen && (
          <PresetCredentialsModal
            isOpen={isPresetCredsModalOpen}
            onClose={() => setIsPresetCredsModalOpen(false)}
            users={users}
            onUpdated={() => fetchUsers()}
          />
        )}
      </Suspense>
    </div>
    </div>
  );
}