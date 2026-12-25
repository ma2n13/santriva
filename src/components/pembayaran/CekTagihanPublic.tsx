import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { supabase } from '../../lib/supabase';
import { Banknote, Wallet, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatDateShortID } from '../../utils/dateFormat';

const WhatsAppIcon = ({ size = 24, className = "" }: { size?: number; className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
  </svg>
);

export default function CekTagihanPublic() {
  const { kode_unik } = useParams<{ kode_unik: string }>();
  const [data, setData] = useState<any>(null);
  const [matchedBendahara, setMatchedBendahara] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPublicData = async () => {
      try {
        setLoading(true);
        if (!kode_unik) throw new Error('Kode unik tidak valid.');

        // 1. Coba cari di bayarSupabase santri
        let sData: any = null;
        const { data: sbSantri } = await bayarSupabase
          .from('santri')
          .select('*')
          .eq('kode_unik', kode_unik)
          .maybeSingle();

        if (sbSantri) {
          sData = {
            id: sbSantri.id,
            name: sbSantri.name,
            tag: sbSantri.tag,
            kode_unik: sbSantri.kode_unik,
            phone: sbSantri.phone
          };
        } else {
          // Fallback ke santriva santri
          const { data: stSantri } = await supabase
            .from('santri')
            .select('*')
            .eq('kode_unik', kode_unik)
            .maybeSingle();

          if (stSantri) {
            sData = {
              id: stSantri.id,
              name: stSantri.nama_lengkap,
              tag: stSantri.kelas || 'Santri',
              kode_unik: stSantri.kode_unik,
              phone: stSantri.no_hp_wali || stSantri.no_hp_santri
            };
          }
        }

        if (!sData) throw new Error('Data santri tidak ditemukan.');

        // 2. Ambil tagihan milik santri ini
        const { data: bData } = await bayarSupabase
          .from('bills')
          .select('*')
          .eq('santri_id', sData.id)
          .order('created_at', { ascending: false });

        setData({ santri: sData, bills: bData || [] });

        // 3. Cocokkan bendahara yang mengelola label santri ini
        const sTags = (sData.tag || '').split(',').map((t: string) => t.trim().toLowerCase());
        let allBendahara: any[] = [];

        // Ambil dari tabel bendahara
        const { data: bendaharaTableData } = await bayarSupabase.from('bendahara').select('*');
        if (bendaharaTableData && bendaharaTableData.length > 0) {
          allBendahara = [...bendaharaTableData];
        }

        // Ambil dari user_roles (role = bendahara)
        const { data: userRolesData } = await bayarSupabase
          .from('user_roles')
          .select('*')
          .eq('role', 'bendahara');

        if (userRolesData && userRolesData.length > 0) {
          userRolesData.forEach((u: any) => {
            if (!allBendahara.some(b => (b.name || '').toLowerCase() === (u.name || '').toLowerCase())) {
              allBendahara.push(u);
            }
          });
        }

        if (allBendahara.length > 0) {
          const matches = allBendahara.filter((b: any) => {
            const bLabels = (b.labels || []).map((l: string) => l.toLowerCase().trim());
            const matchesLabel = bLabels.some((l: string) => sTags.includes(l));
            const cleanNum = b.phone ? String(b.phone).replace(/\D/g, '') : '';
            return matchesLabel && cleanNum.length >= 9;
          });
          setMatchedBendahara(matches);
        }
      } catch (error) {
        console.error('Error fetching public bill:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchPublicData();
  }, [kode_unik]);

  const openWa = (phone: string) => {
    let cleanPhone = String(phone).replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) {
      cleanPhone = '62' + cleanPhone.substring(1);
    }

    const text = encodeURIComponent(
      `السَّلامُ عَلَيْكُم ورَحْمَةُ اللهِ وَبَرَكاتُهُ\nPerkenalkan saya wali santri atas nama *${data?.santri?.name}* ingin menanyakan tentang tagihan yang harus dibayar.`
    );
    window.open(`https://wa.me/${cleanPhone}?text=${text}`, '_blank');
  };

  const handleContactClick = () => {
    if (matchedBendahara.length === 1) {
      openWa(matchedBendahara[0].phone);
    } else if (matchedBendahara.length > 1) {
      setShowModal(true);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-bold text-slate-400 animate-pulse font-sans">
        Menghubungkan ke server...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-canvas p-6 text-center font-sans">
        <div className="bg-white p-8 rounded-2xl sm:rounded-3xl shadow-pop border border-rose-100 max-w-sm">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7 text-rose-500" />
          </div>
          <h2 className="text-lg font-black text-slate-900 font-display mb-1">Data Tidak Ditemukan</h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">Link tagihan tidak valid atau santri belum terdaftar di sistem.</p>
        </div>
      </div>
    );
  }

  const totalTunggakan = data.bills.reduce(
    (acc: number, b: any) => acc + (Number(b.amount || 0) - Number(b.paid_amount || 0)),
    0
  );

  return (
    <div className="min-h-screen bg-canvas pb-28 font-sans selection:bg-emerald-500/20 selection:text-emerald-700 relative">
      {/* Header Elegan */}
      <div className="bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-800 p-6 sm:p-8 pb-16 sm:pb-20 text-white rounded-b-[2.5rem] sm:rounded-b-[3rem] shadow-xl shadow-emerald-900/15 mb-6 sm:mb-8 relative overflow-hidden">
        <div className="absolute top-[-20%] right-[-10%] w-72 h-72 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 max-w-lg mx-auto">
          <div className="flex items-center gap-2 mb-4 opacity-90">
            <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm shadow-inner">
              <Banknote size={20} />
            </div>
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest text-emerald-100">
              Informasi Administrasi Santri
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black mb-2 leading-tight tracking-tight drop-shadow-sm">
            {data.santri.name}
          </h1>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(data.santri.tag || '').split(',').map((t: string) => (
              <span
                key={t}
                className="text-[10px] sm:text-[10px] font-black text-emerald-100 bg-black/15 px-3 py-1 rounded-full uppercase tracking-widest backdrop-blur-sm border border-white/10"
              >
                {t.trim()}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Kartu Status Tunggakan */}
      <div className="px-4 sm:px-5 space-y-6 max-w-lg mx-auto relative -mt-12 sm:-mt-16 z-20">
        <div
          className={`p-5 sm:p-7 rounded-3xl shadow-xl backdrop-blur-md border ${
            totalTunggakan === 0
              ? 'bg-white/95 border-emerald-200 shadow-emerald-600/10'
              : 'bg-white/95 border-rose-200 shadow-rose-600/10'
          } flex items-center justify-between gap-3`}
        >
          <div className="flex-1 min-w-0">
            <p className="text-[10px] sm:text-xs text-slate-400 font-black uppercase tracking-widest mb-1">
              Kewajiban Pembayaran Saat Ini
            </p>
            {totalTunggakan === 0 ? (
              <p className="text-xl sm:text-3xl font-black text-emerald-600 tracking-tight truncate">
                LUNAS SEMUA
              </p>
            ) : (
              <p className="text-2xl sm:text-4xl font-black text-rose-600 tracking-tighter drop-shadow-sm truncate tabular-nums">
                Rp {totalTunggakan.toLocaleString('id-ID')}
              </p>
            )}
          </div>
          <div
            className={`p-3.5 sm:p-5 rounded-2xl shadow-inner shrink-0 ${
              totalTunggakan === 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}
          >
            <Wallet size={26} className="sm:w-8 sm:h-8" />
          </div>
        </div>

        {/* Daftar Rincian Tagihan */}
        <div className="pt-2 sm:pt-4">
          <h3 className="font-black text-slate-800 px-2 mb-4 text-base sm:text-lg flex items-center justify-between">
            <span>Rincian Pembayaran</span>
            <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2.5 py-0.5 rounded-full">
              {data.bills.length} Pos
            </span>
          </h3>

          <div className="space-y-3.5">
            {data.bills.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-3xl border border-slate-100 text-slate-400 text-sm font-bold shadow-sm">
                Belum ada catatan tagihan di sistem.
              </div>
            ) : (
              data.bills.map((bill: any) => {
                const isLunas = Number(bill.paid_amount || 0) >= Number(bill.amount || 0);
                const sisa = Math.max(0, Number(bill.amount || 0) - Number(bill.paid_amount || 0));

                return (
                  <div
                    key={bill.id}
                    className="bg-white p-5 sm:p-6 rounded-3xl shadow-sm hover:shadow-md border border-slate-100 flex flex-col gap-4 transition-all duration-200"
                  >
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="font-black text-slate-800 text-sm sm:text-base leading-tight mb-1 truncate">
                          {bill.title}
                        </p>
                        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider tabular-nums">
                          {formatDateShortID(bill.created_at)}
                        </p>
                      </div>

                      {isLunas ? (
                        <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-xl text-[10px] sm:text-[10px] font-black uppercase tracking-widest shrink-0 border border-emerald-100">
                          <CheckCircle2 size={12} /> LUNAS
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-rose-600 bg-rose-50 px-2.5 py-1 rounded-xl text-[10px] sm:text-[10px] font-black uppercase tracking-widest shrink-0 border border-rose-100">
                          <AlertCircle size={12} /> BELUM
                        </span>
                      )}
                    </div>

                    <div className="bg-slate-50/70 rounded-2xl p-3 sm:p-4 text-[11px] sm:text-xs grid grid-cols-2 gap-y-2 border border-slate-100 tabular-nums">
                      <div className="text-slate-500 font-bold">Total Tagihan:</div>
                      <div className="text-right font-black text-slate-800">
                        Rp {Number(bill.amount || 0).toLocaleString('id-ID')}
                      </div>
                      <div className="text-slate-500 font-bold">Sudah Dibayar:</div>
                      <div className="text-right font-black text-emerald-600">
                        Rp {Number(bill.paid_amount || 0).toLocaleString('id-ID')}
                      </div>
                      {!isLunas && (
                        <>
                          <div className="text-rose-600 font-black border-t border-slate-200/80 pt-2 mt-1">
                            SISA TUNGGAKAN:
                          </div>
                          <div className="text-right font-black text-rose-600 border-t border-slate-200/80 pt-2 mt-1 text-xs sm:text-sm">
                            Rp {sisa.toLocaleString('id-ID')}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Floating Button Hubungi Bendahara (Pure Icon-Only sesuai standar Santriva) */}
      {matchedBendahara.length > 0 && (
        <button
          type="button"
          onClick={handleContactClick}
          title="Hubungi Bendahara via WhatsApp"
          aria-label="Hubungi Bendahara via WhatsApp"
          className="fixed bottom-6 right-6 z-40 w-14 h-14 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-full shadow-pop flex items-center justify-center transition-all duration-200 hover:-translate-y-1 active:scale-95 ring-4 ring-emerald-500/20 border-2 border-white"
        >
          <WhatsAppIcon size={26} className="text-white" />
        </button>
      )}

      {/* Modal Pilihan Bendahara jika ada lebih dari 1 */}
      {showModal && (
        <div className="ui-overlay !items-end sm:!items-center" onClick={() => setShowModal(false)}>
          <div className="ui-modal w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <div className="ui-modal-header">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 font-display">Pilih Bendahara</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Pilih bendahara kelas yang ingin dihubungi via WhatsApp.
                </p>
              </div>
              <IconButton
                type="button"
                onClick={() => setShowModal(false)}
                icon={<X size={18} />}
                label="Tutup"
                variant="ghost"
                size="sm"
              />
            </div>

            <div className="ui-modal-body space-y-2.5">
              {matchedBendahara.map((b: any, index: number) => (
                <button
                  key={b.email || b.id || index}
                  type="button"
                  onClick={() => {
                    openWa(b.phone);
                    setShowModal(false);
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50 hover:bg-white hover:border-emerald-300 hover:shadow-soft transition-all duration-200 group text-left"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 text-sm block truncate">{b.name}</span>
                    <span className="text-[11px] text-slate-500 font-bold tracking-wider block mt-0.5 tabular-nums">
                      {b.phone}
                    </span>
                  </div>
                  <div className="bg-emerald-100 text-emerald-700 p-2.5 rounded-full group-hover:bg-emerald-600 group-hover:text-white transition-all shrink-0">
                    <WhatsAppIcon size={18} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
