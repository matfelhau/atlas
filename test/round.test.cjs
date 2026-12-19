// Daily round (spec 147): pure logic in electron/round.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../electron/round.cjs');
const settings = require('../electron/settings.cjs');

const T = new Date(2026, 11, 18, 21, 5).getTime();
const S = (...ids) => new Set(ids);
const status = (round) => round.games.map((g) => `${g.id}:${g.status}`).join(' ');

test('start: first game not running is launched and becomes current', () => {
  const r = R.start(['genshin', 'hsr'], S(), T);
  assert.equal(r.launch, 'genshin');
  assert.equal(status(r), 'genshin:current hsr:pending');
  assert.equal(r.day, '2026-12-18');
  assert.equal(r.startedAt, T);
});

test('start: a game that already runs is not launched', () => {
  const r = R.start(['genshin', 'hsr'], S('genshin'), T);
  assert.equal(r.launch, null);
  assert.equal(status(r), 'genshin:running hsr:pending');
  assert.equal(r.games[0].seenAt, T);
});

test('start: empty or bad order gives no games and no launch', () => {
  for (const v of [[], null, 'x']) {
    const r = R.start(v, S(), T);
    assert.deepEqual(r.games, []);
    assert.equal(r.launch, null);
  }
  assert.equal(status(R.start(['a', 'a', 3], S(), T)), 'a:current');
});

test('tick: seen once gives running, one miss keeps running, two misses give done with lastSeen', () => {
  let r = R.start(['genshin', 'hsr'], S(), T);
  r = R.tick(r, S('genshin'), T + 20e3);
  assert.equal(r.games[0].status, 'running');
  assert.equal(r.games[0].seenAt, T + 20e3);
  r = R.tick(r, S('genshin'), T + 40e3);
  r = R.tick(r, S(), T + 60e3);
  assert.equal(r.games[0].status, 'running', 'one missed check does not end a game');
  r = R.tick(r, S('genshin'), T + 80e3);
  assert.equal(r.games[0].misses, 0, 'seen again resets the misses');
  r = R.tick(r, S(), T + 100e3);
  r = R.tick(r, S(), T + 120e3);
  assert.equal(r.games[0].status, 'done');
  assert.equal(r.games[0].lastSeen, T + 80e3);
  assert.equal(r.games[1].status, 'current', 'the next pending game becomes current, never launched');
  assert.equal(r.launch, undefined);
});

test('tick: nothing changes returns the same object', () => {
  const r = R.start(['genshin'], S(), T);
  assert.equal(R.tick(r, S(), T + 20e3), r);
  assert.equal(R.tick(null, S(), T), null);
});

test('tick: a later pending game running while the current is not makes it current, the earlier stays pending', () => {
  const r = R.tick(R.start(['genshin', 'hsr', 'zzz'], S(), T), S('hsr'), T + 20e3);
  assert.equal(status(r), 'genshin:pending hsr:running zzz:pending');
  const next = R.tick(r, S(), T + 40e3);
  const done = R.tick(next, S(), T + 60e3);
  assert.equal(status(done), 'genshin:current hsr:done zzz:pending');
});

test('tick: a failed game that is then seen running continues', () => {
  let r = R.fail(R.start(['genshin'], S(), T), 'genshin');
  assert.equal(r.games[0].status, 'failed');
  r = R.tick(r, S('genshin'), T + 20e3);
  assert.equal(r.games[0].status, 'running');
});

test('skip: moves on, and on the last pending game the round is finished', () => {
  let r = R.start(['genshin', 'hsr'], S(), T);
  r = R.skip(r, T + 1);
  assert.equal(status(r), 'genshin:skipped hsr:current');
  assert.equal(R.finished(r), false);
  r = R.skip(r, T + 2);
  assert.equal(status(r), 'genshin:skipped hsr:skipped');
  assert.equal(R.finished(r), true);
  assert.equal(r.endedAt, T + 2);
  assert.equal(R.skip(r, T + 3), r);
  assert.equal(R.skip(null, T), null);
});

