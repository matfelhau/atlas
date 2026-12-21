import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNeed, needFor, memberRow, teamRows, summary } from '../src/teamCheck.js';
import { TEAMS } from '../src/games/genshin-teams.js';
import { cleanTeams, slotKeys } from '../src/teams.js';

const build = (er, extra = {}) => ({ stats: { er }, ...extra });

test('parseNeed: number, empty or invalid', () => {
  assert.equal(parseNeed('200'), 200);
  assert.equal(parseNeed('199,5'), 199.5);
  assert.equal(parseNeed(' 199.5 '), 199.5);
  assert.equal(parseNeed(''), null);
  assert.equal(parseNeed(undefined), null);
  for (const v of ['abc', '50', '1200', '2e2', '-200', '1,2,3']) assert.equal(parseNeed(v), false, v);
});

test('needFor: team number, then the minimum of the saved build target', () => {
  const targets = { a: { er: { min: 180 } }, b: { er: { max: 250 } }, c: { er: { min: 0 } } };
  assert.deepEqual(needFor({ t: { a: 200 } }, targets, 't', 'a'), { value: 200, source: 'team' });
  assert.deepEqual(needFor({ u: { a: 200 } }, targets, 't', 'a'), { value: 180, source: 'target' });
  assert.equal(needFor({}, targets, 't', 'b'), null);
  assert.equal(needFor({}, targets, 't', 'c'), null);
  assert.equal(needFor(undefined, undefined, 't', 'a'), null);
});

test('memberRow: met, short and the three kinds of unknown', () => {
  const needs = { t: { a: 200 } };
  const row = (er) => memberRow('a', 't', build(er), needs, {});
  assert.deepEqual([row(200).status, row(200).gap, row(200).share, row(200).reason], ['met', 0, 1, null]);
  assert.deepEqual([row(268.4).status, row(268.4).share], ['met', 1]);
  assert.deepEqual([row(162).status, row(162).gap, row(162).share], ['short', 38, 0.81]);
  const noScan = memberRow('a', 't', null, needs, {});
  assert.deepEqual([noScan.status, noScan.reason, noScan.share, noScan.scanned], ['unknown', 'scan', null, null]);
  assert.equal(memberRow('a', 'x', build(200), needs, {}).reason, 'number');
  assert.equal(memberRow('a', 'x', null, needs, {}).reason, 'both');
  assert.equal(row(0).scanned, null, 'a missing value is never 0');
  assert.equal(row('200').scanned, null);
  assert.equal(memberRow('a', 't', build(210, { scanned: 1000 }), needs, {}).scannedAt, 1000);
});

test('teamRows and summary: empty slots and teams skipped, titles, team states, one number per team', () => {
  const teams = cleanTeams({ abyssA: ['a', null, 'b', null], overworld: ['a'] }, slotKeys(TEAMS));
  const builds = { a: build(200), b: build(150) };
  const buildOf = (id) => builds[id];
  const rows = teamRows(TEAMS, teams, { abyssA: { a: 180, b: 180 }, overworld: { a: 250 } }, {}, buildOf);
  assert.deepEqual(rows.map((r) => [r.slot, r.title, r.status, r.members.length]), [
    ['abyssA', 'Spiral Abyss · First half', 'short', 2], ['overworld', 'Overworld', 'short', 1]]);
  assert.deepEqual(rows.map((r) => r.members[0].need), [180, 250]);
  assert.equal(teamRows(TEAMS, teams, { abyssA: { a: 180, b: 100 } }, {}, buildOf)[0].status, 'met');
  const unknown = teamRows(TEAMS, teams, { abyssA: { a: 180 } }, {}, buildOf);
  assert.equal(unknown[0].status, 'unknown');
  assert.deepEqual(summary(unknown), { teams: 2, met: 0, short: 0, unknown: 2 });
  assert.deepEqual(summary(rows), { teams: 2, met: 0, short: 2, unknown: 0 });
  assert.deepEqual(summary([]), { teams: 0, met: 0, short: 0, unknown: 0 });
  assert.deepEqual(teamRows(TEAMS, cleanTeams({}, slotKeys(TEAMS)), {}, {}, buildOf), []);
});
