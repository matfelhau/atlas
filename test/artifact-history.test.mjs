import test from 'node:test';
import assert from 'node:assert/strict';
import G from '../electron/gear.cjs';
import * as view from '../src/gear.js';

const stat = (prop, value) => ({ prop: 'FIGHT_PROP_' + prop, value });
const relic = (level, n = 3) => ({
  slot: 'flower', set: 1, setName: 'Test', rarity: 5, level, main: stat('HP', 100 + level),
  subs: [stat('CRITICAL', n), stat('ATTACK', 20), stat('DEFENSE', 12)],
});
const change = (all, op) => G.applyGear(all, ['genshin'], 'genshin', op);
const follow = (r, char = 'a') => change({}, { follow: r, char }).genshin.tracked[0];
const scan = (all, r, at, char = 'b') => G.recordScan(all, ['genshin'], 'genshin', { char, patch: { relic: r } }, at);
const reload = all => G.cleanGear(JSON.parse(JSON.stringify(all)));

test('QA-276-01: link one of two candidates, reload and leave the missed roll unknown', () => {
  let all = change({}, { follow: relic(4), char: 'a' });
  assert.ok(all, 'follow the first artifact');
  all = change(all, { follow: relic(4, 4), char: 'b' });
  const [a, b] = structuredClone(all.genshin.tracked);
  const next = relic(12, 8);
  assert.deepEqual(G.matchRead([a, b], next), [a, b].map(t => ({ id: t.id, kind: 'similar' })));
  const waiting = scan(all, next, a.seen + 100);
  for (const t of waiting.genshin.tracked) {
    assert.deepEqual(t.pending.relic, next);
    assert.equal(t.snaps.length, 1);
  }
  const linked = reload(change(reload(waiting), { link: G.pendingId(waiting.genshin.tracked[0]) })).genshin;
  const [first, second] = linked.tracked;
  assert.deepEqual(second, b);
  assert.equal(first.pending, null);
  assert.deepEqual(first.snaps.map(s => s.level), [4, 12]);
  assert.equal(first.wearers.at(-1).char, 'b');
  assert.deepEqual(linked.pieces, waiting.genshin.pieces);
  assert.deepEqual(linked.last, waiting.genshin.last);
  const { firstLevel, rows } = view.historyRows(first);
  assert.equal(firstLevel, 4);
  assert.deepEqual(rows.map(r => [r.level, r.read]), [[4, true], [8, false], [12, true]]);
  assert.deepEqual(rows[1].cells.map(c => [c.state, c.value]), [['unknown', null], ['value', 20], ['value', 12]]);
  assert.ok(!rows.flatMap(r => r.cells).some(c => c.state === 'rolled'));
  assert.equal(waiting.genshin.tracked[1].pending.relic.level, 12);
});

test('similarity requires compatible base, higher level and every previous stat at least as high', () => {
  const r = relic(4), next = relic(8);
  assert.ok(G.canFollow(r, next));
  for (const patch of [{ level: 4 }, { level: null }, { slot: 'plume' }, { set: 2 }, { rarity: 4 },
    { main: stat('ATTACK', 4) }, { subs: next.subs.slice(1) }, { subs: relic(8, 2).subs }]) {
    assert.equal(G.canFollow(r, { ...next, ...patch }), false);
  }
  assert.deepEqual([0, 3, 4, 19, 20].map(G.rollLevel), [0, 0, 4, 16, 20]);
});

test('same signature extends wearer periods, changes wearer without adding a snapshot, caps at ten', () => {
  const r = relic(0), t = follow(r);
  let e = { tracked: [t] };
  assert.deepEqual(G.matchRead([t], r), [{ id: t.id, kind: 'same' }]);
  e = G.trackRead(e, r, 'a', t.seen + 1);
  assert.equal(e.tracked[0].wearers[0].last, t.seen + 1);
  for (let i = 2; i <= 12; i++) e = G.trackRead(e, r, String(i), t.seen + i);
  const item = G.trackRead(e, r, null, t.seen + 13).tracked[0];
  assert.equal(item.wearers.length, 10);
  assert.equal(item.wearers.at(-1).char, null);
  assert.equal(item.seen, t.seen + 13);
  assert.deepEqual(item.snaps, t.snaps);
  assert.equal(item.pending, null);
});

