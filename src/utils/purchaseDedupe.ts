import type { ABMSDatabase, InventoryItem, PurchaseRecord } from '../types/abms';
import { extractSkuNumber, NA_GEMS_SKU_PREFIX } from './naGemsInventoryCleanup';

export const NA_GEMS_DELETE_NA221_SYNC_KEY = 'abms_na_gems_delete_na221_v1_20261230';

export function normalizeKeyPart(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function ratesMatch(a: number | undefined, b: number | undefined, epsilon = 0.000001): boolean {
  return Math.abs((Number(a) || 0) - (Number(b) || 0)) < epsilon;
}

export interface PurchaseItemMatchResult {
  /** Existing inventory item with exact same Item Name + Batch # + Vendor + Rate */
  exactMatch?: InventoryItem;
  /** Existing inventory item with same Item Name + Batch # + Vendor, but DIFFERENT Rate */
  diffRateMatch?: InventoryItem;
}

/**
 * Checks inventory before saving a new purchase entry:
 * - Same Item Name + Batch # + Vendor + Rate => merge qty into existing SKU (no new code!)
 * - Same Item Name + Batch # + Vendor + DIFFERENT Rate => ask user confirmation first
 */
export function findPurchaseMatchForItem(
  inventory: readonly InventoryItem[],
  criteria: {
    name: string;
    batch: string;
    supplier: string;
    rateRmb: number;
  },
): PurchaseItemMatchResult {
  const targetName = normalizeKeyPart(criteria.name);
  const targetBatch = normalizeKeyPart(criteria.batch);
  const targetVendor = normalizeKeyPart(criteria.supplier);
  const targetRate = Number(criteria.rateRmb) || 0;

  if (!targetName) return {};

  const sameIdentity = inventory.filter(
    (it) =>
      normalizeKeyPart(it.name) === targetName &&
      normalizeKeyPart(it.batch) === targetBatch &&
      normalizeKeyPart(it.supplier) === targetVendor,
  );

  if (sameIdentity.length === 0) return {};

  const exactMatch = sameIdentity.find((it) => ratesMatch(it.centRmb, targetRate));
  if (exactMatch) {
    return { exactMatch };
  }

  return { diffRateMatch: sameIdentity[0] };
}

export interface Na221RemovalResult {
  db: ABMSDatabase;
  deleted: boolean;
  keptSku: string;
  deletedSku: string;
  deletedInventoryIds: string[];
  deletedPurchaseIds: string[];
  deletedAuditIds: string[];
  remainingStockQty: number;
  remainingUnit: string;
  vendorName: string;
  vendorAmountReducedPkr: number;
  vendorAmountReducedRmb: number;
  removedPaidAmountPkr: number;
  reason?: string;
}

function isMixGlassBlackOval(name?: string): boolean {
  const norm = normalizeKeyPart(name);
  return norm.includes('mix glass black oval');
}

/**
 * Targeted, idempotent one-time removal of duplicate entry NA-221 ("Mix Glass Black Oval"),
 * strictly preserving NA-220, keeping lastSkuNumber >= 221 so NA-221 is never reused,
 * and reporting exact stock + vendor ledger reduction figures.
 *
 * Non-owner workspaces are never touched.
 */
export function removeDuplicateNa221(
  database: ABMSDatabase,
  isOwnerWorkspace: boolean,
): Na221RemovalResult {
  const empty: Na221RemovalResult = {
    db: database,
    deleted: false,
    keptSku: 'NA-220',
    deletedSku: 'NA-221',
    deletedInventoryIds: [],
    deletedPurchaseIds: [],
    deletedAuditIds: [],
    remainingStockQty: 0,
    remainingUnit: '',
    vendorName: '',
    vendorAmountReducedPkr: 0,
    vendorAmountReducedRmb: 0,
    removedPaidAmountPkr: 0,
  };

  if (!isOwnerWorkspace) {
    return empty;
  }

  const inv220 = database.inventory.find(
    (it) => it.sku.trim().toUpperCase() === 'NA-220' && isMixGlassBlackOval(it.name),
  );
  const inv221Matches = database.inventory.filter(
    (it) => it.sku.trim().toUpperCase() === 'NA-221' && isMixGlassBlackOval(it.name),
  );

  const pur220 = database.purchases.find(
    (p) => p.sku.trim().toUpperCase() === 'NA-220' && isMixGlassBlackOval(p.name),
  );
  const pur221Matches = database.purchases.filter(
    (p) => p.sku.trim().toUpperCase() === 'NA-221' && isMixGlassBlackOval(p.name),
  );

  // Safety gate: only remove NA-221 when NA-220 actually exists as Mix Glass Black Oval
  const hasKept220 = Boolean(inv220 || pur220);
  if (!hasKept220 || (inv221Matches.length === 0 && pur221Matches.length === 0)) {
    return {
      ...empty,
      remainingStockQty: inv220 ? inv220.inHand : pur220 ? pur220.qty : 0,
      remainingUnit: inv220?.unit || pur220?.unit || '',
      vendorName: pur220?.supplier || inv220?.supplier || '',
    };
  }

  const deletedInventoryIds = inv221Matches.map((it) => it.id);
  const deletedPurchaseIds = pur221Matches.map((p) => p.id);
  const deletedInvIdSet = new Set(deletedInventoryIds);
  const deletedPurIdSet = new Set(deletedPurchaseIds);

  const removedAudits = (database.costAuditHistory || []).filter(
    (c) =>
      (c.sku && c.sku.trim().toUpperCase() === 'NA-221' && isMixGlassBlackOval(c.itemName)) ||
      (c.itemId && deletedInvIdSet.has(c.itemId)),
  );
  const deletedAuditIds = removedAudits.map((c) => c.id);
  const deletedAuditIdSet = new Set(deletedAuditIds);

  const vendorAmountReducedPkr = Number(
    pur221Matches.reduce((sum, p) => sum + (Number(p.totalCostPkr) || 0), 0).toFixed(2),
  );
  const vendorAmountReducedRmb = Number(
    pur221Matches
      .reduce((sum, p) => sum + (p.amountRmb ?? (Number(p.qty) || 0) * (Number(p.centRmb) || 0)), 0)
      .toFixed(6),
  );
  const removedPaidAmountPkr = Number(
    pur221Matches.reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0).toFixed(2),
  );

  // Ensure monotonic lastSkuNumber never reuses 221
  let maxSku = Math.max(Number(database.masterData?.lastSkuNumber) || 0, 221);
  for (const it of database.inventory) {
    const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
    if (n > maxSku) maxSku = n;
  }

  const nextInventory = database.inventory.filter((it) => !deletedInvIdSet.has(it.id));
  const nextPurchases = database.purchases.filter((p) => !deletedPurIdSet.has(p.id));
  const nextAudits = (database.costAuditHistory || []).filter((c) => !deletedAuditIdSet.has(c.id));

  const remainingInv220 = nextInventory.find((it) => it.sku.trim().toUpperCase() === 'NA-220');
  const vendorName =
    pur221Matches[0]?.supplier || pur220?.supplier || inv221Matches[0]?.supplier || inv220?.supplier || '';

  return {
    db: {
      ...database,
      masterData: {
        ...database.masterData,
        lastSkuNumber: maxSku,
      },
      inventory: nextInventory,
      purchases: nextPurchases,
      costAuditHistory: nextAudits,
    },
    deleted: true,
    keptSku: 'NA-220',
    deletedSku: 'NA-221',
    deletedInventoryIds,
    deletedPurchaseIds,
    deletedAuditIds,
    remainingStockQty: remainingInv220 ? remainingInv220.inHand : pur220 ? pur220.qty : 0,
    remainingUnit: remainingInv220?.unit || pur220?.unit || '',
    vendorName,
    vendorAmountReducedPkr,
    vendorAmountReducedRmb,
    removedPaidAmountPkr,
  };
}

