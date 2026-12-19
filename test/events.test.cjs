const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const EventFeed = require('../electron/event-feed.cjs');
const { applyEvents, cleanEvents, cleanDeadline, MAX_MANUAL, MAX_IDS } = require('../electron/events.cjs');
const Store = require('../electron/store.cjs');
const games = require('../electron/games/index.cjs');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ev-'));
const NOW = Date.UTC(2026, 11, 18, 12, 0);
const SAMPLE = `export const events = [
  { name: 'Old one', start: '2026-01-01 04:00:00', end: '2026-01-08 03:59:59' },
  // { name: 'Hidden', start: '2026-12-01 04:00:00', end: '2026-12-30 03:59:59' },
  { name: "Wind's Refrain", start: '2026-12-10 04:00:00', end: '2026-12-28 03:59:59' },
  { name: 'China time', start: '2026-12-16 06:00:00', end: '2027-01-26 14:59:59', timezoneDependent: true },
  { name: 'Broken', start: 'nope', end: '2027-01-26 14:59:59' },
  { name: 'Backwards', start: '2026-12-10 04:00:00', end: '2026-12-09 04:00:00' },
];`;

test('feed parse: keeps open events, skips comments and bad rows, reads time zones', () => {
  const list = EventFeed.parse(SAMPLE, NOW);
  assert.deepEqual(list.map((e) => e.name), ['Wind\'s Refrain', 'China time']);
  assert.equal(list[0].end, Date.UTC(2026, 11, 28, 2, 59, 59)); // servertid UTC+1
  assert.equal(list[1].end, Date.UTC(2027, 0, 26, 6, 59, 59)); // UTC+8
  assert.match(list[0].id, /^g-wind-s-refrain-2026-12-28$/);
  assert.deepEqual(EventFeed.parse(null), []);
  assert.deepEqual(EventFeed.parse('garbage'), []);
});

test('feed offline: the bundled snapshot is used, then the cache, and the newest wins', async () => {
  const dir = tmp();
  const snap = path.join(dir, 'snap.json');
  fs.writeFileSync(snap, JSON.stringify({ genshin: [{ id: 's', name: 'S', start: 1, end: 2 }], updated: 5 }));
  const offline = new EventFeed(dir, async () => { throw new Error('offline'); }, null, snap);
  assert.equal(offline.data.genshin[0].id, 's');
  assert.equal(await offline.refresh(), false);
  assert.equal(offline.data.genshin[0].id, 's', 'keeps what it has');
  const bad = new EventFeed(dir, async () => ({ ok: true, text: async () => 'nothing useful' }), null, snap);
  assert.equal(await bad.refresh(), false);
  assert.equal((await new EventFeed(dir, async () => ({ ok: false }), null, snap).refresh()), false);
  // Vellykket henting lagres og vinner over snapshotet ved neste oppstart.
  const text = SAMPLE.replace(/2027-01-26/g, '2099-01-26');
  let changed = 0;
  const online = new EventFeed(dir, async () => ({ ok: true, text: async () => text }), () => changed++, snap);
  assert.equal(await online.refresh(), true);
  assert.equal(changed, 1);
  assert.ok(new EventFeed(dir, null, null, snap).data.updated > 5);
  // Uten snapshot og cache: tom liste, ingen krasj.
  assert.deepEqual(new EventFeed(tmp(), null, null, path.join(dir, 'missing.json')).data.genshin, []);
});

test('the bundled snapshot is valid and only holds real fields', () => {
  const snap = JSON.parse(fs.readFileSync(path.join(__dirname, '../electron/events-snapshot.json'), 'utf8'));
  for (const e of snap.genshin) {
    assert.deepEqual(Object.keys(e).sort(), ['end', 'id', 'name', 'start']);
    assert.ok(e.end > e.start);
  }
});

test('set-events: unknown game and non-object input save nothing', () => {
  const ids = ['genshin'];
  const good = { claimed: ['a'] };
  assert.equal(applyEvents({}, ids, 'nope', good), null);
  for (const bad of [null, undefined, 'x', 5, []]) assert.equal(applyEvents({}, ids, 'genshin', bad), null, JSON.stringify(bad));
  assert.deepEqual(applyEvents({}, ids, 'genshin', good).genshin, { manual: [], claimed: ["a"], rewards: {}, deadlines: {} });
});

