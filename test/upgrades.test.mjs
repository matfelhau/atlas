import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookTier, stepCost, domainOpen, finishDates, move, serverDay, valid, levelExp, DOMAIN_RUN, SERVER } from '../src/upgrades.js';

const details = {
  materials: {
    104304: { name: 'Teachings of Resistance', days: ['Tuesday', 'Friday', 'Sunday'] },
    104305: { name: 'Guide to Resistance', days: ['Tuesday', 'Friday', 'Sunday'] },
    104306: { name: 'Philosophies of Resistance', days: ['Tuesday', 'Friday', 'Sunday'] },
  },
  characters: { bennett: { costs: { talent: {
    lvl2: [[202, 12500], [104304, 3]],
    lvl3: [[202, 17500], [104305, 2]],
    lvl7: [[202, 120000], [104306, 4], [113003, 1]],
  } } } },
};
const talent = (to, from = 1) => ({ id: 'a', char: 'bennett', kind: 'talent', slot: 1, from, to });

test('talent step cost uses books and weekly boss', () => {
  // 3 grønne bøker = 3 grønn-ekvivalenter -> 1 runde (20 resin).
  assert.deepEqual(stepCost(talent(2), details), { resin: DOMAIN_RUN, days: [2, 5, 0] });
  // Nivå 7: 4 gull (36) = 6 runder + ett bosskamp (30).
  assert.equal(stepCost(talent(7, 6), details).resin, 6 * 20 + 30);
  assert.deepEqual(stepCost(talent(7, 6), details).days, [2, 5, 0]);
});

test('level step uses ley lines and any day', () => {
  const c = stepCost({ id: 'b', char: 'bennett', kind: 'level', from: 80, to: 90 }, details);
  assert.equal(c.days, null);
  assert.equal(c.resin, Math.ceil(levelExp(80, 90) / 40000) * 20);
  assert.ok(c.resin > 0);
});

test('bad or empty input costs nothing', () => {
  for (const bad of [null, {}, talent(1), talent(11, 9), { ...talent(3), slot: 5 }, { id: 'x', char: 'bennett', kind: 'level', from: 90, to: 91 }]) {
    assert.equal(valid(bad), false);
    assert.deepEqual(stepCost(bad, details), { resin: null, days: null, unknown: true });
  }
});

test('missing talent costs are unknown, never 0; level steps never are', () => {
  const U = { resin: null, days: null, unknown: true };
  assert.deepEqual(stepCost(talent(3), null), U);
  assert.deepEqual(stepCost({ ...talent(3), char: 'nobody' }, details), U);
  assert.deepEqual(stepCost(talent(4), details), U); // lvl4 mangler midt i spennet
  assert.deepEqual(stepCost(talent(7, 5), details), U); // lvl6 mangler
  assert.equal(stepCost(talent(3), details).unknown, undefined);
  const lvl = stepCost({ id: 'l', char: 'nobody', kind: 'level', from: 1, to: 20 }, null);
  assert.equal(lvl.unknown, undefined);
  assert.ok(lvl.resin > 0);
});

test('finishDates gives null for an unknown cost and still dates the others', () => {
  const from = new Date('2026-12-15T12:00:00Z');
  const out = finishDates([{ resin: null, days: null, unknown: true }, { resin: 160, days: null }, { resin: 200, days: null }], 160, from);
  assert.deepEqual(out, [null, '2026-12-15', '2026-12-17']);
  assert.deepEqual(finishDates([{ resin: null, days: null, unknown: true }], 160, from), [null]);
});

test('domainOpen follows weekday with Sunday always open', () => {
  const tue = new Date('2026-12-15T12:00:00Z'); // tirsdag
  const wed = new Date('2026-12-16T12:00:00Z');
  const sun = new Date('2026-12-20T12:00:00Z');
  assert.equal(domainOpen(tue, [2, 5]), true);
  assert.equal(domainOpen(wed, [2, 5]), false);
  assert.equal(domainOpen(sun, [2, 5]), true);
  assert.equal(domainOpen(wed, null), true);
  assert.equal(domainOpen(wed, []), true);
});

