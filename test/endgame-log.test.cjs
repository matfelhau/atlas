// Endgame result log (idea 100): electron/endgame-log.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Log = require('../electron/endgame-log.cjs');

const GAMES = ['genshin', 'hsr'];
const NOW = 1_800_000_000_000;
const MIN = 60_000;
const read = (o = {}) => ({ mode: 'Spiral Abyss', stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 92, teams: { abyssA: ['a', 'b', 'c', 'd'] }, ...o });
const run = (o = {}) => ({ at: NOW, mode: 'Spiral Abyss', stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 92, sure: true, teams: {}, ...o });

test('a valid read is saved as a sure run with the time and the teams', () => {
  const r = Log.record({}, GAMES, 'genshin', read(), NOW);
  assert.equal(r.status, 'saved');
  assert.deepEqual(r.all.genshin.runs, [{ at: NOW, mode: 'Spiral Abyss', score: null, rank: null, cycles: null, stars: 36, starsMax: 36, depth: { floor: 12, chamber: 3 }, conf: 92, sure: true, teams: { abyssA: ['a', 'b', 'c', 'd'] } }]);
});

test('a read with confidence below 70 is stored with sure false, and a null confidence is sure', () => {
  const low = Log.record({}, GAMES, 'genshin', read({ conf: 69 }), NOW);
  assert.equal(low.status, 'unsure');
  assert.equal(low.all.genshin.runs[0].sure, false);
  assert.equal(Log.record({}, GAMES, 'genshin', read({ conf: 70 }), NOW).all.genshin.runs[0].sure, true);
  const none = Log.record({}, GAMES, 'genshin', read({ conf: null }), NOW);
  assert.equal(none.status, 'saved');
  assert.equal(none.all.genshin.runs[0].conf, null);
});

test('the same stars and depth within 10 minutes is unchanged and writes nothing', () => {
  const first = Log.record({}, GAMES, 'genshin', read(), NOW).all;
  const again = Log.record(first, GAMES, 'genshin', read(), NOW + 9 * MIN);
  assert.equal(again.status, 'unchanged');
  assert.equal(again.all, first, 'the same object');
  const changed = Log.record(first, GAMES, 'genshin', read({ stars: 33 }), NOW + 1 * MIN);
  assert.equal(changed.status, 'saved');
  assert.equal(changed.all.genshin.runs.length, 2);
});

test('the same values after 10 minutes are saved again; another mode is never a repeat', () => {
  const first = Log.record({}, GAMES, 'genshin', read(), NOW).all;
  assert.equal(Log.record(first, GAMES, 'genshin', read(), NOW + 10 * MIN).status, 'saved');
  const theater = read({ mode: 'Imaginarium Theater', stars: null, starsMax: null, depth: { act: 8 } });
  assert.equal(Log.record(first, GAMES, 'genshin', theater, NOW + MIN).status, 'saved');
  assert.equal(Log.record(first, GAMES, 'genshin', read({ depth: { floor: 12, chamber: 2 } }), NOW + MIN).status, 'saved', 'another depth is a new run');
});

test('a repeat within 10 minutes across a cycle start is ignored', () => {
  // The rule looks only at the clock: a cycle start between the two reads changes nothing.
  const cycleStart = Date.UTC(2027, 0, 15, 4, 0, 0);
  const first = Log.record({}, GAMES, 'genshin', read(), cycleStart - 3 * MIN).all;
  const again = Log.record(first, GAMES, 'genshin', read(), cycleStart + 5 * MIN);
  assert.equal(again.status, 'unchanged');
  assert.equal(again.all, first, 'the same object');
  assert.equal(again.all.genshin.runs.length, 1);
});

test('an unsure repeat within 10 minutes is ignored too', () => {
  const first = Log.record({}, GAMES, 'genshin', read({ conf: 50 }), NOW).all;
  assert.equal(Log.record(first, GAMES, 'genshin', read({ conf: 50 }), NOW + MIN).status, 'unchanged');
});

