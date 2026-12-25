import React, { useRef, useEffect, useState, useCallback } from 'react';
import { 
  Bold, Italic, Underline, List, ListOrdered, Palette, 
  RotateCcw, Eraser, Globe2, Eye, Lock
} from 'lucide-react';

import { sanitizeHtml, type NoteVisibility } from '../../utils/catatanFormat';

export interface SimpleRichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  visibility?: NoteVisibility;
  onVisibilityChange?: (visibility: NoteVisibility) => void;
  placeholder?: string;
  showVisibilityToggle?: boolean;
}

// Preset warna elegan dan mudah dibaca
const PRESET_COLORS = [
  { name: 'Default Gelap', value: '#1e293b' },
  { name: 'Hijau Pondok', value: '#065f46' },
  { name: 'Biru Informasi', value: '#1d4ed8' },
  { name: 'Merah Perhatian', value: '#b91c1c' },
  { name: 'Kuning Amber', value: '#b45309' },
  { name: 'Ungu Khusus', value: '#6d28d9' }
];

export const SimpleRichTextEditor: React.FC<SimpleRichTextEditorProps> = ({
  value,
  onChange,
  visibility = 'internal',
  onVisibilityChange,
  placeholder = 'Tuliskan catatan khusus santri di sini...',
  showVisibilityToggle = true
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const colorInputRef = useRef<HTMLInputElement>(null);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [activeColor, setActiveColor] = useState('#1e293b');

  // Sinkronkan isi editor dengan value dari luar (hanya saat editor tidak sedang difokuskan untuk mencegah kursor lompat)
  useEffect(() => {
    if (editorRef.current && document.activeElement !== editorRef.current) {
      const safeHtml = sanitizeHtml(value || '');
      if (editorRef.current.innerHTML !== safeHtml) {
        editorRef.current.innerHTML = safeHtml;
      }
    }
  }, [value]);

  const handleInput = useCallback(() => {
    if (editorRef.current) {
      onChange(sanitizeHtml(editorRef.current.innerHTML));
    }
  }, [onChange]);

  const executeCommand = (command: string, arg: string | undefined = undefined) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    try {
      document.execCommand(command, false, arg);
    } catch (e) {
      console.warn('Gagal mengeksekusi format editor:', e);
    }
    handleInput();
  };

  const handleApplyColor = (color: string) => {
    setActiveColor(color);
    executeCommand('foreColor', color);
    setShowColorMenu(false);
  };

  return (
    <div className="w-full flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-600 transition-all overflow-hidden">
      
      {/* 1. OPSI VISIBILITAS AKSES CATATAN */}
      {showVisibilityToggle && onVisibilityChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gradient-to-r from-slate-50 via-emerald-50/20 to-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Eye className="w-4 h-4 text-emerald-700" />
            <span>Visibilitas Catatan:</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white rounded-xl border border-slate-200 shadow-xs">
            <button
              type="button"
              onClick={() => onVisibilityChange('internal')}
              title="Hanya dapat dilihat oleh Guru, Pengurus, dan Staff khusus"
              aria-label="Khusus Role Tertentu (Guru/Pengurus)"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                visibility === 'internal'
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>Role Khusus (Internal/Guru/Pengurus)</span>
            </button>

            <button
              type="button"
              onClick={() => onVisibilityChange('public')}
              title="Dapat dilihat oleh Umum termasuk Orang Tua / Wali Santri melalui Portal Santri"
              aria-label="Bisa Dilihat Umum / Wali Santri"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                visibility === 'public'
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Globe2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Umum (Wali Santri / Publik)</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. TOOLBAR TEKS EDITOR SEDERHANA */}
      {/* Tombol format icon-only ringkas (tanpa text reveal) agar kursor/fokus stabil dan nyaman mengedit */}
      <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
        
        {/* Bold */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('bold')}
          title="Tebal (Bold)"
          aria-label="Tebal (Bold)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 transition-colors border border-transparent hover:border-emerald-200 cursor-pointer"
        >
          <Bold className="w-4 h-4" />
        </button>

        {/* Italic */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('italic')}
          title="Miring (Italic)"
          aria-label="Miring (Italic)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 transition-colors border border-transparent hover:border-emerald-200 cursor-pointer"
        >
          <Italic className="w-4 h-4" />
        </button>

        {/* Underline */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('underline')}
          title="Garis Bawah (Underline)"
          aria-label="Garis Bawah (Underline)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 transition-colors border border-transparent hover:border-emerald-200 cursor-pointer"
        >
          <Underline className="w-4 h-4" />
        </button>

        <div className="h-5 w-px bg-gray-300 mx-1" />

        {/* Bullet List */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('insertUnorderedList')}
          title="Daftar Poin (Bullet List)"
          aria-label="Daftar Poin (Bullet List)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 transition-colors border border-transparent hover:border-emerald-200 cursor-pointer"
        >
          <List className="w-4 h-4" />
        </button>

        {/* Numbering List */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('insertOrderedList')}
          title="Daftar Angka (Numbering)"
          aria-label="Daftar Angka (Numbering)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100 transition-colors border border-transparent hover:border-emerald-200 cursor-pointer"
        >
          <ListOrdered className="w-4 h-4" />
        </button>

        <div className="h-5 w-px bg-gray-300 mx-1" />

        {/* Text Color Picker & Palette */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowColorMenu(!showColorMenu)}
            title="Pilih Warna Teks"
            aria-label="Pilih Warna Teks"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors border cursor-pointer ${
              showColorMenu
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : 'text-gray-700 hover:text-emerald-800 hover:bg-emerald-50 hover:border-emerald-200 border-transparent'
            }`}
          >
            <div className="flex items-center gap-0.5">
              <Palette className="w-4 h-4" />
              <span className="w-2 h-2 rounded-full border border-gray-300 shrink-0" style={{ backgroundColor: activeColor }} />
            </div>
          </button>

          {showColorMenu && (
            <div className="absolute left-0 top-full mt-2 z-50 p-2.5 bg-white rounded-xl shadow-xl border border-gray-200 flex flex-col gap-2 min-w-[160px] animate-in fade-in-50 zoom-in-95">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-1">Pilihan Warna:</span>
              <div className="grid grid-cols-3 gap-1.5">
                {PRESET_COLORS.map(c => (
                  <button
                    key={c.value}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleApplyColor(c.value)}
                    title={c.name}
                    aria-label={c.name}
                    className="flex flex-col items-center justify-center p-1.5 rounded-lg border hover:scale-105 transition-all text-[10px] font-bold cursor-pointer"
                    style={{ borderColor: c.value === activeColor ? c.value : '#e2e8f0' }}
                  >
                    <span className="w-4 h-4 rounded-full shadow-2xs" style={{ backgroundColor: c.value }} />
                  </button>
                ))}
              </div>
              
              <div className="border-t border-gray-100 pt-1.5 mt-1">
                <label className="flex items-center justify-between text-xs font-semibold text-gray-700 cursor-pointer px-1 hover:text-emerald-700">
                  <span>Warna Lainnya</span>
                  <input
                    ref={colorInputRef}
                    type="color"
                    value={activeColor}
                    onChange={(e) => handleApplyColor(e.target.value)}
                    className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Bersihkan Format */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('removeFormat')}
          title="Hapus Format Teks"
          aria-label="Hapus Format Teks"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-rose-700 hover:bg-rose-50 active:bg-rose-100 transition-colors border border-transparent hover:border-rose-200 cursor-pointer"
        >
          <Eraser className="w-4 h-4" />
        </button>

        {/* Undo */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => executeCommand('undo')}
          title="Urungkan Perubahan (Undo)"
          aria-label="Urungkan Perubahan (Undo)"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-700 hover:text-gray-900 hover:bg-gray-200 active:bg-gray-300 transition-colors border border-transparent hover:border-gray-300 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 3. AREA KONTEN EDITABLE */}
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        data-placeholder={placeholder}
        className="rich-text-editor-content w-full min-h-[120px] max-h-[300px] p-3 text-sm text-gray-800 outline-none overflow-y-auto leading-relaxed focus:bg-emerald-50/5 empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 empty:before:italic empty:before:pointer-events-none [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2 [&_li]:my-1"
        style={{
          listStylePosition: 'outside'
        }}
      />
    </div>
  );
};

export default SimpleRichTextEditor;
