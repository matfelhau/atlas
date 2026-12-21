// Render-test for kontokortene på Overview (#91): delte klasser og tekster fra docs/specs/91.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const petit = games.find((g) => g.id === 'petit-planet');
const page = '../../src/pages/AccountCards.jsx';
const now = Date.UTC(2026, 11, 18, 12, 0);
const day = '2026-12-18';

const mod = {
  characters: [
    { id: 'raiden', name: 'Raiden Shogun', rarity: 5, element: 'Electro', enka: 1, icon: 'r.png' },
    { id: 'bennett', name: 'Bennett', rarity: 4, element: 'Pyro', enka: 2, icon: 'b.png' },
  ],
  find(id) { return this.characters.find((c) => c.id === id); },
  label: (n) => n.split(' ')[0],
  elementIcon: (e) => `el/${e}.png`,
  loadDetails: async () => ({}),
  plan: {
    unit: 'resin',
    kinds: [['0', 'Normal attack'], ['1', 'Elemental skill'], ['2', 'Elemental burst'], ['level', 'Level']],
    stepCost: () => ({ resin: 60, days: null }),
  },
};
const feats = ['characters', 'plan', 'savings'];
const details = { characters: { raiden: { enka: 1 }, bennett: { enka: 2 } } };
const full = {
  stamina: { genshin: { value: 100, at: now - 3600e3 } },
  pulls: { genshin: { wallet: { currency: 3840, items: 0 }, pity: { character: 47 }, guaranteed: { character: true } } },
  builds: { genshin: { 1: { level: 90, cons: 2 }, 2: { level: 80, cons: 6 } } },
  plan: { genshin: [{ id: 'p1', char: 'raiden', kind: 'talent', slot: 2, from: 6, to: 9 }] },
  wishlist: { genshin: ['raiden'] },
};
const view = (state, props = {}) => render(page, { game: genshin, mod, feats, owned: ['raiden', 'bennett'], state, details, now, ...props }, 'AccountView');

test('four cards use the shared classes', async () => {
  const html = await view(full);
  const c = classes(html);
  for (const k of ['ov-cards', 'widget', 'w-head', 'w-note', 'meter', 'kv-row', 'chip', 'big', 'label', 'card', 'r5', 'owned']) assert.ok(c.has(k), `uses .${k}`);
  for (const t of ['Resources', 'Pulls', 'Showcase', 'From your plan']) assert.ok(html.includes(`>${t}`), t);
  assert.equal((html.match(/class="ov-cards"/g) || []).length, 2, 'two rows of two cards');
  assert.equal(c.has('ov-cards one'), false);
});

test('Resources shows the stamina row, meter and fixed text, with chips', async () => {
  const html = await view(full);
  assert.match(html, /Original Resin<\/span><b>\d+ \/ 200<\/b>/);
  assert.match(html, /<div class="meter"><i style="width:\d+%">/);
  assert.match(html, /Full at /);
  assert.match(html, /Last seen /);
  assert.match(html, /<span class="chip">2 dailies left<\/span>/);
  assert.match(html, /<span class="chip">2 weekly tasks left<\/span>/);
});

test('done checklist chips are chip up', async () => {
  const checks = { genshin: { commissions: day, resin: day, bosses: '2026-12-14', bounties: '2026-12-14' } };
  const html = await view({ ...full, checklist: { checks } });
  assert.match(html, /<span class="chip up">Dailies done<\/span>/);
  assert.match(html, /<span class="chip up">Weekly tasks done<\/span>/);
});

test('overflowing stamina gets the over meter', async () => {
  const html = await view({ ...full, stamina: { genshin: { value: 199, at: now - 3 * 3600e3 } } });
  assert.match(html, /class="meter over"/);
  assert.match(html, /Overflowing since /);
});

test('no stored stamina, pity or wallet read Unknown, and the note is empty', async () => {
  const html = await view({}, { stamina: { edit: null, on: {} } });
  assert.match(html, /Original Resin<\/span><span><span class="muted" role="img" aria-label="Unknown">—<\/span> <button type="button" class="btn small">Set<\/button><\/span>/);
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">—<\/span><\/div><div class="label">of 90 pity/);
  assert.match(html, /Saved<\/span><span><span class="muted" role="img" aria-label="Unknown">—<\/span> <a class="btn small" href="#\/game\/genshin\/pulls\/pity">Add pulls<\/a><\/span>/);
  assert.equal(html.includes('>Unknown<'), false, 'the word Unknown is not visible');
  assert.equal((html.match(/>Set<\/button>/g) || []).length, 1, 'only the stamina row has Set, the reserve row has no unused action');
  assert.equal((html.match(/>Add pulls<\/a>/g) || []).length, 1);
  assert.ok(!/Resources<span[^>]*><span class="w-note">/.test(html), 'nothing seen, no note');
  assert.ok(!html.includes('>Edit<'), 'Set replaces Edit until there is a number');
  assert.equal(html.includes('0 pulls'), false);
  assert.equal(html.includes('First wishlist target'), false, 'no wishlist, no target row');
});

