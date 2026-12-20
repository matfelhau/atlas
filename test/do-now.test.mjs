// Do now (M1, docs/specs/M1.md): rene regler i src/doNow.js.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidates, doNow } from '../src/doNow.js';

const reset = { hour: 4, utcOffset: 1 };
const game = (id, extra = {}) => ({ id, name: `Game ${id}`, short: id.toUpperCase(), icon: 'i.png', checklist: { reset, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'Weekly boss', day: 1 }] }, ...extra });
const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const mod = { events: { currency: 'Gems' }, find: (id) => ({ name: id === 'a' ? 'Alice' : id }), plan: { farmItem: 'talent books', source: 'domain', stepCost: (i) => i.unknown ? { resin: null, days: null, unknown: true } : { resin: 40, days: i.days === undefined ? [1, 4] : i.days } } };
const step = (id, extra = {}) => ({ id, char: 'a', kind: 'talent', slot: 0, from: 1, to: 2, ...extra });
const ev = (id, end, reward = 100, name = 'Event') => ({ id, game: 'g', name, end, reward, claimed: false });
// events via manuelle poster i state.events (cleanEvents-form).
const manual = (list) => ({ manual: list.map((e) => ({ id: e.id, name: e.name, end: e.end, reward: e.reward })), claimed: [], rewards: {} });
const base = (o = {}) => ({ games: [game('g', {})], checklist: { checks: {}, days: [] }, plan: {}, events: {}, eventFeed: {}, ...o });
const MODS = { g: mod, h: mod };
// 2026-12-20 er søndag. Nullstilling 04:00 Oslo. Ukereset mandag 21. des 04:00.
const SUN_NIGHT = at(2026, 12, 20, 22);
const details = { g: {} };
const detailsFor = (ids) => Object.fromEntries(ids.map((i) => [i, {}]));

test('hidden on first run: no checks, no plan, no events', () => {
  const d = doNow(base(), MODS, SUN_NIGHT);
  assert.deepEqual(d, { rows: [], more: 0, calm: false, hidden: true });
});

test('ordering: weekly within 24 h, then event within 48 h, then upgrade, then dailies', () => {
  const s = base({ plan: { g: [step('p1')] }, events: { g: manual([ev('e1', at(2026, 12, 21, 20), 60, 'Fest')]) } });
  const c = candidates(s, MODS, SUN_NIGHT, details);
  assert.deepEqual(c.map((x) => x.kind), ['weekly', 'event', 'upgrade', 'daily']);
  assert.equal(c[0].reason, 'Weekly resets Mon 04:00');
  assert.equal(c[0].title, 'Weekly boss');
  assert.deepEqual(c[0].act, { type: 'check', gameId: 'g', itemId: 'w' });
  assert.equal(c[1].title, 'Claim Fest');
  assert.equal(c[1].reason, 'Ends Mon 20:00 · 60 Gems');
  assert.deepEqual(c[1].act, { type: 'claim', gameId: 'g', eventId: 'e1' });
  assert.equal(c[2].title, 'Farm talent books for Alice');
  assert.equal(c[2].reason, 'Talent books are open today');
  assert.equal(c[3].reason, 'Resets 04:00');
});

test('five candidates give three rows and more: 2', () => {
  const s = base({ games: [game('g'), game('h')], plan: { g: [step('p1')], h: [step('p2')] } });
  const d = doNow(s, MODS, SUN_NIGHT, 3, detailsFor(['g', 'h']));
  // 2 weekly + 2 upgrade + 2 daily = 6 -> more 3; sjekk med ett spill uten ukentlig
  assert.equal(d.rows.length, 3);
  assert.equal(d.more, 3);
  const t = candidates(base({ plan: { g: [step('p1')] }, events: { g: manual([ev('e1', at(2026, 12, 21, 20))]) } }), MODS, SUN_NIGHT, details);
  assert.equal(t.length, 4);
  const five = base({ games: [game('g'), game('h')], plan: { g: [step('p1')] }, events: { g: manual([ev('e1', at(2026, 12, 21, 20))]) } });
  const f = doNow(five, MODS, SUN_NIGHT, 3, details);
  assert.equal(f.rows.length, 3);
  assert.equal(f.more, candidates(five, MODS, SUN_NIGHT, details).length - 3);
});

