// Tracking rules (spec 206): settings, idle stretches, the view pipeline and the 30 day preview.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../electron/trackrules.cjs');
const settings = require('../electron/settings.cjs');
const { mergeSessions, gapMs } = require('../electron/sessionmerge.cjs');
const { cutSessions } = require('../electron/away.cjs');

const MIN = 60_000;
const m = (game, start, end, extra = {}) => ({ game, start: start * MIN, end: end * MIN, ...extra });
const r = (from, to) => ({ from: from * MIN, to: to * MIN });
const rules = (o = {}) => ({ mergeGap: 15, minSession: 1, idleTimeout: 0, ...o });

test('settings: defaults and valid choices', () => {
  assert.deepEqual(R.SETTINGS.defaults, { minSession: 1, idleTimeout: 0 });
  const d = settings.read({});
  assert.equal(d.minSession, 1);
  assert.equal(d.idleTimeout, 0);
  assert.equal(d.mergeGap, 15);
  for (const v of R.MIN_CHOICES) assert.ok(settings.valid('minSession', v));
  for (const v of R.IDLE_CHOICES) assert.ok(settings.valid('idleTimeout', v));
  for (const v of [0, 4, 11, -1, '3', null, 2.5, NaN]) assert.equal(settings.valid('minSession', v), false, `minSession ${v}`);
  for (const v of [1, 7, 60, '10', true, undefined]) assert.equal(settings.valid('idleTimeout', v), false, `idleTimeout ${v}`);
  assert.equal(settings.read({ settings: { minSession: 4, idleTimeout: 99 } }).minSession, 1, 'invalid stored value reads as the default');
});

test('cleanStretches sorts, joins, clamps, drops short ones and caps at 20', () => {
  const s = m('g', 0, 100);
  assert.deepEqual(R.cleanStretches(s, [r(40, 50), r(10, 20)]), [r(10, 20), r(40, 50)]);
  assert.deepEqual(R.cleanStretches(s, [r(10, 20), r(18, 30)]), [r(10, 30)], 'overlapping stretches join');
  assert.deepEqual(R.cleanStretches(s, [r(10, 20), r(20, 30)]), [r(10, 30)], 'touching stretches join');
  assert.deepEqual(R.cleanStretches(s, [r(-10, 20), r(90, 200)]), [r(0, 20), r(90, 100)], 'clamped to the session');
  assert.deepEqual(R.cleanStretches(s, [r(10, 14.9)]), [], 'under 5 minutes is dropped');
  assert.deepEqual(R.cleanStretches(s, [r(10, 15)]), [r(10, 15)], 'exactly 5 minutes stays');
  assert.deepEqual(R.cleanStretches(s, [r(200, 300)]), [], 'outside the session');
  assert.deepEqual(R.cleanStretches(s, [null, { from: 'a', to: 5 }, r(10, 20)]), [r(10, 20)]);
  assert.deepEqual(R.cleanStretches(s, 'x'), []);
  assert.deepEqual(R.cleanStretches(null, [r(1, 9)]), []);
  const many = Array.from({ length: 30 }, (_, i) => r(i * 10, i * 10 + 6));
  const big = m('g', 0, 400);
  assert.equal(R.cleanStretches(big, many).length, R.MAX_STRETCHES);
});

test('cleanIdle keeps entries with a recorded session and drops demo sessions', () => {
  const a = m('g', 0, 100);
  const sessions = [a, m('g', 200, 300, { demo: true })];
  const all = { [`g:${a.start}`]: [r(10, 20)], [`g:${200 * MIN}`]: [r(210, 220)], 'g:999': [r(1, 9)], bad: 'x' };
  assert.deepEqual(R.cleanIdle(all, sessions), { [`g:${a.start}`]: [r(10, 20)] });
  assert.deepEqual(R.cleanIdle(null, sessions), {});
  assert.deepEqual(R.cleanIdle([], sessions), {});
  assert.deepEqual(R.cleanIdle(all, null), {});
  assert.deepEqual(R.cleanIdle({ [`g:${a.start}`]: [r(10, 12)] }, sessions), {}, 'only short stretches leaves nothing');
});

