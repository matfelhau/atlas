import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { menuFor, resolve } from '../src/workspace.js';

const page = '../../src/pages/MostUsed.jsx';
const show = props => render(page, { gameId: 'example', ...props }, 'MostUsedList');
const row = { id: 'a', name: 'Alpha', count: 2, total: 4, share: 50, icon: 'a.png' };

test('Teams uses the roster and a neutral bench, with no period or source picker', async () => {
  const html = await show({ total: 4, rows: [row, { ...row, id: 'b', name: 'Beta', count: 0, share: 0, bench: true, level: 90 }] });
  for (const key of ['widget', 'w-head', 'w-note', 'roster-wrap', 'roster', 'roster-name', 'roster-ico', 'meter', 'chip']) assert.ok(classes(html).has(key), key);
  for (const label of ['From your 4 saved teams', '50%', 'width:50%', 'In 2 of 4 saved teams', 'On the bench', 'Level 90, not in any team', '#/game/example/characters/a']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /chip (up|down)|primary|class="seg|Show more/);
});

test('only 30 rows shown initially', async () => {
  const html = await show({ total: 4, rows: Array.from({ length: 31 }, (_, i) => ({ ...row, id: String(i) })) });
  assert.equal(html.match(/class="roster-name"/g).length, 30);
  assert.match(html, /Show more/);
});

test('empty states and controls for available readers', async () => {
  for (const [source, title] of Object.entries({ teams: 'No saved teams yet', play: 'No party reads in this period', endgame: 'No endgame results in this period' })) {
    const html = await show({ source, available: ['play', 'endgame', 'teams'], total: 0, rows: [] });
    assert.ok(html.includes(title) && classes(html).has('empty'));
    assert.equal(classes(html).has('btn'), source === 'teams');
    assert.equal(html.includes('#/game/example/teams'), source === 'teams');
    assert.equal(html.match(/<button/g).length, source === 'teams' ? 3 : 7);
  }
});

test('Most used is a Teams-only view and never interpreted as a character', () => {
  const views = features => menuFor({ id: 'example' }, features).flatMap(s => s.items).find(v => v.key === 'characters').views;
  const enabled = views(['characters', 'teams', 'patch-changes', 'story']);
  assert.deepEqual(enabled.map(v => v.key), ['roster', 'notes', 'most-used', 'patch-changes', 'story']);
  assert.equal(enabled.find(v => v.key === 'most-used').href, '#/game/example/characters/most-used');
  assert.equal(views(['characters']).some(v => v.key === 'most-used'), false);
  assert.equal(resolve(['characters', 'most-used']).view, 'most-used');
});

test('rank only known owned team members, and never mix a sample team with a personal roster', async () => {
  const mod = { characters: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }], teams: { groups: [{ slots: [{ key: 'one' }, { key: 'two' }] }] } };
  const props = { gameId: 'example', mod, owned: ['a'], teams: { one: ['a'], two: ['b', 'unknown'] } };
  const html = await render(page, props);
  assert.match(html, /Alpha/);
  assert.match(html, /100%/);
  assert.doesNotMatch(html, /Beta/);
  const mixed = await render(page, { ...props, sampleTeams: true, builds: { chars: {} } });
  assert.match(mixed, /No saved teams yet/);
});

test('the full game route uses only Teams today and puts Bennett first', async () => {
  const { default: demo } = await import('../electron/demo.cjs');
  const { default: game } = await import('../electron/games/genshin.cjs');
  const state = {
    sessions: [], games: [game], owned: { genshin: demo.OWNED }, teams: { genshin: demo.TEAMS },
    builds: { genshin: { demo: true } }, sampleTeams: { genshin: true },
  };
  const html = await render('../../src/pages/Game.jsx', { game, tab: 'characters', item: 'most-used', state });
  assert.equal(html.match(/In 2 of 4 saved teams/g).length, 4);
  assert.equal(html.match(/In 1 of 4 saved teams/g).length, 8);
  assert.equal(html.split('<tbody>')[1].match(/<a href="([^"]+)"/)[1], '#/game/genshin/characters/bennett');
  assert.doesNotMatch(html, /aria-label="Source"|aria-label="Period"/);
});

test('a personal team still counts when only the available character builds are samples', async () => {
  const mod = { characters: [{ id: 'a', name: 'Alpha' }], teams: { groups: [{ slots: [{ key: 'one' }] }] } };
  const html = await render(page, { gameId: 'example', mod, teams: { one: ['a'] }, owned: ['sample'], builds: { demo: true, chars: {} } });
  assert.match(html, /In 1 of 1 saved team/);
});
