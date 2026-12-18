// Render test for Character › History and the conflict card (#77): shared classes and UI text from docs/specs/77.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const hp = '../../src/pages/CharacterHistory.jsx';
const cp = '../../src/pages/ConflictCard.jsx';
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const at = (h, m = 0) => new Date(2026, 11, 18, h, m).getTime();
const hist = { mualani: [
  { at: at(8, 5), field: 'level', from: null, to: 80, src: 'scan' },
  { at: at(9, 30), field: 'level', from: 80, to: 90, src: 'manual' },
  { at: at(10), field: 'weapon.id', from: 1, to: 2, src: 'scan' },
  { at: at(11), field: 'level', from: 90, to: 70, src: 'scan', ignored: true },
] };
const base = { hist, charId: 'mualani', rec: undefined, weapons: { 1: { name: 'Old Bow' }, 2: { name: 'Surf\'s Up' } }, now: NOW, restore() {}, setLocked() {} };

test('rows are grouped under a day header with a fixed time, change text and a plain source chip', async () => {
  const html = await render(hp, base, 'History');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'jr-day', 'jr-day-head', 'kv-row', 'chip', 'btn', 'small']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<b>Today<\/b>/);
  assert.match(html, /<span class="muted">09:30<\/span> Level: 80 → 90/);
  assert.match(html, /Level: Unknown → 80/);
  assert.match(html, /Weapon: Old Bow → Surf&#x27;s Up/);
  for (const s of ['Scanner', 'You']) assert.match(html, new RegExp(`<span class="chip">${s}</span>`));
  assert.match(html, /Scanner read 70, ignored \(locked\)/);
  assert.match(html, /Every change to this character&#x27;s values, with where it came from\./);
  assert.equal(html.includes('+'), false);
});

test('Restore is a small btn on level rows with a from value, and absent on weapon rows', async () => {
  const html = await render(hp, base, 'History');
  assert.equal((html.match(/<button class="btn small">Restore<\/button>/g) || []).length, 2, 'level 80 to 90 and the ignored 90 to 70; the first read has nothing before it');
  assert.match(html, /Read from the game, cannot be restored/);
  const weaponRow = html.split('class="kv-row"').find((r) => r.includes('Weapon:'));
  assert.equal(weaponRow.includes('Restore'), false);
});

test('empty history says changes are recorded from now on', async () => {
  const html = await render(hp, { ...base, hist: {} }, 'History');
  assert.match(html, /<div class="empty"><span>No changes recorded yet\. Changes are recorded from now on\.<\/span><\/div>/);
  assert.equal(html.includes('Your values'), false);
});

test('Lock is one small btn with aria-pressed, and Locked is chip strong', async () => {
  const rec = { manual: { level: 90, cons: 2, at: 1, locked: ['level'] } };
  const html = await render(hp, { ...base, rec }, 'History');
  assert.match(html, /<button class="btn small" aria-pressed="true">Lock<\/button>/);
  assert.match(html, /<button class="btn small" aria-pressed="false">Lock<\/button>/);
  assert.equal((html.match(/<span class="chip strong">Locked<\/span>/g) || []).length, 1);
  assert.equal(html.includes('Unlock'), false);
});

test('the conflict card is a widget with two btn and one ghost btn, and no primary', async () => {
  const props = { name: 'Mualani', conflict: { field: 'level', mine: 90, scanned: 80 }, actions: {} };
  const html = await render(cp, props);
  assert.match(html, /<section class="widget conflict">/);
  assert.match(html, /<div class="w-head">Mualani · Level<\/div>/);
  assert.match(html, /Scanner read 80, you set 90/);
  assert.match(html, /<button class="btn">Use scanner&#x27;s value<\/button><button class="btn">Keep mine<\/button><button class="btn ghost">Lock mine<\/button>/);
  assert.equal(html.includes('primary'), false);
});

test('Scanner Review shows Conflicts above the misreads, with "No conflicts." when empty', async () => {
  const rp = '../../src/pages/ScannerReview.jsx';
  const none = await render(rp, { cards: [], resolve() {} }, 'Review');
  assert.match(none, /<div class="w-head">Conflicts<\/div><div class="empty"><span>No conflicts\.<\/span><\/div>/);
  const some = await render(rp, { cards: [], conflicts: [{ char: 'mualani', field: 'cons', mine: 3, scanned: 1, name: 'Mualani', actions: {} }], resolve() {} }, 'Review');
  assert.match(some, /Mualani · Constellation/);
  assert.match(some, /Scanner read C1, you set C3/);
  assert.equal(some.includes('No conflicts.'), false);
  assert.ok(some.indexOf('Conflict') < some.indexOf('Nothing to check'));
});
