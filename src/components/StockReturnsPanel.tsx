import React, { useMemo, useState } from 'react';
import { AlertTriangle, Lock, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import type {
  ABMSDatabase,
  DamageEntryRecord,
  GoodsReturnRecord,
  StockAdjustmentRecord,
  UserAccount,
} from '../types/abms';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import { useUI } from '../utils/i18n';
import {
  extractOldSku,
  getUnitBadgeClasses,
  normalizeUnitLabel,
} from '../utils/naGemsInventoryCleanup';
import {
  formatRmbAmountPrecise,
  formatRmbRateExact,
} from '../utils/stockMovements';

export type StockMovementPanelMode = 'goods_return' | 'damage' | 'stock_adjustment';

interface StockReturnsPanelProps {
  mode: StockMovementPanelMode;
  db: ABMSDatabase;
  currentUser: UserAccount;
  onCreateGoodsReturn: (params: {
    vendorId: string;
    vendorName: string;
    date: string;
    batch: string;
    itemId: string;
    qty: number;
    reason: string;
  }) => { ok: boolean; error?: string; record?: GoodsReturnRecord };
  onCancelGoodsReturn: (returnId: string) => { ok: boolean; error?: string };
  onCreateDamageEntry: (params: {
    date: string;
    batch: string;
    itemId: string;
    qty: number;
    reason: string;
  }) => { ok: boolean; error?: string; record?: DamageEntryRecord };
  onCancelDamageEntry: (damageId: string) => { ok: boolean; error?: string };
  onCreateStockAdjustment: (params: {
    date: string;
    batch: string;
    itemId: string;
    direction: 'increase' | 'decrease';
    qty: number;
    reason: string;
  }) => { ok: boolean; error?: string; record?: StockAdjustmentRecord };
  onCancelStockAdjustment: (adjId: string) => { ok: boolean; error?: string };
}

export const StockReturnsPanel: React.FC<StockReturnsPanelProps> = ({
  mode,
  db,
  currentUser,
  onCreateGoodsReturn,
  onCancelGoodsReturn,
  onCreateDamageEntry,
  onCancelDamageEntry,
  onCreateStockAdjustment,
  onCancelStockAdjustment,
}) => {
  const { language } = useUI();
  const isUr = language === 'ur';
  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;

  const [date, setDate] = useState(formatDateDDMMYYYY());
  const [vendorId, setVendorId] = useState('');
  const [selectedBatch, setSelectedBatch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [qtyInput, setQtyInput] = useState('');
  const [direction, setDirection] = useState<'increase' | 'decrease'>('decrease');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);

  const vendors = useMemo(
    () =>
      db.parties
        .filter((p) => p.type === 'vendor')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [db.parties],
  );

  const batches = useMemo(() => {
    const set = new Set<string>();
    for (const it of db.inventory) {
      const b = (it.batch || '').trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [db.inventory]);

  const itemsForBatch = useMemo(() => {
    const list = selectedBatch
      ? db.inventory.filter((it) => (it.batch || '').trim() === selectedBatch)
      : db.inventory;
    return [...list].sort((a, b) => {
      const nameCmp = a.name.localeCompare(b.name);
      if (nameCmp !== 0) return nameCmp;
      if (a.centRmb !== b.centRmb) return a.centRmb - b.centRmb;
      return a.sku.localeCompare(b.sku);
    });
  }, [db.inventory, selectedBatch]);

  const selectedItem = useMemo(
    () => db.inventory.find((it) => it.id === selectedItemId) || null,
    [db.inventory, selectedItemId],
  );

  const qtyNum = Number(qtyInput);
  const validQty = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;
  const lockedRateRmb = selectedItem ? Number(selectedItem.centRmb) || 0 : 0;
  const liveAmountRmb = Number((validQty * lockedRateRmb).toFixed(6));

  const resetMessages = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleBatchChange = (nextBatch: string) => {
    resetMessages();
    setSelectedBatch(nextBatch);
    setSelectedItemId('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    if (!selectedItem) {
      setErrorMsg(isUr ? 'براہ کرم آئٹم منتخب کریں۔' : 'Please select an item.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setErrorMsg(isUr ? 'مقدار 0 سے زیادہ ہونی چاہیے۔' : 'Quantity must be greater than 0.');
      return;
    }

    if (mode === 'goods_return') {
      const vendor = vendors.find((v) => v.id === vendorId);
      if (!vendor) {
        setErrorMsg(isUr ? 'براہ کرم وینڈر منتخب کریں۔' : 'Please select a Vendor.');
        return;
      }
      const res = onCreateGoodsReturn({
        vendorId: vendor.id,
        vendorName: vendor.name,
        date: date.trim() || formatDateDDMMYYYY(),
        batch: selectedBatch || selectedItem.batch || '',
        itemId: selectedItem.id,
        qty: qtyNum,
        reason: reason.trim(),
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not save Goods Return.');
        return;
      }
      setSuccessMsg(
        `Saved ${res.record?.returnNo}: ${res.record?.qty} ${res.record?.unit} returned (${formatRmbAmountPrecise(res.record?.amountRmb || 0)}).`,
      );
      setQtyInput('');
      setReason('');
      return;
    }

    if (mode === 'damage') {
      const res = onCreateDamageEntry({
        date: date.trim() || formatDateDDMMYYYY(),
        batch: selectedBatch || selectedItem.batch || '',
        itemId: selectedItem.id,
        qty: qtyNum,
        reason: reason.trim(),
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not save Damage entry.');
        return;
      }
      setSuccessMsg(
        `Saved ${res.record?.damageNo}: ${res.record?.qty} ${res.record?.unit} deducted from stock (vendor balance unchanged).`,
      );
      setQtyInput('');
      setReason('');
      return;
    }

    const res = onCreateStockAdjustment({
      date: date.trim() || formatDateDDMMYYYY(),
      batch: selectedBatch || selectedItem.batch || '',
      itemId: selectedItem.id,
      direction,
      qty: qtyNum,
      reason: reason.trim(),
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not save Stock Adjustment.');
      return;
    }
    setSuccessMsg(
      `Saved ${res.record?.adjNo}: ${res.record?.previousQty} → ${res.record?.newQty} ${res.record?.unit}.`,
    );
    setQtyInput('');
    setReason('');
  };

  const handleConfirmCancel = () => {
    if (!pendingCancelId) return;
    resetMessages();
    const res =
      mode === 'goods_return'
        ? onCancelGoodsReturn(pendingCancelId)
        : mode === 'damage'
        ? onCancelDamageEntry(pendingCancelId)
        : onCancelStockAdjustment(pendingCancelId);
    setPendingCancelId(null);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not cancel entry.');
      return;
    }
    setSuccessMsg(
      isUr
        ? 'انٹری منسوخ کر دی گئی اور اسٹاک واپس پہلے جیسا کر دیا گیا۔'
        : 'Entry cancelled and stock/balance restored.',
    );
  };

  const goodsReturns = db.goodsReturns || [];
  const damageEntries = db.damageEntries || [];
  const stockAdjustments = db.stockAdjustments || [];

  const totalGoodsReturnRmb = useMemo(
    () => goodsReturns.reduce((acc, r) => acc + (r.amountRmb || 0), 0),
    [goodsReturns],
  );

  const heading =
    mode === 'goods_return'
      ? isUr
        ? 'وینڈر کو گڈز ریٹرن (Purchase Return / GR)'
        : 'Vendor Goods Return (Purchase Return / GR)'
      : mode === 'damage'
      ? isUr
        ? 'ڈیمج / ٹوٹ پھوٹ (Damage)'
        : 'Damage / Toot Phoot'
      : isUr
      ? 'اسٹاک ایڈجسٹمنٹ (Stock Adjustment)'
      : 'Stock Adjustment';

  const subtitle =
    mode === 'goods_return'
      ? isUr
        ? 'اسی بیچ کا خریداری ریٹ RMB میں خودکار لگے گا۔ اصل خریداری انٹری محفوظ رہے گی۔'
        : 'Purchase rate in RMB auto-locks from the selected Batch line. Original purchase entry stays untouched. Auto-numbered GR-1, GR-2…'
      : mode === 'damage'
      ? isUr
        ? 'سامان خراب ہو تو اسٹاک کم ہوگا، وینڈر کو دینے والی رقم کم نہیں ہوگی۔'
        : 'Deducts damaged stock without reducing vendor payables. Auto-numbered DMG-1, DMG-2…'
      : isUr
        ? 'گنتی میں فرق آئے تو وجہ لکھ کر مقدار بڑھائیں یا کم کریں۔'
        : 'Adjust stock count up (+) or down (-) with reason. Auto-numbered ADJ-1, ADJ-2…';

  const icon =
    mode === 'goods_return' ? (
      <RotateCcw className="w-4 h-4 text-[#D4AF37]" />
    ) : mode === 'damage' ? (
      <AlertTriangle className="w-4 h-4 text-red-400" />
    ) : (
      <SlidersHorizontal className="w-4 h-4 text-sky-400" />
    );

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              {icon}
              <span>{heading}</span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>
          </div>
          {mode === 'goods_return' && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-bold text-[#D4AF37] font-mono-num">
              Total Returned: {formatRmbAmountPrecise(totalGoodsReturnRmb)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {mode === 'goods_return' && (
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'وینڈر *' : 'Vendor *'}
              </label>
              <select
                value={vendorId}
                onChange={(e) => {
                  resetMessages();
                  setVendorId(e.target.value);
                }}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              >
                <option value="">{isUr ? '-- وینڈر منتخب کریں --' : '-- Select Vendor --'}</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'تاریخ' : 'Date'}
            </label>
            <input
              type="text"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              placeholder="DD.MM.YYYY"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white font-mono-num min-h-[42px]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'بیچ # *' : 'Batch # *'}
            </label>
            <select
              value={selectedBatch}
              onChange={(e) => handleBatchChange(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            >
              <option value="">{isUr ? '-- تمام بیچ --' : '-- All Batches --'}</option>
              {batches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className={mode === 'goods_return' ? 'sm:col-span-2 lg:col-span-3' : 'sm:col-span-2 lg:col-span-2'}>
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'آئٹم (صحیح ریٹ والی لائن منتخب کریں) *' : 'Item (Select Exact Rate Line) *'}
            </label>
            <select
              value={selectedItemId}
              onChange={(e) => {
                resetMessages();
                setSelectedItemId(e.target.value);
              }}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              required
            >
              <option value="">{isUr ? '-- آئٹم منتخب کریں --' : '-- Select Item Line --'}</option>
              {itemsForBatch.map((it) => {
                const oldSku = extractOldSku(it.remarks, it.oldSku);
                const u = normalizeUnitLabel(it.unit);
                return (
                <option key={it.id} value={it.id}>
                  {it.sku}{oldSku ? ` (${oldSku})` : ''} | {it.name} | Batch: {it.batch || '—'} | Stock: {it.inHand} {u} | Rate: {formatRmbRateExact(it.centRmb)} RMB
                </option>
                );
              })}
            </select>
          </div>

          {mode === 'stock_adjustment' && (
            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'تبدیلی کی قسم *' : 'Adjustment Type *'}
              </label>
              <select
                value={direction}
                onChange={(e) => {
                  resetMessages();
                  setDirection(e.target.value as 'increase' | 'decrease');
                }}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              >
                <option value="decrease">{isUr ? 'کم کریں (-)' : 'Decrease (-)'}</option>
                <option value="increase">{isUr ? 'بڑھائیں (+)' : 'Increase (+)'}</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-300 mb-1">
              {mode === 'goods_return'
                ? isUr
                  ? 'واپسی مقدار *'
                  : 'Return Quantity *'
                : mode === 'damage'
                ? isUr
                  ? 'خراب مقدار *'
                  : 'Damage Quantity *'
                : isUr
                ? 'ایڈجسٹمنٹ مقدار *'
                : 'Adjustment Qty *'}
              {selectedItem && (
                <span className="ml-1 text-[#D4AF37] font-mono-num">
                  (Stock: {selectedItem.inHand} {selectedItem.unit})
                </span>
              )}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={qtyInput}
              onChange={(e) => {
                resetMessages();
                setQtyInput(e.target.value);
              }}
              placeholder="0"
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white font-mono-num min-h-[42px]"
              required
            />
          </div>

          {mode === 'goods_return' && (
            <>
              <div>
                <label className="block text-xs text-slate-300 mb-1 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3 text-[#D4AF37]" />
                  {isUr ? 'خریداری ریٹ RMB (لاک)' : 'Purchase Rate RMB (Locked)'}
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={selectedItem ? `${formatRmbRateExact(lockedRateRmb)} RMB` : '—'}
                  className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/70 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[42px] cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  {isUr ? 'واپسی رقم (RMB)' : 'Amount (RMB)'}
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={selectedItem && validQty > 0 ? formatRmbAmountPrecise(liveAmountRmb) : '0.00 RMB'}
                  className="w-full rounded-lg border border-[#243B61] bg-[#0A1628]/70 px-3 py-2 text-sm font-mono-num font-bold text-emerald-300 min-h-[42px] cursor-not-allowed"
                />
              </div>
            </>
          )}

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs text-slate-300 mb-1">
              {isUr ? 'وجہ / تفصیل' : 'Reason / Wajah'}
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                mode === 'goods_return'
                  ? isUr
                    ? 'وینڈر کو واپسی کی وجہ...'
                    : 'Reason for returning to vendor...'
                  : mode === 'damage'
                  ? isUr
                    ? 'ٹوٹ پھوٹ یا خرابی کی وجہ...'
                    : 'Reason for damage / breakage...'
                  : isUr
                  ? 'گنتی کے فرق کی وجہ...'
                  : 'Reason for stock count adjustment...'
              }
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px]"
            >
              {mode === 'goods_return'
                ? isUr
                  ? 'گڈز ریٹرن محفوظ کریں'
                  : 'Save Goods Return'
                : mode === 'damage'
                ? isUr
                  ? 'ڈیمج محفوظ کریں'
                  : 'Save Damage'
                : isUr
                ? 'ایڈجسٹمنٹ محفوظ کریں'
                : 'Save Adjustment'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}
        {successMsg && (
          <p className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-500/40 rounded-lg px-3 py-2">
            {successMsg}
          </p>
        )}
      </form>

      {/* Separate History Table */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3">
        <h3 className="text-base font-bold text-white">
          {mode === 'goods_return'
            ? `Goods Return List (${goodsReturns.length})`
            : mode === 'damage'
            ? `Damage / Toot Phoot List (${damageEntries.length})`
            : `Stock Adjustment List (${stockAdjustments.length})`}
        </h3>

        <div className="max-h-[60vh] overflow-auto rounded-lg border border-[#243B61]/70">
          {mode === 'goods_return' && (
            <table className="w-full text-xs text-left border-collapse min-w-[920px]">
              <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
                <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2.5 px-3">GR #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Vendor</th>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Batch #</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Rate (RMB)</th>
                  <th className="py-2.5 px-3 text-right">Amount (RMB)</th>
                  <th className="py-2.5 px-3">Reason</th>
                  {canDelete && <th className="py-2.5 px-3">Action</th>}
                </tr>
              </thead>
              <tbody>
                {goodsReturns.length === 0 ? (
                  <tr>
                    <td colSpan={canDelete ? 10 : 9} className="py-6 text-center text-slate-400">
                      No goods return entries yet.
                    </td>
                  </tr>
                ) : (
                  goodsReturns.map((gr) => (
                    <tr key={gr.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num font-bold text-[#D4AF37]">{gr.returnNo}</td>
                      <td className="py-2 px-3 font-mono-num">{gr.date}</td>
                      <td className="py-2 px-3 text-white font-medium">{gr.vendorName}</td>
                      <td className="py-2 px-3 text-slate-200">{gr.sku} · {gr.itemName}</td>
                      <td className="py-2 px-3 font-mono-num text-amber-200">{gr.batch}</td>
                      <td className="py-2 px-3 text-right font-mono-num whitespace-nowrap">
                        {gr.qty}{' '}
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(gr.unit)}`}>
                          {normalizeUnitLabel(gr.unit)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num">{formatRmbRateExact(gr.rateRmb)}</td>
                      <td className="py-2 px-3 text-right font-mono-num text-red-300 font-bold">
                        {formatRmbAmountPrecise(gr.amountRmb)}
                      </td>
                      <td className="py-2 px-3 text-slate-300">{gr.reason || '—'}</td>
                      {canDelete && (
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => setPendingCancelId(gr.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-900/50"
                          >
                            <Trash2 className="w-3 h-3" />
                            Cancel
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {mode === 'damage' && (
            <table className="w-full text-xs text-left border-collapse min-w-[760px]">
              <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
                <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2.5 px-3">DMG #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Batch #</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3">Reason</th>
                  {canDelete && <th className="py-2.5 px-3">Action</th>}
                </tr>
              </thead>
              <tbody>
                {damageEntries.length === 0 ? (
                  <tr>
                    <td colSpan={canDelete ? 7 : 6} className="py-6 text-center text-slate-400">
                      No damage entries yet.
                    </td>
                  </tr>
                ) : (
                  damageEntries.map((d) => (
                    <tr key={d.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num font-bold text-red-300">{d.damageNo}</td>
                      <td className="py-2 px-3 font-mono-num">{d.date}</td>
                      <td className="py-2 px-3 text-white">{d.sku} · {d.itemName}</td>
                      <td className="py-2 px-3 font-mono-num text-amber-200">{d.batch}</td>
                      <td className="py-2 px-3 text-right font-mono-num text-red-300 font-bold whitespace-nowrap">
                        -{d.qty}{' '}
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${getUnitBadgeClasses(d.unit)}`}>
                          {normalizeUnitLabel(d.unit)}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-300">{d.reason || '—'}</td>
                      {canDelete && (
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => setPendingCancelId(d.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-900/50"
                          >
                            <Trash2 className="w-3 h-3" />
                            Cancel
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {mode === 'stock_adjustment' && (
            <table className="w-full text-xs text-left border-collapse min-w-[820px]">
              <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
                <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                  <th className="py-2.5 px-3">ADJ #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Item</th>
                  <th className="py-2.5 px-3">Batch #</th>
                  <th className="py-2.5 px-3 text-right">Change</th>
                  <th className="py-2.5 px-3 text-right">Stock (Old → New)</th>
                  <th className="py-2.5 px-3">Reason</th>
                  {canDelete && <th className="py-2.5 px-3">Action</th>}
                </tr>
              </thead>
              <tbody>
                {stockAdjustments.length === 0 ? (
                  <tr>
                    <td colSpan={canDelete ? 8 : 7} className="py-6 text-center text-slate-400">
                      No stock adjustment entries yet.
                    </td>
                  </tr>
                ) : (
                  stockAdjustments.map((a) => (
                    <tr key={a.id} className="border-b border-[#243B61]/70">
                      <td className="py-2 px-3 font-mono-num font-bold text-sky-300">{a.adjNo}</td>
                      <td className="py-2 px-3 font-mono-num">{a.date}</td>
                      <td className="py-2 px-3 text-white">{a.sku} · {a.itemName}</td>
                      <td className="py-2 px-3 font-mono-num text-amber-200">{a.batch}</td>
                      <td
                        className={`py-2 px-3 text-right font-mono-num font-bold ${
                          a.direction === 'increase' ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {a.direction === 'increase' ? '+' : '-'}{a.qty} {a.unit}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-num text-slate-200">
                        {a.previousQty} → {a.newQty}
                      </td>
                      <td className="py-2 px-3 text-slate-300">{a.reason || '—'}</td>
                      {canDelete && (
                        <td className="py-2 px-3">
                          <button
                            type="button"
                            onClick={() => setPendingCancelId(a.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-900/50"
                          >
                            <Trash2 className="w-3 h-3" />
                            Cancel
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Inline Cancel / Delete Confirmation Modal */}
      {pendingCancelId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-red-500/40 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-red-300">
              {isUr ? 'انٹری منسوخ کریں؟' : 'Cancel / Delete Entry?'}
            </h3>
            <p className="text-xs text-slate-200">
              {mode === 'goods_return'
                ? 'Cancelling will restore the returned quantity back to stock and restore the vendor RMB balance.'
                : mode === 'damage'
                ? 'Cancelling will restore the damaged quantity back to stock.'
                : 'Cancelling will reverse this stock adjustment back to its previous count.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingCancelId(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                Keep
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
