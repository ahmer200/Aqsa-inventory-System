import type {
  ABMSDatabase,
  DamageEntryRecord,
  GoodsReturnRecord,
  SaleReturnInvoice,
  StockAdjustmentRecord,
  UserAccount,
} from '../types/abms';
import { formatDateDDMMYYYY, formatPKTDateTime } from './dateUtils';

function roundQty(val: number): number {
  return Number(Math.max(0, val).toFixed(4));
}

function nextSequentialNumber(existingNos: string[], prefix: string): string {
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let max = 0;
  for (const no of existingNos) {
    const m = re.exec((no || '').trim());
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return `${prefix}-${max + 1}`;
}

export function generateNextGoodsReturnNo(existing: GoodsReturnRecord[]): string {
  return nextSequentialNumber(
    existing.map((r) => r.returnNo),
    'GR',
  );
}

export function generateNextDamageNo(existing: DamageEntryRecord[]): string {
  return nextSequentialNumber(
    existing.map((r) => r.damageNo),
    'DMG',
  );
}

export function generateNextAdjustmentNo(existing: StockAdjustmentRecord[]): string {
  return nextSequentialNumber(
    existing.map((r) => r.adjNo),
    'ADJ',
  );
}

export function formatRmbRateExact(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  if (safe === 0) return '0';
  // Keep up to 6 decimals without rounding away significant digits
  const fixed6 = safe.toFixed(6);
  const trimmed = fixed6.replace(/0+$/, '').replace(/\.$/, '');
  const parts = trimmed.split('.');
  if (parts.length === 1) return parts[0];
  return parts[1].length >= 2 ? fixed6 : safe.toFixed(2);
}

export function formatRmbAmountPrecise(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })} RMB`;
}

export function getActiveSaleReturns(
  saleReturns: SaleReturnInvoice[] | undefined,
  cancelledIds?: string[],
): SaleReturnInvoice[] {
  const list = saleReturns || [];
  if (!cancelledIds || cancelledIds.length === 0) return list;
  const cancelledSet = new Set(cancelledIds);
  return list.filter((sr) => !cancelledSet.has(sr.id));
}

export function computeVendorGoodsReturnRmb(
  vendorName: string,
  vendorId: string | undefined,
  goodsReturns: GoodsReturnRecord[] | undefined,
): number {
  const cleanName = (vendorName || '').trim().toLowerCase();
  const sum = (goodsReturns || [])
    .filter(
      (gr) =>
        (vendorId && gr.vendorId === vendorId) ||
        gr.vendorName.trim().toLowerCase() === cleanName,
    )
    .reduce((acc, gr) => acc + Math.max(0, Number(gr.amountRmb) || 0), 0);
  return Number(sum.toFixed(6));
}

export function computeVendorPurchaseRmb(
  vendorName: string,
  purchases: ABMSDatabase['purchases'],
  vendorId?: string,
): number {
  const cleanName = (vendorName || '').trim().toLowerCase();
  const cleanId = (vendorId || '').trim();
  const sum = purchases
    .filter((p) => {
      if (p.currency !== 'RMB') return false;
      if (p.vendorId && p.vendorId.trim()) {
        return cleanId ? p.vendorId.trim() === cleanId : false;
      }
      return Boolean(cleanName) && (p.supplier || '').trim().toLowerCase() === cleanName;
    })
    .reduce((acc, p) => acc + (p.amountRmb ?? p.qty * p.centRmb), 0);
  return Number(sum.toFixed(6));
}

export interface CreateGoodsReturnParams {
  vendorId: string;
  vendorName: string;
  date?: string;
  batch: string;
  itemId: string;
  qty: number;
  reason: string;
}

export function applyCreateGoodsReturn(
  db: ABMSDatabase,
  user: UserAccount,
  params: CreateGoodsReturnParams,
): { ok: boolean; error?: string; db: ABMSDatabase; record?: GoodsReturnRecord } {
  const item = db.inventory.find((i) => i.id === params.itemId);
  if (!item) {
    return { ok: false, error: 'Selected inventory item not found.', db };
  }
  const vendorName = params.vendorName.trim();
  if (!vendorName) {
    return { ok: false, error: 'Please select a Vendor.', db };
  }
  const qty = Number(params.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Return quantity must be greater than 0.', db };
  }
  if (qty > item.inHand + 1e-9) {
    return {
      ok: false,
      error: `Return quantity (${qty}) cannot exceed available stock (${item.inHand} ${item.unit}).`,
      db,
    };
  }
  // Auto-locked purchase rate from the exact selected Batch item — user cannot type rate manually
  const rateRmb = Number.isFinite(item.centRmb) ? item.centRmb : 0;
  const amountRmb = Number((qty * rateRmb).toFixed(6));
  const nowMs = Date.now();
  const existing = db.goodsReturns || [];
  const record: GoodsReturnRecord = {
    id: `gr_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    returnNo: generateNextGoodsReturnNo(existing),
    date: (params.date || '').trim() || formatDateDDMMYYYY(),
    vendorId: params.vendorId,
    vendorName,
    batch: (params.batch || item.batch || '').trim(),
    itemId: item.id,
    sku: item.sku,
    itemName: item.name,
    unit: item.unit,
    qty: roundQty(qty),
    rateRmb,
    amountRmb,
    reason: (params.reason || '').trim(),
    createdAt: formatPKTDateTime(),
    createdAtMs: nowMs,
    createdBy: user.name,
    createdByEmail: user.email,
  };

  const nextInventory = db.inventory.map((it) =>
    it.id === item.id
      ? { ...it, inHand: roundQty(Math.max(0, it.inHand - qty)), updatedAt: record.date }
      : it,
  );

  return {
    ok: true,
    record,
    db: {
      ...db,
      inventory: nextInventory,
      goodsReturns: [record, ...existing],
    },
  };
}

