import { test } from 'node:test';
import assert from 'node:assert/strict';
import { incomeUntil, needFor, allocate, nextPatch, weekly, summary, daysBetween, walletValue, netByVersion, averageNet, reserveStatus, crossGame, ownPace, incomeFor, drawOrder, runwayGame, runway, runwayText, conflictText } from '../src/savings.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const MODEL = { income: [
  { id: 'daily', name: 'Daily', amount: 60, unit: 'currency', per: 'day' },
  { id: 'welkin', name: 'Welkin', amount: 90, unit: 'currency', per: 'day', toggle: 'welkin' },
  { id: 'abyss', name: 'Abyss', amount: 600, unit: 'currency', per: 'month', on: [1, 16] },
  { id: 'shop', name: 'Shop', amount: 5, unit: 'pull', per: 'month', on: [1] },
] };
const BANNER = { id: 'character', hard: 90, soft: 74, guarantee: true };

test('income across a month boundary counts days and monthly credits after from, up to and including to', () => {
  const r = incomeUntil(MODEL, {}, at(2026, 12, 28), at(2027, 1, 3));
  assert.equal(r.days, 6);
  const by = Object.fromEntries(r.lines.map((l) => [l.id, l.amount]));
  assert.equal(by.daily, 360);
  assert.equal(by.abyss, 600); // bare 1. januar
  assert.equal(by.shop, 5);
  assert.equal(by.welkin, undefined);
  assert.equal(r.currency, 960);
  assert.equal(r.pulls, 6 + 5);
});

test('income: credit day equal to from is not counted, to is; welkin and extra toggles', () => {
  const r = incomeUntil(MODEL, { welkin: true, extra: 10 }, at(2026, 12, 16), at(2026, 12, 17));
  const by = Object.fromEntries(r.lines.map((l) => [l.id, l.amount]));
  assert.equal(by.abyss, 0);
  assert.equal(by.welkin, 90);
  assert.equal(by.extra, 10);
  assert.equal(incomeUntil(MODEL, {}, at(2026, 12, 15), at(2026, 12, 16)).lines.find((l) => l.id === 'abyss').amount, 600);
});

test('income: DST week and to before from give sane values', () => {
  assert.equal(daysBetween(at(2026, 3, 25, 23), at(2026, 3, 30, 1)), 5);
  const r = incomeUntil(MODEL, {}, at(2026, 12, 20), at(2026, 12, 10));
  assert.equal(r.days, 0);
  assert.equal(r.pulls, 0);
  assert.equal(incomeUntil(null, null, 1, 2).pulls, 0);
});

test('needFor: guarantee and pity math', () => {
  assert.deepEqual(needFor(BANNER, 0, false), { best: 74, worst: 180 });
  assert.deepEqual(needFor(BANNER, 34, true), { best: 40, worst: 56 });
  assert.deepEqual(needFor(BANNER, 34, false), { best: 40, worst: 146 });
  assert.deepEqual(needFor(BANNER, 80, false), { best: 1, worst: 100 });
  assert.deepEqual(needFor(BANNER, NaN, false), { best: 74, worst: 180 });
  assert.deepEqual(needFor({ hard: 80, soft: 65 }, 10, true), { best: 55, worst: 70 }); // uten garantiregel
});

test('allocate: cumulative targets, first gets pity, the rest start fresh', () => {
  const t = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const r = allocate(t, BANNER, { pity: 34, guaranteed: true }, 142, 187);
  assert.deepEqual(r.map((x) => x.worstCum), [56, 236, 416]);
  assert.deepEqual(r.map((x) => x.bestCum), [40, 114, 188]);
  assert.deepEqual(r.map((x) => x.now), ['covered', 'maybe', 'short']);
  assert.deepEqual(r.map((x) => x.patch), ['covered', 'maybe', 'short']);
  assert.deepEqual(r.map((x) => x.short), [0, 49, 229]);
});

test('allocate: empty wishlist and no patch', () => {
  assert.deepEqual(allocate([], BANNER, {}, 10, null), []);
  assert.deepEqual(allocate(undefined, BANNER, {}, 10), []);
  const [x] = allocate([{ id: 'a', name: 'A' }], BANNER, {}, 100, null);
  assert.equal(x.patch, null);
  assert.equal(x.now, 'maybe');
  assert.equal(x.short, 80);
});

test('nextPatch: known, expected by cycle, and none', () => {
  const g = { id: 'x', patches: { cycle: 42, known: [['1.0', '2026-12-01'], ['1.1', '2027-01-12']] } };
  assert.deepEqual(nextPatch(g, at(2026, 12, 5)), { version: '1.1', day: at(2027, 1, 12, 0), expected: false });
  const e = nextPatch(g, at(2027, 1, 12));
  assert.equal(e.expected, true);
  assert.equal(e.day, at(2027, 2, 23, 0));
  assert.equal(nextPatch({ id: 'y' }, 0), null);
  assert.equal(nextPatch({ id: 'y', patches: { known: [['1', '2026-01-01']] } }, at(2026, 6, 1)), null);
});

test('weekly: starts today and ends on the goal day', () => {
  const w = weekly(MODEL, {}, 100, at(2026, 12, 20), at(2026, 12, 31));
  assert.equal(w[0].pulls, 100);
  assert.equal(w.length, 3);
  assert.equal(w[2].day, at(2026, 12, 31, 0));
  assert.deepEqual(weekly(MODEL, {}, 100, 5, 5), []);
});

test('summary: wallet, pity, patch projection; empty state; game without patches', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { known: [['1.1', '2027-01-03']] } };
  const now = at(2026, 12, 28);
  const s = summary(game, { wallet: { currency: 1600, items: 2 }, pity: { character: 34 }, guaranteed: { character: true } }, {}, ['a'], { a: 'Aya' }, now);
  assert.equal(s.have, 12);
  assert.equal(s.pity, 34);
  assert.equal(s.guaranteed, true);
  assert.equal(s.daysLeft, 6);
  assert.equal(s.byPatch, 12 + 11);
  assert.equal(s.targets[0].name, 'Aya');
  const e = summary(game, undefined, undefined, undefined, undefined, now);
  assert.equal(e.have, null);
  assert.deepEqual(e.targets, []);
  const n = summary({ ...game, patches: undefined }, {}, {}, ['a'], {}, now);
  assert.equal(n.patch, null);
  assert.equal(n.income, null);
  assert.equal(n.byPatch, null);
  assert.deepEqual(n.series, []);
  assert.equal(n.targets[0].name, 'a');
});

