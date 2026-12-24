import React, { useEffect } from 'react';
import { Image as ImageIcon, Package, TrendingDown, X } from 'lucide-react';
import type { InventoryItem } from '../types/abms';
import type { OrderSuggestionRow } from '../utils/ledgerAssistant';
import { formatPKR } from '../utils/calculations';

interface ItemDetailModalProps {
  item: InventoryItem | null;
  reservedQty?: number;
  suggestion?: OrderSuggestionRow | null;
  isUr?: boolean;
  onClose: () => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  reservedQty = 0,
  suggestion,
  isUr = false,
  onClose,
}) => {
  useEffect(() => {
    if (!item) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const available = Math.max(0, Number((item.inHand - reservedQty).toFixed(3)));
  const last30Sale = suggestion?.last30DaysSaleQty ?? 0;
  const dailyAvg = suggestion?.dailyAvgSale ?? 0;
  const daysLeft = suggestion?.daysStockLeft ?? null;
  const status = suggestion?.status ?? 'no_sale';

  const statusBadgeClass =
    status === 'urgent'
      ? 'border-red-500/60 bg-red-950/60 text-red-200'
      : status === 'soon'
      ? 'border-amber-500/60 bg-amber-950/60 text-amber-200'
      : status === 'high'
      ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-200'
      : status === 'normal'
      ? 'border-sky-500/60 bg-sky-950/60 text-sky-200'
      : 'border-slate-500/50 bg-slate-800/80 text-slate-200';

  const statusLabel =
    status === 'no_sale'
      ? 'No Sale'
      : status === 'urgent'
      ? 'Urgent'
      : status === 'soon'
      ? 'Order Soon'
      : status === 'high'
      ? 'Stock High'
      : 'Normal';

  const orderMessage =
    last30Sale <= 0
      ? 'Sale Nahi Hai - Order Mat Karo'
      : isUr
      ? suggestion?.suggestionTextUr || ''
      : suggestion?.suggestionTextEn || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Item detail ${item.sku}`}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[#D4AF37]/60 bg-[#13233F] p-5 shadow-2xl space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#243B61] pb-3">
          <div className="min-w-0">
            <p className="text-xs font-mono-num font-bold text-[#D4AF37]">{item.sku}</p>
            <h3 className="text-base sm:text-lg font-bold text-white break-words">
              {item.name || '—'}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close item detail"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[#243B61] text-slate-300 hover:border-[#D4AF37] hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Photo (ONLY shown in Detail view, never in list!) */}
        <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
          <div className="w-32 h-32 rounded-xl border border-[#243B61] bg-[#0A1628] overflow-hidden shrink-0 flex flex-col items-center justify-center text-slate-500">
            {item.photoUrl ? (
              <img
                src={item.photoUrl}
                alt={item.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                <ImageIcon className="w-8 h-8 mb-1 opacity-50" />
                <span className="text-[11px]">{isUr ? 'کوئی تصویر نہیں' : 'No Photo'}</span>
              </>
            )}
          </div>

          <div className="flex-1 w-full grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
              <p className="text-[10px] text-slate-400">Category</p>
              <p className="font-semibold text-white">{item.category || '—'}</p>
            </div>
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
              <p className="text-[10px] text-slate-400">Sub-Category</p>
              <p className="font-semibold text-white">{item.subCategory || '—'}</p>
            </div>
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
              <p className="text-[10px] text-slate-400">Shape</p>
              <p className="font-semibold text-white">{item.shape || '—'}</p>
            </div>
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
              <p className="text-[10px] text-slate-400">Size</p>
              <p className="font-semibold text-white">{item.size || '—'}</p>
            </div>
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
              <p className="text-[10px] text-slate-400">Colour</p>
              <p className="font-semibold text-white">{item.colour || '—'}</p>
            </div>
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
              <p className="text-[10px] text-slate-400">Sale Price</p>
              <p className="font-semibold font-mono-num text-[#D4AF37]">
                {formatPKR(item.salePricePkr)}
              </p>
            </div>
          </div>
        </div>

        {/* Stock & 30-day Sale Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400 inline-flex items-center gap-1">
              <Package className="w-3 h-3" /> Current Stock
            </p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-emerald-300">
              {item.inHand} {item.unit}
            </p>
            {reservedQty > 0 && (
              <p className="text-[10px] text-amber-300 font-mono-num">
                Avail: {available} {item.unit}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Last 30 Days Sale</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-white">
              {last30Sale > 0 ? `${last30Sale} ${item.unit}` : 'No Sale'}
            </p>
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Daily Avg Sale</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-sky-300">
              {dailyAvg > 0 ? `${Number(dailyAvg.toFixed(2))} ${item.unit}` : '0'}
            </p>
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400 inline-flex items-center gap-1">
              <TrendingDown className="w-3 h-3" /> Stock Left
            </p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-amber-300">
              {daysLeft !== null ? `${daysLeft} Din` : '—'}
            </p>
          </div>
        </div>

        {/* Status & Smart Order Message */}
        <div className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${statusBadgeClass}`}>
          <span className="text-xs font-bold uppercase">{statusLabel}</span>
          <span className="text-xs font-semibold">{orderMessage}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
          <span>Batch: {item.batch || '—'} · Supplier: {item.supplier || '—'}</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] cursor-pointer"
          >
            {isUr ? 'بند کریں' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
