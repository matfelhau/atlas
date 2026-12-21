// Kontokortene på Overview (#91): resources, pullsCard, showcase, fromPlan og kpis med skip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resources, pullsCard, showcase, fromPlan } from '../src/account.js';
import { kpis } from '../src/overview.js';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const petit = games.find((g) => g.id === 'petit-planet');
const H = 3600e3;
const now = Date.UTC(2026, 11, 18, 12, 0);
const day = '2026-12-18'; // spilldagen kl. 12:00 UTC (reset 04:00 UTC+1)
const week = '2026-12-14'; // mandag

test('resources: stored stamina gives current, max, pct and a fixed text', () => {
  const r = resources(genshin, { stamina: { genshin: { value: 100, at: now - 8 * 8 * 60e3 } } }, now);
  assert.equal(r.stamina.label, 'Original Resin');
  assert.equal(r.stamina.current, 108);
  assert.equal(r.stamina.max, 200);
  assert.equal(r.stamina.pct, 54);
  assert.equal(r.stamina.over, false);
  assert.match(r.stamina.text, /^Full at /);
  assert.match(r.stamina.seen, /^Last seen /);
});

test('resources: no stored entry gives current null, an empty meter and no note', () => {
  const r = resources(genshin, {}, now);
  assert.deepEqual(r.stamina, { label: 'Original Resin', current: null, max: 200, pct: 0, over: false, lost: false, reserve: null, text: '', seen: '' });
});

test('resources: overflow sets over', () => {
  const r = resources(genshin, { stamina: { genshin: { value: 199, at: now - 3 * H } } }, now);
  assert.equal(r.stamina.current, 200);
  assert.equal(r.stamina.over, true);
  assert.match(r.stamina.text, /^Overflowing since /);
});

test('resources: a game without stamina and without checklist gives null', () => {
  assert.equal(resources(petit, {}, now), null);
  assert.equal(resources({ id: 'x' }, {}, now), null);
  assert.equal(resources(null, {}, now), null);
});

test('resources chips: nothing ticked, plural dailies and weekly tasks', () => {
  const r = resources(genshin, {}, now);
  assert.deepEqual(r.chips, [
    { key: 'daily', label: '2 dailies left', tone: '' },
    { key: 'weekly', label: '2 weekly tasks left', tone: '' },
  ]);
});

test('resources chips: singular, and done states are chip up', () => {
  const checks = { genshin: { commissions: day, bosses: week } };
  const r = resources(genshin, { checklist: { checks } }, now);
  assert.deepEqual(r.chips, [
    { key: 'daily', label: '1 daily left', tone: '' },
    { key: 'weekly', label: '1 weekly task left', tone: '' },
  ]);
  const all = { genshin: { commissions: day, resin: day, bosses: week, bounties: week } };
  assert.deepEqual(resources(genshin, { checklist: { checks: all } }, now).chips, [
    { key: 'daily', label: 'Dailies done', tone: 'up' },
    { key: 'weekly', label: 'Weekly tasks done', tone: 'up' },
  ]);
});

test('resources chips: yesterday\'s ticks do not count, and no checklist gives no chips', () => {
  const old = { genshin: { commissions: '2026-12-17', resin: '2026-12-17' } };
  assert.equal(resources(genshin, { checklist: { checks: old } }, now).chips[0].label, '2 dailies left');
  const noList = { ...genshin, checklist: undefined };
  assert.deepEqual(resources(noList, {}, now).chips, []);
});

const feats = ['savings'];
const names = { furina: 'Furina', neuvillette: 'Neuvillette' };

test('pullsCard: game without pulls gives null', () => {
  assert.equal(pullsCard(petit, [], {}, [], {}, now), null);
  assert.equal(pullsCard({ id: 'x', pulls: { banners: [] } }, [], {}, [], {}, now), null);
});

test('pullsCard: missing pity is null, never 0', () => {
  const c = pullsCard(genshin, [], {}, [], {}, now);
  assert.equal(c.pity, null);
  assert.equal(c.pct, 0);
  assert.equal(c.hard, 90);
  assert.equal(c.have, null);
  assert.equal(c.target, null);
});

test('pullsCard: pity, percent and clamping above hard', () => {
  const s = (pity) => ({ pulls: { genshin: { pity: { character: pity } } } });
  const c = pullsCard(genshin, [], s(45), [], {}, now);
  assert.equal(c.pity, 45);
  assert.equal(c.pct, 50);
  assert.equal(pullsCard(genshin, [], s(120), [], {}, now).pity, 90);
  assert.equal(pullsCard(genshin, [], s(0), [], {}, now).pity, 0);
});

