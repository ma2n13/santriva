import React from 'react';
import { Globe2, Link as LinkIcon, Lock, MessageCircle } from 'lucide-react';
import type { Santri } from '../../types';
import { IconButton } from '../common/IconButton';
import { formatSantriName } from '../../utils/nameFormat';
import { formatSantriStatus } from '../../utils/statusFormat';
import { parseDualCatatanPayload } from '../../utils/catatanFormat';
import { formatSingleTagLabel } from '../../services/labelService';
import { formatDateDisplay } from '../../utils/santriFormHelpers';

export interface SantriTableRowProps {
  s: Santri & { catatan?: string };
  isSelected: boolean;
  onSelect: (id: string) => void;
  onEdit: (s: Santri & { catatan?: string }) => void;
  onCopyLink: (kode: string) => void;
  onOpenWa?: (s: Santri & { catatan?: string }) => void;
}

export const SantriTableRow = React.memo(({
  s,
  isSelected,
  onSelect,
  onEdit,
  onCopyLink,
  onOpenWa,
}: SantriTableRowProps) => {
  return (
    <tr className={`transition-colors ${isSelected ? 'bg-emerald-100/50' : 'hover:bg-emerald-50/50'}`}>
      <td className="px-2.5 py-2 text-center">
        <input
          type="checkbox"
          aria-label={`Pilih ${formatSantriName(s.nama_lengkap)}`}
          className="w-4 h-4 cursor-pointer"
          checked={isSelected}
          onChange={() => onSelect(s.id)}
        />
      </td>
      <td className="px-2.5 py-2 whitespace-nowrap">
        <div className="flex items-center gap-1.5 flex-nowrap shrink-0">
          <button
            type="button"
            onClick={() => onEdit(s)}
            className="font-bold text-emerald-800 hover:underline text-left cursor-pointer"
          >
            {formatSantriName(s.nama_lengkap)}
          </button>
          <IconButton
            onClick={() => onOpenWa?.(s)}
            icon={<MessageCircle className="w-3.5 h-3.5 text-emerald-600" />}
            title={s.no_hp_wali || s.no_hp_santri ? `Kirim WhatsApp (${s.no_hp_wali || s.no_hp_santri})` : 'Kirim WhatsApp (Isi nomor terlebih dahulu)'}
            aria-label="Kirim WhatsApp ke santri atau wali"
            label="WhatsApp"
            iconOnly={true}
            variant="ghost"
            size="sm"
          />
          <IconButton
            onClick={() => onCopyLink(s.kode_unik || '')}
            icon={<LinkIcon className="w-3.5 h-3.5" />}
            title="Salin Link Portal Santri"
            aria-label="Salin Link Portal Santri"
            label="Salin Link"
            iconOnly={true}
            variant="ghost"
            size="sm"
          />
        </div>
      </td>
      <td className="px-2.5 py-2 font-mono tabular-nums">{s.nis || '-'}</td>
      <td className="px-2.5 py-2">
        <span className="bg-slate-100 text-slate-800 border border-slate-200/80 px-2 py-0.5 rounded-lg font-semibold">
          {s.kelas || '-'}
        </span>
      </td>
      <td className="px-2.5 py-2">
        {s.asrama ? (
          <div className="flex flex-wrap gap-1 max-w-[200px]">
            {s.asrama.split(',').map((tag: string) => formatSingleTagLabel(tag)).filter(Boolean).map((tag: string, i: number) => (
              <span key={i} className="inline-block px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {tag}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-slate-400">-</span>
        )}
      </td>
      <td className="px-2.5 py-2">
        <span className={`ui-badge uppercase ${formatSantriStatus(s.status) === 'Aktif' ? 'ui-badge-emerald' : 'ui-badge-rose'}`}>
          {formatSantriStatus(s.status)}
        </span>
      </td>
      <td className="px-2.5 py-2 font-semibold">{s.jenis_kelamin === 'Laki-laki' ? 'L' : 'P'}</td>
      <td className="px-2.5 py-2 font-semibold text-emerald-700 tabular-nums">{formatDateDisplay(s.tahun_masuk)}</td>
      <td className="px-2.5 py-2 font-semibold text-rose-700 tabular-nums">{formatDateDisplay(s.tahun_keluar)}</td>
      <td className="px-2.5 py-2">{s.tempat_lahir || '-'}</td>
      <td className="px-2.5 py-2 tabular-nums">{formatDateDisplay(s.tanggal_lahir)}</td>
      <td className="px-2.5 py-2">
        {s.no_hp_santri ? (
          <button
            type="button"
            onClick={() => onOpenWa?.(s)}
            className="hover:underline flex items-center gap-1 text-emerald-800 font-mono tabular-nums transition-colors"
            title="Kirim pesan WhatsApp ke santri"
          >
            <span>{s.no_hp_santri}</span>
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenWa?.(s)}
            className="text-[10px] text-slate-400 hover:text-emerald-700 hover:underline"
            title="Klik untuk isi nomor HP Santri dan kirim WhatsApp"
          >
            + No HP
          </button>
        )}
      </td>
      <td className="px-2.5 py-2">{s.provinsi || '-'}</td>
      <td className="px-2.5 py-2">{s.kabupaten_kota || '-'}</td>
      <td className="px-2.5 py-2">{s.kecamatan || '-'}</td>
      <td className="px-2.5 py-2">{s.desa_kelurahan || '-'}</td>
      <td className="px-2.5 py-2 truncate max-w-[150px]" title={s.alamat_jalan || ''}>{s.alamat_jalan || '-'}</td>
      <td className="px-2.5 py-2 font-mono tabular-nums">{s.kode_pos || '-'}</td>
      <td className="px-2.5 py-2">{s.nama_ayah || '-'}</td>
      <td className="px-2.5 py-2">{s.pekerjaan_ayah || '-'}</td>
      <td className="px-2.5 py-2">{s.nama_ibu || '-'}</td>
      <td className="px-2.5 py-2">{s.pekerjaan_ibu || '-'}</td>
      <td className="px-2.5 py-2">{s.nama_wali || '-'}</td>
      <td className="px-2.5 py-2">
        {s.no_hp_wali ? (
          <button
            type="button"
            onClick={() => onOpenWa?.(s)}
            className="hover:underline flex items-center gap-1 text-emerald-800 font-mono tabular-nums transition-colors"
            title="Kirim pesan WhatsApp ke wali santri"
          >
            <span>{s.no_hp_wali}</span>
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenWa?.(s)}
            className="text-[10px] text-slate-400 hover:text-emerald-700 hover:underline"
            title="Klik untuk isi nomor HP Wali dan kirim WhatsApp"
          >
            + No Wali
          </button>
        )}
      </td>
      <td className="px-2.5 py-2 truncate max-w-[180px]">
        {(() => {
          const dual = parseDualCatatanPayload(s.catatan);
          const internalPlain = dual.internal.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
          const publicPlain = dual.public.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
          if (!internalPlain && !publicPlain) return '-';
          const combinedTitle = [
            internalPlain ? `[Khusus/Internal]: ${internalPlain}` : '',
            publicPlain ? `[Umum/Publik]: ${publicPlain}` : '',
          ].filter(Boolean).join('\n');
          return (
            <div className="flex items-center gap-1 flex-wrap" title={combinedTitle}>
              {internalPlain && (
                <span className="bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-0.5 shrink-0">
                  <Lock className="w-2.5 h-2.5 text-amber-700" /> Khusus
                </span>
              )}
              {publicPlain && (
                <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-0.5 shrink-0">
                  <Globe2 className="w-2.5 h-2.5 text-emerald-700" /> Umum
                </span>
              )}
              <span className="truncate max-w-[85px] text-xs text-slate-600">{internalPlain || publicPlain}</span>
            </div>
          );
        })()}
      </td>
      <td className="px-2.5 py-2 font-medium text-emerald-900 tabular-nums">{formatDateDisplay(s.tanggal_masuk)}</td>
      <td className="px-2.5 py-2">
        <span className={`ui-badge ${s.status_sinkronisasi === 'Tersinkron' ? 'ui-badge-sky' : s.status_sinkronisasi === 'Dimodifikasi Manual' ? 'ui-badge-amber' : 'ui-badge-slate'}`}>
          {s.status_sinkronisasi || 'Belum Sinkron'}
        </span>
      </td>
    </tr>
  );
});
