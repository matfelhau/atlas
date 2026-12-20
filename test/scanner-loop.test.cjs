// Skannerens løkke og robusthet: ventetid uten karakterskjerm, nye forsøk etter OCR- og
// lagringsfeil, og at skanneren ikke avhenger av
// at tidsmålingen er på.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Scanner = require('../electron/scanner.cjs');
const genshin = require('../electron/scan/genshin.cjs');
const game = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const Tracker = require('../electron/tracker.cjs');
const games = require('../electron/games/index.cjs');

const fixtures = require('./fixtures/scan-mualani.json');
const data = genshin.namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
// Skannerens hendelser ligger i handlers (resin, realm, bag, relic).
const wire = ({ onResin, onRealm, onBag, onRelic, onEndgame, onDaily, onInventory, onRun, ...rest }) => ({ ...rest, handlers: Object.fromEntries(Object.entries({ resin: onResin, realm: onRealm, bag: onBag, relic: onRelic, endgame: onEndgame, daily: onDaily, inventory: onInventory, run: onRun }).filter(([, f]) => f)) });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-loop-'));

const W = 320;
const H = 180;
const frame = () => {
  const bgra = Buffer.alloc(W * H * 4);
  for (let i = 0; i < bgra.length; i += 4) { bgra[i] = 80; bgra[i + 1] = 30; bgra[i + 2] = 20; bgra[i + 3] = 255; }
  return { width: W, height: H, bgra };
};

// OCR svarer i rekkefølge; en Error i listen kastes.
function fake(dir, replies, opts = {}) {
  const calls = [];
  const s = new Scanner(dir, { layout: genshin, game,
    capture: async () => [frame()],
    encode: (b) => b,
    ocr: async (png, psm) => { calls.push(psm); const r = replies.shift(); if (r instanceof Error) throw r; return r ?? ''; },
    data,
    ...wire(opts),
  });
  return { s, calls };
}

const flush = () => new Promise((r) => setImmediate(r));

test('the wait doubles without a character screen and resets when one is seen', () => {
  assert.equal(Scanner.nextDelay(2500, false), 5000);
  assert.equal(Scanner.nextDelay(5000, false), 10000);
  assert.equal(Scanner.nextDelay(10000, false), 10000);
  assert.equal(Scanner.nextDelay(10000, true), 2500);
});

test('the loop backs off in the open world, speeds up on a character screen and stops', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const head = fixtures.attributes.head;
  let captures = 0;
  const replies = ['Paimon', 'Paimon', 'Paimon', head];
  const { s } = fake(tmp(), replies, { capture: async () => { captures += 1; return [frame()]; } });
  s.start();
  assert.equal(s.delay, 2500);
  const step = async (ms) => { t.mock.timers.tick(ms); await flush(); await flush(); };
  await step(2500);
  assert.equal(captures, 1);
  assert.equal(s.delay, 5000);
  await step(2500);
  assert.equal(captures, 1); // venter lenger nå
  await step(2500);
  assert.equal(captures, 2);
  assert.equal(s.delay, 10000);
  await step(10000);
  assert.equal(s.delay, 10000); // taket
  await step(10000);
  assert.equal(captures, 4); // karakterskjerm sett
  assert.equal(s.delay, 2500);
  s.stop();
  await step(60000);
  assert.equal(captures, 4); // stop avbryter neste sjekk
});

test('stop while a check is running cancels the next one', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let release;
  let captures = 0;
  const { s } = fake(tmp(), [], { capture: () => { captures += 1; return new Promise((r) => { release = r; }); } });
  s.start();
  t.mock.timers.tick(2500);
  await flush();
  assert.equal(captures, 1);
  s.stop();
  release([]);
  await flush();
  await flush();
  t.mock.timers.tick(60000);
  await flush();
  assert.equal(captures, 1);
});

test('an OCR error on the panel is retried on the next check', async () => {
  const head = fixtures.attributes.head;
  const { s } = fake(tmp(), [head, head, new Error('worker died'), head, ...fixtures.attributes.passes]);
  assert.equal(await s.tick(1), null); // første bilde: venter
  assert.equal(await s.tick(2), null); // OCR feiler
  assert.equal(s.read, false);
  const r = await s.tick(3); // samme bilde leses på nytt
  assert.equal(r.patch.level, 90);
  assert.equal(s.read, true);
  assert.equal(s.chars.mualani.level, 90);
});

test('a failed save keeps the old state and the screen is read again', async () => {
  const dir = tmp();
  const head = fixtures.attributes.head;
  let changes = 0;
  const { s } = fake(dir, [head, head, ...fixtures.attributes.passes, head, ...fixtures.attributes.passes], { onChange: () => { changes += 1; } });
  const save = s.save.bind(s);
  let fail = true;
  s.save = (chars) => { if (fail) throw new Error('disk full'); return save(chars); };
  await s.tick(1);
  assert.equal(await s.tick(2), null); // lagring feiler
  assert.deepEqual(s.chars, {});
  assert.equal(s.read, false);
  assert.equal(s.last, null);
  assert.equal(changes, 0);
  assert.ok(!fs.existsSync(path.join(dir, 'scans.json')));
  fail = false;
  const r = await s.tick(3);
  assert.equal(r.patch.level, 90);
  assert.equal(s.chars.mualani.level, 90);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'scans.json'), 'utf8')).chars.mualani.level, 90);
  assert.equal(changes, 1);
});

test('apply rethrows a failed save and leaves memory untouched; forget too', () => {
  const { s } = fake(tmp(), []);
  const result = { char: 'mualani', enka: 10000102, patch: { level: 80 } };
  s.apply(result, 1);
  const before = s.chars;
  s.save = () => { throw new Error('read-only'); };
  assert.throws(() => s.apply({ ...result, patch: { level: 90 } }, 2), /read-only/);
  assert.equal(s.chars, before);
  assert.equal(s.chars.mualani.level, 80);
  assert.throws(() => s.forget('mualani'), /read-only/);
  assert.equal(s.chars.mualani.level, 80);
});

test('the tracker knows which games run even when tracking is paused or off', async () => {
  const store = { data: { active: {}, sessions: [] }, save() {}, flush() {} };
  const genshin = games.find((g) => g.id === 'genshin');
  const t = new Tracker(store, games, () => {}, () => true); // alt hoppes over
  t.list = async () => new Set([genshin.processes[0].toLowerCase()]);
  assert.equal(t.running.size, 0);
  await t.tick();
  assert.ok(t.running.has('genshin'));
  assert.deepEqual(store.data.active, {}); // ingen økt måles
  t.list = async () => new Set();
  await t.tick();
  assert.equal(t.running.has('genshin'), false);
  // tasklist feilet: forrige svar beholdes
  t.list = async () => null;
  await t.tick();
  assert.equal(t.running.size, 0);

  // Uten skip måles økten som før.
  const store2 = { data: { active: {}, sessions: [] }, save() {}, flush() {} };
  const t2 = new Tracker(store2, games, () => {});
  t2.list = async () => new Set([genshin.processes[0].toLowerCase()]);
  await t2.tick();
  assert.ok(store2.data.active.genshin);
  assert.ok(t2.running.has('genshin'));
});

