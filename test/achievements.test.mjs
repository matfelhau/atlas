import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, evaluate, buildContext, realSessions, runs, patchDays, sortAchievements, summary, progressText } from '../src/achievements.js';

const H = 3_600_000;
const local = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const sess = (game, start, hours = 1, extra = {}) => ({ game, start, end: start + hours * H, ...extra });
const rule = (id) => RULES.find((r) => r.id === id);
const run = (id, input, now = local(2026, 12, 18)) => rule(id).progress(buildContext(input, now));

test('tomme data: ingenting er låst opp og alt har fremdrift 0', () => {
  for (const r of RULES) {
    const p = run(r.id, { sessions: [], owned: {}, games: [] });
    assert.equal(p.done, false, r.id);
    assert.equal(p.value, 0, r.id);
    assert.equal(p.at, null, r.id);
  }
  assert.doesNotThrow(() => evaluate(undefined));
  assert.doesNotThrow(() => evaluate({ sessions: [{ game: 'x' }, null], owned: 5 }));
});

test('night owl: akkurat 10 økter og lokal midnatt/05:00-grensene', () => {
  const nine = Array.from({ length: 9 }, (_, i) => sess('genshin', local(2026, 11, i + 1, 0, 0)));
  assert.deepEqual(run('night-owl', { sessions: nine }), { value: 9, goal: 10, done: false, at: null });
  const tenth = sess('genshin', local(2026, 11, 20, 4, 59));
  const p = run('night-owl', { sessions: [...nine, tenth] });
  assert.equal(p.done, true);
  assert.equal(p.at, tenth.start);
  // 05:00 og 23:59 teller ikke; 00:00 teller.
  const edge = [sess('a', local(2026, 11, 1, 5, 0)), sess('a', local(2026, 11, 2, 23, 59)), sess('a', local(2026, 11, 3, 0, 0))];
  assert.equal(run('night-owl', { sessions: edge }).value, 1);
});

test('triple threat: tre spill samme lokale dag, ikke over midnatt', () => {
  const day = local(2026, 12, 10, 10);
  const three = [sess('genshin', day), sess('hsr', day + 2 * H), sess('zzz', day + 4 * H)];
  const p = run('triple-threat', { sessions: three });
  assert.equal(p.done, true);
  assert.equal(p.at, three[2].start);
  // Samme spill to ganger gir ikke tre; to ulike spill på hver sin side av midnatt gir ikke tre.
  assert.equal(run('triple-threat', { sessions: [sess('a', day), sess('a', day + 3 * H), sess('b', day + 5 * H)] }).value, 2);
  const split = [sess('a', local(2026, 12, 10, 22)), sess('b', local(2026, 12, 11, 0, 30)), sess('c', local(2026, 12, 11, 23, 59), 0.5)];
  assert.equal(run('triple-threat', { sessions: split }).done, false);
});

test('triple threat: en økt over midnatt teller på begge dager', () => {
  const s = [sess('a', local(2026, 12, 10, 23), 2), sess('b', local(2026, 12, 11, 8)), sess('c', local(2026, 12, 11, 9))];
  assert.equal(run('triple-threat', { sessions: s }).done, true);
});

test('day one: serverdøgnet bytter 04:00 UTC+1 (03:00 UTC)', () => {
  const games = [{ id: 'genshin', patches: { known: [['7.3', '2026-12-16']] } }];
  // Patchdøgnet er [2026-12-16 03:00 UTC, 2026-12-17 03:00 UTC).
  const d = (h, mi = 0) => Date.UTC(2026, 11, 16, h, mi);
  const now = Date.UTC(2026, 11, 30);
  const hit = (start, hours = 0.5) => run('day-one', { sessions: [{ game: 'genshin', start, end: start + hours * H }], games }, now).done;
  assert.equal(hit(d(3, 0)), true);                       // akkurat ved resetten
  assert.equal(hit(d(2, 29), 0.5), false);                // slutter 02:59:00, før resetten
  assert.equal(hit(d(2, 30), 1), true);                   // går over resetten
  assert.equal(hit(Date.UTC(2026, 11, 17, 2, 59)), true); // siste minutt av døgnet
  assert.equal(hit(Date.UTC(2026, 11, 17, 3, 0)), false); // neste døgn
  // Feil spill eller patch i fremtiden gir ingenting.
  assert.equal(run('day-one', { sessions: [sess('hsr', d(5))], games }, now).done, false);
  assert.equal(run('day-one', { sessions: [sess('genshin', d(5))], games }, d(2)).done, false);
});

test('day one: tidspunkt og dårlige datoer', () => {
  const games = [{ id: 'g', patches: { known: [['1.0', 'ugyldig'], ['1.1', '2026-12-16']] } }];
  assert.equal(patchDays(games, Date.UTC(2027, 0, 1)).length, 1);
  assert.deepEqual(patchDays([{ id: 'g' }, null], 0), []);
  const start = Date.UTC(2026, 11, 16, 8);
  assert.equal(run('day-one', { sessions: [{ game: 'g', start, end: start + H }], games }, Date.UTC(2027, 0, 1)).at, start);
});

