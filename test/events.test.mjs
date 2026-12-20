import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, build, open, sortByEnd, remainingReward, atStake, endLabel, toggleClaimed, setReward, addManual, removeManual, localEnd, nextAction, lastDeadline, listed, sortByNext, visibleEvents, setDeadline, setLeft, deadlineLabel, stageText, claimable } from '../src/events.js';
import { features } from '../src/games/registry.js';
import { EVENTS } from '../src/games/genshin-events.js';

const NOW = Date.UTC(2026, 11, 18, 12, 0);
const H = 3_600_000;
const ev = (id, end, extra = {}) => ({ id, name: id, end, ...extra });

test('parse drops bad rows and never invents a reward', () => {
  assert.deepEqual(parse(null), []);
  assert.deepEqual(parse({}), []);
  const list = parse([ev('a', NOW), null, 'x', ev('', NOW), ev('b', 'soon'), { id: 'c', end: NOW }, ev('a', NOW + 1), ev('d', NOW, { reward: 9999 })], 'genshin');
  assert.deepEqual(list.map((e) => e.id), ['a', 'd']);
  assert.ok(list.every((e) => e.reward === null && e.game === 'genshin' && !e.manual));
});

test('ended events are hidden, the boundary counts as ended', () => {
  const list = [ev('old', NOW - H), ev('now', NOW), ev('new', NOW + H)];
  assert.deepEqual(open(list, NOW).map((e) => e.id), ['new']);
  assert.deepEqual(open(null, NOW), []);
});

test('sortByEnd orders by end date, ties by name, without mutating', () => {
  const list = [ev('b', 5), ev('c', 1), ev('a', 5)];
  assert.deepEqual(sortByEnd(list).map((e) => e.id), ['c', 'a', 'b']);
  assert.deepEqual(list.map((e) => e.id), ['b', 'c', 'a']);
});

test('remainingReward counts only unclaimed events with a known amount', () => {
  const list = [{ end: 1, reward: 420 }, { end: 1, reward: 160, claimed: true }, { end: 1, reward: null }, { end: 1, reward: 60 }];
  assert.equal(remainingReward(list), 480);
  assert.equal(remainingReward([]), 0);
  assert.equal(remainingReward(null), 0);
});

test('atStake only counts events ending within the window', () => {
  const list = [{ end: NOW + 24 * H, reward: 100 }, { end: NOW + 24 * 8 * H, reward: 500 }, { end: NOW - H, reward: 900 }];
  assert.equal(atStake(list, NOW), 100);
  assert.equal(atStake(list, NOW, 10), 600);
});

test('claimed flags and rewards come from user data and survive a round trip', () => {
  const feed = [ev('g1', NOW + H), ev('g2', NOW + 2 * H)];
  let user = setReward(undefined, 'g1', '420');
  user = toggleClaimed(user, 'g2');
  const list = build('genshin', feed, user, NOW);
  assert.deepEqual(list.map((e) => [e.id, e.reward, e.claimed]), [['g1', 420, false], ['g2', null, true]]);
  assert.equal(remainingReward(list), 420);
  assert.deepEqual(toggleClaimed(user, 'g2').claimed, []); // andre trykk fjerner avhakingen
  assert.deepEqual(setReward(user, 'g1', '').rewards, {}); // tomt fjerner beløpet
  assert.deepEqual(setReward(user, 'g1', 'abc').rewards, {});
  assert.deepEqual(setReward(user, 'g1', -5).rewards, {});
});

test('manual events: add, edit reward, remove (also its claimed flag), bad input changes nothing', () => {
  const end = NOW + H;
  assert.equal(addManual(undefined, { name: '', end, reward: 10 }), null);
  assert.equal(addManual(undefined, { name: 'x', end: NaN, reward: 10 }), null);
  assert.equal(addManual(undefined, { name: 'x', end, reward: 1.5 }), null);
  assert.equal(addManual(undefined, { name: 'x', end, reward: '' }), null);
  let u = addManual(undefined, { name: ' Mystic Combat ', end, reward: '920' }, 1);
  u = addManual(u, { name: 'Same ms', end, reward: 0 }, 1);
  assert.deepEqual(u.manual.map((e) => e.id), ['m-1', 'm-1-2']);
  assert.equal(u.manual[0].name, 'Mystic Combat');
  const list = build('genshin', [], u);
  assert.ok(list.every((e) => e.manual));
  assert.equal(setReward(u, 'm-1', '100').manual[0].reward, 100);
  const gone = removeManual(toggleClaimed(u, 'm-1'), 'm-1');
  assert.deepEqual([gone.manual.map((e) => e.id), gone.claimed], [['m-1-2'], []]);
});

