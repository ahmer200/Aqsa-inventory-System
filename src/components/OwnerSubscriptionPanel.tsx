import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarPlus,
  CheckCircle2,
  Crown,
  Gift,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import {
  activateSubscriptionPlan,
  canAccessOwnerSubscriptionPanel,
  computeYearlySavings,
  evaluateSubscriptionAccess,
  extendTrialDays,
  formatShortDateFromMs,
  formatSubscriptionPkr,
  getPlanDisplayLabel,
  markCompanyFree,
  setCompanyBlocked,
  summarizeSubscriptions,
  type CompanySubscriptionRecord,
  type SubscriptionPricing,
} from '../utils/subscription';
import {
  fetchAllCompanySubscriptions,
  fetchAuthoritativeNowMs,
  ownerSaveCompanySubscription,
  saveSubscriptionPricing,
} from '../services/subscriptionService';

interface OwnerSubscriptionPanelProps {
  currentUserEmail: string;
  pricing: SubscriptionPricing;
  onPricingUpdated: (next: SubscriptionPricing) => void;
}

type StatusFilter = 'all' | 'trial' | 'active' | 'expired' | 'blocked' | 'pending';

interface ConfirmActionState {
  record: CompanySubscriptionRecord;
  kind: 'extend_7' | 'monthly' | 'yearly' | 'free_on' | 'free_off' | 'block' | 'unblock';
  title: string;
  description: string;
}

