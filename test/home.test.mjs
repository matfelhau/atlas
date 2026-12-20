// Home "Today": statuslinje per spill (src/home.js).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { statusLines, nextPatch, staminaStrip } from '../src/home.js';

const now = new Date(2026, 11, 18, 12, 0).getTime();
const resin = { name: 'Resin', max: 200, minutes: 8 };
const full = { id: 'g', name: 'Game G', short: 'G', stamina: resin,
  patches: { cycle: 42, known: [['7.3', '2026-12-16'], ['7.4', '2026-12-30']] },
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], weekly: [{ id: 'w', label: 'W' }] } };
const bare = { id: 'b', name: 'Bare', short: 'B' };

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

// ---- staminaStrip (spec 220) ----
const H = 3600e3;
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
