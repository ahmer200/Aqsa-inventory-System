import assert from 'node:assert/strict';
import test from 'node:test';
import type { InventoryItem, PurchaseRecord } from '../types/abms';
import {
  findDuplicateEntries,
  findPurchaseMatchForItem,
  removeDuplicateNa221,
} from './purchaseDedupe';
import { createEmptyWorkspaceDatabase, createInitialDatabase } from './seedData';

function makeItem(overrides: Partial<InventoryItem>): InventoryItem {
  return {
    id: overrides.id || 'inv_1',
    sku: overrides.sku || 'NA-220',
    name: overrides.name || 'Mix Glass Black Oval',
    category: overrides.category || 'Glass',
    subCategory: '',
    colour: 'Black',
    size: '',
    shape: 'Oval',
    oneTp: '1TP',
    unit: 'Gram',
    batch: overrides.batch ?? 'Aam',
    centRmb: overrides.centRmb ?? 1.5,
    freight: 0,
    freightMode: 'By Sea',
    inHand: overrides.inHand ?? 100,
    salePricePkr: 0,
    supplier: overrides.supplier ?? 'China Vendor',
    remarks: '',
    updatedAt: overrides.updatedAt || '30.12.2026',
  };
}

function makePurchase(overrides: Partial<PurchaseRecord>): PurchaseRecord {
  return {
    id: overrides.id || 'pur_1',
    date: overrides.date || '30.12.2026',
    sku: overrides.sku || 'NA-220',
    name: overrides.name || 'Mix Glass Black Oval',
    category: 'Glass',
    subCategory: '',
    colour: 'Black',
    size: '',
    shape: 'Oval',
    oneTp: '1TP',
    unit: 'Gram',
    batch: overrides.batch ?? 'Aam',
    centRmb: overrides.centRmb ?? 1.5,
    freight: 0,
    freightMode: 'By Sea',
    rmbRate: 43,
    qty: overrides.qty ?? 100,
    costPkr: 0,
    totalCostPkr: overrides.totalCostPkr ?? 6450,
    salePricePkr: 0,
    supplier: overrides.supplier ?? 'China Vendor',
    paymentMethod: 'Cash',
    paidAmount: overrides.paidAmount ?? 0,
    remarks: '',
    currency: overrides.currency,
    amountRmb: overrides.amountRmb,
  };
}

test('removeDuplicateNa221 deletes NA-221 Mix Glass Black Oval, keeps NA-220, adjusts stock/vendor, and never reuses 221', () => {
  const base = createInitialDatabase();
  const inv220 = makeItem({ id: 'inv_220', sku: 'NA-220', inHand: 250, centRmb: 1.5 });
  const inv221 = makeItem({ id: 'inv_221', sku: 'NA-221', inHand: 250, centRmb: 1.5 });
  const pur220 = makePurchase({ id: 'pur_220', sku: 'NA-220', qty: 250, centRmb: 1.5, totalCostPkr: 16125, currency: 'RMB', amountRmb: 375 });
  const pur221 = makePurchase({ id: 'pur_221', sku: 'NA-221', qty: 250, centRmb: 1.5, totalCostPkr: 16125, currency: 'RMB', amountRmb: 375, paidAmount: 5000 });

  const db = {
    ...base,
    masterData: { ...base.masterData, lastSkuNumber: 221 },
    inventory: [inv220, inv221, ...base.inventory],
    purchases: [pur220, pur221],
  };

  const res = removeDuplicateNa221(db, true);
  assert.equal(res.deleted, true);
  assert.deepEqual(res.deletedInventoryIds, ['inv_221']);
  assert.deepEqual(res.deletedPurchaseIds, ['pur_221']);
  assert.equal(res.keptSku, 'NA-220');
  assert.equal(res.remainingStockQty, 250);
  assert.equal(res.vendorAmountReducedPkr, 16125);
  assert.equal(res.vendorAmountReducedRmb, 375);
  assert.equal(res.removedPaidAmountPkr, 5000);
  assert.equal(res.db.masterData.lastSkuNumber, 221);
  assert.equal(res.db.inventory.some((i) => i.sku === 'NA-221'), false);
  assert.equal(res.db.inventory.some((i) => i.sku === 'NA-220'), true);
  assert.equal(res.db.purchases.length, 1);
  assert.equal(res.db.purchases[0].sku, 'NA-220');

  // Idempotent on second run
  const res2 = removeDuplicateNa221(res.db, true);
  assert.equal(res2.deleted, false);
});

