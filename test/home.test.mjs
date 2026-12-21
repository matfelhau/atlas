// Home "Today": statuslinje per spill (src/home.js).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusLines, nextPatch, staminaStrip, gameOrder, gameRows, orderPending, todayCards, weekGameCols, widgetState, slimHint } from '../src/home.js';

test('only empty pins, recents and an empty or unread visit get slim hints', () => {
  for (const id of ['pins', 'recents']) {
    for (const input of [[], undefined, { length: 1 }]) assert.equal(widgetState(id, input), 'empty');
    assert.equal(widgetState(id, [{}]), 'filled');
    assert.equal(slimHint(id, 'unread'), '');
  }
  assert.equal(widgetState('since', { first: true, items: [] }), 'unread');
  assert.equal(widgetState('since', { first: false, items: [] }), 'empty');
  assert.equal(widgetState('since', { first: false, items: [{}] }), 'filled');
  assert.equal(widgetState('calendar', []), 'filled');
  assert.equal(slimHint('calendar', 'empty'), '');
  assert.equal(slimHint('pins', 'filled'), '');
  assert.equal(slimHint('pins', 'empty'), 'None yet. Open a character and press Pin.');
  assert.equal(slimHint('recents', 'empty'), 'Nothing viewed yet. Characters and pages you open show up here.');
  assert.equal(slimHint('since', 'empty'), 'Nothing new since you last opened Atlas.');
  assert.equal(slimHint('since', 'unread'), 'Not recorded. Fills in from your next visit.');
});

const now = new Date(2026, 11, 18, 12, 0).getTime();
const resin = { name: 'Resin', max: 200, minutes: 8 };
const full = { id: 'g', name: 'Game G', short: 'G', stamina: resin,
  patches: { cycle: 42, known: [['7.3', '2026-12-16'], ['7.4', '2026-12-30']] },
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'W' }] } };
const bare = { id: 'b', name: 'Bare', short: 'B' };

test('todayCards: empty library and custom game without art or time', () => {
  assert.deepEqual(todayCards([], []), []);
  const game = { id: 'custom', name: 'Custom game' };
  const [card] = todayCards([game], []);
  assert.equal(card.game, game);
  assert.equal(card.ms, null);
});

test('todayCards: library order, hidden game omitted, lifetime total, zero and unknown', () => {
  const games = ['z', 'a', 'hidden', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: id, hidden: id === 'hidden' }));
  const sessions = [
    { game: 'a', start: 100, end: 100 }, { game: 'hidden', start: 1, end: 90 },
    { game: 'z', start: 1, end: 51 }, { game: 'z', start: now, end: now + 10 },
  ];
  const cards = todayCards(games, sessions);
  assert.deepEqual(cards.map(({ game, ms }) => [game.id, ms]), [
    ['z', 60], ['a', 0], ['c', null], ['d', null], ['e', null], ['f', null],
  ]);
});

test('no games gives no lines, also for bad state', () => {
  assert.deepEqual(statusLines({ games: [] }, now), []);
  assert.deepEqual(statusLines({}, now), []);
  assert.deepEqual(statusLines(null, now), []);
});

test('game without any data is empty', () => {
  const [l] = statusLines({ games: [bare] }, now);
  assert.equal(l.empty, true);
  assert.deepEqual(l.parts, []);
});

test('mixed: stamina, checklist and next patch for one game, empty for another', () => {
  const state = { games: [full, bare], stamina: { g: { value: 100, at: now } }, checklist: {} };
  const [a, b] = statusLines(state, now);
  const text = a.parts.map((p) => p.text);
  assert.equal(text[0], 'Resin 100/200');
  assert.match(text[1], /^Full /); // fast klokkeslett eller dag, ikke nedtelling
  assert.ok(text.includes('Checklist 0/3 done'));
  assert.ok(text.some((t) => t.startsWith('7.4 ')));
  assert.equal(b.empty, true);
});

test('overflowing stamina keeps the fixed "since" text', () => {
  const state = { games: [full], stamina: { g: { value: 200, at: now - 3_600_000 } } };
  const [l] = statusLines(state, now);
  assert.match(l.parts[1].text, /^Overflowing since/);
});

