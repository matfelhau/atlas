import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { dayKey } from '../src/time.js';

const page = '../../src/pages/Home.jsx';
const shelf = (cards) => render(page, { cards }, 'TodayShelf');
const games = [
  { id: 'a', name: 'Alpha Game', short: 'Alpha', art: 'a.webp', focus: '40% 20%' },
  { id: 'b', name: 'Beta', icon: 'b.png' },
  { id: 'c', name: 'Gamma' },
  { id: 'd', name: 'Delta' },
];

test('TodayShelf: accessible game links, art focus, icon and name fallbacks', async () => {
  const times = [111 * 3600000, 44 * 60000, 0, null];
  const html = await shelf(games.map((game, i) => ({ game, ms: times[i] })));
  const links = html.match(/<a\b[^>]*>.*?<\/a>/gs) || [];
  assert.equal(links.length, 4);
  const labels = ['111h played', '44m played', '0m played', 'play time unknown'];
  links.forEach((link, i) => {
    assert.ok(link.includes(`href="#/game/${games[i].id}"`));
    assert.ok(link.includes(`aria-label="${games[i].name}, ${labels[i]}"`));
    assert.ok(link.includes(`>${games[i].short || games[i].name}<`));
    if (i < 3) assert.ok(link.includes(`>${labels[i].split(' ')[0]}<`));
  });
  assert.match(links[0], /object-position:40% 20%/);
  assert.match(links[1], /src="b.png"/);
  assert.doesNotMatch(links[2], /<img/);
  assert.match(links[3], /aria-label="Unknown">—/);
  assert.doesNotMatch(html, /\bbtn\b|<button/);
});

test('TodayShelf: no shelf without cards', async () => {
  assert.equal(await shelf([]), '');
});

test('Home: shelf before Today columns, absent on Week, custom layouts and empty libraries', async () => {
  const state = { games, sessions: [], settings: {}, shelf: { b: { status: 'dropped' } } };
  const html = await render(page, { state });
  const start = html.indexOf('class="today-shelf"');
  assert.ok(start > html.indexOf('home-tabs') && start < html.indexOf('home-cols'));
  assert.doesNotMatch(html.slice(start, html.indexOf('home-cols')), /#\/game\/b"/);
  assert.doesNotMatch(await render(page, { state, route: ['home', 'week'] }), /today-shelf/);
  const settings = { homeLayout: { today: [{ id: 'calendar', size: 'S', hidden: false }] } };
  assert.doesNotMatch(await render(page, { state: { ...state, settings } }), /today-shelf/);
  assert.doesNotMatch(await render(page, { state: { ...state, games: [] } }), /today-shelf/);
});

test('Home: Week is followed directly by the game links before Busy day and all header actions', async () => {
  const checklist = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'task', label: 'Daily task' }] };
  for (const first of [games[0], { ...games[0], checklist }]) {
    const state = { games: [first, games[1]], sessions: [], settings: {} };
    const html = await render(page, { state });
    const header = html.slice(html.indexOf('>Week</button>'), html.indexOf('</header>'));
    assert.match(header, /^>Week<\/button><\/div><div class="today-shelf"><a /);
    const links = [...header.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(links, ['#/game/a', '#/game/b', '#/insights', '#/records']);
    assert.ok(header.indexOf('Edit layout') > header.indexOf('#/game/b'));
    if (first.checklist) assert.ok(header.indexOf('busy-switch') > header.indexOf('#/game/b'));
    assert.doesNotMatch(header, /tabindex="[1-9]/i);
  }
});

test('Home: Busy day keeps the urgent list alone', async () => {
  const checklist = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'task', label: 'Daily task' }] };
  const state = { games: [{ ...games[0], checklist }], sessions: [], settings: { busyDay: dayKey(Date.now()) } };
  const html = await render(page, { state });
  assert.match(html, /widget busy-day/);
  assert.doesNotMatch(html, /today-shelf/);
});
