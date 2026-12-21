import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildEmergencyBackupZip,
  buildMimeMessageWithZip,
  executeEmergencyBackupAndReset,
  formatEmergencyBackupFilename,
} from './emergencyBackupService';
import { generateNextCarryShipmentNo } from '../utils/calculations';
import { createInitialDatabase } from '../utils/seedData';
import type { UserAccount } from '../types/abms';

const TEST_USER: UserAccount = {
  id: 'usr_test_owner',
  name: 'Ahmer Iqbal',
  email: 'ahmer.iqbal.khan@gmail.com',
  role: 'Owner',
  active: true,
  locked: true,
  allowedScreens: ['dashboard', 'settings'],
  allowedReports: [1],
  permissions: {
    canEdit: true,
    canDelete: true,
    canChat: true,
    canDispatch: true,
    canCreateSaleReturn: true,
  },
};

test('formatEmergencyBackupFilename creates expected <Company>-Backup-YYYY-MM-DD-H(AM|PM).zip format', () => {
  const dtMorning = new Date(2026, 11, 20, 9, 15, 0);
  const dtEvening = new Date(2026, 4, 3, 15, 45, 0);
  assert.equal(formatEmergencyBackupFilename("N. A Gem's", dtMorning), 'N-Backup-2026-12-20-9AM.zip');
  assert.equal(formatEmergencyBackupFilename('Aqsa Traders', dtEvening), 'Aqsa-Backup-2026-05-03-3PM.zip');
  assert.equal(formatEmergencyBackupFilename('', new Date(2026, 0, 1, 0, 5, 0)), 'Company-Backup-2026-01-01-12AM.zip');
});

test('buildEmergencyBackupZip creates valid ZIP containing Excel workbook, restorable JSON snapshot, and README', async () => {
  const db = createInitialDatabase();
  db.settings.companyName = 'Aqsa Gems';
  const archive = await buildEmergencyBackupZip({
    db,
    currentUser: TEST_USER,
    theme: 'dark',
    language: 'ur',
    now: new Date(2026, 11, 20, 14, 30, 0),
  });

  assert.equal(archive.filename, 'Aqsa-Backup-2026-12-20-2PM.zip');
  assert.ok(archive.sizeBytes > 100);

  const zip = await JSZip.loadAsync(archive.zipBytes);
  const names = Object.keys(zip.files);
  assert.ok(names.includes('Aqsa-Backup-2026-12-20-2PM.xlsx'));
  assert.ok(names.includes('Aqsa-Backup-2026-12-20-2PM.json'));
  assert.ok(names.includes('README.txt'));

  const jsonText = await zip.file('Aqsa-Backup-2026-12-20-2PM.json')!.async('string');
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed.companyName, 'Aqsa Gems');
  assert.equal(parsed.theme, 'dark');
  assert.equal(parsed.language, 'ur');
  assert.equal(parsed.database.settings.companyName, 'Aqsa Gems');
  assert.equal(parsed.triggeredByEmail, TEST_USER.email);
});

test('buildMimeMessageWithZip creates RFC-2822 multipart/mixed message with zip attachment', () => {
  const raw = buildMimeMessageWithZip({
    toEmail: 'user@example.com',
    companyName: 'Aqsa Gems',
    triggeredByName: 'Owner',
    triggeredByEmail: 'user@example.com',
    triggeredByRole: 'Owner',
    displayDateTime: '20.12.2026 2:30 PM',
    filename: 'Aqsa-Backup-2026-12-20-2PM.zip',
    zipBytes: new Uint8Array([80, 75, 3, 4, 1, 2, 3, 4]),
  });
  assert.ok(raw.includes('To: user@example.com'));
  assert.ok(raw.includes('Content-Type: multipart/mixed;'));
  assert.ok(raw.includes('filename="Aqsa-Backup-2026-12-20-2PM.zip"'));
  assert.ok(raw.includes('Content-Type: application/zip;'));
});

test('executeEmergencyBackupAndReset NEVER resets data when ZIP creation fails', async () => {
  const db = createInitialDatabase();
  let resetCalled = false;

  const result = await executeEmergencyBackupAndReset({
    db,
    currentUser: TEST_USER,
    theme: 'light',
    language: 'en',
    getAccessToken: async () => 'fake-token',
    buildZipImpl: async () => {
      throw new Error('Disk full');
    },
    onResetAll: async () => {
      resetCalled = true;
    },
  });

  assert.equal(result.ok, false);
  assert.equal(resetCalled, false);
});

test('executeEmergencyBackupAndReset NEVER resets data when Gmail returns HTTP 500 or missing messageId', async () => {
  const db = createInitialDatabase();
  let resetCalled = false;

  const fail500 = await executeEmergencyBackupAndReset({
    db,
    currentUser: TEST_USER,
    theme: 'light',
    language: 'en',
    getAccessToken: async () => 'fake-token',
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: { message: 'Temporary server error' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    onResetAll: async () => {
      resetCalled = true;
    },
  });
  assert.equal(fail500.ok, false);
  assert.equal(resetCalled, false);
  assert.ok(fail500.archive);

  const missingId = await executeEmergencyBackupAndReset({
    db,
    currentUser: TEST_USER,
    theme: 'light',
    language: 'en',
    getAccessToken: async () => 'fake-token',
    fetchImpl: async () =>
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    onResetAll: async () => {
      resetCalled = true;
    },
  });
  assert.equal(missingId.ok, false);
  assert.equal(resetCalled, false);
});

test('executeEmergencyBackupAndReset calls onResetAll ONLY after Gmail confirms HTTP 200 with messageId', async () => {
  const db = createInitialDatabase();
  const order: string[] = [];

  const result = await executeEmergencyBackupAndReset({
    db,
    currentUser: TEST_USER,
    theme: 'light',
    language: 'en',
    getAccessToken: async () => 'valid-token',
    fetchImpl: async () => {
      order.push('gmail_confirmed');
      return new Response(JSON.stringify({ id: 'msg_confirmed_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
    onResetAll: async () => {
      order.push('reset_executed');
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.messageId, 'msg_confirmed_123');
  assert.deepEqual(order, ['gmail_confirmed', 'reset_executed']);
});

test('generateNextCarryShipmentNo increments SHP-YYYY-NNNNN sequentially', () => {
  const next1 = generateNextCarryShipmentNo([], 2026);
  assert.equal(next1, 'SHP-2026-00001');
  const next2 = generateNextCarryShipmentNo(
    [
      {
        id: 'c1',
        invoiceNo: 'CI-1001',
        shipmentNumber: 'SHP-2026-00147',
        date: '20.12.2026',
        customerName: 'Ahmed Traders',
        boxCount: 2,
        via: 'By Sea',
        totalWeightKg: 10,
        ratePerKg: 500,
        amount: 5000,
        note: '',
        createdAt: '',
        createdAtMs: 0,
        createdBy: 'Owner',
        createdByEmail: '',
      },
    ],
    2026,
  );
  assert.equal(next2, 'SHP-2026-00148');
});
