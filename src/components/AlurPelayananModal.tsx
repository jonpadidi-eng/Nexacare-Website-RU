import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface AlurPelayananModalProps {
  open: boolean;
  onClose: () => void;
  primaryColor: string;
  puskesmasName: string;
}

const STEPS = [
  {
    step: '01',
    title: 'Meja Informasi & Nomor Antrean',
    desc: 'Pengunjung mengambil nomor antrean pendaftaran sesuai tujuan klaster layanan (Ibu & Anak, Dewasa & Lansia, Gigi, atau UGD untuk kasus darurat).',
  },
  {
    step: '02',
    title: 'Loket Pendaftaran Resmi',
    desc: 'Tunjukkan kartu identitas atau kepesertaan JKN/BPJS secara langsung kepada petugas loket. Data identitas dijaga kerahasiaannya dalam sistem rekam medis internal.',
  },
  {
    step: '03',
    title: 'Skrining Awal & Pemeriksaan Klaster',
    desc: 'Petugas melakukan pemeriksaan tanda vital awal (tekanan darah, tinggi/berat badan) lalu mengarahkan ke ruang konsultasi dokter, bidan, atau perawat.',
  },
  {
    step: '04',
    title: 'Penunjang Laboratorium atau Farmasi',
    desc: 'Bila diperlukan pemeriksaan laboratorium dasar atau pengambilan obat, pengunjung menuju loket penunjang dan menerima edukasi cara minum obat.',
  },
];

export const AlurPelayananModal: React.FC<AlurPelayananModalProps> = ({
  open,
  onClose,
  primaryColor,
  puskesmasName,
}) => {
  useEffect(() => {
    if (!open) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alur-modal-title"
    >
      <div className="w-full sm:max-w-xl bg-white sm:rounded-xl rounded-t-xl border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500 font-medium">{puskesmasName}</p>
            <h2 id="alur-modal-title" className="text-lg font-display font-bold text-slate-900">
              Alur Pelayanan Rawat Jalan
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            aria-label="Tutup panduan alur pelayanan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {STEPS.map((item) => (
            <div key={item.step} className="flex items-start gap-4 pb-5 border-b border-slate-100 last:border-b-0 last:pb-0">
              <span
                className="font-mono-tabular text-sm font-semibold px-2.5 py-1 rounded-md text-white shrink-0"
                style={{ backgroundColor: primaryColor }}
              >
                {item.step}
              </span>
              <div>
                <h3 className="text-sm font-display font-semibold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-semibold text-white rounded-lg min-h-[44px]"
            style={{ backgroundColor: primaryColor }}
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
};
