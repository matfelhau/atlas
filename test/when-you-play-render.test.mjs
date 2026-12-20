import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { bigUnknown } from '../src/missing.js';

const page = '../../src/WhenYouPlay.jsx';
const at = (d, h) => new Date(2026, 5, d, h).getTime();
const ses = (d, h, len = 1) => ({ game: 'g', start: at(d, h), end: at(d, h) + len * 3_600_000 });
const five = [1, 2, 3, 4, 5].map((d) => ses(d, 20));
const count = (html, re) => (html.match(re) || []).length;

test('renders the widget, a 7 by 24 heat grid and two stats with the shared classes', async () => {
  const html = await render(page, { sessions: five });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'heat', 'heat-row', 'heat-day', 'heat-axis', 'kpis', 'big', 'label', 'on']) assert.ok(c.has(k), k);
  assert.match(html, /When you play/);
  // Overskriften har bare tittelen (Mathias 2026-12-20: ikke over to linjer); notatet står under rutenettet.
  assert.match(html, /<div class="w-head">When you play<\/div>/);
  assert.ok(html.indexOf('heat-axis') < html.indexOf('heat-note'));
  assert.match(html, /aria-label="Play time by weekday and hour"/);
  assert.equal(count(html, /<div class="heat-row">/g), 7);
  assert.equal(count(html, /<i[ >]/g), 7 * 24);
  assert.equal(count(html, /class="big/g), 2);
  assert.match(html, /Most common start/);
  assert.match(html, /Typical session/);
  assert.match(html, /Mon 20:00/);
  assert.match(html, /1h</);
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) assert.match(html, new RegExp(`>${d}<`));
  for (const h of ['00', '06', '12', '18']) assert.match(html, new RegExp(`>${h}<`));
  assert.match(html, /Mostly Mondays, 18:00 to 21:00/);
  assert.ok(!c.has('primary'));
  assert.ok(!c.has('chip'));
  assert.ok(!/NaN|undefined|\+/.test(html.replace(/<style[\s\S]*?<\/style>/g, '')));
  assert.doesNotMatch(html, /Unknown/);
  assert.doesNotMatch(html, /Needs five sessions/);
});

test('filled cells carry an inline opacity between 0.18 and 1, empty cells none', async () => {
  const html = await render(page, { sessions: [ses(1, 20, 2), ses(2, 9, 1)] });
  const filled = [...html.matchAll(/<i style="opacity:([0-9.]+)" class="on"/g)].map((m) => +m[1]);
  assert.equal(filled.length, 3);
  assert.ok(filled.every((v) => v >= 0.18 && v <= 1));
  assert.ok(filled.includes(1));
  assert.equal(count(html, /<i[^>]*><\/i>/g), 7 * 24);
  assert.equal(count(html, /class="on"/g), 3);
});

test('the range control has the five choices with setPeriod and is absent without it', async () => {
  const withSeg = await render(page, { sessions: five, period: '90d', setPeriod: () => {} });
  assert.ok(classes(withSeg).has('seg'));
  assert.match(withSeg, /class="seg small"/);
  const buttons = [...withSeg.matchAll(/<button class="([^"]*)">([^<]*)<\/button>/g)];
  assert.deepEqual(buttons.map((m) => m[2]), ['7D', '30D', '90D', '1Y', 'All']);
  assert.deepEqual(buttons.filter((m) => m[1] === 'on').map((m) => m[2]), ['90D']);
  const without = await render(page, { sessions: five, period: '90d' });
  assert.ok(!classes(without).has('seg'));
  assert.doesNotMatch(without, /<button/);
});

