// Render-test for Your games (spec 67): delte klasser og tekster.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const CG = require('../electron/customgames.cjs');
const builtIn = require('../electron/games/index.cjs');
const demo = require('../electron/demo.cjs');
const page = '../../src/pages/YourGames.jsx';

const entry = { id: 'u-wuthering-waves', name: 'Wuthering Waves', process: 'Client-Win64-Shipping.exe', template: 'gacha', accent: '#75C0FF', added: 1, source: 'manual' };
const stateOf = (customGames) => ({ games: [...builtIn, ...customGames.map(CG.toGame)], customGames });
const count = (html, re) => (html.match(re) || []).length;
const blank = { name: '', process: '', template: 'gacha', accent: '#FF9A72' };

test('filled list: widget, head, rows, small buttons and the note', async () => {
  const html = await render(page, { state: stateOf([entry]) });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'set-row', 'set-game', 'btn', 'small', 'danger']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Your games/);
  assert.match(html, /<span class="w-note">1 of 50<\/span>/);
  assert.match(html, /Wuthering Waves/);
  assert.match(html, /Gacha game · Client-Win64-Shipping\.exe/);
  assert.match(html, /<button class="btn small">Add game<\/button>/);
  assert.match(html, />Edit<\/button>/);
  assert.match(html, /btn small danger">Remove<\/button>/);
  assert.equal(c.has('empty'), false);
  assert.equal(c.has('primary'), false, 'no primary button while the form is closed');
  assert.equal(/<select/.test(html), false);
});

test('empty state: .empty with its two lines and no button inside', async () => {
  const html = await render(page, { state: stateOf([]) });
  assert.ok(classes(html).has('empty'));
  assert.match(html, /No games of your own yet\./);
  assert.match(html, /Add any game to track its play time\./);
  assert.match(html, /<span class="w-note">0 of 50<\/span>/);
  assert.equal(/class="empty"[^]*<button/.test(html.split('</section>')[0].split('cg-side')[0]), false);
  assert.equal(count(html, /set-row/g), 0);
});

test('open add form: three template chips, one primary, eight colour chips with a dot, one picked', async () => {
  const html = await render(page, { state: stateOf([]), initialForm: { mode: 'add', input: { ...blank, accent: '#B2D976' }, touched: {} } });
  const c = classes(html);
  assert.ok(c.has('search') && c.has('label') && c.has('dot'));
  assert.equal(count(html, /class="btn primary"/g), 1);
  assert.match(html, /<button class="btn primary" disabled="">Add game<\/button>/);
  assert.match(html, />Cancel<\/button>/);
  for (const t of ['Gacha game', 'Life-sim', 'Play time only']) assert.match(html, new RegExp(`>${t}</button>`));
  assert.match(html, /Sessions, journal and goals\. Pulls and versions need game data Atlas does not have\./);
  assert.equal(count(html, /<button class="chip( on)?"[^>]*><i class="dot"/g), 8, 'eight colour chips with a dot');
  for (const n of ['Coral', 'Blue', 'Mint', 'Violet', 'Green', 'Ice', 'Amber', 'Pink']) assert.match(html, new RegExp(`</i>${n}</button>`));
  assert.equal(count(html, /class="chip on"/g), 2, 'one picked template and one picked colour');
  assert.match(html, /Start from a template/);
  assert.match(html, /Pages it will get/);
  assert.match(html, /<span class="chip">Overview<\/span><span class="chip">Sessions<\/span><span class="chip">Plan<\/span>/);
  assert.match(html, /placeholder="Game\.exe"/);
  assert.match(html, /The game&#x27;s own \.exe, not the launcher\. You can paste a full path\. Atlas keeps only the file name\./);
  assert.equal(/<select/.test(html), false);
  assert.equal(c.has('down'), false, 'a quiet new form shows no errors');
});

test('the play time template previews two pages', async () => {
  const html = await render(page, { state: stateOf([]), initialForm: { mode: 'add', input: { ...blank, template: 'playtime' }, touched: {} } });
  assert.match(html, /<span class="chip">Overview<\/span><span class="chip">Sessions<\/span>/);
  assert.equal(html.includes('>Plan</span>'), false);
});

test('error state: chip down Check next to the label and the error text under the field', async () => {
  const html = await render(page, { state: stateOf([]), initialForm: { mode: 'add', input: { ...blank, name: '', process: 'steam.exe' }, touched: { name: true, process: true } } });
  assert.ok(classes(html).has('down'));
  assert.equal(count(html, /<span class="chip down">Check<\/span>/g), 2);
  assert.match(html, /Type a name\./);
  assert.match(html, /That is a launcher or system program, not a game\./);
  assert.match(html, /<button class="btn primary" disabled="">/);
});

test('an error from main shows under its field', async () => {
  const input = { ...blank, name: 'Fine', process: 'Fine.exe' };
  const html = await render(page, { state: stateOf([]), initialForm: { mode: 'add', input, touched: {}, server: { field: 'process', error: 'taken' } } });
  assert.match(html, /Another game already uses this process\./);
});

test('edit form has no template choice, says Save and keeps one primary', async () => {
  const html = await render(page, { state: stateOf([entry]), initialForm: { mode: 'edit', id: entry.id, name: entry.name, input: { name: entry.name, process: entry.process, template: 'gacha', accent: entry.accent }, touched: {} } });
  assert.match(html, /Edit Wuthering Waves/);
  assert.equal(html.includes('Start from a template'), false);
  assert.equal(html.includes('Pages it will get'), false);
  assert.match(html, /<button class="btn primary">Save<\/button>/);
  assert.equal(count(html, /class="btn primary"/g), 1);
  assert.equal(count(html, /class="chip on"/g), 1);
  assert.equal(html.includes('chip down'), false, 'the game may keep its own name and process');
  assert.match(html, /<button class="btn small" disabled="">Add game<\/button>/, 'Add is disabled while a form is open');
});

test('demo row: plain Demo chip and disabled Edit and Remove', async () => {
  const state = stateOf(demo.customGamesView([], true));
  const html = await render(page, { state });
  assert.match(html, /Hearthgrove Valley/);
  assert.match(html, /<span class="chip">Demo<\/span>/);
  assert.match(html, /<div class="set-title"><span class="set-game">.*?<\/span><span class="chip">Demo<\/span><\/div>/, 'the chip sits by the name, not among the buttons');
  assert.doesNotMatch(html, /class="set-buttons"><span/);
  assert.match(html, /<button class="btn small" disabled="">Edit<\/button>/);
  assert.match(html, /<button class="btn small danger" disabled="">Remove<\/button>/);
  assert.match(html, /<span class="w-note">0 of 50<\/span>/, 'the demo game does not count');
  assert.match(html, /Life-sim · Hearthgrove\.exe/);
});

test('the 50 game limit disables Add game and says why', async () => {
  const many = Array.from({ length: 50 }, (_, n) => ({ ...entry, id: `u-g${n}`, name: `G${n}`, process: `g${n}.exe` }));
  const html = await render(page, { state: stateOf(many) });
  assert.match(html, /<button class="btn small" disabled="">Add game<\/button>/);
  assert.match(html, /You have 50 games\. Remove one to add another\./);
  assert.match(html, /50 of 50/);
});

test('no Genshin word and no dash in a sentence', async () => {
  const html = await render(page, { state: stateOf([entry]), initialForm: { mode: 'add', input: blank, touched: {} } });
  assert.equal(/genshin/i.test(html.replace(/<img[^>]*>/g, '')), false);
  assert.equal(/ [-–—] /.test(html), false);
});
