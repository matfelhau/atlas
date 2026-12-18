// Render-test for Game shelf (#31): delte klasser og tekster fra docs/specs/31.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/Shelf.jsx';
const DAY = 86_400_000;
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const g = (id, name) => ({ id, name, accent: '#fff', art: 'x.jpg', icon: 'x.png' });
const games = [g('a', 'Alpha'), g('b', 'Beta'), g('c', 'Gamma'), g('d', 'Delta'), g('e', 'Epsilon')];
const sess = (game, daysAgo) => ({ game, start: NOW - daysAgo * DAY - 3_600_000, end: NOW - daysAgo * DAY });
const count = (html, re) => (html.match(re) || []).length;

test('widget uses shared classes, one select.btn.small per card, no chips and no primary button', async () => {
  const state = { games, sessions: [sess('a', 1), sess('b', 3)], shelf: { c: { status: 'break', at: 1 } } };
  const html = await render(page, { state, now: NOW });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'game-row', 'label', 'shelf']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('chip'), false);
  assert.equal(c.has('primary'), false);
  assert.equal(count(html, /<select class="btn small"/g), games.length);
  assert.match(html, /Game shelf/);
  for (const t of ['Main', 'Side', 'Waiting for patch', 'On break', 'Dropped']) assert.ok(html.includes(t), t);
  assert.ok(html.includes('<option value="break" selected="">On break</option>'));
  assert.equal(/ [-–—] /.test(html), false, 'no dashes inside sentences');
});

test('cards for Main and Side or recently played are clear, the rest carry the shared faded class', async () => {
  const state = { games, sessions: [sess('c', 2)], shelf: { a: { status: 'side', at: 1 }, b: { status: 'dropped', at: 1 }, c: { status: 'break', at: NOW - 30 * DAY }, d: { status: 'waiting', at: 1 } } };
  const html = await render(page, { state, now: NOW });
  // c has a newer session than its break, so it is Main again.
  assert.equal(count(html, /game-row faded/g), 2);
  assert.equal(count(html, /class="game-row"/g), 3);
});

test('empty state', async () => {
  const html = await render(page, { state: { games: [], sessions: [] }, now: NOW });
  const c = classes(html);
  assert.ok(c.has('empty') && c.has('widget'));
  assert.match(html, /No games yet\./);
  assert.match(html, /Add a game in Settings\./);
  assert.equal(c.has('btn'), false);
});

test('empty columns say None', async () => {
  const html = await render(page, { state: { games: [games[0]], sessions: [] }, now: NOW });
  assert.equal(count(html, />None</g), 4);
});

test('waiting game with no date shows Date unknown', async () => {
  const html = await render(page, { state: { games: [games[0]], sessions: [], shelf: { a: { status: 'waiting', at: 1 } } }, now: NOW });
  assert.match(html, /Date unknown/);
});

test('a Main game last played 20 days ago shows the suggestion with both small buttons', async () => {
  const html = await render(page, { state: { games: [games[0]], sessions: [sess('a', 20)] }, now: NOW });
  assert.match(html, /Alpha has not been opened in 20 days\./);
  assert.match(html, /Move it to On break\? It leaves the rail and Coming up\. It comes back on its next session\./);
  assert.match(html, /<button class="btn small">Keep<\/button>/);
  assert.match(html, /<button class="btn small">Move to on break<\/button>/);
  assert.equal(classes(html).has('primary'), false);
});

test('no suggestion when the game was played recently', async () => {
  const html = await render(page, { state: { games: [games[0]], sessions: [sess('a', 13)] }, now: NOW });
  assert.equal(html.includes('has not been opened'), false);
});