test('checklist item done is counted', () => {
  const state = { games: [full], checklist: { checks: { g: { a: now } } } };
  const text = statusLines(state, now)[0].parts.map((p) => p.text);
  assert.ok(text.some((t) => /^Checklist \d\/3 done$/.test(t)));
});

test('nextPatch skips past versions and marks expected dates', () => {
  assert.equal(nextPatch(full, now).version, '7.4');
  const after = new Date(2027, 0, 5).getTime();
  const p = nextPatch(full, after);
  assert.equal(p.expected, true);
  assert.equal(nextPatch(bare, now), null);
  assert.equal(nextPatch({ id: 'x', patches: { known: [['1.0', '2020-01-01']] } }, now), null);
});

test('a patch on today still counts as next', () => {
  assert.equal(nextPatch(full, new Date(2026, 11, 30, 23, 0).getTime()).version, '7.4');
});

// Idea 101: the commissions part in the status line.
test('status line has the daily commissions part only while a read from today is below total', () => {
  const daily = { commissions: { name: 'Daily commissions', label: 'Commission' }, pass: { name: 'Battle Pass', label: 'Battle Pass' } };
  const g = { ...full, daily };
  const read = (done, h) => ({ g: { commissions: { done, total: 4, at: new Date(2026, 11, 18, h, 0).getTime(), conf: 90 }, pass: null, held: {} } });
  const texts = (dailyRead, game = g) => statusLines({ games: [game], stamina: { g: { value: 100, at: now } }, dailyRead }, now)[0].parts.map((p) => p.text);
  const list = texts(read(3, 9));
  assert.ok(list.includes('Daily commissions 3/4'));
  assert.ok(list.indexOf('Daily commissions 3/4') > list.findIndex((t) => t.startsWith('Full ') || t.includes('/200')), 'after the stamina parts');
  assert.equal(texts(read(4, 9)).some((t) => t.startsWith('Daily commissions')), false, 'full read');
  assert.equal(texts(read(3, 3)).some((t) => t.startsWith('Daily commissions')), false, 'read before the reset');
  assert.equal(texts(undefined).some((t) => t.startsWith('Daily commissions')), false, 'no read');
  assert.equal(texts(read(3, 9), full).some((t) => t.startsWith('Daily commissions')), false, 'game without daily');
});

test('status line formats a large stamina value with the thousands separator', () => {
  const rs = { name: 'Power', max: 300, minutes: 6, reserve: { name: 'R', max: null, minutes: null } };
  const g = { ...full, stamina: rs };
  const state = { games: [g], stamina: { g: { value: 9999, at: now } } };
  const t = statusLines(state, now)[0].parts[0].text;
  assert.equal(t, 'Power 9,999/300');
});

// ---- todayList and headNote (spec 215) ----
import { todayList, headNote } from '../src/home.js';
import { applyCheck } from '../src/checklist.js';
import { busyDay } from '../src/busyDay.js';
import { leftToday } from '../src/tray.js';
import { dayKey } from '../src/time.js';

const H = 3_600_000;
const reset = { hour: 4, utcOffset: 1 };
const gi = { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', icon: 'g.png', accent: '#111',
  checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }], weekly: [{ id: 'bosses', label: 'Weekly bosses', day: 1 }, { id: 'bounties', label: 'Reputation bounties', day: 1 }] } };
const sr = { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', icon: 's.png', accent: '#222',
  checklist: { reset, daily: [{ id: 'training', label: 'Daily training' }], weekly: [{ id: 'echo', label: 'Echo of War', day: 1 }, { id: 'universe', label: 'Simulated Universe', day: 1 }] } };