test('cleanIdle drops the oldest entries past the cap', () => {
  const sessions = Array.from({ length: R.MAX_ENTRIES + 3 }, (_, i) => m('g', i * 200, i * 200 + 100));
  const all = Object.fromEntries(sessions.map((s) => [`g:${s.start}`, [{ from: s.start, to: s.start + 10 * MIN }]]));
  const out = R.cleanIdle(all, sessions);
  assert.equal(Object.keys(out).length, R.MAX_ENTRIES);
  assert.ok(!(`g:${sessions[0].start}` in out));
  assert.ok(`g:${sessions[sessions.length - 1].start}` in out);
});

test('addIdle returns a new object and adds nothing without stretches', () => {
  const s = m('g', 0, 100);
  const all = { 'g:5': [r(1, 9)] };
  const next = R.addIdle(all, s, [r(10, 20)]);
  assert.deepEqual(next, { 'g:5': [r(1, 9)], [`g:${s.start}`]: [r(10, 20)] });
  assert.notEqual(next, all);
  assert.deepEqual(all, { 'g:5': [r(1, 9)] }, 'input untouched');
  assert.deepEqual(R.addIdle(all, s, []), all);
  assert.deepEqual(R.addIdle(all, s, [r(10, 12)]), all, 'a stretch under 5 minutes adds nothing');
  assert.deepEqual(R.addIdle(undefined, s, []), {});
});

test('addIdle drops the oldest entry past the cap', () => {
  const all = Object.fromEntries(Array.from({ length: R.MAX_ENTRIES }, (_, i) => [`g:${(i + 1) * 1000}`, [r(1, 9)]]));
  const start = 10_000_000_000;
  const next = R.addIdle(all, { game: 'g', start, end: start + 100 * MIN }, [{ from: start, to: start + 10 * MIN }]);
  assert.equal(Object.keys(next).length, R.MAX_ENTRIES);
  assert.ok(!('g:1000' in next), 'the oldest entry is gone');
  assert.ok(`g:${start}` in next);
});

test('idleCuts: off, shorter, equal, longer and two stretches', () => {
  const s = m('g', 0, 120);
  assert.deepEqual(R.idleCuts(s, [r(10, 40)], 0), []);
  assert.deepEqual(R.idleCuts(s, [r(10, 18)], 10), [], 'shorter than the timeout');
  assert.deepEqual(R.idleCuts(s, [r(10, 20)], 10), [], 'equal to the timeout');
  assert.deepEqual(R.idleCuts(s, [r(10, 35)], 10), [r(20, 35)], '25 minutes at 10 removes 15');
  assert.deepEqual(R.idleCuts(s, [r(10, 35)], 30), [], 'longer timeout than the stretch');
  assert.deepEqual(R.idleCuts(s, [r(10, 35), r(60, 66), r(80, 100)], 5), [r(15, 35), r(65, 66), r(85, 100)].filter((x) => x.to - x.from > 0), 'two or more stretches');
  assert.deepEqual(R.idleCuts(s, [], 10), []);
});

test('applyRules with default rules equals mergeSessions(cutSessions(...))', () => {
  const sessions = [m('g', 0, 30), m('g', 35, 60), m('h', 10, 20), m('g', 200, 260)];
  const away = { [`g:${200 * MIN}`]: [r(220, 230)] };
  const expected = mergeSessions(cutSessions(sessions, away), gapMs(15));
  assert.deepEqual(R.applyRules(sessions, { away, rules: rules() }), expected);
  assert.deepEqual(R.applyRules(sessions, {}), mergeSessions(sessions, gapMs(15)), 'no options: defaults');
  assert.deepEqual(R.applyRules(null, {}), []);
});

