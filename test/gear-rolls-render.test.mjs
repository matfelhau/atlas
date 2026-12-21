import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/GearRolls.jsx';
const game = {
  id: 'sample', ranks: { short: 'R' },
  gear: {
    source: 'manual', piece: 'Token', pieces: 'Tokens', steps: null, maxLevel: 12, sets: [],
    slots: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }],
    props: [
      { id: 'x', label: 'Base', sub: false, crit: false, percent: false },
      { id: 'z', label: 'Zed', sub: true, crit: true, percent: true },
      { id: 'y', label: 'Other', sub: true, crit: false, percent: false },
    ],
  },
};
const characters = [{ id: 'one', name: 'One', element: 'Light', path: 'Example' }];
const piece = (slot, rolls) => ({
  slot, set: 'Group', level: 0, main: { prop: 'x', value: null },
  subs: [{ prop: 'z', value: 7.5, rolls }], at: 1797595200000, src: 'manual',
});
const pieces = [piece('a', 3), piece('b', 2)];
const props = { game, characters, charId: 'one', pieces, rank: 0, canEdit: true, save() {} };
const show = (extra = {}) => render(page, { ...props, ...extra }, 'Rolls');

test('the picker starts with owned characters with pieces and demo ownership never enables edits', async () => {
  const mod = { characters: [{ id: 'none', name: 'Absent' }, { id: 'two', name: 'Alpha' }, ...characters] };
  const state = {
    owned: { sample: ['two', 'one'] }, ranks: { sample: { one: { rank: 2 } } },
    gear: { sample: { worn: { one: { a: pieces[0] } } } },
  };
  const run = sampleOwned => render(page, { game, mod, state: { ...state, sampleOwned }, setGear() {} });
  const html = await run([]);
  assert.match(html, /<option value="one" selected="">One<\/option><option value="two">Alpha/);
  assert.doesNotMatch(html, /Absent/);
  assert.match(html, />R2</);
  assert.match(html, />Edited /);
  assert.match(html, />Edit</);
  assert.doesNotMatch(await run(['sample']), />Edit<|>Save<|>Remove piece</);
});

test('matrix uses game labels, numeric cells, level zero and a bold total', async () => {
  const html = await show();
  const tags = classes(html);
  for (const name of ['widget', 'w-head', 'w-note', 'roster-wrap', 'roster', 'num', 'kv-row', 'meter', 'big', 'label']) assert.ok(tags.has(name), name);
  assert.match(html, /<select class="btn"/);
  assert.match(html, /Alpha.*Base.*Level 0/);
  assert.match(html, /class="chip strong">Zed/);
  assert.match(html, /<td class="num"><b>3<\/b><\/td><td class="num">2<\/td><td class="num">—<\/td><td class="num"><b>5<\/b>/);
  for (const text of ['R0', 'Example · Light', 'Group 2', '2 pieces', '5 of 5 rolls', 'Alpha, 3', 'Beta, 2']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/>Edit<\/button>/g) || []).length, 3);
  assert.doesNotMatch(html, /primary|\+|chip (up|down)/);
});

test('unknown counts keep the value and make the totals and slot summaries unknown', async () => {
  const html = await show({ pieces: [piece('a', null)], rank: null, canEdit: false });
  assert.match(html, /class="muted" title="Roll count unknown">7\.5%/);
  assert.match(html, /<td class="num"><b>Unknown<\/b>/);
  assert.match(html, /class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span>/);
  assert.equal((html.match(/>Unknown</g) || []).length, 3);
  assert.match(html, /No set bonus/);
  assert.doesNotMatch(html, /class="meter"|>Edit<|>Save<|R0|\+/);
});

test('no characters, no pieces and read-only builds offer the correct next action', async () => {
  const empty = await show({ characters: [], pieces: [], charId: null });
  assert.match(empty, /class="empty".*No characters yet.*Mark the characters you own first\..*Open characters/);
  assert.match(empty, /href="#\/game\/sample\/characters/);
  assert.equal((empty.match(/class="btn"/g) || []).length, 1);
  const manual = await show({ pieces: [] });
  assert.match(manual, /No tokens for One yet.*Press Edit on a slot/);
  assert.match(manual, />Empty</);
  const build = { ...game, gear: { ...game.gear, source: 'builds' } };
  const scanned = await show({ game: build, pieces: [] });
  assert.match(scanned, /No tokens for One yet.*in the game with the scanner on/);
  for (const html of [scanned, await show({ game: build })]) assert.doesNotMatch(html, />Pieces<|>Edit<|primary/);
});

test('the inline editor has four substat rows and the only primary action', async () => {
  const html = await render(page, { schema: game.gear, slot: game.gear.slots[0], piece: pieces[0] }, 'PieceEditor');
  assert.match(html, /Edit Alpha/);
  assert.equal((html.match(/aria-label="Substat [1-4]"/g) || []).length, 4);
  assert.equal((html.match(/>Base<\/option>/g) || []).length, 1);
  assert.equal((html.match(/btn primary/g) || []).length, 1);
  assert.match(html, /class="btn primary"[^>]*>Save/);
  assert.match(html, />Cancel</);
  assert.match(html, /class="btn ghost small"[^>]*>Remove piece/);
  assert.doesNotMatch(html, /\+/);
});

test('Star Rail opens the equipped character first and hides the editor for sample ownership', async () => {
  const { gameModule } = await import('../src/games/index.js');
  const { default: hsr } = await import('../electron/games/hsr.cjs');
  const { default: demo } = await import('../electron/demo.cjs');
  const state = {
    owned: { hsr: demo.HSR_OWNED }, sampleOwned: ['hsr'],
    gear: { hsr: { worn: demo.gearWorn() } }, ranks: demo.ranks(),
  };
  const props = { game: hsr, state, mod: gameModule('hsr'), setGear() {} };
  const sample = await render(page, props);
  assert.match(sample, /March 7th/);
  assert.match(sample, /13 of 25 rolls/);
  assert.doesNotMatch(sample, />Edit<|>Save</);
  const personal = await render(page, { ...props, state: { owned: { hsr: ['asta'] } } });
  assert.equal((personal.match(/>Edit<\/button>/g) || []).length, 6);
  assert.match(personal, /No relics for Asta yet/);
  assert.doesNotMatch(personal, /Sample set|13 of 25 rolls/);
});