test('unknown game, bad reads and a read with neither stars nor depth give null', () => {
  assert.equal(Log.record({}, GAMES, 'nope', read(), NOW), null);
  assert.equal(Log.record({}, GAMES, 'genshin', null, NOW), null);
  assert.equal(Log.record({}, GAMES, 'genshin', read({ stars: null, depth: null }), NOW), null);
  assert.equal(Log.record({}, GAMES, 'genshin', read({ mode: '' }), NOW), null);
  assert.equal(Log.record({}, GAMES, 'genshin', read({ stars: 37 }), NOW), null, 'stars above the max');
  assert.equal(Log.record({}, GAMES, 'genshin', read({ depth: { floor: 13, chamber: 1 } }), NOW), null);
  assert.equal(Log.record({}, GAMES, 'genshin', read({ conf: 101 }), NOW), null);
  assert.equal(Log.record({}, GAMES, 'genshin', read(), 0), null);
});

test('stars only and depth only reads are saved', () => {
  assert.equal(Log.record({}, GAMES, 'genshin', read({ depth: null }), NOW).all.genshin.runs[0].depth, null);
  assert.equal(Log.record({}, GAMES, 'genshin', read({ stars: null, starsMax: null }), NOW).all.genshin.runs[0].stars, null);
});

test('confirm sets sure on that run only, remove deletes that run only', () => {
  let all = Log.record({}, GAMES, 'genshin', read({ conf: 40 }), NOW).all;
  all = Log.record(all, GAMES, 'genshin', read({ stars: 30, conf: 40 }), NOW + 20 * MIN).all;
  const confirmed = Log.applyRun(all, GAMES, 'genshin', { confirm: NOW, mode: 'Spiral Abyss' });
  assert.deepEqual(confirmed.genshin.runs.map((r) => r.sure), [false, true]);
  const removed = Log.applyRun(all, GAMES, 'genshin', { remove: NOW, mode: 'Spiral Abyss' });
  assert.deepEqual(removed.genshin.runs.map((r) => r.at), [NOW + 20 * MIN]);
  assert.equal(all.genshin.runs.length, 2, 'the input is not changed');
});

test('applyRun: unknown at, unknown game, extra keys and wrong types give null', () => {
  const all = Log.record({}, GAMES, 'genshin', read(), NOW).all;
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NOW + 1, mode: 'Spiral Abyss' }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NOW }), null, 'the mode is required');
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NOW, mode: 5 }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NOW, mode: 'Imaginarium Theater' }), null, 'same time, other mode');
  assert.equal(Log.applyRun(all, GAMES, 'hsr', { remove: NOW, mode: 'Spiral Abyss' }), null);
  assert.equal(Log.applyRun(all, GAMES, 'nope', { remove: NOW, mode: 'Spiral Abyss' }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NOW, confirm: NOW, mode: 'Spiral Abyss' }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NOW, mode: 'Spiral Abyss', extra: 1 }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { stars: 36 }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: '1', mode: 'Spiral Abyss' }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', { remove: NaN, mode: 'Spiral Abyss' }), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', 5), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', null), null);
  assert.equal(Log.applyRun(all, GAMES, 'genshin', []), null);
});

test('the log keeps at most 200 runs per game and drops the oldest', () => {
  let all = {};
  for (let i = 0; i < 205; i++) all = Log.record(all, GAMES, 'genshin', read({ stars: i % 30 }), NOW + i * 11 * MIN).all;
  assert.equal(Log.MAX_RUNS, 200);
  const runs = all.genshin.runs;
  assert.equal(runs.length, 200);
  assert.equal(runs[0].at, NOW + 204 * 11 * MIN, 'newest first');
  assert.equal(runs.at(-1).at, NOW + 5 * 11 * MIN, 'the five oldest are gone');
});

