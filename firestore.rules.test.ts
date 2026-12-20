import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('firestore.rules enforces default-deny, email_verified, and strict validation helpers', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /ahmer\.iqbal\.khan@gmail\.com/);
  assert.match(rules, /isValidId/);
  assert.match(rules, /isValidInventoryItem/);
  assert.match(rules, /isValidSale/);
  assert.match(rules, /function canDispatch\(/);
  assert.match(rules, /function canCreateSaleReturn\(/);
  assert.match(rules, /function isValidSaleReturn\(/);
  assert.match(rules, /match \/saleReturns\/\{returnId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rules, /'ownerName'/);
  assert.match(rules, /'address'/);
  assert.match(rules, /'logoUrl'/);
  assert.match(rules, /data\.logoUrl\.size\(\) <= 900000/);
});
