// Spec 194: server choice per game (electron/servers.cjs).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../electron/servers.cjs');
const settings = require('../electron/settings.cjs');

const EU = { id: 'europe', name: 'Europe', utcOffset: 1 };
const AS = { id: 'asia', name: 'Asia', utcOffset: 8 };
const game = {
  id: 'g', servers: [EU, AS],
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [] },
  resets: [{ name: 'A', monthly: 16, at: '04:00 UTC+1' }, { name: 'B', monthly: 1, at: '10:00 UTC+8' }],
  expiring: [{ id: 'e', name: 'E', kind: 'claim', monthly: 3, at: '04:00 UTC+1' }],
  patches: { open: '11:00 UTC+8', phase2At: '18:00 UTC+1' },
  checkin: { reset: { hour: 0, utcOffset: 8 } },
};

test('gameServers validation: object, id pattern, 100 cap, wrong types', () => {
  const ok = (v) => S.SETTINGS.valid.gameServers(v);
  assert.equal(ok({}), true);
  assert.equal(ok({ genshin: 'europe' }), true);
  assert.equal(ok({ genshin: 'unknown-server' }), true, 'an unknown id is valid and reads as the default');
  for (const bad of [null, [], 'x', 4, { Genshin: 'europe' }, { genshin: 'Europe' }, { genshin: 1 }, { genshin: '' }, { '': 'europe' }, { genshin: null }]) assert.equal(ok(bad), false, JSON.stringify(bad));
  const many = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`g${i}`, 'europe']));
  assert.equal(ok(many), true);
  assert.equal(ok({ ...many, extra: 'europe' }), false);
});

test('settings read fills gameServers for old files and writes only valid values', () => {
  assert.deepEqual(settings.read({}).gameServers, {});
  assert.deepEqual(settings.read({ settings: { gameServers: 'bad' } }).gameServers, {});
  const data = {};
  assert.equal(settings.write(data, 'gameServers', { g: 'asia' }), true);
  assert.deepEqual(settings.read(data).gameServers, { g: 'asia' });
  assert.equal(settings.write(data, 'gameServers', { G: 'asia' }), false);
});

test('cleanGameServers keeps only known games and servers', () => {
  assert.deepEqual(S.cleanGameServers({ g: 'asia', other: 'asia', h: 'x' }, [game, { id: 'h', servers: [EU] }]), { g: 'asia' });
  assert.deepEqual(S.cleanGameServers('x', [game]), {});
  assert.deepEqual(S.cleanGameServers({ g: 'nope' }, [game]), {});
});

test('serverOf: default, chosen, unknown id and a game without servers', () => {
  assert.deepEqual(S.serverOf(game, {}), EU);
  assert.deepEqual(S.serverOf(game, { g: 'asia' }), AS);
  assert.deepEqual(S.serverOf(game, { g: 'mars' }), EU);
  assert.deepEqual(S.serverOf(game, undefined), EU);
  assert.equal(S.serverOf({ id: 'n' }, { n: 'europe' }), null);
  assert.equal(S.serverOf(null, {}), null);
});

test('withServer shifts the reset offsets and leaves everything else', () => {
  const g = S.withServer(game, { g: 'asia' });
  assert.equal(g.checklist.reset.utcOffset, 8);
  assert.equal(g.checklist.reset.hour, 4);
  assert.deepEqual(g.resets.map((r) => r.at), ['04:00 UTC+8', '10:00 UTC+8']);
  assert.equal(g.expiring[0].at, '04:00 UTC+8');
  assert.equal(g.patches.open, '11:00 UTC+8');
  assert.equal(g.patches.phase2At, '18:00 UTC+1');
  assert.deepEqual(g.checkin, game.checkin);
  assert.equal(game.checklist.reset.utcOffset, 1, 'the input is not changed');
});

test('withServer returns the same values for the default server and for games without servers', () => {
  assert.equal(S.withServer(game, {}), game);
  assert.equal(S.withServer(game, { g: 'nope' }), game);
  const bare = { id: 'b', resets: [{ name: 'A', monthly: 1, at: '04:00 UTC+1' }] };
  assert.equal(S.withServer(bare, { b: 'europe' }), bare);
});

test('withServer twice gives the same result', () => {
  const once = S.withServer(game, { g: 'asia' });
  assert.deepEqual(S.withServer(once, { g: 'asia' }), once);
});

test('shiftAt leaves a string with another offset or a bad shape alone', () => {
  assert.equal(S.shiftAt('04:00 UTC+1', 1, 8), '04:00 UTC+8');
  assert.equal(S.shiftAt('04:00 UTC+8', 1, 9), '04:00 UTC+8');
  assert.equal(S.shiftAt('04:00 UTC+1', 1, -5), '04:00 UTC-5');
  assert.equal(S.shiftAt('soon', 1, 8), 'soon');
  assert.equal(S.shiftAt(undefined, 1, 8), undefined);
});

test('prototype names are not valid game or server ids', () => {
  assert.equal(S.validGameServers(JSON.parse('{"constructor":"europe"}')), false);
  assert.equal(S.validGameServers({ prototype: 'europe' }), false);
  assert.equal(S.validGameServers({ g: 'constructor' }), false);
  assert.equal(S.validGameServers({ g: 'europe' }), true);
  assert.equal(settings.valid('gameServers', { constructor: 'asia' }), false);
});

test('cleanGameServers ignores inherited properties', () => {
  const games = [{ id: 'constructor', servers: [{ id: 'asia' }] }, { id: 'g', servers: [EU, AS] }];
  assert.deepEqual(S.cleanGameServers({ g: 'asia' }, games), { g: 'asia' });
  assert.deepEqual(S.cleanGameServers({}, [{ id: 'constructor', servers: [{ id: 'x' }] }]), {});
  const fn = { id: 'constructor', servers: [{ id: Object }] };
  assert.deepEqual(S.cleanGameServers({ g: 'asia' }, [fn]), {});
});

test('needsGamesRebuild is true only when an import sets gameServers', () => {
  assert.equal(S.needsGamesRebuild(['gameServers']), true);
  assert.equal(S.needsGamesRebuild(['paused', 'gameServers']), true);
  assert.equal(S.needsGamesRebuild(['paused']), false);
  assert.equal(S.needsGamesRebuild([]), false);
  assert.equal(S.needsGamesRebuild(null), false);
});

test('the import-apply handler rebuilds games when imported settings need it', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../electron/main.cjs'), 'utf8');
  const body = src.slice(src.indexOf("ipcMain.handle('import-apply'"));
  const handler = body.slice(0, body.indexOf('return result.counts'));
  assert.match(handler, /Servers\.needsGamesRebuild\(Object\.keys\(result\.settings\)\)\) rebuildGames\(\)/);
});
