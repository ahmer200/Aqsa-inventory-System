import React, { useMemo, useState } from 'react';
import { Download, Plus, Printer } from 'lucide-react';
import type { ABMSDatabase, LedgerEntry, PaymentMethod, ReportId, UserAccount } from '../types/abms';
import {
  calcCostPkr,
  computePartyBalance,
  filterLedgerEntries,
  filterSalesForReport,
  filterShipmentsForReport,
  formatCategoryWithSub,
  formatPKR,
  getShipmentStatus,
  getSubCategoriesForCategory,
  getTotalReturnedAmountForInvoice,
} from '../utils/calculations';
import { formatDateDDMMYYYY, fromInputDateValue, isDateInRange, toInputDateValue } from '../utils/dateUtils';
import {
  REPORT_TITLES_UR,
  translateExpenseCategory,
  translatePaymentMethod,
  useUI,
} from '../utils/i18n';
import { ALL_REPORTS, REPORT_TITLES } from '../utils/seedData';

interface ReportsScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onAddLedgerEntry: (entry: LedgerEntry) => void;
}

export const ReportsScreen: React.FC<ReportsScreenProps> = ({
  db,
  currentUser,
  onAddLedgerEntry,
}) => {
  const { language, t } = useUI();
  const isOwner = currentUser.role === 'Owner';
  const allowedReports: ReportId[] = isOwner
    ? ALL_REPORTS
    : ALL_REPORTS.filter((id) => currentUser.allowedReports.includes(id));

  const [activeReport, setActiveReport] = useState<ReportId>(allowedReports[0] || 1);
  const [extraTab, setExtraTab] = useState<'cash_sales' | 'customer_receiving' | 'vendor_payments' | 'expenses' | null>(null);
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
    const sales = hasCatOrSubFilter
      ? salesBase.filter((s) =>
          s.items.some(
            (l) =>
              matchingItemIds.has(l.itemId) ||
              matchingSkus.has((l.sku || '').trim().toUpperCase()),
          ),
        )
      : salesBase;

    const purchases = db.purchases.filter((p) => {
      if (!isDateInRange(p.date, fromDate || undefined, toDate || undefined)) return false;
      if (modeFilter !== 'All' && modeFilter !== 'By Sea' && modeFilter !== 'By Air' && p.paymentMethod !== modeFilter) return false;
      if ((modeFilter === 'By Sea' || modeFilter === 'By Air') && p.freightMode !== modeFilter) return false;
      if (!matchesCatAndSub(p.category, p.subCategory)) return false;
      return true;
    });
    const inventoryFiltered = db.inventory.filter((it) =>
      matchesCatAndSub(it.category, it.subCategory),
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
      return { headers, rows, profitSummary };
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
      return { headers, rows, profitSummary };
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
      return { headers, rows, profitSummary };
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
      return { headers, rows, profitSummary };
    }

    switch (activeReport) {
      case 1: // Sale
        headers = ['Invoice No', 'Date', 'Delivery Date', 'Customer', 'City', 'Subtotal', 'Courier', 'Grand Total', 'Paid', 'Status'];
        rows = sales.map((s) => [s.invoiceNo, s.date, s.expectedDelivery || '—', s.customerName, s.city, s.subtotal, s.courierCharges, s.grandTotal, s.paidAmount, s.dispatched ? 'Dispatched' : 'Not Dispatched']);
        break;
      case 2: // Purchase
        headers = ['Date', 'SKU', 'Item', 'Category / Sub-Category', 'Supplier', 'Qty', 'Cost PKR', 'Total Cost', 'Paid', 'Mode'];
        rows = purchases.map((p) => [p.date, p.sku, p.name, formatCategoryWithSub(p.category, p.subCategory), p.supplier, p.qty, p.costPkr, p.totalCostPkr, p.paidAmount, p.freightMode]);
        break;
      case 3: // Stock
        headers = ['SKU', 'Name', 'Category / Sub-Category', 'In Hand', 'Unit', 'Cent RMB', 'Cost PKR', 'Sale Price', 'Stock Value'];
        rows = inventoryFiltered.map((i) => {
          const cost = calcCostPkr(i.centRmb, i.freight, db.settings.rmbRate);
          return [i.sku, i.name, formatCategoryWithSub(i.category, i.subCategory), i.inHand, i.unit, i.centRmb, cost, i.salePricePkr, Math.round(i.inHand * i.salePricePkr)];
        });
        break;
      case 4: { // Profit
        headers = language === 'ur'
          ? ['حوالہ / بل نمبر', t.date, t.customer, 'آمدن', 'اندازاً لاگت', 'منافع']
          : ['Invoice / Ref', 'Date', 'Customer', 'Revenue', 'Est. Cost', 'Profit'];
        let grossProfit = 0;
        const invRows: (string | number)[][] = sales
          .filter((s) => !s.returned)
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
        headers = ['Date', 'Mode', 'Box', 'Weight', 'Detail', 'Supplier', 'Amount', 'Paid', 'Status'];
        rows = shipments.map((sh) => [sh.date, sh.mode, sh.box, sh.weight, sh.detail, sh.supplier, sh.amount, sh.paid, getShipmentStatus(sh.amount, sh.paid)]);
        break;
      case 6: { // Payment Due
        const returns = db.saleReturns || [];
        headers = ['Invoice No', 'Date', 'Customer', 'City', 'Grand Total', 'Returns', 'Paid', 'Due'];
        rows = sales
          .filter((s) => {
            if (s.returned) return false;
            const retAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, returns);
            return Math.max(0, s.grandTotal - retAmt) - s.paidAmount > 0;
          })
          .map((s) => {
            const retAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, returns);
            const due = Math.max(0, Math.max(0, s.grandTotal - retAmt) - s.paidAmount);
            return [s.invoiceNo, s.date, s.customerName, s.city, s.grandTotal, retAmt, s.paidAmount, due];
          });
        break;
      }
      case 7: // Vendor Ledger
        headers = ['Vendor', 'Phone', 'City', 'Opening', 'Purchases', 'Paid', 'Balance'];
        rows = db.parties
          .filter((p) => p.type === 'vendor')
          .map((v) => {
            const b = computePartyBalance(
              v,
              db.sales,
              db.purchases,
              db.saleReturns || [],
              db.vendorPayments || [],
              db.customerReceivings || [],
            );
            return [v.name, v.phone, v.city, v.openingBalance, b.totalBilled, b.totalPaid, b.balance];
          });
        break;
      case 8: // Customer Ledger
        headers = ['Customer', 'Phone', 'City', 'Opening', 'Sales', 'Returns', 'Paid', 'Balance'];
        rows = db.parties
          .filter((p) => p.type === 'customer')
          .map((c) => {
            const b = computePartyBalance(
              c,
              db.sales,
              db.purchases,
              db.saleReturns || [],
              db.vendorPayments || [],
              db.customerReceivings || [],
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
          const matched = sales.filter((s) => !s.returned && s.paymentMethod === m);
          return [m, matched.length, matched.reduce((sum, s) => sum + s.paidAmount, 0)];
        });
        break;
    }

    return { headers, rows, profitSummary };
  }, [activeReport, extraTab, db, fromDate, toDate, modeFilter, categoryFilter, subCategoryFilter, language, t]);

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
        : `${activeReport}_${REPORT_TITLES[activeReport].replace(/\s+/g, '_')}`;
    a.download = `ABMS_Report_${reportTitleName}.csv`;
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
                <option value="EasyPaisa">EasyPaisa</option>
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
      <div className="abms-print-surface rounded-xl border border-[#243B61] bg-[#13233F] p-5 overflow-x-auto">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold text-white print:text-black">
            {db.settings.companyName} —{' '}
            {extraTab === 'cash_sales'
              ? t.cashSale
              : extraTab === 'vendor_payments'
              ? t.vendorPayment
              : extraTab === 'expenses'
              ? t.nonRefundableExpense
              : extraTab === 'customer_receiving'
              ? t.customerReceiving
              : `${activeReport}. ${language === 'ur' ? REPORT_TITLES_UR[activeReport] : REPORT_TITLES[activeReport]}`}
          </h3>
          <span className="text-xs text-slate-400 print:text-black font-mono-num">
            {t.rows}: {reportData.rows.length}
          </span>
        </div>
        <table className="w-full text-xs text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-[#243B61] bg-[#0A1628] text-[#D4AF37] print:bg-neutral-200 print:text-black">
              {reportData.headers.map((h) => (
                <th key={h} className="py-2.5 px-3">{h}</th>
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
                <tr key={idx} className="border-b border-[#243B61]/70 print:border-neutral-300">
                  {row.map((cell, cIdx) => {
                    const hdr = reportData.headers[cIdx] || '';
                    const isCountOrQty =
                      /qty|count|hand|box|weight|تعداد/i.test(hdr);
                    return (
                      <td
                        key={cIdx}
                        className={`py-2.5 px-3 ${typeof cell === 'number' ? 'font-mono-num' : ''}`}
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
        </table>

        {extraTab === null && activeReport === 4 && reportData.profitSummary && (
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
