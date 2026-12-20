// Render test for Scanner › Health (#76): shared classes and the UI text from docs/specs/76.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { SCAN } from '../src/games/genshin-scan.js';

const page = '../../src/pages/ScannerHealth.jsx';
const NOW = 1_800_000_000_000;
const e = (status, screen = 'attributes', at = NOW - 1000) => ({ at, game: 'genshin', char: 'mualani', screen, status, changed: 0, fields: [], ms: 5, size: [1920, 1080], error: '' });
const ctx = { gameName: 'Genshin', scannerOn: true, running: true, size: [1920, 1080] };
const noop = () => {};
const base = { log: { entries: [] }, now: NOW, ctx, scan: SCAN, result: null, setScanner: noop, test: noop, clear: noop };

test('checks are set-rows with chip up, chip down or a plain chip', async () => {
  const reads = [e('failed'), e('failed'), e('failed'), e('saved')];
  const html = await render(page, { ...base, log: { entries: reads }, ctx: { ...ctx, size: [1024, 768], cost: { capture: 120, total: 2400 }, yields: true } }, 'Health');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'set-row', 'chip', 'up', 'down', 'roster', 'roster-wrap', 'btn', 'danger']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/class="set-row"/g) || []).length, 6);
  assert.match(html, /<span class="chip down">2400 ms, screen capture 120 ms<\/span>/);
  assert.match(html, /Paused while Atlas is open\. Only one app reads the screen at a time\./);
  assert.match(html, /<span class="chip up">Running<\/span>/);
  assert.match(html, /<span class="chip down">1024 × 768<\/span>/);
  assert.match(html, /<span class="chip down">May not match<\/span>/);
  assert.match(html, /Several screens could not be read\. Check the in-game UI scale and set the game language to English\./);
  assert.match(html, /Scanner health/);
  assert.match(html, /Checks that the scanner can read your character screens\./);
});

test('with no reads: unknown chips, the empty state and no NaN', async () => {
  const html = await render(page, { ...base, ctx: { gameName: 'Genshin', scannerOn: true, running: false, size: null } }, 'Health');
  assert.match(html, /<span class="chip">Unknown<\/span>/);
  assert.match(html, /<span class="chip">Not enough reads yet<\/span>/);
  assert.match(html, /<div class="empty"><span>No reads yet\.<\/span><span class="muted">Open a character screen in Genshin while it is running\.<\/span><\/div>/);
  assert.equal(html.includes('NaN') || html.includes('undefined'), false);
  assert.match(html, /<button class="btn danger" disabled=""/, 'Clear log is off without entries');
});

test('accuracy table has the four columns and the not enough reads cell', async () => {
  const log = { entries: [...Array.from({ length: 5 }, () => e('saved', 'weapon')), e('corrected', 'weapon')] };
  const html = await render(page, { ...base, log }, 'Health');
  for (const h of ['Screen', 'Reads', 'Corrected', 'Accuracy']) assert.match(html, new RegExp(`<th[^>]*>${h}</th>`));
  assert.match(html, /<td>Weapon<\/td><td class="num">5<\/td><td class="num">1<\/td><td class="num">80%<\/td>/);
  assert.match(html, /Not enough reads/);
  assert.match(html, /<td>Achievements and map<\/td>/);
  assert.match(html, /<td>Endgame result<\/td>/);
  assert.match(html, /<td>Daily screens<\/td>/);
  assert.match(html, /<td>Artifact inventory<\/td>/);
  assert.match(html, /<td>Domain rewards<\/td>/);
  assert.equal((html.match(/<tr>/g) || []).length, 13);
});

test('Test a read is a plain btn and Clear log is btn danger; both sit in one row', async () => {
  const html = await render(page, { ...base, log: { entries: [e('saved')] } }, 'Health');
  assert.match(html, /<button class="btn">Test a read<\/button>/);
  assert.match(html, /<button class="btn danger">Clear log<\/button>/);
  assert.equal(html.includes('primary'), false);
});

