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
  assert.deepEqual(Object.keys(d).sort(), ['cooldowns', 'gear', 'livestream', 'shelf', 'spending', 'teams', 'valuehist', 'walletLog']);
});

test('demo data never replaces what the user has', () => {
  const data = {
    teams: { genshin: { abyssA: ['a', null, null, null] } },
    valuehist: { x: [{ at: 1, field: 'level', from: 1, to: 2, src: 'scan' }] },
    gear: { genshin: { last: { relic: {} } } },
    spending: { genshin: { log: [{ id: 'abc123' }] } },
    cooldowns: { genshin: { transformer: { readyAt: null, at: NOW, src: 'manual' } } },
    walletLog: { genshin: [{ at: 1, currency: 5, items: 0, src: 'manual' }] },
    shelf: { genshin: { status: 'side', at: 1 } },
    livestream: { genshin: { '7.3': { codes: [{ code: 'MYCODE123', used: false }], reveals: [] } } },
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

test('demo cooldowns: one running timer and one ready two hours ago, valid for the shared cleaner', () => {
  const C = require('../electron/cooldowns.cjs');
  const g = [{ id: 'genshin', cooldowns: require('../electron/games/genshin.cjs').cooldowns }];
  const d = demo.withDemoData({}, true, NOW).cooldowns;
  assert.deepEqual(C.read(d, g, NOW), d, 'nothing is dropped by the validator');
  assert.equal(d.genshin.expeditions.readyAt, NOW + 5 * 3600e3);
  assert.equal(d.genshin.transformer.readyAt, NOW - 2 * 3600e3);
  assert.deepEqual(demo.withDemoData({ cooldowns: { hsr: { x: 1 } } }, true, NOW).cooldowns.hsr, { x: 1 }, 'other games are kept');
});

test('demo wallet log is added only with demo on and an empty real log', () => {
  const W = require('../electron/walletlog.cjs');
  const d = demo.withDemoData({}, true, NOW);
  const list = d.walletLog.genshin;
  assert.ok(list.length >= 8 && list.length <= 11);
  assert.deepEqual(W.cleanLog(list, NOW), list, 'passes the shared cleaner');
  assert.equal(demo.withDemoData({}, false, NOW).walletLog, undefined);
  const real = { genshin: [{ at: NOW - 1000, currency: 10, items: 0, src: 'manual' }] };
  assert.equal(demo.withDemoData({ walletLog: real }, true, NOW).walletLog, undefined);
  assert.deepEqual(demo.withDemoData({ walletLog: { hsr: real.genshin } }, true, NOW).walletLog.hsr, real.genshin, 'other games are kept');
});

test('demo livestream (idea 104): marked as demo, valid for the shared validator, newest version, keeps other games', () => {
  const Livestream = require('../electron/livestream.cjs');
  const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
  const d = demo.withDemoData({ livestream: { hsr: { '1.0': { codes: [{ code: 'HSRCODE01', used: false }], reveals: [] } } } }, true, NOW).livestream;
  const newest = Livestream.versionList(genshin).filter((v) => genshin.patches.known.some((k) => k[0] === v))[0];
  assert.deepEqual(Object.keys(d.genshin), [newest]);
  assert.ok(d.hsr['1.0'], 'the user keeps other games');
  const b = d.genshin[newest];
  assert.deepEqual(Livestream.cleanBoard(b), b);
  assert.deepEqual(b.codes, [{ code: 'DEMOCODE01', used: true }, { code: 'DEMOCODE02', used: false }]);
  assert.deepEqual(b.reveals.map((r) => [r.name, r.verdict]), [['Demo character A', 'want'], ['Demo character B', 'maybe'], ['Demo weapon', 'skip'], ['Demo event', null]]);
  assert.equal(b.reveals.filter((r) => r.note).length, 1);
  assert.deepEqual(demo.withDemoData({}, false, NOW), {}, 'nothing when demo is off');
});
