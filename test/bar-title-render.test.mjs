import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const show = title => render('../../src/BarTitle.jsx', { title });
const title = { icon: '/game.png', game: 'Example', page: 'Plan' };

test('the decorative title contains only an icon and two labels', async () => {
  const html = await show(title);
  assert.deepEqual(classes(html), new Set(['bar-title', 'muted']));
  assert.match(html, /<span class="bar-title" aria-hidden="true"><img src="\/game.png" alt=""\s*\/?><b>Example<\/b><span class="muted">Plan<\/span><\/span>/);
  assert.doesNotMatch(html, /<a\b|<button|tabindex|btn|chip/i);
});

test('no placeholder icon or empty title', async () => {
  const html = await show({ ...title, icon: '' });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /<b>Example<\/b><span class="muted">Plan<\/span>/);
  assert.equal(await show(null), '');
});