// Resin (idea 118): the HUD counter is read when no character screen is open.
test('resin is saved only after the same value is read twice in a row, and not repeated within ten minutes', async () => {
  const got = [];
  const hud = 'Original Resin 143/200';
  const { s, calls } = fake(tmp(), ['x', hud, 'x', hud, 'x', 'x', hud, 'x', 'Original Resin 144/200', 'x', 'Original Resin 144/200'], { onResin: (v, at) => got.push([v, at]) });
  await s.tick(1); // first read of 143: pending
  assert.deepEqual(got, []);
  await s.tick(2); // second read: saved
  assert.deepEqual(got, [[143, 2]]);
  const M = genshin.HUD_REST;
  await s.tick(3); // just saved: the HUD is left alone for a minute (only the head is read)
  assert.equal(calls.length, 5);
  await s.tick(M + 2); // same value again: not sent again
  assert.equal(got.length, 1);
  await s.tick(M + 3);
  await s.tick(M + 4); // 144 twice: saved
  assert.deepEqual(got.at(-1), [144, M + 4]);
  assert.equal(calls.length, 11);
});

test('a different value in between or noise resets the two-in-a-row rule', async () => {
  const got = [];
  const { s } = fake(tmp(), ['x', 'Original Resin 50/200', 'x', 'Original Resin 51/200', 'x', 'garbled', 'x', 'Original Resin 51/200', 'x', 'Original Resin 51/200'], { onResin: (v) => got.push(v) });
  for (let i = 1; i <= 5; i++) await s.tick(i);
  assert.deepEqual(got, [51]);
});

test('a repeated value is sent again after ten minutes, and without onResin the HUD is not read', async () => {
  const got = [];
  const hud = 'Original Resin 200/200';
  const { s } = fake(tmp(), ['x', hud, 'x', hud, 'x', hud, 'x', hud], { onResin: (v, at) => got.push(at) });
  await s.tick(1000); await s.tick(2000);
  await s.tick(11 * 60_000); await s.tick(11 * 60_000 + 1000);
  assert.deepEqual(got, [2000, 11 * 60_000 + 1000], 'after ten minutes it again takes two reads in a row');
  const none = fake(tmp(), ['x']);
  await none.s.tick(1);
  assert.equal(none.calls.length, 1, 'only the head region is read');
});

test('a character screen is read as before and resin is not looked for', async () => {
  const got = [];
  const { s, calls } = fake(tmp(), [fixtures.attributes.head], { onResin: (v) => got.push(v) });
  await s.tick(1);
  assert.equal(calls.length, 1);
  assert.deepEqual(got, []);
});

// Realm (idea 120): ordinary menu text must never be stored as the realm shop.
test('realm: menu text without quantities or Sold Out does not reach onRealm, a real shop does', async () => {
  const got = [];
  const menu = fake(tmp(), ['x', 'x', 'Settings Audio Language', 'Display Brightness Controls'], { onRealm: (r) => got.push(r) });
  await menu.s.tick(1); await menu.s.tick(2);
  assert.equal(menu.calls.length, 4, 'the teapot and shop regions were both read');
  assert.deepEqual(got, [], 'no anchor in the text, nothing saved');
  const shop = fake(tmp(), ['x', 'x', 'Realm Currency 2140/2400\nTrust Rank 8', 'Fresh Fish x10\nSealed Cabin Plan\nSold Out'], { onRealm: (r) => got.push(r) });
  await shop.s.tick(1); await shop.s.tick(2);
  assert.equal(got.length, 2, 'one call for the teapot, one for the shop');
  assert.equal(got[0].coins.value, 2140);
  assert.deepEqual(got[1].shop.map((i) => i.name), ['Fresh Fish', 'Sealed Cabin Plan']);
});

// Idea 76: the scanner log. onRead gets one entry per read of a character screen and one per value fixed by hand.
const attrs = () => fixtures.attributes.passes;

test('onRead gets a saved entry with the changed fields, then an unchanged one for the same screen', async () => {
  const got = [];
  const head = fixtures.attributes.head;
  const { s } = fake(tmp(), [head, head, ...attrs(), head, ...attrs()], { onRead: (e) => got.push(e) });
  await s.tick(1);
  await s.tick(2);
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].status, got[0].screen, got[0].char, got[0].at, got[0].size], ['saved', 'attributes', 'mualani', 2, [W, H]]);
  assert.ok(got[0].changed > 0 && got[0].fields.includes('level') && got[0].changed === got[0].fields.length);
  assert.ok(Number.isInteger(got[0].ms) && got[0].ms >= 0);
  assert.equal(got[0].error, '');
  s.read = false; // same screen again (the image changed and settled)
  await s.tick(3);
  assert.equal(got.length, 2);
  assert.deepEqual([got[1].status, got[1].changed, got[1].fields], ['unchanged', 0, []]);
});

test('onRead gets a failed entry with the error text when the screen cannot be read', async () => {
  const got = [];
  const head = fixtures.attributes.head;
  const { s } = fake(tmp(), [head, head, 'nothing useful', 'still nothing'], { onRead: (e) => got.push(e) });
  await s.tick(1);
  await s.tick(2);
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].status, got[0].screen, got[0].char, got[0].changed], ['failed', null, 'mualani', 0]);
  assert.equal(got[0].error, 'Nothing to read on this screen');
  assert.deepEqual(s.chars, {}, 'a failed read saves nothing');
});

test('no onRead call without a character screen, while waiting for a still image, or when saving fails', async () => {
  const got = [];
  const head = fixtures.attributes.head;
  const { s } = fake(tmp(), ['Paimon', 'x', 'x', 'x', head, head, ...attrs()], { onRead: (e) => got.push(e) });
  await s.tick(1); // no character screen: nothing, and the realm and HUD reads are off
  assert.equal(got.length, 0);
  await s.tick(2); // first image of a character screen: only waits
  assert.equal(got.length, 0);
  s.save = () => { throw new Error('disk full'); };
  await s.tick(3);
  assert.equal(got.length, 0);
});

test('setManual logs one corrected entry per changed field on a scanned character, and none when nothing changed', () => {
  const got = [];
  const { s } = fake(tmp(), [], { onRead: (e) => got.push(e) });
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80 } }, 1);
  assert.equal(s.setManual('mualani', { level: 90, cons: 2 }, 5), true);
  assert.deepEqual(got.map((e) => [e.status, e.screen, e.fields, e.at, e.char]), [
    ['corrected', 'attributes', ['level'], 5, 'mualani'], ['corrected', 'constellation', ['cons'], 5, 'mualani']]);
  assert.equal(got[0].changed, 1);
  assert.equal(s.setManual('mualani', { level: 90, cons: 2 }, 6), true);
  assert.equal(got.length, 2, 'the same values again are not a correction');
  assert.equal(s.setManual('mualani', { level: 85, cons: 2 }, 7), true);
  assert.equal(got.length, 3);
  assert.equal(s.setManual('mualani', null, 8), true);
  assert.equal(got.length, 3, 'removing the manual values is not a correction');
});

test('setManual on a character that was never scanned, or with bad values, logs nothing', () => {
  const got = [];
  const { s } = fake(tmp(), [], { onRead: (e) => got.push(e) });
  assert.equal(s.setManual('mualani', { level: 90 }, 1), true);
  assert.equal(s.setManual('mualani', { level: 500 }, 2), false);
  assert.equal(s.setManual('nobody', { level: 5 }, 3), false);
  assert.deepEqual(got, []);
});

