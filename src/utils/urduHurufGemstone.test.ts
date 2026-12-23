import test from 'node:test';
import assert from 'node:assert/strict';
import {
  URDU_HURUF_MAP,
  buildUrduHurufWhatsAppText,
  buildUrduHurufWhatsAppUrl,
  generateUrduHurufResult,
} from './urduHurufGemstone';
import { ZAICHA_DISCLAIMER } from './birthstoneData';

test('exact 37 Urdu Huruf to Gemstone mappings match specification', () => {
  assert.equal(Object.keys(URDU_HURUF_MAP).length, 37);

  const expected: Array<[string, string, string]> = [
    ['ا', 'Alif', 'Yaqoot / Ruby'],
    ['ب', 'Bay', 'Neelam / Blue Sapphire'],
    ['پ', 'Pay', 'Pukhraj / Yellow Sapphire'],
    ['ت', 'Tay', 'Topaz'],
    ['ٹ', 'Tay', 'Topaz'],
    ['ث', 'Say', 'Feroza / Turquoise'],
    ['ج', 'Jeem', 'Zamurd / Emerald'],
    ['چ', 'Chay', 'Zamurd / Emerald'],
    ['ح', 'Hay', 'Aqeeq / Agate'],
    ['خ', 'Khay', 'Marjan / Coral'],
    ['د', 'Daal', 'Heera / Diamond'],
    ['ڈ', 'Daal', 'Heera / Diamond'],
    ['ذ', 'Zaal', 'Zabarjad / Peridot'],
    ['ر', 'Ray', 'Yaqoot / Ruby'],
    ['ڑ', 'Ray', 'Yaqoot / Ruby'],
    ['ز', 'Zay', 'Zabarjad / Peridot'],
    ['ژ', 'Jeh', 'Opal'],
    ['س', 'Seen', 'Aqeeq / Agate'],
    ['ش', 'Sheen', 'Pukhraj / Yellow Sapphire'],
    ['ص', 'Suaad', 'Neelam / Blue Sapphire'],
    ['ض', 'Zuaad', 'Peridot'],
    ['ط', 'Toay', 'Topaz'],
    ['ظ', 'Zoay', 'Feroza / Turquoise'],
    ['ع', 'Ain', 'Aqeeq / Agate'],
    ['غ', 'Ghain', 'Yaqoot / Ruby'],
    ['ف', 'Fay', 'Feroza / Turquoise'],
    ['ق', 'Qaaf', 'Aqeeq / Agate'],
    ['ک', 'Kaaf', 'Zabarjad / Peridot'],
    ['گ', 'Gaaf', 'Peridot'],
    ['ل', 'Laam', 'Marjan / Coral'],
    ['م', 'Meem', 'Motti / Pearl'],
    ['ن', 'Noon', 'Neelam / Blue Sapphire'],
    ['و', 'Wao', 'Opal'],
    ['ہ', 'Hay', 'Feroza / Turquoise'],
    ['ء', 'Hamza', 'Yaqoot / Ruby'],
    ['ی', 'Yay', 'Yaqoot / Ruby'],
    ['ے', 'Bay', 'Motti / Pearl'],
  ];

  for (const [huruf, romanName, gemstone] of expected) {
    const entry = URDU_HURUF_MAP[huruf];
    assert.ok(entry, `Missing mapping for ${huruf}`);
    assert.equal(entry.romanName, romanName);
    assert.equal(entry.gemstone, gemstone);
    assert.ok(entry.personalityPoints.length >= 4 && entry.personalityPoints.length <= 5);
    assert.ok(entry.futureMashwara.length > 20);
  }
});

test('Roman Urdu names resolve via Urdu Huruf rules, NOT English letters', () => {
  const aqsa = generateUrduHurufResult('Aqsa');
  assert.equal(aqsa.profile.huruf, 'ا');
  assert.equal(aqsa.profile.romanName, 'Alif');
  assert.equal(aqsa.profile.gemstone, 'Yaqoot / Ruby');

  const shazia = generateUrduHurufResult('Shazia');
  assert.equal(shazia.profile.huruf, 'ش');
  assert.equal(shazia.profile.romanName, 'Sheen');
  assert.equal(shazia.profile.gemstone, 'Pukhraj / Yellow Sapphire');

  const khadija = generateUrduHurufResult('Khadija');
  assert.equal(khadija.profile.huruf, 'خ');
  assert.equal(khadija.profile.romanName, 'Khay');
  assert.equal(khadija.profile.gemstone, 'Marjan / Coral');

  const chandni = generateUrduHurufResult('Chandni');
  assert.equal(chandni.profile.huruf, 'چ');
  assert.equal(chandni.profile.romanName, 'Chay');
  assert.equal(chandni.profile.gemstone, 'Zamurd / Emerald');

  const ghazala = generateUrduHurufResult('Ghazala');
  assert.equal(ghazala.profile.huruf, 'غ');
  assert.equal(ghazala.profile.romanName, 'Ghain');
  assert.equal(ghazala.profile.gemstone, 'Yaqoot / Ruby');
});

test('Urdu script names resolve directly and produce WhatsApp share URL', () => {
  const res = generateUrduHurufResult('شازیہ');
  assert.equal(res.profile.huruf, 'ش');
  assert.equal(res.profile.gemstone, 'Pukhraj / Yellow Sapphire');
  assert.equal(res.disclaimer, ZAICHA_DISCLAIMER);

  const aqsaUr = generateUrduHurufResult('اقصیٰ');
  assert.equal(aqsaUr.profile.huruf, 'ا');
  assert.equal(aqsaUr.profile.gemstone, 'Yaqoot / Ruby');

  const khadijaUr = generateUrduHurufResult('خدیجہ');
  assert.equal(khadijaUr.profile.huruf, 'خ');
  assert.equal(khadijaUr.profile.gemstone, 'Marjan / Coral');

  const waText = buildUrduHurufWhatsAppText(res);
  assert.match(waText, /Naam: شازیہ/);
  assert.match(waText, /Sheen \(ش\)/);
  assert.match(waText, /Pukhraj \/ Yellow Sapphire/);
  assert.ok(buildUrduHurufWhatsAppUrl(res).startsWith('https://wa.me/?text='));
});
