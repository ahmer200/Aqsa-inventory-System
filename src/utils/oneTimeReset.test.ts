import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOneTimeResetNa1215,
} from './oneTimeReset';
import {
  createEmptyWorkspaceDatabase,
  createInitialDatabase,
  getStorageKeyForEmail,
  getWorkspaceIdForUser,
  isOwnerEmail,
  OWNER_EMAIL,
  OWNER_STORAGE_KEY,
  OWNER_WORKSPACE_ID,
} from './seedData';
import { buildInvoiceQrUrl } from './calculations';

test('one-time reset deletes NA-1215/NA-1216 & returns, recreates exact NA-1215 + locked QR + TCS Sale Return', () => {
  const base = createInitialDatabase();
  // Simulate an existing NA-1216 and old Sale Returns alongside unrelated sale NA-1220
  base.sales.push(
    {
      ...base.sales[0],
      id: 'sale_na_1216',
      invoiceNo: 'NA-1216',
      grandTotal: 55000,
    },
    {
      ...base.sales[0],
      id: 'sale_na_1220',
      invoiceNo: 'NA-1220',
      grandTotal: 25000,
    },
  );
  base.saleReturns = [
    {
      id: 'sr_old_1215',
      returnNo: 'SR-0999',
      originalInvoiceId: 'sale_na_1215',
      originalInvoiceNo: 'NA-1215',
      date: '20.12.2026',
      createdAt: '20.12.2026 10:00 PKT',
      createdBy: 'Ahmer Iqbal',
      createdByEmail: OWNER_EMAIL,
      customerName: 'Mr. Sajid Bhai (BHP)',
      city: 'Bahawalpur',
      items: [],
      totalReturnAmount: 1000,
      stockRestored: true,
      ledgerCredited: true,
    },
    {
      id: 'sr_old_1216',
      returnNo: 'SR-1000',
      originalInvoiceId: 'sale_na_1216',
      originalInvoiceNo: 'NA-1216',
      date: '21.12.2026',
      createdAt: '21.12.2026 10:00 PKT',
      createdBy: 'Ahmer Iqbal',
      createdByEmail: OWNER_EMAIL,
      customerName: 'Other',
      city: 'Lahore',
      items: [],
      totalReturnAmount: 2000,
      stockRestored: true,
      ledgerCredited: true,
    },
  ];

  const reset = buildOneTimeResetNa1215(base);

  // NA-1216 and old returns removed; unrelated NA-1220 preserved
  assert.equal(reset.sales.some((s) => s.invoiceNo === 'NA-1216'), false);
  assert.equal(reset.sales.some((s) => s.invoiceNo === 'NA-1220'), true);
  assert.equal(reset.saleReturns.some((sr) => sr.returnNo === 'SR-0999'), false);
  assert.equal(reset.saleReturns.some((sr) => sr.returnNo === 'SR-1000'), false);

  // Exact rebuilt NA-1215
  const inv = reset.sales.find((s) => s.invoiceNo === 'NA-1215');
  assert.ok(inv);
  assert.equal(inv.date, '15.12.2026');
  assert.equal(inv.customerName, 'Mr. Sajid Bhai (BHP)');
  assert.equal(inv.city, 'Bahawalpur');
  assert.equal(inv.shippingAddress, 'Diamond Nagina House, Machli Bazar, Bahawalpur');
  assert.equal(inv.consignmentNo, 'HDO680798382');
  assert.equal(inv.expectedDelivery, 'Thursday, 17-12-2026');
  assert.equal(inv.items[0].detail, '1.5 to 5.00 mm CZ Lot White');
  assert.equal(inv.items[0].qty, 6.68);
  assert.equal(inv.items[0].ratePkr, 16000);
  assert.equal(inv.items[0].amountPkr, 106880);
  assert.equal(inv.subtotal, 106880);
  assert.equal(inv.courierCharges, 2890);
  assert.equal(inv.grandTotal, 109770);
  assert.equal(inv.dispatched, true);
  assert.equal(inv.returned, true);

  // Locked QR formula still produces deterministic NA-1215 URL
  const qrUrl = buildInvoiceQrUrl('https://aqsa.example', inv);
  assert.match(qrUrl, /inv=NA-1215/);
  assert.match(qrUrl, /amt=109770/);

  // Exact rebuilt TCS Sale Return
  const sr = reset.saleReturns.find((r) => r.originalInvoiceNo === 'NA-1215');
  assert.ok(sr);
  assert.equal(sr.date, '25.12.2026');
  assert.equal(sr.items[0].detail, '1.5 to 5.00 mm CZ Lot White');
  assert.equal(sr.items[0].qtyReturned, 0.5137);
  assert.equal(sr.items[0].ratePkr, 16000);
  assert.equal(sr.items[0].amountPkr, 8219.2);
  assert.equal(sr.totalReturnAmount, 8219.2);
  assert.match(sr.reason || '', /TCS/i);
});

test('non-owner empty workspace contains zero Owner company data or records and keeps size/colour/shape lists', () => {
  const empty = createEmptyWorkspaceDatabase('newuser@example.com', 'Ali Traders');
  assert.equal(empty.settings.companyName, '');
  assert.equal(empty.settings.logoUrl, '');
  assert.equal(empty.settings.address, '');
  assert.equal(empty.settings.phone, '');
  assert.equal(empty.settings.ntnGst, '');
  assert.equal(empty.inventory.length, 0);
  assert.equal(empty.sales.length, 0);
  assert.equal(empty.saleReturns.length, 0);
  assert.equal(empty.parties.length, 0);
  assert.equal(empty.purchases.length, 0);
  assert.equal(empty.shipments.length, 0);
  assert.equal((empty.carryInvoices || []).length, 0);
  assert.equal(empty.expenses.length, 0);
  assert.equal(empty.auditLogs.length, 0);

  // Sizes, colours, shapes ALWAYS preserved
  assert.ok(empty.masterData.sizes.length > 50);
  assert.ok(empty.masterData.colours.length > 20);
  assert.ok(empty.masterData.shapes.length > 10);

  // No Owner email leaked in empty user list
  assert.equal(empty.users.some((u) => isOwnerEmail(u.email)), false);
  assert.equal(empty.users[0].email, 'newuser@example.com');
  assert.equal(empty.users[0].role, 'Owner');

  // Strict storage & workspace separation
  assert.equal(getWorkspaceIdForUser('uid_1', OWNER_EMAIL), OWNER_WORKSPACE_ID);
  assert.equal(getWorkspaceIdForUser('uid_2', 'newuser@example.com'), 'ws_uid_2');
  assert.equal(getStorageKeyForEmail(OWNER_EMAIL), OWNER_STORAGE_KEY);
  assert.notEqual(getStorageKeyForEmail('newuser@example.com'), OWNER_STORAGE_KEY);
});
