// Render-test for Net income by version (idé 124): delte klasser og tekster fra docs/specs/124.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const demo = require('../electron/demo.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const page = '../../src/pages/Savings.jsx';
const now = new Date(2026, 11, 18, 12).getTime();
const at = (m, d, h = 10) => new Date(2026, m - 1, d, h).getTime();
const rd = (t, currency, items = 0) => ({ at: t, currency, items, src: 'manual' });
const props = { game: genshin, mod: null, value: undefined, settings: {}, setSettings() {}, wishlist: [], events: [], now };
const widget = (html) => html.slice(html.indexOf('<section class="widget"><div class="w-head">Net income'));
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('two saves in the current version show the net with the shared classes', async () => {
  const html = await render(page, { ...props, walletLog: [rd(at(12, 16), 1600), rd(at(12, 17), 3200)] });
  const w = widget(html);
  const c = classes(w);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'pulls-row', 'meter']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(w, /Net income by version<span class="w-note">From your saved wallet<\/span>/);
  assert.match(w, /<b>1,600 Primogems<\/b>/);
  assert.match(w, /Net this version/);
  assert.match(w, /Your average per version/);
  assert.match(html, /Pulls now/, 'the rest of Savings is still there');
});

test('the widget has no new classes and no plus sign or dash in its text', async () => {
  const html = await render(page, { ...props, walletLog: demo.walletLog(now).genshin });
  const w = widget(html);
  const known = new Set(['widget', 'w-head', 'w-note', 'statbar', 'kpis', 'stat', 'big', 'label', 'pulls-row', 'meter', 'muted', 'chip', 'savings-note', 'empty', 'btn']);
  for (const k of classes(w)) assert.ok(known.has(k) || ['savings-cols', 'savings-chart', 'savings'].includes(k) || k.startsWith('tgt'), `unexpected .${k}`);
  assert.doesNotMatch(text(w), /[+▲]|\s[-–—]\s/);
  assert.doesNotMatch(w, /chip (up|down|strong)/);
});

test('the empty state is .empty with one plain button to Pulls', async () => {
  for (const walletLog of [undefined, []]) {
    const w = widget(await render(page, { ...props, walletLog }));
    assert.match(w, /<div class="empty">/);
    assert.match(w, /No wallet history yet\./);
    assert.match(w, /Save your pulls on the Pulls page\. Atlas compares each save with the one before\./);
    assert.match(w, /<a class="btn" href="#\/game\/genshin\/pulls\/pity">Open pulls<\/a>/);
    assert.equal((w.match(/class="btn/g) || []).length, 1);
    assert.doesNotMatch(w, /primary/);
  }
});

test('a game without patch dates gets the empty state', async () => {
  const w = widget(await render(page, { ...props, game: { ...genshin, patches: undefined }, walletLog: [rd(at(12, 16), 1), rd(at(12, 17), 2)] }));
  assert.match(w, /No wallet history yet\./);
});

test('a version with one reading is Unknown inside .muted, never 0', async () => {
  const w = widget(await render(page, { ...props, walletLog: [rd(at(12, 17), 1600)] }));
  assert.match(w, /<b class="muted">Unknown<\/b>/);
  assert.match(w, /class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014/);
  assert.match(w, /Save your wallet at least twice in a version to see its net change\./);
  assert.doesNotMatch(text(w), /\b0 Primogems/);
});

test('Partial is a plain chip with the covered days', async () => {
  const w = widget(await render(page, { ...props, walletLog: [rd(at(12, 16), 1600), rd(at(12, 17), 3200)] }));
  assert.match(w, /<span class="chip">Partial<\/span>/);
  assert.match(w, /1 of 3 days covered\./);
  assert.doesNotMatch(w, /chip (up|down)/);
});

test('difference lines name no source and a negative net reads Down', async () => {
  const more = widget(await render(page, { ...props, walletLog: [rd(at(12, 16), 1600), rd(at(12, 17), 3200)] }));
  assert.match(more, /more than the model\. Source unknown\./);
  const less = widget(await render(page, { ...props, walletLog: [rd(at(12, 16), 9000), rd(at(12, 17), 100)] }));
  assert.match(less, /Down 8,900 Primogems/);
  assert.match(less, /less than the model\. Spent or not collected, Atlas cannot tell\./);
  for (const w of [more, less]) assert.doesNotMatch(w, /commission|event|abyss|welkin/i);
  assert.match(widget(await render(page, { ...props, walletLog: [rd(at(12, 16), 0), rd(at(12, 17), 60)] })), /Matches the model\./);
});

test('crossing spans are counted in the muted line and the footer is always there', async () => {
  const one = widget(await render(page, { ...props, walletLog: [rd(at(12, 10), 100), rd(at(12, 17), 900)] }));
  assert.match(one, /1 change spans two versions and is not counted\./);
  assert.match(one, /Net change between the wallets you saved\. Atlas cannot see where the currency came from\./);
  const two = widget(await render(page, { ...props, walletLog: [rd(at(11, 10), 100), rd(at(11, 20), 200), rd(at(12, 10), 300), rd(at(12, 20), 900)] }));
  assert.doesNotMatch(two, /changes span/, 'one crossing here');
  const many = widget(await render(page, { ...props, walletLog: [rd(at(10, 1), 1), rd(at(11, 10), 100), rd(at(12, 17), 300)] }));
  assert.match(many, /2 changes span two versions and are not counted\./);
});

test('demo readings show three versions with numbers and a Partial chip', async () => {
  const w = widget(await render(page, { ...props, walletLog: demo.walletLog(now).genshin }));
  assert.equal((w.match(/class="pulls-row"/g) || []).length, 3);
  assert.equal((w.match(/Primogems<\/b>/g) || []).length, 3);
  assert.match(w, /Partial/);
  assert.match(w, /7\.1/);
  assert.doesNotMatch(w, /7\.0/, 'versions that ended before the first reading are not listed');
});
