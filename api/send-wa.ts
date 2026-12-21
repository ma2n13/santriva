/// <reference types="node" />
import { metric } from '@vercel/functions';

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://ubhvbkuwvzxaefcmuoas.supabase.co'
).replace(/\/$/, '');

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  '';

const SUPER_ADMIN_EMAILS = new Set([
  'daruttauhidpotroyudan@gmail.com',
  'ma2n13@gmail.com',
]);

interface SendWaRequestBody {
  target?: string;
  message?: string;
}

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeIndonesianPhone(raw: string): string | null {
  let cleaned = String(raw || '').replace(/\D/g, '');
  if (cleaned.startsWith('0')) cleaned = '62' + cleaned.slice(1);
  if (cleaned.startsWith('8')) cleaned = '62' + cleaned;
  if (!/^62\d{8,14}$/.test(cleaned)) return null;
  return cleaned;
}

async function verifyFinanceAuthorizedUser(authHeader: string): Promise<{ ok: boolean; status: number; reason?: string }> {
  if (!authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, reason: 'Token autentikasi tidak ditemukan.' };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return { ok: false, status: 401, reason: 'Token autentikasi kosong.' };
  }
  if (!SUPABASE_ANON_KEY) {
    return { ok: false, status: 500, reason: 'Konfigurasi Supabase server belum lengkap.' };
  }

  // 1. Verifikasi JWT ke Supabase Auth
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!userRes.ok) {
    return { ok: false, status: 401, reason: 'Sesi login tidak valid atau telah kedaluwarsa.' };
  }

  const user = (await userRes.json()) as { id?: string; email?: string };
  if (!user?.id) {
    return { ok: false, status: 401, reason: 'Identitas pengguna tidak valid.' };
  }

  const userEmail = (user.email || '').toLowerCase();
  if (SUPER_ADMIN_EMAILS.has(userEmail)) {
    return { ok: true, status: 200 };
  }

  // 2. Verifikasi status aktif & permission akses_keuangan di tabel pengguna
  const profileUrl = `${SUPABASE_URL}/rest/v1/pengguna?select=status_akun,usulan_role,master_role(nama_role,permissions)&id=eq.${encodeURIComponent(user.id)}&limit=1`;
  const profileRes = await fetch(profileUrl, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!profileRes.ok) {
    return { ok: false, status: 403, reason: 'Gagal memverifikasi hak akses pengguna.' };
  }

  const rows = (await profileRes.json()) as Array<{
    status_akun?: string;
    usulan_role?: string;
    master_role?: { nama_role?: string; permissions?: string[] } | null;
  }>;

  const profile = rows?.[0];
  if (!profile || profile.status_akun !== 'Aktif') {
    return { ok: false, status: 403, reason: 'Akun belum aktif untuk mengirim pesan WhatsApp.' };
  }

  const perms = Array.isArray(profile.master_role?.permissions) ? profile.master_role.permissions : [];
  const roleLabel = `${profile.master_role?.nama_role || ''} ${profile.usulan_role || ''}`.toLowerCase();
  const isAuthorized =
    perms.includes('akses_keuangan') ||
    roleLabel.includes('super admin') ||
    roleLabel.includes('bendahara');

  if (!isAuthorized) {
    return { ok: false, status: 403, reason: 'Hanya Bendahara atau Super Admin yang diizinkan mengirim WA tagihan.' };
  }

  return { ok: true, status: 200 };
}

/**
 * Serverless proxy aman untuk pengiriman pesan WhatsApp via Fonnte.
 * Menyimpan FONNTE_TOKEN sepenuhnya di environment variable server (tidak pernah terekspos ke browser).
 */
export const POST = async (request: Request): Promise<Response> => {
  const startedAt = performance.now();

  try {
    const fonnteToken = process.env.FONNTE_TOKEN;
    if (!fonnteToken) {
      metric('wa_gateway.requests', 1, { outcome: 'misconfigured' });
      return jsonResponse(
        {
          status: false,
          reason: 'Gateway WhatsApp (FONNTE_TOKEN) belum dikonfigurasi pada server Vercel.',
        },
        503
      );
    }

    const authCheck = await verifyFinanceAuthorizedUser(request.headers.get('authorization') || '');
    if (!authCheck.ok) {
      metric('wa_gateway.requests', 1, { outcome: 'unauthorized' });
      return jsonResponse({ status: false, reason: authCheck.reason }, authCheck.status);
    }

    const body = (await request.json().catch(() => null)) as SendWaRequestBody | null;
    const normalizedPhone = normalizeIndonesianPhone(body?.target || '');
    const message = String(body?.message || '').trim();

    if (!normalizedPhone) {
      return jsonResponse({ status: false, reason: 'Nomor tujuan WhatsApp tidak valid.' }, 400);
    }
    if (!message || message.length > 4000) {
      return jsonResponse({ status: false, reason: 'Isi pesan kosong atau melebihi batas 4.000 karakter.' }, 400);
    }

    const formData = new FormData();
    formData.append('target', normalizedPhone);
    formData.append('message', message);
    formData.append('countryCode', '62');

    const fonnteRes = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: {
        Authorization: fonnteToken,
      },
      body: formData,
      signal: AbortSignal.timeout(15_000),
    });

    const durationMs = Math.round(performance.now() - startedAt);
    const result = (await fonnteRes.json().catch(() => ({}))) as {
      status?: boolean;
      reason?: string;
      detail?: string;
    };

    const ok = fonnteRes.ok && result.status === true;
    metric('wa_gateway.requests', 1, { outcome: ok ? 'success' : 'error' });
    metric('wa_gateway.duration_ms', durationMs, { outcome: ok ? 'success' : 'error' });

    if (!ok) {
      return jsonResponse(
        {
          status: false,
          reason: result.reason || result.detail || `Gateway WhatsApp merespons HTTP ${fonnteRes.status}`,
        },
        502
      );
    }

    return jsonResponse({ status: true });
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    metric('wa_gateway.requests', 1, { outcome: 'exception' });
    metric('wa_gateway.duration_ms', durationMs, { outcome: 'exception' });
    const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan WhatsApp.';
    return jsonResponse({ status: false, reason: message }, 500);
  }
};
