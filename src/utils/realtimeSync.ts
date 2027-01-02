import type { ABMSDatabase } from '../types/abms';
import { formatPKTDateTime, parseDDMMYYYY } from './dateUtils';

export type SyncCollectionKey =
  | 'workspace'
  | 'inventory'
  | 'sales'
  | 'saleReturns'
  | 'purchases'
  | 'shipments'
  | 'parties'
  | 'expenses'
  | 'carries'
  | 'vendorPayments'
  | 'customerReceivings'
  | 'cashSales'
  | 'carryInvoices'
  | 'cashOpening'
  | 'paymentAccounts'
  | 'costAuditHistory'
  | 'goodsReturns'
  | 'damageEntries'
  | 'stockAdjustments'
  | 'karigars'
  | 'productionOrders'
  | 'karigarPayments'
  | 'excelImportBatches'
  | 'consignmentServices'
  | 'tasks'
  | 'chatMessages'
  | 'onlineOrders'
  | 'darazOrders';

export interface SyncChangeMeta {
  lastModifiedBy: string;
  lastModifiedAt: string;
  lastModifiedAtMs: number;
}

export interface QueuedSyncOperation {
  /** Unique coalescing key: `${collection}:${docId}` — guarantees zero duplicate writes */
  key: string;
  collection: SyncCollectionKey;
  docId: string;
  op: 'upsert' | 'delete';
  payload?: Record<string, unknown>;
  meta: SyncChangeMeta;
  /** Used for human-readable status / conflict attribution */
  summary?: string;
}

export interface SyncConflictInfo {
  collection: SyncCollectionKey;
  docId: string;
  lastModifiedBy: string;
  lastModifiedAt: string;
  lastModifiedAtMs: number;
  label: string;
}

export type LiveSyncStatusKind = 'saved' | 'syncing' | 'offline_pending' | 'error';

export interface LiveSyncStatus {
  kind: LiveSyncStatusKind;
  pendingCount: number;
  lastSavedAt?: string;
  lastSavedBy?: string;
  lastRemoteChange?: SyncConflictInfo | null;
  errorMessage?: string;
}

export const OFFLINE_SYNC_QUEUE_STORAGE_KEY = 'abms_offline_sync_queue_v1';

const LEDGER_COLLECTION_KIND: Partial<Record<SyncCollectionKey, string>> = {
  expenses: 'expense',
  carries: 'carry',
  vendorPayments: 'vendor_payment',
  customerReceivings: 'customer_receiving',
  cashSales: 'cash_sale',
  carryInvoices: 'carry_invoice',
  paymentAccounts: 'payment_account',
  costAuditHistory: 'inventory_cost_audit',
  goodsReturns: 'goods_return',
  damageEntries: 'damage_entry',
  stockAdjustments: 'stock_adjustment',
  karigars: 'karigar',
  productionOrders: 'production_order',
  karigarPayments: 'karigar_payment',
  excelImportBatches: 'excel_import_batch',
  consignmentServices: 'consignment_service',
  darazOrders: 'daraz_order',
};

export function getLedgerKindForCollection(col: SyncCollectionKey): string | undefined {
  return LEDGER_COLLECTION_KIND[col];
}

export function getUrduSyncStatusText(status: LiveSyncStatus): string {
  if (status.kind === 'offline_pending') {
    return status.pendingCount > 0
      ? `انٹرنیٹ آتے ہی سنک ہو جائے گا (${status.pendingCount})`
      : 'انٹرنیٹ آتے ہی سنک ہو جائے گا';
  }
  if (status.kind === 'syncing') {
    return 'سنک ہو رہا ہے...';
  }
  if (status.kind === 'error') {
    return 'انٹرنیٹ آتے ہی سنک ہو جائے گا';
  }
  return 'محفوظ ہو گیا';
}

export function getEnglishSyncStatusText(status: LiveSyncStatus): string {
  if (status.kind === 'offline_pending') {
    return status.pendingCount > 0
      ? `Will sync when online (${status.pendingCount})`
      : 'Will sync when online';
  }
  if (status.kind === 'syncing') {
    return 'Syncing...';
  }
  if (status.kind === 'error') {
    return 'Will sync when online';
  }
  return 'Saved';
}

