import { doNow } from '../src/doNow.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passRow, rows, collectActions, applyPass } from '../src/passes.js';
import games from '../electron/games/index.cjs';
import demo from '../electron/demo.cjs';

const now = Date.UTC(2026, 11, 18, 12);
const pass = { id: 'p', name: 'Pass' };
const game = { id: 'g', passes: [pass], checklist: { reset: { hour: 4, utcOffset: 1 } } };
const entry = { last: '2026-12-19', days: [] };

test('pass day moves at the configured reset in both time zones', () => {
  for (const utcOffset of [1, 8]) {
    const g = { ...game, checklist: { reset: { hour: 4, utcOffset } } };
    const reset = Date.UTC(2026,11,19,4 - utcOffset);
    const row = passRow(g, pass, entry, reset - 1);
    assert.deepEqual([row.daysLeft, row.resetAt, row.state], [2, reset, 'active']);
    assert.equal(passRow(g, pass, entry, reset).daysLeft, 1);
    const ended = passRow(g, pass, entry, reset + 86400000);
    assert.deepEqual([ended.state,ended.daysLeft,ended.collection], ['ended',null,null]);
  }
  assert.equal(passRow(game, pass, null, now).state, 'none');
});

test('only the previous seven pass days establish an open collection', () => {
  for (const [days, expected] of [[[], 'unknown'], [['2026-12-10'], 'unknown'], [['2026-12-11'], 'open'], [['2026-12-17'], 'open'], [['2026-12-18'], 'collected']]) {
    const data = { g: { p: { ...entry, days } } };
    assert.equal(rows([game], data, now)[0].collection, expected);
    assert.equal(collectActions([game], data, now).length, expected === 'open' ? 1 : 0);
  }
});

test('demo shows configured rows in order, with only Welkin open', () => {
  const data = demo.passes(now);
  assert.deepEqual(rows(games, data, now).map(r => [r.game.id,r.daysLeft,r.collection]),
    [['genshin',12,'open'],['hsr',2,'collected'],['zzz',null,null]]);
  const marked = applyPass(data, games, 'genshin', 'welkin', { collected: true }, now);
  assert.deepEqual(collectActions(games, marked, now), []);
});

test('fresh demo shows the pass without exceeding three actions or hiding saved daily tasks', () => {
  const passes = demo.passes(now);
  const state = { games, passes, passesDemo: Object.keys(passes), checklist: { checks: {}, days: [] } };
  const result = doNow(state, {}, now);
  assert.ok(result.rows.length <= 3);
  assert.ok(result.rows.some(r => r.kind === 'pass' && r.game === 'genshin'));
  const personal = { ...state, checklist: { checks: { genshin: { resin: '2026-12-18' } }, days: [] } };
  assert.deepEqual(doNow(personal, {}, now).rows.map(r => r.kind), ['daily', 'daily', 'daily']);
});

test('demo passes preserve daily and weekly priorities for personal plans and events', () => {
  for (const time of [now, Date.UTC(2026, 11, 20, 21)]) {
    const passes = demo.passes(time);
    const sample = { passes, passesDemo: Object.keys(passes) };
    const event = { id: 'mine', name: 'My event', end: time + 3600000, reward: 20 };
    const fresh = { games, checklist: { checks: {}, days: [] }, plan: demo.withDemoLists({}, true).plan,
      eventFeed: { genshin: [event] } };
    assert.ok(doNow({ ...fresh, ...sample }, {}, time).rows.some(r => r.kind === 'pass'));
    for (const personal of [
      { plan: { genshin: [{ ...demo.PLAN[0], id: 'own-step' }] } },
      { plan: { genshin: [{ ...demo.PLAN[0], id: undefined }] } },
      { events: { genshin: { manual: [event] } } },
      { events: { genshin: { rewards: { mine: 20 } } } },
    ]) {
      const state = { ...fresh, ...personal };
      const keys = s => doNow(s, {}, time).rows.map(r => r.key);
      assert.deepEqual(keys({ ...state, ...sample }), keys(state));
    }
  }
});