test('removeDuplicateNa221 refuses to delete NA-221 if name does not match or workspace is non-owner', () => {
  const emptyWs = createEmptyWorkspaceDatabase('other@example.com', 'Other');
  const otherDb = {
    ...emptyWs,
    inventory: [
      makeItem({ id: 'inv_220', sku: 'NA-220' }),
      makeItem({ id: 'inv_221', sku: 'NA-221' }),
    ],
    purchases: [
      makePurchase({ id: 'pur_220', sku: 'NA-220' }),
      makePurchase({ id: 'pur_221', sku: 'NA-221' }),
    ],
  };
  assert.equal(removeDuplicateNa221(otherDb, false).deleted, false);

  const unrelated = {
    ...otherDb,
    inventory: [
      makeItem({ id: 'inv_220', sku: 'NA-220', name: 'Something Else' }),
      makeItem({ id: 'inv_221', sku: 'NA-221', name: 'Other Item' }),
    ],
    purchases: [],
  };
  assert.equal(removeDuplicateNa221(unrelated, true).deleted, false);
});

test('findPurchaseMatchForItem merges exact (Name+Batch+Vendor+Rate) and flags different rate', () => {
  const inv = [
    makeItem({
      id: 'inv_220',
      sku: 'NA-220',
      name: 'Mix Glass Black Oval',
      batch: 'Aam',
      supplier: 'China Vendor',
      centRmb: 1.5,
    }),
  ];

  // Exact match (case/whitespace insensitive)
  const exact = findPurchaseMatchForItem(inv, {
    name: '  mix  glass black oval ',
    batch: 'aam',
    supplier: 'china vendor',
    rateRmb: 1.5,
  });
  assert.equal(exact.exactMatch?.sku, 'NA-220');
  assert.equal(exact.diffRateMatch, undefined);

  // Same identity, different rate => asks user confirmation
  const diff = findPurchaseMatchForItem(inv, {
    name: 'Mix Glass Black Oval',
    batch: 'Aam',
    supplier: 'China Vendor',
    rateRmb: 1.8,
  });
  assert.equal(diff.exactMatch, undefined);
  assert.equal(diff.diffRateMatch?.sku, 'NA-220');

  // Different batch => no match
  const newBatch = findPurchaseMatchForItem(inv, {
    name: 'Mix Glass Black Oval',
    batch: 'IM',
    supplier: 'China Vendor',
    rateRmb: 1.5,
  });
  assert.equal(newBatch.exactMatch, undefined);
  assert.equal(newBatch.diffRateMatch, undefined);
});

test('findDuplicateEntries detects same Name + Date + Qty + Rate without mutating data', () => {
  const inv = [
    makeItem({ id: 'inv_1', sku: 'NA-220', name: 'Mix Glass Black Oval', updatedAt: '30.12.2026', inHand: 50, centRmb: 2.0 }),
    makeItem({ id: 'inv_2', sku: 'NA-221', name: 'Mix Glass Black Oval', updatedAt: '30.12.2026', inHand: 50, centRmb: 2.0 }),
    makeItem({ id: 'inv_3', sku: 'NA-222', name: 'Different Item', updatedAt: '30.12.2026', inHand: 50, centRmb: 2.0 }),
  ];
  const pur = [
    makePurchase({ id: 'pur_1', sku: 'NA-220', name: 'Mix Glass Black Oval', date: '30.12.2026', qty: 50, centRmb: 2.0 }),
    makePurchase({ id: 'pur_2', sku: 'NA-221', name: 'Mix Glass Black Oval', date: '30.12.2026', qty: 50, centRmb: 2.0 }),
  ];

  const groups = findDuplicateEntries(inv, pur);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].source, 'purchase');
  assert.equal(groups[0].itemName, 'Mix Glass Black Oval');
  assert.equal(groups[0].entries.length, 2);
  assert.deepEqual(groups[0].entries.map((e) => e.sku), ['NA-220', 'NA-221']);
  // Input arrays untouched
  assert.equal(inv.length, 3);
  assert.equal(pur.length, 2);
});