test('endLabel is a fixed text in a given time zone, never a countdown', () => {
  const fri = Date.UTC(2026, 11, 18, 3, 59, 59); // Fri 18 Dec
  assert.equal(endLabel(fri, NOW - 24 * H, 'UTC'), 'Ends Fri 04:00');
  assert.equal(endLabel(fri, NOW, 'Asia/Shanghai'), 'Ends Fri 12:00');
  assert.equal(endLabel(Date.UTC(2027, 0, 26, 6, 59, 59), NOW, 'UTC'), 'Ends 26 Jan 07:00');
  // Dag-grensen følger tidssonen: sent på kvelden UTC er neste dag i Shanghai.
  assert.equal(endLabel(Date.UTC(2026, 11, 19, 20, 0), NOW, 'Asia/Shanghai'), 'Ends Sun 04:00');
  assert.equal(endLabel(NaN), '');
});

test('localEnd turns date and time into milliseconds and rejects impossible dates', () => {
  assert.equal(localEnd('2026-12-18', '04:00'), new Date(2026, 11, 18, 4, 0).getTime());
  assert.equal(localEnd('2026-02-31', '04:00'), null);
  assert.equal(localEnd('', '04:00'), null);
  assert.equal(localEnd('2026-12-18', 'x'), null);
});

test('the events card needs an events module; hidden without it', () => {
  const g = { id: 'genshin', features: ['events'] };
  assert.deepEqual(features(g, { genshin: { events: EVENTS } }), ['events']);
  assert.deepEqual(features(g, { genshin: { characters: [] } }), []);
  assert.deepEqual(features(g, {}), []);
  assert.equal(EVENTS.currency, 'Primogems');
});

/* ---------- idé 136: frister (play by, claim by, shop by) ---------- */

const D = 24 * H;
const E = (extra = {}) => ({ id: 'x', name: 'X', end: NOW + D, claim: null, shop: null, left: null, claimed: false, reward: 100, ...extra });
const stage = (e, now = NOW) => nextAction(e, now).stage;

test('nextAction: the five stages', () => {
  assert.deepEqual(nextAction(E(), NOW), { stage: 'play', by: NOW + D });
  assert.deepEqual(nextAction(E({ end: NOW - H, claim: NOW + D }), NOW), { stage: 'claim', by: NOW + D });
  assert.deepEqual(nextAction(E({ end: NOW - H, shop: NOW + D, left: 'yes' }), NOW), { stage: 'shop', by: NOW + D });
  assert.deepEqual(nextAction(E({ end: NOW - H, shop: NOW + D }), NOW), { stage: 'check', by: NOW + D });
  assert.deepEqual(nextAction(E({ end: NOW - H }), NOW), { stage: 'none', by: null });
});

test('nextAction: Maya test, ended event with open shop and currency left is shop, never play', () => {
  assert.equal(stage(E({ end: NOW - D, shop: NOW + D, left: 'yes', claimed: true })), 'shop');
  assert.equal(stage(E({ end: NOW - D, shop: NOW + D, left: 'yes' })), 'shop', 'also unclaimed without a claim date');
});

test('nextAction: claimed and open shop, claim not set after end, shop before end', () => {
  assert.equal(stage(E({ claimed: true })), 'none', 'claimed, still running, no shop');
  assert.equal(stage(E({ claimed: true, shop: NOW + D, left: 'yes' })), 'shop');
  assert.equal(stage(E({ end: NOW - H })), 'none', 'ended, no claim date: never guessed');
  assert.equal(stage(E({ end: NOW - H, claim: NOW + D, claimed: true })), 'none');
  assert.equal(stage(E({ end: NOW + D, shop: NOW + H, left: 'yes', claimed: true })), 'shop', 'shop closes with the event');
  assert.equal(stage(E({ end: NOW - H, shop: NOW + D, left: 'no' })), 'none');
});

