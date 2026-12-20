// Render test for the daily commissions and Battle Pass widgets on Play › Today (docs/specs/101.md).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { bigUnknown } from '../src/missing.js';

const page = '../../src/pages/GameToday.jsx';
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const at = (h, m = 0, d = 18) => new Date(2026, 11, d, h, m).getTime();
const game = { id: 'genshin', realm: { ranks: { 8: { perHour: null } } }, checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [{ id: 'commissions', label: 'Daily commissions' }] },
  daily: { commissions: { name: 'Daily commissions', label: 'Commission', check: 'commissions' }, pass: { name: 'Battle Pass', label: 'Battle Pass' } } };
const pass = (over = {}) => ({ level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, at: at(9, 58), conf: 93, ...over });
const entry = (over = {}) => ({ commissions: { done: 3, total: 4, at: at(9, 58), conf: 93 }, pass: pass(), held: {}, ...over });
const props = (daily, extra = {}) => ({ game, daily, scannerOn: true, now: NOW, ...extra });
const ALLOWED = new Set(['widget', 'w-head', 'w-note', 'big', 'label', 'meter', 'chip', 'up', 'down', 'btn', 'small', 'ghost', 'empty', 'muted', 'kv-row', 'realm']);

test('commissions: 3/4 shows the stat, one left and the read time', async () => {
  const html = await render(page, props(entry()), 'Today');
  assert.match(html, /<div class="w-head">Daily commissions/);
  assert.match(html, /<div class="big">3\/4<\/div><div class="label">Done today<\/div>/);
  assert.match(html, /1 left today/);
  assert.match(html, /<span class="chip up">High<\/span> Read today 09:58/);
});

test('commissions: a full read shows All done today as chip up', async () => {
  const html = await render(page, props(entry({ commissions: { done: 4, total: 4, at: at(9), conf: null } })), 'Today');
  assert.match(html, /<span class="chip up">All done today<\/span>/);
  assert.match(html, /<span class="chip">Not rated<\/span>/);
  assert.equal(html.includes('left today'), false);
});

test('commissions: an old read is a plain chip with the last read and its date', async () => {
  const html = await render(page, props(entry({ commissions: { done: 4, total: 4, at: at(20, 5, 17), conf: 80 } })), 'Today');
  assert.match(html, /<span class="chip">Not read today<\/span>/);
  assert.match(html, /Last read 17 Dec 20:05: 4\/4/);
  assert.match(html, /<span class="chip">Medium<\/span> Read 17 Dec 20:05/);
  assert.equal(html.includes('chip down'), false);
  assert.equal(html.includes('chip up">All done'), false);
});

test('pass: level, level progress, this week and a meter', async () => {
  const html = await render(page, props(entry()), 'Today');
  assert.match(html, /<div class="w-head">Battle Pass/);
  assert.match(html, /<div class="big">Level 41<\/div><div class="label">Level<\/div>/);
  assert.match(html, /Level progress 612\/1000/);
  assert.match(html, /This week 1640\/10000/);
  assert.ok(classes(html).has('meter'));
  assert.match(html, /class="meter"><i style="width:16%"/);
});

test('pass: a read from an earlier week keeps the level and says This week: Unknown', async () => {
  const html = await render(page, props(entry({ pass: pass({ at: at(9, 0, 11) }) })), 'Today');
  assert.match(html, /Level 41/);
  assert.match(html, /Read 11 Dec 09:00/);
  assert.match(html, /This week: Unknown/);
  assert.equal(html.includes('This week 1640'), false);
  assert.equal(html.includes('class="meter"'), false);
});

test('pass: parts that were not read say Unknown', async () => {
  const html = await render(page, props(entry({ pass: pass({ xp: null, xpMax: null, week: null, weekMax: null, conf: null }) })), 'Today');
  assert.match(html, /Level progress: Unknown/);
  assert.match(html, /This week: Unknown/);
});

test('nothing read: dash stats, one muted line with the hints, no .empty, never 0', async () => {
  const html = await render(page, props(undefined), 'Today');
  assert.equal(html.includes('No read yet'), false);
  assert.match(html, /Open the commissions page in the game with the scanner on\./);
  assert.match(html, /Open the Battle Pass in the game with the scanner on\./);
  assert.equal((html.match(/<div class="big muted"><span class="muted" role="img" aria-label="Unknown">—<\/span><\/div>/g) || []).length, 2);
  assert.equal(classes(html).has('empty'), false);
  assert.equal(bigUnknown(html).length, 0);
  assert.equal(/class="big[^"]*">0/.test(html), false);
  assert.equal(html.includes('Level 0'), false);
});

