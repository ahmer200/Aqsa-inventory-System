import type { ABMSDatabase, InventoryItem, PartyRecord, PurchaseRecord } from '../types/abms';
import { computePartyBalance } from './calculations';
import { NA_GEMS_BATCH_AAM } from './naGemsPurchaseBatchAam';
import { NA_GEMS_BATCH_IM } from './naGemsPurchaseBatchIm';
import { computeVendorPurchaseRmb } from './stockMovements';

export const NA_GEMS_ANGOOTHI_TO_RING_SYNC_KEY = 'abms_na_gems_angoothi_to_ring_20270101_v2';
export const NA_GEMS_BATCH_VENDOR_LINK_SYNC_KEY = 'abms_na_gems_batch_vendor_link_20270101_v3';

export const TARGET_BATCH_IM_VENDOR_NAME = 'Imran Bhai S.I Gems';
export const TARGET_BATCH_AAM_VENDOR_NAME = 'Aamir Farooqi Khi';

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
  return (value || '').trim().toLowerCase();
}

function belongsToBatch(
  record: { id?: string; batch?: string },
  batchName: typeof NA_GEMS_BATCH_IM | typeof NA_GEMS_BATCH_AAM,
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
  batch: typeof NA_GEMS_BATCH_IM | typeof NA_GEMS_BATCH_AAM;
  targetName: string;
  status: BatchVendorMatchStatus;
  vendor?: PartyRecord;
  candidates: PartyRecord[];
  totalInventoryCount?: number;
  totalPurchaseCount?: number;
  unlinkedInventoryCount?: number;
  unlinkedPurchaseCount?: number;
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
  batch: typeof NA_GEMS_BATCH_IM | typeof NA_GEMS_BATCH_AAM,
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
  batchName: typeof NA_GEMS_BATCH_IM | typeof NA_GEMS_BATCH_AAM,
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
  imLinkResult?: LinkBatchToVendorResult;
  aamLinkResult?: LinkBatchToVendorResult;
  pendingManualReview: BatchVendorResolution[];
  batchImInventoryCount: number;
  batchImPurchaseCount: number;
  batchAamInventoryCount: number;
  batchAamPurchaseCount: number;
}

/**
 * Checks & auto-links Batch IM -> 'Imran Bhai S.I Gems' and Batch Aam -> 'Aamir Farooqi Khi'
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

  const batchImInventoryCount = imInv.length;
  const batchImPurchaseCount = imPur.length;
  const batchAamInventoryCount = aamInv.length;
  const batchAamPurchaseCount = aamPur.length;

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

  if (!isOwnerWorkspace) {
    return {
      db: database,
      changed: false,
      updatedInventory: [],
      updatedPurchases: [],
      imResolution: emptyResIm,
      aamResolution: emptyResAam,
      pendingManualReview: [],
      batchImInventoryCount: 0,
      batchImPurchaseCount: 0,
      batchAamInventoryCount: 0,
      batchAamPurchaseCount: 0,
    };
  }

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

  let workingDb = database;
  const invMap = new Map<string, InventoryItem>();
  const purMap = new Map<string, PurchaseRecord>();
  const pendingManualReview: BatchVendorResolution[] = [];
  let imLinkResult: LinkBatchToVendorResult | undefined;
  let aamLinkResult: LinkBatchToVendorResult | undefined;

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

  const updatedInventory = Array.from(invMap.values());
  const updatedPurchases = Array.from(purMap.values());

  return {
    db: workingDb,
    changed: updatedInventory.length > 0 || updatedPurchases.length > 0,
    updatedInventory,
    updatedPurchases,
    imResolution,
    aamResolution,
    imLinkResult,
    aamLinkResult,
    pendingManualReview,
    batchImInventoryCount,
    batchImPurchaseCount,
    batchAamInventoryCount,
    batchAamPurchaseCount,
  };
}
