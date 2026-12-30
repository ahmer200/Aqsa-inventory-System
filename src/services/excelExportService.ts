import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  ABMSDatabase,
  LanguageOption,
} from '../types/abms';
import {
  getUnauthorizedExcelMessage,
  isAuthorizedExcelUser,
} from '../utils/appVersion';
import {
  buildUnifiedDailyEntries,
  computeAccountBalances,
  computeAajKaHisabTotals,
  getSaleBalanceDue,
  getSaleCourierCharges,
  getSaleGrandTotal,
  getSaleSubtotal,
  getTotalReturnedAmountForInvoice,
  resolveCarryInvoiceCustomer,
} from '../utils/calculations';
import { formatDateDDMMYYYY } from '../utils/dateUtils';
import { translateExpenseCategory, translatePaymentMethod } from '../utils/i18n';
import {
  createEmptyWorkspaceDatabase,
  isOwnerEmail,
  isOwnerWorkspaceSettings,
} from '../utils/seedData';

export const FULL_WORKBOOK_SHEET_ORDER = [
  'Dashboard',
  'Sale',
  'Invoice_Print',
  'Purchase',
  'Inventory',
  'Shipments',
  'Shipment_Parties',
  'Sale_Return',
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
  ws['!rows'] = [{ hpt: 26 }, { hpt: 24 }];
  return ws;
}

/**
 * Ensures non-owner Excel exports NEVER contain Owner company profile, data, or records.
 * Non-owners receive their own isolated workspace (blank if new) with Size, Colour, Shape & all formulas/rules intact.
 */
export function sanitizeDbForExcelExport(
  db: ABMSDatabase,
  userEmail?: string | null,
): ABMSDatabase {
  if (!userEmail || !isOwnerEmail(userEmail)) {
    if (isOwnerWorkspaceSettings(db.settings)) {
      return createEmptyWorkspaceDatabase(userEmail || '');
    }
    return {
      ...db,
      onlineState: createEmptyWorkspaceDatabase().onlineState,
    };
  }
  return {
    ...db,
    onlineState: createEmptyWorkspaceDatabase().onlineState,
  };
}

