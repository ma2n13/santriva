import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabase } from './supabase';
import type { Santri } from '../types';

export const GEMINI_DEFAULT_MODEL = 'gemini-2.5-flash';

export const GEMINI_VISION_FALLBACK_MODELS = [
  GEMINI_DEFAULT_MODEL,
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-flash-latest'
] as const;

async function discoverAvailableFlashModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list: Array<{ name?: string; supportedGenerationMethods?: string[] }> = Array.isArray(data?.models)
      ? data.models
      : [];
    const valid = list
      .filter(
        m =>
          typeof m.name === 'string' &&
          m.name.includes('gemini') &&
          !m.name.includes('embedding') &&
          !m.name.includes('tts') &&
          !m.name.includes('image-generation') &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent')
      )
      .map(m => String(m.name).replace(/^models\//, ''));
    // Prioritaskan model flash terbaru (2.5 / 3 / latest)
    valid.sort((a, b) => {
      const score = (n: string) =>
        (n.includes('flash') ? 10 : 0) +
        (n.includes('2.5') ? 6 : n.includes('3') ? 5 : n.includes('2.0') ? 3 : 0) -
        (n.includes('exp') || n.includes('preview') ? 1 : 0);
      return score(b) - score(a);
    });
    return valid.slice(0, 4);
  } catch {
    return [];
  }
}

/**
 * Menjalankan permintaan Gemini Vision/Multimodal dengan:
 * 1. Sinkronisasi otomatis pool API Key dari Supabase bila belum ada di perangkat ini
 * 2. Rotasi otomatis antar API Key (failover) bila terjadi error 429/kuota/401/403
 * 3. Fallback antar model aktif (tanpa gemini-1.5-flash yang sudah 404) + penemuan model dinamis ListModels
 */
export async function runGeminiVisionWithFallback(
  contents: Array<string | { inlineData: { data: string; mimeType: string } }>,
  options?: { preferredApiKey?: string; jsonMode?: boolean }
): Promise<{ text: string; modelName: string }> {
  if (!options?.preferredApiKey && !getGeminiApiKey()) {
    await syncGeminiKeysFromSupabase();
  }

  return runWithGeminiFailover(
    async (genAI, activeKey) => {
      let primaryErr: unknown = null;
      let sawOnly404 = true;

      const tryModels = async (modelNames: readonly string[]) => {
        for (const modelName of modelNames) {
          try {
            const model = genAI.getGenerativeModel({
              model: modelName,
              ...(options?.jsonMode
                ? { generationConfig: { responseMimeType: 'application/json', temperature: 0.1 } }
                : {})
            });
            const res = await model.generateContent(contents as any);
            const txt = res.response.text();
            if (txt) return { text: txt, modelName };
          } catch (err) {
            const msg = String((err as any)?.message || err).toLowerCase();
            const isAuthErr =
              msg.includes('api_key_invalid') ||
              msg.includes('api key not valid') ||
              msg.includes('401') ||
              msg.includes('403') ||
              msg.includes('permission_denied') ||
              msg.includes('leaked');
            if (isAuthErr) {
              // Segera lempar agar runWithGeminiFailover langsung berpindah ke API Key berikutnya
              throw err;
            }
            const is404 = msg.includes('404') || msg.includes('not found') || msg.includes('is not supported');
            if (!is404) {
              sawOnly404 = false;
              if (!primaryErr) primaryErr = err;
            } else if (!primaryErr) {
              primaryErr = err;
            }
          }
        }
        return null;
      };

      const firstPass = await tryModels(GEMINI_VISION_FALLBACK_MODELS);
      if (firstPass) return firstPass;

      // Jika seluruh model statis mengembalikan 404, cari model aktif langsung dari ListModels API
      if (sawOnly404) {
        const discovered = (await discoverAvailableFlashModels(activeKey)).filter(
          m => !(GEMINI_VISION_FALLBACK_MODELS as readonly string[]).includes(m)
        );
        if (discovered.length > 0) {
          const secondPass = await tryModels(discovered);
          if (secondPass) return secondPass;
        }
      }

      throw primaryErr || new Error('Tidak ada model Gemini Vision yang merespons.');
    },
    { preferredApiKey: options?.preferredApiKey }
  );
}

const GEMINI_KEYS_STORAGE = 'santriva_gemini_api_keys_v2';
const LEGACY_GEMINI_KEY_STORAGE = 'santriva_gemini_api_key';
const QUOTA_COOLDOWN_MS = 60 * 60 * 1000; // 1 jam cooldown jika kuota habis

