import type { InventoryItem, PurchaseRecord } from '../types/abms';
import { formatRmbAmount } from './naGemsPurchaseBatchAam';

export const NA_GEMS_BATCH_IM = 'IM';
export const NA_GEMS_BATCH_IM_DATE = '29.12.2026';
export const NA_GEMS_BATCH_IM_SYNC_KEY = 'abms_na_gems_batch_im_59_20261229_v2';

export interface NaGemsBatchImRawEntry {
  no: number;
  serialNo: number;
  name: string;
  qty: number;
  unit: 'Piece' | 'Gram';
  rateRmb: number;
}

/**
 * Formats an RMB rate to exact 6 decimals without rounding off digits.
 */
export function formatRmbRate6(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return safe.toFixed(6);
}

/**
 * Official 59 Purchase entries strictly for N.A Gems (`na_gems` Owner workspace).
 * - Batch # = 'IM' (strictly separate from Batch 'Aam' — NEVER merged with 'Aam').
 * - Same-name items at different rates are kept as strictly separate line entries (never merged).
 * - Rates are EXACT 6-decimal RMB values (NOT rounded to 2 or 4 decimals, NOT reconverted).
 * - Quantity is pieces ('Piece'), except #43 Faisalabadi Casting Italian = 300 'Gram'.
 * - NEVER added to any other company/workspace.
 */
