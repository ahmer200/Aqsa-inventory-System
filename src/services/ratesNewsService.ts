import type { NewsCacheState, RatesCacheState } from '../types/abms';
import {
  mergeRatesCacheFromApi,
  type LiveRatesApiPayload,
} from '../utils/ratesUtils';

const RATES_CACHE_KEY = 'abms_rates_cache_v1';
const NEWS_CACHE_KEY = 'abms_news_cache_v1';

export function loadRatesCache(): RatesCacheState {
  try {
    const raw = localStorage.getItem(RATES_CACHE_KEY);
    if (!raw) return { cards: {} };
    const parsed = JSON.parse(raw) as RatesCacheState;
    return {
      cards: parsed.cards || {},
      manualOverride: parsed.manualOverride || null,
      lastRefreshAttemptAt: parsed.lastRefreshAttemptAt || null,
      lastRefreshFailed: Boolean(parsed.lastRefreshFailed),
      lastError: parsed.lastError || null,
    };
  } catch {
    return { cards: {} };
  }
}

export function saveRatesCache(cache: RatesCacheState): void {
  try {
    localStorage.setItem(RATES_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  retries = 2,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.ok || attempt === retries) return res;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
      if (attempt === retries) throw err;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 600 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error('Network error');
}

export async function refreshLiveRates(prevCache: RatesCacheState): Promise<RatesCacheState> {
  const attemptIso = new Date().toISOString();
  try {
    const res = await fetchWithRetry('/api/rates', { cache: 'no-store' }, 2);
    if (!res.ok) throw new Error(`Server returned HTTP ${res.status}`);
    const payload = (await res.json()) as LiveRatesApiPayload;
    const merged = mergeRatesCacheFromApi(prevCache, payload, attemptIso);
    saveRatesCache(merged);
    return merged;
  } catch (err) {
    // Total fetch failure — preserve every previously saved rate and its ORIGINAL timestamp
    const emptyFailure: LiveRatesApiPayload = {
      fx: { ok: false, updatedAt: null, ratesToPkr: {}, error: err instanceof Error ? err.message : 'Network error' },
      gold: { ok: false, updatedAt: null, usdPerOz: null, error: 'Network error' },
      silver: { ok: false, updatedAt: null, usdPerOz: null, error: 'Network error' },
    };
    const merged = mergeRatesCacheFromApi(prevCache, emptyFailure, attemptIso);
    saveRatesCache(merged);
    return merged;
  }
}

export function loadNewsCache(): NewsCacheState {
  try {
    const raw = localStorage.getItem(NEWS_CACHE_KEY);
    if (!raw) {
      return { articles: [], fetchedAt: null, failedCategories: [], error: null };
    }
    const parsed = JSON.parse(raw) as NewsCacheState;
    return {
      articles: Array.isArray(parsed.articles) ? parsed.articles : [],
      fetchedAt: parsed.fetchedAt || null,
      failedCategories: Array.isArray(parsed.failedCategories) ? parsed.failedCategories : [],
      error: parsed.error || null,
    };
  } catch {
    return { articles: [], fetchedAt: null, failedCategories: [], error: null };
  }
}

export function saveNewsCache(cache: NewsCacheState): void {
  try {
    localStorage.setItem(NEWS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

export async function refreshLiveNews(prevCache: NewsCacheState): Promise<NewsCacheState> {
  try {
    const res = await fetchWithRetry('/api/news', { cache: 'no-store' }, 2);
    const data = (await res.json()) as {
      fetchedAt?: string;
      articles?: NewsCacheState['articles'];
      failedCategories?: NewsCacheState['failedCategories'];
    };
    if (!res.ok || !Array.isArray(data.articles)) {
      throw new Error(`News feed unavailable (HTTP ${res.status})`);
    }
    const next: NewsCacheState = {
      articles: data.articles,
      fetchedAt: data.fetchedAt || new Date().toISOString(),
      failedCategories: Array.isArray(data.failedCategories) ? data.failedCategories : [],
      error:
        data.articles.length === 0
          ? 'News feeds could not be reached right now. Please try Refresh again.'
          : null,
    };
    saveNewsCache(next);
    return next;
  } catch (err) {
    const fallback: NewsCacheState = {
      ...prevCache,
      error: err instanceof Error ? err.message : 'Unable to reach news feeds right now.',
    };
    saveNewsCache(fallback);
    return fallback;
  }
}
