import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diaryAxis, diaryLanes, diaryView, applyVersionNote, cleanNote, MAX_NOTE } from '../src/versionDiary.js';
import { versionsFrom, splitByVersion } from '../src/versions.js';
import { migrate } from '../electron/migrate.cjs';
import { render, classes } from './helpers/render.mjs';

const D = (s) => new Date(`${s}T00:00:00`).getTime();
const now = new Date('2026-12-18T12:00:00').getTime();
const gen = { id: 'genshin', name: 'Genshin Impact', accent: '#fff', patches: { cycle: 42, known: [['7.2', '2026-11-04'], ['7.3', '2026-12-16']] } };
const hsr = { id: 'hsr', name: 'HSR', accent: '#fff', patches: { known: [['4.7', '2026-11-11'], ['4.8', '2026-12-10']] } };
const none = { id: 'nte', name: 'NTE' };
const games = [gen, none, hsr];
const H = 3_600_000;

test('one lane per game with patches, none for games without, in game order', () => {
  const lanes = diaryLanes(games, [], {}, now);
  assert.deepEqual(lanes.map((l) => l.game.id), ['genshin', 'hsr']);
  assert.deepEqual(diaryLanes([none], [], {}, now), []);
  assert.deepEqual(diaryLanes([], [], {}, now), []);
});

test('fractions are within 0 to 1 and segments do not overlap', () => {
  for (const lane of diaryLanes(games, [], {}, now)) {
    let edge = -Infinity;
    for (const v of lane.versions) {
      assert.ok(v.left >= 0 && v.left <= 1 && v.width >= 0 && v.left + v.width <= 1 + 1e-9);
      assert.ok(v.left >= edge - 1e-9, 'starts after the previous one ends');
      edge = v.left + v.width;
    }
  }
});

test('exactly one current version per lane, and cycle versions are unnamed estimates', () => {
  const later = D('2027-02-10');
  const lane = diaryLanes([gen], [], {}, later)[0];
  assert.equal(lane.versions.filter((v) => v.now).length, 1);
  assert.equal(lane.versions.at(-1).now, true);
  const est = lane.versions.filter((v) => v.estimated);
  assert.ok(est.length >= 1);
  for (const v of est) assert.equal(v.name, null);
  for (const v of lane.versions.filter((x) => !x.estimated)) assert.equal(typeof v.name, 'string');
  assert.equal(diaryLanes([hsr], [], {}, now)[0].versions.filter((v) => v.now).length, 1);
});

test('without a cycle the open version ends at the axis end', () => {
  const [lane] = diaryLanes([hsr], [], {}, now);
  const last = lane.versions.at(-1);
  assert.ok(Math.abs(last.left + last.width - 1) < 1e-9);
});

test('axis with one version falls back to 90 days around today and includes today', () => {
  const one = [{ start: D('2026-12-16'), end: null }];
  const ax = diaryAxis(one, now);
  assert.equal(Math.round((ax.to - ax.from) / 86_400_000), 90);
  assert.ok(ax.from < ax.today && ax.today < ax.to);
  const empty = diaryAxis([], now);
  assert.equal(Math.round((empty.to - empty.from) / 86_400_000), 90);
  assert.ok(ax.ticks.every((t) => t >= ax.from && t <= ax.to && new Date(t).getDate() === 1));
});

test('axis spans earliest start to latest end and includes today', () => {
  const ax = diaryAxis([{ start: D('2026-11-04'), end: D('2026-12-16') }, { start: D('2026-12-16'), end: D('2027-01-27') }], now);
  assert.equal(ax.from, D('2026-11-04'));
  assert.equal(ax.to, D('2027-01-27'));
  assert.deepEqual(ax.ticks, [D('2026-12-01'), D('2027-01-01')]);
  assert.equal(ax.today, D('2026-12-18'));
});

test('hours per version equal splitByVersion, a session over a boundary counts in both, demo sessions are ignored', () => {
  const s = [
    { game: 'genshin', start: D('2026-12-16') - H, end: D('2026-12-16') + 2 * H },
    { game: 'genshin', start: D('2026-12-17'), end: D('2026-12-17') + H },
    { game: 'genshin', start: D('2026-12-17'), end: D('2026-12-17') + 5 * H, demo: true },
    { game: 'hsr', start: D('2026-12-17'), end: D('2026-12-17') + 9 * H },
  ];
  const lane = diaryLanes(games, s, {}, now)[0];
  const want = splitByVersion(s.slice(0, 2), versionsFrom(gen, now)).map((r) => r.ms);
  assert.deepEqual(lane.versions.map((v) => v.ms), want);
  assert.equal(lane.versions[0].ms, H);
  assert.equal(lane.versions[1].ms, 3 * H);
});

test('notes attach by version name and never to unnamed versions', () => {
  const lane = diaryLanes([gen], [], { genshin: { '7.3': 'Rerun', null: 'no' } }, D('2027-02-10'))[0];
  assert.equal(lane.versions.find((v) => v.name === '7.3').note, 'Rerun');
  assert.equal(lane.versions.find((v) => v.name === '7.2').note, '');
  assert.ok(lane.versions.filter((v) => v.name === null).every((v) => v.note === ''));
});

