import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, findCharacter, loadDetails } from '../src/games/zzz.js';

test('packaged demo includes the catalog loaded by the main process', async () => {
  const { default: pkg } = await import('../package.json', { with: { type: 'json' } });
  assert.ok(pkg.build.files.includes('src/data/zzz-details.json'));
});

test('ZZZ agents keep their HoYoWiki ids, including separate agents and Bangboo with the same name', async () => {
  const { characters, companions } = await loadDetails();
  assert.ok(CHARACTERS.length >= 65);
  assert.deepEqual(Object.keys(characters).map(Number), CHARACTERS.map(c => c.id).sort((a, b) => a - b));
  for (const agent of CHARACTERS) {
    assert.ok(Number.isSafeInteger(agent.id) && agent.id > 0 && agent.name.trim());
    assert.ok([4, 5].includes(agent.rarity));
    assert.deepEqual(characters[agent.id], {});
    assert.equal(findCharacter(agent.id), agent);
    assert.equal(findCharacter(String(agent.id)), agent);
  }
  assert.deepEqual(findCharacter(2), { id: 2, name: 'Anby Demara', rarity: 4 });
  assert.equal(findCharacter(1229).name, 'Robin');
  assert.equal(companions[708].name, 'Robin');
  for (const id of [708, null, 'missing', '02', [2]]) assert.equal(findCharacter(id), null);
});

test('ZZZ details share one lazy load and stable numeric ids across catalogues', async () => {
  const first = loadDetails();
  assert.equal(first, loadDetails());
  const { characters, weapons, companions } = await first;
  assert.ok(Object.keys(weapons).length >= 105);
  assert.ok(Object.keys(companions).length >= 42);
  const ids = [characters, weapons, companions].flatMap(Object.keys);
  assert.equal(new Set(ids).size, ids.length);
  for (const table of [weapons, companions]) {
    for (const [id, item] of Object.entries(table)) {
      assert.match(id, /^[1-9]\d*$/);
      assert.ok(Number.isSafeInteger(Number(id)));
      assert.ok(item.name.trim() && [3, 4, 5].includes(item.rarity));
    }
  }
  assert.deepEqual(weapons[3], { name: 'Demara Battery Mark II', rarity: 4 });
  assert.deepEqual(weapons[45], { name: '[Lunar] Pleniluna', rarity: 3 });
  assert.deepEqual(weapons[80], { name: 'Steel Cushion', rarity: 5 });
  assert.deepEqual(companions[4], { name: 'Penguinboo', rarity: 4 });
});

test('Bangboo without an index rank use the rarity on their HoYoWiki detail pages', async () => {
  const { companions } = await loadDetails();
  assert.deepEqual(companions[1092], { name: 'Booltergeist', rarity: 4 });
  assert.deepEqual(companions[1241], { name: 'Sleepwalkerboo', rarity: 5 });
  assert.deepEqual(companions[1242], { name: 'Pom-Pom', rarity: 5 });
});
