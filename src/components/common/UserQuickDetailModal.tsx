import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { 
  X, UserCheck, Phone, Mail, 
  MessageSquare, Edit3, Loader2, UserX
} from 'lucide-react';
import { IconButton } from './IconButton';
import { formatWhatsAppUrl } from '../../utils/phoneFormat';
import { useDraggableModal } from '../../hooks/useDraggableModal';
import { quotePostgrestValue } from '../../utils/security';

interface Props {
  userEmailOrName: string | null;
  teacherCode?: string | null;
  isOpen: boolean;
  onClose: () => void;
  onEditUser?: (user: any) => void;
}

export default function UserQuickDetailModal({
  userEmailOrName,
  teacherCode,
  isOpen,
  onClose,
  onEditUser
}: Props) {
  const [userData, setUserData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const { handleProps, modalStyle } = useDraggableModal(isOpen);

  useEffect(() => {
    if (!isOpen || (!userEmailOrName && !teacherCode)) {
      setUserData(null);
      return;
    }

    let isMounted = true;
    async function loadUser() {
      setLoading(true);
      try {
        let user: any = null;

        // Cari di tabel pengguna
        if (userEmailOrName) {
          const quotedQuery = quotePostgrestValue(`%${userEmailOrName.trim()}%`);
          const { data } = await supabase
            .from('pengguna')
            .select('*, master_role(nama_role)')
            .or(`email.ilike.${quotedQuery},nama_lengkap.ilike.${quotedQuery}`)
            .limit(1)
            .maybeSingle();

          if (data) user = data;
        }

        // Jika belum ketemu dan ada teacherCode, cari di master_guru
        if (!user && teacherCode) {
          const { data: gData } = await supabase
            .from('master_guru')
            .select('*')
            .eq('kode', teacherCode)
            .maybeSingle();

          if (gData) {
            user = {
              nama_lengkap: gData.nama_guru,
              email: `guru.${gData.kode.toLowerCase()}@daruttauhid.sch.id`,
              phone: gData.kontak_wa,
              master_role: { nama_role: 'Guru Mapel' },
              status_akun: 'Aktif',
              isGuruOnly: true,
              kode: gData.kode,
              hari_mengajar: gData.hari_mengajar,
              waktu_mengajar: gData.waktu_mengajar
            };
          }
        }

        // Cari juga di manage_users jika belum ketemu
        if (!user && userEmailOrName) {
          const quotedQuery = quotePostgrestValue(`%${userEmailOrName.trim()}%`);
          const { data: muData } = await supabase
            .from('manage_users')
            .select('*')
            .or(`email.ilike.${quotedQuery},nickname.ilike.${quotedQuery}`)
            .limit(1)
            .maybeSingle();

          if (muData) {
            user = {
              nama_lengkap: muData.nickname || muData.email,
              email: muData.email,
              phone: muData.phone,
              master_role: { nama_role: muData.role === 'admin' ? 'Super Admin' : muData.role === 'bendahara' ? 'Bendahara' : 'Staff' },
              status_akun: 'Aktif'
            };
          }
        }

        if (isMounted) setUserData(user);
      } catch (e) {
        console.warn('Gagal memuat detail user:', e);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadUser();
    return () => { isMounted = false; };
  }, [isOpen, userEmailOrName, teacherCode]);

  if (!isOpen || (!userEmailOrName && !teacherCode)) return null;

  const phone = userData?.phone || userData?.kontak_wa || '';
  const waUrl = phone ? formatWhatsAppUrl(phone) : '';

  return (
    <div className="ui-overlay" onClick={onClose}>
      <div 
        style={modalStyle}
        className="ui-modal max-w-md w-full"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Draggable */}
        <div 
          {...handleProps}
          className="ui-modal-header cursor-move select-none"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                Profil Pengguna &amp; Ustadz
              </span>
              <h3 className="text-base font-extrabold text-slate-900 mt-0.5 truncate font-display">
                {userData?.nama_lengkap || userEmailOrName || 'Detail Pengguna'}
              </h3>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            tooltip={true}
            size="sm"
          />
        </div>

        {/* Content Body */}
        <div className="ui-modal-body space-y-4 text-sm">
          {loading ? (
            <div className="ui-empty" role="status">
              <Loader2 className="w-6 h-6 text-emerald-600 animate-spin" />
              <p className="text-sm font-medium text-slate-600">Memuat data pengguna...</p>
            </div>
          ) : !userData ? (
            <div className="ui-empty">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <UserX className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-700">Akun belum terdaftar</p>
              <p className="text-xs text-slate-500">Pengguna ini belum memiliki akun di Santriva.</p>
            </div>
          ) : (
            <>
              {/* Role & Status Badge */}
              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-bold text-emerald-700 block mb-0.5">Hak Akses / Role</span>
                  <span className="font-extrabold text-emerald-950 text-sm">
                    {userData.master_role?.nama_role || userData.usulan_role || 'Staff / Guru Mapel'}
                  </span>
                </div>
                <span className="ui-badge ui-badge-emerald shrink-0">
                  {userData.status_akun || 'Aktif'}
                </span>
              </div>

              {/* Data Email & Telepon */}
              <div className="space-y-2.5 p-3.5 bg-slate-50 rounded-2xl border border-slate-200/80">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    Email Akun
                  </span>
                  <span className="font-mono text-slate-800 text-xs truncate max-w-[200px]" title={userData.email || '-'}>
                    {userData.email || '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    No. WhatsApp
                  </span>
                  <span className="font-mono text-slate-900 text-xs font-bold">{phone || '-'}</span>
                </div>
              </div>

              {/* Jadwal Ketersediaan jika Guru */}
              {userData.hari_mengajar && (
                <div className="p-3.5 bg-amber-50/60 rounded-2xl border border-amber-200/70 space-y-1">
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">
                    Ketersediaan Mengajar
                  </span>
                  <p className="text-xs font-semibold text-slate-800">
                    Hari: <strong>{userData.hari_mengajar}</strong>
                  </p>
                  <p className="text-xs font-semibold text-slate-800">
                    Jam: <strong>{userData.waktu_mengajar || 'FULL'}</strong>
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Kirim Pesan WhatsApp"
                    aria-label="Kirim Pesan WhatsApp"
                    className="inline-flex items-center justify-center rounded-xl min-h-[42px] min-w-[42px] sm:min-h-[38px] sm:min-w-[38px] p-2.5 bg-[#16A34A] hover:bg-[#15803D] text-white font-bold shadow-xs hover:shadow-md hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all shrink-0"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </a>
                ) : null}

                {onEditUser && (
                  <IconButton
                    onClick={() => {
                      onEditUser(userData);
                      onClose();
                    }}
                    icon={<Edit3 className="w-4 h-4" />}
                    label="Edit Pengguna"
                    variant="emerald"
                    size="md"
                  />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
