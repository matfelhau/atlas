// Home › Today: since last time, next 24 hours, streak warning (src/today.js). Idé 44.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sinceLast, next24, streakWarnings, lastOpened, urgentAction, comingList, soonMoreText, WINDOW } from '../src/today.js';

const H = 3_600_000;
const DAY = 24 * H;
const at = (d, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const now = at(18, 12);
const resin = { name: 'Resin', max: 200, minutes: 8 };
const G = { id: 'g', name: 'Game G', short: 'G', stamina: resin, checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [], weekly: [] },
  patches: { cycle: 42, open: '11:00 UTC+8', known: [['7.3', '2026-12-16'], ['7.4', '2026-12-30']] } };
const B = { id: 'b', name: 'Bare' };
const sess = (game, start, end) => ({ game, start, end });
const st = (o = {}) => ({ games: [G, B], sessions: [], banners: {}, eventFeed: {}, events: {}, stamina: {}, playing: [], visit: { last: at(15, 21, 40), current: now }, ...o });

/* ---------- since last ---------- */

test('first launch: no last time gives first, no items', () => {
  for (const visit of [undefined, null, { last: 0, current: now }, 'x']) {
    assert.deepEqual(sinceLast(st({ visit }), now), { first: true, last: 0, items: [], more: 0 });
  }
  assert.equal(lastOpened(st()), at(15, 21, 40));
});

test('nothing new: not first, empty items', () => {
  const r = sinceLast(st({ visit: { last: at(17), current: now }, sessions: [sess('g', at(10, 10), at(10, 11))] }), now);
  assert.equal(r.first, false);
  assert.deepEqual(r.items, []);
  assert.equal(r.more, 0);
});

test('bad state does not throw', () => {
  for (const s of [null, undefined, {}, { games: 'x', visit: { last: 1, current: 2 } }, st({ sessions: 'x', banners: { g: 'x' }, eventFeed: { g: [null, 5, {}] } })]) {
    assert.doesNotThrow(() => { sinceLast(s, now); next24(s, now); streakWarnings(s, now); });
  }
});

test('sessions since last are counted per game with total time; older ones are not', () => {
  const s = st({ sessions: [sess('g', at(14, 20), at(14, 21)), sess('g', at(16, 20), at(16, 21)), sess('g', at(17, 9), at(17, 9, 30)), sess('b', at(17, 9), at(17, 10)), sess('zz', at(17, 9), at(17, 10))] });
  const r = sinceLast(s, now);
  const g = r.items.find((i) => i.game === 'g' && i.kind === 'sessions');
  assert.equal(g.count, 2);
  assert.equal(g.ms, 90 * 60_000);
  assert.equal(g.title, '2 sessions in G');
  assert.equal(r.items.find((i) => i.game === 'b').title, '1 session in Bare');
  assert.equal(r.items.filter((i) => i.kind === 'sessions').length, 2);
});

test('a session ending exactly at last time is already seen; one ending exactly now counts', () => {
  const last = at(15, 21, 40);
  const r1 = sinceLast(st({ sessions: [sess('g', last - H, last)] }), now);
  assert.equal(r1.items.filter((i) => i.kind === 'sessions').length, 0);
  const r2 = sinceLast(st({ sessions: [sess('g', now - H, now)] }), now);
  assert.equal(r2.items.filter((i) => i.kind === 'sessions').length, 1);
  const r3 = sinceLast(st({ sessions: [sess('g', now - H, now + 1)] }), now);
  assert.equal(r3.items.filter((i) => i.kind === 'sessions').length, 0);
});

