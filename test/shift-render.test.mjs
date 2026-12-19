import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Shift.jsx';
const H = 3_600_000;
const games = [{ id: 'a', name: 'Moonfall', accent: '#ff0000' }, { id: 'b', name: 'Dustline', short: 'Dust', accent: '#00ff00' }];
const at = (y, m, d, h = 0) => new Date(y, m, d, h).getTime();
const s = (game, start, hrs) => ({ game, start, end: start + hrs * H });
const now = at(2026, 2, 15, 12);

const sessions = [s('a', at(2025, 10, 5, 10), 6), s('a', at(2026, 0, 5, 10), 3), s('a', at(2026, 1, 5, 10), 3), s('b', at(2026, 2, 6, 10), 6)];

test('full page uses the shared classes and renders game names', async () => {
  const html = await render(page, { games, sessions, year: 2026, now }, 'ShiftView');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'chart2', 'legend', 'chip', 'kv-row', 'icon-btn']) assert.ok(c.has(k), `uses .${k}`);
  for (const k of ['up', 'down', 'primary', 'empty']) assert.equal(c.has(k), false, `no .${k}`);
  assert.match(html, /Hours per month by game · 2026/);
  assert.match(html, /Share of play time/);
  assert.match(html, /What moved/);
  assert.match(html, /Moonfall/);
  assert.match(html, /Dust/);
  assert.match(html, /Oct to Dec/);
  assert.match(html, /Jan to Mar/);
  assert.match(html, /chip strong">New</);
  assert.match(html, /points down/);
  assert.match(html, /Dust is new\. It took 50% of your play time\./);
  assert.equal(/▲|▼|\+/.test(html), false);
});

test('a year with no sessions shows the empty state', async () => {
  const html = await render(page, { games, sessions, year: 2020, now }, 'ShiftView');
  assert.ok(classes(html).has('empty'));
  assert.match(html, /No play time in 2020\./);
  assert.match(html, /Play a tracked game and it shows up here\./);
  assert.equal(classes(html).has('chart2'), false);
  assert.equal(classes(html).has('btn'), false);
});

test('play in one month shows the needs two months line', async () => {
  const html = await render(page, { games, sessions: [s('a', at(2026, 0, 5, 10), 3)], year: 2026, now }, 'ShiftView');
  assert.match(html, /Needs two months of play\./);
  assert.equal(html.includes('Share of play time'), false);
  assert.equal(html.includes('What moved'), false);
  assert.ok(classes(html).has('chart2'));
});

test('a period with no play shows Unknown and no delta chip', async () => {
  const list = [s('a', at(2026, 0, 5, 10), 3), s('b', at(2026, 1, 5, 10), 3)];
  const html = await render(page, { games, sessions: list, year: 2026, now }, 'ShiftView');
  assert.match(html, /Unknown/);
  assert.equal(html.includes('points'), false);
  assert.equal(html.includes('>New<'), false);
  assert.match(html, /No big changes\./);
});

test('no change chip when shares stay the same', async () => {
  const list = [s('a', at(2025, 10, 5, 10), 2), s('b', at(2025, 10, 6, 10), 2), s('a', at(2026, 0, 5, 10), 2), s('b', at(2026, 1, 5, 10), 2)];
  const html = await render(page, { games, sessions: list, year: 2026, now }, 'ShiftView');
  assert.match(html, /No change/);
});
