import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import Log from '../electron/endgame-log.cjs';
import { parseEndgame } from '../electron/scan/genshin-hud.cjs';
import games from '../electron/games/index.cjs';
import demo from '../electron/demo.cjs';
import { features } from '../src/games/registry.js';
import { resultRows } from '../src/endgame.js';

const game = games.find(g => g.id === 'hsr');
const now = Date.UTC(2030, 0, 20, 12);
const config = { A: { label: 'Fixture', depth: 'stage', value: 'score', scoreLabel: 'Tokens', cyclesLabel: 'Loops', starsMax: null } };
const parse = (text, changes = {}) => parseEndgame('Fixture ' + text, [], { A: { ...config.A, ...changes } });
const read = { mode: 'A', stars: null, score: 100, cycles: 1, depth: { stage: 3 }, conf: 90 };
const run = { ...read, at: now, sure: true, teams: {} };

test('fixture-only labels read score, stage, confidence and zero cycles without guessing', () => {
  for (const text of ['1,234,567', '1 234 567', '1.234.567', '1234567']) {
    assert.deepEqual(parse('Tokens: ' + text), { mode: 'A', stars: null, starsMax: null, score: 1234567, cycles: null, depth: null, conf: null });
  }
  const parsed = parseEndgame('Fixture Stage 12 Tokens 13,200 Loops 0', [{ text: '13,200', conf: 42 }, { text: '12', conf: 88 }], config);
  assert.deepEqual(parsed, { mode: 'A', stars: null, starsMax: null, score: 13200, cycles: 0, depth: { stage: 12 }, conf: 42 });
  assert.equal(parse('Tokens 100', { scoreLabel: null }), null);
  assert.equal(parse('Tokens 100', { label: null }), null);
  assert.equal(parse('Loops 0'), null);
  for (const bad of ['Tokens 10,000,000', 'Stage 0', 'Stage 100', 'Tokens -10', 'Tokens 2.5', 'Tokens 12,34']) assert.equal(parse(bad), null, bad);
  assert.equal(parse('Stage 1 Loops 100').cycles, null);
  assert.equal(parse('Stage 1 Loops 0', { cyclesLabel: null }).cycles, null);
});

test('log keeps score-only reads, validates optional fields and compares score and cycles for repeats', () => {
  const old = Log.cleanRun({ mode: 'A', at: now, stars: 1, sure: true });
  assert.deepEqual([old.score, old.cycles], [null, null]);
  assert.equal(Log.cleanRun({ ...run, depth: null, score: 0 }).score, 0);
  assert.equal(Log.cleanRun({ ...run, depth: { stage: 0 } }), null);
  assert.deepEqual(Log.cleanRun({ ...run, depth: { stage: 99 } }).depth, { stage: 99 });
  for (const n of [-1, 0.5, '3', 100000000]) assert.equal(Log.cleanRun({ ...run, score: n }).score, null);
  for (const n of [-1, 0.5, '3', 100]) assert.equal(Log.cleanRun({ ...run, cycles: n }).cycles, null);
  const add = (all, changes) => Log.record(all, ['hsr'], 'hsr', { ...read, ...changes }, now);
  const a = add({}, {}), b = add(a.all, { score: 101 }), c = add(b.all, { score: 101, cycles: 0 });
  assert.equal(c.all.hsr.runs.length, 3);
  assert.equal(add(c.all, { score: 101, cycles: 0 }).status, 'unchanged');
  assert.equal(c.all.hsr.runs[0].cycles, 0);
});

test('mode names come from resets, production reading stays disabled, config rejects invalid labels and metrics', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const mod = gameModule(game.id);
  const names = game.resets.map(r => r.name);
  assert.deepEqual(mod.endgame.modes.map(m => m.name).sort(), names.slice().sort());
  for (const m of mod.endgame.modes) {
    assert.deepEqual(m.halves, []);
    const c = game.endgameRead[m.name];
    assert.deepEqual([c.label, c.starsMax, c.cyclesLabel, c.scoreLabel], [null, null, null, null]);
  }
  assert.equal(parseEndgame('Pure Fiction Stage 3 Tokens 100', [], game.endgameRead), null);
  assert.deepEqual(features({ id: 'test', endgameRead: config, features: ['endgame'] }, {}), ['endgame']);
  const g = { id: 'x-game', name: 'Example', processes: ['Example.exe'], accent: '#112233', features: [], servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }], resets: [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }] };
  const validate = opts => games.validate({ ...g, endgameRead: { A: { ...config.A, ...opts } } });
  assert.doesNotThrow(() => validate({}));
  for (const opts of [{ value: 'time' }, { scoreLabel: 3 }, { cyclesLabel: '' }]) assert.throws(() => validate(opts), /endgameRead/);
  const page = await render('../../src/pages/Endgame.jsx', { game, mod, state: {}, results: { runs: [] }, scannerOn: true });
  assert.match(page, /Atlas cannot read this game.*result screen yet/);
  assert.equal(await render('../../src/pages/NextCycle.jsx', { games: [game], state: {} }), '');
});

