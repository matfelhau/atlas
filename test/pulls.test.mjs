import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalPulls, pityStatus, stats, combined, recent, addPull, applyPulls, validDay } from '../src/pulls.js';

const cfg = { currency: 'P', item: 'F', banners: [{ id: 'character', name: 'C', hard: 90, soft: 74, guarantee: true }, { id: 'weapon', name: 'W', hard: 80, soft: 63, guarantee: true }] };
const e = (name, pity, won5050, date = '2026-12-01', banner = 'character') => ({ name, pity, won5050, date, banner });

test('totalPulls: items plus whole pulls from currency, bad input counts as 0', () => {
  assert.equal(totalPulls({ currency: 3200, items: 5 }), 25);
  assert.equal(totalPulls({ currency: 159, items: 0 }), 0);
  assert.equal(totalPulls({ currency: 320 }, 80), 4);
  assert.equal(totalPulls({ currency: 320 }), 2);
  assert.equal(totalPulls({ items: 3 }), 3);
  assert.equal(totalPulls({ currency: 0, items: 0 }), 0); // kjent null
  assert.equal(totalPulls({ currency: -5, items: NaN }), 0);
  assert.equal(totalPulls({ currency: 320 }, 0), 2); // ugyldig rate faller tilbake til 160
});

test('pityStatus: soft and hard markers, clamped', () => {
  const b = cfg.banners[0];
  assert.deepEqual(pityStatus(0, b), { pity: 0, hard: 90, soft: 74, inSoft: false, atHard: false, left: 90, pct: 0, softPct: (74 / 90) * 100 });
  assert.equal(pityStatus(73, b).inSoft, false);
  assert.equal(pityStatus(74, b).inSoft, true);
  assert.equal(pityStatus(90, b).atHard, true);
  assert.equal(pityStatus(500, b).pity, 90);
  assert.equal(pityStatus(-3, b).pity, 0);
  assert.equal(pityStatus(undefined, b).pity, 0);
  assert.equal(pityStatus(NaN, b).left, 90);
});

test('stats: 50/50 rate ignores guaranteed, average pity, count', () => {
  const s = stats([e('a', 80, true), e('b', 60, false), e('c', 70, null), e('d', 50, true)]);
  assert.equal(s.count, 4);
  assert.equal(s.won, 2);
  assert.equal(s.lost, 1);
  assert.equal(s.rate, 2 / 3);
  assert.equal(s.avg, 65);
});

test('stats: empty, only guaranteed and bad input', () => {
  assert.deepEqual(stats([]), { count: 0, won: 0, lost: 0, rate: null, avg: null });
  assert.deepEqual(stats(undefined), { count: 0, won: 0, lost: 0, rate: null, avg: null });
  const g = stats([e('a', 90, null)]);
  assert.equal(g.rate, null);
  assert.equal(g.avg, 90);
  assert.equal(stats([null, { pity: 'x' }]).avg, null);
});

test('combined: merges logs from several games, skips unknown', () => {
  const all = { genshin: { log: [e('a', 70, true)] }, hsr: { log: [e('b', 50, false)] } };
  const c = combined(all, ['genshin', 'hsr', 'zzz']);
  assert.equal(c.count, 2);
  assert.equal(c.rate, 0.5);
  assert.equal(combined(undefined, ['genshin']).count, 0);
});

test('recent: newest date first, later entry first on equal date, limited', () => {
  const log = [e('old', 1, true, '2026-01-01'), e('x', 1, true, '2026-12-01'), e('y', 1, true, '2026-12-01'), e('mid', 1, true, '2026-06-01')];
  assert.deepEqual(recent(log, 3).map((x) => x.name), ['y', 'x', 'mid']);
  assert.deepEqual(recent(undefined), []);
});

