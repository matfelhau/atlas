import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const NOW = Date.UTC(2026, 11, 18, 12);
const DAY = 86_400_000;
const rows = [
  { id: 'b', name: 'Bennett', state: 'partial', done: ['weapon'], missing: ['attributes', 'artifacts', 'talents', 'cons'], hand: [], scanned: NOW - 3 * DAY, stale: false },
  { id: 'c', name: 'Citlali', state: 'none', done: [], missing: ['attributes', 'weapon', 'artifacts', 'talents', 'cons'], hand: [], scanned: null, stale: false },
  { id: 'a', name: 'Amber', state: 'complete', done: ['attributes', 'weapon', 'artifacts', 'talents', 'cons'], hand: ['cons'], scanned: NOW - 20 * DAY, stale: true },
];
const p = '../../src/pages/ScanStatus.jsx';
const base = { rows, scannerOn: true, playing: true, gameName: 'Genshin', now: NOW };

test('scan status uses shared classes and the spec texts', async () => {
  const html = await render(p, base, 'ScanStatusView');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'plan-row', 'chip', 'strong', 'up']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /1 of 3 characters fully scanned\./);
  assert.match(html, /Open in game now/);
  assert.match(html, /Open <b>Bennett<\/b> and look at Attributes, Artifacts, Talents and Constellation\./);
  assert.match(html, /<span class="chip up">Complete<\/span>/);
  assert.match(html, /<span class="chip">Partial<\/span>/);
  assert.match(html, /<span class="chip">Not scanned<\/span>/);
  assert.match(html, /Scanned 3 days ago/);
  assert.match(html, /Never/);
  assert.match(html, /Entered by hand: Constellation\./);
  assert.match(html, /class="muted stale"/);
});

test('Start Genshin only shows when it is not running; scanner off links to settings', async () => {
  assert.equal((await render(p, { ...base, playing: true }, 'ScanStatusView')).includes('Start Genshin to scan.'), false);
  assert.match(await render(p, { ...base, playing: false }, 'ScanStatusView'), /Start Genshin to scan\./);
  assert.match(await render(p, { ...base, scannerOn: false }, 'ScanStatusView'), /Turn on Read character screens in <a class="text-btn" href="#\/settings\/games">Settings<\/a>/);
});

test('all complete: card says all scanned with the oldest scan age', async () => {
  const done = [rows[2]];
  const html = await render(p, { ...base, rows: done }, 'ScanStatusView');
  assert.match(html, /All 1 owned characters are scanned\./);
  assert.match(html, /Oldest scan: 2 weeks ago\./);
});

test('no owned characters: empty state with one Open characters button', async () => {
  const html = await render(p, { ...base, rows: [], onCards() {} }, 'ScanStatusView');
  assert.match(html, /<div class="empty"><span>Mark characters as owned to build a scan list\.<\/span>/);
  assert.equal((html.match(/<button class="btn"/g) || []).length, 1);
  assert.match(html, />Open characters</);
});

test('demo builds show the empty state, never statuses', async () => {
  const html = await render(p, { ...base, demo: true }, 'ScanStatusView');
  assert.equal(html.includes('plan-row'), false);
  assert.equal(html.includes('Complete'), false);
  assert.match(html, /class="empty"/);
});

const fp = '../../src/pages/Friendship.jsx';
const frows = [
  { id: 'a', name: 'Amber', level: 9, togo: 1, group: 'close', inTeam: true },
  { id: 'b', name: 'Bennett', level: 3, togo: 7, group: 'rest', inTeam: false },
  { id: 'd', name: 'Diluc', level: 10, togo: 0, group: 'done', inTeam: false },
  { id: 'c', name: 'Citlali', level: null, togo: null, group: 'unknown', inTeam: false },
];

test('friendship rows: meter, Lv label, singular, Done chip, Not scanned without a bar', async () => {
  const html = await render(fp, { rows: frows, scanRows: [], scannerOn: true, playing: true }, 'FriendshipView');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'plan-row', 'meter', 'chip', 'up']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Lv 9/);
  assert.match(html, /1 level to level 10/);
  assert.match(html, /7 levels to level 10/);
  assert.match(html, /<span class="chip up">Done<\/span>/);
  assert.match(html, /<span class="chip">Not scanned<\/span>/);
  assert.match(html, /Open Citlali and look at Profile\./);
  assert.equal((html.match(/class="meter"/g) || []).length, 3, 'no bar for the unread one');
  assert.match(html, /Closest to level 10/);
  assert.equal(html.includes('<input'), false, 'no input to type a level');
});

test('friendship: nobody close, and the empty states', async () => {
  const none = await render(fp, { rows: frows.slice(1), scanRows: [], scannerOn: true, playing: true }, 'FriendshipView');
  assert.match(none, /No one is at level 8 or higher yet\./);
  const empty = await render(fp, { rows: [], scanRows: [], onCards() {} }, 'FriendshipView');
  assert.match(empty, /Mark characters as owned to see friendship levels\./);
  assert.match(empty, />Open characters</);
  const demo = await render(fp, { rows: [], scanRows: [], demo: true }, 'FriendshipView');
  assert.equal(demo.includes('plan-row'), false);
});

test('the whole roster card names the game it is for', async () => {
  const html = await render(p, { ...base, playing: false, gameName: 'Alpha' }, 'ScanStatusView');
  assert.match(html, /Start Alpha to scan\./);
  assert.equal(html.includes('Genshin'), false);
});