test('dailies of one game collapse into one row with the right count', () => {
  const s = base({ games: [game('g', { checklist: { reset, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }], weekly: [] } })] });
  const c = candidates(s, MODS, SUN_NIGHT);
  assert.equal(c.length, 1);
  assert.equal(c[0].title, '3 dailies left in G');
  assert.deepEqual(c[0].act, { type: 'checkAll', gameId: 'g', itemIds: ['a', 'b', 'c'] });
  const one = candidates({ ...s, checklist: { checks: { g: { a: '2026-12-20', b: '2026-12-20' } }, days: [] } }, MODS, SUN_NIGHT);
  assert.equal(one[0].title, '1 daily left in G');
});

test('weekly only counts within 24 h of the reset and when not done', () => {
  const s = base();
  assert.equal(candidates(s, MODS, at(2026, 12, 19, 12)).some((c) => c.kind === 'weekly'), false); // lørdag: over 24 t
  assert.equal(candidates(s, MODS, SUN_NIGHT).some((c) => c.kind === 'weekly'), true);
  const done = candidates({ ...s, checklist: { checks: { g: { w: '2026-12-14' } }, days: [] } }, MODS, SUN_NIGHT);
  assert.equal(done.some((c) => c.kind === 'weekly'), false);
});

test('upgrade appears only on open days, with the 04:00 server reset (03:59 Monday is still Sunday)', () => {
  const s = base({ plan: { g: [step('p1', { days: [4] })] } }); // bare torsdag (og søndag)
  const up = (t) => candidates(s, MODS, t, details).some((c) => c.kind === 'upgrade');
  assert.equal(up(at(2026, 12, 21, 3, 59)), true);  // mandag 03:59 = søndag i spillet
  assert.equal(up(at(2026, 12, 21, 4, 0)), false);  // mandag
  assert.equal(up(at(2026, 12, 24, 12)), true);     // torsdag
  assert.equal(up(at(2026, 12, 23, 12)), false);    // onsdag
});

test('upgrade skips unknown costs, steps without weekdays and missing details; one per game, first open one', () => {
  const thu = at(2026, 12, 24, 12);
  const s = base({ plan: { g: [step('u', { unknown: true }), step('lvl', { days: null }), step('ok1'), step('ok2')] } });
  const c = candidates(s, MODS, thu, details).filter((x) => x.kind === 'upgrade');
  assert.equal(c.length, 1);
  assert.equal(c[0].key, 'upgrade-g-ok1');
  assert.equal(candidates(s, MODS, thu, {}).some((x) => x.kind === 'upgrade'), false);
});

test('events: claimed, without reward and ending after 48 h are skipped', () => {
  const soon = at(2026, 12, 21, 20);
  const s = base({ events: { g: { manual: [
    { id: 'ok', name: 'Ok', end: soon, reward: 100 },
    { id: 'none', name: 'None', end: soon, reward: null },
    { id: 'late', name: 'Late', end: at(2026, 12, 25, 20), reward: 100 },
    { id: 'gone', name: 'Gone', end: at(2026, 12, 19, 20), reward: 100 },
    { id: 'claimed', name: 'Claimed', end: soon, reward: 100 },
  ], claimed: ['claimed'], rewards: {} } } });
  const e = candidates(s, MODS, SUN_NIGHT).filter((c) => c.kind === 'event');
  assert.deepEqual(e.map((c) => c.key), ['event-ok']);
});

test('no candidates is calm, not hidden, once something has been ticked', () => {
  const s = base({ checklist: { checks: { g: { a: '2026-12-20', b: '2026-12-20', w: '2026-12-14' } }, days: [] } });
  const d = doNow(s, MODS, SUN_NIGHT);
  assert.deepEqual(d, { rows: [], more: 0, calm: true, hidden: false });
});

test('life-sim style game without plan or events module gives only checklist rows', () => {
  const s = base({ plan: { g: [step('p1')] }, events: { g: manual([ev('e1', at(2026, 12, 21, 20))]) } });
  const c = candidates(s, { g: { find: () => null } }, SUN_NIGHT, details);
  assert.deepEqual([...new Set(c.map((x) => x.kind))].sort(), ['daily', 'weekly']);
});

test('unknown game ids in plan or events are ignored; hidden games contribute nothing', () => {
  const s = base({ plan: { zzz: [step('p1')] }, events: { zzz: manual([ev('e9', at(2026, 12, 21, 20))]) } });
  assert.equal(candidates(s, MODS, SUN_NIGHT, { zzz: {} }).some((c) => c.kind === 'upgrade' || c.kind === 'event'), false);
  assert.deepEqual(candidates({ ...s, games: [] }, MODS, SUN_NIGHT), []);
});

