import assert from 'node:assert/strict';
import test from 'node:test';
import type { PartyRecord } from '../types/abms';
import { NA_GEMS_31_PARTIES, upsertNaGemsParties } from './naGemsParties';
import { createEmptyWorkspaceDatabase, createInitialDatabase } from './seedData';

test('NA_GEMS_31_PARTIES contains exactly 31 official customer entries starting with S.I Gems', () => {
  assert.equal(NA_GEMS_31_PARTIES.length, 31);
  assert.equal(NA_GEMS_31_PARTIES[0].name, 'S.I Gems');
  assert.equal(
    NA_GEMS_31_PARTIES[0].billingAddress,
    'Shop # 8, Al-Jaleel Jeweller Center, Near New Jeweller Center, Raja Gazanfar Ali Road, Saddar, Karachi',
  );
  assert.equal(NA_GEMS_31_PARTIES[0].phone, '021-35215700, 0322-2807680');
  assert.equal(NA_GEMS_31_PARTIES.every((p) => p.type === 'customer'), true);
});

test('Mohammadi Nagina House Singhar Center (#18) and Tariq Bhai (#19) stay strictly separate despite identical phone', () => {
  const res = upsertNaGemsParties([], true);
  assert.equal(res.addedCount, 31);
  const mohammadi = res.parties.filter((p) => p.name.includes('Mohammadi Nagina House'));
  assert.equal(mohammadi.length, 2);
  assert.equal(mohammadi[0].name, 'Mohammadi Nagina House (Singhar Center)');
  assert.equal(mohammadi[1].name, 'Mohammadi Nagina House (Tariq Bhai)');
  assert.equal(mohammadi[0].phone, '042-37221421, 042-37238703');
  assert.equal(mohammadi[1].phone, '042-37221421, 042-37238703');
  assert.notEqual(mohammadi[0].billingAddress, mohammadi[1].billingAddress);
  assert.notEqual(mohammadi[0].id, mohammadi[1].id);
});

test('Exact required spellings and phone numbers are preserved character-for-character', () => {
  const mash = NA_GEMS_31_PARTIES.find((p) => p.name === 'Mashahallaha Gems');
  assert.ok(mash);
  assert.equal(mash.billingAddress, 'Shop # G-8, Al-Rehman Center, Dhobi Mandi, Old Anarkali, Lahore');
  assert.equal(mash.phone, '042-37231415, 042-37231416');

  const iqbal = NA_GEMS_31_PARTIES.find((p) => p.name === 'Iqbal Nagina House');
  assert.ok(iqbal);
  assert.equal(iqbal.phone, '051-5771913, 0333-35124201');

  const tayyab = NA_GEMS_31_PARTIES.find((p) => p.name === 'Tayyab Brothers');
  assert.ok(tayyab);
  assert.equal(tayyab.phone, '0300-9090895, 096-3810925');
});

test('Non-owner workspaces never receive any N.A Gems parties', () => {
  const emptyWs = createEmptyWorkspaceDatabase('other@example.com', 'Other User');
  const res = upsertNaGemsParties(emptyWs.parties, false);
  assert.equal(res.changed, false);
  assert.equal(res.addedCount, 0);
  assert.equal(res.updatedCount, 0);
  assert.equal(res.parties.length, 0);
});

test('Existing matching party is updated in place (address/city/phone only) with no duplicate and preserves balance/email/ntn', () => {
  const existing: PartyRecord[] = [
    {
      id: 'legacy_si_gems',
      type: 'customer',
      name: '  S.I   Gems ',
      phone: '0300-0000000',
      city: 'Old City',
      billingAddress: 'Old Address',
      email: 'si@example.com',
      ntnCnic: '12345-6789012-3',
      openingBalance: 45000,
    },
    {
      id: 'cust_sajid_bhp',
      type: 'customer',
      name: 'Mr. Sajid Bhai (BHP)',
      phone: '0300-6807557',
      city: 'Bahawalpur',
      billingAddress: 'Diamond Nagina House, Machli Bazar, Bahawalpur',
      openingBalance: 0,
    },
  ];

  const first = upsertNaGemsParties(existing, true);
  assert.equal(first.addedCount, 30);
  assert.equal(first.updatedCount, 1);
  assert.equal(first.parties.length, 32);

  const si = first.parties.find((p) => p.id === 'legacy_si_gems')!;
  assert.equal(si.phone, '021-35215700, 0322-2807680');
  assert.equal(
    si.billingAddress,
    'Shop # 8, Al-Jaleel Jeweller Center, Near New Jeweller Center, Raja Gazanfar Ali Road, Saddar, Karachi',
  );
  assert.equal(si.city, 'Karachi');
  assert.equal(si.email, 'si@example.com');
  assert.equal(si.ntnCnic, '12345-6789012-3');
  assert.equal(si.openingBalance, 45000);

  // Mr. Sajid Bhai (BHP) preserved untouched
  const sajidLegacy = first.parties.find((p) => p.id === 'cust_sajid_bhp');
  assert.ok(sajidLegacy);
  assert.equal(sajidLegacy.name, 'Mr. Sajid Bhai (BHP)');

  // Second run is strictly idempotent
  const second = upsertNaGemsParties(first.parties, true);
  assert.equal(second.changed, false);
  assert.equal(second.addedCount, 0);
  assert.equal(second.updatedCount, 0);
  assert.equal(second.unchangedCount, 31);
  assert.equal(second.parties.length, 32);
});

test('Base N.A Gems seed keeps Mr. Sajid Bhai (BHP) first and adds all 31 official parties', () => {
  const seed = createInitialDatabase();
  const res = upsertNaGemsParties(seed.parties, true);
  assert.equal(res.addedCount, 31);
  assert.equal(res.updatedCount, 0);
  assert.equal(res.parties.find((p) => p.type === 'customer')?.name, 'Mr. Sajid Bhai (BHP)');
  assert.equal(res.parties.length, seed.parties.length + 31);
});
