import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { buildFullSoftwareWorkbookBuffer, FULL_WORKBOOK_SHEET_ORDER } from './excelExportService';
import { createInitialDatabase } from '../utils/seedData';

test('Aqsa_Inventory_Full_Software.xlsx generates all sheets in exact order with live formulas and excludes online secrets', async () => {
  const db = createInitialDatabase();
  db.onlineState.active = true;
  db.onlineState.platforms.daraz.storeName = 'SecretDarazStore';
  db.onlineState.platforms.daraz.fields = {
    appKey: 'SECRET_DARAZ_KEY_999',
    appSecret: 'SECRET_DARAZ_APP_SECRET_888',
    accessToken: 'SECRET_ACCESS_TOKEN_777',
  };
  db.onlineState.orders.push({
    id: 'ord_secret_1',
    platform: 'daraz',
    orderId: 'DRZ-999111',
    date: '15.12.2026',
    customerName: 'Secret Online Buyer',
    city: 'Lahore',
    itemDetail: 'Secret Online Item',
    amount: 5500,
    status: 'Pending',
  });
  db.carryInvoices = [
    {
      id: 'ci_test_1',
      invoiceNo: 'CI-1001',
      date: '20.12.2026',
      customerName: 'Test Carry Customer',
      boxCount: 3,
      via: 'By Air',
      totalWeightKg: 12.5,
      ratePerKg: 1200,
      amount: 15000,
      note: 'Fragile',
      createdAt: '20.12.2026 10:00 PKT',
      createdAtMs: 1766206800000,
      createdBy: 'Owner',
      createdByEmail: 'ahmer.iqbal.khan@gmail.com',
    },
  ];

  const buffer = await buildFullSoftwareWorkbookBuffer(db);
  const wb = XLSX.read(buffer, { type: 'array' });

  assert.deepEqual(wb.SheetNames, [...FULL_WORKBOOK_SHEET_ORDER]);

  // Verify live formulas exist on key sheets
  assert.equal(wb.Sheets['Dashboard']['B3'].f, 'SUM(Sale!L4:L503)');
  assert.equal(wb.Sheets['Sale']['H4'].f, 'IF(OR(F4="",G4=""),0,F4*G4)');
  assert.equal(wb.Sheets['Sale']['A4'].v, 'NA-1215');
  assert.equal(wb.Sheets['Invoice_Print']['F3'].v, 'NA-1215');
  assert.match(wb.Sheets['Invoice_Print']['B6'].f || '', /VLOOKUP\(\$F\$3,Sale!\$A\$4:\$N\$503/);
  assert.equal(wb.Sheets['Purchase']['P2'].v, 'Audit Cost / Gram (PKR)');
  assert.equal(wb.Sheets['Purchase']['P4']?.f, undefined);
  assert.equal(wb.Sheets['Inventory']['P2'].v, 'Audit Cost / Gram (PKR)');
  assert.equal(wb.Sheets['Inventory']['P4']?.f, undefined);
  assert.equal(wb.Sheets['Inventory']['O4'].f, 'IF(N4="",0,N4*K4)');
  assert.equal(wb.Sheets['Inventory']['O503'].f, 'IF(N503="",0,N503*K503)');
  assert.match(wb.Sheets['Shipments']['L4'].f || '', /"Paid"/);
  assert.match(wb.Sheets['Vendors']['E4'].f || '', /SUMIF\(Purchase!/);
  assert.match(wb.Sheets['Customers']['E4'].f || '', /SUMIF\(Sale!/);
  assert.match(wb.Sheets['Customers']['F4'].f || '', /'Received Payment'!/);
  assert.equal(wb.Sheets['Carry Invoice']['A4'].v, 'CI-1001');
  assert.equal(wb.Sheets['Carry Invoice']['O4'].v, 15000);
  assert.equal(wb.Sheets['Carry Invoice']['J2'].v, 'No. of Box / Ball (Packets)');
  assert.ok(wb.Sheets['Aaj ka Hisab']);
  assert.ok(wb.Sheets['Opening Balance']);
  assert.ok(wb.Sheets['Bank Accounts']);
  assert.ok(wb.Sheets['Easypaisa Accounts']);
  assert.ok(wb.Sheets['JazzCash Accounts']);
  assert.equal(String(wb.Sheets['Carry Invoice']['J2'].v).toLowerCase().includes('bale'), false);

  // Verify named range RMB_Rate and Print_Area
  const names = (wb.Workbook?.Names || []).map((n) => n.Name);
  assert.ok(names.includes('RMB_Rate'));
  assert.ok(names.includes('_xlnm.Print_Area'));

  // Verify OOXML features & zero online data/secrets in ZIP
  const zip = await JSZip.loadAsync(buffer);
  const saleXml = await zip.file('xl/worksheets/sheet2.xml')!.async('string');
  assert.match(saleXml, /<dataValidations/);
  assert.match(saleXml, /<conditionalFormatting/);
  assert.match(saleXml, /state="frozen"/);

  const invPrintXml = await zip.file('xl/worksheets/sheet3.xml')!.async('string');
  assert.match(invPrintXml, /paperSize="9"/);

  // Ensure NO online orders or API keys appear anywhere in the workbook XML
  for (const fileName of Object.keys(zip.files)) {
    if (!fileName.endsWith('.xml')) continue;
    const content = await zip.file(fileName)!.async('string');
    assert.equal(content.includes('SECRET_DARAZ_KEY_999'), false);
    assert.equal(content.includes('SECRET_DARAZ_APP_SECRET_888'), false);
    assert.equal(content.includes('DRZ-999111'), false);
    assert.equal(content.includes('SecretDarazStore'), false);
  }
});
