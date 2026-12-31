import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  getUnauthorizedExcelMessage,
  isAuthorizedExcelUser,
} from './appVersion';
import {
  calcLotTotalCostAuditPkr,
  calcOneTpWeightGrams,
  canDeleteMasterValue,
  canDeleteSubCategory,
  countItemsInSubCategory,
  formatOneTpWeight,
  moveSubCategoryItems,
  restoreDeletedSubCategory,
  softDeleteSubCategory,
} from './calculations';
import {
  EXCEL_IMPORT_HEADERS,
  applyExcelImport,
  buildExcelImportTemplateBuffer,
  parseExcelImportWorkbook,
  undoExcelImportBatch,
} from './excelImport';
import { createInitialDatabase, OWNER_EMAIL } from './seedData';
import { downloadFullSoftwareExcel } from '../services/excelExportService';
import type { InventoryItem, UserAccount } from '../types/abms';

const TEST_OWNER: UserAccount = {
  id: 'u_owner',
  name: 'Owner',
  email: OWNER_EMAIL,
  role: 'Owner',
  active: true,
  allowedScreens: ['dashboard', 'inventory', 'purchase', 'settings'],
  allowedReports: [1, 2, 3],
  permissions: {
    canEdit: true,
    canDelete: true,
    canChat: true,
    canDispatch: true,
    canCreateSaleReturn: true,
  },
};

function makeWorkbookBytes(rows: unknown[][]): Uint8Array {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
}

test('KAAM 1: Excel download authorization is strictly limited to ahmer.iqbal.khan@gmail.com (case-insensitive)', async () => {
  assert.equal(isAuthorizedExcelUser('ahmer.iqbal.khan@gmail.com'), true);
  assert.equal(isAuthorizedExcelUser('Ahmer.Iqbal.Khan@Gmail.com'), true);
  assert.equal(isAuthorizedExcelUser('  AHMER.IQBAL.KHAN@GMAIL.COM  '), true);

  assert.equal(isAuthorizedExcelUser('admin@example.com'), false);
  assert.equal(isAuthorizedExcelUser('manager@example.com'), false);
  assert.equal(isAuthorizedExcelUser('staff@example.com'), false);
  assert.equal(isAuthorizedExcelUser(''), false);
  assert.equal(isAuthorizedExcelUser(null), false);
  assert.equal(isAuthorizedExcelUser(undefined), false);

  assert.equal(getUnauthorizedExcelMessage('en'), 'Aap ko is ki ijazat nahi hai.');
  assert.equal(getUnauthorizedExcelMessage('ur'), 'Aap ko is ki ijazat nahi hai.');

  const db = createInitialDatabase();
  const blocked = await downloadFullSoftwareExcel(db, 'en', 'other.admin@gmail.com');
  assert.equal(blocked.ok, false);
  assert.equal(blocked.error, 'Aap ko is ki ijazat nahi hai.');
});

test('KAAM 3: 1TP auto-calculation works accurately without changing purchase total', () => {
  // Sample purchase: 500 g total weight, 100,000 pieces => 1TP = (500 / 100000) * 1000 = 5 g
  const oneTp = calcOneTpWeightGrams(500, 100000);
  assert.equal(oneTp, 5);
  assert.match(formatOneTpWeight(oneTp), /5(\.0+)?\s*g/i);

  // Another sample: 125 g total weight, 25,000 pieces => 1TP = 5 g
  assert.equal(calcOneTpWeightGrams(125, 25000), 5);

  // Total lot cost audit remains unaffected by 1TP
  const totalLot = calcLotTotalCostAuditPkr({
    cent: 0.05,
    pieces: 100000,
    freightTotal: 200,
    currencyRate: 40,
  });
  // ((0.05 * 100000 + 200) * 40) * 1.01 = 5200 * 40 * 1.01 = 210080
  assert.equal(Math.round(totalLot), 210080);
});