test('summary without a wallet is unknown, not 0, but income is still estimated', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { known: [['1.1', '2027-01-03']] } };
  const s = summary(game, undefined, {}, ['a', 'b'], { a: 'Aya' }, at(2026, 12, 28));
  assert.equal(s.have, null);
  assert.equal(s.byPatch, null);
  assert.deepEqual(s.series, []);
  assert.ok(s.income.pulls > 0);
  for (const t of s.targets) { assert.equal(t.now, 'unknown'); assert.equal(t.patch, 'unknown'); assert.equal(t.short, null); }
  const k = summary(game, { wallet: { currency: 0, items: 0 } }, {}, ['a'], {}, at(2026, 12, 28));
  assert.equal(k.have, 0);
  assert.equal(k.targets[0].now, 'short');
  assert.equal(k.series.length > 0, true);
});

test('incomeUntil skips lines whose id is an event id and lists them in skipped', () => {
  const plain = incomeUntil(MODEL, { extra: 10 }, at(2026, 12, 28), at(2027, 1, 3));
  assert.deepEqual(plain.skipped, []);
  const same = incomeUntil(MODEL, { extra: 10 }, at(2026, 12, 28), at(2027, 1, 3), 160, new Set());
  assert.equal(same.pulls, plain.pulls);
  const r = incomeUntil(MODEL, { extra: 10 }, at(2026, 12, 28), at(2027, 1, 3), 160, new Set(['daily', 'extra']));
  assert.deepEqual(r.skipped, ['daily', 'extra']);
  assert.equal(r.lines.some((l) => l.id === 'daily' || l.id === 'extra'), false);
  assert.ok(r.currency < plain.currency);
});

test('summary passes event ids on, so a reward is not counted twice', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { known: [['1.1', '2027-01-03']] } };
  const w = { wallet: { currency: 160 } };
  const a = summary(game, w, {}, [], {}, at(2026, 12, 28));
  const b = summary(game, w, {}, [], {}, at(2026, 12, 28), 160, [{ id: 'daily' }]);
  assert.ok(b.income.pulls < a.income.pulls);
  assert.deepEqual(b.income.skipped, ['daily']);
});

// ---- Net income by version (idé 124) ----
const NM = { income: [{ id: 'daily', name: 'Daily', amount: 60, unit: 'currency', per: 'day' }, { id: 'shop', name: 'Shop', amount: 5, unit: 'pull', per: 'month', on: [28] }] };
const ver = (name, start, end, now = false, elapsed) => ({ name, start, end, now, days: Math.round((end - start) / 86400000), elapsed: elapsed ?? Math.round((end - start) / 86400000) });
const V1 = ver('7.1', at(2026, 10, 1, 0), at(2026, 11, 1, 0)); // 31 dager, avsluttet
const V2 = ver('7.2', at(2026, 11, 1, 0), at(2026, 12, 1, 0)); // 30 dager, avsluttet
const V3 = ver('7.3', at(2026, 12, 1, 0), at(2027, 1, 1, 0), true, 18);
const rd = (t, currency, items = 0) => ({ at: t, currency, items, src: 'manual' });

test('walletValue counts items at the rate and treats a missing number as 0', () => {
  assert.equal(walletValue({ currency: 1000, items: 2 }, 160), 1320);
  assert.equal(walletValue({ items: 3 }, 160), 480);
  assert.equal(walletValue({ currency: 50 }, 160), 50);
  assert.equal(walletValue({ currency: 0, items: 1 }, 0), 160, 'a bad rate falls back to 160');
});

test('netByVersion: two readings in one version give net, est, diff and covered days', () => {
  const [row] = netByVersion([rd(at(2026, 12, 2), 1600), rd(at(2026, 12, 12), 3200)], [V3], NM, {});
  assert.equal(row.net, 1600);
  assert.equal(row.est, 600); // 10 dager x 60
  assert.equal(row.diff, 1000);
  assert.equal(row.coveredDays, 10);
  assert.equal(row.readings, 2);
  assert.equal(row.days, 18);
  assert.equal(row.crossing, 0);
  assert.equal(row.state, 'partial'); // 10 av 18 dager
});

test('netByVersion: three readings sum two spans and items count at the rate', () => {
  const log = [rd(at(2026, 12, 2), 1000, 0), rd(at(2026, 12, 6), 1200, 1), rd(at(2026, 12, 12), 1500, 1)];
  const [row] = netByVersion(log, [V3], NM, {}, 160);
  assert.equal(row.net, (1200 + 160 - 1000) + 300);
  assert.equal(row.est, 4 * 60 + 6 * 60);
  assert.equal(row.coveredDays, 10);
});

test('netByVersion: an unsorted log is sorted first', () => {
  const [row] = netByVersion([rd(at(2026, 12, 12), 3200), rd(at(2026, 12, 2), 1600)], [V3], NM, {});
  assert.equal(row.net, 1600);
});

test('netByVersion: zero or one reading is unknown with null numbers, never 0', () => {
  const none = netByVersion([], [V3], NM, {});
  assert.deepEqual([none[0].state, none[0].net, none[0].est, none[0].diff, none[0].coveredDays], ['unknown', null, null, null, 0]);
  const one = netByVersion([rd(at(2026, 12, 2), 1600)], [V3], NM, {});
  assert.equal(one[0].state, 'unknown');
  assert.equal(one[0].net, null);
  assert.equal(one[0].readings, 1);
});

test('netByVersion: a span over a version boundary counts nowhere and the later version gets crossing 1', () => {
  const log = [rd(at(2026, 11, 20), 5000), rd(at(2026, 12, 3), 900)];
  const rows = netByVersion(log, [V2, V3], NM, {});
  assert.deepEqual(rows.map((r) => r.name), ['7.3', '7.2'], 'newest first');
  assert.equal(rows[0].crossing, 1);
  assert.equal(rows[0].net, null);
  assert.equal(rows[1].crossing, 0);
  assert.equal(rows[1].state, 'unknown');
});