export const NA_GEMS_BATCH_IM_ITEMS: readonly NaGemsBatchImRawEntry[] = [
  // SERIAL NO 129 - LAHORI ANGOOTHI
  { no: 1, serialNo: 129, name: 'Lahori Angoothi', qty: 1251, unit: 'Piece', rateRmb: 0.371230 },
  { no: 2, serialNo: 129, name: 'Lahori Angoothi', qty: 785, unit: 'Piece', rateRmb: 0.348028 },
  { no: 3, serialNo: 129, name: 'Lahori Angoothi', qty: 879, unit: 'Piece', rateRmb: 0.324826 },
  { no: 4, serialNo: 129, name: 'Lahori Angoothi', qty: 709, unit: 'Piece', rateRmb: 0.301624 },
  { no: 5, serialNo: 129, name: 'Lahori Angoothi', qty: 254, unit: 'Piece', rateRmb: 0.255220 },
  { no: 6, serialNo: 129, name: 'Lahori Angoothi', qty: 294, unit: 'Piece', rateRmb: 0.232019 },
  { no: 7, serialNo: 129, name: 'Lahori Angoothi', qty: 181, unit: 'Piece', rateRmb: 0.185615 },
  { no: 8, serialNo: 129, name: 'Lahori Angoothi', qty: 309, unit: 'Piece', rateRmb: 0.162413 },
  { no: 9, serialNo: 129, name: 'Lahori Angoothi', qty: 201, unit: 'Piece', rateRmb: 0.139211 },
  { no: 10, serialNo: 129, name: 'Lahori Angoothi', qty: 574, unit: 'Piece', rateRmb: 0.116009 },
  { no: 11, serialNo: 129, name: 'Lahori Angoothi', qty: 45, unit: 'Piece', rateRmb: 1.322506 },

  // SERIAL NO 128 - LAHORI ANGOOTHI
  { no: 12, serialNo: 128, name: 'Lahori Angoothi', qty: 61, unit: 'Piece', rateRmb: 0.765661 },
  { no: 13, serialNo: 128, name: 'Lahori Angoothi', qty: 69, unit: 'Piece', rateRmb: 0.719258 },
  { no: 14, serialNo: 128, name: 'Lahori Angoothi', qty: 148, unit: 'Piece', rateRmb: 0.696056 },
  { no: 15, serialNo: 128, name: 'Lahori Angoothi', qty: 52, unit: 'Piece', rateRmb: 0.672854 },
  { no: 16, serialNo: 128, name: 'Lahori Angoothi', qty: 55, unit: 'Piece', rateRmb: 0.626450 },
  { no: 17, serialNo: 128, name: 'Lahori Angoothi', qty: 42, unit: 'Piece', rateRmb: 0.603248 },
  { no: 18, serialNo: 128, name: 'Lahori Angoothi', qty: 335, unit: 'Piece', rateRmb: 0.580046 },
  { no: 19, serialNo: 128, name: 'Lahori Angoothi', qty: 45, unit: 'Piece', rateRmb: 0.533643 },
  { no: 20, serialNo: 128, name: 'Lahori Angoothi', qty: 274, unit: 'Piece', rateRmb: 0.510441 },
  { no: 21, serialNo: 128, name: 'Lahori Angoothi', qty: 304, unit: 'Piece', rateRmb: 0.464037 },
  { no: 22, serialNo: 128, name: 'Lahori Angoothi', qty: 823, unit: 'Piece', rateRmb: 0.440835 },
  { no: 23, serialNo: 128, name: 'Lahori Angoothi', qty: 1014, unit: 'Piece', rateRmb: 0.394432 },

  // SERIAL NO 127 - LAHORI ANGOOTHI AQEEQ
  { no: 24, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 35, unit: 'Piece', rateRmb: 2.204176 },
  { no: 25, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 42, unit: 'Piece', rateRmb: 1.856148 },
  { no: 26, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 10, unit: 'Piece', rateRmb: 1.740139 },
  { no: 27, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 80, unit: 'Piece', rateRmb: 1.508121 },
  { no: 28, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 14, unit: 'Piece', rateRmb: 1.229698 },
  { no: 29, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 39, unit: 'Piece', rateRmb: 1.113689 },
  { no: 30, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 53, unit: 'Piece', rateRmb: 1.067285 },
  { no: 31, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 22, unit: 'Piece', rateRmb: 1.044084 },
  { no: 32, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 103, unit: 'Piece', rateRmb: 1.020882 },
  { no: 33, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 79, unit: 'Piece', rateRmb: 0.835267 },
  { no: 34, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 8, unit: 'Piece', rateRmb: 0.928074 },
  { no: 35, serialNo: 127, name: 'Lahori Angoothi Aqeeq', qty: 178, unit: 'Piece', rateRmb: 0.812065 },

  // SERIAL NO 126
  { no: 36, serialNo: 126, name: 'Belgium Cut Black Angoothi', qty: 304, unit: 'Piece', rateRmb: 2.593968 },
  { no: 37, serialNo: 126, name: 'Plastic Dana 8x10', qty: 44, unit: 'Piece', rateRmb: 0.443852 },
  { no: 38, serialNo: 126, name: 'Yakki Wazan 10x14', qty: 242, unit: 'Piece', rateRmb: 0.629698 },
  { no: 39, serialNo: 126, name: 'Aqeeq Tasbeeh', qty: 69, unit: 'Piece', rateRmb: 5.336427 },
  { no: 40, serialNo: 126, name: 'Plastic', qty: 57, unit: 'Piece', rateRmb: 0.135499 },
  { no: 41, serialNo: 126, name: 'Sheesha Bracelet', qty: 53, unit: 'Piece', rateRmb: 0.719258 },
  { no: 42, serialNo: 126, name: 'Aqeeq Bracelet', qty: 46, unit: 'Piece', rateRmb: 1.972158 },
  { no: 43, serialNo: 126, name: 'Faisalabadi Casting Italian', qty: 300, unit: 'Gram', rateRmb: 0.324826 },
  { no: 44, serialNo: 126, name: 'Feroza Angoothi Irani Dana', qty: 1, unit: 'Piece', rateRmb: 15.081206 },
  { no: 45, serialNo: 126, name: 'Mozonite Angoothi', qty: 2, unit: 'Piece', rateRmb: 7.308585 },
  { no: 46, serialNo: 126, name: 'Masala Dana', qty: 42610, unit: 'Piece', rateRmb: 0.046404 },
  { no: 47, serialNo: 126, name: 'Feroza Zard Aqeeq Locket', qty: 1, unit: 'Piece', rateRmb: 46.403712 },

  // SERIAL NO 125
  { no: 48, serialNo: 125, name: 'China Angoothi 8x10', qty: 6155, unit: 'Piece', rateRmb: 0.603248 },
  { no: 49, serialNo: 125, name: 'China Angoothi 10x14', qty: 13914, unit: 'Piece', rateRmb: 0.731090 },
  { no: 50, serialNo: 125, name: 'China Angoothi 13x18', qty: 706, unit: 'Piece', rateRmb: 0.858469 },
  { no: 51, serialNo: 125, name: 'China Angoothi 7 Dana 10x14', qty: 330, unit: 'Piece', rateRmb: 0.719258 },
  { no: 52, serialNo: 125, name: 'China Angoothi Golden Zard 8x10', qty: 148, unit: 'Piece', rateRmb: 0.672854 },
  { no: 53, serialNo: 125, name: 'China Angoothi Golden Zard 10x14', qty: 979, unit: 'Piece', rateRmb: 0.928074 },
  { no: 54, serialNo: 125, name: '3 Kali Sheesha Wali', qty: 200, unit: 'Piece', rateRmb: 0.719258 },
  { no: 55, serialNo: 125, name: 'Halka Challa', qty: 774, unit: 'Piece', rateRmb: 0.278422 },
  { no: 56, serialNo: 125, name: 'Darmiyani Challa', qty: 1865, unit: 'Piece', rateRmb: 0.348028 },
  { no: 57, serialNo: 125, name: 'Bhari Challa', qty: 192, unit: 'Piece', rateRmb: 0.812065 },
  { no: 58, serialNo: 125, name: 'Hyderabadi Challa', qty: 212, unit: 'Piece', rateRmb: 0.232019 },
  { no: 59, serialNo: 125, name: 'Yakki Angoothi', qty: 861, unit: 'Piece', rateRmb: 1.937355 },
];

