const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const N = require('../electron/notify.cjs');
const settings = require('../electron/settings.cjs');
const Store = require('../electron/store.cjs');

// Tider i UTC (utcOffsetMin 0): 2026-12-18 klokka h:mm.
const at = (h, m = 0) => Date.UTC(2026, 11, 18, h, m);
const ev = (key, extra = {}) => ({ key, type: 'session', title: 't', body: 'b', ...extra });
const st = (over = {}, extra = {}) => ({ settings: { notify: true, ...over }, playing: [], notified: {}, utcOffsetMin: 0, ...extra });
const keys = (l) => l.map((e) => e.key);

test('inQuiet handles midnight wrap and edges', () => {
  assert.equal(N.inQuiet(23, 23, 8), true);
  assert.equal(N.inQuiet(0, 23, 8), true);
  assert.equal(N.inQuiet(7, 23, 8), true);
  assert.equal(N.inQuiet(8, 23, 8), false);
  assert.equal(N.inQuiet(22, 23, 8), false);
  assert.equal(N.inQuiet(12, 9, 17), true);
  assert.equal(N.inQuiet(17, 9, 17), false);
  assert.equal(N.inQuiet(3, 5, 5), false); // lik fra og til: ingen stille timer
  assert.equal(N.inQuiet(3, 99, 5), false);
});

test('quiet hours hold, then release after they end', () => {
  const e = [ev('a')];
  assert.deepEqual(keys(N.schedule(e, st(), at(23, 0)).hold), ['a']);
  assert.deepEqual(keys(N.schedule(e, st(), at(2)).hold), ['a']);
  assert.deepEqual(keys(N.schedule(e, st(), at(7, 59)).hold), ['a']);
  assert.deepEqual(keys(N.schedule(e, st(), at(8, 0)).send), ['a']);
  assert.deepEqual(keys(N.schedule(e, st(), at(22, 59)).send), ['a']);
  assert.deepEqual(keys(N.schedule(e, st({ quietHours: false }), at(2)).send), ['a']);
});

test('quiet hours use the given utc offset', () => {
  // 22:00 UTC er 23:00 i UTC+1 (stille) men 22:00 i UTC
  assert.equal(N.schedule([ev('a')], st({}, { utcOffsetMin: 60 }), at(22)).hold.length, 1);
  assert.equal(N.schedule([ev('a')], st(), at(22)).send.length, 1);
});

test('held while a game runs and released after it closes', () => {
  const e = [ev('a'), ev('b', { type: 'wish' })];
  const playing = N.schedule(e, st({}, { playing: ['genshin'] }), at(15));
  assert.deepEqual(keys(playing.hold), ['a', 'b']);
  assert.deepEqual(playing.send, []);
  const after = N.schedule(playing.hold, st(), at(15, 5));
  assert.deepEqual(keys(after.send), ['a', 'b']);
  assert.deepEqual(after.hold, []);
  // hold-while-playing av: sendes selv om spillet kjører
  assert.equal(N.schedule(e, st({ notifyHold: false }, { playing: ['genshin'] }), at(15)).send.length, 2);
});

test('dedupe: notified keys and duplicates in one batch are dropped', () => {
  const r = N.schedule([ev('a'), ev('a'), ev('b')], st({}, { notified: { b: 1 } }), at(15));
  assert.deepEqual(keys(r.send), ['a']);
  assert.deepEqual(r.hold, []);
  // også mens man spiller: ferdig varslet holdes ikke
  assert.deepEqual(N.schedule([ev('b')], st({}, { playing: ['x'], notified: { b: 1 } }), at(15)).hold, []);
});

test('toggles: master and per type', () => {
  const e = [ev('s'), ev('r', { type: 'reset' }), ev('w', { type: 'wish' }), ev('v', { type: 'version' })];
  assert.deepEqual(N.schedule(e, st({ notify: false }), at(15)), { send: [], hold: [] });
  assert.deepEqual(keys(N.schedule(e, st({ notifyReset: false, notifyVersion: false }), at(15)).send), ['s', 'w']);
  assert.deepEqual(N.schedule(e, st({ notifySession: false, notifyReset: false, notifyWish: false, notifyVersion: false }), at(15)).send, []);
  assert.deepEqual(N.schedule([ev('x', { type: 'bogus' })], st(), at(15)).send, []);
});

test('empty, bad input and expired events', () => {
  assert.deepEqual(N.schedule([], st(), at(15)), { send: [], hold: [] });
  assert.deepEqual(N.schedule(null, st(), at(15)), { send: [], hold: [] });
  assert.deepEqual(N.schedule([ev('a')], null, NaN), { send: [], hold: [] });
  assert.deepEqual(N.schedule([ev('a')], null, at(15)), { send: [], hold: [] }); // master er av som standard
  assert.deepEqual(N.schedule([null, 3, { type: 'session' }, ev('')], st(), at(15)), { send: [], hold: [] });
  assert.deepEqual(N.schedule([ev('a', { expires: at(14) })], st(), at(15)), { send: [], hold: [] });
  assert.equal(N.schedule([ev('a', { expires: at(16) })], st(), at(15)).send.length, 1);
});

test('markSent records keys and prunes old and excess ones', () => {
  const now = at(15);
  const next = N.markSent({ old: now - 91 * 86400e3, fresh: now - 1000, bad: 'x' }, [ev('a'), null], now);
  assert.deepEqual(Object.keys(next).sort(), ['a', 'fresh']);
  const many = Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`k${i}`, now - 600 + i]));
  const cut = N.markSent(many, [ev('new')], now);
  assert.equal(Object.keys(cut).length, 500);
  assert.ok(cut.new);
  assert.deepEqual(N.markSent(undefined, undefined, now), {});
});

