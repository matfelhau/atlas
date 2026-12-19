// Busy day (spec 144): pure logic. Times are fixed clock times; minutes only from Session plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOn, minutesFor, busyDay, totalText, actionLabel } from '../src/busyDay.js';

const H = 3600e3;
const reset = { hour: 4, utcOffset: 1 };
const genshin = {
  id: 'genshin',
  checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }], weekly: [{ id: 'bosses', label: 'Weekly bosses', day: 1 }] },
  stamina: { name: 'Original Resin', max: 200, minutes: 8, checklist: 'resin' },
  checkin: { name: 'HoYoLAB check-in', url: 'https://example.com', reset: { hour: 0, utcOffset: 8 } },
};
const hsr = { id: 'hsr', checklist: { reset, daily: [{ id: 'train', label: 'Daily training' }] } };
const bare = { id: 'bare' };
// Thursday 17 December 2026, 19:40 Europe time. Daily reset at 04:00 (UTC+1) is 8h20 away.
const NOW = Date.UTC(2026, 11, 17, 18, 40);
const mods = { genshin: { events: { currency: 'primogems' } }, hsr: {} };
const st = (o = {}) => ({ games: [genshin, hsr], checklist: {}, stamina: {}, events: {}, eventFeed: {}, checkin: {}, sessionPlan: {}, ...o });
const kinds = (d) => d.rows.map((r) => `${r.game}:${r.kind}`);

test('isOn: same local day only', () => {
  const t = new Date(2026, 11, 17, 12).getTime();
  assert.equal(isOn('2026-12-17', t), true);
  assert.equal(isOn('', t), false);
  assert.equal(isOn('2026-12-16', t), false);
  assert.equal(isOn(undefined, t), false);
  assert.equal(isOn('2026-12-17', new Date(2026, 11, 17, 23, 59).getTime()), true);
  assert.equal(isOn('2026-12-17', new Date(2026, 11, 18, 0, 0).getTime()), false);
});

test('daily not done gives a row, done gives none', () => {
  const d = busyDay(st({ games: [hsr] }), mods, NOW);
  assert.deepEqual(kinds(d), ['hsr:daily']);
  assert.match(d.rows[0].reason, /^Resets \d\d:\d\d$/);
  assert.deepEqual(d.rows[0].act, { type: 'check', gameId: 'hsr', itemId: 'train' });
});

test('stamina link: caps before reset is a stamina row, after reset is optional, overflow is a row, no entry is a daily row', () => {
  const done = { genshin: { daily: { commissions: true } } };
  // 160 of 200, 8 min per point: full in 5h20, before the reset in 8h20.
  const early = busyDay(st({ games: [genshin], stamina: { genshin: { value: 160, at: NOW } } }), mods, NOW);
  assert.ok(early.rows.some((r) => r.kind === 'stamina' && /^Full at /.test(r.reason)));
  // 10 of 200: full in 25h20, after the reset.
  const late = busyDay(st({ games: [genshin], stamina: { genshin: { value: 10, at: NOW } } }), mods, NOW);
  assert.equal(late.rows.some((r) => r.title === 'Spend resin'), false);
  assert.ok(late.optional >= 1);
  const base = busyDay(st({ games: [genshin] }), mods, NOW);
  assert.equal(late.optional, base.optional + 1);
  const over = busyDay(st({ games: [genshin], stamina: { genshin: { value: 200, at: NOW - 2 * H } } }), mods, NOW);
  const row = over.rows.find((r) => r.title === 'Spend resin');
  assert.equal(row.kind, 'stamina');
  assert.match(row.reason, /^Overflowing since /);
  assert.equal(base.rows.find((r) => r.title === 'Spend resin').kind, 'daily');
  assert.equal(done.genshin.daily.commissions, true);
});

