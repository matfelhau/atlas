import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import demo from '../electron/demo.cjs';
import { slotKeys } from '../src/teams.js';
import { TEAMS } from '../src/games/genshin-teams.js';
import { buildsByChar } from '../src/roster.js';
import { tallyTeams, tallyEndgame, tallyParty, builtIds, rank, periodRange, defaultSource, reasonText } from '../src/mostUsed.js';

const require = createRequire(import.meta.url);
const characters = ['B', 'A', 'C', 'D', 'E'].map(name => ({ id: name.toLowerCase(), name }));
const teams = { first: ['a', 'a', 'b'], empty: [null], second: ['b'], unknown: ['z'] };

test('only filled slots count, once per character per team', () => {
  assert.deepEqual(tallyTeams(teams, ['first', 'empty', 'second']), { total: 2, counts: { a: 1, b: 2 } });
  assert.deepEqual(tallyTeams({}, ['first']), { total: 0, counts: {} });
});

test('whole share, alphabetical ties and only owned level 80+ bench characters', () => {
  const built = builtIds({ c: { level: 80 }, d: { level: 79 }, e: { level: 90 }, f: {} });
  assert.deepEqual([...built], ['c', 'e']);
  const rows = rank({ total: 3, counts: { a: 2, b: 2 } }, characters, ['c', 'd'], built);
  assert.deepEqual(rows.map(r => [r.name, r.share, r.bench]), [['A', 67, false], ['B', 67, false], ['C', 0, true]]);
  assert.deepEqual(rank(tallyTeams({}, []), characters, ['c'], built).map(r => r.share), [0]);
});

test('demo ranks Bennett first, four at half, eight at a quarter and one unused build', () => {
  const chars = require('../src/data/genshin-characters.json');
  const details = require('../src/data/genshin-details.json').characters;
  const builds = buildsByChar(chars, require('../electron/builds.cjs').builds({ demo: true }, null, {}), c => details[c.id]);
  const tally = tallyTeams(demo.TEAMS, slotKeys(TEAMS));
  const rows = rank(tally, chars, demo.OWNED, builtIds(builds));
  assert.equal(tally.total, 4);
  assert.deepEqual(rows.filter(r => r.share === 50).map(r => r.name), ['Bennett', 'Fischl', 'Sucrose', 'Zhongli']);
  assert.equal(rows.filter(r => r.share === 25).length, 8);
  assert.equal(rows.filter(r => r.bench).length, 1);
  assert.equal(builds[rows.at(-1).id].level, 90);
});

test('periods cover complete local days through tonight, including month changes', () => {
  const now = +new Date(2026, 3, 2, 0, 1);
  const to = +new Date(2026, 3, 3);
  for (const n of [7, 30, 90]) assert.deepEqual(periodRange(n + 'D', now), { from: +new Date(2026, 3, 3 - n), to });
  assert.deepEqual(periodRange('All', now), { from: null, to });
});

test('endgame slots and party reads stay separate over half-open intervals', () => {
  const from = +new Date(2026, 2, 31);
  const to = +new Date(2026, 3, 2);
  const runs = [from - 1, from, to].map(at => ({ at, teams: [['a', 'b'], [], ['b']] }));
  assert.deepEqual(tallyEndgame(runs, from, to), { total: 2, counts: { a: 1, b: 2 } });
  assert.equal(tallyEndgame(runs, null, to).total, 4);
  const read = { n: 3, chars: { a: 1, b: 2 } };
  assert.deepEqual(tallyParty({ '2026-03-31': read, '2026-04-01': read, '2026-04-02': read }, from, to), { total: 6, counts: { a: 2, b: 4 } });
  assert.equal(tallyParty({}, null, to).total, 0);
});

test('source priority uses available data only, and explanations identify the source', () => {
  const sources = ['teams', 'endgame', 'play'];
  assert.equal(defaultSource(sources, { play: true, endgame: true }), 'play');
  assert.equal(defaultSource(sources, { endgame: true, teams: true }), 'endgame');
  assert.equal(defaultSource(['teams'], { play: true }), 'teams');
  assert.equal(defaultSource(sources, {}), 'teams');
  const row = { count: 2, total: 4 };
  assert.deepEqual(sources.map(s => reasonText(row, s)), ['In 2 of 4 saved teams', 'In 2 of 4 endgame teams', 'In party in 2 of 4 reads']);
  const bench = { bench: true, level: 80 };
  assert.equal(reasonText(bench, 'teams'), 'Level 80, not in any team');
  assert.equal(reasonText(bench, 'play'), 'Level 80, not seen in the party');
});
