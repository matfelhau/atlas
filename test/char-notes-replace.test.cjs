const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Store = require('../electron/store.cjs');
const transfer = require('../electron/transfer.cjs');
const demo = require('../electron/demo.cjs');
const { ownedChange } = require('../electron/charnotes.cjs');

const known = { genshin: new Set(['furina', 'mualani']) };
const personal = { genshin: {
  tiers: { furina: 'A', mualani: 'B' },
  notes: { furina: { text: 'Private', at: 123 } },
} };
const gear = { genshin: { weapons: [{ id: 'manual' }] } };

function replace(store, owned) {
  const file = transfer.buildExport({ scope: 'characters', data: { owned }, builds: {}, version: '1' });
  const parsed = transfer.parse(JSON.stringify(file));
  assert.ok(parsed.ok);
  store.applyImport(transfer.merge(parsed.file, { data: store.data, builds: {} }, { mode: 'replace' }).data);
  store.flush();
  return new Store(path.dirname(store.file));
}

for (const owned of [{}, { genshin: [] }]) {
  test('Replace and restart keep hidden ratings safe with ownership ' + JSON.stringify(owned), t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-notes-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    let store = new Store(dir);
    Object.assign(store.data, { owned: { genshin: ['furina', 'mualani'] },
      charNotes: structuredClone(personal), gear: structuredClone(gear) });
    store.flush();
    store = replace(store, owned);
    assert.deepEqual(store.data.owned, owned);
    const builds = { scan: { count: 0 } };
    const roster = demo.activity(store.data, true, [], builds).owned;
    const overlay = demo.withDemoData(store.data, true, 456, builds).charNotes;
    if (!owned.genshin) {
      assert.deepEqual(roster.genshin, demo.OWNED);
      assert.deepEqual(overlay, demo.charNotes(456));
      assert.equal(demo.withDemoData(store.data, true, 456, { scan: { count: 1 } }).charNotes, undefined);
    } else {
      assert.deepEqual(roster.genshin, []);
      assert.equal(overlay, undefined);
    }
    for (const value of [{ resetTiers: true }, { tier: { char: 'furina', tier: 'C' } },
      { note: { char: 'furina', text: '' } }, { note: { char: 'furina', text: 'Demo' } }]) {
      assert.equal(ownedChange(store.data, known, 'genshin', value, 789), null);
    }
    store.flush();
    store = replace(new Store(dir), { genshin: ['furina', 'mualani'] });
    assert.equal(demo.withDemoData(store.data, true).charNotes, undefined);
    assert.deepEqual(store.data.charNotes, personal);
    assert.deepEqual(store.data.gear, gear);
    store.data.charNotes = ownedChange(store.data, known, 'genshin', { tier: { char: 'furina', tier: 'C' } }, 789);
    store.flush();
    assert.deepEqual(new Store(dir).data.charNotes.genshin.tiers, { furina: 'C', mualani: 'B' });
  });
}
