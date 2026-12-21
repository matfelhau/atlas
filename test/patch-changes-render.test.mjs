// Render-test for Patch changes (#98): delte klasser og tekster fra docs/specs/98.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const page = '../../src/pages/PatchChanges.jsx';
const now = Date.parse('2026-12-18T12:00:00Z');
const SRC = 'https://www.hoyolab.com/article/1';
const characters = [{ id: 'furina', name: 'Furina' }, { id: 'nahida', name: 'Nahida' }, { id: 'xiangling', name: 'Xiangling' }];
const file = (changes, checked = true) => ({ updated: '2026-12-18', versions: { [newest()]: { checked, source: SRC, changes } } });
const newest = () => '7.3';
const g = { ...genshin, patches: { known: [['7.2', '2026-10-01'], ['7.3', '2026-12-01']] } };
const mod = (patchChanges) => ({ characters, patchChanges, label: (n) => n });
const props = (patchChanges, extra = {}) => ({ game: g, mod: mod(patchChanges), owned: ['furina', 'nahida'], now, ...extra });
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the list uses the shared classes and a roster table', async () => {
  const html = await render(page, props(file([{ char: 'furina', kind: 'adjustment', text: 'Adjusted a thing.' }, { char: 'nahida', kind: 'fix', text: 'Fixed a thing.' }])));
  const c = classes(html);
  for (const k of ['chip', 'kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'text-btn', 'roster-wrap', 'roster', 'roster-name', 'roster-ico']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<span class="chip strong">Adjustment<\/span>/);
  assert.match(html, /<span class="chip">Fix<\/span>/);
  assert.equal(c.has('up') || c.has('down'), false, 'no judging colours');
  assert.match(html, /Checked 18 Dec 2026/);
  assert.match(html, /Official notes/);
  assert.match(html, /Adjusted a thing\./);
  assert.match(text(html), /Changes for your roster/);
  assert.match(text(html), /Characters touched/);
  assert.equal(/[+▲]/.test(text(html)), false, 'no plus or triangle');
});

test('selected chips have on, newest version first', async () => {
  const html = await render(page, props(file([])));
  assert.match(html, /<button class="chip on">7\.3<\/button><button class="chip">7\.2<\/button>/);
  assert.match(html, /<button class="chip on">Your roster<\/button><button class="chip">Everyone<\/button>/);
  const all = await render(page, props(file([]), { scope: 'all', version: '7.2' }));
  assert.match(all, /<button class="chip on">Everyone<\/button>/);
  assert.match(all, /<button class="chip on">7\.2<\/button>/);
});

test('shipped empty file: Unknown in .muted, no rows', async () => {
  const html = await render(page, props({ updated: null, versions: {} }));
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Changes for your roster<\/div>/);
  assert.match(html, /<div class="label">Characters touched<\/div>/);
  assert.match(html, /The notes for version 7\.3 are not checked yet\./);
  assert.match(html, /<div class="kv-row">Unknown<\/div>/);
  assert.equal(classes(html).has('roster'), false);
  assert.equal(html.includes('No character changes'), false);
  assert.equal(html.includes('Checked '), false);
});

test('none and none owned texts', async () => {
  const none = await render(page, props(file([])));
  assert.match(none, /No character changes in version 7\.3\./);
  const other = await render(page, props(file([{ char: 'xiangling', kind: 'fix', text: 'a' }, { char: 'xiangling', kind: 'adjustment', text: 'b' }])));
  assert.match(other, /Nothing changed for your roster in version 7\.3\./);
  assert.match(other, /2 changes for characters you do not own\./);
  assert.match(other, /<div class="kv-row muted">/);
  assert.equal(classes(other).has('roster'), false);
});

test('scope Everyone lists characters you do not own', async () => {
  const d = file([{ char: 'furina', kind: 'fix', text: 'a' }, { char: 'xiangling', kind: 'fix', text: 'b' }]);
  assert.equal((await render(page, props(d))).match(/<tr/g).length, 1);
  assert.equal((await render(page, props(d, { scope: 'all' }))).match(/<tr/g).length, 2);
});

test('empty roster shows .empty with one Open roster button', async () => {
  const html = await render(page, props(file([]), { owned: [] }));
  assert.match(html, /<div class="empty"><span>No characters marked as owned\.<\/span><span class="muted">Mark your characters to see what changed for them\.<\/span><span><a class="btn" href="#\/game\/genshin\/characters\/roster">Open roster<\/a><\/span><\/div>/);
  assert.equal((html.match(/class="btn/g) || []).length, 1);
  assert.equal(html.includes('primary'), false);
});

test('demo rows only fill a version that is not checked', async () => {
  const demoRows = [{ char: 'furina', kind: 'adjustment', text: 'Sample change. Demo data, not from the patch notes.' }, { char: 'nahida', kind: 'fix', text: 'Sample change. Demo data, not from the patch notes.' }];
  const html = await render(page, props({ updated: null, versions: {} }, { demoRows }));
  assert.equal((html.match(/<tr/g) || []).length, 2);
  assert.equal(html.includes('are not checked yet'), false);
  const real = await render(page, props(file([]), { demoRows }));
  assert.match(real, /No character changes in version 7\.3\./);
  assert.equal(real.includes('Sample change'), false);
});
