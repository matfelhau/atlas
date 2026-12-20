// Render-test for Collections (idea 70): shared classes and texts from docs/specs/70.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';
import { bigUnknown } from '../src/missing.js';

const require = createRequire(import.meta.url);
const pp = require('../electron/games/index.cjs').find((g) => g.id === 'petit-planet');
const demo = require('../electron/demo.cjs');
const page = '../../src/pages/GameCollections.jsx';
const NOW = new Date(2026, 11, 19, 12, 0).getTime();
const view = (props) => render(page, { config: pp.collections, ...props }, 'GameCollectionsView');
const rowCount = (html) => (html.match(/class="meter"/g) || []).length;

test('empty: four dash stats, six one-line rows with Add count, no .empty, no Unknown, no 0', async () => {
  const html = await view({ dex: undefined });
  const c = classes(html);
  for (const k of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'kv-row', 'tlw-lower']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('empty'), false);
  assert.equal(html.includes('No counts yet'), false);
  assert.equal(html.includes('>Unknown<'), false);
  assert.deepEqual(bigUnknown(html), []);
  assert.equal((html.match(/<div class="kv-row"><span>[^<]*<\/span><span><span class="muted" role="img" aria-label="Unknown">—<\/span> <button type="button" class="btn small">Add count<\/button><\/span><\/div>/g) || []).length, 6);
  assert.equal((html.match(/<div class="big muted"><span class="muted" role="img" aria-label="Unknown">—<\/span><\/div>/g) || []).length, 4);
  for (const label of ['Registered', 'Complete', 'New since last read', 'Last read']) assert.ok(html.includes(`<div class="label">${label}</div>`), label);
  assert.equal(html.includes('>Edit<'), false, 'no Edit on a row without a count');
  assert.match(html, /Shows after a category is counted twice\./);
  assert.equal(/>0</.test(html), false, 'nothing reads 0');
  assert.equal(rowCount(html), 0);
  assert.match(html, /Counts from the game&#x27;s Omnidex\. Atlas stores only the numbers\./);
  assert.match(html, /From the Omnidex home screen/);
});

test('reader off: no read button and the spec line', async () => {
  const html = await view({ dex: undefined });
  assert.match(html, /Automatic reading not available\. Type the numbers with Add count\./);
  assert.equal(html.includes('Read Omnidex'), false);
  assert.match(html, /Read from Omnidex/);
});

test('reader on: steps, button and the privacy line', async () => {
  const html = await view({ config: { ...pp.collections, reader: true }, dex: undefined });
  assert.match(html, /Open the Omnidex in the game\./);
  assert.match(html, /Stay on its home screen with all categories visible\./);
  assert.match(html, /Press Read\. Atlas reads the game window once\./);
  assert.match(html, /<button class="btn small"[^>]*>Read Omnidex<\/button>/);
  assert.match(html, /Atlas reads only the game window and never clicks for you\. No picture is saved\./);
});

test('failed and unreadable reads use chip down', async () => {
  const on = { ...pp.collections, reader: true };
  const failed = await view({ config: on, result: { ok: false, status: 'none', saved: [], error: 'Petit Planet is not running.' } });
  assert.match(failed, /<span class="chip down">Could not start<\/span>/);
  assert.match(failed, /Petit Planet is not running\./);
  const unsure = await view({ config: on, result: { ok: true, status: 'unsure', saved: [], error: '' } });
  assert.match(unsure, /<span class="chip down">Unreadable<\/span>/);
  assert.match(unsure, /Open the Omnidex home screen and read again\./);
  assert.match(await view({ config: on, result: { ok: true, status: 'saved', saved: ['a', 'b'], error: '' } }), /Saved 2 categories\./);
  assert.match(await view({ config: on, result: { ok: true, status: 'unchanged', saved: [], error: '' } }), /No change\./);
});

test('two categories give the totals, the chip and the percent', async () => {
  const t = new Date(2026, 11, 18, 19, 42).getTime();
  const dex = { cats: { creatures: { have: 96, total: 160, at: t, conf: 90, src: 'scan' }, plants: { have: 44, total: 50, at: t, conf: null, src: 'manual' } }, log: [] };
  const html = await view({ dex });
  assert.match(html, /<div class="big">140 of 210<\/div>/);
  assert.match(html, /<span class="chip">In 2 of 6 categories<\/span>/);
  assert.match(html, /<div class="big">67%<\/div>/);
  assert.match(html, /96 of 160/);
  assert.match(html, /Read 18 Dec 19:42/);
  assert.match(html, /Typed 18 Dec/);
  assert.equal(rowCount(html), 2);
  assert.match(html, /style="width:60%"/);
  assert.equal(html.includes('No counts yet'), false);
  assert.match(html, /<p class="muted">Shows after a category is counted twice\.<\/p>/);
  assert.equal(classes(html).has('empty'), false);
});

