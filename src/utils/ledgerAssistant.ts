import type { ABMSDatabase, PartyRecord } from '../types/abms';
import { computePartyBalance, isSaleFullyReturned } from './calculations';
import { parseDDMMYYYY } from './dateUtils';

export const HIGH_BALANCE_THRESHOLD_PKR = 50000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type PartyHealthStatus = 'good' | 'average' | 'slow';
export type StockOrderStatus = 'urgent' | 'soon' | 'normal' | 'high' | 'no_sale';

export interface PartyAnalysisRow {
  partyId: string;
  partyName: string;
  city: string;
  phone: string;
  totalMallTaken: number;
  totalPaymentGiven: number;
  balance: number;
  lastPaymentDate: string | null;
  daysSinceLastPayment: number | null;
  avgPaymentDelayDays: number;
  status: PartyHealthStatus;
  statusTextEn: string;
  statusTextUr: string;
}

export interface SlowPaymentAlertRow {
  partyId: string;
  partyName: string;
  balance: number;
  daysPending: number;
  lastPaymentDate: string;
}

export interface OrderSuggestionRow {
  itemId: string;
  sku: string;
  itemName: string;
  unit: string;
  last30DaysSaleQty: number;
  currentStockQty: number;
  dailyAvgSale: number;
  daysStockLeft: number | null;
  suggestedOrderQty: number;
  status: StockOrderStatus;
  suggestionTextEn: string;
  suggestionTextUr: string;
}

