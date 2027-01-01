import assert from 'node:assert/strict';
import test from 'node:test';
import type { ABMSDatabase, InventoryItem, PartyRecord, PurchaseRecord } from '../types/abms';
import {
  applyDeletePurchase,
  applyEditPurchaseUpdate,
  buildVendorLedgerRows,
  computePartyBalance,
  createQuickVendor,
  getUnifiedVendors,
  linkLegacyPurchaseToVendor,
  partitionLegacyPurchases,
} from './calculations';
import { computeVendorPurchaseRmb } from './stockMovements';
import { createEmptyWorkspaceDatabase } from './seedData';

function makeTestDb(): {
  db: ABMSDatabase;
  vendorA: PartyRecord;
  vendorB: PartyRecord;
} {
  const base = createEmptyWorkspaceDatabase('owner@test.com', 'Test Gems');
  const vendorA: PartyRecord = {
    id: 'vend_a',
    type: 'vendor',
    name: 'Vendor A Gems',
    phone: '0300-1111111',
    city: 'Lahore',
    openingBalance: 0,
  };
  const vendorB: PartyRecord = {
    id: 'vend_b',
    type: 'vendor',
    name: 'Vendor B Traders',
    phone: '0321-2222222',
    city: 'Karachi',
    openingBalance: 0,
  };
  return {
    db: { ...base, parties: [vendorA, vendorB] },
    vendorA,
    vendorB,
  };
}

function makePurchase(overrides: Partial<PurchaseRecord> = {}): PurchaseRecord {
  return {
    id: 'pur_1',
    date: '15.01.2026',
    sku: 'NA-001',
    name: 'Ruby Oval Lot',
    category: 'Ruby',
    subCategory: '',
    colour: 'Red',
    size: '6x8',
    shape: 'Oval',
    oneTp: '1TP',
    unit: 'Pcs',
    batch: 'B-1',
    centRmb: 10,
    freight: 0,
    freightMode: 'By Sea',
    rmbRate: 40,
    qty: 100,
    costPkr: 500,
    totalCostPkr: 50000,
    salePricePkr: 700,
    vendorId: 'vend_a',
    supplier: 'Vendor A Gems',
    paymentMethod: 'Cash',
    paidAmount: 20000,
    remarks: '',
    currency: 'RMB',
    amountRmb: 1000,
    pieces: 100,
    totalWeightGrams: 500,
    ...overrides,
  };
}

function makeInvItem(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 'inv_1',
    sku: 'NA-001',
    name: 'Ruby Oval Lot',
    category: 'Ruby',
    subCategory: '',
    colour: 'Red',
    size: '6x8',
    shape: 'Oval',
    oneTp: '1TP',
    unit: 'Pcs',
    batch: 'B-1',
    centRmb: 10,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 100,
    pieces: 100,
    totalWeightGrams: 500,
    salePricePkr: 700,
    supplier: 'Vendor A Gems',
    remarks: '',
    updatedAt: '15.01.2026',
    ...overrides,
  };
}

test('Create purchase Rs 50,000 with Rs 20,000 paid shows separate ledger lines and Rs 30,000 balance', () => {
  const { db, vendorA } = makeTestDb();
  const purchase = makePurchase({
    totalCostPkr: 50000,
    paidAmount: 20000,
    vendorId: vendorA.id,
    supplier: vendorA.name,
  });
  db.purchases = [purchase];
  db.inventory = [makeInvItem()];

  const statement = buildVendorLedgerRows(vendorA, db.purchases, [], []);
  assert.equal(statement.rows.length, 2, 'Purchase and paid amount must be separate rows');
  assert.equal(statement.rows[0].type, 'purchase');
  assert.equal(statement.rows[0].payable, 50000);
  assert.equal(statement.rows[0].paid, 0);
  assert.equal(statement.rows[0].balance, 50000);

  assert.equal(statement.rows[1].type, 'purchase_payment');
  assert.equal(statement.rows[1].payable, 0);
  assert.equal(statement.rows[1].paid, 20000);
  assert.equal(statement.rows[1].balance, 30000);
  assert.equal(statement.closingBalance, 30000);

  const partyBal = computePartyBalance(vendorA, [], db.purchases, [], [], [], []);
  assert.equal(partyBal.totalBilled, 50000);
  assert.equal(partyBal.totalPaid, 20000);
  assert.equal(partyBal.balance, 30000);
});

