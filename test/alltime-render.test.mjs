import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

// Overview › All time: med spill på bare én dag ble grafen en flat blokk eller et tomt felt (Test-teamet, 2026-12-19).
const DAY = 86_400_000;
const ses = (daysAgo, hours = 1) => { const start = Date.now() - daysAgo * DAY; return { game: 't', start, end: start + hours * 3_600_000 }; };
const page = '../../src/pages/Stats.jsx';

test('All time shows a short note instead of the curve with play on only one day', async () => {
  const html = await render(page, { list: [ses(1, 0.1)], from: 0 }, 'AllTime');
  const c = classes(html);
  assert.ok(!c.has('area'), 'no curve');
  assert.ok(c.has('area-empty'));
  assert.match(html, /The graph starts after your second day of play\./);
});

test('All time draws the curve once there is play on two days', async () => {
  const html = await render(page, { list: [ses(5), ses(1)], from: 0 }, 'AllTime');
  const c = classes(html);
  assert.ok(c.has('area') && c.has('area-wrap'));
  assert.ok(!c.has('area-empty'));
});

test('All time counts play days inside the chosen range only', async () => {
  // To dager med spill, men bare én av dem etter starten på perioden.
  const html = await render(page, { list: [ses(60), ses(1)], from: Date.now() - 30 * DAY }, 'AllTime');
  assert.ok(classes(html).has('area-empty'));
});
