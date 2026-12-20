const { test } = require('node:test');
const assert = require('node:assert/strict');
const Away = require('../electron/away.cjs');
const { mergeSessions } = require('../electron/sessionmerge.cjs');

const M = 60_000;
const T0 = Date.UTC(2026, 11, 17, 17, 40);
const S = { game: 'genshin', start: T0, end: T0 + 150 * M }; // 17:40 to 20:10
const at = (min) => T0 + min * M;
const games = [{ id: 'genshin' }];
const key = `genshin:${T0}`;

test('cleanRanges: sorts, joins overlaps and clamps to the session', () => {
  const r = Away.cleanRanges(S, [{ from: at(100), to: at(120) }, { from: at(-30), to: at(10) }, { from: at(5), to: at(20) }, { from: at(115), to: at(125) }]);
  assert.deepEqual(r, [{ from: at(0), to: at(20) }, { from: at(100), to: at(125) }]);
});
test('cleanRanges: rejects what breaks a limit', () => {
  assert.equal(Away.checkRanges(S, [{ from: at(10), to: at(10) }]).error, Away.ERR.order);
  assert.equal(Away.checkRanges(S, [{ from: at(20), to: at(10) }]).error, Away.ERR.order);
  assert.equal(Away.checkRanges(S, [{ from: at(200), to: at(220) }]).error, Away.ERR.outside);
  assert.equal(Away.checkRanges(S, [{ from: at(150), to: at(160) }]).error, Away.ERR.outside, "nothing left inside the session after clamping");
  assert.equal(Away.checkRanges(S, [{ from: at(0), to: at(150) }]).error, Away.ERR.noPlay);
  const six = Array.from({ length: 6 }, (_, i) => ({ from: at(i * 10), to: at(i * 10 + 5) }));
  assert.equal(Away.checkRanges(S, six).error, Away.ERR.many);
  assert.equal(Away.cleanRanges(S, six.slice(0, 5)).length, 5);
  assert.equal(Away.cleanRanges(S, [{ from: 'a', to: 1 }]), null);
  assert.equal(Away.cleanRanges(S, [null]), null);
  assert.equal(Away.cleanRanges(null, [{ from: 1, to: 2 }]), null);
  assert.deepEqual(Away.cleanRanges(S, []), []);
  assert.deepEqual(Away.cleanRanges(S, 'x'), []);
});
test('cleanRanges: leaves exactly one minute of play', () => {
  assert.deepEqual(Away.cleanRanges(S, [{ from: at(0), to: at(149) }]), [{ from: at(0), to: at(149) }]);
});

test('applyAway: saves for a real session and removes with an empty list', () => {
  const next = Away.applyAway({}, games, [S], 'genshin', T0, [{ from: at(40), to: at(85) }]);
  assert.deepEqual(next, { [key]: [{ from: at(40), to: at(85) }] });
  assert.deepEqual(Away.applyAway(next, games, [S], 'genshin', T0, []), {});
});
test('applyAway: null for unknown game, unknown start, demo session and bad ranges', () => {
  const r = [{ from: at(40), to: at(85) }];
  assert.equal(Away.applyAway({}, games, [S], 'nope', T0, r), null);
  assert.equal(Away.applyAway({}, games, [S], 'genshin', T0 + 1, r), null);
  assert.equal(Away.applyAway({}, games, [{ ...S, demo: true }], 'genshin', T0, r), null);
  assert.equal(Away.applyAway({}, games, [S], 'genshin', T0, [{ from: at(85), to: at(40) }]), null);
  assert.equal(Away.applyAway({}, games, null, 'genshin', T0, r), null);
  assert.equal(Away.applyAway({}, games, [S], 'genshin', NaN, r), null);
});
test('applyAway: 2000 entries at most, existing ones can still change', () => {
  const all = {};
  for (let i = 0; i < Away.MAX_ENTRIES; i++) all[`x:${i}`] = [{ from: 0, to: M }];
  assert.equal(Away.applyAway(all, games, [S], 'genshin', T0, [{ from: at(40), to: at(85) }]), null);
  const full = { ...all, [key]: [{ from: at(1), to: at(2) }] };
  delete full['x:0'];
  assert.ok(Away.applyAway({ ...full, 'x:0': [] }, games, [S], 'genshin', T0, []));
});