test('end: keeps done games, running becomes done, the rest is skipped', () => {
  let r = R.start(['genshin', 'hsr', 'zzz'], S('genshin'), T);
  r = R.tick(r, S(), T + 20e3);
  r = R.tick(r, S(), T + 40e3);
  assert.equal(r.games[0].status, 'done');
  r = R.tick(r, S('hsr'), T + 60e3);
  const e = R.end(r, T + 80e3);
  assert.equal(status(e), 'genshin:done hsr:done zzz:skipped');
  assert.equal(e.endedAt, T + 80e3);
  assert.equal(R.tick(e, S('zzz'), T + 100e3), e, 'an ended round ignores the process list');
  assert.equal(R.end(e, T + 90e3), e);
  assert.equal(R.finished(e), true);
});

test('fail: only the current game fails; the round waits', () => {
  let r = R.start(['genshin', 'hsr'], S(), T);
  r = R.fail(r, 'hsr');
  assert.equal(status(r), 'genshin:current hsr:pending');
  r = R.fail(r, 'genshin');
  assert.equal(status(r), 'genshin:failed hsr:pending');
  assert.equal(R.finished(r), false);
  assert.equal(R.current(r).id, 'genshin');
  assert.equal(status(R.skip(r, T)), 'genshin:skipped hsr:current');
});

test('forToday: a round from an earlier day is gone', () => {
  const r = R.start(['genshin'], S(), T);
  assert.equal(R.forToday(r, T + 3600e3), r);
  assert.equal(R.forToday(r, new Date(2026, 11, 19, 0, 1).getTime()), null);
  assert.equal(R.forToday(null, T), null);
});

test('validOrder: rejects duplicates, non-strings, bad ids and more than 20', () => {
  assert.equal(R.validOrder([]), true);
  assert.equal(R.validOrder(['genshin', 'hsr']), true);
  assert.equal(R.validOrder(['genshin', 'genshin']), false);
  assert.equal(R.validOrder(['genshin', 3]), false);
  assert.equal(R.validOrder(['Bad Id']), false);
  assert.equal(R.validOrder('genshin'), false);
  assert.equal(R.validOrder(Array.from({ length: 21 }, (_, i) => `g${i}`)), false);
  assert.equal(R.validOrder(Array.from({ length: 20 }, (_, i) => `g${i}`)), true);
});

test('validPaths: absolute paths only, objects only', () => {
  assert.equal(R.validPaths({}), true);
  assert.equal(R.validPaths({ genshin: 'C:\\Games\\GenshinImpact.exe' }), true);
  assert.equal(R.validPaths({ genshin: 'D:/Games/GenshinImpact.exe' }), true);
  assert.equal(R.validPaths({ genshin: 'GenshinImpact.exe' }), false);
  assert.equal(R.validPaths({ genshin: '..\\GenshinImpact.exe' }), false);
  assert.equal(R.validPaths({ genshin: 5 }), false);
  assert.equal(R.validPaths({ genshin: `C:\\${'a'.repeat(400)}` }), false);
  assert.equal(R.validPaths({ 'Bad Id': 'C:\\a.exe' }), false);
  for (const v of [null, [], 'x', 3]) assert.equal(R.validPaths(v), false);
});

test('pathMatches: case-insensitive on the file name, rejects a launcher', () => {
  const game = { processes: ['GenshinImpact.exe', 'YuanShen.exe'] };
  assert.equal(R.pathMatches(game, 'C:\\Games\\Genshin Impact\\Genshin Impact game\\genshinimpact.EXE'), true);
  assert.equal(R.pathMatches(game, '/opt/yuanshen.exe'), true);
  assert.equal(R.pathMatches(game, 'C:\\Games\\Genshin Impact\\launcher.exe'), false);
  assert.equal(R.pathMatches(game, 'C:\\Games\\GenshinImpact.exe.bak'), false);
  assert.equal(R.pathMatches(game, ''), false);
  assert.equal(R.pathMatches(game, null), false);
  assert.equal(R.pathMatches({}, 'a.exe'), false);
});

