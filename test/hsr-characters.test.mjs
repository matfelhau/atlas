import { test } from 'node:test';
import assert from 'node:assert/strict';
import data from '../src/data/hsr-characters.json' with { type: 'json' };
import { CHARACTERS, findCharacter } from '../src/games/hsr.js';

test('Star Rail catalogue has a dated official source and unique stable character ids', () => {
  assert.match(data.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new URL(data.source).hostname, 'wiki.hoyolab.com');
  assert.ok(data.characters.length >= 99);
  assert.equal(new Set(data.characters.map(c => c.id)).size, data.characters.length);
  for (const c of data.characters) {
    assert.equal(c.id, c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    assert.ok(c.id && [4, 5].includes(c.rarity) && c.element.trim() && c.path.trim());
    assert.ok(c.icon === null || /^hsr\//.test(c.icon));
  }
});

test('Star Rail lookup keeps variants distinct and sorts rarity descending, then name', () => {
  assert.deepEqual(CHARACTERS, [...data.characters].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name)));
  for (const c of CHARACTERS) assert.equal(findCharacter(c.id), c);
  assert.equal(findCharacter('unknown-id'), null);
  assert.equal(findCharacter('march-7th-the-hunt').path, 'Hunt');
  assert.equal(findCharacter('march-7th').path, 'Preservation');
  assert.equal(findCharacter('firefly-afterflare').path, 'To Be Announced');
  assert.equal(findCharacter('trailblazer-finality').path, 'To Be Announced');
});