test('set-events: bad fields are cleaned, empty removes, other games are untouched', () => {
  const ids = ['genshin', 'hsr'];
  const all = { hsr: { manual: [], claimed: ['h'], rewards: {} } };
  const v = {
    manual: [{ id: 'm-1', name: '  Ok  ', end: 5, reward: 100 }, { id: 'm-1', name: 'dup', end: 5, reward: 1 }, { id: 'bad id', name: 'x', end: 5, reward: 1 },
      { id: 'm-2', name: '', end: 5, reward: 1 }, { id: 'm-3', name: 'x', end: 'z', reward: 1 }, { id: 'm-4', name: 'x', end: 5, reward: -1 }, { id: 'm-5', name: 'x', end: 5, reward: 2.5 }, 7],
    claimed: ['a', 'a', 7, 'b c'],
    rewards: { g1: 420, g2: -1, g3: 'x', 'bad key': 1, g4: 1e9 },
  };
  const next = applyEvents(all, ids, 'genshin', v);
  assert.deepEqual(next.genshin, { manual: [{ id: 'm-1', name: 'Ok', end: 5, reward: 100 }], claimed: ['a'], rewards: { g1: 420 }, deadlines: {} });
  assert.deepEqual(next.hsr, all.hsr);
  assert.deepEqual(applyEvents(next, ids, 'genshin', {}), { hsr: all.hsr }, 'empty removes the entry');
  const many = Array.from({ length: 80 }, (_, i) => ({ id: `m${i}`, name: 'n', end: 1, reward: 1 }));
  assert.equal(cleanEvents({ manual: many }).manual.length, MAX_MANUAL);
});

test('store: an old data file without events loads and events round-trip', () => {
  const dir = tmp();
  assert.deepEqual(new Store(dir).data.events, {});
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const s = new Store(dir);
  assert.deepEqual(s.data.events, {});
  s.data.events = applyEvents(s.data.events, ['genshin'], 'genshin', { claimed: ['g-a-2026-12-28'] });
  s.flush();
  assert.deepEqual(new Store(dir).data.events.genshin.claimed, ['g-a-2026-12-28']);
});

test('genshin accepts the events feature; unknown features are still refused', () => {
  assert.ok(games.find((g) => g.id === 'genshin').features.includes('events'));
  assert.doesNotThrow(() => games.validate({ id: 'x', name: 'X', processes: ['x.exe'], accent: '#112233', features: ['events'] }));
  assert.throws(() => games.validate({ id: 'x', name: 'X', processes: ['x.exe'], accent: '#112233', features: ['nope'] }), /features/);
});

test('cleanEvents keeps the LAST MAX_IDS claimed ids so new claims are not dropped', () => {
  const ids = Array.from({ length: MAX_IDS + 5 }, (_, i) => `c${i}`);
  const { claimed } = cleanEvents({ claimed: ids });
  assert.equal(claimed.length, MAX_IDS);
  assert.equal(claimed[claimed.length - 1], `c${MAX_IDS + 4}`);
  assert.equal(claimed[0], 'c5');
});

/* ---------- idé 136: deadlines ---------- */

const DAYMS = 86_400_000;

test('cleanEvents: old data without deadlines gives an empty deadlines object', () => {
  assert.deepEqual(cleanEvents({ manual: [], claimed: ['a'], rewards: {} }, NOW).deadlines, {});
  assert.deepEqual(cleanEvents(undefined, NOW), { manual: [], claimed: [], rewards: {}, deadlines: {} });
});

test('cleanEvents: junk deadline values are dropped, good ones kept', () => {
  const v = cleanEvents({ deadlines: {
    ok: { name: ' Fest ', end: NOW + DAYMS, claim: NOW + 2 * DAYMS, shop: NOW + 3 * DAYMS, left: 'yes', extra: 1 },
    onlyLeft: { name: 'L', end: NOW, left: 'no' },
    badLeft: { name: 'B', end: NOW, claim: NOW + 1, left: 'maybe' },
    noDates: { name: 'N', end: NOW },
    noName: { name: '', end: NOW, claim: NOW + 1 },
    badEnd: { name: 'E', end: 'soon', claim: NOW + 1 },
    badClaim: { name: 'C', end: NOW, claim: -4, shop: NOW + 1 },
    'bad id': { name: 'I', end: NOW, claim: NOW + 1 },
    arr: [], nul: null, str: 'x',
  } }, NOW).deadlines;
  assert.deepEqual(Object.keys(v).sort(), ['badClaim', 'badLeft', 'ok', 'onlyLeft']);
  assert.deepEqual(v.ok, { name: 'Fest', end: NOW + DAYMS, claim: NOW + 2 * DAYMS, shop: NOW + 3 * DAYMS, left: 'yes' });
  assert.equal('left' in v.badLeft, false);
  assert.equal('claim' in v.badClaim, false);
  for (const junk of [null, 5, 'x', []]) assert.deepEqual(cleanEvents({ deadlines: junk }, NOW).deadlines, {});
});