test('nextAction: exact boundaries', () => {
  assert.equal(stage(E({ end: NOW })), 'none', 'now === end: play is over');
  assert.equal(stage(E({ end: NOW, claim: NOW + 1 })), 'claim');
  assert.equal(stage(E({ end: NOW - H, claim: NOW })), 'none', 'now === claim: claim is over');
  assert.equal(stage(E({ end: NOW - H, shop: NOW, left: 'yes' })), 'none', 'now === shop: shop is over');
  assert.equal(stage(E({ end: NOW - H, shop: NOW + 1, left: 'yes' })), 'shop');
  assert.equal(stage(null), 'none');
});

// Maya M30: the shop wins when it is the earliest action that can actually be done. Frozen NOW, no Date.now.
test('M30 (a): play in 72 h, shop in 2 h with currency Yes is shop', () => {
  assert.deepEqual(nextAction(E({ end: NOW + 72 * H, shop: NOW + 2 * H, left: 'yes' }), NOW), { stage: 'shop', by: NOW + 2 * H });
});

test('M30 (b): unclaimed reward claim in 72 h, shop in 2 h with currency Yes is shop, not claim', () => {
  const e = E({ end: NOW - H, claim: NOW + 72 * H, shop: NOW + 2 * H, left: 'yes' });
  assert.deepEqual(nextAction(e, NOW), { stage: 'shop', by: NOW + 2 * H });
  assert.equal(stageText(e, NOW, 'UTC'), 'Shop closes Fri 14:00');
});

test('M30: real deadlines keep their priority; unknown or No currency never gives shop', () => {
  assert.equal(stage(E({ end: NOW + H, shop: NOW + 2 * H, left: 'yes' })), 'play', 'play is earlier');
  assert.equal(stage(E({ end: NOW + 2 * H, shop: NOW + 2 * H, left: 'yes' })), 'play', 'tie keeps play');
  assert.equal(stage(E({ end: NOW - H, claim: NOW + H, shop: NOW + 2 * H, left: 'yes' })), 'claim', 'claim is earlier');
  assert.equal(stage(E({ end: NOW + 72 * H, shop: NOW + 2 * H })), 'play', 'unknown currency');
  assert.equal(stage(E({ end: NOW + 72 * H, shop: NOW + 2 * H, left: 'no' })), 'play', 'currency No');
  assert.equal(stage(E({ end: NOW - H, claim: NOW + 72 * H, shop: NOW + 2 * H })), 'claim', 'unknown currency, claim');
  assert.equal(stage(E({ end: NOW - H, claim: NOW + 72 * H, shop: NOW - 1, left: 'yes' })), 'claim', 'shop already closed');
  assert.equal(stage(E({ end: NOW + 72 * H, claimed: true, shop: NOW + 2 * H, left: 'yes' })), 'shop');
});

test('M30: claimable keeps counting the reward while the shop is the next action', () => {
  const e = E({ end: NOW - H, claim: NOW + 72 * H, shop: NOW + 2 * H, left: 'yes' });
  assert.deepEqual(claimable([e], NOW), [e]);
  assert.deepEqual(claimable([E({ end: NOW - H, claim: NOW + 72 * H, claimed: true })], NOW), []);
});

test('M30: Spent sets currency to No and does not mark the reward claimed; the claim comes back', () => {
  const e = { id: 'x', name: 'X', end: NOW - H, reward: 100 };
  const user = { manual: [e], claimed: [], rewards: {}, deadlines: { x: { name: 'X', end: e.end, claim: NOW + 72 * H, shop: NOW + 2 * H, left: 'yes' } } };
  const after = setLeft(user, e, 'no', NOW);
  assert.deepEqual(after.claimed, []);
  assert.equal(after.deadlines.x.left, 'no');
  const built = build('genshin', undefined, after, NOW)[0];
  assert.equal(built.claimed, false);
  assert.equal(stage(built), 'claim');
});

