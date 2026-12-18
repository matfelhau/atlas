const test = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../electron/demo.cjs');
const { sanitizeForGame } = require('../electron/teams.cjs');

test('mark only games with injected demo teams, never personal teams with the same members', () => {
  const other = { one: ['someone'] };
  const sample = demo.withDemoData({ teams: { other } }, true);
  assert.deepEqual(demo.sampleTeamGames(sample), { genshin: true });
  const personal = { teams: { genshin: structuredClone(demo.TEAMS), other } };
  assert.deepEqual(demo.sampleTeamGames(demo.withDemoData(personal, true)), {});
  assert.deepEqual(demo.sampleTeamGames(demo.withDemoData({}, false)), {});
});

test('refresh the roster only when the first personal save replaces sample teams', () => {
  const refresh = (teams, stored = {}, enabled = true) => {
    const submitted = demo.stripDemoTeams(teams, stored, 'genshin', enabled);
    const clean = sanitizeForGame([{ id: 'genshin' }], 'genshin', submitted);
    return demo.replacedSampleTeams(teams, submitted, clean);
  };
  assert.equal(refresh({}), false);
  assert.equal(refresh(structuredClone(demo.TEAMS)), false);
  const personal = { abyssA: ['fischl'] };
  assert.equal(refresh(personal), true);
  assert.equal(refresh(personal, personal), false);
  assert.equal(refresh(personal, {}, false), false);
  assert.equal(refresh({ 'invalid slot': ['fischl'] }), false);
});
