// Render test for Exploration (#71): shared classes only, labels from the game config.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Exploration.jsx';
const config = { area: 'District', areas: 'Districts', reader: false, kinds: [{ id: 'chests', label: 'Chests' }, { id: 'landmarks', label: 'Landmarks' }, { id: 'stories', label: 'Side stories' }] };
const c = (done, total) => ({ done, total });
const row = (name, counts) => [name.toLowerCase().replace(/ /g, '-'), { name, counts, at: Date.UTC(2026, 11, 4, 12), src: 'manual' }];
const progress = {
  areas: Object.fromEntries([
    row('Harbor Quarter', { chests: c(31, 40), landmarks: c(8, 12), stories: c(3, 7) }),
    row('Central Plaza', { chests: c(24, 24), landmarks: c(9, 9), stories: c(6, 6) }),
    row('Wharf', { chests: c(5, null) }),
    row('New Place', {}),
  ]),
  areaLog: [{ day: '2026-12-04', done: 100 }, { day: '2026-12-18', done: 120 }],
};
const view = (p) => render(page, { progress: p, config, save() {} }, 'ExplorationView');

test('shows the stats, the table and Nearly done with the shared classes', async () => {
  const html = await view(progress);
  const cls = classes(html);
  for (const k of ['kpis', 'statbar', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'meter', 'chip', 'kv-row', 'btn', 'small', 'ghost', 'roster']) assert.ok(cls.has(k), `uses .${k}`);
  assert.equal(cls.has('primary'), false, 'no primary button');
  assert.match(html, /<span class="w-note">Counts are typed by you<\/span>/);
  assert.match(html, /Your own counts per district\. Atlas does not know the game’s totals\./);
  assert.match(html, /Districts started/);
  assert.match(html, /<span class="chip up">Finished<\/span>/);
  assert.match(html, /31 of 40/);
  assert.match(html, /5, total unknown/);
  assert.match(html, /Add district/);
  assert.match(html, /<th>Side stories<\/th>/);
  assert.match(html, /Nearly done/);
  assert.match(html, /<span class="chip">\d+ left<\/span>/);
});

test('missing counts and totals read Unknown, never 0, and have no meter', async () => {
  const html = await view({ areas: Object.fromEntries([row('New Place', {})]) });
  assert.equal((html.match(/<span class="muted">Unknown<\/span>/g) || []).length, 4, 'three kinds and Done');
  assert.doesNotMatch(html, /<td>0<\/td>|>0%</);
  assert.equal(classes(html).has('meter'), false);
  assert.match(html, /<div class="big">Unknown<\/div>/);
  assert.match(html, /Nothing close to done yet/);
  assert.match(html, /Counters with a total show here\./);
});

test('no districts gives the empty state with one button and no stats', async () => {
  const html = await view(undefined);
  const cls = classes(html);
  assert.match(html, /No districts yet/);
  assert.match(html, /Add one by name, then type what you have found\./);
  assert.equal((html.match(/<button/g) || []).length, 1);
  assert.equal(cls.has('kpis'), false);
  assert.equal(cls.has('primary'), false);
  assert.ok(cls.has('empty'));
});

test('labels come from the config', async () => {
  const html = await render(page, { progress: undefined, config: { ...config, area: 'Region', areas: 'Regions' }, save() {} }, 'ExplorationView');
  assert.match(html, /No regions yet/);
  assert.match(html, /Add region/);
  assert.doesNotMatch(html, /District/);
});

test('demo districts are read-only: note shown, no Edit, Add disabled', async () => {
  const html = await render(page, { progress, config, save() {}, demo: true }, 'ExplorationView');
  assert.match(html, /sample districts\. They are read-only and never saved/);
  assert.equal(/>Edit</.test(html), false, 'no Edit button on sample rows');
  assert.match(html, /<button class="btn small" disabled=""[^>]*>Add district<\/button>/);
  assert.match(html, />Remove</, 'removing a sample district stays possible in memory');
  assert.match(await view(progress), />Edit</, 'real districts can be edited');
});

test('a district named Add does not open the editor or the create form (separate state)', async () => {
  const html = await view({ areas: Object.fromEntries([row('Add', { chests: c(1, 2) })]) });
  assert.equal(/<form/.test(html), false, 'no form until a button is pressed');
  const src = (await import('node:fs')).readFileSync(new URL('../src/pages/Exploration.jsx', import.meta.url), 'utf8');
  assert.equal(/setEdit\('add'\)|edit === 'add'|edit !== 'add'/.test(src), false, 'create form must not share the edit slug state');
});

test('a partly known district never shows a bare 100% Explored or 0 Left to find', async () => {
  const html = await view({ areas: Object.fromEntries([row('Harbor', { chests: c(2, 2), stories: c(4, null) })]) });
  assert.match(html, /<div class="big">100%<\/div><div class="label">Explored, known totals only<\/div>/);
  assert.match(html, /<div class="label">Left to find, known totals only<\/div>/);
  assert.doesNotMatch(html, /<div class="label">Explored<\/div>|<div class="label">Left to find<\/div>/);
  assert.match(html, /2 of 2 with a known total/);
  assert.match(html, /4 found without a known total/);
  assert.doesNotMatch(html, /tracked/);
  const full = await view({ areas: Object.fromEntries([row('Plaza', { chests: c(2, 2), landmarks: c(1, 1), stories: c(3, 3) })]) });
  assert.match(full, /<div class="label">Explored<\/div>/);
  assert.doesNotMatch(full, /without a known total/);
});

test('demo mode with every sample district removed keeps Add disabled and the note', async () => {
  const html = await render(page, { progress: { areas: {} }, config, save() {}, demo: true }, 'ExplorationView');
  assert.match(html, /sample districts\. They are read-only and never saved/);
  assert.match(html, /<button class="btn" disabled=""[^>]*>Add district<\/button>/);
  assert.doesNotMatch(html, /<button class="btn"( title="[^"]*")?>Add district/);
});
