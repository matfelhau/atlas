import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rosterStatus, nextUp, tally, tabList, STEPS, FRIENDSHIP_STEP } from '../src/scanRoster.js';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 18, 12);
const chars = [
  { id: 'a', name: 'Amber', rarity: 4, enka: 1 },
  { id: 'b', name: 'Bennett', rarity: 4, enka: 2 },
  { id: 'c', name: 'Citlali', rarity: 5, enka: 3 },
  { id: 'd', name: 'Diluc', rarity: 5, enka: 4 },
  { id: 'e', name: 'Eula', rarity: 5, enka: 5 },
];
const full = { attributes: true, weapon: true, artifacts: true, talents: true, cons: true, friendship: false, hand: [] };
const only = (...keys) => Object.fromEntries(keys.map((k) => [k, true]));
const b = (cover, scanned = NOW) => ({ cover, scanned });
const opts = { now: NOW, enkaOf: (c) => c.enka };

test('complete, partial and none come from cover, not from defaults', () => {
  const builds = { chars: { 1: b(full), 2: b(only('weapon')), 3: { level: 1, cons: 0, cover: {} } } };
  const rows = rosterStatus(chars, ['a', 'b', 'c', 'd'], builds, opts);
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(by.a.state, 'complete');
  assert.equal(by.b.state, 'partial');
  assert.deepEqual(by.b.missing, ['attributes', 'artifacts', 'talents', 'cons']);
  assert.equal(by.c.state, 'none', 'level 1 / cons 0 defaults are not a scan');
  assert.equal(by.d.state, 'none', 'no build at all');
});

test('rows sort partial, none, complete; partial by fewest missing, then rarity and name', () => {
  const builds = { chars: { 1: b(full), 2: b(only('weapon')), 3: b(only('weapon', 'cons', 'talents', 'artifacts')), 5: b(only('weapon')) } };
  const rows = rosterStatus(chars, ['a', 'b', 'c', 'd', 'e'], builds, opts);
  assert.deepEqual(rows.map((r) => r.id), ['c', 'e', 'b', 'd', 'a']);
});

test('manual values count as read and are listed as entered by hand', () => {
  const cover = { ...full, hand: ['cons', 'talents'] };
  const [r] = rosterStatus(chars, ['a'], { chars: { 1: b(cover) } }, opts);
  assert.equal(r.state, 'complete');
  assert.deepEqual(r.hand, ['cons', 'talents']);
});

test('friendship is ignored without withFriendship and counted with it', () => {
  const builds = { chars: { 1: b(full) } };
  assert.equal(rosterStatus(chars, ['a'], builds, opts)[0].state, 'complete');
  const [r] = rosterStatus(chars, ['a'], builds, { ...opts, withFriendship: true });
  assert.equal(r.state, 'partial');
  assert.deepEqual(r.missing, ['friendship']);
  const [ok] = rosterStatus(chars, ['a'], { chars: { 1: b({ ...full, friendship: true }) } }, { ...opts, withFriendship: true });
  assert.equal(ok.state, 'complete');
});

test('nextUp: partial with fewest missing first, then none in roster order, null when done', () => {
  const builds = { chars: { 1: b(full), 2: b(only('weapon', 'attributes')), 3: b(only('weapon', 'attributes', 'cons', 'talents')) } };
  const rows = rosterStatus(chars, ['a', 'b', 'c', 'd', 'e'], builds, opts);
  assert.deepEqual(nextUp(rows), { id: 'c', name: 'Citlali', tabs: ['Artifacts'] });
  assert.deepEqual(nextUp(rows.filter((r) => r.id !== 'c')).tabs, ['Artifacts', 'Talents', 'Constellation']);
  assert.deepEqual(nextUp(rows.filter((r) => r.state === 'none'))?.id, 'd', 'rarity 5 first, then name');
  assert.equal(nextUp(rows.filter((r) => r.state === 'complete')), null);
  assert.equal(nextUp([]), null);
});