test('netByVersion: the boundary instant belongs to the later version', () => {
  const rows = netByVersion([rd(at(2026, 11, 30), 100), rd(V3.start, 200), rd(at(2026, 12, 5), 300)], [V2, V3], NM, {});
  assert.equal(rows[0].crossing, 1);
  assert.equal(rows[0].net, 100);
  assert.equal(rows[0].readings, 2);
});

test('netByVersion: partial under 80 percent of days and full at 80 percent', () => {
  const v = ver('7.4', at(2027, 1, 1, 0), at(2027, 1, 11, 0)); // 10 dager
  const eight = netByVersion([rd(at(2027, 1, 1), 100), rd(at(2027, 1, 9), 200)], [v], NM, {})[0];
  assert.equal(eight.coveredDays, 8);
  assert.equal(eight.state, 'full');
  const seven = netByVersion([rd(at(2027, 1, 1), 100), rd(at(2027, 1, 8), 200)], [v], NM, {})[0];
  assert.equal(seven.state, 'partial');
});

test('netByVersion: a negative net after spending keeps its sign and gives a negative diff', () => {
  const [row] = netByVersion([rd(at(2026, 12, 2), 5000), rd(at(2026, 12, 4), 1000)], [V3], NM, {});
  assert.equal(row.net, -4000);
  assert.equal(row.diff, -4000 - 120);
});

test('netByVersion: event ids that match a model id lower the estimate (M2 guard)', () => {
  const log = [rd(at(2026, 12, 2), 0), rd(at(2026, 12, 12), 500)];
  const base = netByVersion(log, [V3], NM, {})[0];
  const guarded = netByVersion(log, [V3], NM, {}, 160, new Set(['daily']))[0];
  assert.equal(base.est, 600);
  assert.equal(guarded.est, 0);
  assert.equal(guarded.diff, 500);
});

test('netByVersion: the Welkin setting and extra income raise est like the rest of Savings', () => {
  const m = { income: [{ id: 'welkin', name: 'Welkin', amount: 90, unit: 'currency', per: 'day', toggle: 'welkin' }] };
  const log = [rd(at(2026, 12, 2), 0), rd(at(2026, 12, 4), 0)];
  assert.equal(netByVersion(log, [V3], m, {})[0].est, 0);
  assert.equal(netByVersion(log, [V3], m, { welkin: true, extra: 10 })[0].est, 200);
});

test('netByVersion: empty versions gives [] and a reading outside every version is ignored', () => {
  assert.deepEqual(netByVersion([rd(at(2026, 12, 2), 1)], [], NM, {}), []);
  assert.deepEqual(netByVersion(null, [V3], NM, {})[0].state, 'unknown');
  const rows = netByVersion([rd(at(2026, 9, 1), 1), rd(at(2026, 9, 5), 9)], [V3], NM, {});
  assert.equal(rows[0].state, 'unknown');
  assert.equal(rows[0].readings, 0);
});

test('netByVersion: a reading before the first version and one inside is not a crossing', () => {
  const rows = netByVersion([rd(at(2026, 9, 1), 1), rd(at(2026, 12, 5), 9)], [V3], NM, {});
  assert.equal(rows[0].crossing, 0);
});

test('netByVersion: a DST change inside a span does not change coveredDays', () => {
  const v = ver('x', new Date(2026, 2, 1).getTime(), new Date(2026, 3, 30).getTime());
  const row = netByVersion([rd(new Date(2026, 2, 25, 12).getTime(), 100), rd(new Date(2026, 2, 30, 12).getTime(), 400)], [v], NM, {})[0];
  assert.equal(row.coveredDays, 5);
  assert.equal(row.est, 5 * 60 + 5 * 160, 'five daily credits plus the 28th shop fates');
});

test('averageNet uses ended full versions only and returns null with none', () => {
  const row = (o) => ({ now: false, state: 'full', net: 1000, ...o });
  assert.equal(averageNet([row({ net: 1000 }), row({ net: 2000 })]), 1500);
  assert.equal(averageNet([row({ net: 1000 }), row({ now: true, net: 9000 }), row({ state: 'partial', net: 9000 }), row({ state: 'unknown', net: null })]), 1000);
  assert.equal(averageNet([row({ now: true }), row({ state: 'partial' }), row({ state: 'unknown', net: null })]), null);
  assert.equal(averageNet([]), null);
  assert.equal(averageNet(undefined), null);
  assert.equal(averageNet([row({ net: -600 }), row({ net: 100 })]), -250);
});

test('reserveStatus: free pulls before the reserve and the shortfall', () => {
  assert.deepEqual(reserveStatus(120, 90), { set: true, reserve: 90, free: 30, short: 0 });
  assert.equal(reserveStatus(120, 110).free, 10);
  assert.deepEqual(reserveStatus(120, 150), { set: true, reserve: 150, free: 0, short: 30 });
  assert.deepEqual(reserveStatus(90, 90), { set: true, reserve: 90, free: 0, short: 0 });
  assert.deepEqual(reserveStatus(null, 90), { set: true, reserve: 90, free: null, short: null });
});

test('reserveStatus: no valid reserve means not set and everything is free', () => {
  for (const r of [0, undefined, -5, 1.5, '90', null]) assert.deepEqual(reserveStatus(120, r), { set: false, reserve: 0, free: 120, short: 0 });
  assert.deepEqual(reserveStatus(null, 0), { set: false, reserve: 0, free: null, short: 0 });
});

test('summary: reserve fields, no reserveByPatch without patch date or wallet, targets unchanged by the reserve', () => {
  const game = { id: 'g', pulls: { rate: 160, banners: [BANNER] }, savings: MODEL, patches: { cycle: 42, known: [['5.0', '2026-01-20']] } };
  const now = at(2026, 1, 10);
  const wallet = { wallet: { currency: 19200, items: 0 }, pity: { character: 10 } };
  const names = { a: 'A', b: 'B' };
  const plain = summary(game, wallet, {}, ['a', 'b'], names, now);
  const kept = summary(game, wallet, { reserve: 50 }, ['a', 'b'], names, now);
  assert.deepEqual(kept.targets, plain.targets);
  assert.deepEqual(kept.series, plain.series);
  assert.deepEqual(kept.reserve, { set: true, reserve: 50, free: 70, short: 0 });
  assert.equal(kept.reserveByPatch.free, kept.byPatch - 50);
  assert.equal(kept.pityKnown, true);
  assert.equal(plain.reserve.set, false);
  assert.equal(summary(game, null, { reserve: 5 }, [], names, now).reserveByPatch, null);
  assert.equal(summary(game, null, { reserve: 5 }, [], names, now).pityKnown, false);
  const noPatch = summary({ ...game, patches: undefined }, wallet, { reserve: 5 }, [], names, now);
  assert.equal(noPatch.reserveByPatch, null);
});

