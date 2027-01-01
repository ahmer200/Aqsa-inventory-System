import type { InventoryItem, PurchaseRecord } from '../types/abms';

export const NA_GEMS_BATCH_AAM = 'Aam';
export const NA_GEMS_BATCH_AAM_DATE = '29.12.2026';
export const NA_GEMS_BATCH_AAM_SYNC_KEY = 'abms_na_gems_batch_aam_157_20261229_v1';

export interface NaGemsBatchAamRawEntry {
  no: number;
  name: string;
  qty: number;
  rateRmb: number;
}

/**
 * Official 157 Purchase items strictly for N.A Gems (`na_gems` Owner workspace).
 * - Quantity = 43.93% quantity supplied by Owner.
 * - Rate = Purchase Rate in RMB (NOT converted to PKR).
 * - Batch # = 'Aam' (exact, no bill number or suffix).
 * - NEVER added to any other company/workspace.
 */
export const NA_GEMS_BATCH_AAM_ITEMS: readonly NaGemsBatchAamRawEntry[] = [
  { no: 1, name: 'SHAJRI AQEEQ RD', qty: 18.89, rateRmb: 2 },
  { no: 2, name: 'SHAJRI AQEEQ OS', qty: 9.23, rateRmb: 2 },
  { no: 3, name: 'CUTTED MOTI BC', qty: 2007.60, rateRmb: 0.06 },
  { no: 4, name: '4 COLOUR STAR MIX', qty: 535.51, rateRmb: 1.062 },
  { no: 5, name: 'GUM CHETUM ROUGH', qty: 1.09, rateRmb: 730 },
  { no: 6, name: 'FEROZA BHATTI GOLI', qty: 3531.97, rateRmb: 0.0377 },
  { no: 7, name: 'MONGA GOLI', qty: 340.46, rateRmb: 0.0377 },
  { no: 8, name: 'THERMAL LOT OS+ES S.I', qty: 566.70, rateRmb: 0.051 },
  { no: 9, name: 'N.K OS 13x18', qty: 13.18, rateRmb: 1.18 },
  { no: 10, name: 'N.K OS 15x20', qty: 8.79, rateRmb: 1.30 },
  { no: 11, name: 'CZ WHITE RD 18.00', qty: 709.29, rateRmb: 0.1 },
  { no: 12, name: 'CZ LOT CI: 1045403', qty: 13.78, rateRmb: 298.5 },
  { no: 13, name: 'OS 404 10x14 to 13x18', qty: 0.90, rateRmb: 460 },
  { no: 14, name: '404 6x8', qty: 0.81, rateRmb: 440 },
  { no: 15, name: '404', qty: 1.80, rateRmb: 420 },
  { no: 16, name: 'MIX (L) 407 6.00', qty: 1.13, rateRmb: 150 },
  { no: 17, name: '(M) 407 6.00', qty: 1.02, rateRmb: 280 },
  { no: 18, name: '(OK) 407 6.00', qty: 2.25, rateRmb: 330 },
  { no: 19, name: 'RD WHITE 408', qty: 10.20, rateRmb: 240 },
  { no: 20, name: 'ICE CUT 408', qty: 0.32, rateRmb: 1800 },
  { no: 21, name: '5x7+6x8+6x7 409', qty: 17.90, rateRmb: 105 },
  { no: 22, name: '406', qty: 4.18, rateRmb: 415 },
  { no: 23, name: '4x7 to 5x7 OS 410', qty: 0.76, rateRmb: 490 },
  { no: 24, name: '6x9 to 15x20 MIX 410', qty: 6.04, rateRmb: 400 },
  { no: 25, name: '6.5+7+8 410', qty: 2.00, rateRmb: 320 },
  { no: 26, name: '10x12 OS 411', qty: 0.66, rateRmb: 410 },
  { no: 27, name: '8x12 to 10x14 411', qty: 1.15, rateRmb: 365 },
  { no: 28, name: '9.00 + 10.00 411', qty: 0.96, rateRmb: 290 },
  { no: 29, name: 'MIX 413 12x14 to 13x18', qty: 3.34, rateRmb: 450 },
  { no: 30, name: '413 4.00', qty: 4.39, rateRmb: 200 },
  { no: 31, name: 'HV COMPLETE 414', qty: 1794.98, rateRmb: 1 },
  { no: 32, name: 'B#1414 S.I', qty: 1.57, rateRmb: 309.55 },
  { no: 33, name: '1426 SQ 2x@ CZ', qty: 1.48, rateRmb: 393.92 },
  { no: 34, name: 'SQ 3x3 GLASS', qty: 5.82, rateRmb: 45.02 },
  { no: 35, name: 'PURCHASE BOOK#37 AQEEQ', qty: 0.25, rateRmb: 136 },
  { no: 36, name: 'PURCHASE BOOK#37 AQEEQ 2', qty: 0.04, rateRmb: 125 },
  { no: 37, name: 'MIX LOT 411 6x8 To 10x14', qty: 0.924, rateRmb: 295 },
  { no: 38, name: 'Moissanite Cerit 5.00', qty: 1.32, rateRmb: 10 },
  { no: 39, name: 'Moissanite Cerit 6.00', qty: 3.16, rateRmb: 10 },
  { no: 40, name: 'Moissanite Cerit 6.50', qty: 1.76, rateRmb: 10 },
  { no: 41, name: 'Moissanite Cerit 7.00', qty: 3.16, rateRmb: 10 },
  { no: 42, name: 'Moissanite Cerit 7.50', qty: 2.64, rateRmb: 10 },
  { no: 43, name: 'Moissanite Cerit 8.00', qty: 6.15, rateRmb: 10 },
  { no: 44, name: 'Moissanite Cerit 8.50', qty: 2.20, rateRmb: 10 },
  { no: 45, name: 'Moissanite Cerit 9.00', qty: 27.68, rateRmb: 10 },
  { no: 46, name: 'Moissanite Cerit 10.00', qty: 21.09, rateRmb: 10 },
  { no: 47, name: 'Moissanite Cerit 11.00', qty: 37.34, rateRmb: 10 },
  { no: 48, name: 'Moissanite Cerit 12.00', qty: 2.64, rateRmb: 10 },
  { no: 49, name: 'Moissanite Packet 2PKT 2.00', qty: 0.88, rateRmb: 4.5 },
  { no: 50, name: 'Moissanite Packet 3PKT 3.00', qty: 1.32, rateRmb: 4.5 },
  { no: 51, name: 'Moissanite OPEN 5.00', qty: 25.79, rateRmb: 3.5 },
  { no: 52, name: 'Moissanite OPEN 6.50', qty: 19.33, rateRmb: 3.5 },
  { no: 53, name: 'Moissanite OPEN 7.50', qty: 50.95, rateRmb: 3.5 },
  { no: 54, name: 'Moissanite OPEN 8.00 to 20.00', qty: 507.83, rateRmb: 3.5 },
  { no: 55, name: 'Moissanite OPEN 24.00 to 30.00', qty: 192.41, rateRmb: 3.5 },
  { no: 56, name: 'OS + ES 6x8 to 13x18', qty: 134.43, rateRmb: 4.5 },
  { no: 57, name: 'SPECIAL COLOUR', qty: 39.01, rateRmb: 10 },
  { no: 58, name: 'OPEN LOT RD AB', qty: 628.64, rateRmb: 1 },
  { no: 59, name: 'OPEN LOT RD A', qty: 188.90, rateRmb: 1 },
  { no: 60, name: 'OPEN LOT RD 2A', qty: 58.87, rateRmb: 1 },
  { no: 61, name: 'OPEN LOT RD 3A', qty: 166.06, rateRmb: 1 },
  { no: 62, name: 'LAN STAR + BLUE STAR L/M', qty: 2225.98, rateRmb: 1.222 },
  { no: 63, name: 'LAN STAR GOOD', qty: 22.54, rateRmb: 2.444 },
  { no: 64, name: 'GUM CHETUM CUT OS', qty: 1664.95, rateRmb: 0.566 },
  { no: 65, name: 'GUM CHETUM CUT ES', qty: 666.86, rateRmb: 0.566 },
  { no: 66, name: 'GUM CHETUM POTA OS', qty: 274.56, rateRmb: 0.47225 },
  { no: 67, name: 'ALEXANDER + BLUE MARKA MIX', qty: 442.68, rateRmb: 0.4 },
  { no: 68, name: 'NEELUM KASHMIRI', qty: 30.07, rateRmb: 0.342 },
  { no: 69, name: 'OPAL BLACK', qty: 17.48, rateRmb: 6.11 },
  { no: 70, name: 'OPAL WHITE', qty: 25.33, rateRmb: 8.430 },
  { no: 71, name: 'NEELUM INDIAN', qty: 97.52, rateRmb: 0.33 },
  { no: 72, name: 'MO-E-NAJAF OS CUT', qty: 374.66, rateRmb: 0.2833 },
  { no: 73, name: 'MIX ZIRCON RD AY', qty: 0.31, rateRmb: 215 },
  { no: 74, name: 'ZIRCON POTA L/M', qty: 7.90, rateRmb: 250 },
  { no: 75, name: 'RD MIX ZIRCON B#1', qty: 0.99, rateRmb: 160 },
  { no: 76, name: 'MIX ZIRCON BC', qty: 1.08, rateRmb: 59 },
  { no: 77, name: 'ZOLTONITE CUT', qty: 2.81, rateRmb: 1100 },
  { no: 78, name: 'ZOLTONITE BC', qty: 0.27, rateRmb: 170 },
  { no: 79, name: 'CHINA GLASS MIX COLOUR 10x14 to 18x25', qty: 25.52, rateRmb: 270 },
  { no: 80, name: 'ONEX 15x20', qty: 4.65, rateRmb: 295 },
  { no: 81, name: 'ONEX 13x18', qty: 4.37, rateRmb: 275 },
  { no: 82, name: 'ONEX 12x16', qty: 4.39, rateRmb: 262 },
  { no: 83, name: 'ONEX 10x14', qty: 1.01, rateRmb: 295 },
  { no: 84, name: 'BLUE M 10x14', qty: 1.42, rateRmb: 285 },
  { no: 85, name: 'RED 10x14', qty: 4.39, rateRmb: 315 },
  { no: 86, name: 'ONEX 10x14 (2)', qty: 2.93, rateRmb: 305 },
  { no: 87, name: 'RED L.M.D 10x14', qty: 1.32, rateRmb: 316 },
  { no: 88, name: 'BLUE L.M.D 10x14', qty: 1.32, rateRmb: 293 },
  { no: 89, name: 'ORANGE 10x14', qty: 0.44, rateRmb: 314 },
  { no: 90, name: 'GREEN DARK', qty: 1.32, rateRmb: 285 },
  { no: 91, name: 'YELLOW L', qty: 0.44, rateRmb: 300 },
  { no: 92, name: 'YELLOW D', qty: 0.31, rateRmb: 295 },
  { no: 93, name: 'RED', qty: 1.32, rateRmb: 305 },
  { no: 94, name: 'MIX WITHOUT POLISH', qty: 5.73, rateRmb: 240 },
  { no: 95, name: 'ARTIFCIAL CHETUM POT', qty: 999.41, rateRmb: 0.231 },
  { no: 96, name: 'OPAL', qty: 1.07, rateRmb: 146 },
  { no: 97, name: 'AQEEQ POTA PLATE GA', qty: 0.28, rateRmb: 283.35 },
  { no: 98, name: 'PLATE AN', qty: 0.32, rateRmb: 283.35 },
  { no: 99, name: 'TIGER AQEEQ', qty: 0.37, rateRmb: 244 },
  { no: 100, name: 'TIGER AQEEQ 2', qty: 0.18, rateRmb: 94.51 },
  { no: 101, name: 'WATER OPAL CHINA', qty: 1.13, rateRmb: 244 },
  { no: 102, name: 'REDIUM MIX SIZE', qty: 1.01, rateRmb: 220 },
  { no: 103, name: 'MARJAN CHINA', qty: 0.07, rateRmb: 244 },
  { no: 104, name: 'RED GLASS POTA', qty: 0.85, rateRmb: 59.1 },
  { no: 105, name: 'AQEEQ OS', qty: 5.08, rateRmb: 141.67 },
  { no: 106, name: 'AQEEQ OS 2', qty: 2.20, rateRmb: 165.28 },
  { no: 107, name: 'AQEEQ OS 3', qty: 0.66, rateRmb: 236.12 },
  { no: 108, name: 'AQEEQ LOT 10 KG', qty: 23.26, rateRmb: 132 },
  { no: 109, name: 'AQEEQ WHITE OS RD', qty: 0.26, rateRmb: 150 },
  { no: 110, name: 'BLACK GLASS OS ES', qty: 4.91, rateRmb: 30 },
  { no: 111, name: 'FEROZA GLASS CHINA OS+ES', qty: 2.48, rateRmb: 170 },
  { no: 112, name: 'STAR RD', qty: 0.08, rateRmb: 170 },
  { no: 113, name: 'TIGER CHINA PLATE ES RD OS', qty: 1.09, rateRmb: 160 },
  { no: 114, name: 'PLASTIC OPAL', qty: 0.23, rateRmb: 236 },
  { no: 115, name: 'BIG AQEEQ', qty: 0.35, rateRmb: 283.35 },
  { no: 116, name: 'MIX AQEEQ', qty: 0.09, rateRmb: 248 },
  { no: 117, name: 'AQEEQ OS (Page 2/2)', qty: 0.37, rateRmb: 189 },
  { no: 118, name: 'AQEEQ PER PIECES', qty: 92.25, rateRmb: 0.236 },
  { no: 119, name: 'AQEEQ RED OS OWS', qty: 0.10, rateRmb: 293 },
  { no: 120, name: 'POTS OWS', qty: 0.14, rateRmb: 293 },
  { no: 121, name: 'TASBEEH AQEEQ', qty: 53.16, rateRmb: 5.43 },
  { no: 122, name: 'TASBEEH PLASTIC', qty: 44.81, rateRmb: 0.138 },
  { no: 123, name: 'CROLL INDIAN AN LHR', qty: 0.08, rateRmb: 945 },
  { no: 124, name: 'OWS', qty: 0.03, rateRmb: 945 },
  { no: 125, name: 'ONEX HYDERABAD', qty: 0.33, rateRmb: 259.75 },
  { no: 126, name: 'BLUE GLASS', qty: 0.11, rateRmb: 244 },
  { no: 127, name: 'IRANI SHAJRI FEROZA', qty: 0.18, rateRmb: 1889 },
  { no: 128, name: 'INDIAN FEROZA', qty: 0.06, rateRmb: 403 },
  { no: 129, name: 'IRANI AQEEQ', qty: 9.04, rateRmb: 1.7 },
  { no: 130, name: 'KHATATI AQEEQ P/P', qty: 1.76, rateRmb: 23.63 },
  { no: 131, name: 'SANGE HADEED BLACK P/P', qty: 2.20, rateRmb: 1.96 },
  { no: 132, name: 'GOLDEN P/P', qty: 2.64, rateRmb: 2.74 },
  { no: 133, name: 'CHINA CHALLA H.V', qty: 179.23, rateRmb: 0.826 },
  { no: 134, name: 'CHINA CHALLA MEDIUM', qty: 1121.09, rateRmb: 0.354 },
  { no: 135, name: 'CHINA CHALLA LIGHT', qty: 616.78, rateRmb: 0.283 },
  { no: 136, name: 'CHINA CHALLA HYDERABADI', qty: 171.33, rateRmb: 0.236 },
  { no: 137, name: 'GOLDEN RING LAH 8x10', qty: 141.89, rateRmb: 0.685 },
  { no: 138, name: 'GOLDEN RING LAH 10x14', qty: 55.35, rateRmb: 0.944 },
  { no: 139, name: 'SIMPLE RING 13x18', qty: 304.00, rateRmb: 0.874 },
  { no: 140, name: '3 COLOUR RING LOT N', qty: 210.86, rateRmb: 0.732 },
  { no: 141, name: '3 COLOUR RING 36 PCS', qty: 160.34, rateRmb: 0.850 },
  { no: 142, name: '3 COLOUR RING 18x25', qty: 5.27, rateRmb: 1.417 },
  { no: 143, name: 'AQEEQ RING', qty: 80.83, rateRmb: 0.874 },
  { no: 144, name: 'LAHORI CASTIC', qty: 8262.35, rateRmb: 0.426 },
  { no: 145, name: 'LAHORI CASTIC BLACK', qty: 20.21, rateRmb: 0.590 },
  { no: 146, name: 'GLASS ES 13x18', qty: 42.17, rateRmb: 2.007 },
  { no: 147, name: 'AQEEQ ES 20x30', qty: 36.90, rateRmb: 0.732 },
  { no: 148, name: 'BELGIUM CUT (Page 2/2)', qty: 241.62, rateRmb: 2.64 },
  { no: 149, name: 'BHATTI PIECES', qty: 38076.33, rateRmb: 0.0473 },
  { no: 150, name: 'HYD PAKI RING', qty: 823.68, rateRmb: 1.92 },
  { no: 151, name: 'PLASTIC PIECES RING 8x10 OWN', qty: 364.62, rateRmb: 0.452 },
  { no: 152, name: '6 PIECES RING', qty: 272.37, rateRmb: 0.757 },
  { no: 153, name: 'GOLDEN RING', qty: 746.37, rateRmb: 0.934 },
  { no: 154, name: 'CHINA RING', qty: 18113.22, rateRmb: 0.7662 },
  { no: 155, name: 'FAISLABADI ITALIAN', qty: 0.24, rateRmb: 330 },
  { no: 156, name: 'THERMAL RING', qty: 3.95, rateRmb: 2.125 },
  { no: 157, name: 'MOZONITE RING', qty: 2.20, rateRmb: 4.945 },
];