test('probe reads once without saving, without a log entry and without touching the scan state', async () => {
  const got = [];
  const dir = tmp();
  const head = fixtures.attributes.head;
  const { s } = fake(dir, [head, ...attrs()], { onRead: (e) => got.push(e), onChange: () => got.push('changed') });
  const r = await s.probe(10);
  assert.equal(r.ok, true);
  assert.deepEqual([r.screen, r.char, r.name], ['attributes', 'mualani', 'Mualani']);
  assert.ok(r.fields.some((f) => f.field === 'level' && f.value === '90'));
  assert.ok(r.fields.every((f) => typeof f.value === 'string'));
  assert.deepEqual(got, []);
  assert.deepEqual(s.chars, {});
  assert.ok(!fs.existsSync(path.join(dir, 'scans.json')));
  assert.deepEqual([s.sig, s.read, s.seen, s.busy], [null, false, false, false]);
});

test('probe says so when no character screen is open, when OCR fails and when the screen is unreadable', async () => {
  const none = await fake(tmp(), ['Paimon']).s.probe();
  assert.deepEqual([none.ok, none.fields, none.error], [false, [], 'Nothing to read. Open a character screen in Genshin.']);
  const boom = await fake(tmp(), [new Error('worker died')]).s.probe();
  assert.equal(boom.ok, false);
  const head = fixtures.attributes.head;
  const bad = await fake(tmp(), [head, 'x', 'y']).s.probe();
  assert.deepEqual([bad.ok, bad.char, bad.error], [false, 'mualani', 'Nothing to read on this screen']);
  const { s } = fake(tmp(), []);
  s.busy = true;
  assert.equal((await s.probe()).ok, false, 'a scan that is running is not interrupted');
  assert.equal(s.busy, true);
});

test('size is the frame size where a character screen was last seen', async () => {
  const head = fixtures.attributes.head;
  const { s } = fake(tmp(), ['Paimon', head, 'x', 'x']);
  assert.equal(s.size, null);
  await s.tick(1);
  assert.equal(s.size, null, 'not seen yet means unknown');
  await s.tick(2);
  assert.deepEqual([s.size, s.sizeAt], [[W, H], 2]);
});

// Idea 74: unsure values are held for review instead of saved.
const lowWords = (conf) => [{ text: '90', conf, box: { x: 20, y: 10, width: 30, height: 12 } }, { text: '38,041', conf: 95, box: { x: 5, y: 40, width: 40, height: 12 } }];

async function unsureRead(opts = {}, { stored = { level: 80 }, conf = 40, replies } = {}) {
  const head = fixtures.attributes.head;
  const reviews = [];
  const reads = [];
  const dir = tmp();
  const { s } = fake(dir, replies || [head, head, ...attrs()], { onReview: (r) => reviews.push(r), onRead: (e) => reads.push(e), ...opts });
  s.ocr.words = lowWords(conf);
  if (stored) s.apply({ char: 'mualani', enka: 10000102, patch: stored }, 1);
  await s.tick(1);
  const out = await s.tick(2);
  return { s, reviews, reads, out, dir };
}

test('an unsure level that differs from the stored one is held, the rest is saved and one unsure entry is logged', async () => {
  const { s, reviews, reads } = await unsureRead();
  assert.equal(s.chars.mualani.level, 80, 'the stored level is kept');
  assert.equal(s.chars.mualani.stats.hp, 38041, 'sure values in the same read are saved');
  assert.equal(reviews.length, 1);
  const h = reviews[0].held[0];
  assert.deepEqual([reviews[0].char, reviews[0].screen, reviews[0].at, h.field, h.value, h.raw, h.conf, h.char], ['mualani', 'attributes', 2, 'level', 90, '90', 40, 'mualani']);
  assert.ok(h.options.length >= 1 && h.options.length <= 3 && !h.options.includes(90));
  assert.equal('crop' in h, false, 'the image never goes to the store');
  const unsure = reads.filter((e) => e.status === 'unsure');
  assert.deepEqual(unsure.map((e) => [e.fields, e.changed, e.char]), [[['level'], 0, 'mualani']]);
  assert.ok(reads.some((e) => e.status === 'saved'), 'the rest of the read is logged as saved');
});

test('the crop is kept in memory only, at most 30, and no image file is written', async () => {
  const { s, dir } = await unsureRead();
  const png = s.crops.get('mualani|level');
  assert.match(png, /^data:image\/png;base64,/);
  assert.deepEqual(fs.readdirSync(dir), ['scans.json']);
  for (let i = 0; i < 40; i++) s.hold({ char: `c${i}`, screen: 'attributes' }, [{ field: 'level', value: 1, raw: '1', conf: 1, options: [], crop: 'data:image/png;base64,AA' }], 5, [W, H]);
  assert.equal(s.crops.size, 30);
  assert.equal(s.crops.has('c0|level'), false);
});

test('an unsure read equal to the stored value creates no review item', async () => {
  const { s, reviews, reads } = await unsureRead({}, { stored: { level: 90 } });
  assert.deepEqual(reviews, []);
  assert.equal(s.chars.mualani.level, 90);
  assert.equal(reads.some((e) => e.status === 'unsure'), false);
});

test('a sure read is saved as before, also when words are available', async () => {
  const { s, reviews } = await unsureRead({}, { conf: 96 });
  assert.deepEqual(reviews, []);
  assert.equal(s.chars.mualani.level, 90);
});

test('on the first read an unsure level is held and stays empty, the rest is saved', async () => {
  const { s, reviews } = await unsureRead({}, { stored: null });
  assert.equal(reviews[0].held[0].field, 'level');
  assert.equal(s.chars.mualani.level, undefined);
  assert.equal(s.chars.mualani.stats.hp, 38041);
});

test('a remembered choice is applied without a new item, and a skipped one keeps the stored value', async () => {
  const picked = await unsureRead({ review: () => ({ items: [], choices: { 'mualani|level|90': 85 } }) });
  assert.deepEqual(picked.reviews, []);
  assert.equal(picked.s.chars.mualani.level, 85);
  const skipped = await unsureRead({ review: () => ({ items: [], choices: { 'mualani|level|90': null } }) });
  assert.deepEqual(skipped.reviews, []);
  assert.equal(skipped.s.chars.mualani.level, 80);
});

test('when everything in a read is held, nothing is saved and only an unsure entry is logged', async () => {
  const head = fixtures.talents.head;
  const reviews = [];
  const reads = [];
  const { s } = fake(tmp(), [head, head, ...fixtures.talents.passes], { onReview: (r) => reviews.push(r), onRead: (e) => reads.push(e) });
  s.ocr.words = [{ text: 'Lv.3', conf: 30, box: { x: 1, y: 1, width: 5, height: 5 } }, { text: 'Lv.7', conf: 90 }, { text: 'Lv.6', conf: 90 }];
  s.apply({ char: 'mualani', enka: 10000102, patch: { talents: [1, 1, 1] } }, 1);
  const updated = s.chars.mualani.updated;
  await s.tick(1);
  await s.tick(2);
  assert.deepEqual(s.chars.mualani.talents, [1, 1, 1]);
  assert.equal(s.chars.mualani.updated, updated, 'the scan time did not move');
  assert.deepEqual(reviews[0].held.map((h) => [h.field, h.raw]), [['talents', '3/7/6']]);
  assert.deepEqual(reads.map((e) => e.status), ['unsure']);
});

