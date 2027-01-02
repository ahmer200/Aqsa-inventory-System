import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ExternalLink,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ABMSDatabase,
  DarazOrderItem,
  DarazOrderRecord,
  DarazOrderStatus,
  InventoryItem,
  UserAccount,
} from '../types/abms';
import { formatPKR } from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import {
  DARAZ_ORDER_STATUSES,
  DARAZ_SELLER_CENTER_URL,
  calculateDarazOrderTotals,
  computeDarazKpiSummary,
  isDuplicateDarazOrderNo,
  resolveItemUnitCostPkr,
} from '../utils/darazOrders';
import { normalizeUnitLabel } from '../utils/naGemsInventoryCleanup';

interface DarazOrdersScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  isNaGemsWorkspace?: boolean;
  onCreateOrder: (params: {
    orderNo: string;
    date: string;
    customerName: string;
    customerPhone: string;
    city: string;
    items: DarazOrderItem[];
    deliveryChargesPkr: number;
    commissionFeesPkr: number;
    status: DarazOrderStatus;
    paymentReceivedPkr?: number;
    paymentReceivedDate?: string;
    notes?: string;
  }) => { ok: boolean; error?: string };
  onUpdateStatus: (orderId: string, status: DarazOrderStatus) => { ok: boolean; error?: string };
  onRecordPayment: (
    orderId: string,
    amountPkr: number,
    date: string,
  ) => { ok: boolean; error?: string };
  onDeleteOrder: (orderId: string) => void;
}

interface DraftDarazItem {
  rowId: string;
  itemId: string;
  qty: string;
  salePricePkr: string;
}

const STATUS_BADGE: Record<DarazOrderStatus, string> = {
  Pending: 'bg-amber-950/70 border-amber-500/50 text-amber-200',
  Packed: 'bg-sky-950/70 border-sky-500/50 text-sky-200',
  Shipped: 'bg-indigo-950/70 border-indigo-500/50 text-indigo-200',
  Delivered: 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300',
  Returned: 'bg-orange-950/70 border-orange-500/50 text-orange-200',
  Cancelled: 'bg-red-950/70 border-red-500/50 text-red-300',
};

