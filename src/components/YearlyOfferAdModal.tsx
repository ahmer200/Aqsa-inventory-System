import React from 'react';
import { Award, CheckCircle2, Clock, Sparkles, X } from 'lucide-react';
import {
  computeYearlySavings,
  formatSubscriptionPkr,
  type SubscriptionPricing,
} from '../utils/subscription';

interface YearlyOfferAdModalProps {
  isOpen: boolean;
  daysLeft: number | null;
  pricing: SubscriptionPricing;
  onSubscribeClick: () => void;
  onDismiss: () => void;
}

export const YearlyOfferAdModal: React.FC<YearlyOfferAdModalProps> = ({
  isOpen,
  daysLeft,
  pricing,
  onSubscribeClick,
  onDismiss,
}) => {
  if (!isOpen) return null;

  const savings = computeYearlySavings(pricing);
  const safeDays = typeof daysLeft === 'number' && daysLeft > 0 ? daysLeft : 0;

  return (
    <div
      className="no-print fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="yearly-ad-title"
    >
      <div className="relative w-full max-w-lg rounded-2xl border-2 border-[#D4AF37] bg-[#0F1E36] p-5 sm:p-6 shadow-2xl space-y-5">
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Close offer"
          className="absolute right-3.5 top-3.5 rounded-lg border border-[#243B61] bg-[#0A1628] p-1.5 text-slate-300 hover:border-[#D4AF37] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Urgency Header */}
        <div className="pr-8 space-y-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-950/60 px-3 py-1 text-xs font-bold text-amber-200">
            <Clock className="w-3.5 h-3.5" />
            {safeDays <= 2
              ? `Akhri Mauqa! Sirf ${safeDays} din baqi hain, us ke baad app band ho jayegi.`
              : `Sirf ${safeDays} din baqi hain, us ke baad app band ho jayegi.`}
          </div>
          <h2 id="yearly-ad-title" className="text-xl sm:text-2xl font-extrabold text-white">
            Apna Kaam Rukne Na Dein — Best Offer!
          </h2>
        </div>

        {/* Big Prominent Yearly Plan Card */}
        <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-br from-[#1C3152] to-[#0A1628] p-5 space-y-3 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[#0A1628]">
              <Award className="w-3.5 h-3.5" />
              Best Offer
            </span>
            {savings.savingsPkr > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-950/70 px-3 py-1 text-xs font-bold text-emerald-300">
                <Sparkles className="w-3.5 h-3.5" />
                {savings.freeMonths} Month Free
              </span>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F5E6B3]">
              Yearly Plan — Pooray 365 Din
            </p>
            <p className="mt-1 text-3xl sm:text-4xl font-extrabold font-mono-num text-[#D4AF37]">
              {formatSubscriptionPkr(savings.yearlyPricePkr)}
              <span className="text-base font-semibold text-slate-300"> / Year</span>
            </p>
          </div>

          {savings.savingsPkr > 0 && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-sm font-bold text-emerald-300">
              {savings.freeMonths} Month Free • {formatSubscriptionPkr(savings.savingsPkr)} ki bachat!
            </div>
          )}

          <ul className="space-y-1.5 text-xs text-slate-200 pt-1">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              Poori company aur saray staff ke liye 1 hi plan (365 din)
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              Subscribe karte hi ye ad bilkul band ho jayega
            </li>
          </ul>
        </div>

        {/* Smaller Monthly Plan Line */}
        <div className="flex items-center justify-between rounded-xl border border-[#243B61] bg-[#0A1628] px-4 py-2.5 text-xs">
          <span className="text-slate-300 font-medium">Monthly Plan (30 din)</span>
          <span className="font-mono-num font-bold text-slate-100 text-sm">
            {formatSubscriptionPkr(savings.monthlyPricePkr)} / Month
          </span>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={onSubscribeClick}
            className="flex-1 rounded-xl bg-[#D4AF37] px-5 py-3 text-sm sm:text-base font-extrabold text-[#0A1628] hover:bg-[#c5a02e] min-h-[48px] shadow-md cursor-pointer"
          >
            Abhi Subscribe Karo
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-xl border border-[#243B61] bg-[#0A1628] px-5 py-3 text-xs font-semibold text-slate-300 hover:border-slate-400 hover:text-white min-h-[44px] cursor-pointer"
          >
            Baad Me
          </button>
        </div>
      </div>
    </div>
  );
};
