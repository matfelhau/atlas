// Egne spill (spec 67): rensing, validering og endringer i electron/customgames.cjs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const CG = require('../electron/customgames.cjs');
const builtIn = require('../electron/games/index.cjs');
const demo = require('../electron/demo.cjs');

const good = { name: 'Wuthering Waves', process: 'Client-Win64-Shipping.exe', template: 'gacha', accent: '#75C0FF' };
const stored = (o = {}) => ({ id: 'u-foo', name: 'Foo', process: 'Foo.exe', template: 'playtime', accent: '#FF9A72', added: 5, source: 'manual', ...o });

test('cleanProcess keeps a plain name and reduces paths to the file name', () => {
  assert.equal(CG.cleanProcess('Foo.exe'), 'Foo.exe');
  assert.equal(CG.cleanProcess('  Foo.exe  '), 'Foo.exe');
  assert.equal(CG.cleanProcess('C:\\Games\\Foo\\Foo.exe'), 'Foo.exe');
  assert.equal(CG.cleanProcess('/opt/games/Foo.EXE'), 'Foo.EXE');
});

test('cleanProcess refuses everything that is not a plain .exe name', () => {
  for (const bad of ['Foo', 'foo.bat', '', '   ', 'a'.repeat(61) + '.exe', 'Fo\x01o.exe', 'a:b.exe', '.hidden.exe', 'C:\\Games\\', 'a*b.exe', 'a|b.exe', '.exe.', null, 5, {}]) {
    assert.equal(CG.cleanProcess(bad), null, JSON.stringify(bad));
  }
  assert.equal(CG.cleanProcess('a'.repeat(60) + '.exe'), 'a'.repeat(60) + '.exe', '64 characters is allowed');
});

test('cleanProcess refuses every blocked name in any letter case', () => {
  for (const b of CG.BLOCKED) {
    assert.equal(CG.cleanProcess(b), null, b);
    assert.equal(CG.cleanProcess(b.toUpperCase()), null, b.toUpperCase());
    assert.equal(CG.cleanProcess(`C:\\x\\${b}`), null);
  }
});

test('cleanName removes control characters, collapses space and limits the length', () => {
  assert.equal(CG.cleanName('  Wuthering \t Waves\x00 '), 'Wuthering Waves');
  assert.equal(CG.cleanName('A   B\u00a0\u00a0C'), 'A B C');
  assert.equal(CG.cleanName('x'.repeat(60)), 'x'.repeat(60));
  for (const bad of ['', '   ', '\x01\x02', 'x'.repeat(61), null, undefined, 7, {}]) assert.equal(CG.cleanName(bad), null, JSON.stringify(bad));
});

test('slugId builds u-ids, falls back to game and numbers taken ids', () => {
  assert.equal(CG.slugId('Wuthering Waves'), 'u-wuthering-waves');
  assert.equal(CG.slugId('  --Hello, World!! '), 'u-hello-world');
  assert.equal(CG.slugId('!!!'), 'u-game');
  assert.equal(CG.slugId('Wuthering Waves', ['u-wuthering-waves']), 'u-wuthering-waves-2');
  assert.equal(CG.slugId('Wuthering Waves', ['u-wuthering-waves', 'u-wuthering-waves-2']), 'u-wuthering-waves-3');
  assert.match(CG.slugId('Ünïcode Gäme'), /^u-[a-z0-9]+(-[a-z0-9]+)*$/);
});

test('checkEntry accepts a good entry and normalises it', () => {
  const r = CG.checkEntry({ ...good, process: 'C:\\x\\Client-Win64-Shipping.exe', accent: '#75c0ff', name: ' Wuthering   Waves ' }, builtIn);
  assert.deepEqual(r, { ok: true, entry: { ...good, source: 'manual' } });
  assert.equal(CG.checkEntry({ ...good, source: 'steam' }, builtIn).entry.source, 'steam');
  assert.equal(CG.checkEntry({ ...good, source: 'evil' }, builtIn).entry.source, 'manual');
});

test('checkEntry gives one field and error per problem', () => {
  const field = (input, games = builtIn) => { const r = CG.checkEntry(input, games); return r.ok ? 'ok' : `${r.field}:${r.error}`; };
  assert.equal(field({ ...good, name: '' }), 'name:empty');
  assert.equal(field({ ...good, name: 'x'.repeat(61) }), 'name:long');
  assert.equal(field({ ...good, name: 'genshin IMPACT' }, [{ id: 'genshin', name: 'Genshin Impact', processes: ['GenshinImpact.exe'] }]), 'name:taken');
  assert.equal(field({ ...good, process: 'foo.bat' }), 'process:not-exe');
  assert.equal(field({ ...good, process: '' }), 'process:not-exe');
  assert.equal(field({ ...good, process: 'steam.exe' }), 'process:blocked');
  assert.equal(field({ ...good, process: 'genshinimpact.EXE' }), 'process:taken');
  assert.equal(field({ ...good, process: 'GENSHINIMPACT.EXE' }), 'process:taken');
  assert.equal(field({ ...good, template: 'open-world' }), 'template:unknown');
  assert.equal(field({ ...good, template: '__proto__' }), 'template:unknown');
  assert.equal(field({ ...good, accent: '#123456' }), 'accent:unknown');
  assert.equal(field({ ...good, accent: undefined }), 'accent:unknown');
  assert.equal(field(null), 'name:empty');
  const fifty = Array.from({ length: 50 }, (_, n) => ({ id: `u-g${n}`, name: `G${n}`, processes: [`g${n}.exe`], custom: true }));
  assert.equal(field(good, [...builtIn, ...fifty]), 'limit:full');
  assert.equal(field(good, [...builtIn, ...fifty.slice(1)]), 'ok');
});

