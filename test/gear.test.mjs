import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slotValue, fitScore, rankFits, ownerStatus, teamConflict, fourPiece, conflictText, abyssTeams, inventory, verdict, invStats, usedProps, filterInventory, runStats, runsByWeek, runsByDomain, planGearChange, pieceId, pieceOwner, PAGE } from '../src/gear.js';
import { rollsFor, wornPieces, rollMatrix, setCounts, critSummary, pieceError } from '../src/gear.js';

const P = (k) => `FIGHT_PROP_${k}`;
const relic = (o = {}) => ({ slot: 'circlet', set: 1, setName: 'A', level: 20, rarity: 5, main: { prop: P('CRITICAL'), value: 31.1 }, subs: [{ prop: P('CRITICAL_HURT'), value: 14 }], ...o });
const worn = (o) => ({ relics: [relic(o)] });

test('slotValue sums main and subs, ignores percent ATK/HP/DEF', () => {
  const r = relic({ subs: [{ prop: P('CRITICAL'), value: 3.9 }, { prop: P('ATTACK_PERCENT'), value: 5 }, { prop: P('ATTACK'), value: 30 }] });
  assert.equal(Math.round(slotValue(r, 'cr') * 10), 350);
  assert.equal(slotValue(r, 'atk'), 30);
  assert.equal(slotValue(null, 'cr'), 0);
  assert.equal(slotValue(r, 'nope'), 0);
});

test('score is 0 when the piece equals the current one', () => {
  assert.deepEqual(fitScore(relic(), relic(), { cr: { min: 70 }, cd: { min: 140 } }), { score: 0, counted: 2 });
});

test('gain is clamped to 1 and -1', () => {
  assert.equal(fitScore(relic(), null, { cr: { min: 10 } }).score, 100);
  assert.equal(fitScore(null, relic(), { cr: { min: 10 } }).score, -100);
});

test('percent ATK, HP and DEF are not scored, and targets without min are skipped', () => {
  const r = relic({ main: { prop: P('ATTACK_PERCENT'), value: 46.6 }, subs: [] });
  assert.deepEqual(fitScore(r, null, { atk: { min: 1900 } }), { score: 0, counted: 1 });
  assert.deepEqual(fitScore(r, null, { cr: { max: 80 } }), { score: 0, counted: 0 });
  assert.deepEqual(fitScore(r, null, null), { score: 0, counted: 0 });
});

test('score averages the gains and rounds', () => {
  assert.equal(fitScore(relic(), null, { cr: { min: 62.2 }, cd: { min: 1000 } }).score, Math.round(((31.1 / 62.2) + 0.014) / 2 * 100));
});

const name = (id) => id;
const T = { cr: { min: 70 } };
test('no targets excludes the character', () => {
  const out = rankFits(relic(), { a: worn() }, ['a', 'b'], (id) => (id === 'a' ? T : {}), 3, name);
  assert.deepEqual(out.map((x) => x.char), ['a']);
});

test('no relics gives Not scanned and sorts last', () => {
  const out = rankFits(relic(), { a: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }) }, ['a', 'b', 'c'], () => T, 3, name);
  assert.equal(out.at(-1).label, 'Not scanned');
  assert.equal(out.at(-1).score, null);
  assert.equal(out.length, 3);
});

test('Wears it now, Wrong set, Upgrade and No gain labels', () => {
  const builds = {
    w: worn(), // same piece
    s: { relics: [1, 2, 3, 4].map((n) => ({ ...relic({ set: 9, slot: ['flower', 'plume', 'sands', 'goblet'][n - 1] }) })).concat(relic({ set: 9, main: { prop: P('HP'), value: 1 }, subs: [] })) },
    u: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }),
    n: worn({ main: { prop: P('CRITICAL'), value: 60 } }),
  };
  const out = Object.fromEntries(rankFits(relic(), builds, ['w', 's', 'u', 'n'], () => T, 10, name).map((x) => [x.char, x]));
  assert.equal(out.w.label, 'Wears it now');
  assert.equal(out.s.label, 'Wrong set');
  assert.equal(out.u.label, `Upgrade of ${out.u.score} points`);
  assert.ok(out.u.score > 0);
  assert.equal(out.n.label, 'No gain');
});

test('order is score descending then name, limited to 3', () => {
  const builds = { b: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }), a: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }), c: worn({ main: { prop: P('HP'), value: 1 }, subs: [] }), d: worn() };
  const out = rankFits(relic(), builds, ['d', 'c', 'b', 'a'], () => T, 3, name);
  assert.deepEqual(out.map((x) => x.char), ['a', 'b', 'c']);
  assert.deepEqual(rankFits(null, builds, ['a'], () => T), []);
});

test('fourPiece reads build.sets or counts relics', () => {
  assert.equal(fourPiece({ sets: [{ id: 5, pieces: 4 }] }), 5);
  assert.equal(fourPiece({ sets: [{ id: 5, pieces: 2 }], relics: [] }), null);
  assert.equal(fourPiece({ relics: [1, 2, 3, 4].map(() => ({ set: 7 })) }), 7);
  assert.equal(fourPiece(null), null);
});