test('Pulls shows pity with its label, Guaranteed, saved pulls and the wishlist target', async () => {
  const html = await view(full);
  assert.match(html, /<div class="big">47<\/div><div class="label">of 90 pity<\/div>/);
  assert.match(html, /Next 5★<\/span><span class="chip up">Guaranteed<\/span>/);
  assert.match(html, /Saved<\/span><b>24 pulls<\/b>/);
  assert.match(html, /First wishlist target<\/span><span>Raiden Shogun <span class="chip( up| strong)?">(Covered|Covered by next patch|Possible|Short by [1-9]\d*)<\/span>/);
});

test('without guarantee flag the chip reads 50/50 in plain chip', async () => {
  const html = await view({ ...full, pulls: { genshin: { pity: { character: 10 } } } });
  assert.match(html, /<span class="chip">50\/50<\/span>/);
});

test('Showcase cards link to the character with level and constellation', async () => {
  const html = await view(full);
  assert.match(html, /<a class="card r5 owned" href="#\/game\/genshin\/characters\/raiden"/);
  assert.match(html, /Lv\. 90 · C2/);
  assert.match(html, /Your highest builds/);
  assert.ok(html.indexOf('Raiden') < html.indexOf('Bennett'), 'highest level first');
});

test('empty Showcase and empty plan render .empty with one plain button each', async () => {
  const html = await view({ ...full, builds: {}, plan: {} });
  assert.match(html, /<div class="empty"><span>No builds yet<\/span><span class="muted">Scan a character or add its levels by hand\.<\/span><span><a class="btn" href="#\/game\/genshin\/characters">Open characters<\/a><\/span><\/div>/);
  assert.match(html, /<div class="empty"><span>Nothing planned<\/span><span class="muted">Add an upgrade to see the next step here\.<\/span><span><a class="btn" href="#\/game\/genshin\/plan\/upgrades">Open plan<\/a><\/span><\/div>/);
});

test('From your plan shows the step title and cost line', async () => {
  const html = await view(full);
  assert.match(html, /Raiden Shogun Elemental burst to 9<\/span><span class="muted">About 60 resin\. Open today<\/span>/);
  const unknown = await view(full, { details: null });
  assert.match(unknown, /Cost unknown/);
});

test('no primary button, no plus sign, no arrows or dashes in the text', async () => {
  for (const state of [full, {}, { ...full, builds: {}, plan: {} }]) {
    const html = await view(state);
    assert.equal(classes(html).has('primary'), false);
    const text = html.replace(/<span class="muted" role="img" aria-label="Unknown">—<\/span>/g, ' ').replace(/<[^>]*>/g, ' ');
    assert.equal(/[+▲›→–—]/.test(text), false, 'no + ▲ › → or dash in text');
  }
});

test('a game without pulls and characters renders only what its config supports', async () => {
  const html = await render(page, { game: petit, mod: null, feats: ['journal', 'goals'], owned: [], state: {}, now }, 'AccountView');
  assert.equal(html, '', 'Petit Planet has no stamina, checklist, pulls, characters or plan');
  const noPulls = await render(page, { game: { ...genshin, pulls: undefined }, mod, feats, owned: [], state: full, details, now }, 'AccountView');
  assert.equal(noPulls.includes('>Pulls<'), false);
  assert.ok(noPulls.includes('>Resources'));
  const noChars = await view(full, { feats: ['plan'] });
  assert.equal(noChars.includes('>Showcase'), false);
});

test('a single card in a row uses .ov-cards.one', async () => {
  const html = await view(full, { feats: [] });
  assert.equal(html.includes('>Showcase'), false);
  assert.match(html, /<div class="ov-cards">/);
  const one = await render(page, { game: { ...genshin, pulls: undefined }, mod: null, feats: [], owned: [], state: full, now }, 'AccountView');
  assert.match(one, /^<div class="ov-cards one"><section class="widget"><div class="w-head">Resources/);
});

// ---- Reserve row (spec 140) ----
const hsr = games.find((g) => g.id === 'hsr');
const known = { ...hsr, stamina: { ...hsr.stamina, reserve: { name: 'Reserved Trailblaze Power', max: 2400, minutes: 18 } } };
const hview = (state, game = hsr) => render(page, { game, mod, feats: [], owned: [], state, details: {}, now }, 'AccountView');
const at = now - 3600e3;

