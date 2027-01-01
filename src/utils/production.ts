import type {
  ABMSDatabase,
  InventoryItem,
  KarigarPaymentRecord,
  KarigarRecord,
  MakingRateMode,
  PaymentMethod,
  ProductionLossRecord,
  ProductionMakingRateHistoryEntry,
  ProductionMaterialLine,
  ProductionOrder,
  ProductionReceiveLineDelta,
  ProductionReceiveRecord,
} from '../types/abms';
import { generateNextSku } from './calculations';
import { formatDateDDMMYYYY } from './dateUtils';
import {
  extractSkuNumber,
  NA_GEMS_SKU_PREFIX,
  normalizeUnitLabel,
} from './naGemsInventoryCleanup';

export const PRODUCTION_MAZ_PRESETS = [55, 60, 100, 400, 1000] as const;

export function roundMoney(n: number): number {
  return Number((Number(n) || 0).toFixed(2));
}

export function roundQty(n: number): number {
  return Number((Number(n) || 0).toFixed(4));
}

export function extractProductionNumber(prodNo?: string): number {
  const m = /^PRD-(\d+)$/i.exec((prodNo || '').trim());
  return m ? Number(m[1]) : 0;
}

export function generateNextProductionNo(orders: readonly ProductionOrder[]): string {
  let max = 0;
  for (const o of orders) {
    const n = extractProductionNumber(o.prodNo);
    if (n > max) max = n;
  }
  return `PRD-${String(max + 1).padStart(3, '0')}`;
}

export function isDanaItem(item: Pick<InventoryItem, 'name' | 'category'>): boolean {
  return (
    (item.category || '').trim().toLowerCase() === 'dana' ||
    /\bdana\b/i.test(item.name || '')
  );
}

/**
 * Returns default PKR rate per stock unit (`Gram` or `Pcs`) from inventory.
 * Prefers recorded `costPerGramPkr`; otherwise converts `centRmb * rmbRate`.
 */
export function getDefaultStockRatePkr(item: InventoryItem, rmbRate: number): number {
  if (typeof item.costPerGramPkr === 'number' && item.costPerGramPkr > 0) {
    return roundMoney(item.costPerGramPkr);
  }
  const safeRmb = Number(rmbRate) > 0 ? Number(rmbRate) : 43;
  if (typeof item.centRmb === 'number' && item.centRmb > 0) {
    return roundMoney(item.centRmb * safeRmb);
  }
  return 0;
}

/**
 * Parses Production metadata stored cleanly inside `InventoryItem.remarks` so it syncs
 * natively to Firestore within the existing `ALLOWED_INVENTORY_FIRESTORE_KEYS` allowlist.
 */
export function parseRingProductionMeta(remarks?: string): {
  prodNo?: string;
  karigar?: string;
  mazdoriPerRing?: number;
  costPerRing?: number;
} {
  const text = remarks || '';
  const prodMatch = /Production:\s*(PRD-\d+)/i.exec(text);
  const karigarMatch = /Karigar:\s*([^|]+)/i.exec(text);
  const mazMatch = /Mazdori:\s*Rs\s*([\d.]+)/i.exec(text);
  const costMatch = /Cost:\s*Rs\s*([\d.]+)/i.exec(text);
  return {
    prodNo: prodMatch ? prodMatch[1].trim() : undefined,
    karigar: karigarMatch ? karigarMatch[1].trim() : undefined,
    mazdoriPerRing: mazMatch ? Number(mazMatch[1]) : undefined,
    costPerRing: costMatch ? Number(costMatch[1]) : undefined,
  };
}

export function buildRingProductionRemark(params: {
  prodNo: string;
  karigarName: string;
  maalSummary: string;
  danaQty: number;
  mazdoriPerRing: number;
  costPerRing: number;
}): string {
  return [
    `Production: ${params.prodNo}`,
    `Karigar: ${params.karigarName}`,
    `Maal: ${params.maalSummary}`,
    `Dana: ${params.danaQty} Pcs`,
    `Mazdori: Rs ${roundMoney(params.mazdoriPerRing)}`,
    `Cost: Rs ${roundMoney(params.costPerRing)}`,
  ].join(' | ');
}

export interface IssueMaterialInput {
  itemId: string;
  issuedQty: number;
  ratePerUnit: number;
  isDana: boolean;
}

export function formatMakingRateLabel(mode: MakingRateMode, value: number): string {
  const amt = roundMoney(value).toLocaleString('en-US');
  if (mode === 'per_gram') return `Rs ${amt} / Gram`;
  if (mode === 'total') return `Rs ${amt} Total`;
  return `Rs ${amt} / Piece`;
}

export function computeMakingAmount(params: {
  mode: MakingRateMode;
  rateValue: number;
  ringsProduced: number;
  receivedWeightGrams: number;
  totalIssuedPieces?: number;
  alreadyAccruedMaking?: number;
}): number {
  const rate = Math.max(0, Number(params.rateValue) || 0);
  const pcs = Math.max(0, Number(params.ringsProduced) || 0);
  const wt = Math.max(0, Number(params.receivedWeightGrams) || 0);
  if (params.mode === 'per_gram') {
    return roundMoney(wt * rate);
  }
  if (params.mode === 'total') {
    const issued = Number(params.totalIssuedPieces) || 0;
    const prev = Math.max(0, Number(params.alreadyAccruedMaking) || 0);
    if (issued > 0 && pcs > 0) {
      const share = roundMoney((pcs / issued) * rate);
      return roundMoney(Math.max(0, Math.min(rate - prev, share)));
    }
    return roundMoney(Math.max(0, rate - prev));
  }
  return roundMoney(pcs * rate);
}

export interface ProductionOrderSummary {
  isTracked: boolean;
  issuedPieces: number;
  issuedWeightGrams: number;
  receivedPieces: number;
  receivedWeightGrams: number;
  lostPieces: number;
  lostWeightGrams: number;
  damagePieces: number;
  damageWeightGrams: number;
  totalLossPieces: number;
  totalLossWeightGrams: number;
  remainingPieces: number;
  remainingWeightGrams: number;
  baseMaterialOnlyPkr: number;
  danaCostPkr: number;
  totalMaterialCostPkr: number;
  totalMakingPkr: number;
  extraLossPkr: number;
  totalCostPkr: number;
  perRingCostPkr: number;
  hypotheticalWithoutLossPerRingPkr: number;
  lossImpactPerRingPkr: number;
  pendingCostNote: string;
}

/**
 * Computes complete Pieces + Weight balance and exact per-Ring cost breakdown for an order.
 * Formula:
 *   Total Cost = Material Cost + Dana Cost + Total Making + Extra Lost/Damage Loss
 *   Per Ring Cost = Total Cost / Good Received Pieces
 * When order is Pending, includes a clear note that cost may change once complete.
 */
