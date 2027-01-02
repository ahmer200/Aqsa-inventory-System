import type {
  ABMSDatabase,
  DamageEntryRecord,
  DarazOrderRecord,
  InventoryItem,
} from '../types/abms';
import { getSaleGrandTotal } from './calculations';
import { parseDDMMYYYY } from './dateUtils';
import { resolveItemUnitCostPkr, roundPkr } from './darazOrders';
import { getActiveSaleReturns } from './stockMovements';

export type ProfitDatePreset =
  | 'today'
  | 'yesterday'
  | 'this_week'
  | 'last_7_days'
  | 'this_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'last_12_months'
  | 'custom';

export interface ProfitDateRange {
  preset: ProfitDatePreset;
  from: Date;
  to: Date;
  label: string;
  useMonthlyBuckets: boolean;
}

export const PROFIT_PRESET_LABELS: { id: ProfitDatePreset; label: string }[] = [
  { id: 'today', label: 'Aaj (Daily)' },
  { id: 'yesterday', label: 'Kal' },
  { id: 'this_week', label: 'Is Haftay' },
  { id: 'last_7_days', label: 'Pichlay 7 Din' },
  { id: 'this_month', label: 'Is Mahinay' },
  { id: 'last_3_months', label: 'Pichlay 3 Mahinay' },
  { id: 'last_6_months', label: 'Pichlay 6 Mahinay' },
  { id: 'last_12_months', label: 'Pichlay 12 Mahinay' },
  { id: 'custom', label: 'Custom Range' },
];

export const CHART_COLORS = {
  cost: '#3B82F6', // Blue
  expense: '#F59E0B', // Amber
  damage: '#EF4444', // Red
  profit: '#10B981', // Green
  loss: '#DC2626', // Strong Red
  counter: '#6366F1', // Indigo
  daraz: '#F85606', // Daraz Orange
  cash: '#14B8A6', // Teal
  onlineOther: '#A855F7', // Purple
};

