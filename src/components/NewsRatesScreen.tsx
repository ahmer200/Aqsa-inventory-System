import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Coins,
  ExternalLink,
  Globe,
  Minus,
  Newspaper,
  Pencil,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  loadNewsCache,
  loadRatesCache,
  refreshLiveNews,
  refreshLiveRates,
  saveRatesCache,
} from '../services/ratesNewsService';
import type {
  NewsCacheState,
  NewsCategory,
  RateCardId,
  RateCardSnapshot,
  RatesCacheState,
  UserAccount,
} from '../types/abms';
import {
  applyManualLocalRateOverride,
  clearManualLocalRateOverride,
  computeRateDelta,
  formatRateTimestamp,
  formatRelativeTime,
  TOLA_GRAMS,
} from '../utils/ratesUtils';

interface NewsRatesScreenProps {
  currentUser: UserAccount;
}

const NEWS_TABS: NewsCategory[] = [
  'All',
  'Pakistan',
  'World',
  'Business',
  'Gold & Currency',
];

const CURRENCY_CARDS: {
  id: RateCardId;
  code: string;
  name: string;
  accent: string;
}[] = [
  { id: 'fx_usd_pkr', code: 'USD', name: 'US Dollar', accent: 'text-emerald-300 border-emerald-500/30 bg-emerald-950/30' },
  { id: 'fx_eur_pkr', code: 'EUR', name: 'Euro', accent: 'text-sky-300 border-sky-500/30 bg-sky-950/30' },
  { id: 'fx_gbp_pkr', code: 'GBP', name: 'British Pound', accent: 'text-indigo-300 border-indigo-500/30 bg-indigo-950/30' },
  { id: 'fx_aed_pkr', code: 'AED', name: 'UAE Dirham', accent: 'text-amber-300 border-amber-500/30 bg-amber-950/30' },
  { id: 'fx_sar_pkr', code: 'SAR', name: 'Saudi Riyal', accent: 'text-teal-300 border-teal-500/30 bg-teal-950/30' },
  { id: 'fx_cny_pkr', code: 'CNY', name: 'Chinese Yuan', accent: 'text-rose-300 border-rose-500/30 bg-rose-950/30' },
];

const CATEGORY_BADGE: Record<Exclude<NewsCategory, 'All'>, string> = {
  Pakistan: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200',
  World: 'border-sky-500/40 bg-sky-950/60 text-sky-200',
  Business: 'border-indigo-500/40 bg-indigo-950/60 text-indigo-200',
  'Gold & Currency': 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#F5E6B3]',
};

function formatNumber(val: number, currency: 'PKR' | 'USD', decimals = 2): string {
  if (currency === 'PKR') {
    const rounded = val >= 1000 ? Math.round(val) : Number(val.toFixed(decimals));
    return `Rs ${rounded.toLocaleString('en-PK', {
      minimumFractionDigits: val >= 1000 ? 0 : Math.min(2, decimals),
      maximumFractionDigits: val >= 1000 ? 0 : decimals,
    })}`;
  }
  return `$${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const StatusBadge: React.FC<{ card?: RateCardSnapshot }> = ({ card }) => {
  if (!card || card.status === 'unavailable' || card.value === null) {
    return (
      <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded border border-red-500/40 bg-red-950/50 px-2 py-0.5 text-[10px] font-bold text-red-200">
        UNAVAILABLE
      </span>
    );
  }
  const formattedTs = formatRateTimestamp(card.updatedAt);
  if (card.status === 'live') {
    return (
      <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        LIVE
      </span>
    );
  }
  if (card.status === 'manual') {
    return (
      <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold text-[#F5E6B3]">
        MANUAL
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded border border-orange-500/50 bg-orange-950/70 px-2 py-0.5 text-[10px] font-bold text-orange-200">
      PURANA RATE{formattedTs ? ` - ${formattedTs}` : ''}
    </span>
  );
};

const DeltaBadge: React.FC<{ card?: RateCardSnapshot; currency: 'PKR' | 'USD' }> = ({
  card,
  currency,
}) => {
  const { delta, percent, direction } = computeRateDelta(card);
  if (delta === null || direction === 'flat') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
        <Minus className="w-3 h-3" />
        No change yet
      </span>
    );
  }
  const isUp = direction === 'up';
  const sign = isUp ? '+' : '-';
  const absDelta = Math.abs(delta);
  const formattedDelta =
    currency === 'PKR'
      ? `Rs ${absDelta >= 100 ? Math.round(absDelta).toLocaleString('en-PK') : absDelta.toFixed(2)}`
      : `$${absDelta.toFixed(2)}`;
  const pctStr = percent !== null ? ` (${sign}${Math.abs(percent).toFixed(2)}%)` : '';
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold font-mono-num ${
        isUp ? 'text-emerald-400' : 'text-red-400'
      }`}
    >
      {isUp ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
      {sign}
      {formattedDelta}
      {pctStr}
    </span>
  );
};