export function computeProductionSummary(order: ProductionOrder): ProductionOrderSummary {
  const issuedPieces = roundQty(Math.max(0, Number(order.issuedPieces) || 0));
  const issuedWeightGrams = roundQty(Math.max(0, Number(order.issuedWeightGrams) || 0));
  const isTracked = issuedPieces > 0 || issuedWeightGrams > 0;

  let receivedPieces = 0;
  let receivedWeightGrams = 0;
  let baseMaterialOnlyPkr = 0;
  let danaCostPkr = 0;
  let totalMakingPkr = 0;
  for (const r of order.receives || []) {
    receivedPieces = roundQty(receivedPieces + (Number(r.ringsProduced) || 0));
    receivedWeightGrams = roundQty(receivedWeightGrams + (Number(r.receivedWeightGrams) || 0));
    baseMaterialOnlyPkr = roundMoney(baseMaterialOnlyPkr + (Number(r.materialCostPkr) || 0));
    danaCostPkr = roundMoney(danaCostPkr + (Number(r.danaCostPkr) || 0));
    totalMakingPkr = roundMoney(totalMakingPkr + (Number(r.mazdoriTotalPkr) || 0));
  }

  // Fallback to issued net material value before first receive so live cost preview works
  if ((order.receives || []).length === 0) {
    for (const m of order.materials || []) {
      const netQty = roundQty(Math.max(0, m.issuedQty - m.returnedQty));
      const cost = roundMoney(netQty * (Number(m.ratePerUnit) || 0));
      if (m.isDana) {
        danaCostPkr = roundMoney(danaCostPkr + cost);
      } else {
        baseMaterialOnlyPkr = roundMoney(baseMaterialOnlyPkr + cost);
      }
    }
  }

  let lostPieces = 0;
  let lostWeightGrams = 0;
  let damagePieces = 0;
  let damageWeightGrams = 0;
  let extraLossPkr = 0;
  for (const l of order.losses || []) {
    const p = Math.max(0, Number(l.pieces) || 0);
    const w = Math.max(0, Number(l.weightGrams) || 0);
    extraLossPkr = roundMoney(extraLossPkr + Math.max(0, Number(l.lossAmountPkr) || 0));
    if (l.kind === 'lost') {
      lostPieces = roundQty(lostPieces + p);
      lostWeightGrams = roundQty(lostWeightGrams + w);
    } else {
      damagePieces = roundQty(damagePieces + p);
      damageWeightGrams = roundQty(damageWeightGrams + w);
    }
  }

  const totalLossPieces = roundQty(lostPieces + damagePieces);
  const totalLossWeightGrams = roundQty(lostWeightGrams + damageWeightGrams);
  const remainingPieces = roundQty(Math.max(0, issuedPieces - receivedPieces - totalLossPieces));
  const remainingWeightGrams = roundQty(
    Math.max(0, issuedWeightGrams - receivedWeightGrams - totalLossWeightGrams),
  );
  const totalMaterialCostPkr = roundMoney(baseMaterialOnlyPkr + danaCostPkr);
  const totalCostPkr = roundMoney(totalMaterialCostPkr + totalMakingPkr + extraLossPkr);
  const perRingCostPkr = receivedPieces > 0 ? roundMoney(totalCostPkr / receivedPieces) : 0;

  const costBeforeExtraLoss = roundMoney(totalMaterialCostPkr + totalMakingPkr);
  const totalPiecesIfNoLoss = roundQty(receivedPieces + totalLossPieces);
  const hypotheticalWithoutLossPerRingPkr =
    totalPiecesIfNoLoss > 0 ? roundMoney(costBeforeExtraLoss / totalPiecesIfNoLoss) : perRingCostPkr;
  const lossImpactPerRingPkr =
    receivedPieces > 0 && (totalLossPieces > 0 || extraLossPkr > 0)
      ? roundMoney(Math.max(0, perRingCostPkr - hypotheticalWithoutLossPerRingPkr))
      : 0;

  const pendingCostNote =
    order.status === 'Pending'
      ? 'Ye abhi ki cost hai, production complete honay par badal sakti hai.'
      : '';

  return {
    isTracked,
    issuedPieces,
    issuedWeightGrams,
    receivedPieces,
    receivedWeightGrams,
    lostPieces,
    lostWeightGrams,
    damagePieces,
    damageWeightGrams,
    totalLossPieces,
    totalLossWeightGrams,
    remainingPieces,
    remainingWeightGrams,
    baseMaterialOnlyPkr,
    danaCostPkr,
    totalMaterialCostPkr,
    totalMakingPkr,
    extraLossPkr,
    totalCostPkr,
    perRingCostPkr,
    hypotheticalWithoutLossPerRingPkr,
    lossImpactPerRingPkr,
    pendingCostNote,
  };
}

export interface CreateProductionOrderParams {
  date?: string;
  karigarId?: string;
  karigarName: string;
  karigarPhone?: string;
  ringDesignName: string;
  batch?: string;
  issuedPieces?: number;
  issuedWeightGrams?: number;
  makingRateMode?: MakingRateMode;
  makingRateValue?: number;
  materials: IssueMaterialInput[];
  notes?: string;
}

export interface CreateProductionOrderResult {
  db: ABMSDatabase;
  order: ProductionOrder;
  karigar: KarigarRecord;
  isNewKarigar: boolean;
  updatedInventory: InventoryItem[];
}

/**
 * Step 1: Issues one or more materials (`Gram` or `Pcs`) from Inventory to a Karigar.
 * - Deducts stock immediately (marked as Production, NEVER as a Sale).
 * - Blocks if stock is insufficient (never allows negative inventory).
 */
