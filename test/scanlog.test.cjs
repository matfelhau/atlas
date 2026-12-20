const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../electron/scanlog.cjs');

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const e = (over = {}) => ({ at: NOW - 1000, game: 'genshin', char: 'mualani', screen: 'attributes', status: 'saved', changed: 1, fields: ['level'], ms: 800, size: [1920, 1080], error: '', ...over });

test('progress entries identify a category or region without a character', () => {
  for (const field of ['ach.wonders', 'map.mondstadt']) {
    const row = e({ char: null, screen: 'progress', fields: [field] });
    assert.deepEqual(L.cleanEntry(row), row);
  }
});

test('read gives an empty log for anything that is not a log', () => {
  for (const v of [null, undefined, 3, 'x', [], {}, { entries: 'x' }]) assert.deepEqual(L.read(v, NOW), { entries: [] });
});

test('read drops invalid entries', () => {
  const bad = [null, 5, {}, e({ at: 'x' }), e({ at: 0 }), e({ status: 'ok' }), e({ screen: 'Map' }), e({ screen: 'a' }), e({ screen: 'x'.repeat(25) }), e({ game: undefined }), e({ game: '' }), e({ game: 'x'.repeat(41) }), e({ game: 7 }), e({ char: 7 }), e({ changed: -1 }), e({ changed: 1.5 }), e({ ms: 'x' }),
    e({ size: [1920] }), e({ size: [0, 1080] }), e({ fields: 'level' }), e({ error: 5 })];
  assert.deepEqual(L.read({ entries: [...bad, e()] }, NOW).entries, [e()]);
});

test('read drops entries older than 60 days and keeps the 60 day edge', () => {
  const log = L.read({ entries: [e({ at: NOW - 61 * DAY }), e({ at: NOW - 60 * DAY }), e({ at: NOW - 59 * DAY })] }, NOW);
  assert.deepEqual(log.entries.map((x) => x.at), [NOW - 59 * DAY, NOW - 60 * DAY]);
});

test('read sorts newest first and caps at 500', () => {
  const many = Array.from({ length: 520 }, (_, i) => e({ at: NOW - i * 1000 }));
  const log = L.read({ entries: [...many].reverse() }, NOW);
  assert.equal(log.entries.length, 500);
  assert.equal(log.entries[0].at, NOW);
  assert.equal(log.entries[499].at, NOW - 499 * 1000);
});

test('read fills missing optional parts and trims long text and lists', () => {
  const log = L.read({ entries: [{ at: NOW - 5, game: 'genshin', status: 'failed', error: 'x'.repeat(300), fields: Array.from({ length: 20 }, (_, i) => `f${i}`) }] }, NOW);
  const x = log.entries[0];
  assert.deepEqual([x.char, x.screen, x.changed, x.ms, x.size], [null, null, 0, 0, null]);
  assert.equal(x.error.length, 120);
  assert.equal(x.fields.length, 12);
});

test('record adds an entry and keeps the log newest first', () => {
  const a = L.record({ entries: [] }, e({ at: NOW - 10 }), NOW);
  const b = L.record(a, e({ at: NOW - 5 }), NOW);
  assert.deepEqual(b.entries.map((x) => x.at), [NOW - 5, NOW - 10]);
  assert.equal(a.entries.length, 1, 'the old log is not changed');
});

test('record returns the same object for a bad entry', () => {
  const log = { entries: [e()] };
  for (const bad of [null, {}, e({ status: 'nope' }), e({ at: NaN }), 'x']) assert.equal(L.record(log, bad, NOW), log);
});

test('record never lets the log pass 500 entries and prunes old ones', () => {
  let log = { entries: [] };
  for (let i = 0; i < 510; i++) log = L.record(log, e({ at: NOW - 600 + i }), NOW);
  assert.equal(log.entries.length, 500);
  assert.equal(log.entries[0].at, NOW - 600 + 509);
  const old = L.record({ entries: [e({ at: NOW - 50 * DAY })] }, e(), NOW + 20 * DAY);
  assert.equal(old.entries.length, 1, 'the 50 day old entry is now over 60 days old and pruned');
});

const before = { level: 80, ascension: 6, cons: 1, talents: [8, 8, 8], weapon: { id: 1, level: 80, refinement: 1 }, relics: [{ slot: 'flower', set: 1, main: { prop: 'HP', value: 4780 } }], sets: [{ id: 1, pieces: 4 }], stats: { hp: 1, atk: 2 }, updated: 1 };

test('changedFields finds level, talents, weapon and a relic slot', () => {
  const after = { ...before, level: 90, talents: [9, 9, 9], weapon: { ...before.weapon, refinement: 2 }, relics: [{ slot: 'flower', set: 1, main: { prop: 'HP', value: 4000 } }, { slot: 'plume', set: 1 }], updated: 9 };
  assert.deepEqual(L.changedFields(before, after).map((c) => c.field), ['level', 'talents', 'weapon.refinement', 'relic.flower', 'relic.plume']);
  const lvl = L.changedFields(before, after)[0];
  assert.deepEqual([lvl.from, lvl.to], [80, 90]);
});

test('changedFields gives one stats entry when any stat differs', () => {
  const after = { ...before, stats: { hp: 5, atk: 6, def: 7 } };
  assert.deepEqual(L.changedFields(before, after).map((c) => c.field), ['stats']);
});

