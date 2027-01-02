import type { ScreenId } from '../types/abms';

export function getQuickNavStorageKey(workspaceId: string, userId: string): string {
  const ws = (workspaceId || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const u = (userId || 'anon').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `abms_quick_nav_v1_${ws}_${u}`;
}

export function loadQuickNavOrder(
  workspaceId: string,
  userId: string,
  allowedIds: readonly ScreenId[],
): ScreenId[] {
  const allowedSet = new Set(allowedIds);
  try {
    const raw = localStorage.getItem(getQuickNavStorageKey(workspaceId, userId));
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const filtered = Array.from(
          new Set(parsed.filter((id): id is ScreenId => typeof id === 'string' && allowedSet.has(id as ScreenId))),
        );
        if (filtered.length > 0) return filtered;
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...allowedIds];
}

export function saveQuickNavOrder(
  workspaceId: string,
  userId: string,
  order: readonly ScreenId[],
  allowedIds: readonly ScreenId[],
): ScreenId[] {
  const allowedSet = new Set(allowedIds);
  const sanitized = Array.from(new Set(order.filter((id) => allowedSet.has(id))));
  try {
    localStorage.setItem(getQuickNavStorageKey(workspaceId, userId), JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
  return sanitized;
}

export function moveQuickNavItem(
  list: readonly ScreenId[],
  id: ScreenId,
  direction: 'up' | 'down',
): ScreenId[] {
  const idx = list.indexOf(id);
  if (idx === -1) return [...list];
  const target = direction === 'up' ? idx - 1 : idx + 1;
  if (target < 0 || target >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(idx, 1);
  next.splice(target, 0, item);
  return next;
}