test('reserveWishlist: the demo wishlist only feeds the Reserve odds when the whole estimate is demo', async () => {
  const { reserveWishlist } = await import('../src/savings.js');
  const demo = ['neuvillette', 'mavuika'];
  assert.deepEqual(reserveWishlist(demo, true, false, { reserve: 90 }), [], 'personal wallet, personal reserve');
  assert.deepEqual(reserveWishlist(demo, true, true, { reserve: 90 }), [], 'demo pulls but personal reserve');
  assert.deepEqual(reserveWishlist(demo, true, false, { reserve: 10, demoReserve: true }), [], 'personal wallet over the demo reserve');
  assert.deepEqual(reserveWishlist(demo, true, true, { reserve: 10, demoReserve: true }), demo, 'all demo');
  assert.deepEqual(reserveWishlist(['furina'], false, false, { reserve: 90 }), ['furina'], 'own wishlist always counts');
  assert.deepEqual(reserveWishlist(undefined, true, false, {}), []);
});

// ---- crossGame (Home › Pull savings) ----
const CG_NOW = at(2026, 12, 18);
const cgGame = (id, extra = {}) => ({ id, name: id, pulls: { rate: 160, currency: 'Primogems', item: 'Intertwined Fate' }, ...extra });
const cgMods = { a: { characters: [{ id: 'furina', name: 'Furina' }], features: ['savings'] }, b: { features: [] } };
const cgState = (extra = {}) => ({ games: [cgGame('a'), cgGame('b'), { id: 'c', name: 'c' }], sessions: [], pulls: { a: { wallet: { currency: 3840, items: 0 } } }, ...extra });

test('crossGame: games with pulls only, in order', () => {
  assert.deepEqual(crossGame(cgState(), cgMods, CG_NOW).map((r) => r.game.id), ['a', 'b']);
});
test('crossGame: have, currency and items, missing wallet is null', () => {
  const [a, b] = crossGame(cgState(), cgMods, CG_NOW);
  assert.equal(a.have, 24); assert.equal(a.currency, 3840); assert.equal(a.items, 0);
  assert.equal(a.currencyName, 'Primogems'); assert.equal(a.itemName, 'Intertwined Fates');
  assert.equal(b.have, null); assert.equal(b.currency, null); assert.equal(b.items, null);
  const [only] = crossGame(cgState({ pulls: { a: { wallet: { items: 3 } } } }), cgMods, CG_NOW);
  assert.equal(only.have, 3); assert.equal(only.currency, null);
});
test('crossGame: at is the newest log entry', () => {
  const log = { a: [{ at: 5 }, { at: 90 }, { at: 40 }], b: [] };
  const [a, b] = crossGame(cgState({ walletLog: log }), cgMods, CG_NOW);
  assert.equal(a.at, 90); assert.equal(b.at, null);
});
test('crossGame: target from first wishlist id', () => {
  const rows = (w) => crossGame(cgState({ wishlist: w }), cgMods, CG_NOW);
  assert.equal(rows({ a: ['furina', 'x'] })[0].target, 'Furina');
  assert.equal(rows({ a: [] })[0].target, null);
  assert.equal(rows({ a: ['nobody'] })[0].target, null);
  assert.equal(rows({ b: ['furina'] })[1].target, null);
});
test('crossGame: a demo wishlist is not a target next to a wallet the user saved, but is with the demo wallet', () => {
  const own = crossGame(cgState({ wishlist: { a: ['furina'] }, wishlistDemo: ['a'], pullsDemo: [] }), cgMods, CG_NOW);
  assert.equal(own[0].target, null);
  const sample = crossGame(cgState({ wishlist: { a: ['furina'] }, wishlistDemo: ['a'], pullsDemo: ['a'] }), cgMods, CG_NOW);
  assert.equal(sample[0].target, 'Furina');
  assert.equal(crossGame(cgState({ wishlist: { a: ['furina'] }, wishlistDemo: [], pullsDemo: [] }), cgMods, CG_NOW)[0].target, 'Furina');
});
test('crossGame: href by savings feature', () => {
  const [a, b] = crossGame(cgState(), cgMods, CG_NOW);
  assert.equal(a.href, '#/game/a/pulls/savings'); assert.equal(b.href, '#/game/b/pulls/pity');
});
test('crossGame: hidden games are left out', () => {
  const rows = crossGame(cgState({ shelf: { a: { status: 'dropped', at: 1 } } }), cgMods, CG_NOW);
  assert.deepEqual(rows.map((r) => r.game.id), ['b']);
  assert.equal(rows[0].reserve, null);
});
test('crossGame: reserve per game from savings (personal balance)', () => {
  const rows = (savings, pulls) => crossGame(cgState({ savings, pulls: pulls || { a: { wallet: { items: 120 } }, b: { wallet: { items: 120 } } } }), cgMods, CG_NOW);
  const [a, b] = rows({ a: { reserve: 90 } });
  assert.equal(a.reserve.free, 30); assert.equal(a.reserve.reserve, 90); assert.equal(b.reserve, null);
  assert.equal(rows({ a: { welkin: true } })[0].reserve, null, 'no reserve set');
  assert.equal(rows({ a: { reserve: 150 } })[0].reserve.free, 0);
  const none = crossGame(cgState({ savings: { a: { reserve: 90 } }, pulls: {} }), cgMods, CG_NOW)[0];
  assert.equal(none.have, null); assert.equal(none.reserve.free, null, 'no wallet: Unknown, never 0');
});
test('crossGame: demo wallet only measures the demo reserve; a personal reserve is Unknown', () => {
  const st = (settings) => cgState({ pullsDemo: ['a'], pulls: { a: { wallet: { items: 120 } } }, savings: { a: settings } });
  assert.equal(crossGame(st({ reserve: 90, demoReserve: true }), cgMods, CG_NOW)[0].reserve.free, 30);
  const personal = crossGame(st({ reserve: 90 }), cgMods, CG_NOW)[0];
  assert.equal(personal.have, 120); assert.equal(personal.reserve.free, null);
});
test('crossGame: bad input never throws', () => {
  for (const s of [null, undefined, {}, { games: 'x' }]) assert.deepEqual(crossGame(s, {}, CG_NOW), []);
  const rows = crossGame({ games: [cgGame('a'), null], pulls: 'x', walletLog: 5, wishlist: 5 }, undefined, CG_NOW);
  assert.equal(rows.length, 1); assert.equal(rows[0].have, null);
});