const plain = { id: 'plain', name: 'Plain game', short: 'Plain' };
const empty = { id: 'empty', name: 'Empty list', short: 'Empty', icon: 'e.png', checklist: { reset, daily: [], weekly: [] } };
// Sunday 20 December 2026, 20:00 UTC: weekly reset (Mon 04:00 at UTC+1) is 7 hours away, so open weeklies are Do first rows.
const SUN = Date.UTC(2026, 11, 20, 20, 0);
const ticked = { checks: { other: { x: '2020-01-01' } }, days: [] }; // not first run
const mk = (o = {}) => ({ games: [gi, sr], checklist: ticked, plan: {}, events: {}, eventFeed: {}, sessions: [], ...o });
const day = (n) => ({ start: SUN - n * 24 * H, end: SUN - n * 24 * H + H });
const mods = { genshin: { events: { currency: 'primogems' } }, hsr: {} };

test('todayList: dailies are not Do first rows, the cap is three, expanded gives all', () => {
  const t = todayList(mk(), mods, SUN);
  assert.equal(t.hidden, false);
  assert.equal(t.doFirst.count, 4);
  assert.equal(t.doFirst.rows.length, 3);
  assert.equal(t.doFirst.more, 1);
  assert.equal(t.doFirst.fewer, false);
  assert.ok(t.doFirst.rows.every((r) => r.kind !== 'daily' && !/dailies? left/.test(r.title)));
  const x = todayList(mk(), mods, SUN, {}, { expanded: true });
  assert.equal(x.doFirst.rows.length, 4);
  assert.equal(x.doFirst.more, 0);
  assert.equal(x.doFirst.fewer, true);
  assert.equal(todayList(mk(), mods, SUN, {}, { max: 5 }).doFirst.fewer, false);
});

test('todayList: calm when only dailies are open, hidden Do first on first run', () => {
  const mon = Date.UTC(2026, 11, 22, 12, 0); // weekly reset is 6 days away
  const calm = todayList(mk(), mods, mon);
  assert.equal(calm.doFirst.calm, true);
  assert.equal(calm.doFirst.hidden, false);
  assert.deepEqual(calm.doFirst.rows, []);
  assert.equal(calm.games.length, 2);
  const first = todayList(mk({ checklist: undefined }), mods, SUN);
  assert.equal(first.doFirst.hidden, true);
  assert.equal(first.doFirst.calm, false);
  assert.equal(first.hidden, false, 'columns still show');
});

test('todayList: shown once (M47): a Do first weekly is first, behind the cap it is not, done is never first', () => {
  const t = todayList(mk(), mods, SUN);
  const shown = new Set(t.doFirst.rows.map((r) => `${r.act.gameId}/${r.act.itemId}`));
  assert.equal(shown.size, 3);
  const weeklies = t.games.flatMap((c) => c.weekly.map((i) => [`${c.game.id}/${i.id}`, i]));
  assert.equal(weeklies.length, 4);
  for (const [key, i] of weeklies) assert.equal(i.first, shown.has(key), key);
  assert.equal(weeklies.filter(([, i]) => i.first).length, 3);
  const g = t.games.find((c) => c.game.id === 'genshin');
  assert.equal(g.total, 4);
  assert.equal(g.weekly.length, 2, 'the count and list still include the Do first item');
  // Ticking a Do first item: the row goes at once and the item is ticked in its column.
  const [row] = t.doFirst.rows;
  const after = todayList(mk({ checklist: applyCheck(ticked, [gi, sr], row.act.gameId, row.act.itemId, true, SUN) }), mods, SUN);
  assert.ok(!after.doFirst.rows.some((r) => r.key === row.key));
  const item = after.games.find((c) => c.game.id === row.act.gameId).weekly.find((i) => i.id === row.act.itemId);
  assert.deepEqual([item.done, item.first], [true, false]);
  // With everything expanded nothing is behind the cap.
  assert.ok(todayList(mk(), mods, SUN, {}, { expanded: true }).games.flatMap((c) => c.weekly).every((i) => i.first));
});

