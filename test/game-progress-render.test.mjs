import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const regions = [{ id: 'first', name: 'First' }, { id: 'second', name: 'Second' }];
const config = { reader: false, minReward: 5 };
const page = progress => render('../../src/pages/GameAchievements.jsx', { regions, progress, config, rate: 160 }, 'GameAchievementsView');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('Genshin game route uses its own achievement counts and leaves the reader off', async () => {
  const { default: games } = await import('../electron/games/index.cjs');
  const game = games.find(g => g.id === 'genshin');
  assert.equal(game.achievements.reader, false);
  const stamp = { at: 10, src: 'manual', conf: null };
  const progress = { genshin: {
    ach: { wonders: { ...stamp, name: 'Wonders', done: 44, total: 58 } },
    map: { inazuma: { ...stamp, pct: 84 } },
  } };
  const state = { sessions: [], owned: {}, progress };
  const html = await render('../../src/pages/Game.jsx', { game, state, tab: 'achievements' });
  assert.match(text(html), /44 of 58 Achievements.*— Primogems left/);
  assert.doesNotMatch(text(html), /At least|pulls or more/);
  assert.match(text(html), /Inazuma 84%.*Sumeru —/);
  assert.match(text(html), /Screen reading for this page is not switched on yet/);
});

test('an empty profile can add a category and edit an unknown region', async () => {
  const html = await page(null);
  assert.match(html, /class="empty"/);
  assert.equal((html.match(/class="big muted"/g) || []).length, 4);
  assert.equal((html.match(/role="img" aria-label="Unknown">—/g) || []).length, 6);
  assert.doesNotMatch(text(html), /Unknown/);
  assert.equal((html.match(/>Set</g) || []).length, 2);
  assert.match(html, /No achievement counts yet/);
  assert.equal(html.match(/>Add category</g).length, 1);
  assert.match(text(html), /— Achievements.*First —.*Second —/);
  assert.match(html, /Screen reading for this page is not switched on yet/);
  assert.ok(!classes(html).has('primary'));
});

test('a real zero stays visible in stats and on the map', async () => {
  const html = await page({ ach: { test: { name:'Test', done:0, total:10, at:10, src:'manual', conf:null } },
    map: { first: { pct:0, at:10, src:'manual', conf:null } } });
  assert.match(text(html), /0 of 10 Achievements.*0% Complete.*First 0%.*Second —/);
});

test('categories, completion and estimated rewards use shared controls', async () => {
  const at = +new Date(2026, 11, 18);
  const stamp = { at, src: 'manual', conf: null };
  const html = await page({
    ach: { wonders: { ...stamp, name: 'Wonders', done: 44, total: 58 }, heroes: { ...stamp, name: 'Heroes', done: 62, total: 68 } },
    map: { first: { ...stamp, pct: 84 } },
    log: [{ day: '2026-12-04', done: 97 }, { day: '2026-12-18', done: 106 }],
  });
  for (const c of ['kpis', 'widget', 'w-head', 'w-note', 'kv-row', 'meter', 'chip', 'btn', 'ghost', 'small']) assert.ok(classes(html).has(c), c);
  assert.match(text(html), /106 of 126.*In 2 categories read.*9 New since last read.*Since 4 Dec.*At least 100.*84%/);
  assert.match(text(html), /At least 100 Primogems left 0 pulls or more/);
  assert.match(html, /width:76%/);
  assert.match(text(html), /First 84%.*Second —/);
  assert.match(text(html), /Typed 18 Dec/);
  assert.ok(!classes(html).has('primary'));
});
