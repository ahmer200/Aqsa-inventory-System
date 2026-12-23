import type {
  ABMSDatabase,
  AccountType,
  CarryInvoice,
  CustomerReceivingEntry,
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

export function getShipmentStatus(amount: number, paid: number): 'Paid' | 'Partial' | 'Unpaid' {
  if (amount <= 0) return 'Paid';
  if (paid >= amount) return 'Paid';
  if (paid > 0) return 'Partial';
  return 'Unpaid';
}

export function generateNextSku(inventory: InventoryItem[]): string {
  let maxNum = 0;
  for (const item of inventory) {
    const match = /^ABMS-(\d+)$/i.exec(item.sku.trim());
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `ABMS-${String(maxNum + 1).padStart(3, '0')}`;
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

export function buildInvoiceQrUrl(
  appOrigin: string,
  sale: Pick<SaleInvoice, 'invoiceNo' | 'customerName' | 'city' | 'grandTotal' | 'date'>,
): string {
  const cleanOrigin = appOrigin.replace(/\/+$/, '');
  const params = new URLSearchParams({
    inv: sale.invoiceNo,
    cust: sale.customerName,
    city: sale.city,
    amt: String(Math.round(sale.grandTotal)),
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
  const saleReturns = db.saleReturns || [];
  const vendorPayments = db.vendorPayments || [];
  const customerReceivings = db.customerReceivings || [];
  const activeSales = db.sales.filter((s) => !s.returned);

  // Total Payment Due reflects real customer udhaar (opening + billed - returns - invoice paid - customer receiving)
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
    );
    return sum + Math.max(0, bal.balance);
  }, 0);
  const unlistedInvoiceDue = activeSales
    .filter((s) => !knownCustomerNames.has(s.customerName.trim().toLowerCase()))
    .reduce((sum, s) => {
      const returnedAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, saleReturns);
      const netTotal = Math.max(0, s.grandTotal - returnedAmt);
      return sum + Math.max(0, netTotal - s.paidAmount);
    }, 0);
  const paymentDue = partyDue + unlistedInvoiceDue;

  const pendingSaleCount = activeSales.filter((s) => {
    const returnedAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, saleReturns);
    const netTotal = Math.max(0, s.grandTotal - returnedAmt);
    return netTotal - s.paidAmount > 0;
  }).length;
  const notDispatchedCount = db.sales.filter((s) => !s.dispatched && !s.returned).length;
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
  const daySales = db.sales.filter((s) => s.date === targetDate && !s.returned);
  const dayCashSales = (db.cashSales || []).filter((cs) => cs.date === targetDate);
  const dayLegacyReturns = db.sales.filter((s) => s.date === targetDate && s.returned);
  const daySaleReturns = (db.saleReturns || []).filter((sr) => sr.date === targetDate);
  const dayReceivings = (db.customerReceivings || []).filter((r) => r.date === targetDate);
  const dayVendorPayments = (db.vendorPayments || []).filter((v) => v.date === targetDate);
  const todayCashSale = dayCashSales.reduce((sum, cs) => sum + Math.max(0, cs.total), 0);
  const todaySale = daySales.reduce((sum, s) => sum + s.grandTotal, 0) + todayCashSale;
  const returnsTotal =
    daySaleReturns.reduce((sum, sr) => sum + sr.totalReturnAmount, 0) +
    dayLegacyReturns
      .filter(
        (s) =>
          !daySaleReturns.some(
            (sr) => sr.originalInvoiceId === s.id || sr.originalInvoiceNo === s.invoiceNo,
          ),
      )
      .reduce((sum, s) => sum + s.grandTotal, 0);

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
    const totalBilled = partySales
      .filter(
        (s) =>
          !s.returned ||
          partyReturns.some(
            (sr) =>
              sr.originalInvoiceId === s.id ||
              sr.originalInvoiceNo.toLowerCase() === s.invoiceNo.toLowerCase(),
          ),
      )
      .reduce((sum, s) => sum + s.grandTotal, 0);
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
    const totalEntryPaid = partyReceivings.reduce((sum, r) => sum + Math.max(0, r.amount), 0);
    const totalPaid = invoicePaid + totalEntryPaid;
    const totalReturned = partyReturns.reduce((sum, sr) => sum + sr.totalReturnAmount, 0);
    return {
      totalBilled,
      totalPaid,
      totalReturned,
      totalEntryPaid,
      balance: party.openingBalance + totalBilled - totalReturned - totalPaid,
    };
  }
  const partyPurchases = purchases.filter(
    (p) => p.supplier.trim().toLowerCase() === cleanName,
  );
  const partyPayments = vendorPayments.filter(
    (vp) =>
      (vp.vendorId && vp.vendorId === party.id) ||
      vp.vendorName.trim().toLowerCase() === cleanName,
  );
  const totalBilled = partyPurchases.reduce((sum, p) => sum + p.totalCostPkr, 0);
  const purchasePaid = partyPurchases.reduce((sum, p) => sum + p.paidAmount, 0);
  const totalEntryPaid = partyPayments.reduce((sum, vp) => sum + Math.max(0, vp.amount), 0);
  const totalPaid = purchasePaid + totalEntryPaid;
  return {
    totalBilled,
    totalPaid,
    totalReturned: 0,
    totalEntryPaid,
    balance: party.openingBalance + totalBilled - totalPaid,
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

export function applyCreateSaleReturn(
  db: ABMSDatabase,
  input: {
    invoiceId: string;
    items: { itemId: string; sku: string; qty: number }[];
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

  const totalReturnAmount = returnLines.reduce((sum, l) => sum + l.amountPkr, 0);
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

export function getShipmentCode(shipment: Pick<ShipmentRecord, 'id'>): string {
  return `SHP-${shipment.id.slice(-5).toUpperCase()}`;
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
    matched = shipments.find((s) => getShipmentCode(s) === cleanCode);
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