test('todayList: one status for Today, Busy day and the tray (M47)', () => {
  const games = [gi, sr];
  const day0 = dayKey(SUN);
  const base = mk({ settings: { busyDay: day0 } });
  const tick = (cl, id) => applyCheck(cl, games, 'genshin', id, true, SUN);
  const doneState = { ...base, checklist: tick(tick(ticked, 'commissions'), 'resin') };
  const star = (rows) => rows.filter((r) => r.game === 'hsr').map(({ key, kind, title, reason }) => ({ key, kind, title, reason }));
  const dailyOf = (c, id) => c.games.find((x) => x.game.id === id).daily;

  const before = { today: todayList(base, mods, SUN), busy: busyDay(base, mods, SUN), tray: leftToday(base, mods, SUN) };
  const after = { today: todayList(doneState, mods, SUN), busy: busyDay(doneState, mods, SUN), tray: leftToday(doneState, mods, SUN) };
  assert.ok(dailyOf(before.today, 'genshin').every((i) => !i.done));
  assert.ok(dailyOf(after.today, 'genshin').every((i) => i.done));
  assert.deepEqual(dailyOf(after.today, 'hsr'), dailyOf(before.today, 'hsr'));
  assert.ok(before.busy.rows.some((r) => r.game === 'genshin' && r.kind === 'daily'));
  assert.ok(!after.busy.rows.some((r) => r.game === 'genshin' && ['daily', 'stamina'].includes(r.kind)));
  assert.deepEqual(star(after.busy.rows), star(before.busy.rows));
  // Tray without Busy day reads Do now, which no longer has a Genshin daily summary.
  const plainBefore = leftToday(mk(), mods, SUN);
  const plainAfter = leftToday({ ...mk(), checklist: doneState.checklist }, mods, SUN);
  assert.ok(!plainAfter.rows.some((r) => r.game === 'genshin' && r.kind === 'daily'));
  assert.deepEqual(star(plainAfter.rows), star(plainBefore.rows));
  assert.equal(after.tray.busy, true);
  assert.ok(!after.tray.rows.some((r) => r.game === 'genshin' && ['daily', 'stamina'].includes(r.kind)));
});

test('todayList: streak chip on a game with a column, muted line for one without, cap of two, none gives null and []', () => {
  const sessions = (id) => [day(1), day(2)].map((d) => ({ game: id, ...d }));
  const none = todayList(mk(), mods, SUN);
  assert.deepEqual(none.streaks, []);
  assert.ok(none.games.every((c) => c.streak === null));
  const g3 = (id, n) => Array.from({ length: n }, (_, i) => ({ game: id, ...day(i + 1) }));
  const a = todayList(mk({ sessions: sessions('genshin') }), mods, SUN);
  assert.equal(a.games.find((c) => c.game.id === 'genshin').streak, 2);
  assert.equal(a.games.find((c) => c.game.id === 'hsr').streak, null);
  assert.deepEqual(a.streaks, []);
  const games = [gi, sr, plain, { ...plain, id: 'p2', name: 'P2', short: 'P2' }, { ...plain, id: 'p3', name: 'P3', short: 'P3' }];
  const many = todayList(mk({ games, sessions: [...g3('genshin', 2), ...g3('plain', 5), ...g3('p2', 3), ...g3('p3', 4)] }), mods, SUN);
  assert.deepEqual(many.streaks.map((s) => [s.game, s.days]), [['plain', 5], ['p3', 4]], 'longest first, at most two');
  assert.equal(many.games.find((c) => c.game.id === 'genshin').streak, 2);
  // Played today: no warning. One day only: no warning.
  assert.equal(todayList(mk({ sessions: [{ game: 'genshin', start: SUN - H, end: SUN }, ...sessions('genshin')] }), mods, SUN).games[0].streak, null);
  assert.equal(todayList(mk({ sessions: [{ game: 'genshin', ...day(1) }] }), mods, SUN).games[0].streak, null);
});

