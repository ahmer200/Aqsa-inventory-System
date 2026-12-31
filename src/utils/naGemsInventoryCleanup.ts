import type { ABMSDatabase, InventoryItem, PurchaseRecord } from '../types/abms';
import { formatDateDDMMYYYY } from './dateUtils';
import { getBatchAamInventoryId, NA_GEMS_BATCH_AAM, NA_GEMS_BATCH_AAM_ITEMS } from './naGemsPurchaseBatchAam';
import { NA_GEMS_BATCH_IM } from './naGemsPurchaseBatchIm';

export const NA_GEMS_CLEANUP_SYNC_KEY = 'abms_na_gems_cleanup_v1_20261230';
export const NA_GEMS_SKU_PREFIX = 'NA';

export const STANDARD_UNITS = ['Pcs', 'Gram'] as const;
export type StandardUnit = (typeof STANDARD_UNITS)[number];

export const STANDARD_CATEGORIES = [
  'Angoothi',
  'Challa',
  'Bracelet',
  'Tasbeeh',
  'Dana',
  'Locket',
  'CZ',
  'Aqeeq',
  'Moissanite',
  'Feroza',
  'Zircon',
  'Opal',
  'Glass',
  'Onex',
  'Neelum',
  'Zoltonite',
  'Gum Chetum',
  'Star',
  'Moti',
  'Coral',
  'Casting',
  'Mixed Stock',
] as const;

export const LEGACY_CODE_MARKER = 'Purana Code:';

/**
 * Extracts legacy code (e.g., "ABMS-003") from remarks or explicit oldSku field.
 */
export function extractOldSku(remarks?: string, explicitOldSku?: string): string {
  if (explicitOldSku && explicitOldSku.trim()) return explicitOldSku.trim();
  const text = remarks || '';
  const match = /Purana\s*Code:\s*([A-Za-z0-9_-]+)/i.exec(text);
  return match ? match[1].trim() : '';
}

/**
 * Idempotently appends `Purana Code: ABMS-XXX` into `remarks` so it syncs
 * cleanly to Firestore within the existing `remarks` allowlist field.
 */
export function appendOldSkuRemark(remarks: string | undefined, oldSku: string): string {
  const cleanOld = (oldSku || '').trim();
  const base = (remarks || '').trim();
  if (!cleanOld) return base;
  if (extractOldSku(base).toUpperCase() === cleanOld.toUpperCase()) return base;
  // Remove any stale Purana Code marker first
  const stripped = base.replace(/\s*\|\s*Purana\s*Code:\s*[A-Za-z0-9_-]+/gi, '').trim();
  const tag = `${LEGACY_CODE_MARKER} ${cleanOld}`;
  return stripped ? `${stripped} | ${tag}` : tag;
}

/**
 * Strips any `Purana Code: ...` suffix for clean base comparison.
 */
export function stripOldSkuRemark(remarks?: string): string {
  return (remarks || '')
    .replace(/\s*\|\s*Purana\s*Code:\s*[A-Za-z0-9_-]+/gi, '')
    .replace(/^Purana\s*Code:\s*[A-Za-z0-9_-]+$/gi, '')
    .trim();
}

/**
 * Extracts trailing integer from any `NA-XXX` or `ABMS-XXX` code string.
 */
export function extractSkuNumber(sku: string | undefined, prefix?: string): number {
  const trimmed = (sku || '').trim();
  if (!trimmed) return 0;
  const re = prefix
    ? new RegExp(`^${prefix}-(\\d+)$`, 'i')
    : /^(?:NA|ABMS)-(\d+)$/i;
  const m = re.exec(trimmed);
  return m ? Number(m[1]) : 0;
}

/**
 * Checks whether an inventory search query matches the item's code, legacy code,
 * name, category, sub-category, shape, colour, size, batch, or vendor.
 */
export function matchesInventorySearch(item: InventoryItem, rawQuery: string): boolean {
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return true;
  const oldSku = extractOldSku(item.remarks, item.oldSku);
  const fields = [
    item.sku,
    oldSku,
    item.name,
    item.category,
    item.subCategory,
    item.colour,
    item.shape,
    item.size,
    item.batch,
    item.supplier,
    item.unit,
    item.remarks,
  ];
  return fields.some((val) => (val || '').toLowerCase().includes(q));
}

/**
 * Normalizes any legacy unit label strictly to 'Pcs' or 'Gram'.
 * Never returns 'KG'.
 */