export const NewsRatesScreen: React.FC<NewsRatesScreenProps> = ({ currentUser }) => {
  const isOwner = currentUser.role === 'Owner';
  const [ratesCache, setRatesCache] = useState<RatesCacheState>(() => loadRatesCache());
  const [newsCache, setNewsCache] = useState<NewsCacheState>(() => loadNewsCache());
  const [loadingRates, setLoadingRates] = useState(false);
  const [loadingNews, setLoadingNews] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory>('All');

  // Owner manual sarafa rates editor
  const [showManualEditor, setShowManualEditor] = useState(false);
  const [goldTolaInput, setGoldTolaInput] = useState('');
  const [gold10gInput, setGold10gInput] = useState('');
  const [silverTolaInput, setSilverTolaInput] = useState('');
  const [manualFeedback, setManualFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleRefreshAll = async () => {
    setLoadingRates(true);
    setLoadingNews(true);
    const [nextRates, nextNews] = await Promise.all([
      refreshLiveRates(ratesCache),
      refreshLiveNews(newsCache),
    ]);
    setRatesCache(nextRates);
    setNewsCache(nextNews);
    setLoadingRates(false);
    setLoadingNews(false);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingRates(true);
      setLoadingNews(true);
      const [nextRates, nextNews] = await Promise.all([
        refreshLiveRates(ratesCache),
        refreshLiveNews(newsCache),
      ]);
      if (!active) return;
      setRatesCache(nextRates);
      setNewsCache(nextNews);
      setLoadingRates(false);
      setLoadingNews(false);
    })();
    return () => {
      active = false;
    };
    // Run once on screen mount; user can click Refresh afterward
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openManualEditor = () => {
    if (!isOwner) return;
    const gTola = ratesCache.cards.gold_local_tola?.value;
    const g10g = ratesCache.cards.gold_local_10g?.value;
    const sTola = ratesCache.cards.silver_local_tola?.value;
    setGoldTolaInput(gTola ? String(Math.round(gTola)) : '');
    setGold10gInput(g10g ? String(Math.round(g10g)) : '');
    setSilverTolaInput(sTola ? String(Math.round(sTola)) : '');
    setManualFeedback(null);
    setShowManualEditor((prev) => !prev);
  };

  const handleSaveManualRates = (e: React.FormEvent) => {
    e.preventDefault();
    setManualFeedback(null);
    const parsedGoldTola = goldTolaInput.trim() ? Number(goldTolaInput) : null;
    const parsedGold10g = gold10gInput.trim() ? Number(gold10gInput) : null;
    const parsedSilverTola = silverTolaInput.trim() ? Number(silverTolaInput) : null;
    const res = applyManualLocalRateOverride(ratesCache, currentUser, {
      goldLocalTola: parsedGoldTola,
      goldLocal10g: parsedGold10g,
      silverLocalTola: parsedSilverTola,
    });
    if (!res.ok) {
      setManualFeedback({ kind: 'err', text: res.error || 'Could not update local rates.' });
      return;
    }
    saveRatesCache(res.cache);
    setRatesCache(res.cache);
    setManualFeedback({
      kind: 'ok',
      text: `Manual local rates saved at ${formatRateTimestamp(res.cache.manualOverride?.updatedAt)}.`,
    });
  };

  const handleResetManualRates = async () => {
    const res = clearManualLocalRateOverride(ratesCache, currentUser);
    if (!res.ok) {
      setManualFeedback({ kind: 'err', text: res.error || 'Permission denied.' });
      return;
    }
    saveRatesCache(res.cache);
    setRatesCache(res.cache);
    setLoadingRates(true);
    const refreshed = await refreshLiveRates(res.cache);
    setRatesCache(refreshed);
    setLoadingRates(false);
    setManualFeedback({
      kind: 'ok',
      text: 'Reset to live calculated Pakistan rates from international spot & USD/PKR.',
    });
  };

  const filteredArticles = useMemo(() => {
    if (selectedCategory === 'All') return newsCache.articles;
    return newsCache.articles.filter((a) => a.category === selectedCategory);
  }, [newsCache.articles, selectedCategory]);

  const goldLocalTola = ratesCache.cards.gold_local_tola;
  const goldLocal10g = ratesCache.cards.gold_local_10g;
  const goldIntl = ratesCache.cards.gold_intl_oz;
  const silverLocalTola = ratesCache.cards.silver_local_tola;
  const silverIntl = ratesCache.cards.silver_intl_oz;

  const isBusy = loadingRates || loadingNews;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-[#D4AF37]" />
            News &amp; Live Rates
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Live Gold, Silver, Currency vs PKR (Mid-Market), and real Pakistan &amp; Global news headlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isOwner && (
            <button
              type="button"
              onClick={openManualEditor}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#0A1628] px-3.5 py-2.5 text-xs font-semibold text-[#D4AF37] hover:bg-[#D4AF37]/10 min-h-[42px]"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Local Rates
            </button>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] disabled:opacity-60 min-h-[42px]"
          >
            <RefreshCw className={`w-4 h-4 ${isBusy ? 'animate-spin' : ''}`} />
            {isBusy ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Owner-only Manual Sarafa Rate Update Panel */}
      {isOwner && showManualEditor && (
        <form
          onSubmit={handleSaveManualRates}
          className="rounded-xl border border-[#D4AF37]/50 bg-[#13233F] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#D4AF37]">
                Manual Local Sarafa Rates (Owner Only)
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Override Pakistan local gold &amp; silver rates when you receive exact sarafa market rates. Non-Owners can only view.
              </p>
            </div>
            {ratesCache.manualOverride && (
              <button
                type="button"
                onClick={handleResetManualRates}
                className="inline-flex items-center gap-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#D4AF37]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset to Live Rate
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="manual-gold-tola" className="block text-xs text-slate-300 mb-1">
                Gold Local / Tola (PKR)
              </label>
              <input
                id="manual-gold-tola"
                type="number"
                min="1"
                step="1"
                value={goldTolaInput}
                onChange={(e) => {
                  const v = e.target.value;
                  setGoldTolaInput(v);
                  const n = Number(v);
                  if (Number.isFinite(n) && n > 0) {
                    setGold10gInput(String(Math.round((n / TOLA_GRAMS) * 10)));
                  }
                }}
                placeholder="e.g. 385000"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="manual-gold-10g" className="block text-xs text-slate-300 mb-1">
                Gold Local / 10 Gram (PKR)
              </label>
              <input
                id="manual-gold-10g"
                type="number"
                min="1"
                step="1"
                value={gold10gInput}
                onChange={(e) => setGold10gInput(e.target.value)}
                placeholder="Auto from tola"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
            <div>
              <label htmlFor="manual-silver-tola" className="block text-xs text-slate-300 mb-1">
                Silver Local / Tola (PKR)
              </label>
              <input
                id="manual-silver-tola"
                type="number"
                min="1"
                step="1"
                value={silverTolaInput}
                onChange={(e) => setSilverTolaInput(e.target.value)}
                placeholder="e.g. 4200"
                className="w-full rounded-lg border border-[#243B61] bg-[#0A1628] px-3 py-2 text-sm font-mono-num text-white min-h-[42px]"
              />
            </div>
          </div>

          {manualFeedback && (
            <p
              role={manualFeedback.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-lg px-3 py-2 text-xs ${
                manualFeedback.kind === 'ok'
                  ? 'border border-emerald-500/40 bg-emerald-950/60 text-emerald-200'
                  : 'border border-red-500/40 bg-red-950/60 text-red-200'
              }`}
            >
              {manualFeedback.text}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#0A1628] hover:bg-[#c5a02e] min-h-[40px]"
            >
              Save Manual Local Rates
            </button>
            <button
              type="button"
              onClick={() => setShowManualEditor(false)}
              className="rounded-lg border border-[#243B61] bg-[#0A1628] px-4 py-2 text-xs text-slate-300 min-h-[40px]"
            >
              Close
            </button>
          </div>
        </form>
      )}

      {/* Gold & Silver Graphical Rate Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#D4AF37]" />
            Gold &amp; Silver Rates
          </h3>
          {ratesCache.lastRefreshFailed && (
            <span className="text-[11px] font-medium text-orange-300">
              Live feed partially unreachable — showing saved timestamps
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Gold Local (Tola + 10g PKR) */}
          <div className="rounded-xl border border-[#D4AF37]/50 bg-gradient-to-br from-[#1B2B4B] to-[#13233F] p-5 flex flex-col justify-between gap-3 shadow-md">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D4AF37]/20 text-[#D4AF37]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#D4AF37] uppercase tracking-wide">
                    Gold Local (PK)
                  </p>
                  <p className="text-[11px] text-slate-300">
                    {goldLocalTola?.rateLabel || 'Per Tola & 10g'}
                  </p>
                </div>
              </div>
              <StatusBadge card={goldLocalTola} />
            </div>

            {goldLocalTola?.value !== null && goldLocalTola?.value !== undefined ? (
              <div className="space-y-2">
                <div>
                  <p className="text-[11px] text-slate-400">Per Tola (11.66g)</p>
                  <p className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                    {formatNumber(goldLocalTola.value, 'PKR', 0)}
                  </p>
                  <DeltaBadge card={goldLocalTola} currency="PKR" />
                </div>
                <div className="border-t border-[#243B61] pt-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] text-slate-400">Per 10 Gram</p>
                    <p className="font-mono-num text-base font-bold text-[#F5E6B3]">
                      {goldLocal10g?.value !== null && goldLocal10g?.value !== undefined
                        ? formatNumber(goldLocal10g.value, 'PKR', 0)
                        : 'Rate available nahi'}
                    </p>
                  </div>
                  <StatusBadge card={goldLocal10g} />
                </div>
              </div>
            ) : (
              <p className="text-base font-semibold text-orange-200 py-3">Rate available nahi</p>
            )}

            <p className="text-[11px] text-slate-400">
              {goldLocalTola?.updatedAt
                ? `${goldLocalTola.status === 'stale' ? 'Last saved: ' : 'Updated: '}${formatRateTimestamp(goldLocalTola.updatedAt)}`
                : 'Waiting for live rate'}
            </p>
          </div>

          {/* Gold International (USD / oz) */}
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/15 text-[#D4AF37]">
                  <Globe className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-white uppercase tracking-wide truncate">
                    Gold Intl
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">Spot · USD / oz</p>
                </div>
              </div>
              <StatusBadge card={goldIntl} />
            </div>

            {goldIntl?.value !== null && goldIntl?.value !== undefined ? (
              <div>
                <p className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                  {formatNumber(goldIntl.value, 'USD')}
                </p>
                <div className="mt-1">
                  <DeltaBadge card={goldIntl} currency="USD" />
                </div>
              </div>
            ) : (
              <p className="text-base font-semibold text-orange-200 py-3">Rate available nahi</p>
            )}

            <p className="text-[11px] text-slate-400">
              {goldIntl?.updatedAt
                ? `${goldIntl.status === 'stale' ? 'Last saved: ' : 'Updated: '}${formatRateTimestamp(goldIntl.updatedAt)}`
                : 'Waiting for live spot rate'}
            </p>
          </div>

          {/* Silver Local (PKR / Tola) */}
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-500/20 text-slate-200">
                  <Coins className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-100 uppercase tracking-wide truncate">
                    Silver Local (PK)
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">
                    {silverLocalTola?.rateLabel || 'Per Tola (PKR)'}
                  </p>
                </div>
              </div>
              <StatusBadge card={silverLocalTola} />
            </div>

            {silverLocalTola?.value !== null && silverLocalTola?.value !== undefined ? (
              <div>
                <p className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                  {formatNumber(silverLocalTola.value, 'PKR', 0)}
                </p>
                <div className="mt-1">
                  <DeltaBadge card={silverLocalTola} currency="PKR" />
                </div>
              </div>
            ) : (
              <p className="text-base font-semibold text-orange-200 py-3">Rate available nahi</p>
            )}

            <p className="text-[11px] text-slate-400">
              {silverLocalTola?.updatedAt
                ? `${silverLocalTola.status === 'stale' ? 'Last saved: ' : 'Updated: '}${formatRateTimestamp(silverLocalTola.updatedAt)}`
                : 'Waiting for live rate'}
            </p>
          </div>

          {/* Silver International (USD / oz) */}
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-500/20 text-slate-200">
                  <Globe className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-100 uppercase tracking-wide truncate">
                    Silver Intl
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">Spot · USD / oz</p>
                </div>
              </div>
              <StatusBadge card={silverIntl} />
            </div>

            {silverIntl?.value !== null && silverIntl?.value !== undefined ? (
              <div>
                <p className="font-mono-num text-2xl sm:text-3xl font-bold text-white">
                  {formatNumber(silverIntl.value, 'USD')}
                </p>
                <div className="mt-1">
                  <DeltaBadge card={silverIntl} currency="USD" />
                </div>
              </div>
            ) : (
              <p className="text-base font-semibold text-orange-200 py-3">Rate available nahi</p>
            )}

            <p className="text-[11px] text-slate-400">
              {silverIntl?.updatedAt
                ? `${silverIntl.status === 'stale' ? 'Last saved: ' : 'Updated: '}${formatRateTimestamp(silverIntl.updatedAt)}`
                : 'Waiting for live spot rate'}
            </p>
          </div>
        </div>
      </section>

      {/* Currencies vs PKR */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[#D4AF37]" />
            Currencies vs PKR
          </h3>
          <span className="text-[11px] text-slate-400">
            Showing Mid-Market Rate (single reference rate)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {CURRENCY_CARDS.map((fx) => {
            const card = ratesCache.cards[fx.id];
            return (
              <div
                key={fx.id}
                className="rounded-xl border border-[#243B61] bg-[#13233F] p-4 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold ${fx.accent}`}>
                    {fx.code}
                  </span>
                  <StatusBadge card={card} />
                </div>

                <div>
                  <p className="text-[11px] text-slate-400">{fx.name}</p>
                  {card?.value !== null && card?.value !== undefined ? (
                    <>
                      <p className="mt-0.5 font-mono-num text-xl font-bold text-white">
                        {formatNumber(card.value, 'PKR', 2)}
                      </p>
                      <p className="text-[10px] text-slate-400">Mid-Market Rate</p>
                      <div className="mt-1">
                        <DeltaBadge card={card} currency="PKR" />
                      </div>
                    </>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-orange-200">
                      Rate available nahi
                    </p>
                  )}
                </div>

                <p className="text-[10px] text-slate-400 leading-tight">
                  {card?.updatedAt ? formatRateTimestamp(card.updatedAt) : '—'}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mixed News Cards */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-[#D4AF37]" />
            Latest News
          </h3>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="News category filters">
            {NEWS_TABS.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#D4AF37] text-[#0A1628]'
                    : 'border border-[#243B61] bg-[#13233F] text-slate-300 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {newsCache.error && (
          <div
            role="alert"
            className="rounded-lg border border-orange-500/40 bg-orange-950/50 px-4 py-2.5 text-xs text-orange-200"
          >
            {newsCache.error}
          </div>
        )}

        {newsCache.failedCategories.length > 0 && newsCache.articles.length > 0 && (
          <p className="text-[11px] text-amber-300">
            Some feeds could not be reached: {newsCache.failedCategories.join(', ')}
          </p>
        )}

        {loadingNews && filteredArticles.length === 0 ? (
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-8 text-center text-xs text-slate-300">
            Loading live news feeds...
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-8 text-center text-xs text-slate-300">
            No news articles available for <strong>{selectedCategory}</strong> right now. Click Refresh to try again.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredArticles.map((article) => (
              <a
                key={article.id}
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl border border-[#243B61] bg-[#13233F] p-4 flex flex-col justify-between gap-3 hover:border-[#D4AF37] transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold ${CATEGORY_BADGE[article.category]}`}
                    >
                      {article.category}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#D4AF37] shrink-0" />
                  </div>
                  <h4 className="text-sm font-bold text-white leading-snug group-hover:text-[#F5E6B3] transition-colors">
                    {article.title}
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                    {article.summary}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#243B61]/80 text-[11px] text-slate-400">
                  <span className="truncate font-medium text-slate-300">{article.source}</span>
                  <span className="shrink-0">{formatRelativeTime(article.publishedAt)}</span>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
