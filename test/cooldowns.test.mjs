// Cooldowns logic (spec 126): src/cooldowns.js. Local times, so the zone is fixed.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCheck } from '../src/checklist.js';
import { STALE, cooldownState, cards, readyText, confirmedText, stamp } from '../src/cooldowns.js';

const H = 3_600_000;
const at = (d, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = at(18, 14, 20); // Fri 18 Dec 14:20
const game = {
  id: 'genshin',
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [], weekly: [{ id: 'bosses', label: 'Weekly bosses' }, { id: 'bounties', label: 'Reputation bounties' }] },
  cooldowns: [
    { id: 'expeditions', name: 'Expeditions', hours: [4, 8, 12, 20] },
    { id: 'transformer', name: 'Parametric Transformer', hours: [166] },
    { id: 'bounties', name: 'Reputation bounties', checklist: 'bounties' },
  ],
};

test('stamp is a fixed local clock time', () => {
  assert.equal(stamp(at(18, 14, 20)), 'Fri 18 Dec 14:20');
  assert.equal(stamp(at(1, 0, 5)), 'Tue 1 Dec 00:05');
  assert.equal(stamp(NaN), '');
  assert.equal(stamp(undefined), '');
});

test('cooldownState: unknown, running, ready, stale, idle', () => {
  assert.equal(cooldownState(undefined, NOW), 'unknown');
  assert.equal(cooldownState(null, NOW), 'unknown');
  assert.equal(cooldownState({ readyAt: NOW + 1, at: NOW - H }, NOW), 'running');
  assert.equal(cooldownState({ readyAt: NOW, at: NOW - H }, NOW), 'ready', 'exactly at readyAt');
  assert.equal(cooldownState({ readyAt: NOW - STALE + 1, at: NOW - STALE - H }, NOW), 'ready', 'one ms before STALE');
  assert.equal(cooldownState({ readyAt: NOW - STALE, at: NOW - STALE - H }, NOW), 'stale', 'at STALE');
  assert.equal(cooldownState({ readyAt: null, at: NOW - H }, NOW), 'idle');
  assert.equal(cooldownState({ readyAt: 'x', at: NOW }, NOW), 'unknown');
  assert.equal(cooldownState({ readyAt: NOW, at: NOW }, NaN), 'unknown');
  assert.equal(STALE, 7 * 24 * H);
});

test('cards follow the config order and give each kind its fields', () => {
  const entries = { transformer: { readyAt: NOW + 2 * H, at: NOW - H, src: 'manual' } };
  const out = cards(game, entries, {}, NOW);
  assert.deepEqual(out.map((c) => [c.id, c.kind, c.state]), [['expeditions', 'timer', 'unknown'], ['transformer', 'timer', 'running'], ['bounties', 'checklist', 'open']]);
  assert.deepEqual(out[0].hours, [4, 8, 12, 20]);
  assert.equal(out[1].readyAt, NOW + 2 * H);
  assert.equal(out[1].at, NOW - H);
  assert.equal(out[0].readyAt, null);
});

test('the bounties card follows the weekly checklist item and shows the next weekly reset', () => {
  const open = cards(game, {}, {}, NOW)[2];
  assert.equal(open.done, false);
  assert.equal(open.resetAt, at(21, 4, 0), 'Monday 04:00 server time, 04:00 in Oslo');
  const { checks } = applyCheck({}, [game], 'genshin', 'bounties', true, NOW);
  const done = cards(game, {}, checks, NOW)[2];
  assert.equal(done.state, 'done');
  assert.equal(done.done, true);
  assert.equal(cards(game, {}, checks, at(21, 5))[2].state, 'open', 'a new week starts open');
  assert.equal(cards(game, {}, checks, at(21, 3))[2].state, 'done', 'still the old week before the 04:00 reset');
});

