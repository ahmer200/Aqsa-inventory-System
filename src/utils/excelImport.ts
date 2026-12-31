import * as XLSX from 'xlsx';
import type {
  ABMSDatabase,
  ExcelImportBatchRecord,
  ExcelImportInventoryDelta,
  ExcelImportMode,
  InventoryItem,
  MasterDataLists,
  PartyRecord,
  PurchaseRecord,
  UserAccount,
} from '../types/abms';
import { formatDateDDMMYYYY, formatPKTDateTime } from './dateUtils';
import { extractSkuNumber, NA_GEMS_SKU_PREFIX } from './naGemsInventoryCleanup';

function formatNaGemsSku(num: number, prefix = NA_GEMS_SKU_PREFIX): string {
  return `${prefix}-${String(num).padStart(3, '0')}`;
}

export const EXCEL_IMPORT_HEADERS = [
  'Item Name',
  'Category',
  'Unit',
  'Quantity',
  'Rate',
  'Supplier',
  'Date',
  'Bill No',
] as const;

export type ExcelImportHeader = (typeof EXCEL_IMPORT_HEADERS)[number];

export type ExcelRowAction = 'new_item' | 'merge_existing' | 'new_batch_diff_rate' | 'invalid';

export interface ParsedExcelImportRow {
  rowNumber: number; // 1-based Excel row number (header is 1, first data row is 2)
  itemName: string;
  category: string;
  unitRaw: string;
  unit: 'Pcs' | 'Gram' | '';
  qty: number;
  rate: number;
  total: number;
  supplier: string;
  date: string;
  billNo: string;
  valid: boolean;
  errors: string[];
  action: ExcelRowAction;
  existingItemId?: string;
  existingSku?: string;
  existingQty?: number;
  existingRate?: number;
  existingBatch?: string;
  suggestedBatch?: string;
}

export interface ExcelImportParseResult {
  ok: boolean;
  error?: string;
  headers: string[];
  rows: ParsedExcelImportRow[];
  fingerprint: string;
  fileName: string;
  fileSize: number;
  validCount: number;
  invalidCount: number;
  totalQty: number;
  totalAmount: number;
}

export interface ApplyExcelImportResult {
  ok: boolean;
  error?: string;
  nextDb: ABMSDatabase;
  batch: ExcelImportBatchRecord;
  createdItems: InventoryItem[];
  updatedItems: InventoryItem[];
  createdPurchases: PurchaseRecord[];
  createdVendors: PartyRecord[];
  summary: {
    importedCount: number;
    newItemsCount: number;
    mergedItemsCount: number;
    newBatchCount: number;
    skippedInvalidCount: number;
    totalQty: number;
    totalAmount: number;
  };
}

/** Fast deterministic content fingerprint (name + size + FNV-1a hex hash) */
export function computeExcelFileFingerprint(
  fileName: string,
  fileSize: number,
  bytes: Uint8Array,
): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${fileName.trim().toLowerCase()}|${fileSize}|${hex}`;
}

/** Generates a blank .xlsx template with exact 8 required column headers */
export function buildExcelImportTemplateBuffer(): Uint8Array {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([EXCEL_IMPORT_HEADERS as unknown as string[]]);
  ws['!cols'] = [
    { wch: 28 }, // Item Name
    { wch: 18 }, // Category
    { wch: 10 }, // Unit
    { wch: 12 }, // Quantity
    { wch: 14 }, // Rate
    { wch: 22 }, // Supplier
    { wch: 14 }, // Date
    { wch: 14 }, // Bill No
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Stock_Import');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(out);
}

/** Validates that headers match EXACTLY the 8 required columns (no missing, no extra, trimmed exact case-insensitive order or set) */
export function validateExcelImportHeaders(rawHeaders: unknown[]): {
  ok: boolean;
  error?: string;
  normalized: string[];
} {
  const normalized = rawHeaders
    .map((h) => String(h ?? '').trim())
    .filter((_, idx, arr) => {
      // Drop trailing completely empty columns Excel sometimes adds
      if (idx === arr.length - 1) return true;
      return true;
    });

  // Trim trailing empty cells only
  while (normalized.length > 0 && normalized[normalized.length - 1] === '') {
    normalized.pop();
  }

  const expected = EXCEL_IMPORT_HEADERS.map((h) => h.toLowerCase());
  const actual = normalized.map((h) => h.toLowerCase());

  const missing = EXCEL_IMPORT_HEADERS.filter((h) => !actual.includes(h.toLowerCase()));
  const extra = normalized.filter((h) => h !== '' && !expected.includes(h.toLowerCase()));

  if (missing.length > 0 || extra.length > 0 || actual.length !== expected.length) {
    const parts: string[] = [];
    if (missing.length > 0) parts.push(`Missing column(s): ${missing.join(', ')}`);
    if (extra.length > 0) parts.push(`Extra/wrong column(s): ${extra.join(', ')}`);
    if (missing.length === 0 && extra.length === 0 && actual.length !== expected.length) {
      parts.push(`Expected ${EXCEL_IMPORT_HEADERS.length} columns, found ${actual.length}`);
    }
    return {
      ok: false,
      error: `Excel format ghalat hai. ${parts.join(' | ')}. Sahi columns: ${EXCEL_IMPORT_HEADERS.join(' | ')}`,
      normalized,
    };
  }

  // Also enforce exact column order to match the template strictly
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) {
      return {
        ok: false,
        error: `Columns ki tarteeb ghalat hai (column #${i + 1}: "${normalized[i]}" mila, "${EXCEL_IMPORT_HEADERS[i]}" hona chahiye). Template dobara download karein.`,
        normalized,
      };
    }
  }

  return { ok: true, normalized };
}

