import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db as firestoreDb, isFirebaseConfigured } from '../config/firebaseConfig';
import {
  DEFAULT_MONTHLY_PRICE_PKR,
  DEFAULT_YEARLY_PRICE_PKR,
  canAccessOwnerSubscriptionPanel,
  createInitialTrialRecord,
  isSubscriptionExemptOwner,
  normalizePricing,
  resolveEffectiveNowMs,
  type CompanySubscriptionRecord,
  type PendingPlanRequest,
  type SubscriptionPricing,
} from '../utils/subscription';

const PRICING_CACHE_KEY = 'abms_subscription_pricing_v1';
const SUB_CACHE_PREFIX = 'abms_subscription_record_v1_';
const LAST_SERVER_TIME_KEY = 'abms_last_server_time_ms_v1';

function readCachedServerTimeMs(): number {
  try {
    const raw = localStorage.getItem(LAST_SERVER_TIME_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function saveCachedServerTimeMs(ms: number): void {
  if (!Number.isFinite(ms) || ms <= 0) return;
  try {
    const prev = readCachedServerTimeMs();
    localStorage.setItem(LAST_SERVER_TIME_KEY, String(Math.max(prev, Math.round(ms))));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchAuthoritativeNowMs(): Promise<number> {
  const cached = readCachedServerTimeMs();
  try {
    const res = await fetch(`/api/time?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (res.ok) {
      const data = (await res.json()) as { nowMs?: number };
      if (typeof data?.nowMs === 'number' && Number.isFinite(data.nowMs) && data.nowMs > 0) {
        const effective = Math.max(data.nowMs, cached);
        saveCachedServerTimeMs(effective);
        return effective;
      }
    }
  } catch {
    // Offline fallback uses monotonic cached server time
  }
  const fallback = resolveEffectiveNowMs({
    lastServerSeenMs: cached,
    localNowMs: Date.now(),
  });
  saveCachedServerTimeMs(fallback);
  return fallback;
}

export function readCachedPricing(): SubscriptionPricing {
  try {
    const raw = localStorage.getItem(PRICING_CACHE_KEY);
    if (!raw) {
      return {
        monthlyPricePkr: DEFAULT_MONTHLY_PRICE_PKR,
        yearlyPricePkr: DEFAULT_YEARLY_PRICE_PKR,
      };
    }
    return normalizePricing(JSON.parse(raw) as Partial<SubscriptionPricing>);
  } catch {
    return {
      monthlyPricePkr: DEFAULT_MONTHLY_PRICE_PKR,
      yearlyPricePkr: DEFAULT_YEARLY_PRICE_PKR,
    };
  }
}

function saveCachedPricing(pricing: SubscriptionPricing): void {
  try {
    localStorage.setItem(PRICING_CACHE_KEY, JSON.stringify(pricing));
  } catch {
    // Ignore
  }
}

export function readCachedSubscription(workspaceId: string): CompanySubscriptionRecord | null {
  try {
    const raw = localStorage.getItem(`${SUB_CACHE_PREFIX}${workspaceId}`);
    if (!raw) return null;
    return JSON.parse(raw) as CompanySubscriptionRecord;
  } catch {
    return null;
  }
}

function saveCachedSubscription(record: CompanySubscriptionRecord): void {
  try {
    localStorage.setItem(
      `${SUB_CACHE_PREFIX}${record.workspaceId}`,
      JSON.stringify(record),
    );
    if (record.lastServerSeenMs) saveCachedServerTimeMs(record.lastServerSeenMs);
  } catch {
    // Ignore
  }
}

export async function fetchSubscriptionPricing(): Promise<SubscriptionPricing> {
  const cached = readCachedPricing();
  if (!isFirebaseConfigured || !firestoreDb || !auth?.currentUser) return cached;
  try {
    const snap = await getDoc(doc(firestoreDb, 'appConfig', 'subscription'));
    if (snap.exists()) {
      const normalized = normalizePricing(snap.data() as Partial<SubscriptionPricing>);
      saveCachedPricing(normalized);
      return normalized;
    }
  } catch {
    // Fallback to cached/defaults
  }
  return cached;
}

export async function saveSubscriptionPricing(
  pricing: SubscriptionPricing,
  actorEmail: string,
): Promise<{ ok: boolean; pricing: SubscriptionPricing; error?: string }> {
  if (!canAccessOwnerSubscriptionPanel(actorEmail)) {
    return {
      ok: false,
      pricing: readCachedPricing(),
      error: 'Aap ko is ki ijazat nahi hai.',
    };
  }
  const normalized = normalizePricing({
    monthlyPricePkr: pricing.monthlyPricePkr,
    yearlyPricePkr: pricing.yearlyPricePkr,
    updatedAt: new Date().toISOString(),
    updatedBy: actorEmail.trim().toLowerCase(),
  });
  saveCachedPricing(normalized);
  if (isFirebaseConfigured && firestoreDb && auth?.currentUser) {
    try {
      await setDoc(doc(firestoreDb, 'appConfig', 'subscription'), normalized, {
        merge: true,
      });
    } catch (err) {
      return {
        ok: false,
        pricing: normalized,
        error: err instanceof Error ? err.message : 'Could not save pricing to cloud.',
      };
    }
  }
  return { ok: true, pricing: normalized };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function ensureCompanySubscription(params: {
  workspaceId: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone?: string;
  isWorkspaceOwnerRole: boolean;
  nowMs: number;
}): Promise<CompanySubscriptionRecord | null> {
  const { workspaceId, ownerEmail, nowMs } = params;
  if (!workspaceId || isSubscriptionExemptOwner(ownerEmail)) return null;

  const cached = readCachedSubscription(workspaceId);
  if (!isFirebaseConfigured || !firestoreDb || !auth?.currentUser) {
    if (cached) {
      const updated: CompanySubscriptionRecord = {
        ...cached,
        lastServerSeenMs: Math.max(nowMs, cached.lastServerSeenMs || 0),
      };
      saveCachedSubscription(updated);
      return updated;
    }
    if (!params.isWorkspaceOwnerRole) return null;
    const created = createInitialTrialRecord(params);
    saveCachedSubscription(created);
    return created;
  }

  try {
    const ref = doc(firestoreDb, 'subscriptions', workspaceId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as CompanySubscriptionRecord;
      const merged: CompanySubscriptionRecord = {
        ...data,
        workspaceId: data.workspaceId || workspaceId,
        lastServerSeenMs: Math.max(nowMs, data.lastServerSeenMs || 0),
      };
      saveCachedSubscription(merged);
      // Only company owner can update display metadata & monotonic lastServerSeenMs
      if (params.isWorkspaceOwnerRole) {
        const nextCompanyName = params.companyName.trim() || merged.companyName;
        const nextOwnerName = params.ownerName.trim() || merged.ownerName;
        const nextOwnerPhone = (params.ownerPhone || '').trim() || merged.ownerPhone;
        const needsUpdate =
          nextCompanyName !== merged.companyName ||
          nextOwnerName !== merged.ownerName ||
          nextOwnerPhone !== merged.ownerPhone ||
          (merged.lastServerSeenMs || 0) > (data.lastServerSeenMs || 0) + 60000;
        if (needsUpdate) {
          await updateDoc(ref, {
            companyName: nextCompanyName,
            ownerName: nextOwnerName,
            ownerPhone: nextOwnerPhone,
            lastServerSeenMs: merged.lastServerSeenMs,
            updatedAt: new Date(nowMs).toISOString(),
          }).catch(() => {});
        }
      }
      return merged;
    }

    // No subscription record yet — existing or brand-new user gets 7 days free trial starting from server NOW!
    if (params.isWorkspaceOwnerRole) {
      const initial = createInitialTrialRecord(params);
      await setDoc(ref, stripUndefined(initial as unknown as Record<string, unknown>));
      saveCachedSubscription(initial);
      return initial;
    }
    return cached;
  } catch {
    if (cached) return cached;
    if (params.isWorkspaceOwnerRole) {
      const fallback = createInitialTrialRecord(params);
      saveCachedSubscription(fallback);
      return fallback;
    }
    return null;
  }
}

export async function submitSubscriptionPlanRequest(params: {
  workspaceId: string;
  plan: Exclude<PendingPlanRequest, 'none'>;
  nowMs: number;
}): Promise<{ ok: boolean; record?: CompanySubscriptionRecord; error?: string }> {
  const cached = readCachedSubscription(params.workspaceId);
  const iso = new Date(params.nowMs).toISOString();
  if (cached) {
    const nextLocal: CompanySubscriptionRecord = {
      ...cached,
      pendingPlan: params.plan,
      pendingRequestedAt: iso,
      lastServerSeenMs: Math.max(params.nowMs, cached.lastServerSeenMs || 0),
      updatedAt: iso,
    };
    saveCachedSubscription(nextLocal);
  }
  if (!isFirebaseConfigured || !firestoreDb || !auth?.currentUser) {
    return {
      ok: true,
      record: readCachedSubscription(params.workspaceId) || undefined,
    };
  }
  try {
    const ref = doc(firestoreDb, 'subscriptions', params.workspaceId);
    await updateDoc(ref, {
      pendingPlan: params.plan,
      pendingRequestedAt: iso,
      lastServerSeenMs: Math.max(params.nowMs, cached?.lastServerSeenMs || 0),
      updatedAt: iso,
    });
    const updatedSnap = await getDoc(ref);
    if (updatedSnap.exists()) {
      const rec = updatedSnap.data() as CompanySubscriptionRecord;
      saveCachedSubscription(rec);
      return { ok: true, record: rec };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Request send nahi ho saki.',
    };
  }
}

export async function fetchAllCompanySubscriptions(
  actorEmail: string,
): Promise<{ ok: boolean; records: CompanySubscriptionRecord[]; error?: string }> {
  if (!canAccessOwnerSubscriptionPanel(actorEmail)) {
    return { ok: false, records: [], error: 'Aap ko is ki ijazat nahi hai.' };
  }
  if (!isFirebaseConfigured || !firestoreDb || !auth?.currentUser) {
    return { ok: true, records: [] };
  }
  try {
    const snap = await getDocs(collection(firestoreDb, 'subscriptions'));
    const list: CompanySubscriptionRecord[] = [];
    snap.forEach((d) => {
      const data = d.data() as CompanySubscriptionRecord;
      if (data && data.workspaceId && !isSubscriptionExemptOwner(data.ownerEmail)) {
        list.push(data);
      }
    });
    list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    return { ok: true, records: list };
  } catch (err) {
    return {
      ok: false,
      records: [],
      error: err instanceof Error ? err.message : 'Companies list load nahi ho saki.',
    };
  }
}

export async function ownerSaveCompanySubscription(
  record: CompanySubscriptionRecord,
  actorEmail: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!canAccessOwnerSubscriptionPanel(actorEmail)) {
    return { ok: false, error: 'Aap ko is ki ijazat nahi hai.' };
  }
  saveCachedSubscription(record);
  if (!isFirebaseConfigured || !firestoreDb || !auth?.currentUser) {
    return { ok: true };
  }
  try {
    await setDoc(
      doc(firestoreDb, 'subscriptions', record.workspaceId),
      stripUndefined(record as unknown as Record<string, unknown>),
      { merge: true },
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Subscription save nahi ho saki.',
    };
  }
}
