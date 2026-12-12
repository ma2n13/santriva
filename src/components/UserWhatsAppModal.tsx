import { useState, useEffect } from 'react';
import { 
  X, Phone, Contact, Copy, Check, 
  AlertCircle, Edit2, Loader2, UserCheck
} from 'lucide-react';
import { IconButton } from './common/IconButton';
import { WhatsAppIcon } from './common/WhatsAppIcon';
import { formatPhoneNumber, formatWhatsAppUrl } from '../utils/phoneFormat';
import { useDraggableModal } from '../hooks/useDraggableModal';
import { parseUserRoles, formatRolesDisplay } from '../utils/roleUtils';

interface UserWhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: {
    id?: string;
    nama_lengkap: string;
    email: string;
    phone?: string;
    roles?: string[];
    usulan_role?: string;
    master_role?: { nama_role: string };
    labels?: string[];
  } | null;
  onSavePhone: (email: string, phone: string) => Promise<void>;
}

export default function UserWhatsAppModal({
  isOpen,
  onClose,
  user,
  onSavePhone
}: UserWhatsAppModalProps) {
  const { handleProps, modalStyle } = useDraggableModal(isOpen);
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<string>('aktivasi');
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (isOpen && user) {
      const initialPhone = user.phone || '';
      setPhone(initialPhone);
      setIsEditingPhone(!initialPhone);

      const parsedRoles = parseUserRoles(user);
      const roleName = formatRolesDisplay(parsedRoles) || 'Ustadz/Kyai';
      const defaultMsg = `Assalamu'alaikum Wr. Wb. Ustadz/Kyai ${user.nama_lengkap},\n\nAkun Anda di sistem Santriva telah aktif sebagai ${roleName}.\nEmail login: ${user.email}\n\nJazakumullah khairan katsiran.`;
      setMessage(defaultMsg);
      setSelectedTemplate('aktivasi');
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleTemplateChange = (type: string) => {
    setSelectedTemplate(type);
    const roleName = user.master_role?.nama_role || user.usulan_role || 'Ustadz/Kyai';
    if (type === 'aktivasi') {
      setMessage(`Assalamu'alaikum Wr. Wb. Ustadz/Kyai ${user.nama_lengkap},\n\nAkun Anda di sistem Santriva telah aktif sebagai ${roleName}.\nEmail login: ${user.email}\n\nJazakumullah khairan katsiran.`);
    } else if (type === 'koordinasi') {
      setMessage(`Assalamu'alaikum Wr. Wb. Ustadz/Kyai ${user.nama_lengkap},\n\nMohon izin koordinasi terkait kegiatan dan tugas pesantren di Santriva. Apakah ada waktu luang untuk berkomunikasi?\n\nTerima kasih.`);
    } else if (type === 'pengingat') {
      setMessage(`Assalamu'alaikum Wr. Wb. Ustadz/Kyai ${user.nama_lengkap},\n\nMengingatkan kembali untuk kelengkapan administrasi/input data santri di portal Santriva.\n\nTerima kasih atas kerjasamanya.`);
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
      // Simpan nomor jika belum ada atau jika telah diubah
      if (!user.phone || formattedPhone !== formatPhoneNumber(user.phone)) {
        await onSavePhone(user.email, formattedPhone);
      }

      // Buka tautan WhatsApp Standar
      const waUrl = formatWhatsAppUrl(formattedPhone, message);
      window.open(waUrl, '_blank');
      onClose();
    } catch (err: any) {
      alert('Gagal menyimpan nomor WhatsApp: ' + (err.message || 'Terjadi kesalahan'));
    } finally {
      setIsSaving(false);
    }
  };

  const hasPhone = Boolean(user.phone);

  return (
    <div className="ui-overlay">
      <div 
        style={modalStyle}
        className="ui-modal w-full max-w-lg flex flex-col max-h-[90vh]"
      >
        
        {/* HEADER DRAGGABLE */}
        <div 
          {...handleProps}
          className="px-6 py-4 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex justify-between items-center shrink-0 cursor-move select-none"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#25D366] flex items-center justify-center border border-white/20 shadow-xs">
              <WhatsAppIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-black text-lg font-display tracking-tight text-white flex items-center gap-2">
                Kirim WhatsApp ke Pengguna
              </h3>
              <p className="text-xs text-emerald-100/90 font-medium">
                Komunikasi cepat &amp; terpadu dengan staf/pengurus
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
        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          
          {/* INFO PENGGUNA */}
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-emerald-950 text-sm">{user.nama_lengkap}</span>
                <span className="text-[10px] font-bold bg-white text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-200">
                  {user.master_role?.nama_role || user.usulan_role || 'Staff'}
                </span>
              </div>
              <p className="text-xs text-gray-500 font-mono">{user.email}</p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          {/* STATUS NOMOR TELEPON */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center justify-between">
              <span>Nomor WhatsApp Tujuan</span>
              {hasPhone && !isEditingPhone && (
                <button
                  type="button"
                  onClick={() => setIsEditingPhone(true)}
                  className="text-emerald-700 hover:text-emerald-900 text-xs font-semibold flex items-center gap-1 hover:underline"
                >
                  <Edit2 className="w-3 h-3" /> Ganti Nomor
                </button>
              )}
            </label>

            {!hasPhone || isEditingPhone ? (
              <div className="space-y-2">
                {!hasPhone && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p>
                      <strong>Nomor WhatsApp belum terdaftar!</strong> Silakan masukkan nomor WhatsApp pengguna ini terlebih dahulu. Nomor akan otomatis tersimpan ke profil pengguna.
                    </p>
                  </div>
                )}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                    <input
                      type="tel"
                      placeholder="Contoh: 08123456789 atau 628123456789"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 border border-emerald-300 rounded-xl text-xs sm:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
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
              <div className="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-xl">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-emerald-600" />
                  <span className="font-bold text-gray-900 font-mono text-sm">{phone}</span>
                </div>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                  Terdaftar
                </span>
              </div>
            )}
          </div>

          {/* TEMPLATE PESAN */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
              Pilihan Template Pesan Cepat
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleTemplateChange('aktivasi')}
                className={`p-2 rounded-xl text-xs font-bold border transition-all text-center ${
                  selectedTemplate === 'aktivasi'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                Info Akun
              </button>
              <button
                type="button"
                onClick={() => handleTemplateChange('koordinasi')}
                className={`p-2 rounded-xl text-xs font-bold border transition-all text-center ${
                  selectedTemplate === 'koordinasi'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                Koordinasi
              </button>
              <button
                type="button"
                onClick={() => handleTemplateChange('custom')}
                className={`p-2 rounded-xl text-xs font-bold border transition-all text-center ${
                  selectedTemplate === 'custom'
                    ? 'bg-emerald-100 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                Tulis Bebas
              </button>
            </div>
          </div>

          {/* TEXTAREA PESAN */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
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
              className="w-full p-3 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium focus:ring-2 focus:ring-emerald-500 outline-none leading-relaxed bg-gray-50/50 focus:bg-white transition-colors"
            />
          </div>

        </div>

        {/* FOOTER */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-between items-center gap-3 shrink-0">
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
            icon={isSaving ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <WhatsAppIcon className="w-4 h-4 text-white" />}
            label={isSaving ? 'Menyimpan & Membuka...' : (!hasPhone || isEditingPhone ? 'Simpan & Buka WhatsApp' : 'Kirim via WhatsApp')}
            solid={true}
            variant="whatsapp"
            size="md"
          />
        </div>

      </div>
    </div>
  );
}
