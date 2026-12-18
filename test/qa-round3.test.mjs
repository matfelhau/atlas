// Funn fra QA-runde 3 (docs/QA.md Q28–Q32): flertall, fjern dato og nedtelling som stemmer med overskriften.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemPlural } from '../src/pulls.js';
import { format, dayDiff } from '../src/stamina.js';
import { daysToUpdate, daysAway } from '../src/updateDay.js';
import genshin from '../electron/games/genshin.cjs';

const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();

test('itemPlural: no "Passs"', () => {
  assert.equal(itemPlural('Star Rail Special Pass'), 'Star Rail Special Passes');
  assert.equal(itemPlural('Intertwined Fate'), 'Intertwined Fates');
  assert.equal(itemPlural('Encrypted Master Tape'), 'Encrypted Master Tapes');
  assert.equal(itemPlural(''), '');
  assert.equal(itemPlural(undefined), '');
});

test('format: a week or more away shows the date, not only the weekday', () => {
  const now = at(2026, 12, 18, 12);
  assert.equal(format(at(2026, 12, 18, 21, 40), now), 'Today 21:40');
  assert.equal(format(at(2026, 12, 19, 3), now), 'Tomorrow 03:00');
  assert.equal(format(at(2026, 12, 24, 3), now), 'Thu 03:00');
  assert.equal(format(at(2026, 12, 25, 3), now), 'Fri 25 Dec 03:00');
  assert.equal(format(at(2027, 1, 13, 3), now), 'Wed 13 Jan 03:00');
  assert.equal(format(at(2026, 12, 1, 3), now), 'Tue 1 Dec 03:00');
  assert.equal(dayDiff(at(2026, 12, 25, 3), now), 7);
  assert.equal(format(NaN, now), '');
});

test('daysToUpdate counts to the local day the headline shows', () => {
  const v = { name: '4.8', date: '2026-12-23' };
  const now = at(2026, 12, 18, 12);
  // Vedlikehold starter lokalt kvelden før serverens patchdag: overskriften sier 22. des, altså 4 dager.
  assert.equal(daysToUpdate(v, { start: at(2026, 12, 22, 22), end: at(2026, 12, 23, 3) }, now, 8), 4);
  assert.equal(daysToUpdate(v, { start: at(2026, 12, 18, 22), end: at(2026, 12, 19, 3) }, now, 8), 0);
  assert.equal(daysToUpdate(v, { start: at(2026, 12, 19, 0, 30), end: at(2026, 12, 19, 5) }, at(2026, 12, 18, 23, 50), 8), 1);
  // Uten kjent vindu: som før, serverens dager.
  assert.equal(daysToUpdate(v, null, now, 8), daysAway(v, now, 8));
  assert.equal(daysToUpdate(v, { start: NaN }, now, 8), daysAway(v, now, 8));
});

test('Genshin: one name for the Welkin pass in savings and spending', () => {
  const names = new Set(JSON.stringify(genshin).match(/Blessing of the Welkin[^"]*/g));
  assert.deepEqual([...names], ['Blessing of the Welkin Moon']);
});