test('KAAM 4: Excel template headers, strict rejection, KG rejection, Opening Stock vs Purchase, merge/new-batch, fingerprint, Undo, and 500+ rows', () => {
  // 1. Template generates exact 8 headers
  const tplBytes = buildExcelImportTemplateBuffer();
  const tplWb = XLSX.read(tplBytes, { type: 'array' });
  const tplRows = XLSX.utils.sheet_to_json<unknown[]>(tplWb.Sheets[tplWb.SheetNames[0]], { header: 1 });
  assert.deepEqual(tplRows[0], [...EXCEL_IMPORT_HEADERS]);

  // 2. Wrong/missing/extra headers are rejected
  const badBytes = makeWorkbookBytes([
    ['Item Name', 'Category', 'Qty', 'Rate'],
    ['Ruby', 'Natural', 10, 50],
  ]);
  const badParsed = parseExcelImportWorkbook({
    bytes: badBytes,
    fileName: 'bad.xlsx',
    fileSize: badBytes.length,
    existingInventory: [],
    mode: 'opening_stock',
  });
  assert.equal(badParsed.ok, false);
  assert.match(badParsed.error || '', /Missing|format/i);

  // 3. Opening Stock mode: Supplier & Bill No optional, KG rejected, invalid rows flagged, no purchase created
  const baseDb = createInitialDatabase();
  const sampleBytes = makeWorkbookBytes([
    [...EXCEL_IMPORT_HEADERS],
    ['Test Ruby Oval', 'New Auto Cat', 'Pcs', 100, 25, '', '01.12.2026', ''],
    ['Bad KG Item', 'Natural', 'KG', 5, 100, '', '01.12.2026', ''],
    ['Test Sapphire', 'Sapphire', 'Gram', 50, 10, 'New Vendor X', '01.12.2026', 'REF-01'],
  ]);
  const parsedOpening = parseExcelImportWorkbook({
    bytes: sampleBytes,
    fileName: 'opening.xlsx',
    fileSize: sampleBytes.length,
    existingInventory: baseDb.inventory,
    mode: 'opening_stock',
  });
  assert.equal(parsedOpening.ok, true);
  assert.equal(parsedOpening.validCount, 2);
  assert.equal(parsedOpening.invalidCount, 1);
  assert.equal(parsedOpening.totalQty, 150);
  assert.equal(parsedOpening.totalAmount, 3000);
  assert.match(parsedOpening.rows[1].errors.join(' '), /KG/);

  const appliedOpening = applyExcelImport({
    db: baseDb,
    parsed: parsedOpening,
    mode: 'opening_stock',
    mergeExisting: true,
    currentUser: TEST_OWNER,
  });
  assert.equal(appliedOpening.ok, true);
  assert.equal(appliedOpening.createdPurchases.length, 0); // ZERO purchases in Opening Stock mode!
  assert.equal(appliedOpening.createdItems.length, 2);
  assert.ok(appliedOpening.nextDb.masterData.categories.includes('New Auto Cat'));
  assert.ok(appliedOpening.nextDb.masterData.suppliers.includes('New Vendor X'));
  assert.equal(
    appliedOpening.nextDb.excelImportBatches?.[0].fileFingerprint,
    parsedOpening.fingerprint,
  );

  // 4. Same item + same rate triggers merge_existing; same item + different rate creates new_batch_diff_rate
  const reImportBytes = makeWorkbookBytes([
    [...EXCEL_IMPORT_HEADERS],
    ['Test Ruby Oval', 'New Auto Cat', 'Pcs', 25, 25, '', '02.12.2026', ''],
    ['Test Ruby Oval', 'New Auto Cat', 'Pcs', 40, 30, '', '02.12.2026', 'BILL-99'],
  ]);
  const parsedRe = parseExcelImportWorkbook({
    bytes: reImportBytes,
    fileName: 'reimport.xlsx',
    fileSize: reImportBytes.length,
    existingInventory: appliedOpening.nextDb.inventory,
    mode: 'opening_stock',
  });
  assert.equal(parsedRe.rows[0].action, 'merge_existing');
  assert.equal(parsedRe.rows[1].action, 'new_batch_diff_rate');

  const appliedRe = applyExcelImport({
    db: appliedOpening.nextDb,
    parsed: parsedRe,
    mode: 'opening_stock',
    mergeExisting: true,
    currentUser: TEST_OWNER,
  });
  const rubySameRate = appliedRe.nextDb.inventory.find(
    (i) => i.name === 'Test Ruby Oval' && i.centRmb === 25,
  );
  const rubyDiffRate = appliedRe.nextDb.inventory.find(
    (i) => i.name === 'Test Ruby Oval' && i.centRmb === 30,
  );
  assert.equal(rubySameRate?.inHand, 125); // 100 + 25 merged
  assert.equal(rubyDiffRate?.inHand, 40); // preserved in new batch
  assert.notEqual(rubySameRate?.batch, rubyDiffRate?.batch);

  // 5. Undo reverts both merged qty and created new batch cleanly
  const undoneRe = undoExcelImportBatch(appliedRe.nextDb, appliedRe.batch.id);
  assert.equal(undoneRe.ok, true);
  assert.equal(
    undoneRe.nextDb.inventory.find((i) => i.name === 'Test Ruby Oval' && i.centRmb === 25)?.inHand,
    100,
  );
  assert.equal(
    undoneRe.nextDb.inventory.find((i) => i.name === 'Test Ruby Oval' && i.centRmb === 30),
    undefined,
  );
  assert.equal(undoneRe.updatedBatch?.undone, true);

  // 6. Purchase mode creates Purchase records & auto-creates vendor party
  const purBytes = makeWorkbookBytes([
    [...EXCEL_IMPORT_HEADERS],
    ['Purchase Stone A', 'CZ', 'Pcs', 200, 10, 'China Gem Co', '03.12.2026', 'B-501'],
    ['Purchase Stone B', 'CZ', 'Gram', 20, 50, 'China Gem Co', '03.12.2026', 'B-501'],
  ]);
  const parsedPur = parseExcelImportWorkbook({
    bytes: purBytes,
    fileName: 'pur.xlsx',
    fileSize: purBytes.length,
    existingInventory: baseDb.inventory,
    mode: 'purchase',
  });
  const appliedPur = applyExcelImport({
    db: baseDb,
    parsed: parsedPur,
    mode: 'purchase',
    mergeExisting: false,
    currentUser: TEST_OWNER,
  });
  assert.equal(appliedPur.createdPurchases.length, 2);
  assert.equal(appliedPur.createdVendors.length, 1);
  assert.equal(appliedPur.createdVendors[0].name, 'China Gem Co');
  assert.match(appliedPur.createdPurchases[0].remarks, /Bill: B-501/);

  // 7. Handles 520 rows quickly without lag
  const bulkRows: unknown[][] = [[...EXCEL_IMPORT_HEADERS]];
  for (let i = 1; i <= 520; i += 1) {
    bulkRows.push([`Bulk Gem ${i}`, 'BulkCat', i % 2 === 0 ? 'Pcs' : 'Gram', 10, 5, '', '04.12.2026', '']);
  }
  const bulkBytes = makeWorkbookBytes(bulkRows);
  const startMs = Date.now();
  const bulkParsed = parseExcelImportWorkbook({
    bytes: bulkBytes,
    fileName: 'bulk520.xlsx',
    fileSize: bulkBytes.length,
    existingInventory: [],
    mode: 'opening_stock',
  });
  const bulkApplied = applyExcelImport({
    db: baseDb,
    parsed: bulkParsed,
    mode: 'opening_stock',
    mergeExisting: false,
    currentUser: TEST_OWNER,
  });
  const elapsedMs = Date.now() - startMs;
  assert.equal(bulkParsed.validCount, 520);
  assert.equal(bulkApplied.createdItems.length, 520);
  assert.ok(elapsedMs < 5000, `520-row import took too long: ${elapsedMs}ms`);
});

