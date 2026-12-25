import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { 
  X, User, Tag, MessageSquare, ExternalLink 
} from 'lucide-react';
import { IconButton } from './IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatSantriStatus } from '../../utils/statusFormat';
import { formatWhatsAppUrl } from '../../utils/phoneFormat';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { formatSingleTagLabel, cleanSantriTagString } from '../../services/labelService';

interface Props {
  santriId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToBukuInduk?: (santriId: string) => void;
}

export default function SantriQuickDetailModal({
  santriId,
  isOpen,
  onClose,
  onNavigateToBukuInduk
}: Props) {
  const [santri, setSantri] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  useEffect(() => {
    if (!isOpen || !santriId) {
      setSantri(null);
      return;
    }

    let isMounted = true;
    async function loadDetail() {
      setLoading(true);
      try {
        const { data } = await supabase
          .from('santri')
          .select('*')
          .eq('id', santriId)
          .maybeSingle();

        if (isMounted) {
          setSantri(data);
        }
      } catch (e) {
        console.warn('Gagal memuat detail santri:', e);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadDetail();
    return () => { isMounted = false; };
  }, [isOpen, santriId]);

  if (!isOpen || !santriId) return null;

  const waUrl = santri?.no_hp || santri?.no_wa
    ? formatWhatsAppUrl(santri.no_hp || santri.no_wa, `Assalamu'alaikum, terkait santri ${santri?.nama_lengkap || ''}`)
    : '';

  return (
    <div className="ui-overlay" onClick={onClose}>
      <div 
        style={modalStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Detail singkat santri"
        className="ui-modal max-w-md w-full"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Draggable */}
        <div 
          {...handleProps}
          className="bg-gradient-to-r from-emerald-900 to-emerald-800 text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 cursor-move select-none shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 flex items-center justify-center shadow-soft shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200 bg-amber-400/20 px-2 py-0.5 rounded-md">
                Buku Induk Santri
              </span>
              <h3 className="text-base font-extrabold text-white mt-0.5 truncate font-display">
                {santri ? formatSantriName(santri.nama_lengkap) : 'Detail Santri'}
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            tooltip={true}
            className="text-white hover:text-amber-300 hover:bg-white/10"
            size="sm"
          />
        </div>

        {/* Content Body */}
        <div className="ui-modal-body space-y-3.5 text-sm">
          {loading ? (
            <div className="py-10 flex flex-col items-center gap-3 text-center text-slate-500">
              <div className="w-8 h-8 rounded-full border-2 border-emerald-200 border-t-emerald-600 animate-spin" />
              <p className="text-sm">Memuat data santri...</p>
            </div>
          ) : !santri ? (
            <div className="py-10 flex flex-col items-center gap-2 text-center text-slate-500">
              <User className="w-8 h-8 text-slate-300" />
              <p className="text-sm">Data santri tidak ditemukan.</p>
            </div>
          ) : (
            <>
              {/* Badge Identitas Utama */}
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/70 rounded-2xl flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[11px] uppercase tracking-wide font-semibold text-emerald-800 block">NIS / Kode Unik</span>
                  <span className="font-mono font-bold text-slate-900 text-sm break-all tabular-nums">
                    {santri.nis || santri.kode_unik || '-'}
                  </span>
                </div>
                <span className="ui-badge ui-badge-emerald shrink-0">
                  {formatSantriStatus(santri.status)}
                </span>
              </div>

              {/* Data Detail Kelas & Asrama */}
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block mb-0.5">Kelas</span>
                  <span className="font-semibold text-slate-900 text-sm">
                    {santri.kelas ? (/^kelas\s+/i.test(santri.kelas) ? santri.kelas : `Kelas ${santri.kelas}`) : 'Belum Ditentukan'}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/70">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block mb-0.5">Asrama / Kamar</span>
                  <span className="font-semibold text-slate-900 text-sm">
                    {santri.asrama ? cleanSantriTagString(santri.asrama) : '-'}
                  </span>
                </div>
              </div>

              {/* Label & Tagging Santri */}
              {santri.tag && (
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200/70">
                  <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wide mb-1.5 flex items-center gap-1">
                    <Tag className="w-3 h-3 text-amber-700" />
                    Label / Kelas Santri:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {santri.tag.split(',').map((t: string) => formatSingleTagLabel(t)).filter(Boolean).map((t: string, idx: number) => (
                      <span key={idx} className="px-2 py-0.5 rounded-md bg-white border border-amber-200 text-amber-900 font-semibold text-xs">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Kontak Wali & Telepon */}
              <div className="space-y-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200/70">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Wali Santri</span>
                  <span className="font-semibold text-slate-900 text-right">{santri.nama_ayah || santri.nama_wali || '-'}</span>
                </div>
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">No. WhatsApp / HP</span>
                  <span className="font-mono text-slate-800 font-semibold tabular-nums">{santri.no_hp || santri.no_wa || '-'}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="ui-modal-footer !justify-between">
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="gray"
            size="md"
          />
          <div className="flex items-center gap-2">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                title="Kirim WhatsApp ke Wali"
                aria-label="Kirim WhatsApp ke Wali"
                className="inline-flex items-center justify-center rounded-xl min-h-[42px] min-w-[42px] sm:min-h-[38px] sm:min-w-[38px] p-2.5 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold shadow-xs hover:shadow-md hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all shrink-0"
              >
                <MessageSquare className="w-4 h-4" />
              </a>
            )}
            {santri && onNavigateToBukuInduk && (
              <IconButton
                onClick={() => {
                  onNavigateToBukuInduk(santri.id);
                  onClose();
                }}
                icon={<ExternalLink className="w-4 h-4" />}
                label="Buka di Buku Induk"
                variant="emerald"
                size="md"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
