// Render test for the Busy day list (spec 144): shared classes and the exact UI text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const games = [{ id: 'genshin', icon: 'g.png' }];
const row = (o) => ({ key: o.title, game: 'genshin', kind: 'daily', title: 'Spend resin', reason: 'Resets 04:00', minutes: null, act: {}, ...o });
const data = (rows, o = {}) => ({ rows, optional: 0, totalMin: rows.reduce((n, r) => n + (r.minutes || 0), 0), unknown: rows.filter((r) => r.minutes === null).length, available: true, ...o });
const html = (d) => render('../../src/BusyDay.jsx', { data: d, games, onAct() {} }, 'BusyList');

test('rows use the shared classes, minutes or Unknown, and Done buttons that are not primary', async () => {
  const h = await html(data([row({ title: 'Daily commissions', minutes: 8 }), row({ title: 'Spend resin' }), row({ title: 'Claim Test run', kind: 'event', reason: 'Ends Fri 03:59 · 420 primogems' })]));
  const c = classes(h);
  for (const k of ['widget', 'w-head', 'w-note', 'kv-row', 'btn', 'small', 'muted', 'text-btn']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false);
  assert.match(h, /Busy day<span class="w-note">About 8 min in total\. 2 without a time\.<\/span>/);
  assert.equal((h.match(/class="kv-row"/g) || []).length, 3);
  assert.equal((h.match(/class="btn small"/g) || []).length, 3);
  assert.match(h, />8 min</);
  assert.match(h, />Unknown</);
  assert.match(h, />Done</);
  assert.match(h, />Claimed</);
  assert.match(h, />Add minutes in Session plan</);
  assert.equal(/NaN|undefined/.test(h), false);
});

test('all minutes known: no time hint and an exact total', async () => {
  const h = await html(data([row({ minutes: 4 })]));
  assert.match(h, /About 4 min in total</);
  assert.equal(h.includes('Session plan'), false);
});

test('all unknown says Time unknown', async () => {
  assert.match(await html(data([row({})])), /Time unknown/);
});

test('no rows shows the calm line and no row', async () => {
  const h = await html(data([]));
  assert.match(h, /Nothing you would lose today\./);
  assert.equal(h.includes('kv-row'), false);
});

test('hidden line: plural, singular and none', async () => {
  assert.match(await html(data([], { optional: 3 })), /Hidden today: 3 optional tasks\. They come back tomorrow\./);
  assert.match(await html(data([], { optional: 1 })), /Hidden today: 1 optional task\. It comes back tomorrow\./);
  assert.equal((await html(data([], { optional: 0 }))).includes('Hidden today'), false);
});

test('M26: a shop deadline row renders Spent, a claim row Claimed', async () => {
  const h = await html(data([
    row({ title: 'Spend event currency', kind: 'event', minutes: null, act: { type: 'spent', gameId: 'genshin', eventId: 'm2', name: 'Test run', end: 1 } }),
    row({ title: 'Claim Test run rewards', kind: 'event', minutes: null, act: { type: 'claim', gameId: 'genshin', eventId: 'm1' } }),
  ]));
  assert.match(h, /Spend event currency[\s\S]*?>Spent<\/button>/);
  assert.match(h, /Claim Test run rewards[\s\S]*?>Claimed<\/button>/);
  assert.equal((h.match(/>Claimed</g) || []).length, 1);
});

test('M30: a Spend row from a shop closing before play (a) or claim (b) renders the Spent button, never Claimed', async () => {
  for (const eventId of ['a1', 'b1']) {
    const h = await html(data([row({ title: 'Spend event currency', kind: 'event', act: { type: 'spent', gameId: 'genshin', eventId, name: 'Test run', end: 1 } })]));
    assert.match(h, /Spend event currency[\s\S]*?>Spent<\/button>/);
    assert.equal(h.includes('>Claimed<'), false);
  }
});
