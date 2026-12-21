import { useState } from 'react';
import { Printer, X, Calendar, BookOpen } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { IndoDateInput } from '../common/IndoDateInput';
import { KBM_CLASSES, type JadwalSlot } from '../../types/jadwal';
import { printJurnalKelasF4 } from '../../utils/printJurnalKelasF4';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  slots: JadwalSlot[];
  tahunAjaran: string;
}

export default function JurnalKelasPrintModal({ isOpen, onClose, slots, tahunAjaran }: Props) {
  const [selectedClass, setSelectedClass] = useState<string>('ALL');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [modeTanggal, setModeTanggal] = useState<'template' | 'dated'>('dated');
  const [startDateIso, setStartDateIso] = useState(() => new Date().toISOString().split('T')[0]);
  const [jumlahMinggu, setJumlahMinggu] = useState<number>(1);

  if (!isOpen) return null;

  const targetClasses = selectedClass === 'ALL' ? [...KBM_CLASSES] : [selectedClass];
  const totalPages = targetClasses.length * jumlahMinggu * 3; // 6 hari KBM / 2 hari per halaman = 3 hal F4 per minggu per kelas

  const handlePrint = () => {
    printJurnalKelasF4({
      classes: targetClasses,
      slots,
      tahunAjaran,
      semester,
      modeTanggal,
      startDateIso,
      jumlahMinggu
    });
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <h3 className="text-sm font-extrabold">Cetak Jurnal Kelas (Kertas F4)</h3>
              <p className="text-[11px] text-emerald-100">Sesuai jadwal pelajaran • 2 hari tiap halaman F4</p>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/15 hover:text-white"
          />
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Pilih Kelas */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-extrabold text-slate-600 uppercase text-[11px] mb-1">
                Kelas Target
              </label>
              <select
                value={selectedClass}
                onChange={e => setSelectedClass(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 outline-none focus:border-emerald-600"
              >
                <option value="ALL">Semua Kelas ({KBM_CLASSES.length} Kelas)</option>
                {KBM_CLASSES.map(k => (
                  <option key={k} value={k}>Kelas {k}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-extrabold text-slate-600 uppercase text-[11px] mb-1">
                Semester
              </label>
              <select
                value={semester}
                onChange={e => setSemester(e.target.value as 'Ganjil' | 'Genap')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 outline-none focus:border-emerald-600"
              >
                <option value="Ganjil">Semester Ganjil</option>
                <option value="Genap">Semester Genap</option>
              </select>
            </div>
          </div>

          {/* Mode Tanggal */}
          <div>
            <label className="block font-extrabold text-slate-600 uppercase text-[11px] mb-1.5">
              Format Tanggal di Jurnal
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModeTanggal('dated')}
                className={`p-2.5 rounded-xl border text-left font-bold transition ${
                  modeTanggal === 'dated'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white'
                }`}
              >
                Isi Tanggal Otomatis
                <span className="block text-[10px] font-normal text-slate-500 mt-0.5">
                  Sabtu–Kamis (Jumat dilewati)
                </span>
              </button>
              <button
                type="button"
                onClick={() => setModeTanggal('template')}
                className={`p-2.5 rounded-xl border text-left font-bold transition ${
                  modeTanggal === 'template'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-white'
                }`}
              >
                Template Kosong
                <span className="block text-[10px] font-normal text-slate-500 mt-0.5">
                  Tanggal diisi tulis tangan
                </span>
              </button>
            </div>
          </div>

          {/* Tanggal Mulai & Jumlah Minggu */}
          <div className="grid grid-cols-2 gap-3">
            {modeTanggal === 'dated' && (
              <div>
                <label className="block font-extrabold text-slate-600 uppercase text-[11px] mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-700" /> Mulai Tanggal
                </label>
                <IndoDateInput
                  value={startDateIso}
                  onChange={e => setStartDateIso(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 outline-none focus:border-emerald-600"
                />
              </div>
            )}
            <div className={modeTanggal === 'template' ? 'col-span-2' : ''}>
              <label className="block font-extrabold text-slate-600 uppercase text-[11px] mb-1">
                Jumlah Pekan (6 Hari/Pekan)
              </label>
              <select
                value={jumlahMinggu}
                onChange={e => setJumlahMinggu(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-800 outline-none focus:border-emerald-600"
              >
                <option value={1}>1 Pekan (6 Hari = 3 Hal F4 / Kelas)</option>
                <option value={2}>2 Pekan (12 Hari = 6 Hal F4 / Kelas)</option>
                <option value={4}>4 Pekan / 1 Bulan (24 Hari = 12 Hal F4 / Kelas)</option>
              </select>
            </div>
          </div>

          {/* Ringkasan */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] leading-relaxed">
            <strong>Ringkasan Cetak:</strong> Ukuran kertas <strong>F4 / Folio (215 × 330 mm)</strong> Portrait, <strong>2 hari per halaman</strong> (Sabtu–Ahad, Senin–Selasa, Rabu–Kamis). Estimasi total: <strong>{totalPages} halaman F4</strong>.
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Batal"
            variant="gray"
            size="md"
          />
          <IconButton
            onClick={handlePrint}
            icon={<Printer className="w-4 h-4" />}
            label="Cetak Jurnal Kelas F4 (2 Hari/Halaman)"
            variant="emerald"
            size="md"
          />
        </div>
      </div>
    </div>
  );
}
