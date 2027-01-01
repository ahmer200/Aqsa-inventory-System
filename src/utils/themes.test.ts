import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APP_THEMES,
  DARK_THEMES,
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  LIGHT_THEMES,
  getThemeDefinition,
  getThemeModeForId,
  getWorkspaceThemeStorageKey,
  isValidThemeId,
} from './themes.ts';

test('APP_THEMES defines exactly 10 unique themes (5 Light + 5 Dark)', () => {
  assert.equal(APP_THEMES.length, 10);
  assert.equal(LIGHT_THEMES.length, 5);
  assert.equal(DARK_THEMES.length, 5);
  const ids = new Set(APP_THEMES.map((t) => t.id));
  assert.equal(ids.size, 10);
  for (const t of APP_THEMES) {
    assert.ok(t.name.trim().length > 0, `Missing name for ${t.id}`);
    assert.ok(t.nameUr.trim().length > 0, `Missing Urdu name for ${t.id}`);
    assert.ok(t.palette.bg.length > 0, `Missing bg for ${t.id}`);
    assert.ok(t.palette.surface.length > 0, `Missing surface for ${t.id}`);
    assert.ok(t.palette.text.length > 0, `Missing text for ${t.id}`);
    assert.ok(t.palette.accent.length > 0, `Missing accent for ${t.id}`);
  }
});

test('isValidThemeId validates known IDs and rejects invalid values', () => {
  assert.equal(isValidThemeId('light_safed'), true);
  assert.equal(isValidThemeId('light_neela'), true);
  assert.equal(isValidThemeId('light_hara'), true);
  assert.equal(isValidThemeId('light_sunehra'), true);
  assert.equal(isValidThemeId('light_gulabi'), true);
  assert.equal(isValidThemeId('dark_gehra_neela'), true);
  assert.equal(isValidThemeId('dark_kaala'), true);
  assert.equal(isValidThemeId('dark_gehra_hara'), true);
  assert.equal(isValidThemeId('dark_baingani'), true);
  assert.equal(isValidThemeId('dark_gehra_lal'), true);
  assert.equal(isValidThemeId('invalid_theme'), false);
  assert.equal(isValidThemeId(''), false);
  assert.equal(isValidThemeId(null), false);
  assert.equal(isValidThemeId(undefined), false);
  assert.equal(isValidThemeId(42), false);
});

test('getThemeDefinition and getThemeModeForId fall back safely', () => {
  assert.equal(getThemeDefinition('light_gulabi').name, 'Gulabi');
  assert.equal(getThemeModeForId('light_gulabi'), 'light');
  assert.equal(getThemeDefinition('dark_baingani').name, 'Baingani');
  assert.equal(getThemeModeForId('dark_baingani'), 'dark');
  assert.equal(getThemeDefinition('missing', 'light').id, DEFAULT_LIGHT_THEME_ID);
  assert.equal(getThemeDefinition(undefined, 'dark').id, DEFAULT_DARK_THEME_ID);
});

test('getWorkspaceThemeStorageKey isolates themes strictly per company workspace', () => {
  const keyA = getWorkspaceThemeStorageKey('na_gems');
  const keyB = getWorkspaceThemeStorageKey('ws_tenant_alpha');
  const keyC = getWorkspaceThemeStorageKey('ws_tenant_beta');
  assert.notEqual(keyA, keyB);
  assert.notEqual(keyB, keyC);
  assert.notEqual(keyA, keyC);
  assert.match(keyA, /na_gems/);
  assert.match(keyB, /ws_tenant_alpha/);
});

test('all expected Roman Urdu theme names exist', () => {
  const names = APP_THEMES.map((t) => t.name);
  for (const expected of [
    'Safed',
    'Neela',
    'Hara',
    'Sunehra',
    'Gulabi',
    'Gehra Neela',
    'Kaala',
    'Gehra Hara',
    'Baingani',
    'Gehra Surkh',
  ]) {
    assert.ok(names.includes(expected), `Missing theme name: ${expected}`);
  }
});
