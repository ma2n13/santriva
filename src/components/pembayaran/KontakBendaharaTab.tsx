import React, { useState, useEffect } from 'react';
import { bayarSupabase } from '../../lib/bayarSupabase';
import { Plus, Edit, Trash2, X, Check, Contact, ShieldAlert, Phone } from 'lucide-react';
import { IconButton } from '../common/IconButton';

export default function KontakBendaharaTab() {
  const [bendahara, setBendahara] = useState<any[]>([]);
  const [allLabels, setAllLabels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<{
    id: string | null;
    name: string;
    phone: string;
    labels: string[];
  }>({ id: null, name: '', phone: '', labels: [] });

  const customOrder = [
    "Kelas 7", "Kelas 7 PUTRA", "Kelas 7 PUTRI",
  "Kelas 8", "Kelas 8 PUTRA", "Kelas 8 PUTRI",
  "Kelas 9", "Kelas 9 PUTRA", "Kelas 9 PUTRI",
  "Kelas 10", "Kelas 10 PUTRA", "Kelas 10 PUTRI",
  "Kelas 11", "Kelas 11 PUTRA", "Kelas 11 PUTRI",
  "Kelas 12", "Kelas 12 PUTRA", "Kelas 12 PUTRI"
  ];

  const parseTags = (tagString?: string): string[] => {
    return (tagString || '').split(',').map(t => {
      const str = t.trim();
      if (!str) return '';
      if (str.toLowerCase().startsWith('kelas')) {
        return 'Kelas ' + str.substring(5).trim().toUpperCase();
      }
      return str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
    }).filter(Boolean);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const { data: bData } = await bayarSupabase
        .from('bendahara')
        .select('*')
        .order('name', { ascending: true });

      // Juga gabungkan dari user_roles (role = 'bendahara')
      const { data: uData } = await bayarSupabase
        .from('user_roles')
        .select('*')
        .eq('role', 'bendahara');

      const mergedList = [...(bData || [])];
      (uData || []).forEach((u: any) => {
        if (!mergedList.some(b => (b.name || '').toLowerCase() === (u.name || '').toLowerCase())) {
          mergedList.push({
            id: u.email,
            name: u.name,
            phone: u.phone || '',
            labels: u.labels || [],
            isFromUserRole: true
          });
        }
      });

      setBendahara(mergedList);

      const { data: sData } = await bayarSupabase.from('santri').select('tag');
      const tags = [...new Set((sData || []).flatMap((s: any) => parseTags(s.tag)))].sort((a, b) => {
        const indexA = customOrder.indexOf(a);
        const indexB = customOrder.indexOf(b);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return a.localeCompare(b);
      });
      setAllLabels(tags);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handlePickContact = async () => {
    const supported = 'contacts' in navigator && 'ContactsManager' in window;
    if (supported) {
      try {
        const props = ['tel', 'name'];
        const opts = { multiple: false };
        const contacts = await (navigator as any).contacts.select(props, opts);
        if (contacts.length > 0 && contacts[0].tel && contacts[0].tel.length > 0) {
          let number = contacts[0].tel[0].replace(/\D/g, '');
          if (number.startsWith('0')) number = '62' + number.substring(1);
          setFormData(prev => ({ ...prev, phone: number }));
        }
      } catch (ex) { 
        console.error(ex); 
      }
    } else { 
      alert('Fitur akses kontak hanya didukung di browser Chrome Android.'); 
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const dataToSave = { 
        name: formData.name, 
        phone: formData.phone ? formData.phone.replace(/\D/g, '') : '', 
        labels: formData.labels 
      };

      if (formData.id && !formData.id.includes('@')) {
        await bayarSupabase.from('bendahara').update(dataToSave).eq('id', formData.id);
      } else {
        await bayarSupabase.from('bendahara').insert([dataToSave]);
      }

      // Jika ada di user_roles dengan nama sama, perbarui juga
      await bayarSupabase
        .from('user_roles')
        .update({ phone: dataToSave.phone, labels: dataToSave.labels })
        .ilike('name', dataToSave.name);
      
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      alert('Gagal menyimpan kontak bendahara: ' + error.message);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Hapus kontak bendahara ${name}?`)) return;
    if (!id.includes('@')) {
      await bayarSupabase.from('bendahara').delete().eq('id', id);
    } else {
      await bayarSupabase.from('user_roles').update({ phone: '', labels: [] }).eq('email', id);
    }
    fetchData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-emerald-950 font-display">Kontak WhatsApp Bendahara</h2>
          <p className="text-xs text-gray-500 mt-0.5">Atur nomor WhatsApp dan label/kelas yang dikelola bendahara untuk tombol konfirmasi wali santri.</p>
        </div>

        <IconButton 
          onClick={() => { setFormData({ id: null, name: '', phone: '', labels: [] }); setIsModalOpen(true); }}
          icon={<Plus size={18} className="text-white" />}
          label="Tambah Bendahara"
          variant="emerald"
          size="md"
        />
      </div>

      <div className="bg-sky-50 border border-sky-100 p-4.5 rounded-2xl flex items-start gap-3 text-sky-950 text-xs font-medium leading-relaxed shadow-xs">
        <ShieldAlert size={22} className="shrink-0 text-sky-600 mt-0.5" />
        <p>
          Kontak di bawah ini digunakan secara otomatis oleh tombol <b>"Hubungi Bendahara"</b> di halaman Portal Terpadu Santri (<code>/s/:kode_unik</code> tab Keuangan). Sistem akan mengarahkan pesan WhatsApp ke nomor bendahara sesuai dengan kelas atau label yang dikelola.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full text-center py-12 font-bold text-slate-400 animate-pulse">
            Memuat daftar bendahara...
          </div>
        ) : bendahara.length === 0 ? (
          <div className="col-span-full text-center py-12 font-bold text-slate-400 bg-white rounded-3xl border border-slate-100">
            Belum ada kontak bendahara tersimpan.
          </div>
        ) : (
          bendahara.map(b => (
            <div key={b.id || b.name} className="bg-white p-5 rounded-2xl shadow-xs border border-emerald-100 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className="font-black text-slate-800 text-base">{b.name}</h3>
                  <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full font-bold uppercase">
                    Bendahara
                  </span>
                </div>
                <p className="text-xs text-slate-600 font-bold mb-3 flex items-center gap-1.5">
                  <Phone size={13} className="text-emerald-700" />
                  {b.phone || <span className="text-slate-400 italic font-normal">Belum set no WA</span>}
                </p>

                <div className="mb-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2">Mengelola Label/Kelas:</p>
                  <div className="flex flex-wrap gap-1">
                    {(b.labels || []).length === 0 ? (
                      <span className="text-xs italic text-slate-400">Belum ada label/kelas</span>
                    ) : (
                      b.labels.map((l: string) => (
                        <span key={l} className="text-[10px] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md font-bold uppercase tracking-wider text-slate-700">
                          {l}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2 border-t border-slate-100 pt-3">
                <IconButton
                  label="Edit Bendahara"
                  icon={<Edit size={14} className="text-amber-700" />}
                  iconOnly={true}
                  variant="gray"
                  size="sm"
                  onClick={() => { setFormData(b); setIsModalOpen(true); }}
                />
                <IconButton
                  label="Hapus Bendahara"
                  icon={<Trash2 size={14} className="text-rose-600" />}
                  iconOnly={true}
                  variant="gray"
                  size="sm"
                  onClick={() => handleDelete(b.id, b.name)}
                />
              </div>
            </div>
          ))
        )}
      </div>

      {isModalOpen && (
        <div className="ui-overlay">
          <div className="ui-modal p-6 md:p-8 w-full max-w-md overflow-y-auto border-t-8 border-emerald-800">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-black text-xl text-slate-900 font-display">
                {formData.id ? 'Edit Kontak Bendahara' : 'Tambah Kontak Bendahara'}
              </h3>
              <IconButton 
                label="Tutup" 
                icon={<X size={18}/>} 
                iconOnly={true} 
                variant="ghost" 
                onClick={() => setIsModalOpen(false)} 
              />
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Nama Bendahara</label>
                <input 
                  required 
                  value={formData.name} 
                  onChange={e => setFormData({ ...formData, name: e.target.value })} 
                  className="w-full border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold text-slate-700 transition" 
                  placeholder="Misal: Ustadz Fahrudin"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Nomor WhatsApp</label>
                <div className="flex gap-2">
                  <input 
                    required 
                    type="tel" 
                    value={formData.phone} 
                    onChange={e => setFormData({ ...formData, phone: e.target.value })} 
                    placeholder="Contoh: 62812345678" 
                    className="flex-1 border border-slate-200 bg-slate-50 focus:bg-white rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500/20 font-bold text-slate-700 transition" 
                  />
                  <button 
                    type="button" 
                    onClick={handlePickContact} 
                    className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 px-4 py-3 rounded-xl font-bold transition flex items-center shadow-xs"
                    title="Pilih dari kontak HP"
                  >
                    <Contact size={20} />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-widest">Label/Kelas yang Dikelola</label>
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 max-h-48 overflow-y-auto">
                  {allLabels.length === 0 ? (
                    <p className="text-xs italic text-slate-400">Belum ada label di sistem</p>
                  ) : (
                    allLabels.map(l => (
                      <label key={l} className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer p-1 rounded hover:bg-slate-200/50 transition">
                        <input 
                          type="checkbox" 
                          checked={(formData.labels || []).includes(l)} 
                          onChange={(e) => {
                            if (e.target.checked) setFormData({ ...formData, labels: [...(formData.labels || []), l] });
                            else setFormData({ ...formData, labels: (formData.labels || []).filter(t => t !== l) });
                          }} 
                          className="accent-emerald-700 w-4 h-4 rounded" 
                        />
                        {l}
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 mt-4">
                <IconButton
                  type="button"
                  label="Batal"
                  icon={<X size={16} />}
                  variant="gray"
                  size="md"
                  onClick={() => setIsModalOpen(false)}
                />
                <IconButton
                  type="submit"
                  label="Simpan Kontak"
                  icon={<Check size={16} />}
                  variant="emerald"
                  size="md"
                />
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
