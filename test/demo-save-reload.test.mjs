// Codex on #281: in demo mode the window must show the same savings and pulls right after a save as after a reload.
// "Reload" = main's save path (electron/demo.cjs strip + apply) and then the demo merge (withDemoData) again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { savingsAfterSave, savingsAfterPulls } from '../src/savings.js';
import { pullsAfterSave } from '../src/pulls.js';

const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const { applySavings } = require('../electron/savings.cjs');
const { applyPulls } = require('../electron/pulls.cjs');
const games = require('../electron/games/index.cjs');
const NOW = new Date(2026, 11, 19, 12).getTime();

// What main stores and what a reload then shows, from an empty store.
const shown = (data) => {
  const dd = demo.withDemoData(data, true, NOW);
  return { savings: dd.savings || data.savings || {}, pulls: dd.pulls || data.pulls || {}, pullsDemo: Object.keys(dd.pulls || {}).filter((id) => dd.pulls[id] !== data.pulls?.[id]) };
};
const mainSaveSavings = (data, value) => ({ ...data, savings: applySavings(data.savings, games, 'genshin', demo.stripDemoSavings(value)) });
const mainSavePulls = (data, value) => ({ ...data, pulls: applyPulls(data.pulls, games, 'genshin', demo.stripDemoPulls(value, data.pulls?.genshin, 'genshin', true) || {}) });

test('editing Extra from 1 to 12 on the demo reserve: the reserve is gone at once, as after reload', () => {
  const before = shown({});
  assert.equal(before.savings.genshin.demoReserve, true, 'the demo shows its reserve');
  const value = { ...before.savings.genshin, extra: 12 };
  const live = savingsAfterSave(before.savings, games, 'genshin', value);
  const reload = shown(mainSaveSavings({}, value)).savings;
  assert.deepEqual(live.genshin, reload.genshin);
  assert.equal(live.genshin.reserve, undefined);
  assert.equal(live.genshin.extra, 12);
});

test('a reserve the user typed is kept the same live and after reload', () => {
  const before = shown({});
  const value = { ...before.savings.genshin, reserve: 90, demoReserve: false };
  const live = savingsAfterSave(before.savings, games, 'genshin', value);
  assert.equal(live.genshin.reserve, 90);
  assert.deepEqual(live.genshin, shown(mainSaveSavings({}, value)).savings.genshin);
});

test('wallet 120 over demo pulls: demo pity and guarantee are dropped live, as after reload', () => {
  const before = shown({});
  assert.deepEqual(before.pullsDemo, ['genshin', 'hsr']);
  const value = { ...before.pulls.genshin, wallet: { currency: 120 } };
  const live = pullsAfterSave(before.pulls, games, 'genshin', value, true);
  const stored = mainSavePulls({}, value);
  const reload = shown(stored);
  assert.deepEqual(live.genshin, reload.pulls.genshin);
  assert.deepEqual(reload.pullsDemo, ['hsr'], 'a reload shows the personal row');
  assert.equal(live.genshin.guaranteed?.character, undefined, 'no demo guarantee survives');
  // Then reserve 90: savings also match, so the odds read the same pulls state before and after reload.
  const savings = savingsAfterPulls(before.savings, live, 'genshin');
  const withReserve = savingsAfterSave(savings, games, 'genshin', { ...(savings.genshin || {}), reserve: 90 });
  const afterReserve = shown(mainSaveSavings(stored, { ...(savings.genshin || {}), reserve: 90 }));
  assert.deepEqual(withReserve.genshin, afterReserve.savings.genshin);
  assert.deepEqual(live.genshin, afterReserve.pulls.genshin);
});

test('without demo on screen, pulls are saved as typed', () => {
  const pulls = { genshin: { wallet: { currency: 300 } } };
  const value = { wallet: { currency: 480 }, pity: { character: 12 } };
  assert.deepEqual(pullsAfterSave(pulls, games, 'genshin', value, false), applyPulls(pulls, games, 'genshin', value));
});

