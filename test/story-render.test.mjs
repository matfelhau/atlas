import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const characters = [{ id: 'a', name: 'A', icon: 'sample.png' }, { id: 'b', name: 'B' }];
const quests = [{ id: 'x', char: 'a', title: 'An act', kind: 'story', parts: 2, unlockAr: 40 },
  { id: 'y', char: 'a', title: 'A visit', kind: 'hangout', parts: 4, unlockAr: null }];
const entry = (done, locked = false) => ({ done, locked, src: 'manual', at: 15 });
const story = { x: entry(1), y: entry(3) };
const page = props => render('../../src/pages/Story.jsx', { quests, story, characters, ...props }, 'StoryView');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the real game route renders only the selected story filter', async () => {
  const { default: games } = await import('../electron/games/index.cjs');
  const game = games.find(g => g.id === 'genshin');
  const state = { sessions: [], owned: {}, story: { genshin: { 'fantastic-voyage': entry(4) } } };
  const html = await render('../../src/pages/Game.jsx', { game, tab: 'characters', item: 'story?show=hangout', state });
  assert.match(text(html), /Story progress.*4 of 6 endings/);
  assert.doesNotMatch(html, /Imperatrix Umbrosa/);
  assert.equal(game.story.reader, false);
});

test('story cards use shared controls and show counted acts and endings', async () => {
  const html = await page();
  const cls = classes(html);
  for (const c of ['kpis','seg','lib-grid','widget','w-head','w-note','meter','chip','btn','ghost','small','roster-ico']) assert.ok(cls.has(c), c);
  assert.ok(!cls.has('primary'));
  assert.match(html, /aria-pressed="true"[^>]*>Act 1/);
  assert.match(html, /aria-label="Ending 3"/);
  assert.match(html, /width:50%/);
  assert.match(text(html), /1 of 2 acts.*3 of 4 endings.*No story data for 1 characters/);
});

test('locked, complete and empty views', async () => {
  const locked = await page({ story: { x: entry(1, true), y: entry(0, true) } });
  assert.match(locked, /widget faded/);
  assert.match(locked, /chip strong/);
  assert.match(text(locked), /Not unlocked\. Needs Adventure Rank 40\./);
  assert.match(text(locked), /Unlocked/);
  assert.doesNotMatch(text(locked), /Rank null/);
  assert.match(await page({ story: { x: entry(2) } }), /chip up/);
  assert.match(text(await page({ show: 'done' })), /Nothing here.*Pick another filter/);
  assert.match(text(await page({ quests: [] })), /No story data yet.*Atlas has no checked quest list/);
});
