import assert from 'node:assert/strict';
import test from 'node:test';
import type { InventoryItem } from '../types/abms';
import {
  applyCreateProductionOrder,
  applyDeleteProductionOrder,
  applyEditProductionOrder,
  applyKarigarPayment,
  applyReceiveProduction,
  computeKarigarLedgers,
  computeReceiveCostPreview,
} from './production';
import { createInitialDatabase } from './seedData';

function buildProductionTestDb() {
  const base = createInitialDatabase();
  const casting: InventoryItem = {
    id: 'inv_casting',
    sku: 'NA-200',
    name: 'Casting Silver Mix',
    category: 'Casting',
    subCategory: '',
    colour: '',
    size: '',
    shape: '',
    oneTp: '',
    unit: 'Gram',
    batch: 'Aam',
    centRmb: 0.05,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 1500,
    salePricePkr: 0,
    supplier: 'Lahore Cast',
    remarks: '',
    updatedAt: '30.12.2026',
    costPerGramPkr: 2, // Rs 2 / gram => 1000g = Rs 2000
  };
  const dana: InventoryItem = {
    id: 'inv_dana',
    sku: 'NA-201',
    name: 'Aqeeq Dana Oval',
    category: 'Dana',
    subCategory: '',
    colour: '',
    size: '',
    shape: 'Oval',
    oneTp: '',
    unit: 'Pcs',
    batch: 'Aam',
    centRmb: 1,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 500,
    salePricePkr: 0,
    supplier: 'Stones Vendor',
    remarks: '',
    updatedAt: '30.12.2026',
    costPerGramPkr: 40, // Rs 40 / dana => 200 pcs = Rs 8000
  };
  return {
    ...base,
    masterData: { ...base.masterData, lastSkuNumber: 299 },
    inventory: [casting, dana, ...base.inventory],
    sales: [],
    karigars: [],
    productionOrders: [],
    karigarPayments: [],
  };
}

test('Exact user cost formula: Casting 2000 + Dana (200x40=8000) + Mazdori (200x100=20000) = 30000 / 200 = Rs 150/ring', () => {
  const db = buildProductionTestDb();

  // Step 1: Issue 1000 Gram Casting + 200 Pcs Dana
  const issued = applyCreateProductionOrder(db, {
    date: '30.12.2026',
    karigarName: 'Ustad Imran',
    ringDesignName: 'Aqeeq Silver Oval #1',
    materials: [
      { itemId: 'inv_casting', issuedQty: 1000, ratePerUnit: 2, isDana: false },
      { itemId: 'inv_dana', issuedQty: 200, ratePerUnit: 40, isDana: true },
    ],
  });

  assert.equal(issued.order.prodNo, 'PRD-001');
  assert.equal(issued.order.status, 'Pending');
  assert.equal(issued.db.sales.length, 0); // NEVER recorded as a Sale!
  assert.equal(issued.db.inventory.find((i) => i.id === 'inv_casting')!.inHand, 500);
  assert.equal(issued.db.inventory.find((i) => i.id === 'inv_dana')!.inHand, 300);

  // Step 3: Live preview matches exact example
  const preview = computeReceiveCostPreview(issued.order, {
    ringsProduced: 200,
    mazdoriPerRing: 100,
    danaPerRing: 1,
    returnedByLine: {},
    wastageByLine: {},
  });
  assert.equal(preview.valid, true);
  assert.equal(preview.materialCostPkr, 2000);
  assert.equal(preview.danaCostPkr, 8000);
  assert.equal(preview.mazdoriTotalPkr, 20000);
  assert.equal(preview.totalCostPkr, 30000);
  assert.equal(preview.costPerRingPkr, 150);

  // Step 2 & 4: Receive rings & auto-add Angoothi to Inventory as NA-300
  const rcv = applyReceiveProduction(issued.db, {
    orderId: issued.order.id,
    date: '31.12.2026',
    ringsProduced: 200,
    mazdoriPerRing: 100,
    danaPerRing: 1,
    returnedByLine: {},
    wastageByLine: {},
  });
  assert.equal(rcv.order.status, 'Completed');
  assert.equal(rcv.ringItem.sku, 'NA-300');
  assert.equal(rcv.ringItem.category, 'Angoothi');
  assert.equal(rcv.ringItem.unit, 'Pcs');
  assert.equal(rcv.ringItem.inHand, 200);
  assert.equal(rcv.ringItem.costPerGramPkr, 150);
  assert.equal(rcv.mergedIntoExisting, false);
  assert.ok(rcv.ringItem.remarks.includes('PRD-001'));
  assert.ok(rcv.ringItem.remarks.includes('Ustad Imran'));

  // Karigar khaata reflects Rs 20,000 payable
  const ledgers1 = computeKarigarLedgers(rcv.db.karigars!, rcv.db.productionOrders!, rcv.db.karigarPayments!);
  assert.equal(ledgers1.length, 1);
  assert.equal(ledgers1[0].totalMazdoriBani, 20000);
  assert.equal(ledgers1[0].balanceDue, 20000);

  // Paying Rs 7,500 reduces balance due to Rs 12,500
  const paid = applyKarigarPayment(rcv.db, {
    karigarId: issued.karigar.id,
    karigarName: issued.karigar.name,
    amount: 7500,
    method: 'Cash',
  });
  const ledgers2 = computeKarigarLedgers(paid.db.karigars!, paid.db.productionOrders!, paid.db.karigarPayments!);
  assert.equal(ledgers2[0].totalPaid, 7500);
  assert.equal(ledgers2[0].balanceDue, 12500);
});

