export const OWNER_EXEMPT_EMAIL = 'ahmer.iqbal.khan@gmail.com';

export const DEFAULT_MONTHLY_PRICE_PKR = 6500;
export const DEFAULT_YEARLY_PRICE_PKR = 65000;
export const TRIAL_DAYS = 7;
export const MONTHLY_DAYS = 30;
export const YEARLY_DAYS = 365;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type SubscriptionStatus = 'trial' | 'active' | 'expired' | 'blocked';
export type SubscriptionPlan = 'none' | 'monthly' | 'yearly' | 'free';
export type PendingPlanRequest = 'none' | 'monthly' | 'yearly';

export interface SubscriptionPricing {
  monthlyPricePkr: number;
  yearlyPricePkr: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface CompanySubscriptionRecord {
  workspaceId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  createdAtMs: number;
  createdAtIso: string;
  status: SubscriptionStatus;
  plan: SubscriptionPlan;
  trialStartMs: number;
  trialEndsAtMs: number;
  subscriptionStartMs?: number;
  subscriptionEndsAtMs?: number;
  isFreeForever?: boolean;
  isBlocked?: boolean;
  lastPricePaidPkr?: number;
  pendingPlan?: PendingPlanRequest;
  pendingRequestedAt?: string;
  lastServerSeenMs?: number;
  updatedAt: string;
  updatedBy?: string;
}

export type AccessState =
  | 'exempt_owner'
  | 'free_forever'
  | 'active'
  | 'trial'
  | 'expired'
  | 'blocked';

export interface SubscriptionAccessEvaluation {
  state: AccessState;
  isLocked: boolean;
  showTrialBanner: boolean;
  showReminder: boolean;
  showYearlyAd: boolean;
  daysLeft: number | null;
  expiresAtMs: number | null;
  planLabel: string;
  statusLabel: string;
  lockMessage: string;
  bannerText: string;
}

export interface YearlySavingsInfo {
  monthlyPricePkr: number;
  yearlyPricePkr: number;
  regularYearlyPkr: number;
  savingsPkr: number;
  freeMonths: number;
}

export const EXPIRED_TRIAL_MESSAGE =
  'Aap ka free trial khatam ho gaya hai, app chalane ke liye subscription lain.';
export const EXPIRED_SUBSCRIPTION_MESSAGE =
  'Aap ki subscription khatam ho gayi hai, app chalane ke liye dobara subscription lain.';
export const BLOCKED_COMPANY_MESSAGE =
  'Aap ki company ka account band kar diya gaya hai. Baraye mehrbani rabta karein.';

export function isSubscriptionExemptOwner(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_EXEMPT_EMAIL.toLowerCase();
}

export function canAccessOwnerSubscriptionPanel(email?: string | null): boolean {
  return isSubscriptionExemptOwner(email);
}

export function normalizePricing(
  raw?: Partial<SubscriptionPricing> | null,
): SubscriptionPricing {
  const monthly =
    typeof raw?.monthlyPricePkr === 'number' &&
    Number.isFinite(raw.monthlyPricePkr) &&
    raw.monthlyPricePkr > 0
      ? Math.round(raw.monthlyPricePkr)
      : DEFAULT_MONTHLY_PRICE_PKR;
  const yearly =
    typeof raw?.yearlyPricePkr === 'number' &&
    Number.isFinite(raw.yearlyPricePkr) &&
    raw.yearlyPricePkr > 0
      ? Math.round(raw.yearlyPricePkr)
      : DEFAULT_YEARLY_PRICE_PKR;
  return {
    monthlyPricePkr: monthly,
    yearlyPricePkr: yearly,
    updatedAt: raw?.updatedAt,
    updatedBy: raw?.updatedBy,
  };
}

export function computeYearlySavings(
  pricing: Pick<SubscriptionPricing, 'monthlyPricePkr' | 'yearlyPricePkr'>,
): YearlySavingsInfo {
  const monthly = Math.max(0, Math.round(Number(pricing.monthlyPricePkr) || 0));
  const yearly = Math.max(0, Math.round(Number(pricing.yearlyPricePkr) || 0));
  const regularYearly = monthly * 12;
  const savings = Math.max(0, regularYearly - yearly);
  const freeMonths =
    monthly > 0 ? Math.round((savings / monthly) * 10) / 10 : 0;
  return {
    monthlyPricePkr: monthly,
    yearlyPricePkr: yearly,
    regularYearlyPkr: regularYearly,
    savingsPkr: savings,
    freeMonths,
  };
}

export function formatSubscriptionPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-US')}`;
}