export interface DuplicateEntryDetail {
  id: string;
  sku: string;
  batch: string;
  date: string;
  qty: number;
  unit: string;
  rateRmb: number;
  amountRmb: number;
  amountPkr: number;
  paidAmount: number;
  vendor: string;
}

export interface DuplicateGroup {
  key: string;
  source: 'purchase' | 'inventory';
  itemName: string;
  date: string;
  qty: number;
  unit: string;
  rateRmb: number;
  vendor: string;
  entries: DuplicateEntryDetail[];
}

/**
 * Pure read-only scanner that detects duplicate entries across purchases & inventory:
 * same Item Name + same Date + same Quantity + same Rate.
 *
 * NEVER deletes or mutates anything — returns groups for explicit Owner review.
 */
export function findDuplicateEntries(
  inventory: readonly InventoryItem[],
  purchases: readonly PurchaseRecord[],
): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const purchaseKeyCovered = new Set<string>();

  // 1. Scan Purchase History (Name + Date + Qty + Rate)
  const purBuckets = new Map<string, PurchaseRecord[]>();
  for (const p of purchases) {
    const normName = normalizeKeyPart(p.name);
    const normDate = normalizeKeyPart(p.date);
    const qtyKey = (Number(p.qty) || 0).toFixed(4);
    const rateKey = (Number(p.centRmb) || 0).toFixed(6);
    const key = `${normName}||${normDate}||${qtyKey}||${rateKey}`;
    const list = purBuckets.get(key) || [];
    list.push(p);
    purBuckets.set(key, list);
  }

  for (const [key, list] of purBuckets.entries()) {
    if (list.length < 2) continue;
    purchaseKeyCovered.add(key);
    const first = list[0];
    groups.push({
      key: `pur_${key}`,
      source: 'purchase',
      itemName: first.name,
      date: first.date || '—',
      qty: Number(first.qty) || 0,
      unit: first.unit || 'Pcs',
      rateRmb: Number(first.centRmb) || 0,
      vendor: first.supplier || '—',
      entries: list
        .slice()
        .sort((a, b) => a.sku.localeCompare(b.sku, undefined, { numeric: true }))
        .map((p) => ({
          id: p.id,
          sku: p.sku,
          batch: p.batch || '',
          date: p.date || '',
          qty: Number(p.qty) || 0,
          unit: p.unit || 'Pcs',
          rateRmb: Number(p.centRmb) || 0,
          amountRmb: Number((p.amountRmb ?? (Number(p.qty) || 0) * (Number(p.centRmb) || 0)).toFixed(4)),
          amountPkr: Number(p.totalCostPkr) || 0,
          paidAmount: Number(p.paidAmount) || 0,
          vendor: p.supplier || '',
        })),
    });
  }

  // 2. Scan Inventory for any duplicates not already captured in Purchase History
  const invBuckets = new Map<string, InventoryItem[]>();
  for (const it of inventory) {
    const normName = normalizeKeyPart(it.name);
    const normDate = normalizeKeyPart(it.updatedAt);
    const qtyKey = (Number(it.inHand) || 0).toFixed(4);
    const rateKey = (Number(it.centRmb) || 0).toFixed(6);
    const key = `${normName}||${normDate}||${qtyKey}||${rateKey}`;
    const list = invBuckets.get(key) || [];
    list.push(it);
    invBuckets.set(key, list);
  }

  for (const [key, list] of invBuckets.entries()) {
    if (list.length < 2) continue;
    if (purchaseKeyCovered.has(key)) continue;
    const first = list[0];
    groups.push({
      key: `inv_${key}`,
      source: 'inventory',
      itemName: first.name,
      date: first.updatedAt || '—',
      qty: Number(first.inHand) || 0,
      unit: first.unit || 'Pcs',
      rateRmb: Number(first.centRmb) || 0,
      vendor: first.supplier || '—',
      entries: list
        .slice()
        .sort((a, b) => a.sku.localeCompare(b.sku, undefined, { numeric: true }))
        .map((it) => ({
          id: it.id,
          sku: it.sku,
          batch: it.batch || '',
          date: it.updatedAt || '',
          qty: Number(it.inHand) || 0,
          unit: it.unit || 'Pcs',
          rateRmb: Number(it.centRmb) || 0,
          amountRmb: Number(((Number(it.inHand) || 0) * (Number(it.centRmb) || 0)).toFixed(4)),
          amountPkr: 0,
          paidAmount: 0,
          vendor: it.supplier || '',
        })),
    });
  }

  return groups;
}
