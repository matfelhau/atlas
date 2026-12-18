// Render-test for Welcome back (spec 34): delte klasser og tekster.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/WelcomeBack.jsx';
const DAY = 86_400_000;
const NOW = new Date(2026, 11, 18, 20, 0).getTime();
const at = (n, h = 19) => new Date(2026, 11, 18 - n, h, 0).getTime();
const A = { id: 'a', name: 'Alpha', short: 'Alpha', icon: 'a.png', accent: '#abcdef', patches: { open: '09:00 UTC+0', known: [['2.0', '2026-11-20']] } };
const B = { id: 'b', name: 'Beta', icon: 'b.png' };
const C = { id: 'c', name: 'Gamma', icon: 'c.png' };
const sess = (game, d) => ({ game, start: at(d), end: at(d) + 3_600_000 });
const base = { games: [A, B, C], sessions: [sess('a', 30), sess('a', 0), sess('c', 20)], playing: [], journal: {}, versionNotes: {}, welcome: {} };

test('a back game renders one widget with both actions inside the head', async () => {
  const html = await render(page, { state: base, now: NOW });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'btn', 'small', 'ghost', 'chip', 'label', 'status-line']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false);
  const head = html.match(/<div class="w-head">(.*?)<\/div>/)[1];
  assert.match(head, /Welcome back/);
  assert.match(head, /<button class="btn small"[^>]*>Mark as caught up<\/button>/);
  assert.match(head, /<a class="btn ghost small" href="#\/game\/a">Open Alpha<\/a>/);
  assert.equal(html.includes('w-note'), false, 'actions are not in a .w-note');
  assert.match(html, /You were away 29 days\. Last session \d+ \w+ · 1h\./);
  assert.match(html, /Since you left/);
  assert.match(html, /Where you stopped/);
  assert.match(html, />Now</);
  assert.match(html, /Alpha 2\.0 released/);
  assert.match(html, /Still on a break/);
  assert.match(html, /Gamma · 20 days/);
  assert.match(html, /href="#\/game\/c"/);
});

test('empty states: No note, Nothing new on record, Nothing coming up on record', async () => {
  const state = { ...base, games: [B, C], sessions: [sess('b', 30), sess('b', 0)] };
  const html = await render(page, { state, now: NOW });
  assert.match(html, /No note/);
  assert.match(html, /Nothing new on record\./);
  assert.match(html, /Nothing coming up on record\./);
});

test('a note before the break replaces "No note"', async () => {
  const s = sess('a', 30);
  const state = { ...base, sessions: [s, sess('a', 0)], journal: { [`a:${s.start}`]: { tags: [], note: 'Almost done with chapter 3' } } };
  const html = await render(page, { state, now: NOW });
  assert.match(html, /Almost done with chapter 3/);
  assert.equal(html.includes('No note'), false);
});

test('two games back: one card and an Also back row', async () => {
  const state = { ...base, sessions: [sess('a', 30), sess('a', 0), sess('b', 25), sess('b', 1)] };
  const html = await render(page, { state, now: NOW });
  assert.equal((html.match(/class="w-head"/g) || []).length, 1);
  assert.match(html, /Also back: Beta/);
  assert.match(html, /Open Alpha/);
});

test('caught up or no game back renders nothing', async () => {
  assert.equal(await render(page, { state: { ...base, welcome: { a: NOW } }, now: NOW }), '');
  assert.equal(await render(page, { state: { ...base, sessions: [sess('a', 14), sess('a', 0)] }, now: NOW }), '');
  assert.equal(await render(page, { state: { ...base, sessions: [sess('a', 0)] }, now: NOW }), '');
});

test('no dashes or plus signs in the text', async () => {
  const html = await render(page, { state: base, now: NOW });
  assert.equal(/\+\d|▲/.test(html.replace(/<[^>]*>/g, '')), false);
});
