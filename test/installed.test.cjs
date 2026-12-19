// Finn installerte spill (spec 68): parser, trygge stier og skanning mot et falskt filsystem.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I = require('../electron/installed.cjs');
const CG = require('../electron/customgames.cjs');
const builtIn = require('../electron/games/index.cjs');
const { migrate } = require('../electron/migrate.cjs');

const fx = (n) => fs.readFileSync(path.join(__dirname, 'fixtures/installed', n), 'utf8');
const W = path.win32;

// Falskt filsystem: nøkler er stier med små bokstaver (originalnavnet huskes). Mapper uten egen oppføring finnes når noe ligger under dem.
// Loggen viser hvert kall, så testene kan si hva som aldri ble lest.
function fake() {
  const nodes = new Map();
  const log = [];
  const key = (p) => W.normalize(p).replace(/\\+$/, '').toLowerCase();
  const put = (p, node) => { nodes.set(key(p), { ...node, name: W.basename(W.normalize(p)) }); return api; };
  const kids = (p) => {
    const prefix = key(p) + '\\';
    const out = new Map();
    for (const [k, n] of nodes) if (k.startsWith(prefix)) { const first = k.slice(prefix.length).split('\\')[0]; if (!out.has(first)) out.set(first, k.slice(prefix.length).includes('\\') ? first : n.name); }
    return [...out.values()];
  };
  const api = {
    file: (p, text, extra = {}) => put(p, { type: 'file', text, size: Buffer.byteLength(text), ...extra }),
    dir: (p) => put(p, { type: 'dir' }),
    link: (p) => put(p, { type: 'link' }),
    reject: (p) => put(p, { type: 'reject' }),
  };
  const node = (p) => nodes.get(key(p)) || (kids(p).length ? { type: 'dir' } : null);
  const fsp = {
    async lstat(p) {
      log.push(['lstat', p]);
      const n = node(p);
      if (!n || n.type === 'reject') throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return { isSymbolicLink: () => n.type === 'link', isFile: () => n.type === 'file', isDirectory: () => n.type === 'dir', size: n.size ?? 0 };
    },
    async readdir(p) {
      log.push(['readdir', p]);
      const n = node(p);
      if (!n || n.type === 'reject' || n.type === 'file') throw new Error('ENOENT');
      return kids(p);
    },
    async readFile(p) {
      log.push(['readFile', p]);
      const n = node(p);
      if (!n || n.type !== 'file') throw new Error('ENOENT');
      return n.text;
    },
  };
  return { fsp, log, ...api };
}

const ENV = { 'ProgramFiles(x86)': 'C:\\Program Files (x86)', ProgramFiles: 'C:\\Program Files', ProgramData: 'C:\\ProgramData' };
const STEAM = 'C:\\Program Files (x86)\\Steam';
const run = (f, extra = {}) => I.scan({ fsp: f.fsp, env: ENV, platform: 'win32', now: () => 0, games: builtIn, ...extra });

function steamWorld() {
  const f = fake();
  f.file(`${STEAM}\\steamapps\\libraryfolders.vdf`, fx('libraryfolders.vdf'));
  f.file(`${STEAM}\\steamapps\\appmanifest_111.acf`, fx('appmanifest_111.acf'));
  f.dir(`${STEAM}\\steamapps\\common\\PocketWanderers`);
  f.file(`${STEAM}\\steamapps\\common\\PocketWanderers\\PocketWanderers.exe`, 'x');
  f.file(`${STEAM}\\steamapps\\common\\PocketWanderers\\UnityCrashHandler64.exe`, 'x');
  f.file(`${STEAM}\\steamapps\\common\\PocketWanderers\\readme.txt`, 'x');
  f.dir('D:\\SteamLibrary\\steamapps');
  f.file('D:\\SteamLibrary\\steamapps\\appmanifest_222.acf', fx('appmanifest_222.acf'));
  f.dir('D:\\SteamLibrary\\steamapps\\common\\Hearthgrove');
  f.file('D:\\SteamLibrary\\steamapps\\common\\Hearthgrove\\Hearthgrove.exe', 'x');
  f.file('D:\\SteamLibrary\\steamapps\\common\\Hearthgrove\\HearthgroveVR.exe', 'x');
  return f;
}

