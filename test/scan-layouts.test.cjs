// Skannerlayouter (electron/scan/): hver layout valideres, og de delte skannerfilene kjenner ikke til noe spill.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Scan = require('../electron/scan/index.cjs');
const games = require('../electron/games/index.cjs');

const FIXTURES = path.join(__dirname, 'fixtures');
const layouts = () => Scan.LIST.map((id) => Scan.layoutFor(id));
const good = () => ({
  id: 'genshin', measured: { size: [2560, 1440], version: null, date: null }, confirmed: ['a'], unmeasured: [], sink: 'record',
  regions: { head: [0, 0, 0.5, 0.1], panel: [0.5, 0.1, 1, 1] }, screens: ['a', 'b'], idle: [],
  fixture: 'scan-mualani.json', anchor() {}, detect() {}, parse() {}, summary() {},
});

test('every layout in LIST validates and the first one is the record layout', () => {
  assert.deepEqual(Scan.LIST, ['genshin', 'hsr', 'zzz']);
  for (const l of layouts()) assert.equal(Scan.validate(l, FIXTURES), l);
  assert.equal(layouts()[0].sink, 'record');
  assert.equal(Scan.layoutFor('nope'), null);
  assert.equal(Scan.layoutFor('constructor'), null);
});

test('validate throws for a reader that is not in screens or idle', () => {
  assert.throws(() => Scan.validate({ ...good(), confirmed: ['zzz'] }), /not in screens or idle/);
  assert.throws(() => Scan.validate({ ...good(), unmeasured: ['zzz'] }), /not in screens or idle/);
});

test('validate throws when a layout other than the first lists unmeasured readers', () => {
  assert.throws(() => Scan.validate({ ...good(), id: 'other', unmeasured: ['b'] }), /only the first layout/);
  assert.doesNotThrow(() => Scan.validate({ ...good(), unmeasured: ['b'] }));
});

test('validate throws for confirmed readers without measured', () => {
  assert.throws(() => Scan.validate({ ...good(), measured: null }), /need measured/);
  assert.doesNotThrow(() => Scan.validate({ ...good(), measured: null, confirmed: [] }));
});

test('validate throws for a bad region', () => {
  const bad = [[0, 0, 0.5], [0.5, 0, 0.5, 1], [0, 0.5, 1, 0.5], [0, 0, 1, 2], [0, 0, 'x', 1], null];
  for (const r of bad) assert.throws(() => Scan.validate({ ...good(), regions: { head: [0, 0, 0.5, 0.1], panel: r } }), /four fractions/, JSON.stringify(r));
  assert.throws(() => Scan.validate({ ...good(), regions: { head: [0, 0, 0.5, 0.1], panel: [0, 0, 1, 1], extra: [1, 1, 0, 0] } }), /region extra/);
});

test('validate throws for a confirmed reader without a screenshot fixture', () => {
  assert.throws(() => Scan.validate({ ...good(), confirmed: ['attributes'], screens: ['attributes'], fixture: 'does-not-exist.json' }, FIXTURES), /no screenshot fixture/);
  assert.throws(() => Scan.validate({ ...good(), confirmed: ['artifact'], screens: ['artifact'] }, FIXTURES), /no screenshot fixture/, 'a reader missing from the file');
  assert.doesNotThrow(() => Scan.validate({ ...good(), confirmed: ['attributes'], screens: ['attributes'] }, FIXTURES));
});

test('validate throws for a bad sink and a bad idle reader', () => {
  assert.throws(() => Scan.validate({ ...good(), sink: 'x' }), /sink/);
  assert.throws(() => Scan.validate({ ...good(), idle: [{ id: 'b' }] }), /needs handler and run/);
  assert.throws(() => Scan.validate(null), /missing id/);
});

test('active gives the confirmed readers plus the unmeasured ones', () => {
  assert.deepEqual(Scan.active({ confirmed: ['a'], unmeasured: ['b'] }), ['a', 'b']);
  assert.deepEqual(Scan.active({ confirmed: [] }), []);
  const g = Scan.layoutFor('genshin');
  assert.deepEqual(Scan.active(g), [...g.confirmed, ...g.unmeasured]);
});

