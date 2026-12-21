import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONS, PAGE_ICONS, INSIGHTS_ICONS, SETTINGS_ICONS, FALLBACK, iconFor, iconPath } from '../src/menuIcons.js';
import { GENRES, templateFor, menuFor, pick, resolve } from '../src/workspace.js';
import { INSIGHTS_VIEWS, insightsMenu } from '../src/nav.js';

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const names = (menu) => menu.flatMap((s) => s.items.map((i) => i.icon));

test('every shipped page key and Insights view has an icon', () => {
  for (const genre of GENRES) for (const s of templateFor({ genre })) for (const p of s.pages) assert.ok(own(PAGE_ICONS, p.key), `${genre}:${p.key}`);
  for (const [k] of INSIGHTS_VIEWS) assert.ok(own(INSIGHTS_ICONS, k), k);
  for (const n of [...Object.values(PAGE_ICONS), ...Object.values(INSIGHTS_ICONS), ...Object.values(SETTINGS_ICONS)]) assert.ok(own(ICONS, n), n);
});

test('ICONS has 31 path strings with only path commands', () => {
  assert.equal(Object.keys(ICONS).length, 31);
  for (const d of Object.values(ICONS)) {
    assert.equal(typeof d, 'string');
    assert.match(d, /^M[MmLlHhVvCcAaZz0-9 .\-]*$/);
  }
});

test('iconFor and iconPath fall back', () => {
  assert.equal(iconFor('pulls'), 'star');
  assert.equal(iconFor('pulls', INSIGHTS_ICONS), 'star');
  assert.equal(iconFor('report', INSIGHTS_ICONS), 'bars');
  for (const k of ['nope', undefined, 'constructor']) assert.equal(iconFor(k), FALLBACK);
  assert.equal(iconPath('star'), ICONS.star);
  for (const k of ['nope', undefined, 'toString']) assert.equal(iconPath(k), ICONS.page);
});

test('menuFor gives every item its icon, never repeated in one menu', () => {
  const all = ['characters', 'teams', 'gear', 'rolls', 'codex', 'scanner', 'pulls', 'banners', 'savings', 'odds', 'plan', 'prep', 'goals', 'bag', 'waste', 'endgame', 'mode-runs', 'achievements', 'exploration', 'records', 'realm', 'cooldowns', 'versions', 'journal', 'gallery', 'season-board', 'homes', 'collections'];
  for (const genre of GENRES) {
    const menu = menuFor({ id: 'g', genre, pulls: {}, modeRuns: { label: 'Runs' } }, all);
    const items = menu.flatMap((s) => s.items);
    assert.ok(items.length >= 3);
    for (const it of items) assert.equal(it.icon, iconFor(it.key));
    assert.equal(new Set(names(menu)).size, items.length);
  }
});

test('an external item has an icon', () => {
  const menu = menuFor({ id: 'g', genre: 'gacha' }, ['characters']);
  const ext = templateFor({ genre: 'gacha' }).flatMap((s) => s.pages).find((p) => p.href);
  if (ext) assert.ok(menu.flatMap((s) => s.items).find((i) => i.key === ext.key).icon);
});

test('insightsMenu items have unique icons', () => {
  const menu = insightsMenu();
  assert.equal(names(menu).length, 9);
  assert.ok(names(menu).every((n) => own(ICONS, n)));
  assert.equal(new Set(names(menu)).size, 9);
});

test('pick keeps the sub-page address selected', () => {
  const g = { id: 'genshin', genre: 'gacha', pulls: {} };
  const menu = menuFor(g, ['pulls', 'banners', 'savings', 'pity']);
  const hit = pick(menu, resolve(['pulls', 'savings'], g));
  assert.equal(hit.item.key, 'pulls');
  assert.equal(hit.view, 'savings');
  const hsr = { id: 'hsr', genre: 'gacha', pulls: {} };
  const noSav = menuFor(hsr, ['pulls', 'pity']);
  assert.equal(pick(noSav, resolve(['pulls', 'savings'], hsr)).view, 'pity');
});
