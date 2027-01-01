import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  EXPIRED_TRIAL_MESSAGE,
  OWNER_EXEMPT_EMAIL,
  computeYearlySavings,
  formatShortDateFromMs,
  formatSubscriptionPkr,
  type CompanySubscriptionRecord,
  type PendingPlanRequest,
  type SubscriptionAccessEvaluation,
  type SubscriptionPricing,
} from '../utils/subscription';

interface SubscriptionScreenProps {
  evaluation: SubscriptionAccessEvaluation;
  record: CompanySubscriptionRecord | null;
  pricing: SubscriptionPricing;
  companyName: string;
  userEmail: string;
  isLockedMode: boolean;
  onRequestPlan: (plan: Exclude<PendingPlanRequest, 'none'>) => Promise<{ ok: boolean; error?: string }>;
  onRefreshStatus: () => Promise<void>;
  onLogout?: () => void;
}

export const SubscriptionScreen: React.FC<SubscriptionScreenProps> = ({
  evaluation,
  record,
  pricing,
  companyName,
  userEmail,
  isLockedMode,
  onRequestPlan,
  onRefreshStatus,
  onLogout,
}) => {
  const [submittingPlan, setSubmittingPlan] = useState<'monthly' | 'yearly' | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const savings = computeYearlySavings(pricing);
  const pendingPlan = record?.pendingPlan && record.pendingPlan !== 'none' ? record.pendingPlan : null;

  const handleSelectPlan = async (plan: 'monthly' | 'yearly') => {
    setSubmittingPlan(plan);
    setFeedback(null);
    const res = await onRequestPlan(plan);
    setSubmittingPlan(null);
    if (res.ok) {
      const label =
        plan === 'yearly'
          ? `Yearly Plan (${formatSubscriptionPkr(savings.yearlyPricePkr)} / Year)`
          : `Monthly Plan (${formatSubscriptionPkr(savings.monthlyPricePkr)} / Month)`;
      setFeedback({
        type: 'ok',
        text: `Aap ki ${label} request save ho gayi hai. Payment verify honay par admin aap ki company ki app chalu kar de ga (${OWNER_EXEMPT_EMAIL}).`,
      });
    } else {
      setFeedback({
        type: 'err',
        text: res.error || 'Request send nahi ho saki. Dobara koshish karein.',
      });
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setFeedback(null);
    try {
      await onRefreshStatus();
    } finally {
      setRefreshing(false);
    }
  };

  const mainHeading = isLockedMode
    ? evaluation.lockMessage || EXPIRED_TRIAL_MESSAGE
    : evaluation.state === 'active'
    ? 'Aap ki Company Subscription Active Hai'
    : 'Apna Subscription Plan Chunein';

  return (
    <div
      className={
        isLockedMode
          ? 'min-h-screen bg-[#0A1628] text-slate-100 flex items-center justify-center p-4 sm:p-6'
          : 'space-y-6'
      }
    >
      <div className={isLockedMode ? 'w-full max-w-4xl space-y-6' : 'max-w-4xl mx-auto space-y-6'}>
        {/* Header Status Card */}
        <div
          className={`rounded-2xl border p-5 sm:p-6 space-y-3 ${
            isLockedMode
              ? 'border-red-500/60 bg-red-950/30'
              : evaluation.state === 'active'
              ? 'border-emerald-500/50 bg-emerald-950/20'
              : 'border-[#D4AF37]/60 bg-[#13233F]'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D4AF37]">
                {isLockedMode ? (
                  <Lock className="w-4 h-4 text-red-400" />
                ) : evaluation.state === 'active' ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Clock className="w-4 h-4 text-[#D4AF37]" />
                )}
                <span>
                  {companyName || 'Your Company'} • {evaluation.statusLabel}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white leading-snug">
                {mainHeading}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300">
                {evaluation.state === 'trial' && evaluation.daysLeft !== null
                  ? `Free Trial: ${evaluation.daysLeft} din baqi (khatam: ${formatShortDateFromMs(evaluation.expiresAtMs)}).`
                  : evaluation.state === 'active' && evaluation.daysLeft !== null
                  ? `Plan: ${evaluation.planLabel} • ${evaluation.daysLeft} din baqi (khatam: ${formatShortDateFromMs(evaluation.expiresAtMs)}).`
                  : 'Aap ka stock, purchase, sale aur sara purana data bilkul mehfooz hai. Subscription chalu hotay hi wohi data wapis mil jayega.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#D4AF37] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Status Check Karo
              </button>
              {isLockedMode && onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-[#0A1628] px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/60 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Logout
                </button>
              )}
            </div>
          </div>

          {pendingPlan && (
            <div className="rounded-lg border border-[#D4AF37]/50 bg-[#0A1628] px-3.5 py-2 text-xs text-[#F5E6B3]">
              Pending Request: <strong>{pendingPlan === 'yearly' ? 'Yearly Plan' : 'Monthly Plan'}</strong> — payment verify honay par admin aap ki subscription chalu kar de ga.
            </div>
          )}
        </div>

        {/* Two Plans Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Monthly Plan */}
          <div className="rounded-2xl border border-[#243B61] bg-[#13233F] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <span className="inline-block rounded-full border border-slate-500/50 bg-[#0A1628] px-3 py-1 text-xs font-bold text-slate-200">
                Monthly Plan
              </span>
              <div>
                <p className="text-3xl sm:text-4xl font-extrabold font-mono-num text-white">
                  {formatSubscriptionPkr(savings.monthlyPricePkr)}
                </p>
                <p className="text-sm font-semibold text-slate-300 mt-0.5">
                  / Month (30 din ke liye)
                </p>
              </div>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-200 pt-2">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Poori company aur saray staff ki app 30 din chalay gi
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Subscription lene par Yearly ad band ho jayega
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  Purana stock, purchase, sale sab mehfooz
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPlan('monthly')}
              disabled={submittingPlan !== null}
              className="w-full rounded-xl border border-[#D4AF37] bg-[#0A1628] px-4 py-3 text-sm font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 disabled:opacity-60 min-h-[48px] cursor-pointer"
            >
              {submittingPlan === 'monthly'
                ? 'Request ja rahi hai...'
                : 'Monthly Plan Chunein'}
            </button>
          </div>

          {/* Yearly Plan — Highlighted Best Offer */}
          <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-br from-[#1C3152] to-[#0A1628] p-6 flex flex-col justify-between space-y-5 shadow-2xl">
            <div className="space-y-3">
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
                <p className="text-xs font-bold uppercase tracking-wider text-[#F5E6B3]">
                  Yearly Plan
                </p>
                <p className="text-3xl sm:text-4xl font-extrabold font-mono-num text-[#D4AF37] mt-1">
                  {formatSubscriptionPkr(savings.yearlyPricePkr)}
                </p>
                <p className="text-sm font-semibold text-slate-200 mt-0.5">
                  / Year (pooray 365 din ke liye)
                </p>
              </div>

              {savings.savingsPkr > 0 && (
                <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/50 px-3.5 py-2.5 text-sm font-bold text-emerald-300">
                  {savings.freeMonths} Month Free, {formatSubscriptionPkr(savings.savingsPkr)} ki bachat!
                  <span className="block text-[11px] font-normal text-emerald-200/80 mt-0.5">
                    12 mahinay ki qeemat {formatSubscriptionPkr(savings.regularYearlyPkr)} — aap ko sirf {formatSubscriptionPkr(savings.yearlyPricePkr)} dena hai.
                  </span>
                </div>
              )}

              <ul className="space-y-2 text-xs sm:text-sm text-slate-100 pt-1">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  Pooray saal (365 din) company aur saray staff ki app chalay gi
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  Sab se sasta — ad bilkul band ho jayega
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  Tamam purana data 100% mehfooz
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => handleSelectPlan('yearly')}
              disabled={submittingPlan !== null}
              className="w-full rounded-xl bg-[#D4AF37] px-4 py-3 text-sm sm:text-base font-extrabold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 min-h-[48px] shadow-md cursor-pointer"
            >
              {submittingPlan === 'yearly'
                ? 'Request ja rahi hai...'
                : 'Yearly Plan Chunein (Best Offer)'}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                : 'border-red-500/50 bg-red-950/50 text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Guarantee / Payment Info */}
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] px-4 py-3.5 text-xs text-slate-300 space-y-1">
          <p className="font-semibold text-white">
            Zaroori Maloomat (Poori Shop / Company ke Liye 1 Subscription)
          </p>
          <p>
            Malik subscription le le to us ke saray staff ki app bhi chalti rahe gi. Har staff ko alag payment nahi karni parti.
          </p>
          <p>
            Payment ya madad ke liye rabta karein: <strong className="text-[#D4AF37]">{OWNER_EXEMPT_EMAIL}</strong> • Account: <span className="font-mono-num">{userEmail}</span>
          </p>
        </div>
      </div>
    </div>
  );
};
