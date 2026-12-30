import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCreateSaleReturn,
  applyDispatchInvoice,
  computeDashboardMetrics,
  computePartyBalance,
} from './calculations';
import { upsertNaGemsPurchaseBatchIm } from './naGemsPurchaseBatchIm';
import { createInitialDatabase } from './seedData';
import {
  applyCancelCustomerSaleReturn,
  applyCancelDamageEntry,
  applyCancelGoodsReturn,
  applyCancelStockAdjustment,
  applyCreateDamageEntry,
  applyCreateGoodsReturn,
  applyCreateStockAdjustment,
  computeVendorGoodsReturnRmb,
  getActiveSaleReturns,
} from './stockMovements';

const OWNER_USER = createInitialDatabase().users[0];

test('Goods Return (GR-1): auto-locks 6-dec RMB rate, deducts stock, blocks over-qty, preserves purchase, and cancels cleanly', () => {
  const base = createInitialDatabase();
  const withIm = upsertNaGemsPurchaseBatchIm(base.inventory, base.purchases, true);
  const vendor = {
    id: 'vend_china',
    type: 'vendor' as const,
    name: 'China Ring Supplier',
    phone: '',
    city: 'Yiwu',
    openingBalance: 0,
  };
  const db = {
    ...base,
    inventory: withIm.inventory,
    purchases: withIm.purchases,
    parties: [...base.parties, vendor],
  };

  const targetItem = db.inventory.find((i) => i.id === 'inv_na_im_001')!;
  const origPurchaseCount = db.purchases.length;
  const origPurchaseRate = db.purchases.find((p) => p.id === 'pur_na_im_001')!.centRmb;

  // Over-stock return must fail
  const overRes = applyCreateGoodsReturn(db, OWNER_USER, {
    vendorId: vendor.id,
    vendorName: vendor.name,
    date: '29.12.2026',
    batch: 'IM',
    itemId: targetItem.id,
    qty: 99999,
    reason: 'Defective',
  });
  assert.equal(overRes.ok, false);
  assert.match(overRes.error || '', /cannot exceed available stock/i);

  // Valid return uses auto-locked 0.371230 RMB rate
  const grRes = applyCreateGoodsReturn(db, OWNER_USER, {
    vendorId: vendor.id,
    vendorName: vendor.name,
    date: '29.12.2026',
    batch: 'IM',
    itemId: targetItem.id,
    qty: 100,
    reason: 'Finish defect',
  });
  assert.equal(grRes.ok, true);
  assert.equal(grRes.record?.returnNo, 'GR-1');
  assert.equal(grRes.record?.rateRmb, 0.371230);
  assert.equal(grRes.record?.amountRmb, 37.123);

  // Stock deducted, original purchase untouched
  const afterItem = grRes.db.inventory.find((i) => i.id === targetItem.id)!;
  assert.equal(afterItem.inHand, 1151);
  assert.equal(grRes.db.purchases.length, origPurchaseCount);
  assert.equal(grRes.db.purchases.find((p) => p.id === 'pur_na_im_001')!.centRmb, origPurchaseRate);
  assert.equal(
    computeVendorGoodsReturnRmb(vendor.name, vendor.id, grRes.db.goodsReturns),
    37.123,
  );

  // Cancel restores stock & clears vendor RMB return
  const cancelRes = applyCancelGoodsReturn(grRes.db, grRes.record!.id);
  assert.equal(cancelRes.ok, true);
  assert.equal(cancelRes.db.inventory.find((i) => i.id === targetItem.id)!.inHand, 1251);
  assert.equal(
    computeVendorGoodsReturnRmb(vendor.name, vendor.id, cancelRes.db.goodsReturns),
    0,
  );
});

test('Damage / Toot Phoot (DMG-1): deducts stock without touching vendor payable, cancels cleanly', () => {
  const base = createInitialDatabase();
  const item = base.inventory[0];
  const startQty = item.inHand;

  const over = applyCreateDamageEntry(base, OWNER_USER, {
    date: '29.12.2026',
    batch: item.batch,
    itemId: item.id,
    qty: startQty + 50,
    reason: 'Broken',
  });
  assert.equal(over.ok, false);

  const created = applyCreateDamageEntry(base, OWNER_USER, {
    date: '29.12.2026',
    batch: item.batch,
    itemId: item.id,
    qty: 5,
    reason: 'Cracked in transit',
  });
  assert.equal(created.ok, true);
  assert.equal(created.record?.damageNo, 'DMG-1');
  assert.equal(created.db.inventory.find((i) => i.id === item.id)!.inHand, startQty - 5);
  assert.equal((created.db.goodsReturns || []).length, 0);

  const cancelled = applyCancelDamageEntry(created.db, created.record!.id);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.db.inventory.find((i) => i.id === item.id)!.inHand, startQty);
});