test('owner is unknown after the slot piece changed', () => {
  const last = { relic: relic(), char: 'yelan', at: 1, owner: null };
  assert.deepEqual(ownerStatus(last, { yelan: worn() }), { owner: 'yelan', known: true });
  assert.deepEqual(ownerStatus(last, { yelan: worn({ level: 16 }) }), { owner: null, known: false });
  assert.deepEqual(ownerStatus(last, {}), { owner: null, known: false });
  assert.deepEqual(ownerStatus(null, {}), { owner: null, known: false });
  assert.deepEqual(ownerStatus({ ...last, owner: 'furina' }, {}), { owner: 'furina', known: true });
});

test('conflict shows with both teams and is gone after removal', () => {
  const teams = { abyssA: ['furina', null], abyssB: ['yelan'] };
  assert.deepEqual(teamConflict('furina', 'yelan', teams), { team: 2, half: 'second' });
  assert.equal(conflictText('Yelan', { team: 2, half: 'second' }), 'Yelan uses it in team 2, Spiral Abyss second half');
  assert.deepEqual(teamConflict('furina', 'yelan', { abyssA: ['furina'], abyssB: [] }), null);
  assert.deepEqual(teamConflict('furina', 'yelan', { abyssA: ['furina', 'yelan'] }), { team: 1, half: 'first' });
  assert.equal(teamConflict('bennett', 'yelan', teams), null);
  assert.equal(teamConflict('furina', 'furina', teams), null);
});

test('unknown owner gives no conflict', () => {
  assert.equal(teamConflict('furina', null, { abyssA: ['furina'] }), null);
});

test('abyssTeams lists both halves', () => {
  assert.deepEqual(abyssTeams({ abyssA: ['a', null] }), [{ team: 1, half: 'first', ids: ['a'] }, { team: 2, half: 'second', ids: [] }]);
});

// --- Artifact inventory and domain drops (ideas 96 and 123) ---
const piece = (o = {}) => ({ id: 'p-a', relic: relic(), char: null, at: 100, ...o });
const t = { cr: { min: 70 }, cd: { min: 140 } };
const targetsFor = (id) => ({ yelan: t, furina: t, nobody: {} })[id] || {};
const none = () => ({});
const stronger = relic({ main: { prop: P('CRITICAL'), value: 31.1 }, subs: [{ prop: P('CRITICAL_HURT'), value: 40 }] });
const row = (o = {}) => ({ id: 'p-a', relic: relic(), wearer: null, wearerKnown: true, at: 1, removable: true, ...o });

test('inventory merges equipped and read pieces without duplicates, newest first', () => {
  const builds = { yelan: { scanned: 50, relics: [relic()] }, furina: { relics: [relic({ slot: 'sands' })] } };
  const rows = inventory([piece({ char: 'yelan', at: 100 }), piece({ id: 'p-b', relic: relic({ slot: 'plume' }), at: 200 })], builds, (id) => id.toUpperCase());
  assert.deepEqual(rows.map((r) => [r.id, r.wearer, r.at]), [['p-b', null, 200], ['p-a', 'yelan', 100], [pieceId(relic({ slot: 'sands' })), 'furina', 0]]);
  assert.equal(rows[1].wearerName, 'YELAN');
});

test('inventory: equipped pieces come in from day one; the same piece on a build and in pieces is one row', () => {
  const rows = inventory([], { yelan: { scanned: 7, relics: [relic(), relic({ slot: 'plume' })] } });
  assert.deepEqual(rows.map((r) => [r.wearer, r.wearerKnown, r.removable, r.at]), [['yelan', true, false, 7], ['yelan', true, false, 7]]);
  assert.equal(inventory([piece(), piece({ id: 'p-dup' })], {}).length, 1, 'same signature in two stored rows shows once');
});

test('inventory: Unused, Unknown owner and Remove', () => {
  const builds = { yelan: { relics: [relic({ level: 16 })] } };
  const [unused] = inventory([piece({ char: null })], builds);
  assert.deepEqual([unused.wearer, unused.wearerKnown, unused.removable], [null, true, true]);
  const [moved] = inventory([piece({ char: 'yelan' })], builds); // yelan wears another piece in that slot now
  assert.deepEqual([moved.wearer, moved.wearerKnown, moved.removable], [null, false, false], 'contradicted scan is unknown, not removable');
  const [worn] = inventory([piece({ char: 'yelan' })], { yelan: { relics: [relic()] } });
  assert.deepEqual([worn.wearer, worn.wearerKnown, worn.removable], ['yelan', true, false]);
  assert.deepEqual(inventory(undefined, undefined), []);
});

