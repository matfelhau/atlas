// Data freshness (docs/specs/195.md): the rules, rows and demo coverage.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register, createRequire } from 'node:module';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const F = await import('../src/freshness.js');
const require = createRequire(import.meta.url);

const now = new Date(2026, 11, 18, 12, 0).getTime();
const H = 3_600_000;
const D = 24 * H;

test('freshState: no usable time is none', () => {
  for (const at of [null, undefined, NaN, 0, -1, '5', Infinity]) assert.equal(F.freshState(at, now), 'none', String(at));
});

test('freshState: slow and fast boundaries, and a future time', () => {
  const slow = (age, days = 3) => F.freshState(now - age, now, { pace: 'slow', days });
  assert.deepEqual([slow(0), slow(3 * D), slow(3 * D + 1), slow(12 * D), slow(12 * D + 1)], ['fresh', 'fresh', 'old', 'old', 'stale']);
  const fast = (age, days = 3) => F.freshState(now - age, now, { pace: 'fast', days });
  assert.deepEqual([fast(0), fast(24 * H), fast(24 * H + 1), fast(3 * D), fast(3 * D + 1)], ['fresh', 'fresh', 'old', 'old', 'stale']);
  assert.deepEqual([fast(24 * H, 1), fast(24 * H + 1, 1)], ['fresh', 'stale']);
  assert.equal(F.freshState(now + D, now), 'fresh');
  assert.equal(F.freshState(now - 5 * D, now), 'old'); // defaults: slow, 3 days
});

const full = {
  id: 'genshin', name: 'Genshin Impact', features: ['bag'], stamina: { name: 'Original Resin' }, pulls: {}, endgameRead: {},
  daily: { commissions: { name: 'Daily commissions' }, pass: { name: 'Battle Pass' } },
};
const bare = { id: 'bare', name: 'Bare' };

test('rows: each source present and absent by its gate, in table order, never pity', () => {
  const state = { scanner: { genshin: {} }, dex: { genshin: { cats: {} } } };
  const rows = F.rows(state, full, now);
  assert.deepEqual(rows.map((r) => r.id), ['stamina', 'wallet', 'builds', 'commissions', 'pass', 'dex', 'bag', 'endgame']);
  assert.ok(rows.every((r) => r.at === null && r.state === 'none' && r.seen === 'Not recorded'));
  assert.deepEqual(rows.map((r) => r.label), ['Original Resin', 'Saved pulls', 'Character builds', 'Daily commissions', 'Battle Pass', 'Collections', 'Bag', 'Endgame results']);
  assert.deepEqual(F.rows(state, bare, now), []);
  assert.deepEqual(F.rows({}, { id: 'x', stamina: { name: 'S' } }, now).map((r) => [r.id, r.state, r.seen]), [['stamina', 'none', 'Not recorded']]);
  assert.ok(rows.every((r) => r.id !== 'pity'));
});

test('rows: stored times are read, newest first where there are several', () => {
  const at = now - 2 * D;
  const older = now - 9 * D;
  const state = {
    stamina: { genshin: { value: 5, at } },
    walletLog: { genshin: [{ at: older }, { at }] },
    scanner: { genshin: {} },
    builds: { genshin: { chars: { a: { scanned: older }, b: { scanned: at }, c: {} } } },
    scanned: { genshin: { a: { at: now } } },
    dailyRead: { genshin: { commissions: { at }, pass: { at } } },
    dex: { genshin: { cats: { x: { at: older }, y: { at } } } },
    bag: { genshin: { items: { 1: { at: older }, 2: { at } } } },
    endgameLog: { genshin: { runs: [{ at }, { at: older }] } },
  };
  for (const r of F.rows(state, full, now)) assert.equal(r.at, at, r.id);
  assert.equal(F.rows(state, full, now)[0].seen, 'Last seen 16 Dec, 12:00');
});

test('builds: falls back to the scanned reads, and wallet needs a logged reading', () => {
  const state = { scanner: { genshin: {} }, scanned: { genshin: { a: { at: now - D } } }, pulls: { genshin: { wallet: { currency: 1 } } }, walletLog: { genshin: [] } };
  const byId = Object.fromEntries(F.rows(state, full, now).map((r) => [r.id, r]));
  assert.equal(byId.builds.at, now - D);
  assert.equal(byId.wallet.state, 'none');
});

test('groups: hidden games and games without rows are left out; counts add up', () => {
  const games = [full, bare, { id: 'h', name: 'H', stamina: { name: 'P' } }, { id: 'z', name: 'Z', stamina: { name: 'B' } }];
  const state = { games, shelf: { z: { status: 'dropped', at: 1 } }, stamina: { h: { value: 1, at: now - 30 * H }, genshin: { value: 1, at: now - 5 * D } }, walletLog: { genshin: [{ at: now }] } };
  const list = F.groups(state, now);
  assert.deepEqual(list.map((g) => g.game.id), ['genshin', 'h']);
  assert.deepEqual(F.counts(list), { total: 7, fresh: 1, old: 1, stale: 1, none: 4 });
  assert.deepEqual(F.counts([]), { total: 0, fresh: 0, old: 0, stale: 0, none: 0 });
  assert.deepEqual(F.groups({}, now), []);
});

test('screenHint: from the game module only', () => {
  assert.equal(F.screenHint('genshin', 'stamina'), 'Refresh: open the map in game.');
  assert.equal(F.screenHint('hsr', 'wallet'), 'Refresh: open Warp Records in game.');
  assert.equal(F.screenHint('hsr', 'endgame'), '');
  assert.equal(F.screenHint('nope', 'stamina'), '');
});

test('staleStamina: only an old stored value', () => {
  const state = (age) => ({ stamina: age === null ? {} : { genshin: { value: 1, at: now - age } } });
  assert.equal(F.staleStamina(state(H), full, now), false);
  assert.equal(F.staleStamina(state(2 * D), full, now), false);
  assert.equal(F.staleStamina(state(4 * D), full, now), true);
  assert.equal(F.staleStamina(state(null), full, now), false);
  assert.equal(F.staleStamina(state(4 * D), bare, now), false);
});

test('the demo state has all four states at the default threshold, on any date', () => {
  const demo = require('../electron/demo.cjs');
  const Builds = require('../electron/builds.cjs');
  const games = require('../electron/games/index.cjs');
  for (const t of [now, Date.UTC(2027, 1, 3, 8), Date.UTC(2027, 7, 20, 23)]) {
    const builds = Builds.builds({ demo: true }, null, {});
    const dd = demo.withDemoData({}, true, t, builds);
    const state = { games, sessions: [], settings: {}, ...dd, builds: { genshin: builds }, scanner: { genshin: {} } };
    const c = F.counts(F.groups(state, t));
    for (const k of ['fresh', 'old', 'stale', 'none']) assert.ok(c[k] > 0, `${k} at ${new Date(t).toISOString()}`);
  }
});