test('cleanLog drops invalid runs and sorts newest first', () => {
  const bad = [null, 5, {}, run({ at: -1 }), run({ stars: 1.5 }), run({ mode: 'x'.repeat(61) }), run({ sure: 'yes' }), run({ depth: { floor: 12 } }),
    run({ depth: { floor: 0, chamber: 1 } }), run({ depth: { floor: 1, chamber: 4 } }), run({ depth: { act: 11 } }), run({ depth: { act: 8, floor: 1 } }),
    run({ conf: -1 }), run({ stars: null, depth: null }), run({ teams: [] }), run({ stars: 40, starsMax: 36 })];
  const good = [run({ at: 5 }), run({ at: 9, stars: null, starsMax: null, depth: { act: 3 } })];
  const out = Log.cleanLog({ genshin: { runs: [...bad, ...good] }, hsr: 5, '': { runs: [] }, nested: { runs: 'x' } });
  assert.deepEqual(out.genshin.runs.map((r) => r.at), [9, 5]);
  assert.deepEqual(Object.keys(out).sort(), ['genshin', 'nested']);
  assert.deepEqual(out.nested, { runs: [], targets: [] });
  assert.deepEqual(Log.cleanLog(null), {});
  assert.deepEqual(Log.cleanLog([]), {});
});

test('cleanRun fills defaults and cleans the teams', () => {
  const c = Log.cleanRun({ at: 1, mode: 'M', depth: { act: 2 }, sure: true, teams: { theater: ['a', 'a', 'b', '', 'c', 'd'] }, extra: 1 });
  assert.deepEqual(c, { at: 1, mode: 'M', score: null, rank: null, cycles: null, stars: null, starsMax: null, depth: { act: 2 }, conf: null, sure: true, teams: { theater: ['a', null, 'b', null] } });
  assert.deepEqual(Log.cleanRun({ at: 1, mode: 'M', stars: 3, sure: false }).teams, {});
  assert.equal(Log.cleanRun({ at: 1, mode: 'M', stars: 3, sure: false }).starsMax, null);
});

test('hasRuns tells whether a game has any run', () => {
  assert.equal(Log.hasRuns({}, 'genshin'), false);
  assert.equal(Log.hasRuns(Log.record({}, GAMES, 'genshin', read(), NOW).all, 'genshin'), true);
  assert.equal(Log.hasRuns(Log.record({}, GAMES, 'genshin', read(), NOW).all, 'hsr'), false);
});

