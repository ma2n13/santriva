import { useState, useEffect, useMemo } from 'react';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { Search, Filter, Calendar, Wallet, FileText, Download, X } from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import {
  parseActiveTags,
  sortLabels,
  isSantriEligibleForPembayaran
} from '../../services/labelService';
import { sanitizeSpreadsheetCell } from '../../utils/security';

export default function LaporanPembayaranTab({ onSelectSantri }: { onSelectSantri?: (name: string) => void }) {
  const [allBills, setAllBills] = useState<any[]>([]);
  const [labelRevision, setLabelRevision] = useState(0);
  const [loading, setLoading] = useState(true);

  // Default tanggal: Awal bulan ini sampai hari ini
  const today = new Date();
  const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  
  const [startDate, setStartDate] = useState(firstDayOfMonth.toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(today.toISOString().split('T')[0]);
  const [selectedLabel, setSelectedLabel] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  const parseTags = (tagString?: string): string[] => {
    return parseActiveTags(tagString);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const pageSize = 1000;
      const fetched: any[] = [];
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await bayarSupabase
          .from('bills')
          .select('*, santri(name, tag)')
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        fetched.push(...data);
        if (data.length < pageSize) break;
      }

      setAllBills(fetched);
      setLabelRevision(v => v + 1);
    } catch (error) {
      console.error('Error fetching data:', error);
      alert('Gagal memuat data laporan pembayaran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();

    const handleLabelsUpdated = () => {
      setLabelRevision(v => v + 1);
      fetchData();
    };
    window.addEventListener('santriva_labels_updated', handleLabelsUpdated);
    return () => {
      window.removeEventListener('santriva_labels_updated', handleLabelsUpdated);
    };
  }, []);

  const unpaidBySantriId = useMemo(() => {
    const map = new Map<string, number>();
    allBills.forEach(b => {
      const sisa = Math.max(0, Number(b.amount || 0) - Number(b.paid_amount || 0));
      if (sisa > 0 && b.santri_id) {
        map.set(b.santri_id, (map.get(b.santri_id) || 0) + sisa);
      }
    });
    return map;
  }, [allBills]);

  const bills = useMemo(() => {
    void labelRevision;
    return allBills.filter(b =>
      Number(b.paid_amount || 0) > 0 &&
      isSantriEligibleForPembayaran(b.santri?.tag, unpaidBySantriId.get(b.santri_id) || 0)
    );
  }, [allBills, unpaidBySantriId, labelRevision]);

  const labels = useMemo(() => {
    void labelRevision;
    return sortLabels([...new Set(bills.flatMap((b: any) => parseActiveTags(b.santri?.tag)))]);
  }, [bills, labelRevision]);

  useEffect(() => {
    if (selectedLabel !== 'Semua' && !labels.includes(selectedLabel)) {
      setSelectedLabel('Semua');
    }
  }, [labels, selectedLabel]);

  const handleExportData = async () => {
    if (filteredData.length === 0) return alert('Tidak ada data laporan untuk diekspor.');

    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Laporan Pembayaran');

      worksheet.columns = [
        { header: 'Tanggal Pembayaran', key: 'date', width: 22 },
        { header: 'Nama Santri', key: 'name', width: 26 },
        { header: 'Label/Kelas', key: 'tag', width: 18 },
        { header: 'Judul Tagihan', key: 'title', width: 28 },
        { header: 'Nominal Tagihan', key: 'amount', width: 18 },
        { header: 'Nominal Dibayar', key: 'paid', width: 18 }
      ];

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF059669' }
      };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

      filteredData.forEach((b: any) => {
        const dateVal = b.updated_at || b.created_at;
        worksheet.addRow({
          date: new Date(dateVal).toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' }),
          name: sanitizeSpreadsheetCell(b.santri?.name || 'Anonim'),
          tag: sanitizeSpreadsheetCell(parseTags(b.santri?.tag).join(', ') || '-'),
          title: sanitizeSpreadsheetCell(b.title || ''),
          amount: b.amount,
          paid: b.paid_amount
        });
      });

      worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
          row.getCell('amount').numFmt = '"Rp"#,##0';
          row.getCell('paid').numFmt = '"Rp"#,##0';
        }

        row.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
          if (rowNumber > 1) {
            cell.alignment = { vertical: 'middle' };
          }
        });
      });

      const totalRow = worksheet.addRow({
        date: '',
        name: '',
        tag: '',
        title: 'TOTAL PEMASUKAN',
        amount: '',
        paid: totalNominal
      });

      totalRow.font = { bold: true };
      totalRow.getCell('paid').numFmt = '"Rp"#,##0';
      totalRow.eachCell((cell) => {
        cell.border = {
          top: { style: 'medium' },
          bottom: { style: 'medium' }
        };
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(blob, `Laporan_Pembayaran_${startDate}_sd_${endDate}.xlsx`);
    } catch (error) {
      console.error(error);
      alert('Gagal mengekspor laporan ke Excel.');
    }
  };

  const filteredData = useMemo(() => {
    const filtered = bills.filter(bill => {
      const dateToCheck = bill.updated_at ? bill.updated_at.split('T')[0] : bill.created_at.split('T')[0];
      const matchDate = dateToCheck >= startDate && dateToCheck <= endDate;
      
      const sTags = parseTags(bill.santri?.tag);
      const matchLabel = selectedLabel === 'Semua' || sTags.includes(selectedLabel);
      
      const searchLower = searchQuery.toLowerCase();
      const matchSearch = (bill.santri?.name || '').toLowerCase().includes(searchLower) || 
                          bill.title.toLowerCase().includes(searchLower);

      return matchDate && matchLabel && matchSearch;
    });

    const latestDateByName = new Map<string, string>();
    filtered.forEach(bill => {
      const name = bill.santri?.name || "Anonim";
      const date = (bill.updated_at || bill.created_at).split('T')[0];
      if (!latestDateByName.has(name) || date > latestDateByName.get(name)!) {
        latestDateByName.set(name, date);
      }
    });

    return filtered.sort((a, b) => {
      const nameA = a.santri?.name || "Anonim";
      const nameB = b.santri?.name || "Anonim";

      if (nameA !== nameB) {
        const latestDateA = latestDateByName.get(nameA)!;
        const latestDateB = latestDateByName.get(nameB)!;
        if (latestDateA !== latestDateB) {
          return latestDateB.localeCompare(latestDateA); 
        }
        return nameA.localeCompare(nameB);
      }

      const dateA = (a.updated_at || a.created_at).split('T')[0];
      const dateB = (b.updated_at || b.created_at).split('T')[0];
      if (dateB !== dateA) {
        return dateB.localeCompare(dateA); 
      }
      
      const titleA = a.title || "";
      const titleB = b.title || "";
      return titleA.localeCompare(titleB);
    });
  }, [bills, startDate, endDate, selectedLabel, searchQuery]);

  const totalNominal = filteredData.reduce((sum, bill) => sum + Number(bill.paid_amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-emerald-950 font-display">Laporan Pembayaran Masuk</h2>
          <p className="text-xs text-gray-500 mt-0.5">Rekapitulasi transaksi pembayaran yang telah dibayar atau dilunasi santri.</p>
        </div>

        <IconButton 
          onClick={handleExportData}
          icon={<Download size={18} className="text-white" />}
          label="Export Laporan Excel"
          variant="amber"
          size="md"
        />
      </div>

      {/* Area Filter */}
      <div className="ui-card p-5">
        <h3 className="font-bold text-slate-800 mb-3.5 flex items-center text-xs uppercase tracking-wider">
          <Filter size={15} className="mr-1.5 text-emerald-700"/> Filter Rekapitulasi Pembayaran
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="ui-label">Dari Tanggal</label>
            <div className="flex items-center border border-slate-200 bg-white rounded-xl px-3 py-2.5 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition-all">
              <Calendar className="text-slate-400 mr-2 shrink-0" size={16} />
              <IndoDateInput
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                wrapperClassName="w-full"
                className="w-full outline-none bg-transparent text-sm font-medium text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="ui-label">Sampai Tanggal</label>
            <div className="flex items-center border border-slate-200 bg-white rounded-xl px-3 py-2.5 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition-all">
              <Calendar className="text-slate-400 mr-2 shrink-0" size={16} />
              <IndoDateInput
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                wrapperClassName="w-full"
                className="w-full outline-none bg-transparent text-sm font-medium text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="ui-label">Pilih Label / Kelas</label>
            <select 
              value={selectedLabel} 
              onChange={e => setSelectedLabel(e.target.value)} 
              className="ui-input cursor-pointer font-semibold"
            >
              <option value="Semua">Semua Label / Kelas</option>
              {labels.map(l => <option key={l} value={l}>{l}</option>)}
            </select>
          </div>

          <div>
            <label className="ui-label">Cari Nama / Tagihan</label>
            <div className="flex items-center border border-slate-200 bg-white rounded-xl px-3 py-2.5 focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/15 transition-all">
              <Search className="text-slate-400 mr-2 shrink-0" size={16} />
              <input 
                type="text" 
                placeholder="Ketik kata kunci..." 
                value={searchQuery} 
                onChange={e => setSearchQuery(e.target.value)} 
                className="w-full outline-none bg-transparent text-sm font-medium text-slate-700" 
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery('')} title="Hapus pencarian" aria-label="Hapus pencarian" className="text-slate-400 hover:text-slate-600 p-1">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ringkasan Banner Total Pemasukan */}
      <div className="bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 rounded-3xl p-6 md:p-8 text-white shadow-lg shadow-emerald-900/10 flex items-center gap-6">
        <div className="bg-white/20 p-4 rounded-2xl backdrop-blur-sm hidden sm:block shadow-inner">
          <Wallet size={36} className="text-white" />
        </div>
        <div>
          <p className="text-emerald-100 font-bold uppercase tracking-widest text-[11px] mb-1">
            Total Pemasukan Pembayaran (Rentang Terpilih)
          </p>
          <p className="text-3xl md:text-5xl font-black drop-shadow-sm font-display">
            Rp {totalNominal.toLocaleString('id-ID')}
          </p>
          <p className="text-emerald-100 text-xs sm:text-sm mt-2 font-medium">
            Terdiri dari <b>{filteredData.length}</b> transaksi pembayaran yang telah masuk.
          </p>
        </div>
      </div>

      {/* Tabel Data & Tampilan Mobile Card */}
      <div className="ui-card overflow-hidden">
        <div className="bg-slate-50/70 px-5 sm:px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-slate-900 text-sm sm:text-base flex items-center">
            <FileText size={18} className="mr-2 text-emerald-700"/> Rincian Transaksi
          </h3>
          <span className="ui-badge ui-badge-slate">
            {filteredData.length} Data
          </span>
        </div>

        {loading ? (
          <div className="ui-empty py-14"><span className="text-sm font-semibold animate-pulse">Memuat laporan pembayaran...</span></div>
        ) : filteredData.length === 0 ? (
          <div className="ui-empty py-14">
            <FileText className="w-9 h-9 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">Belum ada transaksi ditemukan</p>
            <p className="text-xs text-slate-500">Coba ubah rentang tanggal, label, atau kata kunci pencarian.</p>
          </div>
        ) : (
          <>
            {/* Tabel Desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50/80 border-b border-slate-200/80">
                  <tr>
                    <th className="px-6 py-3.5 font-extrabold text-slate-500 text-[11px] uppercase tracking-wider">Hari &amp; Tanggal</th>
                    <th className="px-6 py-3.5 font-extrabold text-slate-500 text-[11px] uppercase tracking-wider">Nama Santri</th>
                    <th className="px-6 py-3.5 font-extrabold text-slate-500 text-[11px] uppercase tracking-wider">Pembayaran Untuk</th>
                    <th className="px-6 py-3.5 font-extrabold text-slate-500 text-[11px] uppercase tracking-wider text-right">Nominal Bayar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredData.map(bill => {
                    const dateVal = bill.updated_at || bill.created_at;
                    return (
                      <tr key={bill.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-6 py-4 text-slate-500 font-medium">
                          {new Date(dateVal).toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="px-6 py-4">
                          <div 
                            className="font-bold text-slate-800 hover:text-emerald-700 hover:underline cursor-pointer transition-colors"
                            onClick={() => {
                              if (onSelectSantri) onSelectSantri(bill.santri?.name || '');
                            }}
                            title="Klik untuk melihat tagihan santri ini"
                          >
                            {bill.santri?.name || 'Anonim'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                            {parseTags(bill.santri?.tag).join(', ') || 'Tanpa Label'}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-bold text-slate-700">{bill.title}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5 font-medium">
                            Total tagihan: Rp {bill.amount.toLocaleString('id-ID')}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="font-black text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 inline-block">
                            Rp {Number(bill.paid_amount || 0).toLocaleString('id-ID')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card */}
            <div className="md:hidden flex flex-col gap-3 p-4 bg-slate-50/30">
              {filteredData.map(bill => {
                const dateVal = bill.updated_at || bill.created_at;
                return (
                  <div key={bill.id} className="bg-white p-4 rounded-xl border border-slate-100 shadow-xs flex flex-col gap-2">
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <div 
                          className="font-black text-slate-800 text-sm truncate hover:text-emerald-700 active:scale-95 transition-all cursor-pointer"
                          onClick={() => {
                            if (onSelectSantri) onSelectSantri(bill.santri?.name || '');
                          }}
                        >
                          {bill.santri?.name || 'Anonim'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                          {parseTags(bill.santri?.tag).join(', ') || 'Tanpa Label'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Tgl Bayar</div>
                        <div className="text-xs font-bold text-slate-600 mt-0.5">
                          {new Date(dateVal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                      </div>
                    </div>
                    
                    <div className="border-t border-slate-50 pt-2.5 mt-1">
                      <div className="font-bold text-slate-700 text-sm leading-tight mb-2">{bill.title}</div>
                      <div className="flex justify-between items-center bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                        <div>
                          <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-widest">Tagihan</span>
                          <span className="text-[11px] font-bold text-slate-600">Rp {Number(bill.amount || 0).toLocaleString('id-ID')}</span>
                        </div>
                        <div className="text-right">
                          <span className="block text-[10px] text-emerald-700 font-black uppercase tracking-widest mb-0.5">Lunas/Dibayar</span>
                          <span className="font-black text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-md text-xs inline-block">
                            Rp {Number(bill.paid_amount || 0).toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
