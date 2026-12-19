const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanCharNotes, applyCharNote } = require('../electron/charnotes.cjs');
const { migrate } = require('../electron/migrate.cjs');
const demo = require('../electron/demo.cjs');
const fixture = require('./fixtures/data/0.1.40-char-notes.json');
const apply = (all, value) => applyCharNote(all, ['g'], 'g', value, 123);

test('clean bounded, known ids and valid fields only', () => {
  assert.deepEqual(cleanCharNotes(null), {});
  const notes = { a: { text: ' ' + 'x'.repeat(300), at: 123 }, b: { text: ' ' }, c: { text: 'unknown' } };
  assert.deepEqual(cleanCharNotes({ g: { tiers: { a: 'S', b: 'D', c: 'B' }, notes } }, { g: new Set(['a', 'b']) }),
    { g: { tiers: { a: 'S' }, notes: { a: { text: 'x'.repeat(280), at: 123 } } } });
  const tiers = Object.fromEntries(Array.from({ length: 510 }, (_, i) => [i, 'A']));
  assert.equal(Object.keys(cleanCharNotes({ g: { tiers } }).g.tiers).length, 500);
});

test('independent edits, removal and reset', () => {
  const ranked = apply({}, { tier: { char: 'a', tier: 'S' } });
  const both = apply(ranked, { note: { char: 'a', text: ' hi ' } });
  assert.deepEqual(both.g.notes.a, { text: 'hi', at: 123 });
  assert.deepEqual(apply(both, { note: { char: 'a', text: ' ' } }), ranked);
  const reset = apply(both, { resetTiers: true });
  assert.deepEqual(reset.g, { tiers: {}, notes: both.g.notes });
  assert.deepEqual(apply(both, { tier: { char: 'a', tier: null } }), reset);
  assert.equal(both.g.tiers.a, 'S');
  for (const bad of [{ resetTiers: true, tier: {} }, { note: { char: 'a', text: '', at: 1 } }, { tier: { char: 'a', tier: 'D' } }, { resetTiers: false }])
    assert.equal(apply(both, bad), null);
  assert.equal(applyCharNote({}, [], 'g', { resetTiers: true }, 123), null);
});

test('migration keeps old calendar notes separate', () => {
  assert.deepEqual(migrate({ notes: { day: 'hello' } }).charNotes, {});
  assert.deepEqual(migrate(fixture).charNotes, fixture.charNotes);
});

test('demo samples never enter a saved edit', () => {
  const sample = demo.withDemoData({}, true).charNotes;
  assert.deepEqual(Object.values(sample.genshin.tiers).sort(), [...'AAAABBSSS']);
  assert.ok(sample.genshin.notes.furina);
  const personal = { genshin: { tiers: { furina: 'A' } } };
  assert.equal(demo.withDemoData({ charNotes: personal, owned: { genshin: ['furina'] } }, true).charNotes, undefined);
  assert.equal(demo.withDemoData({ charNotes: personal }, true).charNotes.genshin.tiers.furina, 'S');
});

test('main accepts the same Traveler id as the roster, not individual elements', () => {
  const roster = require('../electron/genshin-roster.cjs');
  const ids = new Set(roster(require('../src/data/genshin-characters.json')).map(c => c.id));
  const clean = cleanCharNotes({ genshin: { tiers: { traveler: 'B', 'lumine-anemo': 'S' } } }, { genshin: ids });
  assert.deepEqual(clean.genshin.tiers, { traveler: 'B' });
});

test('sample rankings only accompany the sample roster', () => {
  for (const [owned, count] of [[['furina'], 0], [[], 0], [undefined, 1], [undefined, 0]]) {
    const data = { owned: { genshin: owned }, sessions: [], charNotes: {} };
    const builds = { scan: { count } };
    const roster = demo.activity(data, true, [], builds).owned.genshin;
    const notes = demo.withDemoData(data, true, 123, builds).charNotes;
    assert.equal(!!notes, roster === demo.OWNED);
  }
});