test('pullsCard: guaranteed flag, and null for a banner without guarantee', () => {
  assert.equal(pullsCard(genshin, [], { pulls: { genshin: { guaranteed: { character: true } } } }, [], {}, now).guaranteed, true);
  assert.equal(pullsCard(genshin, [], {}, [], {}, now).guaranteed, false);
  const flat = { ...genshin, pulls: { ...genshin.pulls, banners: [{ id: 'standard', name: 'Standard', hard: 90, soft: 74 }] } };
  assert.equal(pullsCard(flat, [], {}, [], {}, now).guaranteed, null);
});

test('pullsCard: saved pulls come from the wallet, null without one', () => {
  assert.equal(pullsCard(genshin, [], { pulls: { genshin: { wallet: { currency: 3840, items: 2 } } } }, [], {}, now).have, 26);
  assert.equal(pullsCard(genshin, [], { pulls: { genshin: { pity: { character: 3 } } } }, [], {}, now).have, null);
});

test('pullsCard: no target with an empty wishlist or without the savings feature', () => {
  const state = { pulls: { genshin: { wallet: { currency: 16000, items: 0 } } } };
  assert.equal(pullsCard(genshin, feats, state, [], names, now).target, null);
  assert.equal(pullsCard(genshin, [], state, ['furina'], names, now).target, null);
  assert.equal(pullsCard(genshin, feats, state, null, names, now).target, null);
});

test('pullsCard: target statuses covered, maybe, short and unknown', () => {
  const wallet = (n) => ({ pulls: { genshin: { wallet: { currency: n * 160, items: 0 } } } });
  const t = (n) => pullsCard(genshin, feats, n === null ? {} : wallet(n), ['furina'], names, now).target;
  assert.deepEqual(t(200), { name: 'Furina', status: 'covered', short: 0 });
  assert.equal(t(100).status, 'maybe');
  assert.ok(t(100).short > 0, 'short counts the worst case against pulls by the patch');
  assert.equal(t(10).status, 'short');
  assert.ok(t(10).short > t(100).short);
  assert.deepEqual(t(null), { name: 'Furina', status: 'unknown', short: null });
});

const chars = [
  { id: 'a', name: 'Alpha', rarity: 5, element: 'Pyro', enka: 1 },
  { id: 'b', name: 'Beta', rarity: 4, element: 'Cryo', enka: 2 },
  { id: 'c', name: 'Gamma', rarity: 5, element: 'Geo', enka: 3 },
  { id: 'd', name: 'Delta', rarity: 5, element: 'Geo', enka: 4 },
];
const crit = (cr, cd) => ({ relics: [{ subs: [{ prop: 'FIGHT_PROP_CRITICAL', value: cr }, { prop: 'FIGHT_PROP_CRITICAL_HURT', value: cd }] }] });
const builds = { 1: { level: 80, cons: 1, ...crit(10, 20) }, 2: { level: 90, cons: 0 }, 3: { level: 80, cons: 2, ...crit(20, 30) }, 4: { level: 90, cons: 3 } };

test('showcase: level first, then crit value, then name', () => {
  const rows = showcase(chars, builds, ['a', 'b', 'c', 'd']);
  assert.deepEqual(rows.map((r) => r.id), ['b', 'd', 'c', 'a']);
  assert.deepEqual(rows[2], { id: 'c', name: 'Gamma', level: 80, cons: 2, rarity: 5, element: 'Geo' });
});

test('showcase: equal level and crit value fall back to name', () => {
  assert.deepEqual(showcase(chars, builds, ['b', 'd']).map((r) => r.id), ['b', 'd']);
  const same = { ...builds, 2: { level: 90, cons: 0 }, 4: { level: 90, cons: 0 } };
  assert.deepEqual(showcase(chars, same, ['d', 'b']).map((r) => r.name), ['Beta', 'Delta']);
});

test('showcase: skips characters not owned and characters without a build', () => {
  assert.deepEqual(showcase(chars, builds, ['a']).map((r) => r.id), ['a']);
  assert.deepEqual(showcase(chars, { 1: builds[1] }, ['a', 'b']).map((r) => r.id), ['a']);
});

