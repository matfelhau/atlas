import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupBySource, resinSaved } from '../src/sharedFarming.js';
import { DOMAIN_RUN, BOSS_RUN, BOOKS_PER_RUN, SERVER, serverDay } from '../src/upgrades.js';

const JUSTICE = ['Tuesday', 'Friday', 'Sunday'];
const details = {
  materials: {
    104341: { name: 'Teachings of Justice', days: JUSTICE },
    104342: { name: 'Guide to Justice', days: JUSTICE },
    104343: { name: 'Philosophies of Justice', days: JUSTICE },
    104344: { name: 'Teachings of Order', days: ['Wednesday', 'Saturday', 'Sunday'] },
    113003: { name: "Dvalin's Plume", days: [] },
    112038: { name: 'Whopperflower Nectar', days: [] },
  },
  characters: {
    furina: { costs: { talent: { lvl2: [[202, 12500], [104341, 3]], lvl3: [[202, 17500], [104342, 2]] } } },
    neuvillette: { costs: { talent: { lvl2: [[202, 12500], [104341, 3]], lvl3: [[202, 17500], [104342, 2]], lvl4: [[104342, 4], [113003, 1]] } } },
    lyney: { costs: { talent: { lvl2: [[104344, 3]] } } },
    odd: { costs: { talent: { lvl2: [[999999, 2], [112038, 6]] } } },
  },
};
const t = (char, to, id = char, from = 1) => ({ id, char, kind: 'talent', slot: 0, from, to });
// 2026-12-15 is a Tuesday. 12:00 UTC is well inside the server day for the default (UTC+1, reset 04:00).
const TUE = Date.UTC(2026, 11, 15, 12);

test('two characters needing the same book series give one group with both', () => {
  const groups = groupBySource([t('furina', 3), t('neuvillette', 3)], details, TUE);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].chars, ['furina', 'neuvillette']);
  assert.equal(groups[0].source.kind, 'domain');
  assert.equal(groups[0].source.name, 'Justice books');
  assert.deepEqual(groups[0].source.weekdays, [0, 2, 5]);
  assert.deepEqual(groups[0].items, [{ materialId: 104341, need: 6 }, { materialId: 104342, need: 4 }]);
  assert.equal(groups[0].openToday, true);
});

test('a group helping a single character is kept', () => {
  const groups = groupBySource([t('lyney', 2)], details, TUE);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].chars.length, 1);
});

test('domain opens by weekday across the 04:00 server reset', () => {
  const q = [t('furina', 3)];
  // Wednesday 2026-12-16 03:00 server time (02:00 UTC) still counts as Tuesday: open.
  assert.equal(groupBySource(q, details, Date.UTC(2026, 11, 16, 2))[0].openToday, true);
  // Wednesday 04:00 server time (03:00 UTC): closed, and it opens again on Friday.
  const wed = groupBySource(q, details, Date.UTC(2026, 11, 16, 3))[0];
  assert.equal(wed.openToday, false);
  assert.equal(wed.opensIn, 2);
  assert.equal(serverDay(Date.UTC(2026, 11, 16, 2), SERVER) + 1, serverDay(Date.UTC(2026, 11, 16, 3), SERVER));
  // Sunday everything is open.
  assert.equal(groupBySource(q, details, Date.UTC(2026, 11, 20, 12))[0].openToday, true);
});

test('groups sort by characters helped, then by how soon the domain opens', () => {
  const q = [t('lyney', 2), t('furina', 3), t('neuvillette', 3)];
  const g = groupBySource(q, details, TUE).filter((x) => x.source.kind === 'domain');
  assert.deepEqual(g.map((x) => x.source.name), ['Justice books', 'Order books']);
  // Only single-character groups: open-today one first.
  const g2 = groupBySource([t('lyney', 2), t('furina', 3)], details, TUE);
  assert.equal(g2[0].source.name, 'Justice books');
});

test('resin saved = separate runs minus shared runs, never negative', () => {
  const groups = groupBySource([t('furina', 3), t('neuvillette', 3)], details, TUE);
  // Each needs 3 + 2*3 = 9 green books -> ceil(9/6.6) = 2 runs alone; together 18 -> ceil(18/6.6) = 3 runs.
  assert.equal(groups[0].runs, Math.ceil(18 / BOOKS_PER_RUN));
  assert.equal(groups[0].resin, 3 * DOMAIN_RUN);
  assert.deepEqual(resinSaved(groups), { separate: 4 * DOMAIN_RUN, shared: 3 * DOMAIN_RUN, saved: DOMAIN_RUN });
  assert.deepEqual(resinSaved([]), { separate: 0, shared: 0, saved: 0 });
  assert.equal(resinSaved([{ separate: 20, resin: 60 }]).saved, 0);
});

test('weekly boss is its own group at full price and the ley line is shared by level steps', () => {
  const q = [t('neuvillette', 4), { id: 'l1', char: 'furina', kind: 'level', from: 1, to: 20 }, { id: 'l2', char: 'neuvillette', kind: 'level', from: 1, to: 20 }];
  const groups = groupBySource(q, details, TUE);
  const boss = groups.find((g) => g.source.kind === 'weekly-boss');
  assert.equal(boss.resin, BOSS_RUN);
  assert.equal(boss.source.weekdays, undefined);
  const ley = groups.find((g) => g.source.kind === 'leyline');
  assert.deepEqual(ley.chars, ['furina', 'neuvillette']);
  assert.equal(ley.resin, ley.runs * DOMAIN_RUN);
});

test('an unknown material goes under Other and nothing is invented', () => {
  const groups = groupBySource([t('odd', 2)], details, TUE);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].source.kind, 'other');
  assert.equal(groups[0].runs, 0);
  assert.equal(groups[0].resin, 0);
  assert.deepEqual(groups[0].items.map((i) => i.materialId).sort(), [112038, 999999]);
  assert.equal(groups[0].source.weekdays, undefined);
});

test('empty or invalid plan returns no groups', () => {
  assert.deepEqual(groupBySource([], details, TUE), []);
  assert.deepEqual(groupBySource(undefined, details, TUE), []);
  assert.deepEqual(groupBySource([{ id: 'x', char: 'furina', kind: 'talent', slot: 0, from: 5, to: 2 }], details, TUE), []);
  assert.deepEqual(groupBySource([t('furina', 3)], null, TUE), []);
});
