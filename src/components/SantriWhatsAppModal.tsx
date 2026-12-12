import { useState, useEffect } from 'react';
import type { Santri } from '../types';
import { formatSantriName } from '../utils/nameFormat';
import { 
  X, MessageCircle, Phone, Contact, Send, Copy, Check, 
  AlertCircle, Edit2, Loader2, User, Globe2, Sparkles
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { formatPhoneNumber, formatWhatsAppUrl } from '../utils/phoneFormat';
import { useDraggableModal } from '../hooks/useDraggableModal';

interface SantriWhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  santri: (Santri & { catatan?: string }) | null;
  onSavePhone: (santriId: string, phoneType: 'wali' | 'santri', newPhone: string) => Promise<void>;
}

export default function SantriWhatsAppModal({
  isOpen,
  onClose,
  santri,
  onSavePhone
}: SantriWhatsAppModalProps) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);
  const [targetType, setTargetType] = useState<'wali' | 'santri'>('wali');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<string>('portal');
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Setup saat modal dibuka atau target santri / targetType berubah
  useEffect(() => {
    if (isOpen && santri) {
      const currentPhone = targetType === 'wali' 
        ? (santri.no_hp_wali || '') 
        : (santri.no_hp_santri || '');
      
      setPhone(currentPhone);
      setIsEditingPhone(!currentPhone);

      const namaFormatted = formatSantriName(santri.nama_lengkap);
      const portalKode = santri.kode_unik || santri.id || '';
      const portalUrl = `${window.location.origin}/s/${portalKode}`;

      const defaultMsg = targetType === 'wali'
        ? `Assalamu'alaikum Wr. Wb. Bapak/Ibu Wali dari ${namaFormatted},\n\nBerikut tautan Portal Santri resmi untuk memantau data, kehadiran, serta informasi ananda di pesantren:\n${portalUrl}\n\nKode Portal: ${portalKode}\n\nJazakumullah khairan katsiran.`
        : `Assalamu'alaikum Wr. Wb. ${namaFormatted},\n\nBerikut informasi akun portal santri Anda:\n${portalUrl}\n\nTetap semangat belajar dan beribadah di pesantren.`;

      setMessage(defaultMsg);
      setSelectedTemplate('portal');
    }
  }, [isOpen, santri, targetType]);

  if (!isOpen || !santri) return null;

  const namaFormatted = formatSantriName(santri.nama_lengkap);
  const portalKode = santri.kode_unik || santri.id || '';
  const portalUrl = `${window.location.origin}/s/${portalKode}`;

  const handleTemplateChange = (type: string) => {
    setSelectedTemplate(type);
    if (type === 'portal') {
      setMessage(
        targetType === 'wali'
          ? `Assalamu'alaikum Wr. Wb. Bapak/Ibu Wali dari ${namaFormatted},\n\nBerikut tautan Portal Santri resmi untuk memantau data, kehadiran, serta informasi ananda di pesantren:\n${portalUrl}\n\nKode Portal: ${portalKode}\n\nJazakumullah khairan katsiran.`
          : `Assalamu'alaikum Wr. Wb. ${namaFormatted},\n\nBerikut informasi akun portal santri Anda:\n${portalUrl}\n\nTetap semangat belajar dan beribadah di pesantren.`
      );
    } else if (type === 'perkembangan') {
      setMessage(
        `Assalamu'alaikum Wr. Wb. Bapak/Ibu Wali dari ${namaFormatted} (Kelas ${santri.kelas || '-'}),\n\nSemoga senantiasa dalam lindungan Allah SWT. Kami dari pengurus/asatidz pesantren bermaksud menyampaikan laporan perkembangan dan kabar ananda di asrama.\n\nApakah ada waktu untuk berkomunikasi lebih lanjut? Terima kasih.`
      );
    } else if (type === 'administrasi') {
      setMessage(
        `Assalamu'alaikum Wr. Wb. Kepada Yth. Bapak/Ibu Wali dari ${namaFormatted},\n\nSalam silaturahmi dari bagian administrasi dan keuangan pesantren. Mohon konfirmasi mengenai kelengkapan administrasi santri.\n\nTerima kasih atas perhatian dan kerjasamanya.`
      );
    } else {
      setMessage('');
    }
  };

  const handlePickContact = async () => {
    if ('contacts' in navigator && 'ContactsManager' in window) {
      try {
        const props = ['tel'];
        const contacts = await (navigator as any).contacts.select(props, { multiple: false });
        if (contacts && contacts[0] && contacts[0].tel && contacts[0].tel.length > 0) {
          const rawTel = contacts[0].tel[0];
          const formatted = formatPhoneNumber(rawTel);
          setPhone(formatted);
        }
      } catch (err) {
        console.warn('Batal memilih kontak:', err);
      }
    } else {
      alert('Fitur akses kontak hanya didukung di browser Android Chrome.');
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(message);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleSendWhatsApp = async () => {
    const formattedPhone = formatPhoneNumber(phone);
    if (!formattedPhone || formattedPhone.length < 9) {
      alert('Harap masukkan nomor WhatsApp yang valid (minimal 9 digit)!');
      return;
    }

    setIsSaving(true);
    try {
      const existingPhone = targetType === 'wali' ? santri.no_hp_wali : santri.no_hp_santri;
      // Simpan jika belum ada atau berbeda
      if (!existingPhone || formattedPhone !== formatPhoneNumber(existingPhone)) {
        await onSavePhone(santri.id, targetType, formattedPhone);
      }

      // Buka URL WhatsApp Standar
      const waUrl = formatWhatsAppUrl(formattedPhone, message);
      window.open(waUrl, '_blank');
      onClose();
    } catch (err: any) {
      alert('Gagal menyimpan nomor WhatsApp: ' + (err.message || 'Terjadi kesalahan'));
    } finally {
      setIsSaving(false);
    }
  };

  const currentOriginalPhone = targetType === 'wali' ? santri.no_hp_wali : santri.no_hp_santri;
  const hasPhone = Boolean(currentOriginalPhone);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
      <div 
        style={modalStyle}
        className="bg-white w-full max-w-lg rounded-3xl shadow-pop border border-slate-200/70 flex flex-col overflow-hidden max-h-[92vh] animate-in zoom-in-95 slide-in-from-bottom-4 duration-200"
      >
        
        {/* HEADER DRAGGABLE */}
        <div 
          {...handleProps}
          className="px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-900 to-emerald-800 text-white flex justify-between items-center gap-3 shrink-0 cursor-move select-none"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20">
              <MessageCircle className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg font-display tracking-tight text-white flex items-center gap-2">
                Kirim WhatsApp ke Santri / Wali
              </h3>
              <p className="text-xs text-emerald-100/90">
                Kirim pesan cepat langsung ke WhatsApp dari Buku Induk
              </p>
            </div>
          </div>
          <IconButton
            onClick={onClose}
            icon={<X className="w-5 h-5" />}
            label="Tutup"
            iconOnly={true}
            variant="ghost"
            className="text-white hover:bg-white/20"
          />
        </div>

        {/* BODY */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 text-sm">
          
          {/* INFO SANTRI */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-emerald-950 text-sm">{namaFormatted}</span>
                {santri.nis && (
                  <span className="text-[11px] font-semibold bg-white text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-200 font-mono">
                    NIS: {santri.nis}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Kelas: <strong className="text-slate-700">{santri.kelas || '-'}</strong> • Asrama: <strong className="text-slate-700">{santri.asrama || '-'}</strong>
                {santri.nama_wali ? ` • Wali: ${santri.nama_wali}` : (santri.nama_ayah ? ` • Ayah: ${santri.nama_ayah}` : '')}
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
          </div>

          {/* PILIHAN TARGET: WALI SANTRI ATAU SANTRI */}
          <div className="space-y-1.5">
            <label className="ui-label">
              Penerima WhatsApp
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetType('wali')}
                className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all ${
                  targetType === 'wali'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs ring-2 ring-emerald-500/20'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <span>Wali Santri</span>
                <span className="text-[11px] font-normal text-slate-500 font-mono">
                  {santri.no_hp_wali || '(Belum ada nomor)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTargetType('santri')}
                className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all ${
                  targetType === 'santri'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs ring-2 ring-emerald-500/20'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <span>Santri Langsung</span>
                <span className="text-[11px] font-normal text-slate-500 font-mono">
                  {santri.no_hp_santri || '(Belum ada nomor)'}
                </span>
              </button>
            </div>
          </div>

          {/* STATUS NOMOR TELEPON */}
          <div className="space-y-2">
            <label className="ui-label flex items-center justify-between">
              <span>Nomor WhatsApp {targetType === 'wali' ? 'Wali Santri' : 'Santri'}</span>
              {hasPhone && !isEditingPhone && (
                <button
                  type="button"
                  onClick={() => setIsEditingPhone(true)}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition"
                  title="Ganti nomor"
                  aria-label="Ganti nomor"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              )}
            </label>

            {!hasPhone || isEditingPhone ? (
              <div className="space-y-2">
                {!hasPhone && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p>
                      <strong>Nomor WhatsApp belum terdaftar di Buku Induk!</strong> Masukkan nomor WhatsApp {targetType === 'wali' ? 'wali santri' : 'santri'}. Nomor akan otomatis disimpan ke database santri.
                    </p>
                  </div>
                )}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
                    <input
                      type="tel"
                      placeholder="Contoh: 08123456789 atau 628123456789"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="ui-input pl-9"
                      autoFocus={!hasPhone}
                    />
                  </div>
                  {'contacts' in navigator && (
                    <IconButton
                      onClick={handlePickContact}
                      icon={<Contact className="w-4 h-4 text-emerald-700" />}
                      label="Kontak HP"
                      title="Ambil dari buku kontak ponsel"
                      variant="gray"
                      size="sm"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-slate-900 font-mono text-sm">{phone}</span>
                </div>
                <span className="ui-badge ui-badge-emerald shrink-0">
                  Tersimpan di Buku Induk
                </span>
              </div>
            )}
          </div>

          {/* TEMPLATE PESAN */}
          <div className="space-y-2">
            <label className="ui-label flex items-center justify-between">
              <span>Pilihan Template Pesan</span>
              <span className="text-[11px] text-slate-500 font-normal normal-case tracking-normal">Klik untuk mengisi teks otomatis</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => handleTemplateChange('portal')}
                className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-center flex flex-col items-center justify-center gap-1 ${
                  selectedTemplate === 'portal'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <Globe2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>Link Portal</span>
              </button>
              <button
                type="button"
                onClick={() => handleTemplateChange('perkembangan')}
                className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-center flex flex-col items-center justify-center gap-1 ${
                  selectedTemplate === 'perkembangan'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Kabar Santri</span>
              </button>
              <button
                type="button"
                onClick={() => handleTemplateChange('administrasi')}
                className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-center flex flex-col items-center justify-center gap-1 ${
                  selectedTemplate === 'administrasi'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5 text-sky-600" />
                <span>Administrasi</span>
              </button>
              <button
                type="button"
                onClick={() => handleTemplateChange('custom')}
                className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-center flex flex-col items-center justify-center gap-1 ${
                  selectedTemplate === 'custom'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                }`}
              >
                <Edit2 className="w-3.5 h-3.5 text-gray-600" />
                <span>Tulis Bebas</span>
              </button>
            </div>
          </div>

          {/* TEXTAREA PESAN */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="ui-label">
                Isi Pesan WhatsApp
              </label>
              <IconButton
                onClick={handleCopy}
                icon={isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-gray-500" />}
                label={isCopied ? 'Tersalin' : 'Salin Teks'}
                variant="ghost"
                size="sm"
              />
            </div>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tulis pesan WhatsApp Anda di sini..."
              className="ui-input leading-relaxed"
            />
          </div>

        </div>

        {/* FOOTER */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex justify-between items-center gap-3 shrink-0">
          <IconButton
            onClick={onClose}
            icon={<X className="w-4 h-4 text-gray-600" />}
            label="Batal"
            variant="gray"
            size="md"
          />

          <IconButton
            onClick={handleSendWhatsApp}
            disabled={isSaving}
            icon={isSaving ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <Send className="w-4 h-4 text-white" />}
            label={isSaving ? 'Menyimpan & Membuka...' : (!hasPhone || isEditingPhone ? 'Simpan & Buka WhatsApp' : 'Kirim via WhatsApp')}
            solid={true}
            variant="emerald"
            size="md"
          />
        </div>

      </div>
    </div>
  );
}
