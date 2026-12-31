import assert from 'node:assert/strict';
import test from 'node:test';
import { generateNextSku } from './calculations';
import {
  extractOldSku,
  matchesInventorySearch,
  runNaGemsInventoryCleanup,
  STANDARD_UNITS,
} from './naGemsInventoryCleanup';
import { upsertNaGemsPurchaseBatchAam } from './naGemsPurchaseBatchAam';
import { upsertNaGemsPurchaseBatchIm } from './naGemsPurchaseBatchIm';
import { createEmptyWorkspaceDatabase, createInitialDatabase } from './seedData';

function buildPopulatedOwnerDb() {
  const seed = createInitialDatabase();
  const aam = upsertNaGemsPurchaseBatchAam(seed.inventory, seed.purchases, true);
  const im = upsertNaGemsPurchaseBatchIm(aam.inventory, aam.purchases, true);
  return {
    ...seed,
    inventory: im.inventory,
    purchases: im.purchases,
  };
}

test('Cleanup renames ABMS codes to unique NA-001..NA-217, preserves Purana Code, and enables search', () => {
  const db = buildPopulatedOwnerDb();
  const beforeNames = new Map(db.inventory.map((i) => [i.id, i.name]));
  const beforeBatches = new Map(db.inventory.map((i) => [i.id, i.batch]));
  const beforeTotalRmb = db.inventory.reduce((sum, it) => sum + it.inHand * it.centRmb, 0);

  const res = runNaGemsInventoryCleanup(db, true);
  assert.equal(res.changed, true);
  assert.equal(res.db.inventory.length, 217);
  assert.equal(res.report.skuRange, 'NA-001 to NA-217');

  // Strict uniqueness of all NA-XXX codes
  const skus = new Set(res.db.inventory.map((i) => i.sku));
  assert.equal(skus.size, 217);
  for (const sku of skus) {
    assert.match(sku, /^NA-\d{3}$/);
  }

  // Legacy code preserved in remarks and searchable
  const item1 = res.db.inventory.find((i) => i.id === 'inv_abms_001')!;
  assert.equal(item1.sku, 'NA-001');
  assert.equal(extractOldSku(item1.remarks, item1.oldSku), 'ABMS-001');
  assert.equal(matchesInventorySearch(item1, 'NA-001'), true);
  assert.equal(matchesInventorySearch(item1, 'ABMS-001'), true);

  const item3 = res.db.inventory.find((i) => i.sku === 'NA-003')!;
  assert.equal(extractOldSku(item3.remarks, item3.oldSku), 'ABMS-003');
  assert.equal(matchesInventorySearch(item3, 'ABMS-003'), true);
  assert.equal(matchesInventorySearch(item3, 'NA-003'), true);

  // Names and batches never altered
  for (const it of res.db.inventory) {
    assert.equal(it.name, beforeNames.get(it.id));
    assert.equal(it.batch, beforeBatches.get(it.id));
  }

  // Total RMB inventory valuation stays exact
  const afterTotalRmb = res.db.inventory.reduce((sum, it) => sum + it.inHand * it.centRmb, 0);
  assert.ok(Math.abs(afterTotalRmb - beforeTotalRmb) < 0.01, `RMB diff: ${afterTotalRmb - beforeTotalRmb}`);

  // lastSkuNumber stored monotonically
  assert.equal(res.db.masterData.lastSkuNumber, 217);
});

test('Deleted NA code number is never reused when generating the next SKU', () => {
  const db = buildPopulatedOwnerDb();
  const cleaned = runNaGemsInventoryCleanup(db, true);

  // Simulate deleting NA-217
  const afterDelete = cleaned.db.inventory.filter((i) => i.sku !== 'NA-217');
  assert.equal(afterDelete.length, 216);

  const nextSku = generateNextSku(afterDelete, {
    prefix: 'NA',
    lastSkuNumber: cleaned.db.masterData.lastSkuNumber,
  });
  assert.equal(nextSku, 'NA-218');
});