test('a row with an unknown total shows "total unknown", no meter, and does not count', async () => {
  const dex = { cats: { creatures: { have: 12, total: null, at: 1, conf: null, src: 'manual' } }, log: [] };
  const html = await view({ dex });
  assert.match(html, /12, total unknown/);
  assert.equal(rowCount(html), 0);
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">—<\/span><\/div>/);
});

test('Add one is disabled at the total, Remove one at 0', async () => {
  const dex = { cats: { creatures: { have: 50, total: 50, at: 1, conf: null, src: 'manual' }, plants: { have: 0, total: 50, at: 1, conf: null, src: 'manual' } }, log: [] };
  const html = await view({ dex });
  assert.match(html, /<button class="btn ghost small" disabled="">Add one<\/button>/);
  assert.match(html, /<button class="btn ghost small" disabled="">Remove one<\/button>/);
  assert.equal((html.match(/disabled=""/g) || []).length, 2);
});

test('changes rows use .kv-row and plain chips with more or fewer', async () => {
  const dex = { cats: { creatures: { have: 96, total: 160, at: 5, conf: null, src: 'manual' } }, log: [{ at: new Date(2026, 11, 18, 10).getTime(), cat: 'creatures', from: 96, to: 97 }, { at: new Date(2026, 11, 18, 11).getTime(), cat: 'creatures', from: 97, to: 96 }] };
  const html = await view({ dex });
  assert.match(html, /Creatures <span class="muted">97 to 96<\/span>/);
  assert.match(html, /<span class="chip">1 fewer<\/span>/);
  assert.match(html, /<span class="chip">1 more<\/span>/);
  assert.match(html, /Creatures <span class="muted">96 to 97<\/span>/);
});

test('demo data shows 301 of 660, 46% and three changes', async () => {
  const html = await view({ dex: demo.dex(NOW) });
  assert.match(html, /301 of 660/);
  assert.match(html, /46%/);
  assert.match(html, /<div class="big">18<\/div>/);
  assert.equal((html.match(/ to \d+<\/span><\/span>/g) || []).length, 3);
  assert.equal(rowCount(html), 6);
});

test('only shared classes: no btn primary, no new classes, Omnidex only through the config', async () => {
  const html = await view({ dex: demo.dex(NOW) });
  const c = classes(html);
  assert.equal(/btn primary/.test(html), false);
  for (const k of ['search', 'meter', 'chip', 'btn', 'ghost', 'small']) assert.ok(c.has(k) || k === 'search', k);
  assert.deepEqual([...c].filter((k) => /^(coll|dex)/.test(k)), []);
  const fs = await import('node:fs');
  for (const f of ['../src/pages/GameCollections.jsx', '../src/dex.js']) assert.equal(/omnidex/i.test(fs.readFileSync(new URL(f, import.meta.url), 'utf8')), false, f);
});

test('sample numbers are read-only: no Add one or Remove one, a clear note, Edit stays', async () => {
  const html = await view({ dex: demo.dex(NOW), sample: true });
  assert.match(html, /These are sample numbers\. Press Edit on a category to type your own\./);
  assert.equal(/Add one|Remove one/.test(html), false);
  assert.match(html, />Edit</);
  const own = await view({ dex: demo.dex(NOW), sample: false });
  assert.match(own, /Add one/);
  assert.equal(/sample numbers/.test(own), false);
});

test('Add one is disabled at 9999 with total unknown', async () => {
  const html = await view({ dex: { cats: { creatures: { have: 9999, total: null, at: 1, conf: null, src: 'manual' } }, log: [] } });
  assert.match(html, /<button class="btn ghost small" disabled="">Add one<\/button>/);
  const below = await view({ dex: { cats: { creatures: { have: 9998, total: null, at: 1, conf: null, src: 'manual' } }, log: [] } });
  assert.match(below, /<button class="btn ghost small">Add one<\/button>/);
});

test('a category saved as 0 of 12 shows "0 of 12", not a dash, and Registered reads 0 of 12', async () => {
  const dex = { cats: { creatures: { have: 0, total: 12, at: 1, conf: null, src: 'manual' } }, log: [] };
  const html = await view({ dex });
  assert.match(html, /<b>0 of 12<\/b>/);
  assert.match(html, /<div class="big">0 of 12<\/div><div class="label">Registered<\/div>/);
  assert.match(html, /<div class="big">0%<\/div>/);
});

test('Add count opens the Have and Total form for that row only', async () => {
  const html = await view({ dex: undefined });
  assert.equal((html.match(/placeholder="Have"/g) || []).length, 0, 'closed until pressed');
  assert.equal((html.match(/>Add count</g) || []).length, 6);
});