// ---- Home › Pull savings: demo and own data stay apart (PR 279 review) ----
import { createRequire } from 'node:module';
const cjs = createRequire(import.meta.url);
const demoMod = cjs('../electron/demo.cjs');
const WalletLogMod = cjs('../electron/walletlog.cjs');
const DEMO_NOW = Date.UTC(2026, 11, 18, 12);
const genshin = { id: 'genshin', name: 'Genshin', pulls: { rate: 160, currency: 'Primogems', item: 'Intertwined Fate', pity: {}, banners: [] } };
const demoMods = { genshin: { characters: [{ id: 'neuvillette', name: 'Neuvillette' }], features: ['savings'] } };
// What main state() hands the renderer for the fields crossGame reads.
const homeState = (data, demoOn, now) => {
  const s = demoMod.savingsSources(data, demoOn, now);
  return { games: [genshin], sessions: [], pulls: s.pulls, wishlist: s.wishlist, wishlistDemo: s.wishlistDemo, pullsDemo: s.pullsDemo, walletLogDemo: s.walletLogDemo,
    walletLog: Object.fromEntries(Object.keys(s.walletLog).map((id) => [id, WalletLogMod.readLog(s.walletLog, id, now)])) };
};
const row = (st, now) => { const [r] = crossGame(st, demoMods, now); return { have: r.have, currency: r.currency, items: r.items, at: r.at, target: r.target }; };

test('crossGame: saving a wallet from demo gives the same Home row at once as after a reload', () => {
  const data = { wishlist: {}, pulls: {}, walletLog: {} };
  const before = row(homeState(data, true, DEMO_NOW), DEMO_NOW);
  assert.equal(before.target, 'Neuvillette'); // demo wallet + demo wishlist
  const saveAt = DEMO_NOW + 1000;
  const saved = demoMod.savePulls(data, [genshin], 'genshin', { wallet: { currency: 1600, items: 2 } }, true, saveAt);
  assert.ok(saved);
  const after = { ...data, pulls: saved.pulls, walletLog: saved.walletLog };
  const immediate = row(homeState(after, true, saveAt), saveAt);
  // A reload rebuilds the state from the stored data alone (JSON round trip, later clock).
  const reloaded = row(homeState(JSON.parse(JSON.stringify(after)), true, saveAt), saveAt);
  assert.deepEqual(immediate, reloaded);
  assert.equal(immediate.have, 12);
  assert.equal(immediate.at, saveAt); // the date of the user's own reading, not the demo log
  assert.equal(immediate.target, null); // the demo wishlist target is gone with the demo wallet
  const s = homeState(after, true, saveAt);
  assert.deepEqual(s.pullsDemo, ['hsr']);
});

test('crossGame: a real wishlist without a wallet gets no demo balance', () => {
  const data = { wishlist: { genshin: ['neuvillette'] }, pulls: {}, walletLog: {} };
  const s = homeState(data, true, DEMO_NOW);
  assert.deepEqual(s.pullsDemo, ['genshin', 'hsr']); // the Pulls page still shows the sample wallet
  assert.deepEqual(s.wishlistDemo, ['hsr']);
  const r = row(s, DEMO_NOW);
  assert.equal(r.have, null);
  assert.equal(r.currency, null);
  assert.equal(r.items, null);
  assert.equal(r.at, null);
  assert.equal(r.target, 'Neuvillette');
});

// ---- Replace → restart: one composed state feeds both Savings (own history kept) and Home (no personal date next to demo pulls) ----
import { render } from './helpers/render.mjs';
const SAVED_AT = Date.UTC(2026, 11, 17, 14, 37); // not on the demo log's 09:00 grid
const homeHtml = (state, now) => render('../../src/pages/Home.jsx', { state, now }, 'PullSavingsWidget');

test('Replace with an empty balance, restart with demo on: Savings keeps own readings, Home shows no personal date with demo pulls', async () => {
  const readings = [{ at: SAVED_AT - 86400000, currency: 1600, items: 0, src: 'manual' }, { at: SAVED_AT, currency: 3200, items: 0, src: 'manual' }];
  const replaced = { pulls: {}, walletLog: { genshin: readings }, wishlist: {} }; // Replace emptied the balance, the log stayed
  const reloaded = JSON.parse(JSON.stringify(replaced)); // restart: the store is read again
  const s = homeState(reloaded, true, DEMO_NOW);
  assert.deepEqual(s.pullsDemo, ['genshin', 'hsr']);
  // (a) Savings data and render keep both personal readings and the 1600 balance
  assert.deepEqual(s.walletLog.genshin, readings);
  const g = cjs('../electron/games/index.cjs').find((x) => x.id === 'genshin');
  const sav = await render('../../src/pages/Savings.jsx', { game: g, mod: null, value: undefined, settings: {}, setSettings() {}, wishlist: [], events: [], walletLog: s.walletLog.genshin, now: SAVED_AT + 1000 });
  assert.match(sav.slice(sav.indexOf('Net income by version')), /1,600 Primogems/);
  assert.equal(sav.includes('No wallet history yet'), false);
  // (b) Home shows the demo wallet and no personal date
  const r = row(s, DEMO_NOW);
  assert.equal(r.have, 24); assert.equal(r.at, null);
  const html = await homeHtml(s, DEMO_NOW);
  assert.match(html, /<div class="big">24<\/div>/);
  assert.equal(html.includes('Saved 17 Dec'), false);
  assert.equal(html.includes('Saved '), false);
  assert.deepEqual(reloaded.walletLog.genshin, readings, 'stored data untouched');
});