test('century: akkurat 100 timer, og tidspunktet grensen ble nådd', () => {
  const a = sess('genshin', local(2026, 1, 1), 60);
  const b = sess('hsr', local(2026, 2, 1), 40);
  const p = run('century', { sessions: [a, b] });
  assert.equal(p.done, true);
  assert.equal(p.at, b.end);
  assert.equal(p.value, 100);
  const c = sess('hsr', local(2026, 2, 1), 40 - 1 / 3600); // ett sekund for lite
  assert.equal(run('century', { sessions: [a, c] }).done, false);
  const d = sess('hsr', local(2026, 2, 1), 50);
  assert.equal(run('century', { sessions: [a, d] }).at, d.start + 40 * H);
});

test('marathon: akkurat 4 timer teller, litt under gjør ikke', () => {
  const s = sess('genshin', local(2026, 12, 1, 10), 4);
  assert.deepEqual(run('marathon', { sessions: [s] }), { value: 4, goal: 4, done: true, at: s.end });
  const short = sess('genshin', local(2026, 12, 1, 10), 4 - 1 / 3600);
  const p = run('marathon', { sessions: [short] });
  assert.equal(p.done, false);
  assert.ok(p.value < 4 && p.value > 3.99);
  // Flere korte økter bak hverandre er ikke én økt.
  assert.equal(run('marathon', { sessions: [sess('a', local(2026, 12, 1, 10), 2), sess('a', local(2026, 12, 1, 12), 2)] }).done, false);
});

test('collector: 50 eide figurer på tvers av spill, duplikater og dårlig input teller ikke', () => {
  const ids = (n, p) => Array.from({ length: n }, (_, i) => `${p}${i}`);
  assert.equal(run('collector', { owned: { genshin: ids(30, 'a'), hsr: ids(19, 'b') } }).done, false);
  const p = run('collector', { owned: { genshin: ids(30, 'a'), hsr: ids(20, 'b') } });
  assert.deepEqual(p, { value: 50, goal: 50, done: true, at: null });
  assert.equal(run('collector', { owned: { genshin: [...ids(3, 'a'), ...ids(3, 'a')], hsr: 'x', zzz: null } }).value, 3);
});

test('streak 7 og 30: akkurat grensen, hull og dato for når rekken ble nådd', () => {
  const days = (n, from = 1) => Array.from({ length: n }, (_, i) => sess('genshin', local(2026, 11, from + i, 20)));
  const six = run('streak-7', { sessions: days(6) });
  assert.deepEqual([six.value, six.done], [6, false]);
  const seven = run('streak-7', { sessions: days(7) });
  assert.equal(seven.done, true);
  assert.equal(seven.at, local(2026, 11, 7, 0));
  const gap = [...days(3), ...days(4, 5)];
  assert.equal(run('streak-7', { sessions: gap }).done, false);
  assert.equal(run('streak-30', { sessions: days(29) }).done, false);
  assert.equal(run('streak-30', { sessions: [...days(30)] }).done, true);
  // En økt over midnatt fyller to dager.
  assert.equal(runs([local(2026, 3, 28, 0), local(2026, 3, 29, 0), local(2026, 3, 30, 0)], 3).at, local(2026, 3, 30, 0));
  assert.deepEqual(runs([], 3), { best: 0, at: null });
});

test('demo-økter låser ikke opp noe når ekte data finnes, men teller alene', () => {
  const demo = Array.from({ length: 10 }, (_, i) => sess('genshin', local(2026, 11, i + 1, 1), 5, { demo: true }));
  assert.equal(run('night-owl', { sessions: demo }).done, true);
  assert.equal(run('marathon', { sessions: demo }).done, true);
  const mixed = [...demo, sess('genshin', local(2026, 12, 1, 12), 1)];
  assert.equal(run('night-owl', { sessions: mixed }).value, 0);
  assert.equal(run('marathon', { sessions: mixed }).done, false);
  assert.deepEqual(realSessions(mixed).map((s) => s.demo), [undefined]);
});

test('sortering: låst opp først (nyeste først), så etter fremdrift', () => {
  const l = sortAchievements([
    { id: 'a', done: false, value: 1, goal: 10 },
    { id: 'b', done: true, value: 1, goal: 1, at: 100 },
    { id: 'c', done: false, value: 9, goal: 10 },
    { id: 'd', done: true, value: 1, goal: 1, at: 200 },
  ]);
  assert.deepEqual(l.map((x) => x.id), ['d', 'b', 'c', 'a']);
});

test('evaluate, summary og tekst', () => {
  const s = [sess('genshin', local(2026, 12, 1, 10), 5), sess('genshin', local(2026, 11, 1, 10), 1)];
  const list = evaluate({ sessions: s, owned: {}, games: [] }, local(2026, 12, 18));
  assert.equal(list.length, RULES.length);
  assert.equal(list[0].id, 'marathon');
  const sum = summary(list, local(2026, 12, 18));
  assert.equal(sum.earned, 1);
  assert.equal(sum.thisMonth, 1);
  assert.equal(sum.latest.id, 'marathon');
  assert.ok(sum.next);
  assert.deepEqual(summary([], 0), { earned: 0, total: 0, thisMonth: 0, latest: null, next: null });
  assert.equal(progressText({ value: 2.5, goal: 4, unit: 'h' }), '2.5 / 4h');
  assert.equal(progressText({ value: 3, goal: 10, unit: '' }), '3 / 10');
});