export function getBatchAamInventoryId(no: number): string {
  return `inv_na_aam_${String(no).padStart(3, '0')}`;
}

export function getBatchAamPurchaseId(no: number): string {
  return `pur_na_aam_${String(no).padStart(3, '0')}`;
}

export function getBatchAamSku(no: number): string {
  // Starts at ABMS-002 so ABMS-001 (1.5 to 5.00 mm CZ Lot White for NA-1215) is untouched
  return `ABMS-${String(no + 1).padStart(3, '0')}`;
}

export function normalizeItemMatchKey(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function calcBatchAamTotalRmb(): number {
  const sum = NA_GEMS_BATCH_AAM_ITEMS.reduce((acc, item) => acc + item.qty * item.rateRmb, 0);
  return Number(sum.toFixed(2));
}

export function formatRmbAmount(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} RMB`;
}

export interface UpsertNaGemsBatchAamResult {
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

function buildBatchAamInventoryItem(entry: NaGemsBatchAamRawEntry): InventoryItem {
  const amountRmb = Number((entry.qty * entry.rateRmb).toFixed(2));
  return {
    id: getBatchAamInventoryId(entry.no),
    sku: getBatchAamSku(entry.no),
    name: entry.name,
    category: 'Mixed Stock',
    subCategory: '',
    colour: '',
    size: '',
    shape: '',
    oneTp: '',
    unit: 'KG',
    batch: NA_GEMS_BATCH_AAM,
    centRmb: entry.rateRmb,
    freight: 0,
    freightMode: 'By Sea',
    inHand: entry.qty,
    salePricePkr: 0,
    supplier: '',
    remarks: `RMB Purchase | Batch: ${NA_GEMS_BATCH_AAM} | ${formatRmbAmount(amountRmb)}`,
    updatedAt: NA_GEMS_BATCH_AAM_DATE,
  };
}

function buildBatchAamPurchaseRecord(
  entry: NaGemsBatchAamRawEntry,
  resolvedSku: string,
): PurchaseRecord {
  const amountRmb = Number((entry.qty * entry.rateRmb).toFixed(2));
  return {
    id: getBatchAamPurchaseId(entry.no),
    date: NA_GEMS_BATCH_AAM_DATE,
    sku: resolvedSku,
    name: entry.name,
    category: 'Mixed Stock',
    subCategory: '',
    colour: '',
    size: '',
    shape: '',
    oneTp: '',
    unit: 'KG',
    batch: NA_GEMS_BATCH_AAM,
    centRmb: entry.rateRmb,
    freight: 0,
    freightMode: 'By Sea',
    rmbRate: 0, // Kept strictly in RMB — NOT converted to PKR
    qty: entry.qty,
    costPkr: 0,
    totalCostPkr: 0, // Kept 0 so PKR reports / vendor ledgers are never inflated by RMB amounts
    salePricePkr: 0,
    supplier: '',
    paymentMethod: 'Cash',
    paidAmount: 0,
    remarks: `RMB Purchase | Batch: ${NA_GEMS_BATCH_AAM} | ${formatRmbAmount(amountRmb)}`,
    currency: 'RMB',
    amountRmb,
  };
}

/**
 * Adds or updates the 157 RMB purchase items strictly inside N.A Gems (`na_gems` Owner workspace).
 * - Non-owner workspaces are returned completely untouched.
 * - Matches existing inventory items by deterministic id OR (exact normalized name AND exact normalized size).
 *   Items with the same name but a DIFFERENT size stay as separate entries.
 * - On match, updates ONLY quantity (`inHand`), rate (`centRmb`), and `batch` ('Aam'), preserving SKU/salePrice/category/etc.
 * - Never duplicates purchase rows on repeated syncs.
 */
export function upsertNaGemsPurchaseBatchAam(
  existingInventory: InventoryItem[],
  existingPurchases: PurchaseRecord[],
  isOwnerWorkspace: boolean,
): UpsertNaGemsBatchAamResult {
  const totalRmb = calcBatchAamTotalRmb();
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

  for (const entry of NA_GEMS_BATCH_AAM_ITEMS) {
    const targetInvId = getBatchAamInventoryId(entry.no);
    const targetPurId = getBatchAamPurchaseId(entry.no);
    const targetNameKey = normalizeItemMatchKey(entry.name);
    const targetSizeKey = '';
    const amountRmb = Number((entry.qty * entry.rateRmb).toFixed(2));

    const invIdx = nextInventory.findIndex(
      (it) =>
        it.id === targetInvId ||
        (normalizeItemMatchKey(it.name) === targetNameKey &&
          normalizeItemMatchKey(it.size) === targetSizeKey),
    );

    let resolvedSku = getBatchAamSku(entry.no);

    if (invIdx >= 0) {
      const existing = nextInventory[invIdx];
      resolvedSku = existing.sku;
      const alreadyCleaned =
        /^NA-\d+$/i.test((existing.sku || '').trim()) ||
        existing.unit === 'Gram' ||
        existing.unit === 'Pcs' ||
        /Purana\s*Code:/i.test(existing.remarks || '');
      if (!alreadyCleaned) {
        const needsUpdate =
          existing.inHand !== entry.qty ||
          existing.centRmb !== entry.rateRmb ||
          (existing.batch || '') !== NA_GEMS_BATCH_AAM;
        if (needsUpdate) {
          const updated: InventoryItem = {
            ...existing,
            inHand: entry.qty,
            centRmb: entry.rateRmb,
            batch: NA_GEMS_BATCH_AAM,
            updatedAt: NA_GEMS_BATCH_AAM_DATE,
          };
          nextInventory[invIdx] = updated;
          updatedInventory.push(updated);
        }
      }
    } else {
      const created = buildBatchAamInventoryItem(entry);
      resolvedSku = created.sku;
      nextInventory.push(created);
      addedInventory.push(created);
    }

    const purIdx = nextPurchases.findIndex((p) => p.id === targetPurId);
    if (purIdx >= 0) {
      const existingPur = nextPurchases[purIdx];
      const alreadyCleanedPur =
        /^NA-\d+$/i.test((existingPur.sku || '').trim()) ||
        existingPur.unit === 'Gram' ||
        existingPur.unit === 'Pcs' ||
        /Purana\s*Code:/i.test(existingPur.remarks || '');
      if (!alreadyCleanedPur) {
        const hasUserRmbRate = Number(existingPur.rmbRate) > 0;
        const needsPurUpdate =
          existingPur.qty !== entry.qty ||
          existingPur.centRmb !== entry.rateRmb ||
          existingPur.batch !== NA_GEMS_BATCH_AAM ||
          existingPur.currency !== 'RMB' ||
          existingPur.amountRmb !== amountRmb ||
          (!hasUserRmbRate && existingPur.rmbRate !== 0) ||
          (!hasUserRmbRate && existingPur.totalCostPkr !== 0) ||
          existingPur.name !== entry.name;
        if (needsPurUpdate) {
          const updatedPur: PurchaseRecord = {
            ...existingPur,
            sku: resolvedSku,
            name: entry.name,
            qty: entry.qty,
            centRmb: entry.rateRmb,
            batch: NA_GEMS_BATCH_AAM,
            rmbRate: hasUserRmbRate ? existingPur.rmbRate : 0,
            costPkr: hasUserRmbRate ? existingPur.costPkr : 0,
            totalCostPkr: hasUserRmbRate ? existingPur.totalCostPkr : 0,
            currency: 'RMB',
            amountRmb,
            remarks: `RMB Purchase | Batch: ${NA_GEMS_BATCH_AAM} | ${formatRmbAmount(amountRmb)}`,
          };
          nextPurchases[purIdx] = updatedPur;
          updatedPurchases.push(updatedPur);
        }
      }
    } else {
      const createdPur = buildBatchAamPurchaseRecord(entry, resolvedSku);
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