test('todayList: round states', () => {
  const idle = todayList(mk(), mods, SUN);
  assert.deepEqual(idle.round, { active: false, over: false, blockers: [], startable: true, summary: null });
  assert.ok(idle.games.every((c) => c.round && c.round.status === 'idle'));
  const noOrder = todayList(mk({ games: [plain] }), mods, SUN);
  assert.equal(noOrder.round.startable, false);
  const key = dayKey(SUN);
  const running = todayList(mk({ round: { startedAt: SUN, day: key, games: [{ id: 'genshin', status: 'running' }, { id: 'hsr', status: 'current' }] } }), mods, SUN);
  assert.deepEqual([running.round.active, running.round.over, running.round.startable, running.round.summary], [true, false, false, null]);
  assert.equal(running.games[0].round.status, 'running');
  const over = todayList(mk({ round: { startedAt: SUN - H, day: key, endedAt: SUN, games: [{ id: 'genshin', status: 'done', seenAt: SUN - H, lastSeen: SUN - 30 * 60e3 }] } }), mods, SUN);
  assert.equal(over.round.over, true);
  assert.equal(over.round.startable, true);
  assert.match(over.round.summary, /^Round finished \d\d:\d\d\. 1 game, 30m played\.$/);
  const stale = todayList(mk({ round: { startedAt: SUN, day: '2026-12-01', games: [{ id: 'genshin', status: 'running' }] } }), mods, SUN);
  assert.equal(stale.round.active, false, 'a round from an earlier day is gone');
});

test('todayList: columns skip shelf-hidden games, games without a checklist and unknown ids', () => {
  const s = mk({ games: [gi, plain, sr], shelf: { hsr: { status: 'dropped', at: SUN } } });
  assert.deepEqual(todayList(s, mods, SUN).games.map((c) => c.game.id), ['genshin']);
  assert.deepEqual(todayList(mk({ games: [sr, gi] }), mods, SUN).games.map((c) => c.game.id), ['hsr', 'genshin'], 'order of state.games');
  const unknown = todayList(mk({ settings: { roundOrder: ['ghost', 'hsr'] } }), mods, SUN);
  assert.deepEqual(unknown.games.find((c) => c.game.id === 'hsr').round.status, 'idle');
  assert.equal(unknown.games.find((c) => c.game.id === 'genshin').round, null);
  assert.ok(!unknown.games.some((c) => c.game.id === 'ghost'));
});

test('todayList: a round game with a checklist but no items gets a title-only column', () => {
  const t = todayList(mk({ games: [empty] , checklist: ticked }), mods, SUN);
  assert.equal(t.games.length, 1);
  assert.deepEqual([t.games[0].total, t.games[0].daily, t.games[0].weekly, t.games[0].dailyReset], [0, [], [], null]);
  assert.equal(t.total, 0);
});

test('todayList: hidden only with nothing to show, and bad state does not throw', () => {
  assert.equal(todayList(mk({ games: [plain], checklist: undefined }), mods, SUN).hidden, true);
  assert.equal(todayList(mk({ games: [], checklist: undefined }), mods, SUN).hidden, true);
  assert.equal(todayList(mk({ games: [plain], checklist: ticked }), mods, SUN).hidden, false, 'calm line still shows');
  const withStreak = todayList(mk({ games: [plain], checklist: undefined, sessions: [{ game: 'plain', ...day(1) }, { game: 'plain', ...day(2) }] }), mods, SUN);
  assert.equal(withStreak.hidden, false);
  for (const bad of [null, undefined, {}, { games: 'x' }]) assert.equal(todayList(bad, mods, SUN).hidden, true);
});

test('todayList: header numbers match the ticks and the weekly reset', () => {
  const t = todayList(mk(), mods, SUN);
  assert.deepEqual([t.done, t.total], [0, 7]);
  assert.equal(t.weeklyReset, Date.UTC(2026, 11, 21, 3, 0));
  const t2 = todayList(mk({ checklist: applyCheck(ticked, [gi, sr], 'genshin', 'resin', true, SUN) }), mods, SUN);
  assert.equal(t2.done, 1);
});

test('headNote: with reset, without reset, zero total', () => {
  assert.equal(headNote({ done: 3, total: 9, weeklyReset: new Date(2026, 11, 21, 4).getTime() }), '3 of 9 done. Weekly reset Mon 21.');
  assert.equal(headNote({ done: 0, total: 4, weeklyReset: null }), '0 of 4 done.');
  assert.equal(headNote({ done: 0, total: 0, weeklyReset: 5 }), '');
  assert.equal(headNote(), '');
});

