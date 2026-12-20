// Star Rail-portretter: matching mot StarRailRes (electron/hsr-icons.cjs) og at filene finnes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { matchIcons, ELEMENT_FILES, clean } = require('../electron/hsr-icons.cjs');

const res = {
  1001: { name: 'March 7th', element: 'Ice', icon: 'icon/character/1001.png' },
  1224: { name: 'March 7th', element: 'Imaginary', icon: 'icon/character/1224.png' },
  1005: { name: 'Kafka', element: 'Thunder', icon: 'icon/character/1005.png' },
  8001: { name: '{NICKNAME}', element: 'Physical', icon: 'icon/character/8001.png' },
  8002: { name: '{NICKNAME}', element: 'Physical', icon: 'icon/character/8002.png' },
};

test('names with trailing and hard spaces match, variants split by element, Trailblazer by element', () => {
  assert.equal(clean('March\u00a07th:\u00a0The\u00a0Hunt '), 'March 7th: The Hunt');
  const out = matchIcons([
    { id: 'kafka', name: 'Kafka ', element: 'Lightning' },
    { id: 'march-7th', name: 'March 7th', element: 'Ice' },
    { id: 'march-7th-the-hunt', name: 'March\u00a07th:\u00a0The\u00a0Hunt', element: 'Imaginary' },
    { id: 'trailblazer-the-destruction', name: 'Trailblazer - The Destruction', element: 'Physical' },
    { id: 'trailblazer-finality', name: 'Trailblazer: Finality', element: 'Wind' },
    { id: 'hearthlorn', name: 'Hearthlorn', element: 'Physical' },
  ], res);
  assert.deepEqual(out, {
    kafka: 'icon/character/1005.png',
    'march-7th': 'icon/character/1001.png',
    'march-7th-the-hunt': 'icon/character/1224.png',
    'trailblazer-the-destruction': 'icon/character/8002.png',
  });
});

test('every Star Rail icon in the catalogue exists on disk, and most characters have one', () => {
  const { characters } = require('../src/data/hsr-characters.json');
  const withIcon = characters.filter((c) => c.icon);
  assert.ok(withIcon.length >= 90, `${withIcon.length} portraits`);
  for (const c of withIcon) {
    assert.equal(c.icon, `hsr/avatars/${c.id}.png`);
    assert.ok(fs.statSync(path.join(__dirname, '../public', c.icon)).size > 1000, c.icon);
  }
  for (const e of new Set(characters.map((c) => c.element))) assert.ok(ELEMENT_FILES[e], 'element ' + e);
  for (const e of Object.keys(ELEMENT_FILES)) assert.ok(fs.existsSync(path.join(__dirname, '../public/hsr/elements', e + '.png')), e);
});
