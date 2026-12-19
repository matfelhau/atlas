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
  assert.equal(demo.customGameIsDemo('u-hearthgrove-valley', [{ id: 'u-hearthgrove-valley' }]), false, 'a stored entry with the same id is a real game');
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
  assert.doesNotMatch(block('custom-game:edit'), /customGameIsDemo\(id\)/, 'a real game is never refused by id alone');
  assert.doesNotMatch(block('custom-game:remove'), /customGameIsDemo\(id\)/);
  assert.doesNotMatch(block('custom-game:add'), /source:\s*i\.source/);
  assert.match(src, /function saveCustomGames[^]*rebuildGames\(\);[^]*tracker\?\.setGames\(games\);[^]*push\(\);/);
});

// ---- Codex review fixes (PR 309): the handlers' logic on a synthetic store, with a reload through migrate ----
const { migrate } = require('../electron/migrate.cjs');
const reload = (data) => migrate(JSON.parse(JSON.stringify(data)));
const world = () => ({ data: migrate({}), builtIn, all(d) { return [...builtIn, ...CG.cleanCustomGames(d.customGames, builtIn).map(CG.gameShape)]; } });
const addG = (w, name, proc, now = 1) => CG.add(w.data, builtIn, w.all(w.data), { name, process: proc, template: 'life-sim', accent: '#B2D976' }, now);

test('IPC: with demo off a real game named like the sample can be added, edited and removed', () => {
  const w = world();
  const r = addG(w, 'Hearthgrove Valley', 'Synthetic.exe');
  assert.deepEqual(r, { ok: true, id: 'u-hearthgrove-valley' });
  w.data = reload(w.data);
  assert.equal(demo.customGameIsDemo(r.id, w.data.customGames), false);
  const e = CG.edit(w.data, builtIn, w.all(w.data), r.id, { name: 'Hearthgrove Valley 2', process: 'Synthetic.exe', accent: '#FF9A72' });
  assert.deepEqual(e, { ok: true, id: r.id });
  assert.equal(w.data.customGames[0].name, 'Hearthgrove Valley 2');
  assert.equal(CG.remove(w.data, builtIn, r.id, 5), true);
  assert.deepEqual(w.data.customGames, []);
});

test('IPC: the in-memory sample is not stored, so edit and remove refuse it', () => {
  const w = world();
  assert.deepEqual(CG.edit(w.data, builtIn, w.all(w.data), 'u-hearthgrove-valley', { name: 'X', process: 'x.exe', accent: '#FF9A72' }), { ok: false, field: 'name', error: 'unknown' });
  assert.equal(CG.remove(w.data, builtIn, 'u-hearthgrove-valley', 1), false);
  assert.deepEqual(w.data.customGames, []);
  assert.deepEqual(w.data.customGamesRemoved, []);
});

test('IPC: rename, remove and add the new name again brings back the old id and its sessions', () => {
  const w = world();
  const a = addG(w, 'Alpha', 'alpha.exe');
  assert.equal(a.id, 'u-alpha');
  w.data.sessions.push({ game: 'u-alpha', start: 1000, end: 2000 });
  assert.equal(CG.edit(w.data, builtIn, w.all(w.data), 'u-alpha', { name: 'Beta', process: 'alpha.exe', accent: '#B2D976' }).ok, true);
  assert.equal(CG.remove(w.data, builtIn, 'u-alpha', 5), true);
  w.data = reload(w.data);
  const b = addG(w, 'Beta', 'beta.exe', 6);
  assert.equal(b.id, 'u-alpha', 'the removed game keeps its identity');
  assert.deepEqual(w.data.customGamesRemoved, []);
  assert.equal(w.data.sessions.filter((x) => x.game === b.id).length, 1);
});

