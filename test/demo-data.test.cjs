// Demo-lag, -historikk, -artefakt og -kjøp: bare i minnet, riktig form, og strippes før lagring.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const demo = require('../electron/demo.cjs');
const Teams = require('../electron/teams.cjs');
const Spending = require('../electron/spending.cjs');
const Gear = require('../electron/gear.cjs');
const ValueHist = require('../electron/valuehist.cjs');

const NOW = Date.UTC(2026, 11, 18, 12);
const games = [{ id: 'genshin', pulls: {} }];

test('demo data is only added when demo is on', () => {
  assert.deepEqual(demo.withDemoData({}, false, NOW), {});
  const d = demo.withDemoData({}, true, NOW);
  assert.deepEqual(Object.keys(d).sort(), ['bag', 'gear', 'spending', 'teams', 'valuehist']);
});

test('demo data never replaces what the user has', () => {
  const data = {
    teams: { genshin: { abyssA: ['a', null, null, null] } },
    valuehist: { x: [{ at: 1, field: 'level', from: 1, to: 2, src: 'scan' }] },
    gear: { genshin: { last: { relic: {} } } },
    spending: { genshin: { log: [{ id: 'abc123' }] } },
    bag: { genshin: { items: { 104302: { count: 1, at: 1, conf: null, src: 'manual' } }, held: {} } },
  };
  assert.deepEqual(demo.withDemoData(data, true, NOW), {});
});

test('demo teams, history, gear and purchases survive the shared validators', () => {
  const d = demo.withDemoData({}, true, NOW);
  assert.deepEqual(Teams.cleanTeams(d.teams.genshin, null, new Set(demo.OWNED)), d.teams.genshin);
  for (const ids of Object.values(d.teams.genshin)) assert.equal(ids.length, 4);
  assert.deepEqual(ValueHist.read(d.valuehist), d.valuehist);
  assert.ok(Gear.cleanGear(d.gear).genshin.last);
  assert.equal(d.spending.genshin.log.length, 5);
  assert.ok(d.spending.genshin.log.every((e) => e.id.startsWith('demo-') && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date <= '2026-12-18'));
});

test('demo purchases are rejected by the save path and stripped explicitly', () => {
  const demoLog = demo.spending(NOW);
  assert.equal(Spending.cleanSpending(demoLog), null);
  const real = { id: 'abc123', date: '2026-12-01', type: 'pass', name: 'Welkin', amount: 5900 };
  const stripped = demo.stripDemoSpending({ budget: 5000, log: [...demoLog.log, real] });
  assert.deepEqual(stripped, { budget: 5000, log: [real] });
  const saved = Spending.applySpending({}, games, 'genshin', stripped);
  assert.deepEqual(saved.genshin.log, [real]);
  assert.equal(JSON.stringify(Spending.applySpending({}, games, 'genshin', demo.stripDemoSpending(demoLog))).includes('demo-'), false);
  assert.equal(demo.stripDemoSpending(null), null);
  assert.deepEqual(demo.stripDemoSpending({ log: [null, { id: 5 }] }), { log: [null, { id: 5 }] });
});

test('set-teams strips untouched demo teams but keeps what the user changed', () => {
  const shown = demo.TEAMS;
  const untouched = demo.stripDemoTeams(JSON.parse(JSON.stringify(shown)), {}, 'genshin', true);
  assert.ok(Object.values(Teams.sanitizeForGame(games, 'genshin', untouched)).every((l) => l.every((x) => x === null)));
  const edited = { ...shown, abyssA: ['raiden-shogun', 'yelan', 'bennett', 'xingqiu'] };
  const out = demo.stripDemoTeams(edited, {}, 'genshin', true);
  assert.deepEqual(out.abyssA, [null, 'yelan', null, null]);
  assert.deepEqual(out.abyssB, [null, null, null, null]);
});

test('set-teams leaves teams alone when demo is off, the user has teams or it is another game', () => {
  const t = { abyssA: ['raiden-shogun', null, null, null] };
  assert.equal(demo.stripDemoTeams(t, {}, 'genshin', false), t);
  assert.equal(demo.stripDemoTeams(t, { abyssA: ['a', null, null, null] }, 'genshin', true), t);
  assert.equal(demo.stripDemoTeams(t, {}, 'hsr', true), t);
  assert.equal(demo.stripDemoTeams(null, {}, 'genshin', true), null);
  assert.deepEqual(demo.stripDemoTeams({ custom: ['a'] }, {}, 'genshin', true), { custom: ['a'] });
});

test('withDemoData does not change its input', () => {
  const data = { teams: {}, spending: {} };
  const copy = JSON.stringify(data);
  demo.withDemoData(data, true, NOW);
  assert.equal(JSON.stringify(data), copy);
});

// Idea 99: demo bag counts
test('demo.bag passes cleanBag and has two short, one enough, one held and one typed row', async () => {
  const Bag = require('../electron/bag.cjs');
  const b = demo.bag(NOW);
  assert.deepEqual(Bag.cleanBag({ genshin: b }).genshin, b, 'nothing is dropped');
  const { rows, kpis } = await import('../src/bag.js').then(async (m) => ({ rows: m.rows, kpis: m.kpis }));
  const details = require('../src/data/genshin-details.json');
  const { needByMaterial } = await import('../src/bag.js');
  const list = rows(b, needByMaterial(demo.PLAN, details), details);
  assert.ok(list.length >= 5);
  assert.equal(list.filter((r) => r.state === 'short').length, 2);
  assert.equal(list.filter((r) => r.state === 'enough').length, 2, 'one scanned and one typed count are enough');
  assert.equal(list.filter((r) => r.held).length, 1);
  assert.equal(list.filter((r) => r.level === 'typed').length, 1);
  assert.deepEqual(kpis(list), { items: 4, short: 2, check: 1 });
});

test('demo bag is added only with demo on and no stored counts, and never replaces them', () => {
  assert.equal(demo.withDemoData({}, false, NOW).bag, undefined);
  assert.ok(demo.withDemoData({}, true, NOW).bag.genshin.items);
  const own = { bag: { genshin: { items: { 104342: { count: 3, at: 1, conf: null, src: 'manual' } }, held: {} } } };
  assert.equal(demo.withDemoData(own, true, NOW).bag, undefined);
});
