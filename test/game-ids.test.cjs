const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const GameIds = require('../electron/gameids.cjs');
const CG = require('../electron/customgames.cjs');
const Breaks = require('../electron/breaks.cjs');
const settings = require('../electron/settings.cjs');
const demo = require('../electron/demo.cjs');
const { migrate } = require('../electron/migrate.cjs');
const { registerGallery } = require('../electron/gallery-ipc.cjs');

const builtIn = [{ id: 'genshin', name: 'Genshin Impact', processes: ['GenshinImpact.exe'], features: ['gallery'] }];
const DEMO = demo.CUSTOM_GAMES.map((g) => g.id);
const src = fs.readFileSync(path.join(__dirname, '../electron/main.cjs'), 'utf8');

test('demo-only ids are stripped from disabledGames, real ones kept', () => {
  assert.deepEqual(GameIds.cleanDisabledGames(['genshin', 'u-hearthgrove-valley', 'genshin'], DEMO, []), ['genshin']);
  // the same id is kept once it is a real stored game
  assert.deepEqual(GameIds.cleanDisabledGames(['u-hearthgrove-valley'], DEMO, [{ id: 'u-hearthgrove-valley' }]), ['u-hearthgrove-valley']);
  assert.deepEqual(GameIds.cleanDisabledGames('nope', DEMO, []), []);
  assert.deepEqual(GameIds.forgetDisabled(['a', 'b'], 'a'), ['b']);
});

test('demo off, then a real game with the demo name is tracked: nothing was persisted for the demo', () => {
  const data = migrate({});
  // Settings: the user switched tracking off for the demo game (what the window sends).
  const sent = ['u-hearthgrove-valley'];
  assert.ok(settings.write(data, 'disabledGames', GameIds.cleanDisabledGames(sent, DEMO, CG.cleanCustomGames(data.customGames, builtIn))));
  assert.deepEqual(settings.read(data).disabledGames, []);
  const all = () => [...builtIn, ...CG.cleanCustomGames(data.customGames, builtIn).map(CG.gameShape)];
  const r = CG.add(data, builtIn, all(), { name: 'Hearthgrove Valley', process: 'Synthetic.exe', template: 'life-sim', accent: '#B2D976' }, 1);
  assert.equal(r.id, 'u-hearthgrove-valley');
  assert.equal(settings.read(data).disabledGames.includes(r.id), false);
});

test('main routes disabledGames through the shared strip and clears the id on add', () => {
  const change = src.slice(src.indexOf('function change(')).split('\n}\n')[0];
  assert.match(change, /key === 'disabledGames'[^]*GameIds\.cleanDisabledGames\(value, demo\.CUSTOM_GAMES/);
  assert.match(src.slice(src.indexOf("ipcMain.handle('custom-game:add'")).split('\nipcMain.handle(')[0], /GameIds\.forgetDisabled\(/);
});

test('break ids follow the current game list, so a custom game added later is accepted', () => {
  let games = [...builtIn];
  const ids = () => GameIds.ids(games);
  const trip = { name: 'Trip', from: '2026-12-20', to: '2026-12-22', game: 'u-coral' };
  const before = Breaks.applyBreaks(undefined, ids(), { trip }, '2026-12-19', false);
  games = [...games, { id: 'u-coral' }];
  const after = Breaks.applyBreaks(undefined, ids(), { trip }, '2026-12-19', false);
  assert.equal(after.trips.length, 1);
  assert.equal(after.trips[0].game, 'u-coral');
  assert.ok(!before || before.trips.every((t) => t.game !== 'u-coral'), 'a snapshot list rejects the unknown game');
  assert.equal(Breaks.cleanBreaks(after, ids()).trips.length, 1);
  assert.equal(Breaks.cleanBreaks(after, GameIds.ids(builtIn)).trips.filter((t) => t.game === 'u-coral').length, 0);
});

test('main builds break ids from the live list at every use (no startup snapshot)', () => {
  assert.doesNotMatch(src, /breakIds\)/);
  assert.doesNotMatch(src, /,\s*breakIds,/);
  assert.match(src, /const breakIds = \(\) => GameIds\.ids\(games\)/);
});

test('registerGallery follows a changing game list', async () => {
  const handlers = {};
  let list = [{ id: 'a', features: [] }];
  const ipcMain = { handle: (n, cb) => { handlers[n] = (id, arg) => cb(null, id, arg); } };
  registerGallery({ ipcMain, games: () => list, fs: { readdir: () => [], lstat: () => ({}) }, shell: {}, dialog: {}, nativeImage: {}, pictures: '/p', data: () => ({ gallery: {} }), save() {}, demo: () => [] });
  assert.equal(await handlers['gallery-list']('b'), null);
  list = [...list, { id: 'b', features: ['gallery'] }];
  assert.notEqual(await handlers['gallery-list']('b'), null);
});