test('weekly: reset within 24 h is a row, later is optional', () => {
  // Weekly reset is Monday 04:00 UTC+1 = 03:00 UTC.
  const soon = Date.UTC(2026, 11, 21, 3) - 23 * H;
  const far = Date.UTC(2026, 11, 21, 3) - 25 * H;
  const a = busyDay(st({ games: [genshin] }), mods, soon);
  const b = busyDay(st({ games: [genshin] }), mods, far);
  const w = a.rows.find((r) => r.kind === 'weekly');
  assert.ok(w);
  assert.match(w.reason, /^Weekly resets Mon 0\d:00$/);
  assert.equal(b.rows.some((r) => r.kind === 'weekly'), false);
  assert.equal(b.optional, a.optional + 1);
});

test('event: known reward ending within 24 h gives a row, otherwise none', () => {
  const manual = (end, extra = {}) => st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: { manual: [{ id: 'm1', name: 'Test run', end, reward: 420 }], ...extra } } });
  const row = busyDay(manual(NOW + 20 * H), mods, NOW).rows.find((r) => r.kind === 'event');
  assert.ok(row);
  assert.equal(row.title, 'Claim Test run');
  assert.match(row.reason, /^Ends \w{3} \d\d:\d\d · 420 primogems$/);
  assert.equal(row.minutes, null);
  assert.deepEqual(row.act, { type: 'claim', gameId: 'genshin', eventId: 'm1' });
  const later = busyDay(manual(NOW + 30 * H), mods, NOW);
  assert.equal(later.rows.some((r) => r.kind === 'event'), false);
  const claimed = busyDay(manual(NOW + 20 * H, { claimed: ['m1'] }), mods, NOW);
  assert.equal(claimed.rows.some((r) => r.kind === 'event'), false);
  assert.equal(later.optional, claimed.optional + 1, 'a later event is optional, a claimed one is not');
  assert.equal(busyDay(manual(NOW + 20 * H), { genshin: {} }, NOW).rows.some((r) => r.kind === 'event'), false, 'no events.currency');
  assert.equal(busyDay(manual(NOW - H), mods, NOW).rows.some((r) => r.kind === 'event'), false, 'already ended');
});

test('event without a reward amount is optional', () => {
  const s = st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: { manual: [{ id: 'm1', name: 'No amount', end: NOW + 5 * H }] } } });
  const d = busyDay(s, mods, NOW);
  assert.equal(d.rows.some((r) => r.kind === 'event'), false);
});

test('check-in: not done gives a row, done gives none, no check-in gives none', () => {
  const day = (now) => new Date(now + 8 * H).toISOString().slice(0, 10);
  const open = busyDay(st({ games: [genshin] }), mods, NOW);
  const row = open.rows.find((r) => r.kind === 'checkin');
  assert.equal(row.title, 'HoYoLAB check-in');
  assert.deepEqual(row.act, { type: 'checkin', gameId: 'genshin' });
  assert.match(row.reason, /^Resets \d\d:\d\d$/);
  const marked = busyDay(st({ games: [genshin], checkin: { genshin: { since: day(NOW), days: [day(NOW)] } } }), mods, NOW);
  assert.equal(marked.rows.some((r) => r.kind === 'checkin'), false);
  assert.equal(busyDay(st({ games: [hsr] }), mods, NOW).rows.some((r) => r.kind === 'checkin'), false);
});

test('minutes come only from a Session plan template item with check and minutes', () => {
  const tpl = { template: [{ id: 'resin', label: 'Spend resin', minutes: 4, check: 'resin' }, { id: 'map', label: 'Map', minutes: 9 }, { id: 'commissions', label: 'Daily commissions', check: 'commissions' }] };
  assert.equal(minutesFor(tpl, 'resin'), 4);
  assert.equal(minutesFor(tpl, 'commissions'), null);
  assert.equal(minutesFor(tpl, 'map'), null);
  assert.equal(minutesFor(undefined, 'resin'), null);
  assert.equal(minutesFor({ plans: [] }, 'resin'), null);
  assert.equal(minutesFor({ template: [{ check: 'resin', minutes: 2.5 }] }, 'resin'), null);
  const d = busyDay(st({ games: [genshin], sessionPlan: { genshin: tpl } }), mods, NOW);
  assert.equal(d.rows.find((r) => r.title === 'Spend resin').minutes, 4);
  assert.equal(d.rows.find((r) => r.title === 'Daily commissions').minutes, null);
  assert.equal(d.totalMin, 4);
  assert.equal(d.unknown, d.rows.length - 1);
});

