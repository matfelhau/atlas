import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import Log from '../electron/endgame-log.cjs';
import games from '../electron/games/index.cjs';
import { features } from '../src/games/registry.js';
import * as E from '../src/endgame.js';

const read = { label: 'Fixture', starsMax: null, score: true, ranks: ['X', 'Y'] };
const game = { id: 'fixture', name: 'Example', processes: ['Example.exe'], accent: '#112233', features: ['endgame'],
  servers: [{ id: 'example', name: 'Example', utcOffset: 1 }],
  resets: [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }], endgameRead: { A: read } };
const modes = [{ name: 'A', halves: [] }];
const at = month => Date.UTC(2030, month, 1, 3);
const now = at(5);
const run = (month, score, extra) => ({ mode: 'A', at: at(month), sure: true, stars: null, score, ...extra });
const rows = runs => E.resultRows(runs, game, 'A');
const done = (runs, config = read, time = now) => E.cycleDone(rows(runs), config, game, 'A', time);

test('optional mode fields validate without requiring depth or a scanner', () => {
  const validate = changes => games.validate({ ...game, endgameRead: { A: { ...read, ...changes } } });
  assert.doesNotThrow(() => validate({}));
  for (const changes of [{ score: 1 }, { label: null }, { ranks: 'X' }, { ranks: [] }, { ranks: ['X','X'] },
    { ranks: [' '] }, { ranks: ['LONG'] }, { ranks: ['1','2','3','4','5','6','7'] }]) {
    assert.throws(() => validate(changes), /endgameRead/);
  }
});

test('log accepts rank alone, compares it for repeats and enforces limits', () => {
  const add = (all, rank) => Log.record(all, ['fixture'], 'fixture', { mode: 'A', rank, conf: 95 }, now);
  const first = add({}, 'X');
  assert.equal(first.status, 'saved');
  assert.equal(add(first.all, 'X').status, 'unchanged');
  assert.equal(add(first.all, 'Y').all.fixture.runs.length, 2);
  for (const rank of ['LONG', '', ' ', 1]) assert.equal(add({}, rank), null);
  assert.equal(Log.cleanRun(run(5, 99_999_999)).score, 99_999_999);
  for (const n of [-1, 100_000_000]) assert.equal(Log.cleanRun(run(5, n)), null);
});

test('rank tie-break and zero cycles survive both input orders', () => {
  const high = run(5, 0, { rank: 'X', stars: 36, cycles: 0 });
  for (const cycles of [1, null]) {
    const low = run(5, 10, { at: now + 1, rank: 'Y', stars: 36, cycles });
    for (const list of [[high, low], [low, high]]) {
      assert.equal(rows(list)[0].run, high);
      const legacy = list.map(r => ({ ...r, rank: null }));
      assert.equal(E.resultRows(legacy, { ...game, endgameRead: { A: { value: 'stars' } } }, 'A')[0].run.cycles, 0);
      assert.equal(E.resultRows(list.map(r => ({ ...r, cycles: null })), game, 'A')[0].run.rank, 'X');
    }
  }
});

test('only adjacent cycles with sure scores give changes, including zero', () => {
  const list = rows([run(5, 4), run(4, 0), run(3, 3), run(2, 3), run(0, 99, { sure: false })]);
  assert.deepEqual(list.map(r => r.change), [4, -3, 0, null, null]);
  assert.equal(E.resultStats(list, read, game, 'A', now).bestScore, 4);
  assert.equal(rows([run(5, 1), run(3, 2)])[0].change, null);
  assert.equal(rows([run(5, 1), run(4, 2, { sure: false })])[0].change, null);
});

test('any sure top rank or full stars finishes only its cycle', () => {
  const top = run(5, 0, { rank: 'X' });
  assert.equal(done([top]), true);
  assert.equal(done([top], read, now - 1), false);
  assert.equal(done([{ ...top, at: now - 1 }]), false);
  assert.equal(done([{ ...top, rank: 'Y' }]), false);
  assert.equal(done([{ ...top, sure: false }]), false);
  const full = run(5, 10, { stars: 2 });
  assert.equal(done([full], { starsMax: 2 }), true);
  assert.equal(done([full, top]), true);
  assert.equal(E.resultStats(rows([full, top]), read, game, 'A', now).bestScore, 10);
});

test('rank and score widget, unknown, changes and home link', async () => {
  const runs = [run(5, 38420, { rank: 'X' }), run(4, 36270, { rank: 'Y' }), run(3, null, { rank: 'Y' })];
  const html = await render('../../src/pages/EndgameResults.jsx', { game, modes, read, runs, now, capsHref: '#/' }, 'ResultsView');
  for (const text of ['<th>Score', '<th>Rank', 'Best score', '38,420', '2,150 more than last cycle',
    'Done this cycle.', 'class="chip up">X', 'class="chip">Y', 'Unknown', 'href="#/"', 'Open Home']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /primary|Full clears in a row|Team|chip down/);
});

test('endgame-only modules, empty page and weekly link', async () => {
  const mod = { endgame: { modes, cycles: [] } };
  const page = '../../src/pages/Endgame.jsx';
  assert.deepEqual(features({ ...game, endgameRead: undefined }, { fixture: mod }), ['endgame']);
  const empty = await render(page, { game: { ...game, endgameRead: undefined }, mod });
  assert.match(empty, /Nothing to show here yet.*Results appear when the scanner/);
  assert.doesNotMatch(empty, /button/);
  const html = await render(page, { game: { ...game, weeklyCaps: [{}] }, mod, results: { runs: [run(5, 1)] } });
  assert.match(html, /Weekly progress is under Reset lanes on Home/);
  assert.doesNotMatch(html, /Weekly bosses|Readiness/);
});

test('rank alone shows the current rank, while score alone waits for confirmation', async () => {
  const view = (config, runs) => render('../../src/pages/EndgameResults.jsx', { game, modes, read: config, runs, now }, 'ResultsView');
  const rank = await view({ ranks: ['X', 'Y'], starsMax: null }, [run(5, null, { rank: 'Y' })]);
  assert.match(rank, /class="big">Y<.*This cycle/);
  assert.doesNotMatch(rank, /<th>Score|Done this cycle/);
  const score = { score: true, starsMax: null };
  const all = { fixture: { runs: [run(5, 100, { sure: false }), run(4, 0)] } };
  const before = await view(score, all.fixture.runs);
  assert.match(before, />0<.*Best score/);
  assert.doesNotMatch(before, /<th>Rank|more than last cycle/);
  const after = Log.applyRun(all, ['fixture'], 'fixture', { mode: 'A', confirm: now });
  assert.match(await view(score, after.fixture.runs), /100 more than last cycle/);
});

test('no weekly table without plan and details or standalone boss data', async () => {
  const html = await render('../../src/pages/Endgame.jsx', {
    game: { ...game, weeklyBosses: { name: 'Weekly fixture' } }, mod: { endgame: { modes } },
  });
  assert.doesNotMatch(html, /Weekly fixture/);
});

test('mixed modes show the cycle score used for the difference even if the top rank had a lower score', async () => {
  const runs = [run(5, 3, { rank: 'X' }), run(5, 10, { rank: 'Y', at: now + 1 }), run(4, 7)];
  const html = await render('../../src/pages/EndgameResults.jsx', { game, modes, read, runs, now }, 'ResultsView');
  assert.match(html, /class="num">10<.*3 more than last cycle/);
  assert.match(html, />10<.*This cycle/);
});
