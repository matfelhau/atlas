// Render test for Gear check (docs/specs/134.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { setupCheck } from '../src/gearConflicts.js';

const page = '../../src/GearCheck.jsx';
const st = (prop, value) => ({ prop: `FIGHT_PROP_${prop}`, value });
const relic = (o = {}) => ({ slot: 'sands', set: 15020, setName: 'Golden Troupe', level: 20, rarity: 5, main: st('CHARGE_EFFICIENCY', 51.8), subs: [st('CRITICAL', 10.1)], ...o });
const slots = [{ key: 'abyssA', title: 'First half' }, { key: 'abyssB', title: 'Second half' }];
const words = { piece: 'Artifact', pieces: 'Artifacts' };
const names = (id) => ({ raiden: 'Raiden Shogun', xiangling: 'Xiangling', bennett: 'Bennett' })[id] || id;
const on = { save() {}, clear() {} };
const check = (builds, pieces, ids = [['raiden'], ['xiangling']]) => setupCheck({
  slots: slots.map((s, i) => ({ ...s, ids: ids[i] })), builds, pieces });
const two = { raiden: { relics: [relic()], scanned: 1 }, xiangling: { relics: [relic()], scanned: 2 } };
const view = (c, extra = {}) => render(page, { check: c, slots, names, words, saved: {}, sample: false, on, ...extra }, 'GearCheckView');

test('a shared row is chip down with the head note, and the widget uses shared classes', async () => {
  const html = await view(check(two, [{ id: 'p-1', relic: relic(), char: 'bennett', at: 1 }]));
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kv-row', 'chip', 'down', 'btn', 'small']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<span class="chip down">Shared<\/span>/);
  assert.match(html, /<span class="w-note">1 shared artifact<\/span>/);
  assert.match(html, /Golden Troupe \u00b7 Sands \u00b7 ER/);
  assert.match(html, /Raiden Shogun, first half\. Xiangling, second half\./);
  assert.match(html, /Last seen on Bennett\./);
  assert.match(html, /Artifacts that both teams use\. Atlas shows it and moves nothing in the game\./);
});

test('a check row is a plain chip, never down, with the line under it', async () => {
  const html = await view(check(two, []));
  assert.match(html, /<span class="chip">Check gear<\/span>/);
  assert.equal(classes(html).has('down'), false);
  assert.match(html, /No shared artifacts\. 1 to check\./);
  assert.match(html, /Atlas cannot tell if this is one artifact or two\./);
  assert.match(html, /Last seen on: Unknown\./);
});

test('save and clear buttons: .btn.small and .text-btn only when saved, never primary, no plus sign', async () => {
  const none = await view(check(two, []));
  assert.equal((none.match(/Save current gear/g) || []).length, 2);
  assert.equal(none.includes('text-btn'), false);
  assert.match(none, /Not saved\. Using the latest scan\./);
  const saved = await view(check(two, []), { saved: { abyssA: { at: new Date(2026, 11, 18, 21, 40).getTime(), gear: {} } } });
  assert.match(saved, /<button class="text-btn">Clear saved gear<\/button>/);
  assert.match(saved, /Saved 18 Dec 21:40\./);
  for (const html of [none, saved]) {
    assert.equal(html.includes('primary'), false);
    assert.equal(html.replace(/<[^>]*>/g, '').includes('+'), false);
  }
});

test('sample teams disable saving and say so', async () => {
  const html = await view(check(two, []), { sample: true });
  assert.equal((html.match(/<button class="btn small" disabled=""/g) || []).length, 2);
  assert.match(html, /Sample teams\. Pick your own teams to save gear\./);
  const saved = await view(check(two, []), { sample: true, saved: { abyssA: { at: 1, gear: {} } } });
  assert.match(saved, /<button class="text-btn" disabled="">Clear saved gear<\/button>/);
});

test('unknown members are named', async () => {
  const html = await view(check({ raiden: two.raiden }, [], [['raiden', 'bennett'], ['xiangling']]));
  assert.match(html, /Gear unknown: Bennett, Xiangling\. They are not checked\./);
});

test('empty states are .empty with no button and no rows', async () => {
  const pick = await view(check({}, [], [['raiden'], []]));
  assert.match(pick, /<div class="empty"><span>Pick both teams to check their gear\.<\/span><\/div>/);
  assert.equal(pick.includes('kv-row') || pick.includes('<button'), false);
  const none = await view(check({}, []));
  assert.match(none, /<div class="empty"><span>No gear read yet\.<\/span><span class="muted">Open a character screen in the game while the scanner is on\.<\/span><\/div>/);
  assert.equal(none.includes('<button'), false);
  assert.equal(none.includes('w-note'), false);
});
