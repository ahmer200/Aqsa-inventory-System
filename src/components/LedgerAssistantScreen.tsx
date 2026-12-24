import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  LayoutGrid,
  List,
  Package,
  Search,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';
import type { ABMSDatabase, InventoryItem } from '../types/abms';
import { computeReservedStockByItem, formatPKR } from '../utils/calculations';
import {
  ITEM_SORT_OPTIONS,
  groupItemsByCategory,
  sortItemList,
  type ColumnSortKey,
  type ItemSortMode,
  type SortDirection,
} from '../utils/itemSort';
import {
  HIGH_BALANCE_THRESHOLD_PKR,
  computeOrderSuggestions,
  computePartyAnalysis,
  computeSlowPaymentAlerts,
  type OrderSuggestionRow,
  type PartyHealthStatus,
  type StockOrderStatus,
} from '../utils/ledgerAssistant';
import { useUI } from '../utils/i18n';
import { ItemDetailModal } from './ItemDetailModal';

interface LedgerAssistantScreenProps {
  db: ABMSDatabase;
}

export const LedgerAssistantScreen: React.FC<LedgerAssistantScreenProps> = ({ db }) => {
  const { language } = useUI();
  const isUr = language === 'ur';

  const [partyFilter, setPartyFilter] = useState<'all' | PartyHealthStatus>('all');
  const [partySearch, setPartySearch] = useState('');
  const [partyViewMode, setPartyViewMode] = useState<'list' | 'card'>('list');

  const [orderFilter, setOrderFilter] = useState<'all' | StockOrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderViewMode, setOrderViewMode] = useState<'list' | 'card'>('list');
  const [orderSortMode, setOrderSortMode] = useState<ItemSortMode>('category');
  const [orderColSort, setOrderColSort] = useState<{ key: ColumnSortKey; dir: SortDirection } | null>(null);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [detailRow, setDetailRow] = useState<OrderSuggestionRow | null>(null);

  const partyAnalyses = useMemo(() => computePartyAnalysis(db), [db]);
  const slowAlerts = useMemo(() => computeSlowPaymentAlerts(partyAnalyses), [partyAnalyses]);
  const orderSuggestions = useMemo(() => computeOrderSuggestions(db), [db]);
  const reservedByItem = useMemo(() => computeReservedStockByItem(db.sales), [db.sales]);

  const inventoryById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    db.inventory.forEach((it) => map.set(it.id, it));
    return map;
  }, [db.inventory]);

  const goodCount = partyAnalyses.filter((p) => p.status === 'good').length;
  const averageCount = partyAnalyses.filter((p) => p.status === 'average').length;
  const slowCount = partyAnalyses.filter((p) => p.status === 'slow').length;
  const urgentOrderCount = orderSuggestions.filter((o) => o.status === 'urgent').length;

  const filteredParties = useMemo(() => {
    const q = partySearch.trim().toLowerCase();
    return partyAnalyses.filter((p) => {
      if (partyFilter !== 'all' && p.status !== partyFilter) return false;
      if (q && !p.partyName.toLowerCase().includes(q) && !p.city.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [partyAnalyses, partyFilter, partySearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    const matched = orderSuggestions.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      const inv = inventoryById.get(o.itemId);
      if (q) {
        const hay = [
          o.sku,
          o.itemName,
          inv?.category || '',
          inv?.subCategory || '',
          inv?.shape || '',
          inv?.size || '',
          inv?.colour || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return sortItemList(
      matched,
      (o) => {
        const inv = inventoryById.get(o.itemId);
        return {
          sku: o.sku,
          name: o.itemName,
          category: inv?.category || '',
          subCategory: inv?.subCategory || '',
          shape: inv?.shape || '',
          size: inv?.size || '',
          colour: inv?.colour || '',
          stockQty: o.currentStockQty,
          last30DaysSaleQty: o.last30DaysSaleQty,
        };
      },
      orderSortMode,
      orderColSort,
    );
  }, [orderSuggestions, orderFilter, orderSearch, inventoryById, orderSortMode, orderColSort]);

  const showCategoryGroups = orderSortMode === 'category' && !orderColSort;
  const groupedOrders = useMemo(
    () => groupItemsByCategory(filteredOrders, (o) => inventoryById.get(o.itemId)?.category || ''),
    [filteredOrders, inventoryById],
  );

  const toggleOrderColSort = (key: ColumnSortKey) => {
    setOrderColSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'stock' || key === 'sale' ? 'desc' : 'asc' };
    });
  };

  const renderSortArrow = (key: ColumnSortKey) => {
    if (!orderColSort || orderColSort.key !== key) return null;
    return orderColSort.dir === 'asc' ? (
      <ArrowUp className="w-3 h-3 inline ms-0.5 text-[#D4AF37]" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ms-0.5 text-[#D4AF37]" />
    );
  };

  const noDataText = isUr ? 'کوئی ڈیٹا نہیں' : 'No Data';

  const getPartyBadgeClass = (status: PartyHealthStatus) => {
    if (status === 'good') return 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300';
    if (status === 'average') return 'border-amber-500/50 bg-amber-950/60 text-amber-300';
    return 'border-red-500/50 bg-red-950/60 text-red-300';
  };

  const getOrderBadgeClass = (status: StockOrderStatus) => {
    if (status === 'urgent') return 'border-red-500/50 bg-red-950/60 text-red-300';
    if (status === 'soon') return 'border-amber-500/50 bg-amber-950/60 text-amber-300';
    if (status === 'high') return 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300';
    if (status === 'normal') return 'border-sky-500/50 bg-sky-950/60 text-sky-300';
    return 'border-slate-500/40 bg-slate-800/70 text-slate-300';
  };

  const statusLabel = (status: StockOrderStatus) => {
    if (status === 'no_sale') return 'No Sale';
    if (status === 'urgent') return 'Urgent';
    if (status === 'soon') return 'Order Soon';
    if (status === 'high') return 'Stock High';
    return 'Normal';
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-[#D4AF37]/45 bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-white inline-flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" />
              {isUr ? 'لیجر اسسٹنٹ' : 'Ledger Assistant'}
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              {isUr
                ? 'آپ کے اصل لیجر، فروخت اور اسٹاک سے خودکار تجزیہ۔ انوائس یا فروخت کی قیمت میں کوئی تبدیلی نہیں ہوتی۔'
                : 'Automatic analysis from your live Ledgers, Sales, and Stock. Does not change Invoices or Selling Prices.'}
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#D4AF37] border border-[#D4AF37]/40 bg-[#D4AF37]/10 rounded-lg px-3 py-1.5">
            {isUr
              ? `زیادہ بیلنس حد: ${formatPKR(HIGH_BALANCE_THRESHOLD_PKR)}+`
              : `High Balance Rule: > ${formatPKR(HIGH_BALANCE_THRESHOLD_PKR)}`}
          </span>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-emerald-500/35 bg-[#0A1628] p-3">
            <p className="text-[11px] text-emerald-300 font-semibold inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isUr ? 'اچھی پارٹیاں (Good)' : 'Good Parties'}
            </p>
            <p className="mt-1 text-xl font-bold font-mono-num text-white">{goodCount}</p>
          </div>
          <div className="rounded-lg border border-amber-500/35 bg-[#0A1628] p-3">
            <p className="text-[11px] text-amber-300 font-semibold inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {isUr ? 'اوسط پارٹیاں (Average)' : 'Average Parties'}
            </p>
            <p className="mt-1 text-xl font-bold font-mono-num text-white">{averageCount}</p>
          </div>
          <div className="rounded-lg border border-red-500/40 bg-[#0A1628] p-3">
            <p className="text-[11px] text-red-300 font-semibold inline-flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              {isUr ? 'سست پارٹیاں (Slow)' : 'Slow Parties'}
            </p>
            <p className="mt-1 text-xl font-bold font-mono-num text-white">{slowCount}</p>
          </div>
          <div className="rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] p-3">
            <p className="text-[11px] text-[#D4AF37] font-semibold inline-flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" />
              {isUr ? 'فوری آرڈر آئٹمز' : 'Urgent Order Items'}
            </p>
            <p className="mt-1 text-xl font-bold font-mono-num text-white">{urgentOrderCount}</p>
          </div>
        </div>
      </div>

      {/* SECTION B - Slow Payment Alert List */}
      <section className="rounded-xl border border-red-500/45 bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-red-300 inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              {isUr ? 'سست ادائیگی والے (Slow Payment Wale)' : 'Slow Payment Wale'}
            </h3>
            <p className="text-xs text-slate-300">
              {isUr
                ? 'صرف وہ پارٹیاں جن کی آخری ادائیگی کو 30 دن سے زیادہ ہو گئے اور بیلنس باقی ہے۔'
                : 'Parties with Days Since Last Payment > 30 AND Remaining Balance > Rs 0.'}
            </p>
          </div>
          <span className="rounded-lg border border-red-500/40 bg-red-950/60 px-2.5 py-1 text-xs font-bold font-mono-num text-red-200">
            {slowAlerts.length}
          </span>
        </div>

        {slowAlerts.length === 0 ? (
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3 text-center text-xs text-slate-400">
            {noDataText}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-red-500/35">
            <table className="w-full text-[11px] text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="bg-[#0A1628] text-red-300 border-b border-red-500/30">
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Party Name</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Baqi Amount</th>
                  <th className="py-1.5 px-2.5 text-right whitespace-nowrap">Pending Days</th>
                  <th className="py-1.5 px-2.5 whitespace-nowrap">Last Payment</th>
                </tr>
              </thead>
              <tbody>
                {slowAlerts.map((alert) => (
                  <tr key={alert.partyId} className="border-b border-[#243B61]/60 bg-[#0A1628]/40">
                    <td className="py-1.5 px-2.5 font-semibold text-white whitespace-nowrap">{alert.partyName}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num font-bold text-red-300 whitespace-nowrap">
                      {formatPKR(alert.balance)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num font-bold text-red-300 whitespace-nowrap">
                      {alert.daysPending} {isUr ? 'دن' : 'Days'}
                    </td>
                    <td className="py-1.5 px-2.5 text-slate-300 whitespace-nowrap">{alert.lastPaymentDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION A - Party Analysis (Default: 1-line List View) */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              {isUr
                ? 'سیکشن A — پارٹی تجزیہ (لیجر چیک)'
                : 'Section A — Party Analysis (Ledger Check)'}
            </h3>
            <p className="text-xs text-slate-400">
              {isUr ? 'سب سے زیادہ باقی رقم والی پارٹی اوپر ہے۔' : 'Sorted by Highest Remaining Balance on top.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder={isUr ? 'پارٹی نام تلاش کریں...' : 'Search party name...'}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-8 pr-2.5 py-1.5 text-xs text-white min-h-[34px]"
              />
            </div>

            {(
              [
                { id: 'all', label: isUr ? 'سب' : 'All' },
                { id: 'good', label: isUr ? 'اچھی' : 'Good' },
                { id: 'average', label: isUr ? 'اوسط' : 'Average' },
                { id: 'slow', label: isUr ? 'سست' : 'Slow' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPartyFilter(btn.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold min-h-[34px] cursor-pointer ${
                  partyFilter === btn.id
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
                }`}
              >
                {btn.label}
              </button>
            ))}

            <div className="inline-flex rounded-lg border border-[#243B61] bg-[#0A1628] p-0.5">
              <button
                type="button"
                onClick={() => setPartyViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold min-h-[28px] cursor-pointer ${
                  partyViewMode === 'list' ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setPartyViewMode('card')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold min-h-[28px] cursor-pointer ${
                  partyViewMode === 'card' ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Card
              </button>
            </div>
          </div>
        </div>

        {filteredParties.length === 0 ? (
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-5 text-center text-xs text-slate-400">
            {noDataText}
          </div>
        ) : partyViewMode === 'card' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredParties.map((p) => (
              <div key={p.partyId} className="rounded-xl border border-[#243B61] bg-[#0A1628] p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">{p.partyName}</h4>
                    {p.city && <p className="text-[11px] text-slate-400">{p.city}</p>}
                  </div>
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getPartyBadgeClass(p.status)}`}>
                    {p.status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="text-slate-300">Liya: {formatPKR(p.totalMallTaken)}</span>
                  <span className="text-emerald-300">Diya: {formatPKR(p.totalPaymentGiven)}</span>
                  <span className={p.balance > 0 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                    {formatPKR(p.balance)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#243B61]">
            <table className="w-full text-[11px] text-left border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-[#0A1628] text-[#D4AF37] border-b border-[#243B61]">
                  <th className="py-2 px-2.5 whitespace-nowrap">Party Name</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">City</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Total Liya</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Total Diya</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Baqi Udhar</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Last Payment</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Avg Delay</th>
                  <th className="py-2 px-2.5 text-center whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredParties.map((p) => (
                  <tr key={p.partyId} className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/50">
                    <td className="py-1.5 px-2.5 font-semibold text-white max-w-[200px] truncate whitespace-nowrap" title={p.partyName}>
                      {p.partyName}
                    </td>
                    <td className="py-1.5 px-2.5 text-slate-300 whitespace-nowrap">{p.city || '—'}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num text-white whitespace-nowrap">{formatPKR(p.totalMallTaken)}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num text-emerald-300 whitespace-nowrap">{formatPKR(p.totalPaymentGiven)}</td>
                    <td className={`py-1.5 px-2.5 text-right font-mono-num font-bold whitespace-nowrap ${p.balance > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {formatPKR(p.balance)}
                    </td>
                    <td className="py-1.5 px-2.5 text-slate-300 whitespace-nowrap">
                      {p.lastPaymentDate ? `${p.lastPaymentDate} (${p.daysSinceLastPayment}d)` : '—'}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono-num text-slate-200 whitespace-nowrap">{p.avgPaymentDelayDays}d</td>
                    <td className="py-1.5 px-2.5 text-center whitespace-nowrap">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${getPartyBadgeClass(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* SECTION C - Smart Order Suggestion (Default: 1-line List View, Category Wise Sequence) */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white inline-flex items-center gap-2">
              <Package className="w-4 h-4 text-[#D4AF37]" />
              {isUr
                ? 'سیکشن C — اسمارٹ آرڈر مشورہ (اسٹاک + فروخت)'
                : 'Section C — Smart Order Suggestion (Stock + Sale Based)'}
            </h3>
            <p className="text-xs text-slate-400">
              {isUr
                ? 'ڈیفالٹ ترتیب: کیٹیگری > سب کیٹیگری > شکل > سائز > رنگ > کوڈ۔'
                : 'Default sequence: Category > Sub-Category > Shape > Size > Colour > Code.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={isUr ? 'آئٹم یا SKU تلاش کریں...' : 'Search item or SKU...'}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-8 pr-2.5 py-1.5 text-xs text-white min-h-[34px]"
              />
            </div>

            <select
              aria-label="Sort order suggestions"
              value={orderSortMode}
              onChange={(e) => {
                setOrderSortMode(e.target.value as ItemSortMode);
                setOrderColSort(null);
              }}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-1.5 text-xs text-white min-h-[34px]"
            >
              {ITEM_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isUr ? opt.labelUr : opt.labelEn}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-[#243B61] bg-[#0A1628] p-0.5">
              <button
                type="button"
                onClick={() => setOrderViewMode('list')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold min-h-[28px] cursor-pointer ${
                  orderViewMode === 'list' ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List View
              </button>
              <button
                type="button"
                onClick={() => setOrderViewMode('card')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold min-h-[28px] cursor-pointer ${
                  orderViewMode === 'card' ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Card View
              </button>
            </div>
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: isUr ? 'سب' : 'All' },
              { id: 'urgent', label: isUr ? 'فوری' : 'Urgent' },
              { id: 'soon', label: isUr ? 'جلد آرڈر' : 'Order Soon' },
              { id: 'high', label: isUr ? 'اسٹاک زیادہ' : 'Stock High' },
              { id: 'no_sale', label: isUr ? 'فروخت نہیں' : 'No Sale' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setOrderFilter(btn.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold min-h-[32px] cursor-pointer ${
                orderFilter === btn.id
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-6 text-center text-xs text-slate-400">
            {noDataText}
          </div>
        ) : orderViewMode === 'card' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredOrders.map((item) => {
              const inv = inventoryById.get(item.itemId);
              return (
                <div
                  key={item.itemId}
                  onClick={() => setDetailRow(item)}
                  className="rounded-xl border border-[#243B61] bg-[#0A1628] p-3.5 space-y-2 hover:border-[#D4AF37]/70 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono-num font-bold text-[#D4AF37]">{item.sku}</p>
                      <h4 className="text-sm font-bold text-white truncate">{item.itemName}</h4>
                      <p className="text-[10px] text-slate-400 truncate">
                        {[inv?.category, inv?.subCategory, inv?.shape, inv?.size, inv?.colour]
                          .filter(Boolean)
                          .join(' | ') || '—'}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getOrderBadgeClass(item.status)}`}>
                      {statusLabel(item.status)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-sky-300 font-bold">{item.currentStockQty} {item.unit}</span>
                    <span className="text-slate-300">
                      {item.last30DaysSaleQty > 0 ? `${item.last30DaysSaleQty} ${item.unit}` : 'No Sale'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#243B61]">
            <table className="w-full text-[11px] text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="bg-[#0A1628] text-[#D4AF37] border-b border-[#243B61]">
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('sku')}>
                    Code/SKU{renderSortArrow('sku')}
                  </th>
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('category')}>
                    Category{renderSortArrow('category')}
                  </th>
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('subCategory')}>
                    Sub-Category{renderSortArrow('subCategory')}
                  </th>
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('shape')}>
                    Shape{renderSortArrow('shape')}
                  </th>
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('size')}>
                    Size{renderSortArrow('size')}
                  </th>
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('colour')}>
                    Colour{renderSortArrow('colour')}
                  </th>
                  <th className="py-2 px-2 whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('name')}>
                    Item Name{renderSortArrow('name')}
                  </th>
                  <th className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('stock')}>
                    Stock{renderSortArrow('stock')}
                  </th>
                  <th className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none" onClick={() => toggleOrderColSort('sale')}>
                    Last 30d Sale{renderSortArrow('sale')}
                  </th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody>
                {showCategoryGroups
                  ? groupedOrders.map((grp) => {
                      const isCollapsed = Boolean(collapsedCats[grp.key]);
                      return (
                        <React.Fragment key={grp.key}>
                          <tr
                            onClick={() =>
                              setCollapsedCats((prev) => ({ ...prev, [grp.key]: !prev[grp.key] }))
                            }
                            className="bg-[#0A1628]/90 border-y border-[#D4AF37]/30 cursor-pointer hover:bg-[#0A1628]"
                          >
                            <td colSpan={10} className="py-1.5 px-2.5 text-xs font-bold text-[#D4AF37]">
                              <span className="inline-flex items-center gap-1.5">
                                {isCollapsed ? (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                                --- {grp.label} ---
                                <span className="text-[10px] font-normal text-slate-400">
                                  ({grp.items.length})
                                </span>
                              </span>
                            </td>
                          </tr>
                          {!isCollapsed &&
                            grp.items.map((item) => {
                              const inv = inventoryById.get(item.itemId);
                              return (
                                <tr
                                  key={item.itemId}
                                  onClick={() => setDetailRow(item)}
                                  className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 cursor-pointer"
                                >
                                  <td className="py-1.5 px-2 font-mono-num font-bold text-[#D4AF37] whitespace-nowrap">{item.sku}</td>
                                  <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">{inv?.category || '—'}</td>
                                  <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">{inv?.subCategory || '—'}</td>
                                  <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">{inv?.shape || '—'}</td>
                                  <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">{inv?.size || '—'}</td>
                                  <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">{inv?.colour || '—'}</td>
                                  <td className="py-1.5 px-2 text-white font-medium max-w-[230px] truncate whitespace-nowrap" title={item.itemName}>
                                    {item.itemName}
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-mono-num font-bold text-sky-300 whitespace-nowrap">
                                    {item.currentStockQty} {item.unit}
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-mono-num text-slate-300 whitespace-nowrap">
                                    {item.last30DaysSaleQty > 0 ? `${item.last30DaysSaleQty} ${item.unit}` : 'No Sale'}
                                  </td>
                                  <td className="py-1.5 px-2 text-center whitespace-nowrap">
                                    <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${getOrderBadgeClass(item.status)}`}>
                                      {statusLabel(item.status)}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                        </React.Fragment>
                      );
                    })
                  : filteredOrders.map((item) => {
                      const inv = inventoryById.get(item.itemId);
                      return (
                        <tr
                          key={item.itemId}
                          onClick={() => setDetailRow(item)}
                          className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60 cursor-pointer"
                        >
                          <td className="py-1.5 px-2 font-mono-num font-bold text-[#D4AF37] whitespace-nowrap">{item.sku}</td>
                          <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">{inv?.category || '—'}</td>
                          <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">{inv?.subCategory || '—'}</td>
                          <td className="py-1.5 px-2 text-slate-300 whitespace-nowrap">{inv?.shape || '—'}</td>
                          <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">{inv?.size || '—'}</td>
                          <td className="py-1.5 px-2 text-slate-200 whitespace-nowrap">{inv?.colour || '—'}</td>
                          <td className="py-1.5 px-2 text-white font-medium max-w-[230px] truncate whitespace-nowrap" title={item.itemName}>
                            {item.itemName}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-num font-bold text-sky-300 whitespace-nowrap">
                            {item.currentStockQty} {item.unit}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-num text-slate-300 whitespace-nowrap">
                            {item.last30DaysSaleQty > 0 ? `${item.last30DaysSaleQty} ${item.unit}` : 'No Sale'}
                          </td>
                          <td className="py-1.5 px-2 text-center whitespace-nowrap">
                            <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${getOrderBadgeClass(item.status)}`}>
                              {statusLabel(item.status)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ItemDetailModal
        item={detailRow ? inventoryById.get(detailRow.itemId) || null : null}
        reservedQty={detailRow ? reservedByItem[detailRow.itemId] || 0 : 0}
        suggestion={detailRow}
        isUr={isUr}
        onClose={() => setDetailRow(null)}
      />
    </div>
  );
};