test('IPC: an unrelated game never inherits a removed game\'s id, sessions after a reload', () => {
  const w = world();
  addG(w, 'Alpha', 'alpha.exe');
  w.data.sessions.push({ game: 'u-alpha', start: 1000, end: 2000 });
  CG.edit(w.data, builtIn, w.all(w.data), 'u-alpha', { name: 'Beta', process: 'alpha.exe', accent: '#B2D976' });
  CG.remove(w.data, builtIn, 'u-alpha', 5);
  w.data = reload(w.data);
  const other = addG(w, 'Alpha!', 'alpha2.exe', 6);
  assert.equal(other.id, 'u-alpha-2');
  assert.equal(w.data.sessions.filter((x) => x.game === other.id).length, 0, 'no inherited sessions');
});

test('IPC: ids used by sessions are reserved even when the removed-games list is gone', () => {
  const w = world();
  w.data.sessions.push({ game: 'u-gamma', start: 1, end: 2 });
  w.data.goals = { 'u-delta': [] };
  assert.equal(addG(w, 'Gamma', 'gamma.exe').id, 'u-gamma-2');
  assert.equal(addG(w, 'Delta', 'delta.exe').id, 'u-delta-2');
});

test('cleanRemoved drops broken rows and keeps the newest 50', () => {
  assert.deepEqual(CG.cleanRemoved('x'), []);
  assert.deepEqual(CG.cleanRemoved([{ id: 'u-a', name: ' A ', removed: 3 }, { id: 'u-a', name: 'A', removed: 4 }, { id: 'bad', name: 'B' }, { id: 'u-c', name: '' }, null]), [{ id: 'u-a', name: 'A', removed: 3 }]);
  const many = Array.from({ length: 60 }, (_, n) => ({ id: `u-g${n}`, name: `G${n}`, removed: n }));
  assert.equal(CG.cleanRemoved(many).length, 50);
  assert.equal(CG.cleanRemoved(many)[49].id, 'u-g59');
});

test('demo game is not mixed with leftover sessions of a removed Hearthgrove Valley', () => {
  const left = { sessions: [{ game: 'u-hearthgrove-valley', start: 1, end: 2 }] };
  assert.deepEqual(demo.customGamesView([], true, left), []);
  assert.deepEqual(demo.customGamesView([], true, { customGamesRemoved: [{ id: 'u-hearthgrove-valley', name: 'Hearthgrove Valley', removed: 1 }] }), []);
  assert.equal(demo.customGamesView([], true, { sessions: [{ game: 'genshin', start: 1, end: 2 }] }).length, 1, 'other sessions do not hide it');
  assert.equal(demo.customGamesView([], true, {}).length, 1);
});

test('re-adding a name reuses the most recently removed id, never an older one', () => {
  const data = {};
  const a = CG.add(data, builtIn, builtIn, { name: 'Alpha', process: 'alpha.exe', template: 'life-sim', accent: '#B2D976' }, 1);
  CG.remove(data, builtIn, a.id, 2);
  const b = CG.add(data, builtIn, builtIn, { name: 'Beta', process: 'beta.exe', template: 'life-sim', accent: '#B2D976' }, 3);
  CG.edit(data, builtIn, builtIn, b.id, { name: 'Alpha', process: 'beta.exe', accent: '#B2D976' });
  CG.remove(data, builtIn, b.id, 4);
  const again = CG.add(data, builtIn, builtIn, { name: 'Alpha', process: 'alpha.exe', template: 'life-sim', accent: '#B2D976' }, 5);
  assert.equal(again.ok, true);
  assert.equal(again.id, b.id);
  assert.notEqual(again.id, a.id);
  // the newest is taken: do not fall back to the older one
  const g2 = [...builtIn, ...CG.cleanCustomGames(data.customGames, builtIn).map(CG.toGame)];
  CG.remove(data, builtIn, again.id, 6);
  data.customGames = [{ id: b.id, name: 'Other', process: 'o.exe', template: 'life-sim', accent: '#B2D976', added: 1, source: 'manual' }];
  const third = CG.add(data, builtIn, g2.filter((g) => g.id !== again.id), { name: 'Alpha', process: 'alpha2.exe', template: 'life-sim', accent: '#B2D976' }, 7);
  assert.notEqual(third.id, a.id);
});

