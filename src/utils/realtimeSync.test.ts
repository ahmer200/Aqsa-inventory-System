import assert from 'node:assert/strict';
import test from 'node:test';
import type { ABMSDatabase, InventoryItem } from '../types/abms';
import {
  computeDatabaseSyncDiff,
  dequeueConfirmedOperations,
  enqueueSyncOperations,
  getUrduSyncStatusText,
  loadOfflineSyncQueue,
  mergeRemoteCollectionById,
  saveOfflineSyncQueue,
  type QueuedSyncOperation,
  type SyncConflictInfo,
} from './realtimeSync';
import { createEmptyWorkspaceDatabase } from './seedData';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

function makeItem(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 'inv_101',
    sku: 'NA-101',
    name: 'Ruby Round Cut',
    category: 'Ruby',
    subCategory: '',
    colour: 'Red',
    size: '4mm',
    shape: 'Round',
    oneTp: '1TP',
    unit: 'Pcs',
    batch: 'Aam',
    centRmb: 5,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 100,
    salePricePkr: 500,
    supplier: 'Vendor A',
    remarks: '',
    updatedAt: '01.01.2027',
    ...overrides,
  };
}

test('Live price & stock change on Device A auto-syncs to Device B without publish or refresh', () => {
  const base = createEmptyWorkspaceDatabase('owner@test.com', 'Owner');
  const initialItem = makeItem({ inHand: 100, salePricePkr: 500 });
  const deviceAPrev: ABMSDatabase = { ...base, inventory: [initialItem] };
  const deviceBState: ABMSDatabase = { ...base, inventory: [initialItem] };

  // Device A edits price 500 -> 650 and stock 100 -> 85 (no manual Publish button!)
  const deviceANext: ABMSDatabase = {
    ...deviceAPrev,
    inventory: [{ ...initialItem, inHand: 85, salePricePkr: 650 }],
  };
  const ops = computeDatabaseSyncDiff(deviceAPrev, deviceANext, 'Ahmer', 1_700_000_001_000);
  assert.equal(ops.length, 1);
  assert.equal(ops[0].collection, 'inventory');
  assert.equal(ops[0].op, 'upsert');
  assert.equal(ops[0].payload?.salePricePkr, 650);
  assert.equal(ops[0].payload?.inHand, 85);
  assert.equal(ops[0].payload?.lastModifiedBy, 'Ahmer');

  // Simulated server broadcast -> Device B receives remote snapshot live
  const remoteSnapshot = [ops[0].payload as unknown as InventoryItem];
  const deviceBConflicts: SyncConflictInfo[] = [];
  const mergedBInventory = mergeRemoteCollectionById(deviceBState.inventory, remoteSnapshot, {
    collection: 'inventory',
    currentUserName: 'Staff Ali',
    onConflict: (info) => deviceBConflicts.push(info),
  });

  assert.equal(mergedBInventory.length, 1);
  assert.equal(mergedBInventory[0].salePricePkr, 650);
  assert.equal(mergedBInventory[0].inHand, 85);
  assert.equal(deviceBConflicts.length, 1);
  assert.equal(deviceBConflicts[0].lastModifiedBy, 'Ahmer');
});