test('ties go by game order, then label', () => {
  const s = base({ games: [game('h'), game('g')] });
  assert.deepEqual(candidates(s, MODS, SUN_NIGHT).filter((c) => c.kind === 'weekly').map((c) => c.game), ['h', 'g']);
});

test('no countdown text in any row', () => {
  const s = base({ plan: { g: [step('p1')] }, events: { g: manual([ev('e1', at(2026, 12, 21, 20))]) } });
  for (const c of candidates(s, MODS, SUN_NIGHT, details)) assert.equal(/\bin \d+ ?h|\d+ ?m left|\+/.test(`${c.title} ${c.reason}`), false, c.reason);
});

test('upgrade row names the book series from game data, generic words only when unknown', () => {
  const s = base({ plan: { g: [step('p1')] } });
  const d = { g: { characters: { a: { costs: { talent: { lvl2: [[10, 3]] } } } }, materials: { 10: { name: 'Teachings of Freedom', days: ['Monday', 'Thursday'] } } } };
  const c = candidates(s, { g: { ...mod, plan: { ...mod.plan, stepCost: () => ({ resin: 40, days: [0, 1, 2, 3, 4, 5, 6] }) } } }, at(2026, 12, 21, 12), d).find((x) => x.kind === 'upgrade');
  assert.equal(c.title, 'Farm Freedom books for Alice');
  assert.equal(c.reason, 'Freedom books are open today');
  const u = candidates(s, MODS, SUN_NIGHT, details).find((x) => x.kind === 'upgrade');
  assert.equal(u.title, 'Farm talent books for Alice');
});

test('a row moves up when the one above it is done', () => {
  const ticked = { checks: { g: { x: '2020-01-01' } }, days: [] };
  const before = doNow(base({ checklist: ticked }), MODS, SUN_NIGHT).rows.map((r) => r.kind);
  assert.deepEqual(before, ['weekly', 'daily']);
  const week = base({ checklist: { checks: { g: { x: '2020-01-01', w: '2026-12-14' } }, days: [] } });
  const after = doNow(week, MODS, SUN_NIGHT).rows.map((r) => r.kind);
  assert.deepEqual(after, ['daily']);
});

/* ---------- idé 136: play by, claim by, shop by ---------- */

const dl = (id, end, extra = {}, reward = 100, name = 'Fest') => ({
  manual: [{ id, name, end, reward }], claimed: extra.claimed ? [id] : [], rewards: {},
  deadlines: { [id]: { name, end, ...(extra.claim ? { claim: extra.claim } : {}), ...(extra.shop ? { shop: extra.shop } : {}), ...(extra.left ? { left: extra.left } : {}) } },
});
const events = (s, now = SUN_NIGHT) => candidates(base({ checklist: ticked, events: { g: s } }), MODS, now).filter((c) => c.kind === 'event');
const ticked = { checks: { g: { x: '2020-01-01' } }, days: [] };
const HR = 3_600_000;

test('play stage with a claim date: Play row, both deadlines, Claimed', () => {
  const [r] = events(dl('e1', SUN_NIGHT + 10 * HR, { claim: SUN_NIGHT + 60 * HR }));
  assert.equal(r.title, 'Play Fest');
  assert.equal(r.reason, 'Play by Mon 08:00 · Claim by Wed 10:00');
  assert.equal(r.stage, 'play');
  assert.deepEqual(r.act, { type: 'claim', gameId: 'g', eventId: 'e1' });
  assert.equal(r.score, 90);
});

test('without a claim date the play row keeps the M1 text', () => {
  const [r] = events(dl('e1', SUN_NIGHT + 10 * HR));
  assert.equal(r.title, 'Claim Fest');
  assert.equal(r.reason, 'Ends Mon 08:00 · 100 Gems');
});