test('applyRules: idle cut, and the idle piece is never joined back', () => {
  const sessions = [m('g', 0, 60)];
  const idle = { [`g:${0}`]: [r(10, 35)] };
  const out = R.applyRules(sessions, { idle, rules: rules({ idleTimeout: 10 }) });
  assert.deepEqual(out.map((s) => [s.start / MIN, s.end / MIN]), [[0, 20], [35, 60]]);
  assert.equal(out[1].cut, true);
  assert.equal(out.reduce((n, s) => n + s.end - s.start, 0), 45 * MIN);
  const longer = R.applyRules(sessions, { idle, rules: rules({ idleTimeout: 30 }) });
  assert.equal(longer.reduce((n, s) => n + s.end - s.start, 0), 60 * MIN, 'timeout above the stretch counts it all');
  assert.equal(R.applyRules(sessions, { idle, rules: rules({ idleTimeout: 0 }) }).length, 1, 'off by default');
});

test('applyRules: a session without idle data is never shortened', () => {
  const sessions = [m('g', 0, 60), m('g', 500, 560)];
  const idle = { [`g:${500 * MIN}`]: [r(510, 540)] };
  const out = R.applyRules(sessions, { idle, rules: rules({ idleTimeout: 5 }) });
  assert.equal(out[0].end - out[0].start, 60 * MIN);
  assert.equal(out.length, 3);
});

test('applyRules: idle and away on the same session, overlapping', () => {
  const sessions = [m('g', 0, 120)];
  const away = { [`g:0`]: [r(20, 40)] };
  const idle = { [`g:0`]: [r(30, 70)] };
  const out = R.applyRules(sessions, { away, idle, rules: rules({ idleTimeout: 5 }) });
  // away cut first (20 to 40), then idle 30 to 70 clipped to the piece 40 to 120 -> 40 to 70 minus 5 minutes of timeout
  const total = out.reduce((n, s) => n + s.end - s.start, 0);
  assert.equal(total, 120 * MIN - 20 * MIN - 25 * MIN);
  assert.ok(out.every((s) => s.rec), 'pieces still know their stored session for the journal');
  assert.ok(out.slice(1).every((s) => s.cut));
});

test('applyRules: the minimum is checked after joining, on the shown length', () => {
  const sessions = [m('g', 0, 2), m('g', 4, 6)]; // two 2 minute sessions with a 2 minute break
  assert.equal(R.applyRules(sessions, { rules: rules({ minSession: 5 }) }).length, 1, 'joined to 6 minutes, so it stays');
  assert.equal(R.applyRules(sessions, { rules: rules({ minSession: 10 }) }).length, 0);
  assert.equal(R.applyRules(sessions, { rules: rules({ minSession: 3, mergeGap: 0 }) }).length, 0, 'without joining both are short');
});

test('applyRules: a session with a journal entry or a correction is always kept', () => {
  const short = m('g', 0, 2);
  const journal = { [`g:${short.start}`]: { tags: [], note: 'x' } };
  assert.equal(R.applyRules([short], { rules: rules({ minSession: 10 }) }).length, 0);
  assert.equal(R.applyRules([short], { journal, rules: rules({ minSession: 10 }) }).length, 1);
  // a journal entry on the second part of a joined session
  const parts = [m('g', 0, 20), m('g', 22, 24)];
  const second = { [`g:${parts[1].start}`]: { tags: [], note: 'y' } };
  assert.equal(R.applyRules(parts, { journal: second, rules: rules({ minSession: 10, mergeGap: 0 }) }).length, 2);
  // a correction (away) piece
  const longer = m('g', 100, 106);
  const away = { [`g:${longer.start}`]: [r(101, 103)] };
  const out = R.applyRules([longer], { away, rules: rules({ minSession: 10 }) });
  assert.equal(out.length, 2, 'both corrected pieces show');
  assert.ok(out.every((s) => s.rec));
});

