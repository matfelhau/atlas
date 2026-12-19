import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { rosterStatus } from '../src/scanRoster.js';
import { friendshipRows } from '../src/friendship.js';

const p = '../../src/pages/Friendship.jsx';
const trust = { name: 'Trust', level: 'Trust level', max: 6, close: 4, tab: 'Info' };
const chars = [
  { id: 'a', name: 'Anby', rarity: 4 },
  { id: 'b', name: 'Billy', rarity: 4 },
  { id: 'c', name: 'Corin', rarity: 4 },
  { id: 'd', name: 'Ellen', rarity: 5 },
];
const lv = (n) => ({ friendship: n, cover: { friendship: true } });
const builds = { chars: { a: lv(6), b: lv(5), c: lv(2) } };
const opts = { max: 6, close: 4 };
const base = (over = {}) => ({ rows: friendshipRows(chars, ['a', 'b', 'c', 'd'], builds, {}, opts), scanRows: [], scannerOn: true, playing: true, bond: trust, gameName: 'ZZZ', ...over });

test('filled Trust page uses the shared classes and Trust texts', async () => {
  const html = await render(p, base(), 'FriendshipView');
  const c = classes(html);
  for (const k of ['page-head', 'widget', 'w-head', 'plan-row', 'meter', 'chip', 'up', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<h2>Trust<\/h2>/);
  assert.match(html, /Trust level per character and who is closest to level 6\./);
  assert.match(html, /Closest to level 6/);
  assert.match(html, /<span class="chip up">Done<\/span>/);
  assert.ok(html.indexOf('Billy') < html.indexOf('Anby'), 'level 5 row first');
  assert.match(html, /1 level to level 6/);
  assert.equal(/Friendship|Companionship|Profile|Genshin/.test(html), false);
  assert.equal(/\b10\b/.test(html), false);
  assert.equal(html.includes('chip down'), false);
  assert.equal(html.includes('primary'), false);
  assert.equal(html.includes('<input'), false);
});

test('an unread row shows Not scanned, the tab hint and no meter in that row', async () => {
  const html = await render(p, base(), 'FriendshipView');
  const row = html.split('<div class="plan-row">').find((r) => r.includes('Ellen'));
  assert.match(row, /<span class="chip">Not scanned<\/span>/);
  assert.match(row, /Open Ellen and look at Info\./);
  assert.equal(row.includes('meter'), false);
});

test('a level above max shows as Not scanned', async () => {
  const rows = friendshipRows(chars, ['a'], { chars: { a: lv(7) } }, {}, opts);
  const html = await render(p, base({ rows }), 'FriendshipView');
  assert.match(html, /Not scanned/);
  assert.equal(html.includes('meter'), false);
});

test('no owned characters: .empty with one Open characters button', async () => {
  const html = await render(p, base({ rows: [], onCards: () => {} }), 'FriendshipView');
  assert.ok(classes(html).has('empty'));
  assert.equal((html.match(/<button/g) || []).length, 1);
  assert.match(html, /class="btn"[^>]*>Open characters</);
  assert.match(html, /Mark characters as owned to see trust levels\./);
});

test('demo data shows the demo empty state', async () => {
  const html = await render(p, base({ demo: true }), 'FriendshipView');
  assert.ok(classes(html).has('empty'));
  assert.match(html, /Demo data has no trust levels\./);
  assert.match(html, /Turn off demo data in Settings to see what your own scans read\./);
});

test('nobody close: the top card says so with the close level', async () => {
  const rows = friendshipRows(chars, ['c'], { chars: { c: lv(2) } }, {}, opts);
  assert.match(await render(p, base({ rows }), 'FriendshipView'), /No one is at level 4 or higher yet\./);
});

test('Start card uses the short game name', async () => {
  const scanRows = [{ id: 'd', name: 'Ellen', state: 'none', done: [], missing: ['friendship'], hand: [], scanned: null, stale: false }];
  const html = await render(p, base({ scanRows, playing: false }), 'FriendshipView');
  assert.match(html, /Start ZZZ to scan\./);
  assert.match(html, /Open <b>Ellen<\/b> and look at Info\./);
});

test('Genshin bond (undefined) keeps the old page', async () => {
  const html = await render(p, { rows: friendshipRows(chars, ['a'], { chars: { a: lv(9) } }, {}), scanRows: [], scannerOn: true, playing: true }, 'FriendshipView');
  assert.match(html, /<h2>Friendship<\/h2>/);
  assert.match(html, /Companionship level per character and who is closest to level 10\./);
  assert.match(html, /1 level to level 10/);
});

test('shared files hold no Genshin words or bond strings', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['src/pages/Friendship.jsx', 'src/pages/Characters.jsx', 'src/pages/ScanStatus.jsx', 'src/friendship.js']) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.equal(/Companionship|Profile|Genshin/.test(src), false, f);
    assert.equal(/'Friendship'|"Friendship"|>Friendship</.test(src), false, f);
  }
});

test('one owned character and builds undefined: Not scanned, never "All 0 owned characters are scanned"', async () => {
  const rows = friendshipRows(chars, ['a'], undefined, {}, opts);
  const scanRows = rosterStatus(chars, ['a'], undefined, { withFriendship: true, bondTab: 'Info' });
  const html = await render(p, base({ rows, scanRows }), 'FriendshipView');
  assert.match(html, /Not scanned/);
  assert.doesNotMatch(html, /are scanned/);
  assert.match(html, /Open <b>Anby<\/b> and look at /);
});

test('empty scan basis never claims everything is scanned', async () => {
  const html = await render('../../src/pages/ScanStatus.jsx', { rows: [], scannerOn: true, playing: true, gameName: 'ZZZ' }, 'OpenNow');
  assert.doesNotMatch(html, /are scanned/);
});
