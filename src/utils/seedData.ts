import type { ABMSDatabase, OnlinePlatformId, ReportId, ScreenId } from '../types/abms';
import { formatPKTDateTime } from './dateUtils';

export const OWNER_EMAIL = 'ahmer.iqbal.khan@gmail.com';
export const OWNER_NAME = 'Ahmer Iqbal';
export const OWNER_WORKSPACE_ID = 'na_gems';
export const OWNER_STORAGE_KEY = 'abms_na_gems_db_v1';

export const DEFAULT_COMPANY_LOGO =
  '/assets/aistudio/Screenshot_20261219_142233_WhatsAppBusiness_1__1d0bc683.jpg';
export const DEFAULT_COMPANY_NAME = "N. A Gem's";
export const DEFAULT_COMPANY_OWNER = 'Nazim Ahmer Nagina';
export const DEFAULT_COMPANY_SUBTITLE = 'Nazim Ahmer Nagina Farosh';
export const DEFAULT_COMPANY_ADDRESS =
  'Shop # 6, Back Side Of New Rainbow Hotel, Cristian Colony, Nagina Pull Station Road, Hyderabad.';
export const DEFAULT_COMPANY_PHONE = '03320001602, 03115005554, 03275470059';
export const DEFAULT_COMPANY_CITY = 'Hyderabad';

export function isOwnerEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase());
}

export function isOwnerWorkspaceSettings(settings?: { companyName?: string; ownerEmail?: string; email?: string; phone?: string } | null): boolean {
  if (!settings) return false;
  if (isOwnerEmail(settings.ownerEmail) || isOwnerEmail(settings.email)) return true;
  const name = (settings.companyName || '').trim().toLowerCase();
  if (name === DEFAULT_COMPANY_NAME.toLowerCase() || name === "n.a gem's" || name === 'n.a. gems') return true;
  if ((settings.phone || '').includes('03320001602')) return true;
  return false;
}

export function sanitizeTenantKey(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

export function getWorkspaceIdForUser(uid?: string | null, email?: string | null): string {
  if (isOwnerEmail(email)) return OWNER_WORKSPACE_ID;
  const cleanUid = sanitizeTenantKey(uid || '');
  if (cleanUid) return `ws_${cleanUid}`;
  const cleanEmail = sanitizeTenantKey(email || '');
  return cleanEmail ? `ws_${cleanEmail}` : 'ws_blank';
}

export function getStorageKeyForEmail(email?: string | null): string {
  if (!email) return 'abms_ws_blank_v1';
  if (isOwnerEmail(email)) return OWNER_STORAGE_KEY;
  const clean = sanitizeTenantKey(email);
  return clean ? `abms_ws_${clean}_v1` : 'abms_ws_blank_v1';
}

export const ALL_SCREENS: ScreenId[] = [
  'dashboard',
  'sale',
  'sale_return',
  'purchase',
  'inventory',
  'shipments',
  'reports',
  'daily_closing',
  'vendor',
  'customer',
  'chat',
  'settings',
  'online',
  'news_rates',
  'rozana_entry',
  'ledger_assistant',
  'birthstone_zaicha',
];

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Tea',
  'Food',
  'Salaries',
  'Maintenance',
  'Utility Bills',
  'Eidi',
  'Conveyance',
  'Stationery',
  'Guests',
  'Rent',
  'Mobile/Internet',
  'Other',
];

export function getExpenseCategories(custom?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...DEFAULT_EXPENSE_CATEGORIES, ...(Array.isArray(custom) ? custom : [])]) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export const DEFAULT_CONSIGNMENT_SERVICES = [
  { id: 'svc_tcs', name: 'TCS', uanNumber: '111-123-456', isDefault: true },
  { id: 'svc_leopards', name: 'Leopards', uanNumber: '111-300-786', isDefault: true },
  { id: 'svc_mp', name: 'M&P', uanNumber: '111-202-202', isDefault: true },
  { id: 'svc_train', name: 'Train (Pakistan Railways)', uanNumber: '117', isDefault: true },
  { id: 'svc_shalimar', name: 'Shalimar Express', uanNumber: '042-111-222-333', isDefault: true },
  { id: 'svc_daewoo', name: 'Daewoo FastEx', uanNumber: '111-007-008', isDefault: true },
];