test('applyRules does not change its input', () => {
  const sessions = [m('g', 0, 60), m('g', 62, 70), m('g', 300, 302)];
  const away = { [`g:0`]: [r(10, 20)] };
  const idle = { [`g:0`]: [r(30, 55)] };
  const journal = { 'g:1': { tags: [], note: '' } };
  const copy = structuredClone({ sessions, away, idle, journal });
  R.applyRules(sessions, { away, idle, journal, rules: rules({ idleTimeout: 5, minSession: 3 }) });
  assert.deepEqual({ sessions, away, idle, journal }, copy);
});

test('a session closed by a pause is never joined, so a pause is not counted as play', () => {
  const sessions = [m('g', 0, 20, { paused: true }), m('g', 30, 35)]; // 10 minute break inside the 60 minute gap
  const out = R.applyRules(sessions, { rules: rules({ mergeGap: 60 }) });
  assert.equal(out.length, 2);
  assert.equal(out.reduce((n, s) => n + s.end - s.start, 0), 25 * MIN);
});

const NOW = new Date(2026, 11, 20, 12).getTime();
const day = (d, h, min = 0) => { const x = new Date(NOW); x.setDate(x.getDate() - d); x.setHours(h, min, 0, 0); return x.getTime(); };
const at = (d, h, len) => ({ game: 'genshin', start: day(d, h), end: day(d, h) + len * MIN });

test('preview: equal rules give equal sides and no changes', () => {
  const sessions = [at(1, 18, 60), at(2, 19, 90)];
  const p = R.preview(sessions, {}, rules(), rules(), NOW);
  assert.deepEqual(p.before, p.after);
  assert.deepEqual(p.biggest, []);
  assert.equal(p.before.sessions, 2);
  assert.equal(p.before.ms, 150 * MIN);
  assert.equal(p.before.median, 75 * MIN);
  assert.equal(p.before.days, 2);
  assert.equal(p.idleRemoved + p.joined + p.short, 0);
});

test('preview: sessions of 2, 4 and 50 minutes with a minimum of 3', () => {
  const sessions = [at(1, 10, 2), at(1, 14, 4), at(1, 18, 50)]; // breaks over an hour
  const p = R.preview(sessions, {}, rules(), rules({ minSession: 3 }), NOW);
  assert.equal(p.before.sessions, 3);
  assert.equal(p.after.sessions, 2);
  assert.equal(p.short, 1);
  assert.equal(p.biggest.length, 1);
  assert.deepEqual(p.biggest[0], { day: p.biggest[0].day, game: 'genshin', before: 56 * MIN, after: 54 * MIN });
});

test('preview: idle removed, sessions joined and sessions with idle data', () => {
  const s = at(1, 18, 60);
  const idle = { [`genshin:${s.start}`]: [{ from: s.start + 10 * MIN, to: s.start + 35 * MIN }] };
  const p = R.preview([s, at(2, 18, 30)], { idle }, rules(), rules({ idleTimeout: 10 }), NOW);
  assert.equal(p.idleRemoved, 15 * MIN);
  assert.equal(p.withIdle, 1);
  assert.equal(p.total, 2);
  assert.equal(p.after.ms, 75 * MIN);
  assert.equal(p.before.ms, 90 * MIN);
  const joined = R.preview([at(1, 10, 20), at(1, 10, 20 + 25), { game: 'genshin', start: day(1, 10) + 25 * MIN, end: day(1, 10) + 45 * MIN }], {}, rules({ mergeGap: 0 }), rules({ mergeGap: 15 }), NOW);
  assert.ok(joined.joined >= 1);
  assert.ok(joined.after.sessions < joined.before.sessions);
});

