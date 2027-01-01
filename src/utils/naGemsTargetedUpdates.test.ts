import assert from 'node:assert/strict';
import test from 'node:test';
import type { PartyRecord } from '../types/abms';
import { computePartyBalance } from './calculations';
import { upsertNaGemsPurchaseBatchAam } from './naGemsPurchaseBatchAam';
import { upsertNaGemsPurchaseBatchIm } from './naGemsPurchaseBatchIm';
import {
  countRemainingAngoothiInDb,
  linkNaGemsBatchToVendor,
  replaceAngoothiWithRingInName,
  runNaGemsAngoothiToRing,
  runNaGemsBatchVendorAutoLink,
} from './naGemsTargetedUpdates';
import { createEmptyWorkspaceDatabase, createInitialDatabase } from './seedData';
import { computeVendorPurchaseRmb } from './stockMovements';

function buildNaGemsDbWithVendors(vendors: PartyRecord[]) {
  const base = createInitialDatabase();
  const aam = upsertNaGemsPurchaseBatchAam(base.inventory, base.purchases, true);
  const im = upsertNaGemsPurchaseBatchIm(aam.inventory, aam.purchases, true);
  return {
    ...base,
    inventory: im.inventory,
    purchases: im.purchases,
    parties: [...base.parties, ...vendors],
  };
}

test('replaceAngoothiWithRingInName replaces whole word case-insensitively and preserves rest', () => {
  assert.deepEqual(replaceAngoothiWithRingInName('Lahori Angoothi Aqeeq'), {
    nextName: 'Lahori Ring Aqeeq',
    changed: true,
  });
  assert.deepEqual(replaceAngoothiWithRingInName('china angoothi 10x14'), {
    nextName: 'china Ring 10x14',
    changed: true,
  });
  assert.deepEqual(replaceAngoothiWithRingInName('Feroza Bracelet'), {
    nextName: 'Feroza Bracelet',
    changed: false,
  });
});

test('runNaGemsAngoothiToRing updates all 45 Batch IM Angoothi items in NA Gems only, preserving qty/rate/batch', () => {
  const db = buildNaGemsDbWithVendors([]);
  const otherCompany = createEmptyWorkspaceDatabase('other@company.com', 'Other');
  otherCompany.inventory = [
    {
      ...db.inventory[0],
      id: 'other_inv_1',
      name: 'Special Angoothi Gold',
      inHand: 12,
    },
  ];

  // Other company MUST remain untouched
  const otherRes = runNaGemsAngoothiToRing(otherCompany, false);
  assert.equal(otherRes.changed, false);
  assert.equal(otherRes.db.inventory[0].name, 'Special Angoothi Gold');

  const beforeIm1 = db.inventory.find((i) => i.id === 'inv_na_im_001')!;
  // Inject legacy 'Angoothi' category, remarks, and masterData category to verify 100% full cleanup
  const dirtyDb = {
    ...db,
    masterData: {
      ...db.masterData,
      categories: ['Angoothi', 'Challa', 'Ring'],
    },
    inventory: db.inventory.map((it) =>
      it.batch === 'Aam' && /ring/i.test(it.name)
        ? { ...it, category: 'Angoothi', remarks: 'Old Angoothi note' }
        : it.id === 'inv_na_im_001'
        ? { ...it, category: 'Angoothi' }
        : it,
    ),
  };
  const beforeCount = countRemainingAngoothiInDb(dirtyDb);
  assert.ok(beforeCount.total > 0);
  assert.ok(beforeCount.byBatch['Aam']?.categoryCount >= 1);
  assert.ok(beforeCount.byBatch['IM']?.nameCount === 45);
  assert.equal(beforeCount.masterCategoriesHasAngoothi, true);

  const res = runNaGemsAngoothiToRing(dirtyDb, true);
  assert.equal(res.changed, true);
  assert.equal(res.angoothiInventoryCount, 59); // 45 Batch IM + 14 Batch Aam category rows!
  assert.equal(res.angoothiPurchaseCount, 45);
  assert.equal(res.masterCategoriesChanged, true);

  const afterIm1 = res.db.inventory.find((i) => i.id === 'inv_na_im_001')!;
  assert.equal(afterIm1.name, 'Lahori Ring');
  assert.equal(afterIm1.category, 'Ring');
  assert.equal(afterIm1.inHand, beforeIm1.inHand);
  assert.equal(afterIm1.centRmb, beforeIm1.centRmb);
  assert.equal(afterIm1.batch, beforeIm1.batch);
  assert.equal(afterIm1.sku, beforeIm1.sku);

  // Confirm ZERO occurrences remain anywhere across all batches & categories
  const afterCount = countRemainingAngoothiInDb(res.db);
  assert.equal(afterCount.total, 0);
  assert.equal(res.db.masterData.categories.filter((c) => c === 'Ring').length, 1);

  // Idempotent on second run
  const second = runNaGemsAngoothiToRing(res.db, true);
  assert.equal(second.changed, false);
});