test('changedFields ignores updated and equal records', () => {
  assert.deepEqual(L.changedFields(before, { ...before, updated: 99 }), []);
  assert.deepEqual(L.changedFields(before, structuredClone(before)), []);
  assert.deepEqual(L.changedFields(undefined, undefined), []);
});

test('changedFields treats a missing before as everything new', () => {
  const f = L.changedFields(undefined, { level: 90, relics: [], stats: {}, updated: 1 }).map((c) => c.field);
  assert.deepEqual(f, ['level']);
});

test('screenOf maps each field to its screen', () => {
  const m = { level: 'attributes', ascension: 'attributes', stats: 'attributes', cons: 'constellation', talents: 'talents', 'weapon.id': 'weapon', 'weapon.level': 'weapon', 'weapon.refinement': 'weapon', 'relic.sands': 'artifact', sets: 'sets' };
  for (const [f, s] of Object.entries(m)) assert.equal(L.screenOf(f), s, f);
  assert.equal(L.screenOf('stat.cr'), 'attributes');
  assert.equal(L.screenOf('updated'), null);
});

test('screen bag is accepted with no character, and its field is kept', () => {
  const entry = L.cleanEntry({ at: NOW - 5, game: 'genshin', char: null, screen: 'bag', status: 'unsure', changed: 0, fields: ['bag.104302'], ms: 40, size: [1920, 1080], error: '' });
  assert.deepEqual([entry.screen, entry.char, entry.status, entry.fields], ['bag', null, 'unsure', ['bag.104302']]);
  assert.ok(L.isScreen('bag'));
  assert.equal(L.cleanEntry({ at: NOW - 5, game: 'genshin', screen: 'Inventory', status: 'saved' }), null);
});

test('screens inventory and rewards are accepted, with and without a wearer', () => {
  for (const screen of ['inventory', 'rewards']) {
    assert.ok(L.isScreen(screen));
    assert.equal(L.cleanEntry({ at: NOW - 5, game: 'genshin', char: null, screen, status: 'saved', changed: 1, fields: ['relic'] }).screen, screen);
  }
  assert.equal(L.cleanEntry({ at: NOW - 5, game: 'genshin', char: 'yelan', screen: 'inventory', status: 'saved' }).char, 'yelan');
});

test('a screen id is any reader id: lowercase letters and dashes, 2 to 24 characters', () => {
  for (const ok of ['bag', 'sets', 'piece', 'rank', 'a-b', 'x'.repeat(24)]) assert.ok(L.isScreen(ok), ok);
  for (const bad of ['a', '', 'Bag', '1ab', '-ab', 'a_b', 'x'.repeat(25), null, 7]) assert.ok(!L.isScreen(bad), String(bad));
  assert.equal(L.cleanEntry(e({ screen: 'piece' })).screen, 'piece');
});

test('forGame keeps only the entries of one game', () => {
  const log = { entries: [e({ at: 3 }), e({ at: 2, game: 'other' }), e({ at: 1 })] };
  assert.deepEqual(L.forGame(log, 'genshin').entries.map((x) => x.at), [3, 1]);
  assert.deepEqual(L.forGame(log, 'other').entries.map((x) => x.at), [2]);
  assert.deepEqual(L.forGame(log, 'none'), { entries: [] });
  assert.deepEqual(L.forGame(null, 'genshin'), { entries: [] });
});

test('changedFields takes the slots from the two records, in the order of the newer one', () => {
  const part = (slot, v) => ({ slot, main: { prop: 'p', value: v }, subs: [] });
  const before = { relics: [part('b', 1), part('z', 1)] };
  const after = { relics: [part('a', 1), part('b', 2)] };
  assert.deepEqual(L.changedFields(before, after).map((c) => c.field), ['relic.a', 'relic.b', 'relic.z']);
  assert.deepEqual(L.changedFields({}, { relics: [{ main: 1 }, null, part('q', 1)] }).map((c) => c.field), ['relic.q']);
  assert.deepEqual(L.changedFields({ relics: 'x' }, {}), []);
});

test('endgame is a known screen: an entry with it is kept, with no character and the two fields (idea 100)', () => {
  const entry = L.cleanEntry({ at: NOW - 5, game: 'genshin', char: null, screen: 'endgame', status: 'saved', changed: 1, fields: ['endgame.stars', 'endgame.depth'], ms: 90, size: [1920, 1080], error: '' });
  assert.deepEqual([entry.screen, entry.char, entry.status, entry.fields], ['endgame', null, 'saved', ['endgame.stars', 'endgame.depth']]);
  assert.ok(L.isScreen('endgame'));
  assert.equal(L.cleanEntry({ at: NOW, game: 'genshin', screen: 'Endgame', status: 'saved' }), null);
});

test('daily screen entries are valid without a character', () => {
  assert.ok(L.isScreen('daily'));
  for (const status of ['saved', 'unchanged', 'unsure']) {
    const row = e({ char: null, screen: 'daily', status, fields: ['daily.commissions'] });
    assert.deepEqual(L.cleanEntry(row), row);
  }
  const row = e({ char: null, screen: 'daily', fields: ['daily.pass'] });
  assert.deepEqual(L.record({ entries: [] }, row, NOW).entries, [row]);
});