test('banners and events starting or ending across the boundary', () => {
  const last = at(15, 21, 40);
  const banners = { g: [
    { name: 'Old', start: at(1), end: last }, // ends exactly at last: seen
    { name: 'Ended', start: at(1), end: at(16, 4) },
    { name: 'Began', start: at(17, 4), end: at(30) },
    { name: 'Later', start: now + 1, end: at(30) },
    { name: 'Edge', start: now, end: at(31) },
  ] };
  const eventFeed = { g: [{ name: 'Feed Ev', start: at(16), end: at(17) }] };
  const events = { g: { manual: [{ id: 'm', name: 'My event', end: at(16, 10), reward: 0 }] } };
  const r = sinceLast(st({ banners, eventFeed, events }), now, 20);
  const titles = r.items.map((i) => i.title);
  assert.deepEqual(titles, ['Edge banner started', 'Began banner started', 'Feed Ev ended', 'My event ended', 'Ended banner ended', 'G 7.3 released', 'Feed Ev started']);
  assert.equal(r.items[0].at, now);
});

test('a patch released since last time shows, an expected one or one before last does not', () => {
  const r = sinceLast(st(), now);
  const p = r.items.filter((i) => i.kind === 'patch');
  assert.equal(p.length, 1);
  assert.equal(p[0].title, 'G 7.3 released');
  const none = sinceLast(st({ visit: { last: at(17), current: now } }), now);
  assert.equal(none.items.filter((i) => i.kind === 'patch').length, 0);
});

test('items are newest first, capped, and more counts the rest', () => {
  const banners = { g: Array.from({ length: 8 }, (_, i) => ({ name: `B${i}`, start: at(16, i + 1), end: at(31) })) };
  const r = sinceLast(st({ banners }), now, 5);
  assert.equal(r.items.length, 5);
  assert.equal(r.more, 4); // 8 banners + the 7.3 patch = 9
  for (let i = 1; i < r.items.length; i++) assert.ok(r.items[i - 1].at >= r.items[i].at);
});

test('last time in the future (clock skew) shows nothing new', () => {
  const r = sinceLast(st({ visit: { last: now + H, current: now + H }, sessions: [sess('g', now - H, now)] }), now);
  assert.equal(r.first, false);
  assert.deepEqual(r.items, []);
});

/* ---------- next 24 hours ---------- */

test('a confirmed livestream inside the window is listed, an unconfirmed one is not (idea 104)', () => {
  // 20:00 UTC+8 = 12:00 UTC = 13:00 Oslo on the 18th, one hour after now (12:00 Oslo)
  const ls = (extra) => ({ ...G, livestream: { known: [{ version: '7.4', date: '2026-12-18', at: '20:00 UTC+8', ...extra }] } });
  const r = next24(st({ games: [ls({ confirmed: true })] }), now);
  const item = r.items.find((i) => i.kind === 'livestream');
  assert.equal(item.title, 'G 7.4 livestream');
  assert.equal(item.at, Date.UTC(2026, 11, 18, 12, 0));
  assert.equal(next24(st({ games: [ls({})] }), now).items.some((i) => i.kind === 'livestream'), false);
  assert.equal(next24(st({ games: [ls({ confirmed: true, date: '2026-12-20' })] }), now).items.some((i) => i.kind === 'livestream'), false, 'outside the window');
  assert.equal(next24(st({ games: [ls({ confirmed: true, date: '2026-12-17' })] }), now).items.some((i) => i.kind === 'livestream'), false, 'already past');
});

test('daily reset and full stamina in the window, ordered by time', () => {
  // reset at 04:00 UTC+1 = 04:00 Oslo (winter) on the 19th = 16h after 12:00
  const s = st({ stamina: { g: { value: 190, at: now } } }); // 10 points * 8 min = 80 min
  const r = next24(s, now);
  assert.deepEqual(r.items.map((i) => i.title), ['Resin full', 'G daily reset']);
  assert.equal(r.items[0].at, now + 80 * 60_000);
  assert.equal(r.items[1].at, at(19, 4));
  assert.equal(r.more, 0);
});