export function getBatchImInventoryId(no: number): string {
  return `inv_na_im_${String(no).padStart(3, '0')}`;
}

export function getBatchImPurchaseId(no: number): string {
  return `pur_na_im_${String(no).padStart(3, '0')}`;
}

export function getBatchImSku(no: number): string {
  // Starts at ABMS-159 so ABMS-001 (seed) and ABMS-002..ABMS-158 (Batch Aam) stay untouched
  return `ABMS-${String(no + 158).padStart(3, '0')}`;
}

export function calcBatchImLineAmountRmb(entry: Pick<NaGemsBatchImRawEntry, 'qty' | 'rateRmb'>): number {
  return Number((entry.qty * entry.rateRmb).toFixed(6));
}

export function calcBatchImTotalRmb(): number {
  const sum = NA_GEMS_BATCH_IM_ITEMS.reduce((acc, item) => acc + item.qty * item.rateRmb, 0);
  return Number(sum.toFixed(6));
}

export interface UpsertNaGemsBatchImResult {
  inventory: InventoryItem[];
  purchases: PurchaseRecord[];
  addedInventory: InventoryItem[];
  updatedInventory: InventoryItem[];
  addedPurchases: PurchaseRecord[];
  updatedPurchases: PurchaseRecord[];
  addedInventoryCount: number;
  updatedInventoryCount: number;
  addedPurchasesCount: number;
  updatedPurchasesCount: number;
  totalRmb: number;
  changed: boolean;
}

function buildBatchImRemarks(entry: NaGemsBatchImRawEntry, amountRmb: number): string {
  return `Serial No ${entry.serialNo} | RMB Purchase | Batch: ${NA_GEMS_BATCH_IM} | Rate: ${formatRmbRate6(entry.rateRmb)} RMB | ${formatRmbAmount(amountRmb)}`;
}

