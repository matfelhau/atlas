// Skjemalogikken for Your games (spec 67): src/customGames.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { formState, errorText, TEMPLATE_LIST, ACCENTS } from '../src/customGames.js';

const require = createRequire(import.meta.url);
const builtIn = require('../electron/games/index.cjs');
const good = { name: 'Wuthering Waves', process: 'Client-Win64-Shipping.exe', template: 'gacha', accent: ACCENTS[1].hex };

test('formState: a clean form can be added and has no errors', () => {
  const f = formState(good, builtIn);
  assert.equal(f.canAdd, true);
  assert.deepEqual(f.errors, {});
  assert.equal(f.entry.name, 'Wuthering Waves');
});

test('formState: each problem blocks Add and has its text', () => {
  const t = (input, field, text) => {
    const f = formState({ ...good, ...input }, builtIn);
    assert.equal(f.canAdd, false);
    assert.equal(f.entry, null);
    assert.equal(f.errors[field], text);
  };
  t({ name: '' }, 'name', 'Type a name.');
  t({ name: 'x'.repeat(61) }, 'name', 'Use 60 characters or fewer.');
  t({ name: 'genshin impact' }, 'name', 'Another game already has this name.');
  t({ process: 'foo.bat' }, 'process', 'This must be a file name ending in .exe.');
  t({ process: '' }, 'process', 'This must be a file name ending in .exe.');
  t({ process: 'steam.exe' }, 'process', 'That is a launcher or system program, not a game.');
  t({ process: 'GENSHINIMPACT.exe' }, 'process', 'Another game already uses this process.');
});

test('formState: both errors show at once, and an untouched new form starts quiet', () => {
  const both = formState({ ...good, name: '', process: 'x' }, builtIn);
  assert.deepEqual(Object.keys(both.errors).sort(), ['name', 'process']);
  const quiet = formState({ name: '', process: '' }, builtIn, {});
  assert.deepEqual(quiet.errors, {});
  assert.equal(quiet.canAdd, false);
  assert.deepEqual(Object.keys(formState({ name: '', process: '' }, builtIn, { name: true }).errors), ['name']);
});

test('formState: at 50 games the limit error shows even untouched', () => {
  const fifty = Array.from({ length: 50 }, (_, n) => ({ id: `u-g${n}`, name: `G${n}`, processes: [`g${n}.exe`], custom: true }));
  const f = formState(good, [...builtIn, ...fifty], {});
  assert.equal(f.canAdd, false);
  assert.equal(f.errors.limit, 'You have 50 games. Remove one to add another.');
});

test('formState: pages equal the side menu labels per template', () => {
  const pages = (template) => formState({ ...good, template }, builtIn).pages;
  assert.deepEqual(pages('gacha'), ['Overview', 'Sessions', 'Plan']);
  assert.deepEqual(pages('life-sim'), ['Overview', 'Sessions', 'Plan']);
  assert.deepEqual(pages('playtime'), ['Overview', 'Sessions']);
  assert.deepEqual(pages('bogus'), ['Overview', 'Sessions', 'Plan'], 'an unknown template previews as gacha');
  for (const w of ['Pulls', 'Versions', 'Characters', 'Account']) assert.equal(pages('gacha').includes(w), false);
});

test('formState: the draft input is never changed', () => {
  const input = { ...good };
  formState(input, builtIn);
  assert.deepEqual(input, good);
});

test('errorText covers every field and error pair, and has a fallback', () => {
  const pairs = [['name', 'empty'], ['name', 'long'], ['name', 'taken'], ['process', 'not-exe'], ['process', 'blocked'], ['process', 'taken'], ['limit', 'full'], ['template', 'unknown'], ['accent', 'unknown']];
  for (const [f, e] of pairs) assert.ok(errorText(f, e).length > 5 && errorText(f, e) !== 'Check this field.', `${f}:${e}`);
  assert.equal(errorText('name', 'weird'), 'Check this field.');
  for (const text of pairs.map(([f, e]) => errorText(f, e))) assert.equal(/ - | – | — /.test(text), false, 'no dash inside a sentence');
});

test('templates and colours match the spec text', () => {
  assert.deepEqual(TEMPLATE_LIST.map((t) => t.name), ['Gacha game', 'Life-sim', 'Play time only']);
  assert.deepEqual(ACCENTS.map((a) => a.name), ['Coral', 'Blue', 'Mint', 'Violet', 'Green', 'Ice', 'Amber', 'Pink']);
  assert.deepEqual(ACCENTS.map((a) => a.hex), ['#FF9A72', '#75C0FF', '#6DE2BB', '#C4A3FF', '#B2D976', '#92E4F4', '#F9C66F', '#F7A8C4']);
});
