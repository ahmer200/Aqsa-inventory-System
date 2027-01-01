import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { mixNewsArticles, parseRssItems } from './src/utils/ratesUtils.ts';
import type { NewsArticle, NewsCategory } from './src/types/abms.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FETCH_TIMEOUT_MS = 7000;

async function fetchWithTimeout(url: string, acceptHeader = '*/*'): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'ABMS-NAGems/1.0 (Live Rates & News Proxy)',
        Accept: acceptHeader,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

interface FxResult {
  ok: boolean;
  updatedAt: string | null;
  source: string;
  ratesToPkr: Partial<Record<'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR' | 'CNY', number>>;
  error?: string;
}

interface MetalResult {
  ok: boolean;
  updatedAt: string | null;
  source: string;
  usdPerOz: number | null;
  error?: string;
}

async function fetchFxRates(): Promise<FxResult> {
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 'application/json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    const r = data.rates;
    if (data.result !== 'success' || !r || typeof r.PKR !== 'number' || r.PKR <= 0) {
      throw new Error('Invalid FX response');
    }
    const pkr = r.PKR;
    const toPkr = (code: string) => {
      const val = r[code];
      return typeof val === 'number' && val > 0 ? Number((pkr / val).toFixed(2)) : undefined;
    };
    const parsedTime = data.time_last_update_utc ? new Date(data.time_last_update_utc) : null;
    const updatedAt =
      parsedTime && !Number.isNaN(parsedTime.getTime())
        ? parsedTime.toISOString()
        : new Date().toISOString();

    return {
      ok: true,
      updatedAt,
      source: 'open.er-api.com',
      ratesToPkr: {
        USD: Number(pkr.toFixed(2)),
        EUR: toPkr('EUR'),
        GBP: toPkr('GBP'),
        AED: toPkr('AED'),
        SAR: toPkr('SAR'),
        CNY: toPkr('CNY'),
      },
    };
  } catch (err) {
    return {
      ok: false,
      updatedAt: null,
      source: 'open.er-api.com',
      ratesToPkr: {},
      error: err instanceof Error ? err.message : 'FX fetch failed',
    };
  }
}

async function fetchMetalSpot(symbol: 'XAU' | 'XAG'): Promise<MetalResult> {
  try {
    const res = await fetchWithTimeout(`https://api.gold-api.com/price/${symbol}`, 'application/json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { price?: number; updatedAt?: string };
    if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0) {
      throw new Error(`Invalid ${symbol} price`);
    }
    const parsedTime = data.updatedAt ? new Date(data.updatedAt) : null;
    const updatedAt =
      parsedTime && !Number.isNaN(parsedTime.getTime())
        ? parsedTime.toISOString()
        : new Date().toISOString();
    return {
      ok: true,
      updatedAt,
      source: 'api.gold-api.com',
      usdPerOz: Number(data.price.toFixed(2)),
    };
  } catch (err) {
    return {
      ok: false,
      updatedAt: null,
      source: 'api.gold-api.com',
      usdPerOz: null,
      error: err instanceof Error ? err.message : `${symbol} fetch failed`,
    };
  }
}

const RSS_FEEDS: {
  category: Exclude<NewsCategory, 'All'>;
  url: string;
  defaultSource: string;
  maxItems: number;
}[] = [
  {
    category: 'Pakistan',
    url: 'https://www.dawn.com/feeds/home',
    defaultSource: 'Dawn',
    maxItems: 8,
  },
  {
    category: 'World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    defaultSource: 'BBC World',
    maxItems: 8,
  },
  {
    category: 'Business',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    defaultSource: 'BBC Business',
    maxItems: 8,
  },
  {
    category: 'Gold & Currency',
    url: 'https://news.google.com/rss/search?q=gold+price+pakistan+OR+usd+pkr&hl=en-PK&gl=PK&ceid=PK:en',
    defaultSource: 'Google News PK',
    maxItems: 8,
  },
];

const APP_VERSION = '1.0.43';
const AUTHORIZED_EXCEL_EMAIL = 'ahmer.iqbal.khan@gmail.com';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ version: APP_VERSION });
  });

  app.get('/api/time', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const now = Date.now();
    res.json({ ok: true, nowMs: now, iso: new Date(now).toISOString() });
  });

  app.post('/api/excel/authorize', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!rawEmail || rawEmail !== AUTHORIZED_EXCEL_EMAIL) {
      res.status(403).json({
        ok: false,
        error: 'Aap ko is ki ijazat nahi hai.',
      });
      return;
    }
    res.json({ ok: true, authorized: true });
  });

  app.all(/^\/api\/.*import.*/i, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      ok: false,
      error: 'Import feature has been disabled.',
    });
  });

  app.get('/api/rates', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const [fx, gold, silver] = await Promise.all([
      fetchFxRates(),
      fetchMetalSpot('XAU'),
      fetchMetalSpot('XAG'),
    ]);
    res.json({
      fetchedAt: new Date().toISOString(),
      fx,
      gold,
      silver,
    });
  });

  app.get('/api/news', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const results = await Promise.allSettled(
      RSS_FEEDS.map(async (feed) => {
        const resp = await fetchWithTimeout(feed.url, 'application/rss+xml, application/xml, text/xml');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const xml = await resp.text();
        const items = parseRssItems(xml, feed.category, feed.defaultSource, feed.maxItems);
        if (items.length === 0) throw new Error('Empty feed');
        return { category: feed.category, items };
      }),
    );

    const collected: NewsArticle[] = [];
    const seenLinks = new Set<string>();
    const failedCategories: Exclude<NewsCategory, 'All'>[] = [];

    results.forEach((result, idx) => {
      const feed = RSS_FEEDS[idx];
      if (result.status === 'fulfilled') {
        for (const item of result.value.items) {
          if (!seenLinks.has(item.link)) {
            seenLinks.add(item.link);
            collected.push(item);
          }
        }
      } else {
        failedCategories.push(feed.category);
      }
    });

    const mixed = mixNewsArticles(collected);
    res.status(mixed.length === 0 && failedCategories.length === RSS_FEEDS.length ? 502 : 200).json({
      fetchedAt: new Date().toISOString(),
      articles: mixed,
      failedCategories,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    // AI Studio runs dev mode behind an HTTPS proxy with HMR disabled.
    // Vite 8's /@vite/client unconditionally opens a WebSocket to port 24678 in middlewareMode,
    // which fails with "WebSocket closed without opened." Serve a lightweight shim implementing
    // Vite's client exports so CSS injection and import.meta.hot calls work without WebSockets.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const styleMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = styleMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    styleMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = styleMap.get(id);
  if (style) {
    style.remove();
    styleMap.delete(id);
  }
}
export function createHotContext() {
  const hot = {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
  return hot;
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ABMS server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