test('showcase: respects max, and empty input gives []', () => {
  assert.equal(showcase(chars, builds, ['a', 'b', 'c', 'd'], 2).length, 2);
  assert.equal(showcase(chars, builds, ['a', 'b'], 0).length, 0);
  assert.deepEqual(showcase(chars, {}, ['a']), []);
  assert.deepEqual(showcase(chars, undefined, ['a']), []);
  assert.deepEqual(showcase(chars, builds, null), []);
  assert.deepEqual(showcase(undefined, builds, ['a']), []);
});

test('showcase: a null level sorts last and keeps null', () => {
  const rows = showcase(chars, { 1: { cons: 0 }, 2: { level: 5, cons: 0 } }, ['a', 'b']);
  assert.deepEqual(rows.map((r) => [r.id, r.level]), [['b', 5], ['a', null]]);
});

test('showcase: enkaOf finds builds for characters without an enka id', () => {
  const bare = [{ id: 'x', name: 'Xi', rarity: 5, element: 'Pyro' }];
  assert.deepEqual(showcase(bare, { 9: { level: 70, cons: 0 } }, ['x']), []);
  assert.equal(showcase(bare, { 9: { level: 70, cons: 0 } }, ['x'], 5, () => 9).length, 1);
});

const mod = {
  find: (id) => ({ furina: { name: 'Furina' }, raiden: { name: 'Raiden Shogun' } }[id]),
  plan: {
    unit: 'resin',
    kinds: [['0', 'Normal attack'], ['1', 'Elemental skill'], ['2', 'Elemental burst'], ['level', 'Level']],
    stepCost: (item) => (item.char === 'raiden' ? { resin: null, days: null, unknown: true } : { resin: item.to * 10, days: item.days ?? null }),
  },
};
const item = (id, char, extra = {}) => ({ id, char, kind: 'talent', slot: 1, from: 6, to: 8, ...extra });

test('fromPlan: keeps stored order and max 2, skips invalid items', () => {
  const plan = [{ id: 'bad' }, item('1', 'furina'), item('2', 'furina', { to: 9 }), item('3', 'furina', { to: 10 })];
  const rows = fromPlan(mod, plan, {}, now);
  assert.deepEqual(rows.map((r) => r.key), ['1', '2']);
  assert.equal(rows[0].title, 'Furina Elemental skill to 8');
  assert.equal(rows[0].charId, 'furina');
  assert.equal(fromPlan(mod, plan, {}, now, 3).length, 3);
});

test('fromPlan: level steps are titled Level', () => {
  const rows = fromPlan(mod, [{ id: 'l', char: 'furina', kind: 'level', from: 80, to: 90 }], {}, now);
  assert.equal(rows[0].title, 'Furina Level to 90');
});

test('fromPlan: unknown cost and missing details read Cost unknown, with no Open today', () => {
  assert.equal(fromPlan(mod, [item('1', 'raiden')], {}, now)[0].sub, 'Cost unknown');
  assert.equal(fromPlan(mod, [item('1', 'furina')], null, now)[0].sub, 'Cost unknown');
});

test('fromPlan: a known cost reads About, and an open domain adds Open today', () => {
  assert.equal(fromPlan(mod, [item('1', 'furina')], {}, now)[0].sub, 'About 80 resin. Open today');
  // 2026-12-18 is a Friday (5); a domain open only Mon/Thu is closed.
  const closed = fromPlan(mod, [item('1', 'furina', { days: [1, 4] })], {}, now)[0];
  assert.equal(closed.sub, 'About 80 resin');
  const open = fromPlan(mod, [item('1', 'furina', { days: [5] })], {}, now)[0];
  assert.equal(open.sub, 'About 80 resin. Open today');
});

test('fromPlan: no plan module, empty or non-array plan gives []', () => {
  assert.deepEqual(fromPlan(null, [item('1', 'furina')], {}, now), []);
  assert.deepEqual(fromPlan({ find: mod.find }, [item('1', 'furina')], {}, now), []);
  assert.deepEqual(fromPlan(mod, [], {}, now), []);
  assert.deepEqual(fromPlan(mod, undefined, {}, now), []);
});

