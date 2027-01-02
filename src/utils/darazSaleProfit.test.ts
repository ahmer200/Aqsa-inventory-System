import assert from 'node:assert/strict';
import test from 'node:test';
import type { ABMSDatabase, InventoryItem } from '../types/abms';
import {
  calculateDarazOrderTotals,
  computeDarazKpiSummary,
  createDarazOrder,
  deleteDarazOrder,
  recordDarazOrderPayment,
  transitionDarazOrderStatus,
} from './darazOrders';
import { computeSaleProfitReport } from './saleProfitAnalytics';
import { createInitialDatabase } from './seedData';

function makeDb(): ABMSDatabase {
  const base = createInitialDatabase();
  const inv: InventoryItem = {
    id: 'itm_1',
    sku: 'SKU-1',
    name: 'Ruby Ring',
    category: 'Rings',
    subCategory: '',
    colour: 'Red',
    size: '10',
    shape: 'Oval',
    oneTp: '',
    unit: 'Pcs',
    batch: 'IM',
    centRmb: 10,
    freight: 0,
    freightMode: 'By Air',
    inHand: 20,
    salePricePkr: 1500,
    supplier: 'Imran',
    remarks: '',
    updatedAt: '01.01.2027',
  };
  return {
    ...base,
    settings: { ...base.settings, rmbRate: 45.1 },
    inventory: [inv],
    sales: [],
    cashSales: [],
    saleReturns: [],
    expenses: [],
    damageEntries: [],
    darazOrders: [],
  };
}

test('Daraz order duplicate guard, single-count stock deduction/restoration, and profit math', () => {
  const db0 = makeDb();

  const created = createDarazOrder(db0, {
    orderNo: 'DZ-1001',
    date: '02.01.2027',
    customerName: 'Ali',
    customerPhone: '03001234567',
    city: 'Lahore',
    items: [
      {
        id: 'di_1',
        itemId: 'itm_1',
        sku: 'SKU-1',
        name: 'Ruby Ring',
        unit: 'Pcs',
        qty: 2,
        salePricePkr: 1500,
        costPkrAtOrder: 451,
      },
    ],
    deliveryChargesPkr: 200,
    commissionFeesPkr: 300,
    status: 'Pending',
  });
  assert.equal(created.ok, true);
  assert.equal(created.db.inventory[0].inHand, 20); // Pending does not deduct

  const dup = createDarazOrder(created.db, {
    orderNo: ' dz-1001 ',
    date: '02.01.2027',
    customerName: 'Other',
    customerPhone: '',
    city: '',
    items: created.order!.items,
    deliveryChargesPkr: 0,
    commissionFeesPkr: 0,
  });
  assert.equal(dup.ok, false);

  const totals = calculateDarazOrderTotals({
    items: created.order!.items,
    deliveryChargesPkr: 200,
    commissionFeesPkr: 300,
  });
  assert.equal(totals.grossSalePkr, 3000);
  assert.equal(totals.netReceivablePkr, 2500);
  assert.equal(totals.totalCostPkr, 902);
  assert.equal(totals.profitPkr, 1598);

  // Packed deducts stock once
  const packed = transitionDarazOrderStatus(created.db, created.order!.id, 'Packed');
  assert.equal(packed.db.inventory[0].inHand, 18);
  assert.equal(packed.order!.stockDeducted, true);

  // Shipped & Delivered must NOT deduct again
  const shipped = transitionDarazOrderStatus(packed.db, created.order!.id, 'Shipped');
  assert.equal(shipped.db.inventory[0].inHand, 18);

  const delivered = transitionDarazOrderStatus(shipped.db, created.order!.id, 'Delivered');
  assert.equal(delivered.db.inventory[0].inHand, 18);

  // Returned restores stock once
  const returned = transitionDarazOrderStatus(delivered.db, created.order!.id, 'Returned');
  assert.equal(returned.db.inventory[0].inHand, 20);
  assert.equal(returned.order!.stockDeducted, false);

  // Cancelled after Returned must NOT double-restore
  const cancelled = transitionDarazOrderStatus(returned.db, created.order!.id, 'Cancelled');
  assert.equal(cancelled.db.inventory[0].inHand, 20);

  // Payment received & receivable balance
  const paid = recordDarazOrderPayment(delivered.db, created.order!.id, 1000, '02.01.2027');
  const kpi = computeDarazKpiSummary(paid.db.darazOrders!);
  assert.equal(kpi.totalSalePkr, 3000);
  assert.equal(kpi.totalNetReceivablePkr, 2500);
  assert.equal(kpi.receivableBalancePkr, 1500);

  // Deleting packed order restores stock once
  const del = deleteDarazOrder(packed.db, created.order!.id);
  assert.equal(del.db.inventory[0].inHand, 20);
});

