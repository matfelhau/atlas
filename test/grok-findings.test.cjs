// Tester for funn fra Grok (issues med merkelappen from:grok): #474, #476, #477, #478.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const H = require('../electron/homejournal.cjs');
const G = require('../electron/gallery.cjs');
const Store = require('../electron/store.cjs');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const NETWORK = ['\\\\evil\\share\\a.png', '//evil/share/a.png', '\\\\?\\UNC\\evil\\share\\a.png', '\\\\.\\UNC\\evil\\share\\a.png', '\\\\?\\C:\\a.png', '\\/evil/share/a.png', '/\\evil/share/a.png', '/\\?\\UNC\\evil\\share\\a.png'];

test('#474 validShotPath rejects network and device paths, keeps local ones', () => {
  for (const p of NETWORK) assert.equal(H.validShotPath(p), false, p);
  for (const p of ['C:\\Pics\\home-1.png', 'D:/Pics/a.jpg', '/home/me/a.webp']) assert.equal(H.validShotPath(p), true, p);
});

test('#474 readShot never touches the file system for a stored network path', (t) => {
  const p = '\\\\evil\\share\\a.png';
  const all = { g: [{ id: 'p-1', name: 'x', steps: [], need: [], shots: [{ path: p, day: '2026-12-06' }] }] };
  const stat = t.mock.method(fs, 'statSync', () => { throw new Error('must not be called'); });
  const file = t.mock.method(fs, 'readFileSync', () => { throw new Error('must not be called'); });
  assert.equal(H.readShot(all, 'g', p), null);
  assert.equal(stat.mock.callCount() + file.mock.callCount(), 0);
});

test('#474 an older network picture stays listed when another project is saved, but is never read and cannot be added anew', (t) => {
  const unc = '\\\\nas\\share\\old.png';
  const games = [{ id: 'g', features: ['homes'] }];
  const a = { id: 'p-1', name: 'A', started: '2026-12-01', steps: [], need: [], shots: [{ path: unc, day: '2026-12-02' }, { path: 'C:\\Pics\\a.png', day: '2026-12-03' }] };
  const stored = { g: H.cleanProjects([a]) };
  assert.deepEqual(stored.g[0].shots.map((s) => s.path), [unc, 'C:\\Pics\\a.png'], 'kept on load and restart');
  // Creating project B sends the whole list back: A keeps its old reference.
  const b = { id: 'p-2', name: 'B', started: '2026-12-20', steps: [], need: [], shots: [] };
  const saved = H.applyHomeJournal(stored, games, 'g', [stored.g[0], b]);
  assert.deepEqual(saved.g[0].shots.map((s) => s.path), [unc, 'C:\\Pics\\a.png']);
  assert.deepEqual(H.cleanProjects(saved.g)[0].shots.map((s) => s.path), [unc, 'C:\\Pics\\a.png'], 'and after a restart');
  // A network path that was not stored before is refused, in any project.
  const fresh = '\\\\evil\\share\\new.png';
  const tried = H.applyHomeJournal(saved, games, 'g', [saved.g[0], { ...b, shots: [{ path: fresh, day: '2026-12-20' }, { path: unc, day: '2026-12-20' }] }]);
  assert.deepEqual(tried.g[1].shots.map((s) => s.path), [unc], 'known reference may move, a new one may not appear');
  assert.equal(H.applyHomeJournal({}, games, 'g', [{ ...b, shots: [{ path: fresh, day: '2026-12-20' }] }]).g[0].shots.length, 0);
  // The stored network reference is never opened.
  const stat = t.mock.method(fs, 'statSync', () => { throw new Error('must not be called'); });
  assert.equal(H.readShot(saved, 'g', unc), null);
  assert.equal(stat.mock.callCount(), 0);
  // The length limit is the stored path's own length: a 500-character reference survives, 501 does not.
  const long = (n) => `\\\\nas\\share\\${'x'.repeat(n - 16)}.png`;
  assert.equal(long(500).length, 500);
  assert.equal(H.storedShotPath(long(500)), true);
  assert.equal(H.storedShotPath(long(501)), false);
  const kept = H.applyHomeJournal({ g: [{ ...a, shots: [{ path: long(500), day: '2026-12-02' }] }] }, games, 'g', [{ ...a, shots: [{ path: long(500), day: '2026-12-02' }] }, b]);
  assert.equal(H.cleanProjects(kept.g)[0].shots[0].path, long(500));
  assert.equal(H.readShot(kept, 'g', long(500)), null);
  assert.equal(stat.mock.callCount(), 0);
  for (const bad of ['\\\\nas\\share\\a.exe', '\\\\nas\\..\\a.png', '\\\\']) assert.equal(H.storedShotPath(bad), false, bad);
});