export const OwnerSubscriptionPanel: React.FC<OwnerSubscriptionPanelProps> = ({
  currentUserEmail,
  pricing,
  onPricingUpdated,
}) => {
  const authorized = canAccessOwnerSubscriptionPanel(currentUserEmail);

  const [records, setRecords] = useState<CompanySubscriptionRecord[]>([]);
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [monthlyInput, setMonthlyInput] = useState(String(pricing.monthlyPricePkr));
  const [yearlyInput, setYearlyInput] = useState(String(pricing.yearlyPricePkr));
  const [savingPrice, setSavingPrice] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setMonthlyInput(String(pricing.monthlyPricePkr));
    setYearlyInput(String(pricing.yearlyPricePkr));
  }, [pricing.monthlyPricePkr, pricing.yearlyPricePkr]);

  const loadData = async () => {
    if (!authorized) return;
    setLoading(true);
    setNotice(null);
    const [t, res] = await Promise.all([
      fetchAuthoritativeNowMs(),
      fetchAllCompanySubscriptions(currentUserEmail),
    ]);
    setNowMs(t);
    if (res.ok) {
      setRecords(res.records);
    } else {
      setNotice({ type: 'err', text: res.error || 'Companies load nahi ho sakein.' });
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authorized, currentUserEmail]);

  const summary = useMemo(() => summarizeSubscriptions(records, nowMs), [records, nowMs]);

  const activityStats = useMemo(() => {
    const d = new Date(nowMs);
    const startToday = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const startWeek = startToday - 6 * 24 * 60 * 60 * 1000;
    const startMonth = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    let today = 0;
    let week = 0;
    let month = 0;
    for (const r of records) {
      const seen = Number(r.lastServerSeenMs) || 0;
      if (seen <= 0) continue;
      if (seen >= startToday) today += 1;
      if (seen >= startWeek) week += 1;
      if (seen >= startMonth) month += 1;
    }
    return { today, week, month };
  }, [records, nowMs]);

  const previewSavings = useMemo(
    () =>
      computeYearlySavings({
        monthlyPricePkr: Number(monthlyInput) || pricing.monthlyPricePkr,
        yearlyPricePkr: Number(yearlyInput) || pricing.yearlyPricePkr,
      }),
    [monthlyInput, yearlyInput, pricing.monthlyPricePkr, pricing.yearlyPricePkr],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      const ev = evaluateSubscriptionAccess(rec, nowMs, rec.ownerEmail, pricing);
      if (statusFilter === 'trial' && ev.state !== 'trial') return false;
      if (
        statusFilter === 'active' &&
        ev.state !== 'active' &&
        ev.state !== 'free_forever'
      )
        return false;
      if (statusFilter === 'expired' && ev.state !== 'expired') return false;
      if (statusFilter === 'blocked' && ev.state !== 'blocked') return false;
      if (
        statusFilter === 'pending' &&
        rec.pendingPlan !== 'monthly' &&
        rec.pendingPlan !== 'yearly'
      )
        return false;

      if (!q) return true;
      return (
        (rec.companyName || '').toLowerCase().includes(q) ||
        (rec.ownerName || '').toLowerCase().includes(q) ||
        (rec.ownerEmail || '').toLowerCase().includes(q) ||
        (rec.ownerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [records, nowMs, pricing, search, statusFilter]);

  if (!authorized) {
    return (
      <div className="rounded-xl border border-red-500/50 bg-red-950/40 p-6 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-red-400 mx-auto" />
        <p className="text-base font-bold text-red-200">Aap ko is ki ijazat nahi hai.</p>
      </div>
    );
  }

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthly = Math.round(Number(monthlyInput) || 0);
    const yearly = Math.round(Number(yearlyInput) || 0);
    if (monthly <= 0 || yearly <= 0) {
      setNotice({ type: 'err', text: 'Monthly aur Yearly qeemat 0 se zyada likhein.' });
      return;
    }
    setSavingPrice(true);
    setNotice(null);
    const res = await saveSubscriptionPricing(
      { monthlyPricePkr: monthly, yearlyPricePkr: yearly },
      currentUserEmail,
    );
    setSavingPrice(false);
    if (res.ok) {
      onPricingUpdated(res.pricing);
      setNotice({
        type: 'ok',
        text: `Qeemat update ho gayi: Monthly ${formatSubscriptionPkr(monthly)} • Yearly ${formatSubscriptionPkr(yearly)}`,
      });
    } else {
      setNotice({ type: 'err', text: res.error || 'Qeemat save nahi ho saki.' });
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    const { record, kind } = confirmAction;
    setConfirmAction(null);
    setBusyId(record.workspaceId);
    setNotice(null);

    const t = await fetchAuthoritativeNowMs();
    setNowMs(t);
    let updated: CompanySubscriptionRecord;
    let successMsg = '';
    if (kind === 'extend_7') {
      updated = extendTrialDays(record, 7, t, currentUserEmail);
      successMsg = `${record.companyName}: Trial +7 din barha diya gaya.`;
    } else if (kind === 'monthly') {
      updated = activateSubscriptionPlan(record, 'monthly', pricing, t, currentUserEmail);
      successMsg = `${record.companyName}: Monthly Plan (${formatSubscriptionPkr(pricing.monthlyPricePkr)}, 30 din) chalu ho gaya.`;
    } else if (kind === 'yearly') {
      updated = activateSubscriptionPlan(record, 'yearly', pricing, t, currentUserEmail);
      successMsg = `${record.companyName}: Yearly Plan (${formatSubscriptionPkr(pricing.yearlyPricePkr)}, 365 din) chalu ho gaya.`;
    } else if (kind === 'free_on') {
      updated = markCompanyFree(record, true, t, currentUserEmail);
      successMsg = `${record.companyName}: Free (Unlimited) kar diya gaya.`;
    } else if (kind === 'free_off') {
      updated = markCompanyFree(record, false, t, currentUserEmail);
      successMsg = `${record.companyName}: Free mode hata diya gaya.`;
    } else if (kind === 'block') {
      updated = setCompanyBlocked(record, true, t, currentUserEmail);
      successMsg = `${record.companyName}: Company band kar di gayi (data bilkul mehfooz hai).`;
    } else {
      updated = setCompanyBlocked(record, false, t, currentUserEmail);
      successMsg = `${record.companyName}: Company dobara khol di gayi.`;
    }

    const res = await ownerSaveCompanySubscription(updated, currentUserEmail);
    setBusyId(null);
    if (res.ok) {
      setRecords((prev) =>
        prev.map((r) => (r.workspaceId === updated.workspaceId ? updated : r)),
      );
      setNotice({ type: 'ok', text: successMsg });
    } else {
      setNotice({ type: 'err', text: res.error || 'Action fail ho gaya.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4AF37]/20 text-[#D4AF37]">
            <Crown className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Mera Subscription Panel (Sirf Aap Ke Liye)
            </h2>
            <p className="text-xs text-slate-300">
              Tamam companies ka trial, subscription status, aur qeemat yahan se control karein. Data kabhi delete nahi hota.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3.5 py-2 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/15 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4">
          <p className="text-xs text-slate-400">Kul Companies</p>
          <p className="text-2xl font-extrabold font-mono-num text-white mt-1">{summary.total}</p>
        </div>
        <div className="rounded-xl border border-amber-500/40 bg-[#13233F] p-4">
          <p className="text-xs text-amber-300">Trial Par</p>
          <p className="text-2xl font-extrabold font-mono-num text-amber-200 mt-1">{summary.trial}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/40 bg-[#13233F] p-4">
          <p className="text-xs text-emerald-300">Subscription Wali</p>
          <p className="text-2xl font-extrabold font-mono-num text-emerald-300 mt-1">{summary.active}</p>
        </div>
        <div className="rounded-xl border border-red-500/40 bg-[#13233F] p-4">
          <p className="text-xs text-red-300">Khatam Hui / Band</p>
          <p className="text-2xl font-extrabold font-mono-num text-red-300 mt-1">
            {summary.expired + summary.blocked}
          </p>
        </div>
      </div>

      {/* Real Activity Overview (from lastServerSeenMs; read-only, no passwords) */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-2.5">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3">
            <p className="text-[11px] text-slate-400">Active Today</p>
            <p className="text-xl font-extrabold font-mono-num text-sky-300 mt-0.5">{activityStats.today}</p>
          </div>
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3">
            <p className="text-[11px] text-slate-400">Active (7 Days)</p>
            <p className="text-xl font-extrabold font-mono-num text-indigo-300 mt-0.5">{activityStats.week}</p>
          </div>
          <div className="rounded-lg border border-[#243B61] bg-[#0A1628] p-3">
            <p className="text-[11px] text-slate-400">Active (This Month)</p>
            <p className="text-xl font-extrabold font-mono-num text-emerald-300 mt-0.5">{activityStats.month}</p>
          </div>
        </div>
        <p className="text-[11px] text-slate-400">
          Counts represent real company owner accounts tracked in Firestore (<code className="text-slate-300">subscriptions.lastServerSeenMs</code>). Staff sub-users and historical logins prior to session tracking are not summed here. Passwords are never stored or displayed.
        </p>
      </div>

      {/* Editable Pricing Card */}
      <form
        onSubmit={handleSavePricing}
        className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#D4AF37]">
            Subscription Ki Qeemat (Yahan Se Khud Badlein)
          </h3>
          <span className="text-[11px] text-emerald-300 font-semibold">
            Auto Bachat: {previewSavings.freeMonths} Month Free • {formatSubscriptionPkr(previewSavings.savingsPkr)}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label htmlFor="owner-price-monthly" className="block text-xs text-slate-300 mb-1">
              Monthly Plan (PKR / 30 din)
            </label>
            <input
              id="owner-price-monthly"
              type="number"
              min="1"
              value={monthlyInput}
              onChange={(e) => setMonthlyInput(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="owner-price-yearly" className="block text-xs text-slate-300 mb-1">
              Yearly Plan (PKR / 365 din)
            </label>
            <input
              id="owner-price-yearly"
              type="number"
              min="1"
              value={yearlyInput}
              onChange={(e) => setYearlyInput(e.target.value)}
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
            />
          </div>
          <button
            type="submit"
            disabled={savingPrice}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 min-h-[42px] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingPrice ? 'Save ho raha hai...' : 'Qeemat Save Karo'}
          </button>
        </div>
      </form>

      {notice && (
        <div
          role={notice.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
              : 'border-red-500/50 bg-red-950/50 text-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Company naam, malik, email ya mobile number search karein..."
              className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] pl-9 pr-3 py-2 text-sm text-white min-h-[42px]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${summary.total})` },
                { id: 'trial', label: `Trial (${summary.trial})` },
                { id: 'active', label: `Subscribed (${summary.active})` },
                { id: 'expired', label: `Expired (${summary.expired})` },
                { id: 'blocked', label: `Band (${summary.blocked})` },
                { id: 'pending', label: `Requests (${summary.pendingRequests})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold min-h-[36px] cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#0A1628] text-slate-300 hover:border-[#D4AF37]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Companies Table */}
        <div className="overflow-auto rounded-lg border border-[#243B61]/70">
          <table className="w-full text-xs text-left border-collapse min-w-[1040px]">
            <thead className="bg-[#0A1628] text-[#D4AF37]">
              <tr className="border-b-2 border-[#D4AF37]/40">
                <th className="py-2.5 px-3 whitespace-nowrap">Company</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Malik / Email / Mobile</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Banaya Gaya</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Last Active</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Halat</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Khatam / Din Baqi</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Plan</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Companies load ho rahi hain...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Abhi koi company is filter se match nahi kar rahi.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => {
                  const ev = evaluateSubscriptionAccess(rec, nowMs, rec.ownerEmail, pricing);
                  const badgeCls =
                    ev.state === 'active' || ev.state === 'free_forever'
                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                      : ev.state === 'trial'
                      ? 'bg-amber-950/70 border-amber-500/50 text-amber-200'
                      : 'bg-red-950/70 border-red-500/50 text-red-300';
                  const isBusy = busyId === rec.workspaceId;
                  return (
                    <tr
                      key={rec.workspaceId}
                      className="border-b border-[#243B61]/60 hover:bg-[#0A1628]/60"
                    >
                      <td className="py-2.5 px-3 font-bold text-white align-top">
                        <div>{rec.companyName || '—'}</div>
                        {rec.pendingPlan && rec.pendingPlan !== 'none' && (
                          <span className="mt-1 inline-block rounded bg-[#D4AF37]/20 border border-[#D4AF37]/60 px-1.5 py-0.5 text-[10px] font-bold text-[#D4AF37]">
                            Request: {rec.pendingPlan === 'yearly' ? 'Yearly' : 'Monthly'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 align-top text-slate-200">
                        <div className="font-semibold">{rec.ownerName || '—'}</div>
                        <div className="text-[11px] text-slate-400">{rec.ownerEmail}</div>
                        <div className="text-[11px] font-mono-num text-sky-300">
                          {rec.ownerPhone || 'No mobile'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-slate-300 whitespace-nowrap align-top">
                        {formatShortDateFromMs(rec.createdAtMs)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num text-sky-300 whitespace-nowrap align-top">
                        {rec.lastServerSeenMs ? formatShortDateFromMs(rec.lastServerSeenMs) : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap align-top">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-bold ${badgeCls}`}>
                          {ev.statusLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono-num align-top">
                        <div className="text-white">
                          {ev.expiresAtMs ? formatShortDateFromMs(ev.expiresAtMs) : 'Unlimited'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {ev.daysLeft !== null
                            ? ev.daysLeft > 0
                              ? `${ev.daysLeft} din baqi`
                              : 'Khatam'
                            : 'Hamesha'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-200 align-top">
                        {getPlanDisplayLabel(rec, pricing)}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex flex-wrap gap-1.5 max-w-[300px]">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                record: rec,
                                kind: 'extend_7',
                                title: `${rec.companyName} — Trial +7 Din?`,
                                description: 'Is company ka free trial 7 din aur barh jayega.',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-950/40 px-2 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50 cursor-pointer"
                          >
                            <CalendarPlus className="w-3 h-3" />
                            +7 Din
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                record: rec,
                                kind: 'monthly',
                                title: `Monthly Plan Chalu Karein?`,
                                description: `${rec.companyName} ko Monthly (${formatSubscriptionPkr(pricing.monthlyPricePkr)} / 30 din) ke liye chalu kar dein?`,
                              })
                            }
                            className="rounded border border-sky-400/50 bg-sky-950/40 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer"
                          >
                            Monthly 30d
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                record: rec,
                                kind: 'yearly',
                                title: `Yearly Plan Chalu Karein?`,
                                description: `${rec.companyName} ko Yearly (${formatSubscriptionPkr(pricing.yearlyPricePkr)} / 365 din) ke liye chalu kar dein?`,
                              })
                            }
                            className="rounded border border-[#D4AF37] bg-[#D4AF37]/20 px-2 py-1 text-[10px] font-bold text-[#D4AF37] hover:bg-[#D4AF37]/30 disabled:opacity-50 cursor-pointer"
                          >
                            Yearly 365d
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                record: rec,
                                kind: rec.isFreeForever ? 'free_off' : 'free_on',
                                title: rec.isFreeForever ? 'Free Mode Hatayein?' : 'Free (Unlimited) Karein?',
                                description: rec.isFreeForever
                                  ? `${rec.companyName} se unlimited free access hat jayega.`
                                  : `${rec.companyName} hamesha ke liye free chalay gi (bina ad aur bina payment).`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-950/40 px-2 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer"
                          >
                            <Gift className="w-3 h-3" />
                            {rec.isFreeForever ? 'Free Hatao' : 'Free Karo'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setConfirmAction({
                                record: rec,
                                kind: rec.isBlocked ? 'unblock' : 'block',
                                title: rec.isBlocked ? 'Company Kholein?' : 'Company Band Karein?',
                                description: rec.isBlocked
                                  ? `${rec.companyName} dobara khul jayegi.`
                                  : `${rec.companyName} band ho jayegi, lekin us ka sara data bilkul mehfooz rahe ga.`,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-red-400/50 bg-red-950/40 px-2 py-1 text-[10px] font-bold text-red-200 hover:bg-red-900/50 disabled:opacity-50 cursor-pointer"
                          >
                            {rec.isBlocked ? (
                              <>
                                <Unlock className="w-3 h-3" />
                                Kholo
                              </>
                            ) : (
                              <>
                                <Ban className="w-3 h-3" />
                                Band Karo
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* In-app Confirmation Modal */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/60 bg-[#13233F] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">{confirmAction.title}</h3>
            <p className="text-xs sm:text-sm text-slate-300">{confirmAction.description}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedAction()}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