test('addPull: resets pity, lost sets guarantee, won clears it, null consumes it', () => {
  const base = { pity: { character: 70, weapon: 10 }, log: [] };
  const lost = addPull(base, e('a', 70, false), cfg);
  assert.equal(lost.pity.character, 0);
  assert.equal(lost.pity.weapon, 10);
  assert.equal(lost.guaranteed.character, true);
  assert.equal(lost.log.length, 1);
  const g = addPull(lost, e('b', 40, null), cfg);
  assert.equal(g.guaranteed.character, undefined);
  const won = addPull(lost, e('c', 40, true), cfg);
  assert.equal(won.guaranteed.character, undefined);
  assert.equal(base.log.length, 0); // inndata uendret
  assert.equal(addPull(undefined, e('a', 5, true), cfg).log.length, 1);
});

test('addPull: invalid entries give null', () => {
  for (const bad of [e('', 5, true), e('a', 0, true), e('a', 91, true), e('a', 5.5, true), e('a', 5, true, '2026-02-30'), e('a', 5, true, 'x'), e('a', 5, true, '2026-12-01', 'nope'), null]) {
    assert.equal(addPull({}, bad, cfg), null, JSON.stringify(bad));
  }
  assert.notEqual(addPull({}, e('a', 80, true, '2026-12-01', 'weapon'), cfg), null);
  assert.equal(addPull({}, e('a', 81, true, '2026-12-01', 'weapon'), cfg), null); // hard pity 80 på våpenbanner
});

test('validDay: real calendar dates only', () => {
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(validDay('2027-02-29'), false);
  assert.equal(validDay('2026-13-01'), false);
  assert.equal(validDay(20261201), false);
});

test('applyPulls (renderer copy) accepts a valid value and rejects unknown games', () => {
  const games = [{ id: 'genshin', pulls: cfg }, { id: 'nte' }];
  assert.ok(applyPulls({}, games, 'genshin', { pity: { character: 5 } }).genshin);
  assert.equal(applyPulls({}, games, 'nte', { pity: { character: 5 } }), null);
});

test('totalPulls: a missing wallet or no numbers is unknown (null), never 0', () => {
  assert.equal(totalPulls(undefined), null);
  assert.equal(totalPulls(null), null);
  assert.equal(totalPulls({}), null);
  assert.equal(totalPulls({ currency: 'x', items: NaN }), null);
});

test('addPull on a path banner removes the points and keeps the name; pathFromForm never invents a 0 (spec 173)', async () => {
  const { addPull, pathFromForm } = await import('../src/pulls.js');
  const cfg = { banners: [{ id: 'weapon', name: 'W', hard: 80, soft: 63, path: { name: 'P', points: 'F', max: 2 } }, { id: 'character', name: 'C', hard: 90, soft: 74 }] };
  const entry = (banner) => ({ date: '2026-01-01', name: 'X', pity: 10, banner, won5050: null });
  const value = { path: { weapon: { points: 1, name: 'Test weapon' } } };
  assert.deepEqual(addPull(value, entry('weapon'), cfg).path, { weapon: { name: 'Test weapon' } });
  assert.deepEqual(addPull({ path: { weapon: { points: 1 } } }, entry('weapon'), cfg).path, {});
  assert.deepEqual(addPull(value, entry('character'), cfg).path, value.path);
  assert.equal('path' in addPull({}, entry('weapon'), cfg), false);
  assert.deepEqual(value.path.weapon.points, 1, 'input untouched');
  assert.deepEqual(pathFromForm({ weapon: { points: '0', name: ' N ' } }, cfg), { weapon: { points: 0, name: 'N' } });
  assert.deepEqual(pathFromForm({ weapon: { points: '', name: '' }, character: { points: '1' } }, cfg), {});
  for (const points of ['3', '-1', '1.5', 'a']) assert.deepEqual(pathFromForm({ weapon: { points, name: 'N' } }, cfg), { weapon: { name: 'N' } });
  assert.deepEqual(pathFromForm(undefined, cfg), {});
});