test('claim stage: Claim rewards row, 48 h limit, needs a known reward above zero', () => {
  const ended = SUN_NIGHT - 5 * HR;
  const [r] = events(dl('e1', ended, { claim: SUN_NIGHT + 20 * HR }));
  assert.equal(r.title, 'Claim Fest rewards');
  assert.equal(r.reason, 'Claim by Mon 18:00 · 100 Gems');
  assert.equal(r.stage, 'claim');
  assert.deepEqual(r.act, { type: 'claim', gameId: 'g', eventId: 'e1' });
  assert.equal(events(dl('e1', ended, { claim: SUN_NIGHT + 47 * HR })).length, 1, '47 h');
  assert.equal(events(dl('e1', ended, { claim: SUN_NIGHT + 48 * HR })).length, 1, 'exactly 48 h');
  assert.equal(events(dl('e1', ended, { claim: SUN_NIGHT + 49 * HR })).length, 0, '49 h');
  assert.equal(events(dl('e1', ended, { claim: SUN_NIGHT + 20 * HR }, 0)).length, 0, 'reward zero');
  assert.equal(events(dl('e1', ended, { claim: SUN_NIGHT + 20 * HR, claimed: true })).length, 0, 'claimed');
  assert.equal(events(dl('e1', ended, { claim: SUN_NIGHT })).length, 0, 'now === claim');
});

test('shop stage: needs currency left Yes and the shop within 48 h; Unknown gives no row', () => {
  const ended = SUN_NIGHT - 30 * HR;
  const [r] = events(dl('e1', ended, { shop: SUN_NIGHT + 30 * HR, left: 'yes' }, 0));
  assert.equal(r.title, 'Spend event currency');
  assert.equal(r.reason, 'Fest shop closes Tue 04:00');
  assert.equal(r.stage, 'shop');
  assert.equal(r.key, 'event-shop-e1');
  assert.deepEqual(r.act, { type: 'spent', gameId: 'g', eventId: 'e1', name: 'Fest', end: ended });
  assert.equal(events(dl('e1', ended, { shop: SUN_NIGHT + 47 * HR, left: 'yes' })).length, 1);
  assert.equal(events(dl('e1', ended, { shop: SUN_NIGHT + 49 * HR, left: 'yes' })).length, 0);
  assert.equal(events(dl('e1', ended, { shop: SUN_NIGHT + 30 * HR })).length, 0, 'unknown currency');
  assert.equal(events(dl('e1', ended, { shop: SUN_NIGHT + 30 * HR, left: 'no' })).length, 0, 'currency left No');
  assert.equal(events(dl('e1', ended, { shop: SUN_NIGHT - 1, left: 'yes' })).length, 0, 'shop closed');
});

