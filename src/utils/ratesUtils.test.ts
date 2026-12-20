import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyManualLocalRateOverride,
  computeLocalMetalRatesFromSpot,
  formatRateTimestamp,
  formatRelativeTime,
  mergeLiveRateCard,
  mergeRatesCacheFromApi,
  mixNewsArticles,
  parseRssItems,
  TOLA_GRAMS,
  TROY_OZ_GRAMS,
} from './ratesUtils';
import type { NewsArticle, RatesCacheState } from '../types/abms';

test('formatRateTimestamp renders PKT date and time cleanly', () => {
  // 2026-12-19T05:30:00Z = 10:30 AM PKT (UTC+5)
  const out = formatRateTimestamp('2026-12-19T05:30:00.000Z');
  assert.match(out, /19 Dec 2026, 10:30 AM/i);
});

test('formatRelativeTime returns readable relative labels', () => {
  const base = Date.parse('2026-12-19T10:00:00Z');
  assert.equal(formatRelativeTime('2026-12-19T09:59:40Z', base), 'Just now');
  assert.equal(formatRelativeTime('2026-12-19T09:45:00Z', base), '15 mins ago');
  assert.equal(formatRelativeTime('2026-12-19T08:00:00Z', base), '2 hours ago');
});

test('computeLocalMetalRatesFromSpot calculates PKR per tola and per 10g accurately', () => {
  const xau = 3600;
  const xag = 42;
  const usdPkr = 280;
  const out = computeLocalMetalRatesFromSpot(xau, xag, usdPkr);
  const expected10g = Math.round((xau / TROY_OZ_GRAMS) * 10 * usdPkr);
  const expectedTola = Math.round((xau / TROY_OZ_GRAMS) * TOLA_GRAMS * usdPkr);
  const expectedSilver = Math.round((xag / TROY_OZ_GRAMS) * TOLA_GRAMS * usdPkr);
  assert.equal(out.goldLocal10g, expected10g);
  assert.equal(out.goldLocalTola, expectedTola);
  assert.equal(out.silverLocalTola, expectedSilver);
});

test('mergeLiveRateCard preserves exact old timestamp on failure (PURANA RATE) and marks unavailable when no cache exists', () => {
  // Initial unavailable when fetch fails and no saved rate exists
  const unavail = mergeLiveRateCard({
    id: 'fx_usd_pkr',
    liveValue: null,
    liveUpdatedAt: null,
    currency: 'PKR',
    source: 'open.er-api.com',
  });
  assert.equal(unavail.status, 'unavailable');
  assert.equal(unavail.value, null);
  assert.equal(unavail.updatedAt, null);

  // Live update saves exact timestamp
  const live = mergeLiveRateCard({
    id: 'fx_usd_pkr',
    prev: unavail,
    liveValue: 278.5,
    liveUpdatedAt: '2026-12-18T11:15:00.000Z',
    currency: 'PKR',
    source: 'open.er-api.com',
  });
  assert.equal(live.status, 'live');
  assert.equal(live.value, 278.5);
  assert.equal(live.updatedAt, '2026-12-18T11:15:00.000Z');

  // Subsequent failed fetch MUST retain old timestamp & value with status 'stale'
  const stale = mergeLiveRateCard({
    id: 'fx_usd_pkr',
    prev: live,
    liveValue: null,
    liveUpdatedAt: '2026-12-19T12:00:00.000Z', // should be ignored!
    currency: 'PKR',
    source: 'open.er-api.com',
  });
  assert.equal(stale.status, 'stale');
  assert.equal(stale.value, 278.5);
  assert.equal(stale.updatedAt, '2026-12-18T11:15:00.000Z');
});

test('applyManualLocalRateOverride enforces Owner-only and preserves manual rates on live refresh', () => {
  const initial: RatesCacheState = { cards: {} };
  const staffAttempt = applyManualLocalRateOverride(
    initial,
    { role: 'Staff', name: 'Ali', email: 'ali@example.com' },
    { goldLocalTola: 380000 },
    '2026-12-19T06:00:00.000Z',
  );
  assert.equal(staffAttempt.ok, false);
  assert.equal(staffAttempt.cache.manualOverride, undefined);

  const ownerAttempt = applyManualLocalRateOverride(
    initial,
    { role: 'Owner', name: 'Ahmer Iqbal', email: 'ahmer.iqbal.khan@gmail.com' },
    { goldLocalTola: 385000, goldLocal10g: 330080, silverLocalTola: 4300 },
    '2026-12-19T06:00:00.000Z',
  );
  assert.equal(ownerAttempt.ok, true);
  assert.equal(ownerAttempt.cache.cards.gold_local_tola?.status, 'manual');
  assert.equal(ownerAttempt.cache.cards.gold_local_tola?.value, 385000);

  const merged = mergeRatesCacheFromApi(
    ownerAttempt.cache,
    {
      fx: { ok: true, updatedAt: '2026-12-19T07:00:00.000Z', ratesToPkr: { USD: 279 } },
      gold: { ok: true, updatedAt: '2026-12-19T07:00:00.000Z', usdPerOz: 3650 },
      silver: { ok: true, updatedAt: '2026-12-19T07:00:00.000Z', usdPerOz: 42 },
    },
    '2026-12-19T07:01:00.000Z',
  );
  // Manual local rate must remain intact while intl spot updates live
  assert.equal(merged.cards.gold_local_tola?.value, 385000);
  assert.equal(merged.cards.gold_local_tola?.status, 'manual');
  assert.equal(merged.cards.gold_intl_oz?.value, 3650);
  assert.equal(merged.cards.gold_intl_oz?.status, 'live');
});

test('parseRssItems extracts clean text & strips HTML, mixNewsArticles interleaves categories', () => {
  const xml = `
    <rss><channel>
      <item>
        <title><![CDATA[Gold rises in Pakistan - Dawn Business]]></title>
        <link>https://example.com/gold-1</link>
        <description><![CDATA[<p>Local sarafa <b>gold price</b> climbed today.</p>]]></description>
        <pubDate>Sat, 19 Dec 2026 06:00:00 GMT</pubDate>
      </item>
    </channel></rss>
  `;
  const parsed = parseRssItems(xml, 'Gold & Currency', 'Google News PK');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'Gold rises in Pakistan');
  assert.equal(parsed[0].source, 'Dawn Business');
  assert.equal(parsed[0].summary, 'Local sarafa gold price climbed today.');

  const mk = (id: string, category: NewsArticle['category'], ts: string): NewsArticle => ({
    id,
    title: id,
    summary: id,
    source: 'src',
    category,
    link: `https://example.com/${id}`,
    publishedAt: ts,
  });
  const mixed = mixNewsArticles([
    mk('p1', 'Pakistan', '2026-12-19T05:00:00Z'),
    mk('p2', 'Pakistan', '2026-12-19T04:00:00Z'),
    mk('w1', 'World', '2026-12-19T06:00:00Z'),
    mk('b1', 'Business', '2026-12-19T06:00:00Z'),
    mk('g1', 'Gold & Currency', '2026-12-19T06:00:00Z'),
  ]);
  assert.deepEqual(
    mixed.map((m) => m.category),
    ['Pakistan', 'Gold & Currency', 'Business', 'World', 'Pakistan'],
  );
});
