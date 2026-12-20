// Reset lanes (src/lanes.js): to uker, ett spor per spill, travle dager.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lanes, lane, windowOf, weeklyResets } from '../src/lanes.js';

const at = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const now = at(2026, 12, 17, 15); // Thu 17 Dec
const cl = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: 'W' }] };
const g1 = { id: 'g1', name: 'Game One', short: 'One', checklist: cl,
  patches: { cycle: 42, known: [['7.3', '2026-12-16'], ['7.4', '2026-12-30']] },
  resets: [{ name: 'Abyss', monthly: 20, at: '04:00 UTC+1' }] };
const g2 = { id: 'g2', name: 'Game Two', short: 'Two', checklist: cl };
const bare = { id: 'bare', name: 'Bare' };
const mk = (l, i) => l.marks.find((m) => m.index === i);

test('window is 14 local calendar days from local midnight', () => {
  const w = windowOf(now);
  assert.equal(w.days.length, 14);
  assert.equal(w.from, at(2026, 12, 17, 0));
  assert.equal(w.to, at(2026, 12, 31, 0));
  assert.equal(new Date(w.days[13]).getDate(), 30);
});

test('window bounds ignore time of day and handle 23:59 and 00:00', () => {
  assert.equal(windowOf(at(2026, 12, 17, 23, 59)).from, at(2026, 12, 17, 0));
  assert.equal(windowOf(at(2026, 12, 17, 0, 0)).from, at(2026, 12, 17, 0));
});

test('weekly reset recurs across the week boundary (Mon 04:00 UTC+1 = 04:00 Oslo)', () => {
  const w = windowOf(now);
  const r = weeklyResets(g1, w.from, w.to);
  assert.equal(r.length, 2);
  assert.equal(new Date(r[0]).getDay(), 1);
  assert.equal(new Date(r[0]).getDate(), 21);
  assert.equal(new Date(r[1]).getDate(), 28);
  assert.equal(r[1] - r[0], 7 * 86_400_000);
});

test('weekly reset exactly at window start is included', () => {
  const mon = at(2026, 12, 21, 12);
  const w = windowOf(mon);
  assert.equal(weeklyResets(g1, w.from, w.to)[0], at(2026, 12, 21, 4));
});

test('game without checklist has no weekly resets', () => {
  assert.deepEqual(weeklyResets(bare, 0, 1e12), []);
});

test('lane items: banner bar, event end, patch, weekly and endgame resets', () => {
  const state = { games: [g1],
    banners: { g1: [{ version: '7.3', start: at(2026, 12, 16, 11), end: at(2026, 12, 25, 5) }, { version: '7.3', start: at(2026, 12, 25, 5), end: at(2027, 1, 14, 5) }] },
    events: { g1: { manual: [{ id: 'm-1', name: 'Gift event', end: at(2026, 12, 22, 4), reward: 100 }] } } };
  const l = lane(g1, state, now);
  assert.equal(l.bars.length, 2);
  assert.deepEqual([l.bars[0].from, l.bars[0].to, l.bars[0].cutStart], [0, 8, true]);
  assert.equal(l.bars[0].label, 'Banner 7.3 phase 1');
  assert.deepEqual([l.bars[1].from, l.bars[1].to, l.bars[1].cutEnd], [8, 13, true]);
  assert.ok(mk(l, 8).items.some((i) => i.kind === 'banner-end'));
  assert.ok(mk(l, 5).items.some((i) => i.kind === 'event' && i.label === 'Gift event'));
  assert.ok(mk(l, 13).items.some((i) => i.kind === 'patch' && i.label === '7.4'));
  assert.ok(mk(l, 4).items.some((i) => i.label === 'Weekly reset'));
  assert.ok(mk(l, 11).items.some((i) => i.label === 'Weekly reset'));
  assert.ok(mk(l, 3).items.some((i) => i.label === 'Abyss')); // 20 Dec
  assert.match(l.daily, /^\d\d:\d\d$/);
});

test('overlapping banners of one game get separate rows', () => {
  const state = { games: [g1], banners: { g1: [{ version: '7.3', start: at(2026, 12, 16), end: at(2026, 12, 30) }, { version: '7.3', start: at(2026, 12, 18), end: at(2026, 12, 28) }] } };
  const l = lane(g1, state, now);
  assert.deepEqual(l.bars.map((b) => b.row), [0, 1]);
});

test('banners outside the window and bad rows are ignored', () => {
  const state = { games: [g2], banners: { g2: [{ version: '1', start: at(2026, 1, 1), end: at(2026, 2, 1) }, { start: 'x', end: 5 }, null, { version: '2', start: at(2027, 2, 1), end: at(2027, 3, 1) }] } };
  const l = lane(g2, state, now);
  assert.deepEqual(l.bars, []);
});

