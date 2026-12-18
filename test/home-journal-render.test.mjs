// Render-test for Home journal (#72): siden bruker de delte klassene fra docs/specs/72.md, ikke egne knappeklasser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/HomeJournal.jsx';
const now = +new Date(2026, 11, 18, 12);
const H = 3600e3;
const step = (id, done = null) => ({ id, label: `Step ${id}`, done });
const proj = (o = {}) => ({ id: 'p-1', name: 'Living room', started: '2026-12-06', finished: null, steps: [], need: [], shots: [], ...o });
const props = (projects, o = {}) => ({ gameId: 'petit-planet', projects, sessions: [], journal: {}, now, setProjects() {}, pick() {}, read() {}, ...o });
const view = (projects, o) => render(page, props(projects, o), 'HomeJournalView');
const count = (html, re) => (html.match(re) || []).length;

test('empty page is one .empty with the New project button and no other button', async () => {
  const html = await view([]);
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.match(html, /<span>No projects yet<\/span><span class="muted">Start one for a room or a garden you are working on\.<\/span>/);
  assert.equal(count(html, /<button/g), 1);
  assert.match(html, /<button class="btn primary">New project<\/button>/);
  assert.equal(c.has('widget'), false);
});

test('the page has three widgets with heads and notes, and exactly one primary button', async () => {
  const html = await view([proj({ steps: [step('a', '2026-12-07'), step('b')] })]);
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'meter', 'plan-row', 'row-btn', 'big', 'label', 'icon-btn', 'search']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(count(html, /<section class="widget">/g), 3);
  assert.equal(count(html, /class="btn primary/g), 1);
  assert.equal(c.has('hj-project'), false);
  assert.match(html, /<div class="w-head">Projects<span class="w-note">1 of 30<\/span>/);
  assert.match(html, /<div class="w-head">Home time<span class="w-note">/);
  assert.equal(/\+|▲/.test(html.replace(/<[^>]*>/g, '')), false, 'no plus or triangle in the text');
});

test('projects are row buttons, the selected one has aria-pressed true, finished ones are faded', async () => {
  const list = [proj({ id: 'a', name: 'Done room', finished: '2026-12-08', steps: [step('x', '2026-12-08')] }), proj({ id: 'b', name: 'Garden', steps: [step('y', '2026-12-09'), step('z')] }), proj({ id: 'c', name: 'Attic' })];
  const html = await view(list);
  assert.equal(count(html, /<button class="row-btn"/g), 3);
  const rows = [...html.matchAll(/<button class="row-btn" aria-pressed="(\w+)"><b[^>]*>([^<]+)<\/b>/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(rows, [['Garden', 'true'], ['Attic', 'false'], ['Done room', 'false']], 'finished last, first unfinished selected');
  assert.match(html, /1 of 2 steps/);
  assert.match(html, /Not started/);
  assert.match(html, /Finished 8 Dec 2026/);
  assert.match(html, /<b class="faded">Done room<\/b>/);
});

test('an initial selection picks that project', async () => {
  const html = await view([proj({ id: 'a', name: 'One' }), proj({ id: 'b', name: 'Two' })], { initialSelected: 'b' });
  assert.match(html, /aria-pressed="true"><b>Two<\/b>/);
  assert.match(html, /<div class="w-head"><b>Two<\/b>/);
});

test('a half-done project shows a half-filled meter, dates on ticked steps and the note', async () => {
  const html = await view([proj({ steps: [step('a', '2026-12-07'), step('b')] })]);
  assert.match(html, /<i style="width:50%">/);
  assert.match(html, /checked=""/);
  assert.equal(count(html, /type="checkbox"/g), 2);
  assert.match(html, /<span class="muted">7 Dec 2026<\/span>/);
  assert.match(html, /<div class="plan-row done">/);
  assert.match(html, /Started 6 Dec 2026 · 0 sessions/);
});

test('a finished project shows Finished and a full meter', async () => {
  const html = await view([proj({ finished: '2026-12-09', steps: [step('a', '2026-12-07'), step('b', '2026-12-09')] })]);
  assert.match(html, /<i style="width:100%">/);
  assert.match(html, /Finished 9 Dec 2026/);
});

test('needed items are plain chips with the count in the text', async () => {
  const html = await view([proj({ need: [{ name: 'Cozy lamp', count: 2 }] })]);
  assert.match(html, /<span class="chip">Cozy lamp × 2<\/span>/);
  assert.match(html, /aria-label="Remove Cozy lamp"/);
  assert.equal(html.includes('Nothing needed'), false);
});

test('empty sections say so: no screenshots, no steps, nothing needed', async () => {
  const html = await view([proj()]);
  for (const t of ['No screenshots yet', 'No steps yet', 'Nothing needed', 'Screenshots stay on this PC. Pick them from your game&#x27;s screenshot folder.']) assert.ok(html.includes(t), t);
  for (const t of ['Add screenshot', 'Add step', 'Add item', 'Delete project']) assert.ok(html.includes(t), t);
  assert.match(html, /placeholder="New step"/);
  assert.match(html, /placeholder="Item name"/);
  for (const b of ['Add screenshot', 'Add step', 'Add item']) assert.match(html, new RegExp(`class="btn small"[^>]*>${b}</button>`), `${b} is btn small`);
  assert.match(html, /<button class="btn ghost small">Delete project<\/button>/);
});

test('Home time shows Unknown with the tag hint when nothing is tagged', async () => {
  const s = { game: 'petit-planet', start: now - 5 * H, end: now - 3 * H };
  const html = await view([proj()], { sessions: [s] });
  assert.match(html, /<div class="big">Unknown<\/div><div class="label">/);
  assert.match(html, /of 2h in the game\. Tag sessions as Decorating in Sessions › Journal\./);
  assert.equal(html.includes('0m'), false);
  const none = await view([proj()]);
  assert.match(none, /<p class="muted">Tag sessions as Decorating in Sessions › Journal\.<\/p>/);
});

test('Home time shows the Decorating total as a duration, and sessions in the project note', async () => {
  const s = { game: 'petit-planet', start: +new Date(2026, 11, 10, 18), end: +new Date(2026, 11, 10, 20) };
  const o = { game: 'petit-planet', start: +new Date(2026, 11, 11, 18), end: +new Date(2026, 11, 11, 19) };
  const html = await view([proj()], { sessions: [s, o], journal: { [`petit-planet:${s.start}`]: { tags: ['Decorating'], note: '' } } });
  assert.match(html, /<div class="big">2h<\/div>/);
  assert.match(html, /of 3h in the game\./);
  assert.match(html, /Started 6 Dec 2026 · 1 session</);
});

test('screenshot tiles show the image, or Screenshot not found for a missing file', async () => {
  const shot = { path: 'C:\\Pics\\a.png', day: '2026-12-06' };
  const ok = await render(page, { shot, label: 'Before', src: 'data:image/png;base64,AAAA', drop() {} }, 'ShotTile');
  assert.match(ok, /<img src="data:image\/png;base64,AAAA" alt="Before screenshot"\/>/);
  assert.match(ok, /Before · 6 Dec 2026/);
  assert.match(ok, /class="icon-btn badge" aria-label="Remove screenshot"/);
  const gone = await render(page, { shot, label: 'Now', src: null, drop() {} }, 'ShotTile');
  assert.match(gone, /Screenshot not found/);
  assert.equal(gone.includes('<img'), false);
  assert.match(gone, /Now · 6 Dec 2026/);
  const loading = await render(page, { shot, label: 'Now', src: undefined, drop() {} }, 'ShotTile');
  assert.equal(loading.includes('Screenshot not found'), false, 'no false error while the file is read');
});

test('a project with screenshots lays them out as Before and Now tiles, extra ones as small thumbnails', async () => {
  const shots = [1, 2, 3, 4].map((n) => ({ path: `C:\\Pics\\${n}.png`, day: `2026-12-0${n}` }));
  const html = await view([proj({ shots })]);
  assert.match(html, /class="hj-shots"/);
  assert.equal(count(html, /class="hj-tile"/g), 2);
  assert.equal(count(html, /class="hj-tile small"/g), 2);
  assert.match(html, /Before · 1 Dec 2026/);
  assert.match(html, /Now · 4 Dec 2026/);
  assert.equal(html.includes('No screenshots yet'), false);
  const one = await view([proj({ shots: shots.slice(0, 1) })]);
  assert.match(one, /Before · 1 Dec 2026/);
  assert.equal(one.includes('Now ·'), false);
});

test('creating a project shows the inline name form with Create and Cancel', async () => {
  const html = await view([proj()], { initialCreating: true });
  assert.match(html, /placeholder="Project name"/);
  assert.match(html, /<button class="btn primary small" type="submit" disabled="">Create<\/button>/);
  assert.match(html, /<button class="btn small" type="button">Cancel<\/button>/);
  assert.equal(count(html, /class="btn primary/g), 1, 'while the form is open, Create is the only primary button (New project is replaced by the form)');
  const empty = await view([], { initialCreating: true });
  assert.ok(classes(empty).has('widget'));
  assert.equal(classes(empty).has('empty'), false);
});

test('the New project button is disabled at 30 projects', async () => {
  const many = Array.from({ length: 30 }, (_, i) => proj({ id: `p-${i}`, name: `P${i}` }));
  const html = await view(many);
  assert.match(html, /<button class="btn primary small" disabled="">New project<\/button>/);
  assert.match(html, /30 of 30/);
});

test('add controls are disabled at their limits', async () => {
  const p = proj({ steps: Array.from({ length: 20 }, (_, i) => step(`s-${i}`)), need: Array.from({ length: 20 }, (_, i) => ({ name: `I${i}`, count: 1 })), shots: Array.from({ length: 12 }, (_, i) => ({ path: `C:\\Pics\\${i}.png`, day: '2026-12-06' })) });
  const html = await view([p]);
  assert.match(html, /<button class="btn small" disabled="">Add screenshot<\/button>/);
  assert.match(html, /<button class="btn small" type="submit" disabled="">Add step<\/button>/);
  assert.match(html, /<button class="btn small" type="submit" disabled="">Add item<\/button>/);
});
