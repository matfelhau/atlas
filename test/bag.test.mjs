import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needByMaterial, rows, kpis, bagHint } from '../src/bag.js';

const details = {
  materials: {
    202: { name: 'Mora' },
    104301: { name: 'Teachings of Freedom' },
    104302: { name: 'Guide to Freedom' },
    104303: { name: 'Philosophies of Freedom' },
    112038: { name: 'Whopperflower Nectar' },
    113003: { name: "Dvalin's Plume" },
  },
  characters: {
    furina: { costs: { talent: { lvl2: [[202, 12500], [104301, 3]], lvl3: [[202, 17500], [104302, 2]] } } },
    neuvillette: { costs: { talent: { lvl2: [[202, 12500], [104301, 3]], lvl3: [[104302, 2]], lvl4: [[104302, 4], [113003, 1]] } } },
  },
};
const t = (char, to, from = 1) => ({ id: `${char}${to}`, char, kind: 'talent', slot: 0, from, to });
const item = (count, over = {}) => ({ count, at: 1_766_000_000_000, conf: 95, src: 'scan', ...over });

test('needByMaterial sums two characters, skips EXP and Mora, and is empty without a queue', () => {
  const need = needByMaterial([t('furina', 3), t('neuvillette', 4), { id: 'lv', char: 'furina', kind: 'level', from: 80, to: 90 }], details);
  assert.deepEqual(need, { 104301: 6, 104302: 8, 113003: 1 });
  assert.equal('exp' in need || 202 in need, false);
  assert.deepEqual(needByMaterial([], details), {});
  assert.deepEqual(needByMaterial(null, details), {});
});

test('rows: short, enough, not needed and not read', () => {
  const needs = { 104301: 27, 104302: 18, 113003: 1 };
  const bag = { items: { 104301: item(12), 104302: item(46), 112038: item(9) }, held: {} };
  const by = Object.fromEntries(rows(bag, needs, details).map((r) => [r.id, r]));
  assert.deepEqual([by[104301].state, by[104301].short, by[104301].have, by[104301].need], ['short', 15, 12, 27]);
  assert.deepEqual([by[104302].state, by[104302].short], ['enough', 0]);
  assert.deepEqual([by[112038].state, by[112038].need], ['not-needed', 0]);
  assert.deepEqual([by[113003].state, by[113003].have, by[113003].level, by[113003].at], ['not-read', null, null, null]);
  assert.equal(by[104301].name, 'Teachings of Freedom');
});

test('rows: a count equal to the need is enough, and an unknown material gets a placeholder name', () => {
  const r = rows({ items: { 104301: item(5), 999: item(1) } }, { 104301: 5 }, details);
  assert.equal(r.find((x) => x.id === '104301').state, 'enough');
  assert.equal(r.find((x) => x.id === '999').name, 'Material 999');
});

test('rows: levels high from 85, medium from 70 to 84, not rated for null, typed for manual', () => {
  const bag = { items: { 1: item(1, { conf: 85 }), 2: item(1, { conf: 84 }), 3: item(1, { conf: 70 }), 4: item(1, { conf: null }), 5: item(1, { src: 'manual', conf: null }) } };
  const lv = Object.fromEntries(rows(bag, {}, details).map((r) => [r.id, r.level]));
  assert.deepEqual(lv, { 1: 'high', 2: 'medium', 3: 'medium', 4: 'unrated', 5: 'typed' });
});

test('rows: a held value keeps the stored count and shows the held line data', () => {
  const bag = { items: { 104302: item(12) }, held: { 104302: { value: 21, conf: 50, at: 9 }, 112038: { value: 4, conf: 40, at: 9 } } };
  const r = rows(bag, { 104302: 18 }, details);
  const a = r.find((x) => x.id === '104302');
  assert.deepEqual([a.have, a.held.value, a.state], [12, 21, 'short']);
  const b = r.find((x) => x.id === '112038');
  assert.deepEqual([b.have, b.held.value, b.state], [null, 4, 'not-read']);
});

test('rows are sorted: short by largest shortfall, then held, then needed with no count, then the rest by name', () => {
  const bag = {
    items: { 104301: item(0), 104302: item(10), 113003: item(50), 999: item(1) },
    held: { 112038: { value: 3, conf: 40, at: 1 } },
  };
  const needs = { 104301: 4, 104302: 20, 113003: 1, 104303: 2 };
  assert.deepEqual(rows(bag, needs, details).map((r) => r.id), ['104302', '104301', '112038', '104303', '113003', '999']);
});

test('rows with nothing at all is empty, and a need of zero does not make a row', () => {
  assert.deepEqual(rows(undefined, undefined, details), []);
  assert.deepEqual(rows({ items: {}, held: {} }, { 104301: 0 }, details), []);
});

test('kpis counts items read, short rows and held values', () => {
  const bag = { items: { 104301: item(1), 104302: item(99) }, held: { 112038: { value: 3, conf: 40, at: 1 } } };
  const list = rows(bag, { 104301: 5, 104302: 5, 113003: 1 }, details);
  assert.deepEqual(kpis(list), { items: 2, short: 1, check: 1 });
  assert.deepEqual(kpis([]), { items: 0, short: 0, check: 0 });
});

test('bagHint gives the saved count and its date, and nothing for held or missing materials', () => {
  const bag = { items: { 104302: item(12) }, held: { 112038: { value: 4, conf: 40, at: 9 } } };
  assert.deepEqual(bagHint(bag, 104302), { count: 12, at: 1_766_000_000_000 });
  assert.deepEqual(bagHint(bag, '104302'), { count: 12, at: 1_766_000_000_000 });
  assert.equal(bagHint(bag, 112038), null);
  assert.equal(bagHint(bag, 1), null);
  assert.equal(bagHint(undefined, 1), null);
});
