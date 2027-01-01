import type { ABMSDatabase, InventoryItem, PartyRecord, PurchaseRecord } from '../types/abms';
import { computePartyBalance } from './calculations';
import { NA_GEMS_BATCH_AAM } from './naGemsPurchaseBatchAam';
import { NA_GEMS_BATCH_IM } from './naGemsPurchaseBatchIm';
import { computeVendorPurchaseRmb } from './stockMovements';

export const NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY = 'abms_na_gems_angoothi_to_ring_20270101_v2';
export const NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY = 'abms_na_gems_batch_vendor_link_20270101_v4';
export const NA_GEMS_RMB_RATE_SYNC_KEY = 'abms_na_gems_rmb_rate_45_1_20270101_v1';
export const NA_GEMS_TARGET_RMB_RATE = 45.1;

export const TARGET_BATCH_IM_VENDOR_NAME = 'Imran Bhai S.I Gems';
export const TARGET_BATCH_AAM_VENDOR_NAME = 'Aamir Farooqi Khi';
export const NA_GEMS_BATCH_PB9_AZM = 'PB:9 AZM';
export const TARGET_BATCH_PB9_AZM_VENDOR_NAME = 'Aazam Bhai HDD';
export const BATCH_PB9_AZM_EXPECTED_RMB = 763.6;

export type NaGemsTargetBatchName =
  | typeof NA_GEMS_BATCH_IM
  | typeof NA_GEMS_BATCH_AAM
  | typeof NA_GEMS_BATCH_PB9_AZM;

