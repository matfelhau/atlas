// Skannerens løkke og robusthet: ventetid uten karakterskjerm, nye forsøk etter OCR- og
// lagringsfeil, og at skanneren ikke avhenger av
// at tidsmålingen er på.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Scanner = require('../electron/scanner.cjs');
const Tracker = require('../electron/tracker.cjs');
const games = require('../electron/games/index.cjs');

const fixtures = require('./fixtures/scan-mualani.json');
const data = Scanner.namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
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
  const s = new Scanner(dir, {
    capture: async () => [frame()],
    encode: (b) => b,
    ocr: async (png, psm) => { calls.push(psm); const r = replies.shift(); if (r instanceof Error) throw r; return r ?? ''; },
    data,
    ...opts,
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
  const { s, calls } = fake(tmp(), ['x', hud, 'x', hud, 'x', hud, 'x', 'Original Resin 144/200', 'x', 'Original Resin 144/200'], { onResin: (v, at) => got.push([v, at]) });
  await s.tick(1); // first read of 143: pending
  assert.deepEqual(got, []);
  await s.tick(2); // second read: saved
  assert.deepEqual(got, [[143, 2]]);
  await s.tick(3); // same value again soon: not sent again
  assert.equal(got.length, 1);
  await s.tick(4);
  await s.tick(5); // 144 twice: saved
  assert.deepEqual(got.at(-1), [144, 5]);
  assert.equal(calls.length, 10);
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
  assert.deepEqual(got, [2000, 11 * 60_000]);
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