export function applyCancelGoodsReturn(
  db: ABMSDatabase,
  returnId: string,
): { ok: boolean; error?: string; db: ABMSDatabase; removed?: GoodsReturnRecord } {
  const existing = db.goodsReturns || [];
  const target = existing.find((r) => r.id === returnId);
  if (!target) {
    return { ok: false, error: 'Goods Return entry not found.', db };
  }
  const today = formatDateDDMMYYYY();
  const nextInventory = db.inventory.map((it) =>
    it.id === target.itemId
      ? { ...it, inHand: roundQty(it.inHand + target.qty), updatedAt: today }
      : it,
  );
  return {
    ok: true,
    removed: target,
    db: {
      ...db,
      inventory: nextInventory,
      goodsReturns: existing.filter((r) => r.id !== returnId),
    },
  };
}

export interface CreateDamageParams {
  date?: string;
  batch: string;
  itemId: string;
  qty: number;
  reason: string;
}

export function applyCreateDamageEntry(
  db: ABMSDatabase,
  user: UserAccount,
  params: CreateDamageParams,
): { ok: boolean; error?: string; db: ABMSDatabase; record?: DamageEntryRecord } {
  const item = db.inventory.find((i) => i.id === params.itemId);
  if (!item) {
    return { ok: false, error: 'Selected inventory item not found.', db };
  }
  const qty = Number(params.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Damage quantity must be greater than 0.', db };
  }
  if (qty > item.inHand + 1e-9) {
    return {
      ok: false,
      error: `Damage quantity (${qty}) cannot exceed available stock (${item.inHand} ${item.unit}).`,
      db,
    };
  }
  const nowMs = Date.now();
  const existing = db.damageEntries || [];
  const record: DamageEntryRecord = {
    id: `dmg_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    damageNo: generateNextDamageNo(existing),
    date: (params.date || '').trim() || formatDateDDMMYYYY(),
    batch: (params.batch || item.batch || '').trim(),
    itemId: item.id,
    sku: item.sku,
    itemName: item.name,
    unit: item.unit,
    qty: roundQty(qty),
    reason: (params.reason || '').trim(),
    createdAt: formatPKTDateTime(),
    createdAtMs: nowMs,
    createdBy: user.name,
    createdByEmail: user.email,
  };

  // Vendor payable is intentionally NOT affected by Damage / Toot Phoot
  const nextInventory = db.inventory.map((it) =>
    it.id === item.id
      ? { ...it, inHand: roundQty(Math.max(0, it.inHand - qty)), updatedAt: record.date }
      : it,
  );

  return {
    ok: true,
    record,
    db: {
      ...db,
      inventory: nextInventory,
      damageEntries: [record, ...existing],
    },
  };
}

export function applyCancelDamageEntry(
  db: ABMSDatabase,
  damageId: string,
): { ok: boolean; error?: string; db: ABMSDatabase; removed?: DamageEntryRecord } {
  const existing = db.damageEntries || [];
  const target = existing.find((r) => r.id === damageId);
  if (!target) {
    return { ok: false, error: 'Damage entry not found.', db };
  }
  const today = formatDateDDMMYYYY();
  const nextInventory = db.inventory.map((it) =>
    it.id === target.itemId
      ? { ...it, inHand: roundQty(it.inHand + target.qty), updatedAt: today }
      : it,
  );
  return {
    ok: true,
    removed: target,
    db: {
      ...db,
      inventory: nextInventory,
      damageEntries: existing.filter((r) => r.id !== damageId),
    },
  };
}

export interface CreateStockAdjustmentParams {
  date?: string;
  batch: string;
  itemId: string;
  direction: 'increase' | 'decrease';
  qty: number;
  reason: string;
}

export function applyCreateStockAdjustment(
  db: ABMSDatabase,
  user: UserAccount,
  params: CreateStockAdjustmentParams,
): { ok: boolean; error?: string; db: ABMSDatabase; record?: StockAdjustmentRecord } {
  const item = db.inventory.find((i) => i.id === params.itemId);
  if (!item) {
    return { ok: false, error: 'Selected inventory item not found.', db };
  }
  const qty = Number(params.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Adjustment quantity must be greater than 0.', db };
  }
  if (params.direction === 'decrease' && qty > item.inHand + 1e-9) {
    return {
      ok: false,
      error: `Decrease quantity (${qty}) cannot exceed available stock (${item.inHand} ${item.unit}).`,
      db,
    };
  }
  const previousQty = item.inHand;
  const newQty =
    params.direction === 'increase'
      ? roundQty(previousQty + qty)
      : roundQty(Math.max(0, previousQty - qty));

  const nowMs = Date.now();
  const existing = db.stockAdjustments || [];
  const record: StockAdjustmentRecord = {
    id: `adj_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    adjNo: generateNextAdjustmentNo(existing),
    date: (params.date || '').trim() || formatDateDDMMYYYY(),
    batch: (params.batch || item.batch || '').trim(),
    itemId: item.id,
    sku: item.sku,
    itemName: item.name,
    unit: item.unit,
    direction: params.direction,
    qty: roundQty(qty),
    previousQty,
    newQty,
    reason: (params.reason || '').trim(),
    createdAt: formatPKTDateTime(),
    createdAtMs: nowMs,
    createdBy: user.name,
    createdByEmail: user.email,
  };

  const nextInventory = db.inventory.map((it) =>
    it.id === item.id ? { ...it, inHand: newQty, updatedAt: record.date } : it,
  );

  return {
    ok: true,
    record,
    db: {
      ...db,
      inventory: nextInventory,
      stockAdjustments: [record, ...existing],
    },
  };
}

