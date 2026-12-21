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

test('six demo quests show the requested progress spread and disappear after a real tick', () => {
  const { cleanStory } = require('../electron/story.cjs');
  const { quests } = require('../src/data/genshin-story.json');
  const ticks = demo.story(NOW);
  assert.deepEqual(cleanStory(ticks, quests), ticks);
  assert.deepEqual(demo.withDemoData({}, true, NOW).story, { genshin: ticks });
  const data = { story: { genshin: { sample: {} } } };
  assert.equal(demo.withDemoData(data, true, NOW).story, undefined);
  const statuses = quests.filter(q => demo.OWNED.includes(q.char)).map(q => {
    const e = ticks[q.id];
    return !e ? 'none' : e.locked ? 'locked' : e.done === q.parts ? 'done' : 'started';
  });
  assert.deepEqual(statuses.sort(), ['done', 'done', 'locked', 'none', 'started', 'started']);
});

test('demo data is only added when demo is on', () => {
  assert.deepEqual(demo.withDemoData({}, false, NOW), {});
  const d = demo.withDemoData({}, true, NOW);
  assert.deepEqual(Object.keys(d).sort(), ['areas', 'bag', 'breaks', 'charNotes', 'checkin', 'cooldowns', 'cooldownsDemo', 'dailyRead', 'dex', 'endgameLog', 'events', 'gear', 'goals', 'homeJournal', 'livestream', 'loadouts', 'modeRuns', 'modeRunsDemo', 'passes', 'played', 'progress', 'pulls', 'ranks', 'resolutions', 'savings', 'seasonBoard', 'sessionPlan', 'shelf', 'spending', 'stamina', 'staminaDemo', 'story', 'teamNeeds', 'teamNeedsDemo', 'teams', 'valuehist', 'walletLog', 'weeklyCaps']);
});

test('demo data never replaces what the user has', () => {
  const data = {
    owned: { genshin: ['x'], hsr: [] },
    modeRuns: { hsr: { log: [{ id: 'mine' }] } },
    charNotes: { genshin: { tiers: { x: 'A' } } },
    story: { genshin: { x: { done: 1 } } },
    breaks: { rest: ['2026-12-17'], trips: [] },
    teams: { genshin: { abyssA: ['a', null, null, null] } },
    valuehist: { x: [{ at: 1, field: 'level', from: 1, to: 2, src: 'scan' }] },
    gear: { genshin: { tracked: [{ id: 'mine' }], last: { relic: {} }, weapons: [{ id: 'mine' }], pieces: [{ id: 'p-mine' }], runs: [{ at: 1 }] } },
    spending: { genshin: { log: [{ id: 'abc123' }] } },
    bag: { genshin: { items: { 104302: { count: 1, at: 1, conf: null, src: 'manual' } }, held: {} } },
    endgameLog: { hsr: { runs: [{ at: 1, mode: 'Pure Fiction', score: 500, sure: true }] }, genshin: { targets: [{ id: 't1', name: 'Real', attempts: [] }], runs: [{ at: 1, mode: 'Spiral Abyss', stars: 3, starsMax: 36, depth: null, conf: null, sure: true, teams: {} }] } },
    dailyRead: { genshin: { commissions: { done: 1, total: 4, at: 1, conf: null }, pass: null, held: {} } },
    dex: { 'petit-planet': { cats: { plants: { have: 1, total: null, at: 1, conf: null, src: 'manual' } }, log: [] } },
    progress: { genshin: { ach: { example: {} } }, nte: { areas: { example: {} } } },
    played: { zzz: { status: 'backlog' } },
    stamina: { genshin: { value: 10, at: 5 }, hsr: { value: 20, at: 5, reserve: 7 } },
    pulls: { genshin: { pity: { character: 3 } }, hsr: { pity: { character: 1 } } },
    goals: { 'petit-planet': [{ id: 'mine' }] },
    resolutions: { 2026: [{ id: 'mine', created: NOW, kind: 'goal', game: 'petit-planet', goal: 'mine' }] },
    cooldowns: { 'petit-planet': demo.cooldowns(NOW)['petit-planet'], genshin: { transformer: { readyAt: null, at: NOW, src: 'manual' } } },
    walletLog: { genshin: [{ at: 1, currency: 5, items: 0, src: 'manual' }] },
    shelf: { genshin: { status: 'side', at: 1 } },
    livestream: { genshin: { '7.3': { codes: [{ code: 'MYCODE123', used: false }], reveals: [] } } },
    seasonBoard: { 'petit-planet': { seasons: [{ id: 'mine', name: 'Mine', start: '2026-12-01', end: '2026-12-30' }], todos: [] } },
    passes: { genshin: { welkin: { last: '2026-12-18', days: [] } } },
    checkin: { zzz: { since: '2026-12-01', days: ['2026-12-01'] } },
    savings: { genshin: { welkin: true } },
    events: { genshin: { manual: [], claimed: ['g-x'], rewards: {}, deadlines: {} } },
    sessionPlan: { hsr: { plans: [] } },
    homeJournal: { 'petit-planet': [{ id: 'p-1' }] },
    weeklyCaps: { zzz: { week: '2026-12-14', reads: { ridu: { value: 5, max: null, at: NOW, conf: null } } } },
  };
  assert.deepEqual(demo.withDemoData(data, true, NOW), {});
});

