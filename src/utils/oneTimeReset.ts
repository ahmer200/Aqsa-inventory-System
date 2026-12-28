import type { ABMSDatabase, InventoryItem, SaleInvoice, SaleReturnInvoice } from '../types/abms';
import { OWNER_EMAIL, OWNER_NAME, isOwnerEmail } from './seedData';

export const ONETIME_NA1215_RESET_KEY = 'abms_onetime_reset_na1215_20261228_v1';
export const ONETIME_NA1215_FIRESTORE_SENTINEL_ID = 'migration_na1215_20261228_v1';

/**
 * ONE-TIME ONLY reset requested by Owner for workspace `na_gems`:
 * - Deletes only NA-1215 & NA-1216 invoices and their Sale Returns.
 * - Recreates ONLY NA-1215 with the exact locked details & QR fields.
 * - Creates its Sale Return SR-1001 (25.12.2026, 513.7g via TCS, Rs 8,219.2).
 * - Leaves ALL other Owner data completely untouched.
 * - Never runs for non-owner workspaces and never runs more than once.
 */
export function buildOneTimeResetNa1215(prev: ABMSDatabase): ABMSDatabase {
  const existingItem =
    prev.inventory.find(
      (it) =>
        it.id === 'inv_abms_001' ||
        it.sku.toLowerCase() === 'abms-001' ||
        it.name.trim().toLowerCase() === '1.5 to 5.00 mm cz lot white',
    ) || null;

  const targetItem: InventoryItem = existingItem || {
    id: 'inv_abms_001',
    sku: 'ABMS-001',
    name: '1.5 to 5.00 mm CZ Lot White',
    category: 'CZ',
    subCategory: 'Machine Cut',
    colour: 'White',
    size: '1.5 to 5.00 mm',
    shape: 'Round',
    oneTp: '1TP',
    unit: 'KG',
    batch: 'B-1215',
    centRmb: 240,
    freight: 15,
    freightMode: 'By Sea',
    inHand: 25,
    salePricePkr: 16000,
    supplier: 'Wuzhou CZ Factory',
    remarks: 'Seed gemstone lot',
    updatedAt: '15.12.2026',
  };

  const nextInventory = existingItem ? prev.inventory : [targetItem, ...prev.inventory];

  const hasSajid = prev.parties.some(
    (p) =>
      p.type === 'customer' &&
      p.name.trim().toLowerCase() === 'mr. sajid bhai (bhp)',
  );
  const nextParties = hasSajid
    ? prev.parties
    : [
        ...prev.parties,
        {
          id: 'cust_sajid_bhp',
          type: 'customer' as const,
          name: 'Mr. Sajid Bhai (BHP)',
          phone: '',
          city: 'Bahawalpur',
          billingAddress: '',
          openingBalance: 0,
        },
      ];

  const blockedInvoices = new Set(['na-1215', 'na-1216']);
  const keptSales = prev.sales.filter(
    (s) => !blockedInvoices.has((s.invoiceNo || '').trim().toLowerCase()),
  );
  const keptReturns = (prev.saleReturns || []).filter(
    (sr) => !blockedInvoices.has((sr.originalInvoiceNo || '').trim().toLowerCase()),
  );

  const costAtSale = Math.round(
    (targetItem.centRmb * (prev.settings.rmbRate || 39.5) + targetItem.freight) * 1.0,
  );

  const rebuiltInvoice: SaleInvoice = {
    id: 'sale_na_1215',
    invoiceNo: 'NA-1215',
    date: '15.12.2026',
    customerName: 'Mr. Sajid Bhai (BHP)',
    city: 'Bahawalpur',
    shippingAddress: 'Diamond Nagina House, Machli Bazar, Bahawalpur',
    consignmentNo: 'HDO680798382',
    expectedDelivery: 'Thursday, 17-12-2026',
    items: [
      {
        itemId: targetItem.id,
        sku: targetItem.sku,
        detail: '1.5 to 5.00 mm CZ Lot White',
        qty: 6.68,
        unit: 'KG',
        basePricePkr: 16000,
        ratePkr: 16000,
        amountPkr: 106880,
        costPkrAtSale: costAtSale > 0 ? costAtSale : 10073,
      },
    ],
    subtotal: 106880,
    courierCharges: 2890,
    grandTotal: 109770,
    paidAmount: 0,
    paymentMethod: 'Bank',
    dispatched: true,
    stockDeducted: true,
    dispatchedBy: OWNER_NAME,
    dispatchedByEmail: OWNER_EMAIL,
    dispatchedAt: '15.12.2026 12:00 PKT',
    returned: true,
    createdBy: OWNER_NAME,
    updatedAt: '15.12.2026',
  };

  const rebuiltReturn: SaleReturnInvoice = {
    id: 'sr_na_1215_20261225',
    returnNo: 'SR-1001',
    originalInvoiceId: 'sale_na_1215',
    originalInvoiceNo: 'NA-1215',
    date: '25.12.2026',
    createdAt: '25.12.2026 12:00 PKT',
    createdBy: OWNER_NAME,
    createdByEmail: OWNER_EMAIL,
    customerName: 'Mr. Sajid Bhai (BHP)',
    city: 'Bahawalpur',
    items: [
      {
        itemId: targetItem.id,
        sku: targetItem.sku,
        detail: '1.5 to 5.00 mm CZ Lot White',
        qtySold: 6.68,
        qtyReturned: 0.5137,
        unit: 'KG',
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

  return {
    ...prev,
    inventory: nextInventory,
    parties: nextParties,
    sales: [rebuiltInvoice, ...keptSales],
    saleReturns: [rebuiltReturn, ...keptReturns],
    auditLogs: [
      {
        id: `audit_onetime_na1215_${Date.now()}`,
        time: '28.12.2026 08:00 PKT',
        user: OWNER_NAME,
        action:
          'One-time reset: Removed NA-1215/NA-1216 & returns; recreated NA-1215 (15.12.2026) and TCS Sale Return SR-1001 (25.12.2026, 513.7g, Rs 8,219.2)',
      },
      ...prev.auditLogs,
    ].slice(0, 300),
  };
}

export function shouldRunOneTimeNa1215Reset(ownerEmail?: string | null): boolean {
  if (!isOwnerEmail(ownerEmail)) return false;
  try {
    return localStorage.getItem(ONETIME_NA1215_RESET_KEY) !== 'done';
  } catch {
    return false;
  }
}

export function markOneTimeNa1215ResetDone(): void {
  try {
    localStorage.setItem(ONETIME_NA1215_RESET_KEY, 'done');
  } catch {
    // Ignore storage quota errors
  }
}
