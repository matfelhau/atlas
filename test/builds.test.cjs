// Builds for karaktersiden uten Enka: bare skanneren, det som er lagt inn for hånd og demo
// (electron/builds.cjs), og at den gamle Enka-cachen ryddes bort.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Builds = require('../electron/builds.cjs');
const Scanner = require('../electron/scanner.cjs');
const genshin = require('../electron/scan/genshin.cjs');
const game = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const settings = require('../electron/settings.cjs');
const demo = require('../electron/demo.cjs');

const data = genshin.namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-builds-'));
const make = (dir = tmp()) => new Scanner(dir, { layout: genshin, game, data, capture: async () => [], encode: (b) => b, ocr: async () => '' });
const on = { demo: true, scanner: true };
const off = { demo: false, scanner: true };

test('demo on and nothing scanned shows the demo builds', () => {
  for (const scanner of [null, make()]) {
    const b = Builds.builds(on, scanner);
    assert.equal(b.demo, true);
    assert.deepEqual(b.chars, genshin.mergeBuilds(demo.BUILDS, demo.SCANS));
    assert.equal(b.chars[10000052].level, 90);
    assert.ok(b.chars[10000102].scanned);
    assert.equal(b.scan.count, 0);
  }
});

test('demo builds are hidden once the user has set ownership', () => {
  for (const genshin of [[], ['amber']]) {
    assert.deepEqual(Builds.builds(on, null, { genshin }).chars, {});
  }
});

test('demo off and nothing scanned gives no builds', () => {
  assert.deepEqual(Builds.builds(off, null), { chars: {}, scan: { count: 0, last: null } });
  const b = Builds.builds(off, make());
  assert.deepEqual(b.chars, {});
  assert.equal(b.demo, undefined);
});

test('scans and manual values are the only source once something is scanned', () => {
  const s = make();
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80, ascension: 5, talents: [3, 7, 6] } }, 10);
  s.setManual('furina', { level: 90, cons: 2 }, 20);
  for (const settingsNow of [on, off]) {
    const b = Builds.builds(settingsNow, s);
    // Demo-builds blandes aldri med ekte data.
    assert.equal(b.demo, undefined);
    assert.equal(b.chars[10000052], undefined);
    assert.deepEqual(Object.keys(b.chars).sort(), ['10000089', '10000102']);
    assert.equal(b.chars[10000102].level, 80);
    assert.deepEqual(b.chars[10000102].talents, [3, 7, 6]);
    assert.equal(b.chars[10000102].scanned, 10);
    assert.equal(b.chars[10000089].cons, 2);
    assert.equal(b.chars[10000089].manual, 20);
    assert.equal(b.scan.count, s.view().count);
  }
});

test('manual values win over the scan in builds()', () => {
  const s = make();
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80, ascension: 5, talents: [3, 7, 6] } }, 10);
  s.setManual('mualani', { talents: [9, 10, 10] }, 11);
  assert.deepEqual(Builds.builds(off, s).chars[10000102].talents, [9, 10, 10]);
});

test('the build shape has no fields from the old Enka sync', () => {
  for (const b of [Builds.builds(on, null), Builds.builds(off, make())]) {
    for (const k of ['uid', 'updated', 'busy', 'error', 'showcase']) assert.equal(k in b, false, k);
  }
});

test('removeStale deletes the old Enka cache and ignores failures', () => {
  const dir = tmp();
  for (const name of Builds.STALE) fs.writeFileSync(path.join(dir, name), '{}');
  fs.writeFileSync(path.join(dir, 'scans.json'), '{}');
  Builds.removeStale(dir);
  for (const name of Builds.STALE) assert.equal(fs.existsSync(path.join(dir, name)), false, name);
  assert.ok(fs.existsSync(path.join(dir, 'scans.json'))); // skanningene står
  // Ingen fil, mappe som ikke finnes, eller en mappe der filen skulle vært: ingen feil.
  assert.doesNotThrow(() => Builds.removeStale(dir));
  assert.doesNotThrow(() => Builds.removeStale(path.join(dir, 'missing')));
  const odd = tmp();
  fs.mkdirSync(path.join(odd, 'enka.json'));
  fs.writeFileSync(path.join(odd, 'enka.json', 'x'), '1');
  assert.doesNotThrow(() => Builds.removeStale(odd));
});

test('an old saved genshinUid is ignored and can no longer be set', () => {
  const d = { settings: { genshinUid: '700000002', demo: false } };
  const s = settings.read(d);
  assert.equal('genshinUid' in s, false);
  assert.equal(s.demo, false);
  assert.equal(s.scanner, false);
  assert.equal(settings.write(d, 'genshinUid', '700000002'), false);
  // En annen innstilling lagres uten å ta med den gamle nøkkelen.
  assert.equal(settings.write(d, 'paused', true), true);
  assert.equal('genshinUid' in d.settings, false);
});

test('demo plan and wishlist are valid and only use real characters', () => {
  const demo = require('../electron/demo.cjs');
  const { valid } = require('../electron/plan.cjs');
  const details = require('../src/data/genshin-details.json');
  assert.ok(demo.PLAN.length >= 3);
  for (const i of demo.PLAN) {
    assert.ok(valid(i), `${i.id} is a valid plan item`);
    assert.ok(details.characters[i.char], `${i.char} exists`);
  }
  assert.equal(new Set(demo.PLAN.map((i) => i.id)).size, demo.PLAN.length);
  for (const id of demo.WISHLIST) {
    assert.ok(details.characters[id], `${id} exists`);
    assert.equal(demo.OWNED.includes(id), false, 'wishlist holds characters you do not own');
  }
});

test('demo plan and wishlist show only with demo on and no own data, and are never saved', () => {
  const demo = require('../electron/demo.cjs');
  const own = { plan: { genshin: [{ id: 'p1', char: 'furina', kind: 'level', from: 1, to: 20 }] }, wishlist: { genshin: ['arlecchino'] } };
  assert.deepEqual(demo.withDemoLists({}, true), { plan: { genshin: demo.PLAN }, wishlist: { genshin: demo.WISHLIST, hsr: demo.WISHLISTS.hsr } }, 'empty + demo on');
  assert.deepEqual(demo.withDemoLists(own, true), { plan: own.plan, wishlist: { ...own.wishlist, hsr: demo.WISHLISTS.hsr } }, 'own data wins');
  assert.deepEqual(demo.withDemoLists({}, false), { plan: {}, wishlist: {} }, 'demo off shows nothing');
  const data = {};
  demo.withDemoLists(data, true);
  assert.deepEqual(data, {}, 'never writes into the store');
  // Saving after editing the demo plan keeps only the user's own items.
  const edited = [...demo.PLAN, { id: 'u1', char: 'nahida', kind: 'level', from: 1, to: 20 }];
  assert.deepEqual(demo.stripDemoPlan(edited).map((i) => i.id), ['u1']);
  assert.equal(demo.stripDemoPlan(null), null);
  // Wishlist: demo names are dropped only while the demo list was showing.
  assert.deepEqual(demo.stripDemoWishlist([...demo.WISHLIST, 'arlecchino'], [], 'genshin', true), ['arlecchino']);
  assert.deepEqual(demo.stripDemoWishlist(['neuvillette'], ['neuvillette'], 'genshin', true), ['neuvillette'], 'the user added it before');
  assert.deepEqual(demo.stripDemoWishlist(['neuvillette'], [], 'genshin', false), ['neuvillette'], 'demo off');
  assert.deepEqual(demo.stripDemoWishlist(['neuvillette'], [], 'hsr', true), ['neuvillette'], 'other games have no demo list');
});