export function applyCancelStockAdjustment(
  db: ABMSDatabase,
  adjId: string,
): { ok: boolean; error?: string; db: ABMSDatabase; removed?: StockAdjustmentRecord } {
  const existing = db.stockAdjustments || [];
  const target = existing.find((r) => r.id === adjId);
  if (!target) {
    return { ok: false, error: 'Stock Adjustment entry not found.', db };
  }
  const today = formatDateDDMMYYYY();
  const nextInventory = db.inventory.map((it) => {
    if (it.id !== target.itemId) return it;
    const reverted =
      target.direction === 'increase'
        ? roundQty(Math.max(0, it.inHand - target.qty))
        : roundQty(it.inHand + target.qty);
    return { ...it, inHand: reverted, updatedAt: today };
  });
  return {
    ok: true,
    removed: target,
    db: {
      ...db,
      inventory: nextInventory,
      stockAdjustments: existing.filter((r) => r.id !== adjId),
    },
  };
}

export function applyCancelCustomerSaleReturn(
  db: ABMSDatabase,
  returnId: string,
): { ok: boolean; error?: string; db: ABMSDatabase; cancelled?: SaleReturnInvoice } {
  const target = (db.saleReturns || []).find((sr) => sr.id === returnId);
  if (!target) {
    return { ok: false, error: 'Sale Return entry not found.', db };
  }
  const existingCancelled = db.cancelledSaleReturnIds || [];
  if (existingCancelled.includes(returnId)) {
    return { ok: false, error: 'This Sale Return is already cancelled.', db };
  }

  const today = formatDateDDMMYYYY();
  // Remove returned quantity back out of stock (only if stock was previously restored)
  const nextInventory = target.stockRestored
    ? db.inventory.map((it) => {
        const lineSum = target.items
          .filter((li) => li.itemId === it.id || (it.sku && li.sku === it.sku))
          .reduce((acc, li) => acc + li.qtyReturned, 0);
        if (lineSum <= 0) return it;
        return {
          ...it,
          inHand: roundQty(Math.max(0, it.inHand - lineSum)),
          updatedAt: today,
        };
      })
    : db.inventory;

  const nextCancelledIds = Array.from(new Set([...existingCancelled, returnId]));
  const activeReturns = getActiveSaleReturns(db.saleReturns, nextCancelledIds);
  const stillHasReturnForInvoice = activeReturns.some(
    (sr) => sr.originalInvoiceId === target.originalInvoiceId,
  );
  const nextSales = db.sales.map((s) =>
    s.id === target.originalInvoiceId ? { ...s, returned: stillHasReturnForInvoice } : s,
  );

  return {
    ok: true,
    cancelled: target,
    db: {
      ...db,
      inventory: nextInventory,
      sales: nextSales,
      cancelledSaleReturnIds: nextCancelledIds,
    },
  };
}
