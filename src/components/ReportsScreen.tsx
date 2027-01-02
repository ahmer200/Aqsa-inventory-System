import React, { useMemo, useState } from 'react';
import { Download, Lock, Plus, Printer, Search } from 'lucide-react';
import type {
  ABMSDatabase,
  CostAuditRecord,
  LedgerEntry,
  PaymentMethod,
  ReportId,
  UserAccount,
} from '../types/abms';
import {
  COST_AUDIT_MULTIPLIER,
  calcCostPerGramPkr,
  calcLotTotalCostAuditPkr,
  computePartyBalance,
  computeVendorReportTotals,
  filterLedgerEntries,
  filterSalesForReport,
  filterShipmentsForReport,
  formatAuditPKR,
  formatCategoryWithSub,
  formatCostPerGram,
  formatPKR,
  getSaleBalanceDue,
  getSaleCourierCharges,
  getSaleGrandTotal,
  getSaleSubtotal,
  getShipmentStatus,
  getSubCategoriesForCategory,
  getTotalReturnedAmountForInvoice,
  isSaleFullyReturned,
  resolvePurchasePkrForVendorLedger,
} from '../utils/calculations';
import {
  formatDateDDMMYYYY,
  formatPKTDateTime,
  fromInputDateValue,
  isDateInRange,
  toInputDateValue,
} from '../utils/dateUtils';
import {
  REPORT_TITLES_UR,
  translateExpenseCategory,
  translatePaymentMethod,
  useUI,
} from '../utils/i18n';
import { getActiveSaleReturns } from '../utils/stockMovements';
import { computeSaleProfitReport } from '../utils/saleProfitAnalytics';
import {
  sortItemList,
  sortPartiesAZ,
  sortRecordsByNumber,
} from '../utils/itemSort';
import { ALL_REPORTS, REPORT_TITLES } from '../utils/seedData';