test('daily reset at 04:00 server time decides the day', () => {
  // Server UTC+1: tirsdag 03:59 UTC+1 er fortsatt mandag, 04:00 er tirsdag.
  assert.equal(domainOpen(new Date('2026-12-15T02:59:00Z'), [2]), false); // 03:59 +1 -> mandag
  assert.equal(domainOpen(new Date('2026-12-15T03:00:00Z'), [2]), true);  // 04:00 +1 -> tirsdag
  // Natt til søndag: lørdag før 04:00 er lørdag, så ikke "søndag, alt åpent".
  assert.equal(domainOpen(new Date('2026-12-19T22:00:00Z'), [2]), false); // 23:00 lørdag
  assert.equal(domainOpen(new Date('2026-12-20T02:59:00Z'), [2]), false);
  assert.equal(domainOpen(new Date('2026-12-20T03:00:00Z'), [2]), true);  // søndag 04:00
  // Parametre: Asia (UTC+8), reset 04:00 -> 20:00 UTC.
  const asia = { reset: 4, offset: 8 };
  assert.equal(domainOpen(new Date('2026-12-14T19:59:00Z'), [2], asia), false);
  assert.equal(domainOpen(new Date('2026-12-14T20:00:00Z'), [2], asia), true);
  assert.equal(serverDay(new Date('2026-12-15T03:00:00Z'), SERVER) - serverDay(new Date('2026-12-15T02:59:00Z'), SERVER), 1);
});

test('finishDates spend 160 resin a day in queue order', () => {
  const from = new Date('2026-12-15T12:00:00Z'); // tirsdag
  const out = finishDates([{ resin: 0, days: null }, { resin: 160, days: null }, { resin: 200, days: null }], 160, from);
  assert.deepEqual(out, ['2026-12-15', '2026-12-15', '2026-12-17']);
});

test('finishDates waits for open days and lets later steps pass blocked ones', () => {
  const from = new Date('2026-12-15T12:00:00Z'); // tirsdag
  // Første trenger torsdag (4)/søndag; andre kan gjøres hver dag.
  const out = finishDates([{ resin: 100, days: [4] }, { resin: 100, days: null }], 160, from);
  assert.equal(out[1], '2026-12-15');
  assert.equal(out[0], '2026-12-17'); // torsdag
  // Ingenting åpent aldri-dager: tom liste betyr alltid åpen; urealistisk kø gir null.
  assert.deepEqual(finishDates([{ resin: 1e6, days: null }], 160, from), [null]);
});

test('finishDates handles empty queue and zero income', () => {
  assert.deepEqual(finishDates([], 160, Date.now()), []);
  assert.deepEqual(finishDates([{ resin: 10, days: null }], 0, Date.now()), [null]);
});

test('move swaps neighbours and ignores invalid moves', () => {
  const l = ['a', 'b', 'c'];
  assert.deepEqual(move(l, 1, 'up'), ['b', 'a', 'c']);
  assert.deepEqual(move(l, 1, 'down'), ['a', 'c', 'b']);
  assert.deepEqual(move(l, 0, 'up'), l);
  assert.deepEqual(move(l, 2, 'down'), l);
  assert.deepEqual(move(l, 9, 'up'), l);
  assert.deepEqual(move([], 0, 'down'), []);
  assert.deepEqual(move(null, 0, 'down'), []);
  assert.deepEqual(l, ['a', 'b', 'c'], 'input is not mutated');
});

test('newer book series (id 104320 and up) count, using the real data', async () => {
  const { readFileSync } = await import('node:fs');
  const real = JSON.parse(readFileSync(new URL('../src/data/genshin-details.json', import.meta.url)));
  // Crown of Insight (104319) er ikke en bok.
  assert.equal(bookTier(104319, real.materials), 0);
  assert.equal(bookTier(104320, real.materials), 1);
  assert.equal(bookTier(104322, real.materials), 9);
  assert.equal(bookTier(104359, real.materials), 1);
  assert.equal(bookTier(104361, real.materials), 9);
  const aino = stepCost({ id: 'x', char: 'aino', kind: 'talent', slot: 1, from: 1, to: 10 }, real);
  assert.ok(aino.resin > 0);
  assert.ok(aino.days && aino.days.length === 3 && aino.days.includes(0));
  assert.equal(bookTier(1, null), 0);
});

test('every catalogued teaching and guide converts only to its matching next tier', async () => {
  const { bookConversions } = await import('../src/upgrades.js');
  const { materials } = (await import('../src/data/genshin-details.json', { with: { type: 'json' } })).default;
  const pairs = bookConversions(materials);
  const source = Object.keys(materials).filter(id => [1, 3].includes(bookTier(id, materials)));
  assert.ok(source.length > 0);
  assert.deepEqual(pairs.map(p => p.from).sort(), source.sort());
  for (const { from, to, ratio } of pairs) {
    assert.equal(ratio, 3);
    assert.equal(bookTier(to, materials), bookTier(from, materials) * 3);
    assert.equal(materials[from].name.split(' ').slice(2).join(' '), materials[to].name.split(' ').slice(2).join(' '));
  }
});
