// Render test for Home › Today "Coming up" (spec 216): shared classes and UI text.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { comingList } from '../src/today.js';

const page = '../../src/pages/Home.jsx';
const H = 3_600_000;
const at = (d, h = 0) => new Date(2026, 11, d, h).getTime();
const now = at(18, 12);
const games = [{ id: 'b', name: 'Bare', short: 'B', accent: '#fff' }];
const starts = (n) => ({ b: Array.from({ length: n }, (_, i) => ({ name: `B${i + 1}`, start: now + (i + 1) * H, end: at(31) })) });
const later = [
  { game: 'b', kind: 'update', day: at(28), at: at(28, 3), version: '2.0' },
  { game: 'b', kind: 'update', day: new Date(2027, 0, 27).getTime(), expected: true, version: '2.1' },
];
const view = (state, events, expanded = false) => render(page,
  { data: comingList({ games, ...state }, events, now, { expanded }), games, now, expanded, onToggle() {} }, 'ComingListView');
const rows = (html) => html.match(/class="event-row[ "]/g)?.length ?? 0;

test('one widget with head, note, both labels in order and a row per item', async () => {
  const html = await view({ banners: starts(7) }, later);
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'check-sub', 'events', 'event-row', 'event-name', 'muted', 'text-btn']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/<section/g) || []).length, 1);
  assert.match(html, /<div class="w-head">Coming up<span class="w-note">Soonest first<\/span><\/div>/);
  assert.match(html, /<div class="check-sub"><span>Next 24 hours<\/span><span>7<\/span><\/div>/);
  assert.ok(html.indexOf('<span>Next 24 hours</span>') < html.indexOf('<span>Later</span>'));
  assert.equal(rows(html), 7, 'five soon and two later');
  assert.match(html, /aria-expanded="false">Show 2 more in the next 24 hours<\/button>/);
  assert.match(html, /Today 13:00/);
  assert.match(html, /Mon 28 Dec · 03:00/);
  assert.equal(html.includes('class="btn'), false);
  assert.equal(c.has('chip'), false);
  assert.doesNotMatch(html, /\bin \d+ (h|hours|days|minutes)\b/);
});

test('expected date keeps the dashed row, the title, the ~ and muted text on the row', async () => {
  const html = await view({}, later);
  assert.match(html, /<div class="event-row expected"[^>]*title="Expected date">/);
  assert.match(html, /<span class="muted small">Expected date<\/span>/);
  assert.match(html, /~Wed 27 Jan/);
});

test('expanded shows every row in order and Show fewer', async () => {
  const html = await view({ banners: starts(7) }, [], true);
  assert.equal(rows(html), 7);
  assert.ok(html.indexOf('B5 banner starts') < html.indexOf('B7 banner starts'));
  assert.match(html, /aria-expanded="true">Show fewer<\/button>/);
});

test('five or fewer rows have no button', async () => {
  for (const expanded of [false, true]) assert.equal((await view({ banners: starts(5) }, [], expanded)).includes('text-btn'), false);
});

test('each empty part has its muted line', async () => {
  assert.match(await view({}, later), /<div class="muted small">Nothing scheduled in the next 24 hours\.<\/div>/);
  assert.match(await view({ banners: starts(1) }, []), /<div class="muted small">No updates scheduled\.<\/div>/);
});

test('nothing at all: the empty state and no part labels', async () => {
  const html = await view({}, []);
  assert.match(html, /<div class="empty"><div>Nothing coming up\.<\/div><div class="muted">Updates, banners and resets show up here\.<\/div><\/div>/);
  assert.equal(html.includes('check-sub'), false);
  assert.equal(html.includes('<button'), false);
});

test('an Unknown claim deadline gives no claim row', async () => {
  const events = { b: { manual: [{ id: 'm-1', name: 'Fest', end: now - H, reward: 5 }], claimed: [], rewards: {}, deadlines: {} } };
  assert.equal((await view({ events }, later)).includes('rewards claim ends'), false);
});

test('the container renders collapsed', async () => {
  const html = await render(page, { state: { games, banners: {} }, games, events: [] }, 'ComingList');
  assert.match(html, /Coming up/);
});
