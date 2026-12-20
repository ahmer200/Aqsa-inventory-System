import type {
  ManualLocalRateOverride,
  NewsArticle,
  NewsCategory,
  RateCardId,
  RateCardSnapshot,
  RatesCacheState,
  UserAccount,
} from '../types/abms.ts';

export const TROY_OZ_GRAMS = 31.1034768;
export const TOLA_GRAMS = 11.6638038;

/**
 * Formats an ISO timestamp in Pakistan Standard Time (Asia/Karachi)
 * matching "19 Dec 2026, 10:30 AM".
 */
export function formatRateTimestamp(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(dt);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const day = map.day || '';
  const month = map.month || '';
  const year = map.year || '';
  const hour = map.hour || '';
  const minute = map.minute || '00';
  const dayPeriod = (map.dayPeriod || '').toUpperCase();
  if (!day || !month || !year || !hour) return '';
  return `${day} ${month} ${year}, ${hour}:${minute} ${dayPeriod}`;
}

export function formatRelativeTime(isoDate: string | null | undefined, nowMs = Date.now()): string {
  if (!isoDate) return '';
  const dt = new Date(isoDate).getTime();
  if (Number.isNaN(dt)) return '';
  const diffSec = Math.floor((nowMs - dt) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
  return formatRateTimestamp(isoDate);
}

export interface LocalMetalRates {
  goldLocalTola: number | null;
  goldLocal10g: number | null;
  silverLocalTola: number | null;
}

export function computeLocalMetalRatesFromSpot(
  xauUsdPerOz: number | null | undefined,
  xagUsdPerOz: number | null | undefined,
  usdToPkr: number | null | undefined,
): LocalMetalRates {
  const validFx = typeof usdToPkr === 'number' && Number.isFinite(usdToPkr) && usdToPkr > 0;
  const goldLocal10g =
    validFx && typeof xauUsdPerOz === 'number' && Number.isFinite(xauUsdPerOz) && xauUsdPerOz > 0
      ? Math.round((xauUsdPerOz / TROY_OZ_GRAMS) * 10 * usdToPkr!)
      : null;
  const goldLocalTola =
    validFx && typeof xauUsdPerOz === 'number' && Number.isFinite(xauUsdPerOz) && xauUsdPerOz > 0
      ? Math.round((xauUsdPerOz / TROY_OZ_GRAMS) * TOLA_GRAMS * usdToPkr!)
      : null;
  const silverLocalTola =
    validFx && typeof xagUsdPerOz === 'number' && Number.isFinite(xagUsdPerOz) && xagUsdPerOz > 0
      ? Math.round((xagUsdPerOz / TROY_OZ_GRAMS) * TOLA_GRAMS * usdToPkr!)
      : null;
  return { goldLocalTola, goldLocal10g, silverLocalTola };
}

export function computeRateDelta(card: RateCardSnapshot | undefined): {
  delta: number | null;
  percent: number | null;
  direction: 'up' | 'down' | 'flat';
} {
  if (
    !card ||
    card.value === null ||
    card.previousValue === null ||
    !Number.isFinite(card.value) ||
    !Number.isFinite(card.previousValue)
  ) {
    return { delta: null, percent: null, direction: 'flat' };
  }
  const delta = card.value - card.previousValue;
  if (Math.abs(delta) < 1e-6) {
    return { delta: 0, percent: 0, direction: 'flat' };
  }
  const percent = card.previousValue > 0 ? (delta / card.previousValue) * 100 : null;
  return {
    delta,
    percent,
    direction: delta > 0 ? 'up' : 'down',
  };
}

/**
 * Merges a newly fetched live rate (or failure) into an existing snapshot.
 * STRICT RULE: If liveValue is null/missing, NEVER overwrite updatedAt with current time!
 * Keeps previous value & timestamp marked 'stale' (PURANA RATE), or 'unavailable' if none saved.
 */
export function mergeLiveRateCard(params: {
  id: RateCardId;
  prev?: RateCardSnapshot;
  liveValue: number | null;
  liveUpdatedAt: string | null;
  currency: 'PKR' | 'USD';
  source: string;
  rateLabel?: string;
}): RateCardSnapshot {
  const { id, prev, liveValue, liveUpdatedAt, currency, source, rateLabel } = params;
  if (typeof liveValue === 'number' && Number.isFinite(liveValue) && liveValue > 0 && liveUpdatedAt) {
    const previousValue =
      prev && prev.value !== null && Math.abs(prev.value - liveValue) > 1e-6
        ? prev.value
        : prev?.previousValue ?? null;
    return {
      id,
      value: liveValue,
      previousValue,
      currency,
      updatedAt: liveUpdatedAt,
      status: 'live',
      source,
      rateLabel,
    };
  }

  // Fetch failed — keep exact old saved rate and its ORIGINAL timestamp
  if (prev && prev.value !== null && prev.updatedAt) {
    return {
      ...prev,
      status: prev.status === 'manual' ? 'manual' : 'stale',
    };
  }

  // No saved rate exists and live fetch failed
  return {
    id,
    value: null,
    previousValue: null,
    currency,
    updatedAt: null,
    status: 'unavailable',
    source,
    rateLabel,
  };
}

export interface LiveRatesApiPayload {
  fetchedAt?: string;
  fx: {
    ok: boolean;
    updatedAt: string | null;
    source?: string;
    ratesToPkr: Partial<Record<'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR' | 'CNY', number>>;
    error?: string;
  };
  gold: {
    ok: boolean;
    updatedAt: string | null;
    source?: string;
    usdPerOz: number | null;
    error?: string;
  };
  silver: {
    ok: boolean;
    updatedAt: string | null;
    source?: string;
    usdPerOz: number | null;
    error?: string;
  };
}

export function mergeRatesCacheFromApi(
  prevCache: RatesCacheState,
  payload: LiveRatesApiPayload,
  attemptIso: string,
): RatesCacheState {
  const prevCards = prevCache.cards || {};
  const usdToPkr = payload.fx.ok ? payload.fx.ratesToPkr.USD ?? null : null;
  const goldOz = payload.gold.ok ? payload.gold.usdPerOz : null;
  const silverOz = payload.silver.ok ? payload.silver.usdPerOz : null;

  const localComputed = computeLocalMetalRatesFromSpot(goldOz, silverOz, usdToPkr);
  const localTs =
    payload.gold.updatedAt && payload.fx.updatedAt
      ? payload.gold.updatedAt
      : payload.gold.updatedAt || payload.fx.updatedAt || null;
  const silverTs =
    payload.silver.updatedAt && payload.fx.updatedAt
      ? payload.silver.updatedAt
      : payload.silver.updatedAt || payload.fx.updatedAt || null;

  const manual = prevCache.manualOverride;

  const cards: Partial<Record<RateCardId, RateCardSnapshot>> = {
    gold_intl_oz: mergeLiveRateCard({
      id: 'gold_intl_oz',
      prev: prevCards.gold_intl_oz,
      liveValue: goldOz,
      liveUpdatedAt: payload.gold.updatedAt,
      currency: 'USD',
      source: payload.gold.source || 'gold-api.com',
      rateLabel: 'Spot Price (USD/oz)',
    }),
    silver_intl_oz: mergeLiveRateCard({
      id: 'silver_intl_oz',
      prev: prevCards.silver_intl_oz,
      liveValue: silverOz,
      liveUpdatedAt: payload.silver.updatedAt,
      currency: 'USD',
      source: payload.silver.source || 'gold-api.com',
      rateLabel: 'Spot Price (USD/oz)',
    }),
    fx_usd_pkr: mergeLiveRateCard({
      id: 'fx_usd_pkr',
      prev: prevCards.fx_usd_pkr,
      liveValue: payload.fx.ok ? payload.fx.ratesToPkr.USD ?? null : null,
      liveUpdatedAt: payload.fx.updatedAt,
      currency: 'PKR',
      source: payload.fx.source || 'open.er-api.com',
      rateLabel: 'Mid-Market Rate',
    }),
    fx_eur_pkr: mergeLiveRateCard({
      id: 'fx_eur_pkr',
      prev: prevCards.fx_eur_pkr,
      liveValue: payload.fx.ok ? payload.fx.ratesToPkr.EUR ?? null : null,
      liveUpdatedAt: payload.fx.updatedAt,
      currency: 'PKR',
      source: payload.fx.source || 'open.er-api.com',
      rateLabel: 'Mid-Market Rate',
    }),
    fx_gbp_pkr: mergeLiveRateCard({
      id: 'fx_gbp_pkr',
      prev: prevCards.fx_gbp_pkr,
      liveValue: payload.fx.ok ? payload.fx.ratesToPkr.GBP ?? null : null,
      liveUpdatedAt: payload.fx.updatedAt,
      currency: 'PKR',
      source: payload.fx.source || 'open.er-api.com',
      rateLabel: 'Mid-Market Rate',
    }),
    fx_aed_pkr: mergeLiveRateCard({
      id: 'fx_aed_pkr',
      prev: prevCards.fx_aed_pkr,
      liveValue: payload.fx.ok ? payload.fx.ratesToPkr.AED ?? null : null,
      liveUpdatedAt: payload.fx.updatedAt,
      currency: 'PKR',
      source: payload.fx.source || 'open.er-api.com',
      rateLabel: 'Mid-Market Rate',
    }),
    fx_sar_pkr: mergeLiveRateCard({
      id: 'fx_sar_pkr',
      prev: prevCards.fx_sar_pkr,
      liveValue: payload.fx.ok ? payload.fx.ratesToPkr.SAR ?? null : null,
      liveUpdatedAt: payload.fx.updatedAt,
      currency: 'PKR',
      source: payload.fx.source || 'open.er-api.com',
      rateLabel: 'Mid-Market Rate',
    }),
    fx_cny_pkr: mergeLiveRateCard({
      id: 'fx_cny_pkr',
      prev: prevCards.fx_cny_pkr,
      liveValue: payload.fx.ok ? payload.fx.ratesToPkr.CNY ?? null : null,
      liveUpdatedAt: payload.fx.updatedAt,
      currency: 'PKR',
      source: payload.fx.source || 'open.er-api.com',
      rateLabel: 'Mid-Market Rate',
    }),
    gold_local_tola:
      manual?.goldLocalTola && manual.goldLocalTola > 0
        ? {
            id: 'gold_local_tola',
            value: manual.goldLocalTola,
            previousValue: prevCards.gold_local_tola?.previousValue ?? null,
            currency: 'PKR',
            updatedAt: manual.updatedAt,
            status: 'manual',
            source: 'Manual Sarafa Entry',
            rateLabel: 'Manual Local Rate',
          }
        : mergeLiveRateCard({
            id: 'gold_local_tola',
            prev: prevCards.gold_local_tola,
            liveValue: localComputed.goldLocalTola,
            liveUpdatedAt: localTs,
            currency: 'PKR',
            source: 'Spot × USD/PKR',
            rateLabel: 'Live Spot Equivalent',
          }),
    gold_local_10g:
      manual?.goldLocal10g && manual.goldLocal10g > 0
        ? {
            id: 'gold_local_10g',
            value: manual.goldLocal10g,
            previousValue: prevCards.gold_local_10g?.previousValue ?? null,
            currency: 'PKR',
            updatedAt: manual.updatedAt,
            status: 'manual',
            source: 'Manual Sarafa Entry',
            rateLabel: 'Manual Local Rate',
          }
        : mergeLiveRateCard({
            id: 'gold_local_10g',
            prev: prevCards.gold_local_10g,
            liveValue: localComputed.goldLocal10g,
            liveUpdatedAt: localTs,
            currency: 'PKR',
            source: 'Spot × USD/PKR',
            rateLabel: 'Live Spot Equivalent',
          }),
    silver_local_tola:
      manual?.silverLocalTola && manual.silverLocalTola > 0
        ? {
            id: 'silver_local_tola',
            value: manual.silverLocalTola,
            previousValue: prevCards.silver_local_tola?.previousValue ?? null,
            currency: 'PKR',
            updatedAt: manual.updatedAt,
            status: 'manual',
            source: 'Manual Sarafa Entry',
            rateLabel: 'Manual Local Rate',
          }
        : mergeLiveRateCard({
            id: 'silver_local_tola',
            prev: prevCards.silver_local_tola,
            liveValue: localComputed.silverLocalTola,
            liveUpdatedAt: silverTs,
            currency: 'PKR',
            source: 'Spot × USD/PKR',
            rateLabel: 'Live Spot Equivalent',
          }),
  };

  const anyFailed = !payload.fx.ok || !payload.gold.ok || !payload.silver.ok;
  const errors = [
    !payload.fx.ok ? payload.fx.error || 'FX API unavailable' : '',
    !payload.gold.ok ? payload.gold.error || 'Gold spot API unavailable' : '',
    !payload.silver.ok ? payload.silver.error || 'Silver spot API unavailable' : '',
  ].filter(Boolean);

  return {
    ...prevCache,
    cards,
    lastRefreshAttemptAt: attemptIso,
    lastRefreshFailed: anyFailed,
    lastError: errors.length > 0 ? errors.join(' · ') : null,
  };
}

export function applyManualLocalRateOverride(
  prevCache: RatesCacheState,
  actor: Pick<UserAccount, 'role' | 'name' | 'email'> | null | undefined,
  updates: {
    goldLocalTola?: number | null;
    goldLocal10g?: number | null;
    silverLocalTola?: number | null;
  },
  nowIso = new Date().toISOString(),
): { ok: boolean; error?: string; cache: RatesCacheState } {
  if (!actor || actor.role !== 'Owner') {
    return {
      ok: false,
      error: 'Only the Owner can manually update local gold and silver rates.',
      cache: prevCache,
    };
  }

  const nextManual: ManualLocalRateOverride = {
    updatedAt: nowIso,
    updatedBy: actor.name,
    updatedByEmail: actor.email,
  };

  const nextCards = { ...prevCache.cards };

  const applyOne = (id: 'gold_local_tola' | 'gold_local_10g' | 'silver_local_tola', raw: number | null | undefined) => {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return undefined;
    const rounded = Math.round(raw);
    const prev = prevCache.cards[id];
    nextCards[id] = {
      id,
      value: rounded,
      previousValue: prev?.value !== null && prev?.value !== undefined && prev.value !== rounded
        ? prev.value
        : prev?.previousValue ?? null,
      currency: 'PKR',
      updatedAt: nowIso,
      status: 'manual',
      source: 'Manual Sarafa Entry',
      rateLabel: 'Manual Local Rate',
    };
    return rounded;
  };

  const goldTola = applyOne('gold_local_tola', updates.goldLocalTola);
  const gold10g = applyOne('gold_local_10g', updates.goldLocal10g);
  const silverTola = applyOne('silver_local_tola', updates.silverLocalTola);

  if (!goldTola && !gold10g && !silverTola) {
    return {
      ok: false,
      error: 'Enter at least one valid positive PKR rate.',
      cache: prevCache,
    };
  }

  if (goldTola) nextManual.goldLocalTola = goldTola;
  if (gold10g) nextManual.goldLocal10g = gold10g;
  if (silverTola) nextManual.silverLocalTola = silverTola;

  return {
    ok: true,
    cache: {
      ...prevCache,
      cards: nextCards,
      manualOverride: nextManual,
    },
  };
}

export function clearManualLocalRateOverride(
  prevCache: RatesCacheState,
  actor: Pick<UserAccount, 'role'> | null | undefined,
): { ok: boolean; error?: string; cache: RatesCacheState } {
  if (!actor || actor.role !== 'Owner') {
    return { ok: false, error: 'Only the Owner can reset local rates.', cache: prevCache };
  }
  return {
    ok: true,
    cache: {
      ...prevCache,
      manualOverride: null,
    },
  };
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

export function stripHtmlAndTruncate(raw: string, maxLen = 170): string {
  const decoded = decodeXmlEntities(raw || '');
  const noTags = decoded.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!noTags) return '';
  if (noTags.length <= maxLen) return noTags;
  return `${noTags.slice(0, maxLen).replace(/\s+\S*$/, '').trim()}...`;
}

export function parseRssItems(
  xml: string,
  category: Exclude<NewsCategory, 'All'>,
  defaultSource: string,
  maxItems = 8,
): NewsArticle[] {
  const items: NewsArticle[] = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null && items.length < maxItems) {
    const block = match[1];
    const readTag = (tag: string): string => {
      const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? decodeXmlEntities(m[1]).trim() : '';
    };

    const rawTitle = readTag('title');
    const title = stripHtmlAndTruncate(rawTitle, 180);
    const link = readTag('link');
    const rawDesc = readTag('description');
    const summary = stripHtmlAndTruncate(rawDesc, 165);
    const sourceTag = stripHtmlAndTruncate(readTag('source'), 60);
    const pubRaw = readTag('pubDate');
    const pubDt = pubRaw ? new Date(pubRaw) : null;
    const publishedAt =
      pubDt && !Number.isNaN(pubDt.getTime()) ? pubDt.toISOString() : new Date().toISOString();

    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    // Google News titles often end with " - Source Name"
    let cleanTitle = title;
    let source = sourceTag || defaultSource;
    if (!sourceTag && category === 'Gold & Currency' && title.includes(' - ')) {
      const lastDash = title.lastIndexOf(' - ');
      if (lastDash > 20) {
        source = title.slice(lastDash + 3).trim() || defaultSource;
        cleanTitle = title.slice(0, lastDash).trim();
      }
    }

    const safeHash = Array.from(link).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
    items.push({
      id: `${category}_${safeHash.toString(36)}`,
      title: cleanTitle,
      summary: summary && summary.toLowerCase() !== cleanTitle.toLowerCase() ? summary : `Latest ${category} update from ${source}.`,
      source,
      category,
      link,
      publishedAt,
    });
  }

  return items;
}

/**
 * Interleaves articles across categories in round-robin order so the "All" tab
 * displays a balanced mix rather than one category at a time.
 */
export function mixNewsArticles(articles: NewsArticle[]): NewsArticle[] {
  const order: Exclude<NewsCategory, 'All'>[] = [
    'Pakistan',
    'Gold & Currency',
    'Business',
    'World',
  ];
  const buckets = new Map<Exclude<NewsCategory, 'All'>, NewsArticle[]>();
  for (const cat of order) buckets.set(cat, []);

  for (const a of articles) {
    const list = buckets.get(a.category) || [];
    list.push(a);
    buckets.set(a.category, list);
  }

  for (const list of buckets.values()) {
    list.sort((x, y) => new Date(y.publishedAt).getTime() - new Date(x.publishedAt).getTime());
  }

  const mixed: NewsArticle[] = [];
  let added = true;
  let round = 0;
  while (added) {
    added = false;
    for (const cat of order) {
      const list = buckets.get(cat) || [];
      if (round < list.length) {
        mixed.push(list[round]);
        added = true;
      }
    }
    round += 1;
  }
  return mixed;
}