test('removed games with retained history keep their identity past the cap of 50', () => {
  const w = world();
  assert.equal(addG(w, 'Alpha', 'alpha.exe').id, 'u-alpha');
  w.data.sessions.push({ game: 'u-alpha', start: 1000, end: 2000 });
  assert.equal(CG.remove(w.data, builtIn, 'u-alpha', 1), true);
  for (let n = 0; n < 50; n++) {
    const r = addG(w, `Later ${n}`, `later${n}.exe`, 2 + n);
    assert.equal(r.ok, true);
    assert.equal(CG.remove(w.data, builtIn, r.id, 100 + n), true);
  }
  w.data = reload(w.data);
  assert.ok(w.data.customGamesRemoved.some((e) => e.id === 'u-alpha'), 'Alpha link survives the cap');
  assert.equal(addG(w, 'Alpha', 'alpha.exe', 500).id, 'u-alpha');
  assert.equal(w.data.sessions.filter((x) => x.game === 'u-alpha').length, 1);
});

test('removed games without history are still capped at 50', () => {
  const w = world();
  for (let n = 0; n < 60; n++) { const r = addG(w, `G${n}`, `g${n}.exe`, n); CG.remove(w.data, builtIn, r.id, n); }
  assert.equal(w.data.customGamesRemoved.length, 50);
});

test('demo sessions of the sample game are never mixed with real sessions', () => {
  const real = [{ game: 'genshin', start: 1, end: 3_600_001 }];
  assert.deepEqual(demo.visibleSessions(real, true), real);
  assert.deepEqual(demo.visibleSessions([], true).length, 12);
  assert.equal(demo.visibleSessions(real, false).length, 1);
  const onlyDemo = [{ game: 'genshin', start: 1, end: 2, demo: true }];
  assert.equal(demo.visibleSessions(onlyDemo, true).length, 13);
});

test('an id still referenced by a time-off period is reserved (spec 67)', () => {
  const builtIn = require('../electron/games/index.cjs');
  const G = require('../electron/customgames.cjs');
  const data = { customGames: [], customGamesRemoved: [], sessions: [], breaks: { rest: [], trips: [{ id: 't', name: 'Trip', from: '2026-12-20', to: '2026-12-21', game: 'u-alpha' }] } };
  assert.ok(G.reservedIds(data).has('u-alpha'));
  const r = G.add(data, builtIn, builtIn, { name: 'Alpha', process: 'Alpha.exe', template: 'playtime', accent: G.ACCENTS[0].hex }, 1);
  assert.deepEqual([r.ok, r.id], [true, 'u-alpha-2'], 'a new unrelated game does not inherit the old time off');
});
test('time-off id stays reserved after rename, removal and 50 more removals (spec 67)', () => {
  const builtIn = require('../electron/games/index.cjs');
  const G = require('../electron/customgames.cjs');
  const data = { customGames: [], customGamesRemoved: [], sessions: [], breaks: { rest: [], trips: [{ id: 't', name: 'Trip', from: '2026-12-20', to: '2026-12-21', game: 'u-alpha' }] } };
  const mk = (n) => ({ name: n, process: n.replace(/\W/g, '') + '.exe', template: 'playtime', accent: G.ACCENTS[0].hex });
  const games = () => [...builtIn, ...data.customGames.map((e) => G.toGame(e))];
  // Alpha is gone from the list; remove 55 other games so the removed list overflows.
  for (let i = 0; i < 55; i++) { const r = G.add(data, builtIn, games(), mk('Filler ' + i), i); assert.ok(r.ok); assert.ok(G.remove(data, builtIn, r.id, i)); }
  assert.equal(G.add(data, builtIn, games(), mk('Alpha'), 99).id, 'u-alpha-2');
});