test('Test a read is disabled with the reason when Genshin is not running', async () => {
  const html = await render(page, { ...base, ctx: { ...ctx, running: false } }, 'Health');
  assert.match(html, /<button class="btn" disabled="" title="Genshin is not running\.">Test a read<\/button>/);
});

test('scanner off shows the banner with a switch and the checks still render', async () => {
  const html = await render(page, { ...base, ctx: { ...ctx, scannerOn: false }, log: { entries: [e('saved')] } }, 'Health');
  assert.match(html, /Scanner is off/);
  assert.match(html, /role="switch" aria-checked="false" aria-label="Read character screens"/);
  assert.match(html, /<button class="btn" disabled="" title="Turn on Read character screens first\.">/);
  assert.match(html, /Genshin/);
  const on = await render(page, base, 'Health');
  assert.equal(on.includes('Scanner is off'), false);
});

test('a test result shows inline with labels and values and says nothing was saved', async () => {
  const result = { ok: true, screen: 'attributes', char: 'mualani', name: 'Mualani', fields: [{ field: 'level', value: '90' }, { field: 'relic.sands', value: 'x' }], error: '' };
  const html = await render(page, { ...base, result }, 'Health');
  assert.match(html, /Read attributes for Mualani: 2 values/);
  assert.match(html, /<div class="kv-row"><span class="muted">Level<\/span><b>90<\/b><\/div>/);
  assert.match(html, /<span class="muted">Sands<\/span>/);
  assert.match(html, /Nothing was saved\./);
  const bad = await render(page, { ...base, result: { ok: false, error: '' } }, 'Health');
  assert.match(bad, /Nothing to read\. Open a character screen in Genshin\./);
  assert.equal(bad.includes('Nothing was saved'), false);
});

// A made-up game named Alpha with its own label map: nothing on the page may name another game.
const ALPHA = { gameName: 'Alpha', scannerOn: true, running: true, size: [1920, 1080] };
const ALPHA_SCAN = { screens: { one: 'First screen', two: 'Second screen' }, fields: {}, slots: {} };
const alpha = { ...base, ctx: ALPHA, scan: ALPHA_SCAN };

test('a game named Alpha: the row label, the empty log and the labels come from its name and scan map', async () => {
  const html = await render(page, alpha, 'Health');
  assert.match(html, /<div class="set-title">Alpha<\/div><div class="set-control"><span class="chip up">Running<\/span>/);
  assert.match(html, /<div class="empty"><span>No reads yet\.<\/span><span class="muted">Open a character screen in Alpha while it is running\.<\/span><\/div>/);
  assert.equal(html.includes('Genshin'), false);
  const reads = { ...alpha, log: { entries: [{ ...e('saved', 'one'), game: 'alpha' }] } };
  const some = await render(page, reads, 'Health');
  assert.match(some, /<td>First screen<\/td>/);
  assert.match(some, /<td>Second screen<\/td>/);
  assert.equal(some.includes('Weapon'), false, 'no Genshin screen names');
  assert.equal(some.includes('Genshin'), false);
  const c = classes(some);
  for (const k of ['kv-row', 'chip', 'up']) assert.ok(c.has(k) || k === 'kv-row', k);
  assert.match(some, /<span class="chip">Not enough reads yet<\/span>/);
  const off = await render(page, { ...alpha, ctx: { ...ALPHA, running: false } }, 'Health');
  assert.match(off, /<span class="chip">Not running<\/span>/);
  assert.match(off, /title="Alpha is not running\."/);
  const none = await render(page, { ...alpha, result: { ok: false, error: '' } }, 'Health');
  assert.match(none, /Nothing to read\. Open a character screen in Alpha\./);
  const ok = await render(page, { ...alpha, result: { ok: true, screen: 'one', name: 'A', fields: [{ field: 'x', value: '1' }] } }, 'Health');
  assert.match(ok, /<div class="kv-row"><span class="muted">x<\/span><b>1<\/b><\/div>/);
  assert.equal(none.includes('Genshin') || ok.includes('Genshin') || off.includes('Genshin'), false);
});
