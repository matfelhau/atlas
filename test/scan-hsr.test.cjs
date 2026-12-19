// Star Rail's layout (electron/scan/hsr.cjs) with made-up OCR text. Every reader is off until real screenshots are measured, but the
// text layer is tested here so the day they are, only the regions and words change.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Scan = require('../electron/scan/index.cjs');
const { parseScan, parsePiece, parseEquip } = require('../electron/scan-parse.cjs');
const { cleanWorn } = require('../electron/gear.cjs');
const games = require('../electron/games/index.cjs');

const hsr = games.find((g) => g.id === 'hsr');
const layout = Scan.layoutFor('hsr');
const fixtures = require('./fixtures/scan-hsr.json');
const characters = require('../src/data/hsr-characters.json').characters.map((c) => ({ id: c.id, name: c.name }));
const data = { characters };
const synthetic = Object.entries(fixtures).flatMap(([reader, list]) => list.filter((f) => f.source === 'synthetic').map((f, i) => [reader, i, f]));

test('every synthetic fixture parses to its expected value', () => {
  assert.ok(synthetic.length >= 6);
  for (const [reader, i, f] of synthetic) {
    const r = parseScan({ head: f.head, passes: f.passes }, data, layout, hsr);
    assert.equal(r.screen, reader, `${reader} #${i}`);
    assert.deepEqual(r.patch, f.expect, `${reader} #${i}`);
  }
});

test('every synthetic piece passes cleanWorn with the Star Rail schema', () => {
  for (const [reader, i, f] of synthetic.filter(([r]) => r === 'piece')) {
    const { piece } = parseScan({ head: f.head, passes: f.passes }, data, layout, hsr).patch;
    const worn = cleanWorn({ ...piece, at: 5, src: 'scan' }, hsr.gear);
    assert.ok(worn, `${reader} #${i}`);
    assert.equal(worn.main.prop, piece.main.prop);
  }
});

test('with the layout off, parseScan with its active list skips a detected reader without reading it', () => {
  const f = fixtures.piece[0];
  assert.deepEqual(parseScan({ head: f.head, passes: f.passes }, data, layout, hsr, Scan.active(layout)), { screen: 'piece', char: 'acheron', inactive: true });
});

test('anchor finds a character from the list and nothing in other text', () => {
  assert.deepEqual(layout.anchor('Acheron\n', data), { id: 'acheron', name: 'Acheron' });
  assert.equal(layout.anchor('Settings Audio Language', data), null);
  assert.equal(layout.anchor('Nobody At All Here', data), null);
  assert.equal(layout.anchor('', data), null);
  assert.equal(layout.anchor('Acheron', { characters: [] }), null);
  assert.equal(layout.anchor('Acheron', null), null);
});

test('detect gives null for the text of a reader whose word is null', () => {
  const ctx = { game: hsr, words: layout.words, data };
  assert.deepEqual(layout.words, { level: null, pieceLevel: null, rank: null, set: null });
  assert.equal(layout.detect('Lv. 80/80\nMax HP 1,000\nATK 500\nDEF 300\nSPD 100\nCRIT Rate 5%', ctx), null, 'attributes needs the level word');
  assert.equal(layout.detect('Cone of Nothing\nLv. 70/80\nSuperimposition 1', ctx), null, 'the equipment needs the level and rank words');
  assert.equal(layout.detect('Hello there', ctx), null);
  assert.equal(layout.detect('Head\nHP 705', ctx), 'piece');
  assert.equal(layout.detect('Eidolon 2', ctx), 'rank');
  assert.equal(layout.detect('Eidolon 9', ctx), 'rank', 'detected; the value itself is refused by parse');
  assert.equal(layout.parse('rank', ['Eidolon 9'], ctx), null);
  assert.equal(layout.parse('attributes', ['Lv. 80/80\nHP 1'], ctx), null, 'no level word: nothing to read');
  assert.equal(layout.parse('nothing', ['x'], ctx), null);
});

test('with words set (a made-up wording) the other readers read too, and a null word still gives a null field', () => {
  const words = { level: /Lv\.?/, pieceLevel: /^\+(\d+)$/, rank: /Superimposition (\d)/, set: /^Set: (.+)$/ };
  const ctx = { game: hsr, words, data: { ...data, equipment: [{ id: 7, name: 'Made-up Cone' }] } };
  const attrs = 'Lv. 80/80\nHP 1,203\nATK 640\nDEF 410\nSPD 105\nCRIT Rate 5%';
  assert.equal(layout.detect(attrs, ctx), 'attributes');
  assert.deepEqual(layout.parse('attributes', [attrs], ctx), { attributes: { level: 80, levelMax: 80, stats: { hp: 1203, atk: 640, def: 410, spd: 105, 'crit-rate': 5 } } });
  const cone = 'Made-up Cone\nLv. 70/80\nSuperimposition 2';
  assert.equal(layout.detect(cone, ctx), 'weapon');
  assert.deepEqual(layout.parse('weapon', [cone], ctx), { weapon: { name: 'Made-up Cone', id: 7, level: 70, rank: 2 } });
  const piece = layout.parse('piece', ['Head\n+12\nSet: Test Set\nHP 705\nCRIT Rate 5.8%'], ctx).piece;
  assert.deepEqual([piece.level, piece.set], [12, 'Test Set']);
  const bare = layout.parse('piece', ['Head\n+12\nHP 705'], { ...ctx, words: { level: null, pieceLevel: null, rank: null, set: null } }).piece;
  assert.deepEqual([bare.level, bare.set], [null, null]);
  assert.deepEqual(parseEquip(cone, null, { level: /Lv\.?/, rank: null }), { name: 'Made-up Cone', id: null, level: 70, rank: null });
  assert.equal(layout.summary({ patch: { piece: {} } }, 'Acheron'), 'Acheron: Piece read');
  assert.equal(layout.summary({ error: 'Nope' }, 'x'), 'Nope');
  assert.equal(layout.summary({ patch: { rank: 1 } }, 'A'), 'A: Rank read');
  assert.equal(parsePiece('x', null), null);
});

test('ZZZ has no schema, no rank word and no agent list, so it recognises no screen and finds no agent', () => {
  const zzz = games.find((g) => g.id === 'zzz');
  const l = Scan.layoutFor('zzz');
  const ctx = { game: zzz, words: l.words, data: { characters: [] } };
  assert.equal(zzz.gear, undefined);
  assert.equal(l.anchor('Anyone', { characters: [] }), null);
  assert.equal(l.anchor('Anyone', {}), null);
  for (const t of ['Head\nHP 705', 'Eidolon 2', 'Rank 2', 'Lv. 60/60\nHP 100']) assert.equal(l.detect(t, ctx), null, t);
  assert.deepEqual(require('./fixtures/scan-zzz.json'), {});
});