test('samples are per game, six distinct clears even after resets start, no replacement of saved logs', () => {
  const saved = { hsr: { runs: [run] } };
  const visible = demo.withDemoData({ endgameLog: saved }, true, now).endgameLog;
  assert.deepEqual(visible.hsr, saved.hsr);
  assert.ok(visible.genshin.runs.length);
  const own = { genshin: { runs: [run], targets: [] } };
  const view = demo.withDemoData({ endgameLog: own }, true, now).endgameLog;
  assert.deepEqual(view.genshin, own.genshin);
  assert.equal(view.hsr.runs.length, 12);
  assert.deepEqual(Log.cleanLog({ hsr: view.hsr }).hsr, { ...view.hsr, runs: view.hsr.runs.map(r => ({ ...r, rank: null })), targets: [] });
  assert.deepEqual(Object.keys(own), ['genshin']);
  assert.equal(demo.withDemoData({}, false, now).endgameLog, undefined);
  assert.equal(demo.withDemoData({ endgameLog: { ...saved, ...own } }, true, now).endgameLog, undefined);
  const rows = resultRows(view.hsr.runs, game, 'Memory of Chaos');
  assert.deepEqual(rows.map(r => r.run.cycles), [0, 1, 0, 2, 3, 4]);
});

const results = props => render('../../src/pages/EndgameResults.jsx', { game, reads: game.endgameRead, now, ...props }, 'ResultsView');

test('demo chart, cycles, score and Genshin star chart render using shared components', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const samples = demo.withDemoData({}, true, now).endgameLog;
  const modes = gameModule(game.id).endgame.modes;
  const html = await results({ modes, runs: samples.hsr.runs });
  for (const m of modes) assert.ok(html.includes(m.name));
  assert.equal(html.match(/class="b best"/g)?.length, 2);
  assert.equal(html.match(/class="tick"/g)?.length, 6);
  assert.match(html, />2<\/div><div class="label">Zero-cycle clears/);
  assert.match(html, /chip strong">0 cycles/);
  assert.match(html, /muted">3 cycles/);
  assert.doesNotMatch(html, /class="gold"|primary|<th>Score|Teams are/);
  for (const m of modes.filter(m => game.endgameRead[m.name].value === 'score')) {
    const scores = await results({ modes: [m], runs: samples.hsr.runs });
    assert.match(scores, /<th>Score/);
    assert.match(scores, / points/);
    assert.doesNotMatch(scores, /Zero-cycle clears|b best/);
  }
  const g = games.find(x => x.id === 'genshin');
  const original = await results({ game: g, modes: gameModule(g.id).endgame.modes, reads: g.endgameRead, runs: samples.genshin.runs });
  assert.match(original, /chart2/);
  assert.match(original, /b unknown/);
  assert.doesNotMatch(original, /Zero-cycle clears|<th>Score/);
});

test('M43: retiring a mode keeps its score visible only under its own name', async () => {
  const modes = [{ name: 'A' }, { name: 'B' }];
  const fixture = { resets: [{ name: 'A', from: '2030-01-01', every: 7, until: '2030-01-15' }] };
  const props = { modes, game: fixture, reads: config };
  const html = await results({ ...props, runs: [{ ...run, at: Date.UTC(2030, 0, 10), score: 13200, cycles: null }] });
  assert.match(html, />A<\/button>/);
  assert.match(html, /13,200/);
  assert.match(html, /Stage 3/);
  assert.doesNotMatch(html, /This cycle|chart2/);
  const empty = await results({ ...props, runs: [{ ...run, mode: 'B' }] });
  assert.doesNotMatch(empty, />A<\/button>|<th>Score/);
});

test('mutating one result preserves first-clear targets, untouched games and explicit empty lists', () => {
  const targets = [{ id: 't1', name: 'Example', attempts: [] }];
  const all = { hsr: { targets, runs: [] }, genshin: { targets: [], runs: [run] } };
  const saved = Log.record(all, ['hsr'], 'hsr', read, now).all;
  const removed = Log.applyRun(saved, ['hsr'], 'hsr', { remove: now, mode: read.mode });
  assert.deepEqual(removed, all);
  const overlay = demo.withDemoData({ endgameLog: all }, true, now).endgameLog;
  assert.deepEqual(overlay.hsr.targets, targets);
  assert.deepEqual(overlay.genshin, all.genshin);
});

test('current score uses the confirmed result, not a star count or a guessed cap', async () => {
  const props = { modes: [{ name: 'Pure Fiction' }], runs: [{ ...run, mode: 'Pure Fiction', score: 13200, cycles: null }] };
  assert.match(await results(props), />13,200<\/div><div class="label">This cycle/);
  assert.match(await results({ ...props, runs: [{ ...props.runs[0], sure: false }] }), />Unknown<\/div><div class="label">This cycle/);
});

test('missing cycles stay unknown and a zero-cycle result is never inferred from a decimal or a fraction', () => {
  for (const invalid of ['0.5', '0/3', '0,1', '0:30']) assert.equal(parse('Stage 2 Loops ' + invalid).cycles, null, invalid);
});
