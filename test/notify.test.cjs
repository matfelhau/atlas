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

const types = (over = {}) => {
  const all = N.SETTINGS.defaults.notifyTypes;
  return { ...all, ...over };
};
const off = { bell: false, windows: false };
const EMPTY = () => ({ send: [], hold: [], toasts: [], bell: { sent: [], held: [] }, done: [] });

test('toggles: master and per type', () => {
  const e = [ev('s'), ev('r', { type: 'reset' }), ev('w', { type: 'wish' }), ev('v', { type: 'version' })];
  // master av: ingen popup, men Bell får alt
  const m = N.schedule(e, st({ notify: false }), at(15));
  assert.deepEqual(m.send, []);
  assert.deepEqual(keys(m.bell.sent), ['s', 'r', 'w', 'v']);
  assert.deepEqual(keys(N.schedule(e, st({ notifyTypes: types({ reset: off, version: off }) }), at(15)).send), ['s', 'w']);
  const none = N.schedule(e, st({ notifyTypes: types({ session: off, reset: off, wish: off, version: off }) }), at(15));
  assert.deepEqual(none, EMPTY());
  assert.deepEqual(N.schedule([ev('x', { type: 'bogus' })], st(), at(15)).send, []);
});

test('bell and windows are independent per type', () => {
  const e = [ev('a', { type: 'reset' }), ev('b', { type: 'wish' })];
  const r = N.schedule(e, st({ notifyTypes: types({ reset: { bell: true, windows: false }, wish: { bell: false, windows: true } }) }), at(15));
  assert.deepEqual(keys(r.bell.sent), ['a']);
  assert.deepEqual(keys(r.send), ['b']);
  assert.deepEqual(keys(r.done), ['a', 'b']);
});

test('quiet hours and hold-while-playing only hold Windows; bell gets a held entry or a sent one', () => {
  const e = [ev('a', { type: 'reset' }), ev('b', { type: 'wish' })];
  const r = N.schedule(e, st({ notifyTypes: types({ reset: { bell: true, windows: false }, wish: { bell: true, windows: true } }) }), at(2));
  assert.deepEqual(keys(r.hold), ['b']);
  assert.deepEqual(keys(r.bell.sent), ['a']);
  assert.deepEqual(keys(r.bell.held), ['b']);
  assert.deepEqual(keys(r.done), ['a']); // den holdte er ikke ferdig
  // Windows-only holdt: ingenting i Bell
  const w = N.schedule([ev('c')], st({ notifyTypes: types({ session: { bell: false, windows: true } }) }, { playing: ['g'] }), at(15));
  assert.deepEqual(keys(w.hold), ['c']);
  assert.deepEqual(w.bell, { sent: [], held: [] });
});

test('muted games are dropped from bell and windows', () => {
  const e = [ev('a', { game: 'genshin' }), ev('b', { game: 'hsr' }), ev('c')];
  const r = N.schedule(e, st({ notifyMute: { genshin: true } }), at(15));
  assert.deepEqual(keys(r.send), ['b', 'c']);
  assert.deepEqual(keys(r.bell.sent), ['b', 'c']);
  assert.deepEqual(keys(r.done), ['b', 'c']);
  assert.deepEqual(N.schedule([e[0]], st({ notifyMute: { genshin: true }, notify: false }), at(15)), EMPTY());
});

test('group: several popups become one toast, one stays itself', () => {
  const many = [ev('a', { title: 'A' }), ev('b', { title: 'B' }), ev('c', { title: 'C' }), ev('d', { title: 'D' })];
  const g = N.schedule(many, st(), at(15));
  assert.equal(g.toasts.length, 1);
  assert.equal(g.toasts[0].title, '4 new notifications');
  assert.equal(g.toasts[0].body, 'A\nB\nC\n+1 more');
  assert.equal(g.send.length, 4);
  assert.equal(N.schedule(many, st({ notifyGroup: false }), at(15)).toasts.length, 4);
  assert.deepEqual(keys(N.schedule([many[0]], st(), at(15)).toasts), ['a']);
  // gruppen teller bare popups, ikke Bell-only
  const mixed = N.schedule(many.slice(0, 2), st({ notifyTypes: types({ session: { bell: true, windows: false } }) }), at(15));
  assert.deepEqual(mixed.toasts, []);
});

