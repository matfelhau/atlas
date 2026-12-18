import { test } from 'node:test';
import assert from 'node:assert/strict';
import { luckReport, buckets, record, MIN_FOR_VERDICT } from '../src/luck.js';

const cfg = { banners: [{ id: 'character', name: 'C', hard: 90, soft: 74, guarantee: true }, { id: 'weapon', name: 'W', hard: 80, soft: 63, guarantee: true }] };
const e = (name, pity, won5050, date = '2026-12-01', banner = 'character') => ({ name, pity, won5050, date, banner });

test('empty log: sample 0, no verdict, empty buckets', () => {
  for (const log of [[], undefined, null]) {
    const r = luckReport(log, cfg);
    assert.equal(r.sample, 0);
    assert.equal(r.enough, false);
    assert.equal(r.avg, null);
    assert.equal(r.latest.length, 0);
    assert.equal(r.record.rate, null);
    assert.ok(r.buckets.every((b) => b.count === 0 && b.pct === 0));
    assert.ok(r.banners.every((b) => b.verdict === null && b.avg === null));
  }
  assert.equal(luckReport([], null).buckets.length, 0);
});

test('single 5-star: shows numbers but no verdict', () => {
  const r = luckReport([e('A', 62, true)], cfg);
  assert.equal(r.sample, 1);
  assert.equal(r.enough, false);
  assert.equal(r.avg, 62);
  assert.equal(r.banners[0].verdict, null);
  assert.equal(r.banners[0].avg, 62);
  assert.deepEqual(r.record, { won: 1, lost: 0, guaranteed: 0, rate: 1 });
});

test('guaranteed after loss: null counts as guaranteed and is not in the rate', () => {
  const r = record([e('A', 80, false), e('B', 40, null), e('C', 70, true)]);
  assert.deepEqual(r, { won: 1, lost: 1, guaranteed: 1, rate: 0.5 });
  assert.deepEqual(record([e('B', 40, null)]), { won: 0, lost: 0, guaranteed: 1, rate: null });
  assert.deepEqual(record(undefined), { won: 0, lost: 0, guaranteed: 0, rate: null });
});

test('distribution buckets: boundaries, bar heights and out-of-range pity', () => {
  const b = buckets([e('a', 1), e('b', 10), e('c', 11), e('d', 90), e('e', 74), e('f', 75), e('g', 91), e('h', 0), e('i', NaN)], cfg);
  assert.equal(b.length, 9);
  assert.deepEqual([b[0].from, b[0].to, b[0].count], [1, 10, 2]);
  assert.deepEqual([b[1].from, b[1].to, b[1].count], [11, 20, 1]);
  assert.deepEqual([b[7].from, b[7].to, b[7].count], [71, 80, 2]);
  assert.deepEqual([b[8].from, b[8].to, b[8].count], [81, 90, 1]);
  assert.equal(b[0].pct, 100);
  assert.equal(b[1].pct, 50);
  assert.equal(buckets([e('a', 5)], { banners: [{ id: 'x', hard: 95, soft: 80 }] }).length, 10);
});

test('verdict needs enough 5-stars; early vs late against soft pity', () => {
  assert.equal(MIN_FOR_VERDICT, 3);
  const early = luckReport([e('a', 50, true), e('b', 60, true)], cfg);
  assert.equal(early.banners[0].verdict, null);
  const three = luckReport([e('a', 50, true), e('b', 60, true), e('c', 40, true)], cfg);
  assert.equal(three.enough, true);
  assert.equal(three.banners[0].verdict, 'early');
  assert.equal(three.banners[0].avg, 50);
  const late = luckReport([e('a', 80, false), e('b', 78, true), e('c', 76, null)], cfg);
  assert.equal(late.banners[0].verdict, 'late');
  assert.equal(late.banners[0].softHits, 3);
  assert.equal(late.banners[0].hardHits, 0);
  assert.equal(luckReport([e('a', 90), e('b', 90), e('c', 90)], cfg).banners[0].hardHits, 3);
});

test('multiple banners are judged separately against their own soft pity', () => {
  const log = [e('a', 70, true), e('b', 70, true), e('c', 70, true), e('w1', 70, true, '2026-12-02', 'weapon'), e('w2', 70, true, '2026-12-03', 'weapon'), e('w3', 70, true, '2026-12-04', 'weapon')];
  const r = luckReport(log, cfg);
  assert.equal(r.sample, 6);
  assert.equal(r.banners[0].verdict, 'early'); // 70 < 74
  assert.equal(r.banners[1].verdict, 'late'); // 70 >= 63
  assert.equal(r.banners[1].count, 3);
  assert.equal(r.latest[0].name, 'w3');
});

test('latest: newest first, capped at 5, later add wins on equal date', () => {
  const log = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((n, i) => e(n, 10 + i, true, i < 2 ? '2026-11-01' : '2026-12-01'));
  const r = luckReport(log, cfg);
  assert.equal(r.latest.length, 5);
  assert.deepEqual(r.latest.map((x) => x.name), ['g', 'f', 'e', 'd', 'c']);
});

test('entries for unknown banners or bad pity are ignored', () => {
  const r = luckReport([e('a', 50, true, '2026-12-01', 'gone'), e('b', -3, true), e('c', 'x', true)], cfg);
  assert.equal(r.sample, 0);
});

test('other game config: different hard pity and bucket count', () => {
  const hsr = { banners: [{ id: 'character', name: 'Character', hard: 90, soft: 74 }, { id: 'lc', name: 'Light cone', hard: 80, soft: 66 }] };
  const zzz = { banners: [{ id: 'agent', name: 'Agent', hard: 90, soft: 74 }, { id: 'engine', name: 'Engine', hard: 80, soft: 65 }, { id: 'bangboo', name: 'Bangboo', hard: 100, soft: 80 }] };
  assert.equal(luckReport([], zzz).buckets.length, 10);
  const r = luckReport([e('a', 66, true, '2026-12-01', 'lc'), e('b', 66, true, '2026-12-01', 'lc'), e('c', 66, true, '2026-12-01', 'lc')], hsr);
  assert.equal(r.banners[1].verdict, 'late');
  assert.equal(r.buckets[6].count, 3);
});