export function applyCreateProductionOrder(
  database: ABMSDatabase,
  params: CreateProductionOrderParams,
): CreateProductionOrderResult {
  const cleanKarigarName = params.karigarName.trim();
  const cleanDesignName = params.ringDesignName.trim();
  if (!cleanKarigarName) {
    throw new Error('Karigar ka naam zaroori hai.');
  }
  if (!cleanDesignName) {
    throw new Error('Ring ka naam / design zaroori hai.');
  }
  if (!params.materials || params.materials.length === 0) {
    throw new Error('Kam az kam ek maal (item) select karein.');
  }

  // Aggregate requested qty per itemId so duplicate rows can't bypass stock limit
  const requestedByItem = new Map<string, number>();
  for (const m of params.materials) {
    if (!m.itemId) throw new Error('Maal ka item select karein.');
    const q = Number(m.issuedQty) || 0;
    if (q <= 0) throw new Error('Maal ki quantity 0 se zyada honi chahiye.');
    requestedByItem.set(m.itemId, roundQty((requestedByItem.get(m.itemId) || 0) + q));
  }

  for (const [itemId, totalReq] of requestedByItem.entries()) {
    const it = database.inventory.find((x) => x.id === itemId);
    if (!it) throw new Error('Selected item inventory me nahi mila.');
    if (totalReq > (Number(it.inHand) || 0) + 0.00001) {
      throw new Error(
        `Stock kam hai: "${it.name}" (${it.sku}) me sirf ${it.inHand} ${normalizeUnitLabel(it.unit)} mojood hai, aap ${totalReq} de rahe hain.`,
      );
    }
  }

  const today = params.date?.trim() || formatDateDDMMYYYY();
  const nowMs = Date.now();
  const existingOrders = database.productionOrders || [];
  const prodNo = generateNextProductionNo(existingOrders);

  // Resolve or create Karigar
  const existingKarigars = database.karigars || [];
  let karigar =
    (params.karigarId && existingKarigars.find((k) => k.id === params.karigarId)) ||
    existingKarigars.find((k) => k.name.trim().toLowerCase() === cleanKarigarName.toLowerCase());
  let isNewKarigar = false;
  if (!karigar) {
    isNewKarigar = true;
    karigar = {
      id: `kar_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanKarigarName,
      phone: params.karigarPhone?.trim() || '',
      createdAt: today,
    };
  }

  const updatedInventory: InventoryItem[] = [];
  const nextInventory = database.inventory.map((it) => {
    const deduct = requestedByItem.get(it.id);
    if (!deduct) return it;
    const nextInHand = roundQty(Math.max(0, (Number(it.inHand) || 0) - deduct));
    const tag = `Production me gaya: ${prodNo} (${deduct} ${normalizeUnitLabel(it.unit)})`;
    const nextItem: InventoryItem = {
      ...it,
      inHand: nextInHand,
      updatedAt: today,
      remarks: it.remarks ? `${it.remarks} | ${tag}` : tag,
    };
    updatedInventory.push(nextItem);
    return nextItem;
  });

  const materialLines: ProductionMaterialLine[] = params.materials.map((m, idx) => {
    const it = database.inventory.find((x) => x.id === m.itemId)!;
    const unit = normalizeUnitLabel(it.unit);
    return {
      id: `pml_${nowMs}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      itemId: it.id,
      sku: it.sku,
      name: it.name,
      category: it.category,
      unit,
      issuedQty: roundQty(Number(m.issuedQty) || 0),
      ratePerUnit: Math.max(0, Number(m.ratePerUnit) || 0),
      isDana: Boolean(m.isDana),
      returnedQty: 0,
      wastageQty: 0,
    };
  });

  const issuedPieces =
    params.issuedPieces !== undefined ? roundQty(Math.max(0, Number(params.issuedPieces) || 0)) : undefined;
  const issuedWeightGrams =
    params.issuedWeightGrams !== undefined
      ? roundQty(Math.max(0, Number(params.issuedWeightGrams) || 0))
      : undefined;
  const makingRateMode: MakingRateMode = params.makingRateMode || 'per_piece';
  const makingRateValue =
    params.makingRateValue !== undefined
      ? roundMoney(Math.max(0, Number(params.makingRateValue) || 0))
      : undefined;
  const makingRateHistory: ProductionMakingRateHistoryEntry[] =
    makingRateValue !== undefined && makingRateValue > 0
      ? [
          {
            id: `mrh_${nowMs}`,
            rateMode: makingRateMode,
            rateValue: makingRateValue,
            changedAt: today,
            note: 'Shuru ka making rate',
          },
        ]
      : [];

  const order: ProductionOrder = {
    id: `prd_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    prodNo,
    date: today,
    karigarId: karigar.id,
    karigarName: karigar.name,
    ringDesignName: cleanDesignName,
    status: 'Pending',
    ...(issuedPieces !== undefined ? { issuedPieces } : {}),
    ...(issuedWeightGrams !== undefined ? { issuedWeightGrams } : {}),
    ...(makingRateValue !== undefined ? { makingRateMode, makingRateValue, makingRateHistory } : {}),
    materials: materialLines,
    receives: [],
    losses: [],
    totalRingsProduced: 0,
    totalMazdoriPkr: 0,
    lastMazdoriPerRing: makingRateMode === 'per_piece' && makingRateValue ? makingRateValue : 0,
    lastCostPerRingPkr: 0,
    outputBatch: params.batch?.trim() || prodNo,
    notes: params.notes?.trim() || '',
    createdAtMs: nowMs,
    updatedAt: today,
  };

  return {
    db: {
      ...database,
      karigars: isNewKarigar ? [karigar, ...existingKarigars] : existingKarigars,
      inventory: nextInventory,
      productionOrders: [order, ...existingOrders],
    },
    order,
    karigar,
    isNewKarigar,
    updatedInventory,
  };
}

export interface ReceiveCostPreviewInput {
  ringsProduced: number;
  receivedWeightGrams?: number;
  mazdoriPerRing: number;
  makingRateMode?: MakingRateMode;
  makingRateValue?: number;
  danaPerRing: number;
  danaRateOverride?: number;
  returnedByLine: Record<string, number>;
  wastageByLine: Record<string, number>;
}

export interface ReceiveCostPreviewResult {
  valid: boolean;
  error?: string;
  ringsProduced: number;
  mazdoriPerRing: number;
  danaPerRing: number;
  danaRateUsed: number;
  totalDanaQtyUsed: number;
  materialCostPkr: number;
  danaCostPkr: number;
  mazdoriTotalPkr: number;
  wastageCostPkr: number;
  returnedValuePkr: number;
  totalCostPkr: number;
  costPerRingPkr: number;
  lineBreakdown: {
    lineId: string;
    sku: string;
    name: string;
    unit: 'Pcs' | 'Gram';
    isDana: boolean;
    issuedQty: number;
    prevReturned: number;
    prevWastage: number;
    returnNow: number;
    wastageNow: number;
    remainingAfter: number;
    netUsedCost: number;
  }[];
}

/**
 * Step 3: Live, transparent cost calculator for Production Receive.
 * Formula:
 * - Material Cost = net non-dana `(issued - returned) * rate` (wastage stays IN cost, returned subtracted!)
 * - Dana Cost = `ringsProduced * danaPerRing * danaRateUsed`
 * - Mazdori = `ringsProduced * mazdoriPerRing`
 * - Total Kharcha = Material Cost + Dana Cost + Mazdori
 * - Ek Ring ki Cost = Total Kharcha / ringsProduced
 *
 * Across partial receives, subtracts prior receives' material cost so nothing is double-counted.
 */
export function computeReceiveCostPreview(
  order: ProductionOrder,
  input: ReceiveCostPreviewInput,
): ReceiveCostPreviewResult {
  const ringsProduced = Number(input.ringsProduced) || 0;
  const mazdoriPerRing = Math.max(0, Number(input.mazdoriPerRing) || 0);
  const danaPerRing = Math.max(0, Number(input.danaPerRing) || 0);

  const priorMaterialCost = roundMoney(
    order.receives.reduce((sum, r) => sum + (Number(r.materialCostPkr) || 0), 0),
  );

  // Determine dana rate from issued Dana line (or explicit override)
  const danaLine = order.materials.find((l) => l.isDana);
  const danaRateUsed =
    typeof input.danaRateOverride === 'number' && input.danaRateOverride >= 0
      ? input.danaRateOverride
      : danaLine
      ? danaLine.ratePerUnit
      : 0;

  let cumulativeNonDanaCost = 0;
  let returnedValuePkr = 0;
  let wastageCostPkr = 0;
  let validationError = '';

  const lineBreakdown = order.materials.map((line) => {
    const prevReturned = roundQty(line.returnedQty || 0);
    const prevWastage = roundQty(line.wastageQty || 0);
    const availableWithKarigar = roundQty(Math.max(0, line.issuedQty - prevReturned - prevWastage));
    const returnNow = roundQty(Math.max(0, Number(input.returnedByLine[line.id]) || 0));
    const wastageNow = roundQty(Math.max(0, Number(input.wastageByLine[line.id]) || 0));

    if (!validationError && returnNow + wastageNow > availableWithKarigar + 0.0001) {
      validationError = `${line.name} (${line.sku}): karigar ke pas sirf ${availableWithKarigar} ${line.unit} baqi hai, aap wapis + wastage ${roundQty(returnNow + wastageNow)} dal rahe hain.`;
    }

    const totalReturned = roundQty(prevReturned + returnNow);
    const remainingAfter = roundQty(Math.max(0, availableWithKarigar - returnNow - wastageNow));
    // Returned unused material is deducted from cost; wastage stays IN cost!
    const effectiveUsedQty = roundQty(Math.max(0, line.issuedQty - totalReturned));
    const netUsedCost = roundMoney(effectiveUsedQty * line.ratePerUnit);

    returnedValuePkr = roundMoney(returnedValuePkr + returnNow * line.ratePerUnit);
    wastageCostPkr = roundMoney(wastageCostPkr + wastageNow * line.ratePerUnit);

    if (!line.isDana) {
      cumulativeNonDanaCost = roundMoney(cumulativeNonDanaCost + netUsedCost);
    }

    return {
      lineId: line.id,
      sku: line.sku,
      name: line.name,
      unit: line.unit,
      isDana: line.isDana,
      issuedQty: line.issuedQty,
      prevReturned,
      prevWastage,
      returnNow,
      wastageNow,
      remainingAfter,
      netUsedCost,
    };
  });

  if (ringsProduced <= 0 && !validationError) {
    validationError = 'Bani hui ring ki tadaad 0 se zyada honi chahiye.';
  }

  const receivedWeightGrams = roundQty(Math.max(0, Number(input.receivedWeightGrams) || 0));
  const summaryNow = computeProductionSummary(order);
  if (summaryNow.isTracked && !validationError) {
    if (summaryNow.issuedPieces > 0 && ringsProduced > summaryNow.remainingPieces + 0.0001) {
      validationError = `Diye hue Pieces se zyada nahi dal sakte! Baqi Pieces: ${summaryNow.remainingPieces}, aap ${ringsProduced} dal rahe hain.`;
    } else if (
      summaryNow.issuedWeightGrams > 0 &&
      receivedWeightGrams <= 0
    ) {
      validationError = 'Received Weight (Gram) likhna zaroori hai.';
    } else if (
      summaryNow.issuedWeightGrams > 0 &&
      receivedWeightGrams > summaryNow.remainingWeightGrams + 0.0001
    ) {
      validationError = `Diye hue Weight se zyada nahi dal sakte! Baqi Weight: ${summaryNow.remainingWeightGrams} Gram, aap ${receivedWeightGrams} Gram dal rahe hain.`;
    }
  }

  const materialCostPkr = roundMoney(Math.max(0, cumulativeNonDanaCost - priorMaterialCost));
  const totalDanaQtyUsed = roundQty(ringsProduced * danaPerRing);
  const danaCostPkr = roundMoney(totalDanaQtyUsed * danaRateUsed);
  const effectiveMode: MakingRateMode = input.makingRateMode || order.makingRateMode || 'per_piece';
  const effectiveRateValue =
    input.makingRateValue !== undefined
      ? Math.max(0, Number(input.makingRateValue) || 0)
      : order.makingRateValue !== undefined && !input.mazdoriPerRing
      ? Math.max(0, Number(order.makingRateValue) || 0)
      : mazdoriPerRing;
  const alreadyAccruedMaking = roundMoney(
    (order.receives || []).reduce((sum, r) => sum + (Number(r.mazdoriTotalPkr) || 0), 0),
  );
  const mazdoriTotalPkr =
    effectiveMode === 'per_piece'
      ? roundMoney(ringsProduced * effectiveRateValue)
      : computeMakingAmount({
          mode: effectiveMode,
          rateValue: effectiveRateValue,
          ringsProduced,
          receivedWeightGrams,
          totalIssuedPieces: summaryNow.issuedPieces || undefined,
          alreadyAccruedMaking,
        });
  const effectiveMazdoriPerRing =
    ringsProduced > 0 ? roundMoney(mazdoriTotalPkr / ringsProduced) : effectiveRateValue;
  const totalCostPkr = roundMoney(materialCostPkr + danaCostPkr + mazdoriTotalPkr);
  const costPerRingPkr = ringsProduced > 0 ? roundMoney(totalCostPkr / ringsProduced) : 0;

  return {
    valid: !validationError,
    error: validationError || undefined,
    ringsProduced,
    mazdoriPerRing: effectiveMazdoriPerRing,
    danaPerRing,
    danaRateUsed,
    totalDanaQtyUsed,
    materialCostPkr,
    danaCostPkr,
    mazdoriTotalPkr,
    wastageCostPkr,
    returnedValuePkr,
    totalCostPkr,
    costPerRingPkr,
    lineBreakdown,
  };
}

/**
 * Finds an existing Angoothi inventory item with matching Name + Mazdori + Cost per ring.
 * Ensures e.g. 55 mazdori ring and 1000 mazdori ring NEVER merge together!
 */
export function findMatchingProducedRing(
  inventory: readonly InventoryItem[],
  ringDesignName: string,
  mazdoriPerRing: number,
  costPerRingPkr: number,
): InventoryItem | undefined {
  const cleanName = ringDesignName.trim().replace(/\s+/g, ' ').toLowerCase();
  return inventory.find((it) => {
    const cat = (it.category || '').trim().toLowerCase();
    if (cat !== 'ring' && cat !== 'angoothi') return false;
    const itName = (it.name || '').trim().replace(/\s+/g, ' ').toLowerCase();
    if (itName !== cleanName) return false;
    const meta = parseRingProductionMeta(it.remarks);
    if (meta.mazdoriPerRing === undefined || meta.costPerRing === undefined) return false;
    return (
      Math.abs(meta.mazdoriPerRing - roundMoney(mazdoriPerRing)) < 0.01 &&
      Math.abs(meta.costPerRing - roundMoney(costPerRingPkr)) < 0.01
    );
  });
}

export interface ReceiveProductionParams {
  orderId: string;
  date?: string;
  ringsProduced: number;
  receivedWeightGrams?: number;
  mazdoriPerRing: number;
  makingRateMode?: MakingRateMode;
  makingRateValue?: number;
  danaPerRing: number;
  danaRateOverride?: number;
  returnedByLine: Record<string, number>;
  wastageByLine: Record<string, number>;
  keepPending?: boolean;
  notes?: string;
}

export interface ReceiveProductionResult {
  db: ABMSDatabase;
  order: ProductionOrder;
  receiveRecord: ProductionReceiveRecord;
  ringItem: InventoryItem;
  mergedIntoExisting: boolean;
  updatedInventory: InventoryItem[];
}

/**
 * Step 2 & Step 4: Receives finished rings from Karigar, returns unused material to stock,
 * keeps wastage out of stock (inside cost), adds/merges finished Angoothi into Inventory
 * separated strictly by (Ring Name + Mazdori + Cost), and credits Karigar's mazdori payable!
 */
export function applyReceiveProduction(
  database: ABMSDatabase,
  params: ReceiveProductionParams,
): ReceiveProductionResult {
  const order = (database.productionOrders || []).find((o) => o.id === params.orderId);
  if (!order) throw new Error('Production order nahi mila.');

  const preview = computeReceiveCostPreview(order, {
    ringsProduced: params.ringsProduced,
    receivedWeightGrams: params.receivedWeightGrams,
    mazdoriPerRing: params.mazdoriPerRing,
    makingRateMode: params.makingRateMode,
    makingRateValue: params.makingRateValue,
    danaPerRing: params.danaPerRing,
    danaRateOverride: params.danaRateOverride,
    returnedByLine: params.returnedByLine,
    wastageByLine: params.wastageByLine,
  });

  if (!preview.valid) {
    throw new Error(preview.error || 'Production receive data sahi nahi hai.');
  }
  const receivedWeightGrams = roundQty(Math.max(0, Number(params.receivedWeightGrams) || 0));
  const usedMakingMode: MakingRateMode = params.makingRateMode || order.makingRateMode || 'per_piece';
  const usedMakingRateValue =
    params.makingRateValue !== undefined
      ? roundMoney(Math.max(0, Number(params.makingRateValue) || 0))
      : order.makingRateValue !== undefined && !params.mazdoriPerRing
      ? roundMoney(Math.max(0, Number(order.makingRateValue) || 0))
      : roundMoney(Math.max(0, Number(params.mazdoriPerRing) || 0));

  const today = params.date?.trim() || formatDateDDMMYYYY();
  const nowMs = Date.now();
  const rmbRate = Number(database.settings?.rmbRate) > 0 ? database.settings.rmbRate : 43;

  // Build return & wastage maps for inventory restoration
  const returnQtyByItemId = new Map<string, number>();
  const returnedLines: ProductionReceiveLineDelta[] = [];
  const wastageLines: ProductionReceiveLineDelta[] = [];

  const nextMaterials: ProductionMaterialLine[] = order.materials.map((line) => {
    const bd = preview.lineBreakdown.find((b) => b.lineId === line.id)!;
    if (bd.returnNow > 0) {
      returnQtyByItemId.set(
        line.itemId,
        roundQty((returnQtyByItemId.get(line.itemId) || 0) + bd.returnNow),
      );
      returnedLines.push({
        lineId: line.id,
        itemId: line.itemId,
        sku: line.sku,
        qty: bd.returnNow,
      });
    }
    if (bd.wastageNow > 0) {
      wastageLines.push({
        lineId: line.id,
        itemId: line.itemId,
        sku: line.sku,
        qty: bd.wastageNow,
      });
    }
    return {
      ...line,
      returnedQty: roundQty(line.returnedQty + bd.returnNow),
      wastageQty: roundQty(line.wastageQty + bd.wastageNow),
    };
  });

  const updatedInventory: InventoryItem[] = [];
  const inventoryAfterReturn = database.inventory.map((it) => {
    const ret = returnQtyByItemId.get(it.id);
    if (!ret) return it;
    const nextItem: InventoryItem = {
      ...it,
      inHand: roundQty((Number(it.inHand) || 0) + ret),
      updatedAt: today,
    };
    updatedInventory.push(nextItem);
    return nextItem;
  });

  // For tracked partial receives of the SAME order with same making rate, merge into that order's ring SKU
  // so 60 + 35 stays 1 clean stock line of 95 Pcs (cost recalculates on the combined SKU).
  const isTrackedOrder =
    (Number(order.issuedPieces) || 0) > 0 || (Number(order.issuedWeightGrams) || 0) > 0;
  const sameOrderRingReceive = isTrackedOrder
    ? order.receives.find(
        (r) =>
          !r.createdRingMerged &&
          r.createdRingItemId &&
          Math.abs((Number(r.mazdoriPerRing) || 0) - preview.mazdoriPerRing) < 0.01,
      )
    : undefined;
  const existingSameOrderRing = sameOrderRingReceive
    ? inventoryAfterReturn.find((it) => it.id === sameOrderRingReceive.createdRingItemId)
    : undefined;

  // Check if identical Ring + Mazdori + Cost already exists in Angoothi inventory
  const existingRing =
    existingSameOrderRing ||
    findMatchingProducedRing(
      inventoryAfterReturn,
      order.ringDesignName,
      preview.mazdoriPerRing,
      preview.costPerRingPkr,
    );

  const maalSummary = order.materials
    .filter((m) => !m.isDana)
    .map((m) => `${m.name} ${roundQty(m.issuedQty - m.returnedQty - (Number(params.returnedByLine[m.id]) || 0))}${m.unit === 'Gram' ? 'g' : 'pcs'}`)
    .join(', ') || 'None';

  const outputBatch = `${order.prodNo}-M${Math.round(preview.mazdoriPerRing)}`;
  let ringItem: InventoryItem;
  let mergedIntoExisting = false;
  let nextInventory: InventoryItem[];
  let nextLastSku = Number(database.masterData?.lastSkuNumber) || 0;

  if (existingRing) {
    mergedIntoExisting = true;
    const nextPieces = roundQty((Number(existingRing.inHand) || 0) + preview.ringsProduced);
    const nextWeight =
      receivedWeightGrams > 0 || (existingRing.totalWeightGrams || 0) > 0
        ? roundQty((Number(existingRing.totalWeightGrams) || 0) + receivedWeightGrams)
        : undefined;
    ringItem = {
      ...existingRing,
      inHand: nextPieces,
      ...(nextWeight !== undefined ? { pieces: nextPieces, totalWeightGrams: nextWeight } : {}),
      updatedAt: today,
    };
    updatedInventory.push(ringItem);
    nextInventory = inventoryAfterReturn.map((it) => (it.id === existingRing.id ? ringItem : it));
  } else {
    const newSku = generateNextSku(inventoryAfterReturn, {
      prefix: NA_GEMS_SKU_PREFIX,
      lastSkuNumber: nextLastSku,
    });
    const skuNum = extractSkuNumber(newSku, NA_GEMS_SKU_PREFIX);
    if (skuNum > nextLastSku) nextLastSku = skuNum;

    ringItem = {
      id: `inv_prd_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      sku: newSku,
      name: order.ringDesignName,
      category: 'Ring',
      subCategory: '',
      colour: '',
      size: '',
      shape: '',
      oneTp: '',
      unit: 'Pcs',
      batch: outputBatch,
      centRmb: Number((preview.costPerRingPkr / rmbRate).toFixed(6)),
      freight: 0,
      freightMode: 'By Sea',
      inHand: roundQty(preview.ringsProduced),
      ...(receivedWeightGrams > 0
        ? { pieces: roundQty(preview.ringsProduced), totalWeightGrams: receivedWeightGrams }
        : {}),
      salePricePkr: 0,
      supplier: order.karigarName,
      remarks: buildRingProductionRemark({
        prodNo: order.prodNo,
        karigarName: order.karigarName,
        maalSummary,
        danaQty: preview.totalDanaQtyUsed,
        mazdoriPerRing: preview.mazdoriPerRing,
        costPerRing: preview.costPerRingPkr,
      }),
      updatedAt: today,
      costPerGramPkr: preview.costPerRingPkr,
    };
    updatedInventory.push(ringItem);
    nextInventory = [ringItem, ...inventoryAfterReturn];
  }

  const receiveRecord: ProductionReceiveRecord = {
    id: `prcv_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    date: today,
    ringsProduced: preview.ringsProduced,
    ...(receivedWeightGrams > 0 ? { receivedWeightGrams } : {}),
    mazdoriPerRing: preview.mazdoriPerRing,
    makingRateMode: usedMakingMode,
    makingRateValue: usedMakingRateValue,
    danaPerRing: preview.danaPerRing,
    danaRateUsed: preview.danaRateUsed,
    totalDanaQtyUsed: preview.totalDanaQtyUsed,
    materialCostPkr: preview.materialCostPkr,
    danaCostPkr: preview.danaCostPkr,
    mazdoriTotalPkr: preview.mazdoriTotalPkr,
    totalCostPkr: preview.totalCostPkr,
    costPerRingPkr: preview.costPerRingPkr,
    returnedLines,
    wastageLines,
    createdRingSku: ringItem.sku,
    createdRingItemId: ringItem.id,
    createdRingMerged: mergedIntoExisting,
    createdRingBatch: ringItem.batch,
    notes: params.notes?.trim() || '',
    createdAtMs: nowMs,
  };

  const nextReceives = [...order.receives, receiveRecord];
  // Track rate change history if making rate changed
  const prevHistory = order.makingRateHistory || [];
  const rateChanged =
    order.makingRateValue !== undefined &&
    (order.makingRateMode !== usedMakingMode || order.makingRateValue !== usedMakingRateValue);
  const nextHistory: ProductionMakingRateHistoryEntry[] = rateChanged
    ? [
        ...prevHistory,
        {
          id: `mrh_${nowMs}_${Math.random().toString(36).slice(2, 5)}`,
          rateMode: usedMakingMode,
          rateValue: usedMakingRateValue,
          changedAt: today,
          note: `Receive (${receiveRecord.ringsProduced} Pcs) par rate update hua`,
        },
      ]
    : prevHistory;

  const tentativeOrder: ProductionOrder = {
    ...order,
    makingRateMode: usedMakingMode,
    makingRateValue: usedMakingRateValue,
    ...(nextHistory.length > 0 ? { makingRateHistory: nextHistory } : {}),
    materials: nextMaterials,
    receives: nextReceives,
    totalRingsProduced: roundQty(order.totalRingsProduced + preview.ringsProduced),
    totalMazdoriPkr: roundMoney(order.totalMazdoriPkr + preview.mazdoriTotalPkr),
    lastMazdoriPerRing: preview.mazdoriPerRing,
    lastCostPerRingPkr: preview.costPerRingPkr,
    outputBatch,
    updatedAt: today,
  };
  const nextSummary = computeProductionSummary(tentativeOrder);
  const autoComplete = nextSummary.isTracked
    ? (nextSummary.issuedPieces <= 0 || nextSummary.remainingPieces <= 0.0001) &&
      (nextSummary.issuedWeightGrams <= 0 || nextSummary.remainingWeightGrams <= 0.0001)
    : !params.keepPending;
  const nextStatus: ProductionOrder['status'] = autoComplete ? 'Completed' : 'Pending';
  const finalCostPerRing =
    nextSummary.isTracked && nextSummary.perRingCostPkr > 0
      ? nextSummary.perRingCostPkr
      : preview.costPerRingPkr;

  const updatedOrder: ProductionOrder = {
    ...tentativeOrder,
    status: nextStatus,
    lastCostPerRingPkr: finalCostPerRing,
  };

  // Sync updated per-ring cost onto all rings produced by this tracked order (without double-counting)
  if (nextSummary.isTracked && finalCostPerRing > 0) {
    const ownedRingIds = new Set(
      nextReceives.filter((r) => !r.createdRingMerged && r.createdRingItemId).map((r) => r.createdRingItemId),
    );
    nextInventory = nextInventory.map((it) => {
      if (!ownedRingIds.has(it.id)) return it;
      const synced: InventoryItem = {
        ...it,
        costPerGramPkr: finalCostPerRing,
        centRmb: Number((finalCostPerRing / rmbRate).toFixed(6)),
      };
      if (it.id === ringItem.id) {
        ringItem = synced;
      }
      const idx = updatedInventory.findIndex((u) => u.id === it.id);
      if (idx >= 0) updatedInventory[idx] = synced;
      else updatedInventory.push(synced);
      return synced;
    });
  }

  const nextOrders = (database.productionOrders || []).map((o) =>
    o.id === order.id ? updatedOrder : o,
  );

  // Ensure Ring category is in masterData (without re-introducing Angoothi)
  const prevCats = database.masterData?.categories || [];
  const hasRing = prevCats.some((c) => c.trim().toLowerCase() === 'ring');

  return {
    db: {
      ...database,
      masterData: {
        ...database.masterData,
        categories: hasRing ? prevCats : [...prevCats, 'Ring'],
        lastSkuNumber: nextLastSku > 0 ? nextLastSku : database.masterData?.lastSkuNumber,
      },
      inventory: nextInventory,
      productionOrders: nextOrders,
    },
    order: updatedOrder,
    receiveRecord,
    ringItem,
    mergedIntoExisting,
    updatedInventory,
  };
}

export interface DeleteProductionResult {
  db: ABMSDatabase;
  updatedInventory: InventoryItem[];
  deletedInventoryIds: string[];
}

/**
 * Reverses a Production Order completely without double-adjusting:
 * - Restores unreturned material (`issuedQty - returnedQty`) back into stock.
 * - Deducts produced rings from the ring stock items (deletes SKU if created by this order & qty hits 0).
 * - Removes order (so Karigar mazdori balance drops automatically).
 * - Keeps `lastSkuNumber` monotonic so deleted codes are never reused.
 */
export function applyDeleteProductionOrder(
  database: ABMSDatabase,
  orderId: string,
): DeleteProductionResult {
  const order = (database.productionOrders || []).find((o) => o.id === orderId);
  if (!order) {
    return { db: database, updatedInventory: [], deletedInventoryIds: [] };
  }

  const today = formatDateDDMMYYYY();
  const restoreByItem = new Map<string, number>();
  for (const line of order.materials) {
    const netIssued = roundQty(Math.max(0, line.issuedQty - line.returnedQty));
    if (netIssued > 0) {
      restoreByItem.set(
        line.itemId,
        roundQty((restoreByItem.get(line.itemId) || 0) + netIssued),
      );
    }
  }

  const deductRingByItem = new Map<string, number>();
  const createdByThisOrder = new Set<string>();
  for (const rcv of order.receives) {
    if (rcv.createdRingItemId) {
      deductRingByItem.set(
        rcv.createdRingItemId,
        roundQty((deductRingByItem.get(rcv.createdRingItemId) || 0) + rcv.ringsProduced),
      );
      if (!rcv.createdRingMerged) {
        createdByThisOrder.add(rcv.createdRingItemId);
      }
    }
  }

  let maxSku = Number(database.masterData?.lastSkuNumber) || 0;
  for (const it of database.inventory) {
    const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
    if (n > maxSku) maxSku = n;
  }

  const updatedInventory: InventoryItem[] = [];
  const deletedInventoryIds: string[] = [];
  const nextInventory: InventoryItem[] = [];

  for (const it of database.inventory) {
    const restore = restoreByItem.get(it.id) || 0;
    const deductRing = deductRingByItem.get(it.id) || 0;
    if (restore === 0 && deductRing === 0) {
      nextInventory.push(it);
      continue;
    }
    const nextInHand = roundQty(Math.max(0, (Number(it.inHand) || 0) + restore - deductRing));
    if (createdByThisOrder.has(it.id) && nextInHand <= 0.0001) {
      deletedInventoryIds.push(it.id);
      const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
      if (n > maxSku) maxSku = n;
      continue;
    }
    const updatedItem: InventoryItem = {
      ...it,
      inHand: nextInHand,
      updatedAt: today,
    };
    updatedInventory.push(updatedItem);
    nextInventory.push(updatedItem);
  }

  return {
    db: {
      ...database,
      masterData: {
        ...database.masterData,
        lastSkuNumber: maxSku > 0 ? maxSku : database.masterData?.lastSkuNumber,
      },
      inventory: nextInventory,
      productionOrders: (database.productionOrders || []).filter((o) => o.id !== orderId),
    },
    updatedInventory,
    deletedInventoryIds,
  };
}

export interface EditProductionOrderParams {
  orderId: string;
  date?: string;
  karigarName?: string;
  ringDesignName?: string;
  notes?: string;
  status?: ProductionOrder['status'];
  updatedLineQtys?: Record<string, number>;
}

/**
 * Safely edits a Production Order (header info + optional issued material qty deltas).
 * Adjusts inventory strictly by the delta so stock never double-deducts or goes negative.
 */
export function applyEditProductionOrder(
  database: ABMSDatabase,
  params: EditProductionOrderParams,
): { db: ABMSDatabase; order: ProductionOrder; updatedInventory: InventoryItem[] } {
  const order = (database.productionOrders || []).find((o) => o.id === params.orderId);
  if (!order) throw new Error('Production order nahi mila.');

  const today = formatDateDDMMYYYY();
  const deltaByItemId = new Map<string, number>();

  const nextMaterials = order.materials.map((line) => {
    const rawNew = params.updatedLineQtys?.[line.id];
    if (rawNew === undefined) return line;
    const newQty = roundQty(Number(rawNew) || 0);
    if (newQty <= 0) throw new Error(`${line.name} ki quantity 0 se zyada honi chahiye.`);
    const minNeeded = roundQty(line.returnedQty + line.wastageQty);
    if (newQty < minNeeded) {
      throw new Error(`${line.name} ki quantity ${minNeeded} ${line.unit} se kam nahi ho sakti (return + wastage mojood hai).`);
    }
    const delta = roundQty(newQty - line.issuedQty); // positive => deduct more from stock
    if (delta !== 0) {
      deltaByItemId.set(line.itemId, roundQty((deltaByItemId.get(line.itemId) || 0) + delta));
    }
    return { ...line, issuedQty: newQty };
  });

  // Verify stock sufficiency for any extra deductions
  for (const [itemId, delta] of deltaByItemId.entries()) {
    if (delta <= 0) continue;
    const it = database.inventory.find((x) => x.id === itemId);
    if (!it) throw new Error('Stock item inventory me nahi mila.');
    if (delta > (Number(it.inHand) || 0) + 0.0001) {
      throw new Error(`Stock kam hai: "${it.name}" me sirf ${it.inHand} ${normalizeUnitLabel(it.unit)} mojood hai.`);
    }
  }

  const updatedInventory: InventoryItem[] = [];
  const nextInventory = database.inventory.map((it) => {
    const delta = deltaByItemId.get(it.id);
    if (!delta) return it;
    const nextItem: InventoryItem = {
      ...it,
      inHand: roundQty(Math.max(0, (Number(it.inHand) || 0) - delta)),
      updatedAt: today,
    };
    updatedInventory.push(nextItem);
    return nextItem;
  });

  const cleanKarigarName = params.karigarName?.trim() || order.karigarName;
  let nextKarigars = database.karigars || [];
  let karigarId = order.karigarId;
  if (cleanKarigarName.toLowerCase() !== order.karigarName.toLowerCase()) {
    const found = nextKarigars.find((k) => k.name.trim().toLowerCase() === cleanKarigarName.toLowerCase());
    if (found) {
      karigarId = found.id;
    } else {
      const created: KarigarRecord = {
        id: `kar_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanKarigarName,
        createdAt: today,
      };
      karigarId = created.id;
      nextKarigars = [created, ...nextKarigars];
    }
  }

  const updatedOrder: ProductionOrder = {
    ...order,
    date: params.date?.trim() || order.date,
    karigarId,
    karigarName: cleanKarigarName,
    ringDesignName: params.ringDesignName?.trim() || order.ringDesignName,
    notes: params.notes !== undefined ? params.notes.trim() : order.notes,
    status: params.status || order.status,
    materials: nextMaterials,
    updatedAt: today,
  };

  return {
    db: {
      ...database,
      karigars: nextKarigars,
      inventory: nextInventory,
      productionOrders: (database.productionOrders || []).map((o) =>
        o.id === order.id ? updatedOrder : o,
      ),
    },
    order: updatedOrder,
    updatedInventory,
  };
}