test('kpis with skip drops the stamina tile and still returns up to max others', () => {
  const sessions = [{ game: 'genshin', start: now - 2 * H, end: now - H }, { game: 'genshin', start: now - 30 * H, end: now - 29 * H }];
  const data = { sessions, owned: ['a'], total: 10, stamina: { value: 100, at: now - H } };
  const all = kpis(genshin, ['characters'], data, now, 10);
  assert.ok(all.some((k) => k.key === 'stamina'));
  const out = kpis(genshin, ['characters'], data, now, 4, ['stamina']);
  assert.equal(out.some((k) => k.key === 'stamina'), false);
  assert.equal(out.length, 4);
  assert.deepEqual(out.map((k) => k.key), all.filter((k) => k.key !== 'stamina').slice(0, 4).map((k) => k.key));
  assert.deepEqual(kpis(genshin, ['characters'], data, now, 4, []), kpis(genshin, ['characters'], data, now, 4));
});

test('resources: reserve present for a game with the config, with unknown rates', () => {
  const hsr = games.find((g) => g.id === 'hsr');
  const r = resources(hsr, { stamina: { hsr: { value: 214, at: now - H, reserve: 1960 } } }, now);
  assert.deepEqual(r.stamina.reserve, { name: 'Reserved Trailblaze Power', set: true, current: 1960, max: null, pct: null, full: false, text: 'Fill time unknown' });
  assert.equal(r.stamina.lost, false);
});

test('resources: reserve not set gives set false, and nothing stored gives the empty reserve', () => {
  const hsr = games.find((g) => g.id === 'hsr');
  const a = resources(hsr, { stamina: { hsr: { value: 214, at: now - H } } }, now);
  assert.deepEqual(a.stamina.reserve, { name: 'Reserved Trailblaze Power', set: false, current: null, max: null, pct: null, full: false, text: '' });
  const b = resources(hsr, {}, now);
  assert.deepEqual(b.stamina.reserve, { name: 'Reserved Trailblaze Power', set: false, current: null, max: null, pct: null, full: false, text: '' });
  assert.equal(b.stamina.current, null);
});

test('resources: with a known cap the reserve shows current, cap and a fixed fill time', () => {
  const g = { ...genshin, id: 'x', stamina: { ...genshin.stamina, reserve: { name: 'Reserve', max: 2400, minutes: 18 } } };
  const r = resources(g, { stamina: { x: { value: 100, at: now - H, reserve: 1000 } } }, now);
  assert.equal(r.stamina.reserve.max, 2400);
  assert.match(r.stamina.reserve.text, /^Reserve full .* if you spend nothing$/);
});

test('resources: a game without the config has reserve null', () => {
  assert.equal(resources(genshin, { stamina: { genshin: { value: 100, at: now } } }, now).stamina.reserve, null);
});

test('wishlist target chip: red only when pulls are really missing', async () => {
  const { targetChip } = await import('../src/account.js');
  assert.deepEqual(targetChip({ name: 'Neuvillette', status: 'short', short: 12 }), ['strong', 'Short by 12']);
  // Mangler nå, men inntekten fram til neste patch dekker det: ikke "Short by 0" i rødt.
  assert.deepEqual(targetChip({ name: 'Neuvillette', status: 'short', short: 0 }), ['up', 'Covered by next patch']);
  assert.deepEqual(targetChip({ status: 'covered', short: 0 }), ['up', 'Covered']);
  assert.deepEqual(targetChip({ status: 'maybe', short: 3 }), ['', 'Possible']);
  assert.deepEqual(targetChip({ status: 'unknown', short: null }), ['', 'Unknown']);
  assert.deepEqual(targetChip({ status: 'something-new' }), ['', 'Unknown']);
  assert.deepEqual(targetChip(null), []);
});

test('showcase: unread level/cons give null, no NaN, and sort stably (unread level last, then name)', () => {
  const cs = [
    { id: 'a', name: 'Zed', enka: 1 }, { id: 'b', name: 'Amy', enka: 2 }, { id: 'c', name: 'Bob', enka: 3 }, { id: 'd', name: 'Cat', enka: 4 },
  ];
  const bs = {
    1: { level: 1, cons: 0, cover: { attributes: false, cons: false } },
    2: { level: 1, cons: 0, cover: { attributes: false, cons: false } },
    3: { level: 50, cons: 0, cover: { cons: false } },
    4: { level: 50, cons: 2 },
  };
  const rows = showcase(cs, bs, ['a', 'b', 'c', 'd']);
  assert.deepEqual(rows.map((r) => r.id), ['c', 'd', 'b', 'a']);
  assert.deepEqual(rows.map((r) => r.level), [50, 50, null, null]);
  assert.deepEqual(rows.map((r) => r.cons), [null, 2, null, null]);
  assert.equal(JSON.stringify(rows).includes('NaN'), false);
});