export function normalizeUnitLabel(unit?: string): StandardUnit {
  const u = (unit || '').trim().toLowerCase();
  if (u === 'pcs' || u === 'pc' || u === 'piece' || u === 'pieces' || u === 'p') {
    return 'Pcs';
  }
  return 'Gram';
}

/**
 * Returns clean Tailwind classes for distinct colored unit badges (`Pcs` vs `Gram`).
 */
export function getUnitBadgeClasses(unit?: string): string {
  const norm = normalizeUnitLabel(unit);
  if (norm === 'Pcs') {
    return 'bg-sky-950/80 border border-sky-500/50 text-sky-300';
  }
  return 'bg-amber-950/80 border border-amber-500/50 text-amber-300';
}

/**
 * Classifies items currently in 'Mixed Stock' (or blank) strictly by name keywords.
 * Never overrides a manually assigned specific category (unless it's blank or Mixed Stock).
 */
export function classifyCategoryFromName(name: string, currentCategory?: string): string {
  const cur = (currentCategory || '').trim();
  if (cur && cur.toLowerCase() !== 'mixed stock') {
    return cur;
  }
  const n = (name || '').toLowerCase();
  // Priority 1: finished jewelry / form types (explicit user examples)
  if (/\bangoothi\b|\bring\b/.test(n)) return 'Angoothi';
  if (/\bchalla\b/.test(n)) return 'Challa';
  if (/\bbracelet\b/.test(n)) return 'Bracelet';
  if (/\btasbeeh\b/.test(n)) return 'Tasbeeh';
  if (/\blocket\b/.test(n)) return 'Locket';
  if (/\bdana\b/.test(n)) return 'Dana';
  if (/\bcz\b/.test(n)) return 'CZ';
  // Priority 2: explicit stone / material names directly written in item name
  if (/\bmoissanite\b|\bmozonite\b/.test(n)) return 'Moissanite';
  if (/\baqeeq\b/.test(n)) return 'Aqeeq';
  if (/\bferoza\b/.test(n)) return 'Feroza';
  if (/\bzircon\b/.test(n)) return 'Zircon';
  if (/\bopal\b/.test(n)) return 'Opal';
  if (/\bglass\b|\bsheesha\b/.test(n)) return 'Glass';
  if (/\bonex\b|\bonyx\b/.test(n)) return 'Onex';
  if (/\bneelum\b/.test(n)) return 'Neelum';
  if (/\bzoltonite\b/.test(n)) return 'Zoltonite';
  if (/\bchetum\b/.test(n)) return 'Gum Chetum';
  if (/\bstar\b/.test(n)) return 'Star';
  if (/\bmoti\b/.test(n)) return 'Moti';
  if (/\bmonga\b|\bmarjan\b|\bcroll\b/.test(n)) return 'Coral';
  if (/\bcasting\b|\bcastic\b/.test(n)) return 'Casting';
  return 'Mixed Stock';
}

/**
 * Conservatively extracts Colour, Shape, and Size from an item's name.
 * Leaves any ambiguous field blank rather than guessing.
 * NEVER modifies the original item name.
 */