export interface GeminiApiKeyEntry {
  id: string;
  label: string;
  key: string;
  active: boolean;
  quotaExhaustedUntil?: number;
  lastError?: string;
  usageCount?: number;
}

export interface LaporanOptions {
  santri: Partial<Santri>;
  logs: any[];
  periode: string; // contoh: 'Oktober 2026'
  portalUrl: string;
  tone?: 'tarbiyah' | 'formal' | 'tegas';
  catatanTambahan?: string;
  apiKey?: string;
}

export function getGeminiApiKeys(): GeminiApiKeyEntry[] {
  const list: GeminiApiKeyEntry[] = [];
  try {
    const raw = localStorage.getItem(GEMINI_KEYS_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((item: any) => {
          if (item && typeof item.key === 'string' && item.key.trim()) {
            list.push({
              id: String(item.id || `gkey_${Math.random().toString(36).slice(2, 8)}`),
              label: String(item.label || 'Gemini Key'),
              key: item.key.trim(),
              active: item.active !== false,
              quotaExhaustedUntil: typeof item.quotaExhaustedUntil === 'number' ? item.quotaExhaustedUntil : undefined,
              lastError: item.lastError ? String(item.lastError) : undefined,
              usageCount: typeof item.usageCount === 'number' ? item.usageCount : 0
            });
          }
        });
      }
    }
  } catch {
    // ignore storage parse error
  }

  // Migrasi otomatis dari legacy single key jika pool masih kosong
  const legacyKey = (localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE) || '').trim();
  if (legacyKey && !list.some(k => k.key === legacyKey)) {
    list.push({
      id: 'gkey_legacy',
      label: 'API Key Utama (Lokal)',
      key: legacyKey,
      active: true,
      usageCount: 0
    });
  }

  const envKey = String(import.meta.env.VITE_GEMINI_API_KEY || '').trim();
  if (envKey && !list.some(k => k.key === envKey)) {
    list.push({
      id: 'gkey_env',
      label: 'API Key Environment (.env)',
      key: envKey,
      active: true,
      usageCount: 0
    });
  }

  return list;
}

export async function saveGeminiApiKeys(entries: GeminiApiKeyEntry[]): Promise<void> {
  const cleaned = entries.filter(e => e.key && e.key.trim());
  try {
    localStorage.setItem(GEMINI_KEYS_STORAGE, JSON.stringify(cleaned));
    if (cleaned.length > 0) {
      localStorage.setItem(LEGACY_GEMINI_KEY_STORAGE, cleaned[0].key.trim());
    } else {
      localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
    }
  } catch {
    // ignore
  }

  // Sinkronkan opsional ke Supabase app_settings agar dapat digunakan lintas perangkat admin/wali kelas
  try {
    await supabase.from('app_settings').upsert(
      [
        {
          setting_key: 'gemini_api_keys',
          setting_value: cleaned,
          updated_at: new Date().toISOString()
        }
      ],
      { onConflict: 'setting_key' }
    );
  } catch {
    // Tabel app_settings bersifat opsional; lokal tetap tersimpan
  }
}

export async function syncGeminiKeysFromSupabase(): Promise<GeminiApiKeyEntry[]> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'gemini_api_keys')
      .maybeSingle();
    if (!error && Array.isArray(data?.setting_value) && data.setting_value.length > 0) {
      localStorage.setItem(GEMINI_KEYS_STORAGE, JSON.stringify(data.setting_value));
      return getGeminiApiKeys();
    }
  } catch {
    // ignore
  }
  return getGeminiApiKeys();
}

