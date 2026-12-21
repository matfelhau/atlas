// Render-test for Reserve i Savings (#135): delte klasser og tekster fra docs/specs/135.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';
import { summary } from '../src/savings.js';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const page = '../../src/pages/Savings.jsx';
const now = Date.parse('2026-12-18T12:00:00Z');
const mod = { characters: [{ id: 'furina', name: 'Furina' }] };
const wallet = (pulls) => ({ wallet: { currency: pulls * 160, items: 0 }, pity: { character: 20 }, guaranteed: { character: false } });

const show = (value, settings, wishlist = ['furina']) => {
  const s = summary(genshin, value, settings, wishlist, { furina: 'Furina' }, now);
  return render(page, { game: genshin, mod, value, settings, setSettings() {}, wishlist, s }, 'Reserve');
};

test('reserve set with a wallet: shared classes, two stats and the exact summary line', async () => {
  const html = await show(wallet(120), { reserve: 90 });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'kv-row', 'muted', 'search']) assert.ok(c.has(k), `uses .${k}`);
  for (const k of ['chip', 'up', 'down', 'primary', 'btn']) assert.equal(c.has(k), false, `no .${k}`);
  assert.match(html, /<div class="w-head">Reserve<span class="w-note">You choose it<\/span><\/div>/);
  assert.match(html, /<div class="big">30<\/div><div class="label">Before your reserve<\/div>/);
  assert.match(html, /<div class="big">90<\/div><div class="label">Reserved<\/div>/);
  assert.equal((html.match(/class="stat"/g) || []).length, 2);
  assert.match(html, /120 pulls now\. 90 reserved\. 30 before you touch the reserve\./);
  assert.match(html, /Pulls to keep in reserve/);
  assert.match(html, /type="number" min="0" max="2000" value="90"/);
  assert.match(html, /If Furina is featured: \d+% with 30 pulls\./);
  assert.match(html, /Estimate if featured/);
  assert.match(html, /Character banner pity<\/span><b>20<\/b>/);
  assert.match(html, /Guarantee<\/span><b>50\/50<\/b>/);
  assert.doesNotMatch(html, /Pull or skip|verdict|Skip/i);
});

test('no reserve: .empty line and hint, the input, no .kpis', async () => {
  const html = await show(wallet(120), {});
  assert.match(html, /<div class="empty"><span>No reserve set\.<\/span><span class="muted">Enter the pulls you want to keep\. Atlas shows what is left to use\.<\/span><\/div>/);
  assert.equal(classes(html).has('kpis'), false);
  assert.doesNotMatch(html, /is featured/);
  assert.match(html, /<input/);
});

test('no wallet: Unknown with the hint, never 0, no chance row', async () => {
  const html = await show(null, { reserve: 90 });
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Before your reserve<\/div>/);
  assert.match(html, /<p class="muted">Enter your pulls on the Pulls page\.<\/p>/);
  assert.doesNotMatch(html, /is featured|pulls now|short of/);
});

test('short of the reserve: free is 0 and the plain short line shows', async () => {
  const html = await show(wallet(120), { reserve: 150 });
  assert.match(html, /<div class="big">0<\/div><div class="label">Before your reserve<\/div>/);
  assert.match(html, /You are 30 pulls short of your reserve\./);
  assert.match(html, /If Furina is featured: 0% with 0 pulls\./);
  assert.equal(classes(html).has('chip'), false);
});

test('unknown guarantee: both cases, guarantee row Unknown, pity row Unknown without stored pity', async () => {
  const html = await show({ wallet: { currency: 120 * 160, items: 0 } }, { reserve: 90 });
  assert.match(html, /Guarantee unknown\. If Furina is featured and guaranteed: [^.]+% with 30 pulls\. If Furina is featured and 50\/50: [^.]+% with 30 pulls\./);
  assert.match(html, /Guarantee<\/span><b>Unknown<\/b>/);
  assert.match(html, /pity<\/span><b>Unknown<\/b>/);
  assert.equal((html.match(/class="kv-row"/g) || []).length, 3);
});

test('no wishlist character: the hint line instead of the chance', async () => {
  const html = await show(wallet(120), { reserve: 90 }, []);
  assert.match(html, /Add a character to your wishlist to see the chance\./);
  assert.doesNotMatch(html, /is featured/);
});

