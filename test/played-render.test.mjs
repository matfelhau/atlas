import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/PlayedLog.jsx';
const H = 3_600_000;
const g = (id, name) => ({ id, name, icon: `${id}.png` });
const base = { year: '2026', today: '2026-12-18', onAdd() {}, onSet() {}, onRemove() {} };
const kp = { finished: 1, playing: 1, backlog: 1, finishedMs: 20 * H, average: 20 * H, share: 40 };
const list = [
  { game: g('hsr', 'Honkai: Star Rail'), status: 'playing', finishedOn: null, rating: null, ms: 0, last: 1765000000000 },
  { game: g('zzz', 'Zenless Zone Zero'), status: 'finished', finishedOn: '2026-12-08', rating: 4, ms: 20 * H, last: 1765000000000 },
  { game: g('nte', 'Neverness to Everness'), status: 'backlog', finishedOn: null, rating: null, ms: 0, last: 0 },
];

test('the log is one widget with kpis, chips and small buttons, and no primary button', async () => {
  const html = await render(page, { ...base, rows: list, kpis: kp, options: [g('genshin', 'Genshin Impact')] }, 'PlayedView');
  const c = classes(html);
  for (const k of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'chip', 'btn', 'small', 'ghost', 'stars']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false);
  assert.match(html, /<button class="btn small">Add to log<\/button>/);
  assert.match(html, /<select class="btn"/);
  for (const t of ['Finished in 2026', 'Hours in finished games', 'Average to finish', 'Share of all play time', '1 playing · 1 in backlog', 'Remove from log', 'Never played']) assert.ok(html.includes(t), t);
  for (const t of ['Game', 'Status', 'Finished', 'Hours', 'Rating']) assert.match(html, new RegExp(`<th[^>]*>${t}</th>`));
});

test('status chips: Finished picked is chip up on, others plain; rating shows stars', async () => {
  const html = await render(page, { ...base, rows: list, kpis: kp, options: [] }, 'PlayedView');
  assert.match(html, /<button class="chip on up"[^>]*>Finished<\/button>/);
  assert.match(html, /<button class="chip on"[^>]*>Playing<\/button>/);
  assert.match(html, /<button class="chip on"[^>]*>Backlog<\/button>/);
  assert.match(html, /<span class="stars"[^>]*>★★★★<\/span>/);
  assert.match(html, /type="date"/);
  assert.equal((html.match(/type="date"/g) || []).length, 1, 'only the finished row has a finish day');
  assert.ok(html.includes('Every game is in the log.'));
  assert.equal(html.includes('Add to log'), false);
});

test('unknown hours and unknown rating', async () => {
  const rows = [{ game: g('zzz', 'Zenless Zone Zero'), status: 'finished', finishedOn: '2026-12-08', rating: null, ms: null, last: 0 }];
  const html = await render(page, { ...base, rows, kpis: { ...kp, finishedMs: 0, average: null, share: null }, options: [] }, 'PlayedView');
  assert.match(html, /<b>Unknown<\/b>/);
  assert.match(html, /<span class="muted">Unknown<\/span>/);
  assert.ok((html.match(/<div class="big">Unknown<\/div>/g) || []).length >= 3, 'top numbers show Unknown too');
});

test('empty log is the .empty state with the add control kept in the widget head', async () => {
  const html = await render(page, { ...base, rows: [], kpis: { ...kp, finished: 0, playing: 0, backlog: 0 }, options: [g('genshin', 'Genshin Impact')] }, 'PlayedView');
  assert.match(html, /<div class="empty"><span>No games in the log yet\.<\/span><span class="muted">Add a game you want to finish\.<\/span><\/div>/);
  assert.equal(classes(html).has('roster'), false);
  assert.match(html, /Add to log/);
});

test('hours text: 0h is real, null is Unknown', async () => {
  const { hoursText } = await import('../src/pages/PlayedLog.jsx');
  assert.equal(hoursText(0), '0h');
  assert.equal(hoursText(null), 'Unknown');
  assert.equal(hoursText(20 * H), '20h');
});
