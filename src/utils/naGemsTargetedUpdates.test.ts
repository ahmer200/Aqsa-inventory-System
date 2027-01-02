import assert from 'node:assert/strict';
import test from 'node:test';
import type { PartyRecord } from '../types/abms';
import {
  buildVendorLedgerRows,
  collectNaGemsMissingRateGroups,
  computeNaGemsVendorPkrSummary,
  computePartyBalance,
  computeVendorReportTotals,
} from './calculations';
import { upsertNaGemsPurchaseBatchAam } from './naGemsPurchaseBatchAam';
import { upsertNaGemsPurchaseBatchIm } from './naGemsPurchaseBatchIm';
import {
  applyNaGemsTargetVendorRmbRate,
  countRemainingAngoothiInDb,
  inspectBatchPb9Azm,
  linkNaGemsBatchToVendor,
  NA_GEMS_TARGET_RMB_RATE,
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

test('Batch PB:9 AZM links strictly to existing Aazam Bhai HDD, inspects diff vs 763.60 RMB, and stays absent when missing', () => {
  const aazam: PartyRecord = {
    id: 'ven_aazam_hdd',
    type: 'vendor',
    name: 'Aazam Bhai HDD',
    phone: '0300-3333333',
    city: 'Karachi',
    openingBalance: 0,
  };
  const oldVendor: PartyRecord = {
    id: 'ven_prev_pb9',
    type: 'vendor',
    name: 'Purana Vendor PB9',
    phone: '',
    city: '',
    openingBalance: 0,
  };

  // When PB:9 AZM is missing from database, nothing is created or flagged
  const emptyDb = buildNaGemsDbWithVendors([aazam]);
  const emptyInspect = inspectBatchPb9Azm(emptyDb);
  assert.equal(emptyInspect.found, false);
  const emptyReport = runNaGemsBatchVendorAutoLink(emptyDb, true);
  assert.equal(emptyReport.pb9AzmInspection.found, false);
  assert.equal(emptyReport.pendingManualReview.some((r) => r.batch === 'PB:9 AZM'), false);

  // When PB:9 AZM exists with exact 23,000 pcs @ 0.0332 = 763.60 RMB
  const exactDb = {
    ...emptyDb,
    parties: [...emptyDb.parties, oldVendor],
    inventory: [
      ...emptyDb.inventory,
      {
        id: 'inv_pb9_1',
        sku: 'NA-PB9-1',
        name: 'Black Glass OS',
        category: 'Glass',
        subCategory: '',
        colour: 'Black',
        size: '',
        shape: 'OS',
        oneTp: '',
        unit: 'Pcs',
        batch: 'PB:9 AZM',
        centRmb: 0.0332,
        freight: 0,
        freightMode: 'By Sea' as const,
        rmbRate: 0,
        costPkr: 0,
        salePricePkr: 0,
        inHand: 23000,
        supplier: oldVendor.name,
        remarks: '',
        updatedAt: '01.01.2027',
      },
    ],
    purchases: [
      ...emptyDb.purchases,
      {
        id: 'pur_pb9_1',
        date: '01.01.2027',
        sku: 'NA-PB9-1',
        name: 'Black Glass OS',
        category: 'Glass',
        subCategory: '',
        colour: 'Black',
        size: '',
        shape: 'OS',
        oneTp: '',
        unit: 'Pcs',
        batch: 'PB:9 AZM',
        centRmb: 0.0332,
        freight: 0,
        freightMode: 'By Sea' as const,
        rmbRate: 0,
        qty: 23000,
        costPkr: 0,
        totalCostPkr: 0,
        currency: 'RMB' as const,
        amountRmb: 763.6,
        salePricePkr: 0,
        vendorId: oldVendor.id,
        supplier: oldVendor.name,
        paymentMethod: 'Cash' as const,
        paidAmount: 0,
        remarks: '',
      },
    ],
  };

  // Non-owner workspace untouched
  assert.equal(runNaGemsBatchVendorAutoLink(exactDb, false).changed, false);

  const report = runNaGemsBatchVendorAutoLink(exactDb, true);
  assert.equal(report.pb9AzmInspection.found, true);
  assert.equal(report.pb9AzmInspection.totalPieces, 23000);
  assert.equal(report.pb9AzmInspection.totalRmb, 763.6);
  assert.equal(report.pb9AzmInspection.matchesExpectedRmb, true);
  assert.equal(report.pb9AzmInspection.diffFromExpectedRmb, 0);
  assert.equal(report.db.parties.length, exactDb.parties.length); // no new vendor created!

  const linkedPur = report.db.purchases.find((p) => p.id === 'pur_pb9_1')!;
  const linkedInv = report.db.inventory.find((i) => i.id === 'inv_pb9_1')!;
  assert.equal(linkedPur.vendorId, aazam.id);
  assert.equal(linkedPur.supplier, aazam.name);
  assert.equal(linkedInv.supplier, aazam.name);
  assert.equal(linkedPur.qty, 23000);
  assert.equal(linkedPur.centRmb, 0.0332);
  assert.equal(linkedPur.amountRmb, 763.6);
  assert.equal(computeVendorPurchaseRmb(oldVendor.name, report.db.purchases, oldVendor.id), 0);
  assert.equal(computeVendorPurchaseRmb(aazam.name, report.db.purchases, aazam.id), 763.6);

  // Discrepancy check when amount differs from 763.60 RMB
  const diffDb = {
    ...exactDb,
    purchases: exactDb.purchases.map((p) =>
      p.id === 'pur_pb9_1' ? { ...p, qty: 20000, amountRmb: 664 } : p,
    ),
  };
  const diffInspect = inspectBatchPb9Azm(diffDb);
  assert.equal(diffInspect.matchesExpectedRmb, false);
  assert.equal(diffInspect.diffFromExpectedRmb, -99.6);
});

test('NA Gems PKR vendor summary never guesses missing rmbRate, converts strictly with stored rate, and preserves rate across batch upserts', () => {
  const imran: PartyRecord = {
    id: 'ven_imran_si',
    type: 'vendor',
    name: 'Imran Bhai S.I Gems',
    phone: '',
    city: 'Lahore',
    openingBalance: 0,
  };
  const aamir: PartyRecord = {
    id: 'ven_aamir_f',
    type: 'vendor',
    name: 'Aamir Farooqi Khi',
    phone: '',
    city: 'Karachi',
    openingBalance: 0,
  };

  const linked = runNaGemsBatchVendorAutoLink(buildNaGemsDbWithVendors([imran, aamir]), true);
  // Seed batches have rmbRate: 0 -> MUST NOT guess any PKR rate!
  const missingSummaryIm = computeNaGemsVendorPkrSummary(imran, linked.db.purchases, []);
  assert.equal(missingSummaryIm.missingRatePurchaseCount, 59);
  assert.equal(missingSummaryIm.totalBilledPkr, 0);
  assert.equal(missingSummaryIm.totalRmbAmount, 26155.14);

  const missingSummaryAam = computeNaGemsVendorPkrSummary(aamir, linked.db.purchases, []);
  assert.equal(missingSummaryAam.missingRatePurchaseCount, 157);
  assert.equal(missingSummaryAam.totalBilledPkr, 0);
  assert.equal(missingSummaryAam.totalRmbAmount, 90484.37);

  const groups = collectNaGemsMissingRateGroups(linked.db.purchases, linked.db.parties);
  assert.equal(groups.length, 2);

  // Simulate owner entering rate 43.10 ONLY for Batch IM (never mutating qty/centRmb/amountRmb)
  const ratedPurchases = linked.db.purchases.map((p) =>
    p.batch === 'IM' ? { ...p, rmbRate: 43.1 } : p,
  );
  const payment = {
    id: 'vp_im_1',
    date: '01.01.2027',
    vendorId: imran.id,
    vendorName: imran.name,
    amount: 100000,
    method: 'Cash' as const,
    note: 'Advance',
    createdAt: '01.01.2027 10:00 AM',
    createdAtMs: 1798797600000,
    createdBy: 'Owner',
    createdByEmail: 'ahmer.iqbal.khan@gmail.com',
  };
  const ratedSummaryIm = computeNaGemsVendorPkrSummary(imran, ratedPurchases, [payment]);
  assert.equal(ratedSummaryIm.missingRatePurchaseCount, 0);
  assert.equal(ratedSummaryIm.storedRatePurchaseCount, 59);
  assert.ok(Math.abs(ratedSummaryIm.totalBilledPkr - 1127286.53) <= 0.5);
  assert.equal(ratedSummaryIm.totalPaidPkr, 100000);
  assert.equal(
    ratedSummaryIm.balancePkr,
    Math.round((ratedSummaryIm.totalBilledPkr - 100000) * 100) / 100,
  );

  // Ledger rows with convertRmbUsingStoredRate=true show rate breakdown; false leaves other companies untouched!
  const naLedger = buildVendorLedgerRows(imran, ratedPurchases, [payment], [], true);
  assert.equal(naLedger.missingRatePurchaseCount, 0);
  assert.equal(naLedger.rows.find((r) => r.type === 'purchase')?.rmbRateUsed, 43.1);
  assert.ok((naLedger.rows.find((r) => r.type === 'purchase')?.payable ?? 0) > 0);

  const otherCompanyLedger = buildVendorLedgerRows(imran, ratedPurchases, [payment], [], false);
  assert.equal(otherCompanyLedger.totalBilled, 0); // untouched legacy behavior!
  assert.equal(otherCompanyLedger.rows.find((r) => r.type === 'purchase')?.rmbRateUsed, undefined);

  // Re-running upsert MUST preserve user-entered rmbRate > 0!
  const reUpsertIm = upsertNaGemsPurchaseBatchIm(linked.db.inventory, ratedPurchases, true);
  assert.ok(reUpsertIm.purchases.filter((p) => p.batch === 'IM').every((p) => p.rmbRate === 43.1));

  const ratedAamPurchases = ratedPurchases.map((p) =>
    p.batch === 'Aam' ? { ...p, rmbRate: 42.5 } : p,
  );
  const reUpsertAam = upsertNaGemsPurchaseBatchAam(linked.db.inventory, ratedAamPurchases, true);
  assert.ok(
    reUpsertAam.purchases.filter((p) => p.batch === 'Aam').every((p) => p.rmbRate === 42.5),
  );
});

test('applyNaGemsTargetVendorRmbRate applies 45.1 strictly to IM, Aam, and PB:9 AZM without touching 0.0332 centRmb or other companies', () => {
  const imran: PartyRecord = {
    id: 'ven_imran_si',
    type: 'vendor',
    name: 'Imran Bhai S.I Gems',
    phone: '',
    city: 'Lahore',
    openingBalance: 0,
  };
  const aamir: PartyRecord = {
    id: 'ven_aamir_f',
    type: 'vendor',
    name: 'Aamir Farooqi Khi',
    phone: '',
    city: 'Karachi',
    openingBalance: 0,
  };
  const aazam: PartyRecord = {
    id: 'ven_aazam_hdd',
    type: 'vendor',
    name: 'Aazam Bhai HDD',
    phone: '',
    city: 'Karachi',
    openingBalance: 0,
  };
  const otherVendor: PartyRecord = {
    id: 'ven_other',
    type: 'vendor',
    name: 'Other Vendor',
    phone: '',
    city: 'Lahore',
    openingBalance: 0,
  };

  const base = buildNaGemsDbWithVendors([imran, aamir, aazam, otherVendor]);
  const withPb9AndOther = {
    ...base,
    purchases: [
      ...base.purchases,
      {
        id: 'pur_pb9_1',
        date: '01.01.2027',
        sku: 'NA-PB9-1',
        name: 'Black Glass OS',
        category: 'Glass',
        subCategory: '',
        colour: 'Black',
        size: '',
        shape: 'OS',
        oneTp: '',
        unit: 'Pcs',
        batch: 'PB:9 AZM',
        centRmb: 0.0332, // per-piece price — MUST NOT be confused with rmbRate!
        freight: 0,
        freightMode: 'By Sea' as const,
        rmbRate: 0,
        qty: 23000,
        costPkr: 0,
        totalCostPkr: 0,
        currency: 'RMB' as const,
        amountRmb: 763.6,
        salePricePkr: 0,
        vendorId: aazam.id,
        supplier: aazam.name,
        paymentMethod: 'Cash' as const,
        paidAmount: 0,
        remarks: '',
      },
      {
        id: 'pur_other_rmb',
        date: '01.01.2027',
        sku: 'OTH-1',
        name: 'Unrelated Item',
        category: 'Stone',
        subCategory: '',
        colour: '',
        size: '',
        shape: '',
        oneTp: '',
        unit: 'Pcs',
        batch: 'OtherBatch',
        centRmb: 5,
        freight: 0,
        freightMode: 'By Sea' as const,
        rmbRate: 0,
        qty: 10,
        costPkr: 0,
        totalCostPkr: 0,
        currency: 'RMB' as const,
        amountRmb: 50,
        salePricePkr: 0,
        vendorId: otherVendor.id,
        supplier: otherVendor.name,
        paymentMethod: 'Cash' as const,
        paidAmount: 0,
        remarks: '',
      },
    ],
  };

  // Non-owner workspace MUST remain untouched
  assert.equal(applyNaGemsTargetVendorRmbRate(withPb9AndOther, false).changed, false);

  const linked = runNaGemsBatchVendorAutoLink(withPb9AndOther, true);
  const res = applyNaGemsTargetVendorRmbRate(linked.db, true, NA_GEMS_TARGET_RMB_RATE);
  assert.equal(res.changed, true);
  assert.equal(res.batchImUpdatedCount, 59);
  assert.equal(res.batchAamUpdatedCount, 157);
  assert.equal(res.batchPb9UpdatedCount, 1);
  assert.equal(res.updatedCount, 217);

  // Unrelated vendor MUST stay at rmbRate: 0
  assert.equal(res.db.purchases.find((p) => p.id === 'pur_other_rmb')?.rmbRate, 0);

  // PB:9 AZM Black Glass OS keeps centRmb = 0.0332, qty = 23000, amountRmb = 763.60, rmbRate = 45.1
  const pb9 = res.db.purchases.find((p) => p.id === 'pur_pb9_1')!;
  assert.equal(pb9.centRmb, 0.0332);
  assert.equal(pb9.qty, 23000);
  assert.equal(pb9.amountRmb, 763.6);
  assert.equal(pb9.rmbRate, 45.1);

  const imSummary = computeNaGemsVendorPkrSummary(imran, res.db.purchases, []);
  const aamSummary = computeNaGemsVendorPkrSummary(aamir, res.db.purchases, []);
  const aazamSummary = computeNaGemsVendorPkrSummary(aazam, res.db.purchases, []);

  assert.equal(imSummary.missingRatePurchaseCount, 0);
  assert.equal(aamSummary.missingRatePurchaseCount, 0);
  assert.equal(aazamSummary.missingRatePurchaseCount, 0);
  assert.ok(imSummary.totalBilledPkr > 0);
  assert.ok(aamSummary.totalBilledPkr > 0);
  assert.equal(aazamSummary.totalBilledPkr, 34438.36);

  console.log('EXACT PKR SUMMARY @ 45.1:', {
    imran: { rmb: imSummary.totalRmbAmount, pkr: imSummary.totalBilledPkr },
    aamir: { rmb: aamSummary.totalRmbAmount, pkr: aamSummary.totalBilledPkr },
    aazam: { rmb: aazamSummary.totalRmbAmount, pkr: aazamSummary.totalBilledPkr },
  });

  // Idempotent on second run & never overwrites custom user rate
  assert.equal(applyNaGemsTargetVendorRmbRate(res.db, true).changed, false);
  const customDb = {
    ...res.db,
    purchases: res.db.purchases.map((p) =>
      p.id === 'pur_pb9_1' ? { ...p, rmbRate: 44.0 } : p,
    ),
  };
  const afterCustom = applyNaGemsTargetVendorRmbRate(customDb, true);
  assert.equal(afterCustom.changed, false);
  assert.equal(afterCustom.db.purchases.find((p) => p.id === 'pur_pb9_1')?.rmbRate, 44.0);

  // Batch upserts preserve rmbRate = 45.1 (never reset to 0!)
  const reIm = upsertNaGemsPurchaseBatchIm(res.db.inventory, res.db.purchases, true);
  assert.ok(reIm.purchases.filter((p) => p.batch === 'IM').every((p) => p.rmbRate === 45.1));
  const reAam = upsertNaGemsPurchaseBatchAam(res.db.inventory, res.db.purchases, true);
  assert.ok(reAam.purchases.filter((p) => p.batch === 'Aam').every((p) => p.rmbRate === 45.1));
});

test('Report 7 (Vendor Ledger) matches Vendors screen PKR totals for NA Gems (45.1 rate) and leaves other companies unchanged', () => {
  const imran: PartyRecord = { id: 'v_imran', type: 'vendor', name: 'Imran Bhai S.I Gems', phone: '0300-1111111', city: 'Hyd', openingBalance: 0 };
  const aamir: PartyRecord = { id: 'v_aamir', type: 'vendor', name: 'Aamir Farooqi Khi', phone: '0300-2222222', city: 'Khi', openingBalance: 0 };
  const aazam: PartyRecord = { id: 'v_aazam', type: 'vendor', name: 'Aazam Bhai HDD', phone: '0300-3333333', city: 'Hyd', openingBalance: 0 };

  let db = buildNaGemsDbWithVendors([imran, aamir, aazam]);
  db = {
    ...db,
    purchases: [
      ...db.purchases,
      {
        id: 'pur_pb9_1',
        date: '10/03/2026',
        sku: 'NA-PB9-1',
        name: 'Black Glass OS',
        category: 'Glass',
        subCategory: '',
        colour: 'Black',
        size: '',
        shape: 'OS',
        oneTp: '',
        unit: 'Pcs',
        supplier: 'Aazam Bhai HDD',
        vendorId: aazam.id,
        batch: 'PB:9 AZM',
        qty: 23000,
        centRmb: 0.0332,
        freight: 0,
        rmbRate: 0,
        currency: 'RMB',
        amountRmb: 763.6,
        costPkr: 0,
        totalCostPkr: 0,
        salePricePkr: 0,
        paidAmount: 0,
        paymentMethod: 'Cash',
        freightMode: 'By Sea',
        remarks: '',
      },
    ],
    vendorPayments: [
      { id: 'vp_1', date: '15/03/2026', vendorId: aamir.id, vendorName: aamir.name, amount: 100000, method: 'Bank', note: '', isAdvance: false, advanceAmount: 0, createdAt: '15/03/2026', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'owner@test.com' },
      { id: 'vp_2', date: '15/03/2026', vendorId: aazam.id, vendorName: aazam.name, amount: 10000, method: 'Cash', note: '', isAdvance: false, advanceAmount: 0, createdAt: '15/03/2026', createdAtMs: 2, createdBy: 'Owner', createdByEmail: 'owner@test.com' },
      { id: 'vp_3', date: '15/03/2026', vendorId: imran.id, vendorName: imran.name, amount: 60000, method: 'Bank', note: '', isAdvance: false, advanceAmount: 0, createdAt: '15/03/2026', createdAtMs: 3, createdBy: 'Owner', createdByEmail: 'owner@test.com' },
    ],
  };

  db = runNaGemsBatchVendorAutoLink(db, true).db;
  db = applyNaGemsTargetVendorRmbRate(db, true).db;

  // Inject a duplicate purchase ID to verify report never double-counts
  const purchasesWithDup = [...db.purchases, db.purchases[0]];

  const aamirRep = computeVendorReportTotals(aamir, db.sales, purchasesWithDup, [], db.vendorPayments, [], [], [], true);
  const aazamRep = computeVendorReportTotals(aazam, db.sales, purchasesWithDup, [], db.vendorPayments, [], [], [], true);
  const imranRep = computeVendorReportTotals(imran, db.sales, purchasesWithDup, [], db.vendorPayments, [], [], [], true);

  assert.equal(aamirRep.purchases, 4080845);
  assert.equal(aamirRep.paid, 100000);
  assert.equal(aamirRep.balance, 3980845);

  assert.equal(aazamRep.purchases, 34438);
  assert.equal(aazamRep.paid, 10000);
  assert.equal(aazamRep.balance, 24438);

  assert.equal(imranRep.purchases, 1179597);
  assert.equal(imranRep.paid, 60000);
  assert.equal(imranRep.balance, 1119597);

  // Confirm Vendors screen & Report match identically for all 3 vendors
  for (const [v, rep] of [[aamir, aamirRep], [aazam, aazamRep], [imran, imranRep]] as const) {
    const scr = computeNaGemsVendorPkrSummary(v, purchasesWithDup, db.vendorPayments, []);
    assert.equal(rep.purchases, Math.round(scr.totalBilledPkr));
    assert.equal(rep.paid, Math.round(scr.totalPaidPkr));
    assert.equal(rep.balance, rep.opening + rep.purchases - rep.paid);
  }

  // Non-NA-Gems workspace keeps existing computePartyBalance behavior untouched
  const otherRep = computeVendorReportTotals(aazam, db.sales, db.purchases, [], db.vendorPayments, [], [], [], false);
  const rawBal = computePartyBalance(aazam, db.sales, db.purchases, [], db.vendorPayments, [], []);
  assert.equal(otherRep.purchases, rawBal.totalBilled);
  assert.equal(otherRep.balance, rawBal.balance);
  assert.equal(otherRep.purchases, 0);
});