test('runNaGemsBatchVendorAutoLink links IM & Aam strictly to exact existing vendors and moves from old vendor without doubling', () => {
  const imran: PartyRecord = {
    id: 'ven_imran_si',
    type: 'vendor',
    name: 'Imran Bhai S.I Gems',
    phone: '0300-1111111',
    city: 'Lahore',
    openingBalance: 0,
  };
  const aamir: PartyRecord = {
    id: 'ven_aamir_f',
    type: 'vendor',
    name: 'Aamir Farooqi Khi',
    phone: '0300-2222222',
    city: 'Karachi',
    openingBalance: 0,
  };
  const oldVendor: PartyRecord = {
    id: 'ven_old',
    type: 'vendor',
    name: 'Purana Vendor',
    phone: '0300-9999999',
    city: 'Lahore',
    openingBalance: 0,
  };

  let db = buildNaGemsDbWithVendors([imran, aamir, oldVendor]);
  // Put one IM purchase and one unrelated custom batch under oldVendor
  db = {
    ...db,
    purchases: [
      ...db.purchases.map((p) =>
        p.id === 'pur_na_im_001'
          ? { ...p, vendorId: oldVendor.id, supplier: oldVendor.name, totalCostPkr: 5000 }
          : p,
      ),
      {
        id: 'pur_other_batch',
        date: '30.12.2026',
        sku: 'NA-999',
        name: 'Other Item',
        category: 'Glass',
        subCategory: '',
        colour: '',
        size: '',
        shape: '',
        oneTp: '',
        unit: 'Pcs',
        batch: 'CustomBatch',
        centRmb: 1,
        freight: 0,
        freightMode: 'By Sea',
        rmbRate: 43,
        qty: 10,
        costPkr: 43,
        totalCostPkr: 430,
        salePricePkr: 0,
        vendorId: oldVendor.id,
        supplier: oldVendor.name,
        paymentMethod: 'Cash',
        paidAmount: 0,
        remarks: '',
      },
    ],
  };

  // Non-owner workspace untouched
  assert.equal(runNaGemsBatchVendorAutoLink(db, false).changed, false);

  const report = runNaGemsBatchVendorAutoLink(db, true);
  assert.equal(report.changed, true);
  assert.equal(report.pendingManualReview.length, 0);
  assert.equal(report.imResolution.status, 'exact');
  assert.equal(report.aamResolution.status, 'exact');
  assert.equal(report.db.parties.length, db.parties.length); // NO new vendor created!

  // Batch IM: 59 inventory & 59 purchases linked strictly to Imran Bhai S.I Gems
  const imInv = report.db.inventory.filter((i) => i.batch === 'IM');
  const imPur = report.db.purchases.filter((p) => p.batch === 'IM');
  assert.equal(imInv.length, 59);
  assert.equal(imPur.length, 59);
  assert.ok(imInv.every((i) => i.supplier === imran.name));
  assert.ok(imPur.every((p) => p.vendorId === imran.id && p.supplier === imran.name));

  // Batch Aam: 157 inventory & 157 purchases linked strictly to Aamir Farooqi Khi
  const aamInv = report.db.inventory.filter((i) => i.batch === 'Aam');
  const aamPur = report.db.purchases.filter((p) => p.batch === 'Aam');
  assert.equal(aamInv.length, 157);
  assert.equal(aamPur.length, 157);
  assert.ok(aamInv.every((i) => i.supplier === aamir.name));
  assert.ok(aamPur.every((p) => p.vendorId === aamir.id && p.supplier === aamir.name));

  // Old vendor NO LONGER owns IM-001 (only CustomBatch Rs 430 remains!)
  assert.equal(
    computePartyBalance(oldVendor, report.db.sales, report.db.purchases).balance,
    430,
  );
  assert.equal(
    computePartyBalance(imran, report.db.sales, report.db.purchases).balance,
    5000,
  );
  assert.equal(
    Number(computeVendorPurchaseRmb(imran.name, report.db.purchases, imran.id).toFixed(2)),
    26155.14,
  );
  assert.equal(
    Number(computeVendorPurchaseRmb(aamir.name, report.db.purchases, aamir.id).toFixed(2)),
    90484.37,
  );

  // Other batch untouched
  const customPur = report.db.purchases.find((p) => p.id === 'pur_other_batch')!;
  assert.equal(customPur.vendorId, oldVendor.id);
  assert.equal(customPur.supplier, oldVendor.name);
});

