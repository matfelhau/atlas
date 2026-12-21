// Pages without data (docs/specs/224.md): every converted page, empty and filled, never shows a large Unknown.
// PR 2 and PR 3 add their pages to PAGES.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render } from './helpers/render.mjs';
import { bigUnknown } from '../src/missing.js';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const demo = require('../electron/demo.cjs');
const genshin = games.find((g) => g.id === 'genshin');
const hsr = games.find((g) => g.id === 'hsr');
const pp = games.find((g) => g.id === 'petit-planet');
const NOW = new Date(2026, 11, 19, 12, 0).getTime();
const at = (h) => new Date(2026, 11, 19, h).getTime();
const today = '../../src/pages/GameToday.jsx';
const account = '../../src/pages/AccountCards.jsx';
const noReader = { ...genshin, daily: { ...genshin.daily, reader: false } };
const reader = { ...genshin, daily: { ...genshin.daily, reader: true } };
const stats = { stamina: { genshin: { value: 100, at: NOW - 3600e3 } }, pulls: { genshin: { wallet: { currency: 3840, items: 5 }, pity: { character: 47 } } } };
const mod = { characters: [], find: () => null };
const readEntry = { commissions: { done: 3, total: 4, at: at(9), conf: 93 }, pass: { level: 41, xp: 1, xpMax: 2, week: 1, weekMax: 2, at: at(9), conf: 93 }, held: {} };
const dex = { cats: { creatures: { have: 9, total: 12, at: at(9), conf: null, src: 'manual' } }, log: [] };
const sav = (state) => render('../../src/pages/Home.jsx', { state, now: NOW }, 'PullSavingsWidget');
const wallet = { id: 'genshin', name: 'Genshin', short: 'Genshin', pulls: { rate: 160, currency: 'Primogems', item: 'Intertwined Fate' } };

const game = { ...genshin, patches: { known: [['7.3', '2026-12-01'], ['7.4', '2027-01-15']] }, livestream: {} };
const characters = [{ id: 'furina', name: 'Furina' }];
const pulls = { game, mod: { characters }, wishlist: ['furina'], wish: ['furina'], now: NOW };
const zero = { pity: { character: 0 }, wallet: { currency: 0, items: 0 } };
const page = (name, props) => render(`../../src/pages/${name}.jsx`, { game, now: NOW, ...props });
const spending = (extra) => page('Spending', { games: [game], all: { genshin: { log: [{ id: 'a', type: 'pass', date: '2026-12-18', amount: 500, ...extra }] } } });
const patch = (checked) => page('PatchChanges', { owned: ['furina'], version: '7.3', mod: { characters, patchChanges: { versions: { '7.3': { checked, source: 'https://www.hoyolab.com/article/1', changes: [] } } } } });
const results = (stars) => render('../../src/pages/EndgameResults.jsx', {
  game, modes: [{ name: 'Spiral Abyss' }], reads: { 'Spiral Abyss': { starsMax: 36 } }, now: NOW,
  runs: [{ mode: 'Spiral Abyss', at: NOW, sure: true, stars, starsMax: 36, depth: stars == null ? null : { floor: 1, chamber: 1 } }],
}, 'ResultsView');
const sub = game.gear.props.find(p => p.sub && !p.crit);
const gear = { ...game.gear, slots: game.gear.slots.slice(0, 1), props: [sub] };
const rolls = (count) => render('../../src/pages/GearRolls.jsx', {
  game: { ...game, gear }, characters, charId: 'furina',
  pieces: [{ slot: gear.slots[0].id, main: { prop: 'hp' }, subs: [{ prop: sub.id, value: 5, rolls: count }] }],
}, 'Rolls');
const restore = (count) => {
  const group = Object.fromEntries(['games', 'sessions', 'builds', 'sections'].map(k => [k, { count, rows: [] }]));
  return render('../../src/RestorePreview.jsx', { preview: { ok: true, at: NOW, compared: NOW, groups: { removed: group, replaced: group, added: group } } }, 'RestoreView');
};