test('lastDeadline, listed and sortByNext', () => {
  assert.equal(lastDeadline(E()), NOW + D);
  assert.equal(lastDeadline(E({ claim: NOW + 3 * D, shop: NOW + 2 * D })), NOW + 3 * D);
  const list = [E({ id: 'a', end: NOW - H }), E({ id: 'b', end: NOW - H, claim: NOW + D }), E({ id: 'c', end: NOW - H, shop: NOW }), E({ id: 'd' })];
  assert.deepEqual(listed(list, NOW).map((e) => e.id), ['b', 'd'], 'an event leaves the list at its last deadline');
  assert.deepEqual(listed(null, NOW), []);
  const s = [E({ id: 'z', name: 'Z', end: NOW + 3 * D }), E({ id: 'y', name: 'Y', end: NOW - H, claim: NOW + D }), E({ id: 'x', name: 'X', end: NOW + D }), E({ id: 'w', name: 'W', end: NOW - H, shop: NOW + 2 * D })];
  assert.deepEqual(sortByNext(s, NOW).map((e) => e.id), ['y', 'x', 'z', 'w']); // w is only a check-shop event: after the live z
  const tie = [E({ id: 'b', name: 'B' }), E({ id: 'a', name: 'A' })];
  assert.deepEqual(sortByNext(tie, NOW).map((e) => e.id), ['a', 'b']);
});

test('setDeadline sets and clears claim and shop, rejects bad values', () => {
  const ev = { id: 'm-1', name: 'Fest', end: NOW + D };
  const a = setDeadline({}, ev, 'claim', NOW + 2 * D, NOW);
  assert.deepEqual(a.deadlines['m-1'], { name: 'Fest', end: NOW + D, claim: NOW + 2 * D });
  const b = setDeadline(a, ev, 'shop', NOW + 3 * D, NOW);
  assert.equal(b.deadlines['m-1'].shop, NOW + 3 * D);
  const c = setDeadline(b, ev, 'claim', null, NOW);
  assert.equal('claim' in c.deadlines['m-1'], false);
  assert.deepEqual(setDeadline(c, ev, 'shop', null, NOW).deadlines, {}, 'nothing left removes the entry');
  for (const bad of [NaN, 'x', -5, 0, undefined]) assert.equal(setDeadline(a, ev, 'claim', bad), null, String(bad));
  assert.equal(setDeadline(a, ev, 'play', NOW), null);
  assert.equal(setDeadline(a, { id: 'bad id', name: 'x', end: 1 }, 'claim', NOW), null);
});

test('setLeft yes, no and null', () => {
  const ev = { id: 'g-1', name: 'Fest', end: NOW - D };
  const a = setLeft({}, ev, 'yes', NOW);
  assert.equal(a.deadlines['g-1'].left, 'yes');
  assert.equal(setLeft(a, ev, 'no', NOW).deadlines['g-1'].left, 'no');
  assert.deepEqual(setLeft(a, ev, null, NOW).deadlines, {}, 'unknown with no dates removes the entry');
  assert.equal(setLeft(a, ev, 'maybe'), null);
  const withClaim = setLeft(setDeadline({}, ev, 'claim', NOW + D, NOW), ev, 'no', NOW);
  assert.equal(setLeft(withClaim, ev, null, NOW).deadlines['g-1'].claim, NOW + D, 'clearing left keeps the dates');
});

test('build adds claim, shop and left, and keeps a stored-only event the feed has dropped', () => {
  const feed = [{ id: 'f1', name: 'Feed name', end: NOW + D }];
  const user = { deadlines: { f1: { name: 'Old name', end: 1, claim: NOW + 2 * D, left: 'yes' }, gone: { name: 'Dropped', end: NOW - 4 * D, shop: NOW + D } }, rewards: { gone: 250 } };
  const list = build('genshin', feed, user, NOW);
  const f1 = list.find((e) => e.id === 'f1');
  assert.equal(f1.name, 'Feed name', 'the feed wins for name and end');
  assert.equal(f1.end, NOW + D);
  assert.deepEqual([f1.claim, f1.shop, f1.left], [NOW + 2 * D, null, 'yes']);
  const gone = list.find((e) => e.id === 'gone');
  assert.deepEqual([gone.name, gone.end, gone.reward, gone.manual, gone.shop], ['Dropped', NOW - 4 * D, 250, false, NOW + D]);
  assert.deepEqual(listed(list, NOW).map((e) => e.id).sort(), ['f1', 'gone'], 'listed four days after it ended');
  assert.deepEqual(build('genshin', feed, {}, NOW).map((e) => [e.claim, e.shop, e.left]), [[null, null, null]]);
});