test('friendship mode names the Profile tab', () => {
  const builds = { chars: { 1: b(full) } };
  const rows = rosterStatus(chars, ['a'], builds, { ...opts, withFriendship: true });
  assert.deepEqual(nextUp(rows), { id: 'a', name: 'Amber', tabs: ['Profile'] });
  assert.equal(FRIENDSHIP_STEP.tab, 'Profile');
  assert.equal(STEPS.length, 5);
});

test('characters that are not owned are excluded; empty owned list gives []', () => {
  const builds = { chars: { 1: b(full), 2: b(full) } };
  assert.deepEqual(rosterStatus(chars, ['b'], builds, opts).map((r) => r.id), ['b']);
  assert.deepEqual(rosterStatus(chars, [], builds, opts), []);
  assert.deepEqual(rosterStatus(chars, undefined, builds, opts), []);
});

test('demo builds give no rows, never fake statuses', () => {
  assert.deepEqual(rosterStatus(chars, ['a'], { demo: true, chars: { 1: b(full) } }, opts), []);
});

test('owned characters without builds count as owned but not scanned', () => {
  for (const builds of [undefined, null, {}]) {
    const rows = rosterStatus(chars, ['a'], builds, opts);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].state, 'none');
    assert.equal(rows[0].scanned, null);
    assert.deepEqual(rows[0].done, []);
    assert.deepEqual(tally(rows), { complete: 0, partial: 0, none: 1, total: 1 });
    assert.notEqual(nextUp(rows), null);
  }
  assert.deepEqual(rosterStatus(chars, [], undefined, opts), []);
});

test('stale after 14 days, not for a scan that never happened', () => {
  const builds = { chars: { 1: b(full, NOW - 15 * DAY), 2: b(full, NOW - 14 * DAY), 3: b(only('weapon'), null) } };
  const by = Object.fromEntries(rosterStatus(chars, ['a', 'b', 'c'], builds, opts).map((r) => [r.id, r]));
  assert.equal(by.a.stale, true);
  assert.equal(by.b.stale, false);
  assert.equal(by.c.stale, false);
  assert.equal(by.c.scanned, null);
});

test('tally and tabList', () => {
  const builds = { chars: { 1: b(full), 2: b(only('weapon')) } };
  assert.deepEqual(tally(rosterStatus(chars, ['a', 'b', 'c'], builds, opts)), { complete: 1, partial: 1, none: 1, total: 3 });
  assert.deepEqual(tally([]), { complete: 0, partial: 0, none: 0, total: 0 });
  assert.equal(tabList(['Weapon']), 'Weapon');
  assert.equal(tabList(['Weapon', 'Talents']), 'Weapon and Talents');
  assert.equal(tabList(['Attributes', 'Weapon', 'Talents']), 'Attributes, Weapon and Talents');
});

test('bondTab names the bond step; default is Profile', () => {
  const rows = rosterStatus(chars, ['a'], { chars: { 1: b({ ...full, friendship: false }) } }, { ...opts, withFriendship: true });
  assert.deepEqual(nextUp(rows), { id: 'a', name: 'Amber', tabs: ['Profile'] });
  assert.deepEqual(nextUp(rows, 'Info').tabs, ['Info']);
  assert.deepEqual(nextUp(rows, undefined).tabs, ['Profile']);
  assert.equal(FRIENDSHIP_STEP.tab, 'Profile');
  const [r] = rosterStatus(chars, ['a'], { chars: { 1: b(full) } }, { ...opts, withFriendship: true, bondTab: 'Info' });
  assert.deepEqual(r.missing, ['friendship']);
});

test('string owned ids match numeric character ids', async () => {
  const { rosterStatus } = await import('../src/scanRoster.js');
  const rows = rosterStatus([{ id: 7, name: 'Seven', enka: 7 }], ['7'], { chars: {} }, { enkaOf: (c) => c.enka });
  assert.equal(rows.length, 1);
});