test('with four sessions both stats are muted dashes read as Unknown, with the hint shown once', async () => {
  const html = await render(page, { sessions: five.slice(0, 4) });
  assert.equal(count(html, /<span class="muted" role="img" aria-label="Unknown">—<\/span>/g), 2);
  assert.equal(count(html, /big muted/g), 2);
  assert.equal(count(html, /Needs five sessions in this range\./g), 1);
  assert.deepEqual(bigUnknown(html), []);
  assert.match(html, /<i style="opacity/); // rutenettet vises likevel
});

test('one session gives no large Unknown: two dashes and one reason line', async () => {
  const html = await render(page, { sessions: [ses(1, 20)] });
  assert.deepEqual(bigUnknown(html), []);
  assert.equal(count(html, /aria-label="Unknown"/g), 2);
  assert.equal(count(html, /Needs five sessions/g), 1);
});

test('with sessions but none in range, the widget shows the empty state and keeps the range control', async () => {
  const html = await render(page, { sessions: five, from: at(28, 0), period: '7d', setPeriod: () => {} });
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.match(html, /No play in this range/);
  assert.match(html, /Pick a longer range\./);
  assert.ok(!c.has('heat'));
  assert.ok(c.has('seg'));
  assert.ok(!c.has('primary'));
  const bare = await render(page, { sessions: [] });
  assert.match(bare, /No play in this range/);
  assert.ok(!classes(bare).has('seg'));
});

test('two games overlapping count once in the grid', async () => {
  const sessions = [{ game: 'a', start: at(1, 19), end: at(1, 20) }, { game: 'b', start: at(1, 18) + 1_800_000, end: at(1, 19) + 1_800_000 }];
  const html = await render(page, { sessions });
  assert.equal(count(html, /class="on"/g), 2);
});

const recent = Array.from({ length: 6 }, (_, i) => { const t = new Date(); t.setDate(t.getDate() - i - 1); t.setHours(20, 0, 0, 0); return { game: 'genshin', start: +t, end: +t + 3_600_000 }; });
const game = { id: 'genshin', name: 'Genshin Impact' };
const segLabels = (html) => [...html.matchAll(/<button class="[^"]*">(7D|30D|90D|1Y|All)<\/button>/g)].map((m) => m[1]);

test('the Journal shows the widget once, without its own range control, and 1Y in the page range control', async () => {
  const html = await render('../../src/pages/Journal.jsx', { game, sessions: recent, journal: {}, away: {}, setJournal() {}, setAway() {} });
  assert.equal(count(html, /When you play/g), 1);
  assert.ok(html.indexOf('When you play') < html.indexOf('Where the time went'));
  assert.deepEqual(segLabels(html), ['7D', '30D', '90D', '1Y', 'All']);
  assert.ok(!/NaN|undefined/.test(html));
});

test('the Overview shows the shared widget once, without its own range control, and 1Y in the page range control', async () => {
  const html = await render('../../src/pages/Stats.jsx', { breaks: {}, game, mod: null, list: recent, owned: {} });
  assert.equal(count(html, /When you play/g), 1);
  assert.deepEqual(segLabels(html), ['7D', '30D', '90D', '1Y', 'All']);
  assert.match(html, /Play time by weekday and hour/);
  assert.ok(!/NaN|undefined/.test(html));
});

test('the Overview keeps its page level empty state without sessions', async () => {
  const html = await render('../../src/pages/Stats.jsx', { breaks: {}, game, mod: null, list: [], owned: {} });
  assert.match(html, /No sessions yet/);
  assert.doesNotMatch(html, /When you play/);
});

test('Home widget: all games once, 90D picked, sessions of unknown games ignored', async () => {
  const day = new Date(); day.setDate(day.getDate() - 2); day.setHours(0, 0, 0, 0);
  const t = (h, m = 0) => +day + (h * 60 + m) * 60_000;
  // Genshin 18-20 med 18-19 borte (bare 19-20 igjen) og Star Rail 18:30-19:30, samme dag
  const sessions = [
    { game: 'genshin', start: t(19), end: t(20) },
    { game: 'hsr', start: t(18, 30), end: t(19, 30) },
    { game: 'gone', start: t(3), end: t(5) },
  ];
  const html = await render('../../src/pages/Home.jsx', { games: [{ id: 'genshin' }, { id: 'hsr' }], sessions }, 'WhenHome');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'heat', 'seg', 'small']) assert.ok(c.has(k), k);
  assert.deepEqual(segLabels(html), ['7D', '30D', '90D', '1Y', 'All']);
  assert.match(html, /<button class="on">90D<\/button>/);
  assert.equal(count(html, /class="on"/g) - 1, 2, 'two filled cells (18 and 19), the seg button aside');
  assert.ok(html.indexOf('class="seg small"') < html.indexOf('class="w-note heat-note"'), 'note under the grid, not in the header');
  assert.ok(!c.has('primary'));
});
