import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { supabase } from '../../lib/supabase';
import { getLocalRaportRecords } from '../../services/raportService';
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
        // 1. Coba ambil dari Supabase raport_semester terlebih dahulu
        const { data, error } = await supabase
          .from('raport_semester')
          .select('*')
          .eq('id', decodedId)
          .maybeSingle();

        if (!error && data && active) {
          const enriched = await attachKodeUnikIfMissing(data as RaportSemesterRecord);
          if (active) {
            setRaport(enriched);
            setLoading(false);
          }
          return;
        }
      } catch {
        // fallback ke lokal
      }

      // 2. Fallback ke localStorage
      const localMap = getLocalRaportRecords();
      const enrichedLocal = await attachKodeUnikIfMissing(localMap[decodedId] || null);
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
