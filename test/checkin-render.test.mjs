// Render test for the Daily check-in widget (spec 129): shared classes only, fixed now, no timers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Home.jsx';
const reset = { hour: 0, utcOffset: 8 };
const cfg = (url) => ({ name: 'HoYoLAB daily check-in', url, reset });
const genshin = { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', checkin: cfg(null) };
const hsr = { id: 'hsr', name: 'Honkai: Star Rail', short: 'HSR', checkin: cfg('https://act.hoyolab.com/x') };
const zzz = { id: 'zzz', name: 'Zenless Zone Zero', short: 'ZZZ', checkin: cfg(null) };
const NOW = Date.UTC(2026, 11, 18, 12);
const data = { genshin: { since: '2026-12-01', days: ['2026-12-01', '2026-12-02', '2026-12-17'] }, hsr: { since: '2026-12-18', days: ['2026-12-18'] } };
const props = { games: [genshin, hsr, zzz], data, setCheckin() {}, now: NOW };
const view = (p = {}) => render(page, { ...props, ...p }, 'CheckinWidget');

test('the widget uses the shared classes from the spec', async () => {
  const html = await view();
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'set-row', 'set-title', 'set-text', 'btn', 'small', 'text-btn', 'chip', 'up', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Daily check-in<span class="w-note">Marked in Atlas<\/span>/);
  assert.equal((html.match(/class="set-row"/g) || []).length, 3, 'one row per game');
  for (const bad of ['btn primary', 'chip down', 'down', 'empty']) assert.equal(c.has(bad.split(' ')[1] || bad), false, bad);
});

test('Link unknown replaces the open button when url is null, and Mark done still shows', async () => {
  const html = await view({ games: [genshin] });
  assert.match(html, /<span class="muted">Link unknown<\/span>/);
  assert.doesNotMatch(html, /Open check-in/);
  assert.match(html, /<button class="btn small">Mark done<\/button>/);
  assert.match(html, /Not marked today/);
  assert.doesNotMatch(html, /Not marked today<\/span><\/span>|class="chip[^"]*">Not marked today/, 'not a chip');
  assert.match(html, /<span class="muted">Not marked today<\/span>/, 'muted, set apart from the game name like the Done today chip');
});

test('a filled url shows the Open check-in button and the row stays Not marked today', async () => {
  const html = await view({ games: [hsr], data: {} });
  assert.match(html, /<button class="btn small">Open check-in<\/button>/);
  assert.doesNotMatch(html, /Link unknown/);
  assert.match(html, /Not marked today/);
});

test('done shows chip up Done today and an Undo text button instead of Mark done', async () => {
  const html = await view({ games: [hsr] });
  assert.match(html, /<span class="chip up">Done today<\/span>/);
  assert.match(html, /<button class="text-btn">Undo<\/button>/);
  assert.doesNotMatch(html, /Mark done/);
  assert.doesNotMatch(html, /Not marked today/);
});

test('counts: marked, missed, singular and unknown', async () => {
  const html = await view();
  assert.match(html, /3 days marked this month\. 14 missed\./, 'genshin: 1, 2 and 17 marked; 3 to 16 missed');
  assert.match(html, /1 day marked this month\.</, 'hsr: one day, none missed');
  assert.doesNotMatch(html, /1 day marked this month\. 0 missed/);
  assert.match(html, /<span class="muted">Unknown\. Mark a day to start counting\.<\/span>/, 'zzz has no entry');
});

test('the reset is a fixed local clock time and there is no countdown', async () => {
  const html = await view();
  assert.match(html, /New day \d\d:\d\d/);
  assert.doesNotMatch(html, /in \d+ ?h|hours? left|remaining/i);
});

test('empty state is .empty with one line and a muted hint, no button', async () => {
  const html = await view({ games: [{ id: 'nte', short: 'NTE', name: 'NTE' }] });
  const c = classes(html);
  assert.ok(c.has('empty'));
  assert.match(html, /No check-in for your games\./);
  assert.match(html, /<div class="muted">Games with a daily web check-in show up here\.<\/div>/);
  assert.equal(c.has('btn'), false);
  assert.equal(c.has('set-row'), false);
});

test('no plus sign or dash inside a sentence in the visible text', async () => {
  const text = (await view()).replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /\+/);
  assert.doesNotMatch(text, / [-\u2013\u2014] /);
});
