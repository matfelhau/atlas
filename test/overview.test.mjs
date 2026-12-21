// Game overview: nøkkeltall, Next up, Jump back in og Compact/Rich (src/overview.js).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kpis, nextUp, jumpBack, pageKey, modeFor, withMode, withLast } from '../src/overview.js';
import { menuFor } from '../src/workspace.js';
import * as overview from '../src/overview.js';

test('Quick access keeps unique owned pins first and fills four places in catalogue order', () => {
  const characters = Object.freeze(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => ({ id })));
  const owned = Object.freeze(['f', 'e', 'd', 'c', 'b', 'a']);
  const pins = Object.freeze(['g', 'e', 'e', 'f', 'unknown']);
  const result = overview.quickCharacters(characters, owned, pins);
  assert.deepEqual(result, [characters[4], characters[5], characters[0], characters[1]]);
});

test('Quick access omits missing, duplicate and unowned characters without filling empty places', () => {
  const a = { id: 'a' }, b = { id: 'b' };
  assert.deepEqual(overview.quickCharacters([], ['a'], ['a']), []);
  assert.deepEqual(overview.quickCharacters([a, b], [], ['a']), []);
  assert.deepEqual(overview.quickCharacters([a, a, b], ['b', 'gone', 'a', 'a'], []), [a, b]);
});

const H = 3600e3, D = 24 * H;
const now = new Date(2026, 11, 18, 12, 0).getTime();
const game = { id: 'g', name: 'G', genre: 'gacha', stamina: { name: 'Resin', max: 200, minutes: 8 },
  patches: { cycle: 42, known: [['7.3', '2026-12-16'], ['7.4', '2026-12-30']] },
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }] },
  resets: [{ name: 'Abyss', monthly: 20 }] };
const sess = (daysAgo, hrs) => ({ game: 'g', start: now - daysAgo * D, end: now - daysAgo * D + hrs * H });

test('kpis pick four by priority and follow the game features', () => {
  const data = { sessions: [sess(1, 2), sess(2, 1), sess(20, 3)], owned: ['a', 'b'], total: 10, stamina: { value: 100, at: now } };
  const k = kpis(game, ['characters'], data, now);
  assert.deepEqual(k.map((x) => x.key), ['time', 'sessions', 'characters', 'stamina']);
  assert.equal(k[0].label, 'This version 7.3');
  assert.equal(k[1].value, '2'); // the 20 days old session is before 7.3 (2 days ago)
  assert.equal(k[1].label, 'Sessions this version');
  assert.equal(k[2].value, '2');
  assert.equal(k[3].value, '100 / 200');
  assert.ok(k.every((x) => !('note' in x)), 'values only');
});

test('kpis without characters or stamina fall back to streak and average', () => {
  const bare = { id: 'b', name: 'B' };
  const k = kpis(bare, [], { sessions: [sess(0.2, 1), sess(1, 1), sess(2, 1), sess(40, 1)] }, now);
  assert.deepEqual(k.map((x) => x.key), ['time', 'sessions', 'streak', 'avg']);
  assert.equal(k[0].label, 'Last 30 days');
  assert.equal(k[1].value, '3');
  assert.equal(k[1].label, 'Sessions, last 30 days');
  assert.equal(k[2].value, '3 days');
});

test('kpis with no data is empty or only what exists', () => {
  assert.deepEqual(kpis({ id: 'b' }, [], {}, now), []);
  assert.deepEqual(kpis({ id: 'b' }, [], undefined, now), []);
  const k = kpis({ id: 'b' }, ['characters'], { sessions: [], owned: [], total: 5 }, now);
  assert.deepEqual(k.map((x) => x.key), ['characters']);
  assert.equal(k[0].value, '0');
  assert.deepEqual(kpis({ id: 'b' }, ['characters'], { total: 0, owned: [] }, now), []);
  assert.equal(kpis(game, [], { sessions: [sess(0.1, 1)] }, now, 2).length, 2);
});

