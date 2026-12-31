import type {
  ABMSDatabase,
  InventoryItem,
  KarigarPaymentRecord,
  KarigarRecord,
  PaymentMethod,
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

export interface CreateProductionOrderParams {
  date?: string;
  karigarId?: string;
  karigarName: string;
  karigarPhone?: string;
  ringDesignName: string;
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

  const order: ProductionOrder = {
    id: `prd_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
    prodNo,
    date: today,
    karigarId: karigar.id,
    karigarName: karigar.name,
    ringDesignName: cleanDesignName,
    status: 'Pending',
    materials: materialLines,
    receives: [],
    totalRingsProduced: 0,
    totalMazdoriPkr: 0,
    lastMazdoriPerRing: 0,
    lastCostPerRingPkr: 0,
    outputBatch: prodNo,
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
  mazdoriPerRing: number;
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

  const materialCostPkr = roundMoney(Math.max(0, cumulativeNonDanaCost - priorMaterialCost));
  const totalDanaQtyUsed = roundQty(ringsProduced * danaPerRing);
  const danaCostPkr = roundMoney(totalDanaQtyUsed * danaRateUsed);
  const mazdoriTotalPkr = roundMoney(ringsProduced * mazdoriPerRing);
  const totalCostPkr = roundMoney(materialCostPkr + danaCostPkr + mazdoriTotalPkr);
  const costPerRingPkr = ringsProduced > 0 ? roundMoney(totalCostPkr / ringsProduced) : 0;

  return {
    valid: !validationError,
    error: validationError || undefined,
    ringsProduced,
    mazdoriPerRing,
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
    if ((it.category || '').trim().toLowerCase() !== 'angoothi') return false;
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
  mazdoriPerRing: number;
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
    mazdoriPerRing: params.mazdoriPerRing,
    danaPerRing: params.danaPerRing,
    danaRateOverride: params.danaRateOverride,
    returnedByLine: params.returnedByLine,
    wastageByLine: params.wastageByLine,
  });

  if (!preview.valid) {
    throw new Error(preview.error || 'Production receive data sahi nahi hai.');
  }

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

  // Check if identical Ring + Mazdori + Cost already exists in Angoothi inventory
  const existingRing = findMatchingProducedRing(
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
    ringItem = {
      ...existingRing,
      inHand: roundQty((Number(existingRing.inHand) || 0) + preview.ringsProduced),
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
      category: 'Angoothi',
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
    mazdoriPerRing: preview.mazdoriPerRing,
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

  const nextStatus: ProductionOrder['status'] = params.keepPending ? 'Pending' : 'Completed';
  const updatedOrder: ProductionOrder = {
    ...order,
    status: nextStatus,
    materials: nextMaterials,
    receives: [...order.receives, receiveRecord],
    totalRingsProduced: roundQty(order.totalRingsProduced + preview.ringsProduced),
    totalMazdoriPkr: roundMoney(order.totalMazdoriPkr + preview.mazdoriTotalPkr),
    lastMazdoriPerRing: preview.mazdoriPerRing,
    lastCostPerRingPkr: preview.costPerRingPkr,
    outputBatch,
    updatedAt: today,
  };

  const nextOrders = (database.productionOrders || []).map((o) =>
    o.id === order.id ? updatedOrder : o,
  );

  // Ensure Angoothi category is in masterData
  const prevCats = database.masterData?.categories || [];
  const hasAngoothi = prevCats.some((c) => c.trim().toLowerCase() === 'angoothi');

  return {
    db: {
      ...database,
      masterData: {
        ...database.masterData,
        categories: hasAngoothi ? prevCats : [...prevCats, 'Angoothi'],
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
  totalRingsProduced: number;
  totalMazdoriBani: number;
  totalPaid: number;
  balanceDue: number;
  history: {
    id: string;
    date: string;
    type: 'issue' | 'receive' | 'payment';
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
      let totalRingsProduced = 0;
      let totalMazdoriBani = 0;
      let pendingOrdersCount = 0;

      const history: KarigarLedgerSummary['history'] = [];

      for (const o of myOrders) {
        if (o.status === 'Pending') pendingOrdersCount += 1;
        totalRingsProduced = roundQty(totalRingsProduced + o.totalRingsProduced);
        totalMazdoriBani = roundMoney(totalMazdoriBani + o.totalMazdoriPkr);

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

        history.push({
          id: `h_iss_${o.id}`,
          date: o.date,
          type: 'issue',
          summary: `${o.prodNo} (${o.ringDesignName}) — ${matParts.join(', ')}`,
          amountPkr: 0,
          prodNo: o.prodNo,
          sortMs: o.createdAtMs || 0,
        });

        for (const r of o.receives) {
          history.push({
            id: `h_rcv_${r.id}`,
            date: r.date,
            type: 'receive',
            summary: `${o.prodNo}: ${r.ringsProduced} Pcs @ Rs ${r.mazdoriPerRing} mazdori (Cost Rs ${r.costPerRingPkr}/ring → ${r.createdRingSku})`,
            amountPkr: r.mazdoriTotalPkr,
            prodNo: o.prodNo,
            sortMs: r.createdAtMs || 0,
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
        totalRingsProduced,
        totalMazdoriBani,
        totalPaid,
        balanceDue: roundMoney(totalMazdoriBani - totalPaid),
        history,
      };
    })
    .sort((a, b) => b.balanceDue - a.balanceDue || a.karigar.name.localeCompare(b.karigar.name));
}
