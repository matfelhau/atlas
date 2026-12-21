// Render test for Home without holes (#214): two columns on Today, Week unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { render, classes } from './helpers/render.mjs';
import * as L from '../src/layout.js';

const page = '../../src/LayoutArea.jsx';
const stub = Object.fromEntries([...L.WIDGETS.today, ...L.WIDGETS.week].map((w) => [w.id, w.id]));
const today = (extra = {}) => render(page, { tab: 'today', layout: L.defaultLayout('today'), items: stub, editing: false, onChange() {}, narrow: false, ...extra });

test('Today: two columns, main before side, no grid, no size classes', async () => {
  const html = await today();
  assert.match(html, /<div class="home-cols"><div class="home-col main">/);
  assert.ok(html.indexOf('home-col main') < html.indexOf('home-col side'));
  const c = classes(html);
  assert.equal(c.has('home-grid'), false);
  for (const s of ['s1', 's2', 's3']) assert.equal(c.has(s), false);
  assert.ok(html.indexOf('>calendar<') < html.indexOf('>coming<'), 'main widgets come first in the markup');
});

test('narrow moves today-list first only when not editing', async () => {
  const layout = [{ id: 'welcome', size: 'L', hidden: false }, { id: 'today-list', size: 'S', hidden: false }];
  const html = await today({ layout, narrow: true });
  assert.ok(html.indexOf('>today-list<') < html.indexOf('>welcome<'));
  const ed = await today({ layout, narrow: true, editing: true });
  assert.ok(ed.indexOf('>welcome<') < ed.indexOf('>today-list<'));
});

test('all side widgets hidden gives class one', async () => {
  const layout = L.defaultLayout('today').map((e) => (e.size === 'S' ? { ...e, hidden: true } : e));
  assert.match(await today({ layout }), /class="home-cols one"/);
});

test('editing: Main and Side choice, column labels, empty line, no S M L', async () => {
  const html = await today({ editing: true });
  assert.equal((html.match(/aria-label="Column"/g) || []).length, L.WIDGETS.today.length);
  assert.match(html, /<button class="on" aria-pressed="true">Main<\/button>/);
  assert.match(html, /<button class="on" aria-pressed="true">Side<\/button>/);
  assert.match(html, /<span class="label">Main column<\/span>/);
  assert.match(html, /<span class="label">Side column<\/span>/);
  assert.equal(/>(S|M|L)<\/button>/.test(html), false);
  const layout = L.defaultLayout('today').map((e) => (e.size === 'S' ? { ...e, hidden: true } : e));
  assert.match(await today({ layout, editing: true }), /Nothing in this column\. Drag a widget here\./);
});

test('Week keeps the grid and S, M, L', async () => {
  const html = await render(page, { tab: 'week', layout: L.defaultLayout('week'), items: stub, editing: true, onChange() {} });
  assert.ok(classes(html).has('home-grid'));
  for (const s of ['S', 'M', 'L']) assert.ok(html.includes(`>${s}</button>`));
  assert.equal(classes(html).has('home-cols'), false);
});

test('Week grid carries the week class, also in Edit layout (spec 221)', async () => {
  const week = (editing) => render(page, { tab: 'week', layout: L.defaultLayout('week'), items: stub, editing, onChange() {} });
  assert.match(await week(false), /class="home-grid week"/);
  assert.match(await week(true), /class="home-grid week editing"/);
});

test('styles: week cells stretch without showing empty widgets', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /^\.home-grid\.week \{ align-items: stretch; \}$/m);
  assert.match(css, /^\.home-grid\.week \.hw:not\(:empty\) \{ display: flex; flex-direction: column; \}$/m);
  assert.match(css, /^  \.home-grid\.week \.hw\.s2 \+ \.hw\.s1 \{ grid-column: span 2; \}$/m);
});

test('styles: rules for the This week wrapper do not hit the Week grid, and the wrapper fills its row', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /^\.week \./m);
  assert.match(css, /^\.week:not\(\.home-grid\) \.widget:not\(:last-child\) \{/m);
  assert.match(css, /^\.home-grid\.week \.hw > \.week:last-child \{ flex: 1;/m);
});

test('styles: no order property in column rules', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const m of css.matchAll(/([^{}]*)\{([^}]*)\}/g)) {
    if (/\.home-cols|\.home-col\b|\.hw\b/.test(m[1].replaceAll(":not(.home-col)", ""))) assert.equal(/(^|[;\s])order\s*:/.test(m[2]), false, m[1]);
  }
});

test('styles: shell .main and .side rules do not apply to the home columns', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /^\.main:not\(\.home-col\) \{/m);
  assert.match(css, /  \.side:not\(\.home-col\) \{/);
});

const emptyOf = (pick) => Object.fromEntries(L.WIDGETS.today.map((w) => [w.id, pick(w) ? null : w.id]));

test('empty side widgets give one and a hidden side column; main stays', async () => {
  const html = await today({ items: emptyOf((w) => w.size === 'S') });
  assert.match(html, /<div class="home-cols one"><div class="home-col main">/);
  assert.match(html, /class="home-col side none"/);
  assert.doesNotMatch(html, /home-col main none/);
});

test('empty main widgets give one and a hidden main column; side stays', async () => {
  const html = await today({ items: emptyOf((w) => w.size !== 'S') });
  assert.match(html, /class="home-cols one"/);
  assert.match(html, /class="home-col main none"/);
  assert.doesNotMatch(html, /home-col side none/);
});

test('one empty widget in a column keeps two columns', async () => {
  const html = await today({ items: { ...stub, rewards: null } });
  assert.match(html, /class="home-cols"/);
  assert.doesNotMatch(html, / none"/);
});

test('styles: .one rule is valid on its own and has no nested :has()', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /^\.home-cols\.one \{ grid-template-columns: minmax\(0, 1fr\); \}$/m);
  assert.match(css, /^\.home-col\.none \{ display: none; \}$/m);
  assert.doesNotMatch(css, /:has\([^)]*:has\(/);
});