export const EXPENSE_SLICE_COLORS = [
  '#F59E0B',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#6366F1',
  '#F97316',
  '#64748B',
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function addDays(d: Date, days: number): Date {
  const n = new Date(d.getTime());
  n.setDate(n.getDate() + days);
  return n;
}

function toDayKey(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

function toMonthKey(d: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`;
}

function toIsoSortDay(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function toIsoSortMonth(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${d.getFullYear()}-${mm}`;
}

export function resolveProfitDateRange(
  preset: ProfitDatePreset,
  now: Date = new Date(),
  customFrom?: string,
  customTo?: string,
): ProfitDateRange {
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);
  const label = PROFIT_PRESET_LABELS.find((p) => p.id === preset)?.label || 'Is Mahinay';

  switch (preset) {
    case 'today':
      return { preset, from: todayStart, to: todayEnd, label, useMonthlyBuckets: false };
    case 'yesterday': {
      const y = addDays(todayStart, -1);
      return { preset, from: startOfDay(y), to: endOfDay(y), label, useMonthlyBuckets: false };
    }
    case 'this_week': {
      const day = todayStart.getDay(); // 0=Sun, 1=Mon
      const offset = day === 0 ? 6 : day - 1;
      const mon = addDays(todayStart, -offset);
      return { preset, from: startOfDay(mon), to: todayEnd, label, useMonthlyBuckets: false };
    }
    case 'last_7_days':
      return { preset, from: startOfDay(addDays(todayStart, -6)), to: todayEnd, label, useMonthlyBuckets: false };
    case 'this_month': {
      const first = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      return { preset, from: first, to: todayEnd, label, useMonthlyBuckets: false };
    }
    case 'last_3_months': {
      const start = new Date(now.getFullYear(), now.getMonth() - 2, 1, 0, 0, 0, 0);
      return { preset, from: start, to: todayEnd, label, useMonthlyBuckets: true };
    }
    case 'last_6_months': {
      const start = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);
      return { preset, from: start, to: todayEnd, label, useMonthlyBuckets: true };
    }
    case 'last_12_months': {
      const start = new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0, 0);
      return { preset, from: start, to: todayEnd, label, useMonthlyBuckets: true };
    }
    case 'custom': {
      const f = customFrom ? parseDDMMYYYY(customFrom) || new Date(customFrom) : null;
      const t = customTo ? parseDDMMYYYY(customTo) || new Date(customTo) : null;
      const from = f && !isNaN(f.getTime()) ? startOfDay(f) : new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      const to = t && !isNaN(t.getTime()) ? endOfDay(t) : todayEnd;
      const diffDays = Math.abs((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
      return { preset, from, to, label: 'Custom Range', useMonthlyBuckets: diffDays > 62 };
    }
  }
}

export function getPreviousPeriodRange(range: ProfitDateRange): { from: Date; to: Date } {
  const spanMs = Math.max(24 * 60 * 60 * 1000, range.to.getTime() - range.from.getTime() + 1);
  const prevTo = new Date(range.from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - spanMs + 1);
  return { from: startOfDay(prevFrom), to: endOfDay(prevTo) };
}

function isInWindow(dateStr: string | undefined, from: Date, to: Date): Date | null {
  if (!dateStr) return null;
  const d = parseDDMMYYYY(dateStr);
  if (!d) return null;
  const t = d.getTime();
  if (t < from.getTime() || t > to.getTime()) return null;
  return d;
}

export interface PieSliceDatum {
  name: string;
  value: number;
  pct: number;
  color: string;
}

export interface TrendBucketDatum {
  key: string;
  label: string;
  allSale: number;
  allProfit: number;
  counterSale: number;
  counterProfit: number;
  darazSale: number;
  darazProfit: number;
}

export interface TopProductProfitDatum {
  key: string;
  sku: string;
  name: string;
  qty: number;
  revenuePkr: number;
  profitPkr: number;
  source: 'Counter' | 'Daraz' | 'Both';
}

export interface DamageWithValueDatum {
  entry: DamageEntryRecord;
  unitCostPkr: number;
  lossValuePkr: number;
  missingCost: boolean;
}

export interface SaleProfitReport {
  range: ProfitDateRange;
  // Combined KPIs
  totalSalePkr: number;
  grossSaleBeforeReturnsPkr: number;
  totalReturnsPkr: number;
  totalCostPkr: number;
  totalExpensePkr: number;
  totalDamageLossPkr: number;
  grossProfitPkr: number;
  grossProfitPct: number;
  netProfitPkr: number;
  netProfitPct: number;
  isLoss: boolean;
  totalOrdersCount: number;
  // Split breakdown
  counterSalePkr: number;
  counterProfitPkr: number;
  counterOrdersCount: number;
  cashSalePkr: number;
  darazSalePkr: number;
  darazFeesPkr: number;
  darazProfitPkr: number;
  darazOrdersCount: number;
  darazReturnsPkr: number;
  // Period comparison
  previousSalePkr: number;
  previousNetProfitPkr: number;
  saleChangePct: number | null;
  profitChangePct: number | null;
  // Data quality warnings
  missingCostProductsCount: number;
  missingCostNames: string[];
  // Tables & Lists
  topProducts: TopProductProfitDatum[];
  damageList: DamageWithValueDatum[];
  // Chart Series
  trendSeries: TrendBucketDatum[];
  moneyWherePie: PieSliceDatum[];
  salesSourcePie: PieSliceDatum[];
  expenseCategoryPie: PieSliceDatum[];
}

function calcPctChange(current: number, prev: number): number | null {
  if (!Number.isFinite(prev) || Math.abs(prev) < 0.01) {
    return null;
  }
  return roundPkr(((current - prev) / Math.abs(prev)) * 100);
}

function computeWindowTotals(
  db: ABMSDatabase,
  from: Date,
  to: Date,
  isNaGemsWorkspace: boolean,
  invById: Map<string, InventoryItem>,
) {
  let counterSale = 0;
  let counterCost = 0;
  let counterCount = 0;
  let cashSaleTotal = 0;
  let counterReturns = 0;
  let darazSale = 0;
  let darazCost = 0;
  let darazFees = 0;
  let darazReturns = 0;
  let darazCount = 0;
  let expenseTotal = 0;
  let damageLossTotal = 0;
  const missingCostSet = new Set<string>();
  const expenseByCategory = new Map<string, number>();
  const damageList: DamageWithValueDatum[] = [];
  const productMap = new Map<string, TopProductProfitDatum>();
  const bucketMap = new Map<string, TrendBucketDatum>();

  const ensureBucket = (d: Date, useMonthly: boolean): TrendBucketDatum => {
    const key = useMonthly ? toIsoSortMonth(d) : toIsoSortDay(d);
    let b = bucketMap.get(key);
    if (!b) {
      b = {
        key,
        label: useMonthly ? toMonthKey(d) : toDayKey(d),
        allSale: 0,
        allProfit: 0,
        counterSale: 0,
        counterProfit: 0,
        darazSale: 0,
        darazProfit: 0,
      };
      bucketMap.set(key, b);
    }
    return b;
  };

  const diffDays = Math.abs((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
  const useMonthly = diffDays > 62;

  const trackProduct = (
    itemId: string,
    sku: string,
    name: string,
    qty: number,
    revenue: number,
    profit: number,
    src: 'Counter' | 'Daraz',
  ) => {
    const key = itemId || sku || name;
    const prev = productMap.get(key);
    if (!prev) {
      productMap.set(key, {
        key,
        sku: sku || '—',
        name: name || 'Item',
        qty: roundPkr(qty),
        revenuePkr: roundPkr(revenue),
        profitPkr: roundPkr(profit),
        source: src,
      });
    } else {
      prev.qty = roundPkr(prev.qty + qty);
      prev.revenuePkr = roundPkr(prev.revenuePkr + revenue);
      prev.profitPkr = roundPkr(prev.profitPkr + profit);
      if (prev.source !== src) prev.source = 'Both';
    }
  };

  // 1. Counter Invoices (db.sales) — excludes fully returned invoices only via saleReturns deduction
  for (const sale of db.sales || []) {
    const d = isInWindow(sale.date, from, to);
    if (!d) continue;
    const saleTotal = getSaleGrandTotal(sale);
    let saleCost = 0;
    for (const line of sale.items || []) {
      const qty = Math.max(0, Number(line.qty) || 0);
      let unitCost = Number(line.costPkrAtSale) || 0;
      if (unitCost <= 0) {
        const inv = invById.get(line.itemId);
        const res = resolveItemUnitCostPkr(inv, db.settings.rmbRate, isNaGemsWorkspace);
        unitCost = res.costPkr;
        if (res.missingCost) missingCostSet.add(line.detail || line.sku || 'Item');
      }
      const lineCost = roundPkr(qty * unitCost);
      const lineRev = roundPkr(Number(line.amountPkr) || qty * (Number(line.ratePkr) || 0));
      saleCost += lineCost;
      trackProduct(line.itemId, line.sku, line.detail, qty, lineRev, lineRev - lineCost, 'Counter');
    }
    counterSale += saleTotal;
    counterCost += saleCost;
    counterCount += 1;
    const b = ensureBucket(d, useMonthly);
    b.counterSale = roundPkr(b.counterSale + saleTotal);
    b.counterProfit = roundPkr(b.counterProfit + (saleTotal - saleCost));
    b.allSale = roundPkr(b.allSale + saleTotal);
    b.allProfit = roundPkr(b.allProfit + (saleTotal - saleCost));
  }

  // 2. Rozana Cash Sales (mutually exclusive from db.sales invoices)
  for (const cs of db.cashSales || []) {
    const d = isInWindow(cs.date, from, to);
    if (!d) continue;
    const amt = Math.max(0, Number(cs.total) || 0);
    const csQty = Math.max(0, Number(cs.qty) || 0);
    const csCost = csQty * Math.max(0, Number(cs.costPkrAtSale) || 0);
    cashSaleTotal += amt;
    counterSale += amt;
    counterCost += csCost;
    counterCount += 1;
    const b = ensureBucket(d, useMonthly);
    b.counterSale = roundPkr(b.counterSale + amt);
    b.counterProfit = roundPkr(b.counterProfit + (amt - csCost));
    b.allSale = roundPkr(b.allSale + amt);
    b.allProfit = roundPkr(b.allProfit + (amt - csCost));
  }

  // 3. Sale Returns (deducted from Counter sales)
  const activeReturns = getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds);
  for (const sr of activeReturns) {
    const d = isInWindow(sr.date, from, to);
    if (!d) continue;
    const retAmt = Math.max(0, Number(sr.totalReturnAmount) || 0);
    counterReturns += retAmt;
    const b = ensureBucket(d, useMonthly);
    b.counterSale = roundPkr(b.counterSale - retAmt);
    b.counterProfit = roundPkr(b.counterProfit - retAmt);
    b.allSale = roundPkr(b.allSale - retAmt);
    b.allProfit = roundPkr(b.allProfit - retAmt);
  }

  // 4. Daraz Orders (strictly exclude Cancelled; Returned tracked as return deduction)
  for (const ord of (db.darazOrders || []) as DarazOrderRecord[]) {
    if (ord.status === 'Cancelled') continue;
    const d = isInWindow(ord.date, from, to);
    if (!d) continue;

    if (ord.status === 'Returned') {
      const retVal = Math.max(0, Number(ord.grossSalePkr) || 0);
      darazReturns += retVal;
      continue;
    }

    const gross = Math.max(0, Number(ord.grossSalePkr) || 0);
    const fees = Math.max(0, Number(ord.deliveryChargesPkr) || 0) + Math.max(0, Number(ord.commissionFeesPkr) || 0);
    let cost = 0;
    for (const it of ord.items || []) {
      const qty = Math.max(0, Number(it.qty) || 0);
      let unitCost = Number(it.costPkrAtOrder) || 0;
      if (unitCost <= 0) {
        const inv = invById.get(it.itemId);
        const res = resolveItemUnitCostPkr(inv, db.settings.rmbRate, isNaGemsWorkspace);
        unitCost = res.costPkr;
        if (res.missingCost) missingCostSet.add(it.name || it.sku || 'Daraz Item');
      }
      const lineCost = roundPkr(qty * unitCost);
      const lineRev = roundPkr(qty * (Number(it.salePricePkr) || 0));
      cost += lineCost;
      trackProduct(it.itemId, it.sku, it.name, qty, lineRev, lineRev - lineCost, 'Daraz');
    }
    const orderNetProfit = gross - fees - cost;
    darazSale += gross;
    darazFees += fees;
    darazCost += cost;
    darazCount += 1;
    const b = ensureBucket(d, useMonthly);
    b.darazSale = roundPkr(b.darazSale + gross);
    b.darazProfit = roundPkr(b.darazProfit + orderNetProfit);
    b.allSale = roundPkr(b.allSale + gross);
    b.allProfit = roundPkr(b.allProfit + orderNetProfit);
  }

  // 5. Expenses (by category)
  for (const exp of db.expenses || []) {
    const d = isInWindow(exp.date, from, to);
    if (!d) continue;
    const amt = Math.max(0, Number(exp.amount) || 0);
    expenseTotal += amt;
    const cat = (exp.category || 'Other Expense').trim() || 'Other Expense';
    expenseByCategory.set(cat, roundPkr((expenseByCategory.get(cat) || 0) + amt));
  }

  // 6. Damage / Loss (from existing db.damageEntries — single source of truth)
  for (const dmg of db.damageEntries || []) {
    const d = isInWindow(dmg.date, from, to);
    if (!d) continue;
    const inv = invById.get(dmg.itemId);
    const res = resolveItemUnitCostPkr(inv, db.settings.rmbRate, isNaGemsWorkspace);
    const qty = Math.max(0, Number(dmg.qty) || 0);
    const lossVal = roundPkr(qty * res.costPkr);
    damageLossTotal += lossVal;
    if (res.missingCost) missingCostSet.add(dmg.itemName || dmg.sku || 'Damaged Item');
    damageList.push({
      entry: dmg,
      unitCostPkr: res.costPkr,
      lossValuePkr: lossVal,
      missingCost: res.missingCost,
    });
  }

  const grossSaleBeforeReturns = roundPkr(counterSale + darazSale);
  const totalReturns = roundPkr(counterReturns + darazReturns);
  const netCounterSale = roundPkr(counterSale - counterReturns);
  const netSale = roundPkr(netCounterSale + darazSale);
  const totalCost = roundPkr(counterCost + darazCost + darazFees);
  const grossProfit = roundPkr(netSale - totalCost);
  const netProfit = roundPkr(grossProfit - expenseTotal - damageLossTotal);

  return {
    counterSale: netCounterSale,
    counterProfit: roundPkr(netCounterSale - counterCost),
    counterCount,
    cashSaleTotal: roundPkr(cashSaleTotal),
    darazSale: roundPkr(darazSale),
    darazFees: roundPkr(darazFees),
    darazProfit: roundPkr(darazSale - darazFees - darazCost),
    darazCount,
    darazReturns: roundPkr(darazReturns),
    grossSaleBeforeReturns,
    totalReturns,
    netSale,
    totalCost,
    expenseTotal: roundPkr(expenseTotal),
    damageLossTotal: roundPkr(damageLossTotal),
    grossProfit,
    netProfit,
    totalOrdersCount: counterCount + darazCount,
    missingCostNames: Array.from(missingCostSet).sort((a, b) => a.localeCompare(b)),
    expenseByCategory,
    damageList,
    topProducts: Array.from(productMap.values())
      .sort((a, b) => b.profitPkr - a.profitPkr || b.revenuePkr - a.revenuePkr)
      .slice(0, 10),
    trendSeries: Array.from(bucketMap.values()).sort((a, b) => a.key.localeCompare(b.key)),
  };
}

function buildPercentages(raw: { name: string; value: number; color: string }[]): PieSliceDatum[] {
  const positive = raw.filter((r) => r.value > 0);
  const sum = positive.reduce((s, r) => s + r.value, 0);
  if (sum <= 0) return [];
  return positive.map((r) => ({
    ...r,
    value: roundPkr(r.value),
    pct: roundPkr((r.value / sum) * 100),
  }));
}

export function computeSaleProfitReport(
  db: ABMSDatabase,
  preset: ProfitDatePreset,
  options?: {
    now?: Date;
    customFrom?: string;
    customTo?: string;
    isNaGemsWorkspace?: boolean;
  },
): SaleProfitReport {
  const now = options?.now || new Date();
  const isNaGemsWorkspace = Boolean(options?.isNaGemsWorkspace);
  const range = resolveProfitDateRange(preset, now, options?.customFrom, options?.customTo);
  const prevRange = getPreviousPeriodRange(range);

  const invById = new Map<string, InventoryItem>();
  for (const it of db.inventory || []) invById.set(it.id, it);

  const curr = computeWindowTotals(db, range.from, range.to, isNaGemsWorkspace, invById);
  const prev = computeWindowTotals(db, prevRange.from, prevRange.to, isNaGemsWorkspace, invById);

  const grossProfitPct = curr.netSale > 0 ? roundPkr((curr.grossProfit / curr.netSale) * 100) : 0;
  const netProfitPct = curr.netSale > 0 ? roundPkr((curr.netProfit / curr.netSale) * 100) : 0;

  const moneyWherePie = buildPercentages([
    { name: 'Cost & Purchase', value: curr.totalCost, color: CHART_COLORS.cost },
    { name: 'Expenses', value: curr.expenseTotal, color: CHART_COLORS.expense },
    { name: 'Damage / Loss', value: curr.damageLossTotal, color: CHART_COLORS.damage },
    {
      name: curr.netProfit >= 0 ? 'Net Profit' : 'Net Loss',
      value: Math.abs(curr.netProfit),
      color: curr.netProfit >= 0 ? CHART_COLORS.profit : CHART_COLORS.loss,
    },
  ]);

  const invoiceCounterSale = Math.max(0, roundPkr(curr.counterSale - curr.cashSaleTotal));
  const salesSourcePie = buildPercentages([
    { name: 'Counter Invoice', value: invoiceCounterSale, color: CHART_COLORS.counter },
    { name: 'Cash Sale', value: curr.cashSaleTotal, color: CHART_COLORS.cash },
    { name: 'Daraz Orders', value: curr.darazSale, color: CHART_COLORS.daraz },
  ]);

  const expenseCategoryPie = buildPercentages(
    Array.from(curr.expenseByCategory.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        name,
        value,
        color: EXPENSE_SLICE_COLORS[idx % EXPENSE_SLICE_COLORS.length],
      })),
  );

  return {
    range,
    totalSalePkr: curr.netSale,
    grossSaleBeforeReturnsPkr: curr.grossSaleBeforeReturns,
    totalReturnsPkr: curr.totalReturns,
    totalCostPkr: curr.totalCost,
    totalExpensePkr: curr.expenseTotal,
    totalDamageLossPkr: curr.damageLossTotal,
    grossProfitPkr: curr.grossProfit,
    grossProfitPct,
    netProfitPkr: curr.netProfit,
    netProfitPct,
    isLoss: curr.netProfit < 0,
    totalOrdersCount: curr.totalOrdersCount,
    counterSalePkr: curr.counterSale,
    counterProfitPkr: curr.counterProfit,
    counterOrdersCount: curr.counterCount,
    cashSalePkr: curr.cashSaleTotal,
    darazSalePkr: curr.darazSale,
    darazFeesPkr: curr.darazFees,
    darazProfitPkr: curr.darazProfit,
    darazOrdersCount: curr.darazCount,
    darazReturnsPkr: curr.darazReturns,
    previousSalePkr: prev.netSale,
    previousNetProfitPkr: prev.netProfit,
    saleChangePct: calcPctChange(curr.netSale, prev.netSale),
    profitChangePct: calcPctChange(curr.netProfit, prev.netProfit),
    missingCostProductsCount: curr.missingCostNames.length,
    missingCostNames: curr.missingCostNames,
    topProducts: curr.topProducts,
    damageList: curr.damageList,
    trendSeries: curr.trendSeries,
    moneyWherePie,
    salesSourcePie,
    expenseCategoryPie,
  };
}