test('window edges: now and now+24h are in, one ms outside is out', () => {
  const edge = (t) => st({ banners: { g: [{ name: 'X', start: at(1), end: t }] } });
  const has = (s) => next24(s, now).items.some((i) => i.title === 'X banner ends');
  assert.equal(has(edge(now)), true);
  assert.equal(has(edge(now + WINDOW)), true);
  assert.equal(has(edge(now + WINDOW + 1)), false);
  assert.equal(has(edge(now - 1)), false);
  const startAt = (t) => next24(st({ banners: { g: [{ name: 'Y', start: t, end: at(31) }] } }), now).items.some((i) => i.title === 'Y banner starts');
  assert.equal(startAt(now + WINDOW), true);
  assert.equal(startAt(now + WINDOW + 1), false);
});

test('stamina already full or over, or full after 24h, is left out', () => {
  assert.equal(next24(st({ stamina: { g: { value: 200, at: now - H } } }), now).items.some((i) => i.kind === 'stamina'), false);
  assert.equal(next24(st({ stamina: { g: { value: 0, at: now } } }), now).items.some((i) => i.kind === 'stamina'), false); // 200*8min = 26h
  assert.equal(next24(st({ stamina: { g: { value: 0, at: now - 3 * H } } }), now).items.some((i) => i.kind === 'stamina'), true);
});

test('patch with a release time inside the window is listed, ordered with the rest', () => {
  // 7.4 on 2026-12-30 11:00 UTC+8 = 04:00 Oslo
  const n = at(29, 12);
  const r = next24(st({ visit: undefined }), n);
  const titles = r.items.map((i) => i.title);
  assert.deepEqual(titles, ['G daily reset', 'G 7.4 releases'].sort((a, b) => r.items.find((i) => i.title === a).at - r.items.find((i) => i.title === b).at));
  assert.ok(titles.includes('G 7.4 releases'));
});

test('same time ties are ordered stably and duplicates removed', () => {
  const banners = { g: [{ name: 'A', start: at(1), end: at(19, 2) }, { name: 'A', start: at(1), end: at(19, 2) }, { name: 'B', start: at(1), end: at(19, 2) }] };
  const r = next24(st({ banners }), now);
  assert.deepEqual(r.items.map((i) => i.title).slice(0, 2), ['A banner ends', 'B banner ends']);
});

test('nothing scheduled gives an empty list; max caps with more', () => {
  assert.deepEqual(next24({ games: [B] }, now), { items: [], more: 0 });
  const banners = { g: Array.from({ length: 10 }, (_, i) => ({ name: `E${i}`, start: at(1), end: now + (i + 1) * H })) };
  const r = next24(st({ banners }), now, 4);
  assert.equal(r.items.length, 4);
  assert.equal(r.more, 7); // 10 ends + daily reset - 4
});

test('day boundary and DST: the window is 24 real hours, also across the clock change', () => {
  // Oslo clocks go forward 2027-03-28 02:00. 12:00 on the 27th + 24h = 13:00 on the 28th.
  const n = new Date(2027, 2, 27, 12).getTime();
  const end = n + WINDOW;
  assert.equal(new Date(end).getHours(), 13);
  const banners = { g: [{ name: 'Z', start: 1, end }, { name: 'W', start: 1, end: end + 1 }] };
  const r = next24(st({ banners }), n);
  assert.ok(r.items.some((i) => i.title === 'Z banner ends'));
  assert.ok(!r.items.some((i) => i.title === 'W banner ends'));
});

/* ---------- streak warning ---------- */

const playDays = (game, days, hour = 20) => days.map((d) => sess(game, at(d, hour), at(d, hour + 1)));

test('streak warning: 3-day streak up to yesterday and nothing today warns', () => {
  const w = streakWarnings(st({ sessions: playDays('g', [15, 16, 17]) }), now);
  assert.deepEqual(w, [{ game: 'g', days: 3, name: 'G' }]);
});

test('streak warning off: played today, streak of 1, no streak, or streak already broken', () => {
  assert.deepEqual(streakWarnings(st({ sessions: playDays('g', [16, 17, 18], 9) }), now), []);
  assert.deepEqual(streakWarnings(st({ sessions: playDays('g', [17]) }), now), []);
  assert.deepEqual(streakWarnings(st({ sessions: [] }), now), []);
  assert.deepEqual(streakWarnings(st({ sessions: playDays('g', [14, 15, 16]) }), now), []); // missed the 17th
});

