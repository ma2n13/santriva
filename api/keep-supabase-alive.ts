/// <reference types="node" />
import { handleSchedule } from '@vercel/schedules';
import { metric } from '@vercel/functions';

interface SupabaseTarget {
  name: 'santriva' | 'santri_bayar';
  url: string;
  anonKey: string;
  table: string;
}

const TARGETS: SupabaseTarget[] = [
  {
    name: 'santriva',
    url: process.env.VITE_SUPABASE_URL || 'https://ubhvbkuwvzxaefcmuoas.supabase.co',
    anonKey:
      process.env.VITE_SUPABASE_ANON_KEY ||
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViaHZia3V3dnp4YWVmY211b2FzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQzODg0OTEsImV4cCI6MjA5OTk2NDQ5MX0.peQ7fALn_yAnmPQjsV2Xavoe4iux5-Iz-5Om8fViPXA',
    table: 'santri'
  },
  {
    name: 'santri_bayar',
    url: process.env.VITE_BAYAR_SUPABASE_URL || 'https://prvcdssnuuubaitwecki.supabase.co',
    anonKey:
      process.env.VITE_BAYAR_SUPABASE_ANON_KEY ||
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBydmNkc3NudXV1YmFpdHdlY2tpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODA3OTUsImV4cCI6MjA5MTE1Njc5NX0.yrJQuonwT3WWjpVhvDlQEsOybnAs83HwoAnuBvcQrf4',
    table: 'santri'
  }
];

async function pingSupabase(target: SupabaseTarget): Promise<{ name: string; ok: boolean; status: number; durationMs: number; error?: string }> {
  const startedAt = performance.now();
  const endpoint = `${target.url.replace(/\/$/, '')}/rest/v1/${target.table}?select=id&limit=1`;

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: target.anonKey,
        Authorization: `Bearer ${target.anonKey}`,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(10_000)
    });

    const durationMs = Math.round(performance.now() - startedAt);
    const ok = res.ok;

    metric('supabase_keepalive.runs', 1, {
      target: target.name,
      outcome: ok ? 'success' : 'error'
    });
    metric('supabase_keepalive.duration_ms', durationMs, {
      target: target.name,
      outcome: ok ? 'success' : 'error'
    });

    if (!ok) {
      const bodyText = await res.text().catch(() => '');
      return {
        name: target.name,
        ok: false,
        status: res.status,
        durationMs,
        error: bodyText.slice(0, 200) || `HTTP ${res.status}`
      };
    }

    return { name: target.name, ok: true, status: res.status, durationMs };
  } catch (err) {
    const durationMs = Math.round(performance.now() - startedAt);
    const message = err instanceof Error ? err.message : String(err);

    metric('supabase_keepalive.runs', 1, {
      target: target.name,
      outcome: 'error'
    });
    metric('supabase_keepalive.duration_ms', durationMs, {
      target: target.name,
      outcome: 'error'
    });

    return {
      name: target.name,
      ok: false,
      status: 0,
      durationMs,
      error: message
    };
  }
}

/**
 * Private Vercel Scheduled Function (dipicu otomatis oleh Vercel Schedules setiap 3 hari).
 * Melakukan query ringan ke database Supabase Santriva & Santri-Bayar agar tidak di-pause oleh Supabase Free Tier.
 */
export const POST = handleSchedule(async (metadata) => {
  console.log(
    `[keep-supabase-alive] Starting run ${metadata.executionId} (scheduledAt=${metadata.scheduledAt.toISOString()})`
  );

  const results = await Promise.all(TARGETS.map((target) => pingSupabase(target)));

  results.forEach((r) => {
    if (r.ok) {
      console.log(`[keep-supabase-alive] OK target=${r.name} status=${r.status} durationMs=${r.durationMs}`);
    } else {
      console.error(
        `[keep-supabase-alive] FAIL target=${r.name} status=${r.status} durationMs=${r.durationMs} error=${r.error}`
      );
    }
  });

  const failed = results.filter((r) => !r.ok);
  if (failed.length > 0) {
    throw new Error(
      `Supabase keep-alive gagal pada: ${failed.map((f) => `${f.name} (${f.error || f.status})`).join(', ')}`
    );
  }
});