test('session events: only sessions that ended after start, stable keys', () => {
  const games = [{ id: 'genshin', name: 'Genshin Impact' }];
  const s = [{ game: 'genshin', start: 1000, end: 1000 + 102 * 60e3 }, { game: 'genshin', start: 1, end: 1500 }, { game: 'x', start: 5, end: 4 }, null];
  const r = N.sessionEvents(s, games, 2000);
  assert.equal(r.length, 1);
  assert.equal(r[0].key, 'session:genshin:1000');
  assert.equal(r[0].title, 'Genshin Impact · 1h 42m');
  assert.deepEqual(N.sessionEvents(undefined, games, 0), []);
  assert.equal(N.duration(35 * 60e3), '35m');
});

const GAME = { id: 'genshin', name: 'Genshin Impact', checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }], weekly: [] }, patches: { open: '11:00 UTC+8', known: [['7.3', '2026-12-16'], ['bad', 'nope']] } };

test('reset reminder: only in the last hours, only unchecked, once per game day', () => {
  // spilldag slutter 04:00 UTC+1 = 03:00 UTC
  const now = Date.UTC(2026, 11, 18, 1, 0);
  const r = N.resetEvents([GAME], {}, now);
  assert.equal(r.length, 1);
  assert.equal(r[0].key, 'reset:genshin:2026-12-17');
  assert.match(r[0].body, /Daily commissions, Spend resin/);
  assert.equal(r[0].expires, Date.UTC(2026, 11, 18, 3, 0));
  assert.deepEqual(N.resetEvents([GAME], {}, Date.UTC(2026, 11, 17, 20, 0)), []); // for tidlig
  const part = N.resetEvents([GAME], { genshin: { commissions: '2026-12-17' } }, now);
  assert.match(part[0].body, /^Not done today: Spend resin\./);
  assert.deepEqual(N.resetEvents([GAME], { genshin: { commissions: '2026-12-17', resin: '2026-12-17' } }, now), []);
  assert.deepEqual(N.resetEvents([{ id: 'nte', name: 'NTE' }, null], {}, now), []);
  // etter nullstilling: ny dag, ny nøkkel
  assert.equal(N.resetEvents([GAME], {}, Date.UTC(2026, 11, 19, 1, 0))[0].key, 'reset:genshin:2026-12-18');
});

const banner = (over) => ({ start: at(0), end: at(0) + 20 * 86400e3, featured: ['hu_tao'], featuredRare: ['xiangling'], ...over });

test('wish events: new banner and ending soon, wishlist ids use dashes', () => {
  const now = at(10);
  const names = { 'hu-tao': 'Hu Tao' };
  const fresh = N.wishEvents('genshin', ['hu-tao', 'diluc'], [banner()], now, names);
  assert.equal(fresh.length, 1);
  assert.equal(fresh[0].title, 'Hu Tao on a banner now');
  assert.equal(fresh[0].type, 'wish');
  // midt i banneret: ingenting
  assert.deepEqual(N.wishEvents('genshin', ['hu-tao'], [banner({ start: now - 5 * 86400e3 })], now), []);
  // slutter innen et døgn
  const ending = N.wishEvents('genshin', ['xiangling'], [banner({ start: now - 19 * 86400e3, end: now + 5 * 3600e3 })], now);
  assert.equal(ending[0].title, 'Xiangling banner ends soon');
  assert.match(ending[0].key, /^wishend:/);
  // ikke startet, over, tom ønskeliste, ugyldig
  assert.deepEqual(N.wishEvents('genshin', ['hu-tao'], [banner({ start: now + 1 })], now), []);
  assert.deepEqual(N.wishEvents('genshin', ['hu-tao'], [banner({ end: now })], now), []);
  assert.deepEqual(N.wishEvents('genshin', [], [banner()], now), []);
  assert.deepEqual(N.wishEvents('genshin', undefined, undefined, now), []);
  assert.deepEqual(N.wishEvents('genshin', ['hu-tao'], [null, { start: 'x' }], now), []);
});

test('version events: patch day only, from patches.open', () => {
  assert.equal(N.patchStart('2026-12-16', '11:00 UTC+8'), Date.UTC(2026, 11, 16, 3, 0));
  assert.equal(N.patchStart('nope', '11:00 UTC+8'), null);
  assert.equal(N.patchStart('2026-12-16', 'x'), null);
  const open = Date.UTC(2026, 11, 16, 3, 0);
  assert.equal(N.versionEvents([GAME], open + 3600e3)[0].key, 'version:genshin:7.3');
  assert.deepEqual(N.versionEvents([GAME], open - 1), []);
  assert.deepEqual(N.versionEvents([GAME], open + 86400e3), []);
  assert.deepEqual(N.versionEvents([{ id: 'x' }, null], open), []);
});

test('notification settings: defaults, validation, old data', () => {
  const s = settings.read({});
  assert.equal(s.notify, false);
  assert.equal(s.quietFrom, 23);
  assert.equal(s.quietTo, 8);
  assert.equal(s.notifyHold, true);
  const d = {};
  assert.equal(settings.write(d, 'notify', true), true);
  assert.equal(settings.write(d, 'quietFrom', 22), true);
  assert.equal(settings.write(d, 'quietFrom', 24), false);
  assert.equal(settings.write(d, 'quietTo', 1.5), false);
  assert.equal(settings.write(d, 'notifyWish', 'yes'), false);
  assert.equal(settings.read(d).quietFrom, 22);
});

test('store: old data file without notified loads and notified round-trips', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [] }));
  const a = new Store(dir);
  assert.deepEqual(a.data.notified, {});
  a.data.notified = N.markSent(a.data.notified, [ev('k')], 5);
  a.flush();
  assert.deepEqual(new Store(dir).data.notified, { k: 5 });
});