function buildBatchImInventoryItem(entry: NaGemsBatchImRawEntry): InventoryItem {
  const amountRmb = calcBatchImLineAmountRmb(entry);
  return {
    id: getBatchImInventoryId(entry.no),
    sku: getBatchImSku(entry.no),
    name: entry.name,
    category: 'Mixed Stock',
    subCategory: '',
    colour: '',
    size: '',
    shape: '',
    oneTp: '',
    unit: entry.unit,
    batch: NA_GEMS_BATCH_IM,
    centRmb: entry.rateRmb,
    freight: 0,
    freightMode: 'By Sea',
    inHand: entry.qty,
    salePricePkr: 0,
    supplier: '',
    remarks: buildBatchImRemarks(entry, amountRmb),
    updatedAt: NA_GEMS_BATCH_IM_DATE,
  };
}

function buildBatchImPurchaseRecord(
  entry: NaGemsBatchImRawEntry,
  resolvedSku: string,
): PurchaseRecord {
  const amountRmb = calcBatchImLineAmountRmb(entry);
  return {
    id: getBatchImPurchaseId(entry.no),
    date: NA_GEMS_BATCH_IM_DATE,
    sku: resolvedSku,
    name: entry.name,
    category: 'Mixed Stock',
    subCategory: '',
    colour: '',
    size: '',
    shape: '',
    oneTp: '',
    unit: entry.unit,
    batch: NA_GEMS_BATCH_IM,
    centRmb: entry.rateRmb,
    freight: 0,
    freightMode: 'By Sea',
    rmbRate: 0, // Already converted from PKR @ 43.10 — DO NOT reconvert
    qty: entry.qty,
    costPkr: 0,
    totalCostPkr: 0, // Kept 0 so PKR reports / vendor ledgers are never inflated by RMB amounts
    salePricePkr: 0,
    supplier: '',
    paymentMethod: 'Cash',
    paidAmount: 0,
    remarks: buildBatchImRemarks(entry, amountRmb),
    currency: 'RMB',
    amountRmb,
  };
}

/**
 * Adds or updates the 59 RMB purchase entries (Batch # 'IM') strictly inside N.A Gems (`na_gems` Owner workspace).
 * - Non-owner workspaces are returned completely untouched.
 * - Matches strictly by deterministic line id (`inv_na_im_XXX` / `pur_na_im_XXX`) so:
 *   1) Same-name entries at different rates are NEVER merged (every single line stays separate).
 *   2) Previous Batch 'Aam' items are NEVER merged or modified.
 *   3) Rate updates preserve existing quantity, name, unit, SKU, and any subsequent stock movements
 *      (if an item already exists, ONLY `centRmb` and `remarks` are updated — `inHand` is NOT overwritten!).
 */
