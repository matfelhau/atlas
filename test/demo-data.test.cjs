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
  assert.deepEqual(Object.keys(d).sort(), ['gear', 'shelf', 'spending', 'teams', 'valuehist']);
});

test('demo data never replaces what the user has', () => {
  const data = {
    teams: { genshin: { abyssA: ['a', null, null, null] } },
    valuehist: { x: [{ at: 1, field: 'level', from: 1, to: 2, src: 'scan' }] },
    gear: { genshin: { last: { relic: {} } } },
    spending: { genshin: { log: [{ id: 'abc123' }] } },
    shelf: { genshin: { status: 'side', at: 1 } },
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

test('demo sessions put nte on day 12 of its first 30 days (First 30 days)', async () => {
  const { summary, curve } = await import('../src/first30.js');
  const sessions = demo();
  const nte = sessions.filter((s) => s.game === 'nte');
  assert.equal(nte.length, 10);
  assert.ok(nte.every((s) => s.demo === true && s.end - s.start >= 3_600_000 && s.end - s.start <= 3 * 3_600_000));
  const s = summary(sessions, 'nte', Date.now());
  assert.equal(s.day, 12);
  assert.equal(s.played, 10);
  assert.ok(s.pace > 0);
  assert.equal(curve(sessions, 'nte', Date.now()).length, 12);
  assert.ok(nte.every((x) => x.end <= Date.now()), 'no demo session lies in the future');
  assert.ok(['genshin', 'hsr', 'zzz'].every((g) => sessions.some((x) => x.game === g)));
});