test('fieldErrors reports every wrong field at once', () => {
  const r = CG.fieldErrors({ name: '', process: 'x.bat', template: 'gacha', accent: '#75C0FF' }, builtIn);
  assert.deepEqual(r.errors, { name: 'empty', process: 'not-exe' });
  assert.equal(r.entry, null);
});

test('cleanCustomGames drops bad entries one by one and never throws', () => {
  assert.deepEqual(CG.cleanCustomGames(undefined, builtIn), []);
  assert.deepEqual(CG.cleanCustomGames({ a: 1 }, builtIn), []);
  assert.deepEqual(CG.cleanCustomGames('x', builtIn), []);
  const list = [
    stored(),
    stored({ id: 'u-foo' }), // duplicate id
    stored({ id: 'foo' }), // no u- prefix
    stored({ id: 'U-Bar' }), // bad id
    stored({ id: 'u-bar', process: 'foo.exe' }), // duplicate process (any case)
    stored({ id: 'u-baz', process: 'GenshinImpact.exe' }), // built-in process
    stored({ id: 'u-nine', process: 'Nine.exe', source: 'mystery' }), // unknown source falls back
    stored({ id: 'u-ten', process: 'Ten.exe', template: 'nope' }),
    stored({ id: 'u-eleven', process: 'Eleven.exe', accent: '#000000' }),
    stored({ id: 'u-twelve', process: 'steam.exe' }),
    stored({ id: 'u-thirteen', process: 'Thirteen.exe', name: '' }),
    stored({ id: 'u-fourteen', process: 'Fourteen.exe', added: 'x' }),
    null, 'str', 5, [],
  ];
  const out = CG.cleanCustomGames(list, builtIn);
  assert.deepEqual(out.map((e) => e.id), ['u-foo', 'u-nine', 'u-fourteen']);
  assert.equal(out[1].source, 'manual');
  assert.equal(out[2].added, 0);
  assert.equal(CG.cleanCustomGames([stored({ id: 'genshin' })], builtIn).length, 0);
});

test('cleanCustomGames keeps at most 50 entries', () => {
  const many = Array.from({ length: 60 }, (_, n) => stored({ id: `u-g${n}`, name: `G${n}`, process: `g${n}.exe` }));
  assert.equal(CG.cleanCustomGames(many, builtIn).length, 50);
});

test('toGame passes validate for every template and carries the table values', () => {
  const table = { gacha: ['gacha', ['journal', 'goals']], 'life-sim': ['life-sim', ['journal', 'goals']], playtime: ['playtime', ['journal']] };
  for (const [template, [genre, features]] of Object.entries(table)) {
    const g = CG.toGame(stored({ template }));
    assert.doesNotThrow(() => builtIn.validate(g));
    assert.equal(g.genre, genre);
    assert.deepEqual(g.features, features);
    assert.equal(g.custom, true);
    assert.equal(g.template, template);
    assert.equal(g.short, 'Foo');
    assert.deepEqual(g.processes, ['Foo.exe']);
    assert.match(g.icon, /^data:image\/svg/);
    assert.match(g.art, /^data:image\/svg/);
  }
});

test('a name with markup stays text in the generated icon', () => {
  const g = CG.toGame(stored({ name: '<script>"x"</script>' }));
  assert.equal(decodeURIComponent(g.icon).includes('<script>'), false);
});

test('applyAdd adds with id, added and source, and returns null for bad input', () => {
  const next = CG.applyAdd([], builtIn, good, 1234);
  assert.deepEqual(next, [{ id: 'u-wuthering-waves', ...good, added: 1234, source: 'manual' }]);
  assert.equal(CG.applyAdd([], builtIn, { ...good, process: 'steam.exe' }, 1), null);
  const again = CG.applyAdd(next, builtIn, { ...good, name: 'Other', process: 'Other.exe' }, 2);
  assert.equal(again.length, 2);
  assert.equal(CG.applyAdd(next, builtIn, good, 3), null, 'same name and process');
  assert.equal(CG.applyAdd(next, builtIn, { ...good, process: 'wuwa.exe' }, 3), null, 'same name');
  assert.equal(CG.applyAdd(next, builtIn, { ...good, name: 'Wuthering  waves', process: 'wuwa.exe' }, 3), null, 'same name ignoring case and spaces');
});

test('applyAdd numbers an id that matches a name once removed from the slug', () => {
  const first = CG.applyAdd([], builtIn, { ...good, name: 'A B', process: 'a.exe' }, 1);
  const second = CG.applyAdd(first, builtIn, { ...good, name: 'A-B', process: 'b.exe' }, 2);
  assert.deepEqual(second.map((e) => e.id), ['u-a-b', 'u-a-b-2']);
});