function syncOrderRingCostsInInventory(
  database: ABMSDatabase,
  order: ProductionOrder,
  today: string,
): { nextInventory: InventoryItem[]; updatedInventory: InventoryItem[] } {
  const summary = computeProductionSummary(order);
  const rmbRate = Number(database.settings?.rmbRate) > 0 ? database.settings.rmbRate : 43;
  const ownedRingIds = new Set(
    (order.receives || [])
      .filter((r) => !r.createdRingMerged && r.createdRingItemId)
      .map((r) => r.createdRingItemId),
  );
  const updatedInventory: InventoryItem[] = [];
  if (ownedRingIds.size === 0 || summary.perRingCostPkr <= 0) {
    return { nextInventory: database.inventory, updatedInventory };
  }
  const nextInventory = database.inventory.map((it) => {
    if (!ownedRingIds.has(it.id)) return it;
    const updated: InventoryItem = {
      ...it,
      costPerGramPkr: summary.perRingCostPkr,
      centRmb: Number((summary.perRingCostPkr / rmbRate).toFixed(6)),
      updatedAt: today,
    };
    updatedInventory.push(updated);
    return updated;
  });
  return { nextInventory, updatedInventory };
}

/**
 * Updates the agreed Making Rate on an order while keeping full old -> new history.
 */
