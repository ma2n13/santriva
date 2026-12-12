import { useState } from 'react';
import { X, Send, Copy, Check, MessageSquare } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatPhoneNumber } from '../../utils/phoneFormat';
import type { WaliKelasStudentSummary, WaliKelasMapelProgress } from '../../types/walikelas';

interface Props {
  mode: 'wali_santri' | 'guru_mapel';
  student?: WaliKelasStudentSummary | null;
  mapel?: WaliKelasMapelProgress | null;
  kelas: string;
  semester: string;
  currentUser?: any;
  onClose: () => void;
}

export default function WaliKelasWaReminderModal({
  mode,
  student,
  mapel,
  kelas,
  semester,
  currentUser,
  onClose
}: Props) {
  const waliKelasName = currentUser?.nama_lengkap || 'Wali Kelas';

  // State nomor telepon dan pesan
  const defaultPhone = mode === 'wali_santri'
    ? (student?.santri.no_hp_wali || '')
    : (mapel?.no_hp_guru || '');

  const [phone, setPhone] = useState(defaultPhone);
  const [copied, setCopied] = useState(false);

  // Template Pesan Default
  const buildDefaultMessage = () => {
    if (mode === 'wali_santri' && student) {
      const nama = formatSantriName(student.santri.nama_lengkap);
      const isUrgent = student.perhatian.level === 'kritis' || student.perhatian.level === 'perhatian';
      
      let catatanPoin = '';
      if (student.kehadiran.alpha > 0) {
        catatanPoin += `\n• Kehadiran: Terdapat ${student.kehadiran.alpha} jam alpha/tanpa keterangan (Kehadiran: ${student.kehadiran.persentase}%).`;
      }
      if (student.akademik.mapel_dibawah_kkm > 0) {
        catatanPoin += `\n• Akademik: Terdapat ${student.akademik.mapel_dibawah_kkm} mata pelajaran di bawah KKM.`;
      }
      if (student.ketertiban.takzir_belum > 0) {
        catatanPoin += `\n• Kedisiplinan: Ada ${student.ketertiban.takzir_belum} pembinaan/takzir santri yang belum tuntas.`;
      }

      return `Assalamu'alaikum Warahmatullahi Wabarakatuh.

Yth. Bapak/Ibu Wali Santri dari ananda *${nama}* (${kelas}),

Semoga Bapak/Ibu sekeluarga senantiasa dalam lindungan dan keberkahan Allah SWT.

Kami selaku Wali Kelas ${kelas} Pondok Pesantren & Madrasah Daruttauhid Potroyudan ingin mengabarkan perkembangan ananda selama semester ${semester} ini:${catatanPoin ? `\n${catatanPoin}` : `\nAlhamdulillah ananda dalam kondisi sehat, tertib, dan aktif mengikuti pembelajaran di pesantren dengan baik.`}

${isUrgent ? 'Mohon berkenan untuk bersama-sama memberikan motivasi dan arahan kepada ananda demi kebaikan dan kelancaran belajarnya di pesantren.' : 'Semoga ananda semakin istiqamah, berakhlak mulia, dan berprestasi.'}

Apabila ada hal yang ingin dikonsultasikan, kami siap bersilaturahmi lebih lanjut. Jazakumullah khairan katsiran.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.
Hormat kami,
*${waliKelasName}*
Wali Kelas ${kelas}`;
    }

    if (mode === 'guru_mapel' && mapel) {
      return `Assalamu'alaikum Warahmatullahi Wabarakatuh.

Yth. Ustadz/Kyai *${mapel.nama_guru}*,
Pengampu Mata Pelajaran *${mapel.nama_mapel}* (${kelas})

Semoga Ustadz/Kyai senantiasa diberikan kelapangan, kesehatan, dan keberkahan.

Mohon izin menyampaikan informasi dari Wali Kelas ${kelas}, sehubungan dengan proses rekapitulasi nilai raport semester ${semester}:
• Pelajaran: *${mapel.nama_mapel}*
• Status Input: *${mapel.santri_dinilai} / ${mapel.total_santri} santri* (${mapel.persentase}%)

Mohon kesediaan Ustadz/Kyai untuk dapat melengkapi penginputan nilai kelas ${kelas} pada aplikasi Santriva agar proses penyusunan raport santri dapat berjalan tepat waktu.

Jazakumullah khairan atas dedikasi dan bimbingan Ustadz/Kyai kepada para santri.

Wassalamu'alaikum Warahmatullahi Wabarakatuh.
Wali Kelas ${kelas}
*${waliKelasName}*`;
    }

    return '';
  };

  const [message, setMessage] = useState(buildDefaultMessage());

  const handleCopy = () => {
    navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendWa = () => {
    const clean = formatPhoneNumber(phone);
    if (!clean) {
      alert('Nomor WhatsApp belum valid. Silakan isi nomor tujuan terlebih dahulu.');
      return;
    }
    const url = `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="ui-overlay z-50" role="dialog" aria-modal="true">
      <div className="ui-modal flex flex-col w-full max-w-xl">

        {/* Header Modal */}
        <div className="px-4 sm:px-6 py-4 bg-white border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-base text-slate-900 leading-tight">
                {mode === 'wali_santri' ? 'Hubungi Wali Santri' : 'Pengingat Nilai Guru Mapel'}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                {mode === 'wali_santri' && student
                  ? `${formatSantriName(student.santri.nama_lengkap)} (${kelas})`
                  : mode === 'guru_mapel' && mapel
                  ? `${mapel.nama_mapel} • ${mapel.nama_guru}`
                  : kelas}
              </p>
            </div>
          </div>

          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4" />}
            label="Tutup"
            variant="ghost"
            size="md"
          />
        </div>

        {/* Body Modal */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-sm">
          {/* Input No Telepon */}
          <div>
            <label className="ui-label" htmlFor="wa-reminder-phone">
              Nomor WhatsApp tujuan
            </label>
            <input
              id="wa-reminder-phone"
              type="text"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="Contoh: 081234567890"
              className="ui-input font-mono"
            />
            {!phone && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2 leading-relaxed">
                Nomor kontak belum tercatat di sistem. Ketik nomor tujuan langsung pada kolom di atas.
              </p>
            )}
          </div>

          {/* Textarea Pesan */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="ui-label !mb-0" htmlFor="wa-reminder-message">
                Isi draf pesan WhatsApp
              </label>
              <IconButton
                onClick={handleCopy}
                icon={copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                label={copied ? 'Disalin ke Clipboard' : 'Salin Pesan'}
                variant="gray"
                size="sm"
              />
            </div>
            <textarea
              id="wa-reminder-message"
              rows={11}
              value={message}
              onChange={e => setMessage(e.target.value)}
              className="ui-input !rounded-2xl leading-relaxed"
            />
            <p className="text-xs text-slate-500 mt-1.5">Pesan dapat disunting sebelum dikirim.</p>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <IconButton
            onClick={handleCopy}
            icon={copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            label="Salin Teks Pesan"
            variant="gray"
            size="md"
          />

          <div className="flex items-center gap-2">
            <IconButton
              onClick={onClose}
              icon={<X className="w-4 h-4" />}
              label="Batal"
              variant="gray"
              size="md"
            />
            <IconButton
              onClick={handleSendWa}
              icon={<Send className="w-4 h-4" />}
              label="Buka WhatsApp &amp; Kirim Pesan"
              variant="whatsapp"
              size="md"
            />
          </div>
        </div>

      </div>
    </div>
  );
}