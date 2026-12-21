// The Today signal (specs 168 and 167): src/waiting.js on top of the real doNow and checklist status.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { waitingByGame, hasDot, railCard, railLabel, cardTop } from '../src/waiting.js';
import { doNow } from '../src/doNow.js';
import { applyCheck, overview } from '../src/checklist.js';
import { todayList } from '../src/home.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const builtIn = require('../electron/games/index.cjs');
const DEFAULTS = {};

const reset = { hour: 4, utcOffset: 1 };
const game = (id, extra = {}) => ({ id, name: `Game ${id}`, short: id.toUpperCase(), icon: 'i.png', checklist: { reset, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'Weekly boss', day: 1 }] }, ...extra });
const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const SUN = at(2026, 12, 20, 22); // weekly resets Monday 04:00
const stamina = { name: 'Trailblaze Power', max: 300, minutes: 6 };
const base = (o = {}) => ({ games: [game('genshin'), game('hsr', { stamina })], checklist: { checks: {}, days: [] }, plan: {}, events: {}, eventFeed: {}, sessions: [], ...o });
// Any tick makes the app "not first run".
const ticked = (state, gameId, ids) => ({ ...state, checklist: ids.reduce((c, id) => applyCheck(c, state.games, gameId, id, true, SUN), state.checklist) });

test('rows are grouped per game in doNow order, and equal the doNow rows', () => {
  const state = ticked(base(), 'genshin', ['a']);
  const w = waitingByGame(state, {}, SUN);
  assert.equal(w.hidden, false);
  const rows = doNow(state, {}, SUN, Infinity).rows;
  for (const id of ['genshin', 'hsr']) assert.deepEqual(w.games[id].rows, rows.filter((r) => r.game === id));
  assert.deepEqual(w.games.hsr.rows.map((r) => r.kind), ['weekly', 'daily']);
  assert.equal(w.games.genshin.dailyLeft, 1);
  assert.equal(w.games.hsr.dailyLeft, 2);
});

test('dailyLeft is the open daily count of the one status source', () => {
  const state = ticked(base(), 'genshin', ['a']);
  const w = waitingByGame(state, {}, SUN);
  for (const row of overview(state.games, state.checklist, SUN).rows) {
    assert.equal(w.games[row.game.id].dailyLeft, row.daily.filter((i) => !i.done).length);
  }
});

test('a game without a checklist has no entry', () => {
  const none = base({ games: [game('genshin'), { id: 'x', name: 'X' }] });
  assert.equal(waitingByGame(ticked(none, 'genshin', ['a']), {}, SUN).games.x, undefined);
});

test('one status (M36): ticking every daily removes that row and leaves the other game alone', () => {
  const before = waitingByGame(ticked(base(), 'genshin', ['w']), {}, SUN);
  const after = waitingByGame(ticked(base(), 'genshin', ['w', 'a', 'b']), {}, SUN);
  assert.equal(after.games.genshin, undefined);
  assert.deepEqual(after.games.hsr, before.games.hsr);
  assert.equal(hasDot(after, 'genshin', true), false);
  assert.equal(hasDot(after, 'hsr', true), true);
  const noDaily = waitingByGame(ticked(base(), 'genshin', ['a', 'b']), {}, SUN);
  assert.equal(noDaily.games.genshin.dailyLeft, null);
});

test('first run, rest day, shelved game, sample pass and bad input give no entry', () => {
  assert.deepEqual(waitingByGame(base(), {}, SUN), { hidden: true, games: {} });
  assert.deepEqual(waitingByGame(undefined, {}, SUN), { hidden: true, games: {} });
  const sample = base({ passes: { genshin: { welkin: { last: '2027-01-01', days: [] } } }, passesDemo: ['genshin'] });
  assert.deepEqual(waitingByGame(sample, {}, SUN).games, {});
  const rest = waitingByGame(ticked(base({ breaks: { rest: ['2026-12-20'] } }), 'genshin', ['a']), {}, SUN);
  assert.deepEqual(rest.games, {});
  const shelved = waitingByGame(ticked(base({ shelf: { hsr: { status: 'dropped', at: SUN - 1 } } }), 'genshin', ['a']), {}, SUN);
  assert.deepEqual(Object.keys(shelved.games), ['genshin']);
});

test('the day boundary: a tick no longer counts after the reset', () => {
  const state = ticked(base(), 'genshin', ['a', 'b', 'w']);
  assert.equal(waitingByGame(state, {}, at(2026, 12, 21, 3, 59)).games.genshin, undefined);
  assert.equal(waitingByGame(state, {}, at(2026, 12, 21, 4, 0)).games.genshin.dailyLeft, 2);
});

test('hasDot: rows and on, rows and off, no entry, hidden', () => {
  const w = { hidden: false, games: { g: { rows: [{}] } } };
  assert.equal(hasDot(w, 'g', true), true);
  assert.equal(hasDot(w, 'g', false), false);
  assert.equal(hasDot(w, 'h', true), false);
  assert.equal(hasDot({ hidden: true, games: {} }, 'g', true), false);
  assert.equal(hasDot(null, 'g', true), false);
});

const rows = (n) => ({ hidden: false, games: { hsr: { rows: Array.from({ length: n }, (_, i) => ({ key: `k${i}`, title: `T${i}`, reason: `R${i}`, act: {} })) } } });
const hsr = game('hsr', { stamina });