test('a failed save holds nothing and the read is retried', async () => {
  const head = fixtures.attributes.head;
  const reviews = [];
  const { s } = fake(tmp(), [head, head, ...attrs(), head, ...attrs()], { onReview: (r) => reviews.push(r) });
  s.ocr.words = lowWords(40);
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80 } }, 1);
  const save = s.save.bind(s);
  let fail = true;
  s.save = (c) => { if (fail) throw new Error('disk full'); return save(c); };
  await s.tick(1);
  await s.tick(2);
  assert.deepEqual(reviews, []);
  assert.equal(s.read, false);
  fail = false;
  await s.tick(3);
  assert.equal(reviews.length, 1);
});

test('without words from the OCR engine nothing is held', async () => {
  const head = fixtures.attributes.head;
  const reviews = [];
  const { s } = fake(tmp(), [head, head, ...attrs()], { onReview: (r) => reviews.push(r) });
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80 } }, 1);
  await s.tick(1);
  await s.tick(2);
  assert.deepEqual(reviews, []);
  assert.equal(s.chars.mualani.level, 90);
});

test('resolveField writes the chosen value into the scan, logs a correction only when it differs from the read, and drops the crop', () => {
  const reads = [];
  const { s } = fake(tmp(), [], { onRead: (e) => reads.push(e) });
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80 } }, 1);
  s.crops.set('mualani|level', 'data:image/png;base64,AA');
  assert.equal(s.resolveField('mualani', 'level', 85, '90', 5), true);
  assert.equal(s.chars.mualani.level, 85);
  assert.equal(s.chars.mualani.ascension, 6, 'ascension follows the level (81 to 90 is at least 6)');
  assert.equal(s.chars.mualani.manual, undefined, 'it is not a manual value');
  assert.equal(s.crops.has('mualani|level'), false);
  assert.deepEqual(reads.map((e) => [e.status, e.fields, e.screen]), [['corrected', ['level'], 'attributes']]);
  assert.equal(s.resolveField('mualani', 'level', 90, '90', 6), true);
  assert.equal(reads.length, 1, 'choosing what was read is not a correction');
  assert.equal(s.resolveField('mualani', 'talents', [9, 9, 9], '9/9/8', 7), true);
  assert.deepEqual(s.chars.mualani.talents, [9, 9, 9]);
  assert.equal(s.resolveField('mualani', 'stat.cr', 45.2, '46.2', 8), true);
  assert.equal(s.chars.mualani.stats.cr, 45.2);
});

test('resolveField refuses bad input, unknown characters and a weapon that is not stored, and rethrows save errors', () => {
  const { s } = fake(tmp(), []);
  s.apply({ char: 'mualani', enka: 10000102, patch: { level: 80 } }, 1);
  assert.equal(s.resolveField('mualani', 'level', 500, '1'), false);
  assert.equal(s.resolveField('mualani', 'nope', 5, '1'), false);
  assert.equal(s.resolveField('nobody', 'level', 5, '5'), false);
  assert.equal(s.resolveField('mualani', 'weapon.level', 90, '1'), false);
  s.save = () => { throw new Error('read-only'); };
  assert.throws(() => s.resolveField('mualani', 'level', 85, '90'), /read-only/);
  assert.equal(s.chars.mualani.level, 80);
});

test('wordsOf reads both the old words list and the blocks tree, and skips words without a score', () => {
  const bbox = { x0: 1, y0: 2, x1: 11, y1: 8 };
  const flat = Scanner.wordsOf({ words: [{ text: '90', confidence: 55, bbox }, { text: 'x' }] });
  assert.deepEqual(flat, [{ text: '90', conf: 55, box: { x: 1, y: 2, width: 10, height: 6 } }]);
  const tree = Scanner.wordsOf({ blocks: [{ paragraphs: [{ lines: [{ words: [{ text: '7', confidence: 80, bbox }] }] }] }] });
  assert.equal(tree[0].conf, 80);
  assert.deepEqual(Scanner.wordsOf(undefined), []);
});

// Bag counts (idea 99): Scanner.area is the stand-still logic, Scanner.bag reads the selected material.
const bagFrame = (bright = true) => {
  const f = frame();
  if (!bright) return f;
  // grid region at 320x180: x 16..211, y 23..171. A cell of 30 x 36 with a 2 px bright border at grid (40, 40).
  const put = (x, y) => { const i = (y * W + x) * 4; f.bgra[i] = 255; f.bgra[i + 1] = 255; f.bgra[i + 2] = 255; };
  for (let x = 56; x < 86; x++) for (let k = 0; k < 2; k++) { put(x, 63 + k); put(x, 98 + k); }
  for (let y = 63; y < 100; y++) for (let k = 0; k < 2; k++) { put(56 + k, y); put(84 + k, y); }
  return f;
};

// OCR that answers in order and sets ocr.words like tesseract.js does.
function bagScanner(replies, opts = {}) {
  const calls = [];
  const ocr = async (png, psm) => { calls.push(psm); const r = replies.shift() ?? ''; ocr.words = r.words || []; return r.text ?? r; };
  const s = new Scanner(tmp(), { layout: genshin, game: { ...game, endgameRead: opts.endgameRead }, capture: async () => [opts.frame || bagFrame()], encode: (b) => b, ocr, data, ...wire({ onRealm: () => {}, ...opts }) });
  return { s, calls };
}
// The cell is at grid (40, 40) 30 x 36: the lower third starts at y 64 and the count sits at about (55, 68).
const COUNT = { text: 'x', words: [{ text: '12', conf: 91, box: { x: 48, y: 66, width: 14, height: 10 } }] };

test('area gives the read once per unchanged picture: first check waits, second reads, third is quiet', async () => {
  const { s, calls } = bagScanner(['Guide to Freedom']);
  const f = bagFrame();
  assert.equal(await s.area('bagDetail', f, 1, 'warm', '6'), null);
  const a = await s.area('bagDetail', f, 2, 'warm', '6');
  assert.equal(a.text, 'Guide to Freedom');
  assert.deepEqual(Object.keys(a).sort(), ['part', 'rect', 'text', 'words']);
  assert.ok(Buffer.isBuffer(a.part) && a.rect.width > 0);
  assert.equal(await s.area('bagDetail', f, 3, 'warm', '6'), null);
  assert.equal(calls.length, 1);
});

test('area reads again after the picture changed and settled, and keeps its regions apart', async () => {
  const { s, calls } = bagScanner(['one', 'two']);
  await s.area('bagDetail', bagFrame(), 1);
  assert.equal((await s.area('bagDetail', bagFrame(), 2)).text, 'one');
  const other = bagFrame();
  for (let i = 0; i < other.bgra.length; i += 4) other.bgra[i + 1] = 200; // a different picture
  assert.equal(await s.area('bagDetail', other, 3), null);
  assert.equal((await s.area('bagDetail', other, 4)).text, 'two');
  assert.equal(await s.area('bagGrid', other, 5), null, 'another region starts from scratch');
  assert.equal(calls.length, 2);
});

test('area collects the OCR words and leaves collect empty afterwards', async () => {
  const { s } = bagScanner([COUNT]);
  await s.area('bagGrid', bagFrame(), 1);
  const a = await s.area('bagGrid', bagFrame(), 2);
  assert.deepEqual(a.words.map((w) => w.text), ['12']);
  assert.equal(s.collect, null);
});