test('Demo wallet with no real log still gets the sample log date on Home; a saved wallet never takes dates from the sample log', () => {
  const sample = homeState({ pulls: {}, walletLog: {}, wishlist: {} }, true, DEMO_NOW);
  assert.deepEqual(sample.walletLogDemo, ['genshin']);
  assert.ok(row(sample, DEMO_NOW).at > 0);
  const data = { pulls: { genshin: { wallet: { currency: 1600, items: 2 } } }, walletLog: {}, wishlist: {} };
  const s = homeState(data, true, DEMO_NOW);
  assert.deepEqual(s.pullsDemo, ['hsr']);
  assert.equal(row(s, DEMO_NOW).at, null);
});

// ---- Pull runway (spec 207) ----
const RW_NOW = at(2026, 12, 20);
const RW_BANNER = { id: 'character', hard: 90, soft: 74, guarantee: true };
const rwGame = (id, extra = {}) => ({ id, name: `Game ${id}`, short: id.toUpperCase(), pulls: { rate: 160, currency: 'Jade', item: 'Pass', banners: [RW_BANNER] }, ...extra });
const RW_PATCHES = { cycle: 42, known: [['0.9', '2026-06-20'], ['1.0', '2026-08-01'], ['1.1', '2026-09-12'], ['1.2', '2026-10-24'], ['1.3', '2026-12-05']] };
const rwMods = { a: { characters: [{ id: 'c1', name: 'One' }, { id: 'c2', name: 'Two' }, { id: 'c3', name: 'Three' }] }, b: { characters: [{ id: 'c1', name: 'One' }] } };
const rwState = (extra = {}) => ({ games: [rwGame('a'), rwGame('b')], sessions: [], ...extra });
const rwr = (y, m, d, wallet) => ({ at: at(y, m, d), currency: wallet, items: 0 });
// Each finished version gains 6400 currency over 40 of its 42 days, except 1.2 which gains 12800.
const RW_LOG = [rwr(2026, 6, 21, 0), rwr(2026, 7, 30, 6400), rwr(2026, 8, 2, 6400), rwr(2026, 9, 11, 12800), rwr(2026, 9, 13, 12800), rwr(2026, 10, 23, 19200), rwr(2026, 10, 25, 19200), rwr(2026, 12, 4, 32000)];

test('drawOrder: dated first and earliest first, ties and undated keep the given order', () => {
  const t = (id, date) => ({ id, name: id, date });
  assert.deepEqual(drawOrder([t('u1', null), t('late', 50), t('u2', null), t('early', 10), t('tie1', 30), t('tie2', 30)]).map((x) => x.id), ['early', 'tie1', 'tie2', 'late', 'u1', 'u2']);
  assert.deepEqual(drawOrder(null), []);
});

test('runwayGame M40: 100 pulls, pity 10 and the guarantee give 80 then 20, and the second conflicts', () => {
  const v = { pity: { character: 10 }, guaranteed: { character: true } };
  const [x, y] = runwayGame(rwGame('a'), v, [{ id: 'c1', name: 'One', date: null }, { id: 'c2', name: 'Two', date: null }], () => null, 100);
  assert.equal(x.need, 80); assert.equal(x.take, 80); assert.equal(x.short, 0); assert.equal(x.conflictWith, null);
  assert.equal(y.need, 180); assert.equal(y.available, 20); assert.equal(y.take, 20); assert.equal(y.short, 160); assert.deepEqual(y.conflictWith, ['One']);
});

test('runwayGame: a lone short target is not a conflict, two covered targets have none', () => {
  const [alone] = runwayGame(rwGame('a'), null, [{ id: 'c1', name: 'One', date: null }], () => null, 10);
  assert.equal(alone.short, 170); assert.equal(alone.conflictWith, null);
  const two = runwayGame(rwGame('a'), null, [{ id: 'c1', name: 'One', date: null }, { id: 'c2', name: 'Two', date: null }], () => null, 400);
  assert.deepEqual(two.map((x) => x.short), [0, 0]); assert.deepEqual(two.map((x) => x.conflictWith), [null, null]);
});

test('runwayGame: income counts only for dated targets, null income uses the balance only', () => {
  const d = at(2026, 12, 30);
  const rows = (income) => runwayGame(rwGame('a'), null, [{ id: 'c1', name: 'One', date: d }, { id: 'c2', name: 'Two', date: null }], income, 100);
  const [dated, undated] = rows(() => 50);
  assert.equal(dated.income, 50); assert.equal(dated.available, 150);
  assert.equal(undated.income, null); assert.equal(undated.available, 0); // 150 is not carried: 100 minus 150 allocated is 0
  const [cold] = rows(() => null);
  assert.equal(cold.income, null); assert.equal(cold.available, 100);
});

test('runwayGame: pity and guarantee only count for the first target, an unknown balance gives null', () => {
  const v = { pity: { character: 50 }, guaranteed: { character: true } };
  const [x, y] = runwayGame(rwGame('a'), v, [{ id: 'c1', name: 'One', date: null }, { id: 'c2', name: 'Two', date: null }], () => null, 500);
  assert.equal(x.need, 40); assert.equal(y.need, 180);
  const rows = runwayGame(rwGame('a'), v, [{ id: 'c1', name: 'One', date: at(2026, 12, 30) }, { id: 'c2', name: 'Two', date: null }], () => 9, null);
  for (const r of rows) { assert.equal(r.available, null); assert.equal(r.take, null); assert.equal(r.short, null); assert.equal(r.conflictWith, null); assert.equal(r.income, null); }
});

