/// <reference types="node" />
import { createClient } from '@supabase/supabase-js';
import { metric } from '@vercel/functions';
import { getMegaEnvStatus, runMonthlyMegaBackup } from './_lib/megaBackupCore.js';

const PERMANENT_ADMINS = ['daruttauhidpotroyudan@gmail.com', 'ma2n13@gmail.com'];
const SANTRIVA_URL = (process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co').replace(/\/$/, '');

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

async function verifyAdminCaller(request: Request): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Sesi login tidak ditemukan. Silakan login kembali.' };
  }
  const token = authHeader.slice(7).trim();
  const verifyKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
  if (!verifyKey) {
    return { ok: false, status: 500, error: 'Konfigurasi Supabase server belum lengkap.' };
  }

  const client = createClient(SANTRIVA_URL, verifyKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  const { data: callerData, error: callerErr } = await client.auth.getUser(token);
  if (callerErr || !callerData?.user) {
    return { ok: false, status: 401, error: 'Token sesi tidak valid atau sudah kedaluwarsa.' };
  }

  const callerEmail = (callerData.user.email || '').toLowerCase();
  if (PERMANENT_ADMINS.includes(callerEmail)) {
    return { ok: true, email: callerEmail };
  }

  const { data: profile } = await client
    .from('pengguna')
    .select('status_akun, master_role(nama_role, permissions)')
    .eq('id', callerData.user.id)
    .maybeSingle();

  const roleObj: any = Array.isArray((profile as any)?.master_role)
    ? (profile as any).master_role[0]
    : (profile as any)?.master_role;
  const roleName = String(roleObj?.nama_role || '').toLowerCase();
  const perms: string[] = Array.isArray(roleObj?.permissions) ? roleObj.permissions : [];

  const isAdmin =
    profile?.status_akun === 'Aktif' &&
    (roleName.includes('super admin') || roleName.includes('admin') || perms.includes('pengaturan_sistem'));

  if (!isAdmin) {
    return { ok: false, status: 403, error: 'Akses ditolak. Hanya Admin yang dapat menjalankan backup cloud Mega.nz.' };
  }
  return { ok: true, email: callerEmail };
}

/**
 * GET /api/manual-mega-backup
 * Cek kesiapan 4 Environment Variable server di Vercel (hanya mengembalikan status true/false, bukan nilainya).
 */
export async function GET(request: Request): Promise<Response> {
  const auth = await verifyAdminCaller(request);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status);
  }
  const status = getMegaEnvStatus();
  return jsonResponse({
    ok: true,
    ...status
  });
}

/**
 * POST /api/manual-mega-backup
 * Memicu backup manual langsung ke Cloud Mega.nz dengan struktur folder /Santriva_Backups/YYYY-MM/.
 */
export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  const auth = await verifyAdminCaller(request);
  if (!auth.ok) {
    return jsonResponse({ error: auth.error }, auth.status);
  }

  let targetMonth: string | undefined;
  try {
    const body = (await request.json()) as { month?: string };
    if (body?.month && /^\d{4}-\d{2}$/.test(body.month)) {
      targetMonth = body.month;
    }
  } catch {
    // body kosong -> gunakan bulan berjalan
  }

  const envCheck = getMegaEnvStatus();
  if (!envCheck.env.MEGA_EMAIL || !envCheck.env.MEGA_PASSWORD) {
    metric('manual_mega_backup.runs', 1, { outcome: 'missing_env' });
    return jsonResponse(
      {
        ok: false,
        megaUploaded: false,
        error: 'MEGA_EMAIL atau MEGA_PASSWORD belum diset di Vercel Dashboard (Settings -> Environment Variables), atau belum di-Redeploy.',
        env: envCheck.env
      },
      400
    );
  }

  try {
    const summary = await runMonthlyMegaBackup(targetMonth);
    const durationMs = Math.round(performance.now() - startedAt);

    metric('manual_mega_backup.runs', 1, { outcome: summary.megaUploaded ? 'success' : 'partial' });
    metric('manual_mega_backup.duration_ms', durationMs, { outcome: summary.megaUploaded ? 'success' : 'partial' });

    return jsonResponse(
      {
        ok: summary.megaUploaded,
        durationMs,
        ...summary
      },
      summary.megaUploaded ? 200 : 207
    );
  } catch (err: any) {
    const durationMs = Math.round(performance.now() - startedAt);
    metric('manual_mega_backup.runs', 1, { outcome: 'error' });
    metric('manual_mega_backup.duration_ms', durationMs, { outcome: 'error' });
    return jsonResponse(
      {
        ok: false,
        megaUploaded: false,
        error: err?.message || 'Terjadi kesalahan saat menjalankan backup Mega.nz.'
      },
      500
    );
  }
}
