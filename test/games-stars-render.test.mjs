// Render test for the Games widget with stars (spec 217).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Home.jsx';
const row = (id, name, favourite, empty = false) => ({ game: { id, name, short: name, icon: '', accent: '#fff' }, parts: empty ? [] : [{ text: 'Resin 10/200', strong: true }], empty, favourite });
const rows = [row('a', 'Alpha', true), row('b', 'Beta', false, true), row('c', 'Gamma', false)];
const view = (p) => render(page, { rows, stars: true, pending: false, onStar() {}, ...p }, 'GamesView');

test('widget with head, one star button per row, sibling of the link', async () => {
  const html = await view();
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'status-line', 'status-link', 'icon-btn']) assert.ok(c.has(k), k);
  assert.equal((html.match(/<button/g) || []).length, 3);
  assert.match(html, /aria-pressed="true" aria-label="Favourite Alpha"/);
  assert.match(html, /aria-pressed="false" aria-label="Favourite Beta"/);
  assert.match(html, />★<\/button>/);
  assert.match(html, />☆<\/button>/);
  assert.equal(/<a [^>]*>(?:(?!<\/a>).)*<button/s.test(html), false, 'button not inside a link');
  assert.match(html, /<\/a><button/);
});

test('notes: stars on, pending, and off', async () => {
  assert.match(await view(), /<span class="w-note">Favourites come first in the rail, main games before side games\.<\/span>/);
  assert.match(await view({ pending: true }), /Favourites come first\. This list updates next time you open Home\./);
  const off = await view({ stars: false });
  assert.equal((off.match(/<button/g) || []).length, 0);
  assert.match(off, /<span class="w-note"><\/span>/);
});

test('row without data and empty list', async () => {
  assert.match(await view(), /Nothing tracked yet/);
  assert.equal(await view({ rows: [] }), '');
});
