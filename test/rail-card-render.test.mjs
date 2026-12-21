// Rail at a glance (spec 168): the card holds text only, with the shared classes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const card = (o = {}) => ({ name: 'Star Rail', played: 'Running now', rows: [{ key: 'a', title: 'Farm books', reason: 'Resets 04:00' }, { key: 'b', title: 'Claim', reason: 'Ends Mon 20:00' }], more: 2, stamina: { label: 'Trailblaze Power', text: 'Unknown' }, status: 'waiting', ...o });
const html = (c) => render('../../src/RailCard.jsx', { card: c, top: 40, id: 'rail-card' });

test('card with rows, more line and stamina', async () => {
  const out = await html(card());
  assert.match(out, /<div class="rail-card" role="tooltip" id="rail-card" style="top:40px"><b>Star Rail<\/b><span class="muted">Running now<\/span>/);
  assert.equal([...out.matchAll(/class="do-now-what"/g)].length, 2);
  assert.match(out, /<b>Farm books<\/b><span class="muted">Resets 04:00<\/span>/);
  assert.match(out, /<p class="muted">2 more on Home<\/p>/);
  assert.match(out, /<div class="kv-row"><span>Trailblaze Power<\/span><span class="muted">Unknown<\/span><\/div>/);
  assert.ok(!/<button|<a |<input|<img/.test(out));
  const c = classes(out);
  for (const k of ['chip', 'btn', 'primary', 'widget']) assert.ok(!c.has(k), k);
});

test('calm, unknown, no stamina and no card', async () => {
  const calm = await html(card({ rows: [], more: 0, stamina: null, status: 'calm' }));
  assert.ok(calm.includes('Nothing waiting today.') && !calm.includes('more on Home') && !calm.includes('kv-row'));
  assert.ok((await html(card({ rows: [], more: 0, status: 'unknown' }))).includes('Nothing tracked yet.'));
  assert.equal(await html(null), '');
});
