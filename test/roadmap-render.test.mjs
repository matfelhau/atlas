import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { insightsMenu, search } from '../src/nav.js';
import { roadmapWindow, lanes, nextVersions } from '../src/roadmap.js';

const now = +new Date(2026, 11, 2);
const win = roadmapWindow(now);
const game = { id: 'a', name: 'Alpha', patches: { known: [['1.2', '2026-12-02']], cycle: 42 } };
const model = {
  win, now, lanes: lanes([game], {}, [], win, now),
  next: nextVersions([game], {}, [], win, now),
  quiet: [{ from: now + 86400000, to: +new Date(2026, 11, 9), days: 7 }],
  marks: [
    { game, goal: { id: 'g', title: 'Play more' }, day: now, version: '1.2', phase2: true, state: 'behind', label: 'Behind 9 days' },
    { game, goal: { id: 'h', title: 'Collect' }, day: +new Date(2027, 0, 16), expected: true, state: 'ahead', label: 'Ahead' },
  ],
};
const draw = overrides => render('../../src/pages/Roadmap.jsx', { model: { ...model, ...overrides } }, 'RoadmapView');

test('a clipped lane keeps the actual release date and simultaneous goals keep separate markers', async t => {
  t.mock.timers.enable({ apis: ['Date'], now });
  const goal = { title: 'Collect', metric: { kind: 'owned' }, target: 2, created: now, baseline: 0, status: 'active', deadline: '2026-12-03' };
  const state = {
    games: [{ ...game, patches: { known: [['1.1', '2026-11-22']], cycle: 42 } }, { id: 'b', name: 'Beta' }],
    goals: { a: [{ ...goal, id: 'one' }], b: [{ ...goal, id: 'two' }] },
    owned: { a: ['x', 'y'] },
  };
  const html = await render('../../src/pages/Roadmap.jsx', { state });
  assert.match(html, /1.1 · 22 Nov/);
  assert.equal(html.match(/<button class="chip"/g).length, 2);
  assert.match(html, /chip up">Done/);
  assert.match(html, /3 Dec<\/div><\/div><span class="chip">No pace yet/);
});

test('Roadmap opens under Ahead before Pulls and is searchable', async () => {
  assert.deepEqual(insightsMenu().find(s => s.key === 'ahead').items.map(i => i.key), ['roadmap', 'pulls']);
  assert.deepEqual(search('roadmap', [], []).map(i => i.href), ['#/insights/roadmap']);
  const html = await render('../../src/pages/Insights.jsx', { route: ['insights', 'roadmap'], state: { games: [], sessions: [] } });
  assert.match(html, /href="#\/insights\/roadmap" class="on"/);
  assert.match(html, /No version dates yet\./);
});

test('four widgets show expected dates, current version, goal markers and pace', async () => {
  const html = await draw();
  for (const c of ['widget', 'w-head', 'tl-track', 'tl-grid', 'tl-ticks', 'pill', 'kv-row', 'chip']) assert.ok(classes(html).has(c));
  assert.equal(html.match(/class="widget"/g).length, 4);
  assert.match(html, /Dec 2026 to May 2027/);
  assert.match(html, /aria-current="true"/);
  assert.match(html, /class="pill expected"[^>]*>Expected/);
  assert.match(html, /<button class="chip"[^>]*>Play more/);
  assert.match(html, /2 Dec · Alpha 1.2, phase 2/);
  assert.match(html, /16 Jan · Alpha, expected version/);
  assert.match(html, /chip down">Behind 9 days/);
  assert.match(html, /chip up">Ahead/);
  assert.match(html, /Wed 2 Dec · today/);
  assert.match(html, /3 Dec to 9 Dec/);
  assert.doesNotMatch(html, /btn primary|null|undefined|NaN/);
});

test('empty dates replace the entire view, empty goals omit only their lane', async () => {
  const empty = await draw({ lanes: [] });
  assert.equal(empty.match(/class="empty"/g).length, 1);
  assert.match(empty, /No version dates yet\./);
  assert.doesNotMatch(empty, /Versions by game/);
  const html = await draw({ marks: [], quiet: [] });
  assert.doesNotMatch(html, /Your goals/);
  assert.match(html, /No goal deadlines in this period\./);
  assert.match(html, /No quiet week in this period\./);
});