export function applyUpdateProductionMakingRate(
  database: ABMSDatabase,
  params: {
    orderId: string;
    rateMode: MakingRateMode;
    rateValue: number;
    date?: string;
    note?: string;
  },
): { db: ABMSDatabase; order: ProductionOrder } {
  const order = (database.productionOrders || []).find((o) => o.id === params.orderId);
  if (!order) throw new Error('Production order nahi mila.');
  const rateVal = roundMoney(Math.max(0, Number(params.rateValue) || 0));
  if (rateVal <= 0) throw new Error('Making rate 0 se zyada honi chahiye.');
  const today = params.date?.trim() || formatDateDDMMYYYY();
  const prevHistory = order.makingRateHistory ? [...order.makingRateHistory] : [];
  // Ensure existing rate is recorded first before pushing the new one
  if (
    prevHistory.length === 0 &&
    order.makingRateValue !== undefined &&
    order.makingRateValue > 0
  ) {
    prevHistory.push({
      id: `mrh_init_${order.createdAtMs || Date.now()}`,
      rateMode: order.makingRateMode || 'per_piece',
      rateValue: order.makingRateValue,
      changedAt: order.date,
      note: 'Purana rate',
    });
  }
  prevHistory.push({
    id: `mrh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    rateMode: params.rateMode,
    rateValue: rateVal,
    changedAt: today,
    note: params.note?.trim() || 'Rate tabdeel hua',
  });
  const updatedOrder: ProductionOrder = {
    ...order,
    makingRateMode: params.rateMode,
    makingRateValue: rateVal,
    makingRateHistory: prevHistory,
    updatedAt: today,
  };
  return {
    db: {
      ...database,
      productionOrders: (database.productionOrders || []).map((o) =>
        o.id === order.id ? updatedOrder : o,
      ),
    },
    order: updatedOrder,
  };
}

/**
 * Adds a separate Lost or Damage entry (NEVER adds to stock, tracked strictly as loss in cost).
 * Blocks saving if received + lost + damage exceeds issued pieces or weight.
 */
export function applyAddProductionLoss(
  database: ABMSDatabase,
  params: {
    orderId: string;
    date?: string;
    kind: 'lost' | 'damage';
    pieces: number;
    weightGrams: number;
    lossAmountPkr?: number;
    reason: string;
  },
): {
  db: ABMSDatabase;
  order: ProductionOrder;
  lossRecord: ProductionLossRecord;
  updatedInventory: InventoryItem[];
} {
  const order = (database.productionOrders || []).find((o) => o.id === params.orderId);
  if (!order) throw new Error('Production order nahi mila.');

  const pieces = roundQty(Math.max(0, Number(params.pieces) || 0));
  const weightGrams = roundQty(Math.max(0, Number(params.weightGrams) || 0));
  const lossAmountPkr = roundMoney(Math.max(0, Number(params.lossAmountPkr) || 0));
  const reason = (params.reason || '').trim();
  if (pieces <= 0 && weightGrams <= 0) {
    throw new Error('Lost / Damage Pieces ya Weight me se kam az kam ek value zaroor dalain.');
  }
  if (!reason) {
    throw new Error('Lost / Damage ki wajah (reason) likhna zaroori hai.');
  }

  const before = computeProductionSummary(order);
  if (before.isTracked) {
    if (before.issuedPieces > 0 && pieces > before.remainingPieces + 0.0001) {
      throw new Error(
        `Diye hue Pieces se zyada nahi dal sakte! Baqi Pieces: ${before.remainingPieces}, aap ${pieces} dal rahe hain.`,
      );
    }
    if (before.issuedWeightGrams > 0 && weightGrams > before.remainingWeightGrams + 0.0001) {
      throw new Error(
        `Diye hue Weight se zyada nahi dal sakte! Baqi Weight: ${before.remainingWeightGrams} Gram, aap ${weightGrams} Gram dal rahe hain.`,
      );
    }
  }

  const today = params.date?.trim() || formatDateDDMMYYYY();
  const nowMs = Date.now();
  const lossRecord: ProductionLossRecord = {
    id: `ploss_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    date: today,
    kind: params.kind,
    pieces,
    weightGrams,
    lossAmountPkr,
    reason,
    createdAtMs: nowMs,
  };

  const tentativeOrder: ProductionOrder = {
    ...order,
    losses: [...(order.losses || []), lossRecord],
    updatedAt: today,
  };
  const after = computeProductionSummary(tentativeOrder);
  const autoComplete = after.isTracked
    ? (after.issuedPieces <= 0 || after.remainingPieces <= 0.0001) &&
      (after.issuedWeightGrams <= 0 || after.remainingWeightGrams <= 0.0001)
    : order.status === 'Completed';
  const updatedOrder: ProductionOrder = {
    ...tentativeOrder,
    status: autoComplete ? 'Completed' : 'Pending',
    lastCostPerRingPkr: after.perRingCostPkr > 0 ? after.perRingCostPkr : order.lastCostPerRingPkr,
  };

  const { nextInventory, updatedInventory } = syncOrderRingCostsInInventory(
    database,
    updatedOrder,
    today,
  );

  return {
    db: {
      ...database,
      inventory: nextInventory,
      productionOrders: (database.productionOrders || []).map((o) =>
        o.id === order.id ? updatedOrder : o,
      ),
    },
    order: updatedOrder,
    lossRecord,
    updatedInventory,
  };
}

/**
 * Deletes a single Lost / Damage entry and recalculates status + per-ring cost cleanly.
 */
export function applyDeleteProductionLoss(
  database: ABMSDatabase,
  orderId: string,
  lossId: string,
): { db: ABMSDatabase; order: ProductionOrder; updatedInventory: InventoryItem[] } {
  const order = (database.productionOrders || []).find((o) => o.id === orderId);
  if (!order) throw new Error('Production order nahi mila.');
  const today = formatDateDDMMYYYY();
  const nextLosses = (order.losses || []).filter((l) => l.id !== lossId);
  const tentativeOrder: ProductionOrder = {
    ...order,
    losses: nextLosses,
    updatedAt: today,
  };
  const after = computeProductionSummary(tentativeOrder);
  const autoComplete = after.isTracked
    ? (after.issuedPieces <= 0 || after.remainingPieces <= 0.0001) &&
      (after.issuedWeightGrams <= 0 || after.remainingWeightGrams <= 0.0001)
    : order.status === 'Completed';
  const updatedOrder: ProductionOrder = {
    ...tentativeOrder,
    status: autoComplete ? 'Completed' : 'Pending',
    lastCostPerRingPkr: after.perRingCostPkr > 0 ? after.perRingCostPkr : 0,
  };
  const { nextInventory, updatedInventory } = syncOrderRingCostsInInventory(
    database,
    updatedOrder,
    today,
  );
  return {
    db: {
      ...database,
      inventory: nextInventory,
      productionOrders: (database.productionOrders || []).map((o) =>
        o.id === order.id ? updatedOrder : o,
      ),
    },
    order: updatedOrder,
    updatedInventory,
  };
}

/**
 * Deletes a single Receive entry: reverses produced ring stock (pieces + weight),
 * reverses any returned materials from that receive, restores Pending status if remaining > 0,
 * and recalculates Karigar balance + per-ring cost cleanly.
 */
export function applyDeleteProductionReceive(
  database: ABMSDatabase,
  orderId: string,
  receiveId: string,
): {
  db: ABMSDatabase;
  order: ProductionOrder;
  updatedInventory: InventoryItem[];
  deletedInventoryIds: string[];
} {
  const order = (database.productionOrders || []).find((o) => o.id === orderId);
  if (!order) throw new Error('Production order nahi mila.');
  const target = (order.receives || []).find((r) => r.id === receiveId);
  if (!target) throw new Error('Receive entry nahi mili.');
  const today = formatDateDDMMYYYY();

  const retByLine = new Map<string, number>();
  const wstByLine = new Map<string, number>();
  const retDeductByItem = new Map<string, number>();
  for (const rl of target.returnedLines || []) {
    retByLine.set(rl.lineId, roundQty((retByLine.get(rl.lineId) || 0) + rl.qty));
    retDeductByItem.set(rl.itemId, roundQty((retDeductByItem.get(rl.itemId) || 0) + rl.qty));
  }
  for (const wl of target.wastageLines || []) {
    wstByLine.set(wl.lineId, roundQty((wstByLine.get(wl.lineId) || 0) + wl.qty));
  }

  const nextMaterials = order.materials.map((line) => ({
    ...line,
    returnedQty: roundQty(Math.max(0, line.returnedQty - (retByLine.get(line.id) || 0))),
    wastageQty: roundQty(Math.max(0, line.wastageQty - (wstByLine.get(line.id) || 0))),
  }));

  const nextReceives = order.receives.filter((r) => r.id !== receiveId);
  const tentativeOrder: ProductionOrder = {
    ...order,
    materials: nextMaterials,
    receives: nextReceives,
    totalRingsProduced: roundQty(
      nextReceives.reduce((sum, r) => sum + (Number(r.ringsProduced) || 0), 0),
    ),
    totalMazdoriPkr: roundMoney(
      nextReceives.reduce((sum, r) => sum + (Number(r.mazdoriTotalPkr) || 0), 0),
    ),
    updatedAt: today,
  };
  const after = computeProductionSummary(tentativeOrder);
  const autoComplete = after.isTracked
    ? (after.issuedPieces <= 0 || after.remainingPieces <= 0.0001) &&
      (after.issuedWeightGrams <= 0 || after.remainingWeightGrams <= 0.0001)
    : false;
  const lastRcv = nextReceives[nextReceives.length - 1];
  const updatedOrder: ProductionOrder = {
    ...tentativeOrder,
    status: autoComplete ? 'Completed' : 'Pending',
    lastMazdoriPerRing: lastRcv ? lastRcv.mazdoriPerRing : order.makingRateMode === 'per_piece' ? order.makingRateValue || 0 : 0,
    lastCostPerRingPkr: after.perRingCostPkr > 0 ? after.perRingCostPkr : 0,
  };

  let maxSku = Number(database.masterData?.lastSkuNumber) || 0;
  for (const it of database.inventory) {
    const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
    if (n > maxSku) maxSku = n;
  }

  const ownedRingIds = new Set(
    nextReceives
      .filter((r) => !r.createdRingMerged && r.createdRingItemId)
      .map((r) => r.createdRingItemId),
  );
  const rmbRate = Number(database.settings?.rmbRate) > 0 ? database.settings.rmbRate : 43;
  const updatedInventory: InventoryItem[] = [];
  const deletedInventoryIds: string[] = [];
  const nextInventory: InventoryItem[] = [];

  for (const it of database.inventory) {
    const deductRet = retDeductByItem.get(it.id) || 0;
    const isTargetRing = it.id === target.createdRingItemId;
    const isOwnedOtherRing = ownedRingIds.has(it.id);

    if (!deductRet && !isTargetRing && !isOwnedOtherRing) {
      nextInventory.push(it);
      continue;
    }

    let nextInHand = roundQty(Math.max(0, (Number(it.inHand) || 0) - deductRet));
    let nextWeight = it.totalWeightGrams;
    let nextPieces = it.pieces;
    if (isTargetRing) {
      nextInHand = roundQty(Math.max(0, nextInHand - target.ringsProduced));
      if (nextWeight !== undefined && target.receivedWeightGrams) {
        nextWeight = roundQty(Math.max(0, nextWeight - target.receivedWeightGrams));
      }
      if (nextPieces !== undefined) {
        nextPieces = nextInHand;
      }
    }

    if (isTargetRing && !target.createdRingMerged && nextInHand <= 0.0001) {
      deletedInventoryIds.push(it.id);
      const n = extractSkuNumber(it.sku, NA_GEMS_SKU_PREFIX);
      if (n > maxSku) maxSku = n;
      continue;
    }

    const updatedItem: InventoryItem = {
      ...it,
      inHand: nextInHand,
      ...(nextPieces !== undefined ? { pieces: nextPieces } : {}),
      ...(nextWeight !== undefined ? { totalWeightGrams: nextWeight } : {}),
      ...(isOwnedOtherRing && after.perRingCostPkr > 0
        ? {
            costPerGramPkr: after.perRingCostPkr,
            centRmb: Number((after.perRingCostPkr / rmbRate).toFixed(6)),
          }
        : {}),
      updatedAt: today,
    };
    updatedInventory.push(updatedItem);
    nextInventory.push(updatedItem);
  }

  return {
    db: {
      ...database,
      masterData: {
        ...database.masterData,
        lastSkuNumber: maxSku > 0 ? maxSku : database.masterData?.lastSkuNumber,
      },
      inventory: nextInventory,
      productionOrders: (database.productionOrders || []).map((o) =>
        o.id === order.id ? updatedOrder : o,
      ),
    },
    order: updatedOrder,
    updatedInventory,
    deletedInventoryIds,
  };
}

export function applyKarigarPayment(
  database: ABMSDatabase,
  params: {
    karigarId: string;
    karigarName: string;
    amount: number;
    method: PaymentMethod;
    date?: string;
    note?: string;
  },
): { db: ABMSDatabase; payment: KarigarPaymentRecord } {
  const amt = roundMoney(Number(params.amount) || 0);
  if (amt <= 0) throw new Error('Payment ki raqam 0 se zyada honi chahiye.');
  const nowMs = Date.now();
  const payment: KarigarPaymentRecord = {
    id: `kpay_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    karigarId: params.karigarId,
    karigarName: params.karigarName,
    date: params.date?.trim() || formatDateDDMMYYYY(),
    amount: amt,
    method: params.method,
    note: params.note?.trim() || '',
    createdAtMs: nowMs,
  };
  return {
    db: {
      ...database,
      karigarPayments: [payment, ...(database.karigarPayments || [])],
    },
    payment,
  };
}

export interface KarigarLedgerSummary {
  karigar: KarigarRecord;
  ordersCount: number;
  pendingOrdersCount: number;
  issuedGram: number;
  issuedPcs: number;
  returnedGram: number;
  returnedPcs: number;
  wastageGram: number;
  wastagePcs: number;
  heldGram: number;
  heldPcs: number;
  remainingOrderPieces: number;
  remainingOrderWeightGrams: number;
  lostPieces: number;
  lostWeightGrams: number;
  totalRingsProduced: number;
  totalMazdoriBani: number;
  totalPaid: number;
  balanceDue: number;
  history: {
    id: string;
    date: string;
    type: 'issue' | 'receive' | 'loss' | 'payment';
    summary: string;
    amountPkr: number;
    prodNo?: string;
    sortMs: number;
  }[];
}

export function computeKarigarLedgers(
  karigars: readonly KarigarRecord[],
  orders: readonly ProductionOrder[],
  payments: readonly KarigarPaymentRecord[],
): KarigarLedgerSummary[] {
  // Include any karigar referenced by an order or payment even if missing from master list
  const byKey = new Map<string, KarigarRecord>();
  for (const k of karigars) {
    byKey.set(k.id, k);
  }
  for (const o of orders) {
    if (!byKey.has(o.karigarId)) {
      byKey.set(o.karigarId, { id: o.karigarId, name: o.karigarName, createdAt: o.date });
    }
  }
  for (const p of payments) {
    if (!byKey.has(p.karigarId)) {
      byKey.set(p.karigarId, { id: p.karigarId, name: p.karigarName, createdAt: p.date });
    }
  }

  return Array.from(byKey.values())
    .map((karigar) => {
      const myOrders = orders.filter(
        (o) =>
          o.karigarId === karigar.id ||
          o.karigarName.trim().toLowerCase() === karigar.name.trim().toLowerCase(),
      );
      const myPayments = payments.filter(
        (p) =>
          p.karigarId === karigar.id ||
          p.karigarName.trim().toLowerCase() === karigar.name.trim().toLowerCase(),
      );

      let issuedGram = 0;
      let issuedPcs = 0;
      let returnedGram = 0;
      let returnedPcs = 0;
      let wastageGram = 0;
      let wastagePcs = 0;
      let heldGram = 0;
      let heldPcs = 0;
      let remainingOrderPieces = 0;
      let remainingOrderWeightGrams = 0;
      let lostPieces = 0;
      let lostWeightGrams = 0;
      let totalRingsProduced = 0;
      let totalMazdoriBani = 0;
      let pendingOrdersCount = 0;

      const history: KarigarLedgerSummary['history'] = [];

      for (const o of myOrders) {
        const sum = computeProductionSummary(o);
        if (o.status === 'Pending') pendingOrdersCount += 1;
        totalRingsProduced = roundQty(totalRingsProduced + o.totalRingsProduced);
        totalMazdoriBani = roundMoney(totalMazdoriBani + o.totalMazdoriPkr);
        remainingOrderPieces = roundQty(remainingOrderPieces + sum.remainingPieces);
        remainingOrderWeightGrams = roundQty(remainingOrderWeightGrams + sum.remainingWeightGrams);
        lostPieces = roundQty(lostPieces + sum.totalLossPieces);
        lostWeightGrams = roundQty(lostWeightGrams + sum.totalLossWeightGrams);

        const matParts: string[] = [];
        for (const m of o.materials) {
          const held = roundQty(Math.max(0, m.issuedQty - m.returnedQty - m.wastageQty));
          if (m.unit === 'Gram') {
            issuedGram = roundQty(issuedGram + m.issuedQty);
            returnedGram = roundQty(returnedGram + m.returnedQty);
            wastageGram = roundQty(wastageGram + m.wastageQty);
            if (o.status === 'Pending') heldGram = roundQty(heldGram + held);
          } else {
            issuedPcs = roundQty(issuedPcs + m.issuedQty);
            returnedPcs = roundQty(returnedPcs + m.returnedQty);
            wastagePcs = roundQty(wastagePcs + m.wastageQty);
            if (o.status === 'Pending') heldPcs = roundQty(heldPcs + held);
          }
          matParts.push(`${m.name}: ${m.issuedQty} ${m.unit}`);
        }

        const issueTrack = sum.isTracked
          ? ` | ${sum.issuedPieces} Pcs, ${sum.issuedWeightGrams}g`
          : '';
        history.push({
          id: `h_iss_${o.id}`,
          date: o.date,
          type: 'issue',
          summary: `${o.prodNo} (${o.ringDesignName})${issueTrack} — ${matParts.join(', ')}`,
          amountPkr: 0,
          prodNo: o.prodNo,
          sortMs: o.createdAtMs || 0,
        });

        for (const r of o.receives) {
          const wtPart = r.receivedWeightGrams ? `, ${r.receivedWeightGrams}g` : '';
          history.push({
            id: `h_rcv_${r.id}`,
            date: r.date,
            type: 'receive',
            summary: `${o.prodNo}: ${r.ringsProduced} Pcs${wtPart} @ Rs ${r.mazdoriPerRing} making (Cost Rs ${r.costPerRingPkr}/ring → ${r.createdRingSku})`,
            amountPkr: r.mazdoriTotalPkr,
            prodNo: o.prodNo,
            sortMs: r.createdAtMs || 0,
          });
        }

        for (const loss of o.losses || []) {
          history.push({
            id: `h_loss_${loss.id}`,
            date: loss.date,
            type: 'loss',
            summary: `${o.prodNo} (${loss.kind === 'lost' ? 'Lost' : 'Damage'}): ${loss.pieces} Pcs, ${loss.weightGrams}g — ${loss.reason}`,
            amountPkr: 0,
            prodNo: o.prodNo,
            sortMs: loss.createdAtMs || 0,
          });
        }
      }

      let totalPaid = 0;
      for (const p of myPayments) {
        totalPaid = roundMoney(totalPaid + p.amount);
        history.push({
          id: `h_pay_${p.id}`,
          date: p.date,
          type: 'payment',
          summary: `Mazdori di (${p.method})${p.note ? ` — ${p.note}` : ''}`,
          amountPkr: -p.amount,
          sortMs: p.createdAtMs || 0,
        });
      }

      history.sort((a, b) => b.sortMs - a.sortMs);

      return {
        karigar,
        ordersCount: myOrders.length,
        pendingOrdersCount,
        issuedGram,
        issuedPcs,
        returnedGram,
        returnedPcs,
        wastageGram,
        wastagePcs,
        heldGram,
        heldPcs,
        remainingOrderPieces,
        remainingOrderWeightGrams,
        lostPieces,
        lostWeightGrams,
        totalRingsProduced,
        totalMazdoriBani,
        totalPaid,
        balanceDue: roundMoney(totalMazdoriBani - totalPaid),
        history,
      };
    })
    .sort((a, b) => b.balanceDue - a.balanceDue || a.karigar.name.localeCompare(b.karigar.name));
}