test('newer pending replaces older, reject survives reload and remembers only twenty', () => {
  const t = follow(relic(4));
  let e = G.trackRead({ tracked: [t] }, relic(8), null, t.seen + 1);
  for (let n = 1; n <= 21; n++) {
    const r = relic(12, n + 4);
    e = G.trackRead(e, r, 'a', t.seen + n + 1);
    assert.equal(e.tracked[0].pending.relic.level, 12);
    e = reload(change({ genshin: e }, { reject: G.pendingId(e.tracked[0]) })).genshin;
    assert.deepEqual(G.matchRead(e.tracked, r), []);
    assert.equal(G.trackRead(e, r, 'a', t.seen + n + 2).tracked[0].pending, null);
  }
  assert.equal(e.tracked[0].rejected.length, 20);
  assert.equal(e.tracked[0].snaps.length, 1);
  assert.equal(G.matchRead(e.tracked, relic(12, 5)).length, 1);
});

test('one snapshot per roll level, newest column order, None before a fourth stat and no ambiguous marks', () => {
  const t = follow(relic(5));
  let e = { tracked: [t] };
  const link = r => {
    e = G.trackRead(e, r, 'a', t.seen + r.level);
    e = change({ genshin: e }, { link: G.pendingId(e.tracked[0]) }).genshin;
  };
  link(relic(7));
  assert.deepEqual(e.tracked[0].snaps.map(s => s.level), [7]);
  const fourth = stat('CRITICAL_HURT', 7);
  link({ ...relic(8), subs: [fourth, ...relic(8).subs] });
  link({ ...relic(12, 6), subs: [fourth, ...relic(12, 6).subs] });
  link({ ...relic(16, 7), subs: [stat('CRITICAL_HURT', 10), ...relic(16, 7).subs] });
  const { rows, cols } = view.historyRows(e.tracked[0]);
  assert.equal(cols[0], fourth.prop);
  assert.deepEqual(rows.map(r => r.cells[0].state), ['none', 'rolled', 'value', 'value']);
  assert.deepEqual(rows.map(r => r.cells[1].state), ['value', 'value', 'rolled', 'value']);
});

test('legacy, invalid, duplicate, cap, removal and sibling collections', () => {
  const legacy = { genshin: { companions: [{ id: 'c' }] }, zzz: { companions: [{ id: 'b' }] } };
  assert.deepEqual(reload(legacy).genshin.tracked, []);
  let all = change(legacy, { follow: relic(4), char: null });
  const t = all.genshin.tracked[0];
  assert.deepEqual(all.zzz.companions, legacy.zzz.companions);
  assert.deepEqual(all.genshin.companions, legacy.genshin.companions);
  for (const invalid of [null, {}, { ...t, snaps: [] }, { ...t, wearers: [null] }, { ...t, pending: {} }]) {
    assert.equal(G.cleanTracked(invalid), null);
  }
  for (const op of [{ follow: relic(4) }, { follow: {} }, { follow: relic(null) }, { link: t.id },
    { reject: t.id }, { unfollow: t.id, reject: t.id }, { follow: relic(8), char: 1 }]) assert.equal(change(all, op), null);
  for (let n = 1; n < 20; n++) all = change(all, { follow: relic(4, n + 3) });
  assert.equal(change(all, { follow: relic(4, 99) }), null);
  assert.equal(change(all, { unfollow: t.id }).genshin.tracked.length, 19);
});

test('link clears only the matching pending signature, not another question', () => {
  const a = follow(relic(4, 5)), b = follow(relic(4, 3));
  const at = Math.max(a.seen, b.seen) + 10;
  const first = G.trackRead({ tracked: [a, b] }, relic(12, 8), 'x', at);
  const waiting = G.trackRead(first, relic(8, 4), 'y', at + 1);
  const [linked, other] = reload(change({ genshin: waiting }, { link: G.pendingId(waiting.tracked[0]) })).genshin.tracked;
  assert.equal(linked.snaps.at(-1).level, 12);
  assert.equal(other.pending.relic.level, 8);
  assert.equal(other.pending.char, 'y');
  assert.equal(other.snaps.length, 1);
});