// Ord som hører til ett spill: hver spill-id (hvilken som helst skrivemåte) og, med små og store bokstaver som skrevet, navnene i spillfilene.
function gameWords() {
  const ids = games.map((g) => g.id);
  const exact = new Set();
  for (const g of games) {
    for (const w of [g.name, g.short, g.ranks?.word, g.ranks?.plural, g.stamina?.name, g.pulls?.currency, g.gear?.piece, g.gear?.pieces]) if (typeof w === 'string' && w) exact.add(w);
  }
  for (const l of layouts()) for (const w of l.WORDS || []) if (typeof w === 'string' && w) exact.add(w);
  return { ids, exact: [...exact] };
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = (w) => new RegExp(`(?<![A-Za-z0-9])${esc(w)}(?![A-Za-z0-9])`);

test('the shared scanner files contain no game word, comments included', () => {
  const { ids, exact } = gameWords();
  assert.ok(ids.includes('genshin') && exact.length > 5, 'the word list is built from the game files');
  const files = ['scanner.cjs', 'scan-parse.cjs', 'scan-image.cjs', 'scan-confidence.cjs', 'scanlog.cjs', 'scanned.cjs'];
  for (const f of files) {
    const text = fs.readFileSync(path.join(__dirname, '../electron', f), 'utf8');
    for (const id of ids) assert.ok(!new RegExp(`(?<![A-Za-z0-9])${esc(id)}(?![A-Za-z0-9])`, 'i').test(text), `${f} mentions the game id ${id}`);
    for (const w of exact) assert.ok(!whole(w).test(text), `${f} mentions the game word "${w}"`);
  }
});

test('the hud file moved into electron/scan and REGIONS and CONS_NODES are no longer exported by scan-image', () => {
  assert.ok(!fs.existsSync(path.join(__dirname, '../electron/scan-hud.cjs')));
  assert.ok(fs.existsSync(path.join(__dirname, '../electron/scan/genshin-hud.cjs')));
  const img = require('../electron/scan-image.cjs');
  assert.equal(img.REGIONS, undefined);
  assert.equal(img.CONS_NODES, undefined);
  assert.equal(typeof img.darkShare, 'function');
});

test('Star Rail and ZZZ ship switched off: no confirmed reader, nothing measured, never captured', () => {
  for (const id of ['hsr', 'zzz']) {
    const l = Scan.layoutFor(id);
    assert.deepEqual(l.confirmed, [], id);
    assert.deepEqual(l.unmeasured, [], id);
    assert.equal(l.measured, null, id);
    assert.deepEqual(Scan.active(l), [], id);
    assert.equal(l.sink, 'emit', id);
    assert.ok(l.WORDS.every((w) => typeof w === 'string'), id);
  }
});

test('setting a reader as confirmed in a layout without a screenshot fixture makes validate throw', () => {
  const hsr = Scan.layoutFor('hsr');
  assert.throws(() => Scan.validate({ ...hsr, confirmed: ['piece'], measured: { size: [2560, 1440], version: '4.8', date: '2026-12-20' } }, FIXTURES), /no screenshot fixture/);
  assert.throws(() => Scan.validate({ ...hsr, confirmed: ['piece'] }, FIXTURES), /need measured/);
  assert.throws(() => Scan.validate({ ...hsr, unmeasured: ['piece'] }, FIXTURES), /only the first layout/);
});

test('main validates every layout against the screenshot fixtures, and the fixtures ship in the package', () => {
  const main = fs.readFileSync(path.join(__dirname, '../electron/main.cjs'), 'utf8');
  assert.match(main, /Scan\.validate\(Scan\.layoutFor\(id\), path\.join\(__dirname, '\.\.\/test\/fixtures'\)\)/);
  assert.ok(require('../package.json').build.files.includes('test/fixtures/scan-*.json'));
  for (const l of layouts()) assert.doesNotThrow(() => Scan.validate(l, path.join(__dirname, '../test/fixtures')));
});