test('todayList: a hidden game is not in Do first or the round order, even when saved first', async () => {
  const { todayOrder: order } = await import('../src/home.js');
  const state = mk({ shelf: { hsr: { status: 'dropped', at: SUN } }, settings: { roundOrder: ['hsr', 'genshin'] } });
  const visibleOnly = todayList(mk({ games: [gi] , settings: { roundOrder: ['genshin'] } }), mods, SUN, {}, { max: 20 });
  const t = todayList(state, mods, SUN, {}, { max: 20 });
  assert.ok(!t.doFirst.rows.some((r) => r.game === 'hsr' || r.act?.gameId === 'hsr'), 'no hsr row in Do first');
  assert.deepEqual(t.doFirst.rows.map((r) => r.key), visibleOnly.doFirst.rows.map((r) => r.key));
  assert.deepEqual(order(state, SUN), ['genshin'], 'start order drops the hidden game');
  assert.equal(t.round.startable, true);
  assert.deepEqual(order(mk({ shelf: { hsr: { status: 'dropped', at: SUN }, genshin: { status: 'dropped', at: SUN } }, settings: { roundOrder: ['hsr', 'genshin'] } }), SUN), []);
});

test('todayList: HSR hidden mid-round keeps Genshin actionable (current = first shown pending game)', async () => {
  const { todayEdit, keepHidden } = await import('../src/home.js');
  const key = dayKey(SUN);
  const round = { startedAt: SUN, day: key, games: [{ id: 'hsr', status: 'current' }, { id: 'genshin', status: 'pending' }] };
  const hidden = { hsr: { status: 'dropped', at: SUN } };
  const settings = { roundOrder: ['hsr', 'genshin'], gamePaths: { genshin: 'C:/g.exe' } };
  // Before hiding: hsr is current, genshin has no actions.
  const before = todayList(mk({ round, settings }), mods, SUN);
  assert.equal(before.games.find((c) => c.game.id === 'genshin').round.status, 'pending');
  assert.deepEqual(before.round.blockers, []);
  // After hiding hsr: genshin is the current game, with Start (path known) and Skip, and the round is still active.
  const t = todayList(mk({ round, settings, shelf: hidden }), mods, SUN);
  const g = t.games.find((c) => c.game.id === 'genshin').round;
  assert.deepEqual([g.status, g.canStart, g.pathKnown], ['current', true, true]);
  assert.equal(t.round.active, true);
  assert.deepEqual(t.round.blockers, ['hsr'], 'the hidden game is skipped first so the round moves on');
  // Without a game file, "Set game file" is offered for the current game.
  const noPath = todayList(mk({ round, settings: { roundOrder: ['hsr', 'genshin'] }, shelf: hidden }), mods, SUN).games.find((c) => c.game.id === 'genshin').round;
  assert.deepEqual([noPath.status, noPath.pathKnown, noPath.canStart], ['current', false, false]);
  // A shown game that is already active is left alone.
  const both = { ...round, games: [{ id: 'hsr', status: 'current' }, { id: 'genshin', status: 'running' }] };
  const r2 = todayList(mk({ round: both, settings, shelf: hidden }), mods, SUN);
  assert.equal(r2.games.find((c) => c.game.id === 'genshin').round.status, 'running');
  assert.deepEqual(r2.round.blockers, []);
  // Nothing shown left pending: no promotion, no blockers.
  const done = { ...round, games: [{ id: 'hsr', status: 'current' }, { id: 'genshin', status: 'done', seenAt: SUN, lastSeen: SUN }] };
  assert.deepEqual(todayList(mk({ round: done, settings, shelf: hidden }), mods, SUN).round.blockers, []);
  // Edit order lists shown games only, and saving keeps the hidden id at the end.
  const state = mk({ settings, shelf: hidden });
  assert.deepEqual(todayEdit(state, ['hsr', 'genshin'], SUN).map((e) => e.id), ['genshin']);
  assert.deepEqual(keepHidden(state, ['genshin'], SUN), ['genshin', 'hsr']);
  assert.deepEqual(keepHidden(mk(), ['hsr', 'genshin'], SUN), ['hsr', 'genshin']);
});

