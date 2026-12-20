import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCreateSaleReturn,
  applyDispatchInvoice,
  applyRevertDispatchBlocked,
  applyStaffPermissionUpdate,
  applyUpdateInvoiceDeliveryDate,
  buildInvoiceQrUrl,
  calcCostPkr,
  calcRmbTotal,
  calculatePricedRate,
  canAddQuantityToCart,
  canDeleteCategory,
  canUserCreateSaleReturn,
  canUserDispatch,
  computeDailyClosing,
  computeDashboardMetrics,
  computePartyBalance,
  computeReservedStockByItem,
  formatCategoryWithSub,
  generateNextInvoiceNo,
  generateNextReturnNo,
  generateNextSku,
  getAvailableStockForItem,
  getInvoiceReturnSummary,
  getShipmentStatus,
  getSubCategoriesForCategory,
  resolveCheckoutShippingAddress,
  resolveInvoiceAddresses,
} from './calculations';
import { createInitialDatabase } from './seedData';

test('seed invoice NA-1215 math and dashboard metrics match specification', () => {
  const db = createInitialDatabase();
  const inv = db.sales.find((s) => s.invoiceNo === 'NA-1215');
  assert.ok(inv, 'Seed invoice NA-1215 must exist');
  assert.equal(inv.customerName, 'Mr. Sajid Bhai (BHP)');
  assert.equal(inv.city, 'Bahawalpur');
  assert.equal(inv.date, '15.12.2026');
  assert.equal(inv.subtotal, 106880);
  assert.equal(inv.courierCharges, 2890);
  assert.equal(inv.grandTotal, 109770);

  const metrics = computeDashboardMetrics(db);
  assert.equal(metrics.paymentDue, 109770);
  assert.equal(metrics.pendingSaleCount, 1);
  assert.equal(metrics.notDispatchedCount, 1);
  assert.equal(metrics.lowStockCount, 0);
  assert.equal(metrics.onlinePendingCount, 0);
});

test('inventory RMB total and PKR cost formulas are accurate', () => {
  assert.equal(calcRmbTotal(25, 240), 6000);
  assert.equal(calcCostPkr(240, 15, 39.5), 10073);
});

test('shipment status calculates Paid, Partial, and Unpaid automatically', () => {
  assert.equal(getShipmentStatus(50000, 50000), 'Paid');
  assert.equal(getShipmentStatus(50000, 60000), 'Paid');
  assert.equal(getShipmentStatus(50000, 15000), 'Partial');
  assert.equal(getShipmentStatus(50000, 0), 'Unpaid');
});

test('SKU and Invoice auto-numbering increment cleanly', () => {
  const db = createInitialDatabase();
  assert.equal(generateNextSku(db.inventory), 'ABMS-002');
  assert.equal(generateNextInvoiceNo(db.sales), 'NA-1216');
});

test('sale pricing modes and anti-overselling guard work properly', () => {
  assert.equal(calculatePricedRate(10000, '+10%', 0), 11000);
  assert.equal(calculatePricedRate(10000, '+15%', 0), 11500);
  assert.equal(calculatePricedRate(10000, '+20%', 0), 12000);
  assert.equal(calculatePricedRate(10000, 'custom%', 25), 12500);
  assert.equal(calculatePricedRate(10000, 'manual', 13750), 13750);

  assert.equal(canAddQuantityToCart(10, 4, 6).ok, true);
  assert.equal(canAddQuantityToCart(10, 4, 7).ok, false);
  assert.equal(canAddQuantityToCart(10, 0, 0).ok, false);
});

test('invoice QR URL builds expected query parameters', () => {
  const url = buildInvoiceQrUrl('https://abms.example.com/', {
    invoiceNo: 'NA-1215',
    customerName: 'Mr. Sajid Bhai (BHP)',
    city: 'Bahawalpur',
    grandTotal: 109770,
    date: '15.12.2026',
  });
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('inv'), 'NA-1215');
  assert.equal(parsed.searchParams.get('cust'), 'Mr. Sajid Bhai (BHP)');
  assert.equal(parsed.searchParams.get('city'), 'Bahawalpur');
  assert.equal(parsed.searchParams.get('amt'), '109770');
  assert.equal(parsed.searchParams.get('date'), '15.12.2026');
});

test('daily closing and party balance reflect live transactions', () => {
  const db = createInitialDatabase();
  const closing = computeDailyClosing(db, '15.12.2026');
  assert.equal(closing.todaySale, 109770);
  assert.equal(closing.netClosing, 0);

  const cust = db.parties.find((p) => p.type === 'customer')!;
  const bal = computePartyBalance(cust, db.sales, db.purchases);
  assert.equal(bal.totalBilled, 109770);
  assert.equal(bal.balance, 109770);
});