test('#474 cleanGallery drops network folders from stored or imported data', () => {
  const folders = ['C:\\Shots', '\\\\evil\\share\\shots', '//evil/share', '/\\evil/share', '\\/evil/share', '/\\?\\UNC\\evil\\share', '\\\\?\\UNC\\evil\\share', '/home/me/shots'];
  assert.deepEqual(G.cleanGallery({ folders }).folders, ['C:\\Shots', '/home/me/shots']);
});

test('#476 every BrowserWindow uses the explicit secure webPreferences', () => {
  const src = read('electron/main.cjs');
  const secure = src.match(/const SECURE_PREFS = \{([^}]*)\}/)?.[1] || '';
  for (const rule of [/contextIsolation:\s*true/, /sandbox:\s*true/, /nodeIntegration:\s*false/, /webSecurity:\s*true/, /webviewTag:\s*false/]) assert.match(secure, rule);
  const windows = (src.match(/new BrowserWindow\(/g) || []).length;
  const prefs = src.match(/webPreferences:\s*\{[^}]*\}/g) || [];
  assert.ok(windows >= 2);
  assert.equal(prefs.length, windows, 'each window sets webPreferences');
  for (const b of prefs) {
    assert.match(b, /^webPreferences:\s*\{\s*\.\.\.SECURE_PREFS,/, 'spreads SECURE_PREFS first');
    assert.doesNotMatch(b, /contextIsolation|sandbox|nodeIntegration|webSecurity|webviewTag/, 'and does not override it');
  }
});

