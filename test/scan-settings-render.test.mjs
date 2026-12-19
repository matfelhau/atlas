// Settings › Games › Read character screens: the description names the games that have an active reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { classes } from './helpers/render.mjs';

const { scanRow, scanSummary } = await import('../src/pages/ScanSettingsRow.jsx');
const games = [{ id: 'genshin', short: 'Genshin' }, { id: 'hsr', short: 'Star Rail' }, { id: 'alpha', short: 'Alpha' }];
const state = (over = {}) => ({ games, settings: { scanner: true }, builds: {}, scanner: { genshin: { running: false } }, ...over });
const html = (row) => renderToStaticMarkup(createElement('div', null, row.control));

test('with Genshin the only game with an active reader the row says "Genshin builds."', () => {
  const row = scanRow(state(), () => {});
  assert.equal(row.id, 'scan');
  assert.equal(row.section, 'games');
  assert.equal(row.title, 'Read character screens');
  assert.match(row.text, /^Genshin builds\. While Genshin is open/);
  const h = html(row);
  assert.match(h, /href="#\/game\/genshin\/characters\/scan-status">See what is scanned<\/a>/);
  assert.match(h, /href="#\/game\/genshin\/scanner\/health">Scanner health<\/a>/);
  assert.match(h, /role="switch" aria-checked="true" aria-label="Read character screens"/);
  const c = classes(h);
  for (const k of ['set-buttons', 'text-btn']) assert.ok(c.has(k), k);
});

test('with no active reader in any layout it says "No game can be read yet." and shows no game links', () => {
  const row = scanRow(state({ scanner: {} }), () => {});
  assert.equal(row.text, 'No game can be read yet.');
  assert.equal(row.detail, 'No game can be read yet.');
  const h = html(row);
  assert.equal(h.includes('href='), false);
  assert.match(h, /role="switch"/);
  assert.equal(scanRow(state({ scanner: undefined }), () => {}).text, 'No game can be read yet.');
  assert.equal(scanRow({ games: undefined, settings: {} }, () => {}).text, 'No game can be read yet.');
});

test('two games with active readers are named in order, joined with commas, and each gets its own links', () => {
  const s = state({ scanner: { genshin: {}, hsr: {} } });
  assert.deepEqual(scanSummary(s).games.map((g) => g.id), ['genshin', 'hsr']);
  const row = scanRow(s, () => {});
  assert.match(row.text, /^Genshin, Star Rail builds\./);
  const h = html(row);
  assert.match(h, /href="#\/game\/hsr\/scanner\/health">Scanner health \(Star Rail\)<\/a>/);
  assert.match(h, /href="#\/game\/genshin\/scanner\/health">Scanner health \(Genshin\)<\/a>/);
});

test('a game that is not installed is not named even when the state has a scanner key for it', () => {
  assert.equal(scanRow(state({ scanner: { ghost: {} } }), () => {}).text, 'No game can be read yet.');
  assert.match(scanRow(state({ scanner: { alpha: {} } }), () => {}).text, /^Alpha builds\./);
});

test('the switch follows the setting', () => {
  assert.match(html(scanRow(state({ settings: { scanner: false } }), () => {})), /aria-checked="false"/);
});
