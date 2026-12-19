// Render-test for idé 136 (docs/specs/136.md): Event rewards og Deadlines-panelet bruker delte klasser og riktig tekst.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const page = '../../src/pages/EventRewards.jsx';
const H = 3_600_000;
const now = Date.now();
const noop = () => {};
const card = (events) => render(page, { games: [genshin], state: { eventFeed: {}, events: { genshin: events } }, setEvents: noop });
const ev = (id, name, end, reward = 0) => ({ id, name, end, reward });

test('panel: kv-rows, Unknown as muted text, a seg with three choices and a small Save button', async () => {
  const event = { id: 'e1', name: 'Fest', end: now + 24 * H, claim: null, shop: null, left: null, claimed: false };
  const html = await render(page, { event, user: {}, now, onSave: noop }, 'DeadlinesPanel');
  const c = classes(html);
  for (const k of ['kv-row', 'search', 'seg', 'small', 'btn', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/class="kv-row"/g) || []).length, 5, 'play, claim, shop, currency left and save');
  for (const t of ['Play by', 'Claim by', 'Shop closes', 'Event currency left']) assert.ok(html.includes(`<span>${t}</span>`), t);
  assert.equal((html.match(/<span class="muted">Unknown<\/span>/g) || []).length, 2, 'claim and shop are Unknown');
  assert.equal((html.match(/type="date"/g) || []).length, 2);
  assert.equal((html.match(/type="time"/g) || []).length, 2);
  const seg = html.match(/<div class="seg small"[^>]*>(.*?)<\/div>/)[1];
  assert.deepEqual([...seg.matchAll(/>([A-Za-z]+)<\/button>/g)].map((m) => m[1]), ['Yes', 'No', 'Unknown']);
  assert.match(html, /<button class="btn small">Save<\/button>/);
  assert.equal(c.has('primary'), false);
  assert.equal(c.has('down'), false);
});

test('panel shows set deadlines as text and marks the saved currency choice', async () => {
  const event = { id: 'e1', name: 'Fest', end: now + 24 * H, claim: now + 48 * H, shop: now + 72 * H, left: 'yes', claimed: false };
  const html = await render(page, { event, user: {}, now, onSave: noop }, 'DeadlinesPanel');
  assert.equal(html.includes('<span class="muted">Unknown</span>'), false);
  assert.match(html, /aria-pressed="true">Yes</);
});

test('stage chips are plain: Check shop for unknown currency, Currency left for Yes, none for No, and no chip down', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const base = { manual: [ev('c', 'Fest C', ended)], claimed: [], rewards: {} };
  const dl = (left) => ({ ...base, deadlines: { c: { name: 'Fest C', end: ended, shop: ended + 120 * H, ...(left ? { left } : {}) } } });
  const unknown = await card(dl(null));
  assert.match(unknown, /<span class="chip">Check shop<\/span>/);
  assert.equal(classes(unknown).has('down'), false);
  assert.equal(unknown.includes('Currency left'), false);
  assert.match(unknown, /Shop closes /);
  const yes = await card(dl('yes'));
  assert.match(yes, /<span class="chip">Currency left<\/span>/);
  assert.equal(yes.includes('Check shop'), false);
  const no = await card(dl('no'));
  assert.equal(no.includes('class="chip"'), false);
  assert.equal(no.includes('Check shop'), false);
});

test('rows show the time text of their stage and a Deadlines text button under the name', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const html = await card({ manual: [ev('a', 'Fest A', now + 24 * H, 420), ev('b', 'Fest B', ended, 300), ev('z', 'Fest Z', ended)], claimed: [], rewards: {},
    deadlines: { b: { name: 'Fest B', end: ended, claim: now + 48 * H } } });
  assert.match(html, /Play by /);
  assert.match(html, /Claim by /);
  assert.equal(html.includes('Fest Z'), false, 'an ended event with no later deadline is not listed');
  assert.equal((html.match(/<button class="text-btn"/g) || []).length, 2);
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'event-row', 'btn']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /class="widget event-rewards"/);
});

test('an event with no claim or shop date looks as before: Play by, no chip, Unknown in its panel', async () => {
  const html = await card({ manual: [ev('a', 'Fest A', now + 24 * H, 100)], claimed: [], rewards: {}, deadlines: {} });
  assert.match(html, /Play by /);
  assert.equal(html.includes('class="chip"'), false);
});

test('seven open events: six shown, a Show 1 more button (not plain text) with the rest; live event is not hidden behind check-shop events', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const manual = [ev('live', 'Live fest', now + 400 * H, 100)];
  const deadlines = {};
  for (let i = 0; i < 6; i++) { manual.push(ev(`c${i}`, `Ended ${i}`, ended)); deadlines[`c${i}`] = { name: `Ended ${i}`, end: ended, shop: now + (10 + i) * H }; }
  const html = await card({ manual, claimed: [], rewards: {}, deadlines });
  assert.match(html, /<button class="text-btn" aria-expanded="false">Show 1 more<\/button>/);
  assert.equal(html.includes('more open'), false);
  assert.ok(html.includes('Live fest'), 'the live event is in the first six');
  assert.equal(html.includes('Ended 5'), false, 'the last check-shop event is the hidden one');
});