test('streak warning off while the game is being played right now', () => {
  assert.deepEqual(streakWarnings(st({ sessions: playDays('g', [15, 16, 17]), playing: ['g'] }), now), []);
});

test('streak warning day boundary: on at 23:59, gone at 00:01 once the day was missed', () => {
  const s = st({ sessions: playDays('g', [15, 16, 17]) });
  assert.equal(streakWarnings(s, at(18, 23, 59)).length, 1);
  assert.equal(streakWarnings(s, at(19, 0, 1)).length, 0);
  assert.equal(streakWarnings(s, at(18, 0, 0)).length, 1);
});

test('streak warning: a session across midnight counts for both days; longest first', () => {
  const night = sess('g', at(16, 23), at(17, 1));
  const s = st({ sessions: [sess('g', at(15, 20), at(15, 21)), night, ...playDays('b', [14, 15, 16, 17])] });
  assert.deepEqual(streakWarnings(s, now).map((w) => [w.game, w.days]), [['b', 4], ['g', 3]]);
});

/* ---------- cooldowns (spec 126) ---------- */

const CG = { ...G, short: 'Genshin', cooldowns: [{ id: 'transformer', name: 'Parametric Transformer', hours: [166] }, { id: 'bounties', name: 'Reputation bounties', checklist: 'bounties' }] };
const cd = (readyAt, o = {}) => st({ games: [CG], cooldowns: { g: { transformer: { readyAt, at: now - H, src: 'manual', ...o } } } });
const cdItems = (s, n = now) => next24(s, n).items.filter((i) => i.kind === 'cooldown');

test('a running timer inside the window is listed with the game short name', () => {
  const it = cdItems(cd(now + 5 * H));
  assert.deepEqual(it.map((i) => [i.title, i.at, i.game]), [['Genshin Parametric Transformer ready', now + 5 * H, 'g']]);
  assert.equal(cdItems(cd(now + WINDOW)).length, 1, 'the end of the window is included');
});

test('ready, idle, stale and beyond-24-hour timers are left out', () => {
  assert.equal(cdItems(cd(now)).length, 0, 'ready now');
  assert.equal(cdItems(cd(now - H)).length, 0, 'already ready');
  assert.equal(cdItems(cd(null)).length, 0, 'collected');
  assert.equal(cdItems(cd(now + WINDOW + 1)).length, 0, 'beyond 24 h');
  assert.equal(cdItems(cd(now - 8 * DAY)).length, 0, 'stale');
});

test('bounties and games without readings add nothing', () => {
  assert.equal(cdItems(st({ games: [CG], cooldowns: {} })).length, 0);
  assert.equal(cdItems(st({ games: [CG] })).length, 0, 'no cooldowns key at all');
  assert.equal(cdItems(st({ games: [CG], cooldowns: { g: { bounties: { readyAt: now + H, at: now, src: 'manual' } } } })).length, 0);
  assert.equal(cdItems(st({ games: [G], cooldowns: { g: { transformer: { readyAt: now + H, at: now, src: 'manual' } } } })).length, 0, 'game without cooldowns config');
});

test('a timer is ordered with the other items by time', () => {
  const s = cd(now + 2 * H);
  s.stamina = { g: { value: 190, at: now } };
  const kinds = next24(s, now).items.map((i) => i.kind);
  assert.ok(kinds.indexOf('stamina') < kinds.indexOf('cooldown'));
});

/* ---------- idé 136: claim, shop and expiring moments ---------- */