test('ownPace: three full finished versions, the newest three of more, never the current or partial ones, 0 gives null', () => {
  const g = rwGame('a', { patches: RW_PATCHES, savings: { income: [] } });
  assert.equal(ownPace(RW_LOG, g, {}, RW_NOW, 160), 25600 / 126); // 1.0, 1.1 and 1.2 over 3 x 42 days; 0.9 is the fourth and is left out
  const withCurrent = [...RW_LOG, rwr(2026, 12, 6, 32000), rwr(2026, 12, 19, 99000)];
  assert.equal(ownPace(withCurrent, g, {}, RW_NOW, 160), 25600 / 126, 'the current version is left out');
  const partial = RW_LOG.filter((r) => r.at !== at(2026, 10, 25) && r.at !== at(2026, 12, 4)); // 1.2 has no span
  assert.equal(ownPace(partial, g, {}, RW_NOW, 160), 19200 / 126, '1.2 has no span, so 0.9 takes its place');
  const short = [...RW_LOG.filter((r) => r.at !== at(2026, 12, 4)), rwr(2026, 10, 30, 99000)]; // 1.2 covers 5 of 42 days: partial
  assert.equal(ownPace(short, g, {}, RW_NOW, 160), 19200 / 126, 'a partial row is left out');
  const flat = RW_LOG.map((r) => ({ ...r, currency: 5 }));
  assert.equal(ownPace(flat, g, {}, RW_NOW, 160), null);
  assert.equal(ownPace([], g, {}, RW_NOW, 160), null);
  assert.equal(ownPace(undefined, g, {}, RW_NOW, 160), null);
  assert.equal(ownPace(RW_LOG, rwGame('a'), {}, RW_NOW, 160), null, 'no patches, no versions');
});

test('incomeFor: own wins over model, model without a log, unknown without both', () => {
  const model = { income: [{ id: 'daily', name: 'Daily', amount: 160, unit: 'currency', per: 'day' }] };
  const date = at(2026, 12, 30); // 10 days
  const own = incomeFor(rwGame('a', { patches: RW_PATCHES, savings: model }), { savings: {}, walletLog: { a: RW_LOG } }, date, RW_NOW);
  assert.equal(own.kind, 'own'); assert.equal(own.pulls, Math.floor((25600 / 126) * 10 / 160));
  const m = incomeFor(rwGame('a', { savings: model }), { walletLog: {} }, date, RW_NOW);
  assert.deepEqual([m.kind, m.pulls], ['model', 10]);
  const u = incomeFor(rwGame('a'), {}, date, RW_NOW);
  assert.deepEqual([u.kind, u.pulls], ['unknown', null]);
});

test('incomeFor: an event reward is not counted twice', () => {
  const model = { income: [{ id: 'ev', name: 'Event', amount: 320, unit: 'currency', per: 'day' }, { id: 'daily', name: 'Daily', amount: 160, unit: 'currency', per: 'day' }] };
  const state = { events: { a: { manual: [{ id: 'ev', name: 'Event', end: at(2027, 1, 1), reward: 100 }], claimed: [], rewards: {}, deadlines: {} } } };
  const r = incomeFor(rwGame('a', { savings: model }), state, at(2026, 12, 30), RW_NOW);
  assert.equal(r.pulls, 10, 'only the daily source: the id of the event is skipped');
});

const bn = (start, ids = ['c1']) => ({ name: 'B', version: '1', start, end: start + 21 * 86_400_000, featured: ids, featuredRare: [] });

test('runway: one entry per crossGame row, dates only from known banners, a now banner is today', () => {
  const st = rwState({ wishlist: { a: ['c1', 'c2', 'c3'], b: ['c1'] }, pulls: { a: { wallet: { currency: 16000 } }, b: { wallet: { currency: 16000 } } },
    banners: { a: [bn(at(2026, 12, 28, 11), ['c1']), bn(at(2026, 12, 1, 11), ['c2']), bn(at(2026, 10, 1, 11), ['c3'])] } });
  const rows = runway(st, rwMods, RW_NOW);
  assert.equal(rows.length, 2);
  const [a, b] = rows;
  assert.deepEqual(a.targets.map((t) => [t.id, t.date, t.live]), [['c2', new Date(2026, 11, 20).getTime(), true], ['c1', new Date(2026, 11, 28).getTime(), false], ['c3', null, false]]);
  assert.equal(b.targets[0].date, null, 'a game with no banner list has no date');
  assert.equal(b.targets[0].name, 'One');
});

test('runway: targets in different games never conflict, even on the same day', () => {
  const day = at(2027, 1, 7, 11);
  const st = rwState({ wishlist: { a: ['c1'], b: ['c1'] }, pulls: { a: { wallet: { currency: 1600 } }, b: { wallet: { currency: 1600 } } }, banners: { a: [bn(day)], b: [bn(day)] } });
  const rows = runway(st, rwMods, RW_NOW);
  assert.deepEqual(rows.map((r) => r.conflicts), [[], []]);
  assert.equal(rows[0].targets[0].short, 170);
  assert.equal(rows[0].targets[0].conflictWith, null);
});

test('runway: a demo wishlist next to a saved wallet gives no targets, and an unknown wallet gives no maths', () => {
  const st = rwState({ wishlist: { a: ['c1', 'c2'] }, wishlistDemo: ['a'], pulls: { a: { wallet: { currency: 1600 } } } });
  assert.deepEqual(runway(st, rwMods, RW_NOW)[0].targets, []);
  const own = rwState({ wishlist: { a: ['c1', 'c2'] }, wishlistDemo: [], pullsDemo: ['a'], pulls: { a: { wallet: { currency: 1600 } } } });
  const [a] = runway(own, rwMods, RW_NOW);
  assert.equal(a.have, null);
  assert.deepEqual(a.targets.map((t) => t.available), [null, null]);
  assert.deepEqual(a.conflicts, []); assert.deepEqual(a.series, []);
});

test('runway: series has 9 points with a known balance and income, and none otherwise', () => {
  const model = { income: [{ id: 'daily', name: 'Daily', amount: 160, unit: 'currency', per: 'day' }] };
  const st = { games: [rwGame('a', { savings: model }), rwGame('b')], sessions: [], pulls: { a: { wallet: { currency: 1600 } }, b: { wallet: { currency: 1600 } } } };
  const [a, b] = runway(st, rwMods, RW_NOW);
  assert.equal(a.series.length, 9); assert.equal(a.series[0].pulls, 10); assert.equal(a.series[8].pulls, 10 + 56);
  assert.deepEqual(b.series, []); assert.equal(b.incomeKind, 'unknown');
  assert.deepEqual(runway({ ...st, pulls: {} }, rwMods, RW_NOW)[0].series, []);
  const own = runway({ ...st, games: [rwGame('a', { patches: RW_PATCHES, savings: model })], walletLog: { a: RW_LOG } }, rwMods, RW_NOW)[0];
  assert.equal(own.incomeKind, 'own'); assert.equal(own.series.length, 9);
});

