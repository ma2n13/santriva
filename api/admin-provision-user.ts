/// <reference types="node" />
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface ProvisionUserInput {
  id?: string;
  email?: string;
  nama_lengkap: string;
  username: string;
  password: string;
  phone?: string | null;
  roleLabel?: string | null;
}

const PERMANENT_ADMINS = ['daruttauhidpotroyudan@gmail.com', 'ma2n13@gmail.com'];
const SHORT_PASSWORD_SUFFIX = '#dt26';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(v?: string | null): v is string {
  return Boolean(v && UUID_RE.test(v.trim()));
}

function normalizeAuthPassword(rawPassword: string): string {
  const clean = String(rawPassword || '').trim();
  if (clean.length > 0 && clean.length < 6) {
    return `${clean}${SHORT_PASSWORD_SUFFIX}`;
  }
  return clean;
}

function getCorsHeaders(request?: Request): Record<string, string> {
  const origin = request?.headers.get('origin') || '';
  const isAllowed =
    !origin ||
    origin === 'https://santriva.vercel.app' ||
    /^https:\/\/[a-z0-9-]+-daruttauhidpotroyudan-1197s-projects\.vercel\.app$/i.test(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/i.test(origin);

  return {
    'Access-Control-Allow-Origin': isAllowed && origin ? origin : 'https://santriva.vercel.app',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin'
  };
}

function jsonResponse(body: unknown, status = 200, request?: Request): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...getCorsHeaders(request)
    }
  });
}

function createAdminClient(): { client: SupabaseClient | null; error?: string } {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co').replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!serviceKey) {
    return {
      client: null,
      error:
        'Environment variable SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di Vercel. Tambahkan Secret Key Supabase (sb_secret_... atau service_role) di Vercel Dashboard.'
    };
  }
  return {
    client: createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    })
  };
}

async function verifyAdminCaller(
  request: Request,
  adminClient: SupabaseClient
): Promise<{ ok: true } | { ok: false; response: Response }> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, response: jsonResponse({ error: 'Header Authorization tidak ditemukan.' }, 403, request) };
  }
  const token = authHeader.slice(7).trim();
  const { data: callerData, error: callerErr } = await adminClient.auth.getUser(token);
  if (callerErr || !callerData?.user) {
    return { ok: false, response: jsonResponse({ error: 'Sesi pengguna tidak valid atau kedaluwarsa.' }, 403, request) };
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
    return {
      ok: false,
      response: jsonResponse(
        { error: 'Akses ditolak. Hanya Admin yang dapat menetapkan preset username & password.' },
        403,
        request
      )
    };
  }
  return { ok: true };
}

async function listAllAuthUsers(adminClient: SupabaseClient) {
  const all: Array<{
    id: string;
    email?: string | null;
    app_metadata?: Record<string, any>;
    user_metadata?: Record<string, any>;
    identities?: Array<{ provider?: string }>;
  }> = [];
  let page = 1;
  while (page <= 10) {
    const { data: listed, error: listErr } = await adminClient.auth.admin.listUsers({
      page,
      perPage: 200
    });
    const batch = (listed?.users || []) as typeof all;
    if (listErr || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < 200) break;
    page++;
  }
  return all;
}

export async function OPTIONS(request: Request): Promise<Response> {
  return new Response(null, { status: 204, headers: getCorsHeaders(request) });
}

export async function GET(request: Request): Promise<Response> {
  const { client: adminClient, error: cfgErr } = createAdminClient();
  if (!adminClient) return jsonResponse({ error: cfgErr }, 500, request);

  const authCheck = await verifyAdminCaller(request, adminClient);
  if (!authCheck.ok) return authCheck.response;

  try {
    const authUsers = await listAllAuthUsers(adminClient);
    const provisionedEmails: string[] = [];
    for (const u of authUsers) {
      if (!u.email) continue;
      const providers: string[] = Array.isArray(u.app_metadata?.providers) ? u.app_metadata.providers : [];
      const hasEmailIdentity =
        providers.includes('email') ||
        (Array.isArray(u.identities) && u.identities.some(id => id.provider === 'email'));
      const hasProvisionedMeta = Boolean(u.user_metadata?.password_provisioned_at);
      if (hasEmailIdentity || hasProvisionedMeta) {
        provisionedEmails.push(u.email.toLowerCase());
      }
    }
    return jsonResponse({ ok: true, totalAuthUsers: authUsers.length, provisionedEmails }, 200, request);
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'Gagal membaca status akun Auth.' }, 500, request);
  }
}

