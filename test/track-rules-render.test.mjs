// Render test for Tracking rules (spec 206): the shared classes and UI text, without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/TrackingRules.jsx';
const MIN = 60_000;
const side = (ms, sessions) => ({ ms, sessions, median: 40 * MIN, days: 5 });
const report = { from: 0, before: side(64 * 60 * MIN, 12), after: side(61 * 60 * MIN, 10), idleRemoved: 15 * MIN, joined: 1, short: 1, withIdle: 2, total: 12,
  biggest: [{ day: '2026-11-12', game: 'genshin', before: 250 * MIN, after: 205 * MIN }] };
const games = [{ id: 'genshin', name: 'Genshin Impact', processes: ['GenshinImpact.exe'] }];
const rules = { mergeGap: 15, minSession: 1, idleTimeout: 0 };
const base = { draft: rules, saved: rules, report, games, programs: [{ exe: 'GenshinImpact.exe', game: 'Genshin Impact', counted: true }, { exe: 'StarRail.exe', game: 'Star Rail', counted: false }], onPick() {}, onSave() {}, onReset() {} };
const view = (o = {}) => render(page, { ...base, ...o }, 'TrackingRulesView');
const count = (html, re) => (html.match(re) || []).length;

test('four widgets with head and note, rule rows with select.btn, kpis, kv rows', async () => {
  const html = await view();
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'set-row', 'btn', 'kpis', 'stat', 'big', 'label', 'kv-row', 'num', 'chip']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(count(html, /<section class="widget"/g), 4);
  assert.equal(count(html, /<select class="btn"/g), 3);
  assert.match(html, /What counts as playing<span class="w-note">Saved sessions are never changed/);
  assert.match(html, /Preview on your last 30 days<span class="w-note">2 of 12 sessions have idle data/);
  assert.match(html, />Biggest changes</);
  assert.match(html, /Tracked programs<span class="w-note">Launchers are not counted/);
  assert.match(html, /Rules change what Atlas shows\. Switch back any time\./);
  assert.match(html, /With these rules/);
  assert.match(html, /With saved rules/);
  assert.match(html, /Thu 12 Nov · Genshin Impact/);
  assert.match(html, /4h 10m to 3h 25m/);
  assert.match(html, /Idle time removed/);
  assert.equal([...c].some((k) => /^(trk|rules)-/.test(k)), false, 'no one-off classes');
});

test('Save rules is disabled when clean, enabled with a change, and is the only primary', async () => {
  const clean = await view();
  assert.match(clean, /<button class="btn primary small" disabled="">Save rules<\/button>/);
  assert.equal(count(clean, /btn primary/g), 1);
  const changed = await view({ draft: { ...rules, minSession: 3 } });
  assert.match(changed, /<button class="btn primary small">Save rules<\/button>/);
  assert.match(changed, /<button class="btn ghost small">Reset<\/button>/);
  assert.equal(count(changed, /btn primary/g), 1);
});

test('the change chip is plain: No change, less and more', async () => {
  assert.match(await view({ report: { ...report, after: report.before } }), /<span class="chip">No change<\/span>/);
  assert.match(await view(), /<span class="chip">3h less<\/span>/);
  assert.match(await view({ report: { ...report, after: side(65 * 60 * MIN, 12) } }), /<span class="chip">1h more<\/span>/);
});

test('the three empty states', async () => {
  const empty = await view({ report: { ...report, before: side(0, 0), after: side(0, 0), biggest: [], withIdle: 0, total: 0 }, programs: [] });
  assert.equal(count(empty, /class="empty"/g), 3);
  assert.match(empty, /No play in the last 30 days\./);
  assert.match(empty, /The preview fills in once Atlas has recorded sessions\./);
  assert.match(empty, /No day changes\./);
  assert.match(empty, /Pick another rule to see its effect\./);
  assert.match(empty, /No games yet\./);
  assert.match(empty, /Add a game under Games\./);
  const none = await view({ report: null });
  assert.match(none, /No play in the last 30 days\./);
});

test('idle hint shows only with a timeout picked and no idle data', async () => {
  const noData = { ...report, withIdle: 0 };
  assert.match(await view({ report: noData, draft: { ...rules, idleTimeout: 10 } }), /No session has idle data yet\./);
  assert.doesNotMatch(await view({ report: noData }), /No session has idle data yet\./);
  assert.doesNotMatch(await view({ draft: { ...rules, idleTimeout: 10 } }), /No session has idle data yet\./);
});

test('Tracked programs: Counted is chip up, Not tracked is plain, and the list has no button', async () => {
  const html = await view();
  assert.match(html, /<span class="chip up">Counted<\/span>/);
  assert.match(html, /<span class="chip">Not tracked<\/span>/);
  const section = html.slice(html.indexOf('Tracked programs'));
  assert.equal(count(section, /<button/g), 0);
  assert.equal(count(section, /class="kv-row"/g), 2);
});

test('no arrow, plus sign or seconds in the text', async () => {
  const text = (await view()).replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(text, /[+▲→←]| \d+s\b/);
});