test('applyAdd refuses the 51st game', () => {
  let list = [];
  for (let n = 0; n < 50; n++) list = CG.applyAdd(list, builtIn, { ...good, name: `G${n}`, process: `g${n}.exe` }, n);
  assert.equal(list.length, 50);
  assert.equal(CG.applyAdd(list, builtIn, good, 99), null);
});

test('applyEdit changes name, process and accent and keeps id, template, added and source', () => {
  const list = [stored({ source: 'steam' })];
  const next = CG.applyEdit(list, builtIn, 'u-foo', { name: 'Foo 2', process: 'D:\\x\\Foo2.exe', accent: '#B2D976', template: 'gacha', id: 'u-evil' });
  assert.deepEqual(next, [{ id: 'u-foo', name: 'Foo 2', process: 'Foo2.exe', template: 'playtime', accent: '#B2D976', added: 5, source: 'steam' }]);
});

test('applyEdit may keep its own name and process, but not take another game\'s', () => {
  const list = [stored(), stored({ id: 'u-bar', name: 'Bar', process: 'Bar.exe' })];
  assert.ok(CG.applyEdit(list, builtIn, 'u-foo', { name: 'foo', process: 'FOO.exe', accent: '#FF9A72' }));
  assert.equal(CG.applyEdit(list, builtIn, 'u-foo', { name: 'Bar', process: 'Foo.exe', accent: '#FF9A72' }), null);
  assert.equal(CG.applyEdit(list, builtIn, 'u-foo', { name: 'Foo', process: 'bar.exe', accent: '#FF9A72' }), null);
  assert.equal(CG.applyEdit(list, builtIn, 'u-foo', { name: 'Foo', process: 'Foo.exe', accent: 'blue' }), null);
});

test('applyEdit returns null for an unknown id and for invalid input', () => {
  assert.equal(CG.applyEdit([stored()], builtIn, 'u-nope', { name: 'X', process: 'x.exe', accent: '#FF9A72' }), null);
  assert.equal(CG.applyEdit([stored()], builtIn, 'u-foo', null), null);
  assert.equal(CG.applyEdit([stored()], builtIn, 'u-foo', { name: '', process: 'x.exe', accent: '#FF9A72' }), null);
});

test('applyRemove removes one entry and returns null for an unknown id', () => {
  const list = [stored(), stored({ id: 'u-bar', name: 'Bar', process: 'Bar.exe' })];
  assert.deepEqual(CG.applyRemove(list, 'u-foo').map((e) => e.id), ['u-bar']);
  assert.equal(CG.applyRemove(list, 'u-nope'), null);
  assert.equal(CG.applyRemove('x', 'u-foo'), null);
  assert.equal(CG.applyRemove(undefined, 'u-foo'), null);
});

test('the demo game is valid, in the clean form and refused by id', () => {
  assert.deepEqual(CG.cleanCustomGames(demo.CUSTOM_GAMES, builtIn), demo.CUSTOM_GAMES);
  assert.doesNotThrow(() => CG.toGame(demo.CUSTOM_GAMES[0]));
  assert.equal(demo.customGameIsDemo('u-hearthgrove-valley'), true);
  assert.equal(demo.customGameIsDemo('u-foo'), false);
});

test('demo list shows only without real games and only with demo on', () => {
  const real = [stored()];
  assert.deepEqual(demo.customGamesView(real, true), real);
  assert.deepEqual(demo.customGamesView([], false), []);
  const view = demo.customGamesView([], true);
  assert.equal(view.length, 1);
  assert.equal(view[0].demo, true);
  assert.equal(demo.CUSTOM_GAMES[0].demo, undefined, 'the source list is never marked or changed');
});

test('demo sessions for the custom game: twelve, in the past, on different days', () => {
  const now = Date.parse('2026-12-18T12:00:00');
  const s = demo.customSessions(now);
  assert.equal(s.length, 12);
  for (const x of s) {
    assert.equal(x.game, 'u-hearthgrove-valley');
    assert.equal(x.demo, true);
    assert.ok(x.end > x.start && x.end < now);
    assert.ok(now - x.start <= 30 * 24 * 3_600_000);
  }
  assert.equal(new Set(s.map((x) => new Date(x.start).toDateString())).size, 12);
});

test('main refuses demo ids on edit and remove, never takes source from the window, and rebuilds the tracker list', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../electron/main.cjs'), 'utf8');
  const block = (name) => src.slice(src.indexOf(`ipcMain.handle('${name}'`)).split('\nipcMain.handle(')[0];
  assert.match(block('custom-game:edit'), /demo\.customGameIsDemo\(id\)/);
  assert.match(block('custom-game:remove'), /demo\.customGameIsDemo\(id\)/);
  assert.doesNotMatch(block('custom-game:add'), /source:\s*i\.source/);
  assert.match(src, /function saveCustomGames[^]*rebuildGames\(\);[^]*tracker\?\.setGames\(games\);[^]*push\(\);/);
});
