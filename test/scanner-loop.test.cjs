// Skannerens løkke og robusthet: ventetid uten karakterskjerm, nye forsøk etter OCR- og
// lagringsfeil, hvem som vinner mellom Enka og skanning, og at skanneren ikke avhenger av
// at tidsmålingen er på.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Scanner = require('../electron/scanner.cjs');
const Tracker = require('../electron/tracker.cjs');
const games = require('../electron/games.cjs');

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

test('mergeBuilds lets newer Enka data win over an older scan, but scans fill gaps', () => {
  const enka = { 10000052: { id: 10000052, level: 90, ascension: 6, cons: 2, friendship: 10, skills: { 1: 9 }, extra: {}, weapon: { id: 1 }, relics: [{ slot: 'flower', set: 1 }], stats: { hp: 1, cr: 50 } } };
  const scans = {
    'raiden-shogun': { enka: 10000052, level: 80, ascension: 5, cons: 3, talents: [1, 1, 1], weapon: { id: 2 }, relics: [{ slot: 'flower', set: 9 }, { slot: 'plume', set: 2 }], sets: [99], stats: { hp: 2 }, updated: 100 },
    mualani: { enka: 10000102, level: 70, updated: 100 }, // ingen Enka-build: skanningen brukes
  };
  // Enka er nyere enn skanningen.
  const out = Scanner.mergeBuilds(enka, scans, 200);
  const r = out[10000052];
  assert.equal(r.level, 90);
  assert.equal(r.ascension, 6);
  assert.equal(r.cons, 2);
  assert.equal(r.talents, undefined); // Enka-skills brukes
  assert.deepEqual(r.skills, { 1: 9 });
  assert.deepEqual(r.weapon, { id: 1 });
  assert.deepEqual(r.stats, { hp: 1, cr: 50 });
  assert.deepEqual(r.relics, [{ slot: 'flower', set: 1 }, { slot: 'plume', set: 2 }]); // plume fra skanningen
  assert.equal(r.sets, undefined); // Enka har relics, så settene kommer derfra
  assert.equal(r.scanned, 100);
  assert.equal(out[10000102].level, 70);
  assert.equal(out[10000102].scanned, 100);

  // Ingenting fra skanningen fyller hull: ikke merket som skannet.
  const plain = Scanner.mergeBuilds(enka, { r: { enka: 10000052, level: 1, updated: 100 } }, 200)[10000052];
  assert.equal(plain.scanned, undefined);
  assert.equal(plain.level, 90);
  // Enka uten relics: settene fra skanningen fyller hullet.
  const bare = { 10000052: { ...enka[10000052], relics: [] } };
  assert.deepEqual(Scanner.mergeBuilds(bare, { r: { enka: 10000052, sets: [15038], updated: 100 } }, 200)[10000052].sets, [15038]);

  // Skanningen er nyere: den vinner som før.
  const newer = Scanner.mergeBuilds(enka, scans, 50)[10000052];
  assert.equal(newer.level, 80);
  assert.equal(newer.cons, 3);
  assert.deepEqual(newer.talents, [1, 1, 1]);
  assert.deepEqual(newer.weapon, { id: 2 });
  assert.deepEqual(newer.stats, { hp: 2, cr: 50 });
  assert.equal(newer.scanned, 100);
  // Uten tidspunkt (standard 0) vinner skanningen, og demo-kallet virker.
  assert.equal(Scanner.mergeBuilds(enka, scans)[10000052].level, 80);
  const demo = require('../electron/demo.cjs');
  assert.ok(Scanner.mergeBuilds(demo.BUILDS, demo.SCANS)[10000102].scanned);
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
