import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restDays, timeOffRows, allowance, restsToday } from '../src/breaks.js';

test('rows and local midnight respect scope and month', () => {
  const now = +new Date(2026,11,18,12);
  const trips = ['11-30','12-15','12-18','12-20'].map(id => ({ id, name: 'Trip', game: 'g', from: '2026-'+id, to: '2026-'+id }));
  const b = { rest: ['2026-12-01'], trips };
  assert.deepEqual(timeOffRows(b, [{ id: 'g', name: 'Game' }], now).map(x => x.state).sort(), ['coming','now','past']);
  assert.equal(restDays(b, 'g').has(+new Date(2026,11,18)), true);
  assert.ok(restsToday(b, 'g', now));
  assert.ok(!restsToday(b, null, now));
  assert.deepEqual(allowance(b, now), { used: 1, of: 4, month: 'December' });
});