test('settings: both keys have defaults and cleaners; bad values fall back', () => {
  const d = settings.read({ settings: {} });
  assert.deepEqual(d.roundOrder, []);
  assert.deepEqual(d.gamePaths, {});
  const ok = settings.read({ settings: { roundOrder: ['hsr'], gamePaths: { hsr: 'C:\\g\\StarRail.exe' } } });
  assert.deepEqual(ok.roundOrder, ['hsr']);
  assert.equal(ok.gamePaths.hsr, 'C:\\g\\StarRail.exe');
  const bad = settings.read({ settings: { roundOrder: ['a', 'a'], gamePaths: { hsr: 'rel.exe' } } });
  assert.deepEqual(bad.roundOrder, []);
  assert.deepEqual(bad.gamePaths, {});
  assert.equal(settings.valid('roundOrder', ['a', 'a']), false);
  assert.equal(settings.valid('gamePaths', { a: 'C:\\a.exe' }), true);
});

test('no code path sends input to a game or passes arguments: openPath is called once, in launchGame', () => {
  const fs = require('fs');
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'electron', 'main.cjs'), 'utf8');
  const launches = [...src.matchAll(/shell\.openPath\(([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(launches.includes('file'), 'the game file comes from settings');
  const body = src.slice(src.indexOf('async function launchGame'), src.indexOf("ipcMain.handle('round'"));
  assert.match(body, /shell\.openPath\(file\)/, 'launchGame calls openPath with the file only');
  assert.equal(/sendInputEvent|robot|SendKeys|keybd_event/i.test(src + fs.readFileSync(require('path').join(__dirname, '..', 'electron', 'round.cjs'), 'utf8')), false);
});

test('launchFile: a saved path with the wrong file name is never launched (spec 147 review)', () => {
  const game = { id: 'genshin', processes: ['GenshinImpact.exe'] };
  assert.equal(R.launchFile(game, { genshin: 'C:\\Windows\\System32\\cmd.exe' }), null);
  assert.equal(R.launchFile(game, { genshin: 'C:\\Games\\launcher.exe' }), null);
  assert.equal(R.launchFile(game, { genshin: 'C:\\Games\\genshinimpact.exe' }), 'C:\\Games\\genshinimpact.exe');
  assert.equal(R.launchFile(game, {}), null);
  assert.equal(R.launchFile(undefined, { genshin: 'C:\\a\\GenshinImpact.exe' }), null);
});

test('pathsMatch: set-setting rejects gamePaths whose file name is not the game\'s process or whose game is unknown', () => {
  const gs = [{ id: 'genshin', processes: ['GenshinImpact.exe'] }, { id: 'hsr', processes: ['StarRail.exe'] }];
  assert.equal(R.pathsMatch(gs, { genshin: 'C:\\g\\GenshinImpact.exe', hsr: 'D:\\StarRail.exe' }), true);
  assert.equal(R.pathsMatch(gs, {}), true);
  assert.equal(R.pathsMatch(gs, { genshin: 'C:\\Windows\\System32\\cmd.exe' }), false);
  assert.equal(R.pathsMatch(gs, { genshin: 'D:\\StarRail.exe' }), false, 'another game\'s program file');
  assert.equal(R.pathsMatch(gs, { nope: 'C:\\GenshinImpact.exe' }), false);
  assert.equal(R.pathsMatch(gs, null), false);
});

test('main wires the checks: launchGame uses launchFile before openPath, set-setting uses pathsMatch', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'electron', 'main.cjs'), 'utf8');
  const body = src.slice(src.indexOf('async function launchGame'), src.indexOf("ipcMain.handle('round'"));
  assert.ok(body.indexOf('Round.launchFile(') > -1 && body.indexOf('Round.launchFile(') < body.indexOf('shell.openPath(file)'));
  assert.match(src, /ipcMain\.handle\('set-setting'[^\n]*Round\.pathsMatch\(games, value\)/);
});

test('tick: a failed earlier game goes back to pending when a later game takes over, and Skip skips the running one', () => {
  let r = R.start(['a', 'b'], S(), T);
  r = R.fail(r, 'a');
  assert.equal(status(r), 'a:failed b:pending');
  r = R.tick(r, S('b'), T + 1000);
  assert.equal(status(r), 'a:pending b:running');
  assert.equal(R.current(r).id, 'b');
  r = R.skip(r, T + 2000);
  assert.equal(status(r), 'a:current b:skipped');
  assert.equal(R.current(r).id, 'a');
});

// Codex on #301: B seen while A is still closing must not wait as "current" with a Start button.
test('B seen twice while A closes becomes running, never current', () => {
  const T = 1765000000000;
  let r = R.start(['a', 'b'], new Set(['a']), T);
  r = R.tick(r, new Set(['b']), T + 20e3); // A missed once, B already open
  assert.deepEqual(r.games.map((g) => g.status), ['running', 'pending']);
  r = R.tick(r, new Set(['b']), T + 40e3); // A closed: B is promoted and seen in the same check
  assert.deepEqual(r.games.map((g) => g.status), ['done', 'running']);
  assert.equal(r.games[1].seenAt, T + 40e3);
});

test('Skip is bound to its own row when two games run', () => {
  const T = 1765000000000;
  let r = R.start(['a', 'b', 'c'], new Set(['a', 'b']), T);
  assert.deepEqual(r.games.map((g) => g.status), ['running', 'running', 'pending']);
  const skipB = R.skip(r, T + 1, 'b');
  assert.deepEqual(skipB.games.map((g) => g.status), ['running', 'skipped', 'pending']);
  const skipA = R.skip(r, T + 1, 'a');
  assert.deepEqual(skipA.games.map((g) => g.status), ['skipped', 'running', 'pending']);
  assert.equal(R.skip(r, T + 1, 'c'), r, 'a pending row has no Skip');
  assert.equal(R.skip(r, T + 1, 'zzz'), r, 'unknown id changes nothing');
});

// Codex on #301 (f776529): Start A, open B, skip A. B is open, so it is running, never current with Start.
test('skipping A while B is already open makes B running', () => {
  const T = 1765000000000;
  let r = R.start(['a', 'b', 'c'], new Set(), T); // A is current (launch sent)
  r = R.tick(r, new Set(['a']), T + 20e3);
  r = R.tick(r, new Set(['a', 'b']), T + 40e3); // B opened while A runs: stays pending
  assert.deepEqual(r.games.map((g) => g.status), ['running', 'pending', 'pending']);
  const s = R.skip(r, T + 50e3, 'a', new Set(['a', 'b']));
  assert.deepEqual(s.games.map((g) => g.status), ['skipped', 'running', 'pending']);
  assert.equal(s.games[1].seenAt, T + 50e3);
  // The same skip with B not open still promotes B to current (Start).
  assert.deepEqual(R.skip(r, T + 50e3, 'a', new Set(['a'])).games.map((g) => g.status), ['skipped', 'current', 'pending']);
  // Without a process list skip keeps the old order.
  assert.deepEqual(R.skip(r, T + 50e3, 'a').games.map((g) => g.status), ['skipped', 'current', 'pending']);
});

test('skipping A while a later game C is open makes C running and leaves B pending', () => {
  const T = 1765000000000;
  let r = R.start(['a', 'b', 'c'], new Set(['a']), T);
  const s = R.skip(r, T + 1, 'a', new Set(['a', 'c']));
  assert.deepEqual(s.games.map((g) => g.status), ['skipped', 'pending', 'running']);
});

// Codex on #301 (f776529): close A while C is seen twice. C is the open game, so it runs; B is not offered Start.
test('closing A while C is open makes C running, not B current', () => {
  const T = 1765000000000;
  let r = R.start(['a', 'b', 'c'], new Set(['a']), T);
  r = R.tick(r, new Set(['c']), T + 20e3); // A missed once, C open
  assert.deepEqual(r.games.map((g) => g.status), ['running', 'pending', 'pending']);
  r = R.tick(r, new Set(['c']), T + 40e3); // A closed
  assert.deepEqual(r.games.map((g) => g.status), ['done', 'pending', 'running']);
  assert.equal(R.current(r).id, 'c');
  r = R.tick(r, new Set(), T + 60e3);
  r = R.tick(r, new Set(), T + 80e3); // C closed: B is next in order
  assert.deepEqual(r.games.map((g) => g.status), ['done', 'current', 'done']);
});