// Codex: demo mode on, the user enters a personal wallet of 120 pulls. The live state must drop the demo reserve (10)
// at once, so Savings shows 120 free pulls and computes odds on 120, not 110.
test('personal wallet entered over the demo reserve: Savings page counts 120, no reserve, odds on 120', async () => {
  const { applyPulls, savingsAfterPulls, dropDemoReserve } = await import('../src/savings.js').then(async (m) => ({ ...m, ...(await import('../src/pulls.js')) }));
  const games = [genshin];
  const demoState = { pulls: {}, savings: { genshin: { reserve: 10, demoReserve: true } } };
  // Before the edit the demo reserve is live: 110 free.
  assert.match(await show(null, demoState.savings.genshin), /Unknown/);
  const value = wallet(120);
  const pulls = applyPulls(demoState.pulls, games, 'genshin', value);
  const savings = savingsAfterPulls(demoState.savings, pulls, 'genshin');
  assert.equal(savings.genshin, undefined, 'marked demo reserve is gone from live state');
  assert.deepEqual(dropDemoReserve({ genshin: { reserve: 10, demoReserve: true, welkin: true } }, 'genshin'), { genshin: { welkin: true } });
  assert.deepEqual(dropDemoReserve({ genshin: { reserve: 10 } }, 'genshin'), { genshin: { reserve: 10 } }, 'unmarked 10 is the user\'s own');
  const s = summary(genshin, pulls.genshin, savings.genshin, ['furina'], { furina: 'Furina' }, now);
  assert.equal(s.have, 120);
  assert.equal(s.reserve.set, false);
  const html = await render(page, { game: genshin, mod, value: pulls.genshin, settings: savings.genshin || {}, setSettings() {}, wishlist: ['furina'], walletLog: [], now }, 'default');
  assert.match(html, /No reserve set\./);
  assert.doesNotMatch(html, /10 reserved|110/);
  assert.match(html, /120/);
  // Odds from the Reserve widget with the reserve cleared use all 120.
  const odds = await show(pulls.genshin, savings.genshin || {});
  assert.doesNotMatch(odds, /with 110 pulls/);
});

test('a personal reserve of 10 and other games survive a pulls edit', async () => {
  const { savingsAfterPulls } = await import('../src/savings.js');
  const saved = { genshin: { reserve: 10 }, hsr: { reserve: 10, demoReserve: true } };
  assert.equal(savingsAfterPulls(saved, { genshin: wallet(5) }, 'genshin'), saved);
  assert.equal(savingsAfterPulls(saved, {}, 'hsr'), saved, 'no personal pulls entry: unchanged');
});

// Codex: demo on, personal wallet 120 and reserve 90, no personal wishlist. The demo wishlist (Neuvillette) must not feed
// the personal estimate: the widget shows the no-target hint, no chance row.
test('personal wallet and reserve with only the demo wishlist: no-target state, no odds for the demo character', async () => {
  const neu = { characters: [{ id: 'neuvillette', name: 'Neuvillette' }, { id: 'mavuika', name: 'Mavuika' }] };
  const props = { game: genshin, mod: neu, value: wallet(120), settings: { reserve: 90 }, setSettings() {}, wishlist: ['neuvillette', 'mavuika'], walletLog: [], now };
  const html = await render(page, { ...props, wishlistDemo: true, demoPulls: false }, 'default');
  assert.match(html, /30 before you touch the reserve\./);
  assert.match(html, /Add a character to your wishlist to see the chance\./);
  assert.doesNotMatch(html.split('Saving for')[0], /Neuvillette|is featured/);
  // Without the flag (the user's own wishlist) the same props do show the odds.
  const own = await render(page, { ...props, wishlistDemo: false }, 'default');
  assert.match(own.split('Saving for')[0], /If Neuvillette is featured/);
});