test('Offline edits stay saved in persistent queue, coalesce duplicates, and auto-flush on reconnect', () => {
  const storage = makeMemoryStorage();
  const base = createEmptyWorkspaceDatabase('owner@test.com', 'Owner');
  const item = makeItem({ inHand: 50, salePricePkr: 300 });
  const db0: ABMSDatabase = { ...base, inventory: [item] };

  // User goes OFFLINE and changes price 3 times (300 -> 350 -> 380 -> 400)
  let queue: QueuedSyncOperation[] = [];
  const db1: ABMSDatabase = { ...db0, inventory: [{ ...item, salePricePkr: 350 }] };
  queue = enqueueSyncOperations(queue, computeDatabaseSyncDiff(db0, db1, 'Ahmer', 1000));
  const db2: ABMSDatabase = { ...db1, inventory: [{ ...item, salePricePkr: 380 }] };
  queue = enqueueSyncOperations(queue, computeDatabaseSyncDiff(db1, db2, 'Ahmer', 2000));
  const db3: ABMSDatabase = { ...db2, inventory: [{ ...item, salePricePkr: 400 }] };
  queue = enqueueSyncOperations(queue, computeDatabaseSyncDiff(db2, db3, 'Ahmer', 3000));

  // Persist to phone storage (survives reload!)
  saveOfflineSyncQueue(queue, storage);
  const reloadedQueue = loadOfflineSyncQueue(storage);

  // Coalesced into 1 single idempotent upsert with the latest price (400)
  assert.equal(reloadedQueue.length, 1);
  assert.equal(reloadedQueue[0].payload?.salePricePkr, 400);
  assert.equal(
    getUrduSyncStatusText({ kind: 'offline_pending', pendingCount: reloadedQueue.length }),
    'انٹرنیٹ آتے ہی سنک ہو جائے گا (1)',
  );

  // While still offline, a stale remote snapshot MUST NOT overwrite the newer local offline edit
  const staleRemote = [makeItem({ inHand: 50, salePricePkr: 300 })];
  const protectedLocal = mergeRemoteCollectionById(db3.inventory, staleRemote, {
    collection: 'inventory',
    pendingQueue: reloadedQueue,
    currentUserName: 'Ahmer',
  });
  assert.equal(protectedLocal[0].salePricePkr, 400);

  // Internet reconnects -> flush queue -> confirm flushed -> status flips to محفوظ ہو گیا
  const remaining = dequeueConfirmedOperations(reloadedQueue, reloadedQueue);
  assert.equal(remaining.length, 0);
  assert.equal(
    getUrduSyncStatusText({ kind: 'saved', pendingCount: remaining.length }),
    'محفوظ ہو گیا',
  );
});

test('Re-applying the same remote snapshot twice is idempotent and never duplicates entries', () => {
  const itemA = makeItem({ id: 'inv_1', sku: 'NA-001' });
  const itemB = makeItem({ id: 'inv_2', sku: 'NA-002' });
  const once = mergeRemoteCollectionById([itemA], [itemA, itemB, itemB], {
    collection: 'inventory',
  });
  const twice = mergeRemoteCollectionById(once, [itemA, itemB], {
    collection: 'inventory',
  });
  assert.equal(once.length, 2);
  assert.equal(twice.length, 2);
});

test('Empty or cached remote snapshot never wipes existing local stock, purchases, or sales', () => {
  const item = makeItem({ id: 'inv_keep', inHand: 75 });
  const afterCachedEmpty = mergeRemoteCollectionById([item], [], {
    collection: 'inventory',
    fromCache: true,
    preserveLocalWhenRemoteEmpty: true,
  });
  assert.equal(afterCachedEmpty.length, 1);
  assert.equal(afterCachedEmpty[0].inHand, 75);
});

test('Offline-created item survives incoming server snapshot until flushed', () => {
  const serverItem = makeItem({ id: 'inv_server', sku: 'NA-001' });
  const offlineNewItem = makeItem({ id: 'inv_offline_new', sku: 'NA-002' });
  const queue: QueuedSyncOperation[] = [
    {
      key: 'inventory:inv_offline_new',
      collection: 'inventory',
      docId: 'inv_offline_new',
      op: 'upsert',
      payload: offlineNewItem as unknown as Record<string, unknown>,
      meta: { lastModifiedBy: 'Ahmer', lastModifiedAt: '01.01.2027 12:00 PKT', lastModifiedAtMs: 5000 },
    },
  ];
  const merged = mergeRemoteCollectionById([serverItem, offlineNewItem], [serverItem], {
    collection: 'inventory',
    pendingQueue: queue,
  });
  assert.equal(merged.length, 2);
  assert.ok(merged.some((i) => i.id === 'inv_offline_new'));
});

test('Settings and masterData changes are automatically included in sync diff', () => {
  const base = createEmptyWorkspaceDatabase('owner@test.com', 'Owner');
  const next: ABMSDatabase = {
    ...base,
    settings: { ...base.settings, rmbRate: 45.5 },
  };
  const ops = computeDatabaseSyncDiff(base, next, 'Ahmer', 9999);
  assert.equal(ops.length, 1);
  assert.equal(ops[0].collection, 'workspace');
});
