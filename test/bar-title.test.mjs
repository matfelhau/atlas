import { test } from 'node:test';
import assert from 'node:assert/strict';
import games from '../electron/games/index.cjs';
import { barTitle, bannerGone } from '../src/barTitle.js';

const game = games.find(g => g.id === 'genshin');
const feats = game.features;

test('the title names the open menu item, never its tab', () => {
  assert.deepEqual(barTitle(game, feats, ['characters', '', '']), { icon: game.icon, game: 'Genshin Impact', page: 'Characters' });
  assert.equal(barTitle(game, feats, ['pulls', 'savings', '']).page, 'Pulls');
  assert.equal(barTitle(game, feats, ['missing']).page, 'Overview');
});

test('custom game without an icon, absent game and empty menu', () => {
  const custom = { id: 'u-example', name: 'Example' };
  assert.deepEqual(barTitle(custom, [], []), { icon: '', game: 'Example', page: 'Overview' });
  assert.equal(barTitle(null, [], []), null);
  assert.equal(barTitle({}, [], []), null);
});

test('the banner clears the visible area exactly at the lower edge, including zoom and updates', () => {
  const gone = (bannerBottom, mainTop = 0, barBottom = 40) => bannerGone({ bannerBottom, mainTop, barBottom });
  assert.equal(gone(41), false);
  assert.equal(gone(40), true);
  assert.equal(gone(-100), true);
  assert.equal(gone(60, 76), true);
  assert.equal(gone(77, 76), false);
  assert.equal(gone(48.5, 0, 48.5), true);
  for (const bad of [null, undefined, NaN, Infinity, -Infinity]) {
    assert.equal(gone(bad), false);
    assert.equal(bannerGone({ bannerBottom: 0, mainTop: bad, barBottom: 40 }), false);
    assert.equal(bannerGone({ bannerBottom: 0, mainTop: 0, barBottom: bad }), false);
  }
});