test('bag: a known material with a count under the selected cell reaches onBag and the log', async () => {
  const got = [];
  const log = [];
  // tick 1: head only (every area waits). tick 2: head, teapot, shop, then the bag detail name and the grid with the count.
  const replies = ['x', 'x', 'x', 'x', 'Guide to Freedom\nCharacter Talent Material', COUNT];
  const run = bagScanner(replies, { onBag: (r, now) => { got.push([r, now]); return 'saved'; }, onRead: (e) => log.push(e) });
  await run.s.tick(1);
  await run.s.tick(2);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0], [{ id: '104302', count: 12, conf: 91 }, 2]);
  assert.equal(log.length, 1);
  assert.deepEqual([log[0].char, log[0].screen, log[0].status, log[0].changed, log[0].fields, log[0].error], [null, 'bag', 'saved', 1, ['bag.104302'], '']);
  assert.deepEqual(log[0].size, [W, H]);
  await run.s.tick(3);
  assert.equal(got.length, 1, 'the same picture is read once');
});

test('bag: held reads are logged as unsure and unchanged reads as unchanged, with changed 0', async () => {
  for (const [status, want] of [['held', 'unsure'], ['unchanged', 'unchanged']]) {
    const log = [];
    const { s } = bagScanner(['x', 'x', 'x', 'x', 'Guide to Freedom', COUNT], { onBag: () => status, onRead: (e) => log.push(e) });
    await s.tick(1);
    await s.tick(2);
    assert.deepEqual([log[0].status, log[0].changed], [want, 0]);
  }
});

test('bag: an unknown name, no selected cell or no number reads nothing and logs nothing', async () => {
  for (const [replies, f] of [
    [['x', 'x', 'x', 'x', 'Mystery Dust', COUNT], bagFrame()],
    [['x', 'x', 'x', 'x', 'Guide to Freedom', COUNT], bagFrame(false)],
    [['x', 'x', 'x', 'x', 'Guide to Freedom', { text: 'x', words: [] }], bagFrame()],
  ]) {
    const got = [];
    const log = [];
    const { s } = bagScanner(replies, { frame: f, onBag: (r) => { got.push(r); return 'saved'; }, onRead: (e) => log.push(e) });
    await s.tick(1);
    await s.tick(2);
    assert.deepEqual([got, log], [[], []]);
  }
});

test('bag: without onBag the inventory is never read, and a character screen skips it', async () => {
  const off = bagScanner(['x', 'x', 'x', 'x']);
  await off.s.tick(1);
  await off.s.tick(2);
  assert.equal(off.calls.length, 4, 'head x2, teapot and shop: nothing for the bag');
  const got = [];
  const head = fixtures.attributes.head;
  const on = bagScanner([head, head, ...fixtures.attributes.passes], { onBag: (r) => { got.push(r); return 'saved'; } });
  await on.s.tick(1);
  await on.s.tick(2);
  assert.deepEqual(got, []);
  assert.equal(on.s.areaSig.bagDetail, undefined, 'the bag region was not even looked at');
});

// Ytelse: hvor mye skanneren gjør mens du spiller uten å ha en karakterskjerm oppe (det vanlige).
// Budsjettet er antall skjermbilder og OCR-kall per minutt. Øker det, merkes det i spillet.
test('performance budget: ten minutes in the open world stays within 6 captures and 15 OCR calls a minute', async () => {
  let captures = 0;
  let ocr = 0;
  let n = 0;
  const moving = () => { const f = frame(); f.bgra.fill((++n * 37) % 200, 0, f.bgra.length); return f; }; // bildet endrer seg hele tiden
  const s = new Scanner(tmp(), { layout: genshin, game,
    capture: async () => { captures++; return [moving()]; },
    encode: (b) => b,
    ocr: async () => { ocr++; return ocr % 7 === 0 ? 'Original Resin 120/200' : 'x'; }, // resin skimtes av og til
    data, ...wire({ onResin: () => {}, onRealm: () => {} }),
  });
  let now = 0;
  let delay = Scanner.INTERVAL;
  const MIN = 10;
  while (now < MIN * 60_000) {
    await s.tick(now);
    delay = Scanner.nextDelay(delay, s.seen);
    now += delay;
  }
  assert.ok(captures / MIN <= 6.5, `${captures / MIN} captures a minute`);
  assert.ok(ocr / MIN <= 15, `${ocr / MIN} OCR calls a minute`);
  assert.ok(captures > 0 && ocr >= captures, 'the loop did run');
  assert.ok(Number.isFinite(s.cost.total) && Number.isFinite(s.cost.capture) && s.cost.total >= s.cost.capture, 'each check records how long it took');
});

test('performance: after resin is saved the HUD is not read again for a minute', async () => {
  const hud = 'Original Resin 143/200';
  const { s, calls } = fake(tmp(), ['x', hud, 'x', hud], { onResin: () => {} });
  await s.tick(0); await s.tick(10_000);
  assert.equal(calls.length, 4);
  for (let t = 20_000; t < 10_000 + genshin.HUD_REST; t += 10_000) await s.tick(t);
  assert.equal(calls.length, 4 + 5, 'only the head region is read while the HUD rests');
  await s.tick(10_000 + genshin.HUD_REST);
  assert.equal(calls.length, 4 + 5 + 2, 'then the HUD is read again');
});

test('a disabled scanner (other Atlas app reading, or the game closed) takes no screenshot at all', async () => {
  let captures = 0;
  const s = new Scanner(tmp(), { layout: genshin, game, capture: async () => { captures++; return [frame()]; }, encode: (b) => b, ocr: async () => 'x', data, enabled: () => false });
  for (let i = 0; i < 20; i++) await s.tick(i * 2500);
  assert.equal(captures, 0);
});

test('a manual test read (probe) leaves the last check time alone, also when it returns early', async () => {
  const s = new Scanner(tmp(), { layout: genshin, game, capture: async () => [], encode: (b) => b, ocr: async () => 'x', data });
  await s.tick(1000);
  const cost = s.cost;
  assert.ok(Number.isFinite(cost.total));
  await s.probe(2000);
  assert.deepEqual(s.cost, cost);
  const never = new Scanner(tmp(), { layout: genshin, game, capture: async () => [frame()], encode: (b) => b, ocr: async () => 'x', data });
  await never.probe(1);
  assert.equal(never.cost, null, 'no automatic check yet: still unknown');
});

// Endgame result reader (idea 100): Scanner.endgame reads the result summary once per unchanged picture.
const EG = { 'Spiral Abyss': { label: 'Deepest Descent', depth: 'floor-chamber', starsMax: 36 } };
const EG_TEXT = { text: 'Deepest Descent 12-3\n36/36', words: [{ text: '12-3', conf: 91, box: { x: 1, y: 1, width: 5, height: 5 } }, { text: '36/36', conf: 88, box: { x: 1, y: 9, width: 5, height: 5 } }] };

test('endgame: a result summary reaches onEndgame once per picture and is logged', async () => {
  const got = [];
  const log = [];
  const { s } = bagScanner(['x', 'x', 'x', 'x', EG_TEXT], { endgameRead: EG, onEndgame: (r, now) => { got.push([r, now]); return 'saved'; }, onRead: (e) => log.push(e) });
  await s.tick(1);
  await s.tick(2);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0], [{ mode: 'Spiral Abyss', score: null, cycles: null, stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 88 }, 2]);
  assert.deepEqual([log[0].char, log[0].screen, log[0].status, log[0].changed, log[0].fields, log[0].error], [null, 'endgame', 'saved', 1, ['endgame.stars', 'endgame.depth'], '']);
  assert.deepEqual(log[0].size, [W, H]);
  await s.tick(3);
  assert.equal(got.length, 1, 'the same picture is read once');
});

