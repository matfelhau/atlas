// Today widget on Home (spec 215): shared classes and UI text. Cases from the old Do now and Daily round cards live here too.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { todayList } from '../src/home.js';
import { applyCheck } from '../src/checklist.js';
import { dayKey } from '../src/time.js';

const page = '../../src/TodayList.jsx';
const H = 3_600_000;
const reset = { hour: 4, utcOffset: 1 };
const gi = { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', icon: 'g.png', accent: '#111',
  checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }], weekly: [{ id: 'bosses', label: 'Weekly bosses', day: 1 }, { id: 'bounties', label: 'Reputation bounties', day: 1 }] } };
const sr = { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', icon: 's.png', accent: '#222',
  checklist: { reset, daily: [{ id: 'training', label: 'Daily training' }], weekly: [{ id: 'echo', label: 'Echo of War', day: 1 }, { id: 'universe', label: 'Simulated Universe', day: 1 }] } };
const plain = { id: 'plain', name: 'Plain game', short: 'Plain' };
const SUN = Date.UTC(2026, 11, 20, 20, 0); // weekly reset in 7 hours
const MON = Date.UTC(2026, 11, 22, 12, 0); // no weekly reset within 24 hours
const ticked = { checks: { other: { x: '2020-01-01' } }, days: [] };
const mods = { genshin: { events: { currency: 'primogems' } }, hsr: {} };
const noop = () => {};
const on = { act: noop, tick: noop, more: noop, start: noop, launch: noop, skip: noop, end: noop, setPath: noop, edit: noop, done: noop, toggle: noop, move: noop };
const state = (o = {}) => ({ games: [gi, sr], checklist: ticked, plan: {}, events: {}, eventFeed: {}, sessions: [], ...o });
const view = (s, now = SUN, extra = {}, opts) => render(page, { data: todayList(s, mods, now, {}, opts), edit: [], editing: false, pathError: '', on, ...extra }, 'TodayListView');
const labels = (html) => [...html.matchAll(/<div class="check-sub"><span class="muted">([^<]*)<\/span>/g)].map((m) => m[1]);

test('first run with no checklist game renders nothing', async () => {
  assert.equal(await view(state({ games: [plain], checklist: undefined })), '');
  assert.equal(await view(state({ games: [], checklist: undefined })), '');
});

test('one widget with the head Today, a note, small buttons in the head and no primary', async () => {
  const html = await view(state());
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'btn', 'small', 'ghost', 'do-now-row', 'do-now-what', 'check-games', 'check-game', 'check-title', 'check-item', 'check-sub']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<div class="w-head">Today<span class="set-buttons">/);
  assert.match(html, /<span class="w-note">0 of 6 done\. Weekly reset Mon 21\.<\/span>/);
  assert.match(html, /<button class="btn small">Start round<\/button>/);
  assert.match(html, /<button class="btn ghost small">Edit order<\/button>/);
  assert.ok(html.indexOf('Start round') < html.indexOf('</div>'), 'buttons sit inside the head');
  assert.equal(c.has('primary'), false);
  for (const old of ['Do now', 'Daily round', 'Checklist', 'streak-warning']) assert.equal(html.includes(old), false, old);
  assert.equal(html.includes('+'), false);
  assert.equal(/ in \d+ ?h/.test(html), false);
});

test('section labels: Do first before Per game, with the count on the right', async () => {
  const html = await view(state());
  assert.deepEqual(labels(html).slice(0, 2), ['Do first', 'Per game']);
  assert.match(html, /<span class="muted">Do first<\/span><span class="muted">4 things<\/span>/);
  assert.match(html, /<span class="muted">Daily<\/span><span class="muted">Resets \d\d:\d\d<\/span>/);
  assert.match(html, /<span class="muted">Weekly<\/span><span class="muted">Resets Mon \d\d:\d\d<\/span>/);
  const one = await view(state({ games: [{ ...gi, checklist: { ...gi.checklist, weekly: [gi.checklist.weekly[0]] } }] }));
  assert.match(one, /<span class="muted">1 thing<\/span>/);
});

test('Do first: three rows with a small button, the rest behind a text button that toggles', async () => {
  const html = await view(state());
  assert.equal((html.match(/class="do-now-row"/g) || []).length, 3);
  assert.equal((html.match(/<button class="btn small">Done<\/button>/g) || []).length, 3);
  assert.match(html, /<button class="text-btn">Show 1 more<\/button>/);
  assert.equal(html.includes('dailies left'), false);
  assert.equal(html.includes('Show fewer'), false);
  const all = await view(state(), SUN, {}, { expanded: true });
  assert.equal((all.match(/class="do-now-row"/g) || []).length, 4);
  assert.match(all, /<button class="text-btn">Show fewer<\/button>/);
  assert.equal(all.includes('Show 1 more'), false);
  const few = await view(state({ games: [{ ...gi, checklist: { ...gi.checklist, weekly: [gi.checklist.weekly[0]] } }] }));
  assert.equal(classes(few).has('text-btn'), false);
});

