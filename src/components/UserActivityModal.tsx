import React, { useEffect, useState } from 'react';
import { 
  X, History, Clock, Activity, RefreshCw 
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { fetchUserActivities, type UserActivityRecord } from '../services/activityService';
import { useModalA11y } from '../hooks/useModalA11y';

interface UserActivityModalProps {
  isOpen: boolean;
  user: any | null;
  onClose: () => void;
}

export const UserActivityModal: React.FC<UserActivityModalProps> = ({
  isOpen,
  user,
  onClose
}) => {
  const [activities, setActivities] = useState<UserActivityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const { dialogProps } = useModalA11y(isOpen, onClose);

  const loadActivities = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const records = await fetchUserActivities({
        id: user.id,
        email: user.email,
        nama_lengkap: user.nama_lengkap,
        nickname: user.nickname
      });
      setActivities(records);
    } catch (err) {
      console.error('Gagal memuat aktivitas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && user) {
      loadActivities();
    } else {
      setActivities([]);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const formatDateDisplay = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' WIB';
    } catch {
      return isoStr;
    }
  };

  const getBadgeStyle = (type: string) => {
    switch (type) {
      case 'absensi':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'takziran':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'perizinan':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'auth':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      default:
        return 'bg-amber-50 text-amber-800 border-amber-200';
    }
  };

  return (
    <div {...dialogProps} aria-label="40 Aktivitas Terakhir" className="ui-overlay z-[70]">
      <div className="ui-modal max-w-2xl w-full flex flex-col">
        
        {/* Modal Header */}
        <div className="px-5 py-4 sm:px-6 border-b border-slate-100 flex items-start justify-between gap-4 bg-white shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                  40 Aktivitas Terakhir
                </h3>
                <span className="ui-badge ui-badge-amber !text-[10px] !py-0">
                  {user.master_role?.nama_role || user.usulan_role || 'Staff'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                Pengguna: <strong className="text-slate-800 font-bold">{user.nama_lengkap}</strong> ({user.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <IconButton
              onClick={loadActivities}
              icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
              label="Segarkan"
              variant="ghost"
              size="sm"
              title="Segarkan Aktivitas"
              aria-label="Segarkan Aktivitas"
            />
            <IconButton
              onClick={onClose}
              icon={<X className="w-4 h-4" />}
              label="Tutup"
              variant="ghost"
              size="sm"
              title="Tutup Riwayat Aktivitas"
              aria-label="Tutup Riwayat Aktivitas"
            />
          </div>
        </div>

        {/* Modal Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3 bg-canvas">
          {loading ? (
            <div className="ui-empty" role="status">
              <RefreshCw className="animate-spin mb-1 w-7 h-7 text-emerald-700" />
              <p className="text-sm font-medium text-slate-600">
                Memuat riwayat aktivitas pengguna...
              </p>
            </div>
          ) : activities.length === 0 ? (
            <div className="ui-empty">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mb-1">
                <Activity className="w-7 h-7" />
              </div>
              <h4 className="font-bold text-slate-900 text-sm">Belum Ada Catatan Aktivitas</h4>
              <p className="text-xs text-slate-500 max-w-sm">
                Belum ditemukan catatan input absensi, takziran, atau perizinan pulang dari pengguna ini di sistem.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between pb-1">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Daftar Kronologis (Maksimal 40 Aktivitas)
                </span>
                <span className="ui-badge ui-badge-emerald">
                  {activities.length} Aktivitas Ditemukan
                </span>
              </div>

              <div className="divide-y divide-slate-100 bg-white rounded-2xl border border-slate-200/80 shadow-card overflow-hidden">
                {activities.map((act, index) => (
                  <div 
                    key={act.id || index}
                    className="p-3.5 sm:p-4 hover:bg-emerald-50/40 transition-colors flex items-start gap-3.5"
                  >
                    {/* Nomor Urut */}
                    <div className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center text-[11px] font-extrabold shrink-0 mt-0.5">
                      {index + 1}
                    </div>

                    {/* Informasi Aktivitas */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md border ${getBadgeStyle(act.type)}`}>
                            {act.badgeLabel || act.type}
                          </span>
                          <h5 className="font-bold text-sm text-slate-900">
                            {act.action}
                          </h5>
                        </div>

                        {/* Waktu / Kapan */}
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0 font-medium bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-100">
                          <Clock className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{formatDateDisplay(act.timestamp)}</span>
                        </div>
                      </div>

                      {/* Detail Apa yang dilakukan */}
                      <p className="text-xs text-slate-600 leading-relaxed break-words font-medium pl-0.5">
                        {act.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500 font-medium">
            Merekam kapan &amp; apa yang dilakukan tiap pengguna di database Santriva &amp; santri-app.
          </p>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup Jendela"
            variant="gray"
            size="md"
            title="Tutup Jendela Aktivitas"
            aria-label="Tutup Jendela Aktivitas"
          />
        </div>

      </div>
    </div>
  );
};

export default UserActivityModal;
