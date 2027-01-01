import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyEditPurchaseUpdate,
  calcUnitBasedPurchaseTotals,
  COST_AUDIT_MULTIPLIER,
} from './calculations';
import { createEmptyWorkspaceDatabase } from './seedData';
import type { InventoryItem, PurchaseRecord } from '../types/abms';

test('Pcs unit purchase: Total = Pieces × Rate, stock qty = Pieces, both pieces and weight saved', () => {
  const result = calcUnitBasedPurchaseTotals({
    unit: 'Pcs',
    pieces: 10000,
    totalWeightGrams: 500,
    rate: 0.05,
    freightTotal: 0,
    currencyRate: 43.1,
  });

  assert.equal(result.unit, 'Pcs');
  assert.equal(result.rateBasisLabel, 'per Pcs');
  assert.equal(result.formulaLabel, 'Pieces × Rate');
  assert.equal(result.effectiveQty, 10000);
  // Total = 10000 × 0.05 = 500 RMB (weight 500 g is record only!)
  assert.equal(result.amountRmb, 500);
  assert.equal(result.totalAmountPkr, 21550);
  assert.equal(result.oneTpWeightGrams, 50);
  assert.equal(
    result.totalLotCostAuditPkr,
    Number((500 * 43.1 * COST_AUDIT_MULTIPLIER).toFixed(2)),
  );
  assert.equal(
    result.costPerGramPkr,
    Number(((500 * 43.1 * COST_AUDIT_MULTIPLIER) / 500).toFixed(2)),
  );
});

test('Gram unit purchase: Total = Total Weight × Rate, stock qty = Weight, both pieces and weight saved', () => {
  const result = calcUnitBasedPurchaseTotals({
    unit: 'Gram',
    pieces: 2000,
    totalWeightGrams: 250,
    rate: 2,
    freightTotal: 0,
    currencyRate: 43.1,
  });

  assert.equal(result.unit, 'Gram');
  assert.equal(result.rateBasisLabel, 'per Gram');
  assert.equal(result.formulaLabel, 'Total Weight × Rate');
  assert.equal(result.effectiveQty, 250);
  // Total = 250 × 2 = 500 RMB (pieces 2000 is record only!)
  assert.equal(result.amountRmb, 500);
  assert.equal(result.totalAmountPkr, 21550);
  assert.equal(result.oneTpWeightGrams, 125);
  assert.equal(
    result.totalLotCostAuditPkr,
    Number((500 * 43.1 * COST_AUDIT_MULTIPLIER).toFixed(2)),
  );
  assert.equal(
    result.costPerGramPkr,
    Number(((500 * 43.1 * COST_AUDIT_MULTIPLIER) / 250).toFixed(2)),
  );
});

test('Edit past Pcs purchase updates Total, 1TP, and inventory deltas for inHand, pieces, and weight', () => {
  const db = createEmptyWorkspaceDatabase('test@example.com', 'Test Shop');
  const initialItem: InventoryItem = {
    id: 'inv_pcs_1',
    sku: 'NA-501',
    name: '2.00 mm CZ White Round',
    category: 'CZ',
    subCategory: '',
    colour: 'White',
    size: '2.00 mm',
    shape: 'Round',
    oneTp: '1TP',
    unit: 'Pcs',
    batch: 'B-101',
    centRmb: 0.05,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 10000,
    pieces: 10000,
    totalWeightGrams: 500,
    salePricePkr: 10,
    supplier: 'Vendor A',
    remarks: '',
    updatedAt: '01.01.2026',
  };
  const unrelatedItem: InventoryItem = {
    ...initialItem,
    id: 'inv_other_1',
    sku: 'NA-502',
    name: 'Other Stone',
    inHand: 300,
    pieces: 300,
    totalWeightGrams: 90,
  };
  const oldPurchase: PurchaseRecord = {
    id: 'pur_pcs_1',
    date: '01.01.2026',
    sku: 'NA-501',
    name: '2.00 mm CZ White Round',
    category: 'CZ',
    subCategory: '',
    colour: 'White',
    size: '2.00 mm',
    shape: 'Round',
    oneTp: '1TP',
    unit: 'Pcs',
    batch: 'B-101',
    centRmb: 0.05,
    freight: 0,
    freightMode: 'By Sea',
    rmbRate: 43.1,
    qty: 10000,
    currency: 'RMB',
    amountRmb: 500,
    pieces: 10000,
    totalWeightGrams: 500,
    costPkr: 43.53,
    totalCostPkr: 21766,
    salePricePkr: 10,
    supplier: 'Vendor A',
    paymentMethod: 'Cash',
    paidAmount: 0,
    remarks: '',
  };
  db.inventory = [initialItem, unrelatedItem];
  db.purchases = [oldPurchase];

  const editedCalc = calcUnitBasedPurchaseTotals({
    unit: 'Pcs',
    pieces: 12000,
    totalWeightGrams: 600,
    rate: 0.06,
    freightTotal: 10,
    currencyRate: 43.1,
  });
  const editedPurchase: PurchaseRecord = {
    ...oldPurchase,
    centRmb: 0.06,
    freight: 10,
    qty: editedCalc.effectiveQty,
    amountRmb: editedCalc.amountRmb,
    pieces: 12000,
    totalWeightGrams: 600,
    costPerGramPkr: editedCalc.costPerGramPkr,
    totalCostPkr: Math.round(editedCalc.totalLotCostAuditPkr),
  };

  const { nextDb, updatedItem } = applyEditPurchaseUpdate(db, editedPurchase);
  assert.ok(updatedItem);
  assert.equal(updatedItem.inHand, 12000);
  assert.equal(updatedItem.pieces, 12000);
  assert.equal(updatedItem.totalWeightGrams, 600);
  assert.equal(updatedItem.centRmb, 0.06);
  assert.equal(nextDb.purchases[0].amountRmb, 720); // 12000 × 0.06
  assert.equal(nextDb.purchases[0].pieces, 12000);
  assert.equal(nextDb.purchases[0].totalWeightGrams, 600);

  // Unrelated item stays untouched
  const other = nextDb.inventory.find((i) => i.id === 'inv_other_1');
  assert.equal(other?.inHand, 300);
  assert.equal(other?.pieces, 300);
  assert.equal(other?.totalWeightGrams, 90);
});