test('shown once: a weekly in a Do first row is not repeated in its column, but the count includes it', async () => {
  const html = await view(state(), SUN, {}, { expanded: true });
  assert.equal((html.match(/type="checkbox"/g) || []).length, 2, 'only the two dailies are left in the columns');
  assert.match(html, /<span class="muted">0 of 3<\/span>/);
  const capped = await view(state());
  assert.equal((capped.match(/type="checkbox"/g) || []).length, 3, 'the item behind the button stays in its column');
  const done = await view(state({ checklist: applyCheck(ticked, [gi, sr], 'genshin', 'bosses', true, SUN) }), SUN, {}, { expanded: true });
  assert.match(done, /<label class="check-item done"><input type="checkbox" checked=""[^>]*\/><span>Weekly bosses<\/span><\/label>/);
});

test('calm line is muted text, with no calm class', async () => {
  const html = await view(state(), MON);
  assert.match(html, /<span class="muted">Do first<\/span><\/div><p class="muted">Nothing urgent\.<\/p>/);
  assert.equal(classes(html).has('do-now-row'), false);
  assert.equal(html.includes('calm'), false);
});

test('no Do first part on first run, but the columns show', async () => {
  const html = await view(state({ checklist: undefined }));
  assert.equal(html.includes('Do first'), false);
  assert.deepEqual(labels(html).slice(0, 2), ['Per game', 'Daily']);
  assert.equal(classes(html).has('do-now-row'), false);
});

test('no checklist game: no Per game, no count and no round buttons, only the streak line', async () => {
  const sessions = [1, 2].map((n) => ({ game: 'plain', start: SUN - n * 24 * H, end: SUN - n * 24 * H + H }));
  const html = await view(state({ games: [plain], sessions }));
  assert.equal(html.includes('Per game'), false);
  assert.equal(classes(html).has('check-games'), false);
  assert.equal(classes(html).has('w-note'), false);
  assert.equal(html.includes('Start round'), false);
  assert.equal(html.includes('Edit order'), false);
});

test('streak: chip strong on the title row, muted line for a game without a column', async () => {
  const day = (n) => ({ start: SUN - n * 24 * H, end: SUN - n * 24 * H + H });
  const sessions = [1, 2, 3].map((n) => ({ game: 'genshin', ...day(n) })).concat([1, 2].map((n) => ({ game: 'plain', ...day(n) })));
  const html = await view(state({ games: [gi, plain, sr], sessions }));
  assert.match(html, /<span class="chip strong">3-day streak\. Play today\.<\/span>/);
  assert.match(html, /<p class="muted">Plain: play today to keep your 2-day streak\.<\/p>/);
  assert.equal((html.match(/-day streak\. Play today\./g) || []).length, 1);
});

test('round: chips per status, buttons on the current column, Game file: Unknown', async () => {
  const key = dayKey(SUN);
  const round = { startedAt: SUN, day: key, games: [{ id: 'genshin', status: 'running' }, { id: 'hsr', status: 'current' }] };
  const html = await view(state({ round, settings: { gamePaths: { genshin: 'C:/g.exe' } } }));
  assert.match(html, /<span class="chip strong">Running<\/span>/);
  assert.match(html, /<span class="chip">Next<\/span>/);
  assert.match(html, />Skip to next game</);
  assert.match(html, />End round</);
  assert.equal(html.includes('Start round'), false);
  assert.equal(html.includes('Edit order'), false, 'hidden while a round runs');
  assert.match(html, /Game file: Unknown\. Start the game yourself\. Atlas follows along\./);
  assert.match(html, />Set game file</);
  const withPath = await view(state({ round, settings: { gamePaths: { genshin: 'C:/g.exe', hsr: 'C:/s.exe' } } }));
  assert.match(withPath, /<button class="btn small">Start Star Rail<\/button>/);
  assert.equal(withPath.includes('Game file: Unknown'), false);
});

test('round: done, skipped, failed and closed chips and the finished summary', async () => {
  const key = dayKey(SUN);
  const round = { startedAt: SUN - H, day: key, endedAt: SUN, games: [
    { id: 'genshin', status: 'done', seenAt: SUN - H, lastSeen: SUN - 30 * 60e3 },
    { id: 'hsr', status: 'skipped' }] };
  const html = await view(state({ round }));
  assert.match(html, /<span class="chip">Closed · 1 task left<\/span>/, 'Maya M27: closed with tasks left is neutral');
  assert.equal(html.includes('chip up'), false);
  assert.match(html, /<span class="chip">Skipped<\/span>/);
  assert.match(html, /<p class="muted">Round finished \d\d:\d\d\. 1 game, 30m played\.<\/p>/);
  assert.match(html, />Start round</);
  const full = { ...state().games[0], checklist: { reset, daily: [], weekly: [] } };
  const done = await view(state({ games: [full], round: { startedAt: SUN - H, day: key, games: [{ id: 'genshin', status: 'done', seenAt: SUN - H, lastSeen: SUN - 30 * 60e3 }] } }));
  assert.match(done, /<span class="chip up">Done \d\d:\d\d · 30m<\/span>/);
  const failed = await view(state({ round: { startedAt: SUN, day: key, games: [{ id: 'genshin', status: 'failed' }] } }));
  assert.match(failed, /<span class="chip down">Could not start<\/span>/);
});

