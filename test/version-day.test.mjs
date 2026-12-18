import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { versionDayState, forYou, planChanges, doFirstFor, withDismissed, DAYS } from '../src/versionDay.js';
import { versionOf } from '../src/updateDay.js';

const require = createRequire(import.meta.url);
const settings = require('../electron/settings.cjs');
const T = (iso) => Date.parse(iso);
const game = {
  id: 'genshin', pulls: { rate: 160 },
  patches: { open: '11:00 UTC+8', known: [['7.3', '2026-12-16'], ['7.4', '2027-01-05', { maintenance: { start: '06:00', end: '11:00', confirmed: true }, compensation: 600 }], ['7.5', '2027-02-16']] },
};

test('the block is live from the end of maintenance until three days into the version', () => {
  assert.equal(versionDayState(game, T('2027-01-05T02:00:00Z')), null, 'still in maintenance (ends 03:00 UTC)');
  const d0 = versionDayState(game, T('2027-01-05T03:00:00Z'));
  assert.deepEqual([d0.version, d0.daysIn, d0.estimated, d0.maintenanceEnd], ['7.4', 0, false, T('2027-01-05T03:00:00Z')]);
  assert.equal(versionDayState(game, T('2027-01-07T15:59:00Z')).daysIn, 2);
  assert.equal(versionDayState(game, T('2027-01-07T16:00:00Z')), null, `gone after ${DAYS} server days`);
  assert.equal(versionDayState(game, T('2027-01-04T12:00:00Z')), null, 'the day before');
  assert.equal(versionDayState(game, T('2027-01-20T12:00:00Z')), null, 'mid-version');
});

test('an unconfirmed maintenance end is estimated, and games with no versions never show the block', () => {
  const d = versionDayState(game, T('2026-12-16T03:30:00Z'));
  assert.deepEqual([d.version, d.estimated, d.maintenanceEnd], ['7.3', true, T('2026-12-16T03:00:00Z')]);
  assert.equal(versionDayState({ id: 'x' }, T('2026-12-16T03:30:00Z')), null);
  assert.equal(versionDayState({ id: 'x', patches: { known: [] } }, T('2026-12-16T03:30:00Z')), null);
});

test('a dismissed version stays hidden and the next version shows again', () => {
  const now = T('2027-01-05T04:00:00Z');
  assert.equal(versionDayState(game, now, '7.4'), null);
  assert.equal(versionDayState(game, T('2027-02-16T04:00:00Z'), '7.4').version, '7.5');
  const d = {};
  const next = withDismissed(undefined, 'genshin', '7.4');
  assert.deepEqual(next, { genshin: '7.4' });
  assert.equal(settings.write(d, 'dismissedVersion', next), true);
  assert.deepEqual(settings.read(JSON.parse(JSON.stringify(d))).dismissedVersion, { genshin: '7.4' }, 'survives a restart');
  for (const bad of [{ genshin: 'v7' }, { genshin: 7.4 }, { '': '7.4' }, [], null]) assert.equal(settings.write(d, 'dismissedVersion', bad), false);
  assert.equal(withDismissed({}, 'genshin', '7.4.1'), null);
});

test('Do first gives the first open checklist step, the next one when ticked, and null when all are done', () => {
  assert.equal(doFirstFor(game, '7.4', {}).id, 'download');
  assert.equal(doFirstFor(game, '7.4', { '7.4': { download: true } }).id, 'compensation');
  const all = { download: true, compensation: true, 'event-primos': true, 'scan-roster': true };
  assert.equal(doFirstFor(game, '7.4', { '7.4': all }), null);
  assert.equal(doFirstFor(game, '9.9', {}), null);
});

const banners = [
  { version: '7.3', start: T('2026-12-16T03:00:00Z'), end: T('2027-01-05T03:00:00Z'), featured: ['furina'], featuredRare: [] },
  { version: '7.4', start: T('2027-01-05T03:00:00Z'), end: T('2027-01-26T03:00:00Z'), featured: ['lan_yan', 'furina'], featuredRare: ['bennett'] },
];

test('what is new for you matches only the wishlist and the roster, and works with an empty roster', () => {
  const out = forYou('7.4', banners, {}, ['bennett'], ['lan-yan', 'furina'], { 'lan-yan': 'Lan Yan' });
  assert.deepEqual(out.map((o) => [o.charId, o.kind, o.chip, o.label]), [
    ['lan-yan', 'new', 'Wishlist', 'Lan Yan'],
    ['furina', 'rerun', 'Wishlist', 'furina'],
    ['bennett', 'new', 'Owned', 'bennett'],
  ]);
  assert.deepEqual(forYou('7.4', banners, {}, [], []), [], 'empty roster and wishlist: only the version line and Do first');
  assert.equal(forYou('7.4', banners, { bennett: { end: 1 } }, ['bennett'], [])[0].kind, 'rerun', 'an earlier run outside the list counts');
  assert.deepEqual(forYou(null, banners, {}, ['bennett'], []), []);
  assert.deepEqual(forYou('7.4', null, null, null, null), []);
});

test('plan changes come from real data only and never use "+"', () => {
  const v = versionOf(game, '7.4', 'primos');
  assert.deepEqual(planChanges(v, 160), [{ title: 'Maintenance compensation', sub: '600 primos', chip: '3 more pulls' }]);
  assert.deepEqual(planChanges(versionOf(game, '7.3', 'primos'), 160), [], 'no compensation known');
  assert.deepEqual(planChanges(null, 160), []);
  assert.equal(planChanges(v, 160).some((c) => c.chip.includes('+')), false);
});

test('focusPending focuses the stored row once and clears the key', async () => {
  const { focusPending, FOCUS_KEY, rowId } = await import('../src/updateDay.js');
  const mem = new Map([[FOCUS_KEY, 'compensation']]);
  const store = { getItem: (k) => mem.get(k) ?? null, removeItem: (k) => mem.delete(k) };
  const calls = [];
  const el = { scrollIntoView: (o) => calls.push(['scroll', o.block]), focus: () => calls.push(['focus']) };
  const doc = { getElementById: (id) => (id === rowId('compensation') ? el : null) };
  assert.equal(focusPending(store, doc), true);
  assert.deepEqual(calls, [['scroll', 'center'], ['focus']]);
  assert.equal(mem.has(FOCUS_KEY), false);
  assert.equal(focusPending(store, doc), false, 'nothing pending the second time');
  mem.set(FOCUS_KEY, 'gone');
  assert.equal(focusPending(store, doc), false, 'unknown row');
  assert.equal(mem.has(FOCUS_KEY), false);
});