export function getConsignmentServices(
  custom?: { id: string; name: string; uanNumber: string; isDefault?: boolean }[],
) {
  const seen = new Set<string>();
  const out: { id: string; name: string; uanNumber: string; isDefault?: boolean }[] = [];
  for (const s of [...DEFAULT_CONSIGNMENT_SERVICES, ...(Array.isArray(custom) ? custom : [])]) {
    const key = (s.name || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

export const DEFAULT_ITEM_SIZES: string[] = [
  '0.50 mm', '0.60 mm', '0.70 mm', '0.80 mm', '0.90 mm',
  '1.00 mm', '1.10 mm', '1.20 mm', '1.25 mm', '1.30 mm', '1.35 mm', '1.40 mm', '1.50 mm',
  '1.60 mm', '1.70 mm', '1.75 mm', '1.80 mm', '1.90 mm',
  '2.00 mm', '2.10 mm', '2.20 mm', '2.25 mm', '2.30 mm', '2.40 mm', '2.50 mm',
  '2.60 mm', '2.70 mm', '2.75 mm', '2.80 mm', '2.90 mm',
  '3.00 mm', '3.25 mm', '3.50 mm', '3.75 mm',
  '4.00 mm', '4.25 mm', '4.50 mm', '4.75 mm',
  '5.00 mm', '5.25 mm', '5.50 mm', '5.75 mm',
  '6.00 mm', '6.25 mm', '6.50 mm', '6.75 mm',
  '7.00 mm', '7.25 mm', '7.50 mm', '7.75 mm',
  '8.00 mm', '8.25 mm', '8.50 mm', '8.75 mm',
  '9.00 mm', '9.25 mm', '9.50 mm', '9.75 mm',
  '10.00 mm', '10.25 mm', '10.50 mm', '10.75 mm',
  '11.00 mm', '11.25 mm', '11.50 mm', '11.75 mm',
  '12.00 mm', '12.25 mm', '12.50 mm', '12.75 mm',
  '13.00 mm', '13.25 mm', '13.50 mm', '13.75 mm',
  '14.00 mm', '14.25 mm', '14.50 mm', '14.75 mm',
  '15.00 mm', '15.25 mm', '15.50 mm', '15.75 mm',
  '16.00 mm', '16.25 mm', '16.50 mm', '16.75 mm',
  '17.00 mm', '17.25 mm', '17.50 mm', '17.75 mm',
  '18.00 mm', '18.25 mm', '18.50 mm', '18.75 mm',
  '19.00 mm', '19.25 mm', '19.50 mm', '19.75 mm',
  '20.00 mm', '20.25 mm', '20.50 mm', '20.75 mm',
  '21.00 mm', '21.25 mm', '21.50 mm', '21.75 mm',
  '22.00 mm', '22.25 mm', '22.50 mm', '22.75 mm',
  '23.00 mm', '23.25 mm', '23.50 mm', '23.75 mm',
  '24.00 mm', '24.25 mm', '24.50 mm', '24.75 mm',
  '25.00 mm', '25.25 mm', '25.50 mm', '25.75 mm',
  '26.00 mm', '26.25 mm', '26.50 mm', '26.75 mm',
  '27.00 mm', '27.25 mm', '27.50 mm', '27.75 mm',
  '28.00 mm', '28.25 mm', '28.50 mm', '28.75 mm',
  '29.00 mm', '29.25 mm', '29.50 mm', '29.75 mm',
  '30.00 mm',
];

export const DEFAULT_ITEM_COLOURS: string[] = [
  'Black', 'White', 'Red', 'Blue', 'Green', 'Yellow', 'Orange', 'Pink',
  'Amethyst', 'Coffee', 'Grey', 'Silver', 'Champagn',
  'Sky Blue', 'Light Blue', 'Dark Blue', 'Navy Blue', 'Royal Blue', 'Turquoise', 'Aqua',
  'Sea Green', 'Emerald Green', 'Parrot Green', 'Mint Green', 'Paredot Green',
  'Baby Pink', 'Pink L', 'Pink D', 'Mehroon', 'Dark Red', 'Light Red', 'Orange Red',
  'Peach', 'Salmon', 'Lemon Yellow', 'Mustard Yellow', 'Light Yellow', 'Dark Yellow',
  'Golden Yellow', 'Light Orange', 'Dark Orange', 'Rust',
  'Coffee Brown', 'Chocolate Brown', 'Light Brown', 'Dark Brown', 'Khaki', 'Beige',
];

export const DEFAULT_ITEM_SHAPES: string[] = [
  'Round', 'Oval', 'Pear', 'Marquise', 'Octagon', 'Lot',
  'Square', 'Heart', 'Emerald', 'Princess', 'Cushion', 'Baguette',
  'Trillion', 'Cabochon', 'Drops', 'Star', 'Triangle', 'Navette',
];

export function mergeUniqueMasterList(defaults: string[], custom?: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...defaults, ...(Array.isArray(custom) ? custom : [])]) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function getItemSizes(custom?: string[]): string[] {
  return mergeUniqueMasterList(DEFAULT_ITEM_SIZES, custom);
}

export function getItemColours(custom?: string[]): string[] {
  return mergeUniqueMasterList(DEFAULT_ITEM_COLOURS, custom);
}

export function getItemShapes(custom?: string[]): string[] {
  return mergeUniqueMasterList(DEFAULT_ITEM_SHAPES, custom);
}

export const ALL_REPORTS: ReportId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export const REPORT_TITLES: Record<ReportId, string> = {
  1: 'Sale Report',
  2: 'Purchase Report',
  3: 'Stock Report',
  4: 'Profit Report',
  5: 'Shipment Report',
  6: 'Payment Due Report',
  7: 'Vendor Ledger',
  8: 'Customer Ledger',
  9: 'Item Postmortem',
  10: 'Dispatched / Not Dispatched',
  11: 'Extra Expense',
  12: 'Carry',
  13: 'Bank & Digital',
};

function createEmptyPlatform(platform: OnlinePlatformId) {
  return {
    platform,
    connected: false,
    storeName: '',
    fields: {},
    maskedPreview: {},
  };
}

/**
 * Completely blank isolated workspace for any non-owner user / fresh download.
 * Contains ZERO company name, logo, address, phone, email, NTN, customers,
 * invoices, stock, ledger, or owner data.
 * Keeps ONLY standard Size, Colour, and Shape master lists and app rules.
 */
export function createEmptyWorkspaceDatabase(
  ownerEmail = '',
  ownerName = '',
): ABMSDatabase {
  const cleanEmail = ownerEmail.trim().toLowerCase();
  const cleanName = ownerName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : '');
  return {
    settings: {
      companyName: '',
      subtitle: '',
      ownerName: cleanName,
      ownerEmail: cleanEmail,
      address: '',
      phone: '',
      email: cleanEmail,
      city: '',
      ntnGst: '',
      logoUrl: '',
      lowStockLimit: 5,
      rmbRate: 39.5,
      defaultCourierCharges: 0,
    },
    masterData: {
      categories: [],
      subCategories: [],
      colours: [...DEFAULT_ITEM_COLOURS],
      sizes: [...DEFAULT_ITEM_SIZES],
      shapes: [...DEFAULT_ITEM_SHAPES],
      oneTps: ['1TP', '2TP', 'Lot', 'AAA'],
      units: ['KG', 'Gram', 'Carat', 'Piece', 'Packet'],
      suppliers: [],
      expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
    },
    consignmentServices: getConsignmentServices(),
    users: cleanEmail
      ? [
          {
            id: `owner_${sanitizeTenantKey(cleanEmail) || 'user'}`,
            name: cleanName || 'Owner',
            email: cleanEmail,
            role: 'Owner',
            allowedScreens: [...ALL_SCREENS],
            allowedReports: [...ALL_REPORTS],
            permissions: {
              canEdit: true,
              canDelete: true,
              canChat: true,
              canDispatch: true,
              canCreateSaleReturn: true,
            },
            locked: true,
            active: true,
          },
        ]
      : [],
    inventory: [],
    sales: [],
    saleReturns: [],
    purchases: [],
    shipments: [],
    parties: [],
    expenses: [],
    carries: [],
    carryInvoices: [],
    vendorPayments: [],
    customerReceivings: [],
    cashSales: [],
    paymentAccounts: [],
    costAuditHistory: [],
    tasks: [],
    chatMessages: [],
    auditLogs: [],
    onlineState: {
      active: false,
      platforms: {
        daraz: createEmptyPlatform('daraz'),
        ebay: createEmptyPlatform('ebay'),
        shopify: createEmptyPlatform('shopify'),
        yuplify: createEmptyPlatform('yuplify'),
        alibaba: createEmptyPlatform('alibaba'),
      },
      orders: [],
    },
  };
}

export function createInitialDatabase(): ABMSDatabase {
  return {
    settings: {
      companyName: DEFAULT_COMPANY_NAME,
      subtitle: DEFAULT_COMPANY_SUBTITLE,
      ownerName: DEFAULT_COMPANY_OWNER,
      ownerEmail: OWNER_EMAIL,
      address: DEFAULT_COMPANY_ADDRESS,
      phone: DEFAULT_COMPANY_PHONE,
      email: OWNER_EMAIL,
      city: DEFAULT_COMPANY_CITY,
      ntnGst: '',
      logoUrl: DEFAULT_COMPANY_LOGO,
      lowStockLimit: 5,
      rmbRate: 39.5,
      defaultCourierCharges: 2890,
    },
    masterData: {
      categories: ['CZ', 'Zircon', 'Corundum', 'Glass', 'Natural'],
      subCategories: [
        { id: 'sub_cz_machine_cut', name: 'Machine Cut', category: 'CZ' },
      ],
      colours: [...DEFAULT_ITEM_COLOURS],
      sizes: [...DEFAULT_ITEM_SIZES],
      shapes: [...DEFAULT_ITEM_SHAPES],
      oneTps: ['1TP', '2TP', 'Lot', 'AAA'],
      units: ['KG', 'Gram', 'Carat', 'Piece', 'Packet'],
      suppliers: ['Yiwu Gems Co.', 'Wuzhou CZ Factory', 'Guangzhou Stone Trading'],
      expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
    },
    users: [
      {
        id: 'owner_ahmer',
        name: OWNER_NAME,
        email: OWNER_EMAIL,
        role: 'Owner',
        allowedScreens: [...ALL_SCREENS],
        allowedReports: [...ALL_REPORTS],
        permissions: {
          canEdit: true,
          canDelete: true,
          canChat: true,
          canDispatch: true,
          canCreateSaleReturn: true,
        },
        locked: true,
        active: true,
      },
    ],
    inventory: [
      {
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
      },
    ],
    sales: [
      {
        id: 'sale_na_1215',
        invoiceNo: 'NA-1215',
        date: '15.12.2026',
        customerName: 'Mr. Sajid Bhai (BHP)',
        city: 'Bahawalpur',
        shippingAddress: 'Main Bazar, Bahawalpur',
        consignmentNo: 'LE-7861215',
        expectedDelivery: '18.12.2026',
        items: [
          {
            itemId: 'inv_abms_001',
            sku: 'ABMS-001',
            detail: '1.5 to 5.00 mm CZ Lot White',
            qty: 6.68,
            unit: 'KG',
            basePricePkr: 16000,
            ratePkr: 16000,
            amountPkr: 106880,
            costPkrAtSale: 10073,
          },
        ],
        subtotal: 106880,
        courierCharges: 2890,
        grandTotal: 109770,
        paidAmount: 0,
        paymentMethod: 'Bank',
        dispatched: false,
        stockDeducted: false,
        returned: false,
        createdBy: OWNER_NAME,
        updatedAt: '15.12.2026',
      },
    ],
    saleReturns: [],
    purchases: [],
    shipments: [],
    parties: [
      {
        id: 'cust_sajid_bhp',
        type: 'customer',
        name: 'Mr. Sajid Bhai (BHP)',
        phone: '03000000000',
        city: 'Bahawalpur',
        openingBalance: 0,
      },
      {
        id: 'vend_wuzhou',
        type: 'vendor',
        name: 'Wuzhou CZ Factory',
        phone: '+86-774-000000',
        city: 'Wuzhou',
        openingBalance: 0,
      },
    ],
    expenses: [],
    carries: [],
    vendorPayments: [],
    customerReceivings: [],
    cashSales: [],
    tasks: [],
    chatMessages: [],
    auditLogs: [
      {
        id: 'audit_init',
        time: formatPKTDateTime(),
        user: OWNER_NAME,
        action: 'ABMS workspace initialized with seed invoice NA-1215 and ABMS-001',
      },
    ],
    onlineState: {
      active: false,
      platforms: {
        daraz: createEmptyPlatform('daraz'),
        ebay: createEmptyPlatform('ebay'),
        shopify: createEmptyPlatform('shopify'),
        yuplify: createEmptyPlatform('yuplify'),
        alibaba: createEmptyPlatform('alibaba'),
      },
      orders: [],
    },
  };
}
