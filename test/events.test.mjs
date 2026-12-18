import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, build, open, sortByEnd, remainingReward, atStake, endLabel, toggleClaimed, setReward, addManual, removeManual, localEnd } from '../src/events.js';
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
  const list = build('genshin', feed, user);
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