test('verdict 1: a piece with a known wearer is Keep, In use, even when it is 4-star with no target stats', () => {
  const r = row({ wearer: 'yelan', relic: relic({ rarity: 4, main: { prop: P('HP'), value: 1 }, subs: [] }) });
  assert.deepEqual(verdict(r, {}, [], none), { kind: 'keep', reason: 'In use' });
  assert.equal(verdict(row({ wearer: 'yelan', wearerKnown: false }), {}, [], none).kind, 'unknown');
});

test('verdict 2: an unused upgrade for an owned character with targets is Keep, Upgrade for {name}', () => {
  const builds = { yelan: worn({ subs: [{ prop: P('CRITICAL_HURT'), value: 10 }] }) };
  const v = verdict(row({ relic: stronger }), builds, ['yelan'], targetsFor, (id) => id === 'yelan' ? 'Yelan' : id);
  assert.deepEqual(v, { kind: 'keep', reason: 'Upgrade for Yelan' });
  assert.equal(verdict(row({ relic: stronger }), builds, [], targetsFor).kind, 'unknown', 'not owned: no candidates');
});

test('verdict 3: no candidate with a target gives unknown, and Atlas does not judge', () => {
  const v = verdict(row({ relic: relic({ rarity: 4 }) }), {}, ['nobody', 'yelan'], none);
  assert.deepEqual(v, { kind: 'unknown', reason: 'Add a build target to judge this piece' });
  assert.equal(verdict(row(), {}, undefined, targetsFor).kind, 'unknown');
});

test('verdict 4: 4-star or lower, or no target stat above 0, is Fodder', () => {
  assert.deepEqual(verdict(row({ relic: relic({ rarity: 4 }) }), {}, ['yelan'], targetsFor), { kind: 'fodder', reason: '4-star or lower' });
  assert.equal(verdict(row({ relic: relic({ rarity: 1 }) }), {}, ['yelan'], targetsFor).kind, 'fodder');
  const useless = relic({ main: { prop: P('HP_PERCENT'), value: 46.6 }, subs: [{ prop: P('ATTACK_PERCENT'), value: 5 }] });
  assert.deepEqual(verdict(row({ relic: useless }), {}, ['yelan'], targetsFor), { kind: 'fodder', reason: 'No target uses these stats' });
});

test('verdict 5: everything else is Maybe; an unknown rarity is not Fodder', () => {
  assert.deepEqual(verdict(row(), {}, ['yelan'], targetsFor), { kind: 'maybe', reason: 'Might fit later' });
  assert.equal(verdict(row({ relic: relic({ rarity: null }) }), {}, ['yelan'], targetsFor).kind, 'maybe');
});

test('verdict order: in use beats upgrade beats unknown beats fodder beats maybe', () => {
  const builds = { yelan: worn({ subs: [{ prop: P('CRITICAL_HURT'), value: 10 }] }) };
  const four = relic({ rarity: 4, subs: [{ prop: P('CRITICAL_HURT'), value: 40 }] });
  assert.equal(verdict(row({ relic: four, wearer: 'yelan' }), builds, ['yelan'], targetsFor).reason, 'In use');
  assert.equal(verdict(row({ relic: four }), builds, ['yelan'], targetsFor).kind, 'keep', 'an upgrade beats 4-star');
  assert.equal(verdict(row({ relic: four }), {}, ['yelan'], targetsFor).kind, 'fodder');
  assert.equal(verdict(row({ relic: four }), {}, ['yelan'], none).kind, 'unknown', 'no targets beats 4-star');
});

test('invStats counts read, equipped, unused and fodder', () => {
  const rows = [row({ wearer: 'a' }), row(), row({ wearer: null, wearerKnown: false }), row()];
  const verdicts = [{ kind: 'keep' }, { kind: 'fodder' }, { kind: 'maybe' }, { kind: 'unknown' }];
  assert.deepEqual(invStats(rows, verdicts), { read: 4, equipped: 1, unused: 3, fodder: 1 });
  assert.deepEqual(invStats([], []), { read: 0, equipped: 0, unused: 0, fodder: 0 });
  assert.equal(invStats([row()], [{ kind: 'unknown' }]).fodder, 0, 'no targets: no safe fodder');
});

test('filters: Keep, Maybe and Fodder; unknown shows only under All pieces', () => {
  const items = ['keep', 'maybe', 'fodder', 'unknown', 'fodder'].map((kind, i) => ({ row: row({ id: 'r' + i }), verdict: { kind } }));
  assert.equal(filterInventory(items, 'all').length, 5);
  assert.deepEqual(filterInventory(items, 'fodder').map((i) => i.row.id), ['r2', 'r4']);
  assert.equal(filterInventory(items, 'keep').length, 1);
  assert.equal(filterInventory(items, 'maybe').length, 1);
  assert.equal(PAGE, 50);
});

test('usedProps lists the props that targets of the given characters use', () => {
  assert.deepEqual([...usedProps(['yelan', 'nobody'], targetsFor)].sort(), [P('CRITICAL'), P('CRITICAL_HURT')]);
  assert.equal(usedProps([], targetsFor).size, 0);
  assert.equal(usedProps(['yelan'], () => ({ unknown: { min: 1 } })).size, 0);
});