export function upsertNaGemsPurchaseBatchIm(
  existingInventory: InventoryItem[],
  existingPurchases: PurchaseRecord[],
  isOwnerWorkspace: boolean,
): UpsertNaGemsBatchImResult {
  const totalRmb = calcBatchImTotalRmb();
  if (!isOwnerWorkspace) {
    return {
      inventory: existingInventory,
      purchases: existingPurchases,
      addedInventory: [],
      updatedInventory: [],
      addedPurchases: [],
      updatedPurchases: [],
      addedInventoryCount: 0,
      updatedInventoryCount: 0,
      addedPurchasesCount: 0,
      updatedPurchasesCount: 0,
      totalRmb,
      changed: false,
    };
  }

  const nextInventory: InventoryItem[] = existingInventory.map((it) => ({ ...it }));
  const nextPurchases: PurchaseRecord[] = existingPurchases.map((p) => ({ ...p }));
  const addedInventory: InventoryItem[] = [];
  const updatedInventory: InventoryItem[] = [];
  const addedPurchases: PurchaseRecord[] = [];
  const updatedPurchases: PurchaseRecord[] = [];

  for (const entry of NA_GEMS_BATCH_IM_ITEMS) {
    const targetInvId = getBatchImInventoryId(entry.no);
    const targetPurId = getBatchImPurchaseId(entry.no);
    const amountRmb = calcBatchImLineAmountRmb(entry);
    const expectedRemarks = buildBatchImRemarks(entry, amountRmb);

    const invIdx = nextInventory.findIndex((it) => it.id === targetInvId);
    let resolvedSku = getBatchImSku(entry.no);

    if (invIdx >= 0) {
      const existing = nextInventory[invIdx];
      resolvedSku = existing.sku;
      const legacyMatch = /\|\s*Purana\s*Code:\s*[A-Za-z0-9_-]+/i.exec(existing.remarks || '');
      const mergedRemarks = legacyMatch
        ? `${expectedRemarks} ${legacyMatch[0].trim()}`
        : expectedRemarks;
      // Preserve existing inHand (qty), name, unit, SKU, and Purana Code — update ONLY the exact 6-decimal rate & remarks
      const needsUpdate =
        existing.centRmb !== entry.rateRmb ||
        (existing.remarks || '') !== mergedRemarks;
      if (needsUpdate) {
        const updated: InventoryItem = {
          ...existing,
          centRmb: entry.rateRmb,
          remarks: mergedRemarks,
          updatedAt: NA_GEMS_BATCH_IM_DATE,
        };
        nextInventory[invIdx] = updated;
        updatedInventory.push(updated);
      }
    } else {
      const created = buildBatchImInventoryItem(entry);
      resolvedSku = created.sku;
      nextInventory.push(created);
      addedInventory.push(created);
    }

    const purIdx = nextPurchases.findIndex((p) => p.id === targetPurId);
    if (purIdx >= 0) {
      const existingPur = nextPurchases[purIdx];
      const legacyPurMatch = /\|\s*Purana\s*Code:\s*[A-Za-z0-9_-]+/i.exec(existingPur.remarks || '');
      const mergedPurRemarks = legacyPurMatch
        ? `${expectedRemarks} ${legacyPurMatch[0].trim()}`
        : expectedRemarks;
      // Preserve existing qty, name, unit, SKU, Purana Code, and any user-entered rmbRate > 0
      const hasUserRmbRate = Number(existingPur.rmbRate) > 0;
      const needsPurUpdate =
        existingPur.centRmb !== entry.rateRmb ||
        existingPur.amountRmb !== amountRmb ||
        (existingPur.remarks || '') !== mergedPurRemarks ||
        existingPur.currency !== 'RMB' ||
        (!hasUserRmbRate && existingPur.rmbRate !== 0) ||
        (!hasUserRmbRate && existingPur.totalCostPkr !== 0);
      if (needsPurUpdate) {
        const updatedPur: PurchaseRecord = {
          ...existingPur,
          centRmb: entry.rateRmb,
          amountRmb,
          currency: 'RMB',
          rmbRate: hasUserRmbRate ? existingPur.rmbRate : 0,
          costPkr: hasUserRmbRate ? existingPur.costPkr : 0,
          totalCostPkr: hasUserRmbRate ? existingPur.totalCostPkr : 0,
          remarks: mergedPurRemarks,
        };
        nextPurchases[purIdx] = updatedPur;
        updatedPurchases.push(updatedPur);
      }
    } else {
      const createdPur = buildBatchImPurchaseRecord(entry, resolvedSku);
      nextPurchases.push(createdPur);
      addedPurchases.push(createdPur);
    }
  }

  return {
    inventory: nextInventory,
    purchases: nextPurchases,
    addedInventory,
    updatedInventory,
    addedPurchases,
    updatedPurchases,
    addedInventoryCount: addedInventory.length,
    updatedInventoryCount: updatedInventory.length,
    addedPurchasesCount: addedPurchases.length,
    updatedPurchasesCount: updatedPurchases.length,
    totalRmb,
    changed:
      addedInventory.length > 0 ||
      updatedInventory.length > 0 ||
      addedPurchases.length > 0 ||
      updatedPurchases.length > 0,
  };
}