test('customer billing and per-invoice shipping address resolution behaves properly', () => {
  const db = createInitialDatabase();
  const billing = 'Shop 4, Liberty Market,\nGulberg III, Lahore';

  // Empty shipping falls back to customer billing address
  assert.equal(resolveCheckoutShippingAddress('', billing), billing);
  assert.equal(resolveCheckoutShippingAddress('   ', billing), billing);
  assert.equal(
    resolveCheckoutShippingAddress('House 22, Model Town, Lahore', billing),
    'House 22, Model Town, Lahore',
  );

  const customer = {
    id: 'cust_test_1',
    type: 'customer' as const,
    name: 'Kashif Gems',
    phone: '03211234567',
    city: 'Lahore',
    billingAddress: billing,
    email: 'kashif@example.com',
    ntnCnic: '35202-1234567-1',
    openingBalance: 0,
  };

  // Same shipping as billing -> showShipTo is false
  const sameSale = {
    ...db.sales[0],
    id: 'sale_same',
    invoiceNo: 'NA-1216',
    customerName: customer.name,
    customerPhone: customer.phone,
    billingAddress: billing,
    city: customer.city,
    shippingAddress: '  Shop 4, Liberty Market, Gulberg III, Lahore  ',
  };
  const resSame = resolveInvoiceAddresses(sameSale, [customer]);
  assert.equal(resSame.billingAddress, billing);
  assert.equal(resSame.showShipTo, false);

  // Empty shipping -> falls back to billing & showShipTo is false
  const emptyShipSale = { ...sameSale, shippingAddress: '' };
  const resEmpty = resolveInvoiceAddresses(emptyShipSale, [customer]);
  assert.equal(resEmpty.shippingAddress, billing);
  assert.equal(resEmpty.showShipTo, false);

  // Different shipping -> showShipTo is true, and later customer edit does NOT change old invoice snapshot
  const diffSale = {
    ...sameSale,
    id: 'sale_diff',
    invoiceNo: 'NA-1217',
    shippingAddress: 'House 22, Model Town, Lahore',
  };
  const editedCustomer = { ...customer, billingAddress: 'New Plaza 99, DHA, Lahore' };
  const resDiff = resolveInvoiceAddresses(diffSale, [editedCustomer]);
  assert.equal(resDiff.billingAddress, billing);
  assert.equal(resDiff.shippingAddress, 'House 22, Model Town, Lahore');
  assert.equal(resDiff.showShipTo, true);

  // Seed NA-1215 with Mr. Sajid Bhai remains intact
  const sajidSale = db.sales[0];
  const resSajid = resolveInvoiceAddresses(sajidSale, db.parties);
  assert.equal(resSajid.customerName, 'Mr. Sajid Bhai (BHP)');
  assert.equal(resSajid.customerPhone, '03000000000');
  assert.equal(resSajid.city, 'Bahawalpur');
  assert.equal(resSajid.shippingAddress, 'Main Bazar, Bahawalpur');
  assert.equal(resSajid.showShipTo, true);
});

test('sub-category helpers filter by parent category, guard category deletion, and format display', () => {
  const db = createInitialDatabase();
  const extraMaster = {
    ...db.masterData,
    categories: [...db.masterData.categories, 'Ruby', 'UnusedCat'],
    subCategories: [
      ...db.masterData.subCategories,
      { id: 'sub_ruby_1', name: 'Heated', category: 'Ruby' },
      { id: 'sub_ruby_2', name: 'Natural', category: 'Ruby' },
    ],
  };

  const czSubs = getSubCategoriesForCategory(extraMaster.subCategories, 'CZ');
  assert.equal(czSubs.length, 1);
  assert.equal(czSubs[0].name, 'Machine Cut');

  const rubySubs = getSubCategoriesForCategory(extraMaster.subCategories, 'ruby');
  assert.deepEqual(
    rubySubs.map((s) => s.name),
    ['Heated', 'Natural'],
  );
  assert.equal(getSubCategoriesForCategory(extraMaster.subCategories, 'UnusedCat').length, 0);

  // Blocked when sub-categories exist
  const delRuby = canDeleteCategory('Ruby', extraMaster, db.inventory, db.purchases);
  assert.equal(delRuby.ok, false);
  assert.match(delRuby.reason || '', /sub-categor/i);

  // Blocked when stock or purchases reference category even without sub-categories
  const noSubsMaster = { ...extraMaster, subCategories: [] };
  const delCz = canDeleteCategory('CZ', noSubsMaster, db.inventory, db.purchases);
  assert.equal(delCz.ok, false);
  assert.match(delCz.reason || '', /stock item/i);

  // Allowed when unused
  const delUnused = canDeleteCategory('UnusedCat', extraMaster, db.inventory, db.purchases);
  assert.equal(delUnused.ok, true);

  // Formatting
  assert.equal(formatCategoryWithSub('CZ', 'Machine Cut'), 'CZ · Machine Cut');
  assert.equal(formatCategoryWithSub('Natural Stone', ''), 'Natural Stone');
  assert.equal(formatCategoryWithSub('', ''), '—');
});

