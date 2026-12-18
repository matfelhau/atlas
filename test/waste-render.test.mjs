// Render test for Wasted resin (idea 118): shared classes from docs/specs/118.md and the exact UI text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Waste.jsx';
const game = { id: 'genshin', name: 'Genshin Impact', stamina: { max: 200, minutes: 8 } };
const days = Array.from({ length: 30 }, (_, i) => ({
  day: i, weekday: 'Mon', date: `2026-11-${String(i + 1).padStart(2, '0')}`, label: `Mon ${i + 1} Nov`,
  lost: i === 29 ? 12 : 0, known: i >= 27, now: i === 29, text: '',
}));
const view = { month: { lost: 340, known: 5 }, usual: ['Tue', 'Wed'], days };

test('the numbers are one kpis row and the chart is a chart2 widget with the note', async () => {
  const html = await render(page, { game, view }, 'WasteView');
  const c = classes(html);
  for (const k of ['kpis', 'statbar', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'chart2', 'plot', 'col', 'b']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<span class="big">~340<\/span><span class="label">Lost this month<\/span>/);
  assert.match(html, /<span class="big">~17 runs<\/span><span class="label">In domain runs<\/span>/);
  assert.match(html, /<span class="big">Tue, Wed<\/span><span class="label">Usual days<\/span>/);
  assert.match(html, /<div class="w-head">Last 30 days<span class="w-note">Coloured days hit the cap\. Grey days have no reading\.<\/span><\/div>/);
  assert.match(html, /Estimate from readings, assuming no resin was spent between them\./);
  assert.match(html, /Readings on 3 of the last 30 days\./);
  assert.match(html, /How much resin hit the cap and was lost/);
});

test('no reading is a striped marker, not a zero bar, and no gold or new classes', async () => {
  const html = await render(page, { game, view }, 'WasteView');
  assert.equal((html.match(/class="b unknown"/g) || []).length, 27);
  assert.equal((html.match(/class="b none"/g) || []).length, 2);
  assert.equal((html.match(/class="b" style="height:/g) || []).length, 1);
  assert.doesNotMatch(html, /gold|#[0-9a-f]{3,6}/i);
  assert.doesNotMatch(html, /0 lost/);
});

test('not enough data and a month without readings say so instead of 0', async () => {
  const html = await render(page, { game, view: { month: { lost: 0, known: 0 }, usual: [], days } }, 'WasteView');
  assert.match(html, /Not enough data yet/);
  assert.match(html, /<span class="big">No reading<\/span><span class="label">Lost this month/);
  assert.doesNotMatch(html, /~0/);
});

test('without a log the empty state shows, with one button to Settings and no zero', async () => {
  for (const log of [undefined, []]) {
    const html = await render(page, { game, log }, 'default');
    const c = classes(html);
    assert.ok(c.has('empty') && c.has('btn'));
    assert.equal(c.has('kpis'), false);
    assert.equal((html.match(/class="btn"/g) || []).length, 1);
    assert.match(html, /No resin readings yet\./);
    assert.match(html, /Atlas reads your resin while Genshin Impact is open and Read character screens is on\./);
    assert.match(html, /href="#\/settings"/);
    assert.doesNotMatch(html, /0 lost|~0/);
  }
});

test('a log with real readings renders the numbers', async () => {
  const now = Date.now();
  const log = [{ at: now - 12 * 3_600_000, value: 120, src: 'manual' }, { at: now - 60_000, value: 200, src: 'scan' }];
  const html = await render(page, { game, log }, 'default');
  assert.ok(classes(html).has('kpis'));
  assert.match(html, /Lost this month/);
});