test('endgame: unsure and unchanged statuses are logged with changed 0, and only the fields that were read', async () => {
  for (const status of ['unsure', 'unchanged']) {
    const log = [];
    const { s } = bagScanner(['x', 'x', 'x', 'x', { text: 'Deepest Descent 11-1', words: [] }], { endgameRead: EG, onEndgame: () => status, onRead: (e) => log.push(e) });
    await s.tick(1);
    await s.tick(2);
    assert.deepEqual([log[0].status, log[0].changed, log[0].fields], [status, 0, ['endgame.depth']]);
  }
});

test('endgame: text without the label, or an answer of null from onEndgame, logs nothing', async () => {
  const log = [];
  const none = bagScanner(['x', 'x', 'x', 'x', 'Stars 36/36'], { endgameRead: EG, onEndgame: () => { throw new Error('not called'); }, onRead: (e) => log.push(e) });
  await none.s.tick(1);
  await none.s.tick(2);
  const refused = bagScanner(['x', 'x', 'x', 'x', EG_TEXT], { endgameRead: EG, onEndgame: () => null, onRead: (e) => log.push(e) });
  await refused.s.tick(1);
  await refused.s.tick(2);
  assert.deepEqual(log, []);
});

test('endgame: without onEndgame or endgameRead the screen is never read, and a character screen skips it', async () => {
  const off = bagScanner(['x', 'x', 'x', 'x']);
  await off.s.tick(1);
  await off.s.tick(2);
  assert.equal(off.s.areaSig.endgame, undefined);
  const noConfig = bagScanner(['x', 'x', 'x', 'x'], { onEndgame: () => 'saved' });
  await noConfig.s.tick(1);
  await noConfig.s.tick(2);
  assert.equal(noConfig.s.areaSig.endgame, undefined);
  const got = [];
  const head = fixtures.attributes.head;
  const on = bagScanner([head, head, ...fixtures.attributes.passes], { endgameRead: EG, onEndgame: (r) => { got.push(r); return 'saved'; } });
  await on.s.tick(1);
  await on.s.tick(2);
  assert.deepEqual(got, []);
  assert.equal(on.s.areaSig.endgame, undefined, 'the endgame region was not even looked at');
});

// Daily screens (idea 101): the daily reader looks at each region once per unchanged picture, only with a daily handler and a label.
const LABELS = { commissions: { name: 'Daily commissions', label: 'Commission' }, pass: { name: 'Battle Pass', label: 'Battle Pass' } };
const dailyScanner = (replies, opts = {}) => {
  const { labels = LABELS, ...rest } = opts;
  const ocr = async () => { const r = replies.shift() ?? ''; ocr.words = r.words || []; return r.text ?? r; };
  return new Scanner(tmp(), { layout: genshin, game: { ...game, daily: labels }, capture: async () => [frame()], encode: (b) => b, ocr, data, ...wire({ onRealm: () => {}, ...rest }) });
};
const runDaily = (s, now) => genshin.idle.find((r) => r.id === 'daily').run(s, [frame()], now);
const DAILY = { text: 'Commission 3/4', words: [{ text: '3/4', conf: 88, box: { x: 0, y: 0, width: 5, height: 5 } }] };

test('daily: a commissions read reaches the daily handler once per picture and is logged as the daily screen', async () => {
  const got = [];
  const log = [];
  const s = dailyScanner([DAILY, 'x', 'x', 'x', 'x'], { onDaily: (k, r, now) => { got.push([k, r, now]); return 'saved'; }, onRead: (e) => log.push(e) });
  await runDaily(s, 1);
  assert.deepEqual(got, [], 'first check only waits');
  await runDaily(s, 2);
  assert.deepEqual(got, [['commissions', { done: 3, total: 4, conf: 88 }, 2]]);
  await runDaily(s, 3);
  assert.equal(got.length, 1, 'the same picture is not read again');
  assert.equal(log.length, 1);
  assert.deepEqual([log[0].screen, log[0].status, log[0].changed, log[0].char, log[0].fields], ['daily', 'saved', 1, null, ['daily.commissions']]);
});

test('daily: unchanged and unsure statuses are logged, null status logs nothing', async () => {
  for (const [status, changed] of [['unchanged', 0], ['unsure', 0]]) {
    const log = [];
    const s = dailyScanner([DAILY, DAILY], { onDaily: () => status, onRead: (e) => log.push(e) });
    await runDaily(s, 1);
    await runDaily(s, 2);
    assert.deepEqual([log[0].status, log[0].changed], [status, changed]);
  }
  const log = [];
  const s = dailyScanner([DAILY], { onDaily: () => null, onRead: (e) => log.push(e) });
  await runDaily(s, 1);
  await runDaily(s, 2);
  assert.deepEqual(log, []);
});

test('daily: text without the label, or no label configured, gives nothing', async () => {
  const got = [];
  const s = dailyScanner(['Quest 3/4', 'Quest 3/4'], { onDaily: (...a) => got.push(a) });
  await runDaily(s, 1);
  await runDaily(s, 2);
  assert.deepEqual(got, []);
  const none = dailyScanner([DAILY, DAILY], { onDaily: (...a) => got.push(a), labels: undefined });
  none.game = { ...game, daily: undefined };
  await runDaily(none, 1);
  await runDaily(none, 2);
  assert.deepEqual(got, []);
});

test('daily: tick runs the daily reader without a character screen, and skips it while one is open', async () => {
  const got = [];
  const off = dailyScanner([], { onDaily: () => 'saved' });
  await off.tick(1);
  assert.ok(off.areaSig.commissions, 'the daily region was looked at');
  const head = fixtures.attributes.head;
  const on = dailyScanner([head, head, ...fixtures.attributes.passes], { onDaily: (...a) => { got.push(a); return 'saved'; } });
  await on.tick(1);
  await on.tick(2);
  assert.deepEqual(got, []);
  assert.equal(on.areaSig.commissions, undefined, 'a character screen skips the daily regions');
  const noCb = dailyScanner([]);
  await noCb.tick(1);
  assert.equal(noCb.areaSig.commissions, undefined, 'without a daily handler nothing is read');
});

// --- Artifact inventory (idea 96) and domain rewards (idea 123) ---
const img = require('../electron/scan-image.cjs');
const PIECE = 'Gilded Corsage\nFlower of Life\nHP\n4,780\n+20\n• CRIT Rate+10.5%\n• CRIT DMG+14.0%\n• ATK+5.8%\n• Energy Recharge+6.5%\nEmblem of Severed Fate:';
// A frame with gold (5-star) tiles in the rewards region; grey elsewhere.
const rewardFrame = (tiles = 2) => () => {
  const f = frame();
  const r = img.rect(W, H, genshin.REGIONS.rewards);
  for (let t = 0; t < tiles; t++) {
    for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x + 6 + t * 40; x < r.x + 36 + t * 40; x++) {
      const i = (y * W + x) * 4;
      [f.bgra[i], f.bgra[i + 1], f.bgra[i + 2]] = [90, 190, 235];
    }
  }
  return f;
};

