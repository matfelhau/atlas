// Render test for Season board (spec 69): shared classes and UI text, no one-off classes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/SeasonBoard.jsx';
const A = { id: 'a', name: 'Autumn', start: '2026-11-09', end: '2026-12-06' };
const W = { id: 'w', name: 'Winter', start: '2026-12-10', end: '2027-01-06' };
const td = (id, season, text, missable, doneDay = null) => ({ id, season, text, missable, doneDay });
const value = { seasons: [A, W], todos: [td('1', 'a', 'Catch a fish', true), td('2', 'a', 'Plant seeds', false, '2026-11-12'), td('3', 'a', 'Visit the market', false)] };
const view = (props) => render(page, { value, today: '2026-11-17', selected: null, onSelect() {}, onChange() {}, ...props }, 'SeasonBoardView');

test('page with seasons uses the shared classes and no primary button', async () => {
  const html = await view();
  const c = classes(html);
  for (const k of ['kpis', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'chip', 'kv-row', 'meter', 'check-item', 'search', 'btn', 'small', 'ghost', 'tlw-lower']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false);
  assert.equal(c.has('empty'), false, 'to-dos exist, so no empty state');
  assert.match(html, /Your own season dates and to-dos\. Atlas does not know the game&#x27;s calendar\./);
});

test('stats: Season now with Day 9 of 28, next season, to-dos done, missable left', async () => {
  const html = await view();
  assert.match(html, /<div class="big">Autumn<\/div><div class="label">Season now<\/div><span class="chip">Day 9 of 28<\/span>/);
  assert.match(html, /<div class="big">Winter<\/div><div class="label">Next season<\/div><span class="chip">Starts 10 Dec<\/span>/);
  assert.match(html, /<div class="big">1 of 3<\/div><div class="label">To-dos done<\/div>/);
  assert.match(html, /<div class="big">1<\/div><div class="label">Missable left<\/div><span class="chip strong">Before 6 Dec<\/span>/);
  assert.doesNotMatch(html, /days left/i);
});

test('selected season is chip on with aria-pressed, the others are not', async () => {
  const html = await view();
  assert.match(html, /<button class="chip on" aria-pressed="true">Autumn<\/button>/);
  assert.match(html, /<button class="chip" aria-pressed="false">Winter<\/button>/);
  const w = await view({ selected: 'w' });
  assert.match(w, /<button class="chip on" aria-pressed="true">Winter<\/button>/);
  assert.match(w, /Winter to-dos/);
});

test('to-do rows: Missable is chip strong, done shows its day and strikes through, Gone after lists the open missable one', async () => {
  const html = await view();
  assert.match(html, /<span class="chip strong">Missable<\/span>/);
  assert.match(html, /<label class="check-item done"><input type="checkbox" checked=""\/><span>Plant seeds<\/span><\/label>/);
  assert.match(html, /Done 12 Nov/);
  assert.match(html, /Gone after Autumn/);
  assert.match(html, /<span class="muted">Not done<\/span>/);
  assert.match(html, /These are your own to-dos marked missable\./);
  assert.match(html, /placeholder="New to-do"/);
  assert.match(html, /Gone when the season ends/);
  assert.ok(html.indexOf('Catch a fish') < html.indexOf('Visit the market') && html.indexOf('Visit the market') < html.indexOf('Plant seeds'), 'missable, open, then done');
});

test('a past season shows a plain Missed chip and the label Missable missed', async () => {
  const html = await view({ today: '2026-12-08', selected: 'a' });
  assert.match(html, /<span class="chip">Missed<\/span>/);
  assert.match(html, /<div class="big">1<\/div><div class="label">Missable missed<\/div><span class="chip">Missed<\/span>/);
  assert.doesNotMatch(html, /chip strong">Missable/);
});

test('no season today and no later season give Not set without a chip', async () => {
  const html = await view({ today: '2027-02-01' });
  assert.match(html, /<div class="big"><span class="muted">Not set<\/span><\/div><div class="label">Season now<\/div><\/div><div class="stat">/);
  assert.match(html, /<div class="big"><span class="muted">Not set<\/span><\/div><div class="label">Next season<\/div><\/div><div class="stat">/);
});

test('page empty state: one .btn, no kpis row', async () => {
  const html = await view({ value: undefined });
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.equal(c.has('kpis'), false);
  assert.match(html, /No seasons yet/);
  assert.match(html, /Add the season you are in, with its first and last day\./);
  assert.equal((html.match(/<button/g) || []).length, 1);
  assert.match(html, /<button class="btn">Add season<\/button>/);
});

test('season without to-dos shows the to-do empty state', async () => {
  const html = await view({ selected: 'w' });
  assert.match(html, /No to-dos in Winter/);
  assert.match(html, /Add what you want to finish before 6 Jan\./);
  assert.match(html, /Nothing missable is open\./);
});

test('12 seasons disable Add season with the limit as title', async () => {
  const seasons = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, start: `2026-${String(i + 1).padStart(2, '0')}-01`, end: `2026-${String(i + 1).padStart(2, '0')}-10` }));
  const html = await view({ value: { seasons, todos: [] } });
  assert.match(html, /<button class="btn small" disabled="" title="12 seasons is the limit\.">Add season<\/button>/);
  assert.match(await view(), /<button class="btn small">Add season<\/button>/);
});