export function extractAttributesFromName(name: string): {
  colour?: string;
  shape?: string;
  size?: string;
} {
  const raw = (name || '').trim();
  if (!raw) return {};

  const out: { colour?: string; shape?: string; size?: string } = {};

  // ---- Colour ----
  if (/\b\d+\s*colour\b|\bmix\s*colour\b/i.test(raw)) {
    out.colour = 'Mix';
  } else if (/\bblack\b/i.test(raw)) {
    out.colour = 'Black';
  } else if (/\bwhite\b/i.test(raw)) {
    out.colour = 'White';
  } else if (/\bred\b/i.test(raw)) {
    out.colour = 'Red';
  } else if (/\bblue\b/i.test(raw)) {
    out.colour = 'Blue';
  } else if (/\bgreen\b/i.test(raw)) {
    out.colour = 'Green';
  } else if (/\byellow\b/i.test(raw)) {
    out.colour = 'Yellow';
  } else if (/\borange\b/i.test(raw)) {
    out.colour = 'Orange';
  } else if (/\bgolden\b/i.test(raw)) {
    out.colour = 'Golden';
  } else if (/\bpink\b/i.test(raw)) {
    out.colour = 'Pink';
  } else if (/\bzard\b/i.test(raw)) {
    out.colour = 'Yellow';
  }

  // ---- Shape ----
  const hasRd = /\bRD\b|\bROUND\b/i.test(raw);
  const hasOs = /\bOS\b|\bOVAL\b/i.test(raw);
  const hasEs = /\bES\b|\bEMERALD\b/i.test(raw);
  const hasSq = /\bSQ\b|\bSQUARE\b/i.test(raw);
  const hasStar = /\bSTAR\b/i.test(raw);
  const shapeCount = [hasRd, hasOs, hasEs, hasSq, hasStar].filter(Boolean).length;
  if (shapeCount === 1) {
    if (hasRd) out.shape = 'Round';
    else if (hasOs) out.shape = 'Oval';
    else if (hasEs) out.shape = 'Emerald';
    else if (hasSq) out.shape = 'Square';
    else if (hasStar) out.shape = 'Star';
  } else if (shapeCount > 1) {
    // Mixed shape lots (e.g. "OS+ES", "OS + ES", "ES RD OS")
    const parts: string[] = [];
    if (hasRd) parts.push('Round');
    if (hasOs) parts.push('Oval');
    if (hasEs) parts.push('Emerald');
    if (hasSq) parts.push('Square');
    if (hasStar) parts.push('Star');
    out.shape = parts.join('+');
  }

  // ---- Size ----
  // Range like "10x14 to 13x18", "1.5 to 5.00 mm", "8.00 to 20.00", "5x7+6x8+6x7", "6.5+7+8", "9.00 + 10.00"
  const rangeDim = /\b(\d+(?:\.\d+)?x\d+(?:\.\d+)?(?:\s*(?:to|\+)\s*\d+(?:\.\d+)?x\d+(?:\.\d+)?)+)\b/i.exec(raw);
  const rangeNumMm = /\b(\d+(?:\.\d+)?\s*(?:mm\s*)?to\s*\d+(?:\.\d+)?(?:\s*mm)?)\b/i.exec(raw);
  const plusNum = /\b(\d+(?:\.\d+)?(?:\s*\+\s*\d+(?:\.\d+)?)+)\b/.exec(raw);
  const singleDim = /\b(\d+(?:\.\d+)?x\d+(?:\.\d+)?)\b/i.exec(raw);
  const decimalMm = /\b(\d+\.\d{2})\b/.exec(raw);

  if (rangeDim) {
    out.size = rangeDim[1].replace(/\s+/g, ' ').trim();
  } else if (rangeNumMm) {
    out.size = rangeNumMm[1].replace(/\s+/g, ' ').trim();
  } else if (plusNum) {
    out.size = plusNum[1].replace(/\s+/g, ' ').trim();
  } else if (singleDim) {
    out.size = singleDim[1].trim();
  } else if (decimalMm) {
    out.size = decimalMm[1].trim();
  }

  return out;
}

/**
 * Batch Aam line numbers that are genuinely priced per piece (Pcs).
 */
export const BATCH_AAM_PCS_NOS = new Set<number>([
  118, // AQEEQ PER PIECES
  121, // TASBEEH AQEEQ
  122, // TASBEEH PLASTIC
  130, // KHATATI AQEEQ P/P
  131, // SANGE HADEED BLACK P/P
  132, // GOLDEN P/P
  133, // CHINA CHALLA H.V
  134, // CHINA CHALLA MEDIUM
  135, // CHINA CHALLA LIGHT
  136, // CHINA CHALLA HYDERABADI
  137, // GOLDEN RING LAH 8x10
  138, // GOLDEN RING LAH 10x14
  139, // SIMPLE RING 13x18
  140, // 3 COLOUR RING LOT N
  141, // 3 COLOUR RING 36 PCS
  142, // 3 COLOUR RING 18x25
  143, // AQEEQ RING
  149, // BHATTI PIECES
  150, // HYD PAKI RING
  151, // PLASTIC PIECES RING 8x10 OWN
  152, // 6 PIECES RING
  153, // GOLDEN RING
  154, // CHINA RING
  156, // THERMAL RING
  157, // MOZONITE RING
]);

/**
 * Batch Aam line numbers genuinely priced per KG (small qty, high RMB/KG rate).
 * Converting KG -> Gram multiplies qty by 1000 and divides rate by 1000 so Amount stays IDENTICAL.
 */