test('Sale & Profit analytics combines Counter + Daraz, deducts returns/expenses/damage, excludes Cancelled', () => {
  let db = makeDb();
  const dz = createDarazOrder(db, {
    orderNo: 'DZ-2001',
    date: '02.01.2027',
    customerName: 'Sara',
    customerPhone: '',
    city: 'Karachi',
    items: [
      {
        id: 'di_1',
        itemId: 'itm_1',
        sku: 'SKU-1',
        name: 'Ruby Ring',
        unit: 'Pcs',
        qty: 1,
        salePricePkr: 2000,
        costPkrAtOrder: 500,
      },
    ],
    deliveryChargesPkr: 100,
    commissionFeesPkr: 200,
    status: 'Delivered',
  });
  db = dz.db;

  const dzCancelled = createDarazOrder(db, {
    orderNo: 'DZ-CANCEL',
    date: '02.01.2027',
    customerName: 'X',
    customerPhone: '',
    city: '',
    items: dz.order!.items,
    deliveryChargesPkr: 0,
    commissionFeesPkr: 0,
    status: 'Cancelled',
  });
  db = dzCancelled.db;

  db.cashSales = [
    {
      id: 'cs_1',
      date: '02.01.2027',
      itemId: 'itm_1',
      sku: 'SKU-1',
      itemName: 'Ruby Ring',
      unit: 'Pcs',
      qty: 1,
      rate: 1000,
      discount: 0,
      total: 1000,
      costPkrAtSale: 0,
      customerName: 'Walk-in',
      method: 'Cash',
      note: 'Walk-in',
      createdAt: '02.01.2027',
      createdAtMs: Date.now(),
      createdBy: 'Owner',
      createdByEmail: 'a@b.com',
    },
  ];
  db.expenses = [
    {
      id: 'ex_1',
      kind: 'expense',
      date: '02.01.2027',
      category: 'Rent',
      detail: 'Shop rent',
      amount: 400,
      paidBy: 'Cash',
      createdAt: '02.01.2027',
    },
  ];
  db.damageEntries = [
    {
      id: 'dmg_1',
      damageNo: 'DMG-1',
      date: '02.01.2027',
      batch: 'IM',
      itemId: 'itm_1',
      sku: 'SKU-1',
      itemName: 'Ruby Ring',
      unit: 'Pcs',
      qty: 1,
      reason: 'Broken',
      createdAt: '02.01.2027',
      createdAtMs: Date.now(),
      createdBy: 'Owner',
      createdByEmail: 'a@b.com',
    },
  ];

  const report = computeSaleProfitReport(db, 'today', {
    now: new Date(2027, 0, 2, 12, 0, 0),
    isNaGemsWorkspace: true,
  });

  // Total sale = Cash 1000 + Daraz 2000 (Cancelled excluded!)
  assert.equal(report.totalSalePkr, 3000);
  assert.equal(report.darazOrdersCount, 1);
  assert.equal(report.darazSalePkr, 2000);
  assert.equal(report.totalExpensePkr, 400);
  assert.equal(report.totalDamageLossPkr, 451); // 1 * (10 * 45.1)
  // Cost = 500 + fees 300 = 800; Gross = 3000 - 800 = 2200; Net = 2200 - 400 - 451 = 1349
  assert.equal(report.netProfitPkr, 1349);
  assert.equal(report.isLoss, false);
  assert.ok(report.moneyWherePie.length >= 3);
});