test('cleanEvents: at most 300 deadline ids', () => {
  const deadlines = Object.fromEntries(Array.from({ length: MAX_IDS + 20 }, (_, i) => [`e${i}`, { name: 'n', end: NOW, claim: NOW + 1 }]));
  assert.equal(Object.keys(cleanEvents({ deadlines }, NOW).deadlines).length, MAX_IDS);
});

test('cleanEvents: entries 30 days past their last deadline are dropped, 29 days stay', () => {
  const at = (days) => ({ name: 'n', end: NOW - days * DAYMS - 5 * DAYMS, claim: NOW - days * DAYMS });
  const v = cleanEvents({ deadlines: { old: at(31), edge: at(30), recent: at(29), shopLast: { name: 'n', end: NOW - 90 * DAYMS, shop: NOW - 10 * DAYMS } } }, NOW).deadlines;
  assert.deepEqual(Object.keys(v).sort(), ['edge', 'recent', 'shopLast']);
  assert.equal(cleanDeadline({ name: 'n', end: NOW - 50 * DAYMS, claim: NOW - 40 * DAYMS }, NOW), null);
  assert.equal(cleanDeadline(null, NOW), null);
});

test('applyEvents keeps a game that has only deadlines, and removes it when they go', () => {
  const v = { deadlines: { g1: { name: 'n', end: NOW + DAYMS, left: 'yes' } } };
  const next = applyEvents({}, ['genshin'], 'genshin', v, NOW);
  assert.deepEqual(next.genshin.deadlines.g1.left, 'yes');
  assert.deepEqual(applyEvents(next, ['genshin'], 'genshin', {}, NOW), {});
});

test('the 0.1.45 fixture keeps its deadlines through the cleaner', () => {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/data/0.1.82-event-deadlines.json'), 'utf8'));
  const c = cleanEvents(d.events.genshin, d.events.genshin.deadlines['m-demo1'].end);
  assert.deepEqual(Object.keys(c.deadlines).sort(), ['feed-77', 'm-demo1']);
  assert.equal(c.deadlines['m-demo1'].left, 'yes');
});

test('demo events: three manual events in the stages play, claim and check; stripDemoEvents removes them from every part', () => {
  const demo = require('../electron/demo.cjs');
  const v = demo.events(NOW).genshin;
  assert.deepEqual(v.manual.map((e) => e.name), ['Demo event A', 'Demo event B', 'Demo event C']);
  assert.deepEqual(cleanEvents(v, NOW), v, 'the demo value is already clean');
  const mixed = { manual: [...v.manual, { id: 'm-1', name: 'Mine', end: NOW, reward: 1 }], claimed: ['demo-a', 'x'], rewards: { 'demo-a': 1, y: 2 }, deadlines: { ...v.deadlines, mine: { name: 'M', end: NOW, claim: NOW + 1 } } };
  const out = demo.stripDemoEvents(mixed);
  assert.deepEqual(out.manual.map((e) => e.id), ['m-1']);
  assert.deepEqual(out.claimed, ['x']);
  assert.deepEqual(out.rewards, { y: 2 });
  assert.deepEqual(Object.keys(out.deadlines), ['mine']);
  assert.deepEqual(applyEvents({}, ['genshin'], 'genshin', demo.stripDemoEvents(v)), {}, 'saving only demo rows saves nothing');
  assert.equal(demo.stripDemoEvents(null), null);
  const shown = demo.withDemoData({}, true, NOW).events.genshin;
  assert.equal(shown.manual.length, 3);
  assert.equal(demo.withDemoData({ events: { genshin: { claimed: ['a'] } } }, true, NOW).events, undefined, 'never when the user has stored events');
  assert.equal(demo.withDemoData({}, false, NOW).events, undefined);
});

test('applyEvents uses the injected clock, not the real one', () => {
  const v = { deadlines: { g1: { name: 'n', end: NOW + DAYMS, left: 'yes' } } };
  assert.ok(applyEvents({}, ['genshin'], 'genshin', v, NOW).genshin, 'kept at NOW');
  assert.deepEqual(applyEvents({}, ['genshin'], 'genshin', v, NOW + 60 * DAYMS), {}, 'dropped 60 days later');
});