test('sample progress is clean and real entries replace the sample as a whole', () => {
  const { cleanProgress } = require('../electron/gameprogress.cjs');
  const sample = demo.progress(NOW);
  assert.deepEqual(cleanProgress(sample), { ...sample, areas: {}, areaLog: [] });
  assert.equal(Object.keys(sample.ach).length, 7);
  assert.deepEqual(Object.values(sample.map).map(r => r.pct), [100, 98, 84, 71]);
  assert.equal(sample.log.length, 2);
  assert.deepEqual(demo.withDemoData({}, true, NOW).progress.genshin, sample);
  const real = { progress: { genshin: { map: { liyue: { pct: 1 } } } } };
  assert.equal(demo.withDemoData(real, true, NOW).progress, undefined);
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

test('Universe samples use the current server week, two modes and four weeks of valid runs', () => {
  const hsr = require('../electron/games/hsr.cjs');
  const { gameWeek } = require('../electron/checklist.cjs');
  const { cleanRun, read } = require('../electron/moderuns.cjs');
  const monday = Date.UTC(2026, 11, 21, 3);
  for (const now of [monday - 1, monday, NOW]) {
    const sample = demo.modeRuns(now);
    const { weekly, log } = sample.hsr;
    assert.deepEqual(read(sample, [hsr], now), sample);
    assert.equal(log.length, 12);
    assert.equal(new Set(log.map(r => r.id)).size, 12);
    assert.equal(log.filter(r => !r.cleared).length, 2);
    assert.ok(log.slice(0, 10).some(r => !r.cleared));
    assert.ok(log.every(r => r.at <= now && r.at > now - 28 * 86400000));
    for (const mode of hsr.modeRuns.modes) {
      assert.equal(weekly[mode.id].week, gameWeek(now, hsr.checklist.reset, 1));
      assert.ok(weekly[mode.id].points > 0);
      assert.ok(log.slice(0, 10).some(r => r.mode === mode.id));
    }
    for (const run of log) {
      assert.deepEqual(cleanRun(run, hsr.modeRuns), run);
      assert.ok(hsr.modeRuns.modes.some(m => m.id === run.mode));
      assert.equal(typeof run.level, 'number');
      assert.equal(run.stage, null);
      assert.equal(run.path, null);
    }
  }
});

test('Universe demo is display-only and never joins the first saved points or run', () => {
  const hsr = require('../electron/games/hsr.cjs');
  const { applyAction } = require('../electron/moderuns.cjs');
  const mode = hsr.modeRuns.modes[0].id;
  const stored = { other: { log: [{ id: 'mine' }] }, hsr: { weekly: {}, log: [] } };
  const before = structuredClone(stored);
  assert.equal(demo.withDemoData({ modeRuns: stored }, false, NOW).modeRuns, undefined);
  const demoState = demo.withDemoData({ modeRuns: stored }, true, NOW);
  assert.deepEqual(demoState.modeRunsDemo, ['hsr']);
  const shown = demoState.modeRuns;
  assert.deepEqual(shown, { other: stored.other, ...demo.modeRuns(NOW) });
  assert.deepEqual(stored, before);
  assert.equal(applyAction(stored, [hsr], 'hsr', { remove: shown.hsr.log[0].id }, NOW), null);
  const points = applyAction(stored, [hsr], 'hsr', { points: { mode, value: 0 } }, NOW);
  const added = applyAction(stored, [hsr], 'hsr', { add: { mode, level: 1, cleared: true } }, NOW);
  assert.deepEqual(points.hsr.log, []);
  assert.equal(points.hsr.weekly[mode].points, 0);
  assert.deepEqual(added.hsr.weekly, {});
  assert.equal(added.hsr.log.length, 1);
  for (const modeRuns of [points, added]) {
    assert.equal(demo.withDemoData({ modeRuns }, true, NOW).modeRuns, undefined);
    assert.equal(demo.withDemoData({ modeRuns }, true, NOW).modeRunsDemo, undefined);
    assert.equal(JSON.stringify(modeRuns).includes('demo-'), false);
  }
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
  assert.deepEqual(kpis(list), { items: 7, short: 2, check: 1 });
});

test('demo bag is added only with demo on and no stored counts, and never replaces them', () => {
  assert.equal(demo.withDemoData({}, false, NOW).bag, undefined);
  assert.ok(demo.withDemoData({}, true, NOW).bag.genshin.items);
  const own = { bag: { genshin: { items: { 104342: { count: 3, at: 1, conf: null, src: 'manual' } }, held: {} } } };
  assert.equal(demo.withDemoData(own, true, NOW).bag, undefined);
});

test('demo played log has one Playing, one Finished with a rating and one Backlog, and passes the cleaner', () => {
  const Played = require('../electron/played.cjs');
  const d = demo.withDemoData({}, true, NOW).played;
  assert.deepEqual(Played.cleanPlayed(d, [{ id: 'zzz' }, { id: 'hsr' }, { id: 'nte' }]), d);
  assert.deepEqual(Object.values(d).map((e) => e.status).sort(), ['backlog', 'finished', 'playing']);
  assert.equal(d.zzz.rating, 4);
  assert.equal(d.zzz.finishedOn, '2026-12-08');
});

test('demo resin, pulls and goals fill only empty values and are stripped before saving (#91, #92)', () => {
  const Goals = require('../electron/goals.cjs');
  const Pulls = require('../electron/pulls.cjs');
  const Stamina = require('../electron/stamina.cjs');
  const d = demo.withDemoData({}, true, NOW);
  assert.equal(d.stamina.genshin.value, 142);
  assert.ok(NOW - d.stamina.genshin.at >= 3600e3 && NOW - d.stamina.genshin.at < 2 * 3600e3, 'read about an hour ago');
  assert.equal(demo.stripDemoStamina(demo.staminaFor('hsr', NOW - 3600e3), undefined, 'hsr', true, NOW), null, 'a sample read an hour ago is still recognised');
  assert.notEqual(demo.stripDemoStamina(demo.staminaFor('hsr', NOW - 3 * 3600e3), undefined, 'hsr', true, NOW), null, 'older than two hours is kept');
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

test('demo cooldowns: one running timer and one ready two hours ago, valid for the shared cleaner', () => {
  const C = require('../electron/cooldowns.cjs');
  const g = [require('../electron/games/genshin.cjs'), require('../electron/games/petit-planet.cjs')];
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
  // Spec 124: the sample log only comes with no real log and no saved wallet. An own log is never replaced (Savings keeps it).
  assert.equal(demo.withDemoData({ pulls: { genshin: { wallet: { currency: 10, items: 0 } } }, walletLog: real }, true, NOW).walletLog, undefined);
  assert.equal(demo.withDemoData({ walletLog: real }, true, NOW).walletLog, undefined, 'own log kept next to an emptied balance');
  assert.deepEqual(demo.withDemoData({ walletLog: { hsr: real.genshin } }, true, NOW).walletLog.hsr, real.genshin, 'other games are kept');
});

test('sample worn pieces fill six slots with two bonuses and known, uneven crit counts', async () => {
  const { gear: schema } = require('../electron/games/hsr.cjs');
  const { wornPieces, rollMatrix, critSummary, setCounts } = await import('../src/gear.js');
  const char = demo.HSR_OWNED[0];
  const worn = demo.gearWorn(NOW);
  assert.deepEqual(worn, demo.gearWorn(NOW));
  assert.deepEqual(Object.keys(worn), [char]);
  assert.deepEqual(Object.keys(worn[char]), schema.slots.map(s => s.id));
  for (const piece of Object.values(worn[char])) {
    assert.deepEqual(Gear.cleanWorn(piece, schema), piece);
    assert.ok(piece.subs.length && piece.subs.every(s => Number.isInteger(s.rolls)));
  }
  const data = { sessions: [], owned: {}, gear: {} };
  const overlay = demo.withDemoData(data, true, NOW);
  const visible = Gear.cleanGear(overlay.gear);
  assert.deepEqual(visible.hsr.worn, worn);
  assert.ok(visible.genshin.last && visible.genshin.weapons.length);
  assert.deepEqual(data.gear, {});
  const pieces = wornPieces(char, schema, null, visible.hsr.worn);
  assert.equal(pieces.length, 6);
  assert.deepEqual(setCounts(pieces).map(s => s.pieces), [4, 2]);
  const matrix = rollMatrix(pieces, schema);
  const stats = critSummary(matrix);
  assert.ok(stats.crit > 0 && stats.crit < stats.total);
  assert.ok(matrix.rows.some(r => r.crit && new Set(r.cells).size > 1));
  assert.ok(stats.weakest && stats.most);
  assert.equal(Gear.applyGear({}, ['hsr'], 'hsr', { worn: { char, slot: schema.slots[0].id, piece: Object.values(worn[char])[0] } }, [], schema), null);
});

test('sample worn pieces preserve unrelated gear and never mix with personal ownership, ranks or worn pieces', () => {
  const char = demo.HSR_OWNED[0];
  const gear = { genshin: { last: demo.gearLast(NOW), weapons: demo.gearWeapons(NOW), pieces: [{ ...demo.gearPieces(NOW)[0], id: 'p-user' }], runs: [] }, hsr: { weapons: [], worn: {} } };
  const data = { sessions: [], owned: {}, gear };
  const before = structuredClone(data);
  assert.equal(demo.withDemoData(data, false, NOW).gear, undefined);
  const shown = demo.withDemoData(data, true, NOW).gear;
  assert.deepEqual(shown.genshin, { ...gear.genshin, tracked: demo.gearTracked(NOW) });
  assert.deepEqual(shown.hsr.weapons, gear.hsr.weapons);
  assert.deepEqual(shown.hsr.worn, demo.gearWorn(NOW));
  assert.deepEqual(data, before);
  const worn = { [char]: { [Object.keys(shown.hsr.worn[char])[0]]: Object.values(shown.hsr.worn[char])[0] } };
  for (const input of [
    { ...data, owned: { hsr: [] } }, { ...data, owned: { hsr: [char] } },
    { ...data, ranks: { hsr: { [char]: { rank: 0, at: NOW, src: 'manual' } } } },
    { ...data, gear: { hsr: { worn } } },
  ]) {
    const original = structuredClone(input);
    const dd = demo.withDemoData(input, true, NOW);
    assert.deepEqual((dd.gear || input.gear).hsr.worn, input.gear.hsr.worn);
    assert.equal(dd.ranks?.hsr, undefined);
    assert.deepEqual(demo.activity(input, true, []).owned.hsr, input.owned.hsr);
    assert.deepEqual(input, original);
  }
});

test('five demo weapons exist in details and preserve a real artifact', () => {
  const details = require('../src/data/genshin-details.json');
  const last = demo.gearLast(NOW);
  const gear = demo.withDemoData({ gear: { genshin: { last } } }, true, NOW).gear.genshin;
  assert.deepEqual(gear.last, last);
  assert.equal(gear.weapons.length, 5);
  assert.equal(gear.weapons.filter(w => details.weapons[w.weapon].rarity === 5).length, 2);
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

test('demo savings: the reserve of 10 is added only when nothing is stored, marked as demo, and stripDemoSavings removes it', () => {
  assert.deepEqual(demo.withDemoData({}, true, NOW).savings.genshin, { reserve: 10, demoReserve: true });
  assert.equal(demo.withDemoData({ savings: { genshin: { welkin: true } } }, true, NOW).savings, undefined);
  assert.equal(demo.withDemoData({}, false, NOW).savings, undefined);
  assert.deepEqual(demo.stripDemoSavings({ reserve: 10, demoReserve: true }), {});
  assert.deepEqual(demo.stripDemoSavings({ reserve: 10, demoReserve: true, welkin: true }), { welkin: true });
  assert.deepEqual(demo.stripDemoSavings({ reserve: 40 }), { reserve: 40 });
  assert.deepEqual(demo.stripDemoSavings({ reserve: 10 }), { reserve: 10 }, 'unmarked 10 is the user\'s own');
  assert.deepEqual(demo.stripDemoSavings({ extra: 3 }), { extra: 3 });
});

test('demo reserve: two edits in a row never store the demo 10', () => {
  let stored;
  const save = (value) => { stored = demo.stripDemoSavings(value); return stored; };
  assert.deepEqual(save({ extra: 1, reserve: 10, demoReserve: true }), { extra: 1 });
  assert.deepEqual(save({ extra: 12, reserve: 10, demoReserve: true }), { extra: 12 });
  assert.equal(demo.withDemoData({ savings: { genshin: stored } }, true, NOW).savings, undefined);
});

test('demo reserve: a personal wallet entered in the same session, then only Welkin changed, stores no reserve', () => {
  // Demo on, page holds the marked demo reserve; the user enters 120 pulls (wallet stored), then toggles Welkin.
  assert.deepEqual(demo.stripDemoSavings({ reserve: 10, demoReserve: true, welkin: true }), { welkin: true });
});

test('demo reserve: an explicit 10 typed over the demo reserve (or with saved Extra) is kept', () => {
  // Saved Extra, no wallet, demo on: the page still shows the demo reserve; the UI clears the marker when the user types 10.
  const typed = { extra: 5, reserve: 10 }; // what Reserve.change sends: marker dropped
  assert.deepEqual(demo.stripDemoSavings(typed), { extra: 5, reserve: 10 });
  assert.deepEqual(demo.stripDemoSavings({ reserve: 10 }), { reserve: 10 });
  // Same number as the demo value but the marker still present (user edited another field): demo, removed.
  assert.deepEqual(demo.stripDemoSavings({ extra: 5, reserve: 10, demoReserve: true }), { extra: 5 });
});

// Idea 70: demo collections
test('demo.dex passes cleanDex and matches the mockup numbers', async () => {
  const Dex = require('../electron/dex.cjs');
  const pp = require('../electron/games/index.cjs').find((g) => g.id === 'petit-planet');
  const d = demo.dex(NOW);
  assert.deepEqual(Dex.cleanDex(d, pp.collections.categories.map((c) => c.id)), d);
  const { kpis, changes } = await import('../src/dex.js');
  const k = kpis(d, pp.collections.categories);
  assert.deepEqual([k.have, k.total, k.pct, k.newSince.n], [301, 660, 46, 18]);
  assert.equal(changes(d, pp.collections.categories).length, 3);
});

test('demo dex is added only with demo on and no stored counts, and never replaces them', () => {
  assert.equal(demo.withDemoData({}, false, NOW).dex, undefined);
  assert.ok(demo.withDemoData({}, true, NOW).dex['petit-planet'].cats.creatures);
  const own = { dex: { 'petit-planet': { cats: { plants: { have: 1, total: null, at: 1, conf: null, src: 'manual' } }, log: [] } } };
  assert.equal(demo.withDemoData(own, true, NOW).dex, undefined);
});

test('typing a count on the sample page saves only that category, never the sample rows (spec 70)', () => {
  const Dex = require('../electron/dex.cjs');
  const pp = require('../electron/games/index.cjs').find((g) => g.id === 'petit-planet');
  assert.equal(Dex.showsDemo({}, pp, true), true);
  assert.equal(Dex.showsDemo(demo.withDemoData({}, true, NOW).dex, pp, false), false, 'with demo off the page shows no samples');
  // The store is empty while samples show, so set-dex builds on it and no sample category can be written.
  const next = Dex.setCount({}, pp, { cat: 'plants', have: 3, total: null }, NOW);
  assert.deepEqual(Object.keys(next['petit-planet'].cats), ['plants']);
  assert.equal(next['petit-planet'].log.length, 0);
});

test('demo season board (spec 69): valid, one past, one now and one next season, six to-dos now', () => {
  const { cleanBoard } = require('../electron/seasonboard.cjs');
  const d = demo.withDemoData({}, true, NOW).seasonBoard['petit-planet'];
  assert.ok(cleanBoard(d));
  const today = (() => { const x = new Date(NOW); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; })();
  assert.deepEqual(d.seasons.map((s) => (s.end < today ? 'past' : s.start > today ? 'next' : 'now')), ['past', 'now', 'next']);
  const now = d.todos.filter((t) => t.season === 'demo-now');
  assert.equal(now.length, 6);
  assert.equal(now.filter((t) => t.doneDay).length, 2);
  assert.equal(now.filter((t) => t.missable && !t.doneDay).length, 2);
  assert.ok(d.seasons.every((s) => s.id.startsWith('demo-')) && d.todos.every((t) => t.id.startsWith('demo-')));
});

test('demo season board is not added when the user has seasons, and a save strips demo rows', () => {
  const mine = { 'petit-planet': { seasons: [{ id: 'a1', name: 'Mine', start: '2026-12-01', end: '2026-12-30' }], todos: [] } };
  assert.equal(demo.withDemoData({ seasonBoard: mine }, true, NOW).seasonBoard, undefined);
  const shown = demo.seasonBoard(NOW)['petit-planet'];
  const sent = { seasons: [...shown.seasons, mine['petit-planet'].seasons[0]], todos: [...shown.todos, { id: 't1', season: 'a1', text: 'x', missable: false, doneDay: null }] };
  const out = demo.stripDemoSeasonBoard(sent);
  assert.deepEqual(out.seasons.map((s) => s.id), ['a1']);
  assert.deepEqual(out.todos.map((t) => t.id), ['t1']);
  assert.deepEqual(demo.stripDemoSeasonBoard(shown), { seasons: [], todos: [] });
  assert.equal(demo.stripDemoSeasonBoard(null), null);
});

test('demo wallet log only comes with the demo wallet, so a saved wallet has no made-up date', () => {
  const own = { genshin: { wallet: { currency: 1600, items: 2 } } };
  assert.equal(demo.withDemoData({ pulls: own }, true, NOW).walletLog, undefined, 'saved wallet, empty log');
  assert.equal(demo.withDemoData({ pulls: { genshin: { pity: { character: 3 } } } }, true, NOW).walletLog, undefined, 'partly filled profile');
  assert.ok(demo.withDemoData({}, true, NOW).walletLog.genshin.length > 0, 'pure demo still has the sample log');
  assert.ok(demo.withDemoData({ pulls: own, walletLog: { genshin: [{ at: 5 }] } }, true, NOW).walletLog === undefined, 'own log is left alone');
});

test('demo Session plan template shows only without a stored plan and is stripped before saving (spec 144)', () => {
  const dd = demo.withDemoData({}, true, NOW);
  assert.deepEqual(dd.sessionPlan.genshin.template.map((i) => [i.check, i.minutes]), [['commissions', 8], ['resin', 4]]);
  assert.equal(demo.withDemoData({}, false, NOW).sessionPlan, undefined);
  assert.equal(demo.withDemoData({ sessionPlan: { hsr: { plans: [] } } }, true, NOW).sessionPlan, undefined);
  const shown = dd.sessionPlan.genshin;
  assert.equal(demo.stripDemoSessionPlan(shown, {}, 'genshin', true), null, 'only the demo template: nothing to save');
  const plan = { day: '2026-12-18', startedAt: 1, items: [{ id: 'resin', label: 'Spend resin' }], done: {} };
  assert.deepEqual(demo.stripDemoSessionPlan({ ...shown, plans: [plan] }, {}, 'genshin', true), { plans: [plan] }, 'plans the user made stay');
  const mine = { template: [{ id: 'map', label: 'Clear the map', minutes: 20 }], plans: [] };
  assert.deepEqual(demo.stripDemoSessionPlan(mine, {}, 'genshin', true), mine, 'own template stays');
  assert.deepEqual(demo.stripDemoSessionPlan(shown, { genshin: mine }, 'genshin', true), shown, 'user has a stored plan: nothing is demo');
  assert.deepEqual(demo.stripDemoSessionPlan(shown, {}, 'genshin', false), shown, 'demo off');
});

test('another game\'s stored plan does not make the Genshin sample template the user\'s own (spec 144)', () => {
  const SessionPlan = require('../electron/sessionplan.cjs');
  const gs = [{ id: 'genshin', features: ['sessions'] }, { id: 'hsr', features: ['sessions'] }];
  const shown = demo.withDemoData({}, true, NOW).sessionPlan.genshin;
  const hsrPlan = { day: '2026-12-18', startedAt: 1, items: [{ id: 'x', label: 'X' }], done: {} };
  // HSR plan started first, then the suggested Genshin plan is started while the sample template is still rendered.
  let stored = SessionPlan.applySessionPlan({}, gs, 'hsr', demo.stripDemoSessionPlan({ plans: [hsrPlan] }, {}, 'hsr', true));
  assert.ok(stored?.hsr, 'HSR plan saved');
  const genshinPlan = { day: '2026-12-18', startedAt: 2, items: [{ id: 'resin', label: 'Spend resin' }], done: {} };
  const out = demo.stripDemoSessionPlan({ ...shown, plans: [genshinPlan] }, stored, 'genshin', true);
  assert.deepEqual(out, { plans: [genshinPlan] }, 'sample template is not saved');
  const saved = SessionPlan.applySessionPlan(stored, gs, 'genshin', out);
  assert.equal(JSON.stringify(saved).includes('"minutes":8'), false);
  assert.deepEqual(demo.stripDemoSessionPlan(shown, { hsr: { plans: [hsrPlan] } }, 'genshin', true), null);
  // A genuine stored Genshin template identical to the sample is kept.
  assert.deepEqual(demo.stripDemoSessionPlan(shown, { genshin: { template: shown.template } }, 'genshin', true), shown);
});

test('demo breaks stay separate', () => {
  const b = demo.breaks(NOW);
  assert.equal(b.rest.length, 2);
  assert.equal(b.trips.length, 2);
  assert.deepEqual(require('../electron/breaks.cjs').cleanBreaks(b, ['genshin']), b);
  assert.deepEqual(demo.withDemoData({}, true, NOW).breaks, b);
  const real = { rest: ['2026-12-01'], trips: [] };
  assert.deepEqual(demo.withDemoData({ breaks: real }, true, NOW).breaks, undefined);
});

test('six sample screenshots use bundled art inside demo sessions on two local days', () => {
  const samples = demo.gallery(NOW);
  assert.equal(samples.length, 6);
  assert.equal(new Set(samples.map(f => new Date(f.at).toDateString())).size, 2);
  assert.deepEqual(samples.filter(f => f.kind).map(f => f.kind).sort(), ['endgame', 'pull']);
  const sessions = demo().filter(s => s.game === 'genshin');
  for (const f of demo.gallery(Date.now(), sessions)) {
    assert.ok(f.demo && f.thumb.startsWith('./genshin/'));
    assert.ok(sessions.some(s => s.start <= f.at && s.end >= f.at));
  }
});

test('demo bag has a needed, optional and stale book after all plan costs', async () => {
  const { PLAN } = await import('../src/games/genshin-plan.js');
  const { needByMaterial } = await import('../src/bag.js');
  const { surplusFor } = await import('../src/surplus.js');
  const details = require('../src/data/genshin-details.json');
  const { rows } = surplusFor(PLAN, demo.bag(NOW), needByMaterial(demo.PLAN, details), demo.PLAN, details, NOW);
  assert.deepEqual(rows.map(r => r.state), ['needed', 'optional', 'rescan']);
  assert.equal(rows[2].reason, 'old');
});

test('do not calculate sample surplus against a stored plan or stored bag', () => {
  assert.equal(demo.withDemoData({ plan: { genshin: [{ id: 'mine' }] } }, true, NOW).bag, undefined);
  for (const bag of [{ items: { 1: { count: 3 } } }, { held: { 1: { value: 8 } } }]) {
    const data = { bag: { genshin: bag } };
    assert.equal(demo.withDemoLists(data, true).plan.genshin, undefined);
    assert.equal(demo.withDemoData(data, true, NOW).bag, undefined);
  }
});

test('sample passes only appear for an empty store in demo', () => {
  const stored = { passes: { genshin: { welkin: { last: '2026-12-18', days: [] } } } };
  assert.equal(demo.withDemoData({}, false, NOW).passes, undefined);
  assert.equal(demo.withDemoData(stored, true, NOW).passes, undefined);
  const sample = demo.withDemoData({}, true, NOW).passes;
  assert.equal(sample.genshin.welkin.days.length, 5);
  assert.deepEqual(sample, demo.passes(NOW));
});

test('sample districts are clean, in a separate key and never replace typed districts', () => {
  const { cleanProgress } = require('../electron/gameprogress.cjs');
  const kinds = ['chests', 'landmarks', 'stories'];
  const sample = demo.areas(NOW);
  assert.deepEqual(cleanProgress(sample, kinds), sample);
  assert.equal(Object.keys(sample.areas).length, 4);
  assert.deepEqual(sample.areaLog.map(r => r.done), [100, 120]);
  assert.deepEqual(demo.withDemoData({}, true, NOW).areas.nte, sample);
  assert.equal(demo.withDemoData({}, true, NOW).progress.nte, undefined);
  const real = { progress: { nte: { areas: { a: { name: 'A' } } } } };
  assert.equal(demo.withDemoData(real, true, NOW).areas, undefined);
  assert.equal(demo.withDemoData({}, false, NOW).areas, undefined);
});

test('sample cooldowns fill empty games independently of stored timers', () => {
  const sample = demo.cooldowns(NOW);
  const planet = sample['petit-planet'];
  assert.equal(planet.crops.list.length, 2);
  assert.equal(planet.workshop.list[0].readyAt, NOW - 3600e3);
  for (const id of ['genshin', 'petit-planet']) {
    const real = { [id]: { mine: {} } };
    const d = demo.withDemoData({ cooldowns: real }, true, NOW);
    assert.deepEqual(d.cooldowns[id], real[id]);
    assert.deepEqual(d.cooldownsDemo, Object.keys(sample).filter(k => k !== id));
  }
});

// Idea 100: demo endgame results
test('demo endgameLog passes cleanLog and gives three Abyss cycles (two full clears read High, one unsure) and one Theater act', async () => {
  const Log = require('../electron/endgame-log.cjs');
  await import('./helpers/render.mjs'); // registers the loader hooks that let src modules import JSON
  const { resultRows } = await import('../src/endgame.js');
  const { ENDGAME } = await import('../src/games/genshin-endgame.js');
  const genshin = require('../electron/games/genshin.cjs');
  const d = demo.endgameLog(NOW).genshin;
  assert.deepEqual(Log.cleanLog({ genshin: d }).genshin, { ...d, targets: [] }, 'nothing is dropped');
  const rows = resultRows(d.runs, genshin, ENDGAME.modes[0].name);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => [r.run.stars, r.run.conf, r.sure]), [[33, 62, false], [36, 92, true], [36, 92, true]]);
  assert.deepEqual(resultRows(d.runs, genshin, ENDGAME.modes[1].name).map((r) => r.run.depth), [{ act: 8 }]);
  assert.deepEqual(d.runs[0].teams.abyssA, demo.TEAMS.abyssA, 'demo teams');
  for (const r of d.runs) for (const k of Object.keys(r.teams)) assert.notEqual(r.teams[k], demo.TEAMS[k], 'copies, not the demo object');
});

test('demo endgame results are added only with demo on and no stored runs, and are never stored', () => {
  const Log = require('../electron/endgame-log.cjs');
  assert.equal(demo.withDemoData({}, false, NOW).endgameLog, undefined);
  const on = demo.withDemoData({}, true, NOW).endgameLog;
  assert.ok(on.genshin.runs.length);
  const own = Log.record({}, ['genshin'], 'genshin', { mode: 'Spiral Abyss', stars: 12, starsMax: 36, depth: null, conf: 90, teams: {} }, NOW).all;
  const combined = demo.withDemoData({ endgameLog: own }, true, NOW).endgameLog;
  assert.deepEqual(combined.genshin.runs, own.genshin.runs, 'own runs are never replaced');
  assert.equal(combined.genshin.targets[0].attempts.length, 7);
  assert.equal(Log.hasRuns(own, 'genshin'), true);
  const other = { hsr: { runs: own.genshin.runs } };
  assert.ok(demo.withDemoData({ endgameLog: other }, true, NOW).endgameLog.hsr, 'the other game is kept next to the demo rows');
});

test('demo Star Rail stamina has the reserve, is in memory only and is stripped before saving (spec 140)', () => {
  const Stamina = require('../electron/stamina.cjs');
  const d = demo.withDemoData({}, true, NOW);
  assert.equal(d.stamina.hsr.value, 214);
  assert.equal(d.stamina.hsr.reserve, 1960);
  assert.equal(demo.stamina(NOW).reserve, undefined, 'the genshin alias has no reserve');
  assert.deepEqual(demo.staminaFor('genshin', NOW), demo.stamina(NOW));
  assert.ok(Stamina.cleanStamina(d.stamina.hsr, 300, NOW, { name: 'R', max: null, minutes: null }));
  assert.equal(demo.stripDemoStamina(d.stamina.hsr, undefined, 'hsr', true, NOW), null);
  assert.equal(demo.stripDemoStamina(d.stamina.hsr, undefined, 'hsr', true, NOW + 1000), null, 'same hour');
  assert.deepEqual(demo.stripDemoStamina({ ...d.stamina.hsr, reserve: 1961 }, undefined, 'hsr', true, NOW), { ...d.stamina.hsr, reserve: 1961 }, 'a typed reserve is kept');
  assert.deepEqual(demo.stripDemoStamina({ value: d.stamina.hsr.value, at: d.stamina.hsr.at }, undefined, 'hsr', true, NOW), { value: 214, at: d.stamina.hsr.at }, 'no reserve is not the demo value');
  assert.equal(demo.stripDemoStamina(d.stamina.hsr, { value: 1, at: 2 }, 'hsr', true, NOW), d.stamina.hsr);
  assert.equal(demo.stripDemoStamina(d.stamina.hsr, undefined, 'hsr', false, NOW), d.stamina.hsr);
  // a user's own Star Rail value is never replaced by demo, and the genshin demo stays when only hsr is set
  const own = { hsr: { value: 5, at: 1 } };
  const m = demo.withDemoData({ stamina: own }, true, NOW);
  assert.deepEqual(m.stamina.hsr, own.hsr);
  assert.equal(m.stamina.genshin.value, 142);
  assert.equal(demo.withDemoData({ stamina: own }, false, NOW).stamina, undefined);
});

test('demo stamina at 15:30 UTC: Genshin is exactly as on main, only Star Rail has the reserve (spec 140)', () => {
  const t = Date.UTC(2026, 11, 18, 15, 30);
  const d = demo.withDemoData({}, true, t);
  assert.deepEqual(d.stamina.genshin, { value: 142, at: Date.UTC(2026, 11, 18, 14, 0) }, 'main: read at the previous whole hour');
  const cfg = require('../electron/games/genshin.cjs').stamina;
  const shown = Math.min(cfg.max, d.stamina.genshin.value + Math.floor((t - d.stamina.genshin.at) / (cfg.minutes * 60e3)));
  assert.equal(shown, 153, 'main shows 153/200 at 15:30 UTC');
  assert.deepEqual(d.stamina.hsr, { value: 214, at: t, reserve: 1960 });
  assert.equal(demo.stripDemoStamina(d.stamina.genshin, undefined, 'genshin', true, t), null);
});

test('sample artifacts and domain runs (idea 96): valid, in memory only, and only while the user has none', () => {
  const Gear = require('../electron/gear.cjs');
  const g = demo.withDemoData({}, true, NOW).gear.genshin;
  assert.equal(g.pieces.length, 8);
  assert.ok(g.pieces.every((p) => p.id.startsWith('demo-') && p.char === null));
  assert.deepEqual(Gear.cleanGear({ genshin: g }).genshin.pieces, g.pieces);
  assert.ok(g.runs.length >= 35 && g.runs.length <= 45);
  assert.equal(g.runs.filter((r) => r.domain === null).length, 1);
  assert.equal(new Set(g.runs.map((r) => r.domain).filter(Boolean)).size, 3);
  assert.ok(g.runs.every((r) => r.at <= NOW));
  assert.deepEqual(Gear.cleanGear({ genshin: g }).genshin.runs, g.runs);
  // Real pieces or runs: no sample pieces and no sample runs are mixed in.
  const real = { genshin: { last: demo.gearLast(NOW), weapons: demo.gearWeapons(NOW), pieces: [{ id: 'p-1' }], runs: [] } };
  assert.deepEqual(demo.withDemoData({ gear: real }, true, NOW).gear?.genshin ?? real.genshin, { ...real.genshin, tracked: demo.gearTracked(NOW) }); // the Star Rail worn sample may still be added
  const onlyRuns = { genshin: { last: demo.gearLast(NOW), weapons: demo.gearWeapons(NOW), pieces: [], runs: [{ at: 5, domain: null, five: 1, four: 0 }] } };
  assert.deepEqual(demo.withDemoData({ gear: onlyRuns }, true, NOW).gear?.genshin ?? onlyRuns.genshin, { ...onlyRuns.genshin, tracked: demo.gearTracked(NOW) });
  // Demo off: nothing. Real last and weapons with no pieces or runs still get the samples.
  assert.deepEqual(demo.withDemoData({}, false, NOW), {});
  const noInv = { genshin: { last: demo.gearLast(NOW), weapons: demo.gearWeapons(NOW) } };
  assert.equal(demo.withDemoData({ gear: noInv }, true, NOW).gear.genshin.pieces.length, 8);
});

test('the sample inventory shows Keep, Maybe and Fodder and eight weeks of runs in three domains', async () => {
  const { inventory, verdict, runsByWeek, runsByDomain } = await import('../src/gear.js');
  const { mergeTargets } = await import('../src/targets.js');
  const PRESETS = require('../src/data/genshin-targets.json');
  const chars = require('../src/data/genshin-characters.json');
  const details = require('../src/data/genshin-details.json');
  const { buildsByChar } = await import('../src/roster.js');
  const Genshin = require('../electron/scan/genshin.cjs');
  const builds = buildsByChar(chars, { chars: Genshin.mergeBuilds(demo.BUILDS, demo.SCANS), demo: true }, (c) => details.characters[c.id]);
  const targetsFor = (id) => mergeTargets(PRESETS, {}, id).targets;
  const g = demo.withDemoData({}, true, NOW).gear.genshin;
  const rows = inventory(g.pieces, builds);
  assert.ok(rows.length >= 8);
  const kinds = new Set(rows.map((r) => verdict(r, builds, demo.OWNED, targetsFor).kind));
  for (const k of ['keep', 'maybe', 'fodder']) assert.ok(kinds.has(k), k);
  const reset = require('../electron/games/genshin.cjs').checklist.reset;
  const weeks = runsByWeek(g.runs, reset, NOW);
  assert.equal(weeks.length, 8);
  assert.ok(weeks.every((w) => w.runs > 0));
  assert.equal(runsByDomain(g.runs).length, 4); // three domains and Unknown
});

test('demoWishlistGames marks the sample wishlist so the window can tell it from the user\'s own', () => {
  assert.deepEqual(demo.demoWishlistGames({}, true), ['genshin', 'hsr']);
  assert.deepEqual(demo.demoWishlistGames({}, false), []);
  assert.deepEqual(demo.demoWishlistGames({ wishlist: { genshin: ['furina'] } }, true), ['hsr']);
  assert.deepEqual(demo.withDemoLists({ wishlist: { genshin: ['furina'] } }, true).wishlist.genshin, ['furina']);
});

test('demo has 6 Wuthering Waves sessions and adds no pulls, stamina or endgame for it', () => {
  const w = demo().filter((s) => s.game === 'wuwa');
  assert.equal(w.length, require('../electron/games/index.cjs').some((g) => g.id === 'wuwa') ? 6 : 0, '6 once the game ships, none while it is unconfirmed');
  assert.ok(w.every((s) => s.demo === true && s.end <= Date.now() && s.end - s.start >= 3_600_000 && s.end - s.start <= 2 * 3_600_000 && Date.now() - s.start < 15 * 24 * 3_600_000));
  const d = demo.withDemoData({}, true, NOW);
  for (const k of ['pulls', 'stamina', 'endgameLog']) assert.equal(d[k]?.wuwa, undefined, k);
});

test('demo.storage has the five kinds and a kept backup', () => {
  const r = demo.storage(Date.now());
  assert.deepEqual(r.kinds.map((k) => k.key), ['data', 'backups', 'cache', 'shots', 'other']);
  assert.equal(r.backups.length, 3);
  assert.ok(r.backups.some((b) => b.kept));
  assert.equal(r.freeable, r.kinds.find((k) => k.key === 'cache').bytes);
  assert.equal(r.exact, true);
});

test('HSR pairs its sample ranks with sample ownership only, independently of Genshin', () => {
  const data = { sessions: [], owned: {}, ranks: { genshin: { amber: { rank: 2, at: NOW, src: 'manual' } } } };
  const view = d => demo.activity(d, true, []);
  assert.equal(view(data).owned.hsr.length, 12);
  assert.equal(view(data).owned.genshin, undefined);
  assert.ok(view(data).sampleOwned.includes('hsr'));
  const sample = demo.withDemoData(data, true, NOW).ranks;
  assert.deepEqual(sample.genshin, data.ranks.genshin);
  const ranks = Object.values(sample.hsr).map(r => r.rank);
  assert.equal(ranks.length, 11);
  assert.ok(ranks.includes(0) && ranks.includes(6) && ranks.some(n => n > 0 && n < 6));
  assert.equal(demo.activity(data, false, []).owned.hsr, undefined);
  assert.equal(demo.withDemoData(data, false, NOW).ranks, undefined);
  for (const d of [{ ...data, owned: { hsr: [] } }, { ...data, owned: { hsr: ['march-7th'] } }, { ...data, ranks: sample }]) {
    assert.equal(demo.withDemoData(d, true, NOW).ranks, undefined);
    assert.deepEqual(view(d).owned.hsr, d.owned.hsr);
  }
  assert.deepEqual(data.owned, {});
  assert.equal(data.ranks.hsr, undefined);
});

test('every Star Rail demo rank has an owned character from the game roster', () => {
  const ids = new Set(require('../src/data/hsr-characters.json').characters.map(c => c.id));
  assert.equal(new Set(demo.HSR_OWNED).size, 12);
  for (const id of demo.HSR_OWNED) assert.ok(ids.has(id), id);
  for (const id of Object.keys(demo.ranks(NOW).hsr)) assert.ok(demo.HSR_OWNED.includes(id));
});

test('weekly caps demo (spec 141): ids from the game file, only on an empty ZZZ, never over real reads', () => {
  const zzz = require('../electron/games/zzz.cjs');
  const W = require('../electron/weeklycaps.cjs');
  const { gameWeek } = require('../electron/checklist.cjs');
  const caps = demo.weeklyCaps(NOW);
  assert.deepEqual(Object.keys(caps), ['zzz']);
  assert.equal(caps.zzz.week, gameWeek(NOW, zzz.checklist.reset, 1));
  assert.deepEqual(Object.keys(caps.zzz.reads).sort(), zzz.weeklyCaps.map((c) => c.id).sort());
  for (const r of Object.values(caps.zzz.reads)) assert.deepEqual([r.at, r.conf], [NOW, 92]);
  assert.deepEqual(W.read(caps, [zzz]), caps, 'the cleaner keeps every demo read');
  assert.ok(zzz.weeklyCaps.every((c) => c.max === null), 'demo limits are not copied into the game file');
  assert.equal(demo.withDemoData({}, false, NOW).weeklyCaps, undefined);
  assert.deepEqual(demo.withDemoData({}, true, NOW).weeklyCaps, caps);
  const real = { zzz: { week: caps.zzz.week, reads: { ridu: { value: 5, max: null, at: NOW, conf: null } } } };
  assert.equal(demo.withDemoData({ weeklyCaps: real }, true, NOW).weeklyCaps, undefined);
  const other = { genshin: { week: caps.zzz.week, reads: {} } };
  assert.deepEqual(Object.keys(demo.withDemoData({ weeklyCaps: other }, true, NOW).weeklyCaps).sort(), ['genshin', 'zzz']);
});

test('sample histories validate and leave personal history alone', () => {
  const tracked = demo.gearTracked(NOW);
  assert.equal(tracked.length, 2);
  assert.deepEqual(tracked[0].snaps.map(s => s.level), [0, 4, 8, 12, 20]);
  assert.equal(tracked[0].wearers.length, 2);
  assert.ok(tracked[1].pending);
  assert.deepEqual(Gear.cleanGear(demo.withDemoData({}, true, NOW).gear).genshin.tracked, tracked);
  const personal = [{ ...tracked[0], id: 'mine' }];
  assert.deepEqual(demo.withDemoData({ gear: { genshin: { tracked: personal } } }, true, NOW).gear.genshin.tracked, personal);
});

// Idea 101: demo daily reads
test('demo.dailyRead passes cleanDaily: 3 of 4 commissions 20 minutes ago and pass level 41', () => {
  const Daily = require('../electron/daily-read.cjs');
  const d = demo.dailyRead(NOW);
  assert.deepEqual(Daily.cleanDaily({ genshin: d }).genshin, d, 'nothing is dropped');
  assert.deepEqual(d.commissions, { done: 3, total: 4, at: NOW - 20 * 60e3, conf: 93 });
  assert.deepEqual([d.pass.level, d.pass.xp, d.pass.xpMax, d.pass.week, d.pass.weekMax], [41, 612, 1000, 1640, 10000]);
  assert.deepEqual(d.held, {});
});

test('demo daily reads are added only with demo on and no stored reads, and never replace them', () => {
  assert.equal(demo.withDemoData({}, false, NOW).dailyRead, undefined);
  assert.ok(demo.withDemoData({}, true, NOW).dailyRead.genshin.commissions);
  const own = { dailyRead: { genshin: { commissions: { done: 1, total: 4, at: 1, conf: null }, pass: null, held: {} } } };
  assert.equal(demo.withDemoData(own, true, NOW).dailyRead, undefined);
  const passOnly = { dailyRead: { genshin: { commissions: null, pass: { level: 3, xp: null, xpMax: null, week: null, weekMax: null, at: 1, conf: null }, held: {} } } };
  assert.equal(demo.withDemoData(passOnly, true, NOW).dailyRead, undefined);
  const heldOnly = { dailyRead: { genshin: { commissions: null, pass: null, held: { commissions: { done: 4, total: 4, at: 1, conf: 45 } } } } };
  assert.equal(demo.withDemoData(heldOnly, true, NOW).dailyRead, undefined, 'a stored uncertain read survives restart in demo mode');
  const other = { dailyRead: { hsr: { commissions: { done: 1, total: 4, at: 1, conf: null }, pass: null, held: {} } } };
  const d = demo.withDemoData(other, true, NOW).dailyRead;
  assert.deepEqual(Object.keys(d).sort(), ['genshin', 'hsr'], 'other games are kept');
});

test('demo daily reads stay in memory: the input data is not changed', () => {
  const data = { dailyRead: {} };
  demo.withDemoData(data, true, NOW);
  assert.deepEqual(data, { dailyRead: {} });
});

// Idea 101: the demo read is always within the current game day (reset 04:00 UTC+1 in Oslo).
test('demo.dailyRead stays within the current game day around the Monday reset', async () => {
  const { gameDay, gameWeek } = require('../electron/checklist.cjs');
  const game = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
  const reset = game.checklist.reset;
  const osloAt = (h, m) => Date.UTC(2026, 11, 21, h - 1, m);
  const { commissionsView, passView, homePart, readText } = await import('../src/dailyRead.js');
  const cases = [[4, 1, osloAt(4, 0), '2026-12-21'], [4, 30, osloAt(4, 10), '2026-12-21'], [3, 59, osloAt(3, 39), '2026-12-20']];
  for (const [h, m, expectAt, day] of cases) {
    const now = osloAt(h, m);
    const r = demo.dailyRead(now);
    assert.equal(r.commissions.at, expectAt, `${h}:${m} read time`);
    assert.equal(r.pass.at, expectAt);
    assert.equal(gameDay(now, reset), day);
    assert.equal(gameDay(r.commissions.at, reset), day);
    assert.equal(commissionsView(r, reset, now).state, 'fresh');
    assert.match(readText(r.commissions.at, now, reset), /^Read today/);
    assert.deepEqual(homePart(game, r, now), { text: `${game.daily.commissions.name} 3/4` });
    assert.equal(passView(r, reset, now).weekFresh, true, 'weekly progress is not Unknown');
    assert.equal(gameWeek(r.pass.at, reset), gameWeek(now, reset));
  }
});

test('First clear samples use three local dates, never replace targets and never write sample runs', async () => {
  const Log = require('../electron/endgame-log.cjs');
  const { summary } = await import('../src/firstClear.js');
  const now = +new Date(2026, 2, 30, 0, 1);
  const { targets } = demo.firstClear(now).genshin;
  assert.deepEqual(Log.cleanTargets(targets), targets);
  const info = summary(targets[0]);
  assert.equal(info.attempts, 7);
  assert.equal(info.days, 3);
  assert.deepEqual(info.fail.team, demo.TEAMS.abyssA);
  assert.deepEqual(info.changed, { in: ['yelan'], out: [demo.TEAMS.abyssA[3]] });
  const sample = endgameLog => demo.withDemoData({ endgameLog }, true, now).endgameLog;
  const real = Log.applyTarget({}, ['genshin'], 'genshin', { add: 'Real' }, 20);
  assert.deepEqual(sample(real).genshin.targets, real.genshin.targets);
  assert.ok(sample(real).genshin.runs.length);
  assert.deepEqual(real.genshin.runs, []);
  const empty = Log.applyTarget(real, ['genshin'], 'genshin', { remove: 't20' }, 21);
  assert.deepEqual(sample(empty).genshin.targets, []);
  const scanned = Log.record(empty, ['genshin'], 'genshin', { mode: 'X', stars: 1 }, 22).all;
  assert.deepEqual(sample(scanned).genshin, scanned.genshin);
  assert.equal(sample(scanned).hsr.runs.length, 12);
  assert.equal(sample({ ...scanned, hsr: { runs: scanned.genshin.runs } }), undefined);
});

test('demo.idle (spec 206): three stretches of 20 to 40 minutes inside demo sessions from the last 30 days', () => {
  const sessions = demo();
  const idle = demo.idle(sessions, Date.now());
  const keys = Object.keys(idle);
  assert.equal(keys.length, 3);
  const { cleanStretches } = require('../electron/trackrules.cjs');
  for (const key of keys) {
    const s = sessions.find((x) => `${x.game}:${x.start}` === key);
    assert.ok(s && s.demo, `${key} is a demo session`);
    assert.ok(Date.now() - s.start <= 30 * 24 * 3_600_000);
    assert.equal(idle[key].length, 1);
    const len = idle[key][0].to - idle[key][0].from;
    assert.ok(len >= 20 * 60_000 && len <= 40 * 60_000, 'between 20 and 40 minutes');
    assert.deepEqual(cleanStretches(s, idle[key]), idle[key], 'lies inside the session');
  }
  assert.deepEqual(demo.idle([], Date.now()), {});
  assert.deepEqual(demo.idle([{ game: 'g', start: Date.now() - 3_600_000, end: Date.now() - 3_000_000 }], Date.now()), {}, 'real or short sessions get nothing');
  assert.deepEqual(demo.idle(null), {});
});

test('Star Rail sample pulls: only when nothing is stored, listed in pullsDemo, stripped before saving (#186)', () => {
  const d = demo.withDemoData({}, true, NOW);
  assert.deepEqual(d.pulls.hsr, { wallet: { currency: 16000, items: 0 }, pity: { character: 10, weapon: 23 }, guaranteed: { character: true, weapon: true }, log: [{ date: '2026-11-20', name: 'Himeko', pity: 62, banner: 'character', won5050: true }] });
  assert.ok(demo.HSR_OWNED.includes('himeko'));
  assert.deepEqual(demo.savingsSources({}, true, NOW).pullsDemo, ['genshin', 'hsr']);
  assert.deepEqual(demo.savingsSources({}, false, NOW).pullsDemo, []);
  const mine = { pulls: { hsr: { pity: { character: 3 } } } };
  assert.deepEqual(demo.withDemoData(mine, true, NOW).pulls.hsr, { pity: { character: 3 } });
  assert.deepEqual(demo.savingsSources(mine, true, NOW).pullsDemo, ['genshin']);
  assert.equal(demo.stripDemoPulls(d.pulls.hsr, undefined, 'hsr', true), null);
  const edited = { ...d.pulls.hsr, pity: { character: 10, weapon: 50 } };
  assert.deepEqual(demo.stripDemoPulls(edited, undefined, 'hsr', true), { pity: { weapon: 50 } });
  assert.deepEqual(demo.stripDemoPulls(d.pulls.hsr, { pity: { weapon: 1 } }, 'hsr', true), d.pulls.hsr, 'own pulls: nothing stripped');
  assert.equal(demo.stripDemoPulls(d.pulls.hsr, undefined, 'zzz', true), d.pulls.hsr, 'other games unchanged');
});

test('Pull runway demo (spec 207): one dated target, one Date unknown target and one conflict, never saved', async () => {
  const { runway } = await import('../src/savings.js');
  const { gameModule, pullRates } = await import('../src/games/index.js');
  const games = require('../electron/games/index.cjs');
  const now = new Date(2026, 11, 20, 12).getTime();
  const src = demo.savingsSources({}, true, now);
  const state = { games: games.filter((g) => ['genshin', 'hsr'].includes(g.id)), sessions: [], ...src, banners: { genshin: demo.banners(now) }, savings: demo.withDemoData({}, true, now).savings };
  const mods = Object.fromEntries(state.games.map((g) => [g.id, gameModule(g.id)]));
  const rows = runway(state, mods, now, Object.fromEntries(state.games.map((g) => [g.id, pullRates(g.id)])));
  const hsr = rows.find((r) => r.game.id === 'hsr');
  assert.deepEqual(hsr.targets.map((t) => [t.available, t.need, t.date]), [[100, 80, null], [20, 180, null]]);
  assert.equal(hsr.conflicts.length, 1);
  const gen = rows.find((r) => r.game.id === 'genshin');
  assert.equal(gen.targets.filter((t) => t.date !== null).length, 1);
  assert.equal(gen.targets[0].id, demo.WISHLIST[0]);
  assert.equal(Math.round((gen.targets[0].date - new Date(2026, 11, 20).getTime()) / 86_400_000), 14);
  assert.equal(gen.targets.filter((t) => t.date === null).length, 1);
  assert.deepEqual(src.pullsDemo, ['genshin', 'hsr']);
  assert.deepEqual(src.wishlistDemo, ['genshin', 'hsr']);
});

test('sample Star Rail wallet and wishlist are stripped before saving, own values stay', () => {
  assert.equal(demo.stripDemoPulls(demo.hsrPulls(), undefined, 'hsr', true), null);
  assert.deepEqual(demo.stripDemoPulls({ ...demo.hsrPulls(), pity: { character: 3 } }, undefined, 'hsr', true), { pity: { character: 3 } });
  assert.deepEqual(demo.stripDemoWishlist([...demo.WISHLISTS.hsr, 'firefly-afterflare'], [], 'hsr', true), ['firefly-afterflare']);
  assert.deepEqual(demo.stripDemoWishlist(demo.WISHLISTS.hsr, [], 'hsr', false), demo.WISHLISTS.hsr);
  assert.deepEqual(demo.wishDemo({ wishlist: { hsr: ['x'] } }, true), { genshin: true });
  assert.deepEqual(demo.withDemoData({ pulls: { hsr: { pity: { character: 1 } } } }, true, Date.now()).pulls.hsr, { pity: { character: 1 } });
});

test('stripDemoWishlist / stripDemoPulls ignore inherited keys like "constructor"', () => {
  assert.deepEqual(demo.stripDemoWishlist(['a', 'b'], [], 'constructor', true), ['a', 'b']);
  assert.deepEqual(demo.stripDemoWishlist(['a'], [], 'toString', true, false), ['a']);
  const v = { wallet: { currency: 5 } };
  assert.equal(demo.stripDemoPulls(v, undefined, 'constructor', true), v);
  assert.equal(demo.stripDemoPulls(v, undefined, '__proto__', true), v);
});

test('demo loadouts come with the sample teams only, and never replace the user\'s teams', () => {
  const d = demo.withDemoData({}, true, NOW);
  assert.deepEqual(Object.keys(d.loadouts.genshin), ['abyssA', 'abyssB']);
  const mine = demo.withDemoData({ teams: { genshin: { abyssA: ['a', null, null, null] } } }, true, NOW);
  assert.equal(mine.loadouts, undefined);
});

test('staminaStrip on the demo state has two cards with a number and one without (spec 220)', async () => {
  const { staminaStrip } = await import('../src/home.js');
  const games = require('../electron/games/index.cjs');
  const d = demo.withDemoData({ stamina: {} }, true, NOW);
  const cards = staminaStrip({ games, stamina: d.stamina }, NOW);
  assert.deepEqual(cards.map((c) => [c.game.id, c.set]), [['genshin', true], ['hsr', true], ['zzz', false]]);
  assert.equal(cards[1].current, '214');
  assert.equal(cards[1].reserve.label, 'Reserve 1,960');
});

test('sample team numbers pass the cleaner, name only sample teams and never sit next to real data', () => {
  const { cleanNeeds } = require('../electron/teamcheck.cjs');
  const needs = demo.teamNeeds().genshin;
  assert.deepEqual(cleanNeeds(needs), needs);
  for (const [slot, chars] of Object.entries(needs)) for (const id of Object.keys(chars)) assert.ok(demo.TEAMS[slot].includes(id), id);
  assert.equal(demo.withDemoData({}, true).teamNeedsDemo, true);
  assert.deepEqual(demo.withDemoData({}, false), {});
  for (const data of [{ teams: { genshin: { abyssA: ['a'] } } }, { teamNeeds: { genshin: { abyssA: { a: 200 } } } }]) {
    assert.equal(demo.withDemoData(data, true).teamNeeds, undefined);
  }
  assert.equal(demo.withDemoData({}, true, Date.now(), { chars: { 1: {} } }).teamNeeds, undefined, 'real scans');
});
