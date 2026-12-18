// Home journal (idé 72): ren logikk i src/homeJournal.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  projectState, stateText, toggleStep, addStep, removeStep, addNeed, removeNeed, addShot, removeShot, beforeNow, sortProjects, defaultProject,
  newProject, stepId, homeTime, projectSessions, dayText,
} from '../src/homeJournal.js';

const step = (id, done = null) => ({ id, label: `Step ${id}`, done });
const proj = (o = {}) => ({ id: 'p-1', name: 'Living room', started: '2026-12-06', finished: null, steps: [], need: [], shots: [], ...o });
const shot = (n, day = '2026-12-06') => ({ path: `C:\\Pics\\${n}.png`, day });
const H = 3600e3;
const at = (y, m, d, h = 12) => +new Date(y, m - 1, d, h);

test('projectState: no steps, none done, some done, all done', () => {
  assert.deepEqual(projectState(proj()), { done: 0, total: 0, pct: 0, state: 'empty' });
  assert.deepEqual(projectState(proj({ steps: [step('a'), step('b')] })), { done: 0, total: 2, pct: 0, state: 'not-started' });
  assert.deepEqual(projectState(proj({ steps: [step('a', '2026-12-07'), step('b')] })), { done: 1, total: 2, pct: 50, state: 'active' });
  assert.deepEqual(projectState(proj({ steps: [step('a', '2026-12-07'), step('b', '2026-12-08')] })), { done: 2, total: 2, pct: 100, state: 'finished' });
  assert.deepEqual(projectState(null), { done: 0, total: 0, pct: 0, state: 'empty' });
  assert.equal(projectState(proj({ steps: [step('a', '2026-12-07'), step('b'), step('c')] })).pct, 33);
});

test('stateText: Not started, x of y steps, Finished date', () => {
  assert.equal(stateText(proj()), 'Not started');
  assert.equal(stateText(proj({ steps: [step('a')] })), 'Not started');
  assert.equal(stateText(proj({ steps: [step('a', '2026-12-07'), step('b')] })), '1 of 2 steps');
  assert.equal(stateText(proj({ steps: [step('a', '2026-12-07')], finished: '2026-12-07' })), 'Finished 7 Dec 2026');
  assert.equal(dayText('2026-01-31'), '31 Jan 2026');
  assert.equal(dayText('nope'), '');
});

test('toggleStep sets and clears the date and finished', () => {
  let p = proj({ steps: [step('a'), step('b')] });
  p = toggleStep(p, 'a', '2026-12-07');
  assert.equal(p.steps[0].done, '2026-12-07');
  assert.equal(p.finished, null);
  p = toggleStep(p, 'b', '2026-12-09');
  assert.equal(p.finished, '2026-12-09');
  p = toggleStep(p, 'b', '2026-12-10');
  assert.equal(p.steps[1].done, null);
  assert.equal(p.finished, null);
  assert.equal(projectState(p).state, 'active');
  const same = toggleStep(p, 'zzz', '2026-12-10');
  assert.equal(same, p, 'an unknown step changes nothing');
});

test('toggleStep does not change its input', () => {
  const p = proj({ steps: [step('a')] });
  toggleStep(p, 'a', '2026-12-07');
  assert.equal(p.steps[0].done, null);
  assert.equal(p.finished, null);
});

test('addStep trims, un-finishes a finished project, and ignores bad input', () => {
  let p = proj({ steps: [step('a', '2026-12-07')], finished: '2026-12-07' });
  p = addStep(p, '  Hang  curtains ', 's-2');
  assert.equal(p.steps[1].label, 'Hang curtains');
  assert.equal(p.finished, null);
  assert.equal(addStep(p, '   ', 's-3'), p);
  assert.equal(addStep(p, 'x'.repeat(81), 's-3'), p);
  assert.equal(addStep(p, 'ok', 's-2'), p, 'duplicate id');
  assert.equal(addStep(p, 'ok', ''), p);
  assert.equal(addStep(p, 5, 's-9'), p);
});

test('addStep, addNeed and addShot at the limit return the project unchanged', () => {
  const steps = Array.from({ length: 20 }, (_, i) => step(`s-${i}`));
  const need = Array.from({ length: 20 }, (_, i) => ({ name: `I${i}`, count: 1 }));
  const shots = Array.from({ length: 12 }, (_, i) => shot(i));
  const p = proj({ steps, need, shots });
  assert.equal(addStep(p, 'one more', 's-new'), p);
  assert.equal(addNeed(p, 'one more', 1), p);
  assert.equal(addShot(p, shot(99)), p);
  assert.equal(addStep(proj({ steps: steps.slice(0, 19) }), 'last', 's-new').steps.length, 20);
});