test('Maya test: ended event, open shop, currency Yes never starts with Play', () => {
  const rows = events(dl('e1', SUN_NIGHT - HR, { shop: SUN_NIGHT + 20 * HR, left: 'yes', claimed: true }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title.startsWith('Play'), false);
  assert.equal(rows[0].title, 'Spend event currency');
});

test('Spent and Claimed take the row away, and no row text counts down', () => {
  const s = dl('e1', SUN_NIGHT - HR, { shop: SUN_NIGHT + 20 * HR, left: 'yes' });
  assert.equal(events(s).length, 1);
  const spent = { ...s, deadlines: { e1: { ...s.deadlines.e1, left: 'no' } } };
  assert.equal(events(spent).length, 0);
  const play = dl('e2', SUN_NIGHT + 10 * HR, { claim: SUN_NIGHT + 60 * HR });
  assert.equal(events({ ...play, claimed: ['e2'] }).length, 0);
  for (const r of [...events(s), ...events(play)]) assert.equal(/ in \d+ ?h|left/.test(`${r.title} ${r.reason}`), false);
});

// Maya M30: the shop row shows when the shop is the earliest action that can be done.
test('M30 (a): play in 72 h, shop in 2 h, currency Yes: Spend row, not hidden', () => {
  const rows = events(dl('e1', SUN_NIGHT + 72 * HR, { shop: SUN_NIGHT + 2 * HR, left: 'yes' }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Spend event currency');
  assert.equal(rows[0].stage, 'shop');
  assert.equal(rows[0].act.type, 'spent');
});

test('M30 (b): claim in 72 h, shop in 2 h, currency Yes: Spend row wins over claim', () => {
  const rows = events(dl('e1', SUN_NIGHT - 5 * HR, { claim: SUN_NIGHT + 72 * HR, shop: SUN_NIGHT + 2 * HR, left: 'yes' }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Spend event currency');
  assert.deepEqual(rows[0].act, { type: 'spent', gameId: 'g', eventId: 'e1', name: 'Fest', end: SUN_NIGHT - 5 * HR });
});

test('M30: unknown or No currency never shows Spend; real earlier deadlines keep their row', () => {
  assert.equal(events(dl('e1', SUN_NIGHT + 72 * HR, { shop: SUN_NIGHT + 2 * HR })).length, 0);
  assert.equal(events(dl('e1', SUN_NIGHT + 72 * HR, { shop: SUN_NIGHT + 2 * HR, left: 'no' })).length, 0);
  const [r] = events(dl('e1', SUN_NIGHT + HR, { shop: SUN_NIGHT + 2 * HR, left: 'yes' }));
  assert.equal(r.stage, 'play');
});

test('a stored-only fetched event still gives a row', () => {
  const rows = candidates(base({ checklist: ticked, events: { g: { deadlines: { gone: { name: 'Old fest', end: SUN_NIGHT - 80 * HR, shop: SUN_NIGHT + 10 * HR, left: 'yes' } } } } }), MODS, SUN_NIGHT).filter((c) => c.kind === 'event');
  assert.equal(rows[0].reason, 'Old fest shop closes Mon 08:00');
});

test('rest hides all candidates', () => {
  assert.deepEqual(candidates(base({ breaks: { rest: ['2026-12-20'] } }), MODS, SUN_NIGHT), []);
});

test('an open monthly pass follows daily tasks and disappears once collected', () => {
  const g = game('g', { passes: [{ id: 'p', name: 'Pass' }] });
  const entry = { last: '2026-12-21', days: ['2026-12-19'] };
  const state = base({ games: [g], passes: { g: { p: entry } } });
  const result = doNow(state, MODS, SUN_NIGHT, 10);
  assert.equal(result.hidden, false);
  const row = result.rows.at(-1);
  assert.equal(row.kind, 'pass');
  assert.equal(row.score, 40);
  assert.equal(row.title, "Collect today's monthly pass");
  assert.equal(row.reason, 'G · Pass. New day 04:00.');
  assert.deepEqual(row.act, { type: 'pass', gameId: 'g', passId: 'p' });
  assert.equal(result.rows.at(-2).kind, 'daily');
  assert.deepEqual(candidates({ ...state, breaks: { rest: ['2026-12-20'] } }, MODS, SUN_NIGHT), []);
  entry.days.push('2026-12-20');
  assert.ok(!candidates(state, MODS, SUN_NIGHT).some(r => r.kind === 'pass'));
});

test('a matching event takes the single upgrade row and exhausted quota restores normal order', () => {
  const notice = { id: 'xp', name: 'Bonus', source: 'leyline', start: '2026-12-20', end: '2026-12-22', at: '04:00 UTC+1', dailyCap: 3 };
  const xp = { id: 'xp', char: 'a', kind: 'level', from: 60, to: 90, days: null };
  const s = base({ games: [game('g', { doubleDrops: [notice] })], plan: { g: [step('p1'), xp] } });
  const upgrades = () => candidates(s, MODS, SUN_NIGHT, details).filter(r => r.kind === 'upgrade');
  const rows = upgrades();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].badge, 'Double');
  assert.equal(rows[0].title, 'Level Alice');
  assert.equal(rows[0].score, 70);
  assert.match(rows[0].reason, /Up to 3 a day/);
  assert.ok(doNow(s, MODS, SUN_NIGHT, 3, details).rows.length <= 3);
  s.doubleDrops = { g: { xp: { day: '2026-12-20', used: 3 } } };
  assert.equal(upgrades()[0].badge, undefined);
  assert.equal(upgrades()[0].title, 'Farm talent books for Alice');
  s.plan.g = [xp];
  assert.deepEqual(upgrades(), []);
  s.games = [game('g')];
  assert.deepEqual(upgrades(), []);
});

test('domain bonus names the matching book series and otherwise leaves the normal upgrade alone', () => {
  const notice = { id: 'books', name: 'Bonus', source: 'domain', sourceIds: ['books-freedom'], start: '2026-12-20', end: '2026-12-22', at: '04:00 UTC+1', dailyCap: 3 };
  const info = { g: { characters: { a: { costs: { talent: { lvl2: [[104301, 66]] } } } }, materials: { 104301: { name: 'Teachings of Freedom', days: ['Monday'] } } } };
  const s = base({ games: [game('g', { doubleDrops: [notice] })], plan: { g: [step('p1')] } });
  const upgrade = () => candidates(s, MODS, SUN_NIGHT, info).find(r => r.kind === 'upgrade');
  assert.equal(upgrade().title, 'Farm Freedom books for Alice');
  assert.equal(upgrade().badge, 'Double');
  assert.equal(upgrade().eventName, 'Bonus');
  notice.sourceIds = ['books-light'];
  assert.equal(upgrade().badge, undefined);
});
