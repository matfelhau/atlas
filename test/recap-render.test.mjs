// Render-test for Version recap (#105): delte klasser og den faste teksten fra docs/specs/105.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { versionsFrom } from '../src/versions.js';
import { recapVersions } from '../src/recap.js';
import { parseDay } from '../src/time.js';

const page = '../../src/pages/Recap.jsx';
const game = {
  id: 'genshin', pulls: { ranks: { 5: '5★', 4: '4★' }, banners: [{ id: 'character', name: 'Character banner' }] },
  patches: { cycle: 42, known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
};
const now = parseDay('2026-12-18');
const versions = recapVersions(game, now);
const v72 = versionsFrom(game, now)[2];
const sessions = [{ game: 'genshin', start: v72.start + 3_600_000, end: v72.start + 7_200_000 }];
const state = {
  journal: { [`genshin:${sessions[0].start}`]: { tags: ['Story'], note: '' } },
  goals: { genshin: [{ id: 'g', title: 'Reach 100 hours', status: 'done', doneAt: v72.start + 5000 }] },
  pulls: { genshin: { log: [{ date: '2026-11-10', name: 'Navia', pity: 72, banner: 'character' }] } },
  eventLog: { genshin: [
    { id: 'a', name: 'Windtrace', end: v72.start + 1000, reward: 420, claimed: true },
    { id: 'b', name: 'Ley Line Overflow', end: v72.start + 2000, reward: null, claimed: false },
  ] },
};
const props = { game, versions, sessions, state, hasEvents: true, currency: 'Primogems' };

test('recap uses the shared classes and has the three columns and the Events widget', async () => {
  const html = await render(page, props, 'RecapView');
  const c = classes(html);
  for (const k of ['statbar', 'kpis', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'seg', 'small', 'meter', 'chip', 'up']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('btn'), false, 'no buttons beyond the picker');
  for (const t of ['Version recap', 'Did', 'Pulled', 'Not marked', 'Events', 'Marked per version', 'Play time', 'Days played', '5★ pulls', 'Events marked']) assert.ok(html.includes(t), t);
  assert.match(html, /Ended Mon 2[34] Nov|Ended \w{3} \d+ \w{3} · 42 days/);
  assert.match(html, /1 of 2 marked/);
  assert.match(html, /1 sessions? tagged Story/);
  assert.match(html, /Goal done: Reach 100 hours/);
  assert.match(html, /72 pulls · Character banner/);
  assert.match(html, /Played 1 of 42 days/);
});

test('claimed is chip up, unticked is plain Not marked, never Missed', async () => {
  const html = await render(page, props, 'RecapView');
  assert.match(html, /<span class="chip up">Claimed<\/span>/);
  assert.match(html, /<span class="chip">Not marked<\/span>/);
  assert.match(html, /Reward not entered/);
  assert.match(html, /420 Primogems claimed/);
  assert.match(html, /Only events you tick are counted\./);
  assert.match(html, /Only events Atlas saw are listed\./);
  assert.equal(/Missed/.test(html), false);
});

test('a game without the events feature has no Events widget', async () => {
  const html = await render(page, { ...props, hasEvents: false }, 'RecapView');
  assert.equal(html.includes('Marked per version'), false);
  assert.equal(html.includes('Windtrace'), false);
  assert.ok(html.includes('Did'));
});

test('a version with no data shows the empty state, not zeros', async () => {
  const html = await render(page, { ...props, sessions: [], state: {} }, 'RecapView');
  assert.ok(classes(html).has('empty'));
  assert.ok(html.includes('No recap yet'));
  assert.ok(html.includes('A recap appears when a version has ended and Atlas has data from it.'));
  assert.equal(html.includes('kpis'), false);
});

test('an old version without archived events says so, and unknown is shown as Unknown', async () => {
  const html = await render(page, { ...props, state: { ...state, eventLog: {} } }, 'RecapView');
  assert.ok(html.includes('No event history for this version'));
  assert.ok(html.includes('Unknown'));
  assert.equal(html.includes('Marked per version'), false, 'no empty bars');
});

test('more than four versions use chip buttons in the picker', async () => {
  const many = { id: 'x', patches: { cycle: 14, known: [['1', '2026-01-01']] } };
  const vs = recapVersions(many, parseDay('2026-12-01'));
  const html = await render(page, { ...props, game: many, versions: vs, sessions: [], state: {} }, 'RecapView');
  assert.ok(vs.length > 4);
  assert.equal(classes(html).has('seg'), false);
  assert.ok(html.includes('class="chip strong"'));
});
