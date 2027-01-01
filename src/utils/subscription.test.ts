import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_MONTHLY_PRICE_PKR,
  DEFAULT_YEARLY_PRICE_PKR,
  EXPIRED_TRIAL_MESSAGE,
  MS_PER_DAY,
  TRIAL_DAYS,
  activateSubscriptionPlan,
  canAccessOwnerSubscriptionPanel,
  computeYearlySavings,
  createInitialTrialRecord,
  evaluateSubscriptionAccess,
  extendTrialDays,
  isSubscriptionExemptOwner,
  markCompanyFree,
  resolveEffectiveNowMs,
  setCompanyBlocked,
  shouldTriggerAdForAuditAction,
  summarizeSubscriptions,
} from './subscription';

const BASE_NOW = Date.UTC(2026, 11, 31, 10, 0, 0);

test('New and existing accounts get a 7-day free trial starting from server now', () => {
  const trial = createInitialTrialRecord({
    workspaceId: 'ws_shop1',
    companyName: 'Al-Noor Gems',
    ownerName: 'Bilal',
    ownerEmail: 'bilal@example.com',
    ownerPhone: '0300-1112223',
    nowMs: BASE_NOW,
  });

  assert.equal(trial.status, 'trial');
  assert.equal(trial.plan, 'none');
  assert.equal(trial.trialEndsAtMs - trial.trialStartMs, TRIAL_DAYS * MS_PER_DAY);

  const ev = evaluateSubscriptionAccess(trial, BASE_NOW, 'bilal@example.com');
  assert.equal(ev.state, 'trial');
  assert.equal(ev.isLocked, false);
  assert.equal(ev.showTrialBanner, true);
  assert.equal(ev.showReminder, false);
  assert.equal(ev.showYearlyAd, true);
  assert.equal(ev.daysLeft, 7);
});

test('Last 2 days of trial show urgent reminder while keeping app unlocked', () => {
  const trial = createInitialTrialRecord({
    workspaceId: 'ws_shop2',
    companyName: 'Karachi Stones',
    ownerName: 'Usman',
    ownerEmail: 'usman@example.com',
    nowMs: BASE_NOW,
  });

  const day6 = BASE_NOW + 5.2 * MS_PER_DAY;
  const ev = evaluateSubscriptionAccess(trial, day6, 'usman@example.com');
  assert.equal(ev.state, 'trial');
  assert.equal(ev.isLocked, false);
  assert.equal(ev.daysLeft, 2);
  assert.equal(ev.showReminder, true);
  assert.equal(ev.showYearlyAd, true);
  assert.match(ev.bannerText, /Sirf 2 din baqi/);
});

test('Rolling device clock backwards CANNOT extend an expired trial', () => {
  const trial = createInitialTrialRecord({
    workspaceId: 'ws_shop3',
    companyName: 'Lahore Gems',
    ownerName: 'Imran',
    ownerEmail: 'imran@example.com',
    nowMs: BASE_NOW,
  });

  const day9ServerMs = BASE_NOW + 9 * MS_PER_DAY;
  const rolledBackDeviceMs = BASE_NOW - 30 * MS_PER_DAY;
  const effectiveNow = resolveEffectiveNowMs({
    serverNowMs: day9ServerMs,
    lastServerSeenMs: day9ServerMs,
    localNowMs: rolledBackDeviceMs,
  });
  assert.equal(effectiveNow, day9ServerMs);

  const ev = evaluateSubscriptionAccess(trial, effectiveNow, 'imran@example.com');
  assert.equal(ev.state, 'expired');
  assert.equal(ev.isLocked, true);
  assert.equal(ev.showYearlyAd, false);
  assert.equal(ev.lockMessage, EXPIRED_TRIAL_MESSAGE);

  // Even offline with rolled-back phone clock, lastServerSeenMs blocks tampering
  const offlineEffective = resolveEffectiveNowMs({
    serverNowMs: null,
    lastServerSeenMs: day9ServerMs,
    localNowMs: rolledBackDeviceMs,
  });
  assert.equal(offlineEffective, day9ServerMs);
});

