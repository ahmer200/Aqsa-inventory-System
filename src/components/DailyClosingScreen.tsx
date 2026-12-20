import React, { useState } from 'react';
import type { ABMSDatabase } from '../types/abms';
import { computeDailyClosing, formatPKR } from '../utils/calculations';
import { formatDateDDMMYYYY, fromInputDateValue, toInputDateValue } from '../utils/dateUtils';
import { useUI } from '../utils/i18n';

interface DailyClosingScreenProps {
  db: ABMSDatabase;
}

export const DailyClosingScreen: React.FC<DailyClosingScreenProps> = ({ db }) => {
  const { t } = useUI();
  const [date, setDate] = useState(formatDateDDMMYYYY());
  const summary = computeDailyClosing(db, date);

  const rows: { label: string; value: number; highlight?: 'gold' | 'red' | 'green' }[] = [
    { label: t.todaySale, value: summary.todaySale },
    { label: t.todaysCashSale, value: summary.todayCashSale, highlight: 'green' },
    ...(db.onlineState.active ? [{ label: t.onlineSale, value: summary.onlineSale }] : []),
    { label: t.returnsLabel, value: summary.returnsTotal, highlight: 'red' },
    { label: t.cashIn, value: summary.cashIn, highlight: 'green' },
    { label: t.bankIn, value: summary.bankIn, highlight: 'green' },
    { label: t.jazzCashIn, value: summary.jazzCashIn, highlight: 'green' },
    { label: t.easyPaisaIn, value: summary.easyPaisaIn, highlight: 'green' },
    { label: t.todaysReceiving, value: summary.todayReceiving, highlight: 'green' },
    { label: t.todaysVendorPayment, value: summary.todayVendorPayment, highlight: 'red' },
    { label: t.todayPurchasePaid, value: summary.todayPurchase, highlight: 'red' },
    { label: t.extraExpense, value: summary.extraExpense, highlight: 'red' },
    { label: t.carry, value: summary.carry, highlight: 'red' },
    { label: t.netClosing, value: summary.netClosing, highlight: 'gold' },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">{t.dailyClosingTitle}</h2>
          <p className="text-xs text-slate-400">
            {t.dailyClosingDesc} {date}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="dc-date" className="text-xs text-slate-300">
            {t.date}:
          </label>
          <input
            id="dc-date"
            type="date"
            value={toInputDateValue(date)}
            onChange={(e) => setDate(fromInputDateValue(e.target.value))}
            className="rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm text-white min-h-[40px]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {rows.map((r) => (
          <div
            key={r.label}
            className={`rounded-xl border p-4 ${
              r.highlight === 'gold'
                ? 'border-[#D4AF37] bg-[#13233F]'
                : 'border-[#243B61] bg-[#13233F]'
            }`}
          >
            <p className="text-xs font-semibold text-slate-300">{r.label}</p>
            <p
              className={`mt-2 font-mono-num text-xl font-bold ${
                r.highlight === 'gold'
                  ? 'text-[#D4AF37]'
                  : r.highlight === 'red'
                  ? 'text-red-300'
                  : r.highlight === 'green'
                  ? 'text-emerald-300'
                  : 'text-white'
              }`}
            >
              {formatPKR(r.value)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