test('deadlineLabel: Unknown, fixed text and rounding', () => {
  assert.equal(deadlineLabel(null, NOW), 'Unknown');
  assert.equal(deadlineLabel(NaN, NOW), 'Unknown');
  const sat = Date.UTC(2026, 11, 19, 3, 59, 59);
  assert.equal(deadlineLabel(sat, NOW, 'UTC'), 'Sat 04:00');
  assert.match(deadlineLabel(Date.UTC(2027, 0, 26, 7, 0), NOW, 'UTC'), /^26 Jan 07:00$/);
  assert.equal(endLabel(sat, NOW, 'UTC'), 'Ends Sat 04:00');
  assert.equal(endLabel(null, NOW), '');
});

test('stageText per stage', () => {
  const t = (e) => stageText(e, NOW, 'UTC');
  assert.match(t(E()), /^Play by /);
  assert.match(t(E({ end: NOW - H, claim: NOW + D })), /^Claim by /);
  assert.match(t(E({ end: NOW - H, shop: NOW + D, left: 'yes' })), /^Shop closes /);
  assert.match(t(E({ end: NOW - H, shop: NOW + D })), /^Shop closes /);
  assert.match(t(E({ end: NOW - H })), /^Ended /);
  assert.match(t(E({ claimed: true })), /^Play by /, 'a claimed event that still runs has not ended');
});

test('atStake uses claim when set, otherwise end; claimable keeps only play and claim stages', () => {
  const a = E({ id: 'a', end: NOW + D, reward: 100 });
  const b = E({ id: 'b', end: NOW + D, claim: NOW + 10 * D, reward: 50 });
  const c = E({ id: 'c', end: NOW - H, claim: NOW + 2 * D, reward: 30 });
  const d = E({ id: 'd', end: NOW - H, shop: NOW + D, left: 'yes', reward: 20 });
  assert.equal(atStake([a, b, c], NOW), 130, 'b claims after the week');
  assert.equal(atStake([b], NOW, 14), 50);
  assert.equal(atStake([E({ reward: 5, claimed: true })], NOW), 0);
  assert.deepEqual(claimable([a, b, c, d], NOW).map((e) => e.id), ['a', 'b', 'c']);
  assert.equal(remainingReward(claimable([a, b, c, d], NOW)), 180);
});

test('removeManual drops the deadlines of the event', () => {
  const added = addManual({}, { name: 'Fest', end: NOW + D, reward: 5 }, NOW);
  const id = added.manual[0].id;
  const withDl = setDeadline(added, { id, name: 'Fest', end: NOW + D }, 'claim', NOW + 2 * D, NOW);
  assert.ok(withDl.deadlines[id]);
  assert.deepEqual(removeManual(withDl, id, NOW).deadlines, {});
});

test('retention follows the clock passed in, not the wall clock (30 days either side)', () => {
  const end = NOW - 4 * D;
  const user = { deadlines: { gone: { name: 'Dropped', end, claim: NOW + D } } };
  assert.equal(build('genshin', [], user, NOW).length, 1, 'kept at the test clock');
  // A wall clock months later must not matter when a clock is passed.
  const real = Date.now; Date.now = () => Date.UTC(2027, 2, 1);
  try {
    assert.equal(build('genshin', [], user, NOW).length, 1, 'wall clock ignored');
    const ev = { id: 'gone', name: 'Dropped', end };
    assert.ok(setDeadline({}, ev, 'claim', NOW + D, NOW).deadlines.gone, 'setDeadline uses the given clock');
    assert.equal(setLeft(user, ev, 'yes', NOW).deadlines.gone.left, 'yes');
  } finally { Date.now = real; }
  const last = NOW - 30 * D;
  const at = (t) => build('genshin', [], { deadlines: { x: { name: 'X', end: t, shop: t } } }, NOW).length;
  assert.equal(at(last + 1), 1, 'one ms inside 30 days is kept');
  assert.equal(at(last - 1), 0, 'one ms past 30 days is dropped');
});