test('migration: old keys keep their meaning', () => {
  const old = { notify: true, notifySession: false, notifyReset: true, notifyWish: false, notifyVersion: true, quietFrom: 22 };
  const s = settings.read({ settings: old });
  assert.deepEqual(s.notifyTypes.session, off);
  assert.deepEqual(s.notifyTypes.wish, off);
  assert.deepEqual(s.notifyTypes.reset, { bell: true, windows: true });
  assert.deepEqual(s.notifyTypes.version, { bell: true, windows: true });
  assert.deepEqual(s.notifyTypes.events, { bell: true, windows: true });
  assert.equal(s.notify, true);
  assert.equal(s.quietFrom, 22);
  assert.equal('notifySession' in s, false);
  // skrives tilbake i ny form
  const d = { settings: old };
  assert.equal(settings.write(d, 'notifyGroup', false), true);
  assert.equal('notifySession' in d.settings, false);
  assert.deepEqual(d.settings.notifyTypes.session, off);
  // nye data vinner over gamle nøkler; alt-på og ingen gamle nøkler gir standard
  const fresh = settings.read({ settings: { notifySession: false, notifyTypes: N.SETTINGS.defaults.notifyTypes } });
  assert.deepEqual(fresh.notifyTypes.session, { bell: true, windows: true });
  assert.deepEqual(settings.read({}).notifyTypes, N.SETTINGS.defaults.notifyTypes);
  assert.deepEqual(settings.read({ settings: { notifySession: true } }).notifyTypes.session, { bell: true, windows: true });
});

test('defaults: windows off (master), bell on', () => {
  const s = settings.read({});
  assert.equal(s.notify, false);
  for (const t of N.TYPES) assert.equal(s.notifyTypes[t].bell, true);
  assert.equal(s.notifyGroup, true);
  assert.deepEqual(s.notifyMute, {});
});

test('notifyTypes, notifyGroup and notifyMute validation', () => {
  const d = {};
  const good = N.withType(settings.read(d).notifyTypes, 'reset', 'windows', false);
  assert.equal(good.reset.windows, false);
  assert.equal(settings.write(d, 'notifyTypes', good), true);
  assert.equal(settings.write(d, 'notifyTypes', { ...good, bogus: off }), false);
  assert.equal(settings.write(d, 'notifyTypes', { ...good, reset: { bell: true } }), false);
  assert.equal(settings.write(d, 'notifyTypes', { ...good, reset: { bell: 1, windows: true } }), false);
  assert.equal(settings.write(d, 'notifyTypes', { session: off }), false);
  assert.equal(settings.write(d, 'notifyTypes', null), false);
  assert.equal(settings.write(d, 'notifyGroup', 'yes'), false);
  assert.equal(settings.write(d, 'notifyGroup', false), true);
  assert.equal(settings.write(d, 'notifyMute', { genshin: true }), true);
  assert.equal(settings.write(d, 'notifyMute', { genshin: false }), false);
  assert.equal(settings.write(d, 'notifyMute', ['genshin']), false);
  assert.equal(settings.write(d, 'notifyMute', { '': true }), false);
  assert.equal(settings.read(d).notifyTypes.reset.windows, false);
  assert.deepEqual(settings.read(d).notifyMute, { genshin: true });
});

test('withType and withMute are pure and reject bad input', () => {
  const base = settings.read({}).notifyTypes;
  const next = N.withType(base, 'wish', 'bell', false);
  assert.equal(next.wish.bell, false);
  assert.equal(base.wish.bell, true);
  assert.equal(N.withType(base, 'nope', 'bell', true), null);
  assert.equal(N.withType(base, 'wish', 'sms', true), null);
  assert.equal(N.withType(base, 'wish', 'bell', 'x'), null);
  assert.equal(N.withType(undefined, 'wish', 'bell', false).session.bell, true);
  assert.deepEqual(N.withMute({}, 'hsr', true), { hsr: true });
  assert.deepEqual(N.withMute({ hsr: true, zzz: true }, 'hsr', false), { zzz: true });
  assert.equal(N.withMute({}, '', true), null);
  assert.equal(N.withMute({}, 'hsr', 'x'), null);
});

test('settings and notified round-trip through the store', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const a = new Store(dir);
  assert.equal(settings.write(a.data, 'notifyTypes', N.withType(settings.read(a.data).notifyTypes, 'stamina', 'windows', true)), true);
  assert.equal(settings.write(a.data, 'notifyGroup', false), true);
  assert.equal(settings.write(a.data, 'notifyMute', { zzz: true }), true);
  a.flush();
  const s = settings.read(new Store(dir).data);
  assert.equal(s.notifyTypes.stamina.windows, true);
  assert.equal(s.notifyTypes.reset.windows, true);
  assert.equal(s.notifyGroup, false);
  assert.deepEqual(s.notifyMute, { zzz: true });
});

test('eventList and eventEndEvents: unclaimed events ending within 24h', () => {
  const now = at(12);
  const feed = [{ id: 'e1', name: 'Soon', end: now + 3 * 3600e3 }, { id: 'e2', name: 'Later', end: now + 2 * 86400e3 }, { id: 'e3', name: 'Claimed', end: now + 3600e3 }, { id: 'e4', name: 'Over', end: now - 1 }, { id: '', name: 'bad', end: now }, null];
  const user = { claimed: ['e3'], manual: [{ id: 'm1', name: 'Mine', end: now + 86400e3, reward: 60 }] };
  const list = N.eventList(feed, user);
  assert.deepEqual(list.map((x) => x.id), ['e1', 'e2', 'e4', 'm1']);
  const ev1 = N.eventEndEvents('genshin', list, now);
  assert.deepEqual(ev1.map((x) => x.key), [`eventend:genshin:e1:${now + 3 * 3600e3}`, `eventend:genshin:m1:${now + 86400e3}`]);
  assert.equal(ev1[0].type, 'events');
  assert.equal(ev1[0].game, 'genshin');
  assert.equal(ev1[0].expires, now + 3 * 3600e3);
  assert.match(ev1[0].title, /Soon/);
  assert.deepEqual(N.eventEndEvents('genshin', list, now + 86400e3 + 1).map((x) => x.key.split(':')[2]), ['e2']); // e1 og m1 har sluttet, e2 er nå innen et døgn
  assert.deepEqual(N.eventList(undefined, undefined), []);
  assert.deepEqual(N.eventEndEvents('g', null, now), []);
  assert.equal(N.schedule(ev1, st(), now).send.length, 2);
  assert.deepEqual(N.schedule(ev1, st(), now + 3 * 3600e3).send.map((x) => x.key), [ev1[1].key]); // e1 utløpt
});