test('NA-1215 reserves stock without double-deduction and computes available quantity', () => {
  const db = createInitialDatabase();
  const invItem = db.inventory[0];
  assert.equal(invItem.inHand, 25);

  const reserved = computeReservedStockByItem(db.sales);
  assert.equal(reserved[invItem.id], 6.68);
  assert.equal(getAvailableStockForItem(invItem, db.sales), 18.32);
  assert.equal(db.sales[0].dispatched, false);
  assert.equal(db.sales[0].stockDeducted, false);
});

test('dispatch permissions, idempotent stock deduction, irreversible lock, and delivery date edit', () => {
  const db = createInitialDatabase();
  const owner = db.users[0];
  const staffNoPerm = {
    id: 'staff_1',
    name: 'Ali',
    email: 'ali@example.com',
    role: 'Staff' as const,
    active: true,
    locked: false,
    allowedScreens: ['dashboard' as const, 'sale' as const],
    allowedReports: [1 as const],
    permissions: {
      canEdit: true,
      canDelete: false,
      canChat: true,
      canDispatch: false,
      canCreateSaleReturn: false,
    },
  };
  const dbWithStaff = { ...db, users: [...db.users, staffNoPerm] };

  assert.equal(canUserDispatch(owner), true);
  assert.equal(canUserDispatch(staffNoPerm), false);
  assert.equal(canUserCreateSaleReturn(owner), true);
  assert.equal(canUserCreateSaleReturn(staffNoPerm), false);

  // Staff cannot update permissions
  const staffPermTry = applyStaffPermissionUpdate(dbWithStaff, staffNoPerm, staffNoPerm.id, {
    canDispatch: true,
  });
  assert.equal(staffPermTry.ok, false);

  // Staff without permission cannot dispatch
  const unauthDispatch = applyDispatchInvoice(dbWithStaff, 'sale_na_1215', staffNoPerm);
  assert.equal(unauthDispatch.ok, false);
  assert.equal(unauthDispatch.db.inventory[0].inHand, 25);

  // Owner grants canDispatch
  const granted = applyStaffPermissionUpdate(dbWithStaff, owner, staffNoPerm.id, {
    canDispatch: true,
  });
  assert.equal(granted.ok, true);
  const staffWithDispatch = granted.db.users.find((u) => u.id === staffNoPerm.id)!;
  assert.equal(canUserDispatch(staffWithDispatch), true);

  // Owner updates delivery date
  const dateUpdated = applyUpdateInvoiceDeliveryDate(granted.db, 'sale_na_1215', '25.12.2026');
  assert.equal(dateUpdated.ok, true);
  assert.equal(dateUpdated.db.sales[0].expectedDelivery, '25.12.2026');

  // Authorized staff dispatches -> deducts 6.68 from 25 -> 18.32 ONCE
  const firstDispatch = applyDispatchInvoice(
    dateUpdated.db,
    'sale_na_1215',
    staffWithDispatch,
    '18.12.2026',
    '18.12.2026 14:30 PKT',
  );
  assert.equal(firstDispatch.ok, true);
  assert.equal(firstDispatch.alreadyDispatched, false);
  assert.equal(firstDispatch.db.inventory[0].inHand, 18.32);
  assert.equal(firstDispatch.db.sales[0].dispatched, true);
  assert.equal(firstDispatch.db.sales[0].stockDeducted, true);
  assert.equal(firstDispatch.db.sales[0].dispatchedBy, 'Ali');
  assert.equal(firstDispatch.db.sales[0].dispatchedAt, '18.12.2026 14:30 PKT');

  // Calling dispatch a second time must NOT deduct stock again
  const secondDispatch = applyDispatchInvoice(firstDispatch.db, 'sale_na_1215', owner);
  assert.equal(secondDispatch.ok, true);
  assert.equal(secondDispatch.alreadyDispatched, true);
  assert.equal(secondDispatch.db.inventory[0].inHand, 18.32);

  // Reverting dispatch is ALWAYS blocked for everyone including Owner
  assert.equal(applyRevertDispatchBlocked().ok, false);
});

