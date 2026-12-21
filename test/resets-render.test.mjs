// Spec 194: Settings › Games › Server and resets uses the shared classes and the spec's wording.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { resetRows, clockNotice, zoneText } from '../src/serverClocks.js';

const page = '../../src/ResetsPanel.jsx';
const EU = { id: 'europe', name: 'Europe', utcOffset: 1 };
const AS = { id: 'asia', name: 'Asia', utcOffset: 8 };
const cl = { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'a', label: 'A' }], weekly: [{ id: 'w', label: 'W' }] };
const mk = (id, name, extra = {}) => ({ id, name, short: name, servers: [EU], checklist: cl, resets: [{ name: 'Abyss', monthly: 16, at: '04:00 UTC+1' }], ...extra });
const games = [mk('genshin', 'Genshin'), mk('hsr', 'Star Rail', { servers: [EU, AS] }), { id: 'nte', name: 'NTE' }];
const view = (now, over = {}) => {
  const { change, moved } = clockNotice(games, now);
  return { zone: zoneText(now, 'Europe/Oslo'), dayStart: 4, rows: resetRows(games, {}, now), change, moved, ...over };
};
const html = (props) => render(page, props, 'ResetsView');

test('two widgets with head and note, set-row, roster table, plain chips, no primary button', async () => {
  const h = await html(view(new Date(2026, 11, 10, 12).getTime()));
  const c = classes(h);
  for (const k of ['widget', 'w-head', 'w-note', 'set-row', 'roster-wrap', 'roster', 'num', 'chip', 'btn', 'ghost', 'small']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false);
  assert.equal((h.match(/class="widget /g) || []).length, 2, 'no notice in December');
  assert.match(h, /Your time <span class="w-note">Used for play time by day<\/span>/);
  assert.match(h, /Game resets <span class="w-note">On your clock<\/span>/);
  assert.match(h, /Europe\/Oslo \(UTC\+1\)/);
  assert.match(h, /<span class="chip">Auto<\/span>/);
  assert.match(h, /Play before 04:00 counts for the day before\. Game resets and deadlines are not moved\./);
  assert.match(h, /<button class="btn ghost small">Close<\/button>/);
});

test('one server is a plain chip and two servers use select.btn', async () => {
  const h = await html(view(new Date(2026, 11, 10, 12).getTime()));
  assert.match(h, /<span class="chip">Europe · UTC\+1<\/span>/);
  assert.equal((h.match(/<select class="btn" aria-label="[^"]*server"/g) || []).length, 1);
  assert.match(h, /<select class="btn" aria-label="Star Rail server"/);
  assert.match(h, /04:00<br\/><span class="muted small">04:00 server time<\/span>/);
  assert.match(h, /Mon 04:00/);
  assert.match(h, /Abyss: Wed 16 Dec 04:00/);
  for (const t of ['Game', 'Server', 'Daily reset', 'Weekly reset', 'Next resets']) assert.match(h, new RegExp(`<th[^>]*>${t}</th>`));
});

test('the notice shows eight days before the change and not three weeks before', async () => {
  const h = await html(view(new Date(2027, 2, 20, 12).getTime()));
  assert.match(h, /<section class="widget resets-notice"><div class="w-head">Clocks change on Sun 28 Mar<\/div>/);
  assert.match(h, /these resets are 1 hour later on your clock: Genshin and Star Rail\./);
  assert.doesNotMatch(h, /NTE\.|and NTE/);
  const none = await html(view(new Date(2027, 2, 1, 12).getTime()));
  assert.doesNotMatch(none, /Clocks change/);
});

test('each missing cell has an accessible dash and each incomplete game has one explanation below it', async () => {
  const now = new Date(2026, 11, 10, 12).getTime();
  const rows = resetRows([
    games[0], games[2], { id: 'petit-planet', name: 'Petit Planet' }, { id: 'custom', name: 'Custom' },
    mk('partial', 'Partial', { checklist: { ...cl, reset: { hour: 0, utcOffset: 1 } }, resets: [] }),
  ], {}, now);
  const h = await html(view(now, { rows }));
  const table = h.match(/<tbody>(.*?)<\/tbody>/s)[1];
  assert.doesNotMatch(table.replace(/<[^>]+>/g, ''), /Unknown/);
  const lines = [...table.matchAll(/<tr>(.*?)<\/tr>/gs)].map(m => m[1]);
  assert.equal(lines.length, 9, 'five games and four explanations');
  assert.doesNotMatch(lines[0], /—/);
  for (const [i, name] of ['NTE', 'Petit Planet', 'Custom', 'Partial'].entries()) {
    const row = lines[1 + 2 * i];
    assert.ok(row.includes('<td>' + name + '</td>'));
    const cells = [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map(m => m[1]);
    assert.equal(cells.length, 5);
    for (const cell of cells.slice(name === 'Partial' ? 4 : 1)) {
      assert.match(cell, /^<span class="muted" role="img" aria-label="Unknown">—<\/span>$/);
    }
    assert.equal(lines[2 + 2 * i], '<td colSpan="5"><p class="muted small">Reset times for ' + name + ' are not in Atlas yet.</p></td>');
  }
  assert.match(lines[7], /00:00 server time/);
  assert.match(lines[7], /Mon 00:00/);
});

test('no game with reset data shows the empty state', async () => {
  const h = await html(view(new Date(2026, 11, 10).getTime(), { rows: resetRows([{ id: 'nte', name: 'NTE' }], {}, Date.now()) }));
  assert.ok(classes(h).has('empty'));
  assert.match(h, /No reset times yet\./);
  assert.match(h, /Atlas shows them when a game&#x27;s reset time is confirmed\./);
  assert.equal(classes(h).has('roster'), false);
  assert.doesNotMatch(h, /Unknown|Reset times for NTE/);
});

test('midnight day start reads the midnight line; no arrows, plus signs, seconds or countdowns', async () => {
  const h = await html(view(new Date(2027, 2, 20, 12).getTime(), { dayStart: 0 }));
  assert.match(h, /Days change at midnight\. Game resets and deadlines are not moved\./);
  const text = h.replace(/<[^>]*>/g, ' ').replace(/UTC[+-]\d+/g, 'UTC');
  assert.doesNotMatch(text, /[→▲▼+]|\d:\d\d:\d\d| in \d+ ?h|left/);
});