test('Default pricing and dynamic savings show 2 Month Free & Rs. 13,000 ki bachat', () => {
  const savings = computeYearlySavings({
    monthlyPricePkr: DEFAULT_MONTHLY_PRICE_PKR,
    yearlyPricePkr: DEFAULT_YEARLY_PRICE_PKR,
  });
  assert.equal(savings.monthlyPricePkr, 6500);
  assert.equal(savings.yearlyPricePkr, 65000);
  assert.equal(savings.regularYearlyPkr, 78000);
  assert.equal(savings.savingsPkr, 13000);
  assert.equal(savings.freeMonths, 2);

  // Editable pricing recalculates cleanly
  const custom = computeYearlySavings({ monthlyPricePkr: 8000, yearlyPricePkr: 80000 });
  assert.equal(custom.savingsPkr, 16000);
  assert.equal(custom.freeMonths, 2);
});

test('Subscribing Monthly (30d) or Yearly (365d) stops Yearly ad completely and shares across staff', () => {
  const pricing = { monthlyPricePkr: 6500, yearlyPricePkr: 65000 };
  const trial = createInitialTrialRecord({
    workspaceId: 'ws_shop4',
    companyName: 'Multan Jewels',
    ownerName: 'Hassan',
    ownerEmail: 'hassan@example.com',
    nowMs: BASE_NOW,
  });

  // Activate Monthly
  const monthly = activateSubscriptionPlan(trial, 'monthly', pricing, BASE_NOW, 'ahmer.iqbal.khan@gmail.com');
  assert.equal(monthly.status, 'active');
  assert.equal(monthly.plan, 'monthly');
  assert.equal(monthly.lastPricePaidPkr, 6500);
  assert.equal(monthly.subscriptionEndsAtMs! - BASE_NOW, 30 * MS_PER_DAY);

  // Both company owner AND staff inherit the active subscription — ad is OFF!
  const staffEval = evaluateSubscriptionAccess(monthly, BASE_NOW + 5 * MS_PER_DAY, 'staff@example.com', pricing);
  assert.equal(staffEval.state, 'active');
  assert.equal(staffEval.isLocked, false);
  assert.equal(staffEval.showYearlyAd, false);
  assert.equal(staffEval.showTrialBanner, false);

  // Expired after 30 days locks app again
  const monthlyExpired = evaluateSubscriptionAccess(monthly, BASE_NOW + 31 * MS_PER_DAY, 'hassan@example.com', pricing);
  assert.equal(monthlyExpired.state, 'expired');
  assert.equal(monthlyExpired.isLocked, true);

  // Activate Yearly (365 days)
  const yearly = activateSubscriptionPlan(trial, 'yearly', pricing, BASE_NOW, 'ahmer.iqbal.khan@gmail.com');
  assert.equal(yearly.plan, 'yearly');
  assert.equal(yearly.lastPricePaidPkr, 65000);
  assert.equal(yearly.subscriptionEndsAtMs! - BASE_NOW, 365 * MS_PER_DAY);
  const yearlyEval = evaluateSubscriptionAccess(yearly, BASE_NOW + 200 * MS_PER_DAY, 'hassan@example.com', pricing);
  assert.equal(yearlyEval.state, 'active');
  assert.equal(yearlyEval.showYearlyAd, false);
  assert.equal(yearlyEval.isLocked, false);
});

test('Owner email ahmer.iqbal.khan@gmail.com (case-insensitive) is always free, no trial, no ad, exclusive panel access', () => {
  assert.equal(isSubscriptionExemptOwner('Ahmer.Iqbal.Khan@Gmail.com'), true);
  assert.equal(canAccessOwnerSubscriptionPanel('AHMER.IQBAL.KHAN@GMAIL.COM'), true);
  assert.equal(canAccessOwnerSubscriptionPanel('otherowner@example.com'), false);
  assert.equal(canAccessOwnerSubscriptionPanel('admin@example.com'), false);

  const expiredRecord = {
    ...createInitialTrialRecord({
      workspaceId: 'na_gems',
      companyName: 'N.A Gems',
      ownerName: 'Ahmer',
      ownerEmail: 'ahmer.iqbal.khan@gmail.com',
      nowMs: BASE_NOW - 100 * MS_PER_DAY,
    }),
    isBlocked: true,
  };
  const ownerEval = evaluateSubscriptionAccess(
    expiredRecord,
    BASE_NOW,
    'Ahmer.Iqbal.Khan@Gmail.com',
  );
  assert.equal(ownerEval.state, 'exempt_owner');
  assert.equal(ownerEval.isLocked, false);
  assert.equal(ownerEval.showTrialBanner, false);
  assert.equal(ownerEval.showYearlyAd, false);
});