test('Returned material reduces cost & returns to stock; wastage stays in cost & does NOT return to stock', () => {
  const db = buildProductionTestDb();
  const issued = applyCreateProductionOrder(db, {
    karigarName: 'Ustad Bilal',
    ringDesignName: 'Challa Ring',
    materials: [
      { itemId: 'inv_casting', issuedQty: 1000, ratePerUnit: 2, isDana: false },
      { itemId: 'inv_dana', issuedQty: 100, ratePerUnit: 40, isDana: true },
    ],
  });

  const castingLine = issued.order.materials[0];
  const rcv = applyReceiveProduction(issued.db, {
    orderId: issued.order.id,
    ringsProduced: 50,
    mazdoriPerRing: 100,
    danaPerRing: 1,
    returnedByLine: { [castingLine.id]: 200 }, // Rs 400 returned to stock!
    wastageByLine: { [castingLine.id]: 100 },  // Rs 200 wastage stays in cost!
    keepPending: true,
  });

  // Casting: started 1500, issued 1000 (500 left), returned 200 => 700 inHand (100 wastage NOT returned!)
  assert.equal(rcv.db.inventory.find((i) => i.id === 'inv_casting')!.inHand, 700);
  // Material cost: (1000 - 200) * 2 = 1600 (includes 200 wastage!)
  assert.equal(rcv.receiveRecord.materialCostPkr, 1600);
  // Dana cost: 50 * 1 * 40 = 2000; Mazdori: 50 * 100 = 5000; Total = 8600 / 50 = 172
  assert.equal(rcv.receiveRecord.danaCostPkr, 2000);
  assert.equal(rcv.receiveRecord.mazdoriTotalPkr, 5000);
  assert.equal(rcv.receiveRecord.totalCostPkr, 8600);
  assert.equal(rcv.receiveRecord.costPerRingPkr, 172);
  // Order stays Pending because keepPending=true
  assert.equal(rcv.order.status, 'Pending');
});