function normText(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normLoose(value?: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/[.,\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normBatch(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function belongsToBatch(
  record: { id?: string; batch?: string },
  batchName: NaGemsTargetBatchName,
): boolean {
  const b = normBatch(record.batch);
  const target = normBatch(batchName);
  if (b === target) return true;
  if (!b && record.id) {
    if (target === normBatch(NA_GEMS_BATCH_IM)) {
      return record.id.startsWith('inv_na_im_') || record.id.startsWith('pur_na_im_');
    }
    if (target === normBatch(NA_GEMS_BATCH_AAM)) {
      return record.id.startsWith('inv_na_aam_') || record.id.startsWith('pur_na_aam_');
    }
  }
  return false;
}

export interface BatchPb9AzmInspection {
  found: boolean;
  entryCount: number;
  purchaseCount: number;
  totalPieces: number;
  rates: number[];
  totalRmb: number;
  expectedRmb: number;
  diffFromExpectedRmb: number;
  matchesExpectedRmb: boolean;
}

/**
 * Inspects Batch PB:9 AZM entries in inventory & purchases without mutating anything
 * and compares total RMB against the expected 763.60 RMB.
 */
export function inspectBatchPb9Azm(database: ABMSDatabase): BatchPb9AzmInspection {
  const matchingInv = (database.inventory || []).filter((it) =>
    belongsToBatch(it, NA_GEMS_BATCH_PB9_AZM),
  );
  const matchingPur = (database.purchases || []).filter((p) =>
    belongsToBatch(p, NA_GEMS_BATCH_PB9_AZM),
  );
  const sourceRecords = matchingPur.length > 0 ? matchingPur : matchingInv;
  const totalPieces = sourceRecords.reduce((sum, rec) => {
    const qty = 'qty' in rec ? Number(rec.qty) || 0 : Number(rec.inHand) || 0;
    return sum + qty;
  }, 0);
  const rateSet = new Set<number>();
  for (const rec of sourceRecords) {
    const r = Number(rec.centRmb) || 0;
    if (r > 0) rateSet.add(r);
  }
  let totalRmb = 0;
  if (matchingPur.length > 0) {
    totalRmb = matchingPur.reduce((sum, p) => {
      const amt =
        typeof p.amountRmb === 'number' && p.amountRmb > 0
          ? p.amountRmb
          : (Number(p.qty) || 0) * (Number(p.centRmb) || 0);
      return sum + amt;
    }, 0);
  } else {
    totalRmb = matchingInv.reduce(
      (sum, it) => sum + (Number(it.inHand) || 0) * (Number(it.centRmb) || 0),
      0,
    );
  }
  const roundedTotal = Math.round(totalRmb * 100) / 100;
  const diff = Math.round((roundedTotal - BATCH_PB9_AZM_EXPECTED_RMB) * 100) / 100;
  return {
    found: matchingInv.length > 0 || matchingPur.length > 0,
    entryCount: matchingInv.length,
    purchaseCount: matchingPur.length,
    totalPieces,
    rates: Array.from(rateSet).sort((a, b) => a - b),
    totalRmb: roundedTotal,
    expectedRmb: BATCH_PB9_AZM_EXPECTED_RMB,
    diffFromExpectedRmb: diff,
    matchesExpectedRmb: (matchingInv.length > 0 || matchingPur.length > 0) && Math.abs(diff) <= 0.01,
  };
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

/**
 * Replaces `Angoothi` (case-insensitive, whole-word or glued) with `Ring`, preserving everything else.
 */
export function replaceAngoothiWithRingInName(name: string): {
  nextName: string;
  changed: boolean;
} {
  const raw = name || '';
  if (!/angoothi/i.test(raw)) {
    return { nextName: raw, changed: false };
  }
  const replaced = raw.replace(/angoothi/gi, 'Ring').replace(/\s{2,}/g, ' ').trim();
  return {
    nextName: replaced,
    changed: replaced !== raw,
  };
}

export interface AngoothiCountBreakdown {
  total: number;
  inventoryNameCount: number;
  inventoryCategoryCount: number;
  inventoryOtherCount: number;
  purchaseNameCount: number;
  purchaseCategoryCount: number;
  purchaseOtherCount: number;
  productionDesignCount: number;
  masterCategoriesHasAngoothi: boolean;
  byBatch: Record<string, { nameCount: number; categoryCount: number; otherCount: number }>;
}

/**
 * Scans the entire database for any remaining occurrences of `Angoothi` across
 * inventory, purchases, production designs, and masterData categories.
 */
export function countRemainingAngoothiInDb(database: ABMSDatabase): AngoothiCountBreakdown {
  let inventoryNameCount = 0;
  let inventoryCategoryCount = 0;
  let inventoryOtherCount = 0;
  let purchaseNameCount = 0;
  let purchaseCategoryCount = 0;
  let purchaseOtherCount = 0;
  let productionDesignCount = 0;
  const byBatch: Record<string, { nameCount: number; categoryCount: number; otherCount: number }> = {};

  const touchBatch = (batch?: string) => {
    const key = (batch || '').trim() || '(No Batch)';
    if (!byBatch[key]) byBatch[key] = { nameCount: 0, categoryCount: 0, otherCount: 0 };
    return byBatch[key];
  };

  for (const it of database.inventory || []) {
    const hasName = /angoothi/i.test(it.name || '');
    const hasCat = /angoothi/i.test(it.category || '');
    const hasOther = /angoothi/i.test(it.subCategory || '') || /angoothi/i.test(it.remarks || '');
    if (hasName || hasCat || hasOther) {
      const b = touchBatch(it.batch);
      if (hasName) {
        inventoryNameCount += 1;
        b.nameCount += 1;
      }
      if (hasCat) {
        inventoryCategoryCount += 1;
        b.categoryCount += 1;
      }
      if (hasOther) {
        inventoryOtherCount += 1;
        b.otherCount += 1;
      }
    }
  }

  for (const p of database.purchases || []) {
    if (/angoothi/i.test(p.name || '')) purchaseNameCount += 1;
    if (/angoothi/i.test(p.category || '')) purchaseCategoryCount += 1;
    if (/angoothi/i.test(p.subCategory || '') || /angoothi/i.test(p.remarks || '')) {
      purchaseOtherCount += 1;
    }
  }

  for (const o of database.productionOrders || []) {
    if (/angoothi/i.test(o.ringDesignName || '')) productionDesignCount += 1;
  }

  const masterCategoriesHasAngoothi = (database.masterData?.categories || []).some((c) =>
    /angoothi/i.test(c || ''),
  );

  const total =
    inventoryNameCount +
    inventoryCategoryCount +
    inventoryOtherCount +
    purchaseNameCount +
    purchaseCategoryCount +
    purchaseOtherCount +
    productionDesignCount +
    (masterCategoriesHasAngoothi ? 1 : 0);

  return {
    total,
    inventoryNameCount,
    inventoryCategoryCount,
    inventoryOtherCount,
    purchaseNameCount,
    purchaseCategoryCount,
    purchaseOtherCount,
    productionDesignCount,
    masterCategoriesHasAngoothi,
    byBatch,
  };
}

export interface AngoothiToRingResult {
  db: ABMSDatabase;
  changed: boolean;
  masterCategoriesChanged: boolean;
  productionOrdersChanged: boolean;
  updatedInventory: InventoryItem[];
  updatedPurchases: PurchaseRecord[];
  angoothiInventoryCount: number;
  angoothiPurchaseCount: number;
  angoothiCategoryCount: number;
}

/**
 * Strictly scoped to N.A Gems (`na_gems` workspace).
 * Replaces `Angoothi` -> `Ring` in EVERY batch across:
 *   - inventory (name, category, subCategory, remarks)
 *   - purchases (name, category, subCategory, remarks)
 *   - masterData.categories (deduplicated)
 *   - productionOrders.ringDesignName
 * Preserves stock, qty, rate, batch, sales, and SKU without creating duplicates.
 */
export function runNaGemsAngoothiToRing(
  database: ABMSDatabase,
  isOwnerWorkspace: boolean,
): AngoothiToRingResult {
  if (!isOwnerWorkspace) {
    return {
      db: database,
      changed: false,
      masterCategoriesChanged: false,
      productionOrdersChanged: false,
      updatedInventory: [],
      updatedPurchases: [],
      angoothiInventoryCount: 0,
      angoothiPurchaseCount: 0,
      angoothiCategoryCount: 0,
    };
  }

  let angoothiCategoryCount = 0;
  const updatedInventory: InventoryItem[] = [];
  const nextInventory = (database.inventory || []).map((it) => {
    const nameRes = replaceAngoothiWithRingInName(it.name);
    const catRes = replaceAngoothiWithRingInName(it.category || '');
    const subRes = replaceAngoothiWithRingInName(it.subCategory || '');
    const remRes = replaceAngoothiWithRingInName(it.remarks || '');
    if (!nameRes.changed && !catRes.changed && !subRes.changed && !remRes.changed) {
      return it;
    }
    if (catRes.changed) angoothiCategoryCount += 1;
    const updated: InventoryItem = {
      ...it,
      name: nameRes.nextName,
      category: catRes.nextName,
      subCategory: subRes.nextName,
      remarks: remRes.nextName,
    };
    updatedInventory.push(updated);
    return updated;
  });

  const updatedPurchases: PurchaseRecord[] = [];
  const nextPurchases = (database.purchases || []).map((p) => {
    const nameRes = replaceAngoothiWithRingInName(p.name);
    const catRes = replaceAngoothiWithRingInName(p.category || '');
    const subRes = replaceAngoothiWithRingInName(p.subCategory || '');
    const remRes = replaceAngoothiWithRingInName(p.remarks || '');
    if (!nameRes.changed && !catRes.changed && !subRes.changed && !remRes.changed) {
      return p;
    }
    const updated: PurchaseRecord = {
      ...p,
      name: nameRes.nextName,
      category: catRes.nextName,
      subCategory: subRes.nextName,
      remarks: remRes.nextName,
    };
    updatedPurchases.push(updated);
    return updated;
  });

  const prevCats = database.masterData?.categories || [];
  let masterCategoriesChanged = false;
  const seenCats = new Set<string>();
  const nextCats: string[] = [];
  for (const cat of prevCats) {
    const res = replaceAngoothiWithRingInName(cat);
    if (res.changed) masterCategoriesChanged = true;
    const key = res.nextName.trim().toLowerCase();
    if (!key || seenCats.has(key)) {
      if (res.changed) masterCategoriesChanged = true;
      continue;
    }
    seenCats.add(key);
    nextCats.push(res.nextName);
  }

  let productionOrdersChanged = false;
  const nextProductionOrders = (database.productionOrders || []).map((o) => {
    const res = replaceAngoothiWithRingInName(o.ringDesignName || '');
    if (!res.changed) return o;
    productionOrdersChanged = true;
    return { ...o, ringDesignName: res.nextName };
  });

  const changed =
    updatedInventory.length > 0 ||
    updatedPurchases.length > 0 ||
    masterCategoriesChanged ||
    productionOrdersChanged;

  if (!changed) {
    return {
      db: database,
      changed: false,
      masterCategoriesChanged: false,
      productionOrdersChanged: false,
      updatedInventory: [],
      updatedPurchases: [],
      angoothiInventoryCount: 0,
      angoothiPurchaseCount: 0,
      angoothiCategoryCount: 0,
    };
  }

  return {
    db: {
      ...database,
      masterData: masterCategoriesChanged
        ? { ...database.masterData, categories: nextCats }
        : database.masterData,
      inventory: nextInventory,
      purchases: nextPurchases,
      ...(productionOrdersChanged ? { productionOrders: nextProductionOrders } : {}),
    },
    changed: true,
    masterCategoriesChanged,
    productionOrdersChanged,
    updatedInventory,
    updatedPurchases,
    angoothiInventoryCount: updatedInventory.length,
    angoothiPurchaseCount: updatedPurchases.length,
    angoothiCategoryCount,
  };
}

export type BatchVendorMatchStatus = 'exact' | 'ambiguous' | 'similar' | 'missing';

export interface BatchVendorResolution {
  batch: NaGemsTargetBatchName;
  targetName: string;
  status: BatchVendorMatchStatus;
  vendor?: PartyRecord;
  candidates: PartyRecord[];
  totalInventoryCount?: number;
  totalPurchaseCount?: number;
  unlinkedInventoryCount?: number;
  unlinkedPurchaseCount?: number;
  /** Optional discrepancy note (e.g. PB:9 AZM expected vs found RMB total) */
  note?: string;
}

/**
 * Checks existing parties for a batch target vendor — NEVER creates a new vendor.
 * - Auto-links (`status: 'exact'`) ONLY when exactly 1 exact normalized `type === 'vendor'` exists.
 * - If duplicate exact names exist, returns `'ambiguous'`.
 * - If not found as exact vendor, searches ALL parties (including `type === 'customer'` and
 *   punctuation/spelling variants) and returns them as `candidates` for 1-click confirmation.
 */
export function findBatchVendorResolution(
  parties: readonly PartyRecord[],
  batch: NaGemsTargetBatchName,
  targetName: string,
): BatchVendorResolution {
  const byId = new Map<string, PartyRecord>();
  for (const p of parties) {
    if (!p.id || !(p.name || '').trim()) continue;
    if (!byId.has(p.id)) byId.set(p.id, p);
  }
  const allParties = Array.from(byId.values());
  const vendors = allParties.filter((p) => p.type === 'vendor');

  const targetKey = normText(targetName);
  const targetLoose = normLoose(targetName);
  const targetTokens = targetLoose
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const exactVendorMatches = vendors.filter((v) => normText(v.name) === targetKey);
  if (exactVendorMatches.length === 1) {
    return {
      batch,
      targetName,
      status: 'exact',
      vendor: exactVendorMatches[0],
      candidates: exactVendorMatches,
    };
  }
  if (exactVendorMatches.length > 1) {
    return {
      batch,
      targetName,
      status: 'ambiguous',
      candidates: exactVendorMatches,
    };
  }

  // Surface exact matches on other party types (e.g. if saved as customer) + fuzzy/punctuation matches
  const similar = allParties.filter((p) => {
    const pKey = normText(p.name);
    const pLoose = normLoose(p.name);
    if (!pKey) return false;
    if (pKey === targetKey || pLoose === targetLoose) return true;
    if (pLoose.includes(targetLoose) || targetLoose.includes(pLoose)) return true;
    if (levenshtein(pLoose, targetLoose) <= 3) return true;
    const pTokens = pLoose
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    let overlap = 0;
    for (const tok of targetTokens) {
      if (
        pTokens.some(
          (vt) =>
            vt === tok || (tok.length >= 4 && vt.length >= 4 && levenshtein(vt, tok) <= 1),
        )
      ) {
        overlap += 1;
      }
    }
    return (
      overlap >= Math.min(2, targetTokens.length) ||
      (targetTokens.length > 0 && overlap >= 1 && pTokens.includes(targetTokens[0]))
    );
  });

  // Sort vendors first, then exact loose match, then alphabetical
  similar.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'vendor' ? -1 : 1;
    const aExact = normLoose(a.name) === targetLoose ? 0 : 1;
    const bExact = normLoose(b.name) === targetLoose ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    return a.name.localeCompare(b.name);
  });

  return {
    batch,
    targetName,
    status: similar.length > 0 ? 'similar' : 'missing',
    candidates: similar,
  };
}

export interface LinkBatchToVendorResult {
  db: ABMSDatabase;
  changed: boolean;
  updatedInventory: InventoryItem[];
  updatedPurchases: PurchaseRecord[];
  previousSuppliers: string[];
  linkedInventoryCount: number;
  linkedPurchaseCount: number;
  vendorBalancePkr: number;
  vendorPurchaseRmb: number;
}

/**
 * Links all inventory items AND purchases of a specific Batch (`IM` or `Aam`)
 * strictly inside N.A Gems (`na_gems` workspace) to a single EXISTING vendor.
 * - Replaces `vendorId` & `supplier` cleanly so any previous vendor link is removed (never double-counted).
 * - Never modifies batch, stock, qty, rate, amount, or any other batch.
 * - Never creates a new vendor.
 */
export function linkNaGemsBatchToVendor(
  database: ABMSDatabase,
  batchName: NaGemsTargetBatchName,
  vendor: PartyRecord,
  isOwnerWorkspace: boolean,
): LinkBatchToVendorResult {
  if (!isOwnerWorkspace) {
    return {
      db: database,
      changed: false,
      updatedInventory: [],
      updatedPurchases: [],
      previousSuppliers: [],
      linkedInventoryCount: 0,
      linkedPurchaseCount: 0,
      vendorBalancePkr: 0,
      vendorPurchaseRmb: 0,
    };
  }

  const prevSupplierSet = new Set<string>();
  const updatedInventory: InventoryItem[] = [];
  let linkedInventoryCount = 0;

  const nextInventory = (database.inventory || []).map((it) => {
    if (!belongsToBatch(it, batchName)) return it;
    linkedInventoryCount += 1;
    const oldSup = (it.supplier || '').trim();
    if (oldSup && normText(oldSup) !== normText(vendor.name)) {
      prevSupplierSet.add(oldSup);
    }
    if (it.supplier === vendor.name) return it;
    const updated: InventoryItem = {
      ...it,
      supplier: vendor.name,
    };
    updatedInventory.push(updated);
    return updated;
  });

  const updatedPurchases: PurchaseRecord[] = [];
  let linkedPurchaseCount = 0;

  const nextPurchases = (database.purchases || []).map((p) => {
    if (!belongsToBatch(p, batchName)) return p;
    linkedPurchaseCount += 1;
    const oldSup = (p.supplier || '').trim();
    if (oldSup && normText(oldSup) !== normText(vendor.name)) {
      prevSupplierSet.add(oldSup);
    }
    if (p.vendorId === vendor.id && p.supplier === vendor.name) return p;
    const updated: PurchaseRecord = {
      ...p,
      vendorId: vendor.id,
      supplier: vendor.name,
    };
    updatedPurchases.push(updated);
    return updated;
  });

  const nextDb: ABMSDatabase =
    updatedInventory.length > 0 || updatedPurchases.length > 0
      ? {
          ...database,
          inventory: nextInventory,
          purchases: nextPurchases,
        }
      : database;

  const vendorBalancePkr = computePartyBalance(
    vendor,
    nextDb.sales || [],
    nextDb.purchases || [],
    nextDb.saleReturns || [],
    nextDb.vendorPayments || [],
    nextDb.customerReceivings || [],
    nextDb.carryInvoices || [],
  ).balance;
  const vendorPurchaseRmb = computeVendorPurchaseRmb(
    vendor.name,
    nextDb.purchases || [],
    vendor.id,
  );

  return {
    db: nextDb,
    changed: updatedInventory.length > 0 || updatedPurchases.length > 0,
    updatedInventory,
    updatedPurchases,
    previousSuppliers: Array.from(prevSupplierSet),
    linkedInventoryCount,
    linkedPurchaseCount,
    vendorBalancePkr,
    vendorPurchaseRmb,
  };
}

export interface NaGemsBatchVendorSyncReport {
  db: ABMSDatabase;
  changed: boolean;
  updatedInventory: InventoryItem[];
  updatedPurchases: PurchaseRecord[];
  imResolution: BatchVendorResolution;
  aamResolution: BatchVendorResolution;
  pb9AzmResolution: BatchVendorResolution;
  pb9AzmInspection: BatchPb9AzmInspection;
  imLinkResult?: LinkBatchToVendorResult;
  aamLinkResult?: LinkBatchToVendorResult;
  pb9AzmLinkResult?: LinkBatchToVendorResult;
  pendingManualReview: BatchVendorResolution[];
  batchImInventoryCount: number;
  batchImPurchaseCount: number;
  batchAamInventoryCount: number;
  batchAamPurchaseCount: number;
  batchPb9AzmInventoryCount: number;
  batchPb9AzmPurchaseCount: number;
}

/**
 * Checks & auto-links:
 *   - Batch IM -> 'Imran Bhai S.I Gems'
 *   - Batch Aam -> 'Aamir Farooqi Khi'
 *   - Batch PB:9 AZM -> 'Aazam Bhai HDD' (strictly existing entries; never creates new entry/vendor)
 * ONLY when exactly 1 exact normalized existing vendor (`type === 'vendor'`) exists in N.A Gems.
 * If missing, ambiguous, wrong type, or spelled differently, adds to `pendingManualReview` so
 * the owner decides with 1 click without guessing or creating duplicate vendors.
 */
export function runNaGemsBatchVendorAutoLink(
  database: ABMSDatabase,
  isOwnerWorkspace: boolean,
): NaGemsBatchVendorSyncReport {
  const imInv = (database.inventory || []).filter((it) => belongsToBatch(it, NA_GEMS_BATCH_IM));
  const imPur = (database.purchases || []).filter((p) => belongsToBatch(p, NA_GEMS_BATCH_IM));
  const aamInv = (database.inventory || []).filter((it) => belongsToBatch(it, NA_GEMS_BATCH_AAM));
  const aamPur = (database.purchases || []).filter((p) => belongsToBatch(p, NA_GEMS_BATCH_AAM));
  const pb9Inv = (database.inventory || []).filter((it) =>
    belongsToBatch(it, NA_GEMS_BATCH_PB9_AZM),
  );
  const pb9Pur = (database.purchases || []).filter((p) =>
    belongsToBatch(p, NA_GEMS_BATCH_PB9_AZM),
  );

  const batchImInventoryCount = imInv.length;
  const batchImPurchaseCount = imPur.length;
  const batchAamInventoryCount = aamInv.length;
  const batchAamPurchaseCount = aamPur.length;
  const batchPb9AzmInventoryCount = pb9Inv.length;
  const batchPb9AzmPurchaseCount = pb9Pur.length;

  const emptyResIm: BatchVendorResolution = {
    batch: NA_GEMS_BATCH_IM,
    targetName: TARGET_BATCH_IM_VENDOR_NAME,
    status: 'missing',
    candidates: [],
  };
  const emptyResAam: BatchVendorResolution = {
    batch: NA_GEMS_BATCH_AAM,
    targetName: TARGET_BATCH_AAM_VENDOR_NAME,
    status: 'missing',
    candidates: [],
  };
  const emptyResPb9: BatchVendorResolution = {
    batch: NA_GEMS_BATCH_PB9_AZM,
    targetName: TARGET_BATCH_PB9_AZM_VENDOR_NAME,
    status: 'missing',
    candidates: [],
  };
  const emptyInspection: BatchPb9AzmInspection = {
    found: false,
    entryCount: 0,
    purchaseCount: 0,
    totalPieces: 0,
    rates: [],
    totalRmb: 0,
    expectedRmb: BATCH_PB9_AZM_EXPECTED_RMB,
    diffFromExpectedRmb: -BATCH_PB9_AZM_EXPECTED_RMB,
    matchesExpectedRmb: false,
  };

  if (!isOwnerWorkspace) {
    return {
      db: database,
      changed: false,
      updatedInventory: [],
      updatedPurchases: [],
      imResolution: emptyResIm,
      aamResolution: emptyResAam,
      pb9AzmResolution: emptyResPb9,
      pb9AzmInspection: emptyInspection,
      pendingManualReview: [],
      batchImInventoryCount: 0,
      batchImPurchaseCount: 0,
      batchAamInventoryCount: 0,
      batchAamPurchaseCount: 0,
      batchPb9AzmInventoryCount: 0,
      batchPb9AzmPurchaseCount: 0,
    };
  }

  const pb9AzmInspection = inspectBatchPb9Azm(database);

  const imUnlinkedInv = imInv.filter(
    (it) => normText(it.supplier) !== normText(TARGET_BATCH_IM_VENDOR_NAME),
  ).length;
  const imUnlinkedPur = imPur.filter(
    (p) => normText(p.supplier) !== normText(TARGET_BATCH_IM_VENDOR_NAME) || !p.vendorId,
  ).length;
  const aamUnlinkedInv = aamInv.filter(
    (it) => normText(it.supplier) !== normText(TARGET_BATCH_AAM_VENDOR_NAME),
  ).length;
  const aamUnlinkedPur = aamPur.filter(
    (p) => normText(p.supplier) !== normText(TARGET_BATCH_AAM_VENDOR_NAME) || !p.vendorId,
  ).length;
  const pb9UnlinkedInv = pb9Inv.filter(
    (it) => normText(it.supplier) !== normText(TARGET_BATCH_PB9_AZM_VENDOR_NAME),
  ).length;
  const pb9UnlinkedPur = pb9Pur.filter(
    (p) => normText(p.supplier) !== normText(TARGET_BATCH_PB9_AZM_VENDOR_NAME) || !p.vendorId,
  ).length;

  const imResolution: BatchVendorResolution = {
    ...findBatchVendorResolution(
      database.parties || [],
      NA_GEMS_BATCH_IM,
      TARGET_BATCH_IM_VENDOR_NAME,
    ),
    totalInventoryCount: batchImInventoryCount,
    totalPurchaseCount: batchImPurchaseCount,
    unlinkedInventoryCount: imUnlinkedInv,
    unlinkedPurchaseCount: imUnlinkedPur,
  };
  const aamResolution: BatchVendorResolution = {
    ...findBatchVendorResolution(
      database.parties || [],
      NA_GEMS_BATCH_AAM,
      TARGET_BATCH_AAM_VENDOR_NAME,
    ),
    totalInventoryCount: batchAamInventoryCount,
    totalPurchaseCount: batchAamPurchaseCount,
    unlinkedInventoryCount: aamUnlinkedInv,
    unlinkedPurchaseCount: aamUnlinkedPur,
  };
  const pb9Note = pb9AzmInspection.found
    ? pb9AzmInspection.matchesExpectedRmb
      ? `Tasdeeq: ${pb9AzmInspection.totalPieces.toLocaleString('en-US')} pcs = ${pb9AzmInspection.totalRmb.toFixed(2)} RMB (763.60 RMB se bilkul barabar)`
      : `Farq: Mila ${pb9AzmInspection.totalRmb.toFixed(2)} RMB vs Expected ${BATCH_PB9_AZM_EXPECTED_RMB.toFixed(2)} RMB (${pb9AzmInspection.diffFromExpectedRmb >= 0 ? '+' : ''}${pb9AzmInspection.diffFromExpectedRmb.toFixed(2)} RMB)`
    : undefined;
  const pb9AzmResolution: BatchVendorResolution = {
    ...findBatchVendorResolution(
      database.parties || [],
      NA_GEMS_BATCH_PB9_AZM,
      TARGET_BATCH_PB9_AZM_VENDOR_NAME,
    ),
    totalInventoryCount: batchPb9AzmInventoryCount,
    totalPurchaseCount: batchPb9AzmPurchaseCount,
    unlinkedInventoryCount: pb9UnlinkedInv,
    unlinkedPurchaseCount: pb9UnlinkedPur,
    note: pb9Note,
  };

  let workingDb = database;
  const invMap = new Map<string, InventoryItem>();
  const purMap = new Map<string, PurchaseRecord>();
  const pendingManualReview: BatchVendorResolution[] = [];
  let imLinkResult: LinkBatchToVendorResult | undefined;
  let aamLinkResult: LinkBatchToVendorResult | undefined;
  let pb9AzmLinkResult: LinkBatchToVendorResult | undefined;

  if (imResolution.status === 'exact' && imResolution.vendor) {
    imLinkResult = linkNaGemsBatchToVendor(
      workingDb,
      NA_GEMS_BATCH_IM,
      imResolution.vendor,
      true,
    );
    workingDb = imLinkResult.db;
    imLinkResult.updatedInventory.forEach((it) => invMap.set(it.id, it));
    imLinkResult.updatedPurchases.forEach((p) => purMap.set(p.id, p));
  } else if (batchImInventoryCount > 0 || batchImPurchaseCount > 0) {
    pendingManualReview.push(imResolution);
  }

  if (aamResolution.status === 'exact' && aamResolution.vendor) {
    aamLinkResult = linkNaGemsBatchToVendor(
      workingDb,
      NA_GEMS_BATCH_AAM,
      aamResolution.vendor,
      true,
    );
    workingDb = aamLinkResult.db;
    aamLinkResult.updatedInventory.forEach((it) => invMap.set(it.id, it));
    aamLinkResult.updatedPurchases.forEach((p) => purMap.set(p.id, p));
  } else if (batchAamInventoryCount > 0 || batchAamPurchaseCount > 0) {
    pendingManualReview.push(aamResolution);
  }

  if (pb9AzmInspection.found) {
    if (pb9AzmResolution.status === 'exact' && pb9AzmResolution.vendor) {
      pb9AzmLinkResult = linkNaGemsBatchToVendor(
        workingDb,
        NA_GEMS_BATCH_PB9_AZM,
        pb9AzmResolution.vendor,
        true,
      );
      workingDb = pb9AzmLinkResult.db;
      pb9AzmLinkResult.updatedInventory.forEach((it) => invMap.set(it.id, it));
      pb9AzmLinkResult.updatedPurchases.forEach((p) => purMap.set(p.id, p));
    } else {
      pendingManualReview.push(pb9AzmResolution);
    }
  }

  const updatedInventory = Array.from(invMap.values());
  const updatedPurchases = Array.from(purMap.values());

  return {
    db: workingDb,
    changed: updatedInventory.length > 0 || updatedPurchases.length > 0,
    updatedInventory,
    updatedPurchases,
    imResolution,
    aamResolution,
    pb9AzmResolution,
    pb9AzmInspection,
    imLinkResult,
    aamLinkResult,
    pb9AzmLinkResult,
    pendingManualReview,
    batchImInventoryCount,
    batchImPurchaseCount,
    batchAamInventoryCount,
    batchAamPurchaseCount,
    batchPb9AzmInventoryCount,
    batchPb9AzmPurchaseCount,
  };
}

export interface NaGemsRmbRateApplyResult {
  db: ABMSDatabase;
  changed: boolean;
  updatedPurchases: PurchaseRecord[];
  updatedCount: number;
  batchImUpdatedCount: number;
  batchAamUpdatedCount: number;
  batchPb9UpdatedCount: number;
  otherTargetUpdatedCount: number;
}

/**
 * Strictly scoped to N.A Gems (`na_gems` workspace).
 * Sets `rmbRate = 45.1` (default `NA_GEMS_TARGET_RMB_RATE`) on RMB purchases belonging to:
 *   - Imran Bhai S.I Gems (Batch IM)
 *   - Aamir Farooqi Khi (Batch Aam)
 *   - Aazam Bhai HDD (Batch PB:9 AZM)
 * ONLY when `p.rmbRate` is missing or `<= 0`.
 *
 * CRITICAL:
 * - NEVER modifies `centRmb` (e.g. `0.0332` per-piece price on Black Glass OS stays untouched!).
 * - NEVER modifies `qty`, `amountRmb`, `batch`, `supplier`, `vendorId`, `totalCostPkr`, or inventory stock.
 * - NEVER overwrites a non-zero `rmbRate` already set on a purchase.
 * - Non-owner workspaces are returned completely untouched.
 */
export function applyNaGemsTargetVendorRmbRate(
  database: ABMSDatabase,
  isOwnerWorkspace: boolean,
  rate = NA_GEMS_TARGET_RMB_RATE,
): NaGemsRmbRateApplyResult {
  if (!isOwnerWorkspace || !Number.isFinite(rate) || rate <= 0) {
    return {
      db: database,
      changed: false,
      updatedPurchases: [],
      updatedCount: 0,
      batchImUpdatedCount: 0,
      batchAamUpdatedCount: 0,
      batchPb9UpdatedCount: 0,
      otherTargetUpdatedCount: 0,
    };
  }

  const targetVendorNames = new Set([
    normText(TARGET_BATCH_IM_VENDOR_NAME),
    normText(TARGET_BATCH_AAM_VENDOR_NAME),
    normText(TARGET_BATCH_PB9_AZM_VENDOR_NAME),
  ]);
  const targetVendorIds = new Set<string>();
  for (const pt of database.parties || []) {
    if (pt.type === 'vendor' && pt.id && targetVendorNames.has(normText(pt.name))) {
      targetVendorIds.add(pt.id);
    }
  }

  const updatedPurchases: PurchaseRecord[] = [];
  let batchImUpdatedCount = 0;
  let batchAamUpdatedCount = 0;
  let batchPb9UpdatedCount = 0;
  let otherTargetUpdatedCount = 0;

  const nextPurchases = (database.purchases || []).map((p) => {
    const existingRate = Number(p.rmbRate) || 0;
    if (existingRate > 0) return p;

    const isIm = belongsToBatch(p, NA_GEMS_BATCH_IM);
    const isAam = belongsToBatch(p, NA_GEMS_BATCH_AAM);
    const isPb9 = belongsToBatch(p, NA_GEMS_BATCH_PB9_AZM);
    const matchesTargetVendor =
      (p.vendorId && targetVendorIds.has(p.vendorId)) ||
      targetVendorNames.has(normText(p.supplier));

    if (!isIm && !isAam && !isPb9 && !matchesTargetVendor) return p;

    const rawRmb =
      typeof p.amountRmb === 'number' && p.amountRmb > 0
        ? p.amountRmb
        : (Number(p.qty) || 0) * (Number(p.centRmb) || 0);
    const isRmbPurchase =
      p.currency === 'RMB' ||
      ((Number(p.totalCostPkr) || 0) <= 0 && rawRmb > 0 && Number(p.centRmb) > 0);
    if (!isRmbPurchase) return p;

    if (isIm) batchImUpdatedCount += 1;
    else if (isAam) batchAamUpdatedCount += 1;
    else if (isPb9) batchPb9UpdatedCount += 1;
    else otherTargetUpdatedCount += 1;

    const updated: PurchaseRecord = {
      ...p,
      rmbRate: rate,
    };
    updatedPurchases.push(updated);
    return updated;
  });

  if (updatedPurchases.length === 0) {
    return {
      db: database,
      changed: false,
      updatedPurchases: [],
      updatedCount: 0,
      batchImUpdatedCount: 0,
      batchAamUpdatedCount: 0,
      batchPb9UpdatedCount: 0,
      otherTargetUpdatedCount: 0,
    };
  }

  return {
    db: {
      ...database,
      purchases: nextPurchases,
    },
    changed: true,
    updatedPurchases,
    updatedCount: updatedPurchases.length,
    batchImUpdatedCount,
    batchAamUpdatedCount,
    batchPb9UpdatedCount,
    otherTargetUpdatedCount,
  };
}
