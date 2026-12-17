import { test } from 'node:test';
import assert from 'node:assert/strict';
import { obtainedDate, groupByMonth, collectionItems, monthOf, validMonth } from '../src/collection.js';

const local = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
const char = { gameId: 'genshin', id: 'hu-tao', rarity: 5 };
const banners = { genshin: [{ featured: ['hu_tao'], start: local(2021, 3, 2), end: local(2021, 3, 16) }] };

test('manuell dato slår historikk og banner', () => {
  const s = {
    obtained: { genshin: { 'hu-tao': { date: '2022-01', how: 'rerun' } } },
    history: { genshin: { 'hu-tao': [{ at: local(2023, 5, 5) }] } },
    banners,
  };
  assert.deepEqual(obtainedDate(char, s), { month: '2022-01', source: 'manual', how: 'rerun' });
});

test('historikk slår banner og bruker det første bildet', () => {
  const s = { history: { genshin: { 77: [{ at: local(2023, 6, 1) }, { at: local(2023, 4, 9) }] } }, banners };
  const r = obtainedDate({ ...char, historyId: 77 }, s);
  assert.equal(r.month, '2023-04');
  assert.equal(r.source, 'history');
});

test('banner brukes bare for 5-stjerner', () => {
  assert.deepEqual(obtainedDate(char, { banners }), { month: '2021-03', source: 'banner', how: 'banner', at: local(2021, 3, 2) });
  assert.equal(obtainedDate({ ...char, rarity: 4 }, { banners }).month, null);
});

test('ukjent uten kilder, og med dårlig input', () => {
  assert.deepEqual(obtainedDate(char, {}), { month: null, source: null, how: null });
  assert.equal(obtainedDate(char).month, null);
  const bad = { obtained: { genshin: { 'hu-tao': { date: '2022-13', how: 'x' } } }, history: { genshin: { 'hu-tao': 'nope' } } };
  assert.deepEqual(obtainedDate(char, bad), { month: null, source: null, how: null });
});

test('how fra bruker gjelder også uten manuell dato', () => {
  const s = { obtained: { genshin: { 'hu-tao': { how: 'lost' } } }, banners };
  const r = obtainedDate(char, s);
  assert.equal(r.how, 'lost');
  assert.equal(r.month, '2021-03');
});

test('månedsskifte i lokal tid', () => {
  assert.equal(monthOf(local(2024, 1, 31, 23, 59)), '2024-01');
  assert.equal(monthOf(local(2024, 2, 1, 0, 0)), '2024-02');
  assert.equal(monthOf(local(2023, 12, 31, 23, 59)), '2023-12');
  assert.equal(monthOf(NaN), null);
  assert.equal(monthOf('x'), null);
  assert.ok(validMonth('2024-02') && !validMonth('2024-2') && !validMonth('2024-00'));
});

test('groupByMonth: nyeste først, ukjent sist, tom liste', () => {
  assert.deepEqual(groupByMonth([]), []);
  assert.deepEqual(groupByMonth(undefined), []);
  const g = groupByMonth([
    { name: 'B', month: '2023-02', at: 1 },
    { name: 'U', month: null },
    { name: 'A', month: '2023-12' },
    { name: 'C', month: '2023-02', at: 5 },
    { name: 'D', month: '2023-02', at: 5 },
  ]);
  assert.deepEqual(g.map((x) => x.month), ['2023-12', '2023-02', null]);
  assert.deepEqual(g[1].items.map((x) => x.name), ['C', 'D', 'B']);
});

test('flere spill i samme tidslinje', () => {
  const groups = [
    { game: { id: 'genshin' }, characters: [{ id: 'hu-tao', name: 'Hu Tao', rarity: 5 }, { id: 'amber', name: 'Amber', rarity: 4 }] },
    { game: { id: 'hsr' }, characters: [{ id: 'kafka', name: 'Kafka', rarity: 5 }] },
  ];
  const sources = {
    obtained: { hsr: { kafka: { date: '2021-03' } } },
    history: { genshin: { amber: [{ at: local(2024, 7, 3) }] } },
    banners,
  };
  const items = collectionItems(groups, { genshin: ['hu-tao', 'amber', 'ghost'], hsr: ['kafka'] }, sources);
  assert.equal(items.length, 3);
  const g = groupByMonth(items);
  assert.deepEqual(g.map((x) => x.month), ['2024-07', '2021-03']);
  assert.deepEqual(g[1].items.map((x) => x.gameId).sort(), ['genshin', 'hsr']);
});

test('ingen eide karakterer gir tom tidslinje', () => {
  assert.deepEqual(groupByMonth(collectionItems([{ game: { id: 'genshin' }, characters: [{ id: 'a', name: 'A' }] }], {}, {})), []);
});