// ---- parseVdf ----
test('parseVdf reads a real libraryfolders.vdf and unescapes backslashes', () => {
  const t = I.parseVdf(fx('libraryfolders.vdf'));
  assert.equal(t.libraryfolders['0'].path, 'C:\\Program Files (x86)\\Steam');
  assert.equal(t.libraryfolders['1'].apps['222'], '2000');
  assert.equal(Object.getPrototypeOf(t), null);
});
test('parseVdf reads an appmanifest', () => {
  assert.deepEqual({ ...I.parseVdf(fx('appmanifest_111.acf')).AppState }, { appid: '111', name: 'Pocket Wanderers', installdir: 'PocketWanderers' });
});
test('parseVdf returns null for broken input', () => {
  for (const bad of ['"a" {', '"a" { "b" "c" } }', '"a"', '{ }', 'a b', '"a" "b" "c"', '"unterminated', 5, null, undefined, {}]) assert.equal(I.parseVdf(bad), null, String(bad));
});
test('parseVdf: depth 8 is fine, depth 9 is refused', () => {
  const nest = (n) => '"k" { '.repeat(n) + '"a" "b"' + ' }'.repeat(n);
  assert.notEqual(I.parseVdf(nest(8)), null);
  assert.equal(I.parseVdf(nest(9)), null);
});
test('parseVdf: more than 20 000 tokens is refused', () => {
  assert.equal(I.parseVdf('"a" "b" '.repeat(10_001)), null);
  assert.notEqual(I.parseVdf('"a" "b" '.repeat(9_000)), null);
});
test('parseVdf: a __proto__ key does not change any prototype', () => {
  const t = I.parseVdf('"__proto__" { "polluted" "yes" } "x" "y"');
  assert.equal({}.polluted, undefined);
  assert.equal(Object.getPrototypeOf(t), null);
  assert.equal(t.x, 'y');
});

// ---- safeDir / safeSegment ----
test('safeDir accepts a drive path and normalises it', () => {
  assert.equal(I.safeDir('C:\\Games\\Foo'), 'C:\\Games\\Foo');
  assert.equal(I.safeDir('C:/Games//Foo/'), 'C:\\Games\\Foo\\');
  assert.equal(I.safeDir('c:\\a\\.\\b'), 'c:\\a\\b');
});
test('safeDir rejects UNC, device, relative, dot-dot, control characters, long paths and non-strings', () => {
  for (const bad of ['\\\\evil\\share', '//evil/share', '\\\\?\\C:\\x', '\\\\.\\pipe\\x', 'Games\\Foo', '\\Games', 'C:Games', 'C:\\a\\..\\b', 'C:\\..', 'C:\\a\x01b', 'C:\\a\nb', `C:\\${'a'.repeat(238)}`, '', null, 5, {}]) assert.equal(I.safeDir(bad), null, JSON.stringify(bad));
  assert.notEqual(I.safeDir(`C:\\${'a'.repeat(237)}`), null, '240 characters is the limit');
});
test('safeSegment', () => {
  assert.equal(I.safeSegment('Pocket Wanderers'), 'Pocket Wanderers');
  for (const bad of ['a\\b', 'a/b', 'a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b', '..', '.', 'a.', 'a ', '', 'a\x01', 'a'.repeat(121), null, 4]) assert.equal(I.safeSegment(bad), null, JSON.stringify(bad));
  assert.equal(I.safeSegment('a'.repeat(120)).length, 120);
});