export function getCollectionLabelUrdu(col: SyncCollectionKey): string {
  switch (col) {
    case 'inventory':
      return 'اسٹاک / قیمت';
    case 'sales':
      return 'سیل';
    case 'saleReturns':
      return 'سیل ریٹرن';
    case 'purchases':
      return 'پرچیز';
    case 'parties':
      return 'وینڈر / کسٹمر';
    case 'shipments':
      return 'شپمنٹ';
    case 'workspace':
      return 'سیٹنگ';
    case 'expenses':
      return 'خرچہ';
    case 'carries':
    case 'carryInvoices':
      return 'کیری';
    case 'vendorPayments':
      return 'وینڈر پیمنٹ';
    case 'customerReceivings':
      return 'کسٹمر وصولی';
    case 'cashSales':
      return 'کیش سیل';
    case 'cashOpening':
      return 'اوپننگ کیش';
    case 'paymentAccounts':
      return 'بینک / والٹ';
    case 'goodsReturns':
      return 'گڈز ریٹرن';
    case 'damageEntries':
      return 'نقصان';
    case 'stockAdjustments':
      return 'اسٹاک ایڈجسٹمنٹ';
    case 'productionOrders':
    case 'karigars':
    case 'karigarPayments':
      return 'پروڈکشن';
    case 'chatMessages':
      return 'پیغام';
    case 'onlineOrders':
      return 'آن لائن آرڈر';
    case 'darazOrders':
      return 'دراز آرڈر';
    default:
      return 'ڈیٹا';
  }
}