test('Mixed Stock classification moves 162 items out and leaves 54 remaining', () => {
  const db = buildPopulatedOwnerDb();
  const res = runNaGemsInventoryCleanup(db, true);

  assert.equal(res.report.mixedStockBefore, 216);
  assert.equal(res.report.movedOutOfMixed, 162);
  assert.equal(res.report.remainingMixedCount, 54);
  assert.equal(res.report.remainingMixedItems.length, 54);
  assert.ok(res.report.attributesFilledCount > 0);
});

test('KG unit is completely eliminated leaving strictly Pcs (83) and Gram (134)', () => {
  const db = buildPopulatedOwnerDb();
  const res = runNaGemsInventoryCleanup(db, true);

  assert.deepEqual(res.db.masterData.units, [...STANDARD_UNITS]);
  assert.equal(res.report.kgRemaining, 0);
  assert.equal(res.report.pcsCount, 83);
  assert.equal(res.report.gramCount, 134);
  assert.equal(res.report.pcsCount + res.report.gramCount, 217);
  assert.equal(res.report.ambiguousUnitItems.length, 12);

  for (const it of res.db.inventory) {
    assert.ok(it.unit === 'Pcs' || it.unit === 'Gram', `Unexpected unit on ${it.sku}: ${it.unit}`);
  }
  for (const pur of res.db.purchases) {
    assert.ok(pur.unit === 'Pcs' || pur.unit === 'Gram', `Unexpected purchase unit on ${pur.sku}: ${pur.unit}`);
  }

  // Spot-check true KG -> Gram conversion preserves RMB amount exactly (Batch Aam #155)
  const italian = res.db.inventory.find((i) => i.id === 'inv_na_aam_155')!;
  assert.equal(italian.unit, 'Gram');
  assert.equal(italian.inHand, 240);
  assert.equal(italian.centRmb, 0.33);
  assert.equal(Number((italian.inHand * italian.centRmb).toFixed(4)), Number((0.24 * 330).toFixed(4)));
});

test('Rerunning Batch Aam, Batch IM, and Cleanup after cleanup is strictly idempotent', () => {
  const db = buildPopulatedOwnerDb();
  const first = runNaGemsInventoryCleanup(db, true);

  const aamAgain = upsertNaGemsPurchaseBatchAam(first.db.inventory, first.db.purchases, true);
  assert.equal(aamAgain.changed, false);

  const imAgain = upsertNaGemsPurchaseBatchIm(aamAgain.inventory, aamAgain.purchases, true);
  assert.equal(imAgain.changed, false);

  const cleanupAgain = runNaGemsInventoryCleanup(
    { ...first.db, inventory: imAgain.inventory, purchases: imAgain.purchases },
    true,
  );
  assert.equal(cleanupAgain.changed, false);
  assert.equal(cleanupAgain.updatedInventory.length, 0);
  assert.equal(cleanupAgain.updatedPurchases.length, 0);
});

test('Non-owner workspaces stay isolated with zero N.A Gems data and Pcs/Gram units only', () => {
  const emptyWs = createEmptyWorkspaceDatabase('other@example.com', 'Other User');
  // Simulate legacy workspace still holding KG unit
  const legacyOther = {
    ...emptyWs,
    masterData: {
      ...emptyWs.masterData,
      units: ['KG', 'Gram', 'Pcs'],
    },
  };
  const res = runNaGemsInventoryCleanup(legacyOther, false);
  assert.equal(res.changed, true);
  assert.equal(res.db.inventory.length, 0);
  assert.equal(res.db.purchases.length, 0);
  assert.deepEqual(res.db.masterData.units, ['Pcs', 'Gram']);

  // Second run on non-owner is a no-op
  const res2 = runNaGemsInventoryCleanup(res.db, false);
  assert.equal(res2.changed, false);
});