test('runStats with and without runs', () => {
  assert.deepEqual(runStats([]), { runs: 0, perRun: null });
  assert.deepEqual(runStats(), { runs: 0, perRun: null });
  assert.deepEqual(runStats([{ five: 2 }, { five: 0 }, { five: 1 }, { five: 1 }]), { runs: 4, perRun: 1 });
});

const RESET = { hour: 4, utcOffset: 1 }; // 04:00 UTC+1 = 03:00 UTC
const utc = (d, h = 12) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00Z`);
const run = (at, five = 1) => ({ at, domain: null, five, four: 0 });

test('runsByWeek gives the last 8 game weeks, oldest left, with empty weeks', () => {
  const now = utc('2026-12-17'); // a Thursday: the game week started Monday 2026-12-14
  const weeks = runsByWeek([run(utc('2026-12-15')), run(utc('2026-12-16'), 3), run(utc('2026-11-02'))], RESET, now);
  assert.equal(weeks.length, 8);
  assert.deepEqual([weeks[0].week, weeks[7].week], ['2026-10-26', '2026-12-14']);
  assert.deepEqual(weeks[7], { week: '2026-12-14', runs: 2, perRun: 2 });
  assert.deepEqual(weeks[1], { week: '2026-11-02', runs: 1, perRun: 1 });
  assert.deepEqual(weeks[6], { week: '2026-12-07', runs: 0, perRun: null });
  assert.equal(runsByWeek([run(utc('2026-10-20'))], RESET, now).every((w) => w.runs === 0), true, 'older than 8 weeks is left out');
  assert.equal(runsByWeek([run(utc('2026-12-30'))], RESET, now).every((w) => w.runs === 0), true, 'a run after now is left out');
});

test('runsByWeek follows the 04:00 reset: before it a run belongs to the week before', () => {
  const now = utc('2026-12-17');
  const beforeReset = Date.parse('2026-12-14T02:59:00Z'); // 03:59 UTC+1, Monday: still last week
  const afterReset = Date.parse('2026-12-14T03:00:00Z'); // 04:00 UTC+1: the new week
  const w = runsByWeek([run(beforeReset), run(afterReset, 2)], RESET, now);
  assert.deepEqual([w[6].runs, w[7].runs, w[7].perRun], [1, 1, 2]);
  assert.deepEqual(runsByWeek([], RESET, now).map((x) => x.runs), Array(8).fill(0));
  assert.deepEqual(runsByWeek([run(1)], null, now), [], 'no reset: nothing to chart');
  assert.equal(runsByWeek([], RESET, now, 3).length, 3);
});

test('runsByDomain groups by normalised name, newest spelling, most runs first and Unknown last', () => {
  const runs = [
    { at: 1, domain: 'Ridge Watch', five: 1, four: 0 }, { at: 2, domain: 'ridge  watch', five: 2, four: 0 }, { at: 3, domain: 'RIDGE-WATCH', five: 0, four: 1 },
    { at: 4, domain: 'Midsummer Courtyard', five: 2, four: 0 }, { at: 5, domain: null, five: 1, four: 0 }, { at: 6, domain: null, five: 1, four: 0 }, { at: 7, domain: null, five: 1, four: 0 }, { at: 8, domain: null, five: 0, four: 1 },
  ];
  assert.deepEqual(runsByDomain(runs), [
    { name: 'RIDGE-WATCH', runs: 3, perRun: 1 },
    { name: 'Midsummer Courtyard', runs: 1, perRun: 2 },
    { name: 'Unknown', runs: 4, perRun: 0.75 },
  ]);
  assert.deepEqual(runsByDomain([]), []);
  assert.deepEqual(runsByDomain([{ at: 1, domain: '!!!', five: 1, four: 0 }]).map((d) => d.name), ['Unknown']);
});

test('planGearChange: removing a piece or run is local for samples and saved for real data', () => {
  const games = [{ id: 'genshin', features: ['gear'] }];
  const gear = { genshin: { last: null, weapons: [], pieces: [{ id: 'p-1', relic: relic(), char: null, at: 1 }, { id: 'demo-p0', relic: relic({ slot: 'sands' }), char: null, at: 2 }], runs: [{ at: 5, domain: null, five: 1, four: 0 }] } };
  const real = planGearChange({ games, gear }, 'genshin', { removePiece: 'p-1' });
  assert.deepEqual([real.persist, real.gear.genshin.pieces.map((p) => p.id)], [true, ['demo-p0']]);
  const sample = planGearChange({ games, gear }, 'genshin', { removePiece: 'demo-p0' });
  assert.deepEqual([sample.persist, sample.gear.genshin.pieces.map((p) => p.id)], [false, ['p-1']]);
  assert.deepEqual([planGearChange({ games, gear }, 'genshin', { removeRun: 5 }).persist, planGearChange({ games, gear, gearDemo: { runs: true } }, 'genshin', { removeRun: 5 }).persist], [true, false]);
  assert.equal(planGearChange({ games, gear }, 'genshin', { removeRun: 9 }), null);
  assert.equal(planGearChange({ games, gear }, 'genshin', { removePiece: 'nope' }), null);
  assert.equal(planGearChange({ games, gear }, 'genshin', { removePiece: 'p-1', removeRun: 5 }), null);
  assert.equal(planGearChange({ games: [], gear }, 'genshin', { removePiece: 'p-1' }), null);
});

test('an owner we cannot confirm (no build loaded for the stored wearer) is never Fodder and never removable', () => {
  const four = relic({ rarity: 4, main: { prop: P('HP'), value: 1 }, subs: [] });
  for (const builds of [{}, { yelan: { relics: [] } }, undefined]) {
    const [r] = inventory([piece({ char: 'yelan', relic: four })], builds);
    assert.deepEqual([r.wearer, r.wearerKnown, r.ownerUncertain, r.removable], [null, false, true, false]);
    const v = verdict(r, builds || {}, ['yelan', 'furina'], targetsFor);
    assert.equal(v.kind, 'unknown');
    assert.equal(invStats([r], [v]).fodder, 0);
  }
  // Same piece, no stored owner: confirmed Unused, Fodder and removable. Loaded build without it: moved, unknown owner, not removable.
  const [unused] = inventory([piece({ char: null, relic: four })], {});
  assert.equal(verdict(unused, {}, ['yelan'], targetsFor).kind, 'fodder');
  assert.equal(unused.removable, true);
  const [moved] = inventory([piece({ char: 'yelan', relic: four })], { yelan: { relics: [relic({ level: 16 })] } });
  assert.deepEqual([moved.ownerUncertain, moved.removable], [true, false]);
});

test('one other scanned piece on the stored wearer, in another slot, still leaves the owner unknown', () => {
  const four = relic({ rarity: 4, main: { prop: P('HP'), value: 1 }, subs: [] });
  const builds = { yelan: { relics: [relic({ slot: 'plume', level: 16 })] } };
  const [r] = inventory([piece({ char: 'yelan', relic: { ...four, slot: 'flower' } })], builds);
  assert.deepEqual([r.wearer, r.wearerKnown, r.ownerUncertain, r.removable], [null, false, true, false]);
  const v = verdict(r, builds, ['yelan', 'furina'], targetsFor);
  assert.equal(v.kind, 'unknown');
  assert.equal(invStats([r], [v]).fodder, 0);
  // Once the same slot has been scanned with another piece, the owner has moved on.
  const [moved] = inventory([piece({ char: 'yelan', relic: { ...four, slot: 'flower' } })], { yelan: { relics: [relic({ slot: 'flower', level: 16 })] } });
  assert.deepEqual([moved.ownerUncertain, moved.removable], [true, false]);
});

const schema = {
  source: 'manual', maxLevel: 15, steps: null,
  slots: ['A', 'B', 'C', 'D'].map(id => ({ id, label: 'Slot ' + id })),
  props: [
    { id: 'm', label: 'Main', sub: false },
    { id: 'x', label: 'X', sub: true, crit: true, percent: true },
    { id: 'y', label: 'Y', sub: true, crit: true },
    { id: 'z', label: 'Z', sub: true },
  ],
};
const wornPiece = (...subs) => ({ main: { prop: 'm' }, subs, level: 0, set: 'North' });
const sub = (prop, rolls, value = null) => ({ prop, rolls, value });

test('rollsFor requires one matching count in 1..6, including half-unit display tolerance', () => {
  assert.equal(rollsFor(7.8, [3.1, 3.9]), 2);
  assert.equal(rollsFor(6, [2, 3]), null);
  assert.equal(rollsFor(7, [10, 12]), null);
  assert.equal(rollsFor(60.5, [10]), 6);
  assert.equal(rollsFor(60.51, [10]), null);
  assert.equal(rollsFor(70, [10]), null);
  assert.equal(rollsFor(3.05, [3.1, 3.9]), 1);
  assert.equal(rollsFor(3.04, [3.1, 3.9]), null);
  for (const steps of [null, undefined, [], [0], [NaN]]) assert.equal(rollsFor(4, steps), null);
  assert.equal(rollsFor(null, [3]), null);
});

test('wornPieces uses build slot ids, scanned set names and unknown counts without steps', () => {
  const scan = { ...schema, source: 'builds' };
  const build = { relics: [
    { slot: 'B', set: 42, main: null, subs: [] },
    { slot: 'A', set: 42, setName: 'Sky', level: 0, main: { prop: 'm', value: 55 }, subs: [{ prop: 'x', value: 3.9 }] },
  ] };
  const pieces = wornPieces('id', scan, build, { id: { C: wornPiece() } });
  assert.deepEqual(pieces.map(p => p.slot), ['A', 'B']);
  assert.equal(pieces[0].set, 'Sky');
  assert.equal(pieces[0].level, 0);
  assert.deepEqual(pieces[0].subs, [sub('x', null, 3.9)]);
  assert.deepEqual(setCounts(pieces), [{ name: 'Sky', pieces: 2 }]);
  assert.deepEqual(wornPieces('id', scan, null, {}), []);
  assert.deepEqual(wornPieces('other', schema, build, { id: { A: wornPiece() } }), []);
});

test('manual counts beat steps, rarity and prop must match, percent flag overrides integer steps', () => {
  const rules = { ...schema, steps: { 5: { x: [3], y: [10] } } };
  const A = { ...wornPiece(sub('x', 4, 3), sub('y', null, 20), sub('z', null, 10)), rarity: 5 };
  const B = { ...wornPiece(sub('x', null, 3.2)), rarity: 5 };
  const C = { ...wornPiece(sub('y', null, 20)), rarity: 4 };
  const pieces = wornPieces('id', rules, null, { id: { C, A, B } });
  assert.deepEqual(pieces.map(p => p.subs.map(s => s.rolls)), [[4, 2, null], [null], [null]]);
  assert.equal(A.subs[1].rolls, null);
});

test('normalizing for the matrix preserves manual editor values and scan timestamps', () => {
  const A = { ...wornPiece(), main: { prop: 'm', value: 10 }, rarity: 4, at: 123, src: 'manual' };
  const [manual] = wornPieces('id', schema, null, { id: { A } });
  assert.deepEqual(manual, { ...A, slot: 'A' });
  const [scan] = wornPieces('id', { ...schema, source: 'builds' },
    { scanned: 123, relics: [{ slot: 'A', set: 42, subs: [] }] });
  assert.equal(scan.at, 123);
  assert.equal(scan.src, 'scan');
  assert.equal(scan.set, null);
  assert.equal(rollMatrix([scan], schema).cols[0].main, null);
});

test('matrix keeps schema columns, orders ties by schema, distinguishes unknown from missing', () => {
  const A = wornPiece(sub('z', 3), sub('y', null, 12), sub('x', 1));
  const C = wornPiece(sub('x', 2), sub('y', 1));
  const matrix = rollMatrix(wornPieces('id', schema, null, { id: { C, A } }), schema);
  assert.deepEqual(matrix.cols[0], { slot: 'A', label: 'Slot A', main: 'm', level: 0, filled: true });
  assert.deepEqual(matrix.cols[1], { slot: 'B', label: 'Slot B', main: null, level: null, filled: false });
  assert.deepEqual(matrix.rows.map(r => [r.prop, r.total]), [['x', 3], ['z', 3], ['y', null]]);
  assert.deepEqual(matrix.rows[1].cells, [3, null, null, null]);
  assert.deepEqual(matrix.rows[2].cells, ['unknown', null, 1, null]);
  assert.deepEqual(matrix.rows[2].values, [12, null, null, null]);
  assert.equal(matrix.rows[0].crit, true);
  assert.deepEqual(critSummary(matrix), { crit: null, total: null, most: null, weakest: null });
});

test('summary counts both crit stats, skips empty slots and breaks ties by slot order', () => {
  const A = wornPiece(sub('x', 2), sub('y', 1));
  const C = wornPiece(sub('z', 5));
  const D = wornPiece(sub('z', 5));
  const matrix = rollMatrix(wornPieces('id', schema, null, { id: { D, C, A } }), schema);
  assert.deepEqual(matrix.rows.map(r => r.prop), ['z', 'x', 'y']);
  assert.deepEqual(critSummary(matrix), { crit: 3, total: 13,
    most: { slot: 'C', label: 'Slot C', count: 5 }, weakest: { slot: 'C', label: 'Slot C', count: 0 } });
  assert.equal(critSummary(rollMatrix([], schema)).weakest, null);
});

test('set counts use actual size for sorting before rounding to bonus tiers', () => {
  const parts = (set, n) => Array.from({ length: n }, () => ({ set }));
  assert.deepEqual(setCounts([...parts('A', 2), ...parts('B', 3), ...parts('C', 4), ...parts('D', 5)]),
    [{ name: 'D', pieces: 4 }, { name: 'C', pieces: 4 }, { name: 'B', pieces: 2 }, { name: 'A', pieces: 2 }]);
  assert.deepEqual(setCounts([...parts(null, 4), ...parts('Solo', 1)]), []);
});

test('pieceError validates editor fields including duplicates, budget and blank optional fields', () => {
  assert.equal(pieceError({}, schema), 'Pick a main stat');
  assert.equal(pieceError(wornPiece(sub('m', 1)), schema), 'A stat can only be used once');
  assert.equal(pieceError(wornPiece(sub('x', 1), sub('x', 2)), schema), 'A stat can only be used once');
  for (const rolls of [0, 7, 1.5, 'bad']) assert.equal(pieceError(wornPiece(sub('x', rolls)), schema), 'Rolls must be 1 to 6');
  assert.equal(pieceError({ ...wornPiece(), level: 16 }, schema), 'Level must be 0 to 15');
  assert.ok(pieceError(wornPiece(sub('x', 6), sub('y', 4)), schema));
  assert.ok(pieceError(wornPiece(...Array(5).fill(sub('x', 1))), schema));
  assert.ok(pieceError(wornPiece(sub('bad', 1)), schema));
  assert.ok(pieceError({ ...wornPiece(), main: { prop: 'x' }, subs: [sub('m', 1)] }, schema));
  assert.ok(pieceError(wornPiece(sub('x', 1, -1)), schema));
  assert.ok(pieceError({ ...wornPiece(), set: 'a'.repeat(61) }, schema));
  assert.equal(pieceError({ ...wornPiece(sub('x', '6'), sub('z', '3'), sub('', '')), level: '15' }, schema), null);
  assert.equal(pieceError({ ...wornPiece(sub('x', null, 3.9)), level: null }, schema), null);
});

test('correcting an unknown roll and removing a wornPiece recalculates both totals', () => {
  const schema = {
    slots: ['alpha', 'beta', 'gamma'].map(id => ({ id, label: id })),
    props: [{ id: 'speed', label: 'Speed', crit: false }],
  };
  const pieces = schema.slots.map(({ id }, i) => ({
    slot: id, main: { prop: 'health' }, subs: [{ prop: 'speed', rolls: [4, null, 2][i] }],
  }));
  const totals = () => {
    const matrix = rollMatrix(pieces, schema);
    return [matrix.rows[0].total, critSummary(matrix).total];
  };
  assert.deepEqual(totals(), [null, null]);
  pieces[1].subs[0].rolls = 1;
  assert.deepEqual(totals(), [7, 7]);
  pieces.pop();
  assert.deepEqual(totals(), [5, 5]);
});

test('editing a wornPiece keeps the draft open until a write succeeds', async () => {
  const { savePiece } = await import('../src/gear.js');
  const calls = [];
  const attempt = save => savePiece(save, () => calls.push('close'), msg => calls.push(msg));
  await attempt(async () => false);
  await attempt(async () => { throw new Error('offline'); });
  assert.deepEqual(calls, ['Could not save changes. Try again.', 'Could not save changes. Try again.']);
  await attempt(async () => true);
  assert.equal(calls.at(-1), 'close');
});

test('a confirmed owner that contradicts the builds makes the piece unknown, not removable, with one owner label', () => {
  const four = relic({ rarity: 4, main: { prop: P('HP'), value: 1 }, subs: [] });
  // furina is confirmed as the owner, but her build holds an older scan of the same slot with another signature.
  const builds = { furina: worn({ level: 16 }), yelan: { relics: [] } };
  const last = { relic: four, char: 'yelan', at: 5, owner: 'furina' };
  const rows = inventory([piece({ char: 'yelan', relic: four })], builds, (id) => id, last);
  assert.equal(rows.length, 2);
  const r = rows.find((x) => x.relic === four);
  assert.deepEqual([r.wearer, r.wearerKnown, r.ownerUncertain, r.removable], [null, false, true, false]);
  const v = verdict(r, builds, ['yelan', 'furina'], targetsFor);
  assert.equal(v.kind, 'unknown');
  assert.equal(invStats(rows, rows.map((x) => (x === r ? v : { kind: 'keep' }))).fodder, 0);
  assert.deepEqual(ownerStatus(last, builds), { owner: null, known: false });
  // Another build wearing the same piece also contradicts the confirmed owner.
  assert.deepEqual(ownerStatus(last, { furina: { relics: [] }, yelan: { relics: [four] } }), { owner: null, known: false });
  // Consistent data stays as it was.
  assert.deepEqual(ownerStatus(last, { furina: { relics: [four] } }), { owner: 'furina', known: true });
  assert.deepEqual(ownerStatus(last, { furina: { relics: [] } }), { owner: 'furina', known: true });
});

test('a confirmed owner B contradicted by data on another character A is unknown for 4 and 5 stars', () => {
  for (const rarity of [4, 5]) {
    const target = relic({ rarity, main: { prop: P('HP'), value: 1 }, subs: [] });
    // Scanned on A; A's build now holds an older, different piece in that slot; B is confirmed but has no build data.
    const cases = [
      { yelan: worn({ level: 16 }), furina: { relics: [] } },
      { yelan: worn({ level: 16 }) },
      { yelan: worn({ level: 16 }), furina: worn({ level: 12 }) }, // B's own slot holds another piece too
      { yelan: { relics: [target] }, furina: { relics: [] } }, // A still wears it: a different build wears the confirmed piece
    ];
    for (const builds of cases) {
      const last = { relic: target, char: 'yelan', at: 5, owner: 'furina' };
      const rows = inventory([piece({ char: 'yelan', relic: target }), piece({ id: 'p-old', char: 'yelan', relic: relic({ level: 16 }), at: 1 })], builds, (id) => id, last);
      const r = rows.find((x) => x.relic === target);
      assert.deepEqual([r.wearer, r.wearerKnown, r.ownerUncertain, r.removable], [null, false, true, false], `${rarity}*`);
      const v = verdict(r, builds, ['yelan', 'furina'], targetsFor);
      assert.equal(v.kind, 'unknown');
      assert.equal(invStats([r], [v]).fodder, 0);
      assert.deepEqual(ownerStatus(last, builds), { owner: null, known: false });
    }
  }
  // Agreeing data keeps the confirmed owner for both views.
  const t = relic({ rarity: 4, main: { prop: P('HP'), value: 1 }, subs: [] });
  const last = { relic: t, char: 'furina', at: 5, owner: 'furina' };
  assert.deepEqual(ownerStatus(last, { furina: { relics: [t] } }), { owner: 'furina', known: true });
  assert.deepEqual(inventory([piece({ char: 'furina', relic: t })], { furina: { relics: [t] } }, (id) => id, last).map((r) => [r.wearer, r.removable]), [['furina', false]]);
});

test('pieceOwner: three states; a contradicted scan without a manual mark is unknown, never confirmed unused', () => {
  const yelanOther = { yelan: { relics: [relic({ level: 16 })] } };
  assert.deepEqual(pieceOwner({ relic: relic(), char: null }, yelanOther), { owner: null, known: true, uncertain: false });
  assert.deepEqual(pieceOwner({ relic: relic(), char: 'yelan' }, { yelan: { relics: [relic()] } }), { owner: 'yelan', known: true, uncertain: false });
  assert.deepEqual(pieceOwner({ relic: relic(), char: 'yelan' }, yelanOther), { owner: null, known: false, uncertain: true });
  assert.deepEqual(pieceOwner({ relic: relic(), char: 'yelan' }, {}), { owner: null, known: false, uncertain: true });
});

test('no manual mark, older contradictory scan: 4-star and 5-star are unknown, not removable and not Fodder', () => {
  for (const rarity of [4, 5]) {
    const r = relic({ rarity });
    const [it] = inventory([piece({ relic: r, char: 'yelan' })], { yelan: { relics: [relic({ rarity, level: 16 })] } });
    assert.equal(it.removable, false, `${rarity}*`);
    assert.equal(it.ownerUncertain, true);
    assert.equal(verdict(it, {}, ['yelan'], targetsFor).kind, 'unknown');
    assert.equal(invStats([it], [verdict(it, {}, ['yelan'], targetsFor)]).fodder, 0);
  }
});

test('two characters wearing the same signature: owner is unknown in either order, never Unused or removable', () => {
  const four = relic({ rarity: 4, main: { prop: P('HP'), value: 1 }, subs: [] });
  const owned = ['yelan', 'furina'];
  const results = [['yelan', 'furina'], ['furina', 'yelan']].map((order) => {
    const builds = Object.fromEntries(order.map((c) => [c, { relics: [four] }]));
    for (const withPiece of [[], [piece({ id: 'p-x', relic: four })]]) {
      const rows = inventory(withPiece, builds, (id) => id);
      assert.equal(rows.length, 1);
      const [r] = rows;
      assert.deepEqual([r.wearer, r.wearerKnown, r.ownerUncertain, r.removable], [null, false, true, false]);
      const v = verdict(r, builds, owned, targetsFor);
      assert.equal(v.kind, 'unknown');
      assert.deepEqual(invStats(rows, [v]), { read: 1, equipped: 0, unused: 0, fodder: 0 });
    }
    return pieceOwner({ relic: four, char: null }, builds);
  });
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(results[0], { owner: null, known: false, uncertain: true });
});

test('invStats: unknown-owner rows are not counted as Unused', () => {
  const rows = [row({ wearer: 'a' }), row({ wearer: null, ownerUncertain: true }), row({ wearer: null })];
  assert.deepEqual(invStats(rows, rows.map(() => ({ kind: 'unknown' }))), { read: 3, equipped: 1, unused: 1, fodder: 0 });
});

test('inventory: unlisted Equipped name is unknown owner, never unused or removable; no line stays removable', () => {
  const [unknown] = inventory([piece({ char: null, unknown: true })], {});
  assert.equal(unknown.ownerUncertain, true);
  assert.equal(unknown.removable, false);
  assert.equal(unknown.wearer, null);
  const [kept] = inventory([piece({ char: 'yelan' })], {});
  assert.equal(kept.removable, false, 'known character not in any build stays unknown, not unused');
  const [unused] = inventory([piece({ char: null })], {});
  assert.equal(unused.ownerUncertain, false);
  assert.equal(unused.removable, true);
  const [fromLast] = inventory([piece({ char: null })], {}, (x) => x, { relic: piece().relic, char: null, unknown: true, at: 1, owner: null });
  assert.equal(fromLast.removable, false);
});
