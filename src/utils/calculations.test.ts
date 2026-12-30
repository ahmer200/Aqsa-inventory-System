import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCreateSaleReturn,
  applyDispatchInvoice,
  applyRevertDispatchBlocked,
  applyStaffPermissionUpdate,
  applyUpdateInvoiceDeliveryDate,
  COST_AUDIT_MULTIPLIER,
  buildInvoiceQrUrl,
  calcCostPerGramPkr,
  calcLotTotalCostAuditPkr,
  calcOneTpWeightGrams,
  calcRmbTotal,
  calculatePricedRate,
  canAddQuantityToCart,
  canDeleteCategory,
  canUserCreateSaleReturn,
  canUserDispatch,
  computeAccountBalances,
  computeDailyClosing,
  computeDashboardMetrics,
  computePartyBalance,
  computeReservedStockByItem,
  computeShipmentGrandTotal,
  computeShipmentPartyTotal,
  deductInventoryForCarryInvoice,
  formatCategoryWithSub,
  formatCostPerGram,
  formatOneTpWeight,
  formatPKR,
  generateNextInvoiceNo,
  generateNextReturnNo,
  generateNextShipmentNumber,
  generateNextSku,
  getAvailableStockForItem,
  getCarryInvoiceForShipmentParty,
  getInvoiceReturnSummary,
  getSaleBalanceDue,
  getSaleGrandTotal,
  getSaleReturnBreakdown,
  getShipmentCode,
  getShipmentEffectiveRate,
  getShipmentStatus,
  getSubCategoriesForCategory,
  isSaleFullyReturned,
  buildCarryInvoiceQrUrl,
  migrateLegacyCarryInvoices,
  migrateLegacyShipmentNumbers,
  migrateLegacyShipmentPartyDetails,
  normalizeSaleInvoice,
  parseBoxAndWeightFromText,
  parseScannedInvoiceCode,
  repairMisplacedCourierInPaid,
  resolveCarryInvoiceCustomer,
  resolveCarryInvoiceShipment,
  resolveCheckoutShippingAddress,
  resolveInvoiceAddresses,
  restoreInventoryForCarryInvoice,
} from './calculations';
import type { ShipmentRecord } from '../types/abms';
import { isAppUpdateRequired } from './appVersion';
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

test('inventory RMB total and gram-based Cost Audit formula (constant 1.01) match specification', () => {
  assert.equal(calcRmbTotal(25, 240), 6000);
  assert.equal(COST_AUDIT_MULTIPLIER, 1.01);

  // User verification example:
  // Cent = 0.025, Pieces = 100,000, Freight = 50 (whole lot), Rate = 45, Total Weight = 500 Gram
  // ((0.025 * 100,000 + 50) * 45 / 500) * 1.01 = 231.795 -> 231.80 PKR / Gram
  const costPerGram = calcCostPerGramPkr({
    cent: 0.025,
    pieces: 100000,
    freightTotal: 50,
    currencyRate: 45,
    totalWeightGrams: 500,
  });
  assert.equal(costPerGram, 231.8);
  assert.equal(formatCostPerGram(costPerGram), 'Rs 231.80 / Gram');

  // Total Lot Cost (Audit): (0.025 * 100,000 + 50) * 45 * 1.01 = 115,897.50
  assert.equal(
    calcLotTotalCostAuditPkr({
      cent: 0.025,
      pieces: 100000,
      freightTotal: 50,
      currencyRate: 45,
    }),
    115897.5,
  );

  // Zero-safety guards
  assert.equal(
    calcCostPerGramPkr({
      cent: 0.025,
      pieces: 100000,
      freightTotal: 50,
      currencyRate: 45,
      totalWeightGrams: 0,
    }),
    0,
  );
  assert.equal(
    calcCostPerGramPkr({
      cent: 0.025,
      pieces: 100000,
      freightTotal: 50,
      currencyRate: 0,
      totalWeightGrams: 500,
    }),
    0,
  );
  assert.equal(formatCostPerGram(0), '—');
});