test('ended events and events past the window are not shown', () => {
  const state = { games: [g2], events: { g2: { manual: [
    { id: 'm-1', name: 'Old', end: now - 1000, reward: 0 },
    { id: 'm-2', name: 'Far', end: at(2027, 3, 1), reward: 0 },
    { id: 'm-3', name: 'Soon', end: at(2026, 12, 19, 4), reward: 0 }] } } };
  const names = lane(g2, state, now).marks.flatMap((m) => m.items).filter((i) => i.kind === 'event').map((i) => i.label);
  assert.deepEqual(names, ['Soon']);
});

test('game without any data has an empty lane', () => {
  const l = lane(bare, { games: [bare] }, now);
  assert.equal(l.empty, true);
  assert.equal(l.daily, null);
  assert.deepEqual(l.marks, []);
});

test('busy days: two or more games with a deadline on the same day', () => {
  const r = lanes({ games: [g1, g2, bare] }, now);
  // Mon 21 Dec (index 4): weekly reset in both games. Daily resets never count.
  assert.deepEqual(r.busy.map((b) => b.index), [4, 11]);
  assert.deepEqual(r.busy[0].games, ['g1', 'g2']);
  assert.equal(r.days[4].busy, true);
  assert.equal(r.days[5].busy, false);
  assert.equal(r.days[0].today, true);
  assert.equal(r.lanes.length, 3);
});

test('one game with several deadlines on a day is not busy', () => {
  const state = { games: [g1], events: { g1: { manual: [{ id: 'm-1', name: 'E', end: at(2026, 12, 21, 4), reward: 0 }] } } };
  assert.deepEqual(lanes(state, now).busy, []);
});

test('no games or bad state gives empty result', () => {
  assert.deepEqual(lanes({}, now).lanes, []);
  assert.deepEqual(lanes(null, now).busy, []);
  assert.equal(lanes({ games: [] }, now).days.length, 14);
});

test('DST end (25-hour day 25 Oct 2026) keeps 14 distinct days and correct indexes', () => {
  const n = at(2026, 10, 20, 10);
  const r = lanes({ games: [g1] }, n);
  assert.equal(r.days.length, 14);
  assert.equal(new Set(r.days.map((d) => new Date(d.day).getDate())).size, 14);
  const w = r.lanes[0].marks.filter((m) => m.items.some((i) => i.label === 'Weekly reset')).map((m) => new Date(m.day).getDate());
  assert.deepEqual(w, [26, 2]); // Mon 26 Oct and Mon 2 Nov
  assert.ok(r.days.every((d) => new Date(d.day).getHours() === 0));
});

test('DST start (23-hour day 29 Mar 2026): an event ending that day lands on index of that day', () => {
  const n = at(2026, 3, 25, 10);
  const state = { games: [g2], events: { g2: { manual: [{ id: 'm-1', name: 'E', end: at(2026, 3, 29, 23, 30), reward: 0 }, { id: 'm-2', name: 'F', end: at(2026, 3, 30, 0, 30), reward: 0 }] } } };
  const l = lanes(state, n).lanes[0];
  assert.equal(l.marks.find((m) => m.items[0].label === 'E').index, 4);
  assert.equal(l.marks.find((m) => m.items[0].label === 'F').index, 5);
});

/* ---------- idé 136: claim, shop and expiring marks ---------- */

const evState = (deadlines, manual = [{ id: 'm-1', name: 'Gift event', end: at(2026, 12, 17, 3), reward: 100 }]) => ({ games: [g1], events: { g1: { manual, claimed: [], rewards: {}, deadlines } } });

test('claim and shop marks sit on their own days with kind, name, clock time and mark text', () => {
  const l = lane(g1, evState({ 'm-1': { name: 'Gift event', end: at(2026, 12, 17, 3), claim: at(2026, 12, 19, 4), shop: at(2026, 12, 23, 4, 30), left: 'yes' } }), now);
  const claim = mk(l, 2).items.find((i) => i.kind === 'claim');
  assert.deepEqual([claim.label, claim.text, claim.at], ['Gift event', 'Claim Gift event', at(2026, 12, 19, 4)]);
  const shop = mk(l, 6).items.find((i) => i.kind === 'shop');
  assert.deepEqual([shop.label, shop.text, shop.at], ['Gift event', 'Shop Gift event', at(2026, 12, 23, 4, 30)]);
  assert.equal(l.marks.some((m) => m.items.some((i) => i.kind === 'event')), false, 'the play mark is not repeated after the event ended');
});

