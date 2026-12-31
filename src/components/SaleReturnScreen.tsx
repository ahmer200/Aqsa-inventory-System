import React, { useMemo, useState } from 'react';
import { FileText, Lock, RotateCcw, Search, Trash2 } from 'lucide-react';
import type {
  ABMSDatabase,
  SaleInvoice,
  SaleReturnInvoice,
  UserAccount,
} from '../types/abms';
import {
  canUserCreateSaleReturn,
  formatPKR,
  getInvoiceReturnSummary,
  getSaleReturnBreakdown,
} from '../utils/calculations';
import { getActiveSaleReturns } from '../utils/stockMovements';

interface SaleReturnScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  initialInvoiceNo?: string;
  onCreateSaleReturn: (params: {
    invoiceId: string;
    items: { itemId: string; sku: string; qty: number }[];
    courierCharges?: number;
    reason?: string;
  }) => { ok: boolean; error?: string; returnInvoice?: SaleReturnInvoice };
  onCancelSaleReturn?: (returnId: string) => { ok: boolean; error?: string };
  onOpenReturnInvoice: (saleReturn: SaleReturnInvoice) => void;
  onOpenSaleInvoice: (invoice: SaleInvoice) => void;
}

export const SaleReturnScreen: React.FC<SaleReturnScreenProps> = ({
  db,
  currentUser,
  initialInvoiceNo = '',
  onCreateSaleReturn,
  onCancelSaleReturn,
  onOpenReturnInvoice,
  onOpenSaleInvoice,
}) => {
  const canCreate = canUserCreateSaleReturn(currentUser);
  const canCancel = currentUser.role === 'Owner' || currentUser.permissions.canDelete;
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const cancelledSet = useMemo(
    () => new Set(db.cancelledSaleReturnIds || []),
    [db.cancelledSaleReturnIds],
  );
  const activeSaleReturns = useMemo(
    () => getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds),
    [db.saleReturns, db.cancelledSaleReturnIds],
  );

  const [invoiceSearch, setInvoiceSearch] = useState(initialInvoiceNo);
  const [loadedInvoiceId, setLoadedInvoiceId] = useState<string>(() => {
    if (!initialInvoiceNo.trim()) return '';
    const found = db.sales.find(
      (s) => s.invoiceNo.toLowerCase() === initialInvoiceNo.trim().toLowerCase(),
    );
    return found ? found.id : '';
  });
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});
  const [returnQtyInputs, setReturnQtyInputs] = useState<Record<string, string>>({});
  const [courierChargesInput, setCourierChargesInput] = useState('');
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  const loadedInvoice = useMemo(
    () => db.sales.find((s) => s.id === loadedInvoiceId) || null,
    [db.sales, loadedInvoiceId],
  );

  const returnSummary = useMemo(() => {
    if (!loadedInvoice) return null;
    return getInvoiceReturnSummary(loadedInvoice, activeSaleReturns);
  }, [loadedInvoice, activeSaleReturns]);

  const dispatchedInvoices = useMemo(
    () => db.sales.filter((s) => s.dispatched),
    [db.sales],
  );

  const handleLoadInvoice = (e?: React.FormEvent, explicitInvNo?: string) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const targetNo = (explicitInvNo !== undefined ? explicitInvNo : invoiceSearch).trim();
    if (!targetNo) {
      setErrorMsg('Enter an original Sale Invoice number (e.g. NA-1215).');
      return;
    }
    const found = db.sales.find(
      (s) => s.invoiceNo.trim().toLowerCase() === targetNo.toLowerCase(),
    );
    if (!found) {
      setLoadedInvoiceId('');
      setErrorMsg(`Sale Invoice "${targetNo}" not found.`);
      return;
    }
    if (!found.dispatched) {
      setLoadedInvoiceId(found.id);
      setSelectedKeys({});
      setReturnQtyInputs({});
      setErrorMsg(
        `Invoice ${found.invoiceNo} is Not Dispatched. Only Dispatched invoices can have a Sale Return.`,
      );
      return;
    }
    setLoadedInvoiceId(found.id);
    setInvoiceSearch(found.invoiceNo);
    setSelectedKeys({});
    setReturnQtyInputs({});
  };

  const liveItemsTotal = useMemo(() => {
    if (!returnSummary) return 0;
    return returnSummary.lines.reduce((sum, line, idx) => {
      const key = `${line.itemId}::${idx}`;
      if (!selectedKeys[key]) return sum;
      const q = Math.max(0, Number(returnQtyInputs[key]) || 0);
      return sum + Math.round(q * line.ratePkr);
    }, 0);
  }, [returnSummary, selectedKeys, returnQtyInputs]);

  const liveCourierCharges = Math.max(0, Math.round(Number(courierChargesInput) || 0));
  const liveReturnTotal = liveItemsTotal + liveCourierCharges;

  const handleSaveReturn = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!canCreate) {
      setErrorMsg('Permission denied: You do not have "Can Create Sale Return" permission.');
      return;
    }
    if (!loadedInvoice || !returnSummary) {
      setErrorMsg('Load a dispatched Sale Invoice first.');
      return;
    }
    if (!loadedInvoice.dispatched) {
      setErrorMsg('Only Dispatched invoices can have a Sale Return.');
      return;
    }

    const itemsToReturn: { itemId: string; sku: string; qty: number }[] = [];
    for (let idx = 0; idx < returnSummary.lines.length; idx++) {
      const line = returnSummary.lines[idx];
      const key = `${line.itemId}::${idx}`;
      if (!selectedKeys[key]) continue;
      const q = Number(returnQtyInputs[key]) || 0;
      if (q <= 0) {
        setErrorMsg(`Enter a valid return quantity greater than 0 for ${line.sku}.`);
        return;
      }
      if (q > line.qtyRemaining + 0.00001) {
        setErrorMsg(
          `Return qty (${q}) for ${line.sku} cannot exceed remaining returnable qty (${line.qtyRemaining}).`,
        );
        return;
      }
      itemsToReturn.push({ itemId: line.itemId, sku: line.sku, qty: q });
    }

    if (itemsToReturn.length === 0) {
      setErrorMsg('Select at least one item to return and enter its quantity.');
      return;
    }

    const result = onCreateSaleReturn({
      invoiceId: loadedInvoice.id,
      items: itemsToReturn,
      courierCharges: liveCourierCharges,
      reason,
    });
    if (!result.ok || !result.returnInvoice) {
      setErrorMsg(result.error || 'Could not save Sale Return.');
      return;
    }

    setSuccessMsg(
      `Sale Return ${result.returnInvoice.returnNo} saved! Stock restored and Rs ${result.returnInvoice.totalReturnAmount.toLocaleString('en-PK')} credited to ${result.returnInvoice.customerName}.`,
    );
    setSelectedKeys({});
    setReturnQtyInputs({});
    setCourierChargesInput('');
    setReason('');
    onOpenReturnInvoice(result.returnInvoice);
  };

  const filteredReturns = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const list = db.saleReturns || [];
    if (!q) return list;
    return list.filter((sr) =>
      [sr.returnNo, sr.originalInvoiceNo, sr.customerName, sr.createdBy, sr.city]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [db.saleReturns, historySearch]);

  return (
    <div className="space-y-6">
      {/* Create Sale Return Panel */}
      {canCreate ? (
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-[#D4AF37]" />
              Create Sale Return
            </h2>
            <p className="text-xs text-slate-400">
              Search or pick a Dispatched Sale Invoice. Returned quantities are added back to inventory and credited to the party ledger automatically.
            </p>
          </div>

          <form onSubmit={handleLoadInvoice} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                list="sr-dispatched-invoices"
                aria-label="Original Sale Invoice Number"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                placeholder="Enter Invoice No (e.g. NA-1215)..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2.5 text-sm text-white min-h-[42px]"
              />
              <datalist id="sr-dispatched-invoices">
                {dispatchedInvoices.map((inv) => (
                  <option key={inv.id} value={inv.invoiceNo}>
                    {inv.customerName}
                  </option>
                ))}
              </datalist>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px] whitespace-nowrap shrink-0"
            >
              Load Invoice
            </button>
          </form>

          {dispatchedInvoices.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400">Dispatched Invoices:</span>
              {dispatchedInvoices.slice(0, 8).map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => handleLoadInvoice(undefined, inv.invoiceNo)}
                  className="rounded border border-[#243B61] bg-[#0A1628] px-2.5 py-1 text-xs font-mono-num text-[#D4AF37] hover:border-[#D4AF37]"
                >
                  {inv.invoiceNo}
                </button>
              ))}
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/40 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-200"
            >
              {errorMsg}
            </p>
          )}
          {successMsg && (
            <p className="rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2.5 text-xs text-emerald-200">
              {successMsg}
            </p>
          )}

          {loadedInvoice && loadedInvoice.dispatched && returnSummary && (
            <form onSubmit={handleSaveReturn} className="space-y-4 border-t border-[#243B61] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-white">
                    Invoice{' '}
                    <span className="font-mono-num text-[#D4AF37]">{loadedInvoice.invoiceNo}</span>{' '}
                    — {loadedInvoice.customerName}
                  </p>
                  <p className="text-slate-400">
                    Date: {loadedInvoice.date} · Delivery Date:{' '}
                    {loadedInvoice.expectedDelivery || '—'} · Dispatched by:{' '}
                    {loadedInvoice.dispatchedBy || '—'} ({loadedInvoice.dispatchedAt || '—'})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSaleInvoice(loadedInvoice)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#13233F] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]"
                >
                  <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                  View Original Invoice
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37]">
                      <th className="py-2.5 px-3">Return?</th>
                      <th className="py-2.5 px-3">SKU / Item</th>
                      <th className="py-2.5 px-3 text-right">Qty Sold</th>
                      <th className="py-2.5 px-3 text-right">Already Returned</th>
                      <th className="py-2.5 px-3 text-right">Remaining Returnable</th>
                      <th className="py-2.5 px-3 text-right">Original Rate</th>
                      <th className="py-2.5 px-3 text-right">Return Qty</th>
                      <th className="py-2.5 px-3 text-right">Return Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {returnSummary.lines.map((line, idx) => {
                      const key = `${line.itemId}::${idx}`;
                      const disabled = line.qtyRemaining <= 0;
                      const isChecked = Boolean(selectedKeys[key]) && !disabled;
                      const inputQty = Math.max(0, Number(returnQtyInputs[key]) || 0);
                      const lineAmount = isChecked ? Math.round(inputQty * line.ratePkr) : 0;
                      return (
                        <tr key={key} className="border-b border-[#243B61]/70">
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${line.sku} to return`}
                              disabled={disabled}
                              checked={isChecked}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setSelectedKeys((p) => ({ ...p, [key]: checked }));
                                if (checked && !returnQtyInputs[key]) {
                                  setReturnQtyInputs((p) => ({
                                    ...p,
                                    [key]: String(line.qtyRemaining),
                                  }));
                                }
                              }}
                              className="h-4 w-4 accent-[#D4AF37]"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono-num font-bold text-[#D4AF37] mr-1.5">
                              {line.sku}
                            </span>
                            <span className="text-white font-medium">{line.detail}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num">
                            {line.qtySold} {line.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-amber-300">
                            {line.qtyAlreadyReturned} {line.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-bold text-emerald-300">
                            {line.qtyRemaining} {line.unit}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-slate-300">
                            {formatPKR(line.ratePkr)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              max={line.qtyRemaining}
                              aria-label={`Return quantity for ${line.sku}`}
                              disabled={disabled || !isChecked}
                              value={isChecked ? returnQtyInputs[key] ?? '' : ''}
                              onChange={(e) =>
                                setReturnQtyInputs((p) => ({ ...p, [key]: e.target.value }))
                              }
                              placeholder={disabled ? '0' : `Max ${line.qtyRemaining}`}
                              className="w-24 rounded border border-[#243B61] bg-[#0A1628] px-2 py-1.5 text-xs text-right font-mono-num text-white disabled:opacity-40"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num font-semibold text-white">
                            {formatPKR(lineAmount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div className="sm:col-span-2">
                  <label htmlFor="sr-reason" className="block text-xs text-slate-300 mb-1">
                    Return Reason / Notes (Optional)
                  </label>
                  <input
                    id="sr-reason"
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Damaged pieces / size exchange / customer return"
                    className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                  />
                </div>
                <div>
                  <label htmlFor="sr-courier-charges" className="block text-xs text-slate-300 mb-1">
                    Courier Charges (Optional)
                  </label>
                  <input
                    id="sr-courier-charges"
                    type="number"
                    min="0"
                    step="1"
                    value={courierChargesInput}
                    onChange={(e) => setCourierChargesInput(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white font-mono-num min-h-[42px]"
                  />
                </div>
                <div className="rounded-lg border border-red-500/60 bg-red-950/40 px-4 py-2 space-y-0.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-200">
                    <span>Return Total:</span>
                    <span className="font-mono-num">{formatPKR(liveItemsTotal)}</span>
                  </div>
                  {liveCourierCharges > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-slate-200">
                      <span>Courier Charges:</span>
                      <span className="font-mono-num">+{formatPKR(liveCourierCharges)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-0.5 border-t border-red-500/40">
                    <span className="text-xs font-bold text-red-200">Total Amount:</span>
                    <span className="font-mono-num text-base font-extrabold text-red-400">
                      {formatPKR(liveReturnTotal)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={returnSummary.isFullyReturned}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-40 min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
                Save Sale Return Invoice
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 flex items-center gap-3 text-xs text-amber-200">
          <Lock className="w-5 h-5 shrink-0 text-amber-300" />
          <div>
            <p className="font-bold text-amber-100">View-Only Access</p>
            <p>
              You do not have &quot;Can Create Sale Return&quot; permission. You can view and print existing Sale Return invoices below, but cannot create, edit, or delete them.
            </p>
          </div>
        </div>
      )}

      {/* Sale Return History */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">
            Sale Return Invoices ({filteredReturns.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label="Search sale returns"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search SR #, Invoice #, Party..."
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[38px]"
            />
          </div>
        </div>

        <div className="max-h-[60vh] overflow-auto rounded-lg border border-[#243B61]/70">
          <table className="w-full text-xs text-left border-collapse min-w-[820px]">
            <thead className="sticky top-0 z-10 bg-[#0A1628] shadow-md">
              <tr className="border-b-2 border-[#D4AF37]/40 bg-[#0A1628] text-[#D4AF37]">
                <th className="py-2.5 px-3 bg-[#0A1628]">Return No</th>
                <th className="py-2.5 px-3 bg-[#0A1628]">Date</th>
                <th className="py-2.5 px-3 bg-[#0A1628]">Original Invoice</th>
                <th className="py-2.5 px-3 bg-[#0A1628]">Customer / Party</th>
                <th className="py-2.5 px-3 bg-[#0A1628] text-right">Items</th>
                <th className="py-2.5 px-3 bg-[#0A1628] text-right">Return Amount</th>
                <th className="py-2.5 px-3 bg-[#0A1628]">Created By / Time</th>
                <th className="py-2.5 px-3 bg-[#0A1628]">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredReturns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-slate-400">
                    No sale return invoices recorded yet.
                  </td>
                </tr>
              ) : (
                filteredReturns.map((sr) => {
                  const isCancelled = cancelledSet.has(sr.id);
                  return (
                    <tr
                      key={sr.id}
                      className={`border-b border-[#243B61]/70 ${isCancelled ? 'opacity-60' : ''}`}
                    >
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#D4AF37]">
                        <span className={isCancelled ? 'line-through' : ''}>{sr.returnNo}</span>
                        {isCancelled && (
                          <span className="ml-2 inline-block rounded border border-red-500/50 bg-red-950/60 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                            CANCELLED
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num">{sr.date}</td>
                      <td className="py-2.5 px-3 font-mono-num text-sky-300 font-semibold">
                        {sr.originalInvoiceNo}
                      </td>
                      <td className="py-2.5 px-3 text-white font-medium">{sr.customerName}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">{sr.items.length}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num">
                        <span
                          className={`font-bold text-red-400 ${isCancelled ? 'line-through' : ''}`}
                        >
                          {formatPKR(sr.totalReturnAmount)}
                        </span>
                        {getSaleReturnBreakdown(sr).courierCharges > 0 && (
                          <div className="text-[10px] text-slate-400">
                            incl. {formatPKR(getSaleReturnBreakdown(sr).courierCharges)} courier
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {sr.createdBy} · {sr.createdAt}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenReturnInvoice(sr)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e]"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Open / Print
                          </button>
                          {canCancel && onCancelSaleReturn && !isCancelled && (
                            <button
                              type="button"
                              onClick={() => setPendingCancelId(sr.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/50 bg-red-950/50 px-2.5 py-1.5 text-xs font-bold text-red-200 hover:bg-red-900/60"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pendingCancelId && onCancelSaleReturn && (() => {
        const target = (db.saleReturns || []).find((sr) => sr.id === pendingCancelId);
        if (!target) return null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-md rounded-xl border border-red-500/60 bg-[#13233F] p-5 space-y-4">
              <h4 className="text-base font-bold text-white">
                Cancel Sale Return {target.returnNo}?
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                This will cancel the return for <strong className="text-white">{target.customerName}</strong> ({formatPKR(target.totalReturnAmount)}), deduct the previously restored item quantities back from inventory, and restore the customer balance on invoice <strong className="text-[#D4AF37]">{target.originalInvoiceNo}</strong>. The original invoice remains untouched.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingCancelId(null)}
                  className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]"
                >
                  Keep Return
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = onCancelSaleReturn(target.id);
                    setPendingCancelId(null);
                    if (!res.ok) {
                      setErrorMsg(res.error || 'Could not cancel Sale Return.');
                    } else {
                      setErrorMsg('');
                      setSuccessMsg(
                        `Sale Return ${target.returnNo} cancelled. Stock and customer balance reversed.`,
                      );
                    }
                  }}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
                >
                  Confirm Cancel Return
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