test('removeStep recomputes finished', () => {
  const p = proj({ steps: [step('a', '2026-12-07'), step('b')] });
  assert.equal(removeStep(p, 'b').finished, '2026-12-07');
  assert.equal(removeStep(p, 'a').finished, null);
  assert.equal(removeStep(removeStep(p, 'a'), 'b').finished, null, 'no steps, never finished');
  assert.equal(removeStep(p, 'zzz'), p);
});

test('addNeed accepts 1 to 999 and whole numbers, not 0, 1000, fractions or empty names', () => {
  const p = proj();
  assert.deepEqual(addNeed(p, ' Cozy lamp ', 2).need, [{ name: 'Cozy lamp', count: 2 }]);
  assert.deepEqual(addNeed(p, 'Lamp', '3').need, [{ name: 'Lamp', count: 3 }], 'a typed number');
  assert.equal(addNeed(p, 'Lamp', 1).need[0].count, 1);
  assert.equal(addNeed(p, 'Lamp', 999).need[0].count, 999);
  for (const bad of [0, 1000, -1, 1.5, '', 'x', NaN, null, undefined, '0', '1000']) assert.equal(addNeed(p, 'Lamp', bad), p, String(bad));
  assert.equal(addNeed(p, '  ', 2), p);
  assert.equal(addNeed(p, 'x'.repeat(41), 2), p);
  assert.equal(addNeed(p, 7, 2), p);
});

test('removeNeed and removeShot by index', () => {
  const p = proj({ need: [{ name: 'A', count: 1 }, { name: 'B', count: 2 }], shots: [shot(1), shot(2)] });
  assert.deepEqual(removeNeed(p, 0).need, [{ name: 'B', count: 2 }]);
  assert.equal(removeNeed(p, 2), p);
  assert.equal(removeNeed(p, -1), p);
  assert.equal(removeNeed(p, 0.5), p);
  assert.deepEqual(removeShot(p, 1).shots, [shot(1)]);
  assert.equal(removeShot(p, 5), p);
  assert.equal(p.shots.length, 2, 'input is unchanged');
});

test('addShot stores path and day only and rejects bad or repeated files', () => {
  const p = addShot(proj(), { ...shot(1), data: 'AAAA' });
  assert.deepEqual(p.shots, [shot(1)]);
  assert.equal(addShot(p, shot(1)), p, 'same path twice');
  assert.equal(addShot(p, { path: 'rel.png', day: '2026-12-06' }), p);
  assert.equal(addShot(p, { path: 'C:\\a.gif', day: '2026-12-06' }), p);
  assert.equal(addShot(p, { path: 'C:\\a.png', day: 'x' }), p);
  assert.equal(addShot(p, { path: 'C:\\a.png', day: '2026-02-30' }), p);
  assert.equal(addShot(p, null), p);
});

test('beforeNow with 0, 1, 2 and 4 shots', () => {
  assert.deepEqual(beforeNow([]), { before: null, now: null, rest: [] });
  assert.deepEqual(beforeNow(undefined), { before: null, now: null, rest: [] });
  const one = beforeNow([shot(1)]);
  assert.equal(one.before.path, shot(1).path);
  assert.equal(one.now, null);
  const two = beforeNow([shot(2, '2026-12-09'), shot(1, '2026-12-06')]);
  assert.equal(two.before.path, shot(1).path);
  assert.equal(two.now.path, shot(2).path);
  assert.deepEqual(two.rest, []);
  assert.equal(two.before.index, 1, 'index points into the stored list, for removing');
  const four = beforeNow([shot(1, '2026-12-08'), shot(2, '2026-12-06'), shot(3, '2026-12-12'), shot(4, '2026-12-10')]);
  assert.deepEqual([four.before.path, four.now.path], [shot(2).path, shot(3).path]);
  assert.deepEqual(four.rest.map((s) => s.path), [shot(1).path, shot(4).path]);
});

test('beforeNow with equal dates keeps the order they were added in', () => {
  const r = beforeNow([shot(1), shot(2), shot(3)]);
  assert.deepEqual([r.before.index, r.now.index, r.rest[0].index], [0, 2, 1]);
});

test('sortProjects puts finished last and keeps the rest in order', () => {
  const a = proj({ id: 'a' }), b = proj({ id: 'b', finished: '2026-12-08' }), c = proj({ id: 'c' }), d = proj({ id: 'd', finished: '2026-12-09' });
  assert.deepEqual(sortProjects([b, a, d, c]).map((p) => p.id), ['a', 'c', 'b', 'd']);
  assert.deepEqual(sortProjects([]), []);
  assert.deepEqual(sortProjects(null), []);
});

test('defaultProject picks the first unfinished, falls back to the first, and gives null for none', () => {
  const done = proj({ id: 'a', finished: '2026-12-08' }), open = proj({ id: 'b' });
  assert.equal(defaultProject([done, open]).id, 'b');
  assert.equal(defaultProject([done]).id, 'a');
  assert.equal(defaultProject([]), null);
  assert.equal(defaultProject(undefined), null);
});

