import type {
  ABMSDatabase,
  DarazOrderItem,
  DarazOrderRecord,
  DarazOrderStatus,
  InventoryItem,
} from '../types/abms';
import { formatDateDDMMYYYY } from './dateUtils';
import { NA_GEMS_TARGET_RMB_RATE } from './naGemsTargetedUpdates';

export const DARAZ_SELLER_CENTER_URL = 'https://sellercenter.daraz.pk/';

export const DARAZ_ORDER_STATUSES: DarazOrderStatus[] = [
  'Pending',
  'Packed',
  'Shipped',
  'Delivered',
  'Returned',
  'Cancelled',
];

const STOCK_OUT_STATUSES = new Set<DarazOrderStatus>(['Packed', 'Shipped', 'Delivered']);
const STOCK_RETURN_STATUSES = new Set<DarazOrderStatus>(['Returned', 'Cancelled']);

export function roundPkr(val: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/**
 * Resolves unit purchase cost in PKR for an inventory item.
 * For NA Gems, uses 1 RMB = Rs 45.1 (stored rate when present, else target 45.1).
 * Returns { costPkr, missingCost } so missing-cost warnings remain accurate.
 */
export function resolveItemUnitCostPkr(
  item: InventoryItem | undefined | null,
  rmbRate: number,
  isNaGemsWorkspace = false,
): { costPkr: number; missingCost: boolean } {
  if (!item) return { costPkr: 0, missingCost: true };
  if (typeof item.costPerGramPkr === 'number' && item.costPerGramPkr > 0) {
    return { costPkr: roundPkr(item.costPerGramPkr), missingCost: false };
  }
  const centRmb = Number(item.centRmb) || 0;
  const freight = Number(item.freight) || 0;
  if (centRmb > 0 || freight > 0) {
    const rate = isNaGemsWorkspace
      ? NA_GEMS_TARGET_RMB_RATE
      : Number(rmbRate) > 0
      ? Number(rmbRate)
      : 0;
    if (rate > 0) {
      return { costPkr: roundPkr((centRmb + freight) * rate), missingCost: false };
    }
  }
  return { costPkr: 0, missingCost: true };
}

export function normalizeOrderNo(orderNo: string): string {
  return orderNo.trim().toLowerCase().replace(/\s+/g, '');
}

export function isDuplicateDarazOrderNo(
  orders: readonly DarazOrderRecord[],
  orderNo: string,
  ignoreId?: string,
): boolean {
  const norm = normalizeOrderNo(orderNo);
  if (!norm) return false;
  return orders.some((o) => o.id !== ignoreId && normalizeOrderNo(o.orderNo) === norm);
}

export function calculateDarazOrderTotals(params: {
  items: readonly DarazOrderItem[];
  deliveryChargesPkr: number;
  commissionFeesPkr: number;
}): {
  grossSalePkr: number;
  deliveryChargesPkr: number;
  commissionFeesPkr: number;
  netReceivablePkr: number;
  totalCostPkr: number;
  profitPkr: number;
} {
  const grossSalePkr = roundPkr(
    params.items.reduce((sum, it) => sum + Math.max(0, Number(it.qty) || 0) * Math.max(0, Number(it.salePricePkr) || 0), 0),
  );
  const deliveryChargesPkr = roundPkr(Math.max(0, Number(params.deliveryChargesPkr) || 0));
  const commissionFeesPkr = roundPkr(Math.max(0, Number(params.commissionFeesPkr) || 0));
  const totalCostPkr = roundPkr(
    params.items.reduce((sum, it) => sum + Math.max(0, Number(it.qty) || 0) * Math.max(0, Number(it.costPkrAtOrder) || 0), 0),
  );
  const netReceivablePkr = roundPkr(grossSalePkr - deliveryChargesPkr - commissionFeesPkr);
  const profitPkr = roundPkr(netReceivablePkr - totalCostPkr);
  return {
    grossSalePkr,
    deliveryChargesPkr,
    commissionFeesPkr,
    netReceivablePkr,
    totalCostPkr,
    profitPkr,
  };
}

export function createDarazOrder(
  db: ABMSDatabase,
  params: {
    orderNo: string;
    date: string;
    customerName: string;
    customerPhone: string;
    city: string;
    items: DarazOrderItem[];
    deliveryChargesPkr: number;
    commissionFeesPkr: number;
    status?: DarazOrderStatus;
    paymentReceivedPkr?: number;
    paymentReceivedDate?: string;
    notes?: string;
    createdBy?: string;
  },
): { ok: boolean; error?: string; db: ABMSDatabase; order?: DarazOrderRecord } {
  const existingOrders = db.darazOrders || [];
  const cleanOrderNo = params.orderNo.trim();
  if (!cleanOrderNo) return { ok: false, error: 'Daraz Order Number is required.', db };
  if (isDuplicateDarazOrderNo(existingOrders, cleanOrderNo)) {
    return { ok: false, error: `Duplicate Daraz Order Number: ${cleanOrderNo} already exists.`, db };
  }
  if (!params.items || params.items.length === 0) {
    return { ok: false, error: 'Please select at least one product.', db };
  }
  const cleanItems = params.items
    .filter((it) => it.itemId && (Number(it.qty) || 0) > 0)
    .map((it) => ({
      ...it,
      qty: Number(it.qty) || 0,
      salePricePkr: Math.max(0, Number(it.salePricePkr) || 0),
      costPkrAtOrder: Math.max(0, Number(it.costPkrAtOrder) || 0),
    }));
  if (cleanItems.length === 0) {
    return { ok: false, error: 'All product quantities must be greater than 0.', db };
  }

  const status: DarazOrderStatus = params.status || 'Pending';
  const totals = calculateDarazOrderTotals({
    items: cleanItems,
    deliveryChargesPkr: params.deliveryChargesPkr,
    commissionFeesPkr: params.commissionFeesPkr,
  });

  const shouldDeduct = STOCK_OUT_STATUSES.has(status);
  let nextInventory = db.inventory;
  if (shouldDeduct) {
    const qtyByItem = new Map<string, number>();
    for (const it of cleanItems) {
      qtyByItem.set(it.itemId, (qtyByItem.get(it.itemId) || 0) + it.qty);
    }
    nextInventory = db.inventory.map((inv) => {
      const dec = qtyByItem.get(inv.id);
      if (!dec) return inv;
      return {
        ...inv,
        inHand: Math.max(0, Number((inv.inHand - dec).toFixed(4))),
        updatedAt: formatDateDDMMYYYY(),
      };
    });
  }

  const nowMs = Date.now();
  const order: DarazOrderRecord = {
    id: `dz_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    kind: 'daraz_order',
    orderNo: cleanOrderNo,
    date: (params.date || '').trim() || formatDateDDMMYYYY(),
    customerName: params.customerName.trim() || 'Daraz Customer',
    customerPhone: (params.customerPhone || '').trim(),
    city: (params.city || '').trim(),
    items: cleanItems,
    ...totals,
    status,
    stockDeducted: shouldDeduct,
    paymentReceivedPkr: roundPkr(Math.max(0, Number(params.paymentReceivedPkr) || 0)),
    paymentReceivedDate: params.paymentReceivedDate || undefined,
    notes: (params.notes || '').trim() || undefined,
    createdAtMs: nowMs,
    updatedAt: new Date(nowMs).toISOString(),
    createdBy: params.createdBy,
  };

  return {
    ok: true,
    order,
    db: {
      ...db,
      inventory: nextInventory,
      darazOrders: [order, ...existingOrders],
    },
  };
}

/**
 * Transitions Daraz order status with strict single-count inventory rules:
 * - Deducts stock ONCE when entering Packed/Shipped/Delivered (if stockDeducted === false)
 * - Restores stock ONCE when entering Returned/Cancelled (if stockDeducted === true)
 */
export function transitionDarazOrderStatus(
  db: ABMSDatabase,
  orderId: string,
  nextStatus: DarazOrderStatus,
): { ok: boolean; error?: string; db: ABMSDatabase; order?: DarazOrderRecord; changedInventoryIds: string[] } {
  const existingOrders = db.darazOrders || [];
  const target = existingOrders.find((o) => o.id === orderId);
  if (!target) {
    return { ok: false, error: 'Order not found.', db, changedInventoryIds: [] };
  }

  let stockDeducted = Boolean(target.stockDeducted);
  let nextInventory = db.inventory;
  const changedInventoryIds: string[] = [];

  if (STOCK_OUT_STATUSES.has(nextStatus) && !stockDeducted) {
    const qtyByItem = new Map<string, number>();
    for (const it of target.items) {
      qtyByItem.set(it.itemId, (qtyByItem.get(it.itemId) || 0) + (Number(it.qty) || 0));
    }
    nextInventory = db.inventory.map((inv) => {
      const dec = qtyByItem.get(inv.id);
      if (!dec) return inv;
      changedInventoryIds.push(inv.id);
      return {
        ...inv,
        inHand: Math.max(0, Number((inv.inHand - dec).toFixed(4))),
        updatedAt: formatDateDDMMYYYY(),
      };
    });
    stockDeducted = true;
  } else if (STOCK_RETURN_STATUSES.has(nextStatus) && stockDeducted) {
    const qtyByItem = new Map<string, number>();
    for (const it of target.items) {
      qtyByItem.set(it.itemId, (qtyByItem.get(it.itemId) || 0) + (Number(it.qty) || 0));
    }
    nextInventory = db.inventory.map((inv) => {
      const add = qtyByItem.get(inv.id);
      if (!add) return inv;
      changedInventoryIds.push(inv.id);
      return {
        ...inv,
        inHand: Number((inv.inHand + add).toFixed(4)),
        updatedAt: formatDateDDMMYYYY(),
      };
    });
    stockDeducted = false;
  }

  const updated: DarazOrderRecord = {
    ...target,
    status: nextStatus,
    stockDeducted,
    updatedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    order: updated,
    changedInventoryIds,
    db: {
      ...db,
      inventory: nextInventory,
      darazOrders: existingOrders.map((o) => (o.id === orderId ? updated : o)),
    },
  };
}

export function recordDarazOrderPayment(
  db: ABMSDatabase,
  orderId: string,
  paymentReceivedPkr: number,
  paymentReceivedDate: string,
): { ok: boolean; error?: string; db: ABMSDatabase; order?: DarazOrderRecord } {
  const existingOrders = db.darazOrders || [];
  const target = existingOrders.find((o) => o.id === orderId);
  if (!target) return { ok: false, error: 'Order not found.', db };
  const amount = roundPkr(Math.max(0, Number(paymentReceivedPkr) || 0));
  const updated: DarazOrderRecord = {
    ...target,
    paymentReceivedPkr: amount,
    paymentReceivedDate: paymentReceivedDate.trim() || formatDateDDMMYYYY(),
    updatedAt: new Date().toISOString(),
  };
  return {
    ok: true,
    order: updated,
    db: {
      ...db,
      darazOrders: existingOrders.map((o) => (o.id === orderId ? updated : o)),
    },
  };
}

export function deleteDarazOrder(
  db: ABMSDatabase,
  orderId: string,
): { ok: boolean; db: ABMSDatabase; changedInventoryIds: string[] } {
  const existingOrders = db.darazOrders || [];
  const target = existingOrders.find((o) => o.id === orderId);
  if (!target) return { ok: false, db, changedInventoryIds: [] };

  let nextInventory = db.inventory;
  const changedInventoryIds: string[] = [];
  if (target.stockDeducted) {
    const qtyByItem = new Map<string, number>();
    for (const it of target.items) {
      qtyByItem.set(it.itemId, (qtyByItem.get(it.itemId) || 0) + (Number(it.qty) || 0));
    }
    nextInventory = db.inventory.map((inv) => {
      const add = qtyByItem.get(inv.id);
      if (!add) return inv;
      changedInventoryIds.push(inv.id);
      return {
        ...inv,
        inHand: Number((inv.inHand + add).toFixed(4)),
        updatedAt: formatDateDDMMYYYY(),
      };
    });
  }

  return {
    ok: true,
    changedInventoryIds,
    db: {
      ...db,
      inventory: nextInventory,
      darazOrders: existingOrders.filter((o) => o.id !== orderId),
    },
  };
}

export interface DarazKpiSummary {
  totalOrders: number;
  activeOrders: number;
  returnedOrders: number;
  cancelledOrders: number;
  totalSalePkr: number;
  totalCommissionPkr: number;
  totalDeliveryPkr: number;
  totalProfitPkr: number;
  totalNetReceivablePkr: number;
  totalReceivedPkr: number;
  receivableBalancePkr: number;
}

export function computeDarazKpiSummary(orders: readonly DarazOrderRecord[]): DarazKpiSummary {
  let activeOrders = 0;
  let returnedOrders = 0;
  let cancelledOrders = 0;
  let totalSalePkr = 0;
  let totalCommissionPkr = 0;
  let totalDeliveryPkr = 0;
  let totalProfitPkr = 0;
  let totalNetReceivablePkr = 0;
  let totalReceivedPkr = 0;

  for (const o of orders) {
    if (o.status === 'Cancelled') {
      cancelledOrders += 1;
      continue;
    }
    if (o.status === 'Returned') {
      returnedOrders += 1;
      totalReceivedPkr += Math.max(0, Number(o.paymentReceivedPkr) || 0);
      continue;
    }
    activeOrders += 1;
    totalSalePkr += Number(o.grossSalePkr) || 0;
    totalCommissionPkr += Number(o.commissionFeesPkr) || 0;
    totalDeliveryPkr += Number(o.deliveryChargesPkr) || 0;
    totalProfitPkr += Number(o.profitPkr) || 0;
    totalNetReceivablePkr += Number(o.netReceivablePkr) || 0;
    totalReceivedPkr += Math.max(0, Number(o.paymentReceivedPkr) || 0);
  }

  return {
    totalOrders: orders.length,
    activeOrders,
    returnedOrders,
    cancelledOrders,
    totalSalePkr: roundPkr(totalSalePkr),
    totalCommissionPkr: roundPkr(totalCommissionPkr),
    totalDeliveryPkr: roundPkr(totalDeliveryPkr),
    totalProfitPkr: roundPkr(totalProfitPkr),
    totalNetReceivablePkr: roundPkr(totalNetReceivablePkr),
    totalReceivedPkr: roundPkr(totalReceivedPkr),
    receivableBalancePkr: roundPkr(Math.max(0, totalNetReceivablePkr - totalReceivedPkr)),
  };
}