test('applyVersionNote rejects bad input', () => {
  assert.equal(applyVersionNote({}, games, 'nope', '7.3', 'x'), null);
  assert.equal(applyVersionNote({}, games, 'nte', '7.3', 'x'), null);
  assert.equal(applyVersionNote({}, games, 'genshin', '9.9', 'x'), null);
  assert.equal(applyVersionNote({}, games, 'genshin', null, 'x'), null);
  assert.equal(applyVersionNote({}, games, 'genshin', '7.3', 5), null);
  assert.equal(applyVersionNote({}, games, 'genshin', '7.3', null), null);
  assert.equal(applyVersionNote({}, null, 'genshin', '7.3', 'x'), null);
});

test('applyVersionNote cleans, cuts to 140, and removes empties', () => {
  const a = applyVersionNote({}, games, 'genshin', '7.3', '  Furina   rerun \n saved  ');
  assert.deepEqual(a, { genshin: { '7.3': 'Furina rerun saved' } });
  const long = applyVersionNote(a, games, 'genshin', '7.2', 'x'.repeat(300));
  assert.equal(long.genshin['7.2'].length, MAX_NOTE);
  assert.equal(MAX_NOTE, 140);
  assert.equal(a.genshin['7.2'], undefined, 'input is not mutated');
  const one = applyVersionNote(a, games, 'genshin', '7.3', '   ');
  assert.deepEqual(one, {}, 'empty removes the entry and the empty game object');
  const keep = applyVersionNote({ genshin: { '7.2': 'a', '7.3': 'b' }, hsr: { '4.7': 'c' } }, games, 'genshin', '7.3', '');
  assert.deepEqual(keep, { genshin: { '7.2': 'a' }, hsr: { '4.7': 'c' } });
  assert.deepEqual(applyVersionNote(undefined, games, 'hsr', '4.7', 'ok'), { hsr: { '4.7': 'ok' } });
  assert.equal(cleanNote(7), null);
});

test('migrate adds versionNotes and replaces a wrong type', () => {
  assert.deepEqual(migrate({ sessions: [] }).versionNotes, {});
  assert.deepEqual(migrate({ versionNotes: [] }).versionNotes, {});
  assert.deepEqual(migrate({ versionNotes: 'x' }).versionNotes, {});
  assert.deepEqual(migrate({ versionNotes: { genshin: { '7.3': 'a' } } }).versionNotes, { genshin: { '7.3': 'a' } });
});

const page = '../../src/VersionDiary.jsx';

test('widget renders lanes with shared classes, Now chip, estimates and no countdown', async () => {
  const view = diaryView([{ ...gen, short: 'Genshin' }, hsr], [{ game: 'genshin', start: D('2026-12-17'), end: D('2026-12-17') + 3 * H }], { genshin: { '7.3': 'Saving up' } }, D('2027-02-10'));
  const html = await render(page, { view }, 'VersionDiaryView');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'chip', 'up']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /Version diary<span class="w-note">Dates from game files<\/span>/);
  assert.match(html, /<span class="chip up">Now<\/span>/);
  assert.match(html, /Today, \w{3}, 10 Feb|Today, \w{3} 10 Feb/);
  assert.match(html, /3\.0h played|3h played|3\.0h/);
  assert.match(html, /No sessions/);
  assert.match(html, /Version after 7\.3/);
  assert.match(html, /~\d+ \w{3}/);
  assert.match(html, /Saving up/);
  assert.doesNotMatch(html, /undefined|NaN|countdown| left\b/);
  assert.equal((html.match(/class="vdy-row"|class="vdy-row /g) || []).length, 3, 'axis row plus two lanes');
});

test('empty state has no button', async () => {
  const html = await render(page, { view: diaryView([none], [], {}, now) }, 'VersionDiaryView');
  assert.match(html, /No version dates yet/);
  assert.match(html, /Games with known patch dates show up here/);
  assert.ok(classes(html).has('empty'));
  assert.doesNotMatch(html, /<button/);
});

test('note editor uses small buttons and the spec text; unnamed versions are disabled', async () => {
  const g = { ...gen, short: 'Genshin' };
  let html = await render(page, { game: g, version: { name: '7.3', note: 'hi' }, onSave() {}, onCancel() {} }, 'NoteEditor');
  assert.match(html, /Note for Genshin 7\.3/);
  assert.match(html, /placeholder="A few words to remember this version"/);
  assert.match(html, /maxLength="140"|maxlength="140"/i);
  assert.match(html, /class="btn small">Save/);
  assert.match(html, /class="btn ghost small">Cancel/);
  assert.doesNotMatch(html, /primary|Name unknown/);
  html = await render(page, { game: g, version: { name: null, note: '' }, onSave() {}, onCancel() {} }, 'NoteEditor');
  assert.match(html, /Name unknown, so no note/);
  assert.match(html, /disabled/);
});