test('cutSessions: a middle stretch gives two pieces, the second cut', () => {
  const input = [S];
  const out = Away.cutSessions(input, { [key]: [{ from: at(40), to: at(85) }] });
  assert.equal(out.length, 2);
  assert.deepEqual([out[0].start, out[0].end, out[0].cut], [at(0), at(40), undefined]);
  assert.deepEqual([out[1].start, out[1].end, out[1].cut], [at(85), at(150), true]);
  assert.deepEqual(out[0].rec, { start: T0, end: S.end, away: [{ from: at(40), to: at(85) }] });
  assert.deepEqual(input, [{ game: 'genshin', start: T0, end: S.end }], 'input unchanged');
});
test('cutSessions: start and end stretches give one piece, two stretches three', () => {
  const a = Away.cutSessions([S], { [key]: [{ from: at(0), to: at(30) }] });
  assert.deepEqual(a.map((p) => [p.start, p.end, !!p.cut]), [[at(30), at(150), true]]);
  const b = Away.cutSessions([S], { [key]: [{ from: at(120), to: at(150) }] });
  assert.deepEqual(b.map((p) => [p.start, p.end, !!p.cut]), [[at(0), at(120), false]]);
  const c = Away.cutSessions([S], { [key]: [{ from: at(10), to: at(20) }, { from: at(60), to: at(70) }] });
  assert.deepEqual(c.map((p) => [p.start, p.end, !!p.cut]), [[at(0), at(10), false], [at(20), at(60), true], [at(70), at(150), true]]);
});
test('cutSessions: sessions without an entry, demo sessions and bad input pass through', () => {
  const other = { game: 'genshin', start: T0 - 1e7, end: T0 - 9e6 };
  const demo = { ...S, demo: true };
  const out = Away.cutSessions([other, demo], { [key]: [{ from: at(40), to: at(85) }] });
  assert.deepEqual(out, [other, demo]);
  assert.deepEqual(Away.cutSessions([S], null), [S]);
  assert.deepEqual(Away.cutSessions(null, {}), []);
  assert.deepEqual(Away.cutSessions([S], { [key]: [{ from: 5, to: 1 }] }), [S], 'a broken entry is ignored');
});

test('mergeSessions: a 10 minute stretch is not joined back at a 15 minute gap, a cut piece still joins the next session', () => {
  const pieces = Away.cutSessions([S], { [key]: [{ from: at(40), to: at(50) }] });
  const merged = mergeSessions(pieces, 15 * M);
  assert.equal(merged.length, 2);
  const next = { game: 'genshin', start: S.end + 5 * M, end: S.end + 35 * M };
  const m2 = mergeSessions(Away.cutSessions([S], { [key]: [{ from: at(40), to: at(50) }] }).concat(next), 15 * M);
  assert.equal(m2.length, 2);
  assert.equal(m2[1].start, at(50));
  assert.equal(m2[1].end, next.end);
  assert.equal(m2[1].parts, 2);
  assert.deepEqual(m2[1].recs, [pieces[1].rec, undefined]);
  assert.equal(mergeSessions(pieces, 0).length, 2);
});

test('cleanAway: drops entries without a real session and re-cleans the rest', () => {
  const all = { [key]: [{ from: at(40), to: at(85) }], 'genshin:1': [{ from: 0, to: M }], [`genshin:${T0 + 5}`]: [{ from: 1, to: 2 }] };
  assert.deepEqual(Away.cleanAway(all, [S, { ...S, start: T0 + 5, demo: true }]), { [key]: [{ from: at(40), to: at(85) }] });
  assert.deepEqual(Away.cleanAway(null, [S]), {});
  assert.deepEqual(Away.cleanAway([], [S]), {});
  assert.deepEqual(Away.cleanAway(all, null), {});
  assert.deepEqual(Away.cleanAway({ [key]: [{ from: at(0), to: at(150) }] }, [S]), {}, 'an entry that leaves no play is dropped');
});

