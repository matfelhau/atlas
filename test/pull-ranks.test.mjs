import { test } from 'node:test';
import assert from 'node:assert/strict';
import games from '../electron/games/index.cjs';
import { render } from './helpers/render.mjs';

const game = games.find((g) => g.id === 'zzz');
const page = '../../src/pages/Pulls.jsx';
const value = { log: [{ banner: 'character', name: 'Ellen', pity: 75, date: '2026-11-07', won5050: true }] };

test('each pull game names both ranks', () => {
  for (const g of games.filter((g) => g.pulls)) {
    assert.deepEqual(g.pulls.ranks, g.id === 'zzz' ? { 5: 'S-Rank', 4: 'A-Rank' } : { 5: '5★', 4: '4★' });
  }
});

test('the registry rejects incomplete or blank rank labels', () => {
  for (const ranks of [null, { 5: 'S' }, { 5: ' ', 4: 'A' }]) {
    assert.throws(() => games.validate({ ...game, pulls: { ...game.pulls, ranks } }), /pulls.ranks/);
  }
});

test('ZZZ pity, luck and overview use S-Rank with and without a log', async () => {
  for (const v of [{}, value]) {
    const pity = await render(page, { game, value: v }, 'Column');
    const luck = await render('../../src/pages/Luck.jsx', { game, value: v });
    const account = await render('../../src/pages/AccountCards.jsx', { game, feats: [], state: { pulls: { zzz: v } } }, 'AccountView');
    assert.doesNotMatch(pity + luck + account, /5★|5-star/);
    assert.match(pity, /Add S-Rank/);
    assert.match(luck, v.log ? /Latest S-Rank/ : /No S-Rank logged yet/);
    assert.match(account, /Next S-Rank/);
  }
});

test('mixed summary uses neutral wording, individual columns follow the game', async () => {
  const html = await render(page, { state: { games, pulls: {} } });
  assert.doesNotMatch(html.split('pulls-cols')[0], /5★|S-Rank/);
  assert.match(html, /Add S-Rank/);
  assert.match(html, /Add 5★/);
});

test('ZZZ recap uses S-Rank for the count and empty log', async () => {
  const start = Date.UTC(2026, 10, 1);
  const versions = [{ name: '3.3', start, end: start + 86400000, days: 1 }];
  const sessions = [{ game: game.id, start, end: start + 3600000 }];
  const html = await render('../../src/pages/Recap.jsx', { game, versions, sessions, state: {} }, 'RecapView');
  assert.match(html, /S-Rank pulls/);
  assert.match(html, /No S-Rank logged/);
});
