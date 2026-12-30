import assert from 'node:assert/strict';
import test from 'node:test';
import { upsertNaGemsPurchaseBatchAam } from './naGemsPurchaseBatchAam';
import {
  calcBatchImLineAmountRmb,
  calcBatchImTotalRmb,
  formatRmbRate6,
  getBatchImInventoryId,
  getBatchImPurchaseId,
  NA_GEMS_BATCH_IM,
  NA_GEMS_BATCH_IM_ITEMS,
  upsertNaGemsPurchaseBatchIm,
} from './naGemsPurchaseBatchIm';
import { createEmptyWorkspaceDatabase, createInitialDatabase } from './seedData';

test('NA_GEMS_BATCH_IM_ITEMS contains exactly 59 entries, Batch # IM, only #43 in Gram, exact 6-decimal RMB rates & total', () => {
  assert.equal(NA_GEMS_BATCH_IM_ITEMS.length, 59);
  assert.equal(NA_GEMS_BATCH_IM, 'IM');
  assert.equal(calcBatchImTotalRmb(), 26155.139988);

  // Spot-check exact 6-decimal rates and line amounts
  const line1 = NA_GEMS_BATCH_IM_ITEMS.find((i) => i.no === 1)!;
  assert.equal(formatRmbRate6(line1.rateRmb), '0.371230');
  assert.equal(calcBatchImLineAmountRmb(line1), 464.40873);

  const line46 = NA_GEMS_BATCH_IM_ITEMS.find((i) => i.no === 46)!;
  assert.equal(formatRmbRate6(line46.rateRmb), '0.046404');
  assert.equal(calcBatchImLineAmountRmb(line46), 1977.27444);

  const line59 = NA_GEMS_BATCH_IM_ITEMS.find((i) => i.no === 59)!;
  assert.equal(formatRmbRate6(line59.rateRmb), '1.937355');
  assert.equal(calcBatchImLineAmountRmb(line59), 1668.062655);

  const gramItems = NA_GEMS_BATCH_IM_ITEMS.filter((i) => i.unit === 'Gram');
  assert.equal(gramItems.length, 1);
  assert.equal(gramItems[0].no, 43);
  assert.equal(gramItems[0].name, 'Faisalabadi Casting Italian');
  assert.equal(gramItems[0].qty, 300);
  assert.equal(gramItems[0].rateRmb, 0.324826);

  const pieceItems = NA_GEMS_BATCH_IM_ITEMS.filter((i) => i.unit === 'Piece');
  assert.equal(pieceItems.length, 58);

  // Same-name items are kept separate (23 Lahori Angoothi + 12 Lahori Angoothi Aqeeq)
  assert.equal(NA_GEMS_BATCH_IM_ITEMS.filter((i) => i.name === 'Lahori Angoothi').length, 23);
  assert.equal(NA_GEMS_BATCH_IM_ITEMS.filter((i) => i.name === 'Lahori Angoothi Aqeeq').length, 12);
});

test('Non-owner workspaces never receive any Batch IM purchase or inventory entries', () => {
  const emptyWs = createEmptyWorkspaceDatabase('other@example.com', 'Other User');
  const res = upsertNaGemsPurchaseBatchIm(emptyWs.inventory, emptyWs.purchases, false);
  assert.equal(res.changed, false);
  assert.equal(res.addedInventoryCount, 0);
  assert.equal(res.addedPurchasesCount, 0);
  assert.equal(res.inventory.length, 0);
  assert.equal(res.purchases.length, 0);
});