test('#476 both windows refuse new windows and navigation away from the app', () => {
  const src = read('electron/main.cjs');
  const lock = src.match(/function lockNavigation\(contents\) \{([^]*?)\n\}/)?.[1] || '';
  assert.match(lock, /setWindowOpenHandler\([^]*action: 'deny'/);
  assert.match(lock, /on\('will-navigate', \(e, url\) => \{ if \(page\(url\) !== page\(contents\.getURL\(\)\)\) e\.preventDefault\(\); \}\)/);
  // The rule itself: same page with another hash is allowed, anything else is stopped.
  const page = (u) => String(u).split('#')[0];
  const here = 'file:///C:/Atlas/dist/index.html#/game/nte';
  assert.equal(page('file:///C:/Atlas/dist/index.html#/') === page(here), true);
  assert.equal(page('https://evil.example/') === page(here), false);
  assert.equal(page('file:///C:/Windows/x.html') === page(here), false);
  assert.match(src, /lockNavigation\(win\.webContents\)/);
  assert.match(src, /lockNavigation\(panel\.webContents\)/);
  assert.equal((src.match(/setWindowOpenHandler\(/g) || []).length, 1, 'only through lockNavigation');
});

test('#474 the picker checks the path before touching the file, and gallery refs use the cleaned folder list', () => {
  const src = read('electron/main.cjs');
  const pick = src.slice(src.indexOf("ipcMain.handle('home-shot-pick'"));
  assert.ok(pick.indexOf('validShotPath(f)') > 0 && pick.indexOf('validShotPath(f)') < pick.indexOf('fs.statSync(f)'));
  const ipc = read('electron/gallery-ipc.cjs');
  assert.match(ipc, /current\(id\)\.folders\[ref\.folder\]/);
  assert.doesNotMatch(ipc, /data\(\)\.gallery\?\.\[id\]\?\.folders\?\.\[ref\.folder\]/);
});

test('#477 save(): an earlier planned write is kept, a shorter delay brings it forward, one write only', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-debounce-'));
  const store = new Store(dir);
  t.after(() => { store.cancel(); fs.rmSync(dir, { recursive: true, force: true }); });
  const flush = t.mock.method(store, 'flush', () => {});
  store.save(10); store.save(1000);
  t.mock.timers.tick(9); assert.equal(flush.mock.callCount(), 0);
  t.mock.timers.tick(1); assert.equal(flush.mock.callCount(), 1, 'the later, longer save did not push the write back');
  t.mock.timers.tick(2000); assert.equal(flush.mock.callCount(), 1, 'and did not add a second write');
  store.timer = null;
  store.save(1000); store.save(10);
  t.mock.timers.tick(10); assert.equal(flush.mock.callCount(), 2, 'a shorter delay brings the write forward');
  t.mock.timers.tick(2000); assert.equal(flush.mock.callCount(), 2, 'the replaced timer never fires');
});

test('#478 preload: every channel has a handler in the main process, and nothing raw is exposed', () => {
  const pre = read('electron/preload.cjs');
  const invoked = [...pre.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map((m) => m[1]);
  const handled = new Set(['electron/main.cjs', 'electron/gallery-ipc.cjs', 'electron/events-ipc.cjs']
    .flatMap((f) => [...read(f).matchAll(/(?:ipcMain\.)?\bhandle\(\s*'([^']+)'/g)].map((m) => m[1])));
  assert.ok(invoked.length > 80);
  assert.deepEqual(invoked.filter((c) => !handled.has(c)), [], 'channels without a handler');
  assert.deepEqual([...handled].filter((c) => !invoked.includes(c)), [], 'handlers the renderer cannot reach');
  assert.equal((pre.match(/exposeInMainWorld\(/g) || []).length, 1);
  assert.doesNotMatch(pre, /ipcRenderer\.(send|sendSync|postMessage)\b/);
  assert.doesNotMatch(pre, /invoke\(\s*[a-zA-Z_$]/, 'no channel name taken from the page');
  assert.doesNotMatch(pre, /exposeInMainWorld\([^)]*ipcRenderer\s*\)/);
});

function mockPreload() {
  const calls = []; let exposed;
  const electron = {
    contextBridge: { exposeInMainWorld: (name, api) => { assert.equal(name, 'atlas'); exposed = api; } },
    ipcRenderer: { invoke: (...a) => { calls.push(a); return Promise.resolve(); }, on: (ch, fn) => calls.push(['on', ch, fn]), removeListener: (ch, fn) => calls.push(['off', ch, fn]) },
  };
  const file = require.resolve('../electron/preload.cjs');
  const Module = require('node:module');
  const m = new Module(file); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m.require = (id) => (id === 'electron' ? electron : require(id));
  m._compile(read('electron/preload.cjs'), file);
  return { exposed, calls, electron };
}

test('#478 preload: setStamina forwards user input including zero with the explicit flag', async () => {
  const { exposed, calls } = mockPreload();
  await exposed.setStamina('hsr', { value: 42, at: 1700000000000, reserve: 0 });
  await exposed.setStamina('genshin', 0);
  assert.deepEqual(calls, [
    ['set-stamina', 'hsr', { value: 42, at: 1700000000000, reserve: 0 }, true],
    ['set-stamina', 'genshin', 0, true],
  ]);
});

test('#478 preload: onState passes only the state and its disposer removes the same handler', () => {
  const { exposed, calls, electron } = mockPreload();
  const flat = (o) => Object.values(o).flatMap((v) => (v && typeof v === 'object' ? flat(v) : [v]));
  assert.ok(flat(exposed).every((v) => v !== electron.ipcRenderer && v !== electron.ipcRenderer.invoke && v !== require), 'no raw IPC or require is exposed');
  assert.equal(typeof exposed.onState, 'function');
  const got = []; const off = exposed.onState((s) => got.push(s));
  const on = calls.find((c) => c[0] === 'on');
  on[2]({ sender: 'event object' }, { a: 1 });
  assert.deepEqual(got, [{ a: 1 }]);
  off();
  assert.deepEqual(calls.at(-1), ['off', 'state', on[2]]);
  exposed.logError('x', null, undefined, null);
  assert.deepEqual(calls.at(-1), ['log-error', 'x', '', '', '']);
});