export function resetGeminiKeyCooldown(id: string): void {
  const keys = getGeminiApiKeys();
  const next = keys.map(k =>
    k.id === id ? { ...k, quotaExhaustedUntil: undefined, lastError: undefined } : k
  );
  try {
    localStorage.setItem(GEMINI_KEYS_STORAGE, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function isQuotaOrAuthError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('exceeded') ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('403') ||
    msg.includes('401')
  );
}

/**
 * Mengambil API Key Gemini aktif terbaik yang belum habis kuotanya
 */
export function getGeminiApiKey(): string {
  const now = Date.now();
  const keys = getGeminiApiKeys().filter(k => k.active);
  const ready = keys.find(k => !k.quotaExhaustedUntil || k.quotaExhaustedUntil <= now);
  if (ready) return ready.key;
  if (keys.length > 0) return keys[0].key;
  return import.meta.env.VITE_GEMINI_API_KEY || localStorage.getItem(LEGACY_GEMINI_KEY_STORAGE) || '';
}

export function hasAnyGeminiApiKey(): boolean {
  return Boolean(getGeminiApiKey());
}

/**
 * Menyimpan API Key Gemini ke LocalStorage pengguna (kompatibilitas mundur + menambah ke pool)
 */
export function setGeminiApiKey(key: string): void {
  const cleaned = (key || '').trim();
  if (cleaned) {
    localStorage.setItem(LEGACY_GEMINI_KEY_STORAGE, cleaned);
    const existing = getGeminiApiKeys();
    if (!existing.some(k => k.key === cleaned)) {
      const next: GeminiApiKeyEntry[] = [
        {
          id: `gkey_${Date.now()}`,
          label: `Gemini Key #${existing.length + 1}`,
          key: cleaned,
          active: true,
          usageCount: 0
        },
        ...existing
      ];
      try {
        localStorage.setItem(GEMINI_KEYS_STORAGE, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  } else {
    localStorage.removeItem(LEGACY_GEMINI_KEY_STORAGE);
  }
}

/**
 * Menjalankan operasi Gemini AI dengan rotasi otomatis antar semua API Key yang tersedia.
 * Jika 1 API Key kehabisan kuota (429 / RESOURCE_EXHAUSTED), langsung berpindah ke API Key berikutnya.
 */
export async function runWithGeminiFailover<T>(
  task: (genAI: GoogleGenerativeAI, apiKey: string) => Promise<T>,
  options?: { preferredApiKey?: string }
): Promise<T> {
  const now = Date.now();
  const stored = getGeminiApiKeys();
  const activeKeys = stored.filter(k => k.active);
  const readyKeys = activeKeys.filter(k => !k.quotaExhaustedUntil || k.quotaExhaustedUntil <= now);
  const cooldownKeys = activeKeys.filter(k => k.quotaExhaustedUntil && k.quotaExhaustedUntil > now);

  const orderedPool: string[] = [];
  const pushUnique = (k?: string) => {
    const trimmed = (k || '').trim();
    if (trimmed && !orderedPool.includes(trimmed)) orderedPool.push(trimmed);
  };

  pushUnique(options?.preferredApiKey);
  readyKeys.forEach(k => pushUnique(k.key));
  cooldownKeys.forEach(k => pushUnique(k.key));

  if (orderedPool.length === 0) {
    throw new Error('Belum ada API Key Gemini AI yang dikonfigurasi.');
  }

  let lastErr: unknown = null;
  const updatedPool = [...stored];

  for (const candidateKey of orderedPool) {
    try {
      const genAI = new GoogleGenerativeAI(candidateKey);
      const result = await task(genAI, candidateKey);

      const idx = updatedPool.findIndex(e => e.key === candidateKey);
      if (idx >= 0) {
        updatedPool[idx] = {
          ...updatedPool[idx],
          quotaExhaustedUntil: undefined,
          lastError: undefined,
          usageCount: (updatedPool[idx].usageCount || 0) + 1
        };
        try {
          localStorage.setItem(GEMINI_KEYS_STORAGE, JSON.stringify(updatedPool));
        } catch {
          // ignore
        }
      }
      return result;
    } catch (err) {
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const idx = updatedPool.findIndex(e => e.key === candidateKey);
      if (isQuotaOrAuthError(err)) {
        if (idx >= 0) {
          updatedPool[idx] = {
            ...updatedPool[idx],
            quotaExhaustedUntil: Date.now() + QUOTA_COOLDOWN_MS,
            lastError: errMsg.slice(0, 160)
          };
          try {
            localStorage.setItem(GEMINI_KEYS_STORAGE, JSON.stringify(updatedPool));
          } catch {
            // ignore
          }
        }
        console.warn(`[Gemini Failover] Key bermasalah/kuota habis, beralih ke key berikutnya... (${errMsg})`);
        continue;
      }
      // Error non-kuota (mis. format prompt atau jaringan putus): lempar langsung
      throw err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Semua API Key Gemini sedang kehabisan kuota atau tidak valid.');
}

export async function testGeminiApiKey(apiKey: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const genAI = new GoogleGenerativeAI(apiKey.trim());
    const model = genAI.getGenerativeModel({ model: GEMINI_DEFAULT_MODEL });
    const res = await model.generateContent('Balas singkat: OK');
    const text = res.response.text();
    return { ok: Boolean(text) };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err) };
  }
}

/**
 * Generator Pesan Cerdas Berbasis Template Dinamis
 * Digunakan sebagai fallback andal jika API key belum diisi atau kuota API habis
 */
export function generateTemplateLaporan({
  santri,
  logs,
  periode,
  portalUrl,
  tone = 'tarbiyah',
  catatanTambahan,
}: LaporanOptions): string {
  const namaSantri = santri.nama_lengkap || 'Ananda';
  const kelas = santri.kelas ? ` (Kelas ${santri.kelas})` : '';
  const asrama = santri.asrama ? ` - Asrama ${santri.asrama}` : '';
  const totalPelanggaran = logs.length;
  const belumDitakzir = logs.filter(l => l.status_tazir !== 'Sudah').length;

  let rincian: string;
  if (totalPelanggaran === 0) {
    rincian = `Alhamdulillah, selama periode *${periode}*, ananda tercatat *sangat disiplin* dan istiqamah tanpa catatan pelanggaran kegiatan pondok.`;
  } else {
    const jenisCount: Record<string, number> = {};
    logs.forEach(l => {
      const nama = l.master_jenis?.nama || l.jenis || 'Kegiatan Terjadwal';
      jenisCount[nama] = (jenisCount[nama] || 0) + 1;
    });

    const ringkasan = Object.entries(jenisCount)
      .map(([nama, count]) => `• ${nama}: ${count} kali`)
      .join('\n');

    const statusTakzirText = belumDitakzir > 0 
      ? `(${belumDitakzir} catatan takziran masih dalam proses penyelesaian)` 
      : '(seluruh takziran pembinaan telah dituntaskan)';

    rincian = `Catatan kedisiplinan ananda selama periode *${periode}* (Total: ${totalPelanggaran} catatan):\n${ringkasan}\n\nStatus: ${statusTakzirText}.`;
  }

  if (tone === 'tarbiyah') {
    return (
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
      `Kepada Yth. Bapak/Ibu Wali Santri dari ananda *${namaSantri}*${kelas}${asrama},\n\n` +
      `Semoga Bapak/Ibu sekeluarga senantiasa berada dalam lindungan, rahmat, dan keberkahan dari Allah SWT.\n\n` +
      `Kami dari Pengurus Pondok Pesantren Daruttauhid Al-'Alawiyyah Jepara bermaksud menyampaikan laporan berkala kedisiplinan dan absensi ananda:\n\n` +
      `${rincian}\n\n` +
      (catatanTambahan ? `Catatan Pengurus: "${catatanTambahan}"\n\n` : '') +
      `Bapak/Ibu dapat memantau profil lengkap, catatan prestasi, serta rincian kegiatan ananda melalui tautan portal resmi berikut:\n` +
      `${portalUrl}\n\n` +
      `Mari kita senantiasa bergandengan tangan dalam mendidik dan mendoakan ananda agar tumbuh menjadi pribadi yang berilmu, bertakwa, dan berakhlak karimah.\n\n` +
      `Jazakumullahu khairan katsiran atas kerja sama dan kepercayaannya.\n` +
      `Wassalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
      `_Pengurus Bidang Kedisiplinan & Kesantrian_\n` +
      `*Pondok Pesantren Daruttauhid Al-'Alawiyyah Jepara*`
    );
  }

  if (tone === 'tegas') {
    return (
      `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
      `Pemberitahuan resmi dari Pengurus PP. Daruttauhid Al-'Alawiyyah Jepara kepada Wali Santri ananda *${namaSantri}*${kelas}:\n\n` +
      `Perihal: *Laporan Evaluasi Kedisiplinan & Absensi Periode ${periode}*\n\n` +
      `${rincian}\n\n` +
      (catatanTambahan ? `Catatan Khusus Pengurus: "${catatanTambahan}"\n\n` : '') +
      `Rincian kalender kehadiran dapat diperiksa melalui tautan:\n` +
      `${portalUrl}\n\n` +
      `Mengingat pentingnya kepatuhan tata tertib dalam pembentukan adab santri, kami memohon perhatian khusus dan bimbingan dari Bapak/Ibu agar ananda lebih disiplin ke depannya.\n\n` +
      `Wassalamu'alaikum Warahmatullahi Wabarakatuh.\n\n` +
      `*Pengurus Kesantrian PP. Daruttauhid Jepara*`
    );
  }

  // Nada Formal / Baku
  return (
    `Assalamu'alaikum Wr. Wb.\n\n` +
    `Yth. Bapak/Ibu Wali Santri dari ananda *${namaSantri}*${kelas}${asrama}.\n\n` +
    `Disampaikan laporan rekapitulasi kedisiplinan santri untuk periode *${periode}* sebagai berikut:\n\n` +
    `${rincian}\n\n` +
    (catatanTambahan ? `Catatan Pengurus: "${catatanTambahan}"\n\n` : '') +
    `Tautan Buku Induk & Riwayat Absensi:\n` +
    `${portalUrl}\n\n` +
    `Demikian informasi ini disampaikan. Atas perhatian dan kerja samanya kami ucapkan terima kasih.\n\n` +
    `Wassalamu'alaikum Wr. Wb.\n\n` +
    `*SIM Santriva - PP. Daruttauhid Jepara*`
  );
}

/**
 * Generator Pesan Menggunakan Model Gemini AI
 */
export async function generateAiLaporan(options: LaporanOptions): Promise<string> {
  const apiKey = options.apiKey || getGeminiApiKey();

  // Jika belum ada API key, gunakan generator cerdas bawaan
  if (!apiKey) {
    return generateTemplateLaporan(options);
  }

  try {
    const totalPelanggaran = options.logs.length;
    const jenisCount: Record<string, number> = {};
    options.logs.forEach(l => {
      const nama = l.master_jenis?.nama || l.jenis || 'Kegiatan';
      jenisCount[nama] = (jenisCount[nama] || 0) + 1;
    });

    const prompt = `Anda adalah asisten cerdas pengurus Pondok Pesantren Daruttauhid Al-'Alawiyyah Jepara yang bertugas membuat pesan WhatsApp resmi kepada Wali Santri.
Tuliskan pesan WhatsApp yang sangat santun, beradab khas pesantren Ahlussunnah wal Jama'ah, penuh kasih sayang (tarbiyah), dan proporsional.

Data Santri:
- Nama Lengkap: ${options.santri.nama_lengkap || 'Ananda'}
- Kelas: ${options.santri.kelas || '-'}
- Asrama: ${options.santri.asrama || '-'}
- Periode Laporan: ${options.periode}
- Jumlah Pelanggaran: ${totalPelanggaran}
- Rincian Pelanggaran: ${totalPelanggaran === 0 ? 'Tidak ada (Sangat Disiplin)' : JSON.stringify(jenisCount)}
- Catatan Tambahan Pengurus: ${options.catatanTambahan || '-'}
- Tautan Portal Santri Resmi: ${options.portalUrl}
- Nada Pesan: ${options.tone || 'tarbiyah (penuh doa & kasih sayang)'}

Ketentuan Format Pesan:
1. Mulai dengan salam lengkap (Assalamu'alaikum Warahmatullahi Wabarakatuh).
2. Sapa Bapak/Ibu Wali Santri dari ananda dengan penuh hormat.
3. Apresiasi santri jika disiplin, atau sampaikan catatan kehadiran secara bijaksana dengan semangat mendidik tanpa menyinggung/menghakimi orang tua.
4. Cantumkan tautan portal santri agar orang tua dapat memverifikasi tanggal dan jenis kegiatan.
5. Jika ada catatan tambahan pengurus, masukkan secara luwes ke dalam konteks pesan.
6. Tutup dengan doa kebaikan untuk masa depan ananda, ucapan terima kasih, salam penutup, dan tanda tangan Pengurus PP Daruttauhid Al-'Alawiyyah Jepara.
7. Format teks menggunakan cetak tebal (*teks*) atau miring (_teks_) sesuai gaya WhatsApp.
8. Berikan HANYA teks isi pesan WhatsApp siap kirim tanpa penjelasan tambahan.`;

    const generatedText = await runWithGeminiFailover(
      async (genAI) => {
        const model = genAI.getGenerativeModel({ model: GEMINI_DEFAULT_MODEL });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        return response.text()?.trim() || '';
      },
      { preferredApiKey: options.apiKey }
    );

    if (generatedText) {
      return generatedText;
    }
    return generateTemplateLaporan(options);
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.warn("Gagal menghubungi Gemini AI, beralih ke template dinamis:", errMsg);
    return generateTemplateLaporan(options);
  }
}