test('newProject rejects an empty name and the 31st project', () => {
  assert.equal(newProject([], '', '2026-12-18', 1), null);
  assert.equal(newProject([], '   ', '2026-12-18', 1), null);
  assert.equal(newProject([], 'x'.repeat(61), '2026-12-18', 1), null);
  assert.equal(newProject([], 5, '2026-12-18', 1), null);
  const p = newProject([], '  Herb  garden ', '2026-12-18', 1000);
  assert.deepEqual(p, { id: 'p-1000', name: 'Herb garden', started: '2026-12-18', finished: null, steps: [], need: [], shots: [] });
  assert.equal(newProject([], 'x'.repeat(60), '2026-12-18', 1).name.length, 60);
  const thirty = Array.from({ length: 30 }, (_, i) => proj({ id: `p-${i}` }));
  assert.equal(newProject(thirty, 'one more', '2026-12-18', 99), null);
  assert.ok(newProject(thirty.slice(0, 29), 'last', '2026-12-18', 99));
});

test('newProject and stepId make ids that are unique in the list', () => {
  assert.equal(newProject([proj({ id: 'p-5' })], 'B', '2026-12-18', 5).id, 'p-6');
  assert.equal(stepId(proj({ steps: [step('s-7')] }), 7), 's-8');
  assert.equal(stepId(proj(), 7), 's-7');
});

const sess = (start, hours, game = 'petit-planet', extra = {}) => ({ game, start, end: start + hours * H, ...extra });
const key = (s) => `${s.game}:${s.start}`;

test('homeTime counts only sessions tagged Decorating and reports the game total', () => {
  const a = sess(at(2026, 12, 10), 2), b = sess(at(2026, 12, 11), 1), c = sess(at(2026, 12, 12), 3);
  const journal = { [key(a)]: { tags: ['Decorating'], note: '' }, [key(b)]: { tags: ['Story'], note: '' } };
  assert.deepEqual(homeTime([a, b, c], journal), { ms: 2 * H, total: 6 * H });
});

test('homeTime is null when nothing is tagged, and untagged time never counts', () => {
  const a = sess(at(2026, 12, 10), 2);
  assert.deepEqual(homeTime([a], {}), { ms: null, total: 2 * H });
  assert.deepEqual(homeTime([], {}), { ms: null, total: 0 });
  assert.deepEqual(homeTime(null, null), { ms: null, total: 0 });
});

test('homeTime splits a session with several tags and never counts demo sessions', () => {
  const a = sess(at(2026, 12, 10), 2), d = sess(at(2026, 12, 11), 5, 'petit-planet', { demo: true });
  const journal = { [key(a)]: { tags: ['Decorating', 'Story'], note: '' }, [key(d)]: { tags: ['Decorating'], note: '' } };
  assert.deepEqual(homeTime([a, d], journal), { ms: H, total: 2 * H }, 'shared tag: half of two hours; demo ignored');
  assert.deepEqual(homeTime([d], journal), { ms: null, total: 0 });
});

test('projectSessions counts tagged sessions from the start day to the finished day', () => {
  const tag = (s) => ({ [key(s)]: { tags: ['Decorating'], note: '' } });
  const before = sess(at(2026, 12, 5, 23), 1), first = sess(at(2026, 12, 6, 0), 1), mid = sess(at(2026, 12, 8), 1), last = sess(at(2026, 12, 10, 23), 1), after = sess(at(2026, 12, 11, 0), 1);
  const all = [before, first, mid, last, after];
  const journal = Object.assign({}, ...all.map(tag));
  const p = proj({ started: '2026-12-06', finished: '2026-12-10' });
  assert.equal(projectSessions(all, journal, p, at(2026, 12, 20)), 3, 'start day and finished day are included');
  assert.equal(projectSessions(all, journal, proj({ started: '2026-12-06' }), at(2026, 12, 8, 12) + 1), 2, 'unfinished: up to now');
  assert.equal(projectSessions(all, journal, proj({ started: '2026-12-06' }), at(2026, 12, 20)), 4);
});

test('projectSessions ignores untagged, other-tag and demo sessions, and bad input', () => {
  const a = sess(at(2026, 12, 8), 1), b = sess(at(2026, 12, 8, 14), 1), c = sess(at(2026, 12, 8, 16), 1, 'petit-planet', { demo: true });
  const journal = { [key(a)]: { tags: ['Story'], note: '' }, [key(c)]: { tags: ['Decorating'], note: '' } };
  assert.equal(projectSessions([a, b, c], journal, proj(), at(2026, 12, 20)), 0);
  assert.equal(projectSessions(null, null, proj(), at(2026, 12, 20)), 0);
  assert.equal(projectSessions([a], journal, null, 1), 0);
  assert.equal(projectSessions([a], journal, proj({ started: 'x' }), 1), 0);
});