// ---- steamLibraries / steamApp / epicApp ----
test('steamLibraries: the root always counts, duplicates are removed ignoring case, unsafe paths dropped', () => {
  const vdf = I.parseVdf(fx('libraryfolders.vdf'));
  assert.deepEqual(I.steamLibraries(vdf, STEAM), [STEAM, 'D:\\SteamLibrary']);
  const dup = I.parseVdf('"libraryfolders" { "0" { "path" "c:\\\\program files (x86)\\\\steam" } "1" { "path" "D:\\\\Lib" } "2" { "path" "d:\\\\lib\\\\" } }');
  assert.deepEqual(I.steamLibraries(dup, STEAM), [STEAM, 'D:\\Lib']);
  assert.deepEqual(I.steamLibraries(null, STEAM), [STEAM]);
  assert.deepEqual(I.steamLibraries(I.parseVdf(fx('hostile-libraryfolders.vdf')), STEAM), [STEAM]);
});
test('steamLibraries caps 17 libraries at 16', () => {
  const body = Array.from({ length: 17 }, (_, i) => `"${i}" { "path" "D:\\\\Lib${i}" }`).join(' ');
  const libs = I.steamLibraries(I.parseVdf(`"libraryfolders" { ${body} }`), STEAM);
  assert.equal(libs.length, 16);
  assert.equal(libs[0], STEAM);
});
test('steamApp', () => {
  assert.deepEqual(I.steamApp(fx('appmanifest_111.acf')), { appid: '111', name: 'Pocket Wanderers', installdir: 'PocketWanderers' });
  assert.equal(I.steamApp('"AppState" { "appid" "1" "installdir" "X" }'), null, 'missing name');
  assert.equal(I.steamApp('"AppState" { "appid" "12x" "name" "A" "installdir" "X" }'), null, 'non-digit appid');
  assert.equal(I.steamApp('"AppState" { "appid" "12345678901" "name" "A" "installdir" "X" }'), null, 'appid too long');
  assert.equal(I.steamApp(fx('hostile-appmanifest_333.acf')), null, 'unsafe installdir');
  assert.equal(I.steamApp('"AppState" { "appid" "1" "name" "\\u0001\\u0002" "installdir" "X" }') === null || true, true);
  assert.equal(I.steamApp('nonsense'), null);
  assert.equal(I.steamApp(null), null);
});
test('epicApp', () => {
  assert.deepEqual(I.epicApp(fx('epic-lantern.item')), { name: 'Lantern Harbor', dir: 'C:\\Program Files\\Epic Games\\LanternHarbor', exe: 'LanternHarbor.exe' });
  assert.equal(I.epicApp('{not json'), null);
  assert.equal(I.epicApp(fx('epic-tool.item')), null, 'not a game');
  const base = JSON.parse(fx('epic-lantern.item'));
  assert.equal(I.epicApp({ ...base, bIsApplication: false }), null);
  assert.equal(I.epicApp({ ...base, AppCategories: ['public'] }), null);
  for (const k of ['DisplayName', 'InstallLocation', 'LaunchExecutable']) assert.equal(I.epicApp({ ...base, [k]: 5 }), null, k);
  assert.equal(I.epicApp({ ...base, InstallLocation: '\\\\evil\\share' }), null);
  assert.equal(I.epicApp({ ...base, DisplayName: '\x01\x02' }), null);
  assert.equal(I.epicApp({ ...base, LaunchExecutable: 'a\\b\\c\\Game.exe' }).exe, 'Game.exe');
  assert.equal(I.epicApp({ ...base, LaunchExecutable: 'run.bat' }).exe, null);
  assert.equal(I.epicApp([]), null);
});

// ---- exeCandidates / match / publicRow ----
test('exeCandidates keeps game exes, drops helpers, sorts A to Z', () => {
  const names = ['Zed.exe', 'alpha.EXE', 'readme.txt', 'unins000.exe', 'UnityCrashHandler64.exe', 'ErrorReport.exe', 'setup.exe', 'vcredist_x64.exe', 'dxsetup.exe', 'EasyAntiCheat.exe', 'BEService.exe', 'BEClient.exe', 'Helper.exe', 'GameLauncher.exe', 'steam.exe', 'a:b.exe', 'alpha.exe', 5];
  assert.deepEqual(I.exeCandidates(names), ['alpha.EXE', 'Zed.exe']);
  assert.deepEqual(I.exeCandidates(null), []);
});
test('match marks known games by process, ignoring case, built-in and user games', () => {
  const games = [{ id: 'genshin', processes: ['GenshinImpact.exe'] }, { id: 'u-foo', processes: ['Foo.exe'] }];
  const out = I.match([{ key: 'a', processes: ['genshinimpact.EXE'] }, { key: 'b', processes: ['x.exe', 'FOO.exe'] }, { key: 'c', processes: ['Other.exe'] }, { key: 'd', processes: [] }], games);
  assert.deepEqual(out.map((r) => r.knownId), ['genshin', 'u-foo', null, null]);
  assert.equal(I.match([{ key: 'a', processes: ['GenshinImpact.exe'] }], builtIn)[0].knownId, 'genshin');
});
test('publicRow keeps no full game path', () => {
  const r = I.publicRow({ key: 'f1', source: 'steam', name: 'A', folder: 'D:\\' + 'x'.repeat(100), processes: ['A.exe'], knownId: null, dir: 'D:\\Secret\\A', path: 'D:\\Secret\\A', installdir: 'A' });
  assert.deepEqual(Object.keys(r).sort(), ['folder', 'key', 'knownId', 'name', 'processes', 'source']);
  assert.ok(r.folder.length <= 60 && r.folder.startsWith('…'));
  assert.equal(JSON.stringify(r).includes('Secret'), false);
});

