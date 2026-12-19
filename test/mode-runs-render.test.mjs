import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/ModeRuns.jsx';
const now = Date.UTC(2026, 11, 21, 12);
const alpha = {
  id: 'a', name: 'Alpha run', pointsLabel: 'Weekly marks', pointsMax: 10000,
  levels: ['Easy', 'Hard'], stages: [{ id: 'one', name: 'First world' }, { id: 'two', name: 'Second world' }],
};
const beta = { id: 'b', name: 'Beta run', pointsLabel: 'Weekly points', pointsMax: null, levels: [], stages: [] };
const config = { label: 'Trials', pathWord: 'Road', paths: ['East', 'West'], modes: [alpha, beta] };
const game = { id: 'sample', checklist: { reset: { hour: 4, utcOffset: 1 } }, modeRuns: config };
const show = (extra = {}) => render(page, { game, now, canEdit: true, act() {}, ...extra }, 'ModeRunsView');
const entry = {
  weekly: { a: { week: '2026-12-21', points: 9000 } },
  log: [
    { id: '1', at: now, mode: 'a', level: 'Hard', path: 'East', stage: 'one', score: 0, cleared: true },
    { id: '2', at: now - 1, mode: 'b', level: 2, path: 'East', score: 100, cleared: false },
    { id: '3', at: now - 2, mode: 'b', level: 1, path: 'West', score: null, cleared: false },
  ],
};

test('empty modes keep config order, fixed resets, unknowns and both empty hints', async () => {
  const html = await show();
  assert.match(html, /Nothing logged yet.*Set this week.*points or log a run/);
  assert.match(html, /Alpha run.*Resets .*\d\d:\d\d.*Beta run.*Resets /);
  assert.equal(html.match(/Not entered this week/g)?.length, 2);
  assert.match(html, /Best run.*Unknown.*First world.*Not logged/);
  assert.match(html, /Roads played.*All logged runs.*No runs logged.*Log a run to see what you play most/);
  assert.doesNotMatch(html, /primary|class="meter"|\+/);
  assert.equal(html.match(/>Set points</g)?.length, 2);
  assert.match(html, /class="btn">Log run/);
});

test('mode stats, meters, fixed outcomes and roster use shared styles', async () => {
  const html = await show({ entry });
  const tags = classes(html);
  for (const tag of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'kv-row', 'meter', 'roster-wrap', 'roster']) assert.ok(tags.has(tag), tag);
  assert.match(html, /9,000 of 10,000.*Weekly marks.*width:90%/);
  assert.match(html, /Runs this week.*1.*Best run.*Hard · 0.*First world.*Hard.*Second world.*Not logged/);
  assert.match(html, /Beta run.*Best run.*Unknown/);
  assert.match(html, /East.*2 runs.*width:100%.*West.*1 run.*width:50%/);
  assert.match(html, /Recent runs.* · Alpha run.*class="chip up">Cleared.*class="chip">Failed/);
  assert.doesNotMatch(html, /chip down|primary|Nothing logged yet|\+/);
  assert.equal(html.match(/class="btn ghost small">Remove/g)?.length, 3);
});

test('uncapped points preserve zero, empty lists hide fields and null labels hide points', async () => {
  const simple = { ...config, modes: [beta], paths: [] };
  const html = await show({ game: { ...game, modeRuns: simple }, entry: { weekly: { b: { points: 0 } }, log: [] } });
  assert.match(html, /class="big">0<.*Weekly points/);
  assert.doesNotMatch(html, /meter|Roads played|Not logged|Nothing logged yet|Not entered/);
  const hidden = await show({ game: { ...game, modeRuns: { ...simple, modes: [{ ...beta, pointsLabel: null }] } } });
  assert.doesNotMatch(hidden, /Set points|Not entered this week/);
  const panel = await render(page, { config: simple }, 'RunEditor');
  assert.doesNotMatch(panel, /Road|World/);
  assert.match(panel, /Difficulty.*class="search".*Score/);
});

test('recent runs use saved names for retired data and page ten at a time', async () => {
  const log = Array.from({ length: 11 }, (_, i) => ({ ...entry.log[0], id: String(i), at: now - i,
    mode: 'Old mode', path: 'Old road', stage: 'Former world', level: 'Past level' }));
  const html = await show({ entry: { log } });
  assert.equal(html.match(/>Remove</g)?.length, 10);
  assert.match(html, /Old mode.*Past level.*Old road/);
  assert.match(html, /class="btn block">Show more/);
  assert.doesNotMatch(await show({ entry: { log }, canEdit: false }), /<button/);
});

test('run editor uses configured selects, a checked toggle and one primary action', async () => {
  const html = await render(page, { config }, 'RunEditor');
  assert.equal(html.match(/<select class="btn"/g)?.length, 4);
  assert.match(html, /Mode.*Alpha run.*Difficulty.*Hard.*Road.*East.*World.*First world.*Score.*Cleared/);
  assert.match(html, /role="switch" aria-checked="true"/);
  assert.equal(html.match(/btn primary/g)?.length, 1);
  assert.match(html, />Save<.*>Cancel</);
  assert.doesNotMatch(html, /type="date"|\+/);
});

test('points editor can start blank and has only small actions', async () => {
  const html = await render(page, { mode: alpha, points: null }, 'PointsEditor');
  assert.match(html, /class="search".*value=""/);
  assert.match(html, /class="btn small">Save.*class="btn small">Cancel/);
  assert.doesNotMatch(html, /primary/);
});

test('old points expire at the Monday reset even when the original entry stays mounted', async () => {
  const next = Date.UTC(2026, 11, 28, 3);
  assert.match(await show({ entry, now: next - 1 }), /9,000 of 10,000/);
  const html = await show({ entry, now: next });
  assert.doesNotMatch(html, /9,000 of 10,000/);
  assert.match(html, /Not entered this week.*Runs this week.*0.*Hard · 0/);
});

test('demo runs cannot be removed but new personal data can replace them', async () => {
  const log = entry.log.map(r => ({ ...r, id: 'demo-run-' + r.id }));
  const props = { game, state: { modeRuns: { sample: { log } }, modeRunsDemo: ['sample'] }, setModeRuns() {} };
  const html = await render(page, props);
  assert.match(html, />Log run<.*>Set points<.*Recent runs/);
  assert.doesNotMatch(html, />Remove</);
  const personal = await render(page, { ...props, state: { modeRuns: { sample: { ...entry, log } } } });
  assert.match(personal, />Remove</);
});
