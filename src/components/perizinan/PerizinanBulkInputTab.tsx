import React, { useState } from 'react';
import { Trash2, PlusCircle, CheckCircle, Users } from 'lucide-react';
import { format } from 'date-fns';
import { IconButton } from '../common/IconButton';
import type { PerizinanStudent } from '../../hooks/usePerizinanData';

interface BulkInputTabProps {
  students: PerizinanStudent[];
  handleSaveBulk: (
    e: React.FormEvent,
    bulkData: {
      bulkRows: Array<{ id: number; studentName: string; tglPulang: string; tglKembali: string; alasan: string }>;
      bulkIsSameTglPulang: boolean;
      bulkGlobalTglPulang: string;
      bulkIsSameTglKembali: boolean;
      bulkGlobalTglKembali: string;
      bulkIsSameAlasan: boolean;
      bulkGlobalAlasan: string;
      bulkStatus: string;
    }
  ) => Promise<boolean>;
}

let nextBulkRowId = 1;
const createNewBulkRow = (tglPulang: string, tglKembali = '', alasan = '') => ({
  id: nextBulkRowId++,
  studentName: '',
  tglPulang,
  tglKembali,
  alasan
});

export const PerizinanBulkInputTab: React.FC<BulkInputTabProps> = ({
  students,
  handleSaveBulk
}) => {
  const [bulkIsSameTglPulang, setBulkIsSameTglPulang] = useState(true);
  const [bulkGlobalTglPulang, setBulkGlobalTglPulang] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [bulkIsSameTglKembali, setBulkIsSameTglKembali] = useState(true);
  const [bulkGlobalTglKembali, setBulkGlobalTglKembali] = useState('');
  const [bulkIsSameAlasan, setBulkIsSameAlasan] = useState(true);
  const [bulkGlobalAlasan, setBulkGlobalAlasan] = useState('');
  const [bulkStatus, setBulkStatus] = useState('Izin');
  const [bulkRows, setBulkRows] = useState(() => [
    createNewBulkRow(format(new Date(), 'yyyy-MM-dd'))
  ]);

  const handleAddBulkRow = () => {
    setBulkRows(prev => [
      ...prev,
      createNewBulkRow(
        bulkIsSameTglPulang ? bulkGlobalTglPulang : format(new Date(), 'yyyy-MM-dd'),
        bulkIsSameTglKembali ? bulkGlobalTglKembali : '',
        bulkIsSameAlasan ? bulkGlobalAlasan : ''
      )
    ]);
  };

  const handleRemoveBulkRow = (id: number) => {
    const filtered = bulkRows.filter(r => r.id !== id);
    if (filtered.length === 0) {
      filtered.push(
        createNewBulkRow(
          bulkIsSameTglPulang ? bulkGlobalTglPulang : format(new Date(), 'yyyy-MM-dd'),
          bulkIsSameTglKembali ? bulkGlobalTglKembali : '',
          bulkIsSameAlasan ? bulkGlobalAlasan : ''
        )
      );
    }
    setBulkRows(filtered);
  };

  const handleBulkRowChange = (id: number, field: string, value: string) => {
    const updatedRows = bulkRows.map(r => (r.id === id ? { ...r, [field]: value } : r));
    const lastRow = updatedRows[updatedRows.length - 1];

    // Otomatis tambah baris baru jika baris terakhir mulai diisi namanya
    if (lastRow.studentName.trim() !== '') {
      updatedRows.push(
        createNewBulkRow(
          bulkIsSameTglPulang ? bulkGlobalTglPulang : format(new Date(), 'yyyy-MM-dd'),
          bulkIsSameTglKembali ? bulkGlobalTglKembali : '',
          bulkIsSameAlasan ? bulkGlobalAlasan : ''
        )
      );
    }
    setBulkRows(updatedRows);
  };

  const onSubmit = async (e: React.FormEvent) => {
    const success = await handleSaveBulk(e, {
      bulkRows,
      bulkIsSameTglPulang,
      bulkGlobalTglPulang,
      bulkIsSameTglKembali,
      bulkGlobalTglKembali,
      bulkIsSameAlasan,
      bulkGlobalAlasan,
      bulkStatus
    });
    if (success) {
      setBulkRows([
        createNewBulkRow(format(new Date(), 'yyyy-MM-dd'))
      ]);
    }
  };

  return (
    <div className="max-w-4xl mx-auto animate-in fade-in duration-300 pb-12">
      <datalist id="perizinan-students-datalist">
        {students
          .filter(s => {
            const st = (s.status || 'Aktif').toLowerCase();
            return st.includes('aktif') && !st.includes('alumni') && !st.includes('lulus') && !st.includes('keluar');
          })
          .map((s, i) => (
            <option key={s.id || i} value={s.name} />
          ))}
      </datalist>

      <div className="ui-card p-4 sm:p-6 rounded-3xl">
        
        {/* Header Masal */}
        <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Pencatatan Kepulangan Masal
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5">
              Input perizinan pulang santri secara serentak (misal: libur semester / pulangan akbar)
            </p>
          </div>
        </div>

        {/* Pengaturan Seragam Masal */}
        <div className="bg-emerald-50/50 p-4 sm:p-5 rounded-2xl border border-emerald-100 mb-6">
          <h3 className="text-xs font-extrabold text-emerald-900 uppercase tracking-wider mb-1">
            Pengaturan Seragam
          </h3>
          <p className="text-xs text-slate-500 mb-4">Centang untuk memakai satu nilai yang sama bagi semua baris. Hilangkan centang bila ingin mengisi per santri.</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkIsSameTglPulang}
                  onChange={(e) => setBulkIsSameTglPulang(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-700 border-slate-300 focus:ring-emerald-500 accent-emerald-700"
                />
                <span>Tgl Pulang Seragam</span>
              </label>
              {bulkIsSameTglPulang && (
                <input
                  type="date"
                  value={bulkGlobalTglPulang}
                  onChange={(e) => setBulkGlobalTglPulang(e.target.value)}
                  className="ui-input py-2"
                  required={bulkIsSameTglPulang}
                />
              )}
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkIsSameTglKembali}
                  onChange={(e) => setBulkIsSameTglKembali(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-700 border-slate-300 focus:ring-emerald-500 accent-emerald-700"
                />
                <span>Rencana Balik Seragam</span>
              </label>
              {bulkIsSameTglKembali && (
                <input
                  type="date"
                  value={bulkGlobalTglKembali}
                  onChange={(e) => setBulkGlobalTglKembali(e.target.value)}
                  className="ui-input py-2"
                  required={bulkIsSameTglKembali}
                />
              )}
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 mb-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bulkIsSameAlasan}
                  onChange={(e) => setBulkIsSameAlasan(e.target.checked)}
                  className="w-4 h-4 rounded text-emerald-700 border-slate-300 focus:ring-emerald-500 accent-emerald-700"
                />
                <span>Alasan Seragam</span>
              </label>
              {bulkIsSameAlasan && (
                <input
                  type="text"
                  value={bulkGlobalAlasan}
                  onChange={(e) => setBulkGlobalAlasan(e.target.value)}
                  placeholder="Misal: Libur Ramadhan, Acara Maulid..."
                  className="ui-input py-2"
                />
              )}
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-emerald-200/60 flex flex-wrap items-center justify-between gap-3">
            <div>
              <label className="text-xs font-bold text-emerald-900 tracking-wide block mb-1.5">
                Status Masal
              </label>
              <div role="radiogroup" aria-label="Status Masal" className="flex gap-2">
                {['Izin', 'Tanpa Izin'].map(opt => (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={bulkStatus === opt}
                    onClick={() => setBulkStatus(opt)}
                    className={`px-4 min-h-[38px] rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/20 ${
                      bulkStatus === opt
                        ? opt === 'Izin'
                          ? 'bg-emerald-800 text-white border-emerald-900 shadow-soft'
                          : 'bg-rose-600 text-white border-rose-700 shadow-soft'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tabel Input Baris Masal */}
        <form onSubmit={onSubmit}>
          <div className="flex justify-between items-center mb-3">
            <h3 className="text-sm font-extrabold text-slate-800">
              Daftar Santri Pulang ({bulkRows.filter(r => r.studentName.trim()).length} terisi)
            </h3>
            <IconButton
              type="button"
              onClick={handleAddBulkRow}
              icon={<PlusCircle className="w-4 h-4" />}
              label="Tambah Baris Santri"
              variant="gray"
              size="sm"
              title="Tambah Baris Santri"
              aria-label="Tambah Baris Santri"
            />
          </div>

          <div className="space-y-2.5 mb-6 max-h-[500px] overflow-y-auto pr-1">
            {bulkRows.map((row, index) => (
              <div
                key={row.id}
                className="flex flex-col md:flex-row gap-2 bg-slate-50/70 p-3 rounded-2xl border border-slate-200 transition-all hover:border-emerald-300 items-stretch md:items-center"
              >
                <div className="flex items-center gap-2 md:w-1/3">
                  <span className="text-xs font-bold text-slate-500 w-6 text-center shrink-0">
                    {index + 1}.
                  </span>
                  <input
                    list="perizinan-students-datalist"
                    type="text"
                    placeholder="Ketik / pilih nama santri..."
                    value={row.studentName}
                    onChange={(e) => handleBulkRowChange(row.id, 'studentName', e.target.value)}
                    aria-label={`Nama santri baris ${index + 1}`}
                    className="ui-input py-2 font-bold"
                  />
                </div>

                <div className="flex-1 flex flex-col md:flex-row gap-2 pl-8 md:pl-0">
                  {!bulkIsSameTglPulang && (
                    <div className="w-full md:w-auto">
                      <label className="text-xs font-bold text-slate-500 md:hidden block mb-0.5">
                        Tgl Pulang
                      </label>
                      <input
                        type="date"
                        title="Tgl Pulang"
                        value={row.tglPulang}
                        onChange={(e) => handleBulkRowChange(row.id, 'tglPulang', e.target.value)}
                        className="ui-input py-2 text-xs"
                      />
                    </div>
                  )}

                  {!bulkIsSameTglKembali && (
                    <div className="w-full md:w-auto">
                      <label className="text-xs font-bold text-slate-500 md:hidden block mb-0.5">
                        Rencana Balik
                      </label>
                      <input
                        type="date"
                        title="Rencana Balik"
                        value={row.tglKembali}
                        onChange={(e) => handleBulkRowChange(row.id, 'tglKembali', e.target.value)}
                        className="ui-input py-2 text-xs"
                      />
                    </div>
                  )}

                  {!bulkIsSameAlasan && (
                    <div className="flex-1">
                      <label className="text-xs font-bold text-slate-500 md:hidden block mb-0.5">
                        Alasan
                      </label>
                      <input
                        type="text"
                        placeholder="Alasan..."
                        value={row.alasan}
                        onChange={(e) => handleBulkRowChange(row.id, 'alasan', e.target.value)}
                        className="ui-input py-2 text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="self-end md:self-center shrink-0">
                  <IconButton
                    type="button"
                    onClick={() => handleRemoveBulkRow(row.id)}
                    icon={<Trash2 className="w-4 h-4" />}
                    label="Hapus Baris"
                    variant="ghost"
                    size="sm"
                    className="text-rose-500 hover:bg-rose-50"
                    title="Hapus Baris Ini"
                    aria-label="Hapus Baris Ini"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <IconButton
              type="submit"
              icon={<CheckCircle className="w-5 h-5" />}
              label="Simpan Semua Data Kepulangan Masal"
              variant="emerald"
              size="lg"
              title="Simpan Semua Data Kepulangan Masal"
              aria-label="Simpan Semua Data Kepulangan Masal"
            />
          </div>
        </form>
      </div>
    </div>
  );
};

export default PerizinanBulkInputTab;
