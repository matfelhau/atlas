import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { nextUpgrade, addToPlan, overlaps } from '../src/teamUpgrade.js';
import { PLAN } from '../src/games/genshin-plan.js';
import { talentLevels } from '../src/character.js';
import { render, classes } from './helpers/render.mjs';

const { cleanPlan } = createRequire(import.meta.url)('../electron/plan.cjs');
const cfg = PLAN;
const up = (level, bases, plan = []) => nextUpgrade('c', level === null ? null : { level }, bases, plan, cfg);

test('level steps go to the next ascension cap', () => {
  assert.deepEqual(up(62, [1, 1, 1]).item, { char: 'c', kind: 'level', from: 62, to: 70 });
  assert.match(up(62, [1, 1, 1]).reason, /^Level 62 → 70: next ascension cap, before level 80\.$/);
  assert.equal(up(70, null).item.to, 80);
  assert.equal(up(20, null).item.to, 40);
  assert.equal(up(79, null).item.to, 80);
});

test('level 80 and above skip to talents, lowest of skill and burst first', () => {
  for (const l of [80, 90]) assert.equal(up(l, [8, 8, 8]).status, 'done');
  assert.deepEqual(up(80, [1, 6, 4]).item, { char: 'c', kind: 'talent', slot: 2, from: 4, to: 8 });
  assert.equal(up(80, [1, 4, 4]).item.slot, 1);
  assert.match(up(80, [1, 4, 4]).reason, /^Elemental skill 4 → 8: lowest of skill and burst below 8\.$/);
  assert.equal(up(90, [1, 9, 7]).item.slot, 2);
});

test('normal attack comes last', () => {
  const r = up(80, [3, 8, 8]);
  assert.deepEqual(r.item, { char: 'c', kind: 'talent', slot: 0, from: 3, to: 8 });
  assert.match(r.reason, /^Normal attack 3 → 8: skill and burst are already at 8\.$/);
  assert.equal(up(80, [10, 8, 8]).status, 'done');
  assert.equal(up(80, [8, 8, 8]).text, 'Nothing left to suggest: level 80 and talents at 8.');
});

test('unknown stays unknown', () => {
  assert.equal(up(40, [0, 0, 0]).item.to, 50, 'unknown talents still give the level step');
  assert.equal(up(80, [8, 0, 8]).status, 'unknown');
  assert.equal(up(80, null).status, 'unknown');
  assert.equal(up(null, [8, 8, 8]).status, 'unknown');
  assert.equal(up(undefined, [8, 8, 8]).status, 'unknown');
  assert.equal(nextUpgrade('c', { level: 45.5 }, [8, 8, 8], [], cfg).status, 'unknown');
  assert.equal(nextUpgrade('c', { level: 'x' }, [8, 8, 8], [], cfg).status, 'unknown');
  assert.equal(nextUpgrade('c', null, null, [], cfg).text, 'Level and talents unknown');
  assert.equal(nextUpgrade('c', { level: 40 }, null, [], {}).status, 'unknown', 'no rules in the game module');
});

test('overlapping items give inPlan, other slot, kind or touching ranges do not', () => {
  const t = (o) => ({ id: 'x', char: 'c', kind: 'talent', slot: 2, from: 4, to: 6, ...o });
  assert.equal(up(80, [1, 6, 4], [t({})]).status, 'inPlan');
  assert.equal(up(80, [1, 6, 4], [t({})]).text, 'Already in plan');
  assert.equal(up(80, [1, 6, 4], [t({ slot: 1 })]).status, 'ready');
  assert.equal(up(80, [1, 6, 4], [t({ char: 'd' })]).status, 'ready');
  assert.equal(up(80, [1, 6, 4], [t({ from: 1, to: 4 })]).status, 'ready', 'touching range');
  assert.equal(up(80, [1, 6, 4], [t({ from: 8, to: 9 })]).status, 'ready');
  assert.equal(up(62, [1, 1, 1], [{ id: 'l', char: 'c', kind: 'level', from: 60, to: 70 }]).status, 'inPlan');
  assert.equal(up(62, [1, 1, 1], [t({ from: 1, to: 9 })]).status, 'ready', 'different kind');
  assert.equal(overlaps({ char: 'c', kind: 'level', from: 1, to: 5 }, { char: 'c', kind: 'level', from: 5, to: 9 }), false);
  assert.equal(overlaps(null, null), false);
});

test('a full queue disables adding, but a duplicate still says already in plan', () => {
  const fill = (n) => Array.from({ length: n }, (_, i) => ({ id: `i${i}`, char: 'z', kind: 'level', from: 1, to: 2 }));
  const r = up(62, [1, 1, 1], fill(100));
  assert.equal(r.status, 'full');
  assert.equal(r.text, 'The plan is full (100 upgrades).');
  assert.equal(up(62, [1, 1, 1], fill(99)).status, 'ready');
  assert.equal(up(62, [1, 1, 1], [...fill(99), { id: 'k', char: 'c', kind: 'level', from: 62, to: 70 }]).status, 'inPlan');
});