test('an away stretch that ends with the session is not filled back in by the next session (Join 15 and 60, undo)', () => {
  const next = { game: 'genshin', start: S.end + 5 * M, end: S.end + 35 * M }; // 20:15 to 20:45
  const stretch = { [key]: [{ from: at(140), to: at(150) }] }; // 20:00 to 20:10
  const total = (list) => list.reduce((n, p) => n + (p.end - p.start), 0);
  for (const join of [15, 60]) {
    const merged = mergeSessions(Away.cutSessions([S, next], stretch), join * M);
    assert.equal(merged.length, 2, `Join ${join}: two sessions`);
    assert.deepEqual(merged.map((p) => [p.start, p.end]), [[at(0), at(140)], [next.start, next.end]]);
    assert.equal(total(merged), 170 * M, `Join ${join}: 140 + 30 minutes`);
    assert.equal(mergeSessions(Away.cutSessions([S, next], {}), join * M).length, 1, `Join ${join}: undo joins again`);
  }
  assert.equal(mergeSessions(Away.cutSessions([S, next], stretch), 0).length, 2);
});
test('cleanRanges: whole-minute boundaries, edges outside the session are clipped and cleaning is idempotent', () => {
  const s = { game: 'genshin', start: T0 + 45_000, end: T0 + 150 * M + 20_000 };
  const r = Away.cleanRanges(s, [{ from: T0, to: at(10) }, { from: at(140), to: at(150) }]);
  assert.deepEqual(r, [{ from: s.start, to: at(10) }, { from: at(140), to: at(150) }]);
  assert.deepEqual(Away.cleanRanges(s, r), r);
  assert.deepEqual(Away.cleanRanges(s, [{ from: at(140), to: at(151) }]), [{ from: at(140), to: s.end }]);
});

test('cleanRanges: an end inside the session is never extended to the session end', () => {
  // Økt 17:40:00–17:43:15, borte 17:42–17:43: 60 sekunder, ikke 75.
  const s = { game: 'genshin', start: at(0), end: at(3) + 15_000 };
  const r = Away.cleanRanges(s, [{ from: at(2), to: at(3) }]);
  assert.deepEqual(r, [{ from: at(2), to: at(3) }]);
  assert.equal(r[0].to - r[0].from, 60_000);
  // Økt 17:41:15–17:43:15, borte 17:42–17:43: 60 sekunder spilt er igjen, så det godtas.
  const s2 = { game: 'genshin', start: at(1) + 15_000, end: at(3) + 15_000 };
  assert.deepEqual(Away.checkRanges(s2, [{ from: at(2), to: at(3) }]), { ranges: [{ from: at(2), to: at(3) }] });
});

test('cutRanges: cutSessions gives the same result through cutRanges, and without rec when asked', () => {
  const { cutRanges, cutSessions: cut, cleanRanges } = require('../electron/away.cjs');
  const { sessionKey } = require('../electron/journal.cjs');
  const s = { game: 'g', start: 0, end: 60 * 60_000 };
  const all = { [sessionKey('g', 0)]: [{ from: 10 * 60_000, to: 20 * 60_000 }] };
  const viaRanges = cutRanges([s, { game: 'h', start: 1, end: 2 }], (x) => (x.game === 'g' ? cleanRanges(x, all[sessionKey('g', 0)]) : null));
  assert.deepEqual(viaRanges, cut([s, { game: 'h', start: 1, end: 2 }], all));
  const bare = cutRanges([s], () => [{ from: 10 * 60_000, to: 20 * 60_000 }], false);
  assert.equal(bare.length, 2);
  assert.ok(bare.every((p) => !('rec' in p)));
  assert.equal(bare[1].cut, true);
  assert.deepEqual(cutRanges([s], () => null), [s]);
});