test('Edit past Gram purchase updates Total, 1TP, and inventory deltas accurately (even if legacy item lacked pieces/weight)', () => {
  const db = createEmptyWorkspaceDatabase('test@example.com', 'Test Shop');
  const legacyItem: InventoryItem = {
    id: 'inv_g_1',
    sku: 'NA-601',
    name: 'Ruby Rough Mix',
    category: 'Natural',
    subCategory: '',
    colour: 'Red',
    size: 'Mix',
    shape: 'Rough',
    oneTp: '1TP',
    unit: 'Gram',
    batch: 'Aam',
    centRmb: 2,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 250,
    salePricePkr: 500,
    supplier: 'Vendor B',
    remarks: '',
    updatedAt: '01.01.2026',
  };
  const oldPurchase: PurchaseRecord = {
    id: 'pur_g_1',
    date: '01.01.2026',
    sku: 'NA-601',
    name: 'Ruby Rough Mix',
    category: 'Natural',
    subCategory: '',
    colour: 'Red',
    size: 'Mix',
    shape: 'Rough',
    oneTp: '1TP',
    unit: 'Gram',
    batch: 'Aam',
    centRmb: 2,
    freight: 0,
    freightMode: 'By Sea',
    rmbRate: 43.1,
    qty: 250,
    currency: 'RMB',
    amountRmb: 500,
    pieces: 2000,
    totalWeightGrams: 250,
    costPkr: 87.06,
    totalCostPkr: 21766,
    salePricePkr: 500,
    supplier: 'Vendor B',
    paymentMethod: 'Cash',
    paidAmount: 0,
    remarks: '',
  };
  db.inventory = [legacyItem];
  db.purchases = [oldPurchase];

  const editedCalc = calcUnitBasedPurchaseTotals({
    unit: 'Gram',
    pieces: 2400,
    totalWeightGrams: 300,
    rate: 2,
    freightTotal: 0,
    currencyRate: 43.1,
  });
  const editedPurchase: PurchaseRecord = {
    ...oldPurchase,
    qty: editedCalc.effectiveQty,
    amountRmb: editedCalc.amountRmb,
    pieces: 2400,
    totalWeightGrams: 300,
    costPerGramPkr: editedCalc.costPerGramPkr,
    totalCostPkr: Math.round(editedCalc.totalLotCostAuditPkr),
  };

  const { updatedItem } = applyEditPurchaseUpdate(db, editedPurchase);
  assert.ok(updatedItem);
  assert.equal(updatedItem.inHand, 300);
  assert.equal(updatedItem.pieces, 2400);
  assert.equal(updatedItem.totalWeightGrams, 300);
  assert.equal(editedCalc.amountRmb, 600); // 300 × 2
  assert.equal(editedCalc.oneTpWeightGrams, 125); // (300 / 2400) × 1000
});