test('Stock Adjustment (ADJ-1): handles increase/decrease, blocks negative stock, reverses on cancel', () => {
  const base = createInitialDatabase();
  const item = base.inventory[0];
  const startQty = item.inHand;

  const inc = applyCreateStockAdjustment(base, OWNER_USER, {
    date: '29.12.2026',
    batch: item.batch,
    itemId: item.id,
    direction: 'increase',
    qty: 10,
    reason: 'Physical recount extra',
  });
  assert.equal(inc.ok, true);
  assert.equal(inc.record?.adjNo, 'ADJ-1');
  assert.equal(inc.record?.previousQty, startQty);
  assert.equal(inc.record?.newQty, startQty + 10);

  const decTooMuch = applyCreateStockAdjustment(inc.db, OWNER_USER, {
    date: '29.12.2026',
    batch: item.batch,
    itemId: item.id,
    direction: 'decrease',
    qty: startQty + 50,
    reason: 'Bad count',
  });
  assert.equal(decTooMuch.ok, false);

  const dec = applyCreateStockAdjustment(inc.db, OWNER_USER, {
    date: '29.12.2026',
    batch: item.batch,
    itemId: item.id,
    direction: 'decrease',
    qty: 4,
    reason: 'Weight variance',
  });
  assert.equal(dec.ok, true);
  assert.equal(dec.record?.adjNo, 'ADJ-2');
  assert.equal(dec.db.inventory.find((i) => i.id === item.id)!.inHand, startQty + 6);

  const undoDec = applyCancelStockAdjustment(dec.db, dec.record!.id);
  assert.equal(undoDec.ok, true);
  assert.equal(undoDec.db.inventory.find((i) => i.id === item.id)!.inHand, startQty + 10);

  const undoInc = applyCancelStockAdjustment(undoDec.db, inc.record!.id);
  assert.equal(undoInc.ok, true);
  assert.equal(undoInc.db.inventory.find((i) => i.id === item.id)!.inHand, startQty);
});

test('Cancelling a Customer Sale Return restores customer balance, removes returned stock, and keeps original sale intact', () => {
  const base = createInitialDatabase();
  const sale = base.sales[0];
  const cust = base.parties.find((p) => p.type === 'customer')!;
  const origItemId = sale.items[0].itemId;
  const startStock = base.inventory.find((i) => i.id === origItemId)!.inHand;
  const balBefore = computePartyBalance(cust, base.sales, base.purchases, base.saleReturns);

  const dispatchedRes = base.sales[0].dispatched
    ? { ok: true, db: base }
    : applyDispatchInvoice(base, sale.id, OWNER_USER);
  assert.equal(dispatchedRes.ok, true);
  const stockAfterDispatch = dispatchedRes.db.inventory.find((i) => i.id === origItemId)!.inHand;

  const retRes = applyCreateSaleReturn(dispatchedRes.db, {
    invoiceId: sale.id,
    items: [{ itemId: origItemId, sku: sale.items[0].sku, qty: 2 }],
    reason: 'Exchange',
    actor: OWNER_USER,
  });
  assert.equal(retRes.ok, true);
  const sr = retRes.returnInvoice!;
  assert.equal(retRes.db.inventory.find((i) => i.id === origItemId)!.inHand, stockAfterDispatch + 2);

  const cancelRes = applyCancelCustomerSaleReturn(retRes.db, sr.id);
  assert.equal(cancelRes.ok, true);
  assert.equal(
    cancelRes.db.inventory.find((i) => i.id === origItemId)!.inHand,
    stockAfterDispatch,
  );
  assert.ok(cancelRes.db.cancelledSaleReturnIds?.includes(sr.id));
  assert.equal(cancelRes.db.sales.find((s) => s.id === sale.id)?.returned, false);

  const activeReturns = getActiveSaleReturns(
    cancelRes.db.saleReturns,
    cancelRes.db.cancelledSaleReturnIds,
  );
  assert.equal(activeReturns.length, 0);

  const balAfterCancel = computePartyBalance(
    cust,
    cancelRes.db.sales,
    cancelRes.db.purchases,
    activeReturns,
  );
  assert.equal(balAfterCancel.balance, balBefore.balance);

  const metricsAfterCancel = computeDashboardMetrics(cancelRes.db);
  assert.equal(metricsAfterCancel.paymentDue, computeDashboardMetrics(dispatchedRes.db).paymentDue);
  assert.ok(startStock >= stockAfterDispatch);
});
