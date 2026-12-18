import test from 'node:test';
import assert from 'node:assert/strict';
import { rosterRows } from '../src/roster.js';
import { staleChars } from '../src/scanFeed.js';
import { rosterStatus } from '../src/scanRoster.js';

const DAY = 86_400_000;
const now = Date.UTC(2026, 2, 31, 12);
const characters = [{ id: 'a', name: 'A', enka: 1 }];
const details = { characters: { a: characters[0] } };

function views(scanned) {
  const chars = { 1: { scanned } };
  const [status] = rosterStatus(characters, ['a'], { chars }, { now });
  const [row] = rosterRows(characters, chars, { now });
  const feed = staleChars(['a'], chars, details, now);
  return { status, row, feed };
}

for (const [ms, expected] of [[14 * DAY, false], [14 * DAY + 1, true], [14.5 * DAY, true], [15 * DAY, true]]) {
  test(`roster and activity agree at ${ms} ms since the last read`, () => {
    const { status, row, feed } = views(now - ms);
    assert.equal(feed.length > 0, expected);
    assert.equal(status.stale, expected);
    assert.equal(row.stale, expected);
    assert.equal(row.age, Math.floor(ms / DAY), 'display and sort by whole days');
  });
}

test('never-read characters appear in Activity but have no stale scan to dim', () => {
  const { status, row, feed } = views(null);
  assert.equal(feed[0].last, null);
  assert.equal(status.stale, false);
  assert.equal(row.age, null);
  assert.equal(row.stale, false);
});