// ---- staminaStrip (spec 220) ----
const res = { name: 'Reserve', max: 2400, minutes: 18 };
const rGame = (reserve) => ({ id: 'r', name: 'Game R', short: 'R', stamina: { name: 'Power', max: 300, minutes: 6, reserve } });
const strip = (games, stamina, extra = {}) => staminaStrip({ games, stamina, ...extra }, now);

test('strip: a game with a value is set, with pct and a Last seen text', () => {
  const [c] = strip([full], { g: { value: 100, at: now - H } });
  assert.equal(c.set, true);
  assert.equal(c.name, 'Resin');
  assert.equal(c.max, '200');
  assert.equal(c.current, '107');
  assert.equal(c.pct, 54);
  assert.match(c.seen, /^Last seen Today 11:00$/);
  assert.match(c.text, /^Full at /);
  assert.equal(c.lost, false);
  assert.equal(c.reserve, null);
});

test('strip: nothing stored, or an entry without a finite value or time, is not set', () => {
  for (const e of [undefined, null, {}, { value: 5 }, { at: now }, { value: NaN, at: now }, { value: 5, at: 'x' }]) {
    const [c] = strip([full], e === undefined ? {} : { g: e });
    assert.equal(c.set, false);
    for (const k of ['current', 'pct', 'text', 'seen']) assert.equal(c[k], null, k);
    assert.equal(c.max, '200');
  }
});

test('strip: a stored 0 is a number', () => {
  const [c] = strip([full], { g: { value: 0, at: now } });
  assert.equal(c.set, true);
  assert.equal(c.current, '0');
  assert.match(c.seen, /^Last seen/);
});

test('strip: full without a reserve is lost, full with a growing reserve is not', () => {
  const [a] = strip([full], { g: { value: 200, at: now - 2 * H } });
  assert.equal(a.lost, true);
  assert.match(a.text, /^Overflowing since/);
  const [b] = strip([rGame(res)], { r: { value: 300, at: now - 2 * H, reserve: 100 } });
  assert.equal(b.lost, false);
  assert.match(b.text, /^Full since/);
});

test('strip: reserve line for no config, not typed, unknown rates, known rates and the cap', () => {
  assert.equal(strip([full], {})[0].reserve, null);
  const none = strip([rGame({ name: 'Reserve', max: null, minutes: null })], {})[0];
  assert.deepEqual(none.reserve, { label: 'Reserve not read', text: '', full: false });
  const typedNone = strip([rGame({ name: 'Reserve', max: null, minutes: null })], { r: { value: 100, at: now - H } })[0];
  assert.equal(typedNone.reserve.label, 'Reserve not read');
  const unknown = strip([rGame({ name: 'Reserve', max: null, minutes: null })], { r: { value: 100, at: now - H, reserve: 1960 } })[0];
  assert.deepEqual(unknown.reserve, { label: 'Reserve 1,960', text: 'Fill time unknown', full: false });
  const known = strip([rGame(res)], { r: { value: 300, at: now - 2 * H, reserve: 1000 } })[0];
  assert.match(known.reserve.label, /^Reserve 1,0\d\d \/ 2,400$/);
  assert.match(known.reserve.text, /^Full .* \d\d:\d\d$/);
  assert.equal(known.reserve.full, false);
  const cap = strip([rGame(res)], { r: { value: 300, at: now - 2 * H, reserve: 2400 } })[0];
  assert.equal(cap.reserve.full, true);
  assert.match(cap.reserve.text, /^Full since /);
});

test('strip: games without stamina or hidden on the shelf are left out, order follows state.games', () => {
  const two = { ...full, id: 'h' };
  assert.deepEqual(strip([bare, two, full], {}).map((c) => c.game.id), ['h', 'g']);
  assert.deepEqual(strip([full, two], {}, { shelf: { g: { status: 'dropped' } } }).map((c) => c.game.id), ['h']);
  assert.deepEqual(strip([], {}), []);
  assert.deepEqual(staminaStrip({}, now), []);
  assert.deepEqual(staminaStrip(null, now), []);
});

