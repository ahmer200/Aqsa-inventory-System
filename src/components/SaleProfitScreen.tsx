import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ABMSDatabase } from '../types/abms';
import { formatPKR } from '../utils/calculations';
import { fromInputDateValue, toInputDateValue } from '../utils/dateUtils';
import {
  CHART_COLORS,
  PROFIT_PRESET_LABELS,
  computeSaleProfitReport,
  type PieSliceDatum,
  type ProfitDatePreset,
} from '../utils/saleProfitAnalytics';

interface SaleProfitScreenProps {
  db: ABMSDatabase;
  isNaGemsWorkspace?: boolean;
  onOpenDamageEntry?: () => void;
}

const DonutCard: React.FC<{
  title: string;
  subtitle?: string;
  data: PieSliceDatum[];
  centerLabel?: string;
  centerValue?: string;
  emptyText: string;
}> = ({ title, subtitle, data, centerLabel, centerValue, emptyText }) => {
  return (
    <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 flex flex-col">
      <div className="mb-2">
        <h3 className="text-sm font-bold text-white">{title}</h3>
        {subtitle && <p className="text-[11px] text-slate-400">{subtitle}</p>}
      </div>
      {data.length === 0 ? (
        <div className="flex-1 min-h-[220px] flex items-center justify-center text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <>
          <div className="relative h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={86}
                  paddingAngle={2}
                >
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatPKR(Number(value) || 0)}
                  contentStyle={{
                    backgroundColor: '#0A1628',
                    borderColor: '#D4AF37',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {centerLabel && centerValue && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                <span className="text-[10px] uppercase tracking-wide text-slate-400">
                  {centerLabel}
                </span>
                <span className="text-xs sm:text-sm font-extrabold font-mono-num text-white">
                  {centerValue}
                </span>
              </div>
            )}
          </div>
          <div className="mt-2 space-y-1.5">
            {data.map((slice) => (
              <div key={slice.name} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="text-slate-200 truncate">{slice.name}</span>
                </span>
                <span className="font-mono-num text-white whitespace-nowrap">
                  {formatPKR(slice.value)}{' '}
                  <span className="text-slate-400">({slice.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export const SaleProfitScreen: React.FC<SaleProfitScreenProps> = ({
  db,
  isNaGemsWorkspace = false,
  onOpenDamageEntry,
}) => {
  const [preset, setPreset] = useState<ProfitDatePreset>('this_month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [trendMode, setTrendMode] = useState<'all' | 'counter' | 'daraz'>('all');

  const report = useMemo(
    () =>
      computeSaleProfitReport(db, preset, {
        customFrom: preset === 'custom' ? customFrom : undefined,
        customTo: preset === 'custom' ? customTo : undefined,
        isNaGemsWorkspace,
      }),
    [db, preset, customFrom, customTo, isNaGemsWorkspace],
  );

  const chartData = useMemo(
    () =>
      report.trendSeries.map((b) => ({
        label: b.label,
        Sale: trendMode === 'all' ? b.allSale : trendMode === 'counter' ? b.counterSale : b.darazSale,
        Profit:
          trendMode === 'all' ? b.allProfit : trendMode === 'counter' ? b.counterProfit : b.darazProfit,
      })),
    [report.trendSeries, trendMode],
  );

  return (
    <div className="space-y-5">
      {/* Header + Date Preset Selector */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#D4AF37]" />
              Sale &amp; Profit Report
            </h2>
            <p className="text-xs text-slate-300">
              Combined Counter &amp; Daraz sales, returns, expenses, damage loss &amp; net profit
              {isNaGemsWorkspace ? ' (NA Gems PKR @ 1 RMB = Rs 45.1)' : ''}.
            </p>
          </div>
          {onOpenDamageEntry && (
            <button
              type="button"
              onClick={onOpenDamageEntry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-950/40 px-3.5 py-2 text-xs font-bold text-red-200 hover:bg-red-900/50 min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" /> Log Damage / Loss
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PROFIT_PRESET_LABELS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold min-h-[36px] ${
                preset === p.id
                  ? 'bg-[#D4AF37] text-[#0A1628]'
                  : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="text-xs text-slate-300 flex items-center gap-2">
              From:
              <input
                type="date"
                value={customFrom ? toInputDateValue(customFrom) : ''}
                onChange={(e) => setCustomFrom(fromInputDateValue(e.target.value))}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <label className="text-xs text-slate-300 flex items-center gap-2">
              To:
              <input
                type="date"
                value={customTo ? toInputDateValue(customTo) : ''}
                onChange={(e) => setCustomTo(fromInputDateValue(e.target.value))}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>
        )}
      </div>

      {/* Missing Cost Warning */}
      {report.missingCostProductsCount > 0 && (
        <div className="rounded-xl border border-amber-500/50 bg-amber-950/35 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>{report.missingCostProductsCount} product(s) missing purchase cost:</strong>{' '}
            {report.missingCostNames.slice(0, 8).join(', ')}
            {report.missingCostNames.length > 8 ? ` +${report.missingCostNames.length - 8} more` : ''}.
            Profit may look higher until cost is recorded.
          </div>
        </div>
      )}

      {/* Main Combined KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-3.5">
          <div className="text-[11px] text-slate-400">Total Sale (Net)</div>
          <div className="text-lg font-extrabold font-mono-num text-white mt-0.5">
            {formatPKR(report.totalSalePkr)}
          </div>
          {report.saleChangePct !== null && (
            <div className={`text-[10px] font-semibold mt-0.5 ${report.saleChangePct >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
              {report.saleChangePct >= 0 ? '▲' : '▼'} {Math.abs(report.saleChangePct)}% vs prev
            </div>
          )}
        </div>
        <div className="rounded-xl border border-blue-500/40 bg-[#13233F] p-3.5">
          <div className="text-[11px] text-blue-300">Cost / Purchase &amp; Fees</div>
          <div className="text-lg font-extrabold font-mono-num text-white mt-0.5">
            {formatPKR(report.totalCostPkr)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Returns: {formatPKR(report.totalReturnsPkr)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-500/40 bg-[#13233F] p-3.5">
          <div className="text-[11px] text-amber-300">Expenses</div>
          <div className="text-lg font-extrabold font-mono-num text-white mt-0.5">
            {formatPKR(report.totalExpensePkr)}
          </div>
        </div>
        <div className="rounded-xl border border-red-500/40 bg-[#13233F] p-3.5">
          <div className="text-[11px] text-red-300">Damage / Loss</div>
          <div className="text-lg font-extrabold font-mono-num text-red-300 mt-0.5">
            {formatPKR(report.totalDamageLossPkr)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {report.damageList.length} entry(s)
          </div>
        </div>
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#13233F] p-3.5">
          <div className="text-[11px] text-[#D4AF37]">Gross Profit</div>
          <div className="text-lg font-extrabold font-mono-num text-[#D4AF37] mt-0.5">
            {formatPKR(report.grossProfitPkr)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{report.grossProfitPct}% margin</div>
        </div>
        <div
          className={`rounded-xl border p-3.5 ${
            report.isLoss
              ? 'border-red-500 bg-red-950/35'
              : 'border-emerald-500/60 bg-emerald-950/25'
          }`}
        >
          <div className={`text-[11px] font-bold flex items-center gap-1 ${report.isLoss ? 'text-red-300' : 'text-emerald-300'}`}>
            {report.isLoss ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
            {report.isLoss ? 'Net Loss' : 'Net Profit'}
          </div>
          <div className={`text-lg font-extrabold font-mono-num mt-0.5 ${report.isLoss ? 'text-red-300' : 'text-emerald-300'}`}>
            {formatPKR(report.netProfitPkr)}
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            {report.netProfitPct}% · {report.totalOrdersCount} bill(s)
          </div>
        </div>
      </div>

      {/* Channel Split (Counter vs Daraz) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl border border-indigo-500/40 bg-[#13233F] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-indigo-300">Counter / Shop Sales</div>
            <div className="text-xl font-extrabold font-mono-num text-white mt-0.5">
              {formatPKR(report.counterSalePkr)}
            </div>
            <div className="text-[11px] text-slate-400">{report.counterOrdersCount} bill(s) (incl. Cash Sale)</div>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-[11px] text-slate-400">Profit</div>
            <div className={`text-base font-bold ${report.counterProfitPkr < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
              {formatPKR(report.counterProfitPkr)}
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-[#F85606]/50 bg-[#13233F] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-[#F85606]">Daraz Orders</div>
            <div className="text-xl font-extrabold font-mono-num text-white mt-0.5">
              {formatPKR(report.darazSalePkr)}
            </div>
            <div className="text-[11px] text-slate-400">
              {report.darazOrdersCount} active · Fees: {formatPKR(report.darazFeesPkr)}
            </div>
          </div>
          <div className="text-right font-mono-num">
            <div className="text-[11px] text-slate-400">Profit</div>
            <div className={`text-base font-bold ${report.darazProfitPkr < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
              {formatPKR(report.darazProfitPkr)}
            </div>
          </div>
        </div>
      </div>

      {/* Sale vs Profit Bar Chart */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Sale &amp; Profit Trend ({report.range.useMonthlyBuckets ? 'Monthly' : 'Daily'})
            </h3>
            <p className="text-[11px] text-slate-400">Hover or tap bars for exact PKR amounts.</p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#0A1628] p-1">
            {(
              [
                ['all', 'All'],
                ['counter', 'Counter'],
                ['daraz', 'Daraz'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTrendMode(k)}
                className={`rounded-md px-3 py-1 text-xs font-bold ${
                  trendMode === k ? 'bg-[#D4AF37] text-[#0A1628]' : 'text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        {chartData.length === 0 ? (
          <div className="h-[240px] flex items-center justify-center text-xs text-slate-400">
            Is period me koi sale data mojood nahi hai.
          </div>
        ) : (
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#243B61" />
                <XAxis dataKey="label" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  formatter={(value) => formatPKR(Number(value) || 0)}
                  contentStyle={{
                    backgroundColor: '#0A1628',
                    borderColor: '#D4AF37',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Sale" fill={CHART_COLORS.cost} radius={[4, 4, 0, 0]} />
                <Bar dataKey="Profit" fill={CHART_COLORS.profit} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 3 Pie / Donut Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <DonutCard
          title="Sale ka paisa kahan gaya"
          subtitle="Cost (Blue), Expense (Amber), Damage (Red), Profit (Green)"
          data={report.moneyWherePie}
          centerLabel="Total Sale"
          centerValue={formatPKR(report.totalSalePkr)}
          emptyText="Is period me breakdown ke liye data nahi hai."
        />
        <DonutCard
          title="Sales Source"
          subtitle="Counter Invoice, Cash Sale & Daraz Orders"
          data={report.salesSourcePie}
          centerLabel="Orders"
          centerValue={`${report.totalOrdersCount}`}
          emptyText="Is period me koi sale record nahi."
        />
        <DonutCard
          title="Expenses Breakdown"
          subtitle="By category (Rent, Electricity, Salary, etc.)"
          data={report.expenseCategoryPie}
          centerLabel="Total Expense"
          centerValue={formatPKR(report.totalExpensePkr)}
          emptyText="Is period me koi expense record nahi."
        />
      </div>

      {/* Top Selling Products */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <h3 className="text-sm font-bold text-white">Top Selling Products (Qty &amp; Profit)</h3>
        {report.topProducts.length === 0 ? (
          <p className="text-xs text-slate-400">No product sales in selected range.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#243B61]/70">
            <table className="w-full text-xs text-left border-collapse min-w-[560px]">
              <thead className="bg-[#0A1628] text-[#D4AF37]">
                <tr className="border-b border-[#243B61]">
                  <th className="py-2 px-3">Product</th>
                  <th className="py-2 px-3">Source</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Revenue</th>
                  <th className="py-2 px-3 text-right">Profit</th>
                </tr>
              </thead>
              <tbody>
                {report.topProducts.map((p) => (
                  <tr key={p.key} className="border-b border-[#243B61]/60">
                    <td className="py-2 px-3 text-white font-medium">
                      <span className="font-mono-num text-[#D4AF37] mr-1">{p.sku}</span> {p.name}
                    </td>
                    <td className="py-2 px-3 text-slate-300">{p.source}</td>
                    <td className="py-2 px-3 text-right font-mono-num">{p.qty}</td>
                    <td className="py-2 px-3 text-right font-mono-num">{formatPKR(p.revenuePkr)}</td>
                    <td className={`py-2 px-3 text-right font-mono-num font-bold ${p.profitPkr < 0 ? 'text-red-400' : 'text-emerald-300'}`}>
                      {formatPKR(p.profitPkr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Damage / Loss List */}
      <div className="rounded-xl border border-red-500/40 bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-red-300">Damage / Loss Entries ({report.damageList.length})</h3>
            <p className="text-[11px] text-slate-400">
              Linked directly to Inventory Damage records (no double deduction).
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold text-red-300">
            Total Loss: {formatPKR(report.totalDamageLossPkr)}
          </span>
        </div>
        {report.damageList.length === 0 ? (
          <p className="text-xs text-slate-400">Is period me koi damage/loss entry nahi hai.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#243B61]/70">
            <table className="w-full text-xs text-left border-collapse min-w-[560px]">
              <thead className="bg-[#0A1628] text-[#D4AF37]">
                <tr className="border-b border-[#243B61]">
                  <th className="py-2 px-3">DMG #</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Loss Value</th>
                  <th className="py-2 px-3">Reason</th>
                </tr>
              </thead>
              <tbody>
                {report.damageList.map((d) => (
                  <tr key={d.entry.id} className="border-b border-[#243B61]/60">
                    <td className="py-2 px-3 font-mono-num font-bold text-red-300">{d.entry.damageNo}</td>
                    <td className="py-2 px-3 font-mono-num whitespace-nowrap">{d.entry.date}</td>
                    <td className="py-2 px-3 text-white">{d.entry.itemName}</td>
                    <td className="py-2 px-3 text-right font-mono-num">
                      {d.entry.qty} {d.entry.unit}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num font-bold text-red-300">
                      {d.missingCost ? 'Cost Missing' : formatPKR(d.lossValuePkr)}
                    </td>
                    <td className="py-2 px-3 text-slate-300">{d.entry.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
