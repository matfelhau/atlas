// Render test for First 30 days (docs/specs/33.md): shared classes and UI text, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/First30.jsx';
const H = 3_600_000;
const DAY = 24 * H;
const now = new Date(2026, 11, 18, 20).getTime();
const day = (n) => new Date(2026, 11, 18 - n, 18).getTime(); // n days ago
const play = (game, ago, hrs) => ({ game, start: day(ago), end: day(ago) + hrs * H });
const games = [{ id: 'one', name: 'Alpha', accent: '#4a90d9' }, { id: 'two', name: 'Beta', accent: '#d9904a' }, { id: 'three', name: 'Gamma', accent: '#6ad94a' }];
const view = (sessions, props = {}) => render(page, { sessions, games, gameId: 'one', now, ...props }, 'First30View');

// Alpha: day 12 (first session 11 days ago), 10 played days. Beta and Gamma are older.
const alpha = [11, 10, 9, 8, 7, 6, 4, 3, 2, 1].map((a) => play('one', a, 2));
const old = (g, hrs) => Array.from({ length: 40 }, (_, i) => play(g, 60 - i, hrs));
const full = [...alpha, ...old('two', 1), ...old('three', 2)];

test('uses the shared classes: kpis, big, label, widgets, chips, legend, kv-row', async () => {
  const html = await view(full);
  const c = classes(html);
  for (const k of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'chip', 'legend', 'kv-row']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('down'), false, 'no chip down');
  assert.equal(c.has('btn'), false);
  assert.equal(c.has('primary'), false);
  assert.equal([...html.matchAll(/class="label">([^<]+)</g)].map((m) => m[1]).join('|'), 'Total so far|Per day|Days played|Pace to day 30');
});

test('sub head, picker, four stats and texts on day 12', async () => {
  const html = await view(full);
  assert.match(html, /Day 12 of 30\. First tracked session \d+ \w+ 2026\./);
  assert.match(html, /<button class="chip on">Alpha<\/button><button class="chip">Beta<\/button><button class="chip">Gamma<\/button>/);
  assert.match(html, /<div class="big">20h<\/div><div class="label">Total so far<\/div>/);
  assert.match(html, /<div class="big">10 of 12<\/div>/);
  assert.match(html, /Longest gap 1 days/);
  assert.match(html, /About 50h/);
  assert.match(html, /Hours since first tracked session/);
  for (const t of ['Day 1', 'Day 10', 'Day 20', 'Day 30', 'Milestones', 'First session', 'First 5 hours in a week', 'Played 7 days in a row', 'First 10 sessions', 'First 20 hours']) assert.ok(html.includes(t), t);
  assert.match(html, /<span class="chip up">Day 1<\/span>/);
  assert.match(html, /Not yet/);
  assert.equal(/Reached Lv|Week 2 steadier|30-day verdict/.test(html), false, 'untracked rows are not built');
});

test('the ahead, behind and same chips are plain chips', async () => {
  const html = await view(full);
  const m = html.match(/<span class="chip">([^<]*(ahead of|behind|Same as)[^<]*)<\/span>/);
  assert.ok(m, 'plain chip with compare text');
  assert.match(m[1], /^4\.0h behind Gamma$/);
  const same = await view([...alpha, ...[11, 10].map((a) => play('two', a + 20, 2)), ...[9, 8, 7, 6, 4, 3, 2, 1].map((a) => play('two', a + 20, 2))]);
  assert.match(same, /<span class="chip">Same as Beta<\/span>/);
});

test('no "+", up/down arrows or tilde in the view, and no game words besides the names', async () => {
  const html = await view(full);
  const text = html.replace(/<[^>]*>/g, ' ');
  assert.equal(/[+▲▼~]/.test(text), false);
  assert.equal(/Genshin|Honkai|Zenless|Wuthering/i.test(html), false);
});

test('before day 7 the pace is Unknown with the hint Needs 7 days', async () => {
  const html = await view([play('one', 2, 1), ...old('two', 1)]);
  assert.match(html, /Day 3 of 30\./);
  assert.match(html, /<span class="muted">Unknown<\/span>/);
  assert.match(html, /Needs 7 days/);
  assert.equal(html.includes('About'), false);
});

test('a single game has no ahead chip, and no gaps is chip up', async () => {
  const html = await view([play('one', 1, 1), play('one', 0, 1)]);
  assert.equal(/ahead of|behind|Same as/.test(html), false);
  assert.match(html, /<span class="chip up">No gaps<\/span>/);
});

test('after day 30 the head says complete and the real total is labelled Day 30 total', async () => {
  const html = await view(old('one', 1));
  assert.match(html, /First 30 days complete\. First tracked session/);
  assert.match(html, /<div class="label">Day 30 total<\/div>/);
  assert.equal(html.includes('Pace to day 30'), false);
  assert.equal(html.includes('About'), false);
});

test('empty: no sessions gives the empty state without a button', async () => {
  const html = await view([]);
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.equal(c.has('btn'), false);
  assert.match(html, /No play time yet\./);
  assert.match(html, /Play a tracked game and its first 30 days show up here\./);
  assert.equal(c.has('kpis'), false);
});

test('a game without sessions renders the empty state', async () => {
  assert.match(await view(alpha, { gameId: 'two' }), /No play time yet\./);
});

test('pickGame falls back to the default game', async () => {
  const { pickGame } = await import('../src/pages/First30.jsx');
  assert.equal(pickGame(full, games, 'two').id, 'two');
  assert.equal(pickGame(full, games, 'nope').id, 'one');
  assert.equal(pickGame(full, games, '').id, 'one');
  assert.equal(pickGame(alpha, games, 'two').id, 'one', 'game without sessions falls back');
  assert.equal(pickGame([], games, 'one'), null);
});