test('Edit purchase changing amount and switching vendor A -> B removes from A and moves cleanly to B', () => {
  const { db, vendorA, vendorB } = makeTestDb();
  const purchase = makePurchase({
    totalCostPkr: 50000,
    paidAmount: 20000,
    amountRmb: 1000,
    vendorId: vendorA.id,
    supplier: vendorA.name,
  });
  db.purchases = [purchase];
  db.inventory = [makeInvItem()];

  const updated = makePurchase({
    ...purchase,
    totalCostPkr: 60000,
    paidAmount: 15000,
    amountRmb: 1200,
    vendorId: vendorB.id,
    supplier: vendorB.name,
    qty: 120,
    pieces: 120,
    totalWeightGrams: 600,
  });

  const editRes = applyEditPurchaseUpdate(db, updated);

  // Vendor A must now have ZERO rows and 0 balance (never stuck in old vendor)
  const stmtA = buildVendorLedgerRows(vendorA, editRes.nextDb.purchases, [], []);
  assert.equal(stmtA.rows.length, 0);
  assert.equal(stmtA.closingBalance, 0);
  assert.equal(computePartyBalance(vendorA, [], editRes.nextDb.purchases).balance, 0);
  assert.equal(computeVendorPurchaseRmb(vendorA.name, editRes.nextDb.purchases, vendorA.id), 0);

  // Vendor B must now have the purchase with Rs 60,000 - Rs 15,000 = Rs 45,000 balance
  const stmtB = buildVendorLedgerRows(vendorB, editRes.nextDb.purchases, [], []);
  assert.equal(stmtB.rows.length, 2);
  assert.equal(stmtB.totalBilled, 60000);
  assert.equal(stmtB.totalPaid, 15000);
  assert.equal(stmtB.closingBalance, 45000);
  assert.equal(computePartyBalance(vendorB, [], editRes.nextDb.purchases).balance, 45000);
  assert.equal(computeVendorPurchaseRmb(vendorB.name, editRes.nextDb.purchases, vendorB.id), 1200);

  // Linked inventory updated by delta (+20 pcs, +100 g)
  assert.equal(editRes.nextDb.inventory[0].pieces, 120);
  assert.equal(editRes.nextDb.inventory[0].totalWeightGrams, 600);
});

test('Delete purchase removes ledger entry, restores vendor balance to 0, and decrements linked stock', () => {
  const { db, vendorA } = makeTestDb();
  const purchase = makePurchase({
    totalCostPkr: 50000,
    paidAmount: 20000,
    qty: 100,
    pieces: 100,
    totalWeightGrams: 500,
  });
  db.purchases = [purchase];
  db.inventory = [makeInvItem({ inHand: 150, pieces: 150, totalWeightGrams: 750 })];

  const delRes = applyDeletePurchase(db, purchase.id);
  assert.equal(delRes.deleted, true);
  assert.equal(delRes.nextDb.purchases.length, 0);

  const stmtA = buildVendorLedgerRows(vendorA, delRes.nextDb.purchases, [], []);
  assert.equal(stmtA.rows.length, 0);
  assert.equal(stmtA.closingBalance, 0);
  assert.equal(computePartyBalance(vendorA, [], delRes.nextDb.purchases).balance, 0);

  // Remaining unrelated stock preserved
  assert.equal(delRes.nextDb.inventory[0].inHand, 50);
  assert.equal(delRes.nextDb.inventory[0].pieces, 50);
  assert.equal(delRes.nextDb.inventory[0].totalWeightGrams, 250);
});

test('Duplicate purchase IDs never double-count in vendor ledger or balance', () => {
  const { vendorA } = makeTestDb();
  const p = makePurchase({ totalCostPkr: 50000, paidAmount: 20000 });
  const duplicated = [p, p];

  const stmt = buildVendorLedgerRows(vendorA, duplicated, [], []);
  assert.equal(stmt.rows.length, 2);
  assert.equal(stmt.closingBalance, 30000);
  assert.equal(computePartyBalance(vendorA, [], duplicated).balance, 30000);
});

test('partitionLegacyPurchases auto-links matching name only and keeps blank/unknown unlinked', () => {
  const { db, vendorA, vendorB } = makeTestDb();
  const matchingLegacy = makePurchase({
    id: 'pur_match',
    vendorId: undefined,
    supplier: 'vendor a gems', // case-insensitive exact match
  });
  const blankLegacy = makePurchase({
    id: 'pur_blank',
    vendorId: undefined,
    supplier: '',
  });
  const unknownLegacy = makePurchase({
    id: 'pur_unknown',
    vendorId: undefined,
    supplier: 'Old Deleted Supplier',
  });

  const part = partitionLegacyPurchases(
    [matchingLegacy, blankLegacy, unknownLegacy],
    db.parties,
  );
  assert.equal(part.changed, true);
  assert.equal(part.autoLinkedCount, 1);
  assert.equal(part.unlinkedPurchases.length, 2);

  const linked = part.nextPurchases.find((p) => p.id === 'pur_match');
  assert.equal(linked?.vendorId, vendorA.id);
  assert.equal(linked?.supplier, vendorA.name);

  // Blank & unknown MUST remain without vendorId
  assert.equal(part.nextPurchases.find((p) => p.id === 'pur_blank')?.vendorId, undefined);
  assert.equal(part.nextPurchases.find((p) => p.id === 'pur_unknown')?.vendorId, undefined);

  // Manual link of blankLegacy to Vendor B works cleanly
  db.purchases = part.nextPurchases;
  const manual = linkLegacyPurchaseToVendor(db, 'pur_blank', vendorB);
  assert.equal(manual.linked, true);
  assert.equal(manual.updatedPurchase?.vendorId, vendorB.id);
  assert.equal(manual.updatedPurchase?.supplier, vendorB.name);
});

test('Quick vendor creation deduplicates unified vendors list without creating separate lists', () => {
  const { db } = makeTestDb();
  const first = createQuickVendor(db.parties, {
    name: 'New Lahore Gems',
    phone: '0333-4444444',
    city: 'Lahore',
  });
  assert.equal(first.ok, true);
  assert.equal(first.created, true);
  assert.equal(getUnifiedVendors(first.nextParties).length, 3);

  const duplicate = createQuickVendor(first.nextParties, {
    name: 'new lahore gems',
    phone: '0333-4444444',
  });
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.created, false);
  assert.equal(duplicate.vendor?.id, first.vendor?.id);
  assert.equal(getUnifiedVendors(duplicate.nextParties).length, 3);
});