test('Different mazdori rings stay strictly separate; exact same ring+mazdori+cost merges qty', () => {
  const db = buildProductionTestDb();
  const o1 = applyCreateProductionOrder(db, {
    karigarName: 'Ali',
    ringDesignName: 'Royal Ring',
    materials: [{ itemId: 'inv_casting', issuedQty: 100, ratePerUnit: 2, isDana: false }],
  });
  const r1 = applyReceiveProduction(o1.db, {
    orderId: o1.order.id,
    ringsProduced: 10,
    mazdoriPerRing: 55,
    danaPerRing: 0,
    returnedByLine: {},
    wastageByLine: {},
  });
  assert.equal(r1.ringItem.sku, 'NA-300');

  // Same design name, DIFFERENT mazdori (1000 vs 55) => MUST create NEW SKU NA-301!
  const o2 = applyCreateProductionOrder(r1.db, {
    karigarName: 'Ali',
    ringDesignName: 'Royal Ring',
    materials: [{ itemId: 'inv_casting', issuedQty: 100, ratePerUnit: 2, isDana: false }],
  });
  const r2 = applyReceiveProduction(o2.db, {
    orderId: o2.order.id,
    ringsProduced: 10,
    mazdoriPerRing: 1000,
    danaPerRing: 0,
    returnedByLine: {},
    wastageByLine: {},
  });
  assert.equal(r2.ringItem.sku, 'NA-301');
  assert.equal(r2.mergedIntoExisting, false);

  // Same design, SAME mazdori (55), SAME cost (75) => MUST merge into NA-300!
  const o3 = applyCreateProductionOrder(r2.db, {
    karigarName: 'Ali',
    ringDesignName: 'Royal Ring',
    materials: [{ itemId: 'inv_casting', issuedQty: 100, ratePerUnit: 2, isDana: false }],
  });
  const r3 = applyReceiveProduction(o3.db, {
    orderId: o3.order.id,
    ringsProduced: 10,
    mazdoriPerRing: 55,
    danaPerRing: 0,
    returnedByLine: {},
    wastageByLine: {},
  });
  assert.equal(r3.mergedIntoExisting, true);
  assert.equal(r3.ringItem.sku, 'NA-300');
  assert.equal(r3.ringItem.inHand, 20);
});

test('Stock over-issue is blocked; edit & delete reverse stock, rings, and karigar ledger cleanly', () => {
  const db = buildProductionTestDb();
  assert.throws(() =>
    applyCreateProductionOrder(db, {
      karigarName: 'Test',
      ringDesignName: 'Ring X',
      materials: [{ itemId: 'inv_casting', issuedQty: 99999, ratePerUnit: 2, isDana: false }],
    }),
  );

  const issued = applyCreateProductionOrder(db, {
    karigarName: 'Ustad Zain',
    ringDesignName: 'Ring Z',
    materials: [{ itemId: 'inv_casting', issuedQty: 500, ratePerUnit: 2, isDana: false }],
  });
  assert.equal(issued.db.inventory.find((i) => i.id === 'inv_casting')!.inHand, 1000);

  // Edit issued qty 500 -> 600 deducts only delta 100
  const edited = applyEditProductionOrder(issued.db, {
    orderId: issued.order.id,
    updatedLineQtys: { [issued.order.materials[0].id]: 600 },
  });
  assert.equal(edited.db.inventory.find((i) => i.id === 'inv_casting')!.inHand, 900);

  // Receive 10 rings, then delete order => casting restored to 1500, ring SKU removed, mazdori cleared
  const rcv = applyReceiveProduction(edited.db, {
    orderId: edited.order.id,
    ringsProduced: 10,
    mazdoriPerRing: 100,
    danaPerRing: 0,
    returnedByLine: { [edited.order.materials[0].id]: 100 }, // 100 already returned -> 1000 inHand
    wastageByLine: {},
  });
  assert.equal(rcv.db.inventory.find((i) => i.id === 'inv_casting')!.inHand, 1000);

  const del = applyDeleteProductionOrder(rcv.db, edited.order.id);
  assert.equal(del.db.productionOrders!.length, 0);
  // Restored 600 - 100 = 500 => back to exact original 1500!
  assert.equal(del.db.inventory.find((i) => i.id === 'inv_casting')!.inHand, 1500);
  assert.equal(del.db.inventory.some((i) => i.sku === rcv.ringItem.sku), false);
  assert.equal(del.db.masterData.lastSkuNumber, 300); // Deleted SKU number NEVER reused!
});