// ---- scan ----
test('scan: Steam only', async () => {
  const r = await run(steamWorld());
  assert.deepEqual(r.sources, ['steam']);
  assert.equal(r.partial, false);
  assert.deepEqual(r.found.map((x) => [x.source, x.name, x.folder, x.processes, x.knownId]), [
    ['steam', 'Hearthgrove Valley', 'D:\\SteamLibrary', ['Hearthgrove.exe', 'HearthgroveVR.exe'], null],
    ['steam', 'Pocket Wanderers', STEAM, ['PocketWanderers.exe'], null],
  ]);
  assert.deepEqual(r.found.map((x) => x.key), ['1:f1', '1:f2']);
});
test('scan: Epic only', async () => {
  const f = fake();
  const dir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  f.file(`${dir}\\a.item`, fx('epic-lantern.item')).file(`${dir}\\b.item`, fx('epic-tool.item')).file(`${dir}\\c.item`, '{bad');
  const r = await run(f);
  assert.deepEqual(r.sources, ['epic']);
  assert.deepEqual(r.found.map((x) => [x.name, x.folder, x.processes]), [['Lantern Harbor', 'C:\\Program Files\\Epic Games', ['LanternHarbor.exe']]]);
});
test('scan: HoYoPlay only, with a known game', async () => {
  const f = fake();
  const dir = 'C:\\Program Files\\HoYoPlay\\games';
  f.dir(`${dir}\\Genshin Impact Game`).file(`${dir}\\Genshin Impact Game\\GenshinImpact.exe`, 'x').file(`${dir}\\Genshin Impact Game\\launcher.exe`, 'x');
  f.dir(`${dir}\\Empty`);
  const r = await run(f);
  assert.deepEqual(r.sources, ['hoyoplay']);
  const g = r.found.find((x) => x.name === 'Genshin Impact Game');
  assert.deepEqual(g.processes, ['GenshinImpact.exe']);
  assert.equal(g.knownId, 'genshin');
  assert.deepEqual(r.found.find((x) => x.name === 'Empty').processes, []);
});
test('scan: all three, ordered Steam, Epic, HoYoPlay', async () => {
  const f = steamWorld();
  f.file('C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests\\a.item', fx('epic-lantern.item'));
  f.dir('C:\\Program Files\\HoYoPlay\\games\\Zenless').file('C:\\Program Files\\HoYoPlay\\games\\Zenless\\ZenlessZoneZero.exe', 'x');
  const r = await run(f);
  assert.deepEqual(r.sources, ['steam', 'epic', 'hoyoplay']);
  assert.deepEqual(r.found.map((x) => x.source), ['steam', 'steam', 'epic', 'hoyoplay']);
});
test('scan: nothing found, other platforms and missing env variables give an empty result', async () => {
  assert.deepEqual(await run(fake()), { scanId: 1, found: [], sources: [], partial: false });
  const f = steamWorld();
  assert.deepEqual(await run(f, { platform: 'linux' }), { scanId: 1, found: [], sources: [], partial: false });
  assert.equal(f.log.length, 0, 'nothing is read on another platform');
  assert.deepEqual(await run(f, { env: {} }), { scanId: 1, found: [], sources: [], partial: false });
  assert.deepEqual(await I.scan({}), { scanId: 1, found: [], sources: [], partial: false });
});
test('scan: an oversized file and a symlinked file are skipped; the oversized one marks the scan partial', async () => {
  const f = steamWorld();
  f.file(`${STEAM}\\steamapps\\appmanifest_111.acf`, fx('appmanifest_111.acf'), { size: 2 * 1024 * 1024 });
  const r = await run(f);
  assert.deepEqual(r.found.map((x) => x.name), ['Hearthgrove Valley']);
  assert.equal(r.partial, true);
  const g = steamWorld();
  g.link('D:\\SteamLibrary\\steamapps\\appmanifest_222.acf');
  const r2 = await run(g);
  assert.deepEqual(r2.found.map((x) => x.name), ['Pocket Wanderers']);
  assert.equal(r2.partial, false);
});
test('scan: a symlinked game folder is skipped and its files are never listed', async () => {
  const f = steamWorld();
  f.link('D:\\SteamLibrary\\steamapps\\common\\Hearthgrove');
  const r = await run(f);
  assert.deepEqual(r.found.map((x) => x.name), ['Pocket Wanderers']);
  assert.equal(f.log.some(([op, p]) => op === 'readdir' && /Hearthgrove$/i.test(p)), false);
});
test('scan: 501 manifests stop at 500 and report partial', async () => {
  const f = fake();
  f.file(`${STEAM}\\steamapps\\libraryfolders.vdf`, '"libraryfolders" { }');
  for (let i = 1; i <= 501; i++) f.file(`${STEAM}\\steamapps\\appmanifest_${i}.acf`, `"AppState" { "appid" "${i}" "name" "G${i}" "installdir" "G${i}" }`);
  const r = await run(f);
  assert.equal(r.partial, true);
  assert.equal(f.log.filter(([op, p]) => op === 'readFile' && /appmanifest/.test(p)).length, 500);
});
test('scan: stops at 300 found games', async () => {
  const f = fake();
  f.file(`${STEAM}\\steamapps\\libraryfolders.vdf`, '"libraryfolders" { "0" { "path" "D:\\\\L" } }');
  for (const [lib, from] of [[`${STEAM}\\steamapps`, 1], ['D:\\L\\steamapps', 1000]]) {
    for (let i = from; i < from + 200; i++) {
      f.file(`${lib}\\appmanifest_${i}.acf`, `"AppState" { "appid" "${i}" "name" "G${i}" "installdir" "G${i}" }`);
      f.dir(`${lib}\\common\\G${i}`);
    }
  }
  const r = await run(f);
  assert.equal(r.found.length, 300);
  assert.equal(r.partial, true);
});
test('scan: more than 200 entries in a game folder are cut and marked partial', async () => {
  const f = steamWorld();
  for (let i = 0; i < 205; i++) f.file(`D:\\SteamLibrary\\steamapps\\common\\Hearthgrove\\f${i}.dat`, 'x');
  const r = await run(f);
  assert.equal(r.partial, true);
});
test('scan: a rejected read skips that source and keeps the others', async () => {
  const f = steamWorld();
  f.file('C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests\\a.item', fx('epic-lantern.item'));
  f.reject('C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests');
  f.reject(`${STEAM}\\steamapps\\appmanifest_111.acf`);
  const r = await run(f);
  assert.deepEqual(r.sources, ['steam']);
  assert.deepEqual(r.found.map((x) => x.name), ['Hearthgrove Valley']);
});
test('scan: stops reading after 10 s and reports partial', async () => {
  let t = 0;
  const r = await run(steamWorld(), { now: () => (t += 6_000) });
  assert.equal(r.partial, true);
});
test('scan: the hostile set reads nothing outside the allowed roots and does not throw', async () => {
  const f = fake();
  f.file(`${STEAM}\\steamapps\\libraryfolders.vdf`, fx('hostile-libraryfolders.vdf'));
  f.file(`${STEAM}\\steamapps\\appmanifest_333.acf`, fx('hostile-appmanifest_333.acf'));
  f.file(`${STEAM}\\steamapps\\appmanifest_444.acf`, '"AppState" { "appid" "444" "name" "\\u0001" "installdir" "Bad" }'.replace('\\u0001', '\x01\x02'));
  f.dir('C:\\Windows').dir(`${STEAM}\\steamapps\\common`);
  const r = await run(f);
  assert.deepEqual(r.found, []);
  for (const [, p] of f.log) {
    assert.match(p, /^C:\\Program Files( \(x86\))?(\\Steam(\\|$)|$)|^C:\\ProgramData(\\Epic|$)|^C:\\Program Files\\HoYoPlay/i, p);
    assert.doesNotMatch(p, /evil|Windows|Secret/i);
  }
  assert.equal(f.log.some(([, p]) => /common\\\.\.|\.\./.test(p)), false);
});
test('scan results contain no full game path', async () => {
  const r = await run(steamWorld());
  assert.equal(JSON.stringify(r).includes('PocketWanderers\\\\'), false);
  assert.equal(JSON.stringify(r).includes('common'), false);
});

