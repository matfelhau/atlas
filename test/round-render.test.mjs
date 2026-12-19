// Daily round (spec 147): the widget uses the shared classes from docs/specs/147.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/RoundCard.jsx';
const game = (id, name) => ({ id, name, short: name, icon: `${id}.png` });
const task = (n, done = false) => ({ id: `d${n}`, label: `Task ${n}`, done });
const row = (id, name, extra = {}) => ({ game: game(id, name), status: 'idle', text: '3 tasks left', tasks: [], more: 0, canStart: false, pathKnown: true, ...extra });
const noop = () => {};
const fns = { onStart: noop, onLaunch: noop, onSkip: noop, onEnd: noop, onSetPath: noop, onEdit: noop, onDone: noop, onTask: noop, onToggle: noop, onMove: noop };
const T = new Date(2026, 11, 18, 21, 5).getTime();
const view = (props) => render(page, { rows: [], round: null, editing: false, edit: [], ...fns, ...props }, 'RoundView');

test('idle: one widget with a head, kv rows and Start round as a small button, no primary', async () => {
  const html = await view({ rows: [row('genshin', 'Genshin'), row('hsr', 'Star Rail', { text: 'No tasks left' })] });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'kv-row', 'btn', 'small', 'ghost']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Daily round/);
  assert.match(html, /<button class="btn small"[^>]*>Start round<\/button>/);
  assert.match(html, /<button class="btn ghost small"[^>]*>Edit order<\/button>/);
  assert.match(html, /3 tasks left/);
  assert.match(html, /No tasks left/);
  assert.ok(!html.includes('btn primary'), 'no primary button');
  assert.ok(!html.includes('w-note'), 'no note before a round');
});

test('running row: chip strong Running, open dailies and the rest as a count, Started note', async () => {
  const round = { startedAt: T, day: '2026-12-18', games: [{ id: 'genshin', status: 'running' }] };
  const html = await view({ round, rows: [row('genshin', 'Genshin', { status: 'running', tasks: [task(1), task(2, true)], more: 3 })] });
  assert.match(html, /<span class="chip strong">Running<\/span>/);
  assert.match(html, /<span class="w-note">Started 21:05<\/span>/);
  assert.equal((html.match(/type="checkbox"/g) || []).length, 2);
  assert.match(html, /3 more/);
  assert.match(html, />Skip to next game</);
  assert.match(html, />End round</);
  assert.ok(!html.includes('>Start round<'), 'no Start round during a round');
});

test('done, next, skipped and failed rows use the shared chip variants', async () => {
  const round = { startedAt: T, day: 'd', games: [{ id: 'a', status: 'done' }, { id: 'b', status: 'current' }] };
  const html = await view({ round, rows: [
    row('a', 'A', { status: 'done', text: 'Done 21:12 · 18m' }),
    row('b', 'B', { status: 'current', canStart: true }),
    row('c', 'C', { status: 'skipped' }),
    row('d', 'D', { status: 'failed' }),
  ] });
  assert.match(html, /<span class="chip up">Done 21:12 · 18m<\/span>/);
  assert.match(html, /<span class="chip">Next<\/span>/);
  assert.match(html, /<span class="chip">Skipped<\/span>/);
  assert.match(html, /<span class="chip down">Could not start<\/span>/);
  assert.match(html, />Start B</);
});

test('no path: Game file: Unknown with Set game file', async () => {
  const html = await view({ rows: [row('genshin', 'Genshin', { pathKnown: false })] });
  assert.match(html, /Game file: Unknown/);
  assert.match(html, />Set game file</);
});

test('finished round shows the summary line and Start round again', async () => {
  const round = { startedAt: T, day: 'd', endedAt: T + 35 * 60e3, games: [{ id: 'a', status: 'done', seenAt: T, lastSeen: T + 30 * 60e3 }] };
  const html = await view({ round, rows: [row('a', 'A', { status: 'done', text: 'Done 21:35 · 30m' })] });
  assert.match(html, /Round finished 21:40\. 1 game, 30m played\./);
  assert.match(html, />Start round</);
});

test('empty: one line, a muted hint and one button', async () => {
  const html = await view({ rows: [] });
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.match(html, /No games in the round\./);
  assert.match(html, /Add a game with Edit order\./);
  assert.equal((html.match(/<button/g) || []).length, 1);
  assert.match(html, /<button class="btn"[^>]*>Edit order<\/button>/);
});

test('edit order: a set-row per game with a toggle and two icon buttons, and Done', async () => {
  const edit = [{ id: 'a', on: true, game: game('a', 'A') }, { id: 'b', on: true, game: game('b', 'B') }, { id: 'c', on: false, game: game('c', 'C') }];
  const html = await view({ editing: true, edit });
  const c = classes(html);
  for (const k of ['set-row', 'toggle', 'icon-btn']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/class="set-row"/g) || []).length, 3);
  assert.equal((html.match(/class="icon-btn"/g) || []).length, 6);
  assert.match(html, /<button class="btn small"[^>]*>Done<\/button>/);
  assert.ok(!html.includes('btn primary'));
});

test('Maya M27: a closed row gets a neutral chip, never the green done chip', async () => {
  const html = await view({ rows: [row('a', 'A', { status: 'done', closed: true, text: 'Closed · 1 task left' })] });
  assert.match(html, /<span class="chip">Closed · 1 task left<\/span>/);
  assert.equal(html.includes('chip up'), false);
});
