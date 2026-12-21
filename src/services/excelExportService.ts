import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  ABMSDatabase,
  FreightMode,
  InventoryItem,
  LanguageOption,
  OnlineOrder,
  OnlinePlatformId,
} from '../types/abms';
import {
  getUnauthorizedExcelMessage,
  isAuthorizedExcelUser,
} from '../utils/appVersion';
import {
  buildUnifiedDailyEntries,
  computeAccountBalances,
  computeAajKaHisabTotals,
  resolveCarryInvoiceCustomer,
} from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import { translateExpenseCategory, translatePaymentMethod } from '../utils/i18n';

export const FULL_WORKBOOK_SHEET_ORDER = [
  'Dashboard',
  'Sale',
  'Invoice_Print',
  'Purchase',
  'Inventory',
  'Shipments',
  'Vendors',
  'Customers',
  'Reports_13',
  'Daily_Closing',
  'Extra_Expense',
  'Carry',
  'Master_Data',
  'Settings',
  'Audit_Log',
  'Manual',
  'Vendor Payments',
  'Expenses',
  'Received Payment',
  'Cash Sales',
  'Carry Invoice',
  'Aaj ka Hisab',
  'Opening Balance',
  'Bank Accounts',
  'Easypaisa Accounts',
  'JazzCash Accounts',
] as const;

const FORMULA_ROW_START = 4;
const FORMULA_ROW_END = 503; // 500 rows pre-wired with live formulas

function setFormulaCell(
  ws: XLSX.WorkSheet,
  addr: string,
  formula: string,
  type: 'n' | 's' = 'n',
  cachedValue?: number | string,
  numFmt?: string,
) {
  const cell: XLSX.CellObject = {
    t: type,
    f: formula,
    v: cachedValue !== undefined ? cachedValue : type === 's' ? '' : 0,
    ...(numFmt ? { z: numFmt } : {}),
  };
  ws[addr] = cell;
}

function makeSheetFromRows(
  instruction: string,
  headers: string[],
  rows: (string | number | boolean)[][],
  colWidths: number[],
): XLSX.WorkSheet {
  const aoa: (string | number | boolean)[][] = [
    [instruction],
    headers,
    ...rows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = colWidths.map((wch) => ({ wch }));
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, headers.length - 1) } }];
  ws['!rows'] = [{ hpt: 24 }, { hpt: 24 }];
  return ws;
}