test('kpis ignore stale stamina input and broken sessions', () => {
  const k = kpis(game, [], { sessions: [{ game: 'g', start: 5, end: 5 }], stamina: { value: 'x', at: now } }, now);
  assert.deepEqual(k, []);
});

test('nextUp is ordered by time and has fixed texts', () => {
  const list = nextUp(game, { banners: [{ name: 'Phase 1', start: now - D, end: now + 3 * D }] }, now);
  assert.deepEqual(list.map((x) => x.key), ['reset', 'reset:Abyss', 'banner', 'patch']);
  assert.ok(list.every((x, i) => i === 0 || list[i - 1].at <= x.at));
  assert.equal(list[3].label, 'Version 7.4');
  assert.match(list[0].when, /^Tomorrow 04:00$/);
  assert.equal(list[2].label, 'Phase 1 ends');
});

test('nextUp ignores ended or unstarted banners, marks expected patches and respects max', () => {
  const g = { ...game, patches: { cycle: 42, known: [['7.3', '2026-12-16']] } };
  const list = nextUp(g, { banners: [{ name: 'Old', start: now - 9 * D, end: now - D }, { name: 'Later', start: now + D, end: now + 9 * D }] }, now);
  assert.equal(list.some((x) => x.key === 'banner'), false);
  const p = list.find((x) => x.key === 'patch');
  assert.equal(p.expected, true);
  assert.equal(p.label, 'New version');
  assert.ok(p.when.startsWith('~'));
  assert.equal(nextUp(game, {}, now, 1).length, 1);
});

test('nextUp for a game with nothing, bad state or no game', () => {
  assert.deepEqual(nextUp({ id: 'b' }, {}, now), []);
  assert.deepEqual(nextUp({ id: 'b' }, { banners: 'x' }, now), []);
  assert.deepEqual(nextUp(null, {}, now), []);
  assert.deepEqual(nextUp({ id: 'b', checklist: { reset: { hour: 99, utcOffset: 1 } } }, undefined, now), []);
});

const feats = ['characters', 'plan', 'prep', 'journal', 'versions'];
const gacha = { id: 'genshin', genre: 'gacha' };

test('pageKey remembers pages but not overview', () => {
  const menu = menuFor(gacha, feats);
  const items = menu.flatMap((s) => s.items);
  assert.equal(pageKey(items.find((i) => i.key === 'overview')), null);
  assert.equal(pageKey(items.find((i) => i.key === 'collection')), 'collection', 'Collection is now a page in the workspace');
  assert.equal(pageKey(items.find((i) => i.key === 'journal')), 'journal');
  const plan = items.find((i) => i.key === 'plan');
  assert.equal(pageKey(plan, 'prep'), 'plan/prep');
  assert.equal(pageKey(plan, 'nonsense'), 'plan');
  assert.equal(pageKey(null), null);
});

test('jumpBack keeps one last page per game and drops removed pages', () => {
  const last = { genshin: 'plan/prep', hsr: 'journal' };
  const a = jumpBack(menuFor(gacha, feats), last, 'genshin');
  assert.deepEqual(a, { label: 'Plan · Patch prep', href: '#/game/genshin/plan/prep' });
  const b = jumpBack(menuFor({ id: 'hsr', genre: 'gacha' }, feats), last, 'hsr');
  assert.deepEqual(b, { label: 'Sessions', href: '#/game/hsr/journal' });
  // feature removed -> no shortcut
  assert.equal(jumpBack(menuFor(gacha, ['characters']), last, 'genshin'), null);
  // view removed -> the page itself
  const j = jumpBack(menuFor(gacha, ['characters', 'plan']), last, 'genshin');
  assert.equal(j.href, '#/game/genshin/plan');
  // nothing stored, junk and overview
  assert.equal(jumpBack(menuFor(gacha, feats), {}, 'genshin'), null);
  assert.equal(jumpBack(menuFor(gacha, feats), null, 'genshin'), null);
  assert.equal(jumpBack(menuFor(gacha, feats), { genshin: '../x' }, 'genshin'), null);
  assert.equal(jumpBack(menuFor(gacha, feats), { genshin: 'overview' }, 'genshin'), null);
  assert.deepEqual(jumpBack(menuFor(gacha, feats), { genshin: 'collection' }, 'genshin'), { label: 'Collection', href: '#/game/genshin/collection' });
  assert.equal(jumpBack(menuFor(gacha, []), { genshin: 'collection' }, 'genshin'), null, 'no characters, no collection');
});