test('next 24 hours lists a claim and a shop moment inside the window, with fixed text', () => {
  const events = { g: { manual: [{ id: 'm-1', name: 'Fest', end: now - 2 * H, reward: 5 }], claimed: [], rewards: {}, deadlines: { 'm-1': { name: 'Fest', end: now - 2 * H, claim: now + 3 * H, shop: now + 20 * H } } } };
  const r = next24(st({ events }), now);
  assert.deepEqual(r.items.filter((i) => i.kind === 'claim' || i.kind === 'shop').map((i) => [i.kind, i.at, i.title]),
    [['claim', now + 3 * H, 'Fest rewards claim ends'], ['shop', now + 20 * H, 'Fest shop closes']]);
});

test('next 24 hours: window edges count, outside and unset give nothing', () => {
  const mk = (claim, shop) => ({ g: { manual: [{ id: 'm-1', name: 'Fest', end: now - H, reward: 0 }], claimed: [], rewards: {}, deadlines: { 'm-1': { name: 'Fest', end: now - H, ...(claim ? { claim } : {}), ...(shop ? { shop } : {}) } } } });
  const kinds = (events) => next24(st({ events }), now).items.filter((i) => i.kind === 'claim' || i.kind === 'shop').map((i) => i.kind);
  assert.deepEqual(kinds(mk(now + WINDOW, now)), ['shop', 'claim'], 'both edges are inside');
  assert.deepEqual(kinds(mk(now + WINDOW + 1, now - 1)), []);
  assert.deepEqual(kinds({}), []);
});

test('next 24 hours lists an expiring date from the game file', () => {
  const g = { ...G, expiring: [{ id: 'shop', name: 'Monthly shop', kind: 'shop', monthly: 19, at: '04:00 UTC+1' }, { id: 'c', name: 'Pass', kind: 'claim', monthly: 25, at: '04:00 UTC+1' }] };
  const r = next24(st({ games: [g] }), now);
  assert.deepEqual(r.items.filter((i) => i.kind === 'shop' || i.kind === 'claim').map((i) => [i.title, i.at]), [['Monthly shop shop closes', Date.UTC(2026, 11, 19, 3, 0)]]);
  const c = next24(st({ games: [{ ...g, expiring: [g.expiring[1]] }] }), Date.UTC(2026, 11, 24, 12));
  assert.deepEqual(c.items.filter((i) => i.kind === 'claim').map((i) => i.title), ['Pass rewards claim ends']);
});

test('rest silences streak warnings', () => {
  assert.deepEqual(streakWarnings(st({ sessions: playDays('g', [15,16,17]), breaks: { rest: ['2026-12-18'] } }), now), []);
});

test('Next 24 hours keeps distinct garden timers with identical labels and deadlines', () => {
  const games = [{ id: 'p', short: 'Planet', cooldowns: ['c', 'w'].map(id => ({ id, name: id, own: true })) }];
  const list = [now - 1, now].map(at => ({ at, readyAt: now + H, label: 'Plot 1', src: 'manual' }));
  const data = st({ games, cooldowns: { p: { c: { list }, w: { list: list.slice(1) } } } });
  const rows = cdItems(data);
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.map(row => row.timerId)).size, 3);
  assert.equal(next24(data, now, 2).more, 1);
});

test('Next 24 hours includes only running own timers through the window end', () => {
  const games = [{ id: 'p', short: 'Petit Planet', cooldowns: [{ id: 'c', name: 'Crops', own: true }] }];
  const list = [0, H, DAY, DAY + 1].map((ms, i) => ({ at: now - i, readyAt: now + ms, label: i === 1 ? 'Plot 1' : '', src: 'manual' }));
  assert.deepEqual(cdItems(st({ games, cooldowns: { p: { c: { list } } } })).map(x => x.title), ['Petit Planet Plot 1 ready', 'Petit Planet Crops ready']);
});

/* ---------- Coming up (spec 216) ---------- */

