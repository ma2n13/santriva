import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { supabase } from '../../lib/supabase';
import { getLocalRaportRecords, hydrateRaportRecord } from '../../services/raportService';
import { syncSemesterConfigFromRemote } from '../../services/academicSettingsService';
import { RaportPdfPrintView } from './RaportPdfPrintView';
import type { RaportSemesterRecord } from '../../types/raport';

/**
 * Halaman publik untuk membuka tautan / QR Code PDF Raport Semester Santri
 * URL: /raport/pdf/:raportId
 */
export default function PublicRaportPdfPage() {
  const { raportId } = useParams<{ raportId: string }>();
  const navigate = useNavigate();
  const [raport, setRaport] = useState<RaportSemesterRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadRaport() {
      if (!raportId) {
        setLoading(false);
        return;
      }
      const decodedId = decodeURIComponent(raportId);
      const attachKodeUnikIfMissing = async (rec: RaportSemesterRecord | null): Promise<RaportSemesterRecord | null> => {
        if (!rec || rec.kode_unik || !rec.santri_id) return rec;
        try {
          const { data: santriRow } = await supabase
            .from('santri')
            .select('kode_unik')
            .eq('id', rec.santri_id)
            .maybeSingle();
          if (santriRow?.kode_unik) {
            return { ...rec, kode_unik: santriRow.kode_unik };
          }
        } catch {
          // abaikan
        }
        return rec;
      };

      try {
        // 1. Prioritaskan RPC publik get_public_raport_pdf (aman untuk wali santri / tamu anon via QR)
        const { data: rpcData, error: rpcErr } = await supabase.rpc('get_public_raport_pdf', {
          p_raport_id: decodedId
        });

        if (!rpcErr && rpcData && (rpcData as any).raport && active) {
          const payload = rpcData as {
            raport: Partial<RaportSemesterRecord>;
            santri?: { kode_unik?: string; nama_lengkap?: string; nis?: string; nisn?: string } | null;
          };
          const hydrated = hydrateRaportRecord({
            ...payload.raport,
            kode_unik: payload.raport.kode_unik || payload.santri?.kode_unik || null,
            nis: payload.raport.nis || payload.santri?.nis || null,
            nisn: payload.raport.nisn || payload.santri?.nisn || null
          });
          if (hydrated.tahun_ajaran && hydrated.semester) {
            await syncSemesterConfigFromRemote(hydrated.tahun_ajaran, hydrated.semester).catch(() => {});
          }
          if (active) {
            setRaport(hydrated);
            setLoading(false);
          }
          return;
        }
      } catch {
        // lanjut ke fallback query langsung
      }

      try {
        // 2. Fallback: ambil dari Supabase raport_semester (untuk staf yang login)
        const { data, error } = await supabase
          .from('raport_semester')
          .select('*')
          .eq('id', decodedId)
          .maybeSingle();

        if (!error && data && active) {
          const enriched = await attachKodeUnikIfMissing(hydrateRaportRecord(data as RaportSemesterRecord));
          if (enriched?.tahun_ajaran && enriched?.semester) {
            await syncSemesterConfigFromRemote(enriched.tahun_ajaran, enriched.semester).catch(() => {});
          }
          if (active) {
            setRaport(enriched);
            setLoading(false);
          }
          return;
        }
      } catch {
        // fallback ke lokal
      }

      // 3. Fallback ke localStorage
      const localMap = getLocalRaportRecords();
      const rawLocal = localMap[decodedId] || null;
      const enrichedLocal = await attachKodeUnikIfMissing(rawLocal ? hydrateRaportRecord(rawLocal) : null);
      if (active) {
        setRaport(enrichedLocal);
        setLoading(false);
      }
    }
    loadRaport();
    return () => { active = false; };
  }, [raportId]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas gap-3 p-6">
        <div className="w-9 h-9 border-4 border-emerald-200 border-t-emerald-800 rounded-full animate-spin" />
        <p className="text-sm font-bold text-emerald-950">Memuat dokumen Raport Semester...</p>
      </div>
    );
  }

  if (!raport) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas p-6">
        <div className="max-w-md w-full ui-card p-6 sm:p-8 text-center space-y-3">
          <AlertCircle className="w-11 h-11 text-amber-500 mx-auto" />
          <h2 className="text-lg font-black text-slate-900 font-display">Dokumen Raport Tidak Ditemukan</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Pastikan tautan atau QR Code raport yang Anda pindai valid dan data raport telah tersimpan ke server Santriva.
          </p>
          <div className="pt-2 flex justify-center">
            <IconButton
              icon={<ArrowLeft className="w-4 h-4" />}
              label="Kembali ke Beranda Santriva"
              variant="emerald"
              size="md"
              onClick={() => navigate('/')}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <RaportPdfPrintView
      raport={raport}
      onBack={() => {
        if (window.history.length > 1) navigate(-1);
        else navigate('/');
      }}
    />
  );
}