test('runway: changing one game\'s wallet leaves every other entry deep-equal', () => {
  const base = rwState({ wishlist: { a: ['c1'], b: ['c1'] }, pulls: { a: { wallet: { currency: 1600 } }, b: { wallet: { currency: 3200 } } } });
  const x = runway(base, rwMods, RW_NOW);
  const y = runway({ ...base, pulls: { ...base.pulls, a: { wallet: { currency: 9999 } } } }, rwMods, RW_NOW);
  assert.notDeepEqual(x[0], y[0]);
  assert.deepEqual(x[1], y[1]);
});

test('runway: the chance only for the first target and only with a curve', () => {
  const curves = { a: { character: { base: 0.006, softStart: 74, step: 0.06, hard: 90, featured: 0.5, guaranteeAfterLoss: true } } };
  const st = rwState({ wishlist: { a: ['c1', 'c2'], b: ['c1'] }, pulls: { a: { wallet: { currency: 16000 }, pity: { character: 10 }, guaranteed: { character: true } }, b: { wallet: { currency: 16000 } } } });
  const [a, b] = runway(st, rwMods, RW_NOW, curves);
  assert.equal(a.odds.name, 'One'); assert.equal(a.odds.pulls, 100);
  assert.equal(b.odds, null);
  assert.equal(runway(st, rwMods, RW_NOW)[0].odds, null);
});

test('runwayText and conflictText: every string, with singular and plural', () => {
  const v = { pity: { character: 10 }, guaranteed: { character: true } };
  const st = rwState({ wishlist: { a: ['c1', 'c2'], b: [] }, pulls: { a: { wallet: { currency: 16000 }, ...v }, b: { wallet: { currency: 160 } } },
    banners: { a: [bn(at(2026, 12, 24, 11), ['c1'])] } });
  const [a, b] = runway(st, rwMods, RW_NOW).map(runwayText);
  assert.equal(a.label, 'A pulls now'); assert.equal(a.have, '100'); assert.equal(a.income, 'Income unknown.');
  assert.deepEqual(a.targets.map((t) => t.title), ['One · 24 Dec', 'Two']);
  assert.deepEqual(a.targets.map((t) => t.right), ['80 of 80 pulls', '20 of 180 pulls']);
  assert.equal(a.targets[0].under, '100 now.');
  assert.equal(a.targets[1].under, 'No confirmed banner. Income is not counted.');
  assert.deepEqual(a.targets[0].chips, [{ text: 'Covered', kind: 'up' }]);
  assert.deepEqual(a.targets[1].chips, [{ text: 'Date unknown', kind: 'plain' }, { text: '160 short', kind: 'plain' }, { text: 'Conflict', kind: 'down' }]);
  assert.deepEqual(a.conflicts, ['Game a: One and Two draw on the same pulls. Two is 160 short.']);
  assert.equal(a.hint, null); assert.equal(a.bars, null); assert.equal(a.noTarget, null);
  assert.equal(b.noTarget, 'No wishlist target.'); assert.equal(b.have, '1');
  assert.equal(conflictText({ first: ['A', 'B'], target: 'C', short: 1 }, 'G'), 'G: A, B and C draw on the same pulls. C is 1 short.');
});

test('runwayText: unknown wallet, own pace, fixed sources, dated line with income and allocation, chance and bars', () => {
  const model = { income: [{ id: 'daily', name: 'Daily', amount: 160, unit: 'currency', per: 'day' }] };
  const curves = { a: { character: { base: 0.006, softStart: 74, step: 0.06, hard: 90, featured: 0.5, guaranteeAfterLoss: true } } };
  const mk = (extra) => runwayText(runway({ games: [rwGame('a', { savings: model })], sessions: [], wishlist: { a: ['c1', 'c2'] }, ...extra }, rwMods, RW_NOW, curves)[0]);
  const unknown = mk({});
  assert.equal(unknown.have, null); assert.equal(unknown.hint, 'No wallet saved. Enter your pulls on the Pulls page.'); assert.equal(unknown.income, null);
  assert.deepEqual(unknown.targets.map((t) => [t.right, t.meter, t.chips.map((c) => c.text)]), [['Unknown', null, ['Date unknown']], ['Unknown', null, ['Date unknown']]]);
  const day = at(2026, 12, 30, 11);
  const fixed = mk({ pulls: { a: { wallet: { currency: 3200 } } }, banners: { a: [bn(day, ['c1']), bn(day, ['c2'])] } });
  assert.equal(fixed.income, 'Income from fixed sources. Estimate.');
  assert.equal(fixed.targets[0].under, '20 now. 10 expected by 30 Dec.');
  assert.equal(fixed.targets[1].under, '20 now. 10 expected by 30 Dec. 30 go to One.');
  assert.match(fixed.chance, /^Estimate/);
  assert.deepEqual(fixed.bars, { label: 'Pulls by week', note: 'The first bar is what you have. The rest is an estimate.' });
  const live = mk({ pulls: { a: { wallet: { currency: 3200 } } }, banners: { a: [bn(at(2026, 12, 19, 11), ['c1'])] } });
  assert.equal(live.targets[0].title, 'One · On banner now');
  const own = runwayText(runway({ games: [rwGame('a', { patches: RW_PATCHES, savings: model })], sessions: [], pulls: { a: { wallet: { currency: 3200 } } }, walletLog: { a: RW_LOG } }, rwMods, RW_NOW)[0]);
  assert.equal(own.income, 'Income from your last 3 versions.');
});

test('runway: a hidden demo wallet does not leak its pity and guarantee into need (worst case instead)', () => {
  const mk = (pulls) => rwState({ wishlist: { a: ['c1'] }, wishlistDemo: [], pullsDemo: ['a'], pulls: { a: pulls } });
  const demo = { wallet: { currency: 1600 }, pity: { character: 89 }, guaranteed: { character: true } };
  const [hidden] = runway(mk(demo), rwMods, RW_NOW);
  assert.equal(hidden.have, null);
  const [bare] = runway(mk({ wallet: { currency: 1600 } }), rwMods, RW_NOW);
  assert.ok(bare.targets[0].need > 0);
  assert.equal(hidden.targets[0].need, bare.targets[0].need, 'need is the worst case, not shortened by demo pity');
});