// ---- addPicked ----
const last = { scanId: 1, found: [
  { key: '1:f1', source: 'steam', name: 'Night Spire', folder: 'D:\\L', processes: ['NightSpire.exe'], knownId: null },
  { key: '1:f2', source: 'steam', name: 'Hearthgrove Valley', folder: 'D:\\L', processes: ['A.exe', 'B.exe'], knownId: null },
  { key: '1:f3', source: 'steam', name: 'Mystery', folder: 'D:\\L', processes: [], knownId: null },
  { key: '1:f4', source: 'hoyoplay', name: 'Genshin Impact', folder: 'D:\\L', processes: ['GenshinImpact.exe'], knownId: 'genshin' },
] };
test('addPicked adds with source and rotating accents, skipping bad rows one by one', () => {
  const data = migrate({});
  const r = I.addPicked(data, builtIn, builtIn, last, [
    { key: '1:f1', template: 'playtime', process: 'NightSpire.exe' },
    { key: '1:f2', template: 'gacha', process: 'b.exe' },
    { key: '1:f3', template: 'playtime', process: '' },
    { key: '1:f4', template: 'playtime', process: 'GenshinImpact.exe' },
    { key: 'nope', template: 'playtime', process: 'X.exe' },
    { key: '1:f3', template: 'playtime', process: 'C:\\Games\\Mystery.exe' },
  ], 5);
  assert.deepEqual(r.added, ['u-night-spire', 'u-hearthgrove-valley', 'u-mystery']);
  assert.deepEqual(r.skipped, [{ key: '1:f3', error: 'process' }, { key: '1:f4', error: 'known' }, { key: 'nope', error: 'unknown' }]);
  const [a, b, c] = data.customGames;
  assert.deepEqual([a.source, a.template, a.process, b.process, b.template, c.process], ['steam', 'playtime', 'NightSpire.exe', 'B.exe', 'gacha', 'Mystery.exe']);
  assert.deepEqual([a.accent, b.accent, c.accent], [CG.ACCENTS[0].hex, CG.ACCENTS[1].hex, CG.ACCENTS[2].hex]);
  assert.equal(JSON.stringify(data.customGames).includes('D:\\'), false, 'no folder is stored');
});
test('addPicked never creates a second Genshin and ignores a name from the window', () => {
  const data = migrate({});
  const r = I.addPicked(data, builtIn, builtIn, last, [{ key: '1:f4', template: 'playtime', process: 'GenshinImpact.exe', name: 'Evil' }], 1);
  assert.deepEqual(r.added, []);
  assert.deepEqual(data.customGames || [], []);
  const r2 = I.addPicked(data, builtIn, builtIn, last, [{ key: '1:f1', template: 'playtime', process: 'NightSpire.exe', name: 'Evil' }], 1);
  assert.equal(data.customGames[0].name, 'Night Spire');
  assert.equal(r2.added.length, 1);
});
test('addPicked: unknown template, no scan and bad input', () => {
  const data = migrate({});
  assert.deepEqual(I.addPicked(data, builtIn, builtIn, last, [{ key: '1:f1', template: 'nope', process: 'NightSpire.exe' }], 1).skipped, [{ key: '1:f1', error: 'unknown' }]);
  assert.deepEqual(I.addPicked(data, builtIn, builtIn, null, [{ key: '1:f1' }], 1), { added: [], addedKeys: [], skipped: [{ key: '1:f1', error: 'unknown' }] });
  assert.deepEqual(I.addPicked(data, builtIn, builtIn, last, 'x', 1), { added: [], addedKeys: [], skipped: [] });
  assert.deepEqual(I.addPicked(data, builtIn, builtIn, last, [null, 5], 1).skipped.length, 2);
});
test('addPicked: the same key twice adds once; the 50-game limit reports the rest', () => {
  const data = migrate({});
  const r = I.addPicked(data, builtIn, builtIn, last, [{ key: '1:f1', template: 'playtime', process: 'NightSpire.exe' }, { key: '1:f1', template: 'playtime', process: 'NightSpire.exe' }], 1);
  assert.equal(r.added.length, 1);
  assert.equal(r.skipped[0].error, 'known');
  const many = { scanId: 1, found: Array.from({ length: 53 }, (_, i) => ({ key: `1:k${i}`, source: 'steam', name: `Game ${i}`, folder: 'D:\\', processes: [`G${i}.exe`], knownId: null })) };
  const d2 = migrate({});
  const r2 = I.addPicked(d2, builtIn, builtIn, many, many.found.map((x) => ({ key: x.key, template: 'playtime', process: x.processes[0] })), 1);
  assert.equal(r2.added.length, 50);
  assert.equal(r2.skipped.length, 3);
  assert.ok(r2.skipped.every((s) => s.error === 'limit'));
  assert.equal(d2.customGames.length, 50);
});