test('staminaEvents: full from the entered value, once, for a day', () => {
  const g = { id: 'genshin', stamina: { name: 'Original Resin', max: 200, minutes: 8 } };
  const read = at(0);
  const full = read + 20 * 8 * 60e3; // 180 -> 200
  const e = (now, v = 180) => N.staminaEvents([g, { id: 'x' }, null], { genshin: { value: v, at: read } }, now);
  assert.deepEqual(e(full - 1), []);
  const r = e(full);
  assert.equal(r.length, 1);
  assert.equal(r[0].key, `stamina:genshin:${full}`);
  assert.equal(r[0].type, 'stamina');
  assert.equal(r[0].title, 'Original Resin is full');
  assert.equal(r[0].expires, full + 86400e3);
  assert.equal(e(full + 86400e3 - 1).length, 1);
  assert.deepEqual(e(full + 86400e3), []);
  assert.deepEqual(e(full, 200), []); // allerede full da den ble lest
  assert.deepEqual(N.staminaEvents([g], {}, full), []);
  assert.deepEqual(N.staminaEvents([g], { genshin: { value: 999, at: read } }, full), []); // ugyldig verdi
  assert.deepEqual(N.staminaEvents(null, null, full), []);
  // stamina er av i Windows som standard, men går til Bell
  const s = N.schedule(r, st(), full);
  assert.deepEqual(s.send, []);
  assert.equal(s.bell.sent.length, 1);
});

