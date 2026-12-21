// Render-test for the stamina strip on Home (spec 220, reserve line from spec 140): classes, texts and the form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const hsr = games.find((g) => g.id === 'hsr');
const known = { ...hsr, stamina: { ...hsr.stamina, reserve: { name: 'Reserved Trailblaze Power', max: 2400, minutes: 18 } } };
const page = '../../src/StaminaStrip.jsx';
const H = 3600e3;
const ago = (h) => Date.now() - h * H;
const view = (list, stamina, extra = {}) => render(page, { state: { games: list, stamina, ...extra }, setStamina() {} });
const count = (html, re) => (html.match(re) || []).length;

test('strip: one section.widget.stamina-row per game, no w-head, Edit and Set are btn small', async () => {
  const html = await view([genshin, hsr], { genshin: { value: 100, at: ago(1) } });
  assert.match(html, /<div class="stamina-strip">/);
  assert.equal(count(html, /<section class="widget stamina-row/g), 2);
  assert.doesNotMatch(html, /w-head/);
  assert.match(html, /<button class="btn small">Edit<\/button>/);
  assert.match(html, /<button class="btn small">Set<\/button>/);
  const c = classes(html);
  for (const k of ['thumb', 'stamina-main', 'stamina-top', 'stamina-name', 'meter', 'stamina-sub']) assert.ok(c.has(k), k);
});

test('strip: a card with a number shows value / cap, a meter and Last seen', async (t) => {
  // Midt på dagen: en time før kl. 00–01 er «Yesterday», ikke «Today».
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  t.mock.timers.enable({ apis: ['Date'], now: noon });
  const html = await view([genshin], { genshin: { value: 100, at: ago(1) } });
  assert.match(html, /<b>10\d<span class="muted"> \/ 200<\/span><\/b>/);
  assert.equal(count(html, /class="meter"/g), 1);
  assert.match(html, /<span class="muted">Last seen Today \d\d:\d\d<\/span><span class="">Full at /);
});

test('strip: a card with nothing stored shows a muted dash and Not recorded, no meter and no digit in the top line', async () => {
  const html = await view([genshin], {});
  assert.doesNotMatch(html, /class="meter"/);
  assert.match(html, /<span class="muted" role="img" aria-label="Unknown">—<\/span>/);
  assert.match(html, /<span class="muted">Not recorded<\/span>/);
  assert.match(html, />Set<\/button>/);
  assert.doesNotMatch(html, /Not read\b/);
  const top = html.match(/<div class="stamina-top">.*?<\/div>/)[0];
  assert.doesNotMatch(top.replace(/<[^>]*>/g, ''), /\d/);
});

test('strip: a stored 0 reads 0 / cap and Last seen, not the empty card', async () => {
  const html = await view([genshin], { genshin: { value: 0, at: ago(0) } });
  assert.match(html, /<b>0<span class="muted"> \/ 200<\/span><\/b>/);
  assert.match(html, /Last seen/);
  assert.doesNotMatch(html, /Not recorded/);
});

test('strip: Star Rail without a typed reserve reads Reserve not read, Genshin has no reserve line', async () => {
  const html = await view([hsr, genshin], { hsr: { value: 100, at: ago(1) }, genshin: { value: 100, at: ago(1) } });
  assert.match(html, /<span>Reserve not read<\/span>/);
  assert.equal(count(html, /Reserve/g), 1);
  assert.equal(count(html, /class="kv-row"/g), 0);
  assert.equal(count(html, /class="meter"/g), 2, 'one stamina meter per card, no reserve meter');
});

test('strip: a card that says nothing is stored still has the reserve line', async () => {
  assert.match(await view([hsr], {}), /<span>Reserve not read<\/span>/);
});

test('strip: unknown rates show the plain reserve and Fill time unknown', async () => {
  const html = await view([hsr], { hsr: { value: 100, at: ago(1), reserve: 1960 } });
  assert.match(html, /<span>Reserve 1,960<\/span><span class="">Fill time unknown<\/span>/);
});

test('strip: a known cap shows Reserve value / cap and Full {time}, nothing red', async () => {
  const html = await view([known], { hsr: { value: 100, at: ago(1), reserve: 1000 } });
  assert.match(html, /<span>Reserve 1,0\d\d \/ 2,400<\/span><span class="">Full /);
  assert.equal(count(html, /class="meter"/g), 1);
  assert.doesNotMatch(html, /class="down"/);
  assert.doesNotMatch(html, /stamina-row over/);
});

test('strip: stamina full and reserve growing reads Full since and is not red', async () => {
  const html = await view([known], { hsr: { value: 300, at: ago(2), reserve: 100 } });
  assert.match(html, /Full since /);
  assert.doesNotMatch(html, /Overflowing/);
  assert.doesNotMatch(html, /class="down"/);
  assert.doesNotMatch(html, /stamina-row over/);
});

test('strip: reserve at the cap gives down on the reserve line, over and down on the lost stamina', async () => {
  const html = await view([known], { hsr: { value: 300, at: ago(2), reserve: 2400 } });
  assert.match(html, /<span class="down">Full since [^<]*<\/span>/);
  assert.match(html, /stamina-row over/);
  assert.match(html, /<span class="down">Overflowing since /);
});

test('strip: no countdown, plus sign or dash inside a sentence', async () => {
  const html = await view([known, genshin], { hsr: { value: 100, at: ago(1), reserve: 1000 }, genshin: { value: 100, at: ago(1) } });
  const text = html.replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /[+–]|\bin \d|\d+ ?h\b/);
  assert.doesNotMatch(html, /primary/);
});

test('strip: a shelf-hidden game and a game without stamina are not rendered, and no games gives nothing', async () => {
  assert.equal(await view([], {}), '');
  assert.equal(await view([{ id: 'x', name: 'X' }], {}), '');
  assert.equal(await view([genshin], {}, { shelf: { genshin: { status: 'dropped', at: 1 } } }), '');
});

// View with the form open.
const fields = (g, form = { value: '', clock: '10:00', reserve: '' }) => render(page, { g, form, setForm() {} }, 'StaminaFields');
const open = (cards, extra = {}) => render(page, { cards, edit: cards[0].game.id, form: { value: '', clock: '10:00', reserve: '' }, ok: true, hasEntry: true, ...extra }, 'StaminaStripView');
const card = (game, over = {}) => ({ game, name: game.stamina.name, set: true, current: '100', max: '200', pct: 50, lost: false, text: 'Full at Today 21:40', seen: 'Last seen Today 10:00', reserve: null, ...over });

test('strip form: Save is btn primary small, Cancel btn ghost small, the card hides its meter and lines', async () => {
  const html = await open([card(genshin)]);
  assert.match(html, /<button class="btn primary small" type="submit">Save<\/button>/);
  assert.match(html, /<button class="btn small" type="button">Clear<\/button>/);
  assert.match(html, /<button class="btn ghost small" type="button">Cancel<\/button>/);
  assert.doesNotMatch(html, /class="meter"|stamina-sub|>Edit</);
  assert.equal(count(html, /primary/g), 1);
});

test('strip form: no Clear without a stored entry, buttons are disabled while disabled is true', async () => {
  assert.doesNotMatch(await open([card(genshin)], { hasEntry: false }), />Clear</);
  const dis = await open([card(genshin)], { disabled: true });
  assert.match(dis, /<button class="btn primary small" type="submit" disabled="">Save<\/button>/);
  const closed = await render(page, { cards: [card(genshin), card(hsr, { set: false, current: null })], form: {}, disabled: true }, 'StaminaStripView');
  assert.equal(count(closed, /<button class="btn small" disabled="">(Edit|Set)<\/button>/g), 2);
});

test('strip form: Star Rail has three inputs, Genshin two', async () => {
  const hs = await fields(hsr);
  assert.equal(count(hs, /<input/g), 3);
  assert.ok(hs.indexOf('Trailblaze Power now') < hs.indexOf('Reserved Trailblaze Power now'));
  assert.ok(hs.indexOf('Reserved Trailblaze Power now') < hs.indexOf('type="time"'));
  assert.equal(count(await fields(genshin), /<input/g), 2);
});

test('strip form: placeholder is Reserve while the cap is unknown, 0 to max once known', async () => {
  assert.match(await fields(hsr), /placeholder="Reserve"/);
  assert.match(await fields(known), /placeholder="0–2400"/);
  assert.match(await fields(known), /max="2400"/);
  assert.match(await fields(hsr), /max="100000"/);
});

// Codex on #348: the demo must show 214 / 300 at any time of the hour, so the test fakes the clock and renders the finished view.
test('strip with demo data shows Trailblaze Power 214 of 300 and reserve 1,960 at any time of the hour', async () => {
  const demo = require('../electron/demo.cjs');
  const realNow = Date.now;
  try {
    for (const at of ['2026-12-19T12:00:00', '2026-12-19T12:30:00', '2026-12-19T12:59:59', '2026-12-19T23:59:00']) {
      const t = new Date(at).getTime();
      Date.now = () => t;
      const html = await view([hsr], { hsr: demo.staminaFor('hsr', t) }, { staminaDemo: ['hsr'] });
      assert.match(html, /<b>214<span class="muted"> \/ 300<\/span><\/b>/, at);
      assert.match(html, /Reserve 1,960/, at);
    }
  } finally { Date.now = realNow; }
});

test('strip: a stored 9999 value reads 9,999 / 300 and a 9999 reserve reads 9,999', async () => {
  const html = await view([hsr], { hsr: { value: 9999, at: ago(1), reserve: 9999 } });
  assert.match(html, /<b>9,999<span class="muted"> \/ 300<\/span><\/b>/);
  assert.match(html, /Reserve 9,999/);
  assert.doesNotMatch(html, /9999/);
});

test('strip form: Enter in the form is guarded by canSubmit while disabled', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/StaminaStrip.jsx', import.meta.url), 'utf8');
  assert.match(src, /if \(canSubmit\(disabled, ok\)\) on\.save\?\.\(g\)/);
  assert.match(src, /openEdit\(edit, disabled\)/);
});