test('Resources: Star Rail shows the reserve row, with Unknown when nothing is stored', async () => {
  const html = await hview({});
  assert.match(html, /<div class="kv-row"><span>Reserved Trailblaze Power<\/span><span><span class="muted" role="img" aria-label="Unknown">—<\/span><\/span><\/div>/);
  assert.doesNotMatch(html, /Fill time unknown/);
});

test('Resources: a typed reserve with unknown rates is a plain number and says Fill time unknown', async () => {
  const html = await hview({ stamina: { hsr: { value: 214, at, reserve: 1960 } } });
  assert.match(html, /<span>Reserved Trailblaze Power<\/span><b>1,960<\/b>/);
  assert.match(html, /<div class="muted small">Fill time unknown<\/div>/);
  assert.doesNotMatch(html, /1,960 \//);
  assert.doesNotMatch(html, /class="[^"]*\bprimary\b/);
});

test('Resources: a known cap shows current / max and a fixed fill line', async () => {
  const html = await hview({ stamina: { hsr: { value: 214, at, reserve: 1960 } } }, known);
  assert.match(html, /<b>1,9\d\d \/ 2,400<\/b>/);
  assert.match(html, /<div class="muted small">Reserve full [^<]* if you spend nothing<\/div>/);
  assert.doesNotMatch(html, /class="meter over"/);
});

test('Resources: a full reserve with full stamina turns the stamina meter over', async () => {
  const html = await hview({ stamina: { hsr: { value: 300, at, reserve: 2400 } } }, known);
  assert.match(html, /class="meter over"/);
  assert.match(html, /Reserve full since /);
});

test('Resources: stamina full with room in the reserve is not red', async () => {
  const html = await hview({ stamina: { hsr: { value: 300, at, reserve: 100 } } }, known);
  assert.doesNotMatch(html, /class="meter over"/);
  assert.match(html, /Full since /);
  assert.doesNotMatch(html, /Overflowing/);
});

test('Resources: Genshin has no reserve row', async () => {
  const html = await view(full);
  assert.doesNotMatch(html, /Reserve/);
});

test('Resources: a 9999 reserve uses the shared thousands format (9,999)', async () => {
  const html = await hview({ stamina: { hsr: { value: 214, at, reserve: 9999 } } });
  assert.match(html, /<span>Reserved Trailblaze Power<\/span><b>9,999<\/b>/);
  assert.doesNotMatch(html, /9999/);
});

test('Overview Resources: a stored 9999 current value reads 9,999 / 300 and never 9999 (spec 140)', async () => {
  const html = await hview({ stamina: { hsr: { value: 9999, at } } });
  assert.match(html, /<span>Trailblaze Power<\/span><b>9,999 \/ 300<\/b>/);
  assert.doesNotMatch(html, /9999/);
});

test('Showcase shows a dash, not "Cnull", for builds where constellation was not read', async () => {
  const state = { ...full, builds: { genshin: { 1: { level: 90, cons: 0, cover: { cons: false } }, 2: { level: 1, cons: 0, cover: { attributes: false, cons: false }, stats: {} } } } };
  const html = await view(state);
  assert.equal(/null|undefined|NaN/.test(html), false, 'no null/undefined/NaN text');
  assert.match(html, /Lv\. 90 · —/);
  assert.match(html, /Lv\. Unknown · —/);
  assert.equal(/C0/.test(html), false);
});

test('Showcase still shows C0 when constellation was read as zero', async () => {
  const html = await view({ ...full, builds: { genshin: { 1: { level: 90, cons: 0 } } } });
  assert.match(html, /Lv\. 90 · C0/);
});

// Spec 241: stamina is typed on the game's Overview.
test('Resources: Edit opens the form in place of the number, and only for this game', async () => {
  const closed = await view(full, { stamina: { edit: null, on: {} } });
  assert.match(closed, /<button class="btn small" aria-label="Edit Original Resin">Edit<\/button>/);
  const form = { value: '120', clock: '12:00', reserve: '' };
  const open = await view(full, { stamina: { edit: 'genshin', form, ok: true, hasEntry: true, on: {} } });
  assert.match(open, /<form class="stamina-form">/);
  for (const t of ['Save', 'Clear', 'Cancel']) assert.ok(open.includes(`>${t}</button>`), t);
  assert.ok(!open.includes('>Edit<'));
  assert.ok(!open.includes('Full at'), 'the old number is hidden while editing');
  assert.ok(open.includes('Daily tasks'), 'the checklist rows stay');
  assert.ok(!(await view(full, { stamina: { edit: 'hsr', form, on: {} } })).includes('<form'));
  assert.ok(!(await view(full)).includes('>Edit<'), 'read only without handlers');
});