export async function buildFullSoftwareWorkbookBuffer(
  db: ABMSDatabase,
  language: LanguageOption = 'en',
): Promise<Uint8Array> {
  // Security guarantee: NEVER include Online Orders, Platforms, or API keys in Excel export
  const isUr = language === 'ur';
  const wb = XLSX.utils.book_new();
  const today = formatDateDDMMYYYY();

  // 1) Dashboard
  const dashRows: (string | number)[][] = isUr
    ? [
        ['اشاریہ', 'رقم / تعداد (خودکار فارمولا)', 'تفصیل'],
        ['واجب الوصول رقم (روپے)', 0, 'غیر ادا شدہ فعال بلوں کا کل بیلنس'],
        ['بقایا بل (تعداد)', 0, 'وہ بل جن پر بیلنس باقی ہے'],
        ['ارسال نہیں ہوئے (تعداد)', 0, 'وہ بل جو ابھی ارسال نہیں ہوئے'],
        ['کم اسٹاک آئٹمز (تعداد)', 0, 'کم اسٹاک کی حد کے برابر یا کم آئٹمز'],
        ['آج کی فروخت (روپے)', 0, `${today} کی کل فروخت`],
        ['خالص اختتامی رقم (روپے)', 0, 'یومیہ بندش سے منسلک'],
        ['کل اسٹاک مالیت (روپے)', 0, 'دستیاب مقدار × فروخت قیمت'],
        ['غیر ادا شدہ شپمنٹس (روپے)', 0, 'واجب الادا کرایہ'],
      ]
    : [
        ['Metric', 'Value (Live Formula)', 'Notes'],
        ['PAYMENT DUE (PKR)', 0, 'Total unpaid balance across active sales'],
        ['PENDING SALE (COUNT)', 0, 'Invoices with remaining balance > 0'],
        ['NOT DISPATCHED (COUNT)', 0, 'Invoices not yet dispatched'],
        ['LOW STOCK ITEMS (COUNT)', 0, 'Inventory items at or below Low Stock Limit'],
        ['TODAY SALE (PKR)', 0, `Sales total for ${today}`],
        ['NET CLOSING (PKR)', 0, 'Linked to Daily_Closing Net Closing'],
        ['TOTAL INVENTORY VALUE (PKR)', 0, 'Sum of In Hand x Sale Price'],
        ['TOTAL SHIPMENTS UNPAID (PKR)', 0, 'Pending freight payable'],
      ];
  const wsDash = makeSheetFromRows(
    isUr
      ? 'ہدایت: ڈیش بورڈ کے تمام اعداد و شمار خودکار فارمولوں سے چلتے ہیں۔ سفید فارمولا خانوں کو نہ چھیڑیں۔'
      : 'Hidayat: Dashboard ke saare numbers automatic formulas se chalte hain. White formula cells ko mat chhedo.',
    isUr ? ['اشاریہ', 'براہ راست رقم / تعداد', 'تفصیل'] : ['KPI', 'Live Value', 'Details'],
    dashRows.slice(1),
    [32, 22, 46],
  );
  setFormulaCell(wsDash, 'B3', 'SUM(Sale!L4:L503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B4', 'COUNTIF(Sale!L4:L503,">0")', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B5', 'COUNTIF(Sale!N4:N503,"No")', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B6', 'COUNTIF(Inventory!N4:N503,"<="&Settings!B5)-COUNTBLANK(Inventory!A4:A503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B7', 'Daily_Closing!B4', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B8', 'Daily_Closing!B13', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B9', 'SUM(Inventory!R4:R503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B10', 'SUM(Shipments!K4:K503)', 'n', undefined, '#,##0');
  wsDash['!ref'] = 'A1:C10';
  XLSX.utils.book_append_sheet(wb, wsDash, 'Dashboard');

  // 2) Sale
  const saleHeaders = isUr
    ? ['بل نمبر', 'تاریخ', 'کسٹمر', 'شہر', 'آئٹم', 'تعداد', 'نرخ', 'رقم', 'کورئیر', 'کل رقم', 'ادا شدہ', 'بیلنس', 'طریقہ ادائیگی', 'ارسال شدہ']
    : [
        'Invoice No',
        'Date',
        'Customer',
        'City',
        'Item',
        'Qty',
        'Rate',
        'Amount',
        'Courier',
        'Grand Total',
        'Paid',
        'Balance',
        'Payment Method',
        'Dispatched',
      ];
  const saleSummaryRow = [
    'TOTALS ->',
    '',
    '',
    '',
    '',
    0,
    '',
    0,
    0,
    0,
    0,
    0,
    '',
    '',
  ];
  const saleDataRows: (string | number)[][] = [];
  for (const s of db.sales) {
    if (s.returned) continue;
    const itemSummary = s.items.map((i) => `${i.detail} (${i.qty})`).join(', ');
    const totalQty = s.items.reduce((sum, i) => sum + i.qty, 0);
    const avgRate = totalQty > 0 ? Math.round(s.subtotal / totalQty) : 0;
    saleDataRows.push([
      s.invoiceNo,
      s.date,
      s.customerName,
      s.city,
      itemSummary,
      totalQty,
      avgRate,
      s.subtotal,
      s.courierCharges,
      s.grandTotal,
      s.paidAmount,
      Math.max(0, s.grandTotal - s.paidAmount),
      s.paymentMethod,
      s.dispatched ? 'Yes' : 'No',
    ]);
  }
  const wsSale = makeSheetFromRows(
    isUr
      ? 'ہدایت: پیلے خانوں میں نئی فروخت درج کریں (سطر 4 سے نیچے)۔ رقم، کل رقم اور بیلنس خودکار شمار ہوں گے۔'
      : 'Hidayat: Yellow cells me naya sale likho (Row 4 se neeche). Amount, Grand Total aur Balance white formula cells khud calculate honge.',
    saleHeaders,
    [saleSummaryRow, ...saleDataRows],
    [14, 13, 24, 15, 32, 10, 12, 14, 12, 14, 14, 14, 16, 13],
  );
  // Row 3 = Totals row
  setFormulaCell(wsSale, 'F3', 'SUM(F4:F503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsSale, 'H3', 'SUM(H4:H503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'I3', 'SUM(I4:I503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'L3', 'SUM(L4:L503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsSale, `H${r}`, `IF(OR(F${r}="",G${r}=""),0,F${r}*G${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsSale, `J${r}`, `IF(A${r}="",0,H${r}+I${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsSale, `L${r}`, `IF(A${r}="",0,J${r}-K${r})`, 'n', undefined, '#,##0');
  }
  wsSale['!ref'] = `A1:N${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsSale, 'Sale');

  // 3) Invoice_Print
  const defaultInv = db.sales.find((s) => s.invoiceNo === 'NA-1215')?.invoiceNo || db.sales[0]?.invoiceNo || 'NA-1215';
  const invAoa: (string | number)[][] = [
    ['Hidayat: Yellow cell E5 me Invoice No badlo (maslan NA-1215), poora invoice automatic Sale sheet se update ho jayega. Print ke liye A4 set hai.'],
    ["N.A GEM'S", '', '', '', 'INVOICE', ''],
    ['Nazim Ahmer Nagina Farosh', '', '', '', 'Invoice No (Type Here):', defaultInv],
    ['Shop # 6, Back Side Of New Rainbow Hotel, Cristian Colony, Nagina Pull Station Road, Hyderabad.', '', '', '', 'Date:', ''],
    ['Phones: 03320001602, 03115005554, 03275470059', '', '', '', 'Payment Mode:', ''],
    ['Customer:', '', '', 'City:', '', ''],
    ['Courier:', 'Leopards Courier Service (Pvt) Ltd', 'UAN:', '111-300-786', 'Dispatched:', ''],
    ['', '', '', '', '', ''],
    ['Item No.', 'Detail', 'Weight / Qty', 'Rate (PKR)', 'Amount (PKR)', ''],
    [1, '', 0, 0, 0, ''],
    [2, '', '', '', 0, ''],
    [3, '', '', '', 0, ''],
    [4, '', '', '', 0, ''],
    ['', '', '', 'Subtotal:', 0, ''],
    ['', '', '', 'Courier Charges:', 0, ''],
    ['', '', '', 'GRAND TOTAL (PKR):', 0, ''],
    ['', '', '', 'Paid Amount:', 0, ''],
    ['', '', '', 'Balance Due:', 0, ''],
    ['', '', '', '', '', ''],
    ['Easypaisa:', '03320001602 - Ahmer Iqbal', '', '', '', ''],
    ['Meezan Bank:', 'AHMER IQBAL | A/C: 16020109874519 | IBAN: PK54MEZN0016020109874519', '', '', '', ''],
    ['Thank you for your business!', '', '', '', '', ''],
  ];
  const wsInv = XLSX.utils.aoa_to_sheet(invAoa);
  wsInv['!cols'] = [{ wch: 16 }, { wch: 36 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 12 }];
  wsInv['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 3 } },
    { s: { r: 4, c: 0 }, e: { r: 4, c: 3 } },
    { s: { r: 19, c: 1 }, e: { r: 19, c: 5 } },
    { s: { r: 20, c: 1 }, e: { r: 20, c: 5 } },
    { s: { r: 21, c: 0 }, e: { r: 21, c: 5 } },
  ];
  // Link Invoice_Print cells to Sale sheet via classic VLOOKUP (Excel + Google Sheets compatible)
  setFormulaCell(wsInv, 'F4', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,2,FALSE),"")', 's');
  setFormulaCell(wsInv, 'F5', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,13,FALSE),"")', 's');
  setFormulaCell(wsInv, 'B6', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,3,FALSE),"")', 's');
  setFormulaCell(wsInv, 'E6', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,4,FALSE),"")', 's');
  setFormulaCell(wsInv, 'F7', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,14,FALSE),"")', 's');
  setFormulaCell(wsInv, 'B10', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,5,FALSE),"")', 's');
  setFormulaCell(wsInv, 'C10', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,6,FALSE),0)', 'n', undefined, '#,##0.###');
  setFormulaCell(wsInv, 'D10', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,7,FALSE),0)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E10', 'IF(OR(C10="",D10=""),0,C10*D10)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E11', 'IF(OR(C11="",D11=""),0,C11*D11)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E12', 'IF(OR(C12="",D12=""),0,C12*D12)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E13', 'IF(OR(C13="",D13=""),0,C13*D13)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E14', 'SUM(E10:E13)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E15', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,9,FALSE),0)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E16', 'E14+E15', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E17', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$N$503,11,FALSE),0)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E18', 'E16-E17', 'n', undefined, '#,##0');
  wsInv['!ref'] = 'A1:F22';
  XLSX.utils.book_append_sheet(wb, wsInv, 'Invoice_Print');

  // 4) Purchase
  const purchHeaders = isUr
    ? ['تاریخ', 'SKU', 'نام', 'قسم', 'ذیلی قسم', 'رنگ', 'سائز', 'شکل', '1TP', 'اکائی', 'بیچ نمبر', 'سینٹ (RMB)', 'کرایہ', 'ذریعہ ترسیل', 'تعداد', 'لاگت روپے', 'کل لاگت روپے', 'قیمت فروخت روپے', 'سپلائر', 'طریقہ ادائیگی', 'ادا شدہ', 'تفصیل']
    : [
        'Date',
        'SKU',
        'Name',
        'Category',
        'Sub Category',
        'Colour',
        'Size',
        'Shape',
        '1TP',
        'Unit',
        'Batch #',
        'Cent (RMB)',
        'Freight',
        'Freight Mode',
        'Qty',
        'Cost PKR',
        'Total Cost PKR',
        'Sale Price PKR',
        'Supplier',
        'Payment Method',
        'Paid',
        'Remarks',
      ];
  const purchTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', '', '', '', '', '', '', '', '', '', '', '', 0, '', 0, '', '', '', 0, ''];
  const purchRows = db.purchases.map((p) => [
    p.date,
    p.sku,
    p.name,
    p.category,
    p.subCategory,
    p.colour,
    p.size,
    p.shape,
    p.oneTp,
    p.unit,
    p.batch,
    p.centRmb,
    p.freight,
    p.freightMode,
    p.qty,
    p.costPkr,
    p.totalCostPkr,
    p.salePricePkr,
    p.supplier,
    p.paymentMethod,
    p.paidAmount,
    p.remarks,
  ]);
  const wsPurch = makeSheetFromRows(
    isUr
      ? 'ہدایت: پیلے خانوں میں خریداری درج کریں۔ لاگت روپے اور کل لاگت خودکار شمار ہوں گی۔'
      : 'Hidayat: Yellow cells me purchase entry likho. Cost PKR aur Total Cost automatic Settings!RMB_Rate se calculate honge.',
    purchHeaders,
    [purchTotals, ...purchRows],
    [13, 12, 26, 14, 15, 13, 14, 12, 10, 10, 12, 12, 11, 13, 10, 14, 16, 14, 22, 15, 14, 24],
  );
  setFormulaCell(wsPurch, 'O3', 'SUM(O4:O503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsPurch, 'Q3', 'SUM(Q4:Q503)', 'n', undefined, '#,##0');
  setFormulaCell(wsPurch, 'U3', 'SUM(U4:U503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsPurch, `P${r}`, `IF(L${r}="",0,ROUND((L${r}+M${r})*RMB_Rate,0))`, 'n', undefined, '#,##0');
    setFormulaCell(wsPurch, `Q${r}`, `IF(O${r}="",0,P${r}*O${r})`, 'n', undefined, '#,##0');
  }
  wsPurch['!ref'] = `A1:V${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsPurch, 'Purchase');

  // 5) Inventory
  const invHeaders = isUr
    ? ['SKU', 'نام', 'قسم', 'ذیلی قسم', 'رنگ', 'سائز', 'شکل', '1TP', 'اکائی', 'بیچ', 'سینٹ (RMB)', 'کرایہ', 'ذریعہ ترسیل', 'دستیاب اسٹاک', 'کل RMB', 'لاگت روپے', 'قیمت فروخت روپے', 'اسٹاک مالیت روپے']
    : [
        'SKU',
        'Name',
        'Category',
        'Sub Category',
        'Colour',
        'Size',
        'Shape',
        '1TP',
        'Unit',
        'Batch',
        'Cent (RMB)',
        'Freight',
        'Freight Mode',
        'In Hand',
        'RMB Total',
        'Cost PKR',
        'Sale Price PKR',
        'Stock Value PKR',
      ];
  const invTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', '', '', '', '', '', '', '', '', '', '', 0, 0, '', '', 0];
  const invRows = db.inventory.map((it) => [
    it.sku,
    it.name,
    it.category,
    it.subCategory,
    it.colour,
    it.size,
    it.shape,
    it.oneTp,
    it.unit,
    it.batch,
    it.centRmb,
    it.freight,
    it.freightMode,
    it.inHand,
    0,
    0,
    it.salePricePkr,
    0,
  ]);
  const wsInvSheet = makeSheetFromRows(
    isUr
      ? 'ہدایت: نیا اسٹاک پیلے خانوں میں شامل کریں۔ کل RMB، لاگت اور مالیت خودکار شمار ہوتی ہیں۔'
      : 'Hidayat: Naya stock yellow cells me add ya paste karo. RMB Total, Cost PKR aur Stock Value 500 rows tak automatic chalte hain.',
    invHeaders,
    [invTotals, ...invRows],
    [13, 28, 14, 15, 13, 14, 12, 10, 10, 12, 12, 11, 13, 12, 14, 14, 15, 17],
  );
  setFormulaCell(wsInvSheet, 'N3', 'SUM(N4:N503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsInvSheet, 'O3', 'SUM(O4:O503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsInvSheet, 'R3', 'SUM(R4:R503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsInvSheet, `O${r}`, `IF(N${r}="",0,N${r}*K${r})`, 'n', undefined, '#,##0.##');
    setFormulaCell(wsInvSheet, `P${r}`, `IF(K${r}="",0,ROUND((K${r}+L${r})*RMB_Rate,0))`, 'n', undefined, '#,##0');
    setFormulaCell(wsInvSheet, `R${r}`, `IF(N${r}="",0,N${r}*Q${r})`, 'n', undefined, '#,##0');
  }
  wsInvSheet['!ref'] = `A1:R${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsInvSheet, 'Inventory');

  // 6) Shipments
  const shipHeaders = isUr
    ? ['تاریخ', 'ذریعہ', 'ڈبہ', 'وزن', 'دن', 'تفصیل', 'سپلائر', 'نرخ', 'رقم', 'ادا شدہ', 'بیلنس', 'حالت']
    : [
        'Date',
        'Mode',
        'Box',
        'Weight',
        'Days',
        'Detail',
        'Supplier',
        'Rate',
        'Amount',
        'Paid',
        'Balance',
        'Status',
      ];
  const shipTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', 0, 0, '', '', '', '', 0, 0, 0, ''];
  const shipRows = db.shipments.map((sh) => [
    sh.date,
    sh.mode,
    sh.box,
    sh.weight,
    sh.days,
    sh.detail,
    sh.supplier,
    sh.rate,
    sh.amount,
    sh.paid,
    sh.amount - sh.paid,
    '',
  ]);
  const wsShip = makeSheetFromRows(
    isUr
      ? 'ہدایت: شپمنٹ کی تفصیلات پیلے خانوں میں لکھیں۔ بیلنس اور حالت خودکار شمار ہوں گی۔'
      : 'Hidayat: Shipment details yellow cells me likho. Balance aur Status (Paid/Partial/Unpaid) automatic calculate hote hain.',
    shipHeaders,
    [shipTotals, ...shipRows],
    [13, 12, 10, 12, 10, 28, 22, 12, 14, 14, 14, 13],
  );
  setFormulaCell(wsShip, 'C3', 'SUM(C4:C503)', 'n', undefined, '#,##0');
  setFormulaCell(wsShip, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsShip, 'I3', 'SUM(I4:I503)', 'n', undefined, '#,##0');
  setFormulaCell(wsShip, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsShip, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsShip, `K${r}`, `IF(I${r}="",0,I${r}-J${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsShip, `L${r}`, `IF(I${r}="","",IF(J${r}>=I${r},"Paid",IF(J${r}>0,"Partial","Unpaid")))`, 's');
  }
  wsShip['!ref'] = `A1:L${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsShip, 'Shipments');

  // 7) Vendors
  const vendHeaders = isUr
    ? ['نام', 'فون', 'شہر', 'ابتدائی بیلنس', 'کل خریداری', 'ادا شدہ', 'بیلنس']
    : ['Name', 'Phone', 'City', 'Opening Balance', 'Purchase Total', 'Paid', 'Balance'];
  const vendTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', 0, 0, 0, 0];
  const vendRows = db.parties
    .filter((p) => p.type === 'vendor')
    .map((v) => [v.name, v.phone, v.city, v.openingBalance, 0, 0, 0]);
  const wsVend = makeSheetFromRows(
    isUr
      ? 'ہدایت: وینڈر کا نام اور ابتدائی بیلنس لکھیں۔ کل خریداری، ادا شدہ اور بیلنس خودکار شمار ہوتے ہیں۔'
      : 'Hidayat: Vendor ka naam aur opening balance likho. Purchase Total, Paid aur Balance Purchase sheet se SUMIF ke zariye aata hai.',
    vendHeaders,
    [vendTotals, ...vendRows],
    [26, 16, 16, 16, 16, 16, 16],
  );
  setFormulaCell(wsVend, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
  setFormulaCell(wsVend, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0');
  setFormulaCell(wsVend, 'F3', 'SUM(F4:F503)', 'n', undefined, '#,##0');
  setFormulaCell(wsVend, 'G3', 'SUM(G4:G503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsVend, `E${r}`, `IF(A${r}="",0,SUMIF(Purchase!$S$4:$S$503,A${r},Purchase!$Q$4:$Q$503))`, 'n', undefined, '#,##0');
    setFormulaCell(wsVend, `F${r}`, `IF(A${r}="",0,SUMIF(Purchase!$S$4:$S$503,A${r},Purchase!$U$4:$U$503)+SUMIF('Vendor Payments'!$C$4:$C$503,A${r},'Vendor Payments'!$D$4:$D$503))`, 'n', undefined, '#,##0');
    setFormulaCell(wsVend, `G${r}`, `IF(A${r}="",0,D${r}+E${r}-F${r})`, 'n', undefined, '#,##0');
  }
  wsVend['!ref'] = `A1:G${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsVend, 'Vendors');

  // 8) Customers
  const custHeaders = isUr
    ? ['نام', 'فون', 'شہر', 'ابتدائی بیلنس', 'کل فروخت', 'ادا شدہ', 'بیلنس', 'بلنگ پتہ', 'ای میل', 'ٹیکس نمبر']
    : [
        'Name',
        'Phone',
        'City',
        'Opening Balance',
        'Sale Total',
        'Paid',
        'Balance',
        'Billing Address',
        'Email',
        'NTN / CNIC',
      ];
  const custTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', 0, 0, 0, 0, '', '', ''];
  const custRows = db.parties
    .filter((p) => p.type === 'customer')
    .map((c) => [
      c.name,
      c.phone,
      c.city,
      c.openingBalance,
      0,
      0,
      0,
      c.billingAddress || '',
      c.email || '',
      c.ntnCnic || '',
    ]);
  const wsCust = makeSheetFromRows(
    isUr
      ? 'ہدایت: کسٹمر کا نام، پتہ اور ابتدائی بیلنس لکھیں۔ کل فروخت، ادا شدہ اور بیلنس خودکار شمار ہوتے ہیں۔'
      : 'Hidayat: Customer ka naam, Billing Address aur opening balance likho. Sale Total, Paid aur Balance Sale sheet se SUMIF ke zariye automatic aata hai.',
    custHeaders,
    [custTotals, ...custRows],
    [26, 16, 16, 16, 16, 16, 16, 36, 24, 18],
  );
  setFormulaCell(wsCust, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCust, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCust, 'F3', 'SUM(F4:F503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCust, 'G3', 'SUM(G4:G503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsCust, `E${r}`, `IF(A${r}="",0,SUMIF(Sale!$C$4:$C$503,A${r},Sale!$J$4:$J$503))`, 'n', undefined, '#,##0');
    setFormulaCell(wsCust, `F${r}`, `IF(A${r}="",0,SUMIF(Sale!$C$4:$C$503,A${r},Sale!$K$4:$K$503)+SUMIF('Received Payment'!$C$4:$C$503,A${r},'Received Payment'!$D$4:$D$503))`, 'n', undefined, '#,##0');
    setFormulaCell(wsCust, `G${r}`, `IF(A${r}="",0,D${r}+E${r}-F${r})`, 'n', undefined, '#,##0');
  }
  wsCust['!ref'] = `A1:J${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsCust, 'Customers');

  // 9) Reports_13
  const rptRows: (string | number)[][] = [
    ['1. Sale Total (PKR)', 0, 'Total billed sales (Sale!J3)'],
    ['2. Purchase Total (PKR)', 0, 'Total inventory purchases (Purchase!Q3)'],
    ['3. Stock Value (PKR)', 0, 'Current In Hand x Sale Price (Inventory!R3)'],
    ['4. Estimated Profit (PKR)', 0, 'Sale Subtotal minus Purchase Cost'],
    ['5. Shipment Total (PKR)', 0, 'Total freight billed (Shipments!I3)'],
    ['6. Payment Due (PKR)', 0, 'Customer receivable due (Sale!L3)'],
    ['7. Vendor Balance Total (PKR)', 0, 'Net payable to vendors (Vendors!G3)'],
    ['8. Customer Balance Total (PKR)', 0, 'Net receivable from customers (Customers!G3)'],
    ['9. Active Inventory SKUs', 0, 'Count of SKU items in Inventory'],
    ['10a. Dispatched Invoices Count', 0, 'Sale rows marked Yes'],
    ['10b. Not Dispatched Invoices Count', 0, 'Sale rows marked No'],
    ['11. Extra Expense Total (PKR)', 0, 'Sum of Extra_Expense'],
    ['12. Carry Total (PKR)', 0, 'Sum of Carry'],
    ['13a. Cash Received (PKR)', 0, 'SUMIF Payment Method = Cash'],
    ['13b. Bank Received (PKR)', 0, 'SUMIF Payment Method = Bank'],
    ['13c. JazzCash Received (PKR)', 0, 'SUMIF Payment Method = JazzCash'],
    ['13d. Easypaisa Received (PKR)', 0, 'SUMIF Payment Method = Easypaisa'],
  ];
  const wsRpt = makeSheetFromRows(
    isUr
      ? 'ہدایت: یہاں 13 رپورٹس کا خلاصہ ہے۔ تمام اعداد دوسری شیٹس سے فارمولوں کے ذریعے آتے ہیں۔'
      : 'Hidayat: Yahan 13 reports ka live summary hai. Saari values doosri sheets se formulas ke zariye aati hain.',
    isUr ? ['رپورٹ کا نام', 'رقم / تعداد', 'ماخذ'] : ['Report Name', 'Live Amount / Count', 'Source'],
    rptRows,
    [34, 22, 42],
  );
  setFormulaCell(wsRpt, 'B3', 'Sale!J3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B4', 'Purchase!Q3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B5', 'Inventory!R3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B6', 'Sale!H3-Purchase!Q3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B7', 'Shipments!I3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B8', 'Sale!L3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B9', 'Vendors!G3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B10', 'Customers!G3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B11', 'COUNTA(Inventory!A4:A503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B12', 'COUNTIF(Sale!N4:N503,"Yes")', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B13', 'COUNTIF(Sale!N4:N503,"No")', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B14', 'Extra_Expense!C3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B15', 'Carry!C3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B16', 'SUMIF(Sale!M4:M503,"Cash",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B17', 'SUMIF(Sale!M4:M503,"Bank",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B18', 'SUMIF(Sale!M4:M503,"JazzCash",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B19', 'SUMIF(Sale!M4:M503,"EasyPaisa",Sale!K4:K503)', 'n', undefined, '#,##0');
  wsRpt['!ref'] = 'A1:C19';
  XLSX.utils.book_append_sheet(wb, wsRpt, 'Reports_13');

  // 10) Daily_Closing
  const dcRows: (string | number)[][] = [
    ['Closing Date (DD.MM.YYYY)', today],
    ['Today Sale (Billed PKR)', 0],
    ['Returns (PKR)', 0],
    ['Cash In (PKR)', 0],
    ['Bank In (PKR)', 0],
    ['JazzCash In (PKR)', 0],
    ['Easypaisa In (PKR)', 0],
    ['Total In (PKR)', 0],
    ['Today Purchase Paid (PKR)', 0],
    ['Extra Expense (PKR)', 0],
    ['Carry (PKR)', 0],
    ['Net Closing (PKR)', 0],
  ];
  const wsDC = makeSheetFromRows(
    isUr
      ? 'ہدایت: پیلے خانے B3 میں تاریخ لکھیں، اس دن کا مکمل حساب خودکار نکلے گا۔'
      : 'Hidayat: Yellow cell B3 me tareekh likho (DD.MM.YYYY), us din ka poora hisab automatic calculate ho jayega.',
    isUr ? ['یومیہ بندش تفصیل', 'رقم (روپے)'] : ['Daily Closing Item', 'Amount (PKR)'],
    dcRows,
    [32, 22],
  );
  setFormulaCell(wsDC, 'B4', 'SUMIF(Sale!B4:B503,B3,Sale!J4:J503)', 'n', undefined, '#,##0');
  const totalReturned = db.sales
    .filter((s) => s.returned)
    .reduce((sum, s) => sum + s.grandTotal, 0);
  setFormulaCell(wsDC, 'B5', String(totalReturned), 'n', totalReturned, '#,##0');
  setFormulaCell(wsDC, 'B6', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"Cash")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B7', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"Bank")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B8', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"JazzCash")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B9', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"EasyPaisa")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B10', 'SUM(B6:B9)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B11', 'SUMIF(Purchase!A4:A503,B3,Purchase!U4:U503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B12', 'SUMIF(Extra_Expense!A4:A503,B3,Extra_Expense!C4:C503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B13', 'SUMIF(Carry!A4:A503,B3,Carry!C4:C503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B14', 'B10-B11-B12-B13-B5', 'n', undefined, '#,##0');
  // Adjust Dashboard B8 reference to Daily_Closing!B14
  setFormulaCell(wsDash, 'B8', 'Daily_Closing!B14', 'n', undefined, '#,##0');
  wsDC['!ref'] = 'A1:B14';
  XLSX.utils.book_append_sheet(wb, wsDC, 'Daily_Closing');

  // 11) Extra_Expense
  const expTotals = [isUr ? 'کل ->' : 'TOTAL ->', '', 0, ''];
  const expRows = db.expenses.map((e) => [e.date, e.detail, e.amount, translatePaymentMethod(e.paidBy, language)]);
  const wsExp = makeSheetFromRows(
    isUr
      ? 'ہدایت: روزانہ کے اضافی اخراجات پیلے خانوں میں لکھیں۔'
      : 'Hidayat: Rozana ke extra kharche yellow cells me likho.',
    isUr ? ['تاریخ', 'تفصیل', 'رقم', 'طریقہ ادائیگی'] : ['Date', 'Detail', 'Amount', 'Paid By'],
    [expTotals, ...expRows],
    [14, 38, 16, 16],
  );
  setFormulaCell(wsExp, 'C3', 'SUM(C4:C503)', 'n', undefined, '#,##0');
  wsExp['!ref'] = `A1:D${Math.max(20, 3 + expRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsExp, 'Extra_Expense');

  // 12) Carry
  const carryTotals = [isUr ? 'کل ->' : 'TOTAL ->', '', 0];
  const carryRows = db.carries.map((c) => [c.date, c.detail, c.amount]);
  const wsCarry = makeSheetFromRows(
    isUr
      ? 'ہدایت: کیری اندراجات پیلے خانوں میں لکھیں۔'
      : 'Hidayat: Carry entries yellow cells me likho.',
    isUr ? ['تاریخ', 'تفصیل', 'رقم'] : ['Date', 'Detail', 'Amount'],
    [carryTotals, ...carryRows],
    [14, 42, 16],
  );
  setFormulaCell(wsCarry, 'C3', 'SUM(C4:C503)', 'n', undefined, '#,##0');
  wsCarry['!ref'] = `A1:C${Math.max(20, 3 + carryRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsCarry, 'Carry');

  // 13) Master_Data
  const mdHeaders = isUr
    ? ['قسم', 'رنگ', 'سائز', 'شکل', '1TP', 'اکائی', 'سپلائر', 'طریقہ ادائیگی', 'ذریعہ ترسیل']
    : [
        'Category',
        'Colour',
        'Size',
        'Shape',
        '1TP',
        'Unit',
        'Supplier',
        'Payment Method',
        'Freight Mode',
      ];
  const paymentMethods = ['Cash', 'Bank', 'JazzCash', 'EasyPaisa'];
  const freightModes = ['By Sea', 'By Air'];
  const maxLen = Math.max(
    db.masterData.categories.length,
    db.masterData.colours.length,
    db.masterData.sizes.length,
    db.masterData.shapes.length,
    db.masterData.oneTps.length,
    db.masterData.units.length,
    db.masterData.suppliers.length,
    paymentMethods.length,
    freightModes.length,
    10,
  );
  const mdRows: string[][] = [];
  for (let i = 0; i < maxLen; i++) {
    mdRows.push([
      db.masterData.categories[i] || '',
      db.masterData.colours[i] || '',
      db.masterData.sizes[i] || '',
      db.masterData.shapes[i] || '',
      db.masterData.oneTps[i] || '',
      db.masterData.units[i] || '',
      db.masterData.suppliers[i] || '',
      paymentMethods[i] || '',
      freightModes[i] || '',
    ]);
  }
  const wsMD = makeSheetFromRows(
    isUr
      ? 'ہدایت: یہاں نئی قسم، رنگ، سائز یا سپلائر شامل کرنے سے پوری فائل کی فہرستیں اپ ڈیٹ ہو جاتی ہیں۔'
      : 'Hidayat: Yahan nayi Category, Colour, Size, Supplier add karne se poori workbook ke dropdowns automatic update ho jate hain.',
    mdHeaders,
    mdRows,
    [16, 16, 18, 14, 12, 12, 24, 18, 15],
  );
  XLSX.utils.book_append_sheet(wb, wsMD, 'Master_Data');

  // 14) Settings
  const setRows: (string | number)[][] = [
    [isUr ? 'کمپنی کا نام' : 'Company Name', db.settings.companyName],
    [isUr ? 'RMB تا روپے نرخ' : 'RMB to PKR Rate (Named: RMB_Rate)', db.settings.rmbRate],
    [isUr ? 'کم اسٹاک کی حد' : 'Low Stock Limit', db.settings.lowStockLimit],
    [isUr ? 'کورئیر چارجز (روپے)' : 'Default Courier Charges (PKR)', db.settings.defaultCourierCharges],
    [isUr ? 'مالک کی ای میل' : 'Owner Email', db.settings.ownerEmail],
  ];
  const wsSettings = makeSheetFromRows(
    isUr
      ? 'ہدایت: B4 میں RMB نرخ تبدیل کرنے سے خریداری اور اسٹاک شیٹس کی لاگت خودکار اپ ڈیٹ ہو جاتی ہے۔'
      : 'Hidayat: B4 me RMB Rate badalne se poori Purchase aur Inventory sheets ki Cost PKR automatic update ho jati hai.',
    isUr ? ['ترتیب', 'قدر'] : ['Setting Key', 'Value'],
    setRows,
    [36, 28],
  );
  XLSX.utils.book_append_sheet(wb, wsSettings, 'Settings');

  // 15) Audit_Log
  const auditRows = db.auditLogs.map((l) => [l.time, l.user, l.action]);
  const wsAudit = makeSheetFromRows(
    isUr
      ? 'ہدایت: یہ سافٹ ویئر کا سیکیورٹی آڈٹ لاگ ہے۔ اس میں ترمیم نہ کریں۔'
      : 'Hidayat: Yeh software ka security audit log hai. Isay edit mat karein.',
    isUr ? ['وقت (PKT)', 'صارف', 'عمل'] : ['Time (PKT)', 'User', 'Action'],
    auditRows,
    [24, 22, 60],
  );
  XLSX.utils.book_append_sheet(wb, wsAudit, 'Audit_Log');

  // 16) Manual
  const manualRows = [
    ['1. Bunyadi Qanoon', 'Hamesha sirf Halke Peele (Yellow) cells me data likhein. Safed (White) cells me formulas lage hain, unko mat chhedo!'],
    ['2. RMB Rate', 'Settings sheet ke cell B4 (RMB_Rate) me rate likhein. Purchase aur Inventory sheets ki Cost PKR khud update hogi.'],
    ['3. Nayi Sale Add Karna', 'Sale sheet me Row 4 se neeche naya invoice likhein. Amount, Grand Total aur Balance automatic niklenge.'],
    ['4. Invoice Print Karna', 'Invoice_Print sheet ke cell F3 me Invoice No (maslan NA-1215) likhein, poora N.A GEM\'S bill khud bhar jayega. Ctrl+P se A4 print karein.'],
    ['5. Purchase & Stock', 'Purchase sheet me naya maal likhein ya Inventory sheet me seedha stock paste karein. Kam stock khud Red highlight hoga.'],
    ['6. Shipments', 'By Sea ya By Air shipment add karein. Paid >= Amount par Status khud "Paid" ho jayega, warna Partial ya Unpaid (Red).'],
    ['7. Reports & Closing', 'Reports_13 aur Daily_Closing sheets khud-ba-khud Sale, Purchase, Expense aur Carry se hisab nikalti hain.'],
    ['8. Dropdowns', 'Master_Data sheet me naya Supplier, Category ya Size add karein to sab sheets ke dropdowns update ho jate hain.'],
  ];
  const wsManual = makeSheetFromRows(
    'Aqsa Inventory System Excel Workbook Manual (Roman Urdu)',
    ['Section', 'Hidayat (Instructions)'],
    manualRows,
    [28, 92],
  );
  XLSX.utils.book_append_sheet(wb, wsManual, 'Manual');

  // 17) Vendor Payments
  const vpHeaders = isUr
    ? ['تاریخ', 'وقت', 'وینڈر', 'رقم', 'طریقہ ادائیگی', 'پیشگی', 'نوٹ', 'درج کنندہ']
    : ['Date', 'Time', 'Vendor', 'Amount', 'Method', 'Advance', 'Note', 'Added By'];
  const vpTotals = [isUr ? 'کل ->' : 'TOTAL ->', '', '', 0, '', '', '', ''];
  const vpRows = (db.vendorPayments || []).map((vp) => [
    vp.date,
    vp.createdAt || vp.date,
    vp.vendorName,
    vp.amount,
    translatePaymentMethod(vp.method, language),
    vp.isAdvance
      ? `${isUr ? 'جی ہاں' : 'Yes'} (${vp.advanceAmount || 0})`
      : isUr ? 'نہیں' : 'No',
    vp.note || '',
    vp.createdBy || 'Owner',
  ]);
  const wsVp = makeSheetFromRows(
    isUr
      ? 'ہدایت: وینڈر کو ادائیگیاں (اخراجات نہیں)۔ وینڈر شیٹ کے ادا شدہ کالم میں خودکار شامل ہوتی ہیں۔'
      : 'Hidayat: Vendor ko di gayi payments (NOT Expense). Vendors sheet ke Paid column mein automatic SUMIF se shamil hoti hain.',
    vpHeaders,
    [vpTotals, ...vpRows],
    [13, 20, 26, 16, 14, 14, 34, 18],
  );
  setFormulaCell(wsVp, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
  wsVp['!ref'] = `A1:H${Math.max(20, 3 + vpRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsVp, 'Vendor Payments');

  // 18) Expenses
  const expSheetHeaders = isUr
    ? ['تاریخ', 'وقت', 'قسم', 'کس کو ادا کیا / نوٹ', 'رقم', 'طریقہ ادائیگی', 'درج کنندہ']
    : ['Date', 'Time', 'Category', 'Paid To / Note', 'Amount', 'Method', 'Added By'];
  const expSheetTotals = [isUr ? 'کل ->' : 'TOTAL ->', '', '', '', 0, '', ''];
  const expSheetRows = db.expenses.map((e) => [
    e.date,
    e.createdAt || e.date,
    translateExpenseCategory(e.category || 'Other', language),
    e.paidTo || e.note || e.detail || '',
    e.amount,
    translatePaymentMethod(e.paidBy, language),
    e.createdBy || 'Owner',
  ]);
  const wsExpensesFull = makeSheetFromRows(
    isUr
      ? 'ہدایت: ناقابل واپسی روزانہ اخراجات (چائے، کھانا، تنخواہیں وغیرہ)۔ منافع و نقصان میں شمار۔'
      : 'Hidayat: Non-refundable rozana kharche (Tea, Food, Salaries, etc.). Profit & Loss mein expense ke tor par shamil.',
    expSheetHeaders,
    [expSheetTotals, ...expSheetRows],
    [13, 20, 18, 36, 16, 14, 18],
  );
  setFormulaCell(wsExpensesFull, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0');
  wsExpensesFull['!ref'] = `A1:G${Math.max(20, 3 + expSheetRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsExpensesFull, 'Expenses');

  // 19) Received Payment
  const crHeaders = isUr
    ? ['تاریخ', 'وقت', 'کسٹمر', 'رقم', 'طریقہ ادائیگی', 'پیشگی', 'نوٹ', 'درج کنندہ']
    : ['Date', 'Time', 'Customer', 'Amount', 'Method', 'Advance', 'Note', 'Added By'];
  const crTotals = [isUr ? 'کل ->' : 'TOTAL ->', '', '', 0, '', '', '', ''];
  const crRows = (db.customerReceivings || []).map((cr) => [
    cr.date,
    cr.createdAt || cr.date,
    cr.customerName,
    cr.amount,
    translatePaymentMethod(cr.method, language),
    cr.isAdvance
      ? `${isUr ? 'جی ہاں' : 'Yes'} (${cr.advanceAmount || 0})`
      : isUr ? 'نہیں' : 'No',
    cr.note || '',
    cr.createdBy || 'Owner',
  ]);
  const wsCr = makeSheetFromRows(
    isUr
      ? 'ہدایت: کسٹمر سے وصول شدہ ادائیگی (نئی فروخت نہیں)۔ کسٹمر شیٹ کے ادا شدہ کالم میں خودکار شامل ہوتی ہے۔'
      : 'Received Payment from customers (NOT a new sale). Automatically summed into the Customers Paid column.',
    crHeaders,
    [crTotals, ...crRows],
    [13, 20, 26, 16, 14, 14, 34, 18],
  );
  setFormulaCell(wsCr, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
  wsCr['!ref'] = `A1:H${Math.max(20, 3 + crRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsCr, 'Received Payment');

  // 20) Cash Sales (preserved historical data)
  const csHeaders = isUr
    ? ['تاریخ', 'وقت', 'SKU', 'آئٹم', 'تعداد', 'نرخ', 'رعایت', 'کل', 'کسٹمر', 'طریقہ ادائیگی', 'نوٹ', 'درج کنندہ']
    : ['Date', 'Time', 'SKU', 'Item', 'Qty', 'Rate', 'Discount', 'Total', 'Customer', 'Method', 'Note', 'Added By'];
  const csTotals = [isUr ? 'کل ->' : 'TOTAL ->', '', '', '', 0, '', 0, 0, '', '', '', ''];
  const csRows = (db.cashSales || []).map((cs) => [
    cs.date,
    cs.createdAt || cs.date,
    cs.sku || '',
    cs.itemName,
    cs.qty,
    cs.rate,
    cs.discount,
    cs.total,
    cs.customerName,
    translatePaymentMethod(cs.method, language),
    cs.note || '',
    cs.createdBy || 'Owner',
  ]);
  const wsCs = makeSheetFromRows(
    isUr
      ? 'ہدایت: محفوظ شدہ نقد فروخت کا پرانا ریکارڈ۔'
      : 'Historical Cash Sales records (preserved safely without deletion).',
    csHeaders,
    [csTotals, ...csRows],
    [13, 20, 14, 28, 10, 12, 12, 15, 22, 14, 30, 18],
  );
  setFormulaCell(wsCs, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsCs, 'G3', 'SUM(G4:G503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCs, 'H3', 'SUM(H4:H503)', 'n', undefined, '#,##0');
  wsCs['!ref'] = `A1:L${Math.max(20, 3 + csRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsCs, 'Cash Sales');

  // 21) Carry Invoice (includes both Invoice Numbers, Shipment No, Delivered Date, By Sea/By Air, Consignment Service, UAN, Tracking ID, Expected Delivery Date)
  const ciHeaders = isUr
    ? [
        'انوائس نمبر',
        'شپمنٹ نمبر',
        'لنک انوائس نمبر',
        'اصل سامان انوائس نمبر',
        'تاریخ',
        'ڈیلیوری تاریخ',
        'کسٹمر کا نام',
        'موبائل نمبر',
        'ذریعہ',
        'بکس / بال (پیکٹس)',
        'کل وزن',
        'ریٹ',
        'ذیلی کل',
        'کارگو کرایہ',
        'کل رقم',
        'کنسائنمنٹ سروس',
        'UAN نمبر',
        'ٹریکنگ آئی ڈی',
        'متوقع ڈیلیوری تاریخ',
        'نوٹ',
        'درج کنندہ',
      ]
    : [
        'Invoice No',
        'Shipment Number',
        'Linked Invoice No',
        'Actual Goods Invoice No',
        'Date',
        'Delivered Date',
        'Customer Name',
        'Mobile Number',
        'Via (By Sea/By Air)',
        'No. of Box / Ball (Packets)',
        'Total Weight',
        'Rate',
        'Sub Total',
        'Cargo Freight',
        'Total Amount',
        'Consignment Service',
        'UAN Number',
        'Tracking ID',
        'Expected Delivery Date',
        'Note',
        'Added By',
      ];
  const ciTotals = [
    isUr ? 'کل ->' : 'TOTAL ->',
    '', '', '', '', '', '', '', '',
    0, 0, '', 0, 0, 0,
    '', '', '', '', '', '',
  ];
  const ciRows = (db.carryInvoices || []).map((ci) => {
    const live = resolveCarryInvoiceCustomer(ci, db.parties);
    return [
      ci.invoiceNo,
      ci.shipmentNumber || '',
      ci.linkedInvoiceNo || '',
      ci.actualInvoiceNo || '',
      ci.date,
      ci.deliveredDate || ci.date,
      live.name,
      live.phone || '',
      isUr ? (ci.via === 'By Sea' ? 'بحری راستے سے' : 'ہوائی راستے سے') : ci.via,
      ci.boxCount,
      ci.totalWeightKg,
      ci.ratePerKg,
      ci.subTotal ?? ci.amount,
      ci.cargoFreightCharges ?? 0,
      ci.amount,
      ci.consignmentServiceName || '',
      ci.consignmentUan || '',
      ci.trackingId || '',
      ci.expectedDeliveryDate || '',
      ci.note || '',
      ci.createdBy || 'Owner',
    ];
  });
  const wsCi = makeSheetFromRows(
    isUr
      ? 'ہدایت: کیری انوائس کا مکمل ریکارڈ (دونوں انوائس نمبرز، شپمنٹ نمبر اور ٹریکنگ سمیت)۔ اس سے اسٹاک تبدیل نہیں ہوتا۔'
      : 'Carry Invoice complete records (includes Shipment No, both Invoice Numbers for tracking, Delivered Date, By Sea/By Air, Consignment Service, UAN & Tracking ID).',
    ciHeaders,
    [ciTotals, ...ciRows],
    [13, 18, 16, 18, 12, 13, 22, 15, 16, 20, 12, 11, 14, 14, 15, 18, 14, 16, 16, 24, 16],
  );
  setFormulaCell(wsCi, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsCi, 'M3', 'SUM(M4:M503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'N3', 'SUM(N4:N503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'O3', 'SUM(O4:O503)', 'n', undefined, '#,##0');
  wsCi['!ref'] = `A1:U${Math.max(20, 3 + ciRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsCi, 'Carry Invoice');

  // 22) Aaj ka Hisab
  const unifiedEntries = buildUnifiedDailyEntries(db);
  const unifiedTotals = computeAajKaHisabTotals(unifiedEntries);
  const akhHeaders = isUr
    ? ['تاریخ', 'وقت', 'قسم', 'نام / قسم', 'تفصیل', 'طریقہ ادائیگی', 'آمد / خرچ', 'رقم', 'درج کنندہ']
    : ['Date', 'Time', 'Type', 'Party / Category', 'Details', 'Method', 'Direction', 'Amount', 'Added By'];
  const akhTotals = [
    isUr ? 'خلاصہ ->' : 'SUMMARY ->',
    '',
    isUr ? `نقد آمد: ${unifiedTotals.cashIn}` : `Cash In: ${unifiedTotals.cashIn}`,
    isUr ? `نقد خرچ: ${unifiedTotals.cashOut}` : `Cash Out: ${unifiedTotals.cashOut}`,
    isUr ? `اختتامی نقد: ${unifiedTotals.closingCash}` : `Closing Cash: ${unifiedTotals.closingCash}`,
    '',
    '',
    unifiedTotals.netAllMethods,
    '',
  ];
  const akhTypeLabel = (type: string) => {
    if (isUr) {
      if (type === 'customer_receiving') return 'وصول شدہ ادائیگی';
      if (type === 'vendor_payment') return 'وینڈر کو ادائیگی';
      if (type === 'expense') return 'اخراجات';
      return 'نقد فروخت';
    }
    if (type === 'customer_receiving') return 'Received Payment';
    if (type === 'vendor_payment') return 'Vendor Payment';
    if (type === 'expense') return 'Expense';
    return 'Cash Sale';
  };
  const akhRows = unifiedEntries.map((entry) => [
    entry.date,
    entry.createdAt,
    akhTypeLabel(entry.type),
    entry.type === 'expense'
      ? translateExpenseCategory(entry.partyOrCategory, language)
      : entry.partyOrCategory,
    entry.note || '',
    translatePaymentMethod(entry.method, language),
    entry.direction === 'in' ? (isUr ? 'آمد' : 'In') : (isUr ? 'خرچ' : 'Out'),
    entry.direction === 'in' ? entry.amount : -entry.amount,
    entry.createdBy,
  ]);
  const wsAkh = makeSheetFromRows(
    isUr
      ? 'ہدایت: آج کا حساب — تمام روزمرہ اندراجات کا مکمل خلاصہ۔'
      : 'Aaj ka Hisab — Unified daily summary of Received Payment, Vendor Payment, Expense, and preserved historical entries.',
    akhHeaders,
    [akhTotals, ...akhRows],
    [13, 20, 20, 24, 34, 14, 12, 16, 18],
  );
  setFormulaCell(wsAkh, 'H3', 'SUM(H4:H503)', 'n', unifiedTotals.netAllMethods, '#,##0');
  wsAkh['!ref'] = `A1:I${Math.max(20, 3 + akhRows.length)}`;
  XLSX.utils.book_append_sheet(wb, wsAkh, 'Aaj ka Hisab');

  // 23–26) Opening Balance, Bank Accounts, Easypaisa Accounts, JazzCash Accounts
  const acctBalances = computeAccountBalances(db);
  const acctHeaders = isUr
    ? ['اکاؤنٹ ٹائٹل', 'نمبر', 'اوپننگ بیلنس', 'کل وصول شدہ', 'کل ادا شدہ', 'موجودہ بیلنس', 'اوپننگ تاریخ']
    : ['Account Title', 'Number', 'Opening Balance', 'Total Received', 'Total Paid', 'Current Balance', 'Opening Date'];

  const buildAccountSheet = (
    sheetName: string,
    instruction: string,
    rows: { label: string; subtitle?: string; opening: number; received: number; vendorPaid: number; expense: number; balance: number; openingDate?: string }[],
  ) => {
    const dataRows = rows.map((r) => [
      r.label,
      r.subtitle || '',
      r.opening,
      r.received,
      Math.round((r.vendorPaid + r.expense) * 100) / 100,
      r.balance,
      r.openingDate || '',
    ]);
    const totalRow = [isUr ? 'کل بیلنس ->' : 'TOTAL ->', '', 0, 0, 0, 0, ''];
    const ws = makeSheetFromRows(
      instruction,
      acctHeaders,
      [totalRow, ...dataRows],
      [28, 22, 16, 16, 16, 18, 14],
    );
    dataRows.forEach((_, idx) => {
      const rNum = 4 + idx;
      setFormulaCell(ws, `F${rNum}`, `C${rNum}+D${rNum}-E${rNum}`, 'n', dataRows[idx][5] as number, '#,##0');
    });
    setFormulaCell(ws, 'C3', 'SUM(C4:C503)', 'n', undefined, '#,##0');
    setFormulaCell(ws, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
    setFormulaCell(ws, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0');
    setFormulaCell(ws, 'F3', 'SUM(F4:F503)', 'n', undefined, '#,##0');
    ws['!ref'] = `A1:G${Math.max(20, 3 + dataRows.length)}`;
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  };

  buildAccountSheet(
    'Opening Balance',
    isUr
      ? 'اوپننگ بیلنس اور تمام کیش، بینک، ایزی پیسہ اور جاز کیش اکاؤنٹس کا مجموعی خلاصہ۔'
      : 'Opening Balance summary across Cash in Hand, Bank, Easypaisa, and JazzCash accounts.',
    [
      { ...acctBalances.cash, label: isUr ? 'ہاتھ میں کیش' : 'Cash in Hand', subtitle: 'Cash' },
      ...acctBalances.bank,
      ...acctBalances.easypaisa,
      ...acctBalances.jazzcash,
    ],
  );
  buildAccountSheet(
    'Bank Accounts',
    isUr
      ? 'بینک اکاؤنٹس کا الگ حساب: اوپننگ بیلنس + وصول شدہ − ادا شدہ (وینڈر و اخراجات)۔'
      : 'Bank Accounts separate ledger: Opening Balance + Total Received − Total Paid.',
    acctBalances.bank,
  );
  buildAccountSheet(
    'Easypaisa Accounts',
    isUr
      ? 'ایزی پیسہ اکاؤنٹس کا الگ حساب: اوپننگ بیلنس + وصول شدہ − ادا شدہ۔'
      : 'Easypaisa Accounts separate ledger: Opening Balance + Total Received − Total Paid.',
    acctBalances.easypaisa,
  );
  buildAccountSheet(
    'JazzCash Accounts',
    isUr
      ? 'جاز کیش اکاؤنٹس کا الگ حساب: اوپننگ بیلنس + وصول شدہ − ادا شدہ۔'
      : 'JazzCash Accounts separate ledger: Opening Balance + Total Received − Total Paid.',
    acctBalances.jazzcash,
  );

  // Define named range RMB_Rate & Print_Area
  wb.Workbook = wb.Workbook || {};
  wb.Workbook.Names = [
    { Name: 'RMB_Rate', Ref: 'Settings!$B$4' },
    { Name: '_xlnm.Print_Area', Sheet: 2, Ref: "'Invoice_Print'!$A$1:$F$22" },
  ];

  const rawBuffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return await enhanceWorkbookOOXML(rawBuffer);
}

async function enhanceWorkbookOOXML(rawBuffer: ArrayBuffer): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(rawBuffer);

  // Inject custom OOXML styles (Navy #0A1628 + Gold #D4AF37 headers, Light Yellow #FFF9C4 inputs, White #FFFFFF formula cells)
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.##"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFD4AF37"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FFF5E6B3"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF991B1B"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0A1628"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF13233F"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF9C4"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF000000"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><protection locked="0"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><protection locked="1"/></xf>
    <xf numFmtId="164" fontId="3" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><protection locked="1"/></xf>
  </cellXfs>
  <dxfs count="1">
    <dxf>
      <font><b/><color rgb="FF991B1B"/></font>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
    </dxf>
  </dxfs>
</styleSheet>`;
  zip.file('xl/styles.xml', stylesXml);

  // Sheet index mapping (1-based as generated by SheetJS in append order)
  const sheetExtras: Record<string, {
    freezeRow?: number;
    autoFilter?: string;
    validations?: string;
    condFmt?: string;
    a4Print?: boolean;
    inputCols?: number[]; // 1-based column indices to shade light yellow
    formulaCols?: number[]; // 1-based column indices to shade white locked
    maxRow?: number;
  }> = {
    'xl/worksheets/sheet1.xml': { freezeRow: 2, formulaCols: [2], maxRow: 10 }, // Dashboard
    'xl/worksheets/sheet2.xml': {
      freezeRow: 3,
      autoFilter: 'A2:N503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 14],
      formulaCols: [8, 10, 12],
      maxRow: 503,
      validations: `<dataValidations count="2">
        <dataValidation type="list" allowBlank="1" showDropDown="0" sqref="M4:M503"><formula1>Master_Data!$H$3:$H$12</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" showDropDown="0" sqref="N4:N503"><formula1>"Yes,No"</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="L4:L503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="greaterThan"><formula>0</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet3.xml': {
      a4Print: true,
      freezeRow: 1,
    },
    'xl/worksheets/sheet4.xml': {
      freezeRow: 3,
      autoFilter: 'A2:V503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21, 22],
      formulaCols: [16, 17],
      maxRow: 503,
      validations: `<dataValidations count="9">
        <dataValidation type="list" allowBlank="1" sqref="D4:D503"><formula1>Master_Data!$A$3:$A$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="F4:F503"><formula1>Master_Data!$B$3:$B$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="G4:G503"><formula1>Master_Data!$C$3:$C$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="H4:H503"><formula1>Master_Data!$D$3:$D$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="I4:I503"><formula1>Master_Data!$E$3:$E$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="J4:J503"><formula1>Master_Data!$F$3:$F$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="N4:N503"><formula1>Master_Data!$I$3:$I$10</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="S4:S503"><formula1>Master_Data!$G$3:$G$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="T4:T503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation>
      </dataValidations>`,
    },
    'xl/worksheets/sheet5.xml': {
      freezeRow: 3,
      autoFilter: 'A2:R503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17],
      formulaCols: [15, 16, 18],
      maxRow: 503,
      validations: `<dataValidations count="7">
        <dataValidation type="list" allowBlank="1" sqref="C4:C503"><formula1>Master_Data!$A$3:$A$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="E4:E503"><formula1>Master_Data!$B$3:$B$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="F4:F503"><formula1>Master_Data!$C$3:$C$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="G4:G503"><formula1>Master_Data!$D$3:$D$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="H4:H503"><formula1>Master_Data!$E$3:$E$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="I4:I503"><formula1>Master_Data!$F$3:$F$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="M4:M503"><formula1>Master_Data!$I$3:$I$10</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="N4:N503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="lessThanOrEqual"><formula>Settings!$B$5</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet6.xml': {
      freezeRow: 3,
      autoFilter: 'A2:L503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      formulaCols: [11, 12],
      maxRow: 503,
      validations: `<dataValidations count="2">
        <dataValidation type="list" allowBlank="1" sqref="B4:B503"><formula1>Master_Data!$I$3:$I$10</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="G4:G503"><formula1>Master_Data!$G$3:$G$30</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="L4:L503">
        <cfRule type="containsText" dxfId="0" priority="1" operator="containsText" text="Unpaid"><formula>NOT(ISERROR(SEARCH("Unpaid",L4)))</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet7.xml': { freezeRow: 3, autoFilter: 'A2:G503', inputCols: [1, 2, 3, 4], formulaCols: [5, 6, 7], maxRow: 503 },
    'xl/worksheets/sheet8.xml': {
      freezeRow: 3,
      autoFilter: 'A2:G503',
      inputCols: [1, 2, 3, 4],
      formulaCols: [5, 6, 7],
      maxRow: 503,
      condFmt: `<conditionalFormatting sqref="G4:G503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="greaterThan"><formula>0</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet9.xml': { freezeRow: 2, formulaCols: [2], maxRow: 19 },
    'xl/worksheets/sheet10.xml': { freezeRow: 2, formulaCols: [2], maxRow: 14 },
    'xl/worksheets/sheet11.xml': {
      freezeRow: 3,
      validations: `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="D4:D503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation></dataValidations>`,
    },
    'xl/worksheets/sheet12.xml': { freezeRow: 3 },
    'xl/worksheets/sheet13.xml': { freezeRow: 2 },
    'xl/worksheets/sheet14.xml': { freezeRow: 2 },
    'xl/worksheets/sheet15.xml': { freezeRow: 2 },
    'xl/worksheets/sheet16.xml': { freezeRow: 2 },
    'xl/worksheets/sheet17.xml': { freezeRow: 3 },
    'xl/worksheets/sheet18.xml': { freezeRow: 3 },
    'xl/worksheets/sheet19.xml': { freezeRow: 3 },
    'xl/worksheets/sheet20.xml': { freezeRow: 3 },
  };

  for (const [path, opts] of Object.entries(sheetExtras)) {
    const file = zip.file(path);
    if (!file) continue;
    let xml = await file.async('string');

    // Style Row 1 (Instruction banner -> s="2") and Row 2 (Headers -> s="1")
    xml = xml.replace(/<c r="([A-Z]+)1"([^>]*)>/g, (_m, col, rest) => {
      const cleaned = rest.replace(/ s="\d+"/, '');
      return `<c r="${col}1" s="2"${cleaned}>`;
    });
    xml = xml.replace(/<c r="([A-Z]+)2"([^>]*)>/g, (_m, col, rest) => {
      const cleaned = rest.replace(/ s="\d+"/, '');
      return `<c r="${col}2" s="1"${cleaned}>`;
    });

    // On Invoice_Print (sheet3.xml), style F3 as yellow input (s="3") and E16:F16 grand total black box (s="5")
    if (path === 'xl/worksheets/sheet3.xml') {
      xml = xml.replace(/<c r="F3"([^>]*)>/g, (_m, rest) => `<c r="F3" s="3"${rest.replace(/ s="\d+"/, '')}>`);
      xml = xml.replace(/<c r="E16"([^>]*)>/g, (_m, rest) => `<c r="E16" s="5"${rest.replace(/ s="\d+"/, '')}>`);
      xml = xml.replace(/<c r="D16"([^>]*)>/g, (_m, rest) => `<c r="D16" s="5"${rest.replace(/ s="\d+"/, '')}>`);
    } else if (opts.inputCols || opts.formulaCols) {
      const inputSet = new Set(opts.inputCols || []);
      const formulaSet = new Set(opts.formulaCols || []);
      xml = xml.replace(/<c r="([A-Z]+)(\d+)"([^>]*)>/g, (_m, colLetters, rowStr, rest) => {
        const rowNum = Number(rowStr);
        if (rowNum <= 2) return `<c r="${colLetters}${rowStr}"${rest}>`;
        const colIdx = colLettersToIndex(colLetters);
        const cleaned = rest.replace(/ s="\d+"/, '');
        if (rowNum === 3 && path !== 'xl/worksheets/sheet1.xml' && path !== 'xl/worksheets/sheet9.xml' && path !== 'xl/worksheets/sheet10.xml') {
          return `<c r="${colLetters}${rowStr}" s="6"${cleaned}>`;
        }
        if (inputSet.has(colIdx)) return `<c r="${colLetters}${rowStr}" s="3"${cleaned}>`;
        if (formulaSet.has(colIdx)) return `<c r="${colLetters}${rowStr}" s="4"${cleaned}>`;
        return `<c r="${colLetters}${rowStr}"${rest}>`;
      });
    }

    // Freeze panes
    if (opts.freezeRow) {
      const nextRow = opts.freezeRow + 1;
      const sheetViews = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${opts.freezeRow}" topLeftCell="A${nextRow}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
      if (xml.includes('<sheetViews>')) {
        xml = xml.replace(/<sheetViews>[\s\S]*?<\/sheetViews>/, sheetViews);
      } else {
        xml = xml.replace('<sheetData>', `${sheetViews}<sheetData>`);
      }
    }

    // Inject autoFilter, conditionalFormatting, dataValidations, pageSetup before </worksheet>
    const extras: string[] = [];
    if (opts.autoFilter) extras.push(`<autoFilter ref="${opts.autoFilter}"/>`);
    if (opts.condFmt) extras.push(opts.condFmt);
    if (opts.validations) extras.push(opts.validations);
    if (opts.a4Print) {
      extras.push(`<pageMargins left="0.4" right="0.4" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>`);
      extras.push(`<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>`);
    }
    if (extras.length > 0) {
      xml = xml.replace('</worksheet>', `${extras.join('')}</worksheet>`);
    }

    zip.file(path, xml);
  }

  return await zip.generateAsync({ type: 'uint8array' });
}

function colLettersToIndex(letters: string): number {
  let n = 0;
  for (let i = 0; i < letters.length; i++) {
    n = n * 26 + (letters.charCodeAt(i) - 64);
  }
  return n;
}

export async function verifyExcelExportAuthorization(
  email: string | null | undefined,
  language: LanguageOption = 'en',
): Promise<{ ok: boolean; error?: string }> {
  if (!isAuthorizedExcelUser(email)) {
    return { ok: false, error: getUnauthorizedExcelMessage(language) };
  }
  try {
    const res = await fetch('/api/excel/authorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, language }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: data.error || getUnauthorizedExcelMessage(language) };
    }
    return { ok: true };
  } catch {
    // Allow fallback strictly if offline AND client email already matched AUTHORIZED_EXCEL_EMAIL
    return { ok: isAuthorizedExcelUser(email) };
  }
}

export async function downloadFullSoftwareExcel(
  db: ABMSDatabase,
  language: LanguageOption = 'en',
  userEmail?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const authCheck = await verifyExcelExportAuthorization(userEmail, language);
  if (!authCheck.ok) {
    return authCheck;
  }
  const bytes = await buildFullSoftwareWorkbookBuffer(db, language);
  triggerDownload(
    bytes,
    'Aqsa_Inventory_Full_Software.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return { ok: true };
}

export async function downloadSampleInventoryExcel(
  userEmail?: string | null,
  language: LanguageOption = 'en',
): Promise<{ ok: boolean; error?: string }> {
  const authCheck = await verifyExcelExportAuthorization(userEmail, language);
  if (!authCheck.ok) {
    return authCheck;
  }
  const headers = [
    'SKU',
    'Name',
    'Category',
    'Sub Category',
    'Colour',
    'Size',
    'Shape',
    '1TP',
    'Unit',
    'Batch #',
    'Cent (RMB)',
    'Freight',
    'Freight Mode',
    'Qty',
    'Sale Price PKR',
    'Supplier',
    'Remarks',
  ];
  const sampleRow = [
    'ABMS-002',
    '2.00 mm CZ White Round',
    'CZ',
    'Machine Cut',
    'White',
    '2.00 mm',
    'Round',
    '1TP',
    'KG',
    'B-1220',
    210,
    15,
    'By Sea',
    10,
    14500,
    'Wuzhou CZ Factory',
    'Sample inventory row',
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, sampleRow]);
  ws['!cols'] = headers.map(() => ({ wch: 18 }));
  XLSX.utils.book_append_sheet(wb, ws, 'Sample_Inventory');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  triggerDownload(
    new Uint8Array(buf),
    'Aqsa_Sample_Inventory.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return { ok: true };
}

export async function exportInventoryExcel(
  db: ABMSDatabase,
  userEmail?: string | null,
  language: LanguageOption = 'en',
): Promise<{ ok: boolean; error?: string }> {
  const authCheck = await verifyExcelExportAuthorization(userEmail, language);
  if (!authCheck.ok) {
    return authCheck;
  }
  const headers = [
    'SKU',
    'Name',
    'Category',
    'Sub Category',
    'Colour',
    'Size',
    'Shape',
    '1TP',
    'Unit',
    'Batch #',
    'Cent (RMB)',
    'Freight',
    'Freight Mode',
    'In Hand',
    'RMB Total',
    'Cost PKR',
    'Sale Price PKR',
    'Supplier',
    'Remarks',
  ];
  const rows = db.inventory.map((i) => [
    i.sku,
    i.name,
    i.category,
    i.subCategory,
    i.colour,
    i.size,
    i.shape,
    i.oneTp,
    i.unit,
    i.batch,
    i.centRmb,
    i.freight,
    i.freightMode,
    i.inHand,
    Number((i.inHand * i.centRmb).toFixed(2)),
    Math.round((i.centRmb + i.freight) * db.settings.rmbRate),
    i.salePricePkr,
    i.supplier,
    i.remarks,
  ]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = headers.map(() => ({ wch: 16 }));
  XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  triggerDownload(
    new Uint8Array(buf),
    'Aqsa_Inventory_Export.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return { ok: true };
}

export function triggerDownload(bytes: Uint8Array, filename: string, mimeType: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