export function formatShortDateFromMs(ms?: number | null): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '—';
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

/**
 * Monotonic anti-tampering clock:
 * Even if the user sets their phone/computer date backwards,
 * effective time never goes below the server time or the highest previously observed server timestamp.
 */
export function resolveEffectiveNowMs(params: {
  serverNowMs?: number | null;
  lastServerSeenMs?: number | null;
  localNowMs?: number | null;
}): number {
  const candidates = [
    params.serverNowMs,
    params.lastServerSeenMs,
    params.localNowMs,
  ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (candidates.length === 0) return Date.now();
  return Math.max(...candidates);
}

/**
 * Creates a fresh 7-day free trial starting from authoritative server time `nowMs`.
 * Used both for newly signed-up accounts and for existing accounts that don't yet have a trial record.
 */
export function createInitialTrialRecord(params: {
  workspaceId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  nowMs: number;
}): CompanySubscriptionRecord {
  const nowMs = Math.round(params.nowMs);
  const iso = new Date(nowMs).toISOString();
  return {
    workspaceId: params.workspaceId,
    companyName: params.companyName.trim() || params.ownerName.trim() || 'Shop',
    ownerName: params.ownerName.trim() || 'Owner',
    ownerEmail: params.ownerEmail.trim().toLowerCase(),
    ownerPhone: (params.ownerPhone || '').trim(),
    createdAtMs: nowMs,
    createdAtIso: iso,
    status: 'trial',
    plan: 'none',
    trialStartMs: nowMs,
    trialEndsAtMs: nowMs + TRIAL_DAYS * MS_PER_DAY,
    isFreeForever: false,
    isBlocked: false,
    pendingPlan: 'none',
    lastServerSeenMs: nowMs,
    updatedAt: iso,
  };
}

export function getPlanDisplayLabel(
  record: Pick<CompanySubscriptionRecord, 'plan' | 'isFreeForever' | 'lastPricePaidPkr'>,
  pricing?: SubscriptionPricing,
): string {
  const prices = normalizePricing(pricing);
  if (record.isFreeForever || record.plan === 'free') return 'Free (Unlimited)';
  if (record.plan === 'yearly') {
    const p = record.lastPricePaidPkr || prices.yearlyPricePkr;
    return `Yearly (${formatSubscriptionPkr(p)})`;
  }
  if (record.plan === 'monthly') {
    const p = record.lastPricePaidPkr || prices.monthlyPricePkr;
    return `Monthly (${formatSubscriptionPkr(p)})`;
  }
  return 'Free Trial';
}

export function evaluateSubscriptionAccess(
  record: CompanySubscriptionRecord | null | undefined,
  nowMs: number,
  userEmail?: string | null,
  pricing?: SubscriptionPricing,
): SubscriptionAccessEvaluation {
  if (isSubscriptionExemptOwner(userEmail)) {
    return {
      state: 'exempt_owner',
      isLocked: false,
      showTrialBanner: false,
      showReminder: false,
      showYearlyAd: false,
      daysLeft: null,
      expiresAtMs: null,
      planLabel: 'Owner (Always Free)',
      statusLabel: 'Always Free',
      lockMessage: '',
      bannerText: '',
    };
  }

  if (!record) {
    // Still hydrating / initializing trial — never lock out unexpectedly
    return {
      state: 'trial',
      isLocked: false,
      showTrialBanner: true,
      showReminder: false,
      showYearlyAd: true,
      daysLeft: TRIAL_DAYS,
      expiresAtMs: nowMs + TRIAL_DAYS * MS_PER_DAY,
      planLabel: 'Free Trial',
      statusLabel: 'Free Trial',
      lockMessage: '',
      bannerText: `Free Trial: ${TRIAL_DAYS} din baqi`,
    };
  }

  const effectiveNow = resolveEffectiveNowMs({
    serverNowMs: nowMs,
    lastServerSeenMs: record.lastServerSeenMs,
  });

  if (record.isBlocked || record.status === 'blocked') {
    return {
      state: 'blocked',
      isLocked: true,
      showTrialBanner: false,
      showReminder: false,
      showYearlyAd: false,
      daysLeft: 0,
      expiresAtMs: null,
      planLabel: getPlanDisplayLabel(record, pricing),
      statusLabel: 'Blocked',
      lockMessage: BLOCKED_COMPANY_MESSAGE,
      bannerText: '',
    };
  }

  if (record.isFreeForever || record.plan === 'free') {
    return {
      state: 'free_forever',
      isLocked: false,
      showTrialBanner: false,
      showReminder: false,
      showYearlyAd: false,
      daysLeft: null,
      expiresAtMs: null,
      planLabel: 'Free (Unlimited)',
      statusLabel: 'Free Forever',
      lockMessage: '',
      bannerText: '',
    };
  }

  if (
    record.status === 'active' &&
    typeof record.subscriptionEndsAtMs === 'number' &&
    record.subscriptionEndsAtMs > effectiveNow
  ) {
    const daysLeft = Math.max(
      1,
      Math.ceil((record.subscriptionEndsAtMs - effectiveNow) / MS_PER_DAY),
    );
    return {
      state: 'active',
      isLocked: false,
      showTrialBanner: false,
      showReminder: false,
      showYearlyAd: false, // Ad stops completely once subscribed!
      daysLeft,
      expiresAtMs: record.subscriptionEndsAtMs,
      planLabel: getPlanDisplayLabel(record, pricing),
      statusLabel: 'Subscription Active',
      lockMessage: '',
      bannerText: '',
    };
  }

  if (
    record.status === 'trial' &&
    typeof record.trialEndsAtMs === 'number' &&
    record.trialEndsAtMs > effectiveNow
  ) {
    const daysLeft = Math.max(
      1,
      Math.ceil((record.trialEndsAtMs - effectiveNow) / MS_PER_DAY),
    );
    const showReminder = daysLeft <= 2;
    const bannerText = showReminder
      ? `Free Trial: Sirf ${daysLeft} din baqi! Trial khatam honay wala hai.`
      : `Free Trial: ${daysLeft} din baqi`;
    return {
      state: 'trial',
      isLocked: false,
      showTrialBanner: true,
      showReminder,
      showYearlyAd: true,
      daysLeft,
      expiresAtMs: record.trialEndsAtMs,
      planLabel: 'Free Trial',
      statusLabel: 'Free Trial',
      lockMessage: '',
      bannerText,
    };
  }

  // Expired (either trial ended or paid plan expired)
  const hadPaidPlan =
    record.plan === 'monthly' ||
    record.plan === 'yearly' ||
    Boolean(record.subscriptionEndsAtMs);
  return {
    state: 'expired',
    isLocked: true,
    showTrialBanner: false,
    showReminder: false,
    showYearlyAd: false,
    daysLeft: 0,
    expiresAtMs: hadPaidPlan
      ? record.subscriptionEndsAtMs || record.trialEndsAtMs
      : record.trialEndsAtMs,
    planLabel: getPlanDisplayLabel(record, pricing),
    statusLabel: 'Expired',
    lockMessage: hadPaidPlan ? EXPIRED_SUBSCRIPTION_MESSAGE : EXPIRED_TRIAL_MESSAGE,
    bannerText: '',
  };
}

export function extendTrialDays(
  record: CompanySubscriptionRecord,
  extraDays: number,
  nowMs: number,
  updatedBy: string,
): CompanySubscriptionRecord {
  const days = Math.max(1, Math.round(extraDays));
  const base = Math.max(nowMs, record.trialEndsAtMs || 0);
  const nextEnd = base + days * MS_PER_DAY;
  return {
    ...record,
    status: 'trial',
    plan: record.plan === 'free' ? 'none' : record.plan,
    isFreeForever: false,
    isBlocked: false,
    trialEndsAtMs: nextEnd,
    lastServerSeenMs: Math.max(nowMs, record.lastServerSeenMs || 0),
    updatedAt: new Date(nowMs).toISOString(),
    updatedBy,
  };
}

export function activateSubscriptionPlan(
  record: CompanySubscriptionRecord,
  plan: 'monthly' | 'yearly',
  pricing: SubscriptionPricing,
  nowMs: number,
  updatedBy: string,
): CompanySubscriptionRecord {
  const normalized = normalizePricing(pricing);
  const durationDays = plan === 'yearly' ? YEARLY_DAYS : MONTHLY_DAYS;
  const pricePaid =
    plan === 'yearly' ? normalized.yearlyPricePkr : normalized.monthlyPricePkr;
  const base =
    record.status === 'active' &&
    record.subscriptionEndsAtMs &&
    record.subscriptionEndsAtMs > nowMs
      ? record.subscriptionEndsAtMs
      : nowMs;
  const endsAtMs = base + durationDays * MS_PER_DAY;
  return {
    ...record,
    status: 'active',
    plan,
    isFreeForever: false,
    isBlocked: false,
    subscriptionStartMs: nowMs,
    subscriptionEndsAtMs: endsAtMs,
    lastPricePaidPkr: pricePaid,
    pendingPlan: 'none',
    pendingRequestedAt: '',
    lastServerSeenMs: Math.max(nowMs, record.lastServerSeenMs || 0),
    updatedAt: new Date(nowMs).toISOString(),
    updatedBy,
  };
}

export function markCompanyFree(
  record: CompanySubscriptionRecord,
  isFree: boolean,
  nowMs: number,
  updatedBy: string,
): CompanySubscriptionRecord {
  return {
    ...record,
    isFreeForever: isFree,
    isBlocked: false,
    status: isFree
      ? 'active'
      : record.subscriptionEndsAtMs && record.subscriptionEndsAtMs > nowMs
      ? 'active'
      : record.trialEndsAtMs > nowMs
      ? 'trial'
      : 'expired',
    plan: isFree
      ? 'free'
      : record.plan === 'free'
      ? 'none'
      : record.plan,
    lastServerSeenMs: Math.max(nowMs, record.lastServerSeenMs || 0),
    updatedAt: new Date(nowMs).toISOString(),
    updatedBy,
  };
}

export function setCompanyBlocked(
  record: CompanySubscriptionRecord,
  blocked: boolean,
  nowMs: number,
  updatedBy: string,
): CompanySubscriptionRecord {
  const nextStatus: SubscriptionStatus = blocked
    ? 'blocked'
    : record.isFreeForever || record.plan === 'free'
    ? 'active'
    : record.subscriptionEndsAtMs && record.subscriptionEndsAtMs > nowMs
    ? 'active'
    : record.trialEndsAtMs > nowMs
    ? 'trial'
    : 'expired';
  return {
    ...record,
    isBlocked: blocked,
    status: nextStatus,
    lastServerSeenMs: Math.max(nowMs, record.lastServerSeenMs || 0),
    updatedAt: new Date(nowMs).toISOString(),
    updatedBy,
  };
}

export interface SubscriptionSummary {
  total: number;
  trial: number;
  active: number;
  expired: number;
  blocked: number;
  pendingRequests: number;
}

export function summarizeSubscriptions(
  records: CompanySubscriptionRecord[],
  nowMs: number,
): SubscriptionSummary {
  let trial = 0;
  let active = 0;
  let expired = 0;
  let blocked = 0;
  let pendingRequests = 0;
  for (const r of records) {
    if (isSubscriptionExemptOwner(r.ownerEmail)) continue;
    const ev = evaluateSubscriptionAccess(r, nowMs, r.ownerEmail);
    if (ev.state === 'blocked') blocked += 1;
    else if (ev.state === 'active' || ev.state === 'free_forever') active += 1;
    else if (ev.state === 'trial') trial += 1;
    else expired += 1;
    if (r.pendingPlan === 'monthly' || r.pendingPlan === 'yearly') {
      pendingRequests += 1;
    }
  }
  return {
    total: trial + active + expired + blocked,
    trial,
    active,
    expired,
    blocked,
    pendingRequests,
  };
}

/**
 * Determines whether a logged database action represents a real user transaction / entry save
 * that should trigger the Yearly Plan offer ad for Free Trial users.
 */
export function shouldTriggerAdForAuditAction(auditAction?: string | null): boolean {
  if (!auditAction) return false;
  const a = auditAction.trim().toLowerCase();
  if (!a) return false;
  // Never trigger on system repairs, auth, settings, downloads, or metadata updates
  if (
    a.startsWith('google sign-in') ||
    a.startsWith('owner sign-in') ||
    a.startsWith('removed misplaced') ||
    a.startsWith('n.a gems ') ||
    a.startsWith('downloaded ') ||
    a.startsWith('emergency backup') ||
    a.includes('subscription') ||
    a.includes('settings') ||
    a.includes('permission') ||
    a.includes('backup')
  ) {
    return false;
  }
  const transactionKeywords = [
    'purchase',
    'sale',
    'cash sale',
    'invoice',
    'receiving',
    'vendor payment',
    'expense',
    'return',
    'carry',
    'shipment',
    'production',
    'damage',
    'adjustment',
    'excel import',
    'added item',
    'added party',
    'added task',
    'entry',
    'order',
  ];
  return transactionKeywords.some((kw) => a.includes(kw));
}