const demoValue = { seasons: [{ id: 'demo-now', name: 'Winter', start: '2026-11-09', end: '2026-12-06' }], todos: [td('demo-n1', 'demo-now', 'Demo to-do E', true)] };

test('sample seasons are read-only: no add to-do, tick, edit or remove, with a clear way to add a real season', async () => {
  const html = await view({ value: demoValue });
  assert.match(html, /sample seasons and cannot be edited/);
  assert.match(html, /<button class="btn small" disabled="" title="[^"]*">Add<\/button>|<button class="btn small" disabled="">Add<\/button>/);
  assert.doesNotMatch(html, />Edit</);
  assert.doesNotMatch(html, />Remove</);
  assert.match(html, /<input type="checkbox" disabled=""/);
  assert.match(html, /<button class="btn small">Add season<\/button>/, 'Add season stays enabled');
});

test('with 30 to-dos in each of two seasons the Add button is disabled with the limit title', async () => {
  const many = (season, n) => Array.from({ length: n }, (_, i) => td(`${season}${i}`, season, `T${i}`, false));
  const full = { seasons: [A, W], todos: [...many('a', 30), ...many('w', 30)] };
  for (const selected of ['a', 'w']) {
    const html = await view({ value: full, selected, today: '2026-11-17' });
    assert.match(html, /<button class="btn small" disabled="" title="60 to-dos is the limit\.">Add<\/button>/);
  }
  const some = await view({ value: { seasons: [A, W], todos: many('a', 30) }, selected: 'w' });
  assert.doesNotMatch(some, /to-dos is the limit/);
});

test('both lower widgets (to-dos and Gone after) sit inside .tlw-lower', async () => {
  const html = await view();
  const start = html.indexOf('<div class="tlw-lower">');
  assert.ok(start > -1);
  const lower = html.slice(start);
  assert.match(lower, /Catch a fish/);
  assert.match(lower, /Autumn to-dos/);
  assert.match(lower, /Gone after Autumn/);
  assert.ok(lower.indexOf('Autumn to-dos') < lower.indexOf('Gone after Autumn'));
  assert.equal((lower.match(/<section class="widget"/g) || []).length, 2);
  assert.doesNotMatch(html.slice(0, start), /Autumn to-dos|Gone after/);
});

test('today is derived on each render: past midnight on the last day the page leaves the ended season', async () => {
  const real = Date.now;
  try {
    Date.now = () => new Date(2026, 11, 6, 23, 59).getTime();
    const before = await render(page, { game: { id: 'petit-planet' }, value, setValue() {} });
    assert.match(before, /Day 28 of 28/);
    assert.match(before, /<div class="big">1<\/div><div class="label">Missable left<\/div>/);
    Date.now = () => new Date(2026, 11, 7, 0, 1).getTime();
    const after = await render(page, { game: { id: 'petit-planet' }, value, setValue() {} });
    assert.doesNotMatch(after, /Day 28 of 28/);
    assert.match(after, /<span class="muted">Not set<\/span><\/div><div class="label">Season now<\/div>/);
    assert.match(after, /<div class="big">0<\/div><div class="label">Missable left<\/div>/);
  } finally { Date.now = real; }
});

// Server rendering always mounts fresh, so it cannot show a re-render. Guard the source too:
// today must not be kept in state or a ref, or a re-render after midnight keeps the old day.
test('SeasonBoard does not freeze today in state or a ref', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../src/pages/SeasonBoard.jsx', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export default function SeasonBoard'), src.indexOf('export function SeasonBoardView'));
  assert.match(body, /const today = dayKey\(Date\.now\(\)\)/);
  assert.doesNotMatch(body, /use(State|Ref|Memo)\([^)]*dayKey/);
});

test('a stored board with todos: {} or todos: [null] renders without crashing (Codex on #307)', async () => {
  for (const v of [{ seasons: [A, W], todos: {} }, { seasons: [A, W], todos: [null] }, { seasons: [A], todos: [null, 3] }]) {
    const html = await view({ value: v });
    assert.ok(html.length > 0);
  }
});