test('a bounties card for a weekly item the game does not have is skipped', () => {
  const g = { ...game, cooldowns: [{ id: 'x', name: 'X', checklist: 'missing' }] };
  assert.deepEqual(cards(g, {}, {}, NOW), []);
});

test('cards gives [] for a game without cooldowns', () => {
  assert.deepEqual(cards({ id: 'hsr' }, {}, {}, NOW), []);
  assert.deepEqual(cards(null, {}, {}, NOW), []);
  assert.deepEqual(cards({ id: 'x', cooldowns: [] }, {}, {}, NOW), []);
});

test('readyText for every state uses fixed clock times and no relative time', () => {
  const card = (state, extra) => ({ id: 't', name: 'T', kind: 'timer', state, readyAt: null, at: null, hours: [166], ...extra });
  assert.equal(readyText(card('running', { readyAt: at(19, 10, 20), at: NOW }), NOW), 'Ready Sat 19 Dec 10:20');
  assert.equal(readyText(card('ready', { readyAt: at(18, 10, 20), at: at(17, 10, 20) }), NOW), 'Ready since Fri 18 Dec 10:20. Collect it in game, then mark it here.');
  assert.equal(readyText(card('stale', { readyAt: at(1, 10, 0), at: at(1, 9, 0) }), NOW), 'Last confirmed more than a week ago.');
  assert.equal(readyText(card('idle', { at: NOW }), NOW), 'Collected Fri 18 Dec 14:20. Not started again.');
  assert.equal(readyText(card('unknown'), NOW), 'Start it in game, then press Started now.');
  assert.equal(readyText(card('unknown', { hours: [] }), NOW), 'The length is not confirmed yet.');
  const b = cards(game, {}, {}, NOW)[2];
  assert.equal(readyText(b, NOW), 'Resets Mon 21 Dec 04:00');
  assert.equal(readyText(null, NOW), '');
  for (const s of ['running', 'ready', 'stale', 'idle', 'unknown']) assert.doesNotMatch(readyText(card(s, { readyAt: NOW, at: NOW }), NOW), /\bin \d+|\d+ (h|hours|min)|:\d\d:\d\d/);
});

test('confirmedText is the Last confirmed note, empty when unknown and for bounties', () => {
  const [exp, tr, bo] = cards(game, { transformer: { readyAt: at(25, 12, 20), at: NOW, src: 'manual' } }, {}, NOW);
  assert.equal(confirmedText(exp), '');
  assert.equal(confirmedText(tr), 'Last confirmed Fri 18 Dec 14:20');
  assert.equal(confirmedText(bo), '');
  assert.equal(confirmedText(null), '');
});

test('166 hours after 14:20 is Fri 25 Dec 12:20 and the zone change is not guessed', () => {
  assert.equal(stamp(NOW + 166 * H), 'Fri 25 Dec 12:20');
});

test('own cards use local clock times and the latest confirmation', async () => {
  const { parseReady } = await import('../src/cooldowns.js');
  assert.equal(parseReady('2026-12-19', '18:20'), at(19, 18, 20));
  for (const [date, time] of [['2026-02-29', '10:00'], ['2026-03-29', '02:30'], ['2026-12-18', '24:00'], ['', '']]) assert.equal(parseReady(date, time), null);
  const own = list => cards({ cooldowns: [{ id: 'c', own: true, name: 'Crops' }] }, { c: { list } }, {}, NOW)[0];
  const list = [NOW + H, NOW, NOW - STALE].map((readyAt, i) => ({ at: readyAt - H - i, readyAt, label: '', src: 'manual' }));
  assert.deepEqual(own(list).items.map(i => i.state), ['stale', 'ready', 'running']);
  assert.equal(confirmedText(own(list)), 'Last confirmed ' + stamp(NOW));
  assert.equal(confirmedText(own([])), '');
  assert.equal(own(Array.from({ length: 12 }, (_, i) => ({ ...list[0], at: NOW - i }))).full, true);
});
