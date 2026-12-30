import assert from 'node:assert/strict';
import test from 'node:test';
import type { InventoryItem } from '../types/abms';
import {
  calcBatchAamTotalRmb,
  NA_GEMS_BATCH_AAM,
  NA_GEMS_BATCH_AAM_ITEMS,
  upsertNaGemsPurchaseBatchAam,
} from './naGemsPurchaseBatchAam';
import { createEmptyWorkspaceDatabase, createInitialDatabase } from './seedData';

test('NA_GEMS_BATCH_AAM_ITEMS contains exactly 157 items with Batch # Aam and RMB total ~90,484.37', () => {
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS.length, 157);
  assert.equal(NA_GEMS_BATCH_AAM, 'Aam');
  assert.equal(calcBatchAamTotalRmb(), 90484.37);

  // Spot-check exact names (including original spellings and suffixes)
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[0].name, 'SHAJRI AQEEQ RD');
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[0].qty, 18.89);
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[0].rateRmb, 2);

  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[32].name, '1426 SQ 2x@ CZ');
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[94].name, 'ARTIFCIAL CHETUM POT');
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[116].name, 'AQEEQ OS (Page 2/2)');
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[147].name, 'BELGIUM CUT (Page 2/2)');
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[156].name, 'MOZONITE RING');
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[156].qty, 2.2);
  assert.equal(NA_GEMS_BATCH_AAM_ITEMS[156].rateRmb, 4.945);
});

test('Non-owner workspaces never receive any Batch Aam purchase or inventory items', () => {
  const emptyWs = createEmptyWorkspaceDatabase('other@example.com', 'Other User');
  const res = upsertNaGemsPurchaseBatchAam(emptyWs.inventory, emptyWs.purchases, false);
  assert.equal(res.changed, false);
  assert.equal(res.addedInventoryCount, 0);
  assert.equal(res.addedPurchasesCount, 0);
  assert.equal(res.inventory.length, 0);
  assert.equal(res.purchases.length, 0);
});

test('Batch Aam inserts strictly as RMB purchases (not PKR converted) and keeps ABMS-001 intact', () => {
  const seed = createInitialDatabase();
  const res = upsertNaGemsPurchaseBatchAam(seed.inventory, seed.purchases, true);
  assert.equal(res.addedInventoryCount, 157);
  assert.equal(res.updatedInventoryCount, 0);
  assert.equal(res.addedPurchasesCount, 157);
  assert.equal(res.updatedPurchasesCount, 0);
  assert.equal(res.inventory.length, seed.inventory.length + 157);
  assert.equal(res.purchases.length, seed.purchases.length + 157);

  // ABMS-001 untouched
  const seedItem = res.inventory.find((i) => i.sku === 'ABMS-001');
  assert.ok(seedItem);
  assert.equal(seedItem.name, '1.5 to 5.00 mm CZ Lot White');
  assert.equal(seedItem.batch, 'B-1215');

  // Every inserted item uses Batch # 'Aam' and RMB-only purchase fields
  for (const pur of res.purchases) {
    assert.equal(pur.batch, 'Aam');
    assert.equal(pur.currency, 'RMB');
    assert.equal(pur.rmbRate, 0);
    assert.equal(pur.costPkr, 0);
    assert.equal(pur.totalCostPkr, 0);
    assert.equal(pur.paidAmount, 0);
  }

  const rmbSum = Number(res.purchases.reduce((s, p) => s + (p.amountRmb || 0), 0).toFixed(2));
  // Sum of individually 2dp-rounded line items is very close to exact unrounded sum
  assert.ok(Math.abs(rmbSum - 90484.37) < 0.25, `Unexpected rounded sum: ${rmbSum}`);

  // Second run is strictly idempotent (zero duplicates, zero changes)
  const second = upsertNaGemsPurchaseBatchAam(res.inventory, res.purchases, true);
  assert.equal(second.changed, false);
  assert.equal(second.addedInventoryCount, 0);
  assert.equal(second.updatedInventoryCount, 0);
  assert.equal(second.addedPurchasesCount, 0);
  assert.equal(second.updatedPurchasesCount, 0);
  assert.equal(second.inventory.length, res.inventory.length);
  assert.equal(second.purchases.length, res.purchases.length);
});

test('Existing matching inventory item updates qty/rate/batch in place; same name with different size stays separate', () => {
  const existingInv: InventoryItem[] = [
    {
      id: 'inv_legacy_shajri',
      sku: 'OLD-10',
      name: '  SHAJRI   AQEEQ RD ',
      category: 'Aqeeq',
      subCategory: 'Natural',
      colour: 'Brown',
      size: '',
      shape: 'Round',
      oneTp: '',
      unit: 'KG',
      batch: 'OldBatch',
      centRmb: 1.5,
      freight: 0,
      freightMode: 'By Sea',
      inHand: 5,
      salePricePkr: 12000,
      supplier: 'Legacy Supplier',
      remarks: 'keep',
      updatedAt: '01.01.2026',
    },
    {
      id: 'inv_legacy_red_big',
      sku: 'OLD-11',
      name: 'RED',
      category: 'Glass',
      subCategory: '',
      colour: 'Red',
      size: '18x25',
      shape: 'Oval',
      oneTp: '',
      unit: 'KG',
      batch: 'OldBatch2',
      centRmb: 99,
      freight: 0,
      freightMode: 'By Sea',
      inHand: 7,
      salePricePkr: 8000,
      supplier: 'Legacy Supplier',
      remarks: 'different size',
      updatedAt: '01.01.2026',
    },
  ];

  const res = upsertNaGemsPurchaseBatchAam(existingInv, [], true);
  assert.equal(res.addedInventoryCount, 156);
  assert.equal(res.updatedInventoryCount, 1);
  assert.equal(res.inventory.length, 158);

  // Matching item updated in place preserving SKU, salePricePkr, category, supplier
  const updatedShajri = res.inventory.find((i) => i.id === 'inv_legacy_shajri')!;
  assert.equal(updatedShajri.sku, 'OLD-10');
  assert.equal(updatedShajri.inHand, 18.89);
  assert.equal(updatedShajri.centRmb, 2);
  assert.equal(updatedShajri.batch, 'Aam');
  assert.equal(updatedShajri.salePricePkr, 12000);
  assert.equal(updatedShajri.category, 'Aqeeq');

  // Linked purchase uses preserved SKU
  const shajriPur = res.purchases.find((p) => p.name === 'SHAJRI AQEEQ RD')!;
  assert.equal(shajriPur.sku, 'OLD-10');

  // Same name 'RED' with different size '18x25' stays strictly separate and untouched
  const redBig = res.inventory.find((i) => i.id === 'inv_legacy_red_big')!;
  assert.equal(redBig.inHand, 7);
  assert.equal(redBig.centRmb, 99);
  assert.equal(redBig.batch, 'OldBatch2');
  const redNew = res.inventory.find((i) => i.name === 'RED' && i.size === '')!;
  assert.ok(redNew);
  assert.equal(redNew.inHand, 1.32);
  assert.equal(redNew.centRmb, 305);
  assert.equal(redNew.batch, 'Aam');
});