test('strip: a fill time after midnight reads Tomorrow', () => {
  const late = new Date(2026, 11, 18, 23, 0).getTime();
  const [c] = staminaStrip({ games: [full], stamina: { g: { value: 150, at: late } } }, late);
  assert.match(c.text, /^Full at Tomorrow /);
});

// Spec 217: favoritter først, rekkefølgen fryses mens widgeten står.
const g = (id) => ({ id, name: id.toUpperCase(), short: id });
const st = (favourites, games = [g('a'), g('b'), g('c')], extra = {}) => ({ games, pins: { favourites }, ...extra });
const idsOf = (rows) => rows.map((r) => r.game.id);

test('gameOrder: games order without favourites, picked order with them', () => {
  assert.deepEqual(gameOrder(st([]), now), ['a', 'b', 'c']);
  assert.deepEqual(gameOrder(st(['c', 'b']), now), ['c', 'b', 'a']);
});

test('gameOrder: removed favourite ignored, shelf-hidden game left out, bad state empty', () => {
  assert.deepEqual(gameOrder(st(['zzz', 'b']), now), ['b', 'a', 'c']);
  const hidden = gameOrder(st([], undefined, { shelf: { b: { status: 'dropped', at: now } } }), now);
  assert.equal(hidden.includes('b'), false);
  assert.deepEqual(hidden, ['a', 'c']);
  assert.deepEqual(gameOrder({}, now), []);
  assert.deepEqual(gameOrder(null, now), []);
});

test('gameRows: favourite flag, frozen order, unknown ids last, missing games skipped, null equals gameOrder', () => {
  const s = st(['b']);
  assert.deepEqual(gameRows(s, now).map((r) => [r.game.id, r.favourite]), [['b', true], ['a', false], ['c', false]]);
  const frozen = ['a', 'b', 'c'];
  assert.deepEqual(idsOf(gameRows(s, now, frozen)), ['a', 'b', 'c']);
  assert.equal(gameRows(s, now, frozen)[1].favourite, true);
  assert.deepEqual(idsOf(gameRows(s, now, ['c'])), ['c', 'a', 'b']);
  assert.deepEqual(idsOf(gameRows(s, now, ['x', 'c', 'a', 'b'])), ['c', 'a', 'b']);
  assert.deepEqual(idsOf(gameRows(s, now, null)), gameOrder(s, now));
  assert.deepEqual(gameRows(null, now), []);
});

test('gameRows: a game without data keeps its empty flag', () => {
  assert.equal(gameRows(st([]), now)[0].empty, true);
});

test('orderPending: false when fresh, true after a toggle on the old order, false when nothing moves', () => {
  const before = st([]);
  const order = gameOrder(before, now);
  assert.equal(orderPending(before, order, now), false);
  assert.equal(orderPending(st(['c']), order, now), true);
  assert.equal(orderPending(st(['a']), order, now), false);
  assert.equal(orderPending(st(['c']), gameOrder(st(['c']), now), now), false);
});

test('weekGameCols: card columns follow the number of games (spec 221)', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(weekGameCols), [0, 1, 2, 3, 2, 3, 3, 3]);
  for (const bad of [undefined, -1, 2.5]) assert.equal(weekGameCols(bad), 0);
});

test('an old stamina number shows when it was seen and no "Full" (spec 195, M32)', () => {
  const state = (age, settings) => ({ games: [{ id: 'g', name: 'Game G', stamina: resin }], stamina: { g: { value: 152, at: now - age } }, settings });
  const line = (age, s) => statusLines(state(age, s), now)[0].parts;
  const stale = line(4 * 86_400_000);
  assert.deepEqual(stale, [{ text: 'Resin 152/200. Last seen 14 Dec' }]);
  const old = line(30 * 3_600_000);
  assert.equal(old[0].strong, true);
  assert.equal(old.length, 2);
  const fresh = line(3_600_000);
  assert.equal(fresh[0].text, 'Resin 159/200');
  assert.match(fresh[1].text, /^Full /);
  assert.equal(line(4 * 86_400_000, { freshDays: 7 })[0].strong, true); // a longer threshold keeps it
});