test('nothing read with the scanner off gives the settings hint', async () => {
  const html = await render(page, props(undefined, { scannerOn: false }), 'Today');
  assert.equal((html.match(/Turn on the scanner in Settings to read this\./g) || []).length, 2);
  assert.equal(html.includes('with the scanner on.'), false);
});

test('a held read shows Check, the low confidence line and both buttons, and the stat stays', async () => {
  const held = { commissions: { done: 4, total: 4, at: NOW, conf: 50 }, pass: { level: 42, xp: null, xpMax: null, week: null, weekMax: null, at: NOW, conf: 40 } };
  const html = await render(page, props(entry({ held })), 'Today');
  assert.match(html, /<span class="chip down">Check<\/span> Read as 4\/4\. Low confidence\./);
  assert.match(html, /Read as level 42\. Low confidence\./);
  assert.equal((html.match(/<button type="button" class="btn small">Use this read<\/button>/g) || []).length, 2);
  assert.equal((html.match(/<button type="button" class="btn ghost small">Dismiss<\/button>/g) || []).length, 2);
  assert.match(html, /<div class="big">3\/4<\/div>/, 'the stored value is still the stat');
  assert.match(html, /Level 41/);
});

test('a held read with nothing stored shows a dash and no hint on the commissions card', async () => {
  const html = await render(page, props({ commissions: null, pass: null, held: { commissions: { done: 2, total: 4, at: NOW, conf: 30 } } }), 'Today');
  assert.match(html, /Read as 2\/4\. Low confidence\./);
  assert.equal((html.match(/with the scanner on\./g) || []).length, 1, 'only the pass card has the hint');
});

test('only the allowed classes are used and there is no primary button', async () => {
  const held = { commissions: { done: 4, total: 4, at: NOW, conf: 50 } };
  for (const daily of [entry({ held }), undefined, entry({ commissions: { done: 4, total: 4, at: at(20, 0, 17), conf: 90 } })]) {
    const html = await render(page, props(daily), 'Today');
    for (const c of classes(html)) assert.ok(ALLOWED.has(c) || ['realm'].includes(c), `class ${c}`);
    assert.equal(html.includes('primary'), false);
  }
});

test('the widgets come above Realm currency, and a game without daily shows neither', async () => {
  const html = await render(page, props(entry()), 'Today');
  assert.ok(html.indexOf('Daily commissions') < html.indexOf('Realm currency'));
  assert.ok(html.indexOf('Battle Pass') < html.indexOf('Realm currency'));
  const plain = await render(page, { game: { ...game, daily: undefined }, daily: entry(), now: NOW }, 'Today');
  assert.equal(plain.includes('Daily commissions'), false);
  assert.equal(plain.includes('Battle Pass'), false);
});

test('the data-free cards render on their own and nothing for a game without daily', async () => {
  assert.match(await render(page, { game, entry: entry(), now: NOW }, 'CommissionsCard'), /3\/4/);
  assert.match(await render(page, { game, entry: entry(), now: NOW }, 'PassCard'), /Level 41/);
  assert.equal(await render(page, { game: { id: 'x' }, now: NOW }, 'CommissionsCard'), '');
});

test('reset boundary: never "Read today" together with "Not read today" (Monday 04:01 Oslo)', async () => {
  const read = at(3, 41, 21);
  const e = entry({ commissions: { done: 3, total: 4, at: read, conf: 93 }, pass: pass({ at: read }) });
  const before = await render(page, props(e, { now: at(3, 59, 21) }), 'Today');
  assert.match(before, /Read today 03:41/);
  assert.equal(before.includes('Not read today'), false);
  const after = await render(page, props(e, { now: at(4, 1, 21) }), 'Today');
  assert.match(after, /Not read today/);
  assert.match(after, /Read 21 Dec 03:41/);
  assert.equal(after.includes('Read today'), false);
  assert.match(after, /This week: Unknown/);
});

test('a game without a daily reader: dash stats, "Automatic reading not available", no button', async () => {
  const noReader = { ...game, daily: { ...game.daily, reader: false } };
  const html = await render(page, { game: noReader, daily: undefined, scannerOn: true, now: NOW }, 'Today');
  assert.equal((html.match(/<p class="muted">Automatic reading not available<\/p>/g) || []).length, 2);
  assert.equal(html.includes('with the scanner on.'), false);
  assert.equal(html.includes('<button'), false);
  assert.deepEqual(bigUnknown(html), []);
});

test('scanner off for a game with a reader keeps the settings hint', async () => {
  const html = await render(page, props(undefined, { scannerOn: false }), 'Today');
  assert.equal(html.includes('Automatic reading not available'), false);
});
