import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import {
  buildFullSoftwareWorkbookBuffer,
  FULL_WORKBOOK_SHEET_ORDER,
  sanitizeDbForExcelExport,
} from './excelExportService';
import {
  createEmptyWorkspaceDatabase,
  createInitialDatabase,
  OWNER_EMAIL,
} from '../utils/seedData';
import { buildOneTimeResetNa1215 } from '../utils/oneTimeReset';

test('Aqsa_Inventory_Full_Software.xlsx generates all 28 sheets with live formulas, Sale_Return red total, auto 1TP, Shipment_Parties SUMIF, Carry Invoice formulas, and excludes online secrets', async () => {
  const db = buildOneTimeResetNa1215(createInitialDatabase());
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
      shipmentNumber: 'BA-20-12-2026-001',
      date: '20.12.2026',
      customerName: 'Test Carry Customer',
      boxCount: 3,
      via: 'By Air',
      totalWeightKg: 12.5,
      ratePerKg: 1200,
      subTotal: 15000,
      cargoFreightCharges: 500,
      amount: 15500,
      note: 'Fragile',
      createdAt: '20.12.2026 10:00 PKT',
      createdAtMs: 1766206800000,
      createdBy: 'Owner',
      createdByEmail: OWNER_EMAIL,
    },
  ];
  db.shipments = [
    {
      id: 'sh_test_1',
      shipmentNumber: 'BA-20-12-2026-001',
      date: '20.12.2026',
      mode: 'By Air',
      box: 3,
      weight: 70,
      days: 5,
      detail: 'Test shipment',
      supplier: 'Test Carrier',
      rate: 900,
      amount: 63000,
      paid: 0,
      parties: [
        {
          id: 'sp_1',
          partyName: 'Km',
          totalBox: 1,
          totalWeightKg: 30,
          totalAmount: 0,
          items: [{ id: 'si_1', detail: 'Box 1', box: 1, weightKg: 30, qty: 30, rate: 0, amount: 0 }],
        },
        {
          id: 'sp_2',
          partyName: 'Aazam Bhai',
          totalBox: 2,
          totalWeightKg: 40,
          totalAmount: 0,
          items: [{ id: 'si_2', detail: 'Box 2', box: 2, weightKg: 40, qty: 40, rate: 0, amount: 0 }],
        },
      ],
    },
  ];

  const buffer = await buildFullSoftwareWorkbookBuffer(db, 'en', OWNER_EMAIL);
  const wb = XLSX.read(buffer, { type: 'array' });

  assert.deepEqual(wb.SheetNames, [...FULL_WORKBOOK_SHEET_ORDER]);

  // Dashboard live formulas
  assert.equal(wb.Sheets['Dashboard']['B3'].f, 'SUM(Sale!L4:L503)');
  assert.equal(wb.Sheets['Dashboard']['B11'].f, 'Sale_Return!L3');
  assert.equal(wb.Sheets['Dashboard']['B12'].f, "'Carry Invoice'!O3");

  // Sale & Invoice_Print (with dynamic Settings header + NA-1215 + Return Credit)
  assert.equal(wb.Sheets['Sale']['H4'].f, 'IF(OR(F4="",G4=""),0,F4*G4)');
  assert.equal(wb.Sheets['Sale']['J4'].f, 'IF(A4="",0,H4+I4)');
  assert.match(wb.Sheets['Sale']['L4'].f || '', /SUMIF\(Sale_Return!/);
  assert.equal(wb.Sheets['Sale']['A4'].v, 'NA-1215');
  assert.equal(wb.Sheets['Invoice_Print']['F3'].v, 'NA-1215');
  assert.match(wb.Sheets['Invoice_Print']['A2'].f || '', /Settings!B3/);
  assert.match(wb.Sheets['Invoice_Print']['B6'].f || '', /VLOOKUP\(\$F\$3,Sale!\$A\$4:\$Q\$503/);
  assert.match(wb.Sheets['Invoice_Print']['E18'].f || '', /SUMIF\(Sale_Return!/);

  // Purchase live formulas: Audit Cost / Gram (Col P) & Auto 1TP (Col Y = Total Weight / Total Pcs * 1000)
  assert.equal(wb.Sheets['Purchase']['P2'].v, 'Audit Cost / Gram (PKR)');
  assert.match(wb.Sheets['Purchase']['P4'].f || '', /RMB_Rate\/X4\)\*1\.01/);
  assert.equal(wb.Sheets['Purchase']['Y2'].v, 'Auto 1TP (1000 pcs g)');
  assert.equal(wb.Sheets['Purchase']['Y4'].f, 'IF(OR(W4="",W4=0,X4="",X4=0),0,(X4/W4)*1000)');

  // Inventory live formulas
  assert.equal(wb.Sheets['Inventory']['O4'].f, 'IF(N4="",0,N4*K4)');
  assert.equal(wb.Sheets['Inventory']['S4'].f, 'IF(N4="",0,N4*R4)');
  assert.equal(wb.Sheets['Inventory']['U4'].f, 'IF(OR(Q4="",Q4=0,T4="",T4=0),0,(T4/Q4)*1000)');

  // Shipments & Shipment_Parties SUMIF auto-totals + Carrier Rate ONLY
  assert.equal(wb.Sheets['Shipments']['A4'].v, 'BA-20-12-2026-001');
  assert.match(wb.Sheets['Shipments']['D4'].f || '', /SUMIF\(Shipment_Parties!/);
  assert.match(wb.Sheets['Shipments']['E4'].f || '', /SUMIF\(Shipment_Parties!/);
  assert.equal(wb.Sheets['Shipments']['J4'].f, 'IF(A4="",0,E4*I4)');
  assert.match(wb.Sheets['Shipments']['M4'].f || '', /"Paid"/);
  assert.equal(wb.Sheets['Shipment_Parties']['C4'].v, 1);
  assert.equal(wb.Sheets['Shipment_Parties']['D4'].v, 30);
  assert.equal(wb.Sheets['Shipment_Parties']['C5'].v, 2);
  assert.equal(wb.Sheets['Shipment_Parties']['D5'].v, 40);

  // Sale_Return with exact NA-1215 TCS return & live Courier + Total Amount formula
  assert.equal(wb.Sheets['Sale_Return']['A4'].v, 'SR-1001');
  assert.equal(wb.Sheets['Sale_Return']['B4'].v, 'NA-1215');
  assert.equal(wb.Sheets['Sale_Return']['H4'].v, 0.5137);
  assert.equal(wb.Sheets['Sale_Return']['J4'].f, 'IF(OR(H4="",I4=""),0,H4*I4)');
  assert.equal(wb.Sheets['Sale_Return']['L4'].f, 'IF(A4="",0,J4+K4)');
  assert.equal(wb.Sheets['Sale_Return']['L2'].v, 'Total Amount (RED)');

  // Vendors & Customers cross-sheet SUMIFs (Customers includes Return Credit!)
  assert.match(wb.Sheets['Vendors']['E4'].f || '', /SUMIF\(Purchase!/);
  assert.match(wb.Sheets['Customers']['E4'].f || '', /SUMIF\(Sale!/);
  assert.match(wb.Sheets['Customers']['F4'].f || '', /'Received Payment'!/);
  assert.match(wb.Sheets['Customers']['G4'].f || '', /SUMIF\(Sale_Return!/);
  assert.equal(wb.Sheets['Customers']['H4'].f, 'IF(A4="",0,D4+E4-F4-G4)');

  // Carry Invoice live formulas: Sub Total = KG * Party Rate, Total Amount = Sub Total + Freight
  assert.equal(wb.Sheets['Carry Invoice']['A4'].v, 'CI-1001');
  assert.equal(wb.Sheets['Carry Invoice']['M4'].f, 'IF(OR(K4="",L4=""),0,K4*L4)');
  assert.equal(wb.Sheets['Carry Invoice']['O4'].f, 'IF(A4="",0,M4+N4)');
  assert.equal(wb.Sheets['Carry Invoice']['J2'].v, 'No. of Box / Ball (Packets)');
  assert.equal(String(wb.Sheets['Carry Invoice']['J2'].v).toLowerCase().includes('bale'), false);

  // Accounts sheets present
  assert.ok(wb.Sheets['Aaj ka Hisab']);
  assert.ok(wb.Sheets['Opening Balance']);
  assert.ok(wb.Sheets['Bank Accounts']);
  assert.ok(wb.Sheets['Easypaisa Accounts']);
  assert.ok(wb.Sheets['JazzCash Accounts']);

  // Named ranges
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

  const saleReturnXml = await zip.file('xl/worksheets/sheet8.xml')!.async('string');
  assert.match(saleReturnXml, /s="7"/); // Red highlight style applied to Total Amount
  assert.match(saleReturnXml, /<conditionalFormatting/);

  const carryInvXml = await zip.file('xl/worksheets/sheet23.xml')!.async('string');
  assert.match(carryInvXml, /<dataValidations/);
  assert.match(carryInvXml, /state="frozen"/);

  for (const fileName of Object.keys(zip.files)) {
    if (!fileName.endsWith('.xml')) continue;
    const content = await zip.file(fileName)!.async('string');
    assert.equal(content.includes('SECRET_DARAZ_KEY_999'), false);
    assert.equal(content.includes('SECRET_DARAZ_APP_SECRET_888'), false);
    assert.equal(content.includes('DRZ-999111'), false);
    assert.equal(content.includes('SecretDarazStore'), false);
  }
});

test('Non-owner Excel workbook is completely blank of Owner data while preserving Size/Colour/Shape and all formulas', async () => {
  const ownerDb = buildOneTimeResetNa1215(createInitialDatabase());
  const otherEmail = 'new.user@example.com';

  // Even if Owner db were passed in, sanitizeDbForExcelExport strips all Owner data for non-owners
  const sanitized = sanitizeDbForExcelExport(ownerDb, otherEmail);
  assert.equal(sanitized.sales.length, 0);
  assert.equal(sanitized.saleReturns.length, 0);
  assert.equal(sanitized.inventory.length, 0);
  assert.equal(sanitized.parties.length, 0);
  assert.equal(sanitized.settings.companyName, '');

  const blankDb = createEmptyWorkspaceDatabase(otherEmail, 'New User');
  const buffer = await buildFullSoftwareWorkbookBuffer(blankDb, 'en', otherEmail);
  const wb = XLSX.read(buffer, { type: 'array' });

  // Preserves all 28 sheets + Size, Colour, Shape master lists
  assert.deepEqual(wb.SheetNames, [...FULL_WORKBOOK_SHEET_ORDER]);
  assert.ok(wb.Sheets['Master_Data']['B3']?.v); // Colour
  assert.ok(wb.Sheets['Master_Data']['C3']?.v); // Size
  assert.ok(wb.Sheets['Master_Data']['D3']?.v); // Shape

  // Still has live formulas
  assert.equal(wb.Sheets['Purchase']['Y4'].f, 'IF(OR(W4="",W4=0,X4="",X4=0),0,(X4/W4)*1000)');
  assert.equal(wb.Sheets['Sale_Return']['L4'].f, 'IF(A4="",0,J4+K4)');
  assert.equal(wb.Sheets['Carry Invoice']['M4'].f, 'IF(OR(K4="",L4=""),0,K4*L4)');

  // Zero Owner company info, invoices, payment details, or customer names anywhere in XML
  const zip = await JSZip.loadAsync(buffer);
  for (const fileName of Object.keys(zip.files)) {
    if (!fileName.endsWith('.xml')) continue;
    const content = await zip.file(fileName)!.async('string');
    assert.equal(content.includes('NA-1215'), false, `Found NA-1215 in ${fileName}`);
    assert.equal(content.includes('Sajid Bhai'), false, `Found Sajid Bhai in ${fileName}`);
    assert.equal(content.includes('03320001602'), false, `Found owner phone in ${fileName}`);
    assert.equal(content.includes('PK54MEZN0016020109874519'), false, `Found owner IBAN in ${fileName}`);
    assert.equal(content.includes('ahmer.iqbal.khan@gmail.com'), false, `Found owner email in ${fileName}`);
    assert.equal(content.includes('N. A Gem'), false, `Found owner company name in ${fileName}`);
  }
});
