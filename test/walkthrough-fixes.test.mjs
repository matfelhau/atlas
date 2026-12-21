// Fixes from a click-through of Atlas Preview on 2026-12-21: numbers and texts that contradicted the page they were on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planDone, finishDates } from '../src/upgrades.js';
import { noValueText } from '../src/records.js';

test('plan is done on the latest step date, not on the last row', () => {
  const costs = [{ resin: 100 }, { resin: 100 }, { resin: 100 }];
  assert.equal(planDone(['2027-01-02', '2027-01-05', '2026-12-31'], costs), '2027-01-05');
  assert.equal(planDone(['2026-12-31', '2027-01-02'], costs), '2027-01-02');
  assert.equal(planDone(['2026-12-31'], costs), '2026-12-31');
});

test('plan done date ignores steps with unknown cost and waits for every known step', () => {
  const costs = [{ resin: 100 }, { unknown: true }, { resin: 100 }];
  assert.equal(planDone(['2027-01-05', '2027-02-01', '2026-12-31'], costs), '2027-01-05');
  assert.equal(planDone(['2027-01-05', null, null], costs), null, 'a known step without a date means later');
  assert.equal(planDone([], []), null);
  assert.equal(planDone(undefined, undefined), null);
  assert.equal(planDone([null], [{ unknown: true }]), null, 'only unknown steps give no date');
});

test('a weekday-locked first step finishing after an open later step gives the later date', () => {
  const from = new Date(2026, 11, 21, 12).getTime(); // Monday
  const costs = [{ resin: 60, days: [6] }, { resin: 60 }];
  const dates = finishDates(costs, 160, from);
  assert.ok(dates[0] > dates[1], `locked step ${dates[0]} is after open step ${dates[1]}`);
  assert.equal(planDone(dates, costs), dates[0]);
});

test('Plan uses planDone for the "done by" date', () => {
  const src = readFileSync(new URL('../src/pages/Plan.jsx', import.meta.url), 'utf8');
  assert.match(src, /const last = planDone\(dates, costs\)/);
  assert.doesNotMatch(src, /knownDates\[knownDates\.length - 1\]/);
});

test('Hall of fame empty text does not say "value value"', () => {
  assert.equal(noValueText('Crit value'), 'No build has a Crit value yet.');
  assert.equal(noValueText('ATK'), 'No build has a ATK value yet.');
  assert.equal(noValueText(' Crit Value '), 'No build has a Crit Value yet.');
  assert.equal(noValueText('Evaluation'), 'No build has a Evaluation value yet.');
  const src = readFileSync(new URL('../src/pages/HallOfFame.jsx', import.meta.url), 'utf8');
  assert.match(src, /noValueText\(def\.label\)/);
});