test('Batch IM inserts 59 separate RMB entries with zero merge against Batch Aam or ABMS-001 and zero SKU collision', () => {
  const seed = createInitialDatabase();
  const afterAam = upsertNaGemsPurchaseBatchAam(seed.inventory, seed.purchases, true);
  const afterIm = upsertNaGemsPurchaseBatchIm(afterAam.inventory, afterAam.purchases, true);

  assert.equal(afterIm.addedInventoryCount, 59);
  assert.equal(afterIm.updatedInventoryCount, 0);
  assert.equal(afterIm.addedPurchasesCount, 59);
  assert.equal(afterIm.updatedPurchasesCount, 0);
  assert.equal(afterIm.inventory.length, 1 + 157 + 59);
  assert.equal(afterIm.purchases.length, 157 + 59);

  // Zero duplicate SKUs across seed + Batch Aam + Batch IM
  const skuSet = new Set(afterIm.inventory.map((i) => i.sku));
  assert.equal(skuSet.size, afterIm.inventory.length);

  // Batch Aam completely untouched (157 items)
  assert.equal(afterIm.inventory.filter((i) => i.batch === 'Aam').length, 157);
  assert.equal(afterIm.purchases.filter((p) => p.batch === 'Aam').length, 157);

  // Batch IM has all 59 separate entries (even identical names at different rates)
  const imInv = afterIm.inventory.filter((i) => i.batch === 'IM');
  const imPur = afterIm.purchases.filter((p) => p.batch === 'IM');
  assert.equal(imInv.length, 59);
  assert.equal(imPur.length, 59);
  assert.equal(imInv.filter((i) => i.name === 'Lahori Angoothi').length, 23);
  assert.equal(imInv.filter((i) => i.name === 'Lahori Angoothi Aqeeq').length, 12);

  // Strictly RMB (no PKR reconversion)
  for (const pur of imPur) {
    assert.equal(pur.currency, 'RMB');
    assert.equal(pur.rmbRate, 0);
    assert.equal(pur.costPkr, 0);
    assert.equal(pur.totalCostPkr, 0);
    assert.equal(pur.paidAmount, 0);
  }

  // ABMS-001 untouched
  const seedItem = afterIm.inventory.find((i) => i.sku === 'ABMS-001');
  assert.ok(seedItem);
  assert.equal(seedItem.batch, 'B-1215');

  // Second run is strictly idempotent
  const second = upsertNaGemsPurchaseBatchIm(afterIm.inventory, afterIm.purchases, true);
  assert.equal(second.changed, false);
  assert.equal(second.addedInventoryCount, 0);
  assert.equal(second.updatedInventoryCount, 0);
  assert.equal(second.addedPurchasesCount, 0);
  assert.equal(second.updatedPurchasesCount, 0);
  assert.equal(second.inventory.length, 1 + 157 + 59);
  assert.equal(second.purchases.length, 157 + 59);
});

test('Updating existing 4-decimal Batch IM rates to 6 decimals preserves inHand, name, unit, and SKU', () => {
  const seed = createInitialDatabase();
  const initial = upsertNaGemsPurchaseBatchIm(seed.inventory, seed.purchases, true);
  const inv1Id = getBatchImInventoryId(1);
  const pur1Id = getBatchImPurchaseId(1);

  // Simulate older 4-decimal saved rate AND subsequent stock change (inHand modified from 1251 to 1200)
  const modifiedInventory = initial.inventory.map((it) =>
    it.id === inv1Id ? { ...it, inHand: 1200, centRmb: 0.3712, remarks: 'old' } : it,
  );
  const modifiedPurchases = initial.purchases.map((p) =>
    p.id === pur1Id ? { ...p, centRmb: 0.3712, amountRmb: 464.37, remarks: 'old' } : p,
  );

  const upgraded = upsertNaGemsPurchaseBatchIm(modifiedInventory, modifiedPurchases, true);
  assert.equal(upgraded.changed, true);
  assert.equal(upgraded.addedInventoryCount, 0);
  assert.equal(upgraded.updatedInventoryCount, 1);
  assert.equal(upgraded.addedPurchasesCount, 0);
  assert.equal(upgraded.updatedPurchasesCount, 1);

  const updatedInv1 = upgraded.inventory.find((it) => it.id === inv1Id)!;
  assert.equal(updatedInv1.inHand, 1200);
  assert.equal(updatedInv1.name, 'Lahori Angoothi');
  assert.equal(updatedInv1.unit, 'Piece');
  assert.equal(updatedInv1.centRmb, 0.371230);

  const updatedPur1 = upgraded.purchases.find((p) => p.id === pur1Id)!;
  assert.equal(updatedPur1.qty, 1251);
  assert.equal(updatedPur1.centRmb, 0.371230);
  assert.equal(updatedPur1.amountRmb, 464.40873);
});
