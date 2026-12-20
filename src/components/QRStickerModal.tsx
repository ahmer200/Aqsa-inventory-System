import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { InventoryItem } from '../types/abms';

interface QRStickerModalProps {
  item: InventoryItem | null;
  onClose: () => void;
}

export const QRStickerModal: React.FC<QRStickerModalProps> = ({ item, onClose }) => {
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (!item) return;
    const payload = JSON.stringify({
      sku: item.sku,
      name: item.name,
      batch: item.batch,
      price: item.salePricePkr,
    });
    QRCode.toDataURL(payload, { width: 160, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [item]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`QR Sticker ${item.sku}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
    >
      <div className="w-full max-w-sm">
        <div className="no-print mb-3 flex items-center justify-between rounded-xl border border-[#243B61] bg-[#13233F] px-4 py-2.5">
          <span className="text-xs font-semibold text-[#D4AF37]">SKU QR Sticker</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Sticker
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] px-3 py-1.5 text-xs text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>
        </div>

        <div className="abms-print-surface bg-white text-black rounded-lg p-5 border-2 border-black text-center">
          <p className="text-xs font-bold tracking-widest uppercase">N.A GEM&apos;S</p>
          <div className="my-2 flex justify-center">
            {qrUrl && <img src={qrUrl} alt={`QR for ${item.sku}`} className="w-32 h-32" />}
          </div>
          <p className="font-mono-num text-base font-bold">{item.sku}</p>
          <p className="text-xs font-semibold mt-0.5">{item.name}</p>
          <p className="text-[11px] text-neutral-700 mt-0.5">
            {item.size || '—'} · {item.colour || '—'} · Batch {item.batch || '—'}
          </p>
          <p className="font-mono-num text-sm font-bold mt-1">
            Rs {item.salePricePkr.toLocaleString('en-PK')} / {item.unit}
          </p>
        </div>
      </div>
    </div>
  );
};