// Codex on #284: a clock time that does not exist (spring forward) is rejected, per spec 136. Run in Europe/Oslo.
test('localEnd rejects 02:30 on the Europe/Oslo spring-forward night and keeps normal times', async () => {
  const { execFileSync } = await import('node:child_process');
  const url = new URL('../src/events.js', import.meta.url).href;
  const code = `import { localEnd } from ${JSON.stringify(url)};
    console.log(JSON.stringify([localEnd('2027-03-28', '02:30'), localEnd('2027-03-28', '03:30'), localEnd('2027-03-27', '02:30')]));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ: 'Europe/Oslo' } }).toString());
  assert.equal(out[0], null, '02:30 does not exist that night');
  assert.equal(out[1], Date.UTC(2027, 2, 28, 1, 30), '03:30 CEST');
  assert.equal(out[2], Date.UTC(2027, 2, 27, 1, 30), 'the night before is normal');
});

// Codex on #284: at the 300-deadline limit a new deadline is never dropped in silence.
test('setDeadline at the limit frees the oldest expired slot, or rejects when none has expired', () => {
  const full = (end) => ({ manual: [], claimed: [], rewards: {}, deadlines: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`e${i}`, { name: `E${i}`, end: end + i * H, claim: end + i * H + H }])) });
  const fresh = { id: 'new', name: 'New', end: NOW + D };
  // All 300 still running: the save is rejected (null), nothing changes.
  assert.equal(setDeadline(full(NOW + H), fresh, 'claim', NOW + 2 * D, NOW), null);
  assert.equal(setLeft(full(NOW + H), fresh, 'yes', NOW), null);
  // Some are over: the oldest expired one makes room.
  const v = full(NOW - 10 * H); // e0..e8 have their last deadline in the past
  const out = setDeadline(v, fresh, 'claim', NOW + 2 * D, NOW);
  assert.ok(out, 'saved');
  assert.equal(out.deadlines.new.claim, NOW + 2 * D);
  assert.equal(out.deadlines.e0, undefined, 'oldest expired slot freed');
  assert.ok(out.deadlines.e1, 'only one slot freed');
  assert.equal(Object.keys(out.deadlines).length, 300);
  // Editing an existing entry at the limit still works, removing a deadline too.
  assert.equal(setDeadline(full(NOW + H), { id: 'e5', name: 'E5', end: NOW + H + 5 * H }, 'shop', NOW + 3 * D, NOW).deadlines.e5.shop, NOW + 3 * D);
  assert.ok(setDeadline(full(NOW + H), fresh, 'claim', null, NOW), 'nothing to store is not an error');
});

// Codex on #284: an unchanged Save must not move a deadline in the repeated hour at DST fall-back (Europe/Oslo).
test('inputEnd keeps both 02:30 occurrences on 2027-10-31 when unchanged, parses real edits, rejects spring-forward gaps', async () => {
  const { execFileSync } = await import('node:child_process');
  const url = new URL('../src/events.js', import.meta.url).href;
  const code = `import { inputEnd, localParts, setDeadline, build } from ${JSON.stringify(url)};
    const first = Date.UTC(2027, 9, 31, 0, 30), second = Date.UTC(2027, 9, 31, 1, 30);
    const roundTrip = (ms) => { const p = localParts(ms); const ev = { id: 'x', name: 'X', end: Date.UTC(2027, 9, 30) };
      const saved = setDeadline({}, ev, 'claim', inputEnd(ms, p.date, p.time), Date.UTC(2027, 9, 1));
      return build('genshin', [], JSON.parse(JSON.stringify(saved)), Date.UTC(2027, 9, 1))[0].claim; };
    console.log(JSON.stringify([roundTrip(first), roundTrip(second), inputEnd(second, '2027-10-31', '03:00'), inputEnd(second, '2027-11-01', '02:30'),
      inputEnd(Date.UTC(2027, 2, 1), '2027-03-28', '02:30'), inputEnd(null, '2027-03-28', '02:30'), inputEnd(second, '', '02:30'), inputEnd(null, '2027-10-31', '02:30')]));`;
  const out = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ: 'Europe/Oslo' } }).toString());
  assert.equal(out[0], Date.UTC(2027, 9, 31, 0, 30), 'first 02:30 survives');
  assert.equal(out[1], Date.UTC(2027, 9, 31, 1, 30), 'second 02:30 survives');
  assert.equal(out[2], Date.UTC(2027, 9, 31, 2, 0), 'a real edit parses normally');
  assert.equal(out[3], Date.UTC(2027, 10, 1, 1, 30), 'a real date edit parses normally');
  assert.equal(out[4], null, 'nonexistent spring-forward time rejected when edited');
  assert.equal(out[5], null, 'nonexistent time rejected with nothing stored');
  assert.equal(out[6], null, 'cleared date removes the deadline');
  assert.equal(out[7], Date.UTC(2027, 9, 31, 0, 30), 'fresh ambiguous input parses to the first occurrence');
});

// Codex 4cc0158d: live events come before ended events whose only open thing is a shop with unknown currency.
test('sortByNext puts actionable events before check-shop and none events', () => {
  const ended = NOW - 6 * 3_600_000;
  const shop = (id, left) => ({ id, name: id, end: ended, shop: NOW + 2 * 3_600_000, left, claimed: false });
  const live = { id: 'live', name: 'live', end: NOW + 30 * 24 * 3_600_000, claimed: false };
  const list = [shop('c1', null), shop('c2', null), shop('n1', 'no'), shop('y1', 'yes'), live];
  assert.deepEqual(sortByNext(list, NOW).map((e) => e.id), ['y1', 'live', 'c1', 'c2', 'n1']);
});

test('visibleEvents cuts to the limit and opens the rest on request', () => {
  const l = Array.from({ length: 9 }, (_, i) => i);
  assert.deepEqual(visibleEvents(l, false), { shown: l.slice(0, 6), hidden: 3 });
  assert.deepEqual(visibleEvents(l, true), { shown: l, hidden: 0 });
  assert.deepEqual(visibleEvents(l.slice(0, 6), false), { shown: l.slice(0, 6), hidden: 0 });
  assert.deepEqual(visibleEvents(null, false), { shown: [], hidden: 0 });
});

// ---- deadlineParts, markText (idé 219)
{
  const { deadlineParts, markText } = await import('../src/events.js');
  const { test: t2 } = await import('node:test');
  const assert2 = (await import('node:assert/strict')).default;
  const H = 3_600_000;
  const N = Date.UTC(2026, 0, 5, 12, 0);
  const P = (e) => deadlineParts(e, N, 'UTC');
  t2('deadlineParts: play far ahead is one muted part; 72 hours is soon; one minute more is not', () => {
    const far = P({ end: N + 240 * H });
    assert2.equal(far.length, 1);
    assert2.equal(far[0].kind, 'play');
    assert2.equal(far[0].soon, false);
    assert2.equal(P({ end: N + 72 * H })[0].soon, true);
    assert2.equal(P({ end: N + 72 * H + 60_000 })[0].soon, false);
    assert2.equal(P({ end: N + 24 * H })[0].soon, true);
    assert2.match(P({ end: N + 24 * H })[0].text, /^Play by Tue 12:00$/);
  });
  t2('deadlineParts: play and claim in time order with their own soon', () => {
    const p = P({ end: N + 48 * H, claim: N + 120 * H });
    assert2.deepEqual(p.map((x) => [x.kind, x.soon]), [['play', true], ['claim', false]]);
  });
  t2('deadlineParts: ended play with claim ahead gives only claim; unknown claim with shop ahead gives only shop', () => {
    assert2.deepEqual(P({ end: N - H, claim: N + 48 * H }).map((x) => x.kind), ['claim']);
    assert2.deepEqual(P({ end: N - H, shop: N + 48 * H, left: null }).map((x) => x.kind), ['shop']);
  });
  t2('deadlineParts: claimed drops play and claim, keeps shop, falls back to a stage part', () => {
    assert2.deepEqual(P({ end: N + 24 * H, claim: N + 48 * H, shop: N + 60 * H, claimed: true }).map((x) => x.kind), ['shop']);
    const s = P({ end: N - 24 * H, claimed: true });
    assert2.deepEqual(s.map((x) => x.kind), ['stage']);
    assert2.match(s[0].text, /^Ended /);
    assert2.equal(s[0].soon, false);
  });
  t2('deadlineParts: shop with left yes or unknown shows, no hides, passed time hides', () => {
    for (const left of ['yes', null]) assert2.deepEqual(P({ end: N - H, shop: N + 24 * H, left }).map((x) => x.kind), ['shop']);
    assert2.deepEqual(P({ end: N - H, shop: N + 24 * H, left: 'no' }).map((x) => x.kind), ['stage']);
    assert2.deepEqual(P({ end: N - H, shop: N - 1, left: 'yes' }).map((x) => x.kind), ['stage']);
  });
  t2('deadlineParts: bad input gives one stage part and does not throw', () => {
    for (const bad of [null, undefined, {}, 'x']) {
      const p = P(bad);
      assert2.equal(p.length, 1);
      assert2.equal(p[0].kind, 'stage');
    }
  });
  t2('markText', () => {
    assert2.equal(markText(true), 'Marked claimed');
    assert2.equal(markText(false), 'Mark claimed');
  });
}
