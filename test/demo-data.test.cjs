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
  assert.deepEqual(Object.keys(d).sort(), ['gear', 'goals', 'pulls', 'spending', 'stamina', 'teams', 'valuehist']);
});

test('demo data never replaces what the user has', () => {
  const data = {
    teams: { genshin: { abyssA: ['a', null, null, null] } },
    valuehist: { x: [{ at: 1, field: 'level', from: 1, to: 2, src: 'scan' }] },
    gear: { genshin: { last: { relic: {} } } },
    spending: { genshin: { log: [{ id: 'abc123' }] } },
    stamina: { genshin: { value: 10, at: 5 } },
    pulls: { genshin: { pity: { character: 3 } } },
    goals: { 'petit-planet': [{ id: 'mine' }] },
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

test('demo resin, pulls and goals fill only empty values and are stripped before saving (#91, #92)', () => {
  const Goals = require('../electron/goals.cjs');
  const Pulls = require('../electron/pulls.cjs');
  const Stamina = require('../electron/stamina.cjs');
  const d = demo.withDemoData({}, true, NOW);
  assert.equal(d.stamina.genshin.value, 142);
  assert.ok(NOW - d.stamina.genshin.at >= 3600e3 && NOW - d.stamina.genshin.at < 2 * 3600e3, 'read about an hour ago');
  assert.deepEqual(d.pulls.genshin, { wallet: { currency: 3840, items: 0 }, pity: { character: 47 }, guaranteed: { character: true } });
  assert.equal(d.goals['petit-planet'].length, 2);
  assert.ok(d.goals['petit-planet'].every((g) => g.id.startsWith('demo-') && g.status === 'active'));
  assert.ok(d.goals['petit-planet'].some((g) => g.deadline) && d.goals['petit-planet'].some((g) => !g.deadline));
  // the shared validators accept the demo values
  const pullGames = [{ id: 'genshin', pulls: { banners: [{ id: 'character', hard: 90, soft: 74, guarantee: true }] } }];
  assert.deepEqual(Pulls.applyPulls({}, pullGames, 'genshin', d.pulls.genshin).genshin, d.pulls.genshin);
  assert.ok(Stamina.cleanStamina(d.stamina.genshin, 200, NOW));
  // goals
  assert.deepEqual(demo.stripDemoGoals([...d.goals['petit-planet'], { id: 'g-1' }]), [{ id: 'g-1' }]);
  assert.equal(JSON.stringify(Goals.applyGoals({}, [{ id: 'petit-planet', features: ['goals'] }], 'petit-planet', demo.stripDemoGoals(d.goals['petit-planet']))).includes('demo-'), false);
  assert.equal(demo.stripDemoGoals(null), null);
  // stamina: the untouched demo value is dropped, a typed one is kept, a user's own value stays
  assert.equal(demo.stripDemoStamina(d.stamina.genshin, undefined, 'genshin', true, NOW), null);
  assert.equal(demo.stripDemoStamina(d.stamina.genshin, undefined, 'genshin', true, NOW + 1000), null, 'same hour');
  const typed = { value: 142, at: NOW - 5 * 60e3 };
  assert.equal(demo.stripDemoStamina(typed, undefined, 'genshin', true, NOW), typed);
  assert.equal(demo.stripDemoStamina(d.stamina.genshin, { value: 1, at: 2 }, 'genshin', true, NOW), d.stamina.genshin);
  assert.equal(demo.stripDemoStamina(d.stamina.genshin, undefined, 'genshin', false, NOW), d.stamina.genshin);
  // pulls: untouched demo fields go, changed ones stay
  assert.equal(demo.stripDemoPulls(d.pulls.genshin, undefined, 'genshin', true), null);
  const edited = { ...d.pulls.genshin, pity: { character: 60 }, wallet: { currency: 100, items: 1 } };
  assert.deepEqual(demo.stripDemoPulls(edited, undefined, 'genshin', true), { wallet: { currency: 100, items: 1 }, pity: { character: 60 } });
  assert.deepEqual(demo.stripDemoPulls({ ...d.pulls.genshin, log: [{ id: 1 }] }, undefined, 'genshin', true), { log: [{ id: 1 }] });
  assert.deepEqual(demo.stripDemoPulls(d.pulls.genshin, { pity: { character: 1 } }, 'genshin', true), d.pulls.genshin);
  assert.deepEqual(demo.stripDemoPulls(d.pulls.genshin, undefined, 'genshin', false), d.pulls.genshin);
});

test('demo sessions include Petit Planet', () => {
  const list = demo();
  const mine = list.filter((s) => s.game === 'petit-planet');
  assert.ok(mine.length > 0);
  assert.ok(mine.every((s) => s.demo && s.end > s.start));
});