export const BATCH_AAM_TRUE_KG_NOS = new Set<number>([
  5, // GUM CHETUM ROUGH (1.09 @ 730)
  12, // CZ LOT CI: 1045403 (13.78 @ 298.5)
  13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
  32, 33, 34, 35, 36, 37,
  73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94,
  96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  119, 120,
  123, 124, 125, 126, 127, 128,
  155, // FAISLABADI ITALIAN (0.24 @ 330 -> 240 Gram @ 0.33, matches Batch IM #43 @ 0.324826!)
]);

/**
 * Batch Aam items whose original purchase sheet unit was ambiguous (flagged honestly for owner review).
 */
export const BATCH_AAM_AMBIGUOUS_NOS = new Set<number>([
  49, // Moissanite Packet 2PKT 2.00 (0.88 @ 4.5)
  50, // Moissanite Packet 3PKT 3.00 (1.32 @ 4.5)
  118, // AQEEQ PER PIECES (decimal qty 92.25 from 43.93% split)
  129, // IRANI AQEEQ (9.04 @ 1.7)
  130, // KHATATI AQEEQ P/P (1.76 @ 23.63)
  131, // SANGE HADEED BLACK P/P (2.2 @ 1.96)
  132, // GOLDEN P/P (2.64 @ 2.74)
  144, // LAHORI CASTIC (8262.35 @ 0.426)
  145, // LAHORI CASTIC BLACK (20.21 @ 0.59)
  146, // GLASS ES 13x18 (42.17 @ 2.007)
  147, // AQEEQ ES 20x30 (36.9 @ 0.732)
  148, // BELGIUM CUT (Page 2/2) (241.62 @ 2.64 - Batch IM #36 Belgium Cut Black Angoothi is Piece @ 2.593968)
]);

const BATCH_AAM_ID_TO_NO = new Map<string, number>(
  NA_GEMS_BATCH_AAM_ITEMS.map((entry) => [getBatchAamInventoryId(entry.no), entry.no]),
);

export function resolveBatchAamUnitAndConversion(entry: {
  no: number;
  name: string;
  qty: number;
  rateRmb: number;
}): {
  unit: StandardUnit;
  convertedFromKg: boolean;
  qty: number;
  rateRmb: number;
  ambiguous: boolean;
} {
  const ambiguous = BATCH_AAM_AMBIGUOUS_NOS.has(entry.no);
  if (BATCH_AAM_PCS_NOS.has(entry.no)) {
    return {
      unit: 'Pcs',
      convertedFromKg: false,
      qty: entry.qty,
      rateRmb: entry.rateRmb,
      ambiguous,
    };
  }
  if (BATCH_AAM_TRUE_KG_NOS.has(entry.no)) {
    return {
      unit: 'Gram',
      convertedFromKg: true,
      qty: Number((entry.qty * 1000).toFixed(3)),
      rateRmb: Number((entry.rateRmb / 1000).toFixed(6)),
      ambiguous,
    };
  }
  // Already Gram values mislabeled as KG: change unit ONLY to Gram without changing qty or rate
  return {
    unit: 'Gram',
    convertedFromKg: false,
    qty: entry.qty,
    rateRmb: entry.rateRmb,
    ambiguous,
  };
}

export interface CleanupReport {
  skuRange: string;
  totalItems: number;
  renamedCodesCount: number;
  mixedStockBefore: number;
  movedOutOfMixed: number;
  remainingMixedCount: number;
  remainingMixedItems: { sku: string; name: string; batch: string }[];
  pcsCount: number;
  gramCount: number;
  kgRemaining: number;
  convertedKgToGramCount: number;
  attributesFilledCount: number;
  ambiguousUnitItems: { sku: string; name: string; unit: StandardUnit; qty: number; rateRmb: number; reason: string }[];
}

export interface CleanupResult {
  db: ABMSDatabase;
  changed: boolean;
  updatedInventory: InventoryItem[];
  updatedPurchases: PurchaseRecord[];
  report: CleanupReport;
}

/**
 * Full idempotent N.A Gems inventory cleanup (v1.0.29):
 * 1) Renames legacy `ABMS-XXX` codes -> `NA-XXX` preserving `Purana Code: ABMS-XXX` inside `remarks`,
 *    and tracks monotonic `masterData.lastSkuNumber` so deleted codes are never reused.
 * 2) Classifies `Mixed Stock` items by name into Angoothi / Challa / Bracelet / Tasbeeh / Dana / Locket / CZ.
 * 3) Eliminates `KG` completely: only `Pcs` and `Gram` remain; converts genuine KG-priced items
 *    with `qty * 1000` & `rate / 1000` (Amount stays identical) and relabels Gram items cleanly.
 * 4) Fills empty Colour, Shape, and Size strictly from item names (never modifies `item.name`).
 *
 * Non-owner workspaces only sanitize `masterData.units` to `['Pcs', 'Gram']` (zero N.A Gems leakage).
 */