test('claim and shop marks: not set, past and outside the window give no mark', () => {
  const none = lane(g1, evState({}), now);
  assert.equal(none.marks.some((m) => m.items.some((i) => i.kind === 'claim' || i.kind === 'shop')), false);
  const past = lane(g1, evState({ 'm-1': { name: 'Gift event', end: at(2026, 12, 15), claim: at(2026, 12, 17, 9), shop: at(2026, 12, 19, 4) } }, [{ id: 'm-1', name: 'Gift event', end: at(2026, 12, 15), reward: 1 }]), now);
  assert.equal(past.marks.some((m) => m.items.some((i) => i.kind === 'claim')), false, 'a claim earlier today has passed');
  assert.equal(past.marks.some((m) => m.items.some((i) => i.kind === 'shop')), true);
  const far = lane(g1, evState({ 'm-1': { name: 'Gift event', end: at(2026, 12, 17, 3), claim: at(2027, 1, 20), shop: at(2027, 1, 21) } }), now);
  assert.equal(far.marks.some((m) => m.items.some((i) => i.kind === 'claim' || i.kind === 'shop')), false);
});

test('expiring dates from the game file get marks inside the 14 days only', () => {
  const g = { ...g1, expiring: [{ id: 'shop', name: 'Monthly shop', kind: 'shop', monthly: 28, at: '04:00 UTC+1' }, { id: 'c', name: 'Pass', kind: 'claim', monthly: 25, at: '04:00 UTC+1' }, { id: 'far', name: 'Far', kind: 'claim', monthly: 5, at: '04:00 UTC+1' }] };
  const l = lane(g, { games: [g] }, now);
  assert.deepEqual(l.marks.flatMap((m) => m.items).filter((i) => i.kind === 'shop' || i.kind === 'claim').map((i) => `${i.kind}:${i.text}`), ['claim:Claim Pass', 'shop:Shop Monthly shop']);
  assert.equal(mk(l, 8).items.find((i) => i.kind === 'claim').at, Date.UTC(2026, 11, 25, 3, 0));
  assert.equal(lane(g1, { games: [g1] }, now).marks.some((m) => m.items.some((i) => i.kind === 'shop')), false, 'no expiring list, nothing new');
});

test('claim and shop count as deadlines for the busy day', () => {
  const a = { ...g1, resets: [] }, b = { ...g2, expiring: [{ id: 's', name: 'Shop', kind: 'shop', monthly: 25, at: '04:00 UTC+1' }] };
  const state = { games: [a, b], events: { g1: { manual: [{ id: 'm-1', name: 'E', end: at(2026, 12, 15), reward: 0 }], claimed: [], rewards: {}, deadlines: { 'm-1': { name: 'E', end: at(2026, 12, 15), claim: at(2026, 12, 25, 4) } } } } };
  const r = lanes(state, now);
  assert.equal(r.days[8].busy, true);
  assert.deepEqual(r.busy.find((x) => x.index === 8).items.map((i) => i.kind).sort(), ['claim', 'shop']);
  const lone = lanes({ games: [a, g2], events: state.events }, now);
  assert.equal(lone.days[8].busy, false);
});

// Spec 194 (M33): the player's day start never moves a reset mark, a deadline or a busy day.
import { setDayStart } from '../src/time.js';
import { withServer } from '../electron/servers.cjs';

test('lanes output is deep equal with day start 0 and 4', () => {
  const state = { games: [g1, g2],
    banners: { g1: [{ version: '7.3', start: at(2026, 12, 16, 11), end: at(2026, 12, 25, 5) }] },
    events: { g1: { manual: [{ id: 'm-1', name: 'Gift event', end: at(2026, 12, 22, 4), reward: 100, claim: at(2026, 12, 23, 4) }] } } };
  const at0 = lanes(state, now);
  setDayStart(4);
  try { assert.deepEqual(lanes(state, now), at0); assert.deepEqual(lanes(state, at(2026, 12, 17, 2)).busy, lanes(state, at(2026, 12, 17, 2)).busy); }
  finally { setDayStart(0); }
  assert.deepEqual(lanes(state, at(2026, 12, 17, 2)).lanes.map((l) => l.daily), at0.lanes.map((l) => l.daily));
});

test('a second server moves only that game\'s reset marks', () => {
  const two = { ...g1, servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }, { id: 'asia', name: 'Asia', utcOffset: 8 }] };
  const other = { ...g2, servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }] };
  const plain = lanes({ games: [two, other] }, now);
  const moved = lanes({ games: [withServer(two, { g1: 'asia' }), withServer(other, { g1: 'asia' })] }, now);
  assert.notEqual(moved.lanes[0].daily, plain.lanes[0].daily);
  assert.equal(moved.lanes[1].daily, plain.lanes[1].daily);
  assert.deepEqual(moved.lanes[1].marks, plain.lanes[1].marks);
  assert.equal(moved.lanes[0].daily, '21:00', '04:00 UTC+8 is 21:00 the evening before in Oslo (UTC+1)');
});