export function loadOfflineSyncQueue(storage?: Pick<Storage, 'getItem'>): QueuedSyncOperation[] {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedSyncOperation[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineSyncQueue(
  queue: QueuedSyncOperation[],
  storage?: Pick<Storage, 'setItem'>,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return;
    store.setItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Ignore storage quota errors; Firestore IndexedDB cache also persists pending writes
  }
}

/**
 * Idempotently merges new operations into the offline queue.
 * Editing the same record multiple times while offline coalesces into ONE write
 * with the latest payload and newest timestamp (preventing duplicate entries).
 */
export function enqueueSyncOperations(
  existingQueue: QueuedSyncOperation[],
  incoming: QueuedSyncOperation[],
): QueuedSyncOperation[] {
  if (incoming.length === 0) return existingQueue;
  const map = new Map<string, QueuedSyncOperation>();
  for (const op of existingQueue) {
    map.set(op.key, op);
  }
  for (const op of incoming) {
    const prev = map.get(op.key);
    if (!prev || op.meta.lastModifiedAtMs >= prev.meta.lastModifiedAtMs) {
      map.set(op.key, op);
    }
  }
  return Array.from(map.values());
}

/**
 * Removes only the specific flushed operation keys if their timestamp has not
 * been superseded by a newer offline edit made while the flush was in flight.
 */
export function dequeueConfirmedOperations(
  currentQueue: QueuedSyncOperation[],
  confirmed: QueuedSyncOperation[],
): QueuedSyncOperation[] {
  if (confirmed.length === 0) return currentQueue;
  const confirmedTs = new Map<string, number>();
  for (const op of confirmed) {
    confirmedTs.set(op.key, Math.max(confirmedTs.get(op.key) ?? 0, op.meta.lastModifiedAtMs));
  }
  return currentQueue.filter((item) => {
    const flushedAt = confirmedTs.get(item.key);
    if (flushedAt === undefined) return true;
    return item.meta.lastModifiedAtMs > flushedAt;
  });
}

function stableJson(val: unknown): string {
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function hasRecordChanged(prev: unknown, next: unknown): boolean {
  if (prev === next) return false;
  return stableJson(prev) !== stableJson(next);
}

/**
 * Computes the exact minimal delta of changed / deleted records between prev and next DB.
 * Ensures EVERY change (stock, price, purchase, sale, vendor, customer, settings, masterData)
 * is auto-published and synced without requiring any manual Publish button.
 */
export function computeDatabaseSyncDiff(
  prev: ABMSDatabase,
  next: ABMSDatabase,
  actorName: string,
  nowMs: number = Date.now(),
): QueuedSyncOperation[] {
  const meta: SyncChangeMeta = {
    lastModifiedBy: (actorName || next.settings.ownerName || 'User').trim(),
    lastModifiedAt: formatPKTDateTime(new Date(nowMs)),
    lastModifiedAtMs: nowMs,
  };
  const ops: QueuedSyncOperation[] = [];

  // 1. Workspace settings & masterData & onlineState.active/platforms
  if (
    hasRecordChanged(prev.settings, next.settings) ||
    hasRecordChanged(prev.masterData, next.masterData) ||
    prev.onlineState.active !== next.onlineState.active
  ) {
    ops.push({
      key: 'workspace:settings',
      collection: 'workspace',
      docId: 'settings',
      op: 'upsert',
      meta,
      summary: 'Settings updated',
    });
  }

  // 2. Cash Opening Balance
  if (hasRecordChanged(prev.cashOpening, next.cashOpening)) {
    ops.push({
      key: 'cashOpening:cash_opening_balance',
      collection: 'cashOpening',
      docId: 'cash_opening_balance',
      op: 'upsert',
      payload: {
        id: 'cash_opening_balance',
        kind: 'opening_balance',
        amount: Number(next.cashOpening?.amount) || 0,
        date: next.cashOpening?.date || '',
        updatedAt: next.cashOpening?.updatedAt || new Date(nowMs).toISOString(),
        ...meta,
      },
      meta,
      summary: 'Cash opening balance updated',
    });
  }

  // 3. Array collections keyed by id
  const diffArray = <T extends { id: string }>(
    col: SyncCollectionKey,
    prevArr: readonly T[] | undefined,
    nextArr: readonly T[] | undefined,
    allowDelete = true,
  ) => {
    const oldList = prevArr || [];
    const newList = nextArr || [];
    if (oldList === newList) return;

    const oldMap = new Map<string, T>();
    for (const item of oldList) {
      if (item?.id) oldMap.set(item.id, item);
    }
    const newMap = new Map<string, T>();
    for (const item of newList) {
      if (item?.id) newMap.set(item.id, item);
    }

    const kind = getLedgerKindForCollection(col);

    for (const [id, nextItem] of newMap.entries()) {
      const prevItem = oldMap.get(id);
      if (!prevItem || hasRecordChanged(prevItem, nextItem)) {
        ops.push({
          key: `${col}:${id}`,
          collection: col,
          docId: id,
          op: 'upsert',
          payload: {
            ...(nextItem as Record<string, unknown>),
            ...(kind ? { kind } : {}),
            ...meta,
          },
          meta,
        });
      }
    }

    if (allowDelete) {
      for (const id of oldMap.keys()) {
        if (!newMap.has(id)) {
          ops.push({
            key: `${col}:${id}`,
            collection: col,
            docId: id,
            op: 'delete',
            meta,
          });
        }
      }
    }
  };

  diffArray('inventory', prev.inventory, next.inventory, true);
  diffArray('sales', prev.sales, next.sales, true);
  // Sale returns are append-only in Firestore rules; cancellations use cancelledSaleReturnIds
  diffArray('saleReturns', prev.saleReturns, next.saleReturns, false);
  diffArray('purchases', prev.purchases, next.purchases, true);
  diffArray('shipments', prev.shipments, next.shipments, true);
  diffArray('parties', prev.parties, next.parties, true);
  diffArray('expenses', prev.expenses, next.expenses, true);
  diffArray('carries', prev.carries, next.carries, true);
  diffArray('vendorPayments', prev.vendorPayments, next.vendorPayments, true);
  diffArray('customerReceivings', prev.customerReceivings, next.customerReceivings, true);
  diffArray('cashSales', prev.cashSales, next.cashSales, true);
  diffArray('carryInvoices', prev.carryInvoices, next.carryInvoices, true);
  diffArray('paymentAccounts', prev.paymentAccounts, next.paymentAccounts, true);
  diffArray('costAuditHistory', prev.costAuditHistory, next.costAuditHistory, true);
  diffArray('goodsReturns', prev.goodsReturns, next.goodsReturns, true);
  diffArray('damageEntries', prev.damageEntries, next.damageEntries, true);
  diffArray('stockAdjustments', prev.stockAdjustments, next.stockAdjustments, true);
  diffArray('karigars', prev.karigars, next.karigars, true);
  diffArray('productionOrders', prev.productionOrders, next.productionOrders, true);
  diffArray('karigarPayments', prev.karigarPayments, next.karigarPayments, true);
  diffArray('excelImportBatches', prev.excelImportBatches, next.excelImportBatches, true);
  diffArray('consignmentServices', prev.consignmentServices, next.consignmentServices, true);
  diffArray('tasks', prev.tasks, next.tasks, true);
  diffArray('chatMessages', prev.chatMessages, next.chatMessages, true);
  diffArray('onlineOrders', prev.onlineState?.orders, next.onlineState?.orders, true);
  diffArray('darazOrders', prev.darazOrders, next.darazOrders, true);

  return ops;
}

/**
 * Extracts a numeric modification timestamp for last-write-wins conflict resolution.
 */
export function getRecordModifiedMs(record: unknown): number {
  if (!record || typeof record !== 'object') return 0;
  const r = record as Record<string, unknown>;
  if (typeof r.lastModifiedAtMs === 'number' && Number.isFinite(r.lastModifiedAtMs)) {
    return r.lastModifiedAtMs;
  }
  if (typeof r.updatedAt === 'string') {
    const ddmmyyyy = parseDDMMYYYY(r.updatedAt);
    if (ddmmyyyy) return ddmmyyyy.getTime();
    const parsed = Date.parse(r.updatedAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof r.createdAtMs === 'number' && Number.isFinite(r.createdAtMs)) {
    return r.createdAtMs;
  }
  return 0;
}

/**
 * Safely merges a remote real-time snapshot into a local array:
 * - Strictly deduplicates by id (idempotent: applying same snapshot twice never duplicates).
 * - Protects offline pending creates/edits so local newer writes are NEVER overwritten by stale data.
 * - Never wipes existing local stock/sales/purchases if a remote cached snapshot is empty.
 * - Uses last-write-wins based on lastModifiedAtMs when both sides edited the same record.
 */
export function mergeRemoteCollectionById<T extends { id: string }>(
  localItems: readonly T[],
  remoteItems: readonly T[],
  options: {
    collection: SyncCollectionKey;
    pendingQueue?: readonly QueuedSyncOperation[];
    fromCache?: boolean;
    preserveLocalWhenRemoteEmpty?: boolean;
    currentUserName?: string;
    onConflict?: (info: SyncConflictInfo) => void;
  },
): T[] {
  const {
    collection,
    pendingQueue = [],
    fromCache = false,
    preserveLocalWhenRemoteEmpty = true,
    currentUserName = '',
    onConflict,
  } = options;

  // Never wipe existing local records from an empty cached snapshot while offline
  if (remoteItems.length === 0 && localItems.length > 0 && (fromCache || preserveLocalWhenRemoteEmpty)) {
    const pendingDeleteIds = new Set(
      pendingQueue
        .filter((q) => q.collection === collection && q.op === 'delete')
        .map((q) => q.docId),
    );
    if (pendingDeleteIds.size === 0) {
      return [...localItems];
    }
    return localItems.filter((item) => !pendingDeleteIds.has(item.id));
  }

  const localById = new Map<string, T>();
  for (const item of localItems) {
    if (item?.id) localById.set(item.id, item);
  }

  const pendingUpsertById = new Map<string, QueuedSyncOperation>();
  const pendingDeleteIds = new Set<string>();
  for (const q of pendingQueue) {
    if (q.collection !== collection) continue;
    if (q.op === 'delete') pendingDeleteIds.add(q.docId);
    else pendingUpsertById.set(q.docId, q);
  }

  const merged = new Map<string, T>();

  // 1. Insert remote items (deduplicated strictly by id)
  for (const remote of remoteItems) {
    if (!remote?.id) continue;
    if (pendingDeleteIds.has(remote.id)) continue;

    const pendingOp = pendingUpsertById.get(remote.id);
    const local = localById.get(remote.id);
    const rAny = remote as Record<string, unknown>;
    const remoteHasPreciseMs =
      typeof rAny.lastModifiedAtMs === 'number' && Number.isFinite(rAny.lastModifiedAtMs);
    const remoteMs = getRecordModifiedMs(remote);
    const localMs = pendingOp ? pendingOp.meta.lastModifiedAtMs : getRecordModifiedMs(local);

    if (pendingOp && local && (!remoteHasPreciseMs || localMs >= remoteMs)) {
      // Keep newer local offline edit until it finishes flushing
      merged.set(remote.id, local);
      continue;
    }

    // Detect concurrent modification from another user so we can tell who changed it and when
    if (
      onConflict &&
      local &&
      remoteMs > 0 &&
      remoteMs !== getRecordModifiedMs(local) &&
      hasRecordChanged(local, remote)
    ) {
      const rAny = remote as Record<string, unknown>;
      const modifier = typeof rAny.lastModifiedBy === 'string' ? rAny.lastModifiedBy.trim() : '';
      const modAt = typeof rAny.lastModifiedAt === 'string' ? rAny.lastModifiedAt : '';
      if (modifier && modifier.toLowerCase() !== currentUserName.trim().toLowerCase()) {
        onConflict({
          collection,
          docId: remote.id,
          lastModifiedBy: modifier,
          lastModifiedAt: modAt || formatPKTDateTime(new Date(remoteMs)),
          lastModifiedAtMs: remoteMs,
          label: getCollectionLabelUrdu(collection),
        });
      }
    }

    merged.set(remote.id, remote);
  }

  // 2. Preserve any locally created items that are still queued offline and not yet on the server
  for (const pendingOp of pendingUpsertById.values()) {
    if (!merged.has(pendingOp.docId)) {
      const local = localById.get(pendingOp.docId);
      if (local) {
        merged.set(pendingOp.docId, local);
      }
    }
  }

  return Array.from(merged.values());
}