function normalizeImportUnit(raw: string): { unit: 'Pcs' | 'Gram' | ''; error?: string } {
  const clean = raw.trim().toLowerCase();
  if (!clean) {
    return { unit: '', error: 'Unit khaali hai (sirf Pcs ya Gram likhein).' };
  }
  if (['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms'].includes(clean)) {
    return { unit: '', error: 'KG allow nahi hai. Sirf Pcs ya Gram likhein.' };
  }
  if (['pcs', 'pc', 'p', 'piece', 'pieces'].includes(clean)) {
    return { unit: 'Pcs' };
  }
  if (['gram', 'grams', 'gm', 'gms', 'g'].includes(clean)) {
    return { unit: 'Gram' };
  }
  return { unit: '', error: `Ghalat Unit "${raw}". Sirf Pcs ya Gram likhein.` };
}

function normalizeImportDate(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') {
    return formatDateDDMMYYYY();
  }
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed) {
      const dd = String(parsed.d).padStart(2, '0');
      const mm = String(parsed.m).padStart(2, '0');
      return `${dd}.${mm}.${parsed.y}`;
    }
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return formatDateDDMMYYYY(raw);
  }
  const s = String(raw).trim();
  if (!s) return formatDateDDMMYYYY();
  const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymd) {
    return `${ymd[3].padStart(2, '0')}.${ymd[2].padStart(2, '0')}.${ymd[1]}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) {
    return `${dmy[1].padStart(2, '0')}.${dmy[2].padStart(2, '0')}.${dmy[3]}`;
  }
  return s;
}

function parsePositiveNumber(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/^(rs\.?|pkr|rmb)\s*/i, '');
  if (!cleaned) return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function itemMatchKey(name: string, category: string): string {
  return `${name.trim().toLowerCase()}||${category.trim().toLowerCase()}`;
}

function generateBatchLabel(
  billNo: string,
  date: string,
  existingBatchesForKey: Set<string>,
  seq: number,
): string {
  const base = billNo.trim()
    ? billNo.trim()
    : `B-${date.replace(/\./g, '')}-${String(seq).padStart(2, '0')}`;
  if (!existingBatchesForKey.has(base.toLowerCase())) {
    return base;
  }
  let idx = 2;
  while (existingBatchesForKey.has(`${base}-b${idx}`.toLowerCase())) {
    idx += 1;
  }
  return `${base}-B${idx}`;
}

/** Parses and validates an Excel workbook buffer against existing inventory & chosen import mode */
export function parseExcelImportWorkbook(params: {
  bytes: Uint8Array;
  fileName: string;
  fileSize: number;
  existingInventory: InventoryItem[];
  mode: ExcelImportMode;
}): ExcelImportParseResult {
  const { bytes, fileName, fileSize, existingInventory, mode } = params;
  const fingerprint = computeExcelFileFingerprint(fileName, fileSize, bytes);

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: 'array' });
  } catch {
    return {
      ok: false,
      error: 'Excel file open nahi ho saki. Meharbani kar ke sahi .xlsx file upload karein.',
      headers: [],
      rows: [],
      fingerprint,
      fileName,
      fileSize,
      validCount: 0,
      invalidCount: 0,
      totalQty: 0,
      totalAmount: 0,
    };
  }

  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    return {
      ok: false,
      error: 'Excel file me koi sheet nahi mili.',
      headers: [],
      rows: [],
      fingerprint,
      fileName,
      fileSize,
      validCount: 0,
      invalidCount: 0,
      totalQty: 0,
      totalAmount: 0,
    };
  }

  const ws = wb.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  if (matrix.length === 0) {
    return {
      ok: false,
      error: 'Excel file bilkul khaali hai.',
      headers: [],
      rows: [],
      fingerprint,
      fileName,
      fileSize,
      validCount: 0,
      invalidCount: 0,
      totalQty: 0,
      totalAmount: 0,
    };
  }

  const headerCheck = validateExcelImportHeaders(matrix[0] || []);
  if (!headerCheck.ok) {
    return {
      ok: false,
      error: headerCheck.error,
      headers: headerCheck.normalized,
      rows: [],
      fingerprint,
      fileName,
      fileSize,
      validCount: 0,
      invalidCount: 0,
      totalQty: 0,
      totalAmount: 0,
    };
  }

  // Index existing inventory by (name + category) for O(1) lookup (fast even for 1000+ rows)
  const existingByKey = new Map<string, InventoryItem[]>();
  const batchesByKey = new Map<string, Set<string>>();
  for (const item of existingInventory) {
    const key = itemMatchKey(item.name, item.category);
    const list = existingByKey.get(key) || [];
    list.push(item);
    existingByKey.set(key, list);
    const bSet = batchesByKey.get(key) || new Set<string>();
    if (item.batch?.trim()) bSet.add(item.batch.trim().toLowerCase());
    batchesByKey.set(key, bSet);
  }

  const rows: ParsedExcelImportRow[] = [];
  let validCount = 0;
  let invalidCount = 0;
  let totalQty = 0;
  let totalAmount = 0;
  let batchSeq = 1;

  for (let i = 1; i < matrix.length; i += 1) {
    const rawRow = matrix[i] || [];
    // Skip completely blank lines
    const hasAnyValue = rawRow
      .slice(0, EXCEL_IMPORT_HEADERS.length)
      .some((cell) => String(cell ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const itemName = String(rawRow[0] ?? '').trim();
    const category = String(rawRow[1] ?? '').trim();
    const unitRaw = String(rawRow[2] ?? '').trim();
    const qtyRaw = rawRow[3];
    const rateRaw = rawRow[4];
    const supplier = String(rawRow[5] ?? '').trim();
    const date = normalizeImportDate(rawRow[6]);
    const billNo = String(rawRow[7] ?? '').trim();

    const errors: string[] = [];
    if (!itemName) errors.push('Item Name khaali hai.');
    if (!category) errors.push('Category khaali hai.');

    const unitCheck = normalizeImportUnit(unitRaw);
    if (unitCheck.error) errors.push(unitCheck.error);

    const qty = parsePositiveNumber(qtyRaw);
    if (!Number.isFinite(qty) || qty <= 0) {
      errors.push('Quantity 0 se bara number hona chahiye.');
    }

    const rate = parsePositiveNumber(rateRaw);
    if (!Number.isFinite(rate) || rate < 0) {
      errors.push('Rate sahi number hona chahiye (0 ya us se bara).');
    }

    if (mode === 'purchase' && !supplier) {
      errors.push('Purchase mode me Supplier likhna zaroori hai.');
    }

    const valid = errors.length === 0;
    const safeQty = Number.isFinite(qty) && qty > 0 ? roundMoney(qty) : 0;
    const safeRate = Number.isFinite(rate) && rate >= 0 ? Math.round(rate * 1_000_000) / 1_000_000 : 0;
    const total = valid ? roundMoney(safeQty * safeRate) : 0;

    let action: ExcelRowAction = 'invalid';
    let existingItemId: string | undefined;
    let existingSku: string | undefined;
    let existingQty: number | undefined;
    let existingRate: number | undefined;
    let existingBatch: string | undefined;
    let suggestedBatch: string | undefined;

    if (valid) {
      const key = itemMatchKey(itemName, category);
      const matches = existingByKey.get(key) || [];
      const bSet = batchesByKey.get(key) || new Set<string>();
      batchesByKey.set(key, bSet);

      if (matches.length === 0) {
        action = 'new_item';
        suggestedBatch = billNo || (mode === 'opening_stock' ? 'Opening' : generateBatchLabel(billNo, date, bSet, batchSeq++));
      } else {
        // Check if any existing batch matches exact rate (tolerance 0.0001)
        const sameRateMatch = matches.find(
          (m) => Math.abs((Number(m.centRmb) || 0) - safeRate) < 0.0001,
        );
        if (sameRateMatch) {
          action = 'merge_existing';
          existingItemId = sameRateMatch.id;
          existingSku = sameRateMatch.sku;
          existingQty = sameRateMatch.inHand;
          existingRate = sameRateMatch.centRmb;
          existingBatch = sameRateMatch.batch;
        } else {
          // Different rate -> keep old batch intact, create NEW batch!
          action = 'new_batch_diff_rate';
          const oldest = matches[0];
          existingItemId = oldest.id;
          existingSku = oldest.sku;
          existingQty = oldest.inHand;
          existingRate = oldest.centRmb;
          existingBatch = oldest.batch;
          suggestedBatch = generateBatchLabel(billNo, date, bSet, batchSeq++);
          bSet.add(suggestedBatch.toLowerCase());
        }
      }

      validCount += 1;
      totalQty = roundMoney(totalQty + safeQty);
      totalAmount = roundMoney(totalAmount + total);
    } else {
      invalidCount += 1;
    }

    rows.push({
      rowNumber: i + 1,
      itemName,
      category,
      unitRaw,
      unit: unitCheck.unit,
      qty: safeQty,
      rate: safeRate,
      total,
      supplier,
      date,
      billNo,
      valid,
      errors,
      action,
      existingItemId,
      existingSku,
      existingQty,
      existingRate,
      existingBatch,
      suggestedBatch,
    });
  }

  return {
    ok: true,
    headers: headerCheck.normalized,
    rows,
    fingerprint,
    fileName,
    fileSize,
    validCount,
    invalidCount,
    totalQty,
    totalAmount,
  };
}

/**
 * Re-evaluates import plan rows and commits valid rows into a copy of ABMSDatabase.
 * Respects:
 * - Opening Stock mode (no purchase, no vendor payable)
 * - Purchase mode (creates Purchase records grouped by Bill No)
 * - Existing item merge choice (if mergeExisting is false, creates a new batch instead of merging)
 * - Auto-creating missing Categories and Suppliers
 * - Monotonic NA-XXX SKU numbering (never reusing deleted SKU numbers)
 */
export function applyExcelImport(params: {
  db: ABMSDatabase;
  parsed: ExcelImportParseResult;
  mode: ExcelImportMode;
  mergeExisting: boolean;
  currentUser: UserAccount;
  prefix?: string;
}): ApplyExcelImportResult {
  const {
    db,
    parsed,
    mode,
    mergeExisting,
    currentUser,
    prefix = NA_GEMS_SKU_PREFIX,
  } = params;

  const validRows = parsed.rows.filter((r) => r.valid);
  if (validRows.length === 0) {
    return {
      ok: false,
      error: 'Koi valid line nahi mili jo import ki ja sake.',
      nextDb: db,
      batch: {} as ExcelImportBatchRecord,
      createdItems: [],
      updatedItems: [],
      createdPurchases: [],
      createdVendors: [],
      summary: {
        importedCount: 0,
        newItemsCount: 0,
        mergedItemsCount: 0,
        newBatchCount: 0,
        skippedInvalidCount: parsed.invalidCount,
        totalQty: 0,
        totalAmount: 0,
      },
    };
  }

  const nowMs = Date.now();
  const importedAt = formatPKTDateTime(new Date(nowMs));
  const batchId = `imp_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;

  const nextInventory = db.inventory.map((it) => ({ ...it }));
  const nextPurchases = [...db.purchases];
  const nextParties = [...db.parties];
  const nextCategories = [...(db.masterData.categories || [])];
  const nextSuppliers = [...(db.masterData.suppliers || [])];

  const catLowerSet = new Set(nextCategories.map((c) => c.trim().toLowerCase()));
  const supLowerSet = new Set(nextSuppliers.map((s) => s.trim().toLowerCase()));
  const vendorLowerSet = new Set(
    nextParties.filter((p) => p.type === 'vendor').map((p) => p.name.trim().toLowerCase()),
  );

  // Track highest SKU number monotonically
  let lastSkuNum = Number(db.masterData.lastSkuNumber) || 0;
  for (const it of nextInventory) {
    const n = extractSkuNumber(it.sku, prefix);
    if (n > lastSkuNum) lastSkuNum = n;
  }
  for (const p of nextPurchases) {
    const n = extractSkuNumber(p.sku, prefix);
    if (n > lastSkuNum) lastSkuNum = n;
  }

  const createdItems: InventoryItem[] = [];
  const updatedItemsMap = new Map<string, InventoryItem>();
  const updatedDeltasMap = new Map<string, ExcelImportInventoryDelta>();
  const createdPurchases: PurchaseRecord[] = [];
  const createdVendors: PartyRecord[] = [];
  const createdCategories: string[] = [];
  const createdSuppliers: string[] = [];

  // Index live inventory for intra-file dedupe & FIFO batches
  const liveByKey = new Map<string, InventoryItem[]>();
  const liveBatchesByKey = new Map<string, Set<string>>();
  for (const it of nextInventory) {
    const key = itemMatchKey(it.name, it.category);
    const arr = liveByKey.get(key) || [];
    arr.push(it);
    liveByKey.set(key, arr);
    const bSet = liveBatchesByKey.get(key) || new Set<string>();
    if (it.batch?.trim()) bSet.add(it.batch.trim().toLowerCase());
    liveBatchesByKey.set(key, bSet);
  }

  let newItemsCount = 0;
  let mergedItemsCount = 0;
  let newBatchCount = 0;
  let totalQty = 0;
  let totalAmount = 0;
  let seq = 1;

  for (const row of validRows) {
    // Auto-create missing category
    if (row.category && !catLowerSet.has(row.category.toLowerCase())) {
      catLowerSet.add(row.category.toLowerCase());
      nextCategories.push(row.category);
      createdCategories.push(row.category);
    }

    // Auto-create missing supplier (and vendor party in purchase mode or if supplier provided)
    if (row.supplier) {
      if (!supLowerSet.has(row.supplier.toLowerCase())) {
        supLowerSet.add(row.supplier.toLowerCase());
        nextSuppliers.push(row.supplier);
        createdSuppliers.push(row.supplier);
      }
      if (mode === 'purchase' && !vendorLowerSet.has(row.supplier.toLowerCase())) {
        vendorLowerSet.add(row.supplier.toLowerCase());
        const newVendor: PartyRecord = {
          id: `vend_${nowMs}_${seq}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'vendor',
          name: row.supplier,
          phone: '',
          city: '',
          openingBalance: 0,
        };
        nextParties.push(newVendor);
        createdVendors.push(newVendor);
      }
    }

    const key = itemMatchKey(row.itemName, row.category);
    const matches = liveByKey.get(key) || [];
    const bSet = liveBatchesByKey.get(key) || new Set<string>();
    liveBatchesByKey.set(key, bSet);

    const exactSameRate = matches.find(
      (m) => Math.abs((Number(m.centRmb) || 0) - row.rate) < 0.0001,
    );

    const shouldMergeIntoExisting =
      Boolean(exactSameRate) &&
      (mergeExisting || !db.inventory.some((orig) => orig.id === exactSameRate!.id));

    let targetItem: InventoryItem;
    const lineNote =
      mode === 'opening_stock'
        ? `Opening Stock | Date: ${row.date}${row.billNo ? ` | Ref: ${row.billNo}` : ''}`
        : `Excel Purchase${row.billNo ? ` | Bill: ${row.billNo}` : ''} | Date: ${row.date}`;

    if (shouldMergeIntoExisting && exactSameRate) {
      // Snapshot original pre-import values once for clean Undo
      if (
        !createdItems.some((c) => c.id === exactSameRate.id) &&
        !updatedDeltasMap.has(exactSameRate.id)
      ) {
        updatedDeltasMap.set(exactSameRate.id, {
          itemId: exactSameRate.id,
          action: 'updated',
          addedQty: row.qty,
          previousInHand: exactSameRate.inHand,
          previousRemarks: exactSameRate.remarks,
          previousUpdatedAt: exactSameRate.updatedAt,
        });
      } else if (updatedDeltasMap.has(exactSameRate.id)) {
        updatedDeltasMap.get(exactSameRate.id)!.addedQty = roundMoney(
          updatedDeltasMap.get(exactSameRate.id)!.addedQty + row.qty,
        );
      }

      exactSameRate.inHand = roundMoney(exactSameRate.inHand + row.qty);
      exactSameRate.updatedAt = row.date;
      if (row.supplier && !exactSameRate.supplier) {
        exactSameRate.supplier = row.supplier;
      }
      if (!exactSameRate.remarks?.includes(lineNote)) {
        exactSameRate.remarks = exactSameRate.remarks
          ? `${exactSameRate.remarks} | ${lineNote}`
          : lineNote;
      }

      targetItem = exactSameRate;
      if (!createdItems.some((c) => c.id === exactSameRate.id)) {
        updatedItemsMap.set(exactSameRate.id, { ...exactSameRate });
        mergedItemsCount += 1;
      }
    } else {
      lastSkuNum += 1;
      const sku = formatNaGemsSku(lastSkuNum, prefix);
      const isDiffRateBatch = matches.length > 0;
      const batchName = isDiffRateBatch
        ? generateBatchLabel(row.billNo, row.date, bSet, seq)
        : row.billNo || (mode === 'opening_stock' ? 'Opening' : generateBatchLabel(row.billNo, row.date, bSet, seq));
      bSet.add(batchName.toLowerCase());

      const newItem: InventoryItem = {
        id: `inv_${nowMs}_${seq}_${Math.random().toString(36).slice(2, 5)}`,
        sku,
        name: row.itemName,
        category: row.category,
        subCategory: '',
        colour: '',
        size: '',
        shape: '',
        oneTp: '',
        unit: row.unit || 'Pcs',
        batch: batchName,
        centRmb: row.rate,
        freight: 0,
        freightMode: 'By Sea',
        inHand: row.qty,
        salePricePkr: mode === 'opening_stock' ? 0 : Math.round(row.rate),
        supplier: row.supplier,
        remarks: isDiffRateBatch
          ? `New Batch (Diff Rate: ${row.rate}) | ${lineNote}`
          : lineNote,
        updatedAt: row.date,
      };

      nextInventory.unshift(newItem);
      createdItems.push(newItem);
      const updatedMatches = [...matches, newItem];
      liveByKey.set(key, updatedMatches);
      targetItem = newItem;

      if (isDiffRateBatch) newBatchCount += 1;
      else newItemsCount += 1;
    }

    if (mode === 'purchase') {
      const purchaseRecord: PurchaseRecord = {
        id: `pur_${nowMs}_${seq}_${Math.random().toString(36).slice(2, 5)}`,
        date: row.date,
        sku: targetItem.sku,
        name: targetItem.name,
        category: targetItem.category,
        subCategory: targetItem.subCategory || '',
        colour: targetItem.colour || '',
        size: targetItem.size || '',
        shape: targetItem.shape || '',
        oneTp: targetItem.oneTp || '',
        unit: targetItem.unit || 'Pcs',
        batch: targetItem.batch || '',
        centRmb: row.rate,
        freight: 0,
        freightMode: 'By Sea',
        rmbRate: db.settings.rmbRate || 1,
        qty: row.qty,
        costPkr: row.rate,
        totalCostPkr: roundMoney(row.total),
        salePricePkr: targetItem.salePricePkr || 0,
        supplier: row.supplier,
        paymentMethod: 'Cash',
        paidAmount: 0,
        remarks: row.billNo
          ? `Bill: ${row.billNo} | Excel Import (${parsed.fileName})`
          : `Excel Import (${parsed.fileName})`,
      };
      nextPurchases.unshift(purchaseRecord);
      createdPurchases.push(purchaseRecord);
    }

    totalQty = roundMoney(totalQty + row.qty);
    totalAmount = roundMoney(totalAmount + row.total);
    seq += 1;
  }

  const batch: ExcelImportBatchRecord = {
    id: batchId,
    kind: 'excel_import_batch',
    mode,
    fileName: parsed.fileName,
    fileSize: parsed.fileSize,
    fileFingerprint: parsed.fingerprint,
    importedAt,
    importedAtMs: nowMs,
    importedBy: currentUser.name,
    importedByEmail: currentUser.email,
    totalRows: parsed.rows.length,
    importedCount: validRows.length,
    newItemsCount,
    mergedItemsCount,
    newBatchCount,
    invalidCount: parsed.invalidCount,
    totalQty,
    totalAmount,
    createdItemIds: createdItems.map((i) => i.id),
    updatedItemDeltas: Array.from(updatedDeltasMap.values()),
    createdPurchaseIds: createdPurchases.map((p) => p.id),
    createdVendorIds: createdVendors.map((v) => v.id),
    createdCategories,
    createdSuppliers,
    undone: false,
  };

  const nextMasterData: MasterDataLists = {
    ...db.masterData,
    categories: nextCategories,
    suppliers: nextSuppliers,
    lastSkuNumber: lastSkuNum,
  };

  const nextDb: ABMSDatabase = {
    ...db,
    masterData: nextMasterData,
    inventory: nextInventory,
    purchases: nextPurchases,
    parties: nextParties,
    excelImportBatches: [batch, ...(db.excelImportBatches || [])],
  };

  return {
    ok: true,
    nextDb,
    batch,
    createdItems,
    updatedItems: Array.from(updatedItemsMap.values()),
    createdPurchases,
    createdVendors,
    summary: {
      importedCount: validRows.length,
      newItemsCount,
      mergedItemsCount,
      newBatchCount,
      skippedInvalidCount: parsed.invalidCount,
      totalQty,
      totalAmount,
    },
  };
}

/** Cleanly undoes a previously executed Excel import batch */
export function undoExcelImportBatch(
  db: ABMSDatabase,
  batchId: string,
): {
  ok: boolean;
  error?: string;
  nextDb: ABMSDatabase;
  deletedItemIds: string[];
  restoredItems: InventoryItem[];
  deletedPurchaseIds: string[];
  updatedBatch?: ExcelImportBatchRecord;
} {
  const batches = db.excelImportBatches || [];
  const target = batches.find((b) => b.id === batchId);
  if (!target) {
    return {
      ok: false,
      error: 'Import batch nahi mila.',
      nextDb: db,
      deletedItemIds: [],
      restoredItems: [],
      deletedPurchaseIds: [],
    };
  }
  if (target.undone) {
    return {
      ok: false,
      error: 'Ye import pehle hi Undo ho chuka hai.',
      nextDb: db,
      deletedItemIds: [],
      restoredItems: [],
      deletedPurchaseIds: [],
    };
  }

  const createdItemIdSet = new Set(target.createdItemIds || []);
  const createdPurIdSet = new Set(target.createdPurchaseIds || []);
  const deltaByItemId = new Map<string, ExcelImportInventoryDelta>();
  for (const d of target.updatedItemDeltas || []) {
    deltaByItemId.set(d.itemId, d);
  }

  const restoredItems: InventoryItem[] = [];
  const nextInventory = db.inventory
    .filter((it) => !createdItemIdSet.has(it.id))
    .map((it) => {
      const delta = deltaByItemId.get(it.id);
      if (!delta) return it;
      const reverted: InventoryItem = {
        ...it,
        inHand:
          typeof delta.previousInHand === 'number'
            ? Math.max(0, roundMoney(delta.previousInHand))
            : Math.max(0, roundMoney(it.inHand - delta.addedQty)),
        remarks: delta.previousRemarks !== undefined ? delta.previousRemarks : it.remarks,
        updatedAt: delta.previousUpdatedAt !== undefined ? delta.previousUpdatedAt : it.updatedAt,
      };
      restoredItems.push(reverted);
      return reverted;
    });

  const nextPurchases = db.purchases.filter((p) => !createdPurIdSet.has(p.id));
  const usedVendorNames = new Set(
    nextPurchases.map((p) => p.supplier.trim().toLowerCase()),
  );
  const createdVendorIdSet = new Set(target.createdVendorIds || []);
  const nextParties = db.parties.filter((p) => {
    if (!createdVendorIdSet.has(p.id)) return true;
    return usedVendorNames.has(p.name.trim().toLowerCase());
  });

  const updatedBatch: ExcelImportBatchRecord = {
    ...target,
    undone: true,
    undoneAt: formatPKTDateTime(),
  };

  const nextDb: ABMSDatabase = {
    ...db,
    inventory: nextInventory,
    purchases: nextPurchases,
    parties: nextParties,
    excelImportBatches: batches.map((b) => (b.id === batchId ? updatedBatch : b)),
  };

  return {
    ok: true,
    nextDb,
    deletedItemIds: Array.from(createdItemIdSet),
    restoredItems,
    deletedPurchaseIds: Array.from(createdPurIdSet),
    updatedBatch,
  };
}