export async function POST(request: Request): Promise<Response> {
  const { client: adminClient, error: cfgErr } = createAdminClient();
  if (!adminClient) return jsonResponse({ error: cfgErr }, 500, request);

  const authCheck = await verifyAdminCaller(request, adminClient);
  if (!authCheck.ok) return authCheck.response;

  let body: { users?: ProvisionUserInput[] };
  try {
    body = (await request.json()) as { users?: ProvisionUserInput[] };
  } catch {
    return jsonResponse({ error: 'Format payload JSON tidak valid.' }, 400, request);
  }

  const list = Array.isArray(body.users) ? body.users : [];
  if (list.length === 0) {
    return jsonResponse({ error: 'Daftar pengguna kosong.' }, 400, request);
  }

  // Ambil daftar auth.users & master_role sekaligus
  const [authUsers, rolesRes] = await Promise.all([
    listAllAuthUsers(adminClient).catch(() => []),
    adminClient.from('master_role').select('id, nama_role')
  ]);

  const existingAuthByEmail = new Map<string, string>();
  const existingAuthById = new Set<string>();
  authUsers.forEach(u => {
    existingAuthById.add(u.id);
    if (u.email) existingAuthByEmail.set(u.email.toLowerCase(), u.id);
  });

  const roleList: Array<{ id: string; nama_role: string }> = Array.isArray(rolesRes.data) ? rolesRes.data : [];
  const resolveRoleForLabel = (roleLabel?: string | null): { roleId: string | null; roleName: string } => {
    const primary = String(roleLabel || 'Guru Mapel')
      .split(',')[0]
      .split('•')[0]
      .trim();
    const exact = roleList.find(r => r.nama_role.toLowerCase() === primary.toLowerCase());
    if (exact) return { roleId: exact.id, roleName: exact.nama_role };
    const fuzzy = roleList.find(
      r =>
        r.nama_role.toLowerCase().includes(primary.toLowerCase()) ||
        primary.toLowerCase().includes(r.nama_role.toLowerCase())
    );
    if (fuzzy) return { roleId: fuzzy.id, roleName: fuzzy.nama_role };
    const fallback =
      roleList.find(r => r.nama_role.toLowerCase() === 'guru mapel') ||
      roleList.find(r => r.nama_role.toLowerCase() === 'guru') ||
      roleList[0];
    return { roleId: fallback?.id || null, roleName: primary || fallback?.nama_role || 'Staff' };
  };

  type ProvisionResult = {
    nama_lengkap: string;
    username: string;
    email: string;
    ok: boolean;
    action?: 'created' | 'updated';
    error?: string;
  };

  const processOne = async (item: ProvisionUserInput): Promise<ProvisionResult> => {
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
      return {
        nama_lengkap: item.nama_lengkap,
        username: cleanUsername,
        email: targetEmail,
        ok: false,
        error: 'Username wajib diisi dan password minimal 4 karakter.'
      };
    }

    try {
      const validItemUuid = isValidUuid(item.id) ? item.id.trim() : null;
      const existingUid =
        (validItemUuid && existingAuthById.has(validItemUuid) ? validItemUuid : null) ||
        existingAuthByEmail.get(targetEmail) ||
        null;

      let finalAuthId = existingUid;
      let action: 'created' | 'updated' = 'updated';
      const nowIso = new Date().toISOString();

      if (existingUid) {
        const { error: updErr } = await adminClient.auth.admin.updateUserById(existingUid, {
          email: targetEmail,
          password: authPassword,
          email_confirm: true,
          user_metadata: {
            nama_lengkap: item.nama_lengkap,
            username: cleanUsername,
            phone: item.phone || undefined,
            password_provisioned_at: nowIso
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
            phone: item.phone || undefined,
            password_provisioned_at: nowIso
          }
        });
        if (createErr) throw createErr;
        finalAuthId = created.user?.id || null;
        if (finalAuthId) {
          existingAuthById.add(finalAuthId);
          existingAuthByEmail.set(targetEmail, finalAuthId);
        }
      }

      // Sinkronkan (update atau insert jika belum ada, misal guru-* / bendahara-*) ke public.pengguna
      const patchBody: Record<string, any> = {
        username: cleanUsername,
        email: targetEmail
      };
      if (item.phone) patchBody.phone = item.phone;

      let existingRow: { id: string } | null = null;
      if (validItemUuid) {
        const { data: byId } = await adminClient.from('pengguna').select('id').eq('id', validItemUuid).maybeSingle();
        if (byId) existingRow = byId;
      }
      if (!existingRow && finalAuthId) {
        const { data: byAuthId } = await adminClient.from('pengguna').select('id').eq('id', finalAuthId).maybeSingle();
        if (byAuthId) existingRow = byAuthId;
      }
      if (!existingRow) {
        const { data: byEmail } = await adminClient
          .from('pengguna')
          .select('id')
          .ilike('email', targetEmail)
          .maybeSingle();
        if (byEmail) existingRow = byEmail;
      }

      if (existingRow) {
        const { error: updErr } = await adminClient.from('pengguna').update(patchBody).eq('id', existingRow.id);
        if (updErr) {
          if (updErr.code === '23505') {
            throw new Error(`Username "${cleanUsername}" sudah dipakai pengguna lain.`);
          }
          throw new Error(`Auth tersimpan, tetapi gagal sinkron tabel pengguna: ${updErr.message}`);
        }
        // Coba samakan ID pengguna dengan auth.users.id jika belum sama (aman bila gagal FK karena App.tsx juga mencocokkan email)
        if (finalAuthId && finalAuthId !== existingRow.id) {
          const { error: relinkErr } = await adminClient
            .from('pengguna')
            .update({ id: finalAuthId })
            .eq('id', existingRow.id);
          if (relinkErr) {
            console.warn('[admin-provision-user] Lewati penyamaan id pengguna:', relinkErr.message);
          }
        }
      } else if (finalAuthId) {
        const { roleId, roleName } = resolveRoleForLabel(item.roleLabel);
        const { error: insErr } = await adminClient.from('pengguna').insert([
          {
            id: finalAuthId,
            email: targetEmail,
            nama_lengkap: item.nama_lengkap || cleanUsername,
            username: cleanUsername,
            phone: item.phone || null,
            role_id: roleId,
            usulan_role: roleName,
            status_akun: 'Aktif'
          }
        ]);
        if (insErr) {
          if (insErr.code === '23505') {
            throw new Error(`Username "${cleanUsername}" sudah dipakai pengguna lain.`);
          }
          throw new Error(`Auth tersimpan, tetapi gagal mendaftarkan baris pengguna: ${insErr.message}`);
        }
      }

      return {
        nama_lengkap: item.nama_lengkap,
        username: cleanUsername,
        email: targetEmail,
        ok: true,
        action
      };
    } catch (err: any) {
      return {
        nama_lengkap: item.nama_lengkap,
        username: cleanUsername,
        email: targetEmail,
        ok: false,
        error: err?.message || String(err)
      };
    }
  };

  // Jalankan dalam kelompok 5 paralel agar puluhan user selesai cepat (<3 detik) dan aman dari timeout Vercel
  const results: ProvisionResult[] = [];
  const CHUNK_SIZE = 5;
  for (let i = 0; i < list.length; i += CHUNK_SIZE) {
    const chunk = list.slice(i, i + CHUNK_SIZE);
    const chunkRes = await Promise.all(chunk.map(processOne));
    results.push(...chunkRes);
  }

  const successCount = results.filter(r => r.ok).length;
  return jsonResponse(
    {
      ok: successCount > 0,
      total: results.length,
      successCount,
      failedCount: results.length - successCount,
      results
    },
    200,
    request
  );
}