// Codex on #281 (6dbe32f): a personal reserve over the demo wallet must read Unknown, never demo wallet math, live and after reload.
test('personal reserve of 15 without a personal wallet: Unknown and no chance, live and after reload', async () => {
  const { summary } = await import('../src/savings.js');
  const { render } = await import('./helpers/render.mjs');
  const genshin = games.find((g) => g.id === 'genshin');
  const mod = { characters: [{ id: 'furina', name: 'Furina' }] };
  const view = async ({ savings, pulls, pullsDemo }) => {
    const demoPulls = pullsDemo.includes('genshin');
    const s = summary(genshin, pulls.genshin, savings.genshin, ['furina'], { furina: 'Furina' }, NOW, undefined, [], demoPulls);
    const html = await render('../../src/pages/Savings.jsx', { game: genshin, mod, value: pulls.genshin, settings: savings.genshin, setSettings() {}, wishlist: ['furina'], s, demoPulls }, 'Reserve');
    return { s, html };
  };
  const before = shown({});
  const value = { reserve: 15 };
  const live = { ...before, savings: savingsAfterSave(before.savings, games, 'genshin', value) };
  const reload = shown(mainSaveSavings({}, value));
  for (const st of [live, reload]) {
    assert.deepEqual(st.pullsDemo, ['genshin', 'hsr'], 'the wallet on screen is the demo one');
    assert.equal(st.savings.genshin.reserve, 15);
    const { s, html } = await view(st);
    assert.equal(s.reserve.free, null);
    assert.equal(s.reserve.short, null);
    assert.equal(s.reserveByPatch, null);
    assert.match(html, /<span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Before your reserve/);
    assert.doesNotMatch(html, /\b9\b|24 pulls now|is featured|Guaranteed|50\/50|<b>47<\/b>/);
    assert.match(html, /Guarantee<\/span><b>Unknown<\/b>/); // the row is there, with no sample value
  }
  // The demo reserve with the demo wallet still reads 14, as the spec says.
  const demoView = await view(before);
  assert.equal(demoView.s.reserve.free, 14);
});

// Codex on #475: demo isolation per field and per entry (HSR sample: wallet 16000 / 0, a Himeko log entry, pity 10 / 23).
// typed (namespaced: 'wallet.items', 'pity.<id>', 'guaranteed.<id>', 'log') is the separate trailing argument, never part of the value.
// Codex on #512: the wallet is stripped per field. Only what the player typed becomes real; the other demo fields
// stay demo (stripped from pulls and walletLog), live and after reload.
const mainSaveHsr = (value, typed) => {
  const saved = demo.savePulls({}, games, 'hsr', value, true, NOW, typed);
  return { pulls: saved.pulls, walletLog: saved.walletLog };
};
const reloadHsr = (stored) => demo.withDemoData(stored, true, NOW);

test('HSR: editing only tickets keeps the 16,000 demo currency out of pulls and walletLog', () => {
  const before = shown({});
  const value = { ...before.pulls.hsr, wallet: { currency: 16000, items: 1 } };
  const stored = mainSaveHsr(value, ['wallet.items']);
  assert.deepEqual(stored.pulls.hsr.wallet, { items: 1 });
  assert.deepEqual(stored.walletLog.hsr.map((r) => [r.currency, r.items]), [[0, 1]]);
  const live = pullsAfterSave(before.pulls, games, 'hsr', value, true, ['wallet.items']);
  assert.deepEqual(live.hsr.wallet, { items: 1 });
  assert.deepEqual(live.hsr, reloadHsr(stored).pulls.hsr);
  assert.equal(stored.pulls.hsr.guaranteed, undefined, 'the demo guarantee is stripped too');
});

test('HSR: editing only currency strips the demo tickets', () => {
  const before = shown({});
  const value = { ...before.pulls.hsr, wallet: { currency: 320, items: 0 } };
  const stored = mainSaveHsr(value, ['wallet.currency']);
  assert.deepEqual(stored.pulls.hsr.wallet, { currency: 320 });
  assert.deepEqual(stored.walletLog.hsr.map((r) => [r.currency, r.items]), [[320, 0]]);
  const live = pullsAfterSave(before.pulls, games, 'hsr', value, true, ['wallet.currency']);
  assert.deepEqual(live.hsr, reloadHsr(stored).pulls.hsr);
});

test('a typed field equal to its demo value is the player\'s own value', () => {
  const value = { wallet: { currency: 16000, items: 0 } };
  assert.deepEqual(mainSaveHsr(value, ['wallet.currency']).pulls.hsr.wallet, { currency: 16000 });
});

test('without a typed list, wallet fields equal to demo are stripped per field', () => {
  assert.deepEqual(demo.stripDemoPulls({ wallet: { currency: 16000, items: 1 } }, undefined, 'hsr', true), { wallet: { items: 1 } });
});