test('four-star history starts at 8, ends at 16 and never infers a missing fourth stat', () => {
  const t = follow({ ...relic(8), rarity: 4, set: null }, null);
  const next = { ...relic(16), rarity: 4, set: null, subs: [...relic(16).subs, stat('CRITICAL_HURT', 7)] };
  const waiting = G.trackRead({ tracked: [t] }, next, null, t.seen + 1);
  const [item] = reload(change({ genshin: waiting }, { link: G.pendingId(waiting.tracked[0]) })).genshin.tracked;
  const { rows, firstLevel } = view.historyRows(item);
  assert.equal(firstLevel, 8);
  assert.deepEqual(rows.map(r => r.level), [8, 12, 16]);
  assert.deepEqual(rows.map(r => r.cells.at(-1).state), ['none', 'unknown', 'value']);
  assert.equal(item.wearers.length, 1);
  assert.equal(item.wearers[0].char, null);
});

test('six confirmed rolls survive a save alongside sibling collections and no scan mutates the input', () => {
  const t = follow(relic(0));
  const companions = [{ id: 'c-1', companion: 1, level: 60, squad: true, src: 'manual', at: 1 }];
  let all = { genshin: { tracked: [t] }, zzz: { companions } };
  for (let level = 4; level <= 20; level += 4) {
    const before = structuredClone(all);
    const next = scan(all, relic(level, level + 3), t.seen + level);
    assert.deepEqual(all, before);
    all = change(next, { link: G.pendingId(next.genshin.tracked[0]) });
    assert.deepEqual(all.zzz.companions, companions);
  }
  const [item] = reload(all).genshin.tracked;
  assert.equal(item.snaps.length, G.MAX_SNAPS);
  assert.equal(view.historyRows(item).rows.filter(r => r.cells[0].state === 'rolled').length, 5);
});

test('the response belongs to the displayed read, including wearer, signature and time', () => {
  const a = follow(relic(4));
  const at = a.seen + 10;
  const shown = G.trackRead({ tracked: [a] }, relic(8), 'b', at);
  const token = G.pendingId(shown.tracked[0]);
  const respond = (entry, op) => G.rendererChange({ genshin: entry }, [{ id: 'genshin', features: ['gear'] }], 'genshin', op);
  for (const key of ['link', 'reject']) {
    assert.ok(respond(structuredClone(shown), { [key]: token }));
    for (const [r, char, when] of [[relic(12), 'c', at + 1], [relic(8), 'c', at], [relic(8, 5), 'b', at], [relic(8), 'b', at + 1]]) {
      const current = G.trackRead(shown, r, char, when);
      const before = structuredClone(current);
      assert.equal(respond(current, { [key]: token }), null);
      assert.deepEqual(current, before);
    }
    assert.equal(respond(shown, { [key]: a.id }), null);
  }
});

test('following a pending read separately clears all matching questions and prevents duplicate links', () => {
  const a = follow(relic(4)), b = follow(relic(4, 4));
  const next = relic(8, 6);
  const waiting = G.trackRead({ tracked: [a, b] }, next, 'b', a.seen + 10);
  const token = G.pendingId(waiting.tracked[0]);
  const own = change({ genshin: waiting }, { follow: next, char: 'b' });
  assert.ok(own.genshin.tracked.every(t => !t.pending));
  assert.equal(change(own, { link: token }), null);
  const stale = { tracked: [...waiting.tracked, own.genshin.tracked[2]] };
  assert.equal(change({ genshin: stale }, { link: token }), null);
  const after = G.trackRead(reload({ genshin: stale }).genshin, next, 'c', a.seen + 30);
  assert.ok(after.tracked.every(t => !t.pending));
  assert.deepEqual(after.tracked.map(t => t.wearers.at(-1).char), ['a', 'a', 'c']);
  assert.deepEqual(G.matchRead(after.tracked, next), [{ id: after.tracked[2].id, kind: 'same' }]);
});
