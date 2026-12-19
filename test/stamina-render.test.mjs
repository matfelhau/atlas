// Render-test for Stamina-widgetet på Home (spec 140): reserve-blokken, skjemaet og klassene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const hsr = games.find((g) => g.id === 'hsr');
const known = { ...hsr, stamina: { ...hsr.stamina, reserve: { name: 'Reserved Trailblaze Power', max: 2400, minutes: 18 } } };
const page = '../../src/pages/Home.jsx';
const H = 3600e3;
const view = (list, data) => render(page, { games: list, data, setStamina() {} }, 'Stamina');
const ago = (h) => Date.now() - h * H;

test('Home Stamina: Star Rail shows the reserve row with Not set and no meter or line', async () => {
  const html = await view([hsr], { hsr: { value: 100, at: ago(1) } });
  assert.match(html, /<div class="kv-row"><span>Reserved Trailblaze Power<\/span><b>Not set<\/b><\/div>/);
  assert.equal((html.match(/class="meter"/g) || []).length, 1, 'only the stamina meter');
  assert.equal((html.match(/class="stamina-sub"/g) || []).length, 1, 'only the stamina line');
});

test('Home Stamina: nothing stored at all still lists the reserve as Not set', async () => {
  const html = await view([hsr], {});
  assert.match(html, /Reserved Trailblaze Power<\/span><b>Not set<\/b>/);
  assert.doesNotMatch(html, /class="meter"/);
});

test('Home Stamina: unknown rates show the plain number and Fill time unknown, no meter', async () => {
  const html = await view([hsr], { hsr: { value: 100, at: ago(1), reserve: 1960 } });
  assert.match(html, /<span>Reserved Trailblaze Power<\/span><b>1,960<\/b>/);
  assert.match(html, /<span class="">Fill time unknown<\/span>/);
  assert.doesNotMatch(html, /1,960<span/);
  assert.equal((html.match(/class="meter"/g) || []).length, 1, 'only the stamina meter');
});

test('Home Stamina: a known cap shows value / cap, a meter and a fixed fill line, nothing red', async () => {
  const html = await view([known], { hsr: { value: 100, at: ago(1), reserve: 1000 } });
  assert.match(html, /<b>1,0\d\d<span class="muted"> \/ 2,400<\/span><\/b>/);
  assert.equal((html.match(/class="meter"/g) || []).length, 2);
  assert.match(html, /Reserve full [^<]* if you spend nothing/);
  assert.doesNotMatch(html, /class="down"/);
  assert.doesNotMatch(html, /stamina-row over/);
  const c = classes(html);
  for (const k of ['kv-row', 'meter', 'stamina-sub', 'stamina-main']) assert.ok(c.has(k), k);
});

test('Home Stamina: stamina full and reserve not full reads Full since and is not red', async () => {
  const html = await view([known], { hsr: { value: 300, at: ago(2), reserve: 100 } });
  assert.match(html, /Full since /);
  assert.doesNotMatch(html, /Overflowing/);
  assert.doesNotMatch(html, /class="down"/);
  assert.doesNotMatch(html, /stamina-row over/);
});

test('Home Stamina: reserve full gives down on the reserve line and over on the row', async () => {
  const html = await view([known], { hsr: { value: 300, at: ago(2), reserve: 2400 } });
  assert.match(html, /<span class="down">Reserve full since [^<]*<\/span>/);
  assert.match(html, /stamina-row over/);
  assert.match(html, /<span class="down">Overflowing since /);
});

test('Home Stamina: no countdown, plus sign or dash inside the reserve texts', async () => {
  const html = await view([known], { hsr: { value: 100, at: ago(1), reserve: 1000 } });
  const line = html.match(/Reserve full [^<]*/)[0];
  assert.doesNotMatch(line, /[+–—]|\bin \d|\d+ ?h\b/);
});

test('Home Stamina: Genshin has no reserve markup and no reserve input', async () => {
  const html = await view([genshin], { genshin: { value: 100, at: ago(1) } });
  assert.doesNotMatch(html, /Reserve/);
  assert.equal((html.match(/class="kv-row"/g) || []).length, 0);
  assert.equal((html.match(/class="meter"/g) || []).length, 1);
});

test('Home Stamina: no primary buttons and the widget head is unchanged', async () => {
  const html = await view([hsr, genshin], { hsr: { value: 100, at: ago(1), reserve: 5 } });
  assert.doesNotMatch(html, /primary/);
  assert.match(html, /Stamina<span class="w-note">Enter the value you last saw in game<\/span>/);
  assert.match(html, /class="btn">Edit<\/button>/);
  assert.match(html, /class="btn">Set<\/button>/);
});

const fields = (g, form = { value: '', clock: '10:00', reserve: '' }) => render(page, { g, form, setForm() {} }, 'StaminaFields');

test('Home Stamina form: Star Rail has three inputs, Genshin two', async () => {
  const hs = await fields(hsr);
  assert.equal((hs.match(/<input/g) || []).length, 3);
  assert.ok(hs.indexOf('Trailblaze Power now') < hs.indexOf('Reserved Trailblaze Power now'));
  assert.ok(hs.indexOf('Reserved Trailblaze Power now') < hs.indexOf('type="time"'));
  assert.match(hs, /aria-label="Reserved Trailblaze Power now"/);
  assert.equal((await fields(genshin)).match(/<input/g).length, 2);
});

test('Home Stamina form: placeholder is Reserve while the cap is unknown, 0–max once known', async () => {
  assert.match(await fields(hsr), /placeholder="Reserve"/);
  assert.match(await fields(known), /placeholder="0–2400"/);
  assert.match(await fields(known), /max="2400"/);
  assert.match(await fields(hsr), /max="100000"/);
});

// Codex on #348: the demo must show 214 / 300 at any time of the hour, so the test fakes the clock and renders the finished view.
test('Home Stamina with demo data shows Trailblaze Power 214 of 300 and reserve 1,960 at any time of the hour', async () => {
  const demo = require('../electron/demo.cjs');
  const realNow = Date.now;
  try {
    for (const at of ['2026-12-19T12:00:00', '2026-12-19T12:30:00', '2026-12-19T12:59:59', '2026-12-19T23:59:00']) {
      const t = new Date(at).getTime();
      Date.now = () => t;
      const html = await render(page, { games: [hsr], data: { hsr: demo.staminaFor('hsr', t) }, demo: ['hsr'], setStamina() {} }, 'Stamina');
      assert.match(html, /<b>214<span class="muted"> \/ 300<\/span><\/b>/, at);
      assert.match(html, /<b>1,960<\/b>/, at);
    }
  } finally { Date.now = realNow; }
});

test('Home Stamina: a 9999 reserve uses the shared thousands format (9,999)', async () => {
  const html = await view([hsr], { hsr: { value: 100, at: ago(1), reserve: 9999 } });
  assert.match(html, /<span>Reserved Trailblaze Power<\/span><b>9,999<\/b>/);
  assert.doesNotMatch(html, /9999/);
});

test('Home Stamina: a stored 9999 current value reads 9,999 / 300 and never 9999 (spec 140)', async () => {
  const html = await view([hsr], { hsr: { value: 9999, at: ago(1) } });
  assert.match(html, /<b>9,999<span class="muted"> \/ 300<\/span><\/b>/);
  assert.doesNotMatch(html, /9999/);
});