// [name, html builder for empty, html builder for filled]
const PLANNING = [
  ['Savings', () => page('Savings', pulls), () => page('Savings', { ...pulls, value: zero })],
  ['Odds', () => page('Odds', pulls), () => page('Odds', { ...pulls, value: zero })],
  ['Spending', () => spending({}), () => spending({ pulls: 5 })],
  ['Patch changes', () => patch(false), () => patch(true)],
  ['Livestream', () => page('Livestream', { initial: '7.4' }), () => page('Livestream', { initial: '7.4', game: { ...game, livestream: { known: [{ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8' }] } } })],
  ['Endgame results', () => results(null), () => results(0)],
  ['Gear rolls', () => rolls(null), () => rolls(1)],
  ['Restore preview', () => restore(null), () => restore(0)],
];
const PAGES = [
  ...PLANNING,
  ['Collections', () => render('../../src/pages/GameCollections.jsx', { config: pp.collections }, 'GameCollectionsView'), () => render('../../src/pages/GameCollections.jsx', { config: pp.collections, dex }, 'GameCollectionsView')],
  ['Overview cards', () => render(account, { game: genshin, mod, feats: [], owned: [], state: {}, now: NOW }, 'AccountView'), () => render(account, { game: genshin, mod, feats: [], owned: [], state: stats, now: NOW }, 'AccountView')],
  ['Overview cards, Star Rail', () => render(account, { game: hsr, mod, feats: [], owned: [], state: {}, now: NOW }, 'AccountView'), () => render(account, { game: hsr, mod, feats: [], owned: [], state: { stamina: { hsr: { value: 200, at: NOW - 3600e3 } } }, now: NOW }, 'AccountView')],
  ['Commissions and Pass, no reader', () => render(today, { game: noReader, scannerOn: true, now: NOW }, 'Today'), () => render(today, { game: noReader, daily: readEntry, scannerOn: true, now: NOW }, 'Today')],
  ['Commissions and Pass, reader', () => render(today, { game: reader, scannerOn: false, now: NOW }, 'Today'), () => render(today, { game: reader, daily: readEntry, scannerOn: true, now: NOW }, 'Today')],
  ['Realm and cooldowns', () => render(today, { game: genshin, entry: undefined, scannerOn: true, now: NOW }, 'Today'), () => render(today, { game: genshin, demo: true, entry: undefined, scannerOn: true, now: NOW }, 'Today')],
  ['Pull savings', () => sav({ games: [wallet], sessions: [], pulls: {} }), () => sav({ games: [wallet], sessions: [], pulls: { genshin: { wallet: { currency: 3840, items: 0 } } } })],
];

test('empty profiles keep whole-list guidance without inventing stats', async () => {
  assert.match(await page('Odds', { mod: { characters } }), /Pick a target on your wishlist/);
  assert.match(await page('Spending', {}), /No purchases logged/);
  assert.match(await page('PatchChanges', {}), /No characters marked as owned/);
  assert.match(await page('EndgameResults', { mod: { endgame: { modes: [{ name: 'Spiral Abyss' }] } } }), /No results read yet/);
  assert.match(await render('../../src/pages/GearRolls.jsx', { game, characters: [] }, 'Rolls'), /No characters yet/);
});

test('no patch date and no wallet share one explanation under the stats', async () => {
  for (const name of ['Savings', 'Odds']) {
    const html = await page(name, { ...pulls, game: { ...game, patches: undefined } });
    assert.match(html, /<p class="muted">Enter your pulls on the Pulls page\. No patch date known/);
    assert.doesNotMatch(html, /<div class="(?:big|stat-value)">\u2013/);
  }
});

test('an absent pity count is distinct from an entered zero even with a wallet', async () => {
  const html = await page('Savings', { ...pulls, value: { wallet: zero.wallet } });
  assert.match(html, /aria-label="Unknown">\u2014<\/span><\/div><div class="label">[^<]+ pity</);
  assert.doesNotMatch(html, /class="chip">50\/50</);
  assert.match(html, /<p class="muted">Not recorded\.<\/p>/);
  assert.match(await page('Savings', { ...pulls, value: zero }), /class="big">0<\/div><div class="label">[^<]+ pity</);
});

test('missing stats keep their labels and confirmed zeros are visible', async () => {
  for (const [name, empty, filled] of PLANNING) {
    const html = await empty();
    assert.match(html, /class="big muted"><span class="muted" role="img" aria-label="Unknown">/, name);
    assert.match(html, /<p class="muted">(?:Not recorded|Some counts|Some roll counts|Not announced|The notes|Enter pulls|Enter your pulls)/, name);
    assert.doesNotMatch(await filled(), /class="big muted"/, name);
  }
  assert.match(await page('Savings', { ...pulls, value: zero }), /class="big">0<\/div><div class="label">Pulls now/);
  assert.match(await results(0), /class="big">0\/36</);
  assert.match(await rolls(1), /class="big">0 of 1 rolls</);
  assert.equal(((await restore(0)).match(/class="big">0</g) || []).length, 3);
});

for (const [name, empty, filled] of PAGES) {
  test(`${name}: no large Unknown, with data or without`, async () => {
    assert.deepEqual(bigUnknown(await empty()), []);
    assert.deepEqual(bigUnknown(await filled()), []);
  });

  test(`${name}: every dash is an Unknown span, a row without a value has one line and at most one button`, async () => {
    for (const html of [await empty(), await filled()]) {
      const dashes = (html.match(/—/g) || []).length;
      const marked = (html.match(/<span class="muted" role="img" aria-label="Unknown">—<\/span>/g) || []).length;
      // "Lv. Unknown · —" style text is a sentence, not a dash value, so only count dashes outside it.
      assert.ok(marked <= dashes);
      const bare = html.replace(/<span class="muted" role="img" aria-label="Unknown">—<\/span>/g, '').replace(/<[^>]*>/g, ' ');
      assert.equal(bare.includes('—'), false, 'a dash outside the Unknown span');
      for (const row of html.match(/<div class="kv-row">(?:(?!<div class="kv-row">).)*?<\/div>/g) || []) {
        if (!row.includes('aria-label="Unknown"')) continue;
        assert.ok((row.match(/<button|<a /g) || []).length <= 1, 'two buttons in a row without a value');
        assert.equal(row.includes('primary'), false);
        assert.equal(row.includes('chip'), false);
      }
    }
  });

  test(`${name}: a view with a dash has an add button or a reason line`, async () => {
    const html = await empty();
    if (!html.includes('aria-label="Unknown"')) return;
    const hasAction = /<(button|a) [^>]*class="btn[^"]*"/.test(html) || /Add count|Add pulls|>Set</.test(html);
    const hasReason = /Not recorded|No recorded sessions|Automatic reading not available|Turn on the scanner|with the scanner on|No wallet saved|Open Serenitea|Open the realm shop|Nothing entered|Start it in game|Enter your pulls|Some counts could not be read|Not announced yet|Some roll counts are missing|Enter pulls on a purchase|not checked yet/.test(html);
    assert.ok(hasAction || hasReason, 'a dash with no reason');
  });
}

test('the demo dex still shows numbers on Collections, with no dash in the stats where a number exists', async () => {
  const html = await render('../../src/pages/GameCollections.jsx', { config: pp.collections, dex: demo.dex(NOW), sample: true }, 'GameCollectionsView');
  assert.match(html, /<div class="big">301 of 660<\/div>/);
  assert.deepEqual(bigUnknown(html), []);
});

test('no dash, reason or Last seen text is red or inside a chip', async () => {
  for (const [, empty] of PAGES) {
    const html = await empty();
    assert.equal(/chip[^>]*>[^<]*<span class="muted" role="img"/.test(html), false);
    assert.equal(/class="[^"]*(down|danger)[^"]*"[^>]*><span class="muted" role="img"/.test(html), false);
  }
});
