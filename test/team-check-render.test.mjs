import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { TEAMS } from '../src/games/genshin-teams.js';
import { teamRows, summary } from '../src/teamCheck.js';
import { cleanTeams, slotKeys } from '../src/teams.js';

const words = TEAMS.check;
const teams = cleanTeams({ abyssA: ['met', 'short', 'none'] }, slotKeys(TEAMS));
const builds = { met: { stats: { er: 268.4 }, scanned: Date.UTC(2026, 11, 3, 12) }, short: { stats: { er: 162 } } };
const rows = teamRows(TEAMS, teams, { abyssA: { met: 250 } }, { short: { er: { min: 200 } } }, (id) => builds[id]);
const names = { met: { name: 'Raiden' }, short: { name: 'Xiangling' }, none: { name: 'Xingqiu' } };
const view = (props = {}) => render('../../src/pages/TeamCheck.jsx', { gameId: 'genshin', words, rows, stats: summary(rows), names, form: null, ...props }, 'TeamCheckView');

test('rows show both labelled columns, sources, chips and the note', async () => {
  const html = await view();
  for (const text of ['Energy check', words.sub, words.note, 'Scanned ER', 'Your number', '268.4%', '250.0%', 'Scanned 3 Dec', 'Typed for this team', 'From your build target',
    'Teams that meet your numbers', '0 of 1', 'Characters short', 'Spiral Abyss · First half', '1 short']) assert.ok(html.includes(text), text);
  assert.match(html, /class="chip up">Meets your number</);
  assert.match(html, /class="chip strong">Short by 38\.0%</);
  const cls = classes(html);
  for (const c of ['statbar', 'kpis', 'stat', 'big', 'label', 'widget', 'w-head', 'w-note', 'kv-row', 'num', 'meter', 'btn', 'ghost', 'small', 'text-btn']) assert.ok(cls.has(c), c);
  assert.ok(!cls.has('primary'));
  assert.ok(!cls.has('down'));
  assert.ok(!html.includes('+') && !html.includes('▲'));
  assert.ok(!html.includes('Sample numbers'));
});

test('a missing value is a muted dash with its reason, one small button and no chip or meter', async () => {
  const only = teamRows(TEAMS, cleanTeams({ overworld: ['none'] }, slotKeys(TEAMS)), {}, {}, () => null);
  const html = await view({ rows: only, stats: summary(only) });
  assert.ok(html.includes('aria-label="Unknown">—</span>'));
  assert.ok(html.includes('Not scanned yet. No number set.'));
  assert.ok(html.includes('class="btn small">Set number<'));
  assert.ok(!classes(html).has('chip') && !classes(html).has('meter'));
  assert.ok(html.includes(words.note));
});

test('the open form has one primary button, a field label and an error', async () => {
  const html = await view({ form: { slot: 'abyssA', id: 'met', text: 'abc' }, error: true, sample: true });
  assert.equal(html.match(/btn primary small/g).length, 1);
  assert.ok(html.includes('Energy Recharge Raiden needs in this team, in percent'));
  assert.ok(html.includes('Leave empty to remove the number.'));
  assert.match(html, /role="alert">Type a number from 100 to 999\./);
  assert.ok(html.includes('Cancel'));
  assert.ok(html.includes('Sample numbers'));
});

test('no team gives the empty state with one button to Teams', async () => {
  const html = await view({ rows: [], stats: summary([]) });
  assert.ok(html.includes('No teams yet.'));
  assert.match(html, /<a class="btn" href="#\/game\/genshin\/teams">Open teams<\/a>/);
  assert.ok(!classes(html).has('primary'));
});