// Codex (PR 281): a personal wishlist next to the demo wallet. Home shows Unknown (crossGame), so Savings must too: no pulls
// count, no odds and no guarantee taken from the sample wallet. Both pages go through the same walletForView.
test('personal wishlist with the demo wallet: Savings and Home both say Unknown, no odds from the sample pulls', async () => {
  const { crossGame, walletForView } = await import('../src/savings.js');
  const demo = require('../electron/demo.cjs');
  const data = { wishlist: { genshin: ['furina'] }, pulls: {}, walletLog: {} };
  const src = demo.savingsSources(data, true, now);
  assert.deepEqual(src.pullsDemo, ['genshin', 'hsr']);
  assert.deepEqual(src.wishlistDemo, ['hsr']);
  const sample = src.pulls.genshin;
  assert.ok(sample?.wallet, 'the sample wallet exists');
  const st = { games: [genshin], sessions: [], pulls: src.pulls, wishlist: src.wishlist, wishlistDemo: src.wishlistDemo, pullsDemo: src.pullsDemo, walletLogDemo: src.walletLogDemo, walletLog: {} };
  const [home] = crossGame(st, { genshin: { ...mod, features: ['savings'] } }, now);
  assert.equal(home.have, null);
  assert.equal(walletForView(sample, true, ['furina'], false), undefined);
  const props = { game: genshin, mod, value: sample, settings: { reserve: 10 }, setSettings() {}, wishlist: ['furina'], wishlistDemo: false, demoPulls: true, walletLog: [], now };
  const html = await render(page, props, 'default');
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Pulls now<\/div>/);
  assert.doesNotMatch(html, /% chance/);
  assert.doesNotMatch(html, /Guaranteed/);
  assert.match(html, /Enter your pulls on the Pulls page\./);
  // The sample wallet with the sample wishlist is still the sample page.
  const both = await render(page, { ...props, wishlistDemo: true }, 'default');
  assert.doesNotMatch(both, /<span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Pulls now/);
});

// Codex (PR 281, c974dbdc) + spec 135: pity and guarantee are their own facts. They show with a reserve even when no character
// is picked, and never depend on the chance calculation. The rows use the game's own split.
test('empty wishlist with known pity and guarantee: pity and guarantee rows without a chance row', async () => {
  const html = await show(wallet(120), { reserve: 90 }, []);
  assert.match(html, /Add a character to your wishlist to see the chance\./);
  assert.doesNotMatch(html, /is featured|% with/);
  assert.match(html, /Character banner pity<\/span><b>20<\/b>/);
  assert.match(html, /Guarantee<\/span><b>50\/50<\/b>/);
  assert.equal((html.match(/class="kv-row"/g) || []).length, 2);
  const guaranteed = await show({ ...wallet(120), guaranteed: { character: true } }, { reserve: 90 }, []);
  assert.match(guaranteed, /Guarantee<\/span><b>Guaranteed<\/b>/);
});

test('empty wishlist without stored pity or guarantee flag: both rows read Unknown, never 0', async () => {
  const html = await show({ wallet: { currency: 120 * 160, items: 0 } }, { reserve: 90 }, []);
  assert.match(html, /pity<\/span><b>Unknown<\/b>/);
  assert.match(html, /Guarantee<\/span><b>Unknown<\/b>/);
  assert.doesNotMatch(html, /<b>0<\/b>/);
});

test('no wallet but known pity: the rows still show, the free pulls read Unknown', async () => {
  const html = await show({ pity: { character: 33 }, guaranteed: { character: true } }, { reserve: 90 }, []);
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Before your reserve/);
  assert.match(html, /Character banner pity<\/span><b>33<\/b>/);
  assert.match(html, /Guarantee<\/span><b>Guaranteed<\/b>/);
});

test('no reserve: no pity or guarantee rows (the empty state shows no numbers)', async () => {
  const html = await show(wallet(120), {}, []);
  assert.doesNotMatch(html, /kv-row/);
});

test('sample wallet with a personal reserve: pity and guarantee are not taken from the sample', async () => {
  const demo = require('../electron/demo.cjs').pulls();
  const s = summary(genshin, demo, { reserve: 15 }, [], {}, now, undefined, [], true);
  const html = await render(page, { game: genshin, mod, value: demo, settings: { reserve: 15 }, setSettings() {}, wishlist: [], s }, 'Reserve');
  assert.match(html, /pity<\/span><b>Unknown<\/b>/);
  assert.match(html, /Guarantee<\/span><b>Unknown<\/b>/);
  assert.doesNotMatch(html, /<b>47<\/b>/);
});
