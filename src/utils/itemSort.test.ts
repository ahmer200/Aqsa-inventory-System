import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareCodeNumeric,
  compareSizeEmptyLast,
  groupItemsByCategory,
  sortItemList,
  sortPartiesAZ,
  sortRecordsByNumber,
} from './itemSort';

test('size comparator sorts numerically so 1.50mm < 2.00mm < 3.00mm < 5.00mm < 10x14 and empty last', () => {
  const sizes = ['10x14', '', '2.00 mm', '5.00 mm', '1.50 mm', '3.00 mm', 'Mix Size'];
  const sorted = [...sizes].sort(compareSizeEmptyLast);
  assert.deepEqual(sorted, [
    '1.50 mm',
    '2.00 mm',
    '3.00 mm',
    '5.00 mm',
    '10x14',
    'Mix Size',
    '',
  ]);
});

test('code comparator sorts ABMS-001 < ABMS-002 < ABMS-010 < ABMS-011 numerically', () => {
  const codes = ['ABMS-011', 'ABMS-002', 'ABMS-010', 'ABMS-001'];
  const sorted = [...codes].sort(compareCodeNumeric);
  assert.deepEqual(sorted, ['ABMS-001', 'ABMS-002', 'ABMS-010', 'ABMS-011']);
});

test('6-level default sort orders Category > Sub-Category > Shape > Size (num) > Colour > SKU and empties last', () => {
  const sample = [
    { sku: 'ABMS-010', name: 'Ruby Round', category: 'Ruby', subCategory: '', shape: 'Round', size: '3.00 mm', colour: 'Red' },
    { sku: 'ABMS-004', name: 'Emerald Oval', category: 'Emerald', subCategory: '', shape: 'Oval', size: '5.00 mm', colour: 'Green' },
    { sku: 'ABMS-003', name: 'CZ Blank Attr', category: 'CZ', subCategory: '', shape: '', size: '', colour: '' },
    { sku: 'ABMS-002', name: 'CZ Oval 3', category: 'CZ', subCategory: 'A', shape: 'Oval', size: '3.00 mm', colour: 'White' },
    { sku: 'ABMS-006', name: 'CZ Round 10x14', category: 'CZ', subCategory: 'A', shape: 'Round', size: '10x14', colour: 'White' },
    { sku: 'ABMS-005', name: 'CZ Round 2 White', category: 'CZ', subCategory: 'A', shape: 'Round', size: '2.00 mm', colour: 'White' },
    { sku: 'ABMS-001', name: 'CZ Round 1.5 White', category: 'CZ', subCategory: 'A', shape: 'Round', size: '1.50 mm', colour: 'White' },
    { sku: 'ABMS-007', name: 'CZ Round 1.5 Red', category: 'CZ', subCategory: 'A', shape: 'Round', size: '1.50 mm', colour: 'Red' },
  ];

  const sorted = sortItemList(sample, (i) => i, 'category');
  assert.deepEqual(
    sorted.map((i) => i.sku),
    [
      'ABMS-002', // CZ | A | Oval | 3.00 | White
      'ABMS-007', // CZ | A | Round | 1.50 | Red
      'ABMS-001', // CZ | A | Round | 1.50 | White
      'ABMS-005', // CZ | A | Round | 2.00 | White
      'ABMS-006', // CZ | A | Round | 10x14 | White
      'ABMS-003', // CZ | (empty last within CZ)
      'ABMS-004', // Emerald
      'ABMS-010', // Ruby
    ],
  );

  const groups = groupItemsByCategory(sorted, (i) => i.category);
  assert.deepEqual(
    groups.map((g) => g.label),
    ['CZ', 'Emerald', 'Ruby'],
  );
  assert.equal(groups[0].items.length, 6);
});

test('party A-Z and invoice numeric sorters behave accurately', () => {
  const parties = sortPartiesAZ([{ name: 'Zain' }, { name: 'ahmed' }, { name: 'Bilal' }]);
  assert.deepEqual(
    parties.map((p) => p.name),
    ['ahmed', 'Bilal', 'Zain'],
  );

  const invoices = sortRecordsByNumber(
    [{ no: 'NA-010' }, { no: 'NA-002' }, { no: 'NA-001' }],
    (r) => r.no,
  );
  assert.deepEqual(
    invoices.map((i) => i.no),
    ['NA-001', 'NA-002', 'NA-010'],
  );
});