test('mode defaults to rich, validates, and is stored per game', () => {
  assert.equal(modeFor(undefined, 'a'), 'rich');
  assert.equal(modeFor({ a: 'compact' }, 'a'), 'compact');
  assert.equal(modeFor({ a: 'compact' }, 'b'), 'rich');
  assert.equal(modeFor({ a: 'huge' }, 'a'), 'rich');
  const m = withMode({}, 'a', 'compact');
  assert.deepEqual(m, { a: 'compact' });
  assert.deepEqual(withMode(m, 'b', 'rich'), { a: 'compact', b: 'rich' });
  assert.equal(withMode(m, 'a', 'huge'), null);
  assert.equal(withMode(m, '', 'rich'), null);
  assert.equal(withMode(m, 5, 'rich'), null);
  assert.equal(withMode(m, 'a', 'compact'), m);
  assert.deepEqual(withMode(undefined, 'a', 'rich'), { a: 'rich' });
});

test('withLast validates the page key', () => {
  assert.deepEqual(withLast({}, 'a', 'plan/prep'), { a: 'plan/prep' });
  for (const bad of ['', 'a/b/c', '/x', 'Plan', 'x y', null, 7, 'a'.repeat(40)]) assert.equal(withLast({}, 'a', bad), null);
});

test('Do first on Overview shows the first open Update day step and moves on when it is ticked', async () => {
  const { doFirstRow } = await import('../src/overview.js');
  const game = { id: 'genshin', patches: { open: '11:00 UTC+8', known: [['7.3', '2026-12-16'], ['7.4', '2027-01-05', { compensation: 300 }]] } };
  const now = Date.parse('2027-01-04T10:00:00Z');
  const row = doFirstRow(game, ['versions'], {}, now);
  assert.deepEqual([row.key, row.version, row.href], ['download', '7.4', '#/game/genshin/versions/update']);
  assert.equal(typeof row.label, 'string');
  const next = doFirstRow(game, ['versions'], { '7.4': { download: true } }, now);
  assert.notEqual(next.key, 'download', 'a ticked step leaves Overview at once');
  const all = Object.fromEntries(['download', 'compensation', 'event-primos', 'scan-roster'].map((k) => [k, true]));
  assert.equal(doFirstRow(game, ['versions'], { '7.4': all }, now), null);
  assert.equal(doFirstRow(game, [], {}, now), null, 'games without the versions feature never show it');
  assert.equal(doFirstRow({ id: 'x', patches: { open: '11:00 UTC+8', known: [['7.3', '2026-12-16']] } }, ['versions'], {}, now), null, 'no announced version');
  assert.equal(doFirstRow(null, ['versions'], {}, now), null);
});

test('overview marks a resting streak', () => {
  const row = kpis(game, [], { sessions: [sess(2,1)], breaks: { rest: ['2026-12-17','2026-12-18'] } }, now).find(x => x.key === 'streak');
  assert.equal(row.rest, true);
  assert.equal(row.value, '1 day');
});

test('stamina kpi formats a large value with the thousands separator', () => {
  const g = { ...game, stamina: { name: 'Power', max: 300, minutes: 6, reserve: { name: 'R', max: null, minutes: null } } };
  const k = kpis(g, [], { sessions: [], owned: [], total: 0, stamina: { value: 9999, at: now } }, now).find((x) => x.key === 'stamina');
  assert.equal(k.value, '9,999 / 300');
});