test('Owner panel actions: extend trial, mark free, block/unblock, and KPI summary counts', () => {
  const pricing = { monthlyPricePkr: 6500, yearlyPricePkr: 65000 };
  const c1 = createInitialTrialRecord({
    workspaceId: 'ws_1',
    companyName: 'Shop 1',
    ownerName: 'A',
    ownerEmail: 'a@example.com',
    nowMs: BASE_NOW,
  });
  const c2 = activateSubscriptionPlan(
    createInitialTrialRecord({
      workspaceId: 'ws_2',
      companyName: 'Shop 2',
      ownerName: 'B',
      ownerEmail: 'b@example.com',
      nowMs: BASE_NOW,
    }),
    'yearly',
    pricing,
    BASE_NOW,
    'ahmer.iqbal.khan@gmail.com',
  );
  const c3 = createInitialTrialRecord({
    workspaceId: 'ws_3',
    companyName: 'Shop 3',
    ownerName: 'C',
    ownerEmail: 'c@example.com',
    nowMs: BASE_NOW - 10 * MS_PER_DAY,
  });
  const c4 = setCompanyBlocked(
    createInitialTrialRecord({
      workspaceId: 'ws_4',
      companyName: 'Shop 4',
      ownerName: 'D',
      ownerEmail: 'd@example.com',
      nowMs: BASE_NOW,
    }),
    true,
    BASE_NOW,
    'ahmer.iqbal.khan@gmail.com',
  );

  const summary = summarizeSubscriptions([c1, c2, c3, c4], BASE_NOW);
  assert.deepEqual(summary, {
    total: 4,
    trial: 1,
    active: 1,
    expired: 1,
    blocked: 1,
    pendingRequests: 0,
  });

  const extended = extendTrialDays(c3, 7, BASE_NOW, 'ahmer.iqbal.khan@gmail.com');
  assert.equal(evaluateSubscriptionAccess(extended, BASE_NOW, 'c@example.com').state, 'trial');

  const freed = markCompanyFree(c3, true, BASE_NOW, 'ahmer.iqbal.khan@gmail.com');
  assert.equal(evaluateSubscriptionAccess(freed, BASE_NOW, 'c@example.com').state, 'free_forever');
  assert.equal(evaluateSubscriptionAccess(freed, BASE_NOW, 'c@example.com').showYearlyAd, false);

  const unblocked = setCompanyBlocked(c4, false, BASE_NOW, 'ahmer.iqbal.khan@gmail.com');
  assert.equal(evaluateSubscriptionAccess(unblocked, BASE_NOW, 'd@example.com').isLocked, false);
});

test('Yearly ad triggers after real transactions and skips background/system/download actions', () => {
  assert.equal(shouldTriggerAdForAuditAction('Purchase saved: NA-501 (CZ, Qty 1000)'), true);
  assert.equal(shouldTriggerAdForAuditAction('Sale Invoice Created: NA-1216'), true);
  assert.equal(shouldTriggerAdForAuditAction('Cash sale added: Rs 5,000'), true);
  assert.equal(shouldTriggerAdForAuditAction('Expense added: Chai'), true);
  assert.equal(shouldTriggerAdForAuditAction('Production me gaya: PR-1'), true);
  assert.equal(shouldTriggerAdForAuditAction('Google Sign-In: Bilal (Owner)'), false);
  assert.equal(shouldTriggerAdForAuditAction('Downloaded Excel Workbook'), false);
  assert.equal(shouldTriggerAdForAuditAction('Removed misplaced courier charges from Paid'), false);
  assert.equal(shouldTriggerAdForAuditAction('Updated settings'), false);
});