export async function buildFullSoftwareWorkbookBuffer(
  rawDb: ABMSDatabase,
  language: LanguageOption = 'en',
  userEmail?: string | null,
): Promise<Uint8Array> {
  // Security guarantee: NEVER include Online Orders, Platforms, or API keys in Excel export.
  // Privacy guarantee: If userEmail is provided and is NOT owner, never allow Owner workspace data to leak.
  const db =
    userEmail !== undefined
      ? sanitizeDbForExcelExport(rawDb, userEmail)
      : { ...rawDb, onlineState: createEmptyWorkspaceDatabase().onlineState };

  const showOwnerPaymentBlock = isOwnerWorkspaceSettings(db.settings);
  const isUr = language === 'ur';
  const wb = XLSX.utils.book_new();
  const today = formatDateDDMMYYYY();

  // 1) Dashboard
  const dashRows: (string | number)[][] = isUr
    ? [
        ['واجب الوصول رقم (روپے)', 0, 'غیر ادا شدہ فعال بلوں کا کل بیلنس (ریٹرن کٹوتی سمیت)'],
        ['بقایا بل (تعداد)', 0, 'وہ بل جن پر بیلنس باقی ہے'],
        ['ارسال نہیں ہوئے (تعداد)', 0, 'وہ بل جو ابھی ارسال نہیں ہوئے'],
        ['کم اسٹاک آئٹمز (تعداد)', 0, 'کم اسٹاک کی حد کے برابر یا کم آئٹمز'],
        ['آج کی فروخت (روپے)', 0, `${today} کی کل فروخت`],
        ['خالص اختتامی رقم (روپے)', 0, 'یومیہ بندش سے منسلک'],
        ['کل اسٹاک مالیت (روپے)', 0, 'دستیاب مقدار × فروخت قیمت'],
        ['غیر ادا شدہ شپمنٹس (روپے)', 0, 'کیریئر کو واجب الادا کرایہ'],
        ['کل سیل ریٹرن (روپے)', 0, 'کورئیر چارجز سمیت کل واپسی'],
        ['کل کیری انوائس (روپے)', 0, 'پارٹی ریٹ + کارگو کرایہ'],
      ]
    : [
        ['PAYMENT DUE (PKR)', 0, 'Total unpaid balance across active sales (after returns)'],
        ['PENDING SALE (COUNT)', 0, 'Invoices with remaining balance > 0'],
        ['NOT DISPATCHED (COUNT)', 0, 'Invoices not yet dispatched'],
        ['LOW STOCK ITEMS (COUNT)', 0, 'Inventory items at or below Low Stock Limit'],
        ['TODAY SALE (PKR)', 0, `Sales total for ${today}`],
        ['NET CLOSING (PKR)', 0, 'Linked to Daily_Closing Net Closing'],
        ['TOTAL INVENTORY VALUE (PKR)', 0, 'Sum of In Hand × Sale Price'],
        ['TOTAL SHIPMENTS UNPAID (PKR)', 0, 'Pending Carrier freight payable'],
        ['TOTAL SALE RETURNS (PKR)', 0, 'Includes Return Courier Charges (Red total)'],
        ['TOTAL CARRY INVOICES (PKR)', 0, 'Total KG × Party Rate + Cargo Freight'],
      ];
  const wsDash = makeSheetFromRows(
    isUr
      ? 'ہدایت: ڈیش بورڈ کے تمام اعداد و شمار خودکار فارمولوں سے چلتے ہیں۔ سفید فارمولا خانوں کو نہ چھیڑیں۔'
      : 'Hidayat: Dashboard ke saare numbers automatic formulas se chalte hain. White formula cells ko mat chhedo.',
    isUr ? ['اشاریہ', 'براہ راست رقم / تعداد', 'تفصیل'] : ['KPI', 'Live Value', 'Details'],
    dashRows,
    [34, 22, 50],
  );
  setFormulaCell(wsDash, 'B3', 'SUM(Sale!L4:L503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B4', 'COUNTIF(Sale!L4:L503,">0")', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B5', 'COUNTIF(Sale!N4:N503,"No")', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B6', 'COUNTIFS(Inventory!A4:A503,"<>",Inventory!N4:N503,"<="&Settings!B5)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B7', 'Daily_Closing!B4', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B8', 'Daily_Closing!B14', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B9', 'SUM(Inventory!S4:S503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B10', 'SUM(Shipments!L4:L503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDash, 'B11', 'Sale_Return!L3', 'n', undefined, '#,##0.#');
  setFormulaCell(wsDash, 'B12', "'Carry Invoice'!O3", 'n', undefined, '#,##0');
  wsDash['!ref'] = 'A1:C12';
  XLSX.utils.book_append_sheet(wb, wsDash, 'Dashboard');

  // 2) Sale (keeps cols A-N compatible with Invoice_Print VLOOKUP + adds courier/shipping tracking in O-Q)
  const saleHeaders = isUr
    ? ['بل نمبر', 'تاریخ', 'کسٹمر', 'شہر', 'آئٹم', 'تعداد', 'نرخ', 'رقم', 'کورئیر', 'کل رقم', 'ادا شدہ', 'بیلنس', 'طریقہ ادائیگی', 'ارسال شدہ', 'پتہ ترسیل', 'کنسائنمنٹ نمبر', 'متوقع ڈیلیوری']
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
        'Shipping Address',
        'Consignment #',
        'Expected Delivery',
      ];
  const saleSummaryRow = [
    isUr ? 'کل ->' : 'TOTALS ->',
    '', '', '', '', 0, '', 0, 0, 0, 0, 0, '', '', '', '', '',
  ];
  const returnedInvoiceNos = new Set(
    (db.saleReturns || []).map((sr) => (sr.originalInvoiceNo || '').trim().toUpperCase()),
  );
  const saleDataRows: (string | number)[][] = [];
  for (const s of db.sales) {
    const hasStructuredReturn = returnedInvoiceNos.has((s.invoiceNo || '').trim().toUpperCase());
    if (s.returned && !hasStructuredReturn) continue;
    const itemSummary = s.items.map((i) => `${i.detail} (${i.qty})`).join(', ');
    const totalQty = s.items.reduce((sum, i) => sum + i.qty, 0);
    const saleSubtotal = getSaleSubtotal(s);
    const saleCourier = getSaleCourierCharges(s);
    const saleGrandTotal = getSaleGrandTotal(s);
    const returnedAmt = getTotalReturnedAmountForInvoice(s.id, s.invoiceNo, db.saleReturns || []);
    const saleBalance = getSaleBalanceDue(s, returnedAmt);
    const avgRate = totalQty > 0 ? Math.round(saleSubtotal / totalQty) : 0;
    saleDataRows.push([
      s.invoiceNo,
      s.date,
      s.customerName,
      s.city,
      itemSummary,
      totalQty,
      avgRate,
      saleSubtotal,
      saleCourier,
      saleGrandTotal,
      s.paidAmount,
      saleBalance,
      s.paymentMethod,
      s.dispatched ? 'Yes' : 'No',
      s.shippingAddress || '',
      s.consignmentNo || '',
      s.expectedDelivery || '',
    ]);
  }
  const wsSale = makeSheetFromRows(
    isUr
      ? 'ہدایت: پیلے خانوں میں نئی فروخت درج کریں (سطر 4 سے نیچے)۔ رقم، کل رقم (کورئیر سمیت) اور بیلنس خودکار شمار ہوں گے۔'
      : 'Hidayat: Yellow cells me naya sale likho (Row 4 se neeche). Amount, Grand Total (Amount + Courier) aur Balance (Return Credit kam kar ke) auto calculate honge.',
    saleHeaders,
    [saleSummaryRow, ...saleDataRows],
    [14, 13, 24, 15, 34, 10, 12, 14, 12, 14, 14, 14, 15, 12, 32, 18, 20],
  );
  setFormulaCell(wsSale, 'F3', 'SUM(F4:F503)', 'n', undefined, '#,##0.####');
  setFormulaCell(wsSale, 'H3', 'SUM(H4:H503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'I3', 'SUM(I4:I503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSale, 'L3', 'SUM(L4:L503)', 'n', undefined, '#,##0.#');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsSale, `H${r}`, `IF(OR(F${r}="",G${r}=""),0,F${r}*G${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsSale, `J${r}`, `IF(A${r}="",0,H${r}+I${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsSale, `L${r}`, `IF(A${r}="",0,MAX(0,J${r}-K${r}-SUMIF(Sale_Return!$B$4:$B$503,A${r},Sale_Return!$L$4:$L$503)))`, 'n', undefined, '#,##0.#');
  }
  wsSale['!ref'] = `A1:Q${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsSale, 'Sale');

  // 3) Invoice_Print (reads company info dynamically from Settings — NEVER hardcoded Owner data!)
  const defaultInv = db.sales.find((s) => s.invoiceNo === 'NA-1215')?.invoiceNo || db.sales[0]?.invoiceNo || '';
  const invAoa: (string | number)[][] = [
    ['Hidayat: Yellow cell F3 me Invoice No badlo, poora invoice automatic Sale + Settings + Sale_Return se update ho jayega. Print ke liye A4 set hai.'],
    ['', '', '', '', 'INVOICE', ''],
    ['', '', '', '', 'Invoice No (Type Here):', defaultInv],
    ['', '', '', '', 'Date:', ''],
    ['', '', '', '', 'Payment Mode:', ''],
    ['Customer:', '', '', 'City:', '', ''],
    ['Shipping Address:', '', '', 'Expected Delivery:', '', ''],
    ['Courier:', 'Leopards Courier Service (Pvt) Ltd', 'UAN: 111-300-786', 'Consignment #:', '', ''],
    ['Item No.', 'Detail', 'Weight / Qty', 'Rate (PKR)', 'Amount (PKR)', ''],
    [1, '', 0, 0, 0, ''],
    [2, '', '', '', 0, ''],
    [3, '', '', '', 0, ''],
    [4, '', '', '', 0, ''],
    ['', '', '', 'Subtotal:', 0, ''],
    ['', '', '', 'Courier Charges:', 0, ''],
    ['', '', '', 'GRAND TOTAL (PKR):', 0, ''],
    ['', '', '', 'Paid Amount:', 0, ''],
    ['', '', '', 'Return Credit:', 0, ''],
    ['', '', '', 'Balance Due:', 0, ''],
    [showOwnerPaymentBlock ? 'Easypaisa:' : '', showOwnerPaymentBlock ? '03320001602 - Ahmer Iqbal' : '', '', '', '', ''],
    [showOwnerPaymentBlock ? 'Meezan Bank:' : '', showOwnerPaymentBlock ? 'PK54MEZN0016020109874519' : '', '', '', '', ''],
    ['Thank you for your business!', '', '', '', '', ''],
  ];
  const wsInv = XLSX.utils.aoa_to_sheet(invAoa);
  wsInv['!cols'] = [{ wch: 18 }, { wch: 36 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 14 }];
  wsInv['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 3 } },
    { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
    { s: { r: 3, c: 0 }, e: { r: 3, c: 3 } },
    { s: { r: 4, c: 0 }, e: { r: 4, c: 3 } },
    { s: { r: 6, c: 1 }, e: { r: 6, c: 2 } },
    { s: { r: 6, c: 4 }, e: { r: 6, c: 5 } },
    { s: { r: 7, c: 4 }, e: { r: 7, c: 5 } },
    { s: { r: 19, c: 1 }, e: { r: 19, c: 5 } },
    { s: { r: 20, c: 1 }, e: { r: 20, c: 5 } },
    { s: { r: 21, c: 0 }, e: { r: 21, c: 5 } },
  ];
  // Dynamic company header from Settings sheet
  setFormulaCell(wsInv, 'A2', 'IF(Settings!B3="","Your Company Name",Settings!B3)', 's');
  setFormulaCell(wsInv, 'A3', 'IF(Settings!B8="","",Settings!B8)', 's');
  setFormulaCell(wsInv, 'A4', 'IF(Settings!B9="","",Settings!B9)', 's');
  setFormulaCell(wsInv, 'A5', 'IF(Settings!B10="","","Phone: "&Settings!B10)', 's');

  setFormulaCell(wsInv, 'F4', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,2,FALSE),"")', 's');
  setFormulaCell(wsInv, 'F5', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,13,FALSE),"")', 's');
  setFormulaCell(wsInv, 'B6', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,3,FALSE),"")', 's');
  setFormulaCell(wsInv, 'E6', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,4,FALSE),"")', 's');
  setFormulaCell(wsInv, 'B7', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,15,FALSE),"")', 's');
  setFormulaCell(wsInv, 'E7', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,17,FALSE),"")', 's');
  setFormulaCell(wsInv, 'E8', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,16,FALSE),"")', 's');
  setFormulaCell(wsInv, 'B10', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,5,FALSE),"")', 's');
  setFormulaCell(wsInv, 'C10', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,6,FALSE),0)', 'n', undefined, '#,##0.####');
  setFormulaCell(wsInv, 'D10', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,7,FALSE),0)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E10', 'IF(OR(C10="",D10=""),0,C10*D10)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E11', 'IF(OR(C11="",D11=""),0,C11*D11)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E12', 'IF(OR(C12="",D12=""),0,C12*D12)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E13', 'IF(OR(C13="",D13=""),0,C13*D13)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E14', 'SUM(E10:E13)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E15', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,9,FALSE),0)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E16', 'E14+E15', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E17', 'IFERROR(VLOOKUP($F$3,Sale!$A$4:$Q$503,11,FALSE),0)', 'n', undefined, '#,##0');
  setFormulaCell(wsInv, 'E18', 'SUMIF(Sale_Return!$B$4:$B$503,$F$3,Sale_Return!$L$4:$L$503)', 'n', undefined, '#,##0.#');
  setFormulaCell(wsInv, 'E19', 'MAX(0,E16-E17-E18)', 'n', undefined, '#,##0.#');
  wsInv['!ref'] = 'A1:F22';
  XLSX.utils.book_append_sheet(wb, wsInv, 'Invoice_Print');

  // 4) Purchase (with Pieces, Total Weight (Grams), LIVE 1TP auto formula = Total Weight / Total Pcs * 1000, and LIVE Audit Cost / Gram!)
  const purchHeaders = isUr
    ? ['تاریخ', 'SKU', 'نام', 'قسم', 'ذیلی قسم', 'رنگ', 'سائز', 'شکل', '1TP', 'اکائی', 'بیچ نمبر', 'سینٹ (RMB)', 'کرایہ', 'ذریعہ ترسیل', 'تعداد', 'آڈٹ لاگت / گرام (روپے)', 'کل لاٹ لاگت (روپے)', 'قیمت فروخت روپے', 'سپلائر', 'طریقہ ادائیگی', 'ادا شدہ', 'تفصیل', 'کل پیسز', 'کل وزن (گرام)', 'آٹو 1TP (1000 پیس گرام)', 'رقم (RMB)']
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
        'Audit Cost / Gram (PKR)',
        'Total Lot Cost PKR',
        'Sale Price PKR',
        'Supplier',
        'Payment Method',
        'Paid',
        'Remarks',
        'Total Pcs',
        'Total Weight (g)',
        'Auto 1TP (1000 pcs g)',
        'Amount (RMB)',
      ];
  const purchTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', '', '', '', '', '', '', '', '', '', '', '', 0, '', 0, '', '', '', 0, '', 0, 0, '', 0];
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
    p.costPerGramPkr || 0,
    p.totalCostPkr || 0,
    p.salePricePkr,
    p.supplier,
    p.paymentMethod,
    p.paidAmount,
    p.remarks,
    p.pieces || 0,
    p.totalWeightGrams || 0,
    0,
    p.currency === 'RMB' ? p.amountRmb ?? Number((p.qty * p.centRmb).toFixed(2)) : 0,
  ]);
  const wsPurch = makeSheetFromRows(
    isUr
      ? 'ہدایت: آٹو 1TP فارمولا = کل وزن / کل پیسز × 1000۔ آڈٹ لاگت / گرام فارمولا = ((سینٹ × پیسز + کرایہ) × RMB_Rate / وزن گرام) × 1.01۔ فروخت قیمت خودکار تبدیل نہیں ہوتی۔ RMB خریداری PKR میں تبدیل نہیں ہوتی۔'
      : 'Hidayat: Auto 1TP formula (Col Y) = (Total Weight / Total Pcs) × 1000. Audit Cost/Gram (Col P) = ((Cent*Pcs + Freight)*RMB_Rate / Weight_g)*1.01. Amount (RMB) (Col Z) = Qty × Rate RMB (PKR me convert nahi hota).',
    purchHeaders,
    [purchTotals, ...purchRows],
    [13, 12, 26, 14, 15, 13, 14, 12, 10, 10, 12, 12, 11, 13, 10, 21, 17, 14, 22, 15, 14, 24, 12, 14, 20, 16],
  );
  setFormulaCell(wsPurch, 'O3', 'SUM(O4:O503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsPurch, 'Q3', 'SUM(Q4:Q503)', 'n', undefined, '#,##0');
  setFormulaCell(wsPurch, 'U3', 'SUM(U4:U503)', 'n', undefined, '#,##0');
  setFormulaCell(wsPurch, 'W3', 'SUM(W4:W503)', 'n', undefined, '#,##0');
  setFormulaCell(wsPurch, 'X3', 'SUM(X4:X503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsPurch, 'Z3', 'SUM(Z4:Z503)', 'n', undefined, '#,##0.##');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    const purEntry = db.purchases[r - 4];
    const isRmbOnly = purEntry?.currency === 'RMB';
    // Live Audit Cost / Gram (PKR) using exact locked formula with 1.01 multiplier & named RMB_Rate
    setFormulaCell(
      wsPurch,
      `P${r}`,
      isRmbOnly
        ? '0'
        : `IF(OR(X${r}="",X${r}=0,RMB_Rate=0),0,((L${r}*W${r}+M${r})*RMB_Rate/X${r})*1.01)`,
      'n',
      isRmbOnly ? 0 : purEntry?.costPerGramPkr || 0,
      '#,##0.####',
    );
    // Live Total Lot Cost (PKR) — stays 0 for RMB-only purchases so PKR vendor ledgers stay clean
    setFormulaCell(
      wsPurch,
      `Q${r}`,
      isRmbOnly
        ? '0'
        : `IF(A${r}="",0,IF(AND(W${r}>0,X${r}>0),(L${r}*W${r}+M${r})*RMB_Rate*1.01,IF(O${r}>0,(L${r}*O${r}+M${r})*RMB_Rate*1.01,0)))`,
      'n',
      isRmbOnly ? 0 : purEntry?.totalCostPkr || 0,
      '#,##0',
    );
    // Live Auto 1TP (Weight of 1,000 pcs in grams) = (Total Weight / Total Pcs) * 1000
    setFormulaCell(
      wsPurch,
      `Y${r}`,
      `IF(OR(W${r}="",W${r}=0,X${r}="",X${r}=0),0,(X${r}/W${r})*1000)`,
      'n',
      undefined,
      '#,##0.##',
    );
    // Live Amount (RMB) = Qty * Rate RMB (never converted to PKR)
    setFormulaCell(
      wsPurch,
      `Z${r}`,
      `IF(OR(O${r}="",O${r}=0,L${r}="",L${r}=0),0,O${r}*L${r})`,
      'n',
      isRmbOnly ? purEntry?.amountRmb ?? Number(((purEntry?.qty || 0) * (purEntry?.centRmb || 0)).toFixed(2)) : 0,
      '#,##0.##',
    );
  }
  wsPurch['!ref'] = `A1:Z${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsPurch, 'Purchase');

  // 5) Inventory (with live RMB Total, Audit Cost/Gram, Sale Stock Value, and Auto 1TP Weight)
  const invHeaders = isUr
    ? ['SKU', 'نام', 'قسم', 'ذیلی قسم', 'رنگ', 'سائز', 'شکل', '1TP', 'اکائی', 'بیچ', 'سینٹ (RMB)', 'کرایہ', 'ذریعہ ترسیل', 'دستیاب اسٹاک', 'کل RMB', 'آڈٹ لاگت / گرام (روپے)', 'پیسز', 'قیمت فروخت روپے', 'اسٹاک مالیت روپے', 'کل وزن (گرام)', 'آٹو 1TP (گرام)']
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
        'Audit Cost / Gram (PKR)',
        'Pieces',
        'Sale Price PKR',
        'Stock Value PKR',
        'Total Weight (g)',
        'Auto 1TP (1000 pcs g)',
      ];
  const invTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', '', '', '', '', '', '', '', '', '', '', 0, 0, '', 0, '', 0, 0, ''];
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
    it.costPerGramPkr || 0,
    it.pieces || 0,
    it.salePricePkr,
    0,
    it.totalWeightGrams || 0,
    0,
  ]);
  const wsInvSheet = makeSheetFromRows(
    isUr
      ? 'ہدایت: نیا اسٹاک پیلے خانوں میں شامل کریں۔ کم اسٹاک خودکار سرخ نمایاں ہوگا۔'
      : 'Hidayat: Naya stock yellow cells me add ya paste karo. Low stock automatic Red highlight hoga. Auto 1TP = (Weight / Pieces) × 1000.',
    invHeaders,
    [invTotals, ...invRows],
    [13, 28, 14, 15, 13, 14, 12, 10, 10, 12, 12, 11, 13, 12, 14, 21, 11, 15, 17, 14, 19],
  );
  setFormulaCell(wsInvSheet, 'N3', 'SUM(N4:N503)', 'n', undefined, '#,##0.####');
  setFormulaCell(wsInvSheet, 'O3', 'SUM(O4:O503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsInvSheet, 'Q3', 'SUM(Q4:Q503)', 'n', undefined, '#,##0');
  setFormulaCell(wsInvSheet, 'S3', 'SUM(S4:S503)', 'n', undefined, '#,##0');
  setFormulaCell(wsInvSheet, 'T3', 'SUM(T4:T503)', 'n', undefined, '#,##0.##');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsInvSheet, `O${r}`, `IF(N${r}="",0,N${r}*K${r})`, 'n', undefined, '#,##0.##');
    setFormulaCell(wsInvSheet, `P${r}`, `IF(OR(T${r}="",T${r}=0,RMB_Rate=0),0,((K${r}*Q${r}+L${r})*RMB_Rate/T${r})*1.01)`, 'n', db.inventory[r - 4]?.costPerGramPkr || 0, '#,##0.####');
    setFormulaCell(wsInvSheet, `S${r}`, `IF(N${r}="",0,N${r}*R${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsInvSheet, `U${r}`, `IF(OR(Q${r}="",Q${r}=0,T${r}="",T${r}=0),0,(T${r}/Q${r})*1000)`, 'n', undefined, '#,##0.##');
  }
  wsInvSheet['!ref'] = `A1:U${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsInvSheet, 'Inventory');

  // 6) Shipments (Auto Shipment Number BS/BA + SUMIF Total Box & Total Weight from Shipment_Parties + Carrier Rate ONLY!)
  const shipHeaders = isUr
    ? ['شپمنٹ نمبر', 'تاریخ', 'ذریعہ', 'کل ڈبے (آٹو)', 'کل وزن KG (آٹو)', 'دن', 'تفصیل', 'کیریئر / سپلائر', 'کیریئر ریٹ / KG', 'کیریئر رقم', 'ادا شدہ', 'بیلنس', 'حالت']
    : [
        'Shipment No',
        'Date',
        'Mode',
        'Total Box (Auto)',
        'Total Weight KG (Auto)',
        'Days',
        'Detail',
        'Carrier / Supplier',
        'Carrier Rate / KG',
        'Carrier Amount',
        'Paid',
        'Balance',
        'Status',
      ];
  const shipTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', 0, 0, '', '', '', '', 0, 0, 0, ''];
  const shipPartyRows: (string | number)[][] = [];
  const shipRows = db.shipments.map((sh, idx) => {
    const shNo = sh.shipmentNumber || `${sh.mode === 'By Air' ? 'BA' : 'BS'}-${sh.date.replace(/\./g, '-')}-${String(idx + 1).padStart(3, '0')}`;
    if (sh.parties && sh.parties.length > 0) {
      for (const p of sh.parties) {
        if (p.items && p.items.length > 0) {
          for (const it of p.items) {
            const boxVal = it.box ?? 0;
            const wtVal = it.weightKg ?? it.qty ?? 0;
            shipPartyRows.push([shNo, p.partyName, boxVal, wtVal, it.detail || '', it.remarks || '']);
          }
        } else {
          shipPartyRows.push([shNo, p.partyName, p.totalBox || 0, p.totalWeightKg || 0, '', '']);
        }
      }
    } else if (sh.box > 0 || sh.weight > 0) {
      shipPartyRows.push([shNo, sh.supplier || 'General', sh.box, sh.weight, sh.detail || '', 'Auto-migrated']);
    }
    return [
      shNo,
      sh.date,
      sh.mode,
      0,
      0,
      sh.days,
      sh.detail,
      sh.supplier,
      sh.rate,
      0,
      sh.paid,
      0,
      '',
    ];
  });
  const wsShip = makeSheetFromRows(
    isUr
      ? 'ہدایت: شپمنٹ نمبر BS-DD-MM-YYYY-001 (بحری) یا BA-DD-MM-YYYY-001 (ہوائی)۔ کل ڈبے اور کل وزن Shipment_Parties سے آٹو جمع ہوتے ہیں۔ یہاں صرف کیریئر ریٹ درج کریں (پارٹی ریٹ صرف Carry Invoice میں)۔'
      : 'Hidayat: Shipment No BS-DD-MM-YYYY-001 / BA-DD-MM-YYYY-001. Total Box & Weight auto SUMIF from Shipment_Parties. STRICT RULE: Yahan sirf CARRIER RATE dalein (Party Rate sirf Carry Invoice me).',
    shipHeaders,
    [shipTotals, ...shipRows],
    [19, 13, 11, 16, 18, 8, 28, 22, 16, 15, 14, 14, 12],
  );
  setFormulaCell(wsShip, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
  setFormulaCell(wsShip, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsShip, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsShip, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsShip, 'L3', 'SUM(L4:L503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsShip, `D${r}`, `IF(A${r}="",0,SUMIF(Shipment_Parties!$A$4:$A$503,A${r},Shipment_Parties!$C$4:$C$503))`, 'n', db.shipments[r - 4]?.box || 0, '#,##0');
    setFormulaCell(wsShip, `E${r}`, `IF(A${r}="",0,SUMIF(Shipment_Parties!$A$4:$A$503,A${r},Shipment_Parties!$D$4:$D$503))`, 'n', db.shipments[r - 4]?.weight || 0, '#,##0.##');
    setFormulaCell(wsShip, `J${r}`, `IF(A${r}="",0,E${r}*I${r})`, 'n', db.shipments[r - 4]?.amount || 0, '#,##0');
    setFormulaCell(wsShip, `L${r}`, `IF(A${r}="",0,J${r}-K${r})`, 'n', undefined, '#,##0');
    setFormulaCell(wsShip, `M${r}`, `IF(A${r}="","",IF(K${r}>=J${r},"Paid",IF(K${r}>0,"Partial","Unpaid")))`, 's');
  }
  wsShip['!ref'] = `A1:M${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsShip, 'Shipments');

  // 7) Shipment_Parties (Per-party Box + Weight KG breakdown feeding Shipments totals automatically!)
  const spHeaders = isUr
    ? ['شپمنٹ نمبر', 'پارٹی کا نام', 'ڈبے (Box)', 'وزن (KG)', 'تفصیل', 'ریمارکس']
    : ['Shipment No', 'Party Name', 'Box', 'Weight (KG)', 'Detail', 'Remarks'];
  const spTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', 0, 0, '', ''];
  const wsSp = makeSheetFromRows(
    isUr
      ? 'ہدایت: ہر پارٹی کا ڈبہ (Box) اور وزن (KG) الگ خانے میں لکھیں۔ Shipments شیٹ کے کل ڈبے اور کل وزن خودکار جمع ہوں گے۔'
      : 'Hidayat: Har Party ke liye Box aur Weight (KG) alag likho. Shipments sheet me Total Box aur Total Weight auto SUMIF se jama ho jayenge.',
    spHeaders,
    [spTotals, ...shipPartyRows],
    [19, 24, 12, 14, 34, 24],
  );
  setFormulaCell(wsSp, 'C3', 'SUM(C4:C503)', 'n', undefined, '#,##0');
  setFormulaCell(wsSp, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0.##');
  wsSp['!ref'] = `A1:F${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsSp, 'Shipment_Parties');

  // 8) Sale_Return (Total Amount = Return Subtotal + Courier Charges, highlighted RED!)
  const srHeaders = isUr
    ? ['ریٹرن نمبر', 'اصل بل نمبر', 'تاریخ', 'کسٹمر', 'شہر', 'آئٹم', 'فروخت مقدار', 'واپسی مقدار', 'نرخ (روپے)', 'واپسی رقم', 'کورئیر چارجز', 'کل رقم (سرخ)', 'واپسی کورئیر / وجہ', 'درج کنندہ']
    : [
        'Return No',
        'Original Invoice No',
        'Date',
        'Customer',
        'City',
        'Item Detail',
        'Qty Sold',
        'Qty Returned',
        'Rate (PKR)',
        'Return Subtotal',
        'Courier Charges',
        'Total Amount (RED)',
        'Return Courier / Reason',
        'Added By',
      ];
  const srTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', '', '', '', 0, 0, '', 0, 0, 0, '', ''];
  const srRows: (string | number)[][] = (db.saleReturns || []).map((sr) => {
    const itemSummary = sr.items.map((i) => `${i.detail}`).join(', ');
    const qtySold = sr.items.reduce((sum, i) => sum + i.qtySold, 0);
    const qtyRet = sr.items.reduce((sum, i) => sum + i.qtyReturned, 0);
    const avgRate = sr.items[0]?.ratePkr ?? 0;
    const subtotalRet =
      sr.subtotalReturnAmount ??
      sr.items.reduce((sum, i) => sum + i.amountPkr, 0);
    const courier = sr.courierCharges ?? 0;
    const total = sr.totalReturnAmount ?? subtotalRet + courier;
    return [
      sr.returnNo,
      sr.originalInvoiceNo,
      sr.date,
      sr.customerName,
      sr.city,
      itemSummary,
      qtySold,
      qtyRet,
      avgRate,
      subtotalRet,
      courier,
      total,
      sr.reason || '',
      sr.createdBy || '',
    ];
  });
  const wsSr = makeSheetFromRows(
    isUr
      ? 'ہدایت: سیل ریٹرن میں کورئیر چارجز الگ لائن میں درج کریں۔ کل رقم = واپسی رقم + کورئیر چارجز (سرخ نمایاں)۔'
      : 'Hidayat: Sale Return me Courier Charges alag dalain. Total Amount = Return Subtotal + Courier Charges (RED highlight). Customer balance auto kam ho jata hai.',
    srHeaders,
    [srTotals, ...srRows],
    [13, 18, 13, 24, 14, 30, 12, 13, 13, 16, 15, 19, 26, 16],
  );
  setFormulaCell(wsSr, 'G3', 'SUM(G4:G503)', 'n', undefined, '#,##0.####');
  setFormulaCell(wsSr, 'H3', 'SUM(H4:H503)', 'n', undefined, '#,##0.####');
  setFormulaCell(wsSr, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0.#');
  setFormulaCell(wsSr, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0.#');
  setFormulaCell(wsSr, 'L3', 'SUM(L4:L503)', 'n', undefined, '#,##0.#');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsSr, `J${r}`, `IF(OR(H${r}="",I${r}=""),0,H${r}*I${r})`, 'n', undefined, '#,##0.#');
    setFormulaCell(wsSr, `L${r}`, `IF(A${r}="",0,J${r}+K${r})`, 'n', undefined, '#,##0.#');
  }
  wsSr['!ref'] = `A1:N${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsSr, 'Sale_Return');

  // 9) Vendors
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

  // 10) Customers (auto-subtracts Sale_Return subtotal credit!)
  const custHeaders = isUr
    ? ['نام', 'فون', 'شہر', 'ابتدائی بیلنس', 'کل فروخت', 'ادا شدہ', 'سیل ریٹرن کریڈٹ', 'بیلنس', 'بلنگ پتہ', 'ای میل', 'ٹیکس نمبر']
    : [
        'Name',
        'Phone',
        'City',
        'Opening Balance',
        'Sale Total',
        'Paid',
        'Return Credit',
        'Balance',
        'Billing Address',
        'Email',
        'NTN / CNIC',
      ];
  const custTotals = [isUr ? 'کل ->' : 'TOTALS ->', '', '', 0, 0, 0, 0, 0, '', '', ''];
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
      0,
      c.billingAddress || '',
      c.email || '',
      c.ntnCnic || '',
    ]);
  const wsCust = makeSheetFromRows(
    isUr
      ? 'ہدایت: کسٹمر کا نام، پتہ اور ابتدائی بیلنس لکھیں۔ کل فروخت، ادا شدہ، ریٹرن کریڈٹ اور بیلنس خودکار شمار ہوتے ہیں۔'
      : 'Hidayat: Customer ka naam, Billing Address aur opening balance likho. Sale Total, Paid, Return Credit aur Balance automatic SUMIF se aata hai.',
    custHeaders,
    [custTotals, ...custRows],
    [26, 16, 16, 16, 16, 16, 16, 16, 36, 24, 18],
  );
  setFormulaCell(wsCust, 'D3', 'SUM(D4:D503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCust, 'E3', 'SUM(E4:E503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCust, 'F3', 'SUM(F4:F503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCust, 'G3', 'SUM(G4:G503)', 'n', undefined, '#,##0.#');
  setFormulaCell(wsCust, 'H3', 'SUM(H4:H503)', 'n', undefined, '#,##0.#');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsCust, `E${r}`, `IF(A${r}="",0,SUMIF(Sale!$C$4:$C$503,A${r},Sale!$J$4:$J$503))`, 'n', undefined, '#,##0');
    setFormulaCell(wsCust, `F${r}`, `IF(A${r}="",0,SUMIF(Sale!$C$4:$C$503,A${r},Sale!$K$4:$K$503)+SUMIF('Received Payment'!$C$4:$C$503,A${r},'Received Payment'!$D$4:$D$503))`, 'n', undefined, '#,##0');
    setFormulaCell(wsCust, `G${r}`, `IF(A${r}="",0,SUMIF(Sale_Return!$D$4:$D$503,A${r},Sale_Return!$L$4:$L$503))`, 'n', undefined, '#,##0.#');
    setFormulaCell(wsCust, `H${r}`, `IF(A${r}="",0,D${r}+E${r}-F${r}-G${r})`, 'n', undefined, '#,##0.#');
  }
  wsCust['!ref'] = `A1:K${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsCust, 'Customers');

  // 11) Reports_13
  const rptRows: (string | number)[][] = [
    ['1. Sale Total (PKR)', 0, 'Total billed sales (Sale!J3)'],
    ['2. Purchase Total (PKR)', 0, 'Total inventory purchases (Purchase!Q3)'],
    ['3. Stock Value (PKR)', 0, 'Current In Hand × Sale Price (Inventory!S3)'],
    ['4. Estimated Profit (PKR)', 0, 'Sale Subtotal minus Returns minus Purchase Cost'],
    ['5. Shipment Carrier Total (PKR)', 0, 'Total Carrier freight billed (Shipments!J3)'],
    ['6. Payment Due (PKR)', 0, 'Customer receivable due (Sale!L3)'],
    ['7. Vendor Balance Total (PKR)', 0, 'Net payable to vendors (Vendors!G3)'],
    ['8. Customer Balance Total (PKR)', 0, 'Net receivable from customers (Customers!H3)'],
    ['9. Active Inventory SKUs', 0, 'Count of SKU items in Inventory'],
    ['10a. Dispatched Invoices Count', 0, 'Sale rows marked Yes'],
    ['10b. Not Dispatched Invoices Count', 0, 'Sale rows marked No'],
    ['11. Extra Expense Total (PKR)', 0, 'Sum of Extra_Expense'],
    ['12. Carry Invoice Total (PKR)', 0, 'Sum of Carry Invoice (KG × Party Rate + Freight)'],
    ['13a. Cash Received (PKR)', 0, 'SUMIF Payment Method = Cash'],
    ['13b. Bank Received (PKR)', 0, 'SUMIF Payment Method = Bank'],
    ['13c. JazzCash Received (PKR)', 0, 'SUMIF Payment Method = JazzCash'],
    ['13d. Easypaisa Received (PKR)', 0, 'SUMIF Payment Method = EasyPaisa'],
    ['14. Sale Returns Total (incl. Courier)', 0, 'Sum of Sale_Return!L3 (Red)'],
  ];
  const wsRpt = makeSheetFromRows(
    isUr
      ? 'ہدایت: یہاں 13+ رپورٹس کا خلاصہ ہے۔ تمام اعداد دوسری شیٹس سے فارمولوں کے ذریعے آتے ہیں۔'
      : 'Hidayat: Yahan 13+ reports ka live summary hai. Saari values doosri sheets se formulas ke zariye aati hain.',
    isUr ? ['رپورٹ کا نام', 'رقم / تعداد', 'ماخذ'] : ['Report Name', 'Live Amount / Count', 'Source'],
    rptRows,
    [38, 22, 46],
  );
  setFormulaCell(wsRpt, 'B3', 'Sale!J3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B4', 'Purchase!Q3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B5', 'Inventory!S3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B6', 'Sale!H3-Sale_Return!J3-Purchase!Q3', 'n', undefined, '#,##0.#');
  setFormulaCell(wsRpt, 'B7', 'Shipments!J3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B8', 'Sale!L3', 'n', undefined, '#,##0.#');
  setFormulaCell(wsRpt, 'B9', 'Vendors!G3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B10', 'Customers!H3', 'n', undefined, '#,##0.#');
  setFormulaCell(wsRpt, 'B11', 'COUNTA(Inventory!A4:A503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B12', 'COUNTIF(Sale!N4:N503,"Yes")', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B13', 'COUNTIF(Sale!N4:N503,"No")', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B14', 'Extra_Expense!C3', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B15', "'Carry Invoice'!O3", 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B16', 'SUMIF(Sale!M4:M503,"Cash",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B17', 'SUMIF(Sale!M4:M503,"Bank",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B18', 'SUMIF(Sale!M4:M503,"JazzCash",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B19', 'SUMIF(Sale!M4:M503,"EasyPaisa",Sale!K4:K503)', 'n', undefined, '#,##0');
  setFormulaCell(wsRpt, 'B20', 'Sale_Return!L3', 'n', undefined, '#,##0.#');
  wsRpt['!ref'] = 'A1:C20';
  XLSX.utils.book_append_sheet(wb, wsRpt, 'Reports_13');

  // 12) Daily_Closing (links Sale_Return live by date!)
  const dcRows: (string | number)[][] = [
    ['Closing Date (DD.MM.YYYY)', today],
    ['Today Sale (Billed PKR)', 0],
    ['Sale Returns incl. Courier (PKR)', 0],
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
      : 'Hidayat: Yellow cell B3 me tareekh likho (DD.MM.YYYY), us din ka poora hisab (Sale Return + Courier samet) automatic calculate ho jayega.',
    isUr ? ['یومیہ بندش تفصیل', 'رقم (روپے)'] : ['Daily Closing Item', 'Amount (PKR)'],
    dcRows,
    [34, 22],
  );
  setFormulaCell(wsDC, 'B4', 'SUMIF(Sale!B4:B503,B3,Sale!J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B5', 'SUMIF(Sale_Return!C4:C503,B3,Sale_Return!L4:L503)', 'n', undefined, '#,##0.#');
  setFormulaCell(wsDC, 'B6', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"Cash")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B7', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"Bank")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B8', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"JazzCash")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B9', 'SUMIFS(Sale!K4:K503,Sale!B4:B503,B3,Sale!M4:M503,"EasyPaisa")', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B10', 'SUM(B6:B9)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B11', 'SUMIF(Purchase!A4:A503,B3,Purchase!U4:U503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B12', 'SUMIF(Extra_Expense!A4:A503,B3,Extra_Expense!C4:C503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B13', 'SUMIF(Carry!A4:A503,B3,Carry!C4:C503)', 'n', undefined, '#,##0');
  setFormulaCell(wsDC, 'B14', 'B10-B11-B12-B13-B5', 'n', undefined, '#,##0.#');
  wsDC['!ref'] = 'A1:B14';
  XLSX.utils.book_append_sheet(wb, wsDC, 'Daily_Closing');

  // 13) Extra_Expense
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

  // 14) Carry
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

  // 15) Master_Data (Preserves Colour, Size, Shape, 1TP, Unit, Freight Mode, Payment Method for EVERYONE including blank exports!)
  const mdHeaders = isUr
    ? ['قسم', 'رنگ', 'سائز', 'شکل', '1TP', 'اکائی', 'سپلائر', 'طریقہ ادائیگی', 'ذریعہ ترسیل', 'کنسائنمنٹ سروس']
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
        'Consignment Service',
      ];
  const paymentMethods = ['Cash', 'Bank', 'JazzCash', 'EasyPaisa'];
  const freightModes = ['By Sea', 'By Air'];
  const consServices = (db.consignmentServices || []).map((cs) => cs.name);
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
    consServices.length,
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
      consServices[i] || '',
    ]);
  }
  const wsMD = makeSheetFromRows(
    isUr
      ? 'ہدایت: یہاں نئی قسم، رنگ، سائز یا سپلائر شامل کرنے سے پوری فائل کی فہرستیں اپ ڈیٹ ہو جاتی ہیں۔'
      : 'Hidayat: Yahan nayi Category, Colour, Size, Shape ya Supplier add karne se poori workbook ke dropdowns automatic update ho jate hain.',
    mdHeaders,
    mdRows,
    [16, 16, 18, 14, 12, 12, 24, 18, 15, 24],
  );
  XLSX.utils.book_append_sheet(wb, wsMD, 'Master_Data');

  // 16) Settings (All dynamic profile fields referenced by Invoice_Print!)
  const setRows: (string | number)[][] = [
    [isUr ? 'کمپنی کا نام' : 'Company Name', db.settings.companyName || ''],
    [isUr ? 'RMB تا روپے نرخ' : 'RMB to PKR Rate (Named: RMB_Rate)', db.settings.rmbRate],
    [isUr ? 'کم اسٹاک کی حد' : 'Low Stock Limit', db.settings.lowStockLimit],
    [isUr ? 'کورئیر چارجز (روپے)' : 'Default Courier Charges (PKR)', db.settings.defaultCourierCharges],
    [isUr ? 'مالک کی ای میل' : 'Owner Email', db.settings.ownerEmail || ''],
    [isUr ? 'سب ٹائٹل / تعارف' : 'Subtitle / Tagline', db.settings.subtitle || db.settings.ownerName || ''],
    [isUr ? 'پتہ' : 'Company Address', db.settings.address || ''],
    [isUr ? 'فون نمبر' : 'Phone Numbers', db.settings.phone || ''],
    [isUr ? 'شہر' : 'City', db.settings.city || ''],
    [isUr ? 'NTN / GST' : 'NTN / GST', db.settings.ntnGst || ''],
  ];
  const wsSettings = makeSheetFromRows(
    isUr
      ? 'ہدایت: اپنی کمپنی کی معلومات پیلے خانوں میں بھریں۔ B4 میں RMB نرخ تبدیل کرنے سے خریداری و اسٹاک لاگت خودکار اپ ڈیٹ ہوگی۔'
      : 'Hidayat: Apni company profile yellow cells B3:B12 me bharein. Invoice_Print khud yahan se naam/address/phone uthayega. B4 (RMB_Rate) badalne se Cost PKR auto update hogi.',
    isUr ? ['ترتیب', 'قدر'] : ['Setting Key', 'Value'],
    setRows,
    [36, 38],
  );
  XLSX.utils.book_append_sheet(wb, wsSettings, 'Settings');

  // 17) Audit_Log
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

  // 18) Manual
  const manualRows = [
    ['1. Bunyadi Qanoon', 'Hamesha sirf Halke Peele (Yellow) cells me data likhein. Safed (White) cells me formulas lage hain, unko mat chhedo!'],
    ['2. Company Profile & RMB', 'Settings sheet me apni Company Name, Address, Phone aur RMB Rate (B4) bharein. Invoice_Print aur Purchase/Inventory khud update honge.'],
    ['3. Nayi Sale & Invoice', 'Sale sheet me Row 4 se neeche naya invoice likhein. Grand Total = Amount + Courier. Balance me Sale Return Credit auto minus hota hai.'],
    ['4. Invoice Print Karna', 'Invoice_Print sheet ke cell F3 me Invoice No likhein, poora bill Settings + Sale + Sale_Return se khud bhar jayega. Ctrl+P se A4 print karein.'],
    ['5. Sale Return & Courier', 'Sale_Return sheet me Return Qty, Rate aur Courier Charges alag dalain. Total Amount (RED) = Return Subtotal + Courier Charges.'],
    ['6. Purchase & Auto 1TP', 'Purchase sheet me Total Pcs (Col W) aur Total Weight g (Col X) dalain to Auto 1TP (Col Y) = (Weight / Pcs) * 1000 aur Audit Cost / Gram auto niklega.'],
    ['7. Shipments & Parties', 'Shipment_Parties sheet me har party ka Box aur Weight KG alag likhein. Shipments sheet me Total Box, Total Weight, Carrier Amount (Carrier Rate ONLY) auto SUMIF hongay.'],
    ['8. Carry Invoice (Party Rate)', 'Carry Invoice sheet me Total Weight * Party Rate = Sub Total aur Sub Total + Cargo Freight = Total Amount. Carrier Rate aur Party Rate mix mat karein!'],
    ['9. Reports & Closing', 'Reports_13, Daily_Closing aur Dashboard sab live formulas se automatically calculate hote hain.'],
    ['10. Dropdowns & Masters', 'Master_Data sheet me Category, Colour, Size, Shape, 1TP, Unit, Supplier aur Consignment Service add karein. Size, Colour aur Shape sab users ke liye preloaded hain.'],
  ];
  const wsManual = makeSheetFromRows(
    'Aqsa Inventory System Excel Workbook Manual (Roman Urdu)',
    ['Section', 'Hidayat (Instructions)'],
    manualRows,
    [30, 98],
  );
  XLSX.utils.book_append_sheet(wb, wsManual, 'Manual');

  // 19) Vendor Payments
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
    vp.createdBy || '',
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

  // 20) Expenses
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
    e.createdBy || '',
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

  // 21) Received Payment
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
    cr.createdBy || '',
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

  // 22) Cash Sales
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
    cs.createdBy || '',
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

  // 23) Carry Invoice (Live formulas: Sub Total = Weight * Party Rate, Total Amount = Sub Total + Cargo Freight, Balance & Status!)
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
        'کل وزن (KG)',
        'پارٹی ریٹ / KG',
        'ذیلی کل (آٹو)',
        'کارگو کرایہ',
        'کل رقم (آٹو)',
        'کنسائنمنٹ سروس',
        'UAN نمبر',
        'ٹریکنگ آئی ڈی',
        'متوقع ڈیلیوری تاریخ',
        'نوٹ',
        'درج کنندہ',
        'ادا شدہ',
        'بیلنس',
        'حالت',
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
        'Total Weight (KG)',
        'Party Rate / KG',
        'Sub Total (Auto)',
        'Cargo Freight',
        'Total Amount (Auto)',
        'Consignment Service',
        'UAN Number',
        'Tracking ID',
        'Expected Delivery Date',
        'Note',
        'Added By',
        'Paid',
        'Balance',
        'Status',
      ];
  const ciTotals = [
    isUr ? 'کل ->' : 'TOTAL ->',
    '', '', '', '', '', '', '', '',
    0, 0, '', 0, 0, 0,
    '', '', '', '', '', '',
    0, 0, '',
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
      ci.subTotal ?? ci.totalWeightKg * ci.ratePerKg,
      ci.cargoFreightCharges ?? 0,
      ci.amount,
      ci.consignmentServiceName || '',
      ci.consignmentUan || '',
      ci.trackingId || '',
      ci.expectedDeliveryDate || '',
      ci.note || '',
      ci.createdBy || '',
      ci.paidAmount ?? 0,
      0,
      '',
    ];
  });
  const wsCi = makeSheetFromRows(
    isUr
      ? 'ہدایت: ذیلی کل = وزن (KG) × پارٹی ریٹ۔ کل رقم = ذیلی کل + کارگو کرایہ۔ صرف پارٹی ریٹ درج کریں (کیریئر ریٹ صرف Shipments میں)۔'
      : 'Hidayat: Sub Total = Weight (KG) * Party Rate. Total Amount = Sub Total + Cargo Freight. STRICT RULE: Yahan sirf PARTY RATE dalein (Carrier Rate sirf Shipments me).',
    ciHeaders,
    [ciTotals, ...ciRows],
    [13, 18, 16, 18, 12, 13, 22, 15, 16, 22, 14, 15, 16, 14, 17, 20, 14, 16, 16, 24, 16, 13, 13, 11],
  );
  setFormulaCell(wsCi, 'J3', 'SUM(J4:J503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'K3', 'SUM(K4:K503)', 'n', undefined, '#,##0.##');
  setFormulaCell(wsCi, 'M3', 'SUM(M4:M503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'N3', 'SUM(N4:N503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'O3', 'SUM(O4:O503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'V3', 'SUM(V4:V503)', 'n', undefined, '#,##0');
  setFormulaCell(wsCi, 'W3', 'SUM(W4:W503)', 'n', undefined, '#,##0');
  for (let r = FORMULA_ROW_START; r <= FORMULA_ROW_END; r++) {
    setFormulaCell(wsCi, `M${r}`, `IF(OR(K${r}="",L${r}=""),0,K${r}*L${r})`, 'n', (db.carryInvoices?.[r - 4]?.subTotal ?? undefined), '#,##0');
    setFormulaCell(wsCi, `O${r}`, `IF(A${r}="",0,M${r}+N${r})`, 'n', (db.carryInvoices?.[r - 4]?.amount ?? undefined), '#,##0');
    setFormulaCell(wsCi, `W${r}`, `IF(A${r}="",0,MAX(0,O${r}-V${r}))`, 'n', undefined, '#,##0');
    setFormulaCell(wsCi, `X${r}`, `IF(A${r}="","",IF(V${r}>=O${r},"Paid",IF(V${r}>0,"Partial","Unpaid")))`, 's');
  }
  wsCi['!ref'] = `A1:X${FORMULA_ROW_END}`;
  XLSX.utils.book_append_sheet(wb, wsCi, 'Carry Invoice');

  // 24) Aaj ka Hisab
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

  // 25–28) Opening Balance, Bank Accounts, Easypaisa Accounts, JazzCash Accounts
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

  // Inject custom OOXML styles matching app colors/shapes:
  // s=1 Navy #0A1628 + Gold #D4AF37 headers
  // s=2 Secondary Navy #13233F instruction banner
  // s=3 Light Yellow #FFF9C4 editable input cells (unlocked)
  // s=4 White #FFFFFF formula cells (locked)
  // s=5 Grand Total black box (white bold text)
  // s=6 Totals Row (#,##0 bold white/slate)
  // s=7 RED highlight style (Sale Return Total Amount — bold red text on soft red fill)
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.##"/>
    <numFmt numFmtId="166" formatCode="#,##0.#"/>
  </numFmts>
  <fonts count="6">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFD4AF37"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FFF5E6B3"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFDC2626"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0A1628"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF13233F"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF9C4"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF000000"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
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
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><protection locked="0"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><protection locked="1"/></xf>
    <xf numFmtId="164" fontId="3" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="5" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><protection locked="1"/></xf>
    <xf numFmtId="166" fontId="4" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"><protection locked="1"/></xf>
  </cellXfs>
  <dxfs count="1">
    <dxf>
      <font><b/><color rgb="FFDC2626"/></font>
      <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
    </dxf>
  </dxfs>
</styleSheet>`;
  zip.file('xl/styles.xml', stylesXml);

  // Sheet index mapping (1-based matching FULL_WORKBOOK_SHEET_ORDER)
  const sheetExtras: Record<string, {
    freezeRow?: number;
    autoFilter?: string;
    validations?: string;
    condFmt?: string;
    a4Print?: boolean;
    inputCols?: number[];
    formulaCols?: number[];
    redCols?: number[];
    noTotalsRowStyle?: boolean;
  }> = {
    'xl/worksheets/sheet1.xml': { freezeRow: 2, formulaCols: [2], noTotalsRowStyle: true }, // Dashboard
    'xl/worksheets/sheet2.xml': { // Sale
      freezeRow: 3,
      autoFilter: 'A2:Q503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 14, 15, 16, 17],
      formulaCols: [8, 10, 12],
      validations: `<dataValidations count="3">
        <dataValidation type="list" allowBlank="1" showDropDown="0" sqref="C4:C503"><formula1>Customers!$A$4:$A$503</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" showDropDown="0" sqref="M4:M503"><formula1>Master_Data!$H$3:$H$12</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" showDropDown="0" sqref="N4:N503"><formula1>"Yes,No"</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="L4:L503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="greaterThan"><formula>0</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet3.xml': { // Invoice_Print
      a4Print: true,
      freezeRow: 1,
    },
    'xl/worksheets/sheet4.xml': { // Purchase
      freezeRow: 3,
      autoFilter: 'A2:Y503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 23, 24],
      formulaCols: [16, 17, 25],
      validations: `<dataValidations count="9">
        <dataValidation type="list" allowBlank="1" sqref="D4:D503"><formula1>Master_Data!$A$3:$A$40</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="F4:F503"><formula1>Master_Data!$B$3:$B$60</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="G4:G503"><formula1>Master_Data!$C$3:$C$80</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="H4:H503"><formula1>Master_Data!$D$3:$D$50</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="I4:I503"><formula1>Master_Data!$E$3:$E$40</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="J4:J503"><formula1>Master_Data!$F$3:$F$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="N4:N503"><formula1>Master_Data!$I$3:$I$10</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="S4:S503"><formula1>Master_Data!$G$3:$G$40</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="T4:T503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation>
      </dataValidations>`,
    },
    'xl/worksheets/sheet5.xml': { // Inventory
      freezeRow: 3,
      autoFilter: 'A2:U503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 18, 20],
      formulaCols: [15, 16, 19, 21],
      validations: `<dataValidations count="7">
        <dataValidation type="list" allowBlank="1" sqref="C4:C503"><formula1>Master_Data!$A$3:$A$40</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="E4:E503"><formula1>Master_Data!$B$3:$B$60</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="F4:F503"><formula1>Master_Data!$C$3:$C$80</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="G4:G503"><formula1>Master_Data!$D$3:$D$50</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="H4:H503"><formula1>Master_Data!$E$3:$E$40</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="I4:I503"><formula1>Master_Data!$F$3:$F$30</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="M4:M503"><formula1>Master_Data!$I$3:$I$10</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="N4:N503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="lessThanOrEqual"><formula>Settings!$B$5</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet6.xml': { // Shipments
      freezeRow: 3,
      autoFilter: 'A2:M503',
      inputCols: [1, 2, 3, 6, 7, 8, 9, 11],
      formulaCols: [4, 5, 10, 12, 13],
      validations: `<dataValidations count="2">
        <dataValidation type="list" allowBlank="1" sqref="C4:C503"><formula1>"By Sea,By Air"</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="H4:H503"><formula1>Master_Data!$G$3:$G$40</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="M4:M503">
        <cfRule type="containsText" dxfId="0" priority="1" operator="containsText" text="Unpaid"><formula>NOT(ISERROR(SEARCH("Unpaid",M4)))</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet7.xml': { // Shipment_Parties
      freezeRow: 3,
      autoFilter: 'A2:F503',
      inputCols: [1, 2, 3, 4, 5, 6],
      validations: `<dataValidations count="1">
        <dataValidation type="list" allowBlank="1" sqref="A4:A503"><formula1>Shipments!$A$4:$A$503</formula1></dataValidation>
      </dataValidations>`,
    },
    'xl/worksheets/sheet8.xml': { // Sale_Return (Total Amount in RED!)
      freezeRow: 3,
      autoFilter: 'A2:N503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 14],
      formulaCols: [10],
      redCols: [12],
      validations: `<dataValidations count="2">
        <dataValidation type="list" allowBlank="1" sqref="B4:B503"><formula1>Sale!$A$4:$A$503</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="D4:D503"><formula1>Customers!$A$4:$A$503</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="L3:L503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="greaterThan"><formula>0</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet9.xml': { freezeRow: 3, autoFilter: 'A2:G503', inputCols: [1, 2, 3, 4], formulaCols: [5, 6, 7] }, // Vendors
    'xl/worksheets/sheet10.xml': { // Customers
      freezeRow: 3,
      autoFilter: 'A2:K503',
      inputCols: [1, 2, 3, 4, 9, 10, 11],
      formulaCols: [5, 6, 7, 8],
      condFmt: `<conditionalFormatting sqref="H4:H503">
        <cfRule type="cellIs" dxfId="0" priority="1" operator="greaterThan"><formula>0</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet11.xml': { freezeRow: 2, formulaCols: [2], noTotalsRowStyle: true }, // Reports_13
    'xl/worksheets/sheet12.xml': { freezeRow: 2, formulaCols: [2], noTotalsRowStyle: true }, // Daily_Closing
    'xl/worksheets/sheet13.xml': { // Extra_Expense
      freezeRow: 3,
      inputCols: [1, 2, 3, 4],
      validations: `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="D4:D503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation></dataValidations>`,
    },
    'xl/worksheets/sheet14.xml': { freezeRow: 3, inputCols: [1, 2, 3] }, // Carry
    'xl/worksheets/sheet15.xml': { freezeRow: 2, noTotalsRowStyle: true }, // Master_Data
    'xl/worksheets/sheet16.xml': { freezeRow: 2, inputCols: [2], noTotalsRowStyle: true }, // Settings
    'xl/worksheets/sheet17.xml': { freezeRow: 2, noTotalsRowStyle: true }, // Audit_Log
    'xl/worksheets/sheet18.xml': { freezeRow: 2, noTotalsRowStyle: true }, // Manual
    'xl/worksheets/sheet19.xml': { // Vendor Payments
      freezeRow: 3,
      autoFilter: 'A2:H503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8],
      validations: `<dataValidations count="2">
        <dataValidation type="list" allowBlank="1" sqref="C4:C503"><formula1>Vendors!$A$4:$A$503</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="E4:E503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation>
      </dataValidations>`,
    },
    'xl/worksheets/sheet20.xml': { // Expenses
      freezeRow: 3,
      autoFilter: 'A2:G503',
      inputCols: [1, 2, 3, 4, 5, 6, 7],
      validations: `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="F4:F503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation></dataValidations>`,
    },
    'xl/worksheets/sheet21.xml': { // Received Payment
      freezeRow: 3,
      autoFilter: 'A2:H503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8],
      validations: `<dataValidations count="2">
        <dataValidation type="list" allowBlank="1" sqref="C4:C503"><formula1>Customers!$A$4:$A$503</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="E4:E503"><formula1>Master_Data!$H$3:$H$10</formula1></dataValidation>
      </dataValidations>`,
    },
    'xl/worksheets/sheet22.xml': { freezeRow: 3, autoFilter: 'A2:L503' }, // Cash Sales
    'xl/worksheets/sheet23.xml': { // Carry Invoice
      freezeRow: 3,
      autoFilter: 'A2:X503',
      inputCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 17, 18, 19, 20, 21, 22],
      formulaCols: [13, 15, 23, 24],
      validations: `<dataValidations count="4">
        <dataValidation type="list" allowBlank="1" sqref="B4:B503"><formula1>Shipments!$A$4:$A$503</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="G4:G503"><formula1>Customers!$A$4:$A$503</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="I4:I503"><formula1>"By Sea,By Air"</formula1></dataValidation>
        <dataValidation type="list" allowBlank="1" sqref="P4:P503"><formula1>Master_Data!$J$3:$J$30</formula1></dataValidation>
      </dataValidations>`,
      condFmt: `<conditionalFormatting sqref="X4:X503">
        <cfRule type="containsText" dxfId="0" priority="1" operator="containsText" text="Unpaid"><formula>NOT(ISERROR(SEARCH("Unpaid",X4)))</formula></cfRule>
      </conditionalFormatting>`,
    },
    'xl/worksheets/sheet24.xml': { freezeRow: 3, autoFilter: 'A2:I503', formulaCols: [8] }, // Aaj ka Hisab
    'xl/worksheets/sheet25.xml': { freezeRow: 3, autoFilter: 'A2:G503', inputCols: [1, 2, 3, 4, 5, 7], formulaCols: [6] }, // Opening Balance
    'xl/worksheets/sheet26.xml': { freezeRow: 3, autoFilter: 'A2:G503', inputCols: [1, 2, 3, 4, 5, 7], formulaCols: [6] }, // Bank Accounts
    'xl/worksheets/sheet27.xml': { freezeRow: 3, autoFilter: 'A2:G503', inputCols: [1, 2, 3, 4, 5, 7], formulaCols: [6] }, // Easypaisa Accounts
    'xl/worksheets/sheet28.xml': { freezeRow: 3, autoFilter: 'A2:G503', inputCols: [1, 2, 3, 4, 5, 7], formulaCols: [6] }, // JazzCash Accounts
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

    if (path === 'xl/worksheets/sheet3.xml') {
      // Invoice_Print: yellow input F3, black Grand Total box D16:E16, red return credit E18
      xml = xml.replace(/<c r="F3"([^>]*)>/g, (_m, rest) => `<c r="F3" s="3"${rest.replace(/ s="\d+"/, '')}>`);
      xml = xml.replace(/<c r="E16"([^>]*)>/g, (_m, rest) => `<c r="E16" s="5"${rest.replace(/ s="\d+"/, '')}>`);
      xml = xml.replace(/<c r="D16"([^>]*)>/g, (_m, rest) => `<c r="D16" s="5"${rest.replace(/ s="\d+"/, '')}>`);
      xml = xml.replace(/<c r="E18"([^>]*)>/g, (_m, rest) => `<c r="E18" s="7"${rest.replace(/ s="\d+"/, '')}>`);
    } else if (opts.inputCols || opts.formulaCols || opts.redCols) {
      const inputSet = new Set(opts.inputCols || []);
      const formulaSet = new Set(opts.formulaCols || []);
      const redSet = new Set(opts.redCols || []);
      xml = xml.replace(/<c r="([A-Z]+)(\d+)"([^>]*)>/g, (_m, colLetters, rowStr, rest) => {
        const rowNum = Number(rowStr);
        if (rowNum <= 2) return `<c r="${colLetters}${rowStr}"${rest}>`;
        const colIdx = colLettersToIndex(colLetters);
        const cleaned = rest.replace(/ s="\d+"/, '');
        if (redSet.has(colIdx)) return `<c r="${colLetters}${rowStr}" s="7"${cleaned}>`;
        if (rowNum === 3 && !opts.noTotalsRowStyle) {
          return `<c r="${colLetters}${rowStr}" s="6"${cleaned}>`;
        }
        // Highlight Daily_Closing B3 date input as yellow, and B5 return as red
        if (path === 'xl/worksheets/sheet12.xml') {
          if (colIdx === 2 && rowNum === 3) return `<c r="${colLetters}${rowStr}" s="3"${cleaned}>`;
          if (colIdx === 2 && rowNum === 5) return `<c r="${colLetters}${rowStr}" s="7"${cleaned}>`;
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
    return { ok: isAuthorizedExcelUser(email) };
  }
}

export async function downloadFullSoftwareExcel(
  db: ABMSDatabase,
  language: LanguageOption = 'en',
  userEmail?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  const isOwner = isOwnerEmail(userEmail);
  if (isOwner) {
    const authCheck = await verifyExcelExportAuthorization(userEmail, language);
    if (!authCheck.ok) {
      return authCheck;
    }
  }
  const safeDb = sanitizeDbForExcelExport(db, userEmail);
  const bytes = await buildFullSoftwareWorkbookBuffer(safeDb, language, userEmail);
  const filename = isOwner
    ? 'Aqsa_Inventory_Full_Software.xlsx'
    : 'Aqsa_Inventory_Blank_Workbook.xlsx';
  triggerDownload(
    bytes,
    filename,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return { ok: true };
}

export async function downloadSampleInventoryExcel(
  userEmail?: string | null,
  language: LanguageOption = 'en',
): Promise<{ ok: boolean; error?: string }> {
  void userEmail;
  void language;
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
    'SKU-001',
    'Example Stone Item',
    'CZ',
    'Machine Cut',
    'White',
    '2.00 mm',
    'Round',
    '1TP',
    'KG',
    'BATCH-01',
    0,
    0,
    'By Sea',
    0,
    0,
    '',
    'Template row — replace with your own data',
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
  if (isOwnerEmail(userEmail)) {
    const authCheck = await verifyExcelExportAuthorization(userEmail, language);
    if (!authCheck.ok) {
      return authCheck;
    }
  }
  const safeDb = sanitizeDbForExcelExport(db, userEmail);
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
    'Audit Cost / Gram (PKR)',
    'Pieces',
    'Total Weight (g)',
    'Auto 1TP (1000 pcs g)',
    'Sale Price PKR',
    'Supplier',
    'Remarks',
  ];
  const rows = safeDb.inventory.map((i) => {
    const pcs = i.pieces || 0;
    const wt = i.totalWeightGrams || 0;
    const auto1Tp = pcs > 0 && wt > 0 ? Number(((wt / pcs) * 1000).toFixed(2)) : '';
    return [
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
      i.costPerGramPkr || '',
      pcs || '',
      wt || '',
      auto1Tp,
      i.salePricePkr,
      i.supplier,
      i.remarks,
    ];
  });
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