test('KAAM 5: Scoped Sub-Category delete guard, move-items preserving qty/rate/code, soft-delete trash & restore, and Master Data guards', () => {
  const db = createInitialDatabase();
  const subRubyCut = { id: 'sub_r1', name: 'Cut', category: 'Ruby' };
  const subRubyRaw = { id: 'sub_r2', name: 'Raw', category: 'Ruby' };
  const subCzCut = { id: 'sub_c1', name: 'Cut', category: 'CZ' }; // same name, DIFFERENT parent!

  const master = {
    ...db.masterData,
    categories: ['Ruby', 'CZ'],
    subCategories: [subRubyCut, subRubyRaw, subCzCut],
    suppliers: ['Main Vendor', 'Unused Vendor'],
  };

  const item1: InventoryItem = {
    id: 'it_1',
    sku: 'NA-001',
    name: 'Ruby Stone 1',
    category: 'Ruby',
    subCategory: 'Cut',
    colour: 'Red',
    size: '4mm',
    shape: 'Oval',
    oneTp: '',
    unit: 'Pcs',
    batch: 'A1',
    centRmb: 12.5,
    freight: 0,
    freightMode: 'By Sea',
    inHand: 75,
    salePricePkr: 500,
    supplier: 'Main Vendor',
    remarks: '',
    updatedAt: '01.12.2026',
  };

  const inv = [item1];

  // Strictly scoped count: CZ -> Cut has 0 items, Ruby -> Cut has 1 item
  assert.equal(countItemsInSubCategory('Ruby', 'Cut', inv), 1);
  assert.equal(countItemsInSubCategory('CZ', 'Cut', inv), 0);

  // Blocked delete for Ruby -> Cut; allowed for CZ -> Cut
  const checkRuby = canDeleteSubCategory(subRubyCut, inv, []);
  assert.equal(checkRuby.ok, false);
  assert.equal(checkRuby.itemCount, 1);
  assert.match(checkRuby.reason || '', /1 item/);

  const checkCz = canDeleteSubCategory(subCzCut, inv, []);
  assert.equal(checkCz.ok, true);

  // Move items from Ruby -> Cut to Ruby -> Raw preserves qty, rate, sku!
  const moved = moveSubCategoryItems(inv, 'Ruby', 'Cut', 'Raw');
  assert.equal(moved.movedItems.length, 1);
  assert.equal(moved.nextInventory[0].subCategory, 'Raw');
  assert.equal(moved.nextInventory[0].inHand, 75);
  assert.equal(moved.nextInventory[0].centRmb, 12.5);
  assert.equal(moved.nextInventory[0].sku, 'NA-001');

  // Now Ruby -> Cut is empty and can be soft-deleted WITHOUT affecting CZ -> Cut!
  assert.equal(canDeleteSubCategory(subRubyCut, moved.nextInventory, []).ok, true);
  const afterDelete = softDeleteSubCategory(master, 'sub_r1', '31.12.2026 10:00 PKT', 'Owner');
  assert.equal(afterDelete.subCategories.some((s) => s.id === 'sub_r1'), false);
  assert.equal(afterDelete.subCategories.some((s) => s.id === 'sub_c1'), true); // CZ -> Cut untouched!
  assert.equal(afterDelete.deletedSubCategories?.length, 1);

  // Restore puts Ruby -> Cut back under Ruby
  const restored = restoreDeletedSubCategory(afterDelete, 'sub_r1');
  assert.equal(restored.ok, true);
  assert.equal(
    restored.nextMasterData.subCategories.some((s) => s.id === 'sub_r1' && s.category === 'Ruby'),
    true,
  );
  assert.equal(restored.nextMasterData.deletedSubCategories?.length, 0);

  // Supplier delete guard blocks used supplier, allows unused supplier
  assert.equal(canDeleteMasterValue('suppliers', 'Main Vendor', master, inv, []).ok, false);
  assert.equal(canDeleteMasterValue('suppliers', 'Unused Vendor', master, inv, []).ok, true);
});
