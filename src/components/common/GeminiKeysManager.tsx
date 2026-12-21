import React, { useState, useEffect } from 'react';
import {
  KeyRound, Plus, Trash2, CheckCircle2, AlertTriangle, RefreshCw,
  Eye, EyeOff, Sparkles, Power
} from 'lucide-react';
import { IconButton } from './IconButton';
import {
  getGeminiApiKeys,
  saveGeminiApiKeys,
  resetGeminiKeyCooldown,
  testGeminiApiKey,
  syncGeminiKeysFromSupabase,
  type GeminiApiKeyEntry
} from '../../lib/gemini';
import { showToast } from './toastBus';

export default function GeminiKeysManager() {
  const [keys, setKeys] = useState<GeminiApiKeyEntry[]>(() => getGeminiApiKeys());
  const [newLabel, setNewLabel] = useState('');
  const [newKey, setNewKey] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setSyncing(true);
    syncGeminiKeysFromSupabase()
      .then(loaded => {
        if (loaded.length > 0) setKeys(loaded);
      })
      .finally(() => setSyncing(false));
  }, []);

  const persist = async (next: GeminiApiKeyEntry[]) => {
    setKeys(next);
    await saveGeminiApiKeys(next);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newKey.trim();
    if (!cleaned) return;
    if (keys.some(k => k.key === cleaned)) {
      showToast('API Key tersebut sudah ada dalam daftar.', 'info');
      return;
    }
    const entry: GeminiApiKeyEntry = {
      id: `gkey_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: newLabel.trim() || `Kunci Gemini #${keys.length + 1}`,
      key: cleaned,
      active: true,
      usageCount: 0
    };
    await persist([...keys, entry]);
    setNewLabel('');
    setNewKey('');
    showToast('API Key Gemini berhasil ditambahkan ke pool rotasi otomatis.', 'success');
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus API Key Gemini ini dari daftar?')) return;
    await persist(keys.filter(k => k.id !== id));
    showToast('API Key dihapus.', 'success');
  };

  const handleToggleActive = async (id: string) => {
    await persist(keys.map(k => (k.id === id ? { ...k, active: !k.active } : k)));
  };

  const handleResetCooldown = async (id: string) => {
    resetGeminiKeyCooldown(id);
    const updated = getGeminiApiKeys();
    setKeys(updated);
    showToast('Status cooldown kuota berhasil direset.', 'success');
  };

  const handleTest = async (entry: GeminiApiKeyEntry) => {
    setTestingId(entry.id);
    try {
      const ok = await testGeminiApiKey(entry.key);
      if (ok.ok) {
        showToast(`API Key "${entry.label}" aktif dan siap digunakan!`, 'success');
        resetGeminiKeyCooldown(entry.id);
        setKeys(getGeminiApiKeys());
      } else {
        showToast(`Gagal tes "${entry.label}": ${ok.error}`, 'error');
      }
    } finally {
      setTestingId(null);
    }
  };

  const maskKey = (k: string) => {
    if (k.length <= 12) return '••••••••••••';
    return `${k.slice(0, 6)}••••••••${k.slice(-4)}`;
  };

  const now = Date.now();

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Manajemen Multi API Key Gemini AI (Auto-Failover Kuota)
            </h3>
            <p className="text-[11px] text-slate-500">
              Tambahkan beberapa API Key Gemini. Jika kuota satu key habis (429 / Quota Exceeded), sistem otomatis beralih ke key berikutnya saat pembuatan raport, OCR, maupun pesan AI.
            </p>
          </div>
        </div>
        {syncing && <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />}
      </div>

      {/* Form Tambah API Key */}
      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-[1fr_1.6fr_auto] gap-2 items-center">
        <input
          type="text"
          value={newLabel}
          onChange={e => setNewLabel(e.target.value)}
          placeholder="Label (cth: Akun Google #1)"
          className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs font-semibold"
        />
        <input
          type="password"
          required
          value={newKey}
          onChange={e => setNewKey(e.target.value)}
          placeholder="Tempel Gemini API Key (AIza...)"
          className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none text-xs font-mono"
        />
        <IconButton
          type="submit"
          icon={<Plus className="w-4 h-4" />}
          label="Tambah API Key Gemini"
          variant="emerald"
          size="md"
        />
      </form>

      {/* Daftar Pool API Keys */}
      {keys.length === 0 ? (
        <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
          Belum ada API Key Gemini tersimpan. Tambahkan minimal 1 (disarankan 2–5 key) agar pembuatan raport AI tidak terhenti saat kuota habis.
        </div>
      ) : (
        <div className="space-y-2">
          {keys.map((entry, idx) => {
            const isCooldown = Boolean(entry.quotaExhaustedUntil && entry.quotaExhaustedUntil > now);
            const isRevealed = Boolean(revealedIds[entry.id]);
            return (
              <div
                key={entry.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                  !entry.active
                    ? 'bg-slate-50 border-slate-200 opacity-65'
                    : isCooldown
                    ? 'bg-amber-50/70 border-amber-200'
                    : 'bg-emerald-50/30 border-emerald-200/80'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-slate-800 text-white">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 truncate">
                      {entry.label}
                    </span>
                    {!entry.active ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                        Nonaktif
                      </span>
                    ) : isCooldown ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Kuota Penuh (Cooldown)
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Siap Pakai
                      </span>
                    )}
                    <span className="text-[10px] text-slate-500 font-semibold">
                      • Dipakai {entry.usageCount || 0}x
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600 break-all">
                    {isRevealed ? entry.key : maskKey(entry.key)}
                  </div>
                  {entry.lastError && (
                    <p className="text-[10px] text-rose-600 truncate" title={entry.lastError}>
                      Catatan terakhir: {entry.lastError}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    onClick={() => setRevealedIds(p => ({ ...p, [entry.id]: !p[entry.id] }))}
                    icon={isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    label={isRevealed ? 'Sembunyikan Key' : 'Tampilkan Key'}
                    variant="gray"
                    size="sm"
                  />
                  <IconButton
                    onClick={() => handleTest(entry)}
                    disabled={testingId === entry.id}
                    icon={<KeyRound className={`w-3.5 h-3.5 ${testingId === entry.id ? 'animate-spin' : ''}`} />}
                    label="Uji Koneksi API Key"
                    variant="sky"
                    size="sm"
                  />
                  {isCooldown && (
                    <IconButton
                      onClick={() => handleResetCooldown(entry.id)}
                      icon={<RefreshCw className="w-3.5 h-3.5" />}
                      label="Reset Status Kuota Cooldown"
                      variant="amber"
                      size="sm"
                    />
                  )}
                  <IconButton
                    onClick={() => handleToggleActive(entry.id)}
                    icon={<Power className="w-3.5 h-3.5" />}
                    label={entry.active ? 'Nonaktifkan Key' : 'Aktifkan Key'}
                    variant={entry.active ? 'emerald' : 'gray'}
                    size="sm"
                  />
                  <IconButton
                    onClick={() => handleDelete(entry.id)}
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    label="Hapus API Key"
                    variant="rose"
                    size="sm"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
