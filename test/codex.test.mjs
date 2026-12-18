import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateCodex, hasCodex, regionTotals, regionView } from '../src/codex.js';
import { features } from '../src/games/registry.js';
import { menuFor } from '../src/workspace.js';

const codex = {
  game: 'x',
  regions: [
    { id: 'a', name: 'A', characters: ['c1', 'c2', 'c3'], factions: [{ name: 'F', characters: ['c2'] }] },
    { id: 'b', name: 'B', characters: ['c4'] },
  ],
};
const find = (id) => (id === 'c3' ? null : { id, name: id.toUpperCase() });

test('regionTotals counts owned per region and owned characters without a region', () => {
  const t = regionTotals(codex, ['c1', 'c2', 'zz']);
  assert.deepEqual(t.regions, [{ id: 'a', name: 'A', owned: 2, total: 3 }, { id: 'b', name: 'B', owned: 0, total: 1 }]);
  assert.equal(t.other, 1);
  assert.deepEqual(regionTotals(codex, undefined).regions.map((r) => r.owned), [0, 0]);
});

test('game without codex gives nothing', () => {
  assert.equal(hasCodex(null), false);
  assert.equal(hasCodex({ regions: [] }), false);
  assert.deepEqual(regionTotals(null, ['c1']), { regions: [], other: 0 });
  assert.equal(regionView(undefined, 'a'), null);
});

test('regionView puts owned first, skips characters the app lacks, and falls back on unknown region', () => {
  const v = regionView(codex, 'a', ['c2'], find);
  assert.deepEqual(v.characters.map((x) => x.id), ['c2', 'c1']);
  assert.equal(v.owned, 1);
  assert.equal(v.known, true);
  assert.deepEqual(v.factions[0].characters.map((x) => x.id), ['c2']);
  const u = regionView(codex, 'nope', [], find);
  assert.equal(u.id, 'a');
  assert.equal(u.known, false);
  assert.equal(regionView(codex, '', [], find).id, 'a');
  assert.equal(regionView(codex, 'b', [], find).characters.length, 1);
});

test('validateCodex accepts a good file and reports every kind of mistake', () => {
  assert.deepEqual(validateCodex(codex), []);
  assert.ok(validateCodex(null).length);
  assert.ok(validateCodex({ game: 'x', regions: [] }).length);
  assert.ok(validateCodex({ regions: codex.regions }).some((e) => /game/.test(e)));
  assert.ok(validateCodex({ game: 'x', regions: [{ id: 'a', name: 'A', characters: [] }, { id: 'a', name: 'B', characters: [] }] }).some((e) => /duplicated/.test(e)));
  assert.ok(validateCodex({ game: 'x', regions: [{ id: 'a', name: 'A', characters: ['c1'] }, { id: 'b', name: 'B', characters: ['c1'] }] }).some((e) => /also in/.test(e)));
  assert.ok(validateCodex({ game: 'x', regions: [{ id: 'a', name: 'A', characters: ['c1'] }] }, new Set(['c9'])).some((e) => /unknown character/.test(e)));
  assert.ok(validateCodex({ game: 'x', regions: [{ id: 'a', name: 'A', characters: ['c1'], factions: [{ name: 'F', characters: ['c2'] }] }] }).some((e) => /not a character/.test(e)));
  assert.ok(validateCodex({ ...codex, glossary: [{ term: 'T' }] }).some((e) => /glossary/.test(e)));
  assert.ok(validateCodex({ ...codex, ost: { links: [{ label: 'L', url: 'http://x.com' }] } }).some((e) => /https/.test(e)));
  assert.deepEqual(validateCodex({ ...codex, ost: { links: [{ label: 'L', url: 'https://example.com/a' }] } }), []);
});

test('every src/games/*-codex.json is valid and only names characters the app has', async () => {
  const dir = new URL('../src/games/', import.meta.url);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('-codex.json'));
  assert.ok(files.length >= 1);
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    const id = f.replace('-codex.json', '');
    assert.equal(data.game, id, f);
    const chars = JSON.parse(fs.readFileSync(new URL('../src/data/genshin-characters.json', import.meta.url), 'utf8'));
    const known = id === 'genshin' ? new Set(chars.map((c) => c.id)) : null;
    assert.deepEqual(validateCodex(data, known), [], f);
  }
});

test('Codex page needs the codex feature: hidden without a codex module', () => {
  const g = { id: 'genshin', genre: 'gacha', features: ['characters', 'codex'] };
  const withMod = { genshin: { characters: [], find: () => null, codex } };
  assert.ok(features(g, withMod).includes('codex'));
  assert.ok(!features(g, { genshin: { characters: [], find: () => null } }).includes('codex'));
  assert.ok(!features({ id: 'hsr', features: ['codex'] }, {}).includes('codex'));
  const items = (f) => menuFor(g, f).flatMap((s) => s.items.map((i) => i.key));
  assert.ok(items(['characters', 'codex']).includes('codex'));
  assert.ok(!items(['characters']).includes('codex'));
});