test('changing only items on the demo wallet does not persist the demo currency 16000, screen and restart agree', () => {
  const before = demo.withDemoData({}, true, NOW).pulls;
  assert.equal(before.hsr.wallet.currency, 16000);
  const value = { ...before.hsr, wallet: { currency: 16000, items: 7 } };
  const live = pullsAfterSave(before, games, 'hsr', value, true, ['wallet.items']);
  const stored = mainSaveHsr(value, ['wallet.items']);
  assert.deepEqual(stored.pulls.hsr.wallet, { items: 7 });
  assert.deepEqual(live.hsr, stored.pulls.hsr);
  assert.equal(reloadHsr(stored).pulls.hsr.wallet.currency, undefined, 'currency stays unknown after restart');
});

test('a personal pull over the demo row never persists the demo Himeko or demo pity', () => {
  const before = demo.withDemoData({}, true, NOW).pulls;
  const entry = { name: 'Seele', pity: 30, date: '2026-12-01', banner: 'character', won5050: true };
  const value = { ...before.hsr, pity: { ...before.hsr.pity, character: 0 }, log: [...before.hsr.log, entry] };
  const live = pullsAfterSave(before, games, 'hsr', value, true, ['log']);
  const stored = mainSaveHsr(value, ['log']);
  assert.deepEqual(stored.pulls.hsr.log, [entry]);
  assert.equal(JSON.stringify(stored).includes('Himeko'), false);
  assert.deepEqual(live.hsr, stored.pulls.hsr);
  assert.equal(stored.pulls.hsr.pity?.weapon, undefined, 'unknown pity stays unknown');
  assert.equal(reloadHsr(stored).pulls.hsr.log.length, 1);
});

test('a value the player typed that equals the sample is kept, an untouched one is not', () => {
  const before = demo.withDemoData({}, true, NOW).pulls;
  const typedSame = mainSaveHsr(before.hsr, ['wallet.currency', 'pity.character']);
  assert.deepEqual(typedSame.pulls.hsr, { wallet: { currency: 16000 }, pity: { character: 10 } });
  assert.deepEqual(mainSaveHsr(before.hsr, []).pulls, {});
  // A log entry typed to equal Himeko is the new last entry and is kept.
  const himeko = before.hsr.log[0];
  const stored = mainSaveHsr({ ...before.hsr, log: [himeko, himeko] }, ['log']);
  assert.deepEqual(stored.pulls.hsr.log, [himeko]);
});

// Codex on #475: a lost Light Cone 50/50 logged over the demo row (demo guaranteed.weapon is also true) keeps the guarantee after restart.
test('a lost Light Cone pull over the demo row keeps the player\'s own guarantee, screen and restart agree', async () => {
  const { addPull, typedForLog } = await import('../src/pulls.js');
  const { guaranteeKnown } = await import('../src/odds.js');
  const hsr = games.find((g) => g.id === 'hsr');
  const before = demo.withDemoData({}, true, NOW).pulls;
  assert.equal(before.hsr.guaranteed.weapon, true, 'the sample already says guaranteed');
  const entry = { name: 'Cone', pity: 40, date: '2026-12-01', banner: 'weapon', won5050: false };
  const next = addPull(before.hsr, entry, hsr.pulls);
  assert.deepEqual(typedForLog(next, entry), ['log', 'guaranteed.weapon']);
  const typed = typedForLog(next, entry);
  const live = pullsAfterSave(before, games, 'hsr', next, true, typed);
  const stored = mainSaveHsr(next, typed);
  assert.equal(stored.pulls.hsr.guaranteed.weapon, true);
  assert.deepEqual(live.hsr, stored.pulls.hsr);
  const reloaded = reloadHsr(stored).pulls.hsr;
  assert.equal(reloaded.guaranteed.weapon, true, 'still guaranteed after restart');
  assert.equal(guaranteeKnown(reloaded, 'weapon', hsr.pulls.rates?.weapon), true);
  // Without the typed guarantee (the old AddForm) the flag was stripped, which is the bug.
  const old = mainSaveHsr(next, ['log']);
  assert.equal(old.pulls.hsr.guaranteed?.weapon, undefined);
});

test('typedForLog: a won 50/50 or an unknown result that clears the guarantee types only the log', async () => {
  const { addPull, typedForLog } = await import('../src/pulls.js');
  const hsr = games.find((g) => g.id === 'hsr');
  const before = demo.withDemoData({}, true, NOW).pulls.hsr;
  const won = { name: 'Cone', pity: 40, date: '2026-12-01', banner: 'weapon', won5050: true };
  assert.deepEqual(typedForLog(addPull(before, won, hsr.pulls), won), ['log']);
});