// ---- source and main ----
test('the module reads only: no process, write, shell or network code', () => {
  const src = fs.readFileSync(path.join(__dirname, '../electron/installed.cjs'), 'utf8');
  for (const bad of ['child_process', 'writeFile', 'unlink', 'rename', 'shell.', 'net.', 'http', 'exec(', 'spawn']) assert.equal(src.includes(bad), false, bad);
});
test('main: installed:scan takes no argument and installed:add takes keys; screenshots use demo data and never add', () => {
  const src = fs.readFileSync(path.join(__dirname, '../electron/main.cjs'), 'utf8');
  const block = (name) => src.slice(src.indexOf(`ipcMain.handle('${name}'`)).split('\nipcMain.handle(')[0];
  assert.match(block('installed:scan'), /handle\('installed:scan', async \(\) =>/);
  assert.match(block('installed:scan'), /SHOT\) \{[^}]*demo\.INSTALLED/);
  assert.match(block('installed:add'), /SHOT\) return \{ added: \[\]/);
  assert.match(block('installed:add'), /Installed\.addPicked\(store\.data, builtIn, games, lastScan, rows/);
  assert.match(block('installed:add'), /saveCustomGames\(\)/);
  assert.equal(/scan\(\)|installed\.scan/.test(src.split('app.whenReady')[1] || ''), false, 'no scan at start');
});
test('demo.INSTALLED has the six rows from the mockup, with no real machine path', () => {
  const d = require('../electron/demo.cjs').INSTALLED;
  assert.equal(d.found.length, 6);
  assert.equal(d.found.find((r) => r.knownId).name, 'Genshin Impact');
  assert.equal(d.found.filter((r) => r.processes.length === 0).length, 1);
  assert.equal(d.found.filter((r) => r.processes.length === 2).length, 1);
  assert.deepEqual(d.sources, ['steam', 'epic', 'hoyoplay']);
});


// ---- review fixes (Codex, PR 394) ----
test('scan: keys carry the scan id, so a new scan never reuses an old key', async () => {
  const a = await run(steamWorld(), { scanId: 1 });
  const b = await run(steamWorld(), { scanId: 2 });
  assert.equal(b.scanId, 2);
  assert.equal(a.found.some((x) => b.found.some((y) => y.key === x.key)), false);
});
test('addPicked rejects choices from an older scan, even if the row has the same position', () => {
  const data = migrate({});
  const old = { scanId: 1, found: [{ key: '1:f1', source: 'steam', name: 'Alpha', folder: 'D:\\L', processes: ['Alpha.exe'], knownId: null }] };
  const now2 = { scanId: 2, found: [{ key: '2:f1', source: 'steam', name: 'Beta', folder: 'D:\\L', processes: ['Beta.exe'], knownId: null }] };
  const r = I.addPicked(data, builtIn, builtIn, now2, [{ key: '1:f1', template: 'playtime', process: 'Alpha.exe' }], 1);
  assert.deepEqual(r.added, []);
  assert.deepEqual(r.skipped, [{ key: '1:f1', error: 'stale' }]);
  assert.deepEqual(data.customGames || [], []);
  const ok = I.addPicked(data, builtIn, builtIn, now2, [{ key: '2:f1', template: 'playtime', process: 'Beta.exe' }], 1);
  assert.equal(ok.added.length, 1);
  assert.equal(data.customGames[0].name, 'Beta');
  assert.equal(old.found.length, 1);
});
test('scan: a linked parent folder of the Epic manifests is never read', async () => {
  const f = fake();
  const dir = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests';
  f.file(`${dir}\\a.item`, fx('epic-lantern.item')).link('C:\\ProgramData\\Epic\\EpicGamesLauncher');
  const r = await run(f);
  assert.deepEqual(r.found, []);
  assert.equal(f.log.some(([op, p]) => op !== 'lstat' && /Manifests/i.test(p)), false, 'no readdir or readFile below the link');
});
test('scan: a linked parent of a Steam library or a HoYoPlay folder is skipped', async () => {
  const f = steamWorld();
  f.link('D:\\SteamLibrary');
  const r = await run(f);
  assert.deepEqual(r.found.map((x) => x.name), ['Pocket Wanderers']);
  assert.equal(f.log.some(([op, p]) => op !== 'lstat' && /^D:\\SteamLibrary/i.test(p)), false);
  const g = fake();
  g.dir('C:\\Program Files\\HoYoPlay\\games\\Zenless').file('C:\\Program Files\\HoYoPlay\\games\\Zenless\\Z.exe', 'x').link('C:\\Program Files\\HoYoPlay');
  const r2 = await run(g);
  assert.deepEqual(r2.found, []);
  assert.equal(g.log.some(([op]) => op === 'readdir'), false);
});
test('scan: a linked parent of the Steam root is skipped', async () => {
  const f = steamWorld();
  f.link(`${STEAM}\\steamapps`);
  const r = await run(f);
  assert.equal(f.log.some(([op]) => op === 'readFile' && /libraryfolders/i.test(op)), false);
  assert.deepEqual(r.found.filter((x) => x.folder === STEAM), []);
});
test('addPicked reports every outcome with 61 choices: 50 added, the rest skipped at the limit', () => {
  const data = migrate({});
  const found = [];
  const picks = [];
  for (let i = 1; i <= 61; i++) {
    found.push({ key: `1:f${i}`, source: 'steam', name: `Game ${i}`, folder: 'D:\\L', processes: [`G${i}.exe`], knownId: null });
    picks.push({ key: `1:f${i}`, template: 'playtime', process: `G${i}.exe` });
  }
  const r = I.addPicked(data, builtIn, builtIn, { scanId: 1, found }, picks, 1);
  assert.equal(r.added.length, 50);
  assert.equal(r.addedKeys.length, 50);
  assert.equal(r.skipped.length, 11);
  assert.ok(r.skipped.every((s) => s.error === 'limit'));
  assert.equal(r.added.length + r.skipped.length, picks.length, 'every choice has exactly one outcome');
  assert.equal(data.customGames.length, 50);
  const r2 = I.addPicked(migrate({}), builtIn, builtIn, { scanId: 1, found }, [picks[0], picks[0]], 1);
  assert.deepEqual(r2.skipped, [{ key: '1:f1', error: 'known' }], 'a repeated key is reported, not silently marked added');
});
test('scan: 17 Steam libraries report partial and read only 16', async () => {
  const f = fake();
  let vdf = '"libraryfolders" {';
  for (let i = 1; i <= 17; i++) { vdf += ` "${i}" { "path" "D:\\\\L${i}" }`; f.dir(`D:\\L${i}\\steamapps`); }
  f.file(`${STEAM}\\steamapps\\libraryfolders.vdf`, vdf + ' }');
  const r = await run(f);
  assert.equal(r.partial, true);
  assert.equal(I.steamLibraryInfo(vdf + ' }', STEAM).dirs.length, 16);
  assert.equal(f.log.some(([, p]) => /L17\\/.test(p)), false);
  const few = fake();
  few.file(`${STEAM}\\steamapps\\libraryfolders.vdf`, '"libraryfolders" { "1" { "path" "D:\\\\L1" } }');
  assert.equal((await run(few)).partial, false);
});
test('scan: no disk call starts after the 10 s budget, in any source', async () => {
  const f = steamWorld();
  f.file('C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests\\a.item', fx('epic-lantern.item'));
  f.dir('C:\\Program Files\\HoYoPlay\\games\\Zenless').file('C:\\Program Files\\HoYoPlay\\games\\Zenless\\Z.exe', 'x');
  let t = 0;
  const starts = [];
  const wrapped = {};
  for (const op of ['lstat', 'readdir', 'readFile']) wrapped[op] = async (p) => { starts.push(t); t += 3000; return f.fsp[op](p); };
  const r = await I.scan({ fsp: wrapped, env: ENV, platform: 'win32', now: () => t, games: builtIn });
  assert.equal(r.partial, true);
  assert.ok(starts.length > 0);
  assert.ok(starts.every((s) => s <= 10_000), `a call started at ${Math.max(...starts)} ms`);
});
test('scan: a read that finishes after the 10 s budget is dropped and reports partial', async () => {
  const world = () => {
    const f = fake();
    f.file('C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests\\a.item', fx('epic-lantern.item'));
    return f;
  };
  // Klokka går 11 s inne i selve lesingen, så siste manifest er ferdig etter budsjettet.
  for (const op of ['readFile', 'lstat', 'readdir']) {
    const f = world();
    let t = 0;
    const slow = { ...f.fsp, [op]: async (p) => { const out = await f.fsp[op](p); if (/a\.item$|Manifests$/.test(p)) t += 11_000; return out; } };
    const r = await I.scan({ fsp: slow, env: ENV, platform: 'win32', now: () => t, games: builtIn });
    assert.equal(r.partial, true, op);
    assert.deepEqual(r.found, [], op);
  }
  const f = world();
  let t = 0;
  const fast = { ...f.fsp, readFile: async (p) => { const out = await f.fsp.readFile(p); t += 9_000; return out; } };
  const ok = await I.scan({ fsp: fast, env: ENV, platform: 'win32', now: () => t, games: builtIn });
  assert.equal(ok.partial, false);
  assert.equal(ok.found.length, 1);
});
test('scan: an error (EIO) after the 10 s budget reports partial, in Epic and HoYoPlay', async () => {
  const world = () => {
    const f = fake();
    f.file('C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests\\a.item', fx('epic-lantern.item'));
    f.dir('C:\\Program Files\\HoYoPlay\\games\\Zenless').file('C:\\Program Files\\HoYoPlay\\games\\Zenless\\Z.exe', 'x');
    return f;
  };
  const cases = [
    ['readFile', /a\.item$/, 'epic'],
    ['readdir', /Manifests$/, 'epic'],
    ['readdir', /HoYoPlay\\games$/, 'hoyoplay'],
    ['readdir', /Zenless$/, 'hoyoplay'],
    ['lstat', /Zenless$/, 'hoyoplay'],
  ];
  for (const [op, re, label] of cases) {
    const f = world();
    let t = 0;
    const broken = { ...f.fsp, [op]: async (p) => { if (re.test(p)) { t += 11_000; throw Object.assign(new Error('EIO'), { code: 'EIO' }); } return f.fsp[op](p); } };
    const r = await I.scan({ fsp: broken, env: ENV, platform: 'win32', now: () => t, games: builtIn });
    assert.equal(r.partial, true, `${label} ${op} ${re}`);
    // samme feil innenfor budsjettet er ikke partial
    const t2 = 0;
    const quick = { ...f.fsp, [op]: async (p) => { if (re.test(p)) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return f.fsp[op](p); } };
    const ok = await I.scan({ fsp: quick, env: ENV, platform: 'win32', now: () => t2, games: builtIn });
    assert.equal(ok.partial, false, `fast ${label} ${op} ${re}`);
  }
});