test('railCard: three of five rows, and the status words', () => {
  const c = railCard(hsr, rows(5), base(), SUN);
  assert.deepEqual(c.rows, [0, 1, 2].map((i) => ({ key: `k${i}`, title: `T${i}`, reason: `R${i}` })));
  assert.equal(c.more, 2);
  assert.equal(c.status, 'waiting');
  assert.equal(c.name, 'Game hsr');
  assert.equal(railCard(hsr, rows(0), base(), SUN).status, 'calm');
  assert.equal(railCard(hsr, { hidden: true, games: {} }, base(), SUN).status, 'unknown');
});

test('railCard: the played line', () => {
  const played = (end, extra) => railCard(hsr, rows(0), base({ sessions: end ? [{ game: 'hsr', start: end - 60_000, end }] : [], ...extra }), SUN).played;
  assert.equal(played(at(2026, 12, 20, 10)), 'Last played today');
  assert.equal(played(at(2026, 12, 19, 23)), 'Last played yesterday');
  assert.equal(played(at(2026, 12, 17)), 'Last played 3 days ago');
  assert.equal(played(at(2026, 11, 2)), 'Last played 2 Nov');
  assert.equal(played(0), 'Not played yet');
  assert.equal(played(at(2026, 12, 20), { playing: ['hsr'] }), 'Running now');
});

test('railCard: stamina with a value, without one, and no config', () => {
  const full = railCard(hsr, rows(0), base({ stamina: { hsr: { value: 290, at: SUN } } }), SUN).stamina;
  assert.deepEqual(full, { label: 'Trailblaze Power', text: 'Full at Today 23:00' });
  assert.deepEqual(railCard(hsr, rows(0), base(), SUN).stamina, { label: 'Trailblaze Power', text: 'Unknown' });
  assert.equal(railCard(hsr, rows(0), base({ stamina: { hsr: { value: 'x', at: SUN } } }), SUN).stamina.text, 'Unknown');
  assert.equal(railCard(game('genshin'), rows(0), base(), SUN).stamina, null);
});

test('railLabel: counts and running', () => {
  const g = { name: 'Star Rail' };
  assert.equal(railLabel(g, 0, false), 'Star Rail');
  assert.equal(railLabel(g, 1, false), 'Star Rail, 1 thing waiting today');
  assert.equal(railLabel(g, 2, false), 'Star Rail, 2 things waiting today');
  assert.equal(railLabel(g, 0, true), 'Star Rail (running)');
  assert.equal(railLabel(g, 2, true), 'Star Rail, 2 things waiting today (running)');
});

test('cardTop: fits, passes the bottom, taller than the window, bad input', () => {
  assert.equal(cardTop({ iconTop: 100, cardHeight: 200, viewport: 800 }), 100);
  assert.equal(cardTop({ iconTop: 500, cardHeight: 200, viewport: 560 }), 352);
  assert.equal(cardTop({ iconTop: 100, cardHeight: 700, viewport: 560 }), 8);
  assert.equal(cardTop({ iconTop: NaN, cardHeight: 200, viewport: 800 }), 8);
  assert.equal(cardTop({ iconTop: 100, cardHeight: undefined, viewport: 800, pad: 12 }), 12);
});

test('open dailies light the dot while "Do first" on Home hides the summary row (Plan answer, spec 215)', () => {
  const state = ticked(base(), 'genshin', ['w']);
  const home = todayList(state, {}, SUN, {}, { expanded: true });
  assert.ok(!home.doFirst.rows.some((r) => r.kind === 'daily' || r.game === 'genshin'), 'Do first shows nothing for Genshin');
  const w = waitingByGame(state, {}, SUN);
  assert.deepEqual(w.games.genshin.rows.map((r) => r.kind), ['daily']);
  assert.equal(hasDot(w, 'genshin', true), true);
});

test('the rail never clips the active line or the running ring, and the icon keeps its own radius', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rules = [...css.matchAll(/^([^{}\n]*)\{([^{}]*)\}/gm)].map(([, sel, body]) => ({ sel: sel.split(',').map((s) => s.trim()), body }));
  const of = (selector) => rules.filter((r) => r.sel.includes(selector)).map((r) => r.body).join(';');
  assert.match(of('.rail a'), /overflow:\s*visible/);
  assert.doesNotMatch(of('.rail a'), /overflow:\s*hidden/);
  assert.match(of('.rail a img'), /border-radius:\s*10px/);
});

test('rail screenshot (spec 168): a second game has a dot, without touching the Today logic', () => {
  const now = at(2026, 12, 21, 12);
  const dots = (passes) => {
    const dd = demo.withDemoData({ ...structuredClone(DEFAULTS) }, true, now);
    const state = { ...dd, games: builtIn, checklist: { checks: {}, days: [] }, plan: { genshin: demo.PLAN }, passes, passesDemo: Object.keys(passes) };
    const w = waitingByGame(state, {}, now);
    return builtIn.filter((g) => hasDot(w, g.id, true)).map((g) => g.id);
  };
  assert.deepEqual(dots(demo.passes(now)), ['genshin']);
  assert.deepEqual(dots(demo.railShotPasses(now)).sort(), ['genshin', 'hsr']);
});