test('sale return enforces permission, dispatched-only, remaining qty, original rate, stock restore, idempotency, and ledger credit', () => {
  const db = createInitialDatabase();
  const owner = db.users[0];
  const staffNoReturn = {
    id: 'staff_ret',
    name: 'Bilal',
    email: 'bilal@example.com',
    role: 'Staff' as const,
    active: true,
    locked: false,
    allowedScreens: ['dashboard' as const, 'sale' as const, 'sale_return' as const],
    allowedReports: [],
    permissions: {
      canEdit: false,
      canDelete: false,
      canChat: false,
      canDispatch: false,
      canCreateSaleReturn: false,
    },
  };

  // Blocked on Not Dispatched invoice
  const retNotDispatched = applyCreateSaleReturn(db, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 1 }],
    actor: owner,
  });
  assert.equal(retNotDispatched.ok, false);
  assert.match(retNotDispatched.error || '', /dispatched/i);

  // Dispatch first -> inHand becomes 18.32
  const dispatchedDb = applyDispatchInvoice(db, 'sale_na_1215', owner).db;
  assert.equal(dispatchedDb.inventory[0].inHand, 18.32);

  // Blocked for unauthorized staff
  const retUnauth = applyCreateSaleReturn(dispatchedDb, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 1 }],
    actor: staffNoReturn,
  });
  assert.equal(retUnauth.ok, false);

  // Over-return blocked
  const overRet = applyCreateSaleReturn(dispatchedDb, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 7 }],
    actor: owner,
  });
  assert.equal(overRet.ok, false);

  // Partial return of 2 KG at original rate (16000) = 32000
  assert.equal(generateNextReturnNo(dispatchedDb.saleReturns), 'SR-1001');
  const partRet = applyCreateSaleReturn(dispatchedDb, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 2 }],
    reason: 'Color mismatch',
    actor: owner,
    nowDate: '19.12.2026',
    nowDateTime: '19.12.2026 11:00 PKT',
  });
  assert.equal(partRet.ok, true);
  assert.equal(partRet.returnInvoice?.returnNo, 'SR-1001');
  assert.equal(partRet.returnInvoice?.totalReturnAmount, 32000);
  assert.equal(partRet.returnInvoice?.createdBy, 'Ahmer Iqbal');
  assert.equal(partRet.db.inventory[0].inHand, 20.32);
  assert.equal(partRet.db.sales[0].returned, false);

  // Idempotency guard with same existingReturnId prevents double stock restore
  const dupRet = applyCreateSaleReturn(partRet.db, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 2 }],
    actor: owner,
    existingReturnId: partRet.returnInvoice!.id,
  });
  assert.equal(dupRet.ok, true);
  assert.equal(dupRet.db.inventory[0].inHand, 20.32);
  assert.equal(dupRet.db.saleReturns.length, 1);

  // Ledger & dashboard reflect partial return credit (109770 - 32000 = 77770)
  const cust = partRet.db.parties.find((p) => p.type === 'customer')!;
  const bal = computePartyBalance(cust, partRet.db.sales, partRet.db.purchases, partRet.db.saleReturns);
  assert.equal(bal.totalReturned, 32000);
  assert.equal(bal.balance, 77770);
  const metrics = computeDashboardMetrics(partRet.db);
  assert.equal(metrics.paymentDue, 77770);

  // Remaining returnable qty is 4.68
  const summary = getInvoiceReturnSummary(partRet.db.sales[0], partRet.db.saleReturns);
  assert.equal(summary.lines[0].qtyAlreadyReturned, 2);
  assert.equal(summary.lines[0].qtyRemaining, 4.68);
  assert.equal(summary.isPartiallyReturned, true);
  assert.equal(summary.isFullyReturned, false);

  // Cannot return 5 KG when only 4.68 KG remains
  const tooMuch = applyCreateSaleReturn(partRet.db, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 5 }],
    actor: owner,
  });
  assert.equal(tooMuch.ok, false);

  // Return remaining 4.68 KG -> restores stock to 25 and marks invoice fully returned
  const fullRet = applyCreateSaleReturn(partRet.db, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: db.inventory[0].id, sku: 'ABMS-001', qty: 4.68 }],
    actor: owner,
  });
  assert.equal(fullRet.ok, true);
  assert.equal(fullRet.returnInvoice?.returnNo, 'SR-1002');
  assert.equal(fullRet.db.inventory[0].inHand, 25);
  assert.equal(fullRet.db.sales[0].returned, true);
});



