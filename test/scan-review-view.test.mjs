import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cards, badge, parseInput, valueText } from '../src/scanReview.js';

const item = (over = {}) => ({ char: 'mualani', field: 'level', screen: 'attributes', at: 5, raw: '90', value: 90, conf: 55, options: [80, 98], ...over });
const review = { items: [item(), item({ char: 'furina', field: 'talents', value: [3, 7, 6], raw: '3/7/6', at: 9, options: [[3, 1, 6]] }), { junk: true }], choices: {} };

test('cards: one per valid open item, newest first, with titles and Use labels', () => {
  const c = cards(review, (id) => id.toUpperCase());
  assert.deepEqual(c.map((x) => x.title), ['FURINA · Talents', 'MUALANI · Level']);
  assert.deepEqual(c[0].options, [{ value: [3, 1, 6], label: 'Use 3 / 1 / 6' }]);
  assert.deepEqual(c[1].options.map((o) => o.label), ['Use 80', 'Use 98']);
  assert.deepEqual([c[1].raw, c[1].conf], ['90', 55]);
  assert.deepEqual(cards(undefined), []);
});

test('badge counts open items only', () => {
  assert.equal(badge(review), 2);
  assert.equal(badge(undefined), 0);
  assert.equal(badge({ items: [], choices: { 'a|level|1': 5 } }), 0);
});

test('parseInput validates with the field ranges', () => {
  assert.equal(parseInput('level', ' 85 '), 85);
  assert.equal(parseInput('level', '0'), null);
  assert.equal(parseInput('level', '101'), null);
  assert.equal(parseInput('level', 'abc'), null);
  assert.equal(parseInput('level', ''), null);
  assert.equal(parseInput('level', '8.5'), null);
  assert.equal(parseInput('cons', '0'), 0);
  assert.equal(parseInput('cons', '7'), null);
  assert.equal(parseInput('stat.cr', '45,2'), 45.2);
  // Tusenskille slik spillet viser det, ikke desimal.
  assert.equal(parseInput('stat.hp', '38,041'), 38041);
  assert.equal(parseInput('stat.em', '2,150'), 2150);
  assert.equal(parseInput('stat.hp', '1,234,567'), 1234567);
  assert.equal(parseInput('stat.hp', '38,04,1'), null);
  assert.equal(parseInput('level', '1,000'), null);
  assert.equal(parseInput('stat.cr', '-3'), null);
  assert.deepEqual(parseInput('talents', '8/8/9'), [8, 8, 9]);
  assert.deepEqual(parseInput('talents', '8 8 9'), [8, 8, 9]);
  assert.equal(parseInput('talents', '8/8'), null);
  assert.equal(parseInput('talents', '8/8/16'), null);
  assert.equal(valueText([1, 2, 3]), '1 / 2 / 3');
});
