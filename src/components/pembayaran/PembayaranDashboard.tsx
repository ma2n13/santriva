import { useState } from 'react';
import { Banknote, PieChart, QrCode } from 'lucide-react';
import DataTagihanTab from './DataTagihanTab';
import LaporanPembayaranTab from './LaporanPembayaranTab';
import DataSantriBayarTab from './DataSantriBayarTab';

export type PembayaranTab = 'tagihan' | 'laporan' | 'santri';

export default function PembayaranDashboard({ userProfile: _userProfile }: { userProfile?: any }) {
  const [activeTab, setActiveTab] = useState<PembayaranTab>('tagihan');
  const [santriFilterName, setSantriFilterName] = useState<string>('');

  const handleSelectSantri = (name?: string) => {
    setSantriFilterName(name || '');
    setActiveTab('santri');
  };

  return (
    <div className="ui-page">
      <div className="w-full ui-card rounded-2xl sm:rounded-3xl p-3 sm:p-4 space-y-4">
      {/* Header Modul Keuangan Kompak */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 text-white flex items-center justify-center shadow-soft">
            <Banknote className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="ui-page-title text-lg sm:text-xl">
              Pembayaran &amp; Keuangan Santri
            </h2>
            <p className="ui-page-subtitle">
              Kelola data tagihan, pantau total tunggakan, laporan pemasukan &amp; tautan pembayaran santri.
            </p>
          </div>
        </div>

        {/* Header Tab Bar */}
        <div role="tablist" aria-label="Menu Keuangan" className="ui-tabs w-full md:w-auto">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tagihan'}
            onClick={() => setActiveTab('tagihan')}
            className={`ui-tab ${activeTab === 'tagihan' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
          >
            <Banknote className="w-4 h-4 shrink-0" />
            <span>Data Tagihan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'laporan'}
            onClick={() => setActiveTab('laporan')}
            className={`ui-tab ${activeTab === 'laporan' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
          >
            <PieChart className="w-4 h-4 shrink-0" />
            <span>Laporan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'santri'}
            onClick={() => setActiveTab('santri')}
            className={`ui-tab ${activeTab === 'santri' ? 'ui-tab-active' : 'ui-tab-inactive'}`}
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span>Data &amp; Tautan</span>
          </button>
        </div>
      </div>

      {/* Konten Tab Aktif */}
      <div className="animate-in fade-in duration-200">
        {activeTab === 'tagihan' && (
          <DataTagihanTab onSwitchToSantri={handleSelectSantri} />
        )}

        {activeTab === 'laporan' && (
          <LaporanPembayaranTab onSelectSantri={handleSelectSantri} />
        )}

        {activeTab === 'santri' && (
          <DataSantriBayarTab initialSearch={santriFilterName} />
        )}
      </div>
      </div>
    </div>
  );
}
