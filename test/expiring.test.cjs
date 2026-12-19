// Faste månedlige frister (idé 136): electron/expiring.cjs og valideringen i spillfilene.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateConfig, dates } = require('../electron/expiring.cjs');
const games = require('../electron/games/index.cjs');

const ok = () => ({ id: 'shop', name: "Paimon's Bargains", kind: 'shop', monthly: 1, at: '04:00 UTC+1' });
const check = (list) => validateConfig(list, (m) => { throw new Error(m); });

test('validateConfig accepts an empty list and a good entry', () => {
  assert.doesNotThrow(() => check([]));
  assert.doesNotThrow(() => check([ok(), { ...ok(), id: 'claim-two', kind: 'claim', monthly: 28, at: '23:59 UTC-5' }]));
});

test('validateConfig rejects each bad field', () => {
  assert.throws(() => check('x'), /list/);
  assert.throws(() => check([null]), /id/);
  assert.throws(() => check([{ ...ok(), id: 'Bad Id' }]), /id/);
  assert.throws(() => check([{ ...ok(), id: '' }]), /id/);
  assert.throws(() => check([ok(), ok()]), /twice/);
  assert.throws(() => check([{ ...ok(), name: '  ' }]), /name/);
  assert.throws(() => check([{ ...ok(), name: 5 }]), /name/);
  assert.throws(() => check([{ ...ok(), kind: 'play' }]), /kind/);
  for (const monthly of [0, 29, 1.5, '1', null, undefined]) assert.throws(() => check([{ ...ok(), monthly }]), /monthly/, String(monthly));
  for (const at of ['4am', '04:00', '25:00 UTC+1', '04:60 UTC+1', '04:00 UTC+15', '04:00 UTC-13', undefined]) assert.throws(() => check([{ ...ok(), at }]), /at must/, String(at));
});

test('game files validate expiring when they load', () => {
  const base = { id: 'x-game', name: 'X Game', processes: ['X.exe'], accent: '#112233', features: [] };
  assert.doesNotThrow(() => games.validate({ ...base, expiring: [ok()] }));
  assert.throws(() => games.validate({ ...base, expiring: [{ ...ok(), monthly: 30 }] }), /monthly/);
  assert.ok(Array.isArray(games.find((g) => g.id === 'genshin').expiring), 'genshin ships the list, empty until confirmed');
  assert.equal(games.find((g) => g.id === 'genshin').expiring.length, 0);
});

test('dates: one entry a month at the server time, across a month change', () => {
  const g = { expiring: [ok()] };
  const from = Date.UTC(2026, 11, 20), until = Date.UTC(2027, 1, 10);
  assert.deepEqual(dates(g, from, until).map((d) => d.at), [Date.UTC(2027, 0, 1, 3, 0), Date.UTC(2027, 1, 1, 3, 0)]);
  assert.deepEqual(dates(g, from, until)[0], { id: 'shop', name: "Paimon's Bargains", kind: 'shop', at: Date.UTC(2027, 0, 1, 3, 0) });
});

test('dates: both window edges count, and an empty or bad window gives nothing', () => {
  const g = { expiring: [ok()] };
  const t = Date.UTC(2027, 0, 1, 3, 0);
  assert.equal(dates(g, t, t).length, 1);
  assert.equal(dates(g, t + 1, t + 100).length, 0);
  assert.equal(dates(g, t, t - 1).length, 0);
  assert.equal(dates(g, NaN, t).length, 0);
  assert.deepEqual(dates({}, 0, t), []);
  assert.deepEqual(dates({ expiring: [] }, 0, t), []);
  assert.deepEqual(dates({ expiring: [{ ...ok(), at: 'bad' }] }, 0, t), [], 'a bad entry is skipped, never thrown');
});

test('dates: a server time zone ahead of local time puts the moment in the day before in UTC', () => {
  const g = { expiring: [{ ...ok(), at: '00:30 UTC+8' }] };
  // 1 Jan 00:30 at UTC+8 is 31 Dec 16:30 UTC: it must be found from a window that starts in December and from one in January's UTC.
  const d = dates(g, Date.UTC(2026, 11, 31, 0), Date.UTC(2026, 11, 31, 23));
  assert.deepEqual(d.map((x) => x.at), [Date.UTC(2026, 11, 31, 16, 30)]);
  assert.equal(dates(g, Date.UTC(2027, 0, 1, 0), Date.UTC(2027, 0, 1, 23)).length, 0);
  const west = { expiring: [{ ...ok(), at: '22:00 UTC-5' }] };
  assert.deepEqual(dates(west, Date.UTC(2027, 0, 2), Date.UTC(2027, 0, 2, 23)).map((x) => x.at), [Date.UTC(2027, 0, 2, 3, 0)]);
});

test('dates: several entries come back in time order', () => {
  const g = { expiring: [{ ...ok(), id: 'b', monthly: 10 }, { ...ok(), id: 'a', monthly: 5, kind: 'claim' }] };
  assert.deepEqual(dates(g, Date.UTC(2027, 0, 1), Date.UTC(2027, 0, 31)).map((d) => `${d.id}:${d.kind}`), ['a:claim', 'b:shop']);
});
