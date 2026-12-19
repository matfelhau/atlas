const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const Store = require('../electron/store.cjs');
const ModeRuns = require('../electron/moderuns.cjs');
const hsr = require('../electron/games/hsr.cjs');

// Run just the real IPC registration and preload bridge, without starting Electron.
function bridge(store, now, push) {
  const source = file => fs.readFileSync(path.join(__dirname, '../electron', file), 'utf8');
  const handler = source('main.cjs').match(/^ipcMain\.handle\(['"]set-mode-runs['"][\s\S]*?^\}\);/m);
  assert.ok(handler, 'set-mode-runs handler');
  const handlers = new Map();
  vm.runInNewContext(handler[0], {
    ipcMain: { handle: (name, fn) => handlers.set(name, fn) },
    ModeRuns, games: [hsr], store, push, Date: { now: () => now },
  });
  let api;
  const electron = {
    contextBridge: { exposeInMainWorld: (name, value) => { if (name === 'atlas') api = value; } },
    ipcRenderer: { invoke: async (name, ...args) => handlers.get(name)(null, ...args) },
  };
  vm.runInNewContext(source('preload.cjs'), { require: name => {
    assert.equal(name, 'electron');
    return electron;
  } });
  return action => api.setModeRuns(hsr.id, action);
}

test('Universe IPC: Monday reset expires points only, then zero and both runs survive restart', async t => {
  const { pointsThisWeek, runsThisWeek } = await import('../src/modeRuns.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-universe-'));
  let store = new Store(dir);
  t.after(() => {
    store.cancel();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const reset = Date.parse('2026-12-21T03:00:00Z'); // Monday 04:00 server time
  const mode = 'simulated';
  const checklist = { checks: { hsr: { universe: '2026-12-14' } }, days: [] };
  store.data.checklist = structuredClone(checklist);
  const read = now => ModeRuns.read(store.data.modeRuns, [hsr], now).hsr;
  const restart = () => {
    assert.ok(store.timer, 'IPC scheduled persistence');
    store.flush();
    store = new Store(dir);
    assert.deepEqual(store.data.checklist, checklist);
  };
  const points = { points: { mode, value: 0 } };
  const run = { add: { mode, level: 1, score: 0, cleared: true } };
  const pushed = [];
  const before = bridge(store, reset - 1, () => pushed.push(read(reset - 1)));
  assert.equal(await before(points), true);
  assert.equal(await before(run), true);
  restart();
  const old = read(reset - 1);
  assert.equal(pointsThisWeek(old, mode), 0);
  assert.equal(old.log[0].score, 0);
  assert.equal(pointsThisWeek(read(reset), mode), null);
  assert.deepEqual(read(reset).log, old.log);

  const after = bridge(store, reset, () => pushed.push(read(reset)));
  assert.equal(await after(points), true);
  assert.deepEqual(pushed.at(-1).log, old.log);
  assert.equal(await after(run), true);
  restart();
  const current = read(reset);
  assert.deepEqual(current, pushed.at(-1));
  assert.equal(pointsThisWeek(current, mode), 0);
  assert.equal(current.log.length, 2);
  assert.deepEqual(current.log[1], old.log[0]);
  assert.equal(current.log[0].at, reset);
  assert.equal(runsThisWeek(current.log, mode, hsr.checklist.reset, reset), 1);
});
