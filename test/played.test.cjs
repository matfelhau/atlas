const { test } = require('node:test');
const assert = require('node:assert/strict');
const P = require('../electron/played.cjs');

const GAMES = [{ id: 'zzz' }, { id: 'hsr' }];
const TODAY = '2026-12-18';
const add = (cur, id, v) => P.applyPlayed(cur, GAMES, id, v, TODAY);

test('cleaner drops a bad status and resets a bad date or rating', () => {
  const out = P.cleanPlayed({
    a: { status: 'done', finishedOn: null, rating: null, at: 1 },
    zzz: { status: 'finished', finishedOn: '2026-02-30', rating: 9, at: 5 },
    hsr: { status: 'playing', finishedOn: '2026-01-02', rating: 3, at: 'x' },
    bad: 5,
  }, [{ id: 'zzz' }, { id: 'hsr' }, { id: 'a' }]);
  assert.deepEqual(Object.keys(out).sort(), ['hsr', 'zzz']);
  assert.deepEqual(out.zzz, { status: 'finished', finishedOn: null, rating: null, at: 5 });
  assert.deepEqual(out.hsr, { status: 'playing', finishedOn: '2026-01-02', rating: 3, at: 0 });
});

test('cleaner drops games that are not in the list, and tolerates junk', () => {
  assert.deepEqual(P.cleanPlayed({ gone: { status: 'backlog' } }, GAMES), {});
  assert.deepEqual(P.cleanPlayed(null, GAMES), {});
  assert.deepEqual(P.cleanPlayed([], GAMES), {});
  assert.deepEqual(Object.keys(P.cleanPlayed({ gone: { status: 'backlog' } })), ['gone']);
});

test('rating 0, 6 and 2.5 are rejected, 1 to 5 accepted, null clears', () => {
  const cur = add({}, 'zzz', { status: 'playing', at: 1 });
  for (const r of [0, 6, 2.5, '3', NaN]) assert.equal(add(cur, 'zzz', { rating: r }), null);
  for (const r of [1, 5]) assert.equal(add(cur, 'zzz', { rating: r }).zzz.rating, r);
  assert.equal(add(add(cur, 'zzz', { rating: 4 }), 'zzz', { rating: null }).zzz.rating, null);
});

test('a future finish day returns null, today and earlier are accepted', () => {
  const cur = add({}, 'zzz', { status: 'finished', at: 1 });
  assert.equal(add(cur, 'zzz', { finishedOn: '2026-12-19' }), null);
  assert.equal(add(cur, 'zzz', { finishedOn: '2026-12-18' }).zzz.finishedOn, '2026-12-18');
  assert.equal(add(cur, 'zzz', { finishedOn: '2025-01-01' }).zzz.finishedOn, '2025-01-01');
  assert.equal(add(cur, 'zzz', { finishedOn: 'yesterday' }), null);
  assert.equal(add(cur, 'zzz', { finishedOn: '2026-02-30' }), null);
});

test('unknown game, bad status and unknown keys return null', () => {
  assert.equal(add({}, 'nope', { status: 'playing' }), null);
  assert.equal(add({}, 'zzz', { status: 'done' }), null);
  assert.equal(add({}, 'zzz', {}), null, 'a new entry needs a status');
  assert.equal(add({}, 'zzz', { status: 'playing', extra: 1 }), null);
  assert.equal(add({}, 'zzz', 'playing'), null);
});

test('finished without a date gets today; leaving finished keeps the date', () => {
  const fin = add({}, 'zzz', { status: 'finished', at: 7 });
  assert.deepEqual(fin.zzz, { status: 'finished', finishedOn: TODAY, rating: null, at: 7 });
  const dated = add(fin, 'zzz', { finishedOn: '2026-11-01' });
  const back = add(dated, 'zzz', { status: 'playing' });
  assert.equal(back.zzz.finishedOn, '2026-11-01');
  assert.equal(add(back, 'zzz', { status: 'finished' }).zzz.finishedOn, '2026-11-01');
});

test('null removes the entry and leaves the rest; the stored entry of a gone game survives other edits', () => {
  const cur = add(add({}, 'zzz', { status: 'playing', at: 1 }), 'hsr', { status: 'backlog', at: 2 });
  assert.deepEqual(Object.keys(add(cur, 'zzz', null)), ['hsr']);
  assert.deepEqual(add({}, 'zzz', null), {});
  const kept = P.applyPlayed({ gone: { status: 'backlog', finishedOn: null, rating: null, at: 1 } }, GAMES, 'zzz', { status: 'playing', at: 2 }, TODAY);
  assert.ok(kept.gone);
});

test('the input is not changed', () => {
  const cur = { zzz: { status: 'playing', finishedOn: null, rating: null, at: 1 } };
  add(cur, 'zzz', { rating: 3 });
  assert.equal(cur.zzz.rating, null);
});