function makeEmptyDraftRow(): DraftDarazItem {
  return {
    rowId: `dzr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    itemId: '',
    qty: '1',
    salePricePkr: '',
  };
}

export const DarazOrdersScreen: React.FC<DarazOrdersScreenProps> = ({
  db,
  currentUser,
  isNaGemsWorkspace = false,
  onCreateOrder,
  onUpdateStatus,
  onRecordPayment,
  onDeleteOrder,
}) => {
  const orders = db.darazOrders || [];
  const canDelete = currentUser.role === 'Owner' || currentUser.permissions.canDelete;

  const [showAddForm, setShowAddForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'All' | DarazOrderStatus>('All');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add order form state
  const [orderNo, setOrderNo] = useState('');
  const [date, setDate] = useState(formatDateDDMMYYYY());
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [city, setCity] = useState('');
  const [deliveryCharges, setDeliveryCharges] = useState('0');
  const [commissionFees, setCommissionFees] = useState('0');
  const [initialStatus, setInitialStatus] = useState<DarazOrderStatus>('Pending');
  const [notes, setNotes] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [draftItems, setDraftItems] = useState<DraftDarazItem[]>([makeEmptyDraftRow()]);
  const [formErr, setFormErr] = useState('');

  // Payment modal
  const [payOrder, setPayOrder] = useState<DarazOrderRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(formatDateDDMMYYYY());

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<DarazOrderRecord | null>(null);

  const inventoryById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const it of db.inventory || []) map.set(it.id, it);
    return map;
  }, [db.inventory]);

  const filteredInventory = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    const list = (db.inventory || [])
      .slice()
      .sort((a, b) => a.sku.localeCompare(b.sku, undefined, { numeric: true }));
    if (!q) return list;
    return list.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        (it.batch || '').toLowerCase().includes(q),
    );
  }, [db.inventory, itemSearch]);

  const kpi = useMemo(() => computeDarazKpiSummary(orders), [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q) ||
        (o.city || '').toLowerCase().includes(q) ||
        o.items.some((it) => it.name.toLowerCase().includes(q) || it.sku.toLowerCase().includes(q))
      );
    });
  }, [orders, statusFilter, search]);

  const builtDraftItems: DarazOrderItem[] = useMemo(() => {
    return draftItems
      .filter((r) => r.itemId && (Number(r.qty) || 0) > 0)
      .map((r) => {
        const inv = inventoryById.get(r.itemId);
        const { costPkr, missingCost } = resolveItemUnitCostPkr(
          inv,
          db.settings.rmbRate,
          isNaGemsWorkspace,
        );
        return {
          id: r.rowId,
          itemId: r.itemId,
          sku: inv?.sku || '',
          name: inv?.name || 'Item',
          unit: normalizeUnitLabel(inv?.unit || 'Pcs'),
          qty: Number(r.qty) || 0,
          salePricePkr: Math.max(0, Number(r.salePricePkr) || 0),
          costPkrAtOrder: costPkr,
          hasMissingCost: missingCost,
        };
      });
  }, [draftItems, inventoryById, db.settings.rmbRate, isNaGemsWorkspace]);

  const liveTotals = useMemo(
    () =>
      calculateDarazOrderTotals({
        items: builtDraftItems,
        deliveryChargesPkr: Number(deliveryCharges) || 0,
        commissionFeesPkr: Number(commissionFees) || 0,
      }),
    [builtDraftItems, deliveryCharges, commissionFees],
  );

  const handleSelectDraftItem = (rowId: string, itemId: string) => {
    const inv = inventoryById.get(itemId);
    setDraftItems((prev) =>
      prev.map((r) =>
        r.rowId === rowId
          ? {
              ...r,
              itemId,
              salePricePkr: inv && inv.salePricePkr > 0 ? String(inv.salePricePkr) : r.salePricePkr,
            }
          : r,
      ),
    );
  };

  const resetForm = () => {
    setOrderNo('');
    setDate(formatDateDDMMYYYY());
    setCustomerName('');
    setCustomerPhone('');
    setCity('');
    setDeliveryCharges('0');
    setCommissionFees('0');
    setInitialStatus('Pending');
    setNotes('');
    setItemSearch('');
    setDraftItems([makeEmptyDraftRow()]);
    setFormErr('');
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    if (!orderNo.trim()) {
      setFormErr('Daraz Order Number is required.');
      return;
    }
    if (isDuplicateDarazOrderNo(orders, orderNo)) {
      setFormErr(`Duplicate Order Number: "${orderNo.trim()}" already exists.`);
      return;
    }
    if (builtDraftItems.length === 0) {
      setFormErr('Please select at least one product with quantity > 0.');
      return;
    }
    const res = onCreateOrder({
      orderNo: orderNo.trim(),
      date: date.trim() || formatDateDDMMYYYY(),
      customerName: customerName.trim() || 'Daraz Customer',
      customerPhone: customerPhone.trim(),
      city: city.trim(),
      items: builtDraftItems,
      deliveryChargesPkr: Number(deliveryCharges) || 0,
      commissionFeesPkr: Number(commissionFees) || 0,
      status: initialStatus,
      notes: notes.trim() || undefined,
    });
    if (!res.ok) {
      setFormErr(res.error || 'Order could not be saved.');
      return;
    }
    setFeedback({
      type: 'ok',
      text: `Daraz order ${orderNo.trim()} saved (${initialStatus}).`,
    });
    resetForm();
    setShowAddForm(false);
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    const amt = Math.max(0, Number(payAmount) || 0);
    const res = onRecordPayment(payOrder.id, amt, payDate.trim() || formatDateDDMMYYYY());
    if (res.ok) {
      setFeedback({
        type: 'ok',
        text: `Payment updated for ${payOrder.orderNo}: ${formatPKR(amt)}`,
      });
      setPayOrder(null);
    } else {
      setFeedback({ type: 'err', text: res.error || 'Could not update payment.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Row with Daraz Orange External Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F85606]/50 bg-[#13233F] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F85606]/20 text-[#F85606]">
            <PackageCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Daraz Orders</h2>
            <p className="text-xs text-slate-300">
              Track Daraz orders, commission, delivery, profit &amp; payments. Stock deducts once at Packed/Shipped and restores once at Returned/Cancelled.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={DARAZ_SELLER_CENTER_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="daraz-seller-center-link"
            className="inline-flex items-center gap-2 rounded-lg bg-[#F85606] hover:bg-[#e04c05] px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-md min-h-[42px] transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            Daraz Orders Dekho
          </a>
          <button
            type="button"
            onClick={() => {
              setFormErr('');
              setShowAddForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            {showAddForm ? 'Close Form' : 'Add Daraz Order'}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-3.5">
          <div className="text-xs text-slate-400">Total Orders</div>
          <div className="text-2xl font-extrabold font-mono-num text-white mt-0.5">{kpi.totalOrders}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Active: {kpi.activeOrders} · Ret: {kpi.returnedOrders} · Can: {kpi.cancelledOrders}
          </div>
        </div>
        <div className="rounded-xl border border-[#F85606]/40 bg-[#13233F] p-3.5">
          <div className="text-xs text-orange-300">Total Sale</div>
          <div className="text-xl font-extrabold font-mono-num text-white mt-0.5">
            {formatPKR(kpi.totalSalePkr)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Fees: {formatPKR(kpi.totalCommissionPkr + kpi.totalDeliveryPkr)}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-500/40 bg-[#13233F] p-3.5">
          <div className="text-xs text-emerald-300">Total Profit</div>
          <div
            className={`text-xl font-extrabold font-mono-num mt-0.5 ${
              kpi.totalProfitPkr < 0 ? 'text-red-400' : 'text-emerald-300'
            }`}
          >
            {formatPKR(kpi.totalProfitPkr)}
          </div>
        </div>
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#13233F] p-3.5">
          <div className="text-xs text-[#D4AF37]">Receivable Balance</div>
          <div className="text-xl font-extrabold font-mono-num text-[#D4AF37] mt-0.5">
            {formatPKR(kpi.receivableBalancePkr)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Received: {formatPKR(kpi.totalReceivedPkr)}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
              : 'border-red-500/40 bg-red-950/50 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Add Daraz Order Form */}
      {showAddForm && (
        <form
          onSubmit={handleSubmitOrder}
          className="rounded-xl border border-[#F85606]/50 bg-[#13233F] p-5 space-y-4"
        >
          <h3 className="text-base font-bold text-white">Add Daraz Order</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Daraz Order No *</label>
              <input
                type="text"
                value={orderNo}
                onChange={(e) => setOrderNo(e.target.value)}
                placeholder="e.g. 2019384756"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Order Date *</label>
              <input
                type="text"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="DD.MM.YYYY"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Customer Name</label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Mobile / Phone</label>
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="03xx-xxxxxxx"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Lahore"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Delivery Charges (PKR)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={deliveryCharges}
                onChange={(e) => setDeliveryCharges(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Daraz Commission / Fees (PKR)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={commissionFees}
                onChange={(e) => setCommissionFees(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-mono-num text-white min-h-[40px]"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Initial Status</label>
              <select
                value={initialStatus}
                onChange={(e) => setInitialStatus(e.target.value as DarazOrderStatus)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[40px]"
              >
                {DARAZ_ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Multi-Product Picker */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#D4AF37]">
                Order Products (Multiple Items from Inventory)
              </span>
              <button
                type="button"
                onClick={() => setDraftItems((prev) => [...prev, makeEmptyDraftRow()])}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] px-2.5 py-1 text-[11px] font-bold text-[#D4AF37]"
              >
                <Plus className="w-3 h-3" /> Add Product Row
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Filter inventory products by name, SKU, or batch..."
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-8 pr-3 py-2 text-xs text-white min-h-[38px]"
              />
            </div>

            {draftItems.map((row) => {
              const inv = inventoryById.get(row.itemId);
              const qtyNum = Number(row.qty) || 0;
              const overStock = inv && qtyNum > inv.inHand;
              const options =
                inv && !filteredInventory.some((x) => x.id === inv.id)
                  ? [inv, ...filteredInventory]
                  : filteredInventory;
              return (
                <div
                  key={row.rowId}
                  className={`rounded-lg border p-3 space-y-2 ${
                    overStock ? 'border-red-500 bg-red-950/30' : 'border-[#243B61] bg-[#0A1628]'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-6">
                      <label className="block text-[10px] text-slate-400 mb-1">Product *</label>
                      <select
                        value={row.itemId}
                        onChange={(e) => handleSelectDraftItem(row.rowId, e.target.value)}
                        className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-2 text-xs text-white min-h-[38px]"
                        required
                      >
                        <option value="">-- Select product from inventory --</option>
                        {options.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.sku} • {it.name} — Stock: {it.inHand} {normalizeUnitLabel(it.unit)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-slate-400 mb-1">Qty *</label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={row.qty}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((r) => (r.rowId === row.rowId ? { ...r, qty: e.target.value } : r)),
                          )
                        }
                        className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-2 text-xs font-mono-num text-white min-h-[38px]"
                        required
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] text-slate-400 mb-1">Daraz Sale Price / Unit (PKR) *</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={row.salePricePkr}
                        onChange={(e) =>
                          setDraftItems((prev) =>
                            prev.map((r) =>
                              r.rowId === row.rowId ? { ...r, salePricePkr: e.target.value } : r,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-[#243B61] bg-[#13233F] px-2.5 py-2 text-xs font-mono-num text-white min-h-[38px]"
                        required
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      {draftItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDraftItems((prev) => prev.filter((r) => r.rowId !== row.rowId))}
                          className="rounded-lg border border-red-500/40 p-2 text-red-300 min-h-[38px]"
                          aria-label="Remove product"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {overStock && inv && (
                    <p className="text-[11px] font-semibold text-red-300">
                      Warning: Only {inv.inHand} {normalizeUnitLabel(inv.unit)} available in stock!
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Notes (Optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional order notes..."
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs text-white min-h-[38px]"
            />
          </div>

          {/* Live Order Summary */}
          <div className="rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono-num">
            <div>
              <div className="text-[10px] text-slate-400">Gross Sale</div>
              <div className="font-bold text-white">{formatPKR(liveTotals.grossSalePkr)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Delivery + Comm.</div>
              <div className="font-bold text-orange-300">
                -{formatPKR(liveTotals.deliveryChargesPkr + liveTotals.commissionFeesPkr)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Net Receivable</div>
              <div className="font-bold text-[#D4AF37]">{formatPKR(liveTotals.netReceivablePkr)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Product Cost</div>
              <div className="font-bold text-sky-300">{formatPKR(liveTotals.totalCostPkr)}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Estimated Profit</div>
              <div className={`font-bold ${liveTotals.profitPkr < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
                {formatPKR(liveTotals.profitPkr)}
              </div>
            </div>
          </div>

          {formErr && (
            <p role="alert" className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2">
              {formErr}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowAddForm(false);
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-bold text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#F85606] hover:bg-[#e04c05] px-5 py-2 text-xs font-extrabold text-white"
            >
              Save Daraz Order
            </button>
          </div>
        </form>
      )}

      {/* Orders List with Filters */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Order No, customer, phone, city, product..."
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[40px]"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['All', ...DARAZ_ORDER_STATUSES] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold min-h-[34px] ${
                  statusFilter === st
                    ? 'bg-[#F85606] text-white'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#F85606]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">
            No Daraz orders found. Click <strong className="text-[#D4AF37]">Add Daraz Order</strong> to log your first order.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="grid gap-3 md:hidden">
              {filteredOrders.map((ord) => {
                const due = Math.max(0, ord.netReceivablePkr - (ord.paymentReceivedPkr || 0));
                return (
                  <div key={ord.id} className="rounded-xl border border-[#243B61] bg-[#0A1628] p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono-num text-xs font-bold text-[#F85606]">{ord.orderNo}</div>
                        <div className="text-xs text-white font-semibold">{ord.customerName}</div>
                        <div className="text-[11px] text-slate-400">
                          {ord.date} {ord.city ? `• ${ord.city}` : ''}
                        </div>
                      </div>
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[ord.status]}`}>
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {ord.items.map((it) => `${it.name} (×${it.qty})`).join(', ')}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono-num pt-1 border-t border-[#243B61]/70">
                      <div>
                        <span className="text-slate-400 block">Sale</span>
                        <strong className="text-white">{formatPKR(ord.grossSalePkr)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Net Recv.</span>
                        <strong className="text-[#D4AF37]">{formatPKR(ord.netReceivablePkr)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Profit</span>
                        <strong className={ord.profitPkr < 0 ? 'text-red-400' : 'text-emerald-300'}>
                          {formatPKR(ord.profitPkr)}
                        </strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <select
                        value={ord.status}
                        onChange={(e) => onUpdateStatus(ord.id, e.target.value as DarazOrderStatus)}
                        aria-label={`Update status for ${ord.orderNo}`}
                        className="rounded border border-[#243B61] bg-[#13233F] px-2 py-1 text-[11px] text-white"
                      >
                        {DARAZ_ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setPayOrder(ord);
                          setPayAmount(String(ord.paymentReceivedPkr || due));
                          setPayDate(ord.paymentReceivedDate || formatDateDDMMYYYY());
                        }}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
                      >
                        <Banknote className="w-3 h-3" /> Payment
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ord)}
                          className="rounded border border-red-500/40 p-1.5 text-red-300 ml-auto"
                          aria-label={`Delete ${ord.orderNo}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-[#243B61]/70">
              <table className="w-full text-xs text-left border-collapse min-w-[980px]">
                <thead className="bg-[#0A1628] text-[#D4AF37]">
                  <tr className="border-b-2 border-[#D4AF37]/40">
                    <th className="py-2.5 px-3">Order No</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Products</th>
                    <th className="py-2.5 px-3 text-right">Gross</th>
                    <th className="py-2.5 px-3 text-right">Fees+Del.</th>
                    <th className="py-2.5 px-3 text-right">Net Recv.</th>
                    <th className="py-2.5 px-3 text-right">Profit</th>
                    <th className="py-2.5 px-3 text-right">Received</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((ord) => (
                    <tr key={ord.id} className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/50">
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#F85606] whitespace-nowrap">
                        {ord.orderNo}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num whitespace-nowrap">{ord.date}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-white">{ord.customerName}</div>
                        <div className="text-[10px] text-slate-400">
                          {ord.customerPhone || '—'} {ord.city ? `• ${ord.city}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-200 max-w-[200px]">
                        {ord.items.map((it) => `${it.name} (×${it.qty})`).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-white whitespace-nowrap">
                        {formatPKR(ord.grossSalePkr)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-orange-300 whitespace-nowrap">
                        {formatPKR(ord.deliveryChargesPkr + ord.commissionFeesPkr)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#D4AF37] whitespace-nowrap">
                        {formatPKR(ord.netReceivablePkr)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono-num font-bold whitespace-nowrap ${
                          ord.profitPkr < 0 ? 'text-red-400' : 'text-emerald-300'
                        }`}
                      >
                        {formatPKR(ord.profitPkr)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num whitespace-nowrap">
                        <div className="text-emerald-200">{formatPKR(ord.paymentReceivedPkr || 0)}</div>
                        {ord.paymentReceivedDate && (
                          <div className="text-[10px] text-slate-400">{ord.paymentReceivedDate}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          aria-label={`Status for ${ord.orderNo}`}
                          value={ord.status}
                          onChange={(e) => onUpdateStatus(ord.id, e.target.value as DarazOrderStatus)}
                          className={`rounded border px-2 py-1 text-[11px] font-bold bg-[#0A1628] ${STATUS_BADGE[ord.status]}`}
                        >
                          {DARAZ_ORDER_STATUSES.map((st) => (
                            <option key={st} value={st} className="bg-[#0A1628] text-white">
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPayOrder(ord);
                              setPayAmount(
                                String(ord.paymentReceivedPkr || Math.max(0, ord.netReceivablePkr)),
                              );
                              setPayDate(ord.paymentReceivedDate || formatDateDDMMYYYY());
                            }}
                            className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/40 px-2 py-1 text-[10px] font-bold text-emerald-200"
                          >
                            <Banknote className="w-3 h-3" /> Paid
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ord)}
                              className="rounded border border-red-500/40 p-1.5 text-red-300"
                              aria-label={`Delete ${ord.orderNo}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Payment Received Modal */}
      {payOrder && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSavePayment}
            className="w-full max-w-sm rounded-xl border border-emerald-500/50 bg-[#13233F] p-5 space-y-4"
          >
            <h3 className="text-base font-bold text-white">Record Daraz Payment — {payOrder.orderNo}</h3>
            <p className="text-xs text-slate-300">
              Net Receivable: <strong className="text-[#D4AF37] font-mono-num">{formatPKR(payOrder.netReceivablePkr)}</strong>
            </p>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Amount Received (PKR)</label>
              <input
                type="number"
                step="any"
                min="0"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Received Date</label>
              <input
                type="text"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                placeholder="DD.MM.YYYY"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayOrder(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                Save Payment
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-xl border border-red-500/50 bg-[#13233F] p-5 space-y-4">
            <h3 className="text-base font-bold text-red-300">Delete Daraz Order?</h3>
            <p className="text-xs text-slate-200">
              Delete order <strong>{deleteTarget.orderNo}</strong>? If stock was already deducted, it will be restored once automatically.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteOrder(deleteTarget.id);
                  setDeleteTarget(null);
                  setFeedback({ type: 'ok', text: `Order ${deleteTarget.orderNo} deleted.` });
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