test('totalText: all known, some unknown, all unknown, no rows', () => {
  assert.equal(totalText({ rows: [{}, {}], totalMin: 12, unknown: 0 }), 'About 12 min in total');
  assert.equal(totalText({ rows: [{}, {}, {}], totalMin: 12, unknown: 2 }), 'About 12 min in total. 2 without a time.');
  assert.equal(totalText({ rows: [{}, {}], totalMin: 0, unknown: 2 }), 'Time unknown');
  assert.equal(totalText({ rows: [], totalMin: 0, unknown: 0 }), '');
});

test('order is game order then rule order; unknown games are ignored; available is false without sources', () => {
  const d = busyDay(st({ games: [hsr, genshin], stamina: { genshin: { value: 160, at: NOW } }, checklist: {}, sessionPlan: { ghost: { template: [] } } }), mods, NOW);
  assert.deepEqual(kinds(d).slice(0, 1), ['hsr:daily']);
  assert.deepEqual(kinds(d).filter((k) => k.startsWith('genshin')), ['genshin:stamina', 'genshin:daily', 'genshin:checkin']);
  assert.equal(d.available, true);
  const none = busyDay({ games: [bare], checklist: { ghost: {} } }, {}, NOW);
  assert.equal(none.available, false);
  assert.deepEqual(none.rows, []);
  assert.equal(busyDay(undefined, undefined, NOW).available, false);
});

// Maya M26 (spec 144, after #136): Busy day uses the same next action as Do now, so claim and shop deadlines are not hidden
// once play has ended. Play ended at 11:00, it is 12:00.
test('M26: claim or shop deadline inside 24 h after play ended gives a row; unknown currency and 25 h do not', () => {
  const noon = Date.UTC(2026, 11, 17, 11, 0);
  const ended = noon - H;
  const ev = (id, deadline) => ({ manual: [{ id, name: 'Test run', end: ended, reward: 420 }], deadlines: { [id]: { name: 'Test run', end: ended, ...deadline } } });
  const s = (events) => st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: events } });
  const evRows = (events) => busyDay(s(events), mods, noon).rows.filter((r) => r.kind === 'event');

  const claim = evRows(ev('m1', { claim: noon + 2 * H }));
  assert.equal(claim.length, 1);
  assert.equal(claim[0].title, 'Claim Test run rewards');
  assert.match(claim[0].reason, /^Claim by .* · 420 primogems$/);
  assert.deepEqual(claim[0].act, { type: 'claim', gameId: 'genshin', eventId: 'm1' });
  assert.equal(claim[0].minutes, null);

  const shop = evRows({ ...ev('m2', { shop: noon + 2 * H, left: 'yes' }), claimed: ['m2'] });
  assert.equal(shop.length, 1);
  assert.equal(shop[0].title, 'Spend event currency');
  assert.deepEqual(shop[0].act, { type: 'spent', gameId: 'genshin', eventId: 'm2', name: 'Test run', end: ended });

  assert.deepEqual(evRows({ ...ev('m3', { shop: noon + 2 * H }), claimed: ['m3'] }), [], 'unknown currency stays a detail');
  assert.deepEqual(evRows({ ...ev('m4', { shop: noon + 2 * H, left: 'no' }), claimed: ['m4'] }), [], 'no currency left');
  assert.deepEqual(evRows(ev('m5', { claim: noon + 25 * H })), [], 'claim 25 h away');
  assert.deepEqual(evRows({ ...ev('m6', { claim: noon + 2 * H }), claimed: ['m6'] }), [], 'already claimed');
});