interface ReportsScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  isNaGemsWorkspace?: boolean;
  onAddLedgerEntry: (entry: LedgerEntry) => void;
  onAddCostAuditRecord?: (record: CostAuditRecord) => void;
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  db,
  currentUser,
  isNaGemsWorkspace = false,
  onAddLedgerEntry,
  onAddCostAuditRecord,
}) => {
  const { language, t } = useUI();
  const isUr = language === 'ur';
  const isOwner = currentUser.role === 'Owner';
  const allowedReports: ReportId[] = isOwner
    ? ALL_REPORTS
    : ALL_REPORTS.filter((id) => currentUser.allowedReports.includes(id));

  const [activeReport, setActiveReport] = useState<ReportId>(allowedReports[0] || 1);
  const [extraTab, setExtraTab] = useState<
    | 'cash_sales'
    | 'customer_receiving'
    | 'vendor_payments'
    | 'expenses'
    | 'cost_audit'
    | 'daraz_sales'
    | 'sale_profit'
    | null
  >(null);
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [subCategoryFilter, setSubCategoryFilter] = useState<string>('All');

  // Inline Add Expense / Carry state
  const [entryDetail, setEntryDetail] = useState('');
  const [entryAmount, setEntryAmount] = useState('');
  const [entryPaidBy, setEntryPaidBy] = useState<PaymentMethod>('Cash');
  const [entryDate, setEntryDate] = useState(formatDateDDMMYYYY());

  // Cost Audit (Grams only, × 1.01 constant) state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditItemId, setAuditItemId] = useState('');
  const [auditSku, setAuditSku] = useState('');
  const [auditItemName, setAuditItemName] = useState('');
  const [auditBatch, setAuditBatch] = useState('');
  const [auditSupplier, setAuditSupplier] = useState('');
  const [auditCent, setAuditCent] = useState('');
  const [auditPieces, setAuditPieces] = useState('');
  const [auditFreightTotal, setAuditFreightTotal] = useState('');
  const [auditRate, setAuditRate] = useState(String(db.settings.rmbRate));
  const [auditWeightGrams, setAuditWeightGrams] = useState('');
  const [auditNote, setAuditNote] = useState('');
  const [auditError, setAuditError] = useState('');
  const [auditSuccess, setAuditSuccess] = useState('');

  const auditCentNum = Math.max(0, Number(auditCent) || 0);
  const auditPiecesNum = Math.max(0, Number(auditPieces) || 0);
  const auditFreightNum = Math.max(0, Number(auditFreightTotal) || 0);
  const auditRateNum = Math.max(0, Number(auditRate) || 0);
  const auditWeightNum = Math.max(0, Number(auditWeightGrams) || 0);
  const auditPreviewReady = auditWeightNum > 0 && auditRateNum > 0;
  const auditPreviewCostPerGram = auditPreviewReady
    ? calcCostPerGramPkr({
        cent: auditCentNum,
        pieces: auditPiecesNum,
        freightTotal: auditFreightNum,
        currencyRate: auditRateNum,
        totalWeightGrams: auditWeightNum,
      })
    : 0;
  const auditPreviewLotTotal = auditPreviewReady
    ? calcLotTotalCostAuditPkr({
        cent: auditCentNum,
        pieces: auditPiecesNum,
        freightTotal: auditFreightNum,
        currencyRate: auditRateNum,
      })
    : 0;

  const subCategoryFilterOptions = useMemo(() => {
    const names = new Set<string>();
    const scopedMaster =
      categoryFilter === 'All'
        ? db.masterData.subCategories || []
        : getSubCategoriesForCategory(db.masterData.subCategories, categoryFilter);
    scopedMaster.forEach((sc) => {
      if (sc.name.trim()) names.add(sc.name.trim());
    });
    [...db.inventory, ...db.purchases].forEach((rec) => {
      if (
        rec.subCategory?.trim() &&
        (categoryFilter === 'All' ||
          rec.category.trim().toLowerCase() === categoryFilter.trim().toLowerCase())
      ) {
        names.add(rec.subCategory.trim());
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [db.masterData.subCategories, db.inventory, db.purchases, categoryFilter]);

  const reportData = useMemo(() => {
    const matchesCatAndSub = (cat?: string, sub?: string): boolean => {
      if (
        categoryFilter !== 'All' &&
        (cat || '').trim().toLowerCase() !== categoryFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (subCategoryFilter === '__NONE__') {
        return !(sub || '').trim();
      }
      if (
        subCategoryFilter !== 'All' &&
        (sub || '').trim().toLowerCase() !== subCategoryFilter.trim().toLowerCase()
      ) {
        return false;
      }
      return true;
    };

    const hasCatOrSubFilter = categoryFilter !== 'All' || subCategoryFilter !== 'All';
    const matchingItemIds = new Set<string>();
    const matchingSkus = new Set<string>();
    if (hasCatOrSubFilter) {
      db.inventory.forEach((it) => {
        if (matchesCatAndSub(it.category, it.subCategory)) {
          matchingItemIds.add(it.id);
          matchingSkus.add(it.sku.trim().toUpperCase());
        }
      });
      db.purchases.forEach((p) => {
        if (matchesCatAndSub(p.category, p.subCategory)) {
          matchingSkus.add(p.sku.trim().toUpperCase());
        }
      });
    }

    const salesBase = filterSalesForReport(
      db.sales,
      fromDate || undefined,
      toDate || undefined,
      modeFilter,
    );
    const salesUnsorted = hasCatOrSubFilter
      ? salesBase.filter((s) =>
          s.items.some(
            (l) =>
              matchingItemIds.has(l.itemId) ||
              matchingSkus.has((l.sku || '').trim().toUpperCase()),
          ),
        )
      : salesBase;
    const sales = sortRecordsByNumber(salesUnsorted, (s) => s.invoiceNo);

    const purchasesUnsorted = db.purchases.filter((p) => {
      if (!isDateInRange(p.date, fromDate || undefined, toDate || undefined)) return false;
      if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && p.paymentMethod !== modeFilter) return false;
      if ((modeFilter === 'By Sea' || modeFilter === 'By Air') && p.freightMode !== modeFilter) return false;
      if (!matchesCatAndSub(p.category, p.subCategory)) return false;
      return true;
    });
    const purchases = sortRecordsByNumber(purchasesUnsorted, (p) => p.sku);

    const inventoryFiltered = sortItemList(
      db.inventory.filter((it) => matchesCatAndSub(it.category, it.subCategory)),
      (it) => it,
      'category',
    );
    const shipments = filterShipmentsForReport(
      db.shipments,
      fromDate || undefined,
      toDate || undefined,
      modeFilter === 'By Sea' || modeFilter === 'By Air' ? modeFilter : 'All',
    );
    const expenses = filterLedgerEntries(db.expenses, fromDate || undefined, toDate || undefined);
    const carries = filterLedgerEntries(db.carries, fromDate || undefined, toDate || undefined);

    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let profitSummary: { grossProfit: number; totalExpenses: number; netProfit: number } | null = null;
    let vendorTotals: { opening: number; purchases: number; paid: number; balance: number } | null = null;

    if (extraTab === 'cash_sales') {
      headers = language === 'ur'
        ? [t.date, t.time, 'SKU', t.item, t.quantity, t.rate, t.discount, t.total, t.customer, t.method, t.note, t.addedBy]
        : ['Date', 'Time', 'SKU', 'Item', 'Qty', 'Rate', 'Discount', 'Total', 'Customer', 'Method', 'Note', 'Added By'];
      const css = (db.cashSales || []).filter((cs) => {
        if (!isDateInRange(cs.date, fromDate || undefined, toDate || undefined)) return false;
        if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && cs.method !== modeFilter) return false;
        return true;
      });
      rows = css.map((cs) => [
        cs.date,
        cs.createdAt || cs.date,
        cs.sku || '—',
        cs.itemName,
        cs.qty,
        cs.rate,
        cs.discount,
        cs.total,
        cs.customerName,
        translatePaymentMethod(cs.method, language),
        cs.note || '—',
        cs.createdBy || 'Owner',
      ]);
      return { headers, rows, profitSummary, vendorTotals };
    }

    if (extraTab === 'vendor_payments') {
      headers = language === 'ur'
        ? [t.date, t.time, t.vendor, t.amount, t.method, t.advanceBadge, t.note, t.addedBy]
        : ['Date', 'Time', 'Vendor', 'Amount', 'Method', 'Advance', 'Note', 'Added By'];
      const vps = (db.vendorPayments || []).filter((vp) => {
        if (!isDateInRange(vp.date, fromDate || undefined, toDate || undefined)) return false;
        if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && vp.method !== modeFilter) return false;
        return true;
      });
      rows = vps.map((vp) => [
        vp.date,
        vp.createdAt || vp.date,
        vp.vendorName,
        vp.amount,
        translatePaymentMethod(vp.method, language),
        vp.isAdvance
          ? `${language === 'ur' ? 'جی ہاں' : 'Yes'} (${formatPKR(vp.advanceAmount || 0)})`
          : language === 'ur' ? 'نہیں' : 'No',
        vp.note || '—',
        vp.createdBy || 'Owner',
      ]);
      return { headers, rows, profitSummary, vendorTotals };
    }

    if (extraTab === 'expenses') {
      headers = language === 'ur'
        ? [t.date, t.time, t.category, t.paidToNote, t.amount, t.method, t.addedBy]
        : ['Date', 'Time', 'Category', 'Paid To / Note', 'Amount', 'Method', 'Added By'];
      const exps = expenses.filter((e) => {
        if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && e.paidBy !== modeFilter) return false;
        return true;
      });
      rows = exps.map((e) => [
        e.date,
        e.createdAt || e.date,
        translateExpenseCategory(e.category || 'Other', language),
        e.paidTo || e.note || e.detail || '—',
        e.amount,
        translatePaymentMethod(e.paidBy, language),
        e.createdBy || 'Owner',
      ]);
      return { headers, rows, profitSummary, vendorTotals };
    }

    if (extraTab === 'customer_receiving') {
      headers = language === 'ur'
        ? [t.date, t.time, t.customer, t.amount, t.method, t.advanceBadge, t.note, t.addedBy]
        : ['Date', 'Time', 'Customer', 'Amount', 'Method', 'Advance', 'Note', 'Added By'];
      const crs = (db.customerReceivings || []).filter((cr) => {
        if (!isDateInRange(cr.date, fromDate || undefined, toDate || undefined)) return false;
        if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && cr.method !== modeFilter) return false;
        return true;
      });
      rows = crs.map((cr) => [
        cr.date,
        cr.createdAt || cr.date,
        cr.customerName,
        cr.amount,
        translatePaymentMethod(cr.method, language),
        cr.isAdvance
          ? `${language === 'ur' ? 'جی ہاں' : 'Yes'} (${formatPKR(cr.advanceAmount || 0)})`
          : language === 'ur' ? 'نہیں' : 'No',
        cr.note || '—',
        cr.createdBy || 'Owner',
      ]);
      return { headers, rows, profitSummary, vendorTotals };
    }

    if (extraTab === 'cost_audit') {
      headers = isUr
        ? [
            t.date,
            'SKU',
            'آئٹم',
            'بیچ / لاٹ',
            'سپلائر',
            'سینٹ',
            'پیس',
            'کل کرایہ (لاٹ)',
            'کرنسی ریٹ',
            'کل وزن (گرام)',
            'ضرب (ثابت)',
            'لاگت / گرام (PKR)',
            'کل لاٹ لاگت (PKR)',
            'ریکارڈ کنندہ',
            'نوٹ',
          ]
        : [
            'Date',
            'SKU',
            'Item',
            'Batch / Lot',
            'Supplier',
            'Cent',
            'Pieces',
            'Total Freight',
            'Rate',
            'Weight (Grams)',
            'Multiplier',
            'Cost / Gram (PKR)',
            'Total Lot Cost (PKR)',
            'Recorded By',
            'Note',
          ];
      const q = auditSearch.trim().toLowerCase();
      const history = (db.costAuditHistory || []).filter((rec) => {
        if (!isDateInRange(rec.date, fromDate || undefined, toDate || undefined)) return false;
        if (!q) return true;
        return [rec.sku, rec.itemName, rec.batch || '', rec.supplier || '', rec.note || '']
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
      rows = history.map((rec) => [
        rec.date,
        rec.sku || '—',
        rec.itemName,
        rec.batch || '—',
        rec.supplier || '—',
        rec.cent,
        rec.pieces,
        rec.freightTotal,
        rec.currencyRate,
        rec.totalWeightGrams,
        `× ${COST_AUDIT_MULTIPLIER.toFixed(2)}`,
        formatCostPerGram(rec.costPerGramPkr),
        formatAuditPKR(rec.totalLotCostPkr),
        rec.recordedBy || 'Owner',
        rec.note || '—',
      ]);
      return { headers, rows, profitSummary, vendorTotals };
    }

    if (extraTab === 'daraz_sales') {
      headers = [
        'Date',
        'Order No',
        'Customer',
        'Phone',
        'City',
        'Items',
        'Status',
        'Sale (PKR)',
        'Commission (PKR)',
        'Delivery (PKR)',
        'Net Receivable (PKR)',
        'Est. Cost (PKR)',
        'Profit (PKR)',
        'Received (PKR)',
      ];
      const dOrders = (db.darazOrders || []).filter((o) =>
        isDateInRange(o.date, fromDate || undefined, toDate || undefined),
      );
      rows = dOrders.map((o) => [
        o.date,
        o.orderNo,
        o.customerName || '—',
        o.customerPhone || '—',
        o.city || '—',
        o.items.map((it) => `${it.name} x${it.qty}`).join(', '),
        o.status,
        o.grossSalePkr,
        o.commissionFeesPkr,
        o.deliveryChargesPkr,
        o.netReceivablePkr,
        o.totalCostPkr,
        o.profitPkr,
        o.paymentReceivedPkr,
      ]);
      return { headers, rows, profitSummary, vendorTotals };
    }

    if (extraTab === 'sale_profit') {
      const report = computeSaleProfitReport(
        db,
        fromDate || toDate ? 'custom' : 'this_month',
        {
          customFrom: fromDate || undefined,
          customTo: toDate || undefined,
          isNaGemsWorkspace,
        },
      );
      headers = ['Metric', 'Amount (PKR)', 'Details'];
      rows = [
        [
          'Counter / Credit Sales (Gross)',
          report.counterSalePkr,
          `${report.range.label} (${report.counterOrdersCount} orders)`,
        ],
        ['Cash Sales', report.cashSalePkr, 'Rozana Cash Sale entries'],
        ['Daraz Sales', report.darazSalePkr, `${report.darazOrdersCount} orders`],
        ['Less: Sale Returns', -report.totalReturnsPkr, `Counter + Daraz returns (${report.darazReturnsPkr})`],
        ['Net Total Sales', report.totalSalePkr, 'Combined Counter + Cash + Daraz - Returns'],
        ['Cost of Goods Sold (COGS)', report.totalCostPkr, isNaGemsWorkspace ? 'NA Gems PKR (1 RMB = 45.1)' : 'Item cost basis'],
        ['Gross Profit', report.grossProfitPkr, `${report.grossProfitPct}% margin`],
        ['Less: Daraz Commission & Delivery', -report.darazFeesPkr, 'Marketplace charges'],
        ['Less: Business Expenses', -report.totalExpensePkr, 'Expense ledger entries'],
        ['Less: Stock Damage / Loss', -report.totalDamageLossPkr, `${report.damageList.length} damage entries`],
        ['Net Profit / Loss', report.netProfitPkr, report.isLoss ? 'LOSS' : 'PROFIT'],
      ];
      profitSummary = {
        grossProfit: report.grossProfitPkr,
        totalExpenses: report.totalExpensePkr + report.totalDamageLossPkr + report.darazFeesPkr,
        netProfit: report.netProfitPkr,
      };
      return { headers, rows, profitSummary, vendorTotals };
    }

    switch (activeReport) {
      case 1: // Sale
        headers = ['Invoice No', 'Date', 'Delivery Date', 'Customer', 'City', 'Subtotal', 'Courier', 'Grand Total', 'Paid', 'Status'];
        rows = sales.map((s) => [s.invoiceNo, s.date, s.expectedDelivery || '—', s.customerName, s.city, getSaleSubtotal(s), getSaleCourierCharges(s), getSaleGrandTotal(s), s.paidAmount, s.dispatched ? 'Dispatched' : 'Not Dispatched']);
        break;
      case 2: // Purchase
        headers = ['Date', 'SKU', 'Item', 'Category / Sub-Category', 'Supplier', 'Qty', 'Total Lot Cost', 'Paid', 'Mode'];
        rows = purchases.map((p) => {
          let lotCostCell: string = '—';
          if (isNaGemsWorkspace) {
            const pkrRes = resolvePurchasePkrForVendorLedger(p);
            if (pkrRes.pkrAmount > 0) {
              lotCostCell = formatPKR(pkrRes.pkrAmount);
            } else if (pkrRes.isRmb && pkrRes.amountRmb > 0) {
              lotCostCell = `${pkrRes.amountRmb.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RMB (Rate?)`;
            }
          } else {
            lotCostCell =
              p.currency === 'RMB'
                ? `${(p.amountRmb ?? Number((p.qty * p.centRmb).toFixed(2))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RMB`
                : p.costPerGramPkr
                ? formatPKR(p.totalCostPkr)
                : '—';
          }
          return [
            p.date,
            p.sku,
            p.name,
            formatCategoryWithSub(p.category, p.subCategory),
            p.supplier,
            p.qty,
            lotCostCell,
            p.paidAmount,
            p.freightMode,
          ];
        });
        break;
      case 3: // Stock
        headers = ['SKU', 'Name', 'Category / Sub-Category', 'In Hand', 'Unit', 'Cent RMB', 'Sale Price', 'Stock Value'];
        rows = inventoryFiltered.map((i) => [
          i.sku,
          i.name,
          formatCategoryWithSub(i.category, i.subCategory),
          i.inHand,
          i.unit,
          i.centRmb,
          i.salePricePkr,
          Math.round(i.inHand * i.salePricePkr),
        ]);
        break;
      case 4: { // Profit
        headers = language === 'ur'
          ? ['حوالہ / بل نمبر', t.date, t.customer, 'آمدن', 'اندازاً لاگت', 'منافع']
          : ['Invoice / Ref', 'Date', 'Customer', 'Revenue', 'Est. Cost', 'Profit'];
        let grossProfit = 0;
        const activeReturns = getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds);
        const invRows: (string | number)[][] = sales
          .filter((s) => !isSaleFullyReturned(s, activeReturns))
          .map((s) => {
            const cost = s.items.reduce((sum, it) => sum + it.qty * it.costPkrAtSale, 0);
            const prof = Math.round(s.subtotal - cost);
            grossProfit += prof;
            return [s.invoiceNo, s.date, s.customerName, s.subtotal, Math.round(cost), prof];
          });
        const cashSalesFiltered = (db.cashSales || []).filter((cs) => {
          if (!isDateInRange(cs.date, fromDate || undefined, toDate || undefined)) return false;
          if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && cs.method !== modeFilter) return false;
          if (hasCatOrSubFilter && !matchingItemIds.has(cs.itemId) && !matchingSkus.has((cs.sku || '').trim().toUpperCase())) return false;
          return true;
        });
        const csRows: (string | number)[][] = cashSalesFiltered.map((cs) => {
          const cost = cs.qty * (cs.costPkrAtSale || 0);
          const prof = Math.round(cs.total - cost);
          grossProfit += prof;
          return [
            language === 'ur' ? `نقد فروخت: ${cs.itemName}` : `Cash Sale: ${cs.itemName}`,
            cs.date,
            cs.customerName,
            cs.total,
            Math.round(cost),
            prof,
          ];
        });
        rows = [...invRows, ...csRows];
        const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
        profitSummary = {
          grossProfit,
          totalExpenses,
          netProfit: grossProfit - totalExpenses,
        };
        break;
      }
      case 5: // Shipment
        headers = ['Shipment No', 'Date', 'Mode', 'Box', 'Weight', 'Detail', 'Supplier', 'Amount', 'Paid', 'Status'];
        rows = shipments.map((sh) => [sh.shipmentNumber || sh.id, sh.date, sh.mode, sh.box, sh.weight, sh.detail, sh.supplier, sh.amount, sh.paid, getShipmentStatus(sh.amount, sh.paid)]);
        break;
      case 6: { // Payment Due
        const returns = getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds);
        headers = ['Invoice No', 'Date', 'Customer', 'City', 'Grand Total', 'Returns', 'Paid', 'Due'];
        rows = sales
          .filter((s) => {
            if (isSaleFullyReturned(s, returns)) return false;
            const retAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, returns);
            return getSaleBalanceDue(s, retAmt) > 0;
          })
          .map((s) => {
            const retAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, returns);
            const grandTotal = getSaleGrandTotal(s);
            const due = getSaleBalanceDue(s, retAmt);
            return [s.invoiceNo, s.date, s.customerName, s.city, grandTotal, Math.round(retAmt), s.paidAmount, Math.round(due)];
          });
        break;
      }
      case 7: { // Vendor Ledger
        headers = ['Vendor', 'Phone', 'City', 'Opening', 'Purchases', 'Paid', 'Balance'];
        const activeReturns = getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds);
        let sumOpening = 0;
        let sumPurchases = 0;
        let sumPaid = 0;
        let sumBalance = 0;
        rows = sortPartiesAZ(db.parties.filter((p) => p.type === 'vendor')).map((v) => {
          const b = computeVendorReportTotals(
            v,
            db.sales,
            db.purchases,
            activeReturns,
            db.vendorPayments || [],
            db.customerReceivings || [],
            db.carryInvoices || [],
            db.goodsReturns || [],
            isNaGemsWorkspace,
          );
          sumOpening += b.opening;
          sumPurchases += b.purchases;
          sumPaid += b.paid;
          sumBalance += b.balance;
          return [v.name, v.phone, v.city, b.opening, b.purchases, b.paid, b.balance];
        });
        vendorTotals = {
          opening: Math.round(sumOpening),
          purchases: Math.round(sumPurchases),
          paid: Math.round(sumPaid),
          balance: Math.round(sumBalance),
        };
        break;
      }
      case 8: // Customer Ledger
        headers = ['Customer', 'Phone', 'City', 'Opening', 'Sales', 'Returns', 'Paid', 'Balance'];
        rows = sortPartiesAZ(db.parties.filter((p) => p.type === 'customer')).map((c) => {
          const b = computePartyBalance(
            c,
            db.sales,
            db.purchases,
            getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds),
            db.vendorPayments || [],
            db.customerReceivings || [],
            db.carryInvoices || [],
          );
          return [c.name, c.phone, c.city, c.openingBalance, b.totalBilled, b.totalReturned, b.totalPaid, b.balance];
        });
        break;
      case 9: // Item Postmortem
        headers = ['SKU', 'Name', 'Category / Sub-Category', 'In Hand', 'Qty Sold', 'Revenue PKR'];
        rows = inventoryFiltered.map((it) => {
          const soldLines = sales.flatMap((s) => s.items).filter((l) => l.itemId === it.id || l.sku === it.sku);
          const soldQty = soldLines.reduce((sum, l) => sum + l.qty, 0);
          const rev = soldLines.reduce((sum, l) => sum + l.amountPkr, 0);
          return [it.sku, it.name, formatCategoryWithSub(it.category, it.subCategory), it.inHand, soldQty, rev];
        });
        break;
      case 10: // Dispatched / Not Dispatched
        headers = ['Invoice No', 'Date', 'Delivery Date', 'Customer', 'City', 'Consignment #', 'Dispatch Status', 'Dispatched By', 'Dispatched At'];
        rows = sales.map((s) => [
          s.invoiceNo,
          s.date,
          s.expectedDelivery || '—',
          s.customerName,
          s.city,
          s.consignmentNo || '—',
          s.dispatched ? 'Dispatched' : 'Not Dispatched',
          s.dispatched ? s.dispatchedBy || 'Owner' : '—',
          s.dispatched ? s.dispatchedAt || '—' : '—',
        ]);
        break;
      case 11: // Extra Expense
        headers = ['Date', 'Category', 'Paid To / Detail', 'Amount', 'Paid By'];
        rows = expenses.map((e) => [e.date, e.category || 'Other', e.paidTo || e.note || e.detail, e.amount, e.paidBy]);
        break;
      case 12: // Carry
        headers = ['Date', 'Detail', 'Amount'];
        rows = carries.map((c) => [c.date, c.detail, c.amount]);
        break;
      case 13: // Bank & Digital
        headers = ['Payment Method', 'Invoices Count', 'Total Collected (PKR)'];
        rows = (['Cash', 'Bank', 'JazzCash', 'EasyPaisa'] as PaymentMethod[]).map((m) => {
          const activeReturns = getActiveSaleReturns(db.saleReturns, db.cancelledSaleReturnIds);
          const matched = sales.filter((s) => !isSaleFullyReturned(s, activeReturns) && s.paymentMethod === m);
          return [m, matched.length, matched.reduce((sum, s) => sum + s.paidAmount, 0)];
        });
        break;
    }

    return { headers, rows, profitSummary, vendorTotals };
  }, [activeReport, extraTab, db, fromDate, toDate, modeFilter, categoryFilter, subCategoryFilter, auditSearch, language, isUr, t, isNaGemsWorkspace]);

  if (allowedReports.length === 0) {
    return (
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-6 text-sm text-slate-300">
        No reports have been assigned to your role. Contact the Owner.
      </div>
    );
  }

  const handleExportCsv = () => {
    const csvLines = [
      reportData.headers.join(','),
      ...reportData.rows.map((r) =>
        r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const reportTitleName =
      extraTab === 'cash_sales'
        ? 'Cash_Sales'
        : extraTab === 'vendor_payments'
        ? 'Vendor_Payments'
        : extraTab === 'expenses'
        ? 'Expenses'
        : extraTab === 'customer_receiving'
        ? 'Customer_Receiving'
        : extraTab === 'cost_audit'
        ? 'Cost_Audit_Per_Gram'
        : extraTab === 'daraz_sales'
        ? 'Daraz_Sales'
        : extraTab === 'sale_profit'
        ? 'Sale_And_Profit'
        : `${activeReport}_${REPORT_TITLES[activeReport].replace(/\s+/g, '_')}`;
    a.download = `Report_${reportTitleName}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAddInlineEntry = (kind: 'expense' | 'carry', e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Number(entryAmount) || 0);
    if (!entryDetail.trim() || amt <= 0) return;
    onAddLedgerEntry({
      id: `${kind}_${Date.now()}`,
      kind,
      date: entryDate,
      detail: entryDetail.trim(),
      amount: amt,
      paidBy: entryPaidBy,
    });
    setEntryDetail('');
    setEntryAmount('');
  };

  const handleSelectAuditItem = (itemId: string) => {
    setAuditItemId(itemId);
    setAuditError('');
    setAuditSuccess('');
    const matched = db.inventory.find((it) => it.id === itemId);
    if (!matched) return;
    setAuditSku(matched.sku);
    setAuditItemName(matched.name);
    setAuditBatch(matched.batch || '');
    setAuditSupplier(matched.supplier || '');
    setAuditCent(String(matched.centRmb || 0));
    if (matched.pieces) setAuditPieces(String(matched.pieces));
    setAuditFreightTotal(String(matched.freight || 0));
    if (matched.totalWeightGrams) setAuditWeightGrams(String(matched.totalWeightGrams));
  };

  const handleSaveCostAudit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuditError('');
    setAuditSuccess('');
    const cleanName = auditItemName.trim();
    if (!cleanName) {
      setAuditError(
        isUr ? 'براہ کرم آئٹم کا نام درج کریں یا فہرست سے منتخب کریں۔' : 'Please select an item or enter an item name.',
      );
      return;
    }
    if (auditWeightNum <= 0) {
      setAuditError(
        isUr ? 'کل وزن (گرام میں) صفر سے زیادہ ہونا چاہیے۔' : 'Total Weight (in Grams) must be greater than 0.',
      );
      return;
    }
    if (auditRateNum <= 0) {
      setAuditError(
        isUr ? 'کرنسی ریٹ صفر سے زیادہ ہونا چاہیے۔' : 'Currency Rate must be greater than 0.',
      );
      return;
    }
    const costPerGramPkr = calcCostPerGramPkr({
      cent: auditCentNum,
      pieces: auditPiecesNum,
      freightTotal: auditFreightNum,
      currencyRate: auditRateNum,
      totalWeightGrams: auditWeightNum,
    });
    const totalLotCostPkr = calcLotTotalCostAuditPkr({
      cent: auditCentNum,
      pieces: auditPiecesNum,
      freightTotal: auditFreightNum,
      currencyRate: auditRateNum,
    });
    const nowMs = Date.now();
    const record: CostAuditRecord = {
      id: `caud_${nowMs}`,
      date: formatDateDDMMYYYY(),
      createdAt: formatPKTDateTime(),
      createdAtMs: nowMs,
      itemId: auditItemId || undefined,
      sku: auditSku.trim() || 'AUDIT',
      itemName: cleanName,
      batch: auditBatch.trim() || undefined,
      supplier: auditSupplier.trim() || undefined,
      cent: auditCentNum,
      pieces: auditPiecesNum,
      freightTotal: auditFreightNum,
      currencyRate: auditRateNum,
      totalWeightGrams: auditWeightNum,
      multiplier: COST_AUDIT_MULTIPLIER,
      costPerGramPkr,
      totalLotCostPkr,
      recordedBy: currentUser.name,
      recordedByEmail: currentUser.email,
      note: auditNote.trim() || undefined,
    };
    if (onAddCostAuditRecord) {
      onAddCostAuditRecord(record);
    }
    setAuditSuccess(
      isUr
        ? `آڈٹ محفوظ ہو گیا: ${formatCostPerGram(costPerGramPkr)} (فروخت کی قیمت یا انوائس تبدیل نہیں ہوئی)`
        : `Cost Audit saved: ${formatCostPerGram(costPerGramPkr)} (selling price and invoices unchanged).`,
    );
    setAuditNote('');
  };

  return (
    <div className="space-y-5">
      {/* Report Selector */}
      <div className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">13 {t.reportsTitle}</h2>
            <p className="text-xs text-slate-400">
              {t.reportsDesc}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#D4AF37]/15 px-3 py-2 text-xs font-semibold text-[#D4AF37] min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              {t.exportCsv}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
            >
              <Printer className="w-3.5 h-3.5" />
              {t.downloadPdf}
            </button>
          </div>
        </div>

        {/* Report Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {allowedReports.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setExtraTab(null);
                setActiveReport(id);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                extraTab === null && activeReport === id
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
              }`}
            >
              {id}. {language === 'ur' ? REPORT_TITLES_UR[id] : REPORT_TITLES[id]}
            </button>
          ))}
        </div>

        {/* Rozana Entry Report Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#243B61]/70 pt-3">
          <span className="text-[11px] font-semibold text-[#D4AF37] mr-1">{t.rozanaEntry}:</span>
          {(
            [
              { id: 'cash_sales', label: t.cashSale },
              { id: 'customer_receiving', label: t.customerReceiving },
              { id: 'vendor_payments', label: t.vendorPayment },
              { id: 'expenses', label: t.expense },
              { id: 'cost_audit', label: isUr ? 'لاگت آڈٹ رپورٹ' : 'Cost Audit Report' },
              { id: 'daraz_sales', label: 'Daraz Sales' },
              { id: 'sale_profit', label: 'Sale & Profit' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setExtraTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                extraTab === tab.id
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#D4AF37]/40 bg-[#0A1628] text-slate-200 hover:border-[#D4AF37]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Date, Mode, Category & Sub-Category Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          <div>
            <label className="block text-xs text-slate-300 mb-1">{t.dateFrom}</label>
            <input
              type="date"
              value={fromDate ? toInputDateValue(fromDate) : ''}
              onChange={(e) => setFromDate(e.target.value ? fromInputDateValue(e.target.value) : '')}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">{t.dateTo}</label>
            <input
              type="date"
              value={toDate ? toInputDateValue(toDate) : ''}
              onChange={(e) => setToDate(e.target.value ? fromInputDateValue(e.target.value) : '')}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">{t.modeFilter}</label>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            >
              <option value="All">{t.allModes}</option>
              <option value="Cash">{translatePaymentMethod('Cash', language)}</option>
              <option value="Bank">{translatePaymentMethod('Bank', language)}</option>
              <option value="JazzCash">{translatePaymentMethod('JazzCash', language)}</option>
              <option value="EasyPaisa">{translatePaymentMethod('EasyPaisa', language)}</option>
              <option value="By Sea">{language === 'ur' ? 'بحری راستے' : 'By Sea'}</option>
              <option value="By Air">{language === 'ur' ? 'ہوائی راستے' : 'By Air'}</option>
            </select>
          </div>
          <div>
            <label htmlFor="report-category-filter" className="block text-xs text-slate-300 mb-1">
              {t.categoryFilter}
            </label>
            <select
              id="report-category-filter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setSubCategoryFilter('All');
              }}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            >
              <option value="All">{t.allCategories}</option>
              {db.masterData.categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-sub-category-filter" className="block text-xs text-slate-300 mb-1">
              {t.subCategoryFilter}
            </label>
            <select
              id="report-sub-category-filter"
              value={subCategoryFilter}
              onChange={(e) => setSubCategoryFilter(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            >
              <option value="All">{t.allSubCategories}</option>
              <option value="__NONE__">{t.noSubCategory}</option>
              {subCategoryFilterOptions.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Add Cost Audit Entry (Grams Only — × 1.01 Constant) */}
      {extraTab === 'cost_audit' && (
        <form
          onSubmit={handleSaveCostAudit}
          className="no-print rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#D4AF37]">
                {isUr
                  ? 'لاگت آڈٹ کیلکولیٹر اور ہسٹری (صرف گرام میں)'
                  : 'Inventory Cost Audit Calculator & History (Grams Only)'}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {isUr
                  ? 'صرف آڈٹ ریکارڈ کے لیے۔ یہ فروخت کی قیمت یا انوائس ریٹ تبدیل نہیں کرتا اور انوائس پر نہیں دکھایا جاتا۔'
                  : 'For Cost Audit ONLY — NOT for Selling Price, NOT for Invoice Rate, and NEVER shown on Invoices.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3 py-1.5 text-xs font-bold text-[#D4AF37]">
              <Lock className="w-3.5 h-3.5" />
              × {COST_AUDIT_MULTIPLIER.toFixed(2)} (1% Constant)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'موجودہ آئٹم منتخب کریں (اختیاری)' : 'Select Existing Item (Optional)'}
              </label>
              <select
                value={auditItemId}
                onChange={(e) => handleSelectAuditItem(e.target.value)}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              >
                <option value="">
                  {isUr ? '-- نیا یا دستی آئٹم / لاٹ --' : '-- Manual Item / Lot Entry --'}
                </option>
                {sortItemList(db.inventory, (it) => it, 'category').map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.sku} — {it.category || 'Uncategorized'} | {it.name} {it.batch ? `(${it.batch})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">SKU</label>
              <input
                type="text"
                value={auditSku}
                onChange={(e) => setAuditSku(e.target.value)}
                placeholder="e.g. ABMS-001"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'آئٹم کا نام *' : 'Item Name *'}
              </label>
              <input
                type="text"
                value={auditItemName}
                onChange={(e) => setAuditItemName(e.target.value)}
                placeholder="e.g. 2.00 mm CZ White"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'بیچ / لاٹ' : 'Batch / Lot'}
              </label>
              <input
                type="text"
                value={auditBatch}
                onChange={(e) => setAuditBatch(e.target.value)}
                placeholder="e.g. Lot-2026-A"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'سپلائر' : 'Supplier'}
              </label>
              <input
                type="text"
                value={auditSupplier}
                onChange={(e) => setAuditSupplier(e.target.value)}
                placeholder="Supplier name"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'سینٹ (Cent) *' : 'Cent *'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={auditCent}
                onChange={(e) => setAuditCent(e.target.value)}
                placeholder="0.025"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'پیس (Pieces) *' : 'Pieces *'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={auditPieces}
                onChange={(e) => setAuditPieces(e.target.value)}
                placeholder="100000"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'کل کرایہ (پورے لاٹ کا) *' : 'Total Freight (Whole Lot) *'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={auditFreightTotal}
                onChange={(e) => setAuditFreightTotal(e.target.value)}
                placeholder="50"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'کرنسی ریٹ (PKR) *' : 'Currency Rate *'}
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={auditRate}
                onChange={(e) => setAuditRate(e.target.value)}
                placeholder="45"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'کل وزن (گرام میں) *' : 'Total Weight (Grams) *'}
              </label>
              <input
                type="number"
                step="any"
                min="0.001"
                value={auditWeightGrams}
                onChange={(e) => setAuditWeightGrams(e.target.value)}
                placeholder="500"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? '1% ضرب (لازمی / غیر قابل تبدیلی)' : '1% Multiplier (Locked Constant)'}
              </label>
              <input
                type="text"
                value={`× ${COST_AUDIT_MULTIPLIER.toFixed(2)}`}
                readOnly
                disabled
                aria-label="Locked 1 percent constant multiplier"
                className="w-full rounded-lg border border-[#D4AF37]/40 bg-[#0A1628]/70 px-3 py-2 text-sm font-mono-num font-bold text-[#D4AF37] min-h-[42px] cursor-not-allowed"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs text-slate-300 mb-1">
                {isUr ? 'نوٹ (اختیاری)' : 'Note (Optional)'}
              </label>
              <input
                type="text"
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder={isUr ? 'خریداری یا لاٹ کی تفصیل...' : 'Optional purchase or lot audit note...'}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[42px]"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[42px]"
              >
                <Plus className="w-4 h-4" />
                {isUr ? 'لاگت آڈٹ محفوظ کریں' : 'Save Cost Audit'}
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono-num">
              <span>
                {isUr ? 'لاگت / گرام (PKR):' : 'Cost / Gram (PKR):'}{' '}
                <strong className="text-base text-[#D4AF37]">
                  {auditPreviewReady ? formatCostPerGram(auditPreviewCostPerGram) : '—'}
                </strong>
              </span>
              <span>
                {isUr ? 'کل لاٹ لاگت (PKR):' : 'Total Lot Cost (PKR):'}{' '}
                <strong className="text-white">
                  {auditPreviewReady ? formatAuditPKR(auditPreviewLotTotal) : '—'}
                </strong>
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-mono-num">
              ((Cent × Pieces + Freight) × Rate / Weight g) × 1.01
            </span>
          </div>

          {auditError && (
            <p role="alert" className="text-xs text-red-300 bg-red-950/60 border border-red-500/40 rounded-lg px-3 py-2">
              {auditError}
            </p>
          )}
          {auditSuccess && (
            <p className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-500/40 rounded-lg px-3 py-2">
              {auditSuccess}
            </p>
          )}

          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder={isUr ? 'SKU، آئٹم، بیچ یا سپلائر تلاش کریں...' : 'Search SKU, Item, Batch, Supplier...'}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[38px]"
            />
          </div>
        </form>
      )}

      {/* Add Expense / Add Carry form for Reports 11 & 12 */}
      {extraTab === null && (activeReport === 11 || activeReport === 12) && (
        <form
          onSubmit={(e) => handleAddInlineEntry(activeReport === 11 ? 'expense' : 'carry', e)}
          className="no-print rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-[#D4AF37]">
            {activeReport === 11 ? 'Add Extra Expense' : 'Add Carry'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="date"
              value={toInputDateValue(entryDate)}
              onChange={(e) => setEntryDate(fromInputDateValue(e.target.value))}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
            />
            <input
              type="text"
              value={entryDetail}
              onChange={(e) => setEntryDetail(e.target.value)}
              placeholder="Detail"
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              required
            />
            <input
              type="number"
              min="1"
              value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
              placeholder="Amount (PKR)"
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[40px]"
              required
            />
            {activeReport === 11 ? (
              <select
                value={entryPaidBy}
                onChange={(e) => setEntryPaidBy(e.target.value as PaymentMethod)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank</option>
                <option value="JazzCash">JazzCash</option>
                <option value="EasyPaisa">Easypaisa</option>
              </select>
            ) : (
              <div />
            )}
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            {activeReport === 11 ? 'Add Expense' : 'Add Carry'}
          </button>
        </form>
      )}

      {/* Printable Report Table */}
      <div className="abms-print-surface rounded-xl border border-[#243B61] bg-[#13233F] p-3.5 sm:p-5 min-w-0 w-full">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-white print:text-black">
            {db.settings.companyName} —{' '}
            {extraTab === 'cash_sales'
              ? t.cashSale
              : extraTab === 'vendor_payments'
              ? t.vendorPayment
              : extraTab === 'expenses'
              ? t.nonRefundableExpense
              : extraTab === 'customer_receiving'
              ? t.customerReceiving
              : extraTab === 'cost_audit'
              ? isUr
                ? 'لاگت آڈٹ ہسٹری (گرام)'
                : 'Inventory Cost Audit History (Grams — × 1.01)'
              : extraTab === 'daraz_sales'
              ? 'Daraz Sales Report'
              : extraTab === 'sale_profit'
              ? 'Sale & Profit Summary Report'
              : `${activeReport}. ${language === 'ur' ? REPORT_TITLES_UR[activeReport] : REPORT_TITLES[activeReport]}`}
          </h3>
          <span className="text-xs text-slate-400 print:text-black font-mono-num shrink-0">
            {t.rows}: {reportData.rows.length}
          </span>
        </div>

        {/* Mobile Card View for Vendor Ledger (Report 7): full name, phone, purchases, paid, balance — zero clipping */}
        {extraTab === null && activeReport === 7 && (
          <div className="md:hidden print:hidden space-y-2.5" dir="ltr">
            {reportData.rows.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">{t.noRecords}</p>
            ) : (
              reportData.rows.map((row, idx) => {
                const name = String(row[0] ?? '');
                const phone = String(row[1] ?? '');
                const city = String(row[2] ?? '');
                const opening = Number(row[3] ?? 0);
                const purAmt = Number(row[4] ?? 0);
                const paidAmt = Number(row[5] ?? 0);
                const balAmt = Number(row[6] ?? 0);
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#243B61] bg-[#0A1628] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white break-words">{name}</p>
                        <p className="text-[11px] text-slate-300 font-mono-num break-words">
                          {phone || '—'}{city ? ` · ${city}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[#243B61]/70">
                      <div>
                        <p className="text-[10px] text-slate-400">Opening</p>
                        <p className="font-mono-num font-semibold text-slate-200">{formatPKR(opening)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Purchases</p>
                        <p className="font-mono-num font-semibold text-white">{formatPKR(purAmt)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Paid</p>
                        <p className="font-mono-num font-semibold text-emerald-300">{formatPKR(paidAmt)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400">Balance</p>
                        <p className={`font-mono-num font-bold ${balAmt >= 0 ? 'text-[#D4AF37]' : 'text-red-300'}`}>
                          {formatPKR(balAmt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {reportData.vendorTotals && reportData.rows.length > 0 && (
              <div className="rounded-xl border border-[#D4AF37]/60 bg-[#0A1628] p-3 space-y-2">
                <p className="text-xs font-bold text-[#D4AF37]">Total ({reportData.rows.length} Vendors)</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-[10px] text-slate-400">Opening</p>
                    <p className="font-mono-num font-semibold text-slate-200">{formatPKR(reportData.vendorTotals.opening)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Purchases</p>
                    <p className="font-mono-num font-bold text-white">{formatPKR(reportData.vendorTotals.purchases)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Paid</p>
                    <p className="font-mono-num font-bold text-emerald-300">{formatPKR(reportData.vendorTotals.paid)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-400">Balance</p>
                    <p className="font-mono-num font-bold text-[#D4AF37]">{formatPKR(reportData.vendorTotals.balance)}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Horizontal scroll hint on mobile for all wide report tables */}
        {!(extraTab === null && activeReport === 7) && (
          <p className="no-print sm:hidden text-[11px] text-slate-400 mb-2">
            {isUr
              ? 'پورا جدول دیکھنے کے لیے دائیں بائیں سلائیڈ کریں ←→'
              : '←→ Poori table dekhne ke liye side par scroll karein'}
          </p>
        )}

        {/* Full Table (always shown on Desktop & Print, and scrollable on Mobile for non-Vendor-Ledger reports) */}
        <div
          className={`w-full overflow-x-auto overscroll-x-contain touch-pan-x ${
            extraTab === null && activeReport === 7 ? 'hidden md:block print:block' : 'block'
          }`}
        >
          <table className="w-full text-[11px] text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37] print:bg-neutral-200 print:text-black">
                {reportData.headers.map((h) => (
                  <th key={h} className="py-2 px-2.5 whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.headers.length} className="py-6 text-center text-slate-400">
                    {t.noRecords}
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx} className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 print:border-neutral-300">
                    {row.map((cell, cIdx) => {
                      const hdr = reportData.headers[cIdx] || '';
                      const isCountOrQty =
                        /qty|count|hand|box|weight|pieces|cent|rate|تعداد|وزن|پیس|سینٹ|ریٹ/i.test(hdr);
                      const isNoTruncate =
                        /vendor|customer|phone|city|opening|purchases|paid|balance|total|due|sales|returns|revenue|profit|cost/i.test(hdr);
                      const cellStr = String(cell);
                      return (
                        <td
                          key={cIdx}
                          title={!isNoTruncate && cellStr.length > 30 ? cellStr : undefined}
                          className={`py-2 px-2.5 whitespace-nowrap print:whitespace-normal ${
                            isNoTruncate ? '' : 'max-w-[240px] truncate'
                          } ${typeof cell === 'number' || /Rs /.test(cellStr) ? 'font-mono-num' : ''}`}
                        >
                          {typeof cell === 'number' && !isCountOrQty
                            ? formatPKR(cell)
                            : cell}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
            {extraTab === null && activeReport === 7 && reportData.vendorTotals && reportData.rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-[#D4AF37]/60 bg-[#0A1628] font-bold text-white print:bg-neutral-100 print:text-black">
                  <td className="py-2 px-2.5 whitespace-nowrap" colSpan={3}>
                    Total ({reportData.rows.length} Vendors)
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap font-mono-num">
                    {formatPKR(reportData.vendorTotals.opening)}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap font-mono-num">
                    {formatPKR(reportData.vendorTotals.purchases)}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap font-mono-num text-emerald-300 print:text-black">
                    {formatPKR(reportData.vendorTotals.paid)}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap font-mono-num text-[#D4AF37] print:text-black">
                    {formatPKR(reportData.vendorTotals.balance)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {(extraTab === null && activeReport === 4 || extraTab === 'sale_profit') && reportData.profitSummary && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-[#243B61] pt-4">
            <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3">
              <p className="text-[11px] font-semibold text-slate-400">{t.grossProfit}</p>
              <p className="mt-1 font-mono-num text-lg font-bold text-white print:text-black">
                {formatPKR(reportData.profitSummary.grossProfit)}
              </p>
            </div>
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-3">
              <p className="text-[11px] font-semibold text-red-300 print:text-black">
                {t.totalExpenses}
              </p>
              <p className="mt-1 font-mono-num text-lg font-bold text-red-200 print:text-black">
                -{formatPKR(reportData.profitSummary.totalExpenses)}
              </p>
            </div>
            <div className="rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] p-3">
              <p className="text-[11px] font-semibold text-[#D4AF37] print:text-black">
                {t.netProfit}
              </p>
              <p
                className={`mt-1 font-mono-num text-lg font-bold print:text-black ${
                  reportData.profitSummary.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {formatPKR(reportData.profitSummary.netProfit)}
              </p>
            </div>
            <p className="sm:col-span-3 text-[11px] text-slate-400 print:text-black">
              {t.profitLossNote}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
