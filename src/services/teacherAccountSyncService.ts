import { supabase } from '../lib/supabase';
import { getLocalMasterGuru, saveLocalMasterGuru } from './jadwalPelajaranService';
import type { MasterGuru } from '../types/jadwal';

export interface TeacherUserLink {
  kode_guru: string;
  nama_guru: string;
  user_id?: string;
  user_email: string;
  user_name: string;
  updated_at: string;
}

export interface LinkableUserOption {
  id: string;
  email: string;
  nama_lengkap: string;
  phone?: string;
  roles: string[];
}

export interface TeacherUserSyncItem {
  kode: string;
  namaGuru: string;
  phone: string;
  matchedUserId?: string;
  matchedUserEmail?: string;
  matchedUserName?: string;
  currentRoles?: string[];
  action: 'merge_role' | 'create_new' | 'already_synced';
  selectedRoleToApply: string;
  isExplicitLink?: boolean;
}

const TEACHER_USER_LINKS_KEY = 'santriva_teacher_user_links_v1';
const TEACHER_USER_LINKS_DB_KEY = 'teacher_user_links_v1';

export function getLocalTeacherUserLinks(): Record<string, TeacherUserLink> {
  try {
    const raw = localStorage.getItem(TEACHER_USER_LINKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalTeacherUserLinks(map: Record<string, TeacherUserLink>): void {
  try {
    localStorage.setItem(TEACHER_USER_LINKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

async function persistTeacherUserLinksToSupabase(map: Record<string, TeacherUserLink>): Promise<void> {
  const payload = {
    setting_key: TEACHER_USER_LINKS_DB_KEY,
    setting_value: map,
    updated_at: new Date().toISOString()
  };
  try {
    const { error } = await supabase.from('app_settings').upsert([payload], { onConflict: 'setting_key' });
    if (!error) return;
  } catch {
    // fallback ke academic_settings
  }
  try {
    await supabase.from('academic_settings').upsert([payload], { onConflict: 'setting_key' });
  } catch {
    // lokal sudah tersimpan
  }
}

export async function syncTeacherUserLinksFromSupabase(): Promise<Record<string, TeacherUserLink>> {
  const localMap = getLocalTeacherUserLinks();
  let remoteMap: Record<string, TeacherUserLink> | null = null;

  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', TEACHER_USER_LINKS_DB_KEY)
      .maybeSingle();
    if (!error && data?.setting_value && typeof data.setting_value === 'object') {
      remoteMap = data.setting_value as Record<string, TeacherUserLink>;
    }
  } catch {
    // coba fallback
  }

  if (!remoteMap) {
    try {
      const { data, error } = await supabase
        .from('academic_settings')
        .select('setting_value')
        .eq('setting_key', TEACHER_USER_LINKS_DB_KEY)
        .maybeSingle();
      if (!error && data?.setting_value && typeof data.setting_value === 'object') {
        remoteMap = data.setting_value as Record<string, TeacherUserLink>;
      }
    } catch {
      // gunakan lokal
    }
  }

  if (remoteMap) {
    // Remote adalah source of truth lintas perangkat; pertahankan entri lokal yg lebih baru bila ada
    const merged: Record<string, TeacherUserLink> = { ...remoteMap };
    Object.entries(localMap).forEach(([kode, localLink]) => {
      const remoteLink = merged[kode];
      if (remoteLink && localLink?.updated_at && remoteLink?.updated_at && localLink.updated_at > remoteLink.updated_at) {
        merged[kode] = localLink;
      }
    });
    saveLocalTeacherUserLinks(merged);
    return merged;
  }

  return localMap;
}

export async function saveTeacherUserLink(
  link: Omit<TeacherUserLink, 'updated_at'>
): Promise<Record<string, TeacherUserLink>> {
  const cleanKode = String(link.kode_guru || '').trim().toUpperCase();
  const cleanEmail = String(link.user_email || '').trim().toLowerCase();
  if (!cleanKode || !cleanEmail) return getLocalTeacherUserLinks();

  const current = await syncTeacherUserLinksFromSupabase();
  const next: Record<string, TeacherUserLink> = {};

  // Bersihkan tautan lama milik email yang sama pada kode guru lain agar 1 akun tidak ambigu
  Object.entries(current).forEach(([k, v]) => {
    const kNorm = k.toUpperCase();
    const vEmail = String(v?.user_email || '').trim().toLowerCase();
    if (kNorm === cleanKode) return;
    if (vEmail === cleanEmail) return;
    next[kNorm] = v;
  });

  next[cleanKode] = {
    kode_guru: cleanKode,
    nama_guru: link.nama_guru.trim(),
    user_id: link.user_id,
    user_email: cleanEmail,
    user_name: (link.user_name || cleanEmail).trim(),
    updated_at: new Date().toISOString()
  };

  saveLocalTeacherUserLinks(next);
  await persistTeacherUserLinksToSupabase(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('santriva:wali-kelas-updated'));
  }
  return next;
}

export async function removeTeacherUserLink(kodeGuru: string): Promise<Record<string, TeacherUserLink>> {
  const cleanKode = String(kodeGuru || '').trim().toUpperCase();
  if (!cleanKode) return getLocalTeacherUserLinks();

  const current = await syncTeacherUserLinksFromSupabase();
  if (!current[cleanKode]) return current;

  const next = { ...current };
  delete next[cleanKode];
  saveLocalTeacherUserLinks(next);
  await persistTeacherUserLinksToSupabase(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('santriva:wali-kelas-updated'));
  }
  return next;
}

export async function removeTeacherUserLinkByEmail(email: string): Promise<Record<string, TeacherUserLink>> {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return getLocalTeacherUserLinks();

  const current = await syncTeacherUserLinksFromSupabase();
  let changed = false;
  const next: Record<string, TeacherUserLink> = {};

  Object.entries(current).forEach(([k, v]) => {
    if (String(v?.user_email || '').trim().toLowerCase() === cleanEmail) {
      changed = true;
      return;
    }
    next[k] = v;
  });

  if (changed) {
    saveLocalTeacherUserLinks(next);
    await persistTeacherUserLinksToSupabase(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('santriva:wali-kelas-updated'));
    }
  }
  return next;
}

export function getTeacherLinkByKode(
  kodeGuru: string,
  linksMap?: Record<string, TeacherUserLink>
): TeacherUserLink | null {
  const cleanKode = String(kodeGuru || '').trim().toUpperCase();
  if (!cleanKode) return null;
  const map = linksMap || getLocalTeacherUserLinks();
  return map[cleanKode] || null;
}

export function getTeacherLinkForUser(
  user: { id?: string; email?: string } | null | undefined,
  linksMap?: Record<string, TeacherUserLink>
): TeacherUserLink | null {
  if (!user) return null;
  const map = linksMap || getLocalTeacherUserLinks();
  const targetEmail = String(user.email || '').trim().toLowerCase();
  const targetId = String(user.id || '').trim();

  for (const link of Object.values(map)) {
    if (targetEmail && String(link.user_email || '').trim().toLowerCase() === targetEmail) {
      return link;
    }
    if (targetId && link.user_id && String(link.user_id).trim() === targetId) {
      return link;
    }
  }
  return null;
}

export async function fetchAllLinkableUsers(): Promise<LinkableUserOption[]> {
  const byEmail = new Map<string, LinkableUserOption>();

  try {
    const { data } = await supabase.from('pengguna').select('*, master_role(nama_role)');
    (data || []).forEach((u: any) => {
      const email = String(u.email || '').trim().toLowerCase();
      if (!email) return;
      const roleStr = u.usulan_role || u.master_role?.nama_role || 'Staff';
      const roles = String(roleStr)
        .split(/[,•]/)
        .map(s => s.trim())
        .filter(Boolean);
      byEmail.set(email, {
        id: String(u.id || email),
        email,
        nama_lengkap: String(u.nama_lengkap || u.email || '').trim(),
        phone: u.phone || undefined,
        roles
      });
    });
  } catch { /* ignore */ }

  try {
    const { data } = await supabase.from('manage_users').select('*');
    (data || []).forEach((mu: any) => {
      const email = String(mu.email || '').trim().toLowerCase();
      if (!email) return;
      if (!byEmail.has(email)) {
        const mappedRole =
          mu.role === 'admin' ? 'Super Admin' :
          mu.role === 'bendahara' ? 'Bendahara' :
          mu.role === 'guru_mapel' ? 'Guru Mapel' : 'Staff';
        byEmail.set(email, {
          id: String(mu.id || email),
          email,
          nama_lengkap: String(mu.nickname || mu.email || '').trim(),
          phone: mu.phone || undefined,
          roles: [mappedRole]
        });
      } else {
        const ex = byEmail.get(email)!;
        if (!ex.phone && mu.phone) ex.phone = mu.phone;
      }
    });
  } catch { /* ignore */ }

  return Array.from(byEmail.values()).sort((a, b) =>
    a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')
  );
}

export const KNOWN_TEACHER_PHONES: Record<string, string> = {
  A: '082332827346',
  B: '081325704479',
  C: '081904604506',
  F: '085226008393',
  G: '085200495556',
  J: '085226483800',
  K: '085325110250',
  M: '081227898530',
  N: '085102306107',
  O: '085701302131',
  P: '082247157364',
  Q: '089668517050',
  R: '089503193665',
  S: '085878595864',
  T: '085695558319',
  U: '081918139821',
  V: '082133226313',
  W: '081228615162',
  Y: '089683011487',
  AA: '082324353292',
  BB: '085870710078',
  CC: '0895364544279',
  DD: '0895361864868',
  EE: '082134976110',
  FF: '085641232988',
  GG: '085643332833',
  II: '085797162522',
  KK: '085602491592',
  LL: '085601886866',
  MM: '081392412002',
  NN: '081931080165',
  OO: '089509316342',
  PP: '081325704479',
  QQ: '083865164046',
  SS: '0895324759001',
  TT: '081335601919',
  UU: '085800925506',
  VV: '085742371700',
  PK1: '0895327300294',
  PK2: '089520931046',
  PK3: '085876816830',
  PK4: '083108049971',
  PK5: '085225558624'
};

function normalizeName(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/(kh\.|ustadz|ustadzah|kyai|bapak|agus|apt\.|alhafidz|alhafidzah|s\.pd|s\.s|s\.kom\.i|s\.e|s\.si|s\.th\.i|s\.ag|s\.m|m\.pd|lc|m\.pharm|sci|s\.psi)/gi, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Menganalisa daftar guru dan mencocokkan dengan akun user yang sudah ada
 */
export async function analyzeTeacherUserAccounts(teachers: MasterGuru[]): Promise<{
  items: TeacherUserSyncItem[];
  matchedCount: number;
  newCount: number;
  allUsers: LinkableUserOption[];
}> {
  // 1. Ambil seluruh pengguna yang ada di database Santriva lokal + tautan eksplisit guru-user
  const [explicitLinks, allUsers] = await Promise.all([
    syncTeacherUserLinksFromSupabase(),
    fetchAllLinkableUsers()
  ]);

  let existingPengguna: any[] = [];
  try {
    const { data } = await supabase.from('pengguna').select('*, master_role(nama_role)');
    existingPengguna = data || [];
  } catch { /* ignore */ }

  let existingManageUsers: any[] = [];
  try {
    const { data } = await supabase.from('manage_users').select('*');
    existingManageUsers = data || [];
  } catch { /* ignore */ }

  const allKnownUsers = [...existingPengguna];
  existingManageUsers.forEach(mu => {
    if (!allKnownUsers.some(u => u.email?.toLowerCase() === mu.email?.toLowerCase())) {
      allKnownUsers.push({
        id: mu.id,
        email: mu.email,
        nama_lengkap: mu.nickname || mu.email,
        phone: mu.phone,
        master_role: { nama_role: mu.role === 'admin' ? 'Super Admin' : mu.role === 'bendahara' ? 'Bendahara' : 'Staff' }
      });
    }
  });

  const items: TeacherUserSyncItem[] = [];
  let matchedCount = 0;
  let newCount = 0;

  teachers.forEach(t => {
    const normT = normalizeName(t.nama_guru);
    const wordsT = normT.split(' ').filter(w => w.length >= 3 && w !== 'muhammad' && w !== 'ahmad');
    const phone = KNOWN_TEACHER_PHONES[t.kode] || t.kontak_wa || '';

    // 0. Prioritaskan tautan eksplisit yang sudah diatur admin
    const explicit = explicitLinks[t.kode.toUpperCase()];
    let matchedUser: any = null;
    let isExplicitLink = false;

    if (explicit?.user_email) {
      const byExplicit = allKnownUsers.find(
        u => String(u.email || '').trim().toLowerCase() === explicit.user_email.toLowerCase()
      );
      matchedUser = byExplicit || {
        id: explicit.user_id,
        email: explicit.user_email,
        nama_lengkap: explicit.user_name,
        master_role: { nama_role: 'Guru Mapel' }
      };
      isExplicitLink = true;
    }

    if (!matchedUser) {
      for (const u of allKnownUsers) {
        const uName = normalizeName(u.nama_lengkap || u.nickname || '');
        const uEmail = (u.email || '').toLowerCase();

        // Cek apakah email mengandung kode guru atau nama
        if (uEmail.includes(`guru.${t.kode.toLowerCase()}@`)) {
          matchedUser = u;
          break;
        }

        // Cek kecocokan nama
        if (uName && normT && (uName.includes(normT) || normT.includes(uName))) {
          matchedUser = u;
          break;
        }

        // Cek kecocokan kata kunci nama
        const matchWords = wordsT.filter(w => uName.includes(w));
        if (matchWords.length >= 2 || (wordsT.length === 1 && matchWords.length === 1 && uName.length < 15)) {
          matchedUser = u;
          break;
        }
      }
    }

    if (matchedUser) {
      matchedCount++;
      const currentRole = matchedUser.usulan_role || matchedUser.master_role?.nama_role || matchedUser.role || 'Staff';
      const hasGuruMapel = currentRole.toLowerCase().includes('guru mapel');

      items.push({
        kode: t.kode,
        namaGuru: t.nama_guru,
        phone,
        matchedUserId: matchedUser.id,
        matchedUserEmail: matchedUser.email,
        matchedUserName: matchedUser.nama_lengkap || matchedUser.nickname,
        currentRoles: [currentRole],
        action: hasGuruMapel ? 'already_synced' : 'merge_role',
        selectedRoleToApply: hasGuruMapel ? currentRole : `${currentRole} • Guru Mapel`,
        isExplicitLink
      });
    } else {
      newCount++;
      items.push({
        kode: t.kode,
        namaGuru: t.nama_guru,
        phone,
        matchedUserEmail: `guru.${t.kode.toLowerCase()}@daruttauhid.sch.id`,
        matchedUserName: t.nama_guru,
        currentRoles: [],
        action: 'create_new',
        selectedRoleToApply: 'Guru Mapel',
        isExplicitLink: false
      });
    }
  });

  return { items, matchedCount, newCount, allUsers };
}

/**
 * Mengeksekusi sinkronisasi akun guru: menambahkan role Guru Mapel atau membuat akun baru
 */
export async function executeTeacherUserSync(items: TeacherUserSyncItem[]): Promise<{
  successCount: number;
  errorCount: number;
}> {
  // Pastikan role Guru Mapel ada
  let guruMapelRoleId: string | null = null;
  try {
    const { data: roleRow } = await supabase.from('master_role').select('id, nama_role').eq('nama_role', 'Guru Mapel').maybeSingle();
    guruMapelRoleId = roleRow?.id || null;
  } catch { /* ignore */ }

  let successCount = 0;
  let errorCount = 0;

  // Update local master guru dengan nomor telepon
  const localTeachers = getLocalMasterGuru();
  let hasLocalTeacherChange = false;

  for (const item of items) {
    try {
      const email = item.matchedUserEmail || `guru.${item.kode.toLowerCase()}@daruttauhid.sch.id`;
      const phone = item.phone || KNOWN_TEACHER_PHONES[item.kode] || '';

      // 1. Simpan ke manage_users (JANGAN pernah menimpa role admin/bendahara/multi-role yang sudah ada!)
      try {
        const { data: exMu } = await supabase.from('manage_users').select('id, role, assigned_tags').ilike('email', email).maybeSingle();
        const existingTags = Array.isArray(exMu?.assigned_tags) ? exMu.assigned_tags : [];
        const mergedTags = Array.from(new Set([...existingTags, `Guru ${item.kode}`, 'KBM Daruttauhid']));
        if (exMu) {
          await supabase.from('manage_users').update({
            nickname: item.namaGuru,
            last_action: 'Sinkronisasi Guru Mapel KBM',
            assigned_tags: mergedTags
          }).eq('id', exMu.id);
        } else {
          await supabase.from('manage_users').insert([{
            email,
            nickname: item.namaGuru,
            role: 'guru_mapel',
            last_action: 'Sinkronisasi Guru Mapel KBM',
            assigned_tags: mergedTags
          }]);
        }
      } catch (e) {
        console.warn('Gagal simpan ke manage_users:', e);
      }

      // 2. Simpan ke pengguna (pertahankan role & multi-role yang sudah ada, tambahkan Guru Mapel di usulan_role tanpa downgrade)
      try {
        const { data: exPengguna } = await supabase
          .from('pengguna')
          .select('id, role_id, usulan_role')
          .ilike('email', email)
          .maybeSingle();

        if (exPengguna?.id) {
          const existingRoleList = String(exPengguna.usulan_role || '')
            .split(/[•,]/)
            .map(r => r.trim())
            .filter(Boolean);
          const roleToAdd = item.selectedRoleToApply || 'Guru Mapel';
          if (!existingRoleList.some(r => r.toLowerCase() === roleToAdd.toLowerCase())) {
            existingRoleList.push(roleToAdd);
          }
          const updatePatch: Record<string, any> = {
            nama_lengkap: item.namaGuru,
            usulan_role: existingRoleList.join(', '),
            ...(phone ? { phone } : {}),
            ...(!exPengguna.role_id && guruMapelRoleId ? { role_id: guruMapelRoleId } : {})
          };
          await supabase.from('pengguna').update(updatePatch).eq('id', exPengguna.id);
        }
      } catch {
        // Abaikan jika auth constraint aktif
      }

      // 3. Update master_guru
      try {
        await supabase.from('master_guru').update({ kontak_wa: phone }).eq('kode', item.kode);
      } catch { /* ignore */ }

      // 4. Simpan tautan eksplisit Guru Jadwal <-> User
      try {
        await saveTeacherUserLink({
          kode_guru: item.kode,
          nama_guru: item.namaGuru,
          user_id: item.matchedUserId,
          user_email: email,
          user_name: item.matchedUserName || item.namaGuru
        });
      } catch { /* ignore */ }

      // Update local storage teacher
      const tLocal = localTeachers.find(lt => lt.kode === item.kode);
      if (tLocal && phone && tLocal.kontak_wa !== phone) {
        tLocal.kontak_wa = phone;
        hasLocalTeacherChange = true;
      }

      successCount++;
    } catch (err) {
      console.error(`Gagal sinkron akun guru ${item.kode}:`, err);
      errorCount++;
    }
  }

  if (hasLocalTeacherChange) {
    saveLocalMasterGuru(localTeachers);
  }

  return { successCount, errorCount };
}
