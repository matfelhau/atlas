// Render-test for Bosses and suggested teams (#165): shared classes, spec texts, nothing that judges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/BossTeams.jsx';
const chars = Object.fromEntries(['a', 'b', 'c', 'd', 'x'].map((id) => [id, { id, name: `Char ${id}`, element: 'Pyro', rarity: 5, icon: `${id}.png` }]));
const kinds = [{ id: 'weekly', label: 'Weekly bosses' }, { id: 'world', label: 'World bosses' }];
const AT = Date.UTC(2026, 11, 24, 12);
const row = (extra) => ({ key: 'weekly:1', id: '1', name: 'Andrius', kind: 'weekly', where: '', elements: [], avoid: [], team: null, reason: 'Atlas has no weakness data for this boss yet', ...extra });
const base = { rows: [row()], filter: 'weekly', setFilter() {}, kinds, show: false, setShow() {}, fits: {}, chars, shares: { a: 0.5 }, onWish() {}, wish: [] };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const BANNED = /(\+|▲|pulls|%| – | — )/;

test('head, note, seg with the picked filter on, toggle and the Ranked by line', async () => {
  const html = await render(page, base, 'BossTeamsView');
  const c = classes(html);
  for (const k of ['endgame', 'widget', 'w-head', 'w-note', 'seg', 'kv-row', 'toggle', 'chip']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Bosses and suggested teams/);
  assert.match(html, /<span class="w-note">A team from the characters you own, for every boss Atlas knows\.<\/span>/);
  assert.match(html, /<button class="on">Weekly bosses<\/button><button class="">World bosses<\/button><button class="">Endgame<\/button>/);
  assert.match(html, /aria-checked="false"/);
  assert.match(html, /Ranked by element and build targets only/);
});

test('a no-suggestion row is a plain chip with its reason, on one row', async () => {
  const html = await render(page, base, 'BossTeamsView');
  assert.match(html, /<span class="chip">No suggestion<\/span> <span class="muted">Atlas has no weakness data for this boss yet<\/span>/);
  assert.equal(html.includes('team-slots'), false);
  assert.equal(html.includes('Source names'), false);
});

test('a team row has team-slots and meters, the advice lines, and no chip', async () => {
  const r = row({ team: ['a', 'b', 'c', 'd'], reason: undefined, elements: ['Pyro', 'Hydro'], avoid: ['Cryo'] });
  const html = await render(page, { ...base, rows: [r] }, 'BossTeamsView');
  const c = classes(html);
  assert.ok(c.has('team-slots') && c.has('meter'));
  assert.equal(html.includes('No suggestion'), false);
  assert.match(html, /Source names Pyro, Hydro/);
  assert.match(html, /Immune to Cryo/);
  const eg = await render(page, { ...base, filter: 'endgame', rows: [r, row({ kind: 'endgame', key: 'e', where: 'Spiral Abyss · First half', team: ['a', 'b', 'c', 'd'] })] }, 'BossTeamsView');
  assert.match(eg, /Spiral Abyss · First half/);
});

test('a fallback team shows a plain No owned match chip and the muted text', async () => {
  const r = row({ team: ['a', 'b', 'c', 'd'], reason: undefined, elements: ['Electro'], match: false });
  const html = await render(page, { ...base, rows: [r] }, 'BossTeamsView');
  assert.match(html, /<span class="chip">No owned match<\/span> <span class="muted">No owned match for the recommended element<\/span>/);
  assert.equal(html.includes('No suggestion'), false);
  assert.match(html, /Source names Electro/);
  const plain = await render(page, { ...base, rows: [{ ...r, match: true }] }, 'BossTeamsView');
  assert.equal(plain.includes('No owned match'), false);
});

test('each empty state has its line, the hint and no button', async () => {
  for (const [filter, line] of [['weekly', 'Boss list unknown'], ['world', 'No world bosses in the data yet'], ['endgame', 'No endgame bosses known yet']]) {
    const html = await render(page, { ...base, rows: [], filter }, 'BossTeamsView');
    assert.match(html, new RegExp(`<div class="empty"><span>${line}</span><span class="muted">Atlas adds them in the weekly data update\\. Nothing is guessed\\.</span></div>`));
    assert.equal(html.includes('<button class="btn'), false);
    assert.equal(html.includes('Add to wishlist'), false);
  }
});

const fitRow = row({ elements: ['Pyro'], team: ['a', 'b', 'c', 'd'] });
const fits = { 'weekly:1': [{ id: 'x', kind: 'now', at: AT }, { id: 'c', kind: 'next', at: AT }] };

test('toggle off shows no unowned character and no Add to wishlist', async () => {
  const html = await render(page, { ...base, rows: [fitRow], fits }, 'BossTeamsView');
  assert.equal(html.includes('Add to wishlist'), false);
  assert.equal(html.includes('On a banner'), false);
  assert.equal(html.includes('On banner now'), false);
});

test('toggle on lists banner characters with chip, fixed date and the button, or On wishlist', async () => {
  const html = await render(page, { ...base, rows: [fitRow], fits, show: true, wish: ['c'] }, 'BossTeamsView');
  assert.match(html, /On a banner/);
  assert.match(html, /Char x <span class="chip">On banner now<\/span> <span class="muted">Ends Thu 24 Dec<\/span>/);
  assert.match(html, /<button class="btn small">Add to wishlist<\/button>/);
  assert.match(html, /Char c <span class="chip">Next banner<\/span> <span class="muted">Starts Thu 24 Dec<\/span>/);
  assert.match(html, /<span class="chip">On wishlist<\/span>/);
  assert.equal((html.match(/Add to wishlist/g) || []).length, 1);
  assert.match(html, /aria-checked="true"/);
});

test('toggle on without any fitting character says so once', async () => {
  const html = await render(page, { ...base, show: true }, 'BossTeamsView');
  assert.equal((html.match(/No fitting character on a current or known banner/g) || []).length, 1);
  const none = await render(page, { ...base, show: true, rows: [] }, 'BossTeamsView');
  assert.equal(none.includes('No fitting character'), false);
});

test('nothing judges: no primary, chip up, down or strong, and none of the banned characters', async () => {
  const all = [
    await render(page, { ...base, rows: [fitRow, row({ key: 'k2' })], fits, show: true, wish: ['c'] }, 'BossTeamsView'),
    await render(page, { ...base, rows: [], filter: 'world' }, 'BossTeamsView'),
  ];
  for (const html of all) {
    const c = classes(html);
    for (const k of ['primary', 'up', 'down', 'strong', 'danger']) assert.equal(c.has(k), false, k);
    assert.equal(BANNED.test(text(html).replace(/title="[^"]*"/g, '')), false, text(html));
  }
});