test('runNaGemsBatchVendorAutoLink stops and flags manual review on spelling mismatch or duplicate vendor', () => {
  const typoVendor: PartyRecord = {
    id: 'ven_amir_typo',
    type: 'vendor',
    name: 'Amir Farooqi', // single 'A' spelling difference!
    phone: '0300-2222222',
    city: 'Lahore',
    openingBalance: 0,
  };
  const dupImran1: PartyRecord = {
    id: 'ven_imran_1',
    type: 'vendor',
    name: 'Imran Bhai S.I Gems',
    phone: '',
    city: '',
    openingBalance: 0,
  };
  const dupImran2: PartyRecord = {
    id: 'ven_imran_2',
    type: 'vendor',
    name: 'Imran Bhai  S.I Gems',
    phone: '',
    city: '',
    openingBalance: 0,
  };

  const db = buildNaGemsDbWithVendors([typoVendor, dupImran1, dupImran2]);
  const report = runNaGemsBatchVendorAutoLink(db, true);

  assert.equal(report.changed, false); // NEVER guesses!
  assert.equal(report.imResolution.status, 'ambiguous');
  assert.equal(report.imResolution.candidates.length, 2);
  assert.equal(report.aamResolution.status, 'similar');
  assert.equal(report.aamResolution.candidates[0].id, typoVendor.id);
  assert.equal(report.pendingManualReview.length, 2);

  // Manual 1-click confirmation works cleanly afterwards
  const linked = linkNaGemsBatchToVendor(report.db, 'Aam', typoVendor, true);
  assert.equal(linked.changed, true);
  assert.equal(linked.linkedPurchaseCount, 157);
  assert.ok(linked.vendorPurchaseRmb > 0);
});

test('runNaGemsBatchVendorAutoLink surfaces exact name saved as customer without auto-linking', () => {
  const wronglyTypedImran: PartyRecord = {
    id: 'cust_imran_si',
    type: 'customer',
    name: 'Imran Bhai S.I Gems',
    phone: '0300-1111111',
    city: 'Lahore',
    openingBalance: 0,
  };
  const db = buildNaGemsDbWithVendors([wronglyTypedImran]);
  const report = runNaGemsBatchVendorAutoLink(db, true);
  assert.equal(report.changed, false);
  assert.equal(report.imResolution.status, 'similar');
  assert.equal(report.imResolution.candidates[0].id, wronglyTypedImran.id);
  assert.equal(report.imResolution.unlinkedPurchaseCount, 59);
  assert.equal(report.aamResolution.unlinkedPurchaseCount, 157);
});