test('addToPlan appends, refuses at 100 and bad items, and survives cleanPlan', () => {
  const plan = [{ id: 'a', char: 'z', kind: 'level', from: 1, to: 20 }];
  const item = { char: 'c', kind: 'talent', slot: 1, from: 4, to: 8 };
  const next = addToPlan(plan, item, 'p1');
  assert.deepEqual(next, [...plan, { id: 'p1', ...item }]);
  assert.deepEqual(cleanPlan(next), next);
  assert.equal(plan.length, 1, 'input not mutated');
  assert.equal(addToPlan(Array(100).fill(plan[0]), item, 'p2'), null);
  assert.equal(addToPlan(plan, { ...item, to: 4 }, 'p3'), null);
  assert.equal(addToPlan(plan, item, ''), null);
  assert.equal(addToPlan(plan, null, 'p4'), null);
  assert.equal(addToPlan(undefined, item, 'p5').length, 1);
});

test('scanned talents use base, not the boosted level', () => {
  const details = { talents: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], consBoost: [] };
  const bases = talentLevels({ talents: [10, 10, 10], cons: 0 }, details).map((t) => t.base);
  assert.deepEqual(bases, [10, 10, 10]);
  const boosted = { skillOrder: [1, 2, 3], proud: { 1: 'a', 2: 'b', 3: 'c' } };
  const b = talentLevels({ skills: { 1: 8, 2: 6, 3: 4 }, extra: { a: 3, b: 3, c: 3 } }, boosted);
  assert.deepEqual(b.map((t) => t.base), [8, 6, 4]);
  assert.deepEqual(b.map((t) => t.level), [11, 9, 7]);
  assert.equal(up(80, b.map((t) => t.base)).item.slot, 2);
});

test('the row uses the shared classes and texts', async () => {
  const page = '../../src/pages/Teams.jsx';
  const ready = await render(page, { result: nextUpgrade('c', { level: 62 }, null, [], cfg), href: '#/x', add() {} }, 'NextUpgrade');
  const c = classes(ready);
  for (const k of ['team-next', 'label', 'btn', 'small']) assert.ok(c.has(k), k);
  assert.equal(c.has('primary'), false);
  assert.match(ready, /Next upgrade/);
  assert.match(ready, /Level 62 → 70: next ascension cap, before level 80\./);
  assert.match(ready, /<button class="btn small">Add to plan<\/button>/);
  const unknown = await render(page, { result: up(null, null), href: '#/game/genshin/characters/c', add() {} }, 'NextUpgrade');
  assert.match(unknown, /Level and talents unknown/);
  assert.match(unknown, /<a class="text-btn" href="#\/game\/genshin\/characters\/c">Open character page<\/a>/);
  assert.equal(unknown.includes('<button'), false);
  const inPlan = await render(page, { result: { status: 'inPlan', text: 'Already in plan' }, href: '', add() {} }, 'NextUpgrade');
  assert.match(inPlan, /<span class="chip up">Already in plan<\/span>/);
  const done = await render(page, { result: up(80, [8, 8, 8]), href: '', add() {} }, 'NextUpgrade');
  assert.match(done, /Nothing left to suggest: level 80 and talents at 8\./);
});

test('Teams.jsx has no game-specific words', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/pages/Teams.jsx', import.meta.url), 'utf8');
  for (const w of ['Resin', 'Primogem', 'Genshin', 'Mora', 'Abyss', 'Artifact']) assert.equal(new RegExp(w, 'i').test(src), false, w);
});

test('without a plan the page shows no next upgrade UI and never changes teams', async () => {
  const mod = { characters: [{ id: 'c', name: 'C' }], teams: { groups: [{ title: 'G', slots: [{ key: 'a', title: 'A' }] }] }, label: (n) => n };
  let written = 0;
  const base = { mod, owned: ['c'], teams: { a: ['c', null, null, null] }, setTeams: () => { written += 1; }, gameId: 'g', builds: {}, plan: [] };
  const html = await render('../../src/pages/Teams.jsx', base);
  assert.equal(html.includes('team-next'), false);
  assert.equal(html.includes('Next upgrade'), false);
  const noSetter = await render('../../src/pages/Teams.jsx', { ...base, mod: { ...mod, plan: PLAN } });
  assert.equal(noSetter.includes('Next upgrade'), false);
  assert.equal(written, 0);
});

test('adding to the plan leaves state.teams byte-identical', () => {
  const state = { teams: { genshin: { a: ['c', null, null, null] } }, plan: { genshin: [] } };
  const before = JSON.stringify(state.teams);
  const r = nextUpgrade('c', { level: 62 }, null, state.plan.genshin, cfg);
  const next = addToPlan(state.plan.genshin, r.item, 'p1');
  assert.equal(next.length, 1);
  assert.equal(JSON.stringify(state.teams), before);
});