test('inventory: a piece is read once per picture and goes through the inventory handler with its wearer', async () => {
  const relics = [];
  const logs = [];
  const { s } = fake(tmp(), ['x', 'x', `${PIECE}\nEquipped: Mualani`, 'x', 'x', 'x'], { onInventory: (r) => relics.push(r), onRead: (e) => logs.push(e) });
  await s.tick(1); // first sight of the picture
  assert.equal(relics.length, 0);
  await s.tick(2); // unchanged: read
  assert.equal(relics.length, 1);
  assert.equal(relics[0].char, 'mualani');
  assert.equal(relics[0].screen, 'inventory');
  assert.equal(relics[0].patch.relic.slot, 'flower');
  await s.tick(3);
  await s.tick(4);
  assert.equal(relics.length, 1, 'the same picture is not read again');
  assert.deepEqual(logs.map((l) => [l.screen, l.status, l.char]), [['inventory', 'saved', 'mualani']]);
});

test('inventory: no wearer line, text that is not an artifact, and the switch off', async () => {
  const relics = [];
  const a = fake(tmp(), ['x', 'x', PIECE], { onInventory: (r) => relics.push(r) });
  await a.s.tick(1); await a.s.tick(2);
  assert.equal(relics[0].char, null);
  const junk = fake(tmp(), ['x', 'x', 'Settings Audio Language'], { onInventory: (r) => relics.push(r) });
  await junk.s.tick(1); await junk.s.tick(2);
  assert.equal(relics.length, 1);
  const off = fake(tmp(), ['x', 'x', PIECE, PIECE], { onRelic: (r) => relics.push(r) });
  await off.s.tick(1); await off.s.tick(2);
  assert.equal(off.calls.length, 2, 'only the head is read when inventory is off');
  assert.equal(relics.length, 1);
});

test('rewards: a reward screen with two 5-star tiles calls onRun once, with the remembered domain', async () => {
  const runs = [];
  const logs = [];
  const { s } = fake(tmp(), ['x', 'x', 'Domain\nRidge Watch', 'x', 'x'], { capture: async () => [rewardFrame(2)()], onRun: (r, now) => runs.push([r, now]), onRead: (e) => logs.push(e) });
  await s.tick(1000);
  assert.equal(runs.length, 0, 'first sight of the picture');
  await s.tick(2000);
  assert.deepEqual(runs, [[{ at: 2000, domain: 'Ridge Watch', five: 2, four: 0 }, 2000]]);
  await s.tick(3000);
  await s.tick(4000);
  assert.equal(runs.length, 1, 'one run per picture');
  assert.deepEqual(logs.map((l) => [l.screen, l.status, l.char]), [['rewards', 'saved', null]]);
});

test('rewards: no domain read, or one older than 30 minutes, gives domain null; the 30 minute mark still counts', async () => {
  const none = [];
  const a = fake(tmp(), ['x', 'x', 'Main menu'], { capture: async () => [rewardFrame(1)()], onRun: (r) => none.push(r) });
  await a.s.tick(1000); await a.s.tick(2000);
  assert.equal(none[0].domain, null);
  assert.equal(none[0].five, 1);
  const TTL = genshin.DOMAIN_TTL;
  assert.equal(TTL, 30 * 60 * 1000);
  for (const [at, want] of [[1 + TTL, 'Ridge Watch'], [2 + TTL, null]]) {
    const got = [];
    const b = fake(tmp(), ['x', 'x', 'Main menu'], { capture: async () => [rewardFrame(1)()], onRun: (r) => got.push(r) });
    b.s.state.domain = { name: 'Ridge Watch', at: 1 };
    await b.s.tick(at - 1); await b.s.tick(at);
    assert.equal(got[0].domain, want, String(at));
  }
});

test('rewards: no tiles, no onRun and the domain name never reach the disk', async () => {
  const runs = [];
  const empty = fake(tmp(), ['x', 'x', 'Domain\nRidge Watch'], { onRun: (r) => runs.push(r) });
  await empty.s.tick(1); await empty.s.tick(2);
  assert.deepEqual(runs, []);
  assert.deepEqual(empty.s.state.domain, { name: 'Ridge Watch', at: 2 });
  const off = fake(tmp(), ['x', 'x'], { capture: async () => [rewardFrame(2)()] });
  await off.s.tick(1); await off.s.tick(2);
  assert.equal(off.calls.length, 2, 'only the head is read without onRun');
  const dir = tmp();
  const withRun = fake(dir, ['x', 'x', 'Domain\nRidge Watch'], { capture: async () => [rewardFrame(2)()], onRun: (r) => runs.push(r) });
  await withRun.s.tick(1); await withRun.s.tick(2);
  assert.equal(runs.length, 1);
  assert.deepEqual(fs.readdirSync(dir), [], 'nothing is written: no image, no scans.json');
});

// ---- Layouts other than the first: a fake layout with sink 'emit' ----
const fakeLayout = (over = {}) => ({
  id: 'fake', measured: { size: [2560, 1440], version: null, date: null }, confirmed: ['one'], unmeasured: [],
  regions: { head: [0, 0, 0.5, 0.1], panel: [0.5, 0.1, 1, 1] }, ocr: { head: ['warm', '6'], panel: [['bright', '6']] },
  screens: ['one', 'two'], sink: 'emit', WORDS: [], words: null,
  anchor: (h) => (/hero/i.test(h) ? { id: 'h', name: 'Hero' } : null),
  detect: (t) => (t.includes('two') ? 'two' : t.includes('one') ? 'one' : null),
  parse: (s) => ({ rank: s === 'one' ? 3 : 4 }),
  summary: () => 'ok', idle: [],
  ...over,
});
const FAKE = { id: 'fake', short: 'Fake' };
const emitScanner = (replies, over = {}, layout = fakeLayout()) => {
  const calls = { capture: 0, ocr: 0 };
  const logs = [];
  const s = new Scanner(null, {
    layout, game: FAKE, data: { characters: [{ id: 'h', name: 'Hero' }] },
    capture: async () => { calls.capture += 1; return [frame()]; }, encode: (b) => b,
    ocr: async () => { calls.ocr += 1; const r = replies.shift(); if (r instanceof Error) throw r; return r ?? ''; },
    onRead: (e) => logs.push(e), ...over,
  });
  return { s, calls, logs };
};
const still = async (s, n = 1) => { await s.tick(n); return s.tick(n + 1); }; // the first look waits, the second reads

test('a layout with no active reader never captures, even when it is enabled', async () => {
  const { s, calls } = emitScanner(['Hero'], {}, fakeLayout({ confirmed: [], unmeasured: [] }));
  assert.equal(await s.tick(1), null);
  assert.equal(calls.capture, 0);
  assert.equal(calls.ocr, 0);
});

test('an emit layout hands each still picture to handlers.result once, with the game id, the patch and the confidence', async () => {
  const got = [];
  const { s, logs } = emitScanner(['Hero', 'Hero', 'one 3', 'Hero'], { handlers: { result: (...a) => { got.push(a); return 'saved'; } } });
  assert.equal(await s.tick(1), null, 'the first look only waits for the picture to stand still');
  const out = await s.tick(2);
  assert.deepEqual(out.patch, { rank: 3 });
  assert.equal(await s.tick(3), null, 'the same picture is not read twice');
  assert.deepEqual(got, [['fake', { char: 'h', screen: 'one', patch: { rank: 3 }, conf: null }, 2]]);
  assert.equal(logs.length, 1);
  assert.deepEqual(logs[0], { at: 2, game: 'fake', char: 'h', screen: 'one', status: 'saved', changed: 1, fields: ['one'], ms: logs[0].ms, size: [W, H], error: '' });
  assert.deepEqual(s.last, { at: 2, char: 'h', text: 'ok' });
});

