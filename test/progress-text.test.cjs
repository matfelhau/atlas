const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAchievements, parseMapProgress } = require('../electron/scan/genshin-hud.cjs');

test('category text keeps row counts and their confidence, ignores incomplete lines', () => {
  const text = 'Wonders of the World 44/58\nMissing\nAdventures 2 / 4';
  assert.deepEqual(parseAchievements(text, [{ text: '44/58', conf: 62 }]), [
    { name: 'Wonders of the World', done: 44, total: 58, conf: 62 },
    { name: 'Adventures', done: 2, total: 4, conf: null },
  ]);
});

test('map text requires a known region and a valid percentage', () => {
  const regions = [{ id: 'liyue', name: 'Liyue' }];
  assert.deepEqual(parseMapProgress('Liyue\nExploration Progress 98%', [{ text: '98%', conf: 80 }], regions),
    { region: 'liyue', pct: 98, conf: 80 });
  for (const text of ['Unknown 98%', 'Liyue 42', 'Liyue 101%', 'Liyue -5%', 'Liyue 0.5%']) {
    assert.equal(parseMapProgress(text, [], regions), null);
  }
});
