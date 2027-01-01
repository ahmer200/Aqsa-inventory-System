import React, { useEffect } from 'react';
import { Image as ImageIcon, Package, TrendingDown, X } from 'lucide-react';
import type { InventoryItem } from '../types/abms';
import type { OrderSuggestionRow } from '../utils/ledgerAssistant';
import { calcOneTpWeightGrams, formatOneTpWeight, formatPKR } from '../utils/calculations';
import {
  extractOldSku,
  getUnitBadgeClasses,
  normalizeUnitLabel,
} from '../utils/naGemsInventoryCleanup';

interface ItemDetailModalProps {
  item: InventoryItem | null;
  reservedQty?: number;
  suggestion?: OrderSuggestionRow | null;
  isUr?: boolean;
  onClose: () => void;
  onEdit?: (item: InventoryItem) => void;
}

function formatRmbExact(value: number): string {
  const num = Number(value) || 0;
  if (num <= 0) return '—';
  // Keep up to 6 decimals without trailing zeros (minimum 2 decimals)
  const fixed6 = num.toFixed(6).replace(/0+$/, '');
  const parts = fixed6.split('.');
  if (parts.length === 1) return `${parts[0]}.00 RMB`;
  if (parts[1].length < 2) return `${parts[0]}.${parts[1].padEnd(2, '0')} RMB`;
  return `${parts[0]}.${parts[1]} RMB`;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  reservedQty = 0,
  suggestion,
  isUr = false,
  onClose,
  onEdit,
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

  const unitLabel = normalizeUnitLabel(item.unit);
  const rateBasis = unitLabel === 'Gram' ? 'per Gram' : 'per Pcs';
  const oldSku = extractOldSku(item.remarks, item.oldSku);
  const rateRmb = Number(item.centRmb) || 0;
  const amountRmb = Number((Math.max(0, item.inHand) * Math.max(0, rateRmb)).toFixed(2));
  const displayPieces =
    item.pieces !== undefined && item.pieces !== null
      ? item.pieces
      : unitLabel === 'Pcs'
      ? item.inHand
      : null;
  const displayWeight =
    item.totalWeightGrams !== undefined && item.totalWeightGrams !== null
      ? item.totalWeightGrams
      : unitLabel === 'Gram'
      ? item.inHand
      : null;
  const oneTpWeight =
    displayPieces && displayWeight && displayPieces > 0 && displayWeight > 0
      ? calcOneTpWeightGrams(displayWeight, displayPieces)
      : 0;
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
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono-num font-bold text-[#D4AF37]">
                Naya Code: {item.sku}
              </span>
              {oldSku && (
                <span className="rounded border border-[#243B61] bg-[#0A1628] px-1.5 py-0.5 text-[10px] font-mono-num text-slate-300">
                  Purana Code: {oldSku}
                </span>
              )}
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(unitLabel)}`}>
                {unitLabel}
              </span>
            </div>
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

        {/* Photo + Attributes */}
        <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
          <div className="w-28 h-28 rounded-xl border border-[#243B61] bg-[#0A1628] overflow-hidden shrink-0 flex flex-col items-center justify-center text-slate-500">
            {item.photoUrl ? (
              <img
                src={item.photoUrl}
                alt={item.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                <ImageIcon className="w-7 h-7 mb-1 opacity-50" />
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
              <p className="text-[10px] text-slate-400">Colour</p>
              <p className="font-semibold text-white">{item.colour || '—'}</p>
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
              <p className="text-[10px] text-slate-400">Batch #</p>
              <p className="font-semibold text-[#D4AF37]">{item.batch || '—'}</p>
            </div>
          </div>
        </div>

        {/* Quantity, Pieces, Weight, Rate, Amount, Sale Price */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400 inline-flex items-center gap-1">
              <Package className="w-3 h-3" /> In Hand Qty
            </p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-emerald-300">
              {item.inHand}{' '}
              <span className={`inline-block rounded px-1 py-0.2 text-[10px] font-bold ${getUnitBadgeClasses(unitLabel)}`}>
                {unitLabel}
              </span>
            </p>
            {reservedQty > 0 && (
              <p className="text-[10px] text-amber-300 font-mono-num">
                Avail: {available} {unitLabel}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Pieces</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-sky-300">
              {displayPieces !== null ? `${displayPieces.toLocaleString('en-US')} Pcs` : '—'}
            </p>
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Weight (Gram)</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-amber-300">
              {displayWeight !== null ? `${displayWeight.toLocaleString('en-US')} g` : '—'}
            </p>
            {oneTpWeight > 0 && (
              <p className="text-[10px] text-[#D4AF37] font-mono-num">
                1TP: {formatOneTpWeight(oneTpWeight)}
              </p>
            )}
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Rate (RMB) • {rateBasis}</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-sky-300 break-all">
              {formatRmbExact(rateRmb)}
            </p>
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Stock Value (RMB)</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-[#D4AF37]">
              {amountRmb > 0 ? `${amountRmb.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RMB` : '—'}
            </p>
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
            <p className="text-[10px] text-slate-400">Sale Price (PKR)</p>
            <p className="mt-0.5 text-sm font-bold font-mono-num text-white">
              {item.salePricePkr > 0 ? formatPKR(item.salePricePkr) : '—'}
            </p>
          </div>
        </div>

        {/* 30-day Sale Stats */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
            <p className="text-[10px] text-slate-400">Last 30d Sale</p>
            <p className="font-bold font-mono-num text-white">
              {last30Sale > 0 ? `${last30Sale} ${unitLabel}` : 'No Sale'}
            </p>
          </div>
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
            <p className="text-[10px] text-slate-400">Daily Avg</p>
            <p className="font-bold font-mono-num text-sky-300">
              {dailyAvg > 0 ? `${Number(dailyAvg.toFixed(2))} ${unitLabel}` : '0'}
            </p>
          </div>
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2">
            <p className="text-[10px] text-slate-400 inline-flex items-center gap-1">
              <TrendingDown className="w-3 h-3" /> Stock Left
            </p>
            <p className="font-bold font-mono-num text-amber-300">
              {daysLeft !== null ? `${daysLeft} Din` : '—'}
            </p>
          </div>
        </div>

        {/* Status & Smart Order Message */}
        <div className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${statusBadgeClass}`}>
          <span className="text-xs font-bold uppercase">{statusLabel}</span>
          <span className="text-xs font-semibold">{orderMessage}</span>
        </div>

        <div className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-[11px] text-slate-300 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-slate-400">Vendor:</strong> {item.supplier || '—'}
            </span>
            <span>
              <strong className="text-slate-400">Batch #:</strong> {item.batch || '—'}
            </span>
          </div>
          {item.remarks && (
            <p className="text-slate-400 break-words">
              <strong>Remarks:</strong> {item.remarks}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                const copy = { ...item };
                onClose();
                onEdit(copy);
              }}
              className="rounded-lg border border-[#D4AF37] px-4 py-1.5 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
            >
              {isUr ? 'ترمیم کریں' : 'Edit Item'}
            </button>
          )}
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