test('preview: biggest changes are sorted, at most three, per day and game', () => {
  const sessions = [];
  for (let d = 1; d <= 5; d++) sessions.push(at(d, 18, 10 * d), at(d, 20, 2));
  const p = R.preview(sessions, {}, rules(), rules({ minSession: 3 }), NOW);
  assert.equal(p.biggest.length, 3);
  assert.ok(p.biggest.every((b) => b.before - b.after === 2 * MIN));
  const days = p.biggest.map((b) => b.day);
  assert.deepEqual(days, [...days].sort().reverse(), 'equal differences: newest day first');
  const big = R.preview([at(1, 18, 10), at(1, 20, 2), at(3, 18, 5), at(3, 20, 4)], {}, rules(), rules({ minSession: 10 }), NOW);
  assert.ok(Math.abs(big.biggest[0].after - big.biggest[0].before) >= Math.abs(big.biggest[1].after - big.biggest[1].before));
});

test('preview: sessions older than 30 days and in the future are ignored; none gives zeros', () => {
  const p = R.preview([at(40, 18, 60), at(30, 18, 60), { game: 'g', start: NOW + 3_600_000, end: NOW + 7_200_000 }], {}, rules(), rules(), NOW);
  assert.equal(p.before.sessions, 0);
  const edge = R.preview([at(29, 0, 60)], {}, rules(), rules(), NOW);
  assert.equal(edge.before.sessions, 1, 'local midnight 29 days back is inside');
  const none = R.preview([], {}, rules(), rules({ minSession: 5 }), NOW);
  assert.equal(none.before.ms, 0);
  assert.equal(none.before.median, 0);
  assert.deepEqual(none.biggest, []);
  assert.equal(R.preview(null, {}, rules(), rules(), NOW).before.sessions, 0);
  assert.equal(new Date(none.from).getHours(), 0);
});

test('preview: rules never write to sessions, away or journal', () => {
  const sessions = [at(1, 18, 60), at(1, 20, 2)];
  const data = { away: { [`genshin:${sessions[0].start}`]: [{ from: sessions[0].start + 5 * MIN, to: sessions[0].start + 15 * MIN }] }, idle: {}, journal: { x: { tags: [], note: '' } } };
  const copy = structuredClone({ sessions, ...data });
  R.preview(sessions, data, rules(), rules({ minSession: 10, idleTimeout: 5, mergeGap: 60 }), NOW);
  assert.deepEqual({ sessions, ...data }, copy);
});

// Spec 206: forhåndsvisningen følger state(): egne økter vinner, demo bare uten lagrede økter, aldri blandet.
test('preview sessions: own 10 min beats demo 5 min with demo off and on', () => {
  const demo = require('../electron/demo.cjs');
  const own = at(1, 10, 10);
  const sample = { game: 'genshin', start: day(1, 12), end: day(1, 12) + 5 * MIN, demo: true };
  const ids = new Set(['genshin']);
  const data = { sessions: [own], owned: {} };
  for (const on of [false, true]) {
    const list = demo.viewSessions(data, on, [sample], {}, false, ids);
    assert.deepEqual(list, [own], `demo ${on}`);
    const p = R.preview(list, {}, rules(), rules(), NOW);
    assert.equal(p.before.ms, 10 * MIN, `demo ${on}`);
  }
});

test('preview sessions: no own sessions and demo on uses only demo sessions', () => {
  const demo = require('../electron/demo.cjs');
  const a = { game: 'genshin', start: day(1, 12), end: day(1, 12) + 5 * MIN, demo: true };
  const b = { game: 'hsr', start: day(2, 12), end: day(2, 12) + 7 * MIN, demo: true };
  const ids = new Set(['genshin', 'hsr']);
  const data = { sessions: [], owned: {} };
  assert.deepEqual(demo.viewSessions(data, true, [a, b], {}, false, ids), [a, b]);
  assert.deepEqual(demo.viewSessions(data, false, [a, b], {}, false, ids), []);
  assert.ok(demo.viewSessions(data, true, [a, b], {}, false, ids).every((x) => x.demo), 'no own session mixed in');
});