test('empty, bad input and expired events', () => {
  assert.deepEqual(N.schedule([], st(), at(15)), EMPTY());
  assert.deepEqual(N.schedule(null, st(), at(15)), EMPTY());
  assert.deepEqual(N.schedule([ev('a')], null, NaN), EMPTY());
  const dflt = N.schedule([ev('a')], null, at(15));
  assert.deepEqual(dflt.send, []); // Windows er av som standard, Bell er på
  assert.deepEqual(keys(dflt.bell.sent), ['a']);
  assert.deepEqual(N.schedule([null, 3, { type: 'session' }, ev('')], st(), at(15)), EMPTY());
  assert.deepEqual(N.schedule([ev('a', { expires: at(14) })], st(), at(15)), EMPTY());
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

test('livestream events: the 24 hours before a confirmed start, nothing else (idea 104)', () => {
  const start = Date.UTC(2027, 0, 15, 12, 0); // 20:00 UTC+8
  const g = (k) => ({ id: 'genshin', name: 'Genshin Impact', livestream: { known: [{ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8', confirmed: true, ...k }] } });
  const e = N.livestreamEvents([g()], start - 3600e3);
  assert.equal(e.length, 1);
  assert.equal(e[0].key, 'livestream:genshin:7.4');
  assert.equal(e[0].type, 'version');
  assert.equal(e[0].expires, start);
  assert.equal(e[0].title, 'Genshin Impact 7.4 livestream today');
  assert.match(e[0].body, /^Starts \d\d:\d\d your time\.$/);
  assert.equal(N.livestreamEvents([g()], start - 24 * 3600e3).length, 1, 'exactly 24 hours before');
  assert.deepEqual(N.livestreamEvents([g()], start - 24 * 3600e3 - 1), []);
  assert.deepEqual(N.livestreamEvents([g()], start), [], 'not at or after the start');
  assert.deepEqual(N.livestreamEvents([g()], start + 3600e3), []);
  assert.deepEqual(N.livestreamEvents([g({ confirmed: undefined })], start - 3600e3), [], 'unconfirmed');
  assert.deepEqual(N.livestreamEvents([g({ confirmed: false })], start - 3600e3), []);
  assert.deepEqual(N.livestreamEvents([g({ at: undefined, confirmed: undefined })], start - 3600e3), [], 'no time');
  assert.deepEqual(N.livestreamEvents([{ id: 'x' }, null], start), []);
  assert.deepEqual(N.livestreamEvents(undefined, start), []);
  assert.ok(N.TYPES.includes('version'), 'uses the existing type, no new one');
  assert.equal(require('../electron/notifygroups.cjs').groupOf('version'), 'versions');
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

test('notification settings: hours and master validation', () => {
  const d = {};
  assert.equal(settings.write(d, 'notify', true), true);
  assert.equal(settings.write(d, 'quietFrom', 22), true);
  assert.equal(settings.write(d, 'quietFrom', 24), false);
  assert.equal(settings.write(d, 'quietTo', 1.5), false);
  assert.equal(settings.write(d, 'notifyWish', true), false); // gammel nøkkel kan ikke lenger settes
  assert.equal(settings.read(d).quietFrom, 22);
  assert.equal(settings.read({}).notifyHold, true);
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

test('pref: every row in TYPE_INFO works, also types without a data source (Settings › Notifications crashed)', () => {
  for (const t of N.TYPE_INFO) {
    const p = N.pref(N.SETTINGS.defaults, t.id);
    assert.equal(typeof p.bell, 'boolean');
    assert.equal(typeof p.windows, 'boolean');
    if (!N.TYPES.includes(t.id)) assert.deepEqual(p, { bell: false, windows: false });
  }
  assert.deepEqual(N.pref({}, 'nope'), { bell: false, windows: false });
  assert.deepEqual(N.pref(null, 'scan'), { bell: true, windows: false });
});

// Idea 73: scanner reads reach the bell.
const SCAN_NOW = new Date(2026, 11, 18, 12, 0).getTime();
const sl = (min, over = {}) => ({ at: SCAN_NOW - min * 60e3, game: 'genshin', char: 'mualani', screen: 'weapon', status: 'saved', changed: 1, fields: ['weapon.id'], ms: 5, size: null, error: '', ...over });

test('scan is a notification type, bell on and Windows off by default, and available', () => {
  assert.ok(N.TYPES.includes('scan'));
  assert.deepEqual(N.SETTINGS.defaults.notifyTypes.scan, { bell: true, windows: false });
  assert.equal(N.TYPE_INFO.find((t) => t.id === 'scan').available, true);
});

test('scanEvents: attributes name the saved fields and group individual stats', () => {
  const body = (...fields) => N.scanEvents({
    entries: [sl(5, { screen: 'attributes', changed: fields.length, fields })],
  }, {}, SCAN_NOW)[0].body;
  assert.equal(body('level'), 'Level saved');
  assert.equal(body('stats'), 'Stats saved');
  assert.equal(body('level', 'stats'), 'Level, Stats saved');
  assert.equal(body('stat.hp', 'stat.atk', 'stats'), 'Stats saved');
  assert.equal(body('ascension'), 'Ascension saved');
});

test('scanEvents: one event per character per day with a stable key, href and merged labels', () => {
  const log = { entries: [sl(5, { fields: ['level'], screen: 'attributes' }), sl(10), sl(20, { fields: ['talents'], screen: 'talents' })] };
  const ev = N.scanEvents(log, { mualani: 'Mualani' }, SCAN_NOW);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].key, 'scan:mualani:2026-12-18');
  assert.equal(ev[0].type, 'scan');
  assert.equal(ev[0].title, 'Mualani updated');
  assert.equal(ev[0].body, 'Level, Weapon, Talents saved');
  assert.equal(ev[0].href, '#/game/genshin/scanner/activity');
  assert.deepEqual(N.scanEvents(log, { mualani: 'Mualani' }, SCAN_NOW).map((e) => e.key), [ev[0].key], 'same key every time');
});

test('scanEvents: other characters get their own event; unchanged, failed, corrected and unsure never fire', () => {
  const log = { entries: [sl(5, { char: 'furina' }), sl(6), sl(1, { status: 'unchanged', changed: 0 }), sl(2, { status: 'failed', changed: 0 }), sl(3, { status: 'unsure' }), sl(4, { status: 'corrected' }), sl(7, { status: 'saved', changed: 0 })] };
  assert.deepEqual(N.scanEvents(log, {}, SCAN_NOW).map((e) => e.key).sort(), ['scan:furina:2026-12-18', 'scan:mualani:2026-12-18']);
  assert.equal(N.scanEvents(log, {}, SCAN_NOW)[0].title.endsWith(' updated'), true);
});

test('scanEvents: nothing for reads older than 24 hours, and a new day is a new key', () => {
  assert.deepEqual(N.scanEvents({ entries: [sl(24 * 60 + 1)] }, {}, SCAN_NOW), []);
  const two = N.scanEvents({ entries: [sl(5), sl(20 * 60)] }, { mualani: 'M' }, SCAN_NOW);
  assert.deepEqual(two.map((e) => e.key), ['scan:mualani:2026-12-18', 'scan:mualani:2026-12-17']);
  assert.deepEqual(N.scanEvents(undefined, {}, SCAN_NOW), []);
  assert.deepEqual(N.scanEvents({ entries: [sl(5)] }, {}, NaN), []);
});

test('schedule sends scan to the bell only by default, and not at all when the type is off', () => {
  const ev = N.scanEvents({ entries: [sl(5)] }, { mualani: 'Mualani' }, SCAN_NOW);
  const r = N.schedule(ev, { settings: { notify: true, quietHours: false }, playing: [], notified: {} }, SCAN_NOW);
  assert.equal(r.bell.sent.length, 1);
  assert.deepEqual(r.send, []);
  const off = { ...N.SETTINGS.defaults.notifyTypes, scan: { bell: false, windows: false } };
  const none = N.schedule(ev, { settings: { notify: true, notifyTypes: off }, playing: [], notified: {} }, SCAN_NOW);
  assert.deepEqual([none.bell.sent, none.send, none.done], [[], [], []]);
  const done = N.schedule(ev, { settings: { notify: true }, playing: [], notified: { [ev[0].key]: 1 } }, SCAN_NOW);
  assert.deepEqual(done.bell.sent, [], 'already sent today');
});

test('saved notification settings from before scan existed keep their choices and get the scan default', () => {
  const old = Object.fromEntries(['session', 'reset', 'wish', 'version', 'events', 'stamina'].map((t) => [t, { bell: false, windows: false }]));
  const s = settings.read({ settings: { notifyTypes: old } });
  assert.deepEqual(s.notifyTypes.reset, { bell: false, windows: false });
  assert.deepEqual(s.notifyTypes.scan, { bell: true, windows: false });
  assert.deepEqual(N.migrate({ notifyTypes: { reset: { bell: 1 } } }).notifyTypes, { reset: { bell: 1 } }, 'junk is left for validation');
});

// Idea 74: values to check reach the bell.
const reviewItem = (over = {}) => ({ id: 'mualani|level', char: 'mualani', field: 'level', screen: 'attributes', at: SCAN_NOW - 60e3, raw: '90', value: 90, conf: 55, options: [80], ...over });

test('check is a notification type, bell on and Windows off by default, and available', () => {
  assert.ok(N.TYPES.includes('check'));
  assert.deepEqual(N.SETTINGS.defaults.notifyTypes.check, { bell: true, windows: false });
  assert.equal(N.TYPE_INFO.find((t) => t.id === 'check').available, true);
  assert.deepEqual(N.pref(null, 'check'), { bell: true, windows: false });
});

test('checkEvents: stable key per character, field and raw text, with title, body and link', () => {
  const ev = N.checkEvents({ items: [reviewItem(), reviewItem({ id: 'furina|talents', char: 'furina', field: 'talents', raw: '8/8/9', value: [8, 8, 9] })], choices: {} }, { mualani: 'Mualani' }, SCAN_NOW);
  const by = Object.fromEntries(ev.map((e) => [e.key, e]));
  const e = by['check:mualani:level:90'];
  assert.equal(e.type, 'check');
  assert.equal(e.title, "Check Mualani's level");
  assert.equal(e.body, 'Read as \u201c90\u201d');
  assert.equal(e.href, '#/game/genshin/scanner/review');
  assert.equal(by['check:furina:talents:8/8/9'].title, "Check furina's talents");
  assert.deepEqual(N.checkEvents({ items: [reviewItem()], choices: {} }, {}, SCAN_NOW).map((x) => x.key), ['check:mualani:level:90'], 'same key every time');
});

test('checkEvents: nothing for old items, bad input or a closed case', () => {
  assert.deepEqual(N.checkEvents({ items: [reviewItem({ at: SCAN_NOW - 25 * 3600e3 })], choices: {} }, {}, SCAN_NOW), []);
  assert.deepEqual(N.checkEvents(undefined, {}, SCAN_NOW), []);
  assert.deepEqual(N.checkEvents({ items: [], choices: {} }, {}, SCAN_NOW), []);
  assert.deepEqual(N.checkEvents({ items: [reviewItem()], choices: {} }, {}, NaN), []);
});

test('schedule sends check to the bell only by default and only once per key', () => {
  const ev = N.checkEvents({ items: [reviewItem()], choices: {} }, { mualani: 'Mualani' }, SCAN_NOW);
  const r = N.schedule(ev, { settings: { notify: true, quietHours: false }, playing: [], notified: {} }, SCAN_NOW);
  assert.equal(r.bell.sent.length, 1);
  assert.deepEqual(r.send, []);
  const again = N.schedule(ev, { settings: { notify: true }, playing: [], notified: { [ev[0].key]: 1 } }, SCAN_NOW);
  assert.deepEqual(again.bell.sent, []);
});

test('saved settings from before check existed keep their choices and get the check default', () => {
  const old = Object.fromEntries(['session', 'reset', 'wish', 'version', 'events', 'stamina', 'scan'].map((t) => [t, { bell: false, windows: false }]));
  const s = settings.read({ settings: { notifyTypes: old } });
  assert.deepEqual(s.notifyTypes.scan, { bell: false, windows: false });
  assert.deepEqual(s.notifyTypes.check, { bell: true, windows: false });
});

// Idea 77: a conflict between your value and a scan reaches the bell as a check event.
const confRec = (over = {}, m = {}) => ({ level: 80, cons: 1, talents: [8, 8, 8], updated: SCAN_NOW - 60e3, manual: { level: 90, at: SCAN_NOW - 3600e3, ...m }, ...over });

test('conflictEvents: one check event per conflict with a stable key, text and link', () => {
  const ev = N.conflictEvents({ mualani: confRec() }, { mualani: 'Mualani' }, SCAN_NOW);
  assert.equal(ev.length, 1);
  assert.deepEqual([ev[0].key, ev[0].type, ev[0].title, ev[0].body, ev[0].href], ['conflict:mualani:level:80', 'check', "Check Mualani's level", 'You set 90, the scanner read 80', '#/game/genshin/scanner/review']);
  const t = N.conflictEvents({ mualani: confRec({}, { level: undefined, talents: [8, 8, 9] }) }, {}, SCAN_NOW);
  assert.deepEqual([t[0].key, t[0].body], ['conflict:mualani:talents:8 / 8 / 8', 'You set 8 / 8 / 9, the scanner read 8 / 8 / 8']);
  assert.deepEqual(N.conflictEvents({ mualani: confRec() }, {}, SCAN_NOW).map((e) => e.key), [ev[0].key], 'same key every time');
});

test('conflictEvents: an unchanged read after a manual edit starts its own 24-hour window', () => {
  const lastRead = SCAN_NOW - 60e3;
  const records = { a: confRec({ updated: SCAN_NOW - 25 * 3600e3, lastRead }) };
  const events = N.conflictEvents(records, {}, SCAN_NOW);
  assert.equal(events.length, 1);
  assert.equal(events[0].expires, lastRead + 24 * 3600e3);
  assert.deepEqual(N.conflictEvents(records, {}, events[0].expires + 1), []);
});

test('conflictEvents: none for locked, kept or equal values, old scans or bad input', () => {
  assert.deepEqual(N.conflictEvents({ a: confRec({}, { locked: ['level'] }) }, {}, SCAN_NOW), []);
  assert.deepEqual(N.conflictEvents({ a: confRec({}, { keep: { level: 80 } }) }, {}, SCAN_NOW), []);
  assert.deepEqual(N.conflictEvents({ a: confRec({ level: 90 }) }, {}, SCAN_NOW), []);
  assert.deepEqual(N.conflictEvents({ a: confRec({ updated: SCAN_NOW - 25 * 3600e3 }) }, {}, SCAN_NOW), []);
  assert.deepEqual(N.conflictEvents(undefined, {}, SCAN_NOW), []);
  assert.deepEqual(N.conflictEvents({ a: confRec() }, {}, NaN), []);
  assert.deepEqual(N.conflictEvents({ a: null }, {}, SCAN_NOW), []);
});

// Spec 126: cooldowns reach the bell.
const CD_NOW = new Date(2026, 11, 18, 14, 20).getTime();
const cdGames = [{ id: 'genshin', name: 'Genshin Impact', cooldowns: [{ id: 'transformer', name: 'Parametric Transformer', hours: [166] }, { id: 'bounties', name: 'Reputation bounties', checklist: 'bounties' }] }];
const cdStore = (readyAt, atMs = readyAt - 166 * 3600e3) => ({ genshin: { transformer: { readyAt, at: atMs, src: 'manual' } } });

test('cooldown is a notification type: bell on, Windows off by default, with a Settings row', () => {
  assert.ok(N.TYPES.includes('cooldown'));
  assert.deepEqual(N.SETTINGS.defaults.notifyTypes.cooldown, { bell: true, windows: false });
  const row = N.TYPE_INFO.find((t) => t.id === 'cooldown');
  assert.deepEqual([row.label, row.text, row.available], ['Cooldowns', 'Something you started is ready again', true]);
});

test('cooldownEvents fires at readyAt, not before, not after 24 h', () => {
  const store = cdStore(CD_NOW);
  assert.equal(N.cooldownEvents(cdGames, store, CD_NOW - 1).length, 0, 'not before');
  const [e, ...rest] = N.cooldownEvents(cdGames, store, CD_NOW);
  assert.equal(rest.length, 0);
  assert.equal(e.type, 'cooldown');
  assert.equal(e.game, 'genshin');
  assert.equal(e.key, `cooldown:genshin:transformer:${CD_NOW}`);
  assert.equal(e.expires, CD_NOW + 24 * 3600e3);
  assert.equal(e.href, '#/game/genshin/today');
  assert.equal(e.title, 'Parametric Transformer is ready');
  assert.match(e.body, /^From what you confirmed \d\d:\d\d\. You may already have collected it\.$/);
  assert.equal(N.cooldownEvents(cdGames, store, CD_NOW + 24 * 3600e3 - 1).length, 1);
  assert.equal(N.cooldownEvents(cdGames, store, CD_NOW + 24 * 3600e3).length, 0, 'not after 24 h');
});

test('cooldownEvents skips idle, bounties, unknown ids, junk and a game without cooldowns', () => {
  assert.equal(N.cooldownEvents(cdGames, { genshin: { transformer: { readyAt: null, at: CD_NOW - 1000, src: 'manual' } } }, CD_NOW).length, 0, 'collected');
  assert.equal(N.cooldownEvents(cdGames, { genshin: { bounties: { readyAt: CD_NOW - 1000, at: CD_NOW - 2000, src: 'manual' } } }, CD_NOW).length, 0);
  assert.equal(N.cooldownEvents(cdGames, { genshin: { nope: { readyAt: CD_NOW - 1000, at: CD_NOW - 2000, src: 'manual' } } }, CD_NOW).length, 0);
  assert.equal(N.cooldownEvents([{ id: 'genshin' }], cdStore(CD_NOW), CD_NOW).length, 0);
  for (const x of [undefined, null, [], 'x']) assert.deepEqual(N.cooldownEvents(cdGames, x, CD_NOW), []);
  assert.deepEqual(N.cooldownEvents(undefined, cdStore(CD_NOW), CD_NOW), []);
  assert.deepEqual(N.cooldownEvents(cdGames, cdStore(CD_NOW), NaN), []);
});

test('cooldownEvents: starting again gives a new key, so it is announced again', () => {
  const a = N.cooldownEvents(cdGames, cdStore(CD_NOW), CD_NOW)[0].key;
  const b = N.cooldownEvents(cdGames, cdStore(CD_NOW + 3600e3), CD_NOW + 3600e3)[0].key;
  assert.notEqual(a, b);
});

test('a ready cooldown goes to the bell only by default, and once', () => {
  const events = N.cooldownEvents(cdGames, cdStore(CD_NOW), CD_NOW);
  const state = { settings: { notify: true }, playing: [], notified: {}, utcOffsetMin: 0 };
  const r = N.schedule(events, state, CD_NOW);
  assert.equal(r.bell.sent.length, 1);
  assert.equal(r.send.length, 0, 'no Windows popup by default');
  const again = N.schedule(events, { ...state, notified: N.markSent({}, r.done, CD_NOW) }, CD_NOW + 60e3);
  assert.equal(again.bell.sent.length, 0, 'only once');
  const muted = N.schedule(events, { ...state, settings: { notify: true, notifyMute: { genshin: true } } }, CD_NOW);
  assert.equal(muted.bell.sent.length, 0, 'muted games stay quiet');
});

test('saved notifyTypes from before cooldowns keep their choices and get the default for it', () => {
  const old = Object.fromEntries(N.TYPES.filter((t) => t !== 'cooldown').map((t) => [t, { bell: false, windows: false }]));
  const out = N.migrate({ notifyTypes: old });
  assert.deepEqual(out.notifyTypes.cooldown, { bell: true, windows: false });
  assert.deepEqual(out.notifyTypes.session, { bell: false, windows: false });
});

// Daily check-in (spec 129). Check-in day ends 00:00 UTC+8 = 16:00 UTC.
test('checkinEvents fires only in the last 6 hours, when today is not marked and a day was marked before', () => {
  const reset = { hour: 0, utcOffset: 8 };
  const games = [{ id: 'genshin', short: 'Genshin', name: 'Genshin Impact', checkin: { name: 'HoYoLAB daily check-in', url: null, reset } }, { id: 'nte', short: 'NTE' }];
  const used = { genshin: { since: '2026-12-01', days: ['2026-12-01'] } };
  const reset16 = Date.UTC(2026, 11, 18, 16);
  assert.deepEqual(N.checkinEvents(games, used, reset16 - 6 * 3600e3 - 1), [], 'more than 6 hours before');
  const [e] = N.checkinEvents(games, used, reset16 - 6 * 3600e3);
  assert.equal(e.type, 'checkin');
  assert.equal(e.key, 'checkin:genshin:2026-12-18');
  assert.equal(e.expires, reset16);
  assert.equal(e.href, '#/');
  assert.equal(e.game, 'genshin');
  assert.equal(e.title, 'Genshin check-in not marked');
  assert.match(e.body, /^The day ends \d\d:\d\d\. Open the check-in from Home\.$/);
  assert.equal(N.checkinEvents(games, used, reset16 - 1).length, 1);
  assert.deepEqual(N.checkinEvents(games, used, reset16), [], 'a new day has just started');
  assert.equal(N.checkinEvents(games, used, reset16 + 20 * 3600e3)[0].key, 'checkin:genshin:2026-12-19', 'the next day gives a new key');
});

test('checkinEvents stays quiet when today is marked, with zero stored days and for games without checkin', () => {
  const reset = { hour: 0, utcOffset: 8 };
  const games = [{ id: 'genshin', short: 'Genshin', checkin: { name: 'x', url: null, reset } }, { id: 'nte', short: 'NTE' }];
  const near = Date.UTC(2026, 11, 18, 14);
  assert.deepEqual(N.checkinEvents(games, { genshin: { since: '2026-12-01', days: ['2026-12-01', '2026-12-18'] } }, near), []);
  assert.deepEqual(N.checkinEvents(games, {}, near), []);
  assert.deepEqual(N.checkinEvents(games, { genshin: { since: '2026-12-01', days: [] } }, near), []);
  assert.deepEqual(N.checkinEvents(games, { nte: { since: '2026-12-01', days: ['2026-12-01'] } }, near), []);
  assert.deepEqual(N.checkinEvents(games, null, near), []);
  assert.deepEqual(N.checkinEvents(null, { genshin: { days: ['2026-12-01'] } }, near), []);
  assert.deepEqual(N.checkinEvents(games, { genshin: { days: ['2026-12-01'] } }, NaN), []);
});

test('the check-in type is bell only by default and follows schedule()', () => {
  assert.ok(N.TYPES.includes('checkin'));
  assert.deepEqual(N.pref({}, 'checkin'), { bell: true, windows: false });
  assert.ok(N.TYPE_INFO.some((t) => t.id === 'checkin' && t.label === 'Daily check-in' && t.text === "Today's check-in is not marked and the day ends soon"));
  const e = { key: 'checkin:genshin:2026-12-18', type: 'checkin', game: 'genshin', title: 't', body: 'b' };
  const r = N.schedule([e], { settings: { notify: true }, notified: {} }, at(15));
  assert.equal(r.bell.sent.length, 1);
  assert.equal(r.send.length, 0, 'no Windows popup by default');
  const muted = N.schedule([e], { settings: { notifyMute: { genshin: true } }, notified: {} }, at(15));
  assert.equal(muted.bell.sent.length, 0);
  const off = N.schedule([e], { settings: { notifyTypes: { ...N.SETTINGS.defaults.notifyTypes, checkin: { bell: false, windows: false } } }, notified: {} }, at(15));
  assert.equal(off.bell.sent.length, 0);
});

test('old saved notifyTypes without checkin get the bell-only default', () => {
  const old = Object.fromEntries(N.TYPES.filter((t) => t !== 'checkin').map((t) => [t, { bell: true, windows: true }]));
  const m = N.migrate({ notifyTypes: old });
  assert.deepEqual(m.notifyTypes.checkin, { bell: true, windows: false });
  assert.deepEqual(m.notifyTypes.session, { bell: true, windows: true });
});

test('rest drops reminders including held ones for just one game', () => {
  const breaks = { trips: [{ game: 'g', from: '2026-12-18', to: '2026-12-18' }] };
  const events = ['reset','stamina','check','cooldown','checkin','version'].map(type => ev(type, { type, game: 'g' }));
  events.push(ev('other', { type: 'reset', game: 'h' }));
  for (const playing of [true, false]) {
    const result = N.schedule(events, st({}, { breaks, playing }), at(12));
    assert.deepEqual(result, N.schedule(events.slice(-2), st({}, { playing }), at(12)));
  }
});

test('a cooldown ready on a rest day stays silent on first launch after midnight', () => {
  const ready = at(23, 55);
  const now = ready + 10 * 60000;
  const events = N.cooldownEvents(cdGames, cdStore(ready), now);
  assert.equal(events.length, 1);
  assert.equal(N.schedule(events, st(), now).bell.sent.length, 1);
  for (const day of ['2026-12-18', '2026-12-19']) {
    const state = st({}, { breaks: { rest: [day] } });
    assert.deepEqual(N.schedule(events, state, now), N.schedule([], state, now));
  }
});

test('own timers with a common deadline each get a distinct cooldown notification for one day', () => {
  const t = Date.UTC(2026, 11, 18);
  const game = { id: 'p', cooldowns: [{ id: 'c', name: 'Crops', own: true }] };
  const list = ['Plot', ''].map((label, i) => ({ at: t - 10 + i, label, readyAt: t, src: 'manual' }));
  const events = now => N.cooldownEvents([game], { p: { c: { list } } }, now);
  assert.deepEqual(events(t - 1), []);
  assert.deepEqual(events(t).map(e => e.title), ['Plot is ready', 'Crops is ready']);
  assert.deepEqual(events(t).map(e => e.key), list.map(i => 'cooldown:p:c:' + t + ':' + i.at));
  assert.deepEqual(events(t + 86400000), []);
});

test('identical garden timers survive reload and deleting one only notifies the survivor once', () => {
  const C = require('../electron/cooldowns.cjs');
  const games = [{ id: 'p', cooldowns: [{ id: 'c', name: 'Crops', own: true }] }];
  const add = { add: { label: 'Plot', readyAt: at(12) } };
  const apply = (data, action, now) => C.applyCooldown(data, games, 'p', 'c', action, now);
  const first = apply({}, add, at(11));
  const both = apply(first, add, at(11, 5));
  const reopened = C.read(JSON.parse(JSON.stringify(both)), games, at(11, 10));
  assert.equal(N.cooldownEvents(games, reopened, at(12)).length, 2);
  const remaining = apply(reopened, { remove: at(11) }, at(11, 10));
  const events = N.cooldownEvents(games, remaining, at(12));
  const result = N.schedule(events, st(), at(12));
  assert.deepEqual(keys(result.bell.sent), ['cooldown:p:c:' + at(12) + ':' + at(11, 5)]);
  const notified = N.markSent({}, result.done, at(12));
  const state = JSON.parse(JSON.stringify(st({}, { notified })));
  assert.deepEqual(N.schedule(events, state, at(12, 1)), N.schedule([], state, at(12, 1)));
});