test('auto 1TP calculates weight of 1000 pieces using Total Weight / Total Pcs x 1000', () => {
  assert.equal(calcOneTpWeightGrams(500, 100000), 5);
  assert.equal(formatOneTpWeight(calcOneTpWeightGrams(500, 100000)), '5.00 g');

  // Updates automatically when Total Weight changes
  assert.equal(calcOneTpWeightGrams(650, 100000), 6.5);
  assert.equal(formatOneTpWeight(calcOneTpWeightGrams(650, 100000)), '6.50 g');

  // Preserves small precision up to 3 decimals in display
  assert.equal(calcOneTpWeightGrams(123.4, 100000), 1.234);
  assert.equal(formatOneTpWeight(calcOneTpWeightGrams(123.4, 100000)), '1.234 g');

  // Zero / missing input safety
  assert.equal(calcOneTpWeightGrams(0, 100000), 0);
  assert.equal(calcOneTpWeightGrams(500, 0), 0);
  assert.equal(formatOneTpWeight(0), '—');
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

test('computeAccountBalances isolates Cash, multiple Bank/Easypaisa/JazzCash accounts, legacy General entries, and recalculates on opening edit', () => {
  const base = createInitialDatabase();
  const db = {
    ...base,
    cashOpening: { amount: 50000, date: '01.12.2026' },
    paymentAccounts: [
      {
        id: 'bank_hbl',
        type: 'bank' as const,
        name: 'HBL',
        title: 'Aqsa Gems',
        accountNumber: '0011223344',
        openingBalance: 500000,
        openingDate: '01.12.2026',
      },
      {
        id: 'bank_meezan',
        type: 'bank' as const,
        name: 'Meezan',
        title: 'Aqsa Traders',
        openingBalance: 100000,
        openingDate: '01.12.2026',
      },
      {
        id: 'ep_1',
        type: 'easypaisa' as const,
        name: 'Ahmer EP',
        title: 'Ahmer EP',
        accountNumber: '03001112222',
        openingBalance: 25000,
        openingDate: '01.12.2026',
      },
      {
        id: 'jc_1',
        type: 'jazzcash' as const,
        name: 'Ahmer JC',
        title: 'Ahmer JC',
        accountNumber: '03013334444',
        openingBalance: 15000,
        openingDate: '01.12.2026',
      },
    ],
    customerReceivings: [
      { id: 'r1', date: '15.12.2026', customerId: 'c1', customerName: 'A', amount: 10000, method: 'Cash' as const, note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'r2', date: '15.12.2026', customerId: 'c1', customerName: 'A', amount: 40000, method: 'Bank' as const, accountId: 'bank_hbl', note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'r3', date: '15.12.2026', customerId: 'c1', customerName: 'A', amount: 5000, method: 'EasyPaisa' as const, accountId: 'ep_1', note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'r4', date: '15.12.2026', customerId: 'c1', customerName: 'A', amount: 3000, method: 'JazzCash' as const, accountId: 'jc_1', note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'r_legacy', date: '10.12.2026', customerId: 'c1', customerName: 'A', amount: 7000, method: 'Bank' as const, note: '', createdAt: '10.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
    ],
    vendorPayments: [
      { id: 'v1', date: '15.12.2026', vendorId: 'v1', vendorName: 'V', amount: 4000, method: 'Cash' as const, note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'v2', date: '15.12.2026', vendorId: 'v1', vendorName: 'V', amount: 100000, method: 'Bank' as const, accountId: 'bank_hbl', note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'v3', date: '15.12.2026', vendorId: 'v1', vendorName: 'V', amount: 2000, method: 'Bank' as const, accountId: 'bank_meezan', note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
      { id: 'v4', date: '15.12.2026', vendorId: 'v1', vendorName: 'V', amount: 3000, method: 'EasyPaisa' as const, accountId: 'ep_1', note: '', createdAt: '15.12.2026 10:00 PKT', createdAtMs: 1, createdBy: 'Owner', createdByEmail: 'ahmer.iqbal.khan@gmail.com' },
    ],
    expenses: [
      { id: 'e1', date: '15.12.2026', kind: 'expense' as const, category: 'Tea', detail: 'Tea', amount: 1000, paidBy: 'Cash' as const },
      { id: 'e2', date: '15.12.2026', kind: 'expense' as const, category: 'Rent', detail: 'Rent', amount: 5000, paidBy: 'JazzCash' as const, accountId: 'jc_1' },
      { id: 'e_legacy', date: '11.12.2026', kind: 'expense' as const, category: 'Bills', detail: 'Net', amount: 2000, paidBy: 'EasyPaisa' as const },
    ],
  };

  const res = computeAccountBalances(db);
  // Cash: 50000 + 10000 - 4000 - 1000 = 55000
  assert.equal(res.cash.balance, 55000);
  // Bank HBL: 500000 + 40000 - 100000 = 440000
  assert.equal(res.bank.find((b) => b.id === 'bank_hbl')?.balance, 440000);
  // Bank Meezan: 100000 - 2000 = 98000
  assert.equal(res.bank.find((b) => b.id === 'bank_meezan')?.balance, 98000);
  // Bank (General) legacy: +7000
  assert.equal(res.bank.find((b) => b.isGeneral)?.label, 'Bank (General)');
  assert.equal(res.bank.find((b) => b.isGeneral)?.balance, 7000);
  assert.equal(res.totalBank.balance, 440000 + 98000 + 7000);
  // Easypaisa ep_1: 25000 + 5000 - 3000 = 27000; legacy General: -2000; total = 25000
  assert.equal(res.easypaisa.find((a) => a.id === 'ep_1')?.balance, 27000);
  assert.equal(res.easypaisa.find((a) => a.isGeneral)?.label, 'Easypaisa (General)');
  assert.equal(res.easypaisa.find((a) => a.isGeneral)?.balance, -2000);
  assert.equal(res.totalEasypaisa.balance, 25000);
  // JazzCash jc_1: 15000 + 3000 - 5000 = 13000
  assert.equal(res.jazzcash.find((a) => a.id === 'jc_1')?.balance, 13000);
  assert.equal(res.totalJazzCash.balance, 13000);
  assert.equal(res.grandTotal.balance, 55000 + 545000 + 25000 + 13000);

  // Editing opening recalculates balance automatically
  const updated = computeAccountBalances({
    ...db,
    cashOpening: { amount: 75000, date: '01.12.2026' },
  });
  assert.equal(updated.cash.balance, 80000);
});

test('resolveCarryInvoiceCustomer updates displayed customer name/phone dynamically without altering invoice amount or weight', () => {
  const parties = [
    {
      id: 'cust_carry_1',
      type: 'customer' as const,
      name: 'Haji Imran (New Name)',
      phone: '03219998877',
      city: 'Lahore',
      openingBalance: 0,
    },
  ];
  const inv = {
    id: 'ci_1',
    invoiceNo: 'CI-1001',
    date: '20.12.2026',
    customerId: 'cust_carry_1',
    customerName: 'Haji Imran Old',
    customerPhone: '03001110000',
    boxCount: 2,
    via: 'By Air' as const,
    totalWeightKg: 45.5,
    ratePerKg: 1200,
    amount: 54600,
    note: 'Urgent parcel',
    createdAt: '20.12.2026 10:00 PKT',
    createdAtMs: 1766224800000,
    createdBy: 'Ahmer Iqbal',
    createdByEmail: 'ahmer.iqbal.khan@gmail.com',
  };
  const resolved = resolveCarryInvoiceCustomer(inv, parties);
  assert.equal(resolved.name, 'Haji Imran (New Name)');
  assert.equal(resolved.phone, '03219998877');
  assert.equal(inv.amount, 54600);
  assert.equal(inv.totalWeightKg, 45.5);

  // Legacy carry invoice without customerId keeps saved snapshot
  const legacy = resolveCarryInvoiceCustomer({ ...inv, customerId: undefined }, parties);
  assert.equal(legacy.name, 'Haji Imran Old');
  assert.equal(legacy.phone, '03001110000');
});

test('resolveCarryInvoiceShipment links live Shipment fields, auto-updates on edit, and falls back to snapshot', () => {
  const originalShipment = {
    id: 'ship_abc123',
    date: '19.12.2026',
    mode: 'By Sea' as const,
    box: 17,
    weight: 500,
    days: 35,
    detail: 'Az 2 box 100kg, FJ 8 Ball 50kg, IM 7 Box 350kg',
    supplier: 'Shenzhen Cargo',
    rate: 0,
    amount: 250000,
    paid: 100000,
  };

  assert.equal(getShipmentEffectiveRate(originalShipment), 500);
  assert.equal(getShipmentEffectiveRate({ ...originalShipment, rate: 480 }), 480);

  const inv = {
    id: 'ci_ship_1',
    invoiceNo: 'CI-2001',
    shipmentNumber: getShipmentCode(originalShipment),
    linkedShipmentId: originalShipment.id,
    shipmentSupplier: 'Shenzhen Cargo',
    shipmentDate: '19.12.2026',
    shipmentDays: 35,
    shipmentDetail: 'Az 2 box 100kg, FJ 8 Ball 50kg, IM 7 Box 350kg',
    shipmentRate: 0,
    shipmentAmount: 250000,
    shipmentPaid: 100000,
    date: '20.12.2026',
    customerName: 'Ahmed Traders',
    boxCount: 17,
    via: 'By Sea' as const,
    totalWeightKg: 500,
    ratePerKg: 500,
    amount: 250000,
    createdAt: '20.12.2026 10:00 PKT',
    createdAtMs: 1766224800000,
    createdBy: 'Ahmer Iqbal',
    createdByEmail: 'ahmer.iqbal.khan@gmail.com',
  };

  // Editing Shipment Detail, Supplier, Days, Rate, Amount, Paid reflects live immediately
  const editedShipment = {
    ...originalShipment,
    supplier: 'Guangzhou Express',
    days: 28,
    detail: 'Az 2 box 100kg, FJ 8 Ball 50kg, IM 7 Box 350kg, NK 1 Box 25kg',
    rate: 520,
    amount: 273000,
    paid: 150000,
    weight: 525,
    box: 18,
  };
  const liveResolved = resolveCarryInvoiceShipment(inv, [editedShipment]);
  assert.ok(liveResolved);
  assert.equal(liveResolved.linked, true);
  assert.equal(liveResolved.supplier, 'Guangzhou Express');
  assert.equal(liveResolved.days, 28);
  assert.equal(liveResolved.box, 18);
  assert.equal(liveResolved.weight, 525);
  assert.equal(liveResolved.detail, 'Az 2 box 100kg, FJ 8 Ball 50kg, IM 7 Box 350kg, NK 1 Box 25kg');
  assert.equal(liveResolved.rate, 520);
  assert.equal(liveResolved.amount, 273000);
  assert.equal(liveResolved.paid, 150000);

  // If Shipment is later deleted, snapshot fields remain intact
  const fallback = resolveCarryInvoiceShipment(inv, []);
  assert.ok(fallback);
  assert.equal(fallback.linked, false);
  assert.equal(fallback.supplier, 'Shenzhen Cargo');
  assert.equal(fallback.detail, 'Az 2 box 100kg, FJ 8 Ball 50kg, IM 7 Box 350kg');
  assert.equal(fallback.amount, 250000);
  assert.equal(fallback.paid, 100000);

  // Legacy unlinked Carry Invoice with matching shipmentNumber code resolves live
  const codeMatched = resolveCarryInvoiceShipment(
    { ...inv, linkedShipmentId: undefined, shipmentDetail: undefined },
    [editedShipment],
  );
  assert.ok(codeMatched);
  assert.equal(codeMatched.linked, true);
  assert.equal(codeMatched.detail, editedShipment.detail);
});
test('auto-generated BS/BA shipment numbers follow independent per-day per-mode sequences', () => {
  const existing: ShipmentRecord[] = [];
  const bs1 = generateNextShipmentNumber(existing, 'By Sea', '25.12.2026');
  assert.equal(bs1, 'BS-25-12-2026-001');

  existing.push({
    id: 's1',
    shipmentNumber: bs1,
    date: '25.12.2026',
    mode: 'By Sea' as const,
    box: 1,
    weight: 10,
    days: 30,
    detail: 'First sea',
    supplier: 'Sup A',
    rate: 0,
    amount: 0,
    paid: 0,
  });

  const bs2 = generateNextShipmentNumber(existing, 'By Sea', '25.12.2026');
  assert.equal(bs2, 'BS-25-12-2026-002');

  const ba1 = generateNextShipmentNumber(existing, 'By Air', '25.12.2026');
  assert.equal(ba1, 'BA-25-12-2026-001');

  const nextDayBs1 = generateNextShipmentNumber(existing, 'By Sea', '26.12.2026');
  assert.equal(nextDayBs1, 'BS-26-12-2026-001');
});

test('migrateLegacyShipmentNumbers assigns BS/BA numbers without losing data or creating duplicates', () => {
  const legacy = [
    {
      id: 'old_1',
      date: '25.12.2026',
      mode: 'By Sea' as const,
      box: 2,
      weight: 100,
      days: 35,
      detail: 'Legacy Sea 1',
      supplier: 'S1',
      rate: 100,
      amount: 10000,
      paid: 0,
    },
    {
      id: 'old_2',
      date: '25.12.2026',
      mode: 'By Sea' as const,
      box: 3,
      weight: 150,
      days: 30,
      detail: 'Legacy Sea 2',
      supplier: 'S2',
      rate: 100,
      amount: 15000,
      paid: 5000,
    },
    {
      id: 'old_3',
      date: '25.12.2026',
      mode: 'By Air' as const,
      box: 1,
      weight: 20,
      days: 5,
      detail: 'Legacy Air 1',
      supplier: 'S3',
      rate: 500,
      amount: 10000,
      paid: 10000,
    },
  ];

  const migrated = migrateLegacyShipmentNumbers(legacy);
  assert.equal(migrated.changed, true);
  assert.equal(migrated.shipments.length, 3);
  assert.equal(migrated.shipments[0].shipmentNumber, 'BS-25-12-2026-001');
  assert.equal(migrated.shipments[1].shipmentNumber, 'BS-25-12-2026-002');
  assert.equal(migrated.shipments[2].shipmentNumber, 'BA-25-12-2026-001');
  assert.equal(migrated.shipments[0].detail, 'Legacy Sea 1');
  assert.equal(migrated.shipments[1].paid, 5000);
  assert.equal(getShipmentCode(migrated.shipments[0]), 'BS-25-12-2026-001');

  // Re-running migration is idempotent
  const second = migrateLegacyShipmentNumbers(migrated.shipments);
  assert.equal(second.changed, false);
});

test('multi-party consignment totals and party lock/unlock work cleanly', () => {
  const parties = [
    {
      id: 'sp_1',
      partyName: 'Ahmed Traders',
      items: [
        { id: 'i1', detail: 'CZ White', qty: 10, rate: 500, amount: 5000 },
        { id: 'i2', detail: 'CZ Black', qty: 4, rate: 750, amount: 3000 },
      ],
      totalAmount: 0,
    },
    {
      id: 'sp_2',
      partyName: 'Bilal Gems',
      items: [{ id: 'i3', detail: 'Ruby', qty: 5, rate: 1000, amount: 5000 }],
      totalAmount: 0,
    },
  ];
  assert.equal(computeShipmentPartyTotal(parties[0]), 8000);
  assert.equal(computeShipmentPartyTotal(parties[1]), 5000);
  assert.equal(computeShipmentGrandTotal(parties), 13000);

  const shipment = { id: 'sh_mp_1', shipmentNumber: 'BS-25-12-2026-001' };
  const invForAhmed = {
    id: 'ci_1',
    invoiceNo: 'INV-001',
    shipmentNumber: 'BS-25-12-2026-001',
    linkedShipmentId: 'sh_mp_1',
    linkedShipmentPartyId: 'sp_1',
    linkedShipmentPartyName: 'Ahmed Traders',
    date: '25.12.2026',
    customerName: 'Ahmed Traders',
    boxCount: 1,
    via: 'By Sea' as const,
    totalWeightKg: 14,
    ratePerKg: 571,
    amount: 8000,
    paidAmount: 2000,
    createdAt: '25.12.2026 10:00 PKT',
    createdAtMs: 1,
    createdBy: 'Owner',
    createdByEmail: 'owner@test.com',
  };

  // Party 1 locked with INV-001, Party 2 still available
  const locked1 = getCarryInvoiceForShipmentParty([invForAhmed], shipment, parties[0]);
  assert.ok(locked1);
  assert.equal(locked1.invoiceNo, 'INV-001');
  assert.equal(getCarryInvoiceForShipmentParty([invForAhmed], shipment, parties[1]), null);

  // Deleting invoice unlocks Party 1 immediately
  assert.equal(getCarryInvoiceForShipmentParty([], shipment, parties[0]), null);
});

test('Carry Invoice deducts/restores linked inventory and updates customer ledger balance', () => {
  const db = createInitialDatabase();
  const targetItem = db.inventory[0];
  const initialStock = targetItem.inHand;
  const cust = db.parties.find((p) => p.type === 'customer')!;
  const beforeBal = computePartyBalance(cust, db.sales, db.purchases, [], [], [], []);

  const ci = {
    id: 'ci_link_1',
    invoiceNo: 'CI-9001',
    shipmentNumber: 'BS-25-12-2026-001',
    date: '25.12.2026',
    customerId: cust.id,
    customerName: cust.name,
    boxCount: 1,
    via: 'By Sea' as const,
    totalWeightKg: 5,
    ratePerKg: 1000,
    amount: 5000,
    paidAmount: 1500,
    lineItems: [
      {
        id: 'li_1',
        source: 'shipment' as const,
        invoiceNumber: '',
        description: targetItem.name,
        boxCount: 1,
        totalWeightKg: 5,
        qty: 5,
        ratePerKg: 1000,
        amount: 5000,
        received: true,
        itemId: targetItem.id,
        sku: targetItem.sku,
      },
    ],
    createdAt: '25.12.2026 10:00 PKT',
    createdAtMs: 1,
    createdBy: 'Owner',
    createdByEmail: 'owner@test.com',
  };

  // Stock deducts once (idempotent)
  const deducted = deductInventoryForCarryInvoice(db.inventory, ci);
  assert.equal(deducted.deductedItems.length, 1);
  assert.equal(deducted.inventory[0].inHand, initialStock - 5);

  const syncedCi = { ...ci, stockDeducted: true, deductedItems: deducted.deductedItems };
  const twice = deductInventoryForCarryInvoice(deducted.inventory, syncedCi);
  assert.equal(twice.inventory[0].inHand, initialStock - 5);

  // Deleting invoice restores exact stock
  const restored = restoreInventoryForCarryInvoice(deducted.inventory, syncedCi);
  assert.equal(restored[0].inHand, initialStock);

  // Customer ledger udhaar increases by (amount - paidAmount) = 3500
  const afterBal = computePartyBalance(cust, db.sales, db.purchases, [], [], [], [syncedCi]);
  assert.equal(afterBal.balance - beforeBal.balance, 3500);
});

test('parseBoxAndWeightFromText extracts Box and KG from legacy text details', () => {
  assert.deepEqual(parseBoxAndWeightFromText('01 box 30 kg'), { box: 1, weightKg: 30 });
  assert.deepEqual(parseBoxAndWeightFromText('2 Box, 40 kg'), { box: 2, weightKg: 40 });
  assert.deepEqual(parseBoxAndWeightFromText('7 box 30kg'), { box: 7, weightKg: 30 });
  assert.deepEqual(parseBoxAndWeightFromText('Km 01 box 30 kg, Aazam 2 box 40 kg'), {
    box: 3,
    weightKg: 70,
  });
});

test('migrateLegacyShipmentPartyDetails fixes 2+1+7=10 Box, 40+30+30=100 KG and Carrier payable', () => {
  const legacyShipment: ShipmentRecord = {
    id: 'ship_ba_24',
    shipmentNumber: 'BA-24-12-2026-001',
    date: '24.12.2026',
    mode: 'By Air',
    box: 5, // Old buggy header count
    weight: 100,
    days: 5,
    detail: 'Aazam bhai 2 box 40 kg, Km 01 box 30 kg, Im 7 box 30 kg',
    supplier: 'Imran Bhai S.I Gems',
    rate: 800, // Carrier Rate per KG
    amount: 0,
    paid: 20000,
    parties: [
      {
        id: 'p_aazam',
        partyName: 'Aazam bhai',
        items: [{ id: 'i_1', detail: '2 Box, 40 kg', qty: 0, rate: 0, amount: 0 }],
        totalAmount: 0,
      },
      {
        id: 'p_km',
        partyName: 'Km',
        items: [{ id: 'i_2', detail: '01 box 30 kg', qty: 0, rate: 0, amount: 0 }],
        totalAmount: 0,
      },
      {
        id: 'p_im',
        partyName: 'Im',
        items: [{ id: 'i_3', detail: '7 box 30 kg', qty: 0, rate: 0, amount: 0 }],
        totalAmount: 0,
      },
    ],
  };

  const res = migrateLegacyShipmentPartyDetails([legacyShipment]);
  assert.equal(res.changed, true);
  const fixed = res.shipments[0];
  assert.equal(fixed.box, 10);
  assert.equal(fixed.weight, 100);
  // Carrier Payable = Total KG (100) × Carrier Rate (800) = 80,000
  assert.equal(fixed.amount, 80000);
  assert.equal(fixed.parties![1].totalBox, 1);
  assert.equal(fixed.parties![1].totalWeightKg, 30);
});

test('migrateLegacyCarryInvoices repairs CI-1001 Box/KG from linked Shipment Party without pulling Carrier Rate', () => {
  const fixedShipment = migrateLegacyShipmentPartyDetails([
    {
      id: 'ship_ba_24',
      shipmentNumber: 'BA-24-12-2026-001',
      date: '24.12.2026',
      mode: 'By Air',
      box: 5,
      weight: 100,
      days: 5,
      detail: 'Km 01 box 30 kg',
      supplier: 'Imran Bhai S.I Gems',
      rate: 800, // Carrier Rate MUST NOT leak into Carry Invoice
      amount: 80000,
      paid: 0,
      parties: [
        {
          id: 'p_km',
          partyName: 'Km',
          items: [{ id: 'i_2', detail: '01 box 30 kg', qty: 0, rate: 0, amount: 0 }],
          totalAmount: 0,
        },
      ],
    },
  ]).shipments[0];

  const oldCi = {
    id: 'ci_1001',
    invoiceNo: 'CI-1001',
    shipmentNumber: 'BA-24-12-2026-001',
    linkedShipmentId: 'ship_ba_24',
    linkedShipmentPartyId: 'p_km',
    linkedShipmentPartyName: 'Km',
    date: '24.12.2026',
    customerName: 'Km',
    boxCount: 1,
    via: 'By Air' as const,
    totalWeightKg: 0,
    ratePerKg: 1000, // Party Rate per KG
    amount: 0,
    lineItems: [
      {
        id: 'li_km',
        source: 'shipment' as const,
        invoiceNumber: '',
        description: '01 box 30 kg',
        boxCount: 1,
        totalWeightKg: 0,
        qty: 0,
        ratePerKg: 1000,
        amount: 0,
        received: true,
      },
    ],
    createdAt: '24.12.2026 10:00 PKT',
    createdAtMs: 1,
    createdBy: 'Owner',
    createdByEmail: 'owner@test.com',
  };

  const res = migrateLegacyCarryInvoices([oldCi], [fixedShipment]);
  assert.equal(res.changed, true);
  assert.equal(res.carryInvoices[0].boxCount, 1);
  assert.equal(res.carryInvoices[0].totalWeightKg, 30);
  // 30 KG × Party Rate 1000 = 30,000 (NOT Carrier Rate 800!)
  assert.equal(res.carryInvoices[0].ratePerKg, 1000);
  assert.equal(res.carryInvoices[0].amount, 30000);
});

test('buildCarryInvoiceQrUrl and parseScannedInvoiceCode round-trip Sale, Carry, and Sale Return codes', () => {
  const carryUrl = buildCarryInvoiceQrUrl('https://aqsa.example', {
    invoiceNo: 'CI-1001',
    customerName: 'Km',
    amount: 30000,
    shipmentNumber: 'BA-24-12-2026-001',
  });
  assert.deepEqual(parseScannedInvoiceCode(carryUrl), { kind: 'carry', invoiceNo: 'CI-1001' });
  assert.deepEqual(parseScannedInvoiceCode('https://aqsa.example/?inv=NA-1215&amt=5000'), {
    kind: 'sale',
    invoiceNo: 'NA-1215',
  });
  assert.deepEqual(parseScannedInvoiceCode('https://aqsa.example/?sr=SR-1001'), {
    kind: 'sale_return',
    invoiceNo: 'SR-1001',
  });
  assert.deepEqual(parseScannedInvoiceCode('https://aqsa.example/?return=SR-1002'), {
    kind: 'sale_return',
    invoiceNo: 'SR-1002',
  });
  assert.deepEqual(parseScannedInvoiceCode('CI-1001'), { kind: 'carry', invoiceNo: 'CI-1001' });
  assert.deepEqual(parseScannedInvoiceCode('NA-1215'), { kind: 'sale', invoiceNo: 'NA-1215' });
  assert.deepEqual(parseScannedInvoiceCode('SR-1001'), { kind: 'sale_return', invoiceNo: 'SR-1001' });
});

test('sale return courier charges add to totalReturnAmount when provided and keep items subtotal when omitted', () => {
  const base = createInitialDatabase();
  const owner = base.users[0];
  const dispatched = applyDispatchInvoice(base, 'sale_na_1215', owner).db;

  // With courierCharges = 500: 1 * 16000 = 16000 + 500 = 16500
  const withCourier = applyCreateSaleReturn(dispatched, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: dispatched.inventory[0].id, sku: 'ABMS-001', qty: 1 }],
    courierCharges: 500,
    actor: owner,
  });
  assert.equal(withCourier.ok, true);
  assert.equal(withCourier.returnInvoice?.subtotalReturnAmount, 16000);
  assert.equal(withCourier.returnInvoice?.courierCharges, 500);
  assert.equal(withCourier.returnInvoice?.totalReturnAmount, 16500);
  assert.deepEqual(getSaleReturnBreakdown(withCourier.returnInvoice!), {
    subtotal: 16000,
    courierCharges: 500,
    total: 16500,
  });

  // Without courierCharges: 1 * 16000 = 16000
  const noCourier = applyCreateSaleReturn(dispatched, {
    invoiceId: 'sale_na_1215',
    items: [{ itemId: dispatched.inventory[0].id, sku: 'ABMS-001', qty: 1 }],
    actor: owner,
  });
  assert.equal(noCourier.ok, true);
  assert.equal(noCourier.returnInvoice?.courierCharges, 0);
  assert.equal(noCourier.returnInvoice?.totalReturnAmount, 16000);

  // Legacy record without subtotalReturnAmount or courierCharges
  assert.deepEqual(getSaleReturnBreakdown({ totalReturnAmount: 10000 }), {
    subtotal: 10000,
    courierCharges: 0,
    total: 10000,
  });
});

test('isAppUpdateRequired triggers only when remote version differs from current version', () => {
  assert.equal(isAppUpdateRequired('1.0.18', '1.0.17'), true);
  assert.equal(isAppUpdateRequired('1.0.18', '1.0.18'), false);
  assert.equal(isAppUpdateRequired(' 1.0.18 ', '1.0.18'), false);
  assert.equal(isAppUpdateRequired('', '1.0.18'), false);
  assert.equal(isAppUpdateRequired(null, '1.0.18'), false);
});

test('Balance Due always adds Courier Charges across NA-1215 (stale grandTotal) and every sale invoice', () => {
  const base = createInitialDatabase();
  const inv = base.sales[0];
  // Simulate stale/corrupted saved record missing courier charges in grandTotal & wrong returned:true on partial return
  const staleSale = {
    ...inv,
    subtotal: 106880,
    courierCharges: 2890,
    grandTotal: 106880, // intentionally missing 2890 courier!
    paidAmount: 0,
    returned: true, // intentionally wrong flag for partial return
  };
  const partialReturn = {
    id: 'sr_na_1215_test',
    returnNo: 'SR-1001',
    originalInvoiceId: staleSale.id,
    originalInvoiceNo: staleSale.invoiceNo,
    date: '25.12.2026',
    createdAt: '25.12.2026 12:00 PKT',
    createdBy: 'Owner',
    createdByEmail: 'ahmer.iqbal.khan@gmail.com',
    customerName: staleSale.customerName,
    city: staleSale.city,
    items: [
      {
        itemId: staleSale.items[0].itemId,
        sku: staleSale.items[0].sku,
        detail: staleSale.items[0].detail,
        qtySold: 6.68,
        qtyReturned: 0.5137,
        unit: 'KG' as const,
        ratePkr: 16000,
        amountPkr: 8219.2,
      },
    ],
    subtotalReturnAmount: 8219.2,
    courierCharges: 0,
    totalReturnAmount: 8219.2,
    reason: 'Return via TCS (513.7g)',
    stockRestored: true,
    ledgerCredited: true,
  };

  // Canonical helpers always compute Total + Courier - Return Credit - Paid
  assert.equal(getSaleGrandTotal(staleSale), 109770);
  assert.equal(getSaleBalanceDue(staleSale, 8219.2), 101550.8);
  assert.equal(formatPKR(getSaleBalanceDue(staleSale, 8219.2)), 'Rs 101,551');
  assert.equal(isSaleFullyReturned(staleSale, [partialReturn]), false);

  // Normalization heals stale grandTotal & partial return flag without deleting data
  const norm = normalizeSaleInvoice(staleSale, [partialReturn]);
  assert.equal(norm.changed, true);
  assert.equal(norm.sale.grandTotal, 109770);
  assert.equal(norm.sale.returned, false);

  // Dashboard, Customer Ledger, Daily Closing, and QR URL all match Rs 101,551 / Rs 109,770
  const staleDb = {
    ...base,
    sales: [staleSale],
    saleReturns: [partialReturn],
  };
  const metrics = computeDashboardMetrics(staleDb, '15.12.2026');
  assert.equal(formatPKR(metrics.paymentDue), 'Rs 101,551');
  assert.equal(metrics.pendingSaleCount, 1);

  const cust = staleDb.parties.find((p) => p.type === 'customer')!;
  const ledger = computePartyBalance(cust, staleDb.sales, staleDb.purchases, staleDb.saleReturns);
  assert.equal(ledger.totalBilled, 109770);
  assert.equal(ledger.totalReturned, 8219.2);
  assert.equal(formatPKR(ledger.balance), 'Rs 101,551');

  const closing = computeDailyClosing(staleDb, '15.12.2026');
  assert.equal(closing.todaySale, 109770);

  const qrUrl = buildInvoiceQrUrl('https://abms.local', staleSale);
  assert.match(qrUrl, /amt=109770/);

  // Works identically for any other sale invoice with courier + partial payment + return
  const anotherSale = {
    ...staleSale,
    id: 'sale_other',
    invoiceNo: 'NA-2001',
    subtotal: 50000,
    courierCharges: 1500,
    grandTotal: 50000, // stale
    paidAmount: 10000,
    returned: false,
  };
  assert.equal(getSaleGrandTotal(anotherSale), 51500);
  assert.equal(getSaleBalanceDue(anotherSale, 5000), 36500);
});

test('repairMisplacedCourierInPaid removes Rs 2,890 courier from NA-1215 Paid and bogus courier receivings without deleting real payments', () => {
  const base = createInitialDatabase();
  const inv = base.sales[0];
  const dirtyDb = {
    ...base,
    sales: [
      {
        ...inv,
        subtotal: 106880,
        courierCharges: 2890,
        grandTotal: 109770,
        paidAmount: 2890, // wrongly set to courierCharges!
      },
      {
        ...inv,
        id: 'sale_other_paid',
        invoiceNo: 'NA-3001',
        customerName: 'Ali Traders',
        subtotal: 50000,
        courierCharges: 1500,
        grandTotal: 51500,
        paidAmount: 20000, // legitimate partial payment — MUST stay!
        returned: false,
      },
    ],
    saleReturns: [
      {
        id: 'sr_na_1215_test',
        returnNo: 'SR-1001',
        originalInvoiceId: inv.id,
        originalInvoiceNo: inv.invoiceNo,
        date: '25.12.2026',
        createdAt: '25.12.2026 12:00 PKT',
        createdBy: 'Owner',
        createdByEmail: 'ahmer.iqbal.khan@gmail.com',
        customerName: inv.customerName,
        city: inv.city,
        items: [
          {
            itemId: inv.items[0].itemId,
            sku: inv.items[0].sku,
            detail: inv.items[0].detail,
            qtySold: 6.68,
            qtyReturned: 0.5137,
            unit: 'KG' as const,
            ratePkr: 16000,
            amountPkr: 8219.2,
          },
        ],
        subtotalReturnAmount: 8219.2,
        courierCharges: 0,
        totalReturnAmount: 8219.2,
        reason: 'Return via TCS (513.7g)',
        stockRestored: true,
        ledgerCredited: true,
      },
    ],
    customerReceivings: [
      {
        id: 'cr_bogus_sajid',
        date: '15.12.2026',
        customerId: 'cust_sajid_bhp',
        customerName: 'Mr. Sajid Bhai (BHP)',
        amount: 2890,
        method: 'Bank' as const,
        note: 'NA-1215 courier charges',
        createdAt: '15.12.2026',
        createdAtMs: 1,
        createdBy: 'Owner',
        createdByEmail: 'ahmer.iqbal.khan@gmail.com',
      },
      {
        id: 'cr_bogus_ali_courier',
        date: '16.12.2026',
        customerId: 'cust_ali',
        customerName: 'Ali Traders',
        amount: 1500,
        method: 'Cash' as const,
        note: 'Courier charges',
        createdAt: '16.12.2026',
        createdAtMs: 2,
        createdBy: 'Owner',
        createdByEmail: 'ahmer.iqbal.khan@gmail.com',
      },
      {
        id: 'cr_real_ali_payment',
        date: '17.12.2026',
        customerId: 'cust_ali',
        customerName: 'Ali Traders',
        amount: 10000,
        method: 'Bank' as const,
        note: 'Part payment',
        createdAt: '17.12.2026',
        createdAtMs: 3,
        createdBy: 'Owner',
        createdByEmail: 'ahmer.iqbal.khan@gmail.com',
      },
    ],
  };

  const res = repairMisplacedCourierInPaid(dirtyDb, true);
  assert.equal(res.changed, true);
  assert.equal(res.fixedSales.length, 1);
  assert.equal(res.fixedSales[0].invoiceNo, 'NA-1215');
  assert.equal(res.fixedSales[0].paidAmount, 0);
  assert.deepEqual(res.removedReceivingIds.sort(), ['cr_bogus_ali_courier', 'cr_bogus_sajid']);
  assert.equal(res.db.customerReceivings?.length, 1);
  assert.equal(res.db.customerReceivings?.[0].id, 'cr_real_ali_payment');

  // Verify Ali Traders real payment stays untouched
  const aliSale = res.db.sales.find((s) => s.invoiceNo === 'NA-3001')!;
  assert.equal(aliSale.paidAmount, 20000);

  // Verify Mr. Sajid Bhai (BHP) Customer List & Ledger totals EXACTLY match user spec
  const sajid = res.db.parties.find((p) => p.type === 'customer')!;
  const bal = computePartyBalance(
    sajid,
    res.db.sales,
    res.db.purchases,
    res.db.saleReturns,
    [],
    res.db.customerReceivings,
  );
  assert.equal(bal.totalBilled, 109770);
  assert.equal(formatPKR(bal.totalReturned), 'Rs 8,219');
  assert.equal(bal.totalPaid, 0);
  assert.equal(formatPKR(bal.balance), 'Rs 101,551');

  // Verify Dashboard & Payment Due match too
  const metrics = computeDashboardMetrics(res.db, '15.12.2026');
  assert.equal(formatPKR(metrics.todayReceiving), 'Rs 0');
});