function toLocalDayStart(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function daysBetween(fromDate: Date, toDate: Date): number {
  const diff = toLocalDayStart(toDate) - toLocalDayStart(fromDate);
  return Math.max(0, Math.floor(diff / MS_PER_DAY));
}

function formatQtyClean(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
}

export function computePartyAnalysis(
  db: ABMSDatabase,
  referenceDate: Date = new Date(),
): PartyAnalysisRow[] {
  const saleReturns = db.saleReturns || [];
  const vendorPayments = db.vendorPayments || [];
  const customerReceivings = db.customerReceivings || [];
  const customerParties = db.parties.filter((p) => p.type === 'customer');

  const knownNames = new Set(customerParties.map((p) => p.name.trim().toLowerCase()));
  const syntheticParties: PartyRecord[] = [];
  for (const s of db.sales) {
    const clean = (s.customerName || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!knownNames.has(key)) {
      knownNames.add(key);
      syntheticParties.push({
        id: `unlisted_${key.replace(/[^a-z0-9]+/g, '_')}`,
        type: 'customer',
        name: clean,
        phone: s.customerPhone || '',
        city: s.city || '',
        openingBalance: 0,
      });
    }
  }

  const allCustomers = [...customerParties, ...syntheticParties];

  const rows: PartyAnalysisRow[] = allCustomers.map((party) => {
    const cleanName = party.name.trim().toLowerCase();
    const bal = computePartyBalance(
      party,
      db.sales,
      db.purchases,
      saleReturns,
      vendorPayments,
      customerReceivings,
      db.carryInvoices || [],
    );

    const partySales = db.sales
      .filter((s) => !isSaleFullyReturned(s, saleReturns) && s.customerName.trim().toLowerCase() === cleanName)
      .sort((a, b) => {
        const da = parseDDMMYYYY(a.date)?.getTime() || 0;
        const dbDate = parseDDMMYYYY(b.date)?.getTime() || 0;
        return da - dbDate;
      });

    const partyReceivings = customerReceivings.filter(
      (r) =>
        (r.customerId && r.customerId === party.id) ||
        r.customerName.trim().toLowerCase() === cleanName,
    );

    // Collect all payment events with parsed dates
    const paymentDates: { dateStr: string; parsed: Date }[] = [];
    for (const r of partyReceivings) {
      if (r.amount <= 0) continue;
      const d = parseDDMMYYYY(r.date);
      if (d) paymentDates.push({ dateStr: r.date, parsed: d });
    }
    for (const s of partySales) {
      if (s.paidAmount <= 0) continue;
      const d = parseDDMMYYYY(s.date);
      if (d) paymentDates.push({ dateStr: s.date, parsed: d });
    }
    paymentDates.sort((a, b) => a.parsed.getTime() - b.parsed.getTime());

    const lastPayment = paymentDates.length > 0 ? paymentDates[paymentDates.length - 1] : null;
    const lastPaymentDate = lastPayment ? lastPayment.dateStr : null;
    const daysSinceLastPayment = lastPayment
      ? daysBetween(lastPayment.parsed, referenceDate)
      : null;

    // Average Payment Delay (in days)
    const delaySamples: number[] = [];
    const invoiceDates = partySales
      .map((s) => parseDDMMYYYY(s.date))
      .filter((d): d is Date => Boolean(d));

    if (partyReceivings.length > 0 && invoiceDates.length > 0) {
      for (const r of partyReceivings) {
        const rd = parseDDMMYYYY(r.date);
        if (!rd || r.amount <= 0) continue;
        // Find the latest invoice on or before this receiving date
        const priorInvoices = invoiceDates.filter((id) => id.getTime() <= rd.getTime());
        if (priorInvoices.length > 0) {
          const baseInv = priorInvoices[priorInvoices.length - 1];
          delaySamples.push(daysBetween(baseInv, rd));
        }
      }
    }

    if (bal.balance > 0) {
      if (daysSinceLastPayment !== null) {
        delaySamples.push(daysSinceLastPayment);
      } else if (invoiceDates.length > 0) {
        // Never paid yet — delay is days since earliest invoice
        delaySamples.push(daysBetween(invoiceDates[0], referenceDate));
      }
    }

    const avgPaymentDelayDays =
      bal.balance <= 0 && delaySamples.length === 0
        ? 0
        : delaySamples.length > 0
        ? Math.round(delaySamples.reduce((sum, n) => sum + n, 0) / delaySamples.length)
        : 0;

    // Automatic Party Status
    let status: PartyHealthStatus;
    let statusTextEn: string;
    let statusTextUr: string;

    if (bal.balance > HIGH_BALANCE_THRESHOLD_PKR && avgPaymentDelayDays > 30) {
      status = 'slow';
      statusTextEn = 'Slow Payment - Mall Zyada, Payment Slow';
      statusTextUr = 'سست ادائیگی - مال زیادہ، ادائیگی سست';
    } else if (avgPaymentDelayDays >= 16 && avgPaymentDelayDays <= 30) {
      status = 'average';
      statusTextEn = 'Average Payment Delay';
      statusTextUr = 'اوسط ادائیگی (16-30 دن)';
    } else {
      status = 'good';
      statusTextEn = 'Fast Payment - Good Party';
      statusTextUr = 'تیز ادائیگی - اچھی پارٹی';
    }

    return {
      partyId: party.id,
      partyName: party.name,
      city: party.city || '',
      phone: party.phone || '',
      totalMallTaken: Math.round(bal.totalBilled),
      totalPaymentGiven: Math.round(bal.totalPaid),
      balance: Math.round(bal.balance),
      lastPaymentDate,
      daysSinceLastPayment,
      avgPaymentDelayDays,
      status,
      statusTextEn,
      statusTextUr,
    };
  });

  // Sort by Highest Balance Remaining on Top
  return rows.sort((a, b) => {
    if (b.balance !== a.balance) return b.balance - a.balance;
    return (b.daysSinceLastPayment || 0) - (a.daysSinceLastPayment || 0);
  });
}

export function computeSlowPaymentAlerts(
  partyAnalyses: PartyAnalysisRow[],
): SlowPaymentAlertRow[] {
  return partyAnalyses
    .filter(
      (p) =>
        p.balance > 0 &&
        p.daysSinceLastPayment !== null &&
        p.daysSinceLastPayment > 30 &&
        p.lastPaymentDate !== null,
    )
    .map((p) => ({
      partyId: p.partyId,
      partyName: p.partyName,
      balance: p.balance,
      daysPending: p.daysSinceLastPayment!,
      lastPaymentDate: p.lastPaymentDate!,
    }))
    .sort((a, b) => {
      if (b.daysPending !== a.daysPending) return b.daysPending - a.daysPending;
      return b.balance - a.balance;
    });
}

export function computeOrderSuggestions(
  db: ABMSDatabase,
  referenceDate: Date = new Date(),
): OrderSuggestionRow[] {
  const refDayStart = toLocalDayStart(referenceDate);
  const isWithinLast30Days = (dateStr: string): boolean => {
    const parsed = parseDDMMYYYY(dateStr);
    if (!parsed) return false;
    const diffDays = Math.floor((refDayStart - toLocalDayStart(parsed)) / MS_PER_DAY);
    return diffDays >= 0 && diffDays <= 30;
  };

  // Aggregate last 30 days sold qty by itemId (and SKU fallback)
  const soldByItemId = new Map<string, number>();
  const soldBySku = new Map<string, number>();

  const addQty = (itemId: string | undefined, sku: string | undefined, delta: number) => {
    if (itemId) {
      soldByItemId.set(itemId, (soldByItemId.get(itemId) || 0) + delta);
    }
    const cleanSku = (sku || '').trim().toUpperCase();
    if (cleanSku) {
      soldBySku.set(cleanSku, (soldBySku.get(cleanSku) || 0) + delta);
    }
  };

  for (const sale of db.sales) {
    if (isSaleFullyReturned(sale, db.saleReturns || []) || !isWithinLast30Days(sale.date)) continue;
    for (const line of sale.items) {
      addQty(line.itemId, line.sku, Math.max(0, Number(line.qty) || 0));
    }
  }

  for (const cs of db.cashSales || []) {
    if (!isWithinLast30Days(cs.date)) continue;
    addQty(cs.itemId, cs.sku, Math.max(0, Number(cs.qty) || 0));
  }

  for (const sr of db.saleReturns || []) {
    if (!isWithinLast30Days(sr.date)) continue;
    for (const line of sr.items) {
      addQty(line.itemId, line.sku, -Math.max(0, Number(line.qtyReturned) || 0));
    }
  }

  const orderRank: Record<StockOrderStatus, number> = {
    urgent: 0,
    soon: 1,
    normal: 2,
    high: 3,
    no_sale: 4,
  };

  const rows: OrderSuggestionRow[] = db.inventory.map((item) => {
    const byId = soldByItemId.get(item.id);
    const bySku = soldBySku.get((item.sku || '').trim().toUpperCase());
    const rawSold = byId !== undefined ? byId : bySku || 0;
    const last30DaysSaleQty = Math.max(0, Number(rawSold.toFixed(2)));
    const currentStockQty = Math.max(0, Number(item.inHand) || 0);
    const dailyAvgSale = last30DaysSaleQty / 30;
    const daysStockLeft =
      dailyAvgSale > 0 ? Math.round((currentStockQty / dailyAvgSale) * 10) / 10 : null;
    const suggestedOrderQty =
      dailyAvgSale > 0 ? Math.max(0, Math.round(dailyAvgSale * 45 - currentStockQty)) : 0;

    let status: StockOrderStatus;
    let suggestionTextEn: string;
    let suggestionTextUr: string;

    if (dailyAvgSale === 0) {
      status = 'no_sale';
      suggestionTextEn = 'Sale Nahi Hai - Order Mat Karo';
      suggestionTextUr = 'فروخت نہیں ہے - آرڈر نہ کریں';
    } else if (daysStockLeft !== null && daysStockLeft < 10) {
      status = 'urgent';
      suggestionTextEn = `URGENT - Order Karo (${formatQtyClean(suggestedOrderQty)} Order Karo, 45 Din Chalega)`;
      suggestionTextUr = `فوری - آرڈر کریں (${formatQtyClean(suggestedOrderQty)} منگوائیں، 45 دن چلے گا)`;
    } else if (daysStockLeft !== null && daysStockLeft >= 10 && daysStockLeft <= 20) {
      status = 'soon';
      suggestionTextEn = `Jald Order Karo (${formatQtyClean(suggestedOrderQty)} Order Karo, 45 Din Chalega)`;
      suggestionTextUr = `جلد آرڈر کریں (${formatQtyClean(suggestedOrderQty)} منگوائیں، 45 دن چلے گا)`;
    } else if (daysStockLeft !== null && daysStockLeft > 45) {
      status = 'high';
      suggestionTextEn = 'Order Mat Karo - Stock Zyada Hai';
      suggestionTextUr = 'آرڈر نہ کریں - اسٹاک زیادہ ہے';
    } else {
      status = 'normal';
      suggestionTextEn = 'Stock Theek Hai';
      suggestionTextUr = 'اسٹاک مناسب ہے';
    }

    return {
      itemId: item.id,
      sku: item.sku,
      itemName: item.name,
      unit: item.unit,
      last30DaysSaleQty,
      currentStockQty,
      dailyAvgSale: Number(dailyAvgSale.toFixed(2)),
      daysStockLeft,
      suggestedOrderQty,
      status,
      suggestionTextEn,
      suggestionTextUr,
    };
  });

  return rows.sort((a, b) => {
    const rankDiff = orderRank[a.status] - orderRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.daysStockLeft !== null && b.daysStockLeft !== null) {
      return a.daysStockLeft - b.daysStockLeft;
    }
    return b.last30DaysSaleQty - a.last30DaysSaleQty;
  });
}