test('the confidence is the lowest among the words that hold the read digits', async () => {
  const got = [];
  let n = 0;
  const ocr = async () => { n += 1; ocr.words = n === 3 ? [{ text: '3', conf: 64.4 }, { text: 'x', conf: 5 }, { text: '13', conf: 20 }] : []; return ['Hero', 'Hero', 'one'][n - 1] ?? 'Hero'; };
  const s = new Scanner(null, { layout: fakeLayout(), game: FAKE, data: { characters: [{ id: 'h', name: 'Hero' }] }, capture: async () => [frame()], encode: (b) => b, ocr, handlers: { result: (g, r) => { got.push(r.conf); return 'unchanged'; } } });
  await still(s);
  assert.deepEqual(got, [64]);
});

test('each handler status is logged with the game, and null logs nothing', async () => {
  for (const status of ['saved', 'unchanged', 'unsure']) {
    const { s, logs } = emitScanner(['Hero', 'Hero', 'one'], { handlers: { result: () => status } });
    await still(s);
    assert.deepEqual(logs.map((l) => [l.game, l.status, l.changed]), [['fake', status, status === 'saved' ? 1 : 0]]);
  }
  const none = emitScanner(['Hero', 'Hero', 'one'], { handlers: { result: () => null } });
  await still(none.s);
  assert.deepEqual(none.logs, []);
  const missing = emitScanner(['Hero', 'Hero', 'one'], {});
  assert.ok((await still(missing.s)).patch, 'without a result handler the read still goes through');
  assert.deepEqual(missing.logs, []);
});

test('a detected reader that is not active is skipped silently: no handler call, no log', async () => {
  let called = 0;
  const { s, logs } = emitScanner(['Hero', 'Hero', 'two'], { handlers: { result: () => { called += 1; return 'saved'; } } });
  assert.equal(await still(s), null);
  assert.deepEqual([called, logs], [0, []]);
});

test('an emit read that fails to parse is logged as failed and never reaches the handler', async () => {
  let called = 0;
  const { s, logs } = emitScanner(['Hero', 'Hero', 'one'], { handlers: { result: () => { called += 1; return 'saved'; } } }, fakeLayout({ parse: () => null }));
  await still(s);
  assert.equal(called, 0);
  assert.deepEqual(logs.map((l) => [l.game, l.status, l.screen, l.error]), [['fake', 'failed', 'one', 'Could not read this screen']]);
  const nothing = emitScanner(['Hero', 'Hero', 'text'], {});
  await still(nothing.s);
  assert.equal(nothing.logs[0].error, 'Nothing to read on this screen');
});

test('an idle reader runs only when its handler exists, and only without a character screen', async () => {
  let ran = 0;
  const idle = [{ id: 'extra', handler: 'extra', run: async (sc, frames) => { ran += frames.length; } }];
  const without = emitScanner(['x', 'x'], {}, fakeLayout({ idle }));
  await without.s.tick(1);
  assert.equal(ran, 0);
  const withIt = emitScanner(['x', 'x'], { handlers: { extra: () => {} } }, fakeLayout({ idle }));
  await withIt.s.tick(1);
  assert.equal(ran, 1);
  const onScreen = emitScanner(['Hero', 'Hero', 'one'], { handlers: { extra: () => {}, result: () => 'saved' } }, fakeLayout({ idle }));
  await still(onScreen.s);
  assert.equal(ran, 1, 'a character screen is open, so the idle reader is left alone');
  assert.equal(without.s.has('extra'), false);
  assert.equal(withIt.s.has('extra'), true);
  assert.equal(withIt.s.emit('nothing'), undefined);
});

// Other test workers share os.tmpdir(). Observe the scanner's I/O in this worker only.
function scannerIO(t) {
  const methods = ['readFileSync', 'mkdirSync', 'writeFileSync', 'renameSync'];
  const spies = methods.map((name) => t.mock.method(fs, name));
  return () => methods.filter((_, i) => spies[i].mock.callCount() > 0);
}

test('dir null reads and writes no file', async (t) => {
  const observed = scannerIO(t);
  const { s } = emitScanner(['Hero', 'Hero', 'one'], { handlers: { result: () => 'saved' } });
  assert.equal(s.file, null);
  assert.deepEqual(s.chars, {});
  await still(s);
  assert.doesNotThrow(() => s.save());
  assert.deepEqual(Scanner.read(null), {});
  assert.deepEqual(observed(), []);
});

test('scanner I/O control observes reads and atomic saves with a file', (t) => {
  const dir = tmp();
  const file = path.join(dir, 'scans.json');
  t.after(() => {
    fs.rmSync(file, { force: true });
    fs.rmdirSync(dir);
  });
  const { s } = emitScanner([]);
  s.file = file;
  const observed = scannerIO(t);
  s.save({ hero: { level: 10 } });
  assert.deepEqual(Scanner.read(file), { hero: { level: 10 } });
  assert.deepEqual(observed(), ['readFileSync', 'mkdirSync', 'writeFileSync', 'renameSync']);
});

test('every log entry of a scanner carries its game, also for the first layout', async () => {
  const logs = [];
  const f = frame();
  const head = fixtures.attributes.head;
  const { s } = fake(tmp(), [head, head, ...fixtures.attributes.passes], { onRead: (e) => logs.push(e), capture: async () => [f] });
  await s.tick(1);
  await s.tick(2);
  assert.deepEqual(logs.map((l) => l.game), ['genshin']);
});

test('probe never captures a layout whose readers are all off, and skips a screen whose reader is off', async () => {
  const off = emitScanner(['Hero', 'one'], {}, fakeLayout({ confirmed: [], unmeasured: [] }));
  const r = await off.s.probe();
  assert.deepEqual([r.ok, r.fields, off.calls.capture, off.calls.ocr], [false, [], 0, 0]);
  assert.match(r.error, /Fake readers are off/);
  const part = emitScanner(['Hero', 'two'], {}, fakeLayout({ confirmed: ['one'] }));
  const p = await part.s.probe();
  assert.equal(p.ok, false, 'the detected screen is not an active reader');
  assert.deepEqual(p.fields, []);
});

// --- Collections (idea 70): once() reads one area one time ---
test('once returns text and words, with no stand-still check and no onRead', async () => {
  const reads = [];
  const { s, calls } = fake(tmp(), ['Creatures 96/160'], { onRead: (e) => reads.push(e) });
  s.ocr.words = [{ text: '96/160', conf: 90 }];
  const r = await s.once('dexHome', frame());
  assert.equal(r.text, 'Creatures 96/160');
  assert.deepEqual(r.words, [{ text: '96/160', conf: 90 }]);
  assert.equal(calls.length, 1, 'one OCR call, no second check');
  assert.deepEqual(reads, []);
  assert.equal(s.busy, false);
});

test('once returns null while the scanner is busy and frees it after an error', async () => {
  const { s } = fake(tmp(), [new Error('ocr failed'), 'ok']);
  s.busy = true;
  assert.equal(await s.once('dexHome', frame()), null);
  s.busy = false;
  await assert.rejects(s.once('dexHome', frame()));
  assert.equal(s.busy, false);
  assert.equal((await s.once('dexHome', frame())).text, 'ok');
});
