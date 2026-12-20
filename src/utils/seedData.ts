import type { ABMSDatabase, OnlinePlatformId, ReportId, ScreenId } from '../types/abms';
import { formatPKTDateTime } from './dateUtils';

export const OWNER_EMAIL = 'ahmer.iqbal.khan@gmail.com';
export const OWNER_NAME = 'Ahmer Iqbal';

export const DEFAULT_COMPANY_LOGO =
  '/assets/aistudio/Screenshot_20261219_142233_WhatsAppBusiness_1__1d0bc683.jpg';
export const DEFAULT_COMPANY_NAME = "N. A Gem's";
export const DEFAULT_COMPANY_OWNER = 'Nazim Ahmer Nagina';
export const DEFAULT_COMPANY_SUBTITLE = 'Nazim Ahmer Nagina Farosh';
export const DEFAULT_COMPANY_ADDRESS =
  'Shop # 6, Back Side Of New Rainbow Hotel, Cristian Colony, Nagina Pull Station Road, Hyderabad.';
export const DEFAULT_COMPANY_PHONE = '03320001602, 03115005554, 03275470059';
export const DEFAULT_COMPANY_CITY = 'Hyderabad';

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
      colours: ['White', 'Ruby Red', 'Emerald Green', 'Sapphire Blue', 'Champagne', 'Black'],
      sizes: ['1.5 to 5.00 mm', '2.00 mm', '3.00 mm', '5x7 mm', '6x8 mm'],
      shapes: ['Round', 'Oval', 'Pear', 'Marquise', 'Octagon', 'Lot'],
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