test('round order editor: set-row per game with a toggle and two icon buttons, Done, no columns', async () => {
  const edit = [{ id: 'genshin', on: true, game: gi }, { id: 'hsr', on: true, game: sr }, { id: 'x', on: false, game: { ...sr, id: 'x' } }];
  const html = await view(state(), SUN, { editing: true, edit });
  const c = classes(html);
  for (const k of ['set-row', 'toggle', 'icon-btn']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/class="set-row"/g) || []).length, 3);
  assert.equal((html.match(/class="icon-btn"/g) || []).length, 6);
  assert.match(html, /<button class="btn small">Done<\/button>/);
  assert.equal(c.has('check-games'), false);
  assert.equal(html.includes('Start round'), false);
  assert.match(html, /Do first/);
  assert.ok(!html.includes('btn primary'));
});

test('a round game with a checklist but no items has a column with only its title row', async () => {
  const empty = { id: 'empty', name: 'Empty list', short: 'Empty', icon: 'e.png', checklist: { reset, daily: [], weekly: [] } };
  const html = await view(state({ games: [empty] }));
  assert.match(html, /<b>Empty<\/b>/);
  assert.equal(classes(html).has('check-item'), false);
  assert.equal(html.includes('of 0'), false);
});

test('an idle game with no game file shows no file line before the round starts', async () => {
  assert.equal((await view(state())).includes('Game file'), false);
});

test('empty round order shows the no-games line', async () => {
  const data = todayList(state(), mods, SUN);
  const stripped = { ...data, games: data.games.map((c) => ({ ...c, round: null })), round: { ...data.round, startable: false } };
  const html = await render(page, { data: stripped, edit: [], editing: false, pathError: '', on }, 'TodayListView');
  assert.match(html, /<p class="muted">No games in the round\. Add a game with Edit order\.<\/p>/);
  assert.equal(html.includes('Start round'), false);
});

test('path error is announced', async () => {
  const html = await view(state(), SUN, { pathError: 'That file is not a program.' });
  assert.match(html, /<div class="muted" role="alert">That file is not a program\.<\/div>/);
});

test('M26 and M30: shop deadlines give Spend event currency with a Spent button, never Claimed', async () => {
  const h = H;
  const mk = (id, end, d) => ({ genshin: { manual: [{ id, name: 'Test run', end, reward: 420 }], deadlines: { [id]: { name: 'Test run', end, shop: SUN + 2 * h, left: 'yes', ...d } }, claimed: id === 'a0' ? ['a0'] : [] } });
  for (const events of [mk('a0', SUN - h, {}), mk('a1', SUN + 72 * h, {}), mk('b1', SUN - h, { claim: SUN + 72 * h })]) {
    const html = await view(state({ games: [gi], events }));
    assert.match(html, /Spend event currency/);
    assert.match(html, /<button class="btn small">Spent<\/button>/);
    assert.equal(html.includes('>Claimed<'), false);
  }
});

test('M30: Spent does not claim; the act is spent, and the claim row is back after it', async () => {
  const { candidates } = await import('../src/doNow.js');
  const { setLeft } = await import('../src/events.js');
  const ev = { id: 'b1', name: 'Test run', end: SUN - H, reward: 420 };
  const user = { manual: [ev], claimed: [], rewards: {}, deadlines: { b1: { name: 'Test run', end: ev.end, claim: SUN + 20 * H, shop: SUN + 2 * H, left: 'yes' } } };
  const rowsOf = (u) => candidates(state({ games: [gi], events: { genshin: u } }), mods, SUN).filter((c) => c.kind === 'event');
  const [spend] = rowsOf(user);
  assert.equal(spend.act.type, 'spent');
  const after = setLeft(user, { id: spend.act.eventId, name: spend.act.name, end: spend.act.end }, 'no', SUN);
  assert.deepEqual(after.claimed, []);
  assert.equal(rowsOf(after)[0].title, 'Claim Test run rewards');
});

test('section labels use the muted class so they pass colour contrast', async () => {
  const html = await view(state());
  assert.match(html, /<div class="check-sub"><span class="muted">Do first<\/span>/);
});