// The reader is gated: main passes onEndgame to the scanner only when ENDGAME_READER is true, and it stays off until Mathias supplies screenshots.
test('main keeps the endgame reader behind the ENDGAME_READER flag, off by default, and set-endgame-run takes only confirm and remove', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../electron/main.cjs'), 'utf8');
  assert.match(src, /const ENDGAME_READER = false;/);
  assert.match(src, /endgame: ENDGAME_READER \?/, 'the handler is only wired when the flag is on, so the scanner never reads the screen');
  assert.match(src, /ipcMain\.handle\('set-endgame-run'/);
  assert.match(src, /EndgameLog\.applyRun\(/);
  const pre = require('fs').readFileSync(require('path').join(__dirname, '../electron/preload.cjs'), 'utf8');
  assert.match(pre, /setEndgameRun: \(gameId, value\) => ipcRenderer\.invoke\('set-endgame-run', gameId, value\)/);
});

test('two modes with the same timestamp: remove and confirm only touch the run of the given mode', () => {
  const theater = { mode: 'Imaginarium Theater', stars: null, starsMax: null, depth: { act: 8 }, conf: 40, teams: {} };
  let all = Log.record({}, GAMES, 'genshin', read({ conf: 40 }), NOW).all;
  all = Log.record(all, GAMES, 'genshin', theater, NOW).all;
  assert.equal(all.genshin.runs.length, 2);
  const removed = Log.applyRun(all, GAMES, 'genshin', { remove: NOW, mode: 'Imaginarium Theater' });
  assert.deepEqual(removed.genshin.runs.map((r) => r.mode), ['Spiral Abyss']);
  const kept = Log.applyRun(all, GAMES, 'genshin', { confirm: NOW, mode: 'Spiral Abyss' });
  assert.deepEqual(kept.genshin.runs.map((r) => [r.mode, r.sure]).sort(), [['Imaginarium Theater', false], ['Spiral Abyss', true]]);
});

test('two reads of one mode at the same millisecond keep distinct ids', () => {
  let all = Log.record({}, GAMES, 'genshin', read(), NOW).all;
  all = Log.record(all, GAMES, 'genshin', read({ stars: 30 }), NOW).all;
  const ats = all.genshin.runs.map((r) => r.at);
  assert.equal(new Set(ats).size, 2);
  const removed = Log.applyRun(all, GAMES, 'genshin', { remove: ats[0], mode: 'Spiral Abyss' });
  assert.equal(removed.genshin.runs.length, 1);
});

const { cleanAttempt, cleanTargets, cleanLog, applyTarget } = require('../electron/endgame-log.cjs');

const teams = { a: ['a', 'b', 'b'], empty: [] };
const apply = (all, action, at = 10) => applyTarget(all, ['g'], 'g', action, at, teams);
const attempt = (won, slot = 'a') => ({ attempt: { id: 't10', slot, won, note: 'x'.repeat(121) } });

test('target actions preserve runs and other games, including colliding timestamps', () => {
  const runs = [run()];
  const all = { g: { runs }, other: { runs: [1], targets: [] } };
  const a = apply(all, { add: '  Challenge ' });
  const b = apply(a, { add: 'Again' });
  assert.deepEqual(b.g.targets.map(t => [t.id, t.name]), [['t10', 'Challenge'], ['t11', 'Again']]);
  assert.equal(b.g.runs, runs);
  assert.deepEqual(b.other, all.other);
  assert.deepEqual(apply(b, { remove: 't11' }), a);
  assert.deepEqual(cleanLog(all).g, { runs: runs.map(r => ({ ...r, score: null, rank: null, cycles: null })), targets: [] });
  assert.deepEqual(all.g, { runs });
  for (const bad of [{ add: ' ' }, { remove: 't12' }, { undo: 't10' }, { add: 'X', undo: 't10' },
    attempt(false, 'missing'), attempt(false, 'constructor'), attempt('yes')]) assert.equal(apply(a, bad), null);
  assert.equal(applyTarget(a, ['g'], 'x', { add: 'x' }, 1, teams), null);
});

test('snapshot is independent, win locks attempts and undo reopens', () => {
  const a = apply({}, { add: 'Test' });
  const b = apply(a, attempt(false));
  const c = apply(b, attempt(true, 'empty'));
  const [fail, win] = c.g.targets[0].attempts;
  assert.deepEqual(fail, { at: 10, won: false, team: ['a','b',null,null], note: 'x'.repeat(120) });
  assert.notEqual(fail.team, teams.a);
  assert.deepEqual(win.team, [null,null,null,null]);
  assert.equal(apply(c, attempt(false)), null);
  assert.deepEqual(apply(c, { undo: 't10' }), b);
  assert.deepEqual(apply(b, { undo: 't10' }), a);
  assert.equal(apply(c, { remove: 't10' }).g.targets.length, 0);
  assert.deepEqual(cleanLog(JSON.parse(JSON.stringify(c))), c);
});

test('clock rollback cannot insert a win before a failure and break undo', () => {
  const failed = apply(apply({}, { add: 'Test' }), attempt(false), 3);
  assert.equal(apply(failed, attempt(true), 2), null);
  const won = apply(failed, attempt(true), 3);
  assert.deepEqual(won.g.targets[0].attempts.map(a => [a.at, a.won]), [[3, false], [3, true]]);
  assert.deepEqual(apply(won, { undo: 't10' }), failed);
});

test('cleaning and both caps', () => {
  const row = { id: 't10', name: 'X', attempts: [{ at: 2, won: true }, { won: false }, { at: 1, won: false }] };
  assert.equal(cleanAttempt({ at: -1, won: false }), null);
  const cleaned = cleanTargets([row, row, { ...row, id: 'bad' }]);
  assert.equal(cleaned.length, 1);
  assert.deepEqual(cleaned[0].attempts.map(a => a.at), [1, 2]);
  let state = {};
  for (let i = 0; i < 20; i++) state = apply(state, { add: 'Test' });
  assert.equal(apply(state, { add: 'Over' }), null);
  state.g.targets[0].attempts = Array(200).fill({ at: 5, won: false });
  assert.equal(apply(state, attempt(true)), null);
});

test('scanner, confirmation and deletion preserve manual targets and other games', () => {
  const targets = [{ id: 't1', name: 'Boss', attempts: [] }];
  const all = { genshin: { targets }, hsr: { targets } };
  const recorded = Log.record(all, GAMES, 'genshin', read({ conf: 1 }), NOW).all;
  assert.deepEqual(recorded.genshin.targets, targets);
  const logged = Log.applyTarget(recorded, GAMES, 'genshin', { attempt: { id: 't1', slot: 'a', won: true } }, NOW, teams);
  assert.deepEqual(logged.genshin.runs, recorded.genshin.runs);
  const confirmed = Log.applyRun(logged, GAMES, 'genshin', { confirm: NOW, mode: 'Spiral Abyss' });
  assert.equal(confirmed.genshin.runs[0].sure, true);
  const removed = Log.applyRun(confirmed, GAMES, 'genshin', { remove: NOW, mode: 'Spiral Abyss' });
  assert.deepEqual(removed.genshin, { runs: [], targets: logged.genshin.targets });
  assert.deepEqual(removed.hsr.targets, targets);
});

test('only configured slots are accepted, with empty slots allowed before Teams has been saved', async () => {
  const games = [require('../electron/games/genshin.cjs')];
  const { TEAMS } = await import('../src/games/genshin-teams.js');
  assert.deepEqual(games[0].firstClearSlots, TEAMS.groups.flatMap(g => g.slots.map(s => s.key)));
  const all = Log.saveTarget({}, games, 'genshin', { add: 'Boss' }, 10);
  assert.equal(Log.saveTarget(all, games, 'genshin', attempt(false, 'fake'), 11, { fake: ['x'] }), null);
  const action = attempt(false, 'overworld');
  const logged = team => Log.saveTarget(all, games, 'genshin', action, 11, team).genshin.targets[0].attempts[0];
  assert.deepEqual(logged().team, [null, null, null, null]);
  assert.deepEqual(logged({ overworld: ['mine'] }).team, ['mine', null, null, null]);
  assert.equal(Log.saveTarget(all, games, 'genshin', { attempt: { ...action.attempt, team: ['spoof'] } }, 11), null);
  assert.equal(Log.saveTarget(all, [{ id: 'hsr' }], 'hsr', { add: 'X' }, 1), null);
});

test('target IPC uses the saved roster and returns the authoritative state after saving', () => {
  const fs = require('node:fs');
  const src = fs.readFileSync(require.resolve('../electron/main.cjs'), 'utf8');
  const body = src.split("ipcMain.handle('set-endgame-target', ")[1]?.split('\n});')[0];
  assert.ok(body);
  const calls = [];
  const store = { data: { teams: { genshin: { abyssA: ['real'] } } }, save: () => calls.push('save') };
  const handler = require('node:vm').runInNewContext('(' + body + '\n})', {
    games: [require('../electron/games/genshin.cjs')], store, EndgameLog: Log, push: () => calls.push('push'),
  });
  assert.equal(handler(null, 'genshin', { add: 'Mine' }), true);
  const id = store.data.endgameLog.genshin.targets[0].id;
  assert.equal(handler(null, 'genshin', { attempt: { id, slot: 'abyssA', won: false } }), true);
  assert.equal(handler(null, 'genshin', { remove: 't0' }), false);
  assert.deepEqual(calls, ['save', 'push', 'save', 'push']);
  assert.equal(store.data.endgameLog.genshin.targets[0].attempts[0].team[0], 'real');
  assert.match(fs.readFileSync(require.resolve('../electron/preload.cjs'), 'utf8'), /setEndgameTarget: .*invoke\('set-endgame-target', gameId, value\)/);
});
