/// <reference types="node" />
import { createClient } from '@supabase/supabase-js';

interface ProvisionUserInput {
  id?: string;
  email?: string;
  nama_lengkap: string;
  username: string;
  password: string;
  phone?: string | null;
}

const PERMANENT_ADMINS = ['daruttauhidpotroyudan@gmail.com', 'ma2n13@gmail.com'];
const SHORT_PASSWORD_SUFFIX = '#dt26';

function normalizeAuthPassword(rawPassword: string): string {
  const clean = String(rawPassword || '').trim();
  if (clean.length > 0 && clean.length < 6) {
    return `${clean}${SHORT_PASSWORD_SUFFIX}`;
  }
  return clean;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function POST(request: Request): Promise<Response> {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co').replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!serviceKey) {
    return jsonResponse(
      {
        error:
          'Environment variable SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di Vercel. Tambahkan Secret Key Supabase (sb_secret_... atau service_role) di Vercel Dashboard.'
      },
      500
    );
  }

  // @supabase/supabase-js mendukung penuh baik Secret Key baru (sb_secret_...) maupun service_role JWT lama
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  // 1. Verifikasi token sesi Admin pemanggil
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Header Authorization tidak ditemukan.' }, 403);
  }
  const token = authHeader.slice(7).trim();
  const { data: callerData, error: callerErr } = await adminClient.auth.getUser(token);
  if (callerErr || !callerData?.user) {
    return jsonResponse({ error: 'Sesi pengguna tidak valid atau kedaluwarsa.' }, 403);
  }

  const callerEmail = (callerData.user.email || '').toLowerCase();
  let isAdmin = PERMANENT_ADMINS.includes(callerEmail);
  if (!isAdmin) {
    const { data: profile } = await adminClient
      .from('pengguna')
      .select('status_akun, master_role(nama_role, permissions)')
      .eq('id', callerData.user.id)
      .maybeSingle();
    const roleObj: any = Array.isArray((profile as any)?.master_role)
      ? (profile as any).master_role[0]
      : (profile as any)?.master_role;
    const roleName = String(roleObj?.nama_role || '').toLowerCase();
    const perms: string[] = Array.isArray(roleObj?.permissions) ? roleObj.permissions : [];
    isAdmin =
      profile?.status_akun === 'Aktif' &&
      (roleName.includes('super admin') || roleName.includes('admin') || perms.includes('kelola_pengguna'));
  }

  if (!isAdmin) {
    return jsonResponse(
      { error: 'Akses ditolak. Hanya Admin yang dapat menetapkan preset username & password.' },
      403
    );
  }

  let body: { users?: ProvisionUserInput[] };
  try {
    body = (await request.json()) as { users?: ProvisionUserInput[] };
  } catch {
    return jsonResponse({ error: 'Format payload JSON tidak valid.' }, 400);
  }

  const list = Array.isArray(body.users) ? body.users : [];
  if (list.length === 0) {
    return jsonResponse({ error: 'Daftar pengguna kosong.' }, 400);
  }

  // Ambil daftar auth.users saat ini
  const existingAuthByEmail = new Map<string, string>();
  const existingAuthById = new Set<string>();
  try {
    let page = 1;
    while (page <= 10) {
      const { data: listed, error: listErr } = await adminClient.auth.admin.listUsers({
        page,
        perPage: 200
      });
      const authUsers = (listed?.users || []) as Array<{ id: string; email?: string | null }>;
      if (listErr || authUsers.length === 0) break;
      authUsers.forEach(u => {
        existingAuthById.add(u.id);
        if (u.email) existingAuthByEmail.set(u.email.toLowerCase(), u.id);
      });
      if (authUsers.length < 200) break;
      page++;
    }
  } catch {
    // lanjutkan
  }

  const results: Array<{
    nama_lengkap: string;
    username: string;
    email: string;
    ok: boolean;
    action?: 'created' | 'updated';
    error?: string;
  }> = [];

  for (const item of list) {
    const cleanUsername = String(item.username || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const rawPassword = String(item.password || '').trim();
    const authPassword = normalizeAuthPassword(rawPassword);
    const targetEmail =
      item.email && item.email.includes('@')
        ? item.email.trim().toLowerCase()
        : `${cleanUsername}@santriva.local`;

    if (!cleanUsername || rawPassword.length < 4) {
      results.push({
        nama_lengkap: item.nama_lengkap,
        username: cleanUsername,
        email: targetEmail,
        ok: false,
        error: 'Username wajib diisi dan password minimal 4 karakter.'
      });
      continue;
    }

    try {
      const existingUid =
        (item.id && existingAuthById.has(item.id) ? item.id : null) ||
        existingAuthByEmail.get(targetEmail) ||
        null;

      let finalAuthId = existingUid;
      let action: 'created' | 'updated' = 'updated';

      if (existingUid) {
        const { error: updErr } = await adminClient.auth.admin.updateUserById(existingUid, {
          password: authPassword,
          email_confirm: true,
          user_metadata: {
            nama_lengkap: item.nama_lengkap,
            username: cleanUsername,
            phone: item.phone || undefined
          }
        });
        if (updErr) throw updErr;
      } else {
        action = 'created';
        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email: targetEmail,
          password: authPassword,
          email_confirm: true,
          user_metadata: {
            nama_lengkap: item.nama_lengkap,
            username: cleanUsername,
            phone: item.phone || undefined
          }
        });
        if (createErr) throw createErr;
        finalAuthId = created.user?.id || null;
      }

      // Sinkronkan username & email ke tabel public.pengguna
      const patchBody: Record<string, any> = {
        username: cleanUsername,
        email: targetEmail
      };
      if (item.phone) patchBody.phone = item.phone;

      if (item.id) {
        await adminClient.from('pengguna').update(patchBody).eq('id', item.id);
        if (finalAuthId && finalAuthId !== item.id) {
          await adminClient.from('pengguna').update({ id: finalAuthId }).eq('id', item.id);
        }
      } else {
        await adminClient.from('pengguna').update(patchBody).ilike('email', targetEmail);
      }

      results.push({
        nama_lengkap: item.nama_lengkap,
        username: cleanUsername,
        email: targetEmail,
        ok: true,
        action
      });
    } catch (err: any) {
      results.push({
        nama_lengkap: item.nama_lengkap,
        username: cleanUsername,
        email: targetEmail,
        ok: false,
        error: err?.message || String(err)
      });
    }
  }

  const successCount = results.filter(r => r.ok).length;
  return jsonResponse({
    ok: successCount > 0,
    total: results.length,
    successCount,
    failedCount: results.length - successCount,
    results
  });
}