// Maya M30: same next action as Do now when the shop closes before play or claim.
test('M30: shop closing in 2 h wins over a play deadline in 72 h and a claim deadline in 72 h', async () => {
  const { doNow } = await import('../src/doNow.js');
  const noon = Date.UTC(2026, 11, 17, 11, 0);
  const events = {
    manual: [{ id: 'a', name: 'Playing', end: noon + 72 * H, reward: 300 }, { id: 'b', name: 'Ended', end: noon - H, reward: 300 }],
    claimed: [],
    deadlines: {
      a: { name: 'Playing', end: noon + 72 * H, shop: noon + 2 * H, left: 'yes' },
      b: { name: 'Ended', end: noon - H, claim: noon + 72 * H, shop: noon + 2 * H, left: 'yes' },
    },
  };
  const state = st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: events } });
  const rows = busyDay(state, mods, noon).rows.filter((r) => r.kind === 'event');
  assert.deepEqual(rows.map((r) => r.key).sort(), ['event-shop-a', 'event-shop-b']);
  for (const r of rows) {
    assert.equal(r.title, 'Spend event currency');
    assert.equal(r.act.type, 'spent');
    assert.equal(actionLabel(r), 'Spent');
  }
  const now = doNow(state, mods, noon, 10).rows.filter((r) => r.kind === 'event').map((r) => r.key).sort();
  assert.deepEqual(now, ['event-shop-a', 'event-shop-b']);
  // unknown or No currency: no Spend row
  for (const left of [undefined, 'no']) {
    const e2 = { ...events, deadlines: { a: { ...events.deadlines.a, left }, b: { ...events.deadlines.b, left } } };
    const rs = busyDay(st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: e2 } }), mods, noon).rows.filter((r) => r.kind === 'event');
    assert.deepEqual(rs, [], `left ${left}: play and claim are 72 h away`);
  }
});

test('M26: Busy day and Do now agree on the claim and shop rows after play ended', async () => {
  const { doNow } = await import('../src/doNow.js');
  const noon = Date.UTC(2026, 11, 17, 11, 0);
  const ended = noon - H;
  const events = {
    manual: [{ id: 'a', name: 'Claim me', end: ended, reward: 300 }, { id: 'b', name: 'Shop me', end: ended, reward: 0 }],
    claimed: ['b'],
    deadlines: { a: { name: 'Claim me', end: ended, claim: noon + 3 * H }, b: { name: 'Shop me', end: ended, shop: noon + 3 * H, left: 'yes' } },
  };
  const state = st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: events } });
  const busy = busyDay(state, mods, noon).rows.filter((r) => r.kind === 'event').map((r) => r.key).sort();
  const now = doNow(state, mods, noon, 10).rows.filter((r) => r.kind === 'event').map((r) => r.key).sort();
  assert.deepEqual(busy, ['event-a', 'event-shop-b']);
  assert.deepEqual(busy, now);
});

test('M26: shop row button says Spent like Do now; claim says Claimed; others Done', () => {
  const noon = Date.UTC(2026, 11, 17, 11, 0);
  const ended = noon - H;
  const events = { manual: [{ id: 'm2', name: 'Test run', end: ended, reward: 420 }], deadlines: { m2: { name: 'Test run', end: ended, shop: noon + 2 * H, left: 'yes' } }, claimed: ['m2'] };
  const [shop] = busyDay(st({ games: [{ ...genshin, checkin: undefined }], events: { genshin: events } }), mods, noon).rows.filter((r) => r.kind === 'event');
  assert.equal(actionLabel(shop), 'Spent');
  assert.equal(actionLabel({ kind: 'event', act: { type: 'claim' } }), 'Claimed');
  assert.equal(actionLabel({ kind: 'daily', act: { type: 'check' } }), 'Done');
  assert.equal(actionLabel(undefined), 'Done');
});
