// Render-test for Find installed games (spec 68): delte klasser og tekster.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const builtIn = require('../electron/games/index.cjs');
const demo = require('../electron/demo.cjs');
const page = '../../src/pages/ImportInstalled.jsx';
const yours = '../../src/pages/YourGames.jsx';
const state = { games: builtIn, customGames: [] };
const count = (html, re) => (html.match(re) || []).length;

test('filled panel: widget, head, note, ghost small scan button, seg, chips, toggles, one primary button', async () => {
  const html = await render(page, { state, initial: { scan: demo.INSTALLED } });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'seg', 'small', 'chip', 'toggle', 'roster-wrap', 'roster', 'btn', 'ghost']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Installed games/);
  assert.match(html, /<span class="w-note">Found on this PC<\/span>/);
  assert.match(html, /<button class="btn ghost small"[^>]*>Scan again<\/button>/);
  assert.match(html, /Atlas reads launcher library files on this PC\. It never reads your account, the network or game memory\./);
  assert.equal(count(html, /btn primary/g), 1);
  assert.match(html, /<button class="btn primary"[^>]*>Add 4 games<\/button>/);
  assert.match(html, /<button class="btn">Close<\/button>/);
  for (const t of ['All 6', 'Steam 4', 'Epic 1', 'HoYoPlay 1']) assert.match(html, new RegExp(t));
  assert.equal(count(html, /<th[ >]/g), 5);
  for (const t of ['Game', 'Source', 'Process', 'Template']) assert.match(html, new RegExp(`<th>${t}</th>`));
  for (const t of ['Gacha game', 'Life-sim', 'Play time only']) assert.match(html, new RegExp(t));
  assert.match(html, /D:\\SteamLibrary/);
  assert.equal(/undefined|NaN/.test(html), false);
});
test('a row with two candidates shows a select.btn with both names', async () => {
  const html = await render(page, { state, initial: { scan: demo.INSTALLED } });
  assert.match(html, /<select class="btn" aria-label="Process for Hearthgrove Valley"[^>]*><option value="Hearthgrove\.exe" selected="">Hearthgrove\.exe<\/option><option value="HearthgroveVR\.exe">HearthgroveVR\.exe<\/option>/);
});
test('a known row is .faded, says Already in Atlas, and has no tick', async () => {
  const html = await render(page, { state, initial: { scan: demo.INSTALLED } });
  const row = html.split('<tr').find((r) => r.includes('Genshin Impact'));
  assert.match(row, /class="faded"/);
  assert.match(row, /<span class="chip">Already in Atlas<\/span>/);
  assert.equal(row.includes('toggle'), false);
  assert.equal(count(html, /Already in Atlas/g), 1);
});
test('an unknown process shows chip down, an input with a placeholder, and starts unticked', async () => {
  const html = await render(page, { state, initial: { scan: demo.INSTALLED } });
  const row = html.split('<tr').find((r) => r.includes('Steam Voyager Demo'));
  assert.match(row, /<span class="chip down">Process unknown<\/span>/);
  assert.match(row, /class="search"[^>]*placeholder="Game\.exe"/);
  assert.match(row, /aria-checked="false"[^>]*disabled=""|disabled=""[^>]*aria-checked="false"/);
  assert.equal(count(html, /class="toggle on"/g), 4);
});
test('source filter limits the rows', async () => {
  const html = await render(page, { state, initial: { scan: demo.INSTALLED, source: 'epic' } });
  assert.match(html, /Lantern Harbor/);
  assert.equal(html.includes('Night Spire'), false);
});
test('empty state: .empty, hint and one Add game by hand button, no primary', async () => {
  const html = await render(page, { state, initial: { scan: { found: [], sources: [], partial: false } } });
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.match(html, /No installed games found\./);
  assert.match(html, /Atlas looks in Steam, Epic and HoYoPlay folders\./);
  assert.match(html, /<button class="btn">Add game by hand<\/button>/);
  assert.equal(c.has('primary'), false);
  assert.equal(c.has('seg'), false);
});
test('scanning: only the muted line and no list', async () => {
  const html = await render(page, { state, initial: { scan: null } });
  // utan initial.scan starter skanningen i en effekt (kjøres ikke ved server-rendering)
  assert.match(html, /Looking for games\./);
  assert.equal(html.includes('roster'), false);
});
test('partial line shows only when partial is true', async () => {
  const yes = await render(page, { state, initial: { scan: { ...demo.INSTALLED, partial: true } } });
  assert.match(yes, /The list may be incomplete\. Some folders were too large to read\./);
  const no = await render(page, { state, initial: { scan: demo.INSTALLED } });
  assert.equal(no.includes('may be incomplete'), false);
});
test('result line', async () => {
  const html = await render(page, { state, initial: { scan: demo.INSTALLED, result: { added: ['u-a', 'u-b'], skipped: [{ key: 'f4', error: 'process' }] } } });
  assert.match(html, /Added 2 games\. 1 could not be added\./);
});
test('at 50 games the limit line shows and Add is disabled', async () => {
  const many = { games: builtIn, customGames: Array.from({ length: 50 }, (_, i) => ({ id: `u-${i}` })) };
  const html = await render(page, { state: many, initial: { scan: demo.INSTALLED } });
  assert.match(html, /You have 50 games\. Remove one to add another\./);
  assert.match(html, /<button class="btn primary" disabled="">/);
});
test('Your games: Find installed games is a small button, the panel sits below the list, Add game is disabled meanwhile', async () => {
  const closed = await render(yours, { state });
  assert.match(closed, /<button class="btn small">Find installed games<\/button>/);
  assert.equal(closed.includes('Installed games'), false);
  const open = await render(yours, { state, initialImport: { scan: demo.INSTALLED } });
  assert.ok(open.indexOf('Your games') < open.indexOf('Installed games'));
  assert.match(open, /<button class="btn small" disabled="">Add game<\/button>/);
  assert.equal(count(open, /btn primary/g), 1);
});
test('only rows main reported as added turn into Already in Atlas', async () => {
  const ready = demo.INSTALLED.found.filter((r) => !r.knownId);
  const html = await render(page, { state, initial: { scan: demo.INSTALLED, added: [ready[0].key] } });
  const known = demo.INSTALLED.found.filter((r) => r.knownId).length;
  assert.equal(count(html, /Already in Atlas/g), known + 1);
});
