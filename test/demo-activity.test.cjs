const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Store = require('../electron/store.cjs');
const demo = require('../electron/demo.cjs');

const samples = [{ game: 'genshin', start: 10, end: 20, demo: true }];
const view = (data, on = true) => demo.activity(data, on, samples);

test('a real build prevents demo ownership even before the first ownership edit', () => {
  const data = { sessions: [], owned: {} };
  assert.deepEqual(demo.activity(data, true, samples, { scan: { count: 1 } }).owned, { hsr: demo.HSR_OWNED });
});

test('sample play time is a fallback for empty history only, across all games', () => {
  const data = { sessions: [], owned: {} };
  assert.deepEqual(view(data).sessions, samples);
  assert.deepEqual(view(data, false).sessions, []);
  assert.deepEqual(data, { sessions: [], owned: {} });
  data.sessions.push({ game: 'hsr', start: 10, end: 30 });
  for (const on of [true, false, true]) assert.deepEqual(view(data, on).sessions, data.sessions);
});

test('first edit stores only the selected character and survives restart and demo toggles', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-demo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  const { data } = store;
  assert.deepEqual(view(data).owned.genshin, demo.OWNED);
  assert.deepEqual(view(data, false).owned, {});
  data.owned.genshin = demo.changeOwned(data.owned.genshin, 'amber', true);
  data.sessions.push({ game: 'genshin', start: 100, end: 200 });
  store.flush();
  const saved = new Store(dir).data;
  assert.deepEqual(saved.owned, { genshin: ['amber'] });
  assert.deepEqual(saved.sessions, [{ game: 'genshin', start: 100, end: 200 }]);
  for (const on of [true, false, true]) {
    assert.deepEqual(view(saved, on), on
      ? { owned: { ...saved.owned, hsr: demo.HSR_OWNED }, sessions: saved.sessions, sampleOwned: ['hsr'] }
      : { owned: saved.owned, sessions: saved.sessions });
  }
});

test('removing a sample starts an explicitly empty collection, which stays empty', () => {
  const data = { owned: { hsr: ['march'] }, sessions: [] };
  const id = demo.OWNED[0];
  data.owned.genshin = demo.changeOwned(undefined, id, false);
  assert.deepEqual(view(data).owned, { hsr: ['march'], genshin: [] });
  data.owned.genshin = demo.changeOwned([], id, true);
  assert.deepEqual(view(data).owned.genshin, [id]);
  assert.deepEqual(demo.changeOwned([id], id, true), [id]);
  data.owned.genshin = demo.changeOwned([id], id, false);
  assert.deepEqual(view(data).owned.genshin, []);
});

test('rejects stale whole-roster writes and invalid character edits', () => {
  assert.equal(demo.changeOwned(['amber'], demo.OWNED), null);
  assert.equal(demo.changeOwned([], '', true), null);
  assert.equal(demo.changeOwned([], 'amber', 'false'), null);
});

test('a packaged install includes the roster used by the rank IPC handler', () => {
  assert.ok(require('../package.json').build.files.includes('src/data/hsr-characters.json'));
});

test('an explicit E0 survives removal, restart and reselection without restoring demo entries', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-ranks-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir);
  const data = store.data;
  const id = 'march-7th';
  assert.deepEqual(view(data).owned.hsr, demo.HSR_OWNED);
  data.owned.hsr = demo.changeOwned(undefined, id, true);
  data.ranks = require('../electron/ranks.cjs').applyRank(data.ranks,
    [{ id: 'hsr', features: ['ranks'], ranks: { max: 6 } }], 'hsr', id, 0, data.owned.hsr);
  data.owned.hsr = demo.changeOwned(data.owned.hsr, id, false);
  store.flush();
  const saved = new Store(dir).data;
  for (const on of [true, false, true]) assert.deepEqual(view(saved, on).owned.hsr, []);
  saved.owned.hsr = demo.changeOwned(saved.owned.hsr, id, true);
  assert.deepEqual(view(saved).owned.hsr, [id]);
  assert.equal(saved.ranks.hsr[id].rank, 0);
});
