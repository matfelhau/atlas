// Level, constellation og talents lagt inn for hånd (electron/scanner.cjs setManual + mergeBuilds).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Scanner = require('../electron/scanner.cjs');
const parse = require('../electron/scan-parse.cjs');

const data = Scanner.namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-manual-'));
const make = (dir = tmp()) => new Scanner(dir, { data, capture: async () => [], encode: (b) => b, ocr: async () => '' });

test('cleanManual accepts valid values and rejects the rest', () => {
  assert.deepEqual(Scanner.cleanManual({ level: 90, cons: 1, talents: [3, 7, 6] }), { level: 90, cons: 1, talents: [3, 7, 6] });
  assert.equal(Scanner.cleanManual(null), null);
  assert.equal(Scanner.cleanManual({ level: null, cons: null, talents: null }), null);
  assert.equal(Scanner.cleanManual('x'), false);
  assert.equal(Scanner.cleanManual({ level: 101 }), false);
  assert.equal(Scanner.cleanManual({ cons: -1 }), false);
  assert.equal(Scanner.cleanManual({ talents: [1, 2] }), false);
  assert.equal(Scanner.cleanManual({ talents: [1, 2, 16] }), false);
  assert.equal(Scanner.cleanManual({ level: 8.5 }), false);
});

test('ascension follows the level when it is set by hand', () => {
  assert.equal(Scanner.ascensionFor(90, 0), 6);
  assert.equal(Scanner.ascensionFor(80, 6), 6); // 80/90 etter ascension 6 beholdes
  assert.equal(Scanner.ascensionFor(80, 0), 5);
  assert.equal(Scanner.ascensionFor(1, 0), 0);
  assert.equal(Scanner.ascensionFor(41, 0), 2);
});

test('values set by hand are saved and win over scans and Enka', () => {
  const dir = tmp();
  const s = make(dir);
  assert.equal(s.setManual('mualani', { talents: [9, 10, 10] }, 5), true);
  assert.equal(s.setManual('nobody', { level: 90 }), false);
  assert.equal(s.setManual('mualani', { level: 0 }), false);
  // En ny skanning etterpå endrer det skannede, men det manuelle står.
  s.apply({ char: 'mualani', enka: 10000102, patch: { talents: [3, 7, 6], level: 80, ascension: 5 } }, 6);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'scans.json'), 'utf8')).chars.mualani;
  assert.deepEqual(saved.talents, [3, 7, 6]);
  assert.deepEqual(saved.manual.talents, [9, 10, 10]);
  const enka = { 10000102: { id: 10000102, level: 90, ascension: 6, cons: 2, skills: {}, extra: {}, relics: [], stats: {} } };
  for (const updated of [0, 100]) {
    const b = Scanner.mergeBuilds(enka, s.chars, updated)[10000102];
    assert.deepEqual(b.talents, [9, 10, 10]);
    assert.equal(b.manual, 5);
  }
  // Uten Enka og uten skannede talents lages en build bare fra det manuelle.
  const only = make();
  only.setManual('furina', { level: 90, cons: 2 }, 7);
  const f = Scanner.mergeBuilds({}, only.chars)[10000089];
  assert.equal(f.level, 90);
  assert.equal(f.ascension, 6);
  assert.equal(f.cons, 2);
  assert.equal(f.talents, undefined);
});

test('reset removes the manual values but keeps the scan', () => {
  const s = make();
  s.apply({ char: 'mualani', enka: 10000102, patch: { talents: [3, 7, 6] } }, 1);
  s.setManual('mualani', { cons: 6 }, 2);
  assert.equal(Scanner.mergeBuilds({}, s.chars)[10000102].cons, 6);
  s.setManual('mualani', null, 3);
  const b = Scanner.mergeBuilds({}, s.chars)[10000102];
  assert.equal(b.cons, 0);
  assert.equal(b.manual, undefined);
  assert.deepEqual(b.talents, [3, 7, 6]);
  assert.equal(parse.applyScan(s.chars.mualani, { level: 1 }, 4).manual, undefined);
});

test('a character only edited by hand keeps the Enka build underneath', () => {
  const s = make();
  s.setManual('raiden-shogun', { cons: 6 }, 50);
  const enka = { 10000052: { id: 10000052, level: 90, ascension: 6, cons: 2, skills: { 1: 9 }, extra: {}, relics: [{ slot: 'flower' }], stats: { hp: 1 } } };
  const b = Scanner.mergeBuilds(enka, s.chars, 10)[10000052];
  assert.equal(b.cons, 6);
  assert.equal(b.relics.length, 1);
  assert.equal(b.scanned, undefined);
  assert.equal(b.manual, 50);
  // Reset fjerner hele oppføringen når ingenting var skannet.
  s.setManual('raiden-shogun', null, 60);
  assert.deepEqual(s.chars, {});
});