// Manuelle events med frister for ett spill: [name, end, { claim, shop, left, claimed }]
const userEvents = (rows) => ({
  manual: rows.map(([name, end], i) => ({ id: `m-${i}`, name, end, reward: 5 })),
  claimed: rows.flatMap(([, , o = {}], i) => (o.claimed ? [`m-${i}`] : [])),
  rewards: {},
  deadlines: Object.fromEntries(rows.flatMap(([name, end, o = {}], i) => (o.claim || o.shop
    ? [[`m-${i}`, { name, end, ...(o.claim ? { claim: o.claim } : {}), ...(o.shop ? { shop: o.shop } : {}), ...(o.left ? { left: o.left } : {}) }]] : []))),
});
const withEvents = (rows, extra = {}) => st({ games: [B], events: { b: userEvents(rows) }, ...extra });
const starts = (n) => ({ b: Array.from({ length: n }, (_, i) => ({ name: `B${i + 1}`, start: now + (i + 1) * H, end: at(31) })) });
const titles = (list) => list.soon.rows.map((i) => i.title);

test('urgentAction: play, claim and shop stages inside 24 hours', () => {
  assert.deepEqual(urgentAction(withEvents([['Fest', now + 5 * H]]), now), { game: 'b', kind: 'event-end', at: now + 5 * H, title: 'Fest ends' });
  assert.deepEqual(urgentAction(withEvents([['Fest', now - H, { claim: now + 3 * H }]]), now), { game: 'b', kind: 'claim', at: now + 3 * H, title: 'Fest rewards claim ends' });
  assert.deepEqual(urgentAction(withEvents([['Fest', now - H, { shop: now + 2 * H, left: 'yes' }]]), now), { game: 'b', kind: 'shop', at: now + 2 * H, title: 'Fest shop closes' });
  assert.equal(urgentAction(withEvents([['Edge', now + WINDOW]]), now).at, now + WINDOW);
});

test('urgentAction: nothing for Unknown currency, claimed reward, far deadline or no events', () => {
  assert.equal(urgentAction(withEvents([['Fest', now - H, { shop: now + 2 * H }]]), now), null);
  assert.equal(urgentAction(withEvents([['Fest', now - H, { claim: now + 3 * H, claimed: true }]]), now), null);
  assert.equal(urgentAction(withEvents([['Fest', now - H, { claim: now + 25 * H }]]), now), null);
  assert.equal(urgentAction(withEvents([]), now), null);
  for (const bad of [null, undefined, {}, { games: 'x' }]) assert.equal(urgentAction(bad, now), null);
});

test('urgentAction: earliest wins across games, ties go by game order then name', () => {
  const two = (g, a, b) => st({ games: g, events: { g: userEvents(a), b: userEvents(b) } });
  assert.equal(urgentAction(two([G, B], [['Late', now + 4 * H]], [['Soon', now + 3 * H]]), now).title, 'Soon ends');
  assert.equal(urgentAction(two([G, B], [['Zed', now + 3 * H]], [['Alpha', now + 3 * H]]), now).title, 'Zed ends');
  assert.equal(urgentAction(two([B, G], [['Zed', now + 3 * H]], [['Alpha', now + 3 * H]]), now).title, 'Alpha ends');
  assert.equal(urgentAction(withEvents([['Zed', now + 3 * H], ['Alpha', now + 3 * H]]), now).title, 'Alpha ends');
});

test('comingList: five or fewer show all, seven show five and the rest when expanded', () => {
  const five = comingList(st({ games: [B], banners: starts(5) }), [], now);
  assert.equal(five.soon.rows.length, 5);
  assert.deepEqual([five.soon.more, five.soon.total, five.empty], [0, 5, false]);
  const s = st({ games: [B], banners: starts(7) });
  const short = comingList(s, [], now);
  assert.deepEqual([short.soon.rows.length, short.soon.more, short.soon.total], [5, 2, 7]);
  const all = comingList(s, [], now, { expanded: true });
  assert.deepEqual([all.soon.rows.length, all.soon.more, all.soon.total], [7, 0, 7]);
});

