// Render test for Scanner › Health (#76): shared classes and the UI text from docs/specs/76.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/ScannerHealth.jsx';
const NOW = 1_800_000_000_000;
const e = (status, screen = 'attributes', at = NOW - 1000) => ({ at, char: 'mualani', screen, status, changed: 0, fields: [], ms: 5, size: [1920, 1080], error: '' });
const ctx = { scannerOn: true, running: true, size: [1920, 1080] };
const noop = () => {};
const base = { log: { entries: [] }, now: NOW, ctx, result: null, setScanner: noop, test: noop, clear: noop };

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
  const html = await render(page, { ...base, ctx: { scannerOn: true, running: false, size: null } }, 'Health');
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
  assert.match(html, /<td>Artifact inventory<\/td>/);
  assert.match(html, /<td>Domain rewards<\/td>/);
  assert.equal((html.match(/<tr>/g) || []).length, 11);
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
