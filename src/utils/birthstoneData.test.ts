import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZODIAC_SIGNS,
  ZAICHA_DISCLAIMER,
  buildZaichaWhatsAppText,
  buildZaichaWhatsAppUrl,
  generateZaichaResult,
  getZodiacFromDOB,
} from './birthstoneData';

test('all 12 zodiac signs are mapped with birthstones and positive Urdu/Roman Urdu content', () => {
  assert.equal(ZODIAC_SIGNS.length, 12);
  assert.equal(getZodiacFromDOB(3, 21).englishName, 'Aries');
  assert.equal(getZodiacFromDOB(3, 21).birthstoneEn, 'Diamond');
  assert.equal(getZodiacFromDOB(4, 20).englishName, 'Taurus');
  assert.equal(getZodiacFromDOB(4, 20).birthstoneEn, 'Emerald');
  assert.equal(getZodiacFromDOB(5, 25).englishName, 'Gemini');
  assert.equal(getZodiacFromDOB(6, 25).englishName, 'Cancer');
  assert.equal(getZodiacFromDOB(8, 15).englishName, 'Leo');
  assert.equal(getZodiacFromDOB(9, 10).englishName, 'Virgo');
  assert.equal(getZodiacFromDOB(10, 5).englishName, 'Libra');
  assert.equal(getZodiacFromDOB(11, 5).englishName, 'Scorpio');
  assert.equal(getZodiacFromDOB(12, 5).englishName, 'Sagittarius');
  assert.equal(getZodiacFromDOB(12, 25).englishName, 'Capricorn');
  assert.equal(getZodiacFromDOB(1, 10).englishName, 'Capricorn');
  assert.equal(getZodiacFromDOB(2, 1).englishName, 'Aquarius');
  assert.equal(getZodiacFromDOB(3, 5).englishName, 'Pisces');
});

test('Ahmed DOB 15-08-2000 generates exact Leo / Asad & Peridot / Zabarjad Zaicha with WhatsApp share text', () => {
  const refDate = new Date(2026, 11, 23); // 23 Dec 2026
  const res = generateZaichaResult(
    {
      fullName: 'Ahmed',
      dobIso: '2000-08-15',
      gender: 'Male',
      birthTime: '10:30',
    },
    refDate,
  );

  assert.equal(res.fullName, 'Ahmed');
  assert.equal(res.dobDisplay, '15/08/2000');
  assert.equal(res.age, 26);
  assert.equal(res.zodiac.englishName, 'Leo');
  assert.equal(res.zodiac.romanUrduName, 'Asad');
  assert.equal(res.zodiac.urduName, 'اسد');
  assert.equal(res.zodiac.birthstoneEn, 'Peridot');
  assert.equal(res.zodiac.birthstoneRoman, 'Zabarjad');
  assert.equal(res.zodiac.birthstoneUr, 'زبرجد');
  assert.equal(res.zodiac.naturePoints.length, 5);
  assert.equal(res.disclaimer, ZAICHA_DISCLAIMER);

  const waText = buildZaichaWhatsAppText(res);
  assert.match(waText, /Name: Ahmed/);
  assert.match(waText, /DOB: 15\/08\/2000/);
  assert.match(waText, /Star: Leo \/ Asad/);
  assert.match(waText, /Birthstone: Peridot \/ Zabarjad/);
  assert.match(waText, /Prediction/);

  const waUrl = buildZaichaWhatsAppUrl(res);
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
});