export function runNaGemsInventoryCleanup(
  database: ABMSDatabase,
  isOwnerWorkspace: boolean,
): CleanupResult {
  const prevUnits = database.masterData?.units || [];
  const unitsNeedFix =
    prevUnits.length !== 2 || prevUnits[0] !== 'Pcs' || prevUnits[1] !== 'Gram';

  if (!isOwnerWorkspace) {
    const emptyReport: CleanupReport = {
      skuRange: 'N/A',
      totalItems: database.inventory.length,
      renamedCodesCount: 0,
      mixedStockBefore: 0,
      movedOutOfMixed: 0,
      remainingMixedCount: 0,
      remainingMixedItems: [],
      pcsCount: database.inventory.filter((i) => normalizeUnitLabel(i.unit) === 'Pcs').length,
      gramCount: database.inventory.filter((i) => normalizeUnitLabel(i.unit) === 'Gram').length,
      kgRemaining: 0,
      convertedKgToGramCount: 0,
      attributesFilledCount: 0,
      ambiguousUnitItems: [],
    };
    if (!unitsNeedFix) {
      return { db: database, changed: false, updatedInventory: [], updatedPurchases: [], report: emptyReport };
    }
    return {
      db: {
        ...database,
        masterData: {
          ...database.masterData,
          units: [...STANDARD_UNITS],
        },
      },
      changed: true,
      updatedInventory: [],
      updatedPurchases: [],
      report: emptyReport,
    };
  }

  const today = formatDateDDMMYYYY();
  const existingInv = database.inventory || [];
  const existingPur = database.purchases || [];

  // Pre-compute max existing NA-XXX number AND masterData.lastSkuNumber
  let maxNaNum = Math.max(0, Number(database.masterData?.lastSkuNumber) || 0);
  const usedNaNums = new Set<number>();
  for (const it of existingInv) {
    const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
    if (n > 0) {
      usedNaNums.add(n);
      if (n > maxNaNum) maxNaNum = n;
    }
  }

  // Build deterministic code renaming map for legacy/non-NA items (sorted by old code number)
  const legacyItems = existingInv
    .filter((it) => !/^NA-\d+$/i.test((it.sku || '').trim()))
    .sort((a, b) => {
      const na = extractSkuNumber(a.sku);
      const nb = extractSkuNumber(b.sku);
      if (na > 0 && nb > 0 && na !== nb) return na - nb;
      return (a.sku || '').localeCompare(b.sku || '');
    });

  const assignedSkuById = new Map<string, string>();
  const oldSkuById = new Map<string, string>();

  for (const it of legacyItems) {
    const oldSku = (it.sku || '').trim();
    const legacyNum = extractSkuNumber(oldSku, 'ABMS');
    let targetNum: number;
    if (legacyNum > 0 && !usedNaNums.has(legacyNum)) {
      targetNum = legacyNum;
    } else {
      targetNum = maxNaNum + 1;
      while (usedNaNums.has(targetNum)) targetNum += 1;
    }
    usedNaNums.add(targetNum);
    if (targetNum > maxNaNum) maxNaNum = targetNum;
    const newSku = `${NA_GEMS_SKU_PREFIX}-${String(targetNum).padStart(3, '0')}`;
    assignedSkuById.set(it.id, newSku);
    if (oldSku) oldSkuById.set(it.id, oldSku);
  }

  let renamedCodesCount = 0;
  let mixedStockBefore = 0;
  let movedOutOfMixed = 0;
  let convertedKgToGramCount = 0;
  let attributesFilledCount = 0;
  const updatedInventory: InventoryItem[] = [];
  const invSkuById = new Map<string, InventoryItem>();
  const oldToNewSkuMap = new Map<string, string>();

  const nextInventory = existingInv.map((it) => {
    const origCategory = (it.category || '').trim();
    if (!origCategory || origCategory.toLowerCase() === 'mixed stock') {
      mixedStockBefore += 1;
    }

    let nextSku = (it.sku || '').trim();
    let nextRemarks = it.remarks || '';
    let nextOldSku = it.oldSku || extractOldSku(nextRemarks);
    let itemChanged = false;

    const assignedNew = assignedSkuById.get(it.id);
    if (assignedNew) {
      const prevSku = oldSkuById.get(it.id) || nextSku;
      oldToNewSkuMap.set(prevSku.toUpperCase(), assignedNew);
      nextSku = assignedNew;
      if (prevSku && prevSku.toUpperCase() !== assignedNew.toUpperCase()) {
        nextOldSku = prevSku;
        nextRemarks = appendOldSkuRemark(nextRemarks, prevSku);
        renamedCodesCount += 1;
      }
      itemChanged = true;
    }

    // Category fix (only overrides blank or 'Mixed Stock')
    const nextCategory = classifyCategoryFromName(it.name, origCategory);
    if (nextCategory !== origCategory) {
      if (!origCategory || origCategory.toLowerCase() === 'mixed stock') {
        movedOutOfMixed += 1;
      }
      itemChanged = true;
    }

    // Unit fix: eliminate KG everywhere (strictly 'Pcs' or 'Gram')
    let nextUnit: StandardUnit = normalizeUnitLabel(it.unit);
    let nextInHand = it.inHand;
    let nextCentRmb = it.centRmb;
    let nextSalePricePkr = it.salePricePkr;
    const rawUnitLower = (it.unit || '').trim().toLowerCase();

    if (rawUnitLower === 'kg') {
      const aamNo = BATCH_AAM_ID_TO_NO.get(it.id);
      if (aamNo !== undefined) {
        const conv = resolveBatchAamUnitAndConversion({
          no: aamNo,
          name: it.name,
          qty: it.inHand,
          rateRmb: it.centRmb,
        });
        nextUnit = conv.unit;
        if (conv.convertedFromKg) {
          nextInHand = conv.qty;
          nextCentRmb = conv.rateRmb;
          convertedKgToGramCount += 1;
        }
      } else if (it.id === 'inv_abms_001') {
        // Seed lot ABMS-001 (25 KG @ 240 RMB/KG, 16000 PKR/KG -> 25000 Gram @ 0.24 RMB/g, 16 PKR/g)
        nextUnit = 'Gram';
        nextInHand = Number((it.inHand * 1000).toFixed(3));
        nextCentRmb = Number((it.centRmb / 1000).toFixed(6));
        nextSalePricePkr = it.salePricePkr > 0 ? Number((it.salePricePkr / 1000).toFixed(4)) : 0;
        convertedKgToGramCount += 1;
      } else {
        // Any other custom KG item: safely convert KG -> Gram preserving total value
        nextUnit = 'Gram';
        nextInHand = Number((it.inHand * 1000).toFixed(3));
        nextCentRmb = Number((it.centRmb / 1000).toFixed(6));
        nextSalePricePkr = it.salePricePkr > 0 ? Number((it.salePricePkr / 1000).toFixed(4)) : 0;
        convertedKgToGramCount += 1;
      }
      itemChanged = true;
    } else if (it.unit !== nextUnit) {
      itemChanged = true;
    }

    // Extract Colour, Shape, Size strictly into EMPTY fields (never alter item.name)
    const extracted = extractAttributesFromName(it.name);
    let nextColour = it.colour || '';
    let nextShape = it.shape || '';
    let nextSize = it.size || '';
    let attrAdded = false;

    if (!nextColour.trim() && extracted.colour) {
      nextColour = extracted.colour;
      attrAdded = true;
    }
    if (!nextShape.trim() && extracted.shape) {
      nextShape = extracted.shape;
      attrAdded = true;
    }
    if (!nextSize.trim() && extracted.size) {
      nextSize = extracted.size;
      attrAdded = true;
    }
    if (attrAdded) {
      attributesFilledCount += 1;
      itemChanged = true;
    }

    if (itemChanged) {
      const updated: InventoryItem = {
        ...it,
        sku: nextSku,
        oldSku: nextOldSku || undefined,
        category: nextCategory,
        colour: nextColour,
        shape: nextShape,
        size: nextSize,
        unit: nextUnit,
        inHand: nextInHand,
        centRmb: nextCentRmb,
        salePricePkr: nextSalePricePkr,
        remarks: nextRemarks,
        updatedAt: it.updatedAt || today,
      };
      updatedInventory.push(updated);
      invSkuById.set(updated.id, updated);
      return updated;
    }

    invSkuById.set(it.id, it);
    return it;
  });

  // Synchronize Purchase records (codes, Purana Code remark, categories, units, attributes)
  const updatedPurchases: PurchaseRecord[] = [];
  const nextPurchases = existingPur.map((p) => {
    // Match corresponding inventory record by deterministic id suffix or old SKU
    const invIdFromPur = p.id.startsWith('pur_na_aam_')
      ? p.id.replace('pur_na_aam_', 'inv_na_aam_')
      : p.id.startsWith('pur_na_im_')
      ? p.id.replace('pur_na_im_', 'inv_na_im_')
      : '';
    const linkedInv = invIdFromPur
      ? invSkuById.get(invIdFromPur)
      : nextInventory.find((it) => {
          const old = extractOldSku(it.remarks, it.oldSku);
          return (
            (old && old.toUpperCase() === (p.sku || '').toUpperCase()) ||
            it.sku.toUpperCase() === (p.sku || '').toUpperCase()
          );
        });

    let nextSku = p.sku;
    let nextRemarks = p.remarks || '';
    let nextCategory = p.category || '';
    let nextColour = p.colour || '';
    let nextShape = p.shape || '';
    let nextSize = p.size || '';
    let nextUnit: StandardUnit = normalizeUnitLabel(p.unit);
    let nextQty = p.qty;
    let nextCentRmb = p.centRmb;
    let purChanged = false;

    if (linkedInv) {
      if (p.sku !== linkedInv.sku) {
        const old = p.sku;
        nextSku = linkedInv.sku;
        if (old && old.toUpperCase() !== linkedInv.sku.toUpperCase()) {
          nextRemarks = appendOldSkuRemark(nextRemarks, old);
        }
        purChanged = true;
      }
      if ((p.category || '') !== linkedInv.category && (!p.category || p.category.toLowerCase() === 'mixed stock')) {
        nextCategory = linkedInv.category;
        purChanged = true;
      }
      if (!nextColour.trim() && linkedInv.colour) {
        nextColour = linkedInv.colour;
        purChanged = true;
      }
      if (!nextShape.trim() && linkedInv.shape) {
        nextShape = linkedInv.shape;
        purChanged = true;
      }
      if (!nextSize.trim() && linkedInv.size) {
        nextSize = linkedInv.size;
        purChanged = true;
      }
      if ((p.unit || '').trim().toLowerCase() === 'kg') {
        const aamNo = BATCH_AAM_ID_TO_NO.get(linkedInv.id);
        if (aamNo !== undefined) {
          const conv = resolveBatchAamUnitAndConversion({
            no: aamNo,
            name: p.name,
            qty: p.qty,
            rateRmb: p.centRmb,
          });
          nextUnit = conv.unit;
          if (conv.convertedFromKg) {
            nextQty = conv.qty;
            nextCentRmb = conv.rateRmb;
          }
        } else {
          nextUnit = 'Gram';
          nextQty = Number((p.qty * 1000).toFixed(3));
          nextCentRmb = Number((p.centRmb / 1000).toFixed(6));
        }
        purChanged = true;
      } else if (p.unit !== nextUnit) {
        purChanged = true;
      }
    } else {
      const mappedSku = oldToNewSkuMap.get((p.sku || '').toUpperCase());
      if (mappedSku) {
        nextRemarks = appendOldSkuRemark(nextRemarks, p.sku);
        nextSku = mappedSku;
        purChanged = true;
      }
      if ((p.unit || '').trim().toLowerCase() === 'kg') {
        nextUnit = 'Gram';
        nextQty = Number((p.qty * 1000).toFixed(3));
        nextCentRmb = Number((p.centRmb / 1000).toFixed(6));
        purChanged = true;
      } else if (p.unit !== nextUnit) {
        purChanged = true;
      }
    }

    if (purChanged) {
      const updatedPur: PurchaseRecord = {
        ...p,
        sku: nextSku,
        category: nextCategory,
        colour: nextColour,
        shape: nextShape,
        size: nextSize,
        unit: nextUnit,
        qty: nextQty,
        centRmb: nextCentRmb,
        remarks: nextRemarks,
      };
      updatedPurchases.push(updatedPur);
      return updatedPur;
    }
    return p;
  });

  // Master data updates: ensure units strictly ['Pcs', 'Gram'], ensure new categories exist, persist lastSkuNumber
  const prevCats = database.masterData?.categories || [];
  const catSet = new Set(prevCats.map((c) => c.trim().toLowerCase()));
  const nextCats = [...prevCats];
  for (const std of STANDARD_CATEGORIES) {
    if (!catSet.has(std.toLowerCase())) {
      nextCats.push(std);
      catSet.add(std.toLowerCase());
    }
  }
  const catsChanged = nextCats.length !== prevCats.length;
  const lastSkuChanged = (Number(database.masterData?.lastSkuNumber) || 0) < maxNaNum;

  // Compute exact report stats
  const sortedNums = nextInventory
    .map((it) => extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX))
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  const skuRange =
    sortedNums.length > 0
      ? `${NA_GEMS_SKU_PREFIX}-${String(sortedNums[0]).padStart(3, '0')} to ${NA_GEMS_SKU_PREFIX}-${String(sortedNums[sortedNums.length - 1]).padStart(3, '0')}`
      : 'None';

  const remainingMixedItems = nextInventory
    .filter((it) => (it.category || '').trim().toLowerCase() === 'mixed stock' || !(it.category || '').trim())
    .map((it) => ({ sku: it.sku, name: it.name, batch: it.batch || '' }));

  const pcsCount = nextInventory.filter((it) => it.unit === 'Pcs').length;
  const gramCount = nextInventory.filter((it) => it.unit === 'Gram').length;
  const kgRemaining = nextInventory.filter((it) => (it.unit || '').trim().toLowerCase() === 'kg').length;

  const ambiguousUnitItems: CleanupReport['ambiguousUnitItems'] = [];
  for (const it of nextInventory) {
    const aamNo = BATCH_AAM_ID_TO_NO.get(it.id);
    if (aamNo !== undefined && BATCH_AAM_AMBIGUOUS_NOS.has(aamNo)) {
      let reason = 'Unclear sheet unit';
      if (aamNo === 49 || aamNo === 50) reason = 'Packet label (2PKT/3PKT) in name — kept as Gram';
      else if (aamNo === 118 || aamNo === 130 || aamNo === 131 || aamNo === 132)
        reason = 'Per-piece label with decimal qty from 43.93% sheet split — kept as Pcs';
      else if (aamNo === 144 || aamNo === 145)
        reason = 'Casting item (similar to Batch IM #43 Faisalabadi Casting Italian = Gram) — kept as Gram';
      else if (aamNo === 148)
        reason = 'Rate 2.64 RMB matches Batch IM #36 Belgium Cut Black Angoothi (Piece @ 2.59), but name has no Ring/Angoothi — kept as Gram';
      else if (aamNo === 129 || aamNo === 146 || aamNo === 147)
        reason = 'Could be sold by weight or piece — kept as Gram';
      ambiguousUnitItems.push({
        sku: it.sku,
        name: it.name,
        unit: normalizeUnitLabel(it.unit),
        qty: it.inHand,
        rateRmb: it.centRmb,
        reason,
      });
    }
  }

  const report: CleanupReport = {
    skuRange,
    totalItems: nextInventory.length,
    renamedCodesCount,
    mixedStockBefore,
    movedOutOfMixed,
    remainingMixedCount: remainingMixedItems.length,
    remainingMixedItems,
    pcsCount,
    gramCount,
    kgRemaining,
    convertedKgToGramCount,
    attributesFilledCount,
    ambiguousUnitItems,
  };

  const changed =
    updatedInventory.length > 0 ||
    updatedPurchases.length > 0 ||
    unitsNeedFix ||
    catsChanged ||
    lastSkuChanged;

  if (!changed) {
    return { db: database, changed: false, updatedInventory: [], updatedPurchases: [], report };
  }

  return {
    db: {
      ...database,
      masterData: {
        ...database.masterData,
        units: [...STANDARD_UNITS],
        categories: nextCats,
        lastSkuNumber: maxNaNum,
      },
      inventory: nextInventory,
      purchases: nextPurchases,
    },
    changed: true,
    updatedInventory,
    updatedPurchases,
    report,
  };
}

/**
 * Helper to avoid unused-import complaints and let Batch IM keep clean remarks.
 */
export function isBatchImOrAamId(id: string): boolean {
  return id.startsWith('inv_na_aam_') || id.startsWith('inv_na_im_');
}

export { NA_GEMS_BATCH_AAM, NA_GEMS_BATCH_IM };