test('comingList: the most urgent action takes the fifth place when it would be hidden', () => {
  const s = withEvents([['Fest', now - H, { claim: now + 10 * H }]], { banners: starts(6) });
  const r = comingList(s, [], now);
  assert.deepEqual(titles(r), ['B1 banner starts', 'B2 banner starts', 'B3 banner starts', 'B4 banner starts', 'Fest rewards claim ends']);
  assert.deepEqual([r.soon.total, r.soon.more], [7, 2]);
  assert.deepEqual(titles(comingList(s, [], now, { expanded: true })).slice(4), ['B5 banner starts', 'B6 banner starts', 'Fest rewards claim ends']);
  const shop = comingList(withEvents([['Fest', now - H, { shop: now + 10 * H, left: 'yes' }]], { banners: starts(6) }), [], now);
  assert.equal(titles(shop)[4], 'Fest shop closes');
  for (const o of [{ shop: now + 10 * H }, { claim: now + 10 * H, claimed: true }]) {
    assert.equal(titles(comingList(withEvents([['Fest', now - H, o]], { banners: starts(6) }), [], now))[4], 'B5 banner starts');
  }
});

test('comingList: an action already among the first five changes nothing', () => {
  const r = comingList(withEvents([['Fest', now - H, { claim: now + 90 * 60_000 }]], { banners: starts(6) }), [], now);
  assert.deepEqual(titles(r), ['B1 banner starts', 'Fest rewards claim ends', 'B2 banner starts', 'B3 banner starts', 'B4 banner starts']);
});

test('comingList: an action without a next24 row is added once and counted', () => {
  // Et event kilden har sluppet, med lagret frist, men fortsatt i spill: next24 har ingen "ends"-rad for det.
  const events = { b: { manual: [], claimed: [], rewards: {}, deadlines: { gone: { name: 'Gone', end: now + 10 * H, claim: now + 48 * H } } } };
  const s = st({ games: [B], events, banners: starts(6) });
  assert.equal(next24(s, now).items.some((i) => i.title === 'Gone ends'), false);
  const r = comingList(s, [], now);
  assert.equal(titles(r)[4], 'Gone ends');
  assert.equal(r.soon.total, 7);
  assert.equal(comingList(s, [], now, { expanded: true }).soon.rows.filter((i) => i.title === 'Gone ends').length, 1);
});

test('comingList: an event without a typed claim deadline gives no claim row', () => {
  const r = comingList(withEvents([['Fest', now - H]]), [], now);
  assert.equal(r.soon.total, 0);
  assert.equal(r.empty, true);
});

test('comingList later: timed events inside 24 hours drop, expected and day-only stay, at most four', () => {
  const ev = (kind, day, o = {}) => ({ game: 'b', kind, day, name: kind + day, ...o });
  const near = [ev('update', at(19), { at: now + 10 * H }), ev('update', at(18), { at: now - H })];
  assert.deepEqual(comingList(st(), near, now).later, []);
  assert.equal(comingList(st(), [ev('update', at(18), { at: now + H, expected: true })], now).later.length, 1);
  assert.equal(comingList(st(), [ev('phase2', at(19))], now).later.length, 1);
  assert.equal(comingList(st(), [ev('update', at(22), { at: now + WINDOW + 1 })], now).later.length, 1);
  const many = [20, 21, 22, 23, 24].map((d) => ev('update', at(d))).concat([25, 26].map((d) => ev('reset', at(d))));
  const later = comingList(st(), many, now).later;
  assert.deepEqual(later.map((e) => e.kind), ['update', 'update', 'update', 'reset']);
  assert.doesNotThrow(() => comingList(null, 'x', now));
});

test('comingList: empty only when both parts are empty', () => {
  const none = st({ games: [B] });
  assert.equal(comingList(none, [], now).empty, true);
  assert.equal(comingList(none, undefined, now).empty, true);
  assert.equal(comingList(none, [{ game: 'b', kind: 'update', day: at(22) }], now).empty, false);
  assert.equal(comingList(st({ games: [B], banners: starts(1) }), [], now).empty, false);
});

test('soonMoreText', () => {
  assert.equal(soonMoreText(1), 'Show 1 more in the next 24 hours');
  assert.equal(soonMoreText(2), 'Show 2 more in the next 24 hours');
});
