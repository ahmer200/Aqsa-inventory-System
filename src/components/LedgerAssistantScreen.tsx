import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  Search,
  Sparkles,
  TrendingDown,
  Users,
} from 'lucide-react';
import type { ABMSDatabase } from '../types/abms';
import { formatPKR } from '../utils/calculations';
import {
  HIGH_BALANCE_THRESHOLD_PKR,
  computeOrderSuggestions,
  computePartyAnalysis,
  computeSlowPaymentAlerts,
  type PartyHealthStatus,
  type StockOrderStatus,
} from '../utils/ledgerAssistant';
import { useUI } from '../utils/i18n';

interface LedgerAssistantScreenProps {
  db: ABMSDatabase;
}

export const LedgerAssistantScreen: React.FC<LedgerAssistantScreenProps> = ({ db }) => {
  const { language } = useUI();
  const isUr = language === 'ur';

  const [partyFilter, setPartyFilter] = useState<'all' | PartyHealthStatus>('all');
  const [partySearch, setPartySearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | StockOrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');

  const partyAnalyses = useMemo(() => computePartyAnalysis(db), [db]);
  const slowAlerts = useMemo(() => computeSlowPaymentAlerts(partyAnalyses), [partyAnalyses]);
  const orderSuggestions = useMemo(() => computeOrderSuggestions(db), [db]);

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
    return orderSuggestions.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (q && !o.itemName.toLowerCase().includes(q) && !o.sku.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [orderSuggestions, orderFilter, orderSearch]);

  const noDataText = isUr ? 'کوئی ڈیٹا نہیں' : 'No Data';

  const getPartyBadgeClass = (status: PartyHealthStatus) => {
    if (status === 'good') return 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300';
    if (status === 'average') return 'border-amber-500/50 bg-amber-950/60 text-amber-300';
    return 'border-red-500/50 bg-red-950/60 text-red-300';
  };

  const getPartyBorderClass = (status: PartyHealthStatus) => {
    if (status === 'good') return 'border-emerald-500/35';
    if (status === 'average') return 'border-amber-500/35';
    return 'border-red-500/45';
  };

  const getOrderBadgeClass = (status: StockOrderStatus) => {
    if (status === 'urgent') return 'border-red-500/50 bg-red-950/60 text-red-300';
    if (status === 'soon') return 'border-amber-500/50 bg-amber-950/60 text-amber-300';
    if (status === 'high') return 'border-emerald-500/50 bg-emerald-950/60 text-emerald-300';
    if (status === 'normal') return 'border-sky-500/50 bg-sky-950/60 text-sky-300';
    return 'border-slate-500/40 bg-slate-800/70 text-slate-300';
  };

  const getOrderBorderClass = (status: StockOrderStatus) => {
    if (status === 'urgent') return 'border-red-500/45';
    if (status === 'soon') return 'border-amber-500/40';
    if (status === 'high') return 'border-emerald-500/35';
    return 'border-[#243B61]';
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

        {/* Summary Cards */}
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

      {/* SECTION B - Slow Payment Alert List ("Slow Payment Wale") */}
      <section className="rounded-xl border border-red-500/45 bg-[#13233F] p-5 space-y-3">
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
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-4 text-center text-xs text-slate-400">
            {noDataText}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {slowAlerts.map((alert) => (
              <div
                key={alert.partyId}
                className="rounded-lg border border-red-500/45 bg-[#0A1628] p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-white">{alert.partyName}</p>
                  <span className="shrink-0 rounded border border-red-500/50 bg-red-950/70 px-2 py-0.5 text-[11px] font-bold font-mono-num text-red-300">
                    {alert.daysPending} {isUr ? 'دن' : 'Days'}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  {isUr ? 'باقی رقم:' : 'Baqi Amount:'}{' '}
                  <strong className="font-mono-num text-red-300">{formatPKR(alert.balance)}</strong>
                </p>
                <p className="text-[11px] text-slate-400">
                  {isUr ? 'آخری ادائیگی:' : 'Last Payment:'} {alert.lastPaymentDate}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION A - Party Analysis (Ledger Check) */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              {isUr
                ? 'سیکشن A — پارٹی تجزیہ (لیجر چیک)'
                : 'Section A — Party Analysis (Ledger Check)'}
            </h3>
            <p className="text-xs text-slate-400">
              {isUr
                ? 'سب سے زیادہ باقی رقم والی پارٹی اوپر ہے۔'
                : 'Sorted by Highest Remaining Balance on top.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={partySearch}
                onChange={(e) => setPartySearch(e.target.value)}
                placeholder={isUr ? 'پارٹی نام تلاش کریں...' : 'Search party name...'}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[38px]"
              />
            </div>

            {(
              [
                { id: 'all', label: isUr ? 'سب' : 'All' },
                { id: 'good', label: isUr ? 'اچھی (Good)' : 'Good' },
                { id: 'average', label: isUr ? 'اوسط (Avg)' : 'Average' },
                { id: 'slow', label: isUr ? 'سست (Slow)' : 'Slow' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setPartyFilter(btn.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] transition-colors ${
                  partyFilter === btn.id
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {filteredParties.length === 0 ? (
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-6 text-center text-xs text-slate-400">
            {noDataText}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredParties.map((p) => (
              <div
                key={p.partyId}
                className={`rounded-xl border ${getPartyBorderClass(p.status)} bg-[#0A1628] p-4 space-y-3`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">{p.partyName}</h4>
                    {p.city && <p className="text-[11px] text-slate-400">{p.city}</p>}
                  </div>
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase ${getPartyBadgeClass(p.status)}`}
                  >
                    {p.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">{isUr ? 'کل لیا' : 'Total Liya'}</p>
                    <p className="font-mono-num font-bold text-white mt-0.5">
                      {formatPKR(p.totalMallTaken)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">{isUr ? 'کل دیا' : 'Total Diya'}</p>
                    <p className="font-mono-num font-bold text-emerald-300 mt-0.5">
                      {formatPKR(p.totalPaymentGiven)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">{isUr ? 'باقی ادھار' : 'Baqi Udhar'}</p>
                    <p
                      className={`font-mono-num font-bold mt-0.5 ${
                        p.balance > 0 ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {formatPKR(p.balance)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span>
                    {isUr ? 'آخری ادائیگی:' : 'Last Payment:'}{' '}
                    <strong className="text-white">
                      {p.lastPaymentDate
                        ? `${p.lastPaymentDate} (${p.daysSinceLastPayment} ${isUr ? 'دن پہلے' : 'Days Ago'})`
                        : noDataText}
                    </strong>
                  </span>
                  <span>
                    {isUr ? 'اوسط تاخیر:' : 'Avg Delay:'}{' '}
                    <strong className="font-mono-num text-white">
                      {p.avgPaymentDelayDays} {isUr ? 'دن' : 'Days'}
                    </strong>
                  </span>
                </div>

                <p className={`text-xs font-semibold rounded-lg border px-2.5 py-1.5 ${getPartyBadgeClass(p.status)}`}>
                  {isUr ? p.statusTextUr : p.statusTextEn}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION C - Smart Order Suggestion (Stock + Sale Based) */}
      <section className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 space-y-4">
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
                ? 'آخری 30 دن کی فروخت اور موجودہ اسٹاک سے خودکار حساب (45 دن کا ہدف)۔'
                : 'Auto-calculated from last 30 days sale and current stock (45-day supply target).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder={isUr ? 'آئٹم یا SKU تلاش کریں...' : 'Search item or SKU...'}
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-xs text-white min-h-[38px]"
              />
            </div>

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
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] transition-colors ${
                  orderFilter === btn.id
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-6 text-center text-xs text-slate-400">
            {noDataText}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredOrders.map((item) => (
              <div
                key={item.itemId}
                className={`rounded-xl border ${getOrderBorderClass(item.status)} bg-[#0A1628] p-4 space-y-3`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono-num font-bold text-[#D4AF37]">{item.sku}</p>
                    <h4 className="text-sm font-bold text-white truncate">{item.itemName}</h4>
                  </div>
                  <span className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${getOrderBadgeClass(item.status)}`}>
                    {item.status === 'no_sale' ? 'NO SALE' : item.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">
                      {isUr ? 'آخری 30 دن فروخت' : 'Last 30 Days Sale'}
                    </p>
                    <p className="font-mono-num font-bold text-white mt-0.5">
                      {item.last30DaysSaleQty} {item.unit}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">
                      {isUr ? 'موجودہ اسٹاک' : 'Current Stock'}
                    </p>
                    <p className="font-mono-num font-bold text-sky-300 mt-0.5">
                      {item.currentStockQty} {item.unit}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">
                      {isUr ? 'روزانہ اوسط فروخت' : 'Daily Avg Sale'}
                    </p>
                    <p className="font-mono-num font-bold text-slate-200 mt-0.5">
                      {item.dailyAvgSale} {item.unit}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#243B61]/70 bg-[#13233F]/50 p-2">
                    <p className="text-[10px] text-slate-400">
                      {isUr ? 'اسٹاک کتنے دن باقی' : 'Stock Left'}
                    </p>
                    <p className="font-mono-num font-bold text-amber-300 mt-0.5">
                      {item.daysStockLeft !== null
                        ? `${item.daysStockLeft} ${isUr ? 'دن' : 'Din'}`
                        : noDataText}
                    </p>
                  </div>
                </div>

                <p className={`text-xs font-semibold rounded-lg border px-2.5 py-2 ${getOrderBadgeClass(item.status)}`}>
                  {isUr ? item.suggestionTextUr : item.suggestionTextEn}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
