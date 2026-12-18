import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render } from './helpers/render.mjs';

test('Overview keeps large play time changes readable inside the summary grid', async () => {
  // Seasons uncovered a 5 px overflow for the three-digit Genshin demo delta.
  const hour = 3600000;
  const session = (daysAgo, hours) => {
    const start = Date.now() - daysAgo * 24 * hour;
    return { game: 'test', start, end: start + hours * hour };
  };
  const list = [session(40, 1), session(7, 8)];
  const html = await render('../../src/pages/Stats.jsx', { game: { id: 'test' }, list });
  assert.match(html, /class="sum-cell"[^]*class="chip up">▲ 700% vs previous/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const chip = css.match(/\.sum-cell \.chip\s*\{([^}]+)\}/)?.[1] || '';
  assert.match(chip, /white-space:\s*normal/);
  assert.match(chip, /overflow-wrap:\s*anywhere/);
});
