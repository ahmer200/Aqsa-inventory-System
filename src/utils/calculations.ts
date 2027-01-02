import type {
  ABMSDatabase,
  AccountType,
  CarryInvoice,
  CustomerReceivingEntry,
  FreightMode,
  InventoryItem,
  LedgerEntry,
  MasterDataLists,
  PartyRecord,
  PaymentAccount,
  PaymentMethod,
  PurchaseRecord,
  SaleInvoice,
  SaleReturnInvoice,
  SaleReturnLineItem,
  ShipmentPartyEntry,
  ShipmentPartyItem,
  ShipmentRecord,
  SubCategoryItem,
  UserAccount,
  VendorPaymentEntry,
} from '../types/abms';
import { formatDateDDMMYYYY, formatPKTDateTime, isDateInRange, parseDDMMYYYY } from './dateUtils';

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs ${safe.toLocaleString('en-PK')}`;
}

export function calcRmbTotal(inHand: number, centRmb: number): number {
  return Number((Math.max(0, inHand) * Math.max(0, centRmb)).toFixed(2));
}

/**
 * Constant 1% multiplier applied to every Cost Audit calculation.
 * Never optional and never editable.
 */
export const COST_AUDIT_MULTIPLIER = 1.01;

export interface CostAuditInput {
  cent: number;
  pieces: number;
  /** ALWAYS total freight for the whole lot, NOT per gram */
  freightTotal: number;
  currencyRate: number;
  /** ALWAYS total weight in GRAMS */
  totalWeightGrams: number;
}

/**
 * Audit-only Cost / Gram (PKR) formula:
 * Cost / Gram = ((Cent * Pieces + Freight) * Currency Rate / Total Weight in Grams) * 1.01
 * Never use for selling price or invoice rate.
 */
export function calcCostPerGramPkr(input: CostAuditInput): number {
  const cent = Number.isFinite(input.cent) ? Math.max(0, input.cent) : 0;
  const pieces = Number.isFinite(input.pieces) ? Math.max(0, input.pieces) : 0;
  const freightTotal = Number.isFinite(input.freightTotal) ? Math.max(0, input.freightTotal) : 0;
  const currencyRate = Number.isFinite(input.currencyRate) ? Math.max(0, input.currencyRate) : 0;
  const totalWeightGrams = Number.isFinite(input.totalWeightGrams)
    ? Math.max(0, input.totalWeightGrams)
    : 0;
  if (totalWeightGrams <= 0 || currencyRate <= 0) return 0;
  const raw =
    (((cent * pieces + freightTotal) * currencyRate) / totalWeightGrams) * COST_AUDIT_MULTIPLIER;
  return Math.round(raw * 100) / 100;
}

/**
 * Audit-only Total Lot Cost (PKR):
 * Total Lot Cost = (Cent * Pieces + Freight) * Currency Rate * 1.01
 */
export function calcLotTotalCostAuditPkr(
  input: Omit<CostAuditInput, 'totalWeightGrams'>,
): number {
  const cent = Number.isFinite(input.cent) ? Math.max(0, input.cent) : 0;
  const pieces = Number.isFinite(input.pieces) ? Math.max(0, input.pieces) : 0;
  const freightTotal = Number.isFinite(input.freightTotal) ? Math.max(0, input.freightTotal) : 0;
  const currencyRate = Number.isFinite(input.currencyRate) ? Math.max(0, input.currencyRate) : 0;
  if (currencyRate <= 0) return 0;
  const raw = (cent * pieces + freightTotal) * currencyRate * COST_AUDIT_MULTIPLIER;
  return Math.round(raw * 100) / 100;
}

export function formatCostPerGram(value?: number | null): string {
  const safe = typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  if (safe <= 0) return '—';
  return `Rs ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} / Gram`;
}

export function formatAuditPKR(amount?: number | null): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return `Rs ${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Auto 1TP (weight of 1,000 pieces in grams):
 * 1TP = (Total Weight / Total Pcs) * 1000
 */
export function calcOneTpWeightGrams(totalWeightGrams: number, totalPieces: number): number {
  const weight = Number.isFinite(totalWeightGrams) ? Math.max(0, totalWeightGrams) : 0;
  const pcs = Number.isFinite(totalPieces) ? Math.max(0, totalPieces) : 0;
  if (weight <= 0 || pcs <= 0) return 0;
  const raw = (weight / pcs) * 1000;
  return Math.round(raw * 10000) / 10000;
}

export function formatOneTpWeight(grams?: number | null): string {
  const safe = typeof grams === 'number' && Number.isFinite(grams) && grams > 0 ? grams : 0;
  if (safe <= 0) return '—';
  return `${safe.toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  })} g`;
}

export interface UnitBasedPurchaseInput {
  unit: string;
  pieces: number;
  totalWeightGrams: number;
  rate: number;
  freightTotal?: number;
  currencyRate?: number;
}

export interface UnitBasedPurchaseTotals {
  unit: 'Pcs' | 'Gram';
  effectiveQty: number;
  amountRmb: number;
  totalAmountPkr: number;
  totalLotCostAuditPkr: number;
  costPerGramPkr: number;
  oneTpWeightGrams: number;
  rateBasisLabel: string;
  formulaLabel: string;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * Unit-based Purchase calculation rule:
 * - Unit === 'Pcs'  -> Rate applies to Pieces (Total = Pieces × Rate, stock qty = Pieces; weight is saved for record only).
 * - Unit === 'Gram' -> Rate applies to Total Weight (Total = Total Weight × Rate, stock qty = Total Weight; pieces is saved for record only).
 */
export function calcUnitBasedPurchaseTotals(
  input: UnitBasedPurchaseInput,
): UnitBasedPurchaseTotals {
  const normalizedUnit: 'Pcs' | 'Gram' =
    (input.unit || '').trim().toLowerCase().startsWith('g') ? 'Gram' : 'Pcs';
  const pieces = Number.isFinite(input.pieces) ? Math.max(0, input.pieces) : 0;
  const totalWeightGrams = Number.isFinite(input.totalWeightGrams)
    ? Math.max(0, input.totalWeightGrams)
    : 0;
  const rate = Number.isFinite(input.rate) ? Math.max(0, input.rate) : 0;
  const freightTotal = Number.isFinite(input.freightTotal ?? 0)
    ? Math.max(0, input.freightTotal ?? 0)
    : 0;
  const currencyRate = Number.isFinite(input.currencyRate ?? 0)
    ? Math.max(0, input.currencyRate ?? 0)
    : 0;

  const effectiveQty = normalizedUnit === 'Pcs' ? pieces : totalWeightGrams;
  const amountRmb = roundTo(effectiveQty * rate, 4);
  const totalAmountPkr = currencyRate > 0 ? roundTo(amountRmb * currencyRate, 2) : 0;
  const totalLotCostAuditPkr =
    currencyRate > 0
      ? roundTo((amountRmb + freightTotal) * currencyRate * COST_AUDIT_MULTIPLIER, 2)
      : 0;
  const costPerGramPkr =
    totalWeightGrams > 0 && currencyRate > 0
      ? roundTo(totalLotCostAuditPkr / totalWeightGrams, 2)
      : 0;
  const oneTpWeightGrams = calcOneTpWeightGrams(totalWeightGrams, pieces);

  return {
    unit: normalizedUnit,
    effectiveQty,
    amountRmb,
    totalAmountPkr,
    totalLotCostAuditPkr,
    costPerGramPkr,
    oneTpWeightGrams,
    rateBasisLabel: normalizedUnit === 'Pcs' ? 'per Pcs' : 'per Gram',
    formulaLabel: normalizedUnit === 'Pcs' ? 'Pieces × Rate' : 'Total Weight × Rate',
  };
}

export interface EditPurchaseUpdateResult {
  nextDb: ABMSDatabase;
  updatedPurchase: PurchaseRecord;
  updatedItem?: InventoryItem;
}

/**
 * Updates an existing PurchaseRecord and adjusts its linked InventoryItem
 * by exact deltas (new - old) for inHand, pieces, and totalWeightGrams,
 * leaving all other inventory, purchases, and sales completely untouched.
 */
export function applyEditPurchaseUpdate(
  db: ABMSDatabase,
  updatedPurchase: PurchaseRecord,
): EditPurchaseUpdateResult {
  const oldPurchase = db.purchases.find((p) => p.id === updatedPurchase.id);
  if (!oldPurchase) {
    return { nextDb: db, updatedPurchase };
  }

  const normalizedUnit: 'Pcs' | 'Gram' =
    (updatedPurchase.unit || '').trim().toLowerCase().startsWith('g') ? 'Gram' : 'Pcs';
  const oldQty = Number(oldPurchase.qty) || 0;
  const newQty = Number(updatedPurchase.qty) || 0;
  const oldPieces = Number(oldPurchase.pieces ?? (
    (oldPurchase.unit || '').trim().toLowerCase().startsWith('g') ? 0 : oldQty
  )) || 0;
  const newPieces = Number(updatedPurchase.pieces ?? (normalizedUnit === 'Pcs' ? newQty : 0)) || 0;
  const oldWeight = Number(oldPurchase.totalWeightGrams ?? (
    (oldPurchase.unit || '').trim().toLowerCase().startsWith('g') ? oldQty : 0
  )) || 0;
  const newWeight = Number(updatedPurchase.totalWeightGrams ?? (normalizedUnit === 'Gram' ? newQty : 0)) || 0;
  const oldFreight = Number(oldPurchase.freight) || 0;
  const newFreight = Number(updatedPurchase.freight) || 0;

  const targetSku = oldPurchase.sku.trim().toUpperCase();
  const invIndex = db.inventory.findIndex(
    (it) => it.sku.trim().toUpperCase() === targetSku,
  );

  let updatedItem: InventoryItem | undefined;
  const nextInventory = db.inventory.map((it, idx) => {
    if (idx !== invIndex) return it;
    const nextInHand = Math.max(0, roundTo((Number(it.inHand) || 0) + (newQty - oldQty), 4));
    const nextPieces =
      it.pieces === undefined || it.pieces === null
        ? Math.max(0, newPieces)
        : Math.max(0, roundTo((Number(it.pieces) || 0) + (newPieces - oldPieces), 4));
    const nextWeight =
      it.totalWeightGrams === undefined || it.totalWeightGrams === null
        ? Math.max(0, newWeight)
        : Math.max(0, roundTo((Number(it.totalWeightGrams) || 0) + (newWeight - oldWeight), 4));
    const nextFreight = Math.max(
      0,
      roundTo((Number(it.freight) || 0) + (newFreight - oldFreight), 2),
    );
    const updated: InventoryItem = {
      ...it,
      name: updatedPurchase.name,
      category: updatedPurchase.category,
      subCategory: updatedPurchase.subCategory,
      colour: updatedPurchase.colour,
      size: updatedPurchase.size,
      shape: updatedPurchase.shape,
      oneTp: updatedPurchase.oneTp,
      unit: normalizedUnit,
      batch: updatedPurchase.batch,
      centRmb: updatedPurchase.centRmb,
      freight: nextFreight,
      freightMode: updatedPurchase.freightMode,
      inHand: nextInHand,
      pieces: nextPieces,
      totalWeightGrams: nextWeight,
      costPerGramPkr: updatedPurchase.costPerGramPkr ?? it.costPerGramPkr,
      costAuditMultiplier: updatedPurchase.costAuditMultiplier ?? it.costAuditMultiplier,
      salePricePkr:
        updatedPurchase.salePricePkr > 0 ? updatedPurchase.salePricePkr : it.salePricePkr,
      supplier: updatedPurchase.supplier,
      updatedAt: formatDateDDMMYYYY(),
    };
    updatedItem = updated;
    return updated;
  });

  const normalizedVendorId = updatedPurchase.vendorId?.trim() || undefined;
  const cleanedPurchase: PurchaseRecord = {
    ...updatedPurchase,
    vendorId: normalizedVendorId,
    supplier: (updatedPurchase.supplier || '').trim(),
    unit: normalizedUnit,
  };

  const nextPurchases = db.purchases.map((p) =>
    p.id === cleanedPurchase.id ? cleanedPurchase : p,
  );

  return {
    nextDb: {
      ...db,
      purchases: nextPurchases,
      inventory: nextInventory,
    },
    updatedPurchase: cleanedPurchase,
    updatedItem,
  };
}

export interface DeletePurchaseResult {
  deleted: boolean;
  deletedPurchase?: PurchaseRecord;
  updatedItem?: InventoryItem;
  nextDb: ABMSDatabase;
}

/**
 * Deletes a single PurchaseRecord by id and subtracts only that purchase's
 * qty/pieces/weight/freight safely from the linked InventoryItem.
 * Vendor ledger updates automatically since it derives from db.purchases.
 */
export function applyDeletePurchase(
  db: ABMSDatabase,
  purchaseId: string,
): DeletePurchaseResult {
  const target = db.purchases.find((p) => p.id === purchaseId);
  if (!target) {
    return { deleted: false, nextDb: db };
  }

  const targetUnit: 'Pcs' | 'Gram' =
    (target.unit || '').trim().toLowerCase().startsWith('g') ? 'Gram' : 'Pcs';
  const oldQty = Number(target.qty) || 0;
  const oldPieces =
    Number(target.pieces ?? (targetUnit === 'Pcs' ? oldQty : 0)) || 0;
  const oldWeight =
    Number(target.totalWeightGrams ?? (targetUnit === 'Gram' ? oldQty : 0)) || 0;
  const oldFreight = Number(target.freight) || 0;
  const targetSku = target.sku.trim().toUpperCase();
  const invIndex = db.inventory.findIndex(
    (it) => it.sku.trim().toUpperCase() === targetSku,
  );

  let updatedItem: InventoryItem | undefined;
  const nextInventory = db.inventory.map((it, idx) => {
    if (idx !== invIndex) return it;
    const updated: InventoryItem = {
      ...it,
      inHand: Math.max(0, roundTo((Number(it.inHand) || 0) - oldQty, 4)),
      ...(it.pieces !== undefined && it.pieces !== null
        ? { pieces: Math.max(0, roundTo((Number(it.pieces) || 0) - oldPieces, 4)) }
        : {}),
      ...(it.totalWeightGrams !== undefined && it.totalWeightGrams !== null
        ? {
            totalWeightGrams: Math.max(
              0,
              roundTo((Number(it.totalWeightGrams) || 0) - oldWeight, 4),
            ),
          }
        : {}),
      ...(oldFreight > 0
        ? { freight: Math.max(0, roundTo((Number(it.freight) || 0) - oldFreight, 2)) }
        : {}),
      updatedAt: formatDateDDMMYYYY(),
    };
    updatedItem = updated;
    return updated;
  });

  const nextPurchases = db.purchases.filter((p) => p.id !== purchaseId);
  return {
    deleted: true,
    deletedPurchase: target,
    updatedItem,
    nextDb: {
      ...db,
      purchases: nextPurchases,
      inventory: nextInventory,
    },
  };
}

export function getShipmentStatus(amount: number, paid: number): 'Paid' | 'Partial' | 'Unpaid' {
  if (amount <= 0) return 'Paid';
  if (paid >= amount) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Unpaid';
}

export function generateNextSku(
  inventory: InventoryItem[],
  options?: { prefix?: string; lastSkuNumber?: number },
): string {
  const hasNaCodes = inventory.some((item) => /^NA-\d+$/i.test((item.sku || '').trim()));
  const prefix = (options?.prefix || (hasNaCodes ? 'NA' : 'ABMS')).trim().toUpperCase();
  let maxNum = Math.max(0, Number(options?.lastSkuNumber) || 0);
  const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  const legacyRe = /^(?:NA|ABMS)-(\d+)$/i;

  for (const item of inventory) {
    const match = re.exec((item.sku || '').trim());
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
    if (prefix === 'NA') {
      const remarkMatch = /Purana\s*Code:\s*(?:NA|ABMS)-(\d+)/i.exec(item.remarks || '');
      if (remarkMatch) {
        const rn = Number(remarkMatch[1]);
        if (rn > maxNum) maxNum = rn;
      }
      const oldMatch = legacyRe.exec((item.oldSku || '').trim());
      if (oldMatch) {
        const on = Number(oldMatch[1]);
        if (on > maxNum) maxNum = on;
      }
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function generateNextInvoiceNo(sales: SaleInvoice[]): string {
  let maxNum = 1215;
  for (const sale of sales) {
    const match = /^NA-(\d+)$/i.exec(sale.invoiceNo.trim());
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `NA-${maxNum + 1}`;
}

export function generateNextCarryInvoiceNo(carryInvoices: CarryInvoice[] = []): string {
  let maxNum = 1000;
  for (const inv of carryInvoices) {
    const match = /^CI-(\d+)$/i.exec((inv.invoiceNo || '').trim());
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `CI-${maxNum + 1}`;
}

export function calculatePricedRate(
  basePricePkr: number,
  mode: '+10%' | '+15%' | '+20%' | 'custom%' | 'manual',
  customValue: number,
): number {
  const base = Math.max(0, basePricePkr);
  switch (mode) {
    case '+10%':
      return Math.round(base * 1.1);
    case '+15%':
      return Math.round(base * 1.15);
    case '+20%':
      return Math.round(base * 1.2);
    case 'custom%':
      return Math.round(base * (1 + customValue / 100));
    case 'manual':
      return Math.max(0, Math.round(customValue));
  }
}

export function canAddQuantityToCart(
  inHand: number,
  alreadyInCartQty: number,
  requestedQty: number,
): { ok: boolean; reason?: string } {
  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    return { ok: false, reason: 'Quantity must be greater than 0.' };
  }
  if (alreadyInCartQty + requestedQty > inHand) {
    return {
      ok: false,
      reason: `Over-selling is not allowed. Available In Hand: ${inHand}, already in cart: ${alreadyInCartQty}.`,
    };
  }
  return { ok: true };
}

export function getSaleSubtotal(
  sale: Pick<SaleInvoice, 'subtotal' | 'items'>,
): number {
  const rawSub = Number(sale.subtotal);
  if (Number.isFinite(rawSub) && rawSub > 0) return rawSub;
  if (Array.isArray(sale.items) && sale.items.length > 0) {
    return sale.items.reduce((sum, it) => sum + (Number(it.amountPkr) || 0), 0);
  }
  return Math.max(0, Number.isFinite(rawSub) ? rawSub : 0);
}

export function getSaleCourierCharges(
  sale: Pick<SaleInvoice, 'courierCharges'>,
): number {
  return Math.max(0, Number(sale.courierCharges) || 0);
}

/**
 * Canonical Sale Grand Total formula used everywhere:
 * Grand Total = Total (subtotal) + Courier Charges.
 * Always includes Courier Charges even if a saved record has a stale grandTotal.
 */
export function getSaleGrandTotal(
  sale: Partial<Pick<SaleInvoice, 'subtotal' | 'courierCharges' | 'grandTotal' | 'items'>>,
): number {
  const subtotal = getSaleSubtotal({
    subtotal: Number(sale.subtotal) || 0,
    items: Array.isArray(sale.items) ? sale.items : [],
  });
  const courier = getSaleCourierCharges({
    courierCharges: Number(sale.courierCharges) || 0,
  });
  const computed = Math.round((subtotal + courier) * 100) / 100;
  if (computed > 0) return computed;
  return Math.max(0, Number(sale.grandTotal) || 0);
}

/**
 * Canonical Sale Balance Due formula used everywhere:
 * Balance Due = Total + Courier Charges - Sale Return Credit - Paid.
 */
export function getSaleBalanceDue(
  sale: Partial<
    Pick<SaleInvoice, 'subtotal' | 'courierCharges' | 'grandTotal' | 'items' | 'paidAmount'>
  >,
  returnedAmount: number = 0,
): number {
  const grandTotal = getSaleGrandTotal(sale);
  const ret = Math.max(0, Number(returnedAmount) || 0);
  const paid = Math.max(0, Number(sale.paidAmount) || 0);
  return Math.max(0, Math.round((grandTotal - ret - paid) * 100) / 100);
}

export function hasStructuredSaleReturn(
  sale: Pick<SaleInvoice, 'id' | 'invoiceNo'>,
  saleReturns: SaleReturnInvoice[] = [],
): boolean {
  const invNoLower = (sale.invoiceNo || '').trim().toLowerCase();
  return saleReturns.some(
    (sr) =>
      sr.originalInvoiceId === sale.id ||
      (invNoLower && (sr.originalInvoiceNo || '').trim().toLowerCase() === invNoLower),
  );
}

export function isSaleFullyReturned(
  sale: SaleInvoice,
  saleReturns: SaleReturnInvoice[] = [],
): boolean {
  if (hasStructuredSaleReturn(sale, saleReturns)) {
    return getInvoiceReturnSummary(sale, saleReturns).isFullyReturned;
  }
  return Boolean(sale.returned);
}

export function normalizeSaleInvoice(
  sale: SaleInvoice,
  saleReturns: SaleReturnInvoice[] = [],
): { sale: SaleInvoice; changed: boolean } {
  const subtotal = getSaleSubtotal(sale);
  const courierCharges = getSaleCourierCharges(sale);
  const grandTotal = getSaleGrandTotal({ ...sale, subtotal, courierCharges });
  const stockDeducted =
    typeof sale.stockDeducted === 'boolean' ? sale.stockDeducted : Boolean(sale.dispatched);
  const returned = hasStructuredSaleReturn(sale, saleReturns)
    ? getInvoiceReturnSummary(sale, saleReturns).isFullyReturned
    : Boolean(sale.returned);
  const changed =
    sale.subtotal !== subtotal ||
    sale.courierCharges !== courierCharges ||
    sale.grandTotal !== grandTotal ||
    sale.stockDeducted !== stockDeducted ||
    Boolean(sale.returned) !== returned;
  return {
    sale: changed
      ? {
          ...sale,
          subtotal,
          courierCharges,
          grandTotal,
          stockDeducted,
          returned,
        }
      : sale,
    changed,
  };
}

export interface CourierPaidRepairResult {
  db: ABMSDatabase;
  changed: boolean;
  fixedSales: SaleInvoice[];
  removedReceivingIds: string[];
}

/**
 * Ensures Courier Charges never sit inside Paid:
 * - On NA-1215 (when isOwnerWorkspace is true), clears paidAmount if it equals courierCharges (Rs 2,890).
 * - Removes any Received Payment (customerReceivings) entry created solely for courier charges:
 *   * For Owner workspace: any Mr. Sajid Bhai (BHP) receiving of exact amount Rs 2,890 (NA-1215 courier).
 *   * For any workspace/customer: any receiving whose note mentions "courier" and whose amount matches
 *     a positive courierCharges value on one of that customer's Sale invoices.
 * Never deletes any legitimate product payment or unrelated record.
 */
export function repairMisplacedCourierInPaid(
  database: ABMSDatabase,
  isOwnerWorkspace = false,
): CourierPaidRepairResult {
  const fixedSales: SaleInvoice[] = [];
  const nextSales = (database.sales || []).map((s) => {
    const invNoLower = (s.invoiceNo || '').trim().toLowerCase();
    const courier = getSaleCourierCharges(s);
    const paid = Math.max(0, Number(s.paidAmount) || 0);
    const isTargetNa1215 =
      isOwnerWorkspace && (invNoLower === 'na-1215' || s.id === 'sale_na_1215');
    if (isTargetNa1215 && courier > 0 && Math.round(paid) === Math.round(courier)) {
      const fixed: SaleInvoice = { ...s, paidAmount: 0 };
      fixedSales.push(fixed);
      return fixed;
    }
    return s;
  });

  // Build customer -> set of positive courierCharges amounts from Sale invoices
  const courierByCustomer = new Map<string, Set<number>>();
  for (const s of nextSales) {
    const courier = Math.round(getSaleCourierCharges(s));
    if (courier <= 0) continue;
    const key = (s.customerName || '').trim().toLowerCase();
    if (!key) continue;
    if (!courierByCustomer.has(key)) courierByCustomer.set(key, new Set());
    courierByCustomer.get(key)!.add(courier);
  }

  const removedReceivingIds: string[] = [];
  const nextReceivings = (database.customerReceivings || []).filter((cr) => {
    const amt = Math.round(Math.max(0, Number(cr.amount) || 0));
    const custKey = (cr.customerName || '').trim().toLowerCase();
    const note = (cr.note || '').trim().toLowerCase();
    const isCourierNote = /\bcourier\b|\bkorier\b|\bdelivery\s*charges?\b/i.test(note);
    const matchesCustomerCourierAmt = Boolean(courierByCustomer.get(custKey)?.has(amt));
    const isNa1215SajidCourier =
      isOwnerWorkspace &&
      custKey === 'mr. sajid bhai (bhp)' &&
      amt === 2890 &&
      (matchesCustomerCourierAmt || note.includes('na-1215') || note.includes('courier') || note === '');
    if (isNa1215SajidCourier || (isCourierNote && matchesCustomerCourierAmt)) {
      removedReceivingIds.push(cr.id);
      return false;
    }
    return true;
  });

  const changed = fixedSales.length > 0 || removedReceivingIds.length > 0;
  return {
    db: changed
      ? {
          ...database,
          sales: nextSales,
          customerReceivings: nextReceivings,
        }
      : database,
    changed,
    fixedSales,
    removedReceivingIds,
  };
}

export function buildInvoiceQrUrl(
  appOrigin: string,
  sale: Pick<SaleInvoice, 'invoiceNo' | 'customerName' | 'city' | 'grandTotal' | 'date'> &
    Partial<Pick<SaleInvoice, 'subtotal' | 'courierCharges' | 'items'>>,
): string {
  const cleanOrigin = appOrigin.replace(/\/+$/, '');
  const params = new URLSearchParams({
    inv: sale.invoiceNo,
    cust: sale.customerName,
    city: sale.city,
    amt: String(Math.round(getSaleGrandTotal(sale))),
    date: sale.date,
  });
  return `${cleanOrigin}/?${params.toString()}`;
}

export interface DashboardMetrics {
  paymentDue: number;
  totalPaymentDue: number;
  pendingSaleCount: number;
  notDispatchedCount: number;
  lowStockCount: number;
  onlinePendingCount: number;
  todayCashSale: number;
  todayReceiving: number;
  todayExpense: number;
  todayVendorPayment: number;
}

export function computeDashboardMetrics(
  db: ABMSDatabase,
  targetDate: string = formatDateDDMMYYYY(),
): DashboardMetrics {
  const cancelledReturnIds = new Set(db.cancelledSaleReturnIds || []);
  const saleReturns = (db.saleReturns || []).filter((sr) => !cancelledReturnIds.has(sr.id));
  const vendorPayments = db.vendorPayments || [];
  const customerReceivings = db.customerReceivings || [];
  const carryInvoices = db.carryInvoices || [];
  const activeSales = db.sales.filter((s) => !isSaleFullyReturned(s, saleReturns));

  // Total Payment Due reflects real customer udhaar (opening + billed [Total + Courier] + carry invoices - returns - paid - customer receiving)
  const customerParties = db.parties.filter((p) => p.type === 'customer');
  const knownCustomerNames = new Set(
    customerParties.map((p) => p.name.trim().toLowerCase()),
  );
  const partyDue = customerParties.reduce((sum, c) => {
    const bal = computePartyBalance(
      c,
      db.sales,
      db.purchases,
      saleReturns,
      vendorPayments,
      customerReceivings,
      carryInvoices,
    );
    return sum + Math.max(0, bal.balance);
  }, 0);
  const unlistedInvoiceDue = activeSales
    .filter((s) => !knownCustomerNames.has(s.customerName.trim().toLowerCase()))
    .reduce((sum, s) => {
      const returnedAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, saleReturns);
      return sum + getSaleBalanceDue(s, returnedAmt);
    }, 0);
  const unlistedCarryDue = carryInvoices
    .filter((ci) => {
      const nm = (ci.customerName || '').trim().toLowerCase();
      return nm && !knownCustomerNames.has(nm);
    })
    .reduce((sum, ci) => sum + Math.max(0, (Number(ci.amount) || 0) - (Number(ci.paidAmount) || 0)), 0);
  const paymentDue = partyDue + unlistedInvoiceDue + unlistedCarryDue;

  const pendingSaleCount = activeSales.filter((s) => {
    const returnedAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, saleReturns);
    return getSaleBalanceDue(s, returnedAmt) > 0;
  }).length;
  const notDispatchedCount = db.sales.filter(
    (s) => !s.dispatched && !isSaleFullyReturned(s, saleReturns),
  ).length;
  const lowStockCount = db.inventory.filter(
    (item) => item.inHand <= db.settings.lowStockLimit,
  ).length;
  const onlinePendingCount = db.onlineState.active
    ? db.onlineState.orders.filter((o) => o.status === 'Pending').length
    : 0;

  const cashSales = db.cashSales || [];
  const todayCashSale = cashSales
    .filter((cs) => cs.date === targetDate)
    .reduce((sum, cs) => sum + Math.max(0, cs.total), 0);
  const todayReceiving = customerReceivings
    .filter((r) => r.date === targetDate)
    .reduce((sum, r) => sum + Math.max(0, r.amount), 0);
  const todayExpense = db.expenses
    .filter((e) => e.date === targetDate)
    .reduce((sum, e) => sum + Math.max(0, e.amount), 0);
  const todayVendorPayment = vendorPayments
    .filter((v) => v.date === targetDate)
    .reduce((sum, v) => sum + Math.max(0, v.amount), 0);

  return {
    paymentDue,
    totalPaymentDue: paymentDue,
    pendingSaleCount,
    notDispatchedCount,
    lowStockCount,
    onlinePendingCount,
    todayCashSale,
    todayReceiving,
    todayExpense,
    todayVendorPayment,
  };
}

export interface DailyClosingSummary {
  date: string;
  todaySale: number;
  todayCashSale: number;
  onlineSale: number;
  returnsTotal: number;
  todayReceiving: number;
  todayVendorPayment: number;
  cashIn: number;
  bankIn: number;
  jazzCashIn: number;
  easyPaisaIn: number;
  todayPurchase: number;
  extraExpense: number;
  carry: number;
  netClosing: number;
}

export function computeDailyClosing(
  db: ABMSDatabase,
  targetDate: string = formatDateDDMMYYYY(),
): DailyClosingSummary {
  const cancelledReturnIds = new Set(db.cancelledSaleReturnIds || []);
  const allSaleReturns = (db.saleReturns || []).filter((sr) => !cancelledReturnIds.has(sr.id));
  const daySales = db.sales.filter(
    (s) => s.date === targetDate && !isSaleFullyReturned(s, allSaleReturns),
  );
  const dayCashSales = (db.cashSales || []).filter((cs) => cs.date === targetDate);
  const dayLegacyReturns = db.sales.filter(
    (s) => s.date === targetDate && isSaleFullyReturned(s, allSaleReturns),
  );
  const daySaleReturns = allSaleReturns.filter((sr) => sr.date === targetDate);
  const dayReceivings = (db.customerReceivings || []).filter((r) => r.date === targetDate);
  const dayVendorPayments = (db.vendorPayments || []).filter((v) => v.date === targetDate);
  const todayCashSale = dayCashSales.reduce((sum, cs) => sum + Math.max(0, cs.total), 0);
  const todaySale = daySales.reduce((sum, s) => sum + getSaleGrandTotal(s), 0) + todayCashSale;
  const returnsTotal =
    daySaleReturns.reduce((sum, sr) => sum + sr.totalReturnAmount, 0) +
    dayLegacyReturns
      .filter(
        (s) =>
          !daySaleReturns.some(
            (sr) => sr.originalInvoiceId === s.id || sr.originalInvoiceNo === s.invoiceNo,
          ),
      )
      .reduce((sum, s) => sum + getSaleGrandTotal(s), 0);

  const onlineSale = db.onlineState.active
    ? db.onlineState.orders
        .filter((o) => o.date === targetDate && o.status !== 'Cancelled')
        .reduce((sum, o) => sum + o.amount, 0)
    : 0;

  const cashIn =
    daySales.filter((s) => s.paymentMethod === 'Cash').reduce((sum, s) => sum + s.paidAmount, 0) +
    dayCashSales.filter((cs) => cs.method === 'Cash').reduce((sum, cs) => sum + cs.total, 0) +
    dayReceivings.filter((r) => r.method === 'Cash').reduce((sum, r) => sum + r.amount, 0);
  const bankIn =
    daySales.filter((s) => s.paymentMethod === 'Bank').reduce((sum, s) => sum + s.paidAmount, 0) +
    dayCashSales.filter((cs) => cs.method === 'Bank').reduce((sum, cs) => sum + cs.total, 0) +
    dayReceivings.filter((r) => r.method === 'Bank').reduce((sum, r) => sum + r.amount, 0);
  const jazzCashIn =
    daySales.filter((s) => s.paymentMethod === 'JazzCash').reduce((sum, s) => sum + s.paidAmount, 0) +
    dayCashSales.filter((cs) => cs.method === 'JazzCash').reduce((sum, cs) => sum + cs.total, 0) +
    dayReceivings.filter((r) => r.method === 'JazzCash').reduce((sum, r) => sum + r.amount, 0);
  const easyPaisaIn =
    daySales.filter((s) => s.paymentMethod === 'EasyPaisa').reduce((sum, s) => sum + s.paidAmount, 0) +
    dayCashSales.filter((cs) => cs.method === 'EasyPaisa').reduce((sum, cs) => sum + cs.total, 0) +
    dayReceivings.filter((r) => r.method === 'EasyPaisa').reduce((sum, r) => sum + r.amount, 0);

  const todayReceiving = dayReceivings.reduce((sum, r) => sum + r.amount, 0);
  const todayVendorPayment = dayVendorPayments.reduce((sum, v) => sum + v.amount, 0);
  const todayPurchase = db.purchases
    .filter((p) => p.date === targetDate)
    .reduce((sum, p) => sum + p.paidAmount, 0);
  const extraExpense = db.expenses
    .filter((e) => e.date === targetDate)
    .reduce((sum, e) => sum + e.amount, 0);
  const carry = db.carries
    .filter((c) => c.date === targetDate)
    .reduce((sum, c) => sum + c.amount, 0);

  const totalCashAndDigitalIn = cashIn + bankIn + jazzCashIn + easyPaisaIn;
  const netClosing =
    totalCashAndDigitalIn - todayPurchase - todayVendorPayment - extraExpense - carry - returnsTotal;

  return {
    date: targetDate,
    todaySale,
    todayCashSale,
    onlineSale,
    returnsTotal,
    todayReceiving,
    todayVendorPayment,
    cashIn,
    bankIn,
    jazzCashIn,
    easyPaisaIn,
    todayPurchase,
    extraExpense,
    carry,
    netClosing,
  };
}

export function computePartyBalance(
  party: PartyRecord,
  sales: SaleInvoice[],
  purchases: PurchaseRecord[],
  saleReturns: SaleReturnInvoice[] = [],
  vendorPayments: VendorPaymentEntry[] = [],
  customerReceivings: CustomerReceivingEntry[] = [],
  carryInvoices: CarryInvoice[] = [],
): {
  totalBilled: number;
  totalPaid: number;
  totalReturned: number;
  totalEntryPaid: number;
  balance: number;
} {
  const cleanName = party.name.trim().toLowerCase();
  if (party.type === 'customer') {
    const partySales = sales.filter(
      (s) => s.customerName.trim().toLowerCase() === cleanName,
    );
    const partyReturns = saleReturns.filter(
      (sr) => sr.customerName.trim().toLowerCase() === cleanName,
    );
    const partyReceivings = customerReceivings.filter(
      (r) =>
        (r.customerId && r.customerId === party.id) ||
        r.customerName.trim().toLowerCase() === cleanName,
    );
    const partyCarryInvoices = carryInvoices.filter(
      (ci) =>
        (ci.customerId && ci.customerId === party.id) ||
        (ci.customerName || '').trim().toLowerCase() === cleanName,
    );
    const salesBilled = partySales
      .filter(
        (s) =>
          !s.returned ||
          partyReturns.some(
            (sr) =>
              sr.originalInvoiceId === s.id ||
              sr.originalInvoiceNo.toLowerCase() === s.invoiceNo.toLowerCase(),
          ),
      )
      .reduce((sum, s) => sum + getSaleGrandTotal(s), 0);
    const carryBilled = partyCarryInvoices.reduce(
      (sum, ci) => sum + Math.max(0, Number(ci.amount) || 0),
      0,
    );
    const totalBilled = salesBilled + carryBilled;
    const invoicePaid = partySales
      .filter(
        (s) =>
          !s.returned ||
          partyReturns.some(
            (sr) =>
              sr.originalInvoiceId === s.id ||
              sr.originalInvoiceNo.toLowerCase() === s.invoiceNo.toLowerCase(),
          ),
      )
      .reduce((sum, s) => sum + s.paidAmount, 0);
    const carryPaid = partyCarryInvoices.reduce(
      (sum, ci) => sum + Math.max(0, Number(ci.paidAmount) || 0),
      0,
    );
    const totalEntryPaid = partyReceivings.reduce((sum, r) => sum + Math.max(0, r.amount), 0);
    const totalPaid = invoicePaid + carryPaid + totalEntryPaid;
    const totalReturned = partyReturns.reduce((sum, sr) => sum + sr.totalReturnAmount, 0);
    return {
      totalBilled,
      totalPaid,
      totalReturned,
      totalEntryPaid,
      balance: party.openingBalance + totalBilled - totalReturned - totalPaid,
    };
  }
  const seenPurchaseIds = new Set<string>();
  const partyPurchases = purchases.filter((p) => {
    if (seenPurchaseIds.has(p.id)) return false;
    if (!doesPurchaseBelongToVendor(p, party)) return false;
    seenPurchaseIds.add(p.id);
    return true;
  });
  const seenPaymentIds = new Set<string>();
  const partyPayments = vendorPayments.filter((vp) => {
    if (seenPaymentIds.has(vp.id)) return false;
    const matches = vp.vendorId
      ? vp.vendorId === party.id
      : vp.vendorName.trim().toLowerCase() === cleanName;
    if (!matches) return false;
    seenPaymentIds.add(vp.id);
    return true;
  });
  const totalBilled = partyPurchases.reduce(
    (sum, p) => sum + Math.max(0, Number(p.totalCostPkr) || 0),
    0,
  );
  const purchasePaid = partyPurchases.reduce(
    (sum, p) => sum + Math.max(0, Number(p.paidAmount) || 0),
    0,
  );
  const totalEntryPaid = partyPayments.reduce(
    (sum, vp) => sum + Math.max(0, Number(vp.amount) || 0),
    0,
  );
  const totalPaid = purchasePaid + totalEntryPaid;
  return {
    totalBilled,
    totalPaid,
    totalReturned: 0,
    totalEntryPaid,
    balance: (Number(party.openingBalance) || 0) + totalBilled - totalPaid,
  };
}

/**
 * Computes Vendor Ledger Report row totals (Opening, Purchases, Paid, Balance).
 * For NA Gems (`useStoredRmbRatePkr = true`), uses the EXACT same `computeNaGemsVendorPkrSummary`
 * source of truth as the Vendors screen so both screens always match to the rupee.
 * For all other companies (`useStoredRmbRatePkr = false`), preserves `computePartyBalance` unchanged.
 */
export function computeVendorReportTotals(
  vendor: PartyRecord,
  sales: SaleInvoice[],
  purchases: PurchaseRecord[],
  saleReturns: SaleReturnInvoice[] = [],
  vendorPayments: VendorPaymentEntry[] = [],
  customerReceivings: CustomerReceivingEntry[] = [],
  carryInvoices: CarryInvoice[] = [],
  goodsReturns: ABMSDatabase['goodsReturns'] = [],
  useStoredRmbRatePkr = false,
): { opening: number; purchases: number; paid: number; balance: number } {
  if (useStoredRmbRatePkr) {
    const s = computeNaGemsVendorPkrSummary(vendor, purchases, vendorPayments, goodsReturns);
    const opening = Math.round(s.openingBalance);
    const billed = Math.round(s.totalBilledPkr);
    const paid = Math.round(s.totalPaidPkr);
    return {
      opening,
      purchases: billed,
      paid,
      balance: opening + billed - paid,
    };
  }
  const b = computePartyBalance(
    vendor,
    sales,
    purchases,
    saleReturns,
    vendorPayments,
    customerReceivings,
    carryInvoices,
  );
  return {
    opening: Number(vendor.openingBalance) || 0,
    purchases: b.totalBilled,
    paid: b.totalPaid,
    balance: b.balance,
  };
}

/**
 * Returns the single unified vendor list from db.parties (type === 'vendor'),
 * deduplicated by id and sorted A-Z by name.
 */
export function getUnifiedVendors(parties: PartyRecord[]): PartyRecord[] {
  const byId = new Map<string, PartyRecord>();
  for (const p of parties) {
    if (p.type !== 'vendor' || !p.id || !p.name.trim()) continue;
    if (!byId.has(p.id)) {
      byId.set(p.id, p);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    a.name.trim().localeCompare(b.name.trim(), undefined, { sensitivity: 'base' }),
  );
}

/**
 * Matches a purchase to a vendor strictly by vendorId when set.
 * Falls back to case-insensitive supplier name ONLY for legacy purchases without vendorId.
 */
export function doesPurchaseBelongToVendor(
  purchase: PurchaseRecord,
  party: Pick<PartyRecord, 'id' | 'name'>,
): boolean {
  const pVendorId = (purchase.vendorId || '').trim();
  const partyId = (party.id || '').trim();
  if (pVendorId) {
    return Boolean(partyId && pVendorId === partyId);
  }
  const cleanPartyName = (party.name || '').trim().toLowerCase();
  const cleanSupplier = (purchase.supplier || '').trim().toLowerCase();
  return Boolean(cleanPartyName && cleanSupplier && cleanSupplier === cleanPartyName);
}

export function createQuickVendor(
  parties: PartyRecord[],
  input: { name: string; phone?: string; city?: string; openingBalance?: number },
): { ok: boolean; error?: string; created: boolean; vendor?: PartyRecord; nextParties: PartyRecord[] } {
  const cleanName = (input.name || '').trim();
  if (!cleanName) {
    return {
      ok: false,
      error: 'Vendor ka naam likhna lazmi hai.',
      created: false,
      nextParties: parties,
    };
  }
  const cleanPhone = (input.phone || '').trim();
  const cleanCity = (input.city || '').trim();
  const existing = parties.find(
    (p) =>
      p.type === 'vendor' &&
      p.name.trim().toLowerCase() === cleanName.toLowerCase() &&
      (!cleanPhone || !p.phone.trim() || p.phone.trim() === cleanPhone),
  );
  if (existing) {
    return {
      ok: true,
      created: false,
      vendor: existing,
      nextParties: parties,
    };
  }
  const vendor: PartyRecord = {
    id: `vend_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'vendor',
    name: cleanName,
    phone: cleanPhone,
    city: cleanCity,
    openingBalance: Number(input.openingBalance) || 0,
  };
  return {
    ok: true,
    created: true,
    vendor,
    nextParties: [...parties, vendor],
  };
}

export type VendorLedgerRowType =
  | 'opening'
  | 'purchase'
  | 'purchase_payment'
  | 'vendor_payment'
  | 'goods_return';

export interface VendorLedgerRow {
  id: string;
  type: VendorLedgerRowType;
  date: string;
  ref: string;
  description: string;
  /** Payable / deni hai (increases vendor balance) */
  payable: number;
  /** Paid / diye (decreases vendor balance) */
  paid: number;
  /** Optional RMB metadata for RMB purchases */
  amountRmb?: number;
  /** Stored RMB->PKR rate used on this purchase (only when convertRmbUsingStoredRate is enabled) */
  rmbRateUsed?: number;
  /** True when this RMB purchase has no stored rmbRate and no totalCostPkr (never guessed) */
  rmbRateMissing?: boolean;
  /** Converted PKR value (amountRmb * rmbRate) when a stored rate exists */
  convertedPkr?: number;
  /** Optional RMB return metadata */
  returnRmb?: number;
  /** Running vendor payable balance after this row */
  balance: number;
  purchaseId?: string;
}

export interface VendorLedgerStatement {
  openingBalance: number;
  rows: VendorLedgerRow[];
  totalBilled: number;
  totalPaid: number;
  closingBalance: number;
  totalRmbAmount?: number;
  missingRatePurchaseCount?: number;
  missingRateRmbAmount?: number;
  storedRatePurchaseCount?: number;
}

export interface PurchasePkrResolution {
  isRmb: boolean;
  amountRmb: number;
  pkrAmount: number;
  rmbRateUsed?: number;
  rateStatus: 'pkr' | 'stored_pkr' | 'stored_rate' | 'missing_rate';
}

/**
 * Resolves the PKR value of a purchase for NA Gems vendor accounting.
 * STRICT RULE: NEVER guesses a rate and NEVER applies today's settings.rmbRate.
 * - If totalCostPkr > 0: uses totalCostPkr directly (no double conversion).
 * - Else if RMB purchase with stored p.rmbRate > 0: returns roundTo(amountRmb * p.rmbRate, 2).
 * - Else if RMB purchase without stored rate: returns pkrAmount = 0 and rateStatus = 'missing_rate'.
 */
export function resolvePurchasePkrForVendorLedger(p: PurchaseRecord): PurchasePkrResolution {
  const existingPkr = Math.max(0, Number(p.totalCostPkr) || 0);
  const rawRmb =
    typeof p.amountRmb === 'number' && p.amountRmb > 0
      ? p.amountRmb
      : (Number(p.qty) || 0) * (Number(p.centRmb) || 0);
  const isRmb = p.currency === 'RMB' || (existingPkr <= 0 && rawRmb > 0 && Number(p.centRmb) > 0);
  const amountRmb = isRmb ? roundTo(Math.max(0, rawRmb), 6) : 0;
  const storedRate = Number(p.rmbRate) || 0;

  if (!isRmb) {
    return {
      isRmb: false,
      amountRmb: 0,
      pkrAmount: existingPkr,
      rateStatus: 'pkr',
    };
  }

  if (existingPkr > 0) {
    return {
      isRmb: true,
      amountRmb,
      pkrAmount: existingPkr,
      rmbRateUsed: storedRate > 0 ? storedRate : undefined,
      rateStatus: 'stored_pkr',
    };
  }

  if (storedRate > 0 && amountRmb > 0) {
    return {
      isRmb: true,
      amountRmb,
      pkrAmount: roundTo(amountRmb * storedRate, 2),
      rmbRateUsed: storedRate,
      rateStatus: 'stored_rate',
    };
  }

  return {
    isRmb: true,
    amountRmb,
    pkrAmount: 0,
    rateStatus: 'missing_rate',
  };
}

export interface NaGemsVendorPkrSummary {
  openingBalance: number;
  totalBilledPkr: number;
  totalPaidPkr: number;
  balancePkr: number;
  totalRmbAmount: number;
  convertedRmbAmount: number;
  missingRateRmbAmount: number;
  missingRatePurchaseCount: number;
  storedRatePurchaseCount: number;
  missingRatePurchaseIds: string[];
  returnRmbTotal: number;
  hasRmb: boolean;
}

/**
 * Computes strictly PKR totals for a vendor in N.A Gems using ONLY each purchase's
 * stored rmbRate (or existing totalCostPkr). Never guesses a rate and never double-counts.
 */
export function computeNaGemsVendorPkrSummary(
  party: PartyRecord,
  purchases: PurchaseRecord[],
  vendorPayments: VendorPaymentEntry[] = [],
  goodsReturns: ABMSDatabase['goodsReturns'] = [],
): NaGemsVendorPkrSummary {
  const cleanName = (party.name || '').trim().toLowerCase();
  const openingBalance = Number(party.openingBalance) || 0;
  const seenPurchaseIds = new Set<string>();
  let totalBilledPkr = 0;
  let purchasePaidPkr = 0;
  let totalRmbAmount = 0;
  let convertedRmbAmount = 0;
  let missingRateRmbAmount = 0;
  let missingRatePurchaseCount = 0;
  let storedRatePurchaseCount = 0;
  const missingRatePurchaseIds: string[] = [];

  for (const p of purchases) {
    if (seenPurchaseIds.has(p.id)) continue;
    if (!doesPurchaseBelongToVendor(p, party)) continue;
    seenPurchaseIds.add(p.id);

    const res = resolvePurchasePkrForVendorLedger(p);
    totalBilledPkr = roundTo(totalBilledPkr + res.pkrAmount, 2);
    purchasePaidPkr = roundTo(purchasePaidPkr + Math.max(0, Number(p.paidAmount) || 0), 2);

    if (res.isRmb && res.amountRmb > 0) {
      totalRmbAmount += res.amountRmb;
      if (res.rateStatus === 'missing_rate') {
        missingRatePurchaseCount += 1;
        missingRateRmbAmount += res.amountRmb;
        missingRatePurchaseIds.push(p.id);
      } else {
        storedRatePurchaseCount += 1;
        convertedRmbAmount += res.amountRmb;
      }
    }
  }

  const seenPaymentIds = new Set<string>();
  let entryPaidPkr = 0;
  for (const vp of vendorPayments || []) {
    if (seenPaymentIds.has(vp.id)) continue;
    const matches = vp.vendorId
      ? vp.vendorId === party.id
      : vp.vendorName.trim().toLowerCase() === cleanName;
    if (!matches) continue;
    seenPaymentIds.add(vp.id);
    entryPaidPkr = roundTo(entryPaidPkr + Math.max(0, Number(vp.amount) || 0), 2);
  }

  const seenReturnIds = new Set<string>();
  let returnRmbTotal = 0;
  for (const gr of goodsReturns || []) {
    if (seenReturnIds.has(gr.id)) continue;
    const matches = gr.vendorId
      ? gr.vendorId === party.id
      : gr.vendorName.trim().toLowerCase() === cleanName;
    if (!matches) continue;
    seenReturnIds.add(gr.id);
    returnRmbTotal += Math.max(0, Number(gr.amountRmb) || 0);
  }

  const totalPaidPkr = roundTo(purchasePaidPkr + entryPaidPkr, 2);
  const balancePkr = roundTo(openingBalance + totalBilledPkr - totalPaidPkr, 2);
  const roundedTotalRmb = roundTo(totalRmbAmount, 2);
  const roundedConvertedRmb = roundTo(convertedRmbAmount, 2);
  const roundedMissingRmb = roundTo(missingRateRmbAmount, 2);
  const roundedReturnRmb = roundTo(returnRmbTotal, 2);

  return {
    openingBalance,
    totalBilledPkr,
    totalPaidPkr,
    balancePkr,
    totalRmbAmount: roundedTotalRmb,
    convertedRmbAmount: roundedConvertedRmb,
    missingRateRmbAmount: roundedMissingRmb,
    missingRatePurchaseCount,
    storedRatePurchaseCount,
    missingRatePurchaseIds,
    returnRmbTotal: roundedReturnRmb,
    hasRmb: roundedTotalRmb > 0 || roundedReturnRmb > 0,
  };
}

export interface MissingRmbRateGroup {
  key: string;
  vendorId: string;
  vendorName: string;
  batch: string;
  purchaseIds: string[];
  purchaseCount: number;
  totalRmb: number;
}

/**
 * Groups all RMB purchases that have NO stored rmbRate and NO totalCostPkr by vendor + batch
 * so the NA Gems owner can enter the exact rate once per batch/vendor without guessing.
 */
export function collectNaGemsMissingRateGroups(
  purchases: PurchaseRecord[],
  parties: PartyRecord[] = [],
): MissingRmbRateGroup[] {
  const vendorById = new Map<string, PartyRecord>();
  for (const pt of parties) {
    if (pt.type === 'vendor' && pt.id) vendorById.set(pt.id, pt);
  }

  const groups = new Map<string, MissingRmbRateGroup>();
  const seenPurchaseIds = new Set<string>();
  for (const p of purchases) {
    if (seenPurchaseIds.has(p.id)) continue;
    seenPurchaseIds.add(p.id);
    const res = resolvePurchasePkrForVendorLedger(p);
    if (res.rateStatus !== 'missing_rate' || res.amountRmb <= 0) continue;

    const vendorObj = p.vendorId ? vendorById.get(p.vendorId) : undefined;
    const vendorName = (vendorObj?.name || p.supplier || 'Unassigned Vendor').trim();
    const vendorId = (p.vendorId || '').trim();
    const batch = (p.batch || 'No Batch').trim();
    const key = `${vendorId || vendorName.toLowerCase()}__${batch.toLowerCase()}`;

    const existing = groups.get(key);
    if (existing) {
      existing.purchaseIds.push(p.id);
      existing.purchaseCount += 1;
      existing.totalRmb += res.amountRmb;
    } else {
      groups.set(key, {
        key,
        vendorId,
        vendorName,
        batch,
        purchaseIds: [p.id],
        purchaseCount: 1,
        totalRmb: res.amountRmb,
      });
    }
  }

  return Array.from(groups.values())
    .map((g) => ({ ...g, totalRmb: roundTo(g.totalRmb, 2) }))
    .sort((a, b) => {
      const vCmp = a.vendorName.localeCompare(b.vendorName);
      if (vCmp !== 0) return vCmp;
      return a.batch.localeCompare(b.batch);
    });
}

/**
 * Builds chronological vendor ledger rows with separate lines for every purchase
 * (payable / deni hai), every payment paid at purchase time, every standalone vendor payment,
 * and every goods return (RMB), computing an exact running balance.
 *
 * When `convertRmbUsingStoredRate` is true (strictly N.A Gems only), converts RMB purchases
 * using ONLY each purchase's stored `rmbRate` (never guesses a rate).
 */
export function buildVendorLedgerRows(
  party: PartyRecord,
  purchases: PurchaseRecord[],
  vendorPayments: VendorPaymentEntry[] = [],
  goodsReturns: ABMSDatabase['goodsReturns'] = [],
  convertRmbUsingStoredRate = false,
): VendorLedgerStatement {
  const cleanName = party.name.trim().toLowerCase();
  const openingBalance = Number(party.openingBalance) || 0;

  interface DraftEvent {
    sortDate: number;
    orderRank: number;
    tieKey: string;
    row: Omit<VendorLedgerRow, 'balance'>;
  }

  const events: DraftEvent[] = [];
  let totalRmbAmount = 0;
  let missingRatePurchaseCount = 0;
  let missingRateRmbAmount = 0;
  let storedRatePurchaseCount = 0;

  const seenPurchaseIds = new Set<string>();
  for (const p of purchases) {
    if (seenPurchaseIds.has(p.id)) continue;
    if (!doesPurchaseBelongToVendor(p, party)) continue;
    seenPurchaseIds.add(p.id);

    const parsedDate = parseDDMMYYYY(p.date)?.getTime() ?? 0;
    const paidAtPurchase = Math.max(0, Number(p.paidAmount) || 0);
    const isRmb = p.currency === 'RMB';
    const rawRmbAmt = isRmb ? p.amountRmb ?? p.qty * p.centRmb : undefined;

    let billedPkr = Math.max(0, Number(p.totalCostPkr) || 0);
    let rmbRateUsed: number | undefined;
    let rmbRateMissing: boolean | undefined;
    let convertedPkr: number | undefined;
    let rowRmbAmt = rawRmbAmt;

    if (convertRmbUsingStoredRate) {
      const res = resolvePurchasePkrForVendorLedger(p);
      billedPkr = res.pkrAmount;
      if (res.isRmb && res.amountRmb > 0) {
        rowRmbAmt = res.amountRmb;
        totalRmbAmount += res.amountRmb;
        if (res.rateStatus === 'missing_rate') {
          rmbRateMissing = true;
          missingRatePurchaseCount += 1;
          missingRateRmbAmount += res.amountRmb;
        } else {
          rmbRateMissing = false;
          rmbRateUsed = res.rmbRateUsed;
          convertedPkr = res.pkrAmount;
          storedRatePurchaseCount += 1;
        }
      }
    }

    events.push({
      sortDate: parsedDate,
      orderRank: 1,
      tieKey: `${p.id}_a`,
      row: {
        id: `pur_row_${p.id}`,
        type: 'purchase',
        date: p.date,
        ref: p.sku,
        description: `${p.name}${p.batch ? ` (Batch: ${p.batch})` : ''}`,
        payable: billedPkr,
        paid: 0,
        amountRmb: rowRmbAmt,
        rmbRateUsed,
        rmbRateMissing,
        convertedPkr,
        purchaseId: p.id,
      },
    });

    if (paidAtPurchase > 0) {
      events.push({
        sortDate: parsedDate,
        orderRank: 2,
        tieKey: `${p.id}_b`,
        row: {
          id: `pur_paid_${p.id}`,
          type: 'purchase_payment',
          date: p.date,
          ref: p.sku,
          description: `Payment at Purchase (${p.paymentMethod})`,
          payable: 0,
          paid: paidAtPurchase,
          purchaseId: p.id,
        },
      });
    }
  }

  const seenPaymentIds = new Set<string>();
  for (const vp of vendorPayments || []) {
    if (seenPaymentIds.has(vp.id)) continue;
    const matches = vp.vendorId
      ? vp.vendorId === party.id
      : vp.vendorName.trim().toLowerCase() === cleanName;
    if (!matches) continue;
    seenPaymentIds.add(vp.id);

    const parsedDate = parseDDMMYYYY(vp.date)?.getTime() ?? 0;
    const amt = Math.max(0, Number(vp.amount) || 0);
    events.push({
      sortDate: parsedDate,
      orderRank: 3,
      tieKey: vp.id,
      row: {
        id: `vp_${vp.id}`,
        type: 'vendor_payment',
        date: vp.date,
        ref: vp.method,
        description: `Vendor Payment (${vp.method})${vp.note ? ` · ${vp.note}` : ''}${
          vp.isAdvance ? ' [Advance]' : ''
        }`,
        payable: 0,
        paid: amt,
      },
    });
  }

  const seenReturnIds = new Set<string>();
  for (const gr of goodsReturns || []) {
    if (seenReturnIds.has(gr.id)) continue;
    const matches = gr.vendorId
      ? gr.vendorId === party.id
      : gr.vendorName.trim().toLowerCase() === cleanName;
    if (!matches) continue;
    seenReturnIds.add(gr.id);

    const parsedDate = parseDDMMYYYY(gr.date)?.getTime() ?? 0;
    events.push({
      sortDate: parsedDate,
      orderRank: 4,
      tieKey: gr.id,
      row: {
        id: `gr_${gr.id}`,
        type: 'goods_return',
        date: gr.date,
        ref: gr.returnNo,
        description: `Goods Return · ${gr.sku} ${gr.itemName} (Batch: ${gr.batch}, ${gr.qty} ${gr.unit} × ${gr.rateRmb} RMB)${
          gr.reason ? ` — ${gr.reason}` : ''
        }`,
        payable: 0,
        paid: 0,
        returnRmb: Math.max(0, Number(gr.amountRmb) || 0),
      },
    });
  }

  events.sort((a, b) => {
    if (a.sortDate !== b.sortDate) return a.sortDate - b.sortDate;
    if (a.orderRank !== b.orderRank) return a.orderRank - b.orderRank;
    return a.tieKey.localeCompare(b.tieKey);
  });

  let running = openingBalance;
  let totalBilled = 0;
  let totalPaid = 0;
  const rows: VendorLedgerRow[] = [];

  for (const ev of events) {
    running = roundTo(running + ev.row.payable - ev.row.paid, 2);
    totalBilled = roundTo(totalBilled + ev.row.payable, 2);
    totalPaid = roundTo(totalPaid + ev.row.paid, 2);
    rows.push({
      ...ev.row,
      balance: running,
    });
  }

  return {
    openingBalance,
    rows,
    totalBilled,
    totalPaid,
    closingBalance: running,
    ...(convertRmbUsingStoredRate
      ? {
          totalRmbAmount: roundTo(totalRmbAmount, 2),
          missingRatePurchaseCount,
          missingRateRmbAmount: roundTo(missingRateRmbAmount, 2),
          storedRatePurchaseCount,
        }
      : {}),
  };
}

export interface LegacyPurchasePartitionResult {
  changed: boolean;
  autoLinkedCount: number;
  autoLinkedPurchases: PurchaseRecord[];
  nextPurchases: PurchaseRecord[];
  unlinkedPurchases: PurchaseRecord[];
}

/**
 * Links existing purchases that already have an exact unambiguous vendor name match
 * in the unified vendor list (db.parties).
 * Purchases with blank/unknown/ambiguous vendor are NEVER auto-assigned — they are
 * returned in unlinkedPurchases for manual selection by the user.
 */
export function partitionLegacyPurchases(
  purchases: PurchaseRecord[],
  parties: PartyRecord[],
): LegacyPurchasePartitionResult {
  const vendors = getUnifiedVendors(parties);
  const vendorById = new Map<string, PartyRecord>();
  const vendorBucketsByName = new Map<string, PartyRecord[]>();
  for (const v of vendors) {
    vendorById.set(v.id, v);
    const key = v.name.trim().toLowerCase();
    const list = vendorBucketsByName.get(key) || [];
    list.push(v);
    vendorBucketsByName.set(key, list);
  }

  const autoLinkedPurchases: PurchaseRecord[] = [];
  const unlinkedPurchases: PurchaseRecord[] = [];
  let changed = false;

  const nextPurchases = purchases.map((p) => {
    const existingVendorId = (p.vendorId || '').trim();
    if (existingVendorId && vendorById.has(existingVendorId)) {
      return p;
    }

    const cleanSupplier = (p.supplier || '').trim().toLowerCase();
    if (cleanSupplier) {
      const candidates = vendorBucketsByName.get(cleanSupplier) || [];
      if (candidates.length === 1) {
        const matched = candidates[0];
        const linked: PurchaseRecord = {
          ...p,
          vendorId: matched.id,
          supplier: matched.name,
        };
        autoLinkedPurchases.push(linked);
        changed = true;
        return linked;
      }
    }

    unlinkedPurchases.push(p);
    return p;
  });

  return {
    changed,
    autoLinkedCount: autoLinkedPurchases.length,
    autoLinkedPurchases,
    nextPurchases,
    unlinkedPurchases,
  };
}

export function linkLegacyPurchaseToVendor(
  db: ABMSDatabase,
  purchaseId: string,
  vendor: PartyRecord,
): { linked: boolean; updatedPurchase?: PurchaseRecord; updatedItem?: InventoryItem; nextDb: ABMSDatabase } {
  const target = db.purchases.find((p) => p.id === purchaseId);
  if (!target) {
    return { linked: false, nextDb: db };
  }
  const updatedPurchase: PurchaseRecord = {
    ...target,
    vendorId: vendor.id,
    supplier: vendor.name,
  };
  const nextPurchases = db.purchases.map((p) =>
    p.id === purchaseId ? updatedPurchase : p,
  );
  let updatedItem: InventoryItem | undefined;
  const targetSku = target.sku.trim().toUpperCase();
  const nextInventory = db.inventory.map((it) => {
    if (
      it.sku.trim().toUpperCase() === targetSku &&
      (!(it.supplier || '').trim() ||
        it.supplier.trim().toLowerCase() === (target.supplier || '').trim().toLowerCase())
    ) {
      updatedItem = { ...it, supplier: vendor.name };
      return updatedItem;
    }
    return it;
  });
  return {
    linked: true,
    updatedPurchase,
    updatedItem,
    nextDb: {
      ...db,
      purchases: nextPurchases,
      inventory: nextInventory,
    },
  };
}

export function filterSalesForReport(
  sales: SaleInvoice[],
  fromDate?: string,
  toDate?: string,
  modeFilter?: string,
): SaleInvoice[] {
  return sales.filter((s) => {
    if (!isDateInRange(s.date, fromDate, toDate)) return false;
    if (modeFilter && modeFilter !== 'All' && s.paymentMethod !== modeFilter) return false;
    return true;
  });
}

export function filterShipmentsForReport(
  shipments: ShipmentRecord[],
  fromDate?: string,
  toDate?: string,
  modeFilter?: string,
): ShipmentRecord[] {
  return shipments.filter((sh) => {
    if (!isDateInRange(sh.date, fromDate, toDate)) return false;
    if (modeFilter && modeFilter !== 'All' && sh.mode !== modeFilter) return false;
    return true;
  });
}

export function filterLedgerEntries(
  entries: LedgerEntry[],
  fromDate?: string,
  toDate?: string,
): LedgerEntry[] {
  return entries.filter((e) => isDateInRange(e.date, fromDate, toDate));
}

function normalizeAddressForCompare(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function resolveCheckoutShippingAddress(
  shippingInput: string,
  customerBillingAddress?: string,
): string {
  const trimmedShipping = shippingInput.trim();
  if (trimmedShipping) return trimmedShipping;
  return (customerBillingAddress || '').trim();
}

export interface ResolvedInvoiceAddresses {
  customerName: string;
  customerPhone: string;
  billingAddress: string;
  city: string;
  shippingAddress: string;
  showShipTo: boolean;
}

export function resolveInvoiceAddresses(
  invoice: SaleInvoice,
  parties: PartyRecord[],
): ResolvedInvoiceAddresses {
  const matchedCustomer = parties.find(
    (p) =>
      p.type === 'customer' &&
      p.name.trim().toLowerCase() === invoice.customerName.trim().toLowerCase(),
  );

  const customerPhone = (
    invoice.customerPhone !== undefined && invoice.customerPhone !== ''
      ? invoice.customerPhone
      : matchedCustomer?.phone || ''
  ).trim();

  const billingAddress = (
    invoice.billingAddress !== undefined
      ? invoice.billingAddress
      : matchedCustomer?.billingAddress || ''
  ).trim();

  const rawShipping = (invoice.shippingAddress || '').trim();
  const shippingAddress = rawShipping || billingAddress;

  const showShipTo =
    Boolean(shippingAddress) &&
    normalizeAddressForCompare(shippingAddress) !== normalizeAddressForCompare(billingAddress);

  return {
    customerName: invoice.customerName,
    customerPhone,
    billingAddress,
    city: (invoice.city || matchedCustomer?.city || '').trim(),
    shippingAddress,
    showShipTo,
  };
}

export function getSubCategoriesForCategory(
  subCategories: SubCategoryItem[] | undefined,
  categoryName: string,
): SubCategoryItem[] {
  const cleanCat = categoryName.trim().toLowerCase();
  if (!cleanCat || !Array.isArray(subCategories)) return [];
  return subCategories.filter(
    (sc) => sc.category.trim().toLowerCase() === cleanCat,
  );
}

export function canDeleteCategory(
  categoryName: string,
  masterData: MasterDataLists,
  inventory: InventoryItem[],
  purchases: PurchaseRecord[],
): { ok: boolean; reason?: string } {
  const cleanCat = categoryName.trim().toLowerCase();
  const childSubs = (masterData.subCategories || []).filter(
    (sc) => sc.category.trim().toLowerCase() === cleanCat,
  );
  if (childSubs.length > 0) {
    return {
      ok: false,
      reason: `Cannot delete "${categoryName}": ${childSubs.length} sub-categor${
        childSubs.length === 1 ? 'y' : 'ies'
      } still exist under it. Delete or move them first.`,
    };
  }

  const usedInInventory = inventory.filter(
    (it) => it.category.trim().toLowerCase() === cleanCat,
  ).length;
  const usedInPurchases = purchases.filter(
    (p) => p.category.trim().toLowerCase() === cleanCat,
  ).length;

  if (usedInInventory > 0 || usedInPurchases > 0) {
    return {
      ok: false,
      reason: `Cannot delete "${categoryName}": it is still used by ${usedInInventory} stock item(s) and ${usedInPurchases} purchase record(s).`,
    };
  }

  return { ok: true };
}

export function countItemsInSubCategory(
  categoryName: string,
  subCategoryName: string,
  inventory: InventoryItem[],
): number {
  const cleanCat = categoryName.trim().toLowerCase();
  const cleanSub = subCategoryName.trim().toLowerCase();
  if (!cleanCat || !cleanSub) return 0;
  return inventory.filter(
    (it) =>
      it.category.trim().toLowerCase() === cleanCat &&
      (it.subCategory || '').trim().toLowerCase() === cleanSub,
  ).length;
}

export function canDeleteSubCategory(
  subCat: SubCategoryItem,
  inventory: InventoryItem[],
  purchases: PurchaseRecord[],
): { ok: boolean; itemCount: number; purchaseCount: number; reason?: string } {
  const cleanCat = subCat.category.trim().toLowerCase();
  const cleanSub = subCat.name.trim().toLowerCase();
  const itemCount = countItemsInSubCategory(subCat.category, subCat.name, inventory);
  const purchaseCount = purchases.filter(
    (p) =>
      p.category.trim().toLowerCase() === cleanCat &&
      (p.subCategory || '').trim().toLowerCase() === cleanSub,
  ).length;
  if (itemCount > 0 || purchaseCount > 0) {
    return {
      ok: false,
      itemCount,
      purchaseCount,
      reason: `Is sub-category me ${itemCount} item${itemCount === 1 ? '' : 's'} hain${
        purchaseCount > 0 ? ` (${purchaseCount} purchase record)` : ''
      }, is liye delete nahi ho sakti. Pehle items kisi doosri sub-category me move karein.`,
    };
  }
  return { ok: true, itemCount: 0, purchaseCount: 0 };
}

/** Moves items strictly matching (fromCategory, fromSubCategory) to toSubCategory, changing ONLY subCategory. */
export function moveSubCategoryItems(
  inventory: InventoryItem[],
  fromCategory: string,
  fromSubCategory: string,
  toSubCategory: string,
): { nextInventory: InventoryItem[]; movedItems: InventoryItem[] } {
  const cleanCat = fromCategory.trim().toLowerCase();
  const cleanFrom = fromSubCategory.trim().toLowerCase();
  const cleanTo = toSubCategory.trim();
  const movedItems: InventoryItem[] = [];
  const nextInventory = inventory.map((it) => {
    if (
      it.category.trim().toLowerCase() === cleanCat &&
      (it.subCategory || '').trim().toLowerCase() === cleanFrom
    ) {
      const updated = { ...it, subCategory: cleanTo };
      movedItems.push(updated);
      return updated;
    }
    return it;
  });
  return { nextInventory, movedItems };
}

/** Soft-deletes a sub-category into masterData.deletedSubCategories strictly by ID (scoped to parent category). */
export function softDeleteSubCategory(
  masterData: MasterDataLists,
  subId: string,
  deletedAt: string,
  deletedBy?: string,
): MasterDataLists {
  const currentSubs = masterData.subCategories || [];
  const target = currentSubs.find((sc) => sc.id === subId);
  if (!target) return masterData;
  const remaining = currentSubs.filter((sc) => sc.id !== subId);
  const trash = masterData.deletedSubCategories || [];
  const nextTrash = [
    { ...target, deletedAt, ...(deletedBy ? { deletedBy } : {}) },
    ...trash.filter((t) => t.id !== subId),
  ];
  return {
    ...masterData,
    subCategories: remaining,
    deletedSubCategories: nextTrash,
  };
}

/** Restores a soft-deleted sub-category back under its original parent Category. */
export function restoreDeletedSubCategory(
  masterData: MasterDataLists,
  subId: string,
): { ok: boolean; error?: string; nextMasterData: MasterDataLists } {
  const trash = masterData.deletedSubCategories || [];
  const target = trash.find((t) => t.id === subId);
  if (!target) {
    return { ok: false, error: 'Delete ki hui sub-category nahi mili.', nextMasterData: masterData };
  }
  const currentSubs = masterData.subCategories || [];
  const dup = currentSubs.some(
    (sc) =>
      sc.category.trim().toLowerCase() === target.category.trim().toLowerCase() &&
      sc.name.trim().toLowerCase() === target.name.trim().toLowerCase(),
  );
  if (dup) {
    return {
      ok: false,
      error: `"${target.name}" pehle se "${target.category}" me maujood hai.`,
      nextMasterData: masterData,
    };
  }
  const nextCategories = masterData.categories.some(
    (c) => c.trim().toLowerCase() === target.category.trim().toLowerCase(),
  )
    ? masterData.categories
    : [...masterData.categories, target.category];
  return {
    ok: true,
    nextMasterData: {
      ...masterData,
      categories: nextCategories,
      subCategories: [
        ...currentSubs,
        { id: target.id, name: target.name, category: target.category },
      ],
      deletedSubCategories: trash.filter((t) => t.id !== subId),
    },
  };
}

export function canDeleteMasterValue(
  key: 'categories' | 'colours' | 'sizes' | 'shapes' | 'oneTps' | 'units' | 'suppliers',
  value: string,
  masterData: MasterDataLists,
  inventory: InventoryItem[],
  purchases: PurchaseRecord[],
): { ok: boolean; reason?: string } {
  if (key === 'categories') {
    return canDeleteCategory(value, masterData, inventory, purchases);
  }
  const clean = value.trim().toLowerCase();
  if (key === 'suppliers') {
    const invCount = inventory.filter((i) => (i.supplier || '').trim().toLowerCase() === clean).length;
    const purCount = purchases.filter((p) => (p.supplier || '').trim().toLowerCase() === clean).length;
    if (invCount > 0 || purCount > 0) {
      return {
        ok: false,
        reason: `Supplier "${value}" delete nahi ho sakta: ${invCount} item(s) aur ${purCount} purchase record(s) me use ho raha hai.`,
      };
    }
  }
  if (key === 'units') {
    const invCount = inventory.filter((i) => (i.unit || '').trim().toLowerCase() === clean).length;
    const purCount = purchases.filter((p) => (p.unit || '').trim().toLowerCase() === clean).length;
    if (invCount > 0 || purCount > 0) {
      return {
        ok: false,
        reason: `Unit "${value}" delete nahi ho sakta: ${invCount} item(s) aur ${purCount} purchase record(s) me use ho raha hai.`,
      };
    }
  }
  return { ok: true };
}

export function formatCategoryWithSub(category: string, subCategory?: string): string {
  const cat = (category || '').trim();
  const sub = (subCategory || '').trim();
  if (cat && sub) return `${cat} · ${sub}`;
  return cat || sub || '—';
}

// ============================================================
// Dispatch Permissions, Stock Reservation & Sale Return Engine
// ============================================================

export function canUserDispatch(user: UserAccount | null | undefined): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'Owner') return true;
  return Boolean(user.permissions?.canDispatch);
}

export function canUserCreateSaleReturn(user: UserAccount | null | undefined): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'Owner') return true;
  return Boolean(user.permissions?.canCreateSaleReturn);
}

export function canUserViewSaleReturn(user: UserAccount | null | undefined): boolean {
  if (!user || !user.active) return false;
  if (user.role === 'Owner') return true;
  return (
    user.allowedScreens.includes('sale_return') ||
    user.allowedScreens.includes('sale') ||
    Boolean(user.permissions?.canCreateSaleReturn)
  );
}

export function computeReservedStockByItem(sales: SaleInvoice[]): Record<string, number> {
  const reserved: Record<string, number> = {};
  for (const sale of sales) {
    if (sale.dispatched || sale.stockDeducted || sale.returned) continue;
    for (const line of sale.items) {
      const prev = reserved[line.itemId] || 0;
      reserved[line.itemId] = Number((prev + Math.max(0, line.qty)).toFixed(3));
    }
  }
  return reserved;
}

export function getAvailableStockForItem(item: InventoryItem, sales: SaleInvoice[]): number {
  const reservedMap = computeReservedStockByItem(sales);
  const reserved = reservedMap[item.id] || 0;
  return Math.max(0, Number((item.inHand - reserved).toFixed(3)));
}

export function generateNextReturnNo(saleReturns: SaleReturnInvoice[] = []): string {
  let maxNum = 1000;
  for (const sr of saleReturns) {
    const match = /^SR-(\d+)$/i.exec((sr.returnNo || '').trim());
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `SR-${maxNum + 1}`;
}

export function getReturnsForInvoice(
  invoiceId: string,
  invoiceNo: string,
  saleReturns: SaleReturnInvoice[] = [],
): SaleReturnInvoice[] {
  const cleanNo = invoiceNo.trim().toLowerCase();
  return saleReturns.filter(
    (sr) =>
      sr.originalInvoiceId === invoiceId ||
      (sr.originalInvoiceNo || '').trim().toLowerCase() === cleanNo,
  );
}

export function getTotalReturnedAmountForInvoice(
  invoiceId: string,
  invoiceNo: string,
  saleReturns: SaleReturnInvoice[] = [],
): number {
  return getReturnsForInvoice(invoiceId, invoiceNo, saleReturns).reduce(
    (sum, sr) => sum + Math.max(0, sr.totalReturnAmount),
    0,
  );
}

export interface InvoiceItemReturnBreakdown {
  itemId: string;
  sku: string;
  detail: string;
  unit: string;
  ratePkr: number;
  qtySold: number;
  qtyAlreadyReturned: number;
  qtyRemaining: number;
}

export interface InvoiceReturnSummary {
  lines: InvoiceItemReturnBreakdown[];
  returnsForInvoice: SaleReturnInvoice[];
  totalReturnedAmount: number;
  isPartiallyReturned: boolean;
  isFullyReturned: boolean;
}

export function getInvoiceReturnSummary(
  invoice: SaleInvoice,
  saleReturns: SaleReturnInvoice[] = [],
): InvoiceReturnSummary {
  const returnsForInvoice = getReturnsForInvoice(invoice.id, invoice.invoiceNo, saleReturns);
  const returnedByKey: Record<string, number> = {};

  for (const sr of returnsForInvoice) {
    for (const line of sr.items) {
      const key = `${line.itemId}::${line.sku.toUpperCase()}`;
      returnedByKey[key] = Number(((returnedByKey[key] || 0) + line.qtyReturned).toFixed(3));
    }
  }

  // Group original invoice lines by itemId + sku + rate so remaining qty is exact
  const qtyRemainingTracker = { ...returnedByKey };
  const lines: InvoiceItemReturnBreakdown[] = invoice.items.map((it) => {
    const key = `${it.itemId}::${it.sku.toUpperCase()}`;
    const availReturned = qtyRemainingTracker[key] || 0;
    const matchedReturned = Math.min(it.qty, availReturned);
    qtyRemainingTracker[key] = Number(Math.max(0, availReturned - matchedReturned).toFixed(3));
    return {
      itemId: it.itemId,
      sku: it.sku,
      detail: it.detail,
      unit: it.unit,
      ratePkr: it.ratePkr,
      qtySold: it.qty,
      qtyAlreadyReturned: Number(matchedReturned.toFixed(3)),
      qtyRemaining: Number(Math.max(0, it.qty - matchedReturned).toFixed(3)),
    };
  });

  const totalReturnedAmount = returnsForInvoice.reduce(
    (sum, sr) => sum + Math.max(0, sr.totalReturnAmount),
    0,
  );
  const totalSold = lines.reduce((sum, l) => sum + l.qtySold, 0);
  const totalReturnedQty = lines.reduce((sum, l) => sum + l.qtyAlreadyReturned, 0);
  const isFullyReturned = totalSold > 0 && lines.every((l) => l.qtyRemaining <= 0.0001);
  const isPartiallyReturned = totalReturnedQty > 0 && !isFullyReturned;

  return {
    lines,
    returnsForInvoice,
    totalReturnedAmount,
    isPartiallyReturned,
    isFullyReturned,
  };
}

export function applyDispatchInvoice(
  db: ABMSDatabase,
  invoiceId: string,
  actor: UserAccount,
  nowDate: string = formatDateDDMMYYYY(),
  nowDateTime: string = formatPKTDateTime(),
): { ok: boolean; error?: string; alreadyDispatched?: boolean; db: ABMSDatabase } {
  if (!canUserDispatch(actor)) {
    return {
      ok: false,
      error: 'Permission denied: You do not have "Can Dispatch Invoices" permission.',
      db,
    };
  }
  const target = db.sales.find((s) => s.id === invoiceId);
  if (!target) {
    return { ok: false, error: 'Invoice not found.', db };
  }
  // Idempotent & irreversible: once dispatched, NEVER deduct again and NEVER revert!
  if (target.dispatched) {
    return { ok: true, alreadyDispatched: true, db };
  }

  let nextInventory = db.inventory;
  if (!target.stockDeducted) {
    // Aggregate required quantities per itemId across invoice lines
    const reqByItem: Record<string, { qty: number; sku: string }> = {};
    for (const line of target.items) {
      if (line.itemId === 'online_order_item') continue;
      reqByItem[line.itemId] = {
        qty: Number(((reqByItem[line.itemId]?.qty || 0) + line.qty).toFixed(3)),
        sku: line.sku,
      };
    }

    for (const [itemId, req] of Object.entries(reqByItem)) {
      const invItem = db.inventory.find((i) => i.id === itemId);
      if (!invItem) {
        return {
          ok: false,
          error: `Inventory item "${req.sku}" not found. Cannot deduct stock.`,
          db,
        };
      }
      if (req.qty > invItem.inHand) {
        return {
          ok: false,
          error: `Insufficient stock for ${invItem.sku}. In Hand: ${invItem.inHand}, Required: ${req.qty}.`,
          db,
        };
      }
    }

    nextInventory = db.inventory.map((it) => {
      const req = reqByItem[it.id];
      if (!req || req.qty <= 0) return it;
      return {
        ...it,
        inHand: Math.max(0, Number((it.inHand - req.qty).toFixed(3))),
        updatedAt: nowDate,
      };
    });
  }

  const nextSales = db.sales.map((s) =>
    s.id === invoiceId
      ? {
          ...s,
          dispatched: true,
          stockDeducted: true,
          dispatchedBy: actor.name,
          dispatchedByEmail: actor.email,
          dispatchedAt: nowDateTime,
          updatedAt: nowDate,
        }
      : s,
  );

  return {
    ok: true,
    alreadyDispatched: false,
    db: {
      ...db,
      inventory: nextInventory,
      sales: nextSales,
    },
  };
}

export function applyRevertDispatchBlocked(): { ok: false; error: string } {
  return {
    ok: false,
    error: 'Dispatched invoices cannot be reverted to Not Dispatched. Use Sale Return instead.',
  };
}

export function applyUpdateInvoiceDeliveryDate(
  db: ABMSDatabase,
  invoiceId: string,
  deliveryDate: string,
  nowDate: string = formatDateDDMMYYYY(),
): { ok: boolean; error?: string; db: ABMSDatabase } {
  const target = db.sales.find((s) => s.id === invoiceId);
  if (!target) {
    return { ok: false, error: 'Invoice not found.', db };
  }
  const cleanDate = deliveryDate.trim();
  const nextSales = db.sales.map((s) =>
    s.id === invoiceId
      ? { ...s, expectedDelivery: cleanDate, updatedAt: nowDate }
      : s,
  );
  return { ok: true, db: { ...db, sales: nextSales } };
}

export function getSaleReturnBreakdown(sr: Pick<SaleReturnInvoice, 'subtotalReturnAmount' | 'courierCharges' | 'totalReturnAmount'>): {
  subtotal: number;
  courierCharges: number;
  total: number;
} {
  const total = Math.max(0, Math.round(Number(sr.totalReturnAmount) || 0));
  const courierCharges = Math.max(0, Math.round(Number(sr.courierCharges) || 0));
  const subtotal =
    sr.subtotalReturnAmount !== undefined
      ? Math.max(0, Math.round(Number(sr.subtotalReturnAmount) || 0))
      : Math.max(0, total - courierCharges);
  return { subtotal, courierCharges, total };
}

export function applyCreateSaleReturn(
  db: ABMSDatabase,
  input: {
    invoiceId: string;
    items: { itemId: string; sku: string; qty: number }[];
    courierCharges?: number;
    reason?: string;
    actor: UserAccount;
    nowDate?: string;
    nowDateTime?: string;
    existingReturnId?: string;
  },
): {
  ok: boolean;
  error?: string;
  returnInvoice?: SaleReturnInvoice;
  db: ABMSDatabase;
} {
  const { actor, invoiceId, items, reason } = input;
  const cleanCourierCharges = Math.max(0, Math.round(Number(input.courierCharges) || 0));
  const nowDate = input.nowDate || formatDateDDMMYYYY();
  const nowDateTime = input.nowDateTime || formatPKTDateTime();

  if (!canUserCreateSaleReturn(actor)) {
    return {
      ok: false,
      error: 'Permission denied: You do not have "Can Create Sale Return" permission.',
      db,
    };
  }

  const existingReturns = db.saleReturns || [];
  if (input.existingReturnId) {
    const dup = existingReturns.find((sr) => sr.id === input.existingReturnId);
    if (dup) {
      return { ok: true, returnInvoice: dup, db };
    }
  }

  const invoice = db.sales.find((s) => s.id === invoiceId);
  if (!invoice) {
    return { ok: false, error: 'Original sale invoice not found.', db };
  }
  if (!invoice.dispatched) {
    return {
      ok: false,
      error: 'Only Dispatched invoices can have a Sale Return against them.',
      db,
    };
  }

  const summary = getInvoiceReturnSummary(invoice, existingReturns);
  const returnLines: SaleReturnLineItem[] = [];
  const restoreByItemId: Record<string, number> = {};

  for (const req of items) {
    const qty = Number(req.qty) || 0;
    if (qty <= 0) continue;
    const match = summary.lines.find(
      (l) => l.itemId === req.itemId && l.sku.toUpperCase() === req.sku.toUpperCase(),
    );
    if (!match) {
      return {
        ok: false,
        error: `Item "${req.sku}" does not exist on invoice ${invoice.invoiceNo}.`,
        db,
      };
    }
    if (qty > match.qtyRemaining + 0.00001) {
      return {
        ok: false,
        error: `Return qty (${qty}) for ${match.sku} exceeds remaining returnable qty (${match.qtyRemaining}).`,
        db,
      };
    }
    const cleanQty = Number(qty.toFixed(3));
    const amountPkr = Math.round(cleanQty * match.ratePkr);
    returnLines.push({
      itemId: match.itemId,
      sku: match.sku,
      detail: match.detail,
      qtySold: match.qtySold,
      qtyReturned: cleanQty,
      unit: match.unit,
      ratePkr: match.ratePkr,
      amountPkr,
    });
    if (match.itemId !== 'online_order_item') {
      restoreByItemId[match.itemId] = Number(
        ((restoreByItemId[match.itemId] || 0) + cleanQty).toFixed(3),
      );
    }
  }

  if (returnLines.length === 0) {
    return {
      ok: false,
      error: 'Please select at least one item with a return quantity greater than 0.',
      db,
    };
  }

  const subtotalReturnAmount = returnLines.reduce((sum, l) => sum + l.amountPkr, 0);
  const totalReturnAmount = subtotalReturnAmount + cleanCourierCharges;
  const returnNo = generateNextReturnNo(existingReturns);
  const returnInvoice: SaleReturnInvoice = {
    id: input.existingReturnId || `sr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    returnNo,
    originalInvoiceId: invoice.id,
    originalInvoiceNo: invoice.invoiceNo,
    date: nowDate,
    createdAt: nowDateTime,
    createdBy: actor.name,
    createdByEmail: actor.email,
    customerName: invoice.customerName,
    customerPhone: invoice.customerPhone || '',
    billingAddress: invoice.billingAddress || '',
    city: invoice.city,
    items: returnLines,
    subtotalReturnAmount,
    courierCharges: cleanCourierCharges,
    totalReturnAmount,
    reason: (reason || '').trim(),
    stockRestored: true,
    ledgerCredited: true,
  };

  const nextInventory = db.inventory.map((it) => {
    const addQty = restoreByItemId[it.id];
    if (!addQty || addQty <= 0) return it;
    return {
      ...it,
      inHand: Number((it.inHand + addQty).toFixed(3)),
      updatedAt: nowDate,
    };
  });

  const nextSaleReturns = [returnInvoice, ...existingReturns];
  const updatedSummary = getInvoiceReturnSummary(invoice, nextSaleReturns);
  const nextSales = db.sales.map((s) =>
    s.id === invoice.id
      ? {
          ...s,
          returned: updatedSummary.isFullyReturned,
          updatedAt: nowDate,
        }
      : s,
  );

  return {
    ok: true,
    returnInvoice,
    db: {
      ...db,
      inventory: nextInventory,
      sales: nextSales,
      saleReturns: nextSaleReturns,
    },
  };
}

export function applyStaffPermissionUpdate(
  db: ABMSDatabase,
  actor: UserAccount,
  targetUserId: string,
  updates: Partial<Pick<UserAccount['permissions'], 'canDispatch' | 'canCreateSaleReturn'>>,
): { ok: boolean; error?: string; db: ABMSDatabase } {
  if (actor.role !== 'Owner') {
    return {
      ok: false,
      error: 'Only the Owner can change dispatch or sale return permissions.',
      db,
    };
  }
  const target = db.users.find((u) => u.id === targetUserId);
  if (!target) {
    return { ok: false, error: 'User not found.', db };
  }
  if (target.role === 'Owner' || target.locked) {
    return { ok: false, error: 'Owner permissions are locked and always enabled.', db };
  }
  return {
    ok: true,
    db: {
      ...db,
      users: db.users.map((u) =>
        u.id === targetUserId
          ? {
              ...u,
              permissions: {
                ...u.permissions,
                ...updates,
              },
            }
          : u,
      ),
    },
  };
}

// ============================================================
// Rozana Entry (Vendor Payment, Expense, Customer Receiving)
// ============================================================

export function validatePositiveAmount(raw: string | number): {
  ok: boolean;
  value: number;
  error?: string;
} {
  const str = String(raw ?? '').trim();
  if (!str) {
    return { ok: false, value: 0, error: 'Amount is required and must be greater than 0.' };
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num <= 0) {
    return { ok: false, value: 0, error: 'Amount must be greater than 0.' };
  }
  return { ok: true, value: Math.round(num * 100) / 100 };
}

export function canUserManageRozanaEntries(user: UserAccount | null | undefined): boolean {
  if (!user || !user.active) return false;
  return user.role === 'Owner';
}

export type UnifiedDailyEntryType =
  | 'cash_sale'
  | 'customer_receiving'
  | 'vendor_payment'
  | 'expense';

export interface UnifiedDailyEntry {
  id: string;
  type: UnifiedDailyEntryType;
  date: string; // DD.MM.YYYY
  createdAt: string;
  createdAtMs: number;
  partyOrCategory: string;
  note: string;
  method: PaymentMethod;
  accountId?: string;
  accountName?: string;
  amount: number;
  direction: 'in' | 'out';
  isAdvance?: boolean;
  advanceAmount?: number;
  itemName?: string;
  qty?: number;
  unit?: string;
  createdBy: string;
}

export function buildUnifiedDailyEntries(db: ABMSDatabase): UnifiedDailyEntry[] {
  const items: UnifiedDailyEntry[] = [];

  for (const cs of db.cashSales || []) {
    const dt = parseDDMMYYYY(cs.date)?.getTime() || 0;
    items.push({
      id: cs.id,
      type: 'cash_sale',
      date: cs.date,
      createdAt: cs.createdAt || cs.date,
      createdAtMs: cs.createdAtMs || dt,
      partyOrCategory: cs.customerName || 'Walk-in Customer',
      note: [
        `${cs.itemName} (${cs.qty} ${cs.unit})`,
        cs.note || '',
      ]
        .filter(Boolean)
        .join(' · '),
      method: cs.method,
      amount: cs.total,
      direction: 'in',
      itemName: cs.itemName,
      qty: cs.qty,
      unit: cs.unit,
      createdBy: cs.createdBy || 'Owner',
    });
  }

  for (const vp of db.vendorPayments || []) {
    const dt = parseDDMMYYYY(vp.date)?.getTime() || 0;
    items.push({
      id: vp.id,
      type: 'vendor_payment',
      date: vp.date,
      createdAt: vp.createdAt || vp.date,
      createdAtMs: vp.createdAtMs || dt,
      partyOrCategory: vp.vendorName,
      note: vp.note || '',
      method: vp.method,
      accountId: vp.accountId,
      accountName: vp.accountName,
      amount: vp.amount,
      direction: 'out',
      isAdvance: vp.isAdvance,
      advanceAmount: vp.advanceAmount,
      createdBy: vp.createdBy || 'Owner',
    });
  }

  for (const exp of db.expenses || []) {
    const dt = parseDDMMYYYY(exp.date)?.getTime() || 0;
    const category = exp.category || 'Other';
    const note = exp.paidTo || exp.note || exp.detail || '';
    items.push({
      id: exp.id,
      type: 'expense',
      date: exp.date,
      createdAt: exp.createdAt || exp.date,
      createdAtMs: exp.createdAtMs || dt,
      partyOrCategory: category,
      note,
      method: exp.paidBy || 'Cash',
      accountId: exp.accountId,
      accountName: exp.accountName,
      amount: exp.amount,
      direction: 'out',
      createdBy: exp.createdBy || 'Owner',
    });
  }

  for (const cr of db.customerReceivings || []) {
    const dt = parseDDMMYYYY(cr.date)?.getTime() || 0;
    items.push({
      id: cr.id,
      type: 'customer_receiving',
      date: cr.date,
      createdAt: cr.createdAt || cr.date,
      createdAtMs: cr.createdAtMs || dt,
      partyOrCategory: cr.customerName,
      note: cr.note || '',
      method: cr.method,
      accountId: cr.accountId,
      accountName: cr.accountName,
      amount: cr.amount,
      direction: 'in',
      isAdvance: cr.isAdvance,
      advanceAmount: cr.advanceAmount,
      createdBy: cr.createdBy || 'Owner',
    });
  }

  return items.sort((a, b) => {
    const da = parseDDMMYYYY(a.date)?.getTime() || 0;
    const dbDate = parseDDMMYYYY(b.date)?.getTime() || 0;
    if (dbDate !== da) return dbDate - da;
    return (b.createdAtMs || 0) - (a.createdAtMs || 0);
  });
}

export interface AajKaHisabTotals {
  totalCashSale: number;
  totalReceiving: number;
  totalVendorPayment: number;
  totalExpense: number;
  cashIn: number;
  cashOut: number;
  closingCash: number;
  bankDigitalIn: number;
  bankDigitalOut: number;
  netAllMethods: number;
}

export function computeAajKaHisabTotals(entries: UnifiedDailyEntry[]): AajKaHisabTotals {
  let totalCashSale = 0;
  let totalReceiving = 0;
  let totalVendorPayment = 0;
  let totalExpense = 0;
  let cashIn = 0;
  let cashOut = 0;

  for (const e of entries) {
    if (e.type === 'cash_sale') {
      totalCashSale += e.amount;
      if (e.method === 'Cash') cashIn += e.amount;
    } else if (e.type === 'customer_receiving') {
      totalReceiving += e.amount;
      if (e.method === 'Cash') cashIn += e.amount;
    } else if (e.type === 'vendor_payment') {
      totalVendorPayment += e.amount;
      if (e.method === 'Cash') cashOut += e.amount;
    } else if (e.type === 'expense') {
      totalExpense += e.amount;
      if (e.method === 'Cash') cashOut += e.amount;
    }
  }

  const totalIn = totalCashSale + totalReceiving;
  const totalOut = totalVendorPayment + totalExpense;

  return {
    totalCashSale,
    totalReceiving,
    totalVendorPayment,
    totalExpense,
    cashIn,
    cashOut,
    closingCash: cashIn - cashOut,
    bankDigitalIn: totalIn - cashIn,
    bankDigitalOut: totalOut - cashOut,
    netAllMethods: totalIn - totalOut,
  };
}

export function calcCashSaleTotal(qty: number, rate: number, discount: number): number {
  const q = Number.isFinite(qty) ? Math.max(0, qty) : 0;
  const r = Number.isFinite(rate) ? Math.max(0, rate) : 0;
  const d = Number.isFinite(discount) ? Math.max(0, discount) : 0;
  return Math.max(0, Math.round((q * r - d) * 100) / 100);
}

// ============================================================
// Separate Account Balances (Cash, Bank, Easypaisa, JazzCash)
// ============================================================

export function paymentMethodToAccountType(method: PaymentMethod): AccountType | null {
  if (method === 'Bank') return 'bank';
  if (method === 'EasyPaisa') return 'easypaisa';
  if (method === 'JazzCash') return 'jazzcash';
  return null;
}

export function accountTypeToPaymentMethod(type: AccountType): PaymentMethod {
  if (type === 'bank') return 'Bank';
  if (type === 'easypaisa') return 'EasyPaisa';
  return 'JazzCash';
}

export interface AccountBalanceRow {
  id: string;
  label: string;
  subtitle?: string;
  opening: number;
  openingDate?: string;
  received: number;
  vendorPaid: number;
  expense: number;
  balance: number;
  isGeneral?: boolean;
  account?: PaymentAccount;
}

export interface AccountTypeTotals {
  opening: number;
  received: number;
  vendorPaid: number;
  expense: number;
  balance: number;
}

export interface AllAccountBalances {
  cash: AccountBalanceRow;
  bank: AccountBalanceRow[];
  easypaisa: AccountBalanceRow[];
  jazzcash: AccountBalanceRow[];
  totalBank: AccountTypeTotals;
  totalEasypaisa: AccountTypeTotals;
  totalJazzCash: AccountTypeTotals;
  grandTotal: AccountTypeTotals;
}

function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

function sumBalanceRows(rows: AccountBalanceRow[]): AccountTypeTotals {
  return rows.reduce<AccountTypeTotals>(
    (acc, r) => ({
      opening: roundMoney(acc.opening + r.opening),
      received: roundMoney(acc.received + r.received),
      vendorPaid: roundMoney(acc.vendorPaid + r.vendorPaid),
      expense: roundMoney(acc.expense + r.expense),
      balance: roundMoney(acc.balance + r.balance),
    }),
    { opening: 0, received: 0, vendorPaid: 0, expense: 0, balance: 0 },
  );
}

export function formatPaymentAccountLabel(account: PaymentAccount): string {
  if (account.type === 'bank') {
    const base = account.name && account.title && account.name !== account.title
      ? `${account.name} — ${account.title}`
      : account.name || account.title;
    return account.accountNumber ? `${base} (${account.accountNumber})` : base;
  }
  return account.accountNumber ? `${account.title || account.name} (${account.accountNumber})` : account.title || account.name;
}

export function computeAccountBalances(db: ABMSDatabase): AllAccountBalances {
  const accounts = db.paymentAccounts || [];
  const receivings = db.customerReceivings || [];
  const vendorPayments = db.vendorPayments || [];
  const expenses = db.expenses || [];

  // 1) Cash Balance
  const cashOpening = Number(db.cashOpening?.amount) || 0;
  const cashReceived = receivings
    .filter((r) => r.method === 'Cash')
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const cashVendorPaid = vendorPayments
    .filter((v) => v.method === 'Cash')
    .reduce((s, v) => s + (Number(v.amount) || 0), 0);
  const cashExpense = expenses
    .filter((e) => (e.paidBy || 'Cash') === 'Cash')
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const cash: AccountBalanceRow = {
    id: 'cash',
    label: 'Cash in Hand',
    opening: roundMoney(cashOpening),
    openingDate: db.cashOpening?.date,
    received: roundMoney(cashReceived),
    vendorPaid: roundMoney(cashVendorPaid),
    expense: roundMoney(cashExpense),
    balance: roundMoney(cashOpening + cashReceived - cashVendorPaid - cashExpense),
  };

  // Helper for Bank / Easypaisa / JazzCash
  const buildGroup = (
    type: AccountType,
    method: PaymentMethod,
    generalLabel: string,
  ): AccountBalanceRow[] => {
    const typeAccounts = accounts.filter((a) => a.type === type);
    const validIds = new Set(typeAccounts.map((a) => a.id));

    const rows: AccountBalanceRow[] = typeAccounts.map((acc) => {
      const opening = Number(acc.openingBalance) || 0;
      const received = receivings
        .filter((r) => r.method === method && r.accountId === acc.id)
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);
      const vendorPaid = vendorPayments
        .filter((v) => v.method === method && v.accountId === acc.id)
        .reduce((s, v) => s + (Number(v.amount) || 0), 0);
      const expense = expenses
        .filter((e) => e.paidBy === method && e.accountId === acc.id)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      return {
        id: acc.id,
        label: type === 'bank' ? acc.name || acc.title : acc.title || acc.name,
        subtitle:
          type === 'bank'
            ? [acc.title && acc.title !== acc.name ? acc.title : '', acc.accountNumber || '']
                .filter(Boolean)
                .join(' · ')
            : acc.accountNumber || '',
        opening: roundMoney(opening),
        openingDate: acc.openingDate,
        received: roundMoney(received),
        vendorPaid: roundMoney(vendorPaid),
        expense: roundMoney(expense),
        balance: roundMoney(opening + received - vendorPaid - expense),
        account: acc,
      };
    });

    // Legacy entries with no selected account (or deleted account) go into General bucket
    const genRec = receivings
      .filter((r) => r.method === method && (!r.accountId || !validIds.has(r.accountId)))
      .reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const genVp = vendorPayments
      .filter((v) => v.method === method && (!v.accountId || !validIds.has(v.accountId)))
      .reduce((s, v) => s + (Number(v.amount) || 0), 0);
    const genExp = expenses
      .filter((e) => e.paidBy === method && (!e.accountId || !validIds.has(e.accountId)))
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);

    if (genRec !== 0 || genVp !== 0 || genExp !== 0) {
      rows.push({
        id: `${type}_general`,
        label: generalLabel,
        opening: 0,
        received: roundMoney(genRec),
        vendorPaid: roundMoney(genVp),
        expense: roundMoney(genExp),
        balance: roundMoney(genRec - genVp - genExp),
        isGeneral: true,
      });
    }

    return rows;
  };

  const bank = buildGroup('bank', 'Bank', 'Bank (General)');
  const easypaisa = buildGroup('easypaisa', 'EasyPaisa', 'Easypaisa (General)');
  const jazzcash = buildGroup('jazzcash', 'JazzCash', 'JazzCash (General)');

  const totalBank = sumBalanceRows(bank);
  const totalEasypaisa = sumBalanceRows(easypaisa);
  const totalJazzCash = sumBalanceRows(jazzcash);

  const grandTotal: AccountTypeTotals = {
    opening: roundMoney(cash.opening + totalBank.opening + totalEasypaisa.opening + totalJazzCash.opening),
    received: roundMoney(cash.received + totalBank.received + totalEasypaisa.received + totalJazzCash.received),
    vendorPaid: roundMoney(cash.vendorPaid + totalBank.vendorPaid + totalEasypaisa.vendorPaid + totalJazzCash.vendorPaid),
    expense: roundMoney(cash.expense + totalBank.expense + totalEasypaisa.expense + totalJazzCash.expense),
    balance: roundMoney(cash.balance + totalBank.balance + totalEasypaisa.balance + totalJazzCash.balance),
  };

  return {
    cash,
    bank,
    easypaisa,
    jazzcash,
    totalBank,
    totalEasypaisa,
    totalJazzCash,
    grandTotal,
  };
}

export function resolveCarryInvoiceCustomer(
  inv: CarryInvoice,
  parties: PartyRecord[],
): { name: string; phone: string; party?: PartyRecord } {
  if (inv.customerId) {
    const matched = parties.find((p) => p.type === 'customer' && p.id === inv.customerId);
    if (matched) {
      return {
        name: matched.name,
        phone: matched.phone || inv.customerPhone || '',
        party: matched,
      };
    }
  }
  return {
    name: inv.customerName,
    phone: inv.customerPhone || '',
  };
}

export function getShipmentModePrefix(mode: FreightMode): 'BS' | 'BA' {
  return mode === 'By Air' ? 'BA' : 'BS';
}

export function formatDateForShipmentNo(dateStr: string): string {
  const clean = (dateStr || '').trim();
  const dmyMatch = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, '0')}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[3]}`;
  }
  const isoMatch = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
  }
  const fallback = formatDateDDMMYYYY();
  return fallback.replace(/\./g, '-');
}

export function isStandardShipmentNumber(value?: string): boolean {
  if (!value) return false;
  return /^(BS|BA)-\d{2}-\d{2}-\d{4}-\d{3,}$/.test(value.trim().toUpperCase());
}

export function generateNextShipmentNumber(
  shipments: ShipmentRecord[],
  mode: FreightMode,
  dateDDMMYYYY: string,
  excludeShipmentId?: string,
): string {
  const modePrefix = getShipmentModePrefix(mode);
  const datePart = formatDateForShipmentNo(dateDDMMYYYY);
  const prefix = `${modePrefix}-${datePart}-`;
  let maxSeq = 0;
  for (const s of shipments) {
    if (excludeShipmentId && s.id === excludeShipmentId) continue;
    const candidate = (s.shipmentNumber || '').trim().toUpperCase();
    if (!candidate.startsWith(prefix)) continue;
    const seqNum = parseInt(candidate.slice(prefix.length), 10);
    if (Number.isFinite(seqNum) && seqNum > maxSeq) {
      maxSeq = seqNum;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function migrateLegacyShipmentNumbers(
  shipments: ShipmentRecord[],
): { shipments: ShipmentRecord[]; changed: boolean } {
  if (!Array.isArray(shipments) || shipments.length === 0) {
    return { shipments: [], changed: false };
  }
  let changed = false;
  const used = new Set<string>();
  const cloned = shipments.map((s) => ({ ...s }));

  // First pass: record already-valid unique shipment numbers
  for (const s of cloned) {
    const num = (s.shipmentNumber || '').trim().toUpperCase();
    if (isStandardShipmentNumber(num) && !used.has(num)) {
      s.shipmentNumber = num;
      used.add(num);
    }
  }

  // Second pass: assign sequential BS/BA-DD-MM-YYYY-NNN oldest-first for missing/duplicate ones
  const pendingIndices = cloned
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => {
      const num = (s.shipmentNumber || '').trim().toUpperCase();
      return !isStandardShipmentNumber(num) || !used.has(num);
    })
    .sort((a, b) => {
      const ta = parseDDMMYYYY(a.s.date)?.getTime() || 0;
      const tb = parseDDMMYYYY(b.s.date)?.getTime() || 0;
      if (ta !== tb) return ta - tb;
      return a.idx - b.idx;
    });

  // Track duplicates separately so first owner keeps its number and second gets a fresh one
  const assignedCountByNum = new Map<string, number>();
  for (const s of cloned) {
    const num = (s.shipmentNumber || '').trim().toUpperCase();
    if (isStandardShipmentNumber(num)) {
      assignedCountByNum.set(num, (assignedCountByNum.get(num) || 0) + 1);
    }
  }

  const assignedTracker: ShipmentRecord[] = cloned.filter((s) =>
    isStandardShipmentNumber(s.shipmentNumber),
  );

  for (const { idx } of pendingIndices) {
    const target = cloned[idx];
    const modePrefix = getShipmentModePrefix(target.mode);
    const datePart = formatDateForShipmentNo(target.date);
    const prefix = `${modePrefix}-${datePart}-`;
    let seq = 1;
    let candidate = `${prefix}${String(seq).padStart(3, '0')}`;
    while (used.has(candidate)) {
      seq += 1;
      candidate = `${prefix}${String(seq).padStart(3, '0')}`;
    }
    target.shipmentNumber = candidate;
    used.add(candidate);
    assignedTracker.push(target);
    changed = true;
  }

  // Also fix any exact duplicate numbers that appeared more than once
  const seenAfter = new Set<string>();
  for (const s of cloned) {
    const num = (s.shipmentNumber || '').trim().toUpperCase();
    if (seenAfter.has(num)) {
      const nextNo = generateNextShipmentNumber(cloned, s.mode, s.date, s.id);
      s.shipmentNumber = nextNo;
      seenAfter.add(nextNo);
      changed = true;
    } else {
      seenAfter.add(num);
    }
  }

  return { shipments: cloned, changed };
}

export function getShipmentCode(
  shipment: Pick<ShipmentRecord, 'id' | 'shipmentNumber'>,
): string {
  const custom = (shipment.shipmentNumber || '').trim();
  if (custom) return custom.toUpperCase();
  return `SHP-${shipment.id.slice(-5).toUpperCase()}`;
}

export function computeShipmentPartyTotal(party: Pick<ShipmentPartyEntry, 'items'>): number {
  return (party.items || []).reduce(
    (sum, item) => sum + (Number(item.amount) || (Number(item.qty) || 0) * (Number(item.rate) || 0)),
    0,
  );
}

export function computeShipmentGrandTotal(parties: ShipmentPartyEntry[] = []): number {
  return parties.reduce((sum, p) => sum + computeShipmentPartyTotal(p), 0);
}

export function parseBoxAndWeightFromText(text?: string): { box: number; weightKg: number } {
  if (!text || !text.trim()) return { box: 0, weightKg: 0 };
  let box = 0;
  let weightKg = 0;
  const boxRegex = /(\d+(?:\.\d+)?)\s*(?:boxes|box|balls|ball|bales|bale|cartons|carton|ctn|pkts?|packets?)\b/gi;
  const kgRegex = /(\d+(?:\.\d+)?)\s*(?:kgs?|kilos?)\b/gi;

  let m: RegExpExecArray | null;
  while ((m = boxRegex.exec(text)) !== null) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val > 0) box += val;
  }
  while ((m = kgRegex.exec(text)) !== null) {
    const val = parseFloat(m[1]);
    if (Number.isFinite(val) && val > 0) weightKg += val;
  }

  return {
    box: Math.round(box * 100) / 100,
    weightKg: Math.round(weightKg * 100) / 100,
  };
}

export function resolveShipmentPartyItemBoxWeight(
  item: Pick<ShipmentPartyItem, 'box' | 'weightKg' | 'qty' | 'detail'>,
): { box: number; weightKg: number } {
  const parsed = parseBoxAndWeightFromText(item.detail);
  const rawBox = Number(item.box);
  const rawWeight = Number(item.weightKg);
  const rawQty = Number(item.qty);

  const box =
    Number.isFinite(rawBox) && rawBox > 0
      ? rawBox
      : parsed.box > 0
      ? parsed.box
      : 0;

  const weightKg =
    Number.isFinite(rawWeight) && rawWeight > 0
      ? rawWeight
      : parsed.weightKg > 0
      ? parsed.weightKg
      : Number.isFinite(rawQty) && rawQty > 0
      ? rawQty
      : 0;

  return {
    box: Math.round(box * 100) / 100,
    weightKg: Math.round(weightKg * 100) / 100,
  };
}

export function computeShipmentPartyBoxWeight(
  party: Pick<ShipmentPartyEntry, 'items'>,
): { totalBox: number; totalWeightKg: number } {
  let totalBox = 0;
  let totalWeightKg = 0;
  for (const item of party.items || []) {
    const bw = resolveShipmentPartyItemBoxWeight(item);
    totalBox += bw.box;
    totalWeightKg += bw.weightKg;
  }
  return {
    totalBox: Math.round(totalBox * 100) / 100,
    totalWeightKg: Math.round(totalWeightKg * 100) / 100,
  };
}

export function computeShipmentTotalBoxWeight(
  parties: ShipmentPartyEntry[] = [],
): { totalBox: number; totalWeightKg: number } {
  let totalBox = 0;
  let totalWeightKg = 0;
  for (const party of parties) {
    const bw = computeShipmentPartyBoxWeight(party);
    totalBox += bw.totalBox;
    totalWeightKg += bw.totalWeightKg;
  }
  return {
    totalBox: Math.round(totalBox * 100) / 100,
    totalWeightKg: Math.round(totalWeightKg * 100) / 100,
  };
}

export function migrateLegacyShipmentPartyDetails(
  shipments: ShipmentRecord[],
): { shipments: ShipmentRecord[]; changed: boolean } {
  if (!Array.isArray(shipments) || shipments.length === 0) {
    return { shipments: [], changed: false };
  }
  let changed = false;
  const next = shipments.map((sh) => {
    if (sh.parties && sh.parties.length > 0) {
      let shChanged = false;
      const upgradedParties = sh.parties.map((p) => {
        const upgradedItems = (p.items || []).map((it) => {
          const bw = resolveShipmentPartyItemBoxWeight(it);
          const curBox = Number(it.box) || 0;
          const curWeight = Number(it.weightKg) || 0;
          const curQty = Number(it.qty) || 0;
          const needsUpdate =
            curBox !== bw.box || curWeight !== bw.weightKg || (bw.weightKg > 0 && curQty !== bw.weightKg);
          if (needsUpdate) shChanged = true;
          return {
            ...it,
            box: bw.box,
            weightKg: bw.weightKg,
            qty: bw.weightKg > 0 ? bw.weightKg : curQty,
          };
        });
        const totals = computeShipmentPartyBoxWeight({ items: upgradedItems });
        if ((Number(p.totalBox) || 0) !== totals.totalBox || (Number(p.totalWeightKg) || 0) !== totals.totalWeightKg) {
          shChanged = true;
        }
        return {
          ...p,
          items: upgradedItems,
          totalBox: totals.totalBox,
          totalWeightKg: totals.totalWeightKg,
        };
      });

      const grand = computeShipmentTotalBoxWeight(upgradedParties);
      const nextBox = grand.totalBox > 0 ? grand.totalBox : sh.box;
      const nextWeight = grand.totalWeightKg > 0 ? grand.totalWeightKg : sh.weight;
      const carrierRate = Number(sh.rate) || 0;
      const nextAmount =
        carrierRate > 0 && nextWeight > 0
          ? Math.round(nextWeight * carrierRate * 100) / 100
          : sh.amount;

      if (
        shChanged ||
        nextBox !== sh.box ||
        nextWeight !== sh.weight ||
        (carrierRate > 0 && nextWeight > 0 && nextAmount !== sh.amount)
      ) {
        changed = true;
        return {
          ...sh,
          parties: upgradedParties,
          box: nextBox,
          weight: nextWeight,
          amount: nextAmount,
        };
      }
      return sh;
    }

    // Legacy shipment without structured parties: parse Box/KG if missing or clearly outdated
    const parsed = parseBoxAndWeightFromText(sh.detail);
    const nextBox = parsed.box > 0 && (Number(sh.box) || 0) !== parsed.box ? parsed.box : sh.box;
    const nextWeight =
      parsed.weightKg > 0 && (Number(sh.weight) || 0) <= 0 ? parsed.weightKg : sh.weight;
    if (nextBox !== sh.box || nextWeight !== sh.weight) {
      changed = true;
      return {
        ...sh,
        box: nextBox,
        weight: nextWeight,
      };
    }
    return sh;
  });

  return { shipments: next, changed };
}

export function migrateLegacyCarryInvoices(
  carryInvoices: CarryInvoice[] = [],
  shipments: ShipmentRecord[] = [],
): { carryInvoices: CarryInvoice[]; changed: boolean } {
  if (!Array.isArray(carryInvoices) || carryInvoices.length === 0) {
    return { carryInvoices: [], changed: false };
  }
  let changed = false;
  const next = carryInvoices.map((inv) => {
    const curWeight = Number(inv.totalWeightKg) || 0;
    const curBoxes = Number(inv.boxCount) || 0;
    const curRate = Number(inv.ratePerKg) || 0;
    const curAmt = Number(inv.amount) || 0;
    const hasLineItems = Array.isArray(inv.lineItems) && inv.lineItems.length > 0;
    const hasZeroWeightLine =
      hasLineItems &&
      inv.lineItems!.some(
        (li) => li.received !== false && (Number(li.totalWeightKg) || 0) <= 0,
      );
    const hasMissingLineAmount =
      hasLineItems &&
      inv.lineItems!.some(
        (li) =>
          li.received !== false &&
          (Number(li.totalWeightKg) || 0) > 0 &&
          (Number(li.ratePerKg) || 0) > 0 &&
          (Number(li.amount) || 0) <= 0,
      );
    const needsAmountRecalc = curWeight > 0 && curRate > 0 && curAmt <= 0;

    if (
      curWeight > 0 &&
      curBoxes > 0 &&
      !hasZeroWeightLine &&
      !hasMissingLineAmount &&
      !needsAmountRecalc
    ) {
      return inv;
    }

    // Try matching linked shipment & party
    const resolved = resolveCarryInvoiceShipment(inv, shipments);
    const matchedParty = resolved?.shipment?.parties?.find(
      (p) =>
        (inv.linkedShipmentPartyId && p.id === inv.linkedShipmentPartyId) ||
        (inv.linkedShipmentPartyName &&
          p.partyName.trim().toLowerCase() === inv.linkedShipmentPartyName.trim().toLowerCase()) ||
        (inv.customerName &&
          p.partyName.trim().toLowerCase() === inv.customerName.trim().toLowerCase()),
    );

    let recoveredBoxes = curBoxes;
    let recoveredWeight = curWeight;
    let updatedLineItems = inv.lineItems;
    let itemChanged = false;

    if (matchedParty) {
      const partyTotals = computeShipmentPartyBoxWeight(matchedParty);
      if (recoveredBoxes <= 0 && partyTotals.totalBox > 0) recoveredBoxes = partyTotals.totalBox;
      if (recoveredWeight <= 0 && partyTotals.totalWeightKg > 0) {
        recoveredWeight = partyTotals.totalWeightKg;
      }
      if ((!hasLineItems || hasZeroWeightLine) && matchedParty.items.length > 0) {
        itemChanged = true;
        updatedLineItems = matchedParty.items.map((it, idx) => {
          const bw = resolveShipmentPartyItemBoxWeight(it);
          const existingLi = inv.lineItems?.[idx];
          const liRate = Number(existingLi?.ratePerKg) || curRate;
          const liWeight =
            (Number(existingLi?.totalWeightKg) || 0) > 0
              ? Number(existingLi!.totalWeightKg)
              : bw.weightKg;
          const liBoxes =
            (Number(existingLi?.boxCount) || 0) > 0
              ? Number(existingLi!.boxCount)
              : bw.box || 1;
          const amt = liWeight > 0 && liRate > 0 ? Math.round(liWeight * liRate * 100) / 100 : 0;
          return {
            id: existingLi?.id || `ci_item_mig_${inv.id}_${idx}`,
            source: 'shipment' as const,
            invoiceNumber: existingLi?.invoiceNumber || inv.linkedInvoiceNo || '',
            description:
              existingLi?.description ||
              (it.remarks ? `${it.detail} (${it.remarks})` : it.detail || 'Box / Ball (Packets)'),
            boxCount: liBoxes,
            totalWeightKg: liWeight,
            qty: liWeight,
            ratePerKg: liRate,
            amount: amt,
            received: existingLi?.received !== false,
            remarks: existingLi?.remarks ?? it.remarks,
            itemId: existingLi?.itemId ?? it.itemId,
            sku: existingLi?.sku ?? it.sku,
          };
        });
        if (recoveredBoxes <= 0) {
          recoveredBoxes = updatedLineItems.reduce((s, li) => s + (Number(li.boxCount) || 0), 0);
        }
        if (recoveredWeight <= 0) {
          recoveredWeight =
            Math.round(
              updatedLineItems.reduce((s, li) => s + (Number(li.totalWeightKg) || 0), 0) * 100,
            ) / 100;
        }
      }
    } else if (hasLineItems) {
      let sumB = 0;
      let sumW = 0;
      updatedLineItems = inv.lineItems!.map((li) => {
        const parsed = parseBoxAndWeightFromText(li.description);
        const boxCount = (Number(li.boxCount) || 0) > 0 ? Number(li.boxCount) : parsed.box || 1;
        const totalWeightKg =
          (Number(li.totalWeightKg) || 0) > 0 ? Number(li.totalWeightKg) : parsed.weightKg;
        const rate = Number(li.ratePerKg) || curRate;
        const amount =
          totalWeightKg > 0 && rate > 0
            ? Math.round(totalWeightKg * rate * 100) / 100
            : Number(li.amount) || 0;
        if (
          boxCount !== (Number(li.boxCount) || 0) ||
          totalWeightKg !== (Number(li.totalWeightKg) || 0) ||
          totalWeightKg !== (Number(li.qty) || 0) ||
          amount !== (Number(li.amount) || 0)
        ) {
          itemChanged = true;
        }
        sumB += boxCount;
        sumW += totalWeightKg;
        return { ...li, boxCount, totalWeightKg, qty: totalWeightKg, ratePerKg: rate, amount };
      });
      if (recoveredBoxes <= 0 && sumB > 0) recoveredBoxes = sumB;
      if (recoveredWeight <= 0 && sumW > 0) recoveredWeight = Math.round(sumW * 100) / 100;
    }

    if (recoveredBoxes !== curBoxes || recoveredWeight !== curWeight || itemChanged || needsAmountRecalc) {
      changed = true;
      const recalcSub =
        updatedLineItems && updatedLineItems.length > 0
          ? updatedLineItems.reduce((s, li) => s + (Number(li.amount) || 0), 0)
          : recoveredWeight > 0 && curRate > 0
          ? Math.round(recoveredWeight * curRate * 100) / 100
          : inv.subTotal ?? inv.amount;
      const freight = Number(inv.cargoFreightCharges) || 0;
      const nextAmt = curAmt <= 0 && recalcSub > 0 ? Math.round((recalcSub + freight) * 100) / 100 : inv.amount;
      return {
        ...inv,
        boxCount: recoveredBoxes,
        totalWeightKg: recoveredWeight,
        lineItems: updatedLineItems,
        subTotal: (Number(inv.subTotal) || 0) <= 0 ? recalcSub : inv.subTotal,
        amount: nextAmt,
      };
    }

    return inv;
  });

  return { carryInvoices: next, changed };
}

export function buildCarryInvoiceQrUrl(
  origin: string,
  inv: Pick<CarryInvoice, 'invoiceNo' | 'customerName' | 'amount' | 'shipmentNumber'>,
): string {
  const base = origin || 'https://abms.local';
  const params = new URLSearchParams({
    carry: inv.invoiceNo,
    cust: inv.customerName || '',
    amt: String(Math.round(Number(inv.amount) || 0)),
  });
  if (inv.shipmentNumber) params.set('shp', inv.shipmentNumber);
  return `${base}/?${params.toString()}`;
}

export function parseScannedInvoiceCode(
  raw: string,
): { kind: 'sale' | 'carry' | 'sale_return' | 'unknown'; invoiceNo: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { kind: 'unknown', invoiceNo: '' };
  try {
    const url = new URL(trimmed);
    const carryParam = url.searchParams.get('carry') || url.searchParams.get('ci');
    if (carryParam) return { kind: 'carry', invoiceNo: carryParam.trim() };
    const returnParam = url.searchParams.get('sr') || url.searchParams.get('return');
    if (returnParam) return { kind: 'sale_return', invoiceNo: returnParam.trim() };
    const saleParam = url.searchParams.get('inv') || url.searchParams.get('sale');
    if (saleParam) return { kind: 'sale', invoiceNo: saleParam.trim() };
  } catch {
    // Plain invoice number string
  }
  const upper = trimmed.toUpperCase();
  if (upper.startsWith('CI-') || upper.startsWith('CARRY-')) {
    return { kind: 'carry', invoiceNo: trimmed };
  }
  if (upper.startsWith('SR-') || upper.startsWith('RET-')) {
    return { kind: 'sale_return', invoiceNo: trimmed };
  }
  if (upper.startsWith('NA-') || upper.startsWith('INV-') || upper.startsWith('SALE-')) {
    return { kind: 'sale', invoiceNo: trimmed };
  }
  return { kind: 'unknown', invoiceNo: trimmed };
}

export function buildShipmentDetailSummary(parties: ShipmentPartyEntry[] = []): string {
  return parties
    .filter((p) => p.partyName.trim() || p.items.some((i) => i.detail.trim() || (Number(i.box) || 0) > 0 || (Number(i.weightKg) || 0) > 0))
    .map((p) => {
      const itemText = p.items
        .filter((i) => i.detail.trim() || (Number(i.box) || 0) > 0 || (Number(i.weightKg) || 0) > 0)
        .map((i) => {
          const bw = resolveShipmentPartyItemBoxWeight(i);
          const parts: string[] = [];
          if (i.detail.trim()) parts.push(i.detail.trim());
          if (bw.box > 0) parts.push(`${bw.box} Box`);
          if (bw.weightKg > 0) parts.push(`${bw.weightKg} kg`);
          return parts.join(' ');
        })
        .join(', ');
      return itemText ? `${p.partyName.trim()}: ${itemText}` : p.partyName.trim();
    })
    .filter(Boolean)
    .join(' | ');
}

export function getCarryInvoiceForShipmentParty(
  carryInvoices: CarryInvoice[] = [],
  shipment: Pick<ShipmentRecord, 'id' | 'shipmentNumber'>,
  party: Pick<ShipmentPartyEntry, 'id' | 'partyName'>,
): CarryInvoice | null {
  const targetShipId = shipment.id;
  const targetShipNo = getShipmentCode(shipment).trim().toUpperCase();
  const targetPartyId = (party.id || '').trim();
  const targetPartyName = (party.partyName || '').trim().toLowerCase();

  for (const inv of carryInvoices) {
    const invShipNo = (inv.shipmentNumber || '').trim().toUpperCase();
    const matchesShipment =
      (inv.linkedShipmentId && inv.linkedShipmentId === targetShipId) ||
      (targetShipNo && invShipNo === targetShipNo);
    if (!matchesShipment) continue;

    if (targetPartyId && inv.linkedShipmentPartyId && inv.linkedShipmentPartyId === targetPartyId) {
      return inv;
    }
    const invPartyName = (inv.linkedShipmentPartyName || inv.customerName || '')
      .trim()
      .toLowerCase();
    if (targetPartyName && invPartyName === targetPartyName) {
      return inv;
    }
  }
  return null;
}

export function deductInventoryForCarryInvoice(
  inventory: InventoryItem[],
  invoice: CarryInvoice,
): { inventory: InventoryItem[]; deductedItems: { itemId: string; qty: number }[] } {
  if (invoice.stockDeducted) {
    return { inventory, deductedItems: invoice.deductedItems || [] };
  }
  const sourceItems = (invoice.lineItems || []).filter((li) => li.received !== false);
  const qtyByItemId = new Map<string, number>();

  for (const li of sourceItems) {
    const qty = Number(li.qty ?? li.totalWeightKg ?? 0);
    if (qty <= 0) continue;
    let matched: InventoryItem | undefined;
    if (li.itemId) {
      matched = inventory.find((it) => it.id === li.itemId);
    }
    if (!matched && li.sku) {
      const cleanSku = li.sku.trim().toLowerCase();
      matched = inventory.find((it) => it.sku.trim().toLowerCase() === cleanSku);
    }
    if (matched) {
      qtyByItemId.set(matched.id, (qtyByItemId.get(matched.id) || 0) + qty);
    }
  }

  if (qtyByItemId.size === 0) {
    return { inventory, deductedItems: [] };
  }

  const deductedItems: { itemId: string; qty: number }[] = [];
  const nextInventory = inventory.map((it) => {
    const dec = qtyByItemId.get(it.id);
    if (!dec) return it;
    const actualDec = Math.min(Math.max(0, it.inHand), dec);
    deductedItems.push({ itemId: it.id, qty: actualDec });
    return {
      ...it,
      inHand: Math.max(0, Number((it.inHand - actualDec).toFixed(4))),
    };
  });

  return { inventory: nextInventory, deductedItems };
}

export function restoreInventoryForCarryInvoice(
  inventory: InventoryItem[],
  invoice: CarryInvoice | undefined | null,
): InventoryItem[] {
  if (!invoice || !invoice.stockDeducted || !invoice.deductedItems?.length) {
    return inventory;
  }
  const restoreMap = new Map<string, number>();
  for (const entry of invoice.deductedItems) {
    if (!entry.itemId || entry.qty <= 0) continue;
    restoreMap.set(entry.itemId, (restoreMap.get(entry.itemId) || 0) + entry.qty);
  }
  if (restoreMap.size === 0) return inventory;
  return inventory.map((it) => {
    const add = restoreMap.get(it.id);
    if (!add) return it;
    return {
      ...it,
      inHand: Number((it.inHand + add).toFixed(4)),
    };
  });
}

export function getShipmentEffectiveRate(shipment: Pick<ShipmentRecord, 'rate' | 'amount' | 'weight'>): number {
  const r = Number(shipment.rate) || 0;
  if (r > 0) return r;
  const w = Number(shipment.weight) || 0;
  const amt = Number(shipment.amount) || 0;
  if (w > 0 && amt > 0) {
    return Math.round((amt / w) * 100) / 100;
  }
  return 0;
}

export interface ResolvedCarryShipment {
  linked: boolean;
  shipment?: ShipmentRecord;
  shipmentId: string;
  shipmentCode: string;
  supplier: string;
  date: string;
  mode: 'By Sea' | 'By Air';
  box: number;
  weight: number;
  days: number;
  detail: string;
  rate: number;
  amount: number;
  paid: number;
}

export function resolveCarryInvoiceShipment(
  inv: CarryInvoice,
  shipments: ShipmentRecord[] = [],
): ResolvedCarryShipment | null {
  let matched: ShipmentRecord | undefined;
  if (inv.linkedShipmentId) {
    matched = shipments.find((s) => s.id === inv.linkedShipmentId);
  }
  if (!matched && inv.shipmentNumber) {
    const cleanCode = inv.shipmentNumber.trim().toUpperCase();
    matched = shipments.find(
      (s) =>
        getShipmentCode(s).toUpperCase() === cleanCode ||
        (s.shipmentNumber || '').trim().toUpperCase() === cleanCode,
    );
  }

  if (matched) {
    return {
      linked: true,
      shipment: matched,
      shipmentId: matched.id,
      shipmentCode: getShipmentCode(matched),
      supplier: matched.supplier || inv.shipmentSupplier || '',
      date: matched.date || inv.shipmentDate || inv.date,
      mode: matched.mode || inv.via,
      box: Number(matched.box) || 0,
      weight: Number(matched.weight) || 0,
      days: Number(matched.days) || 0,
      detail: matched.detail || inv.shipmentDetail || '',
      rate: Number(matched.rate) || 0,
      amount: Number(matched.amount) || 0,
      paid: Number(matched.paid) || 0,
    };
  }

  if (
    inv.linkedShipmentId ||
    inv.shipmentDetail ||
    inv.shipmentSupplier ||
    inv.shipmentDays !== undefined ||
    inv.shipmentRate !== undefined ||
    inv.shipmentAmount !== undefined ||
    inv.shipmentPaid !== undefined
  ) {
    return {
      linked: false,
      shipmentId: inv.linkedShipmentId || '',
      shipmentCode: inv.shipmentNumber || '',
      supplier: inv.shipmentSupplier || '',
      date: inv.shipmentDate || inv.date,
      mode: inv.via,
      box: Number(inv.boxCount) || 0,
      weight: Number(inv.totalWeightKg) || 0,
      days: Number(inv.shipmentDays) || 0,
      detail: inv.shipmentDetail || '',
      rate: Number(inv.shipmentRate) || 0,
      amount: Number(inv.shipmentAmount) || 0,
      paid: Number(inv.shipmentPaid) || 0,
    };
  }

  return null;
}

export function generateNextCarryShipmentNo(
  existingCarryInvoices: CarryInvoice[],
  year = new Date().getFullYear(),
): string {
  const prefix = `SHP-${year}-`;
  let maxSeq = 0;
  for (const inv of existingCarryInvoices) {
    const s = inv.shipmentNumber || '';
    if (s.startsWith(prefix)) {
      const n = parseInt(s.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  const next = maxSeq + 1;
  return `${prefix}${String(next).padStart(5, '0')}`;
}
