// Render-test for Sessions > Plan (#113 and #125): bare delte klasser og teksten fra docs/specs/113.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { clock } from '../src/time.js';

const page = '../../src/pages/SessionPlan.jsx';
const reset = { hour: 4, utcOffset: 1 };
const game = { id: 'genshin', checklist: { reset, daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }], weekly: [{ id: 'bosses', label: 'Weekly bosses' }] } };
const bare = { id: 'bare' };
const at = (d, h, m = 0) => Date.UTC(2026, 11, d, h - 1, m);
const NOW = at(17, 19, 40);
const M = 60e3;
const noop = () => {};
const props = { game, value: undefined, sessions: [], checks: {}, now: NOW, setPlan: noop, setCheck: noop };
const html = (p = {}, name = 'PlanView') => render(page, { ...props, ...p }, name);
const primaries = (h) => (h.match(/class="btn primary/g) || []).length;

const items = [{ id: 'commissions', label: 'Daily commissions', minutes: 15, check: 'commissions' }, { id: 'resin', label: 'Spend resin', minutes: 10, check: 'resin' }, { id: 'bosses', label: 'Weekly bosses', minutes: 20, check: 'bosses' }, { id: 'map', label: 'Clear the map' }];
const lastPlan = { day: '2026-12-16', startedAt: at(16, 19), items: items.map((i) => ({ ...i })), done: { commissions: at(16, 19, 14), resin: at(16, 19, 30), bosses: at(16, 20) } };

test('first visit suggests the checklist dailies with one primary button', async () => {
  const h = await html();
  const c = classes(h);
  for (const k of ['widget', 'w-head', 'w-note', 'kv-row', 'btn', 'primary', 'kpis', 'statbar', 'stat', 'big', 'label']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(h, /Pick what to do before you play\. Tick it off as you go\./);
  assert.match(h, /Next session<span class="w-note">From your checklist<\/span>/);
  assert.match(h, /Daily commissions/);
  assert.match(h, /Spend resin/);
  assert.match(h, />Start plan</);
  assert.match(h, />Edit plan</);
  assert.equal(primaries(h), 1);
  assert.equal(h.includes('Last time'), false, 'no earlier plan');
  assert.equal(/NaN|undefined/.test(h), false);
});

test('suggestion from a template says Same as last time, shows minutes and the total', async () => {
  const value = { template: items, plans: [lastPlan] };
  const h = await html({ value, checks: { genshin: { bosses: '2026-12-14' } } });
  assert.match(h, /Same as last time/);
  assert.match(h, /About 25 min/);
  assert.match(h, /15 min/);
  assert.equal(h.includes('Weekly bosses</span>'), false, 'weekly bosses done this week is left out');
  assert.match(h, /Clear the map/);
});

test('last time box shows the numbers, the played line and what was not done', async () => {
  const p = { ...lastPlan, done: { commissions: at(16, 19, 14), resin: at(16, 19, 30), bosses: at(16, 20) } };
  const sessions = [{ game: 'genshin', start: at(16, 19), end: at(16, 19) + 52 * M }];
  const h = await html({ value: { template: items, plans: [p] }, sessions });
  assert.match(h, /Last time<span class="w-note">Wed 16 Dec<\/span>/);
  assert.match(h, /<div class="big">3 of 4<\/div><div class="label">done<\/div>/);
  assert.match(h, /Played 52 min\. 7 min over plan\./);
  assert.match(h, /Not done: Clear the map\./);
  assert.match(h, /class="sp-cols"/);
});

test('started plan shows the start time, ticks and only Edit plan', async () => {
  const today = { day: '2026-12-17', startedAt: at(17, 19, 40), items: [items[0], items[3]], done: { map: at(17, 20) } };
  const h = await html({ value: { template: items, plans: [today] }, checks: { genshin: { commissions: '2026-12-17' } }, now: at(17, 20, 30) });
  assert.ok(h.includes(`Today&#x27;s plan<span class="w-note">Started ${clock(at(17, 19, 40))} · 2 of 2 done</span>`));
  assert.equal((h.match(/type="checkbox"/g) || []).length, 2);
  assert.equal((h.match(/checked=""/g) || []).length, 2);
  assert.match(h, /class="check-item done"/);
  assert.equal(h.includes('Start plan'), false);
  assert.equal(primaries(h), 0);
});

test('editing: chips for unused checklist items, Save is the only primary, Start plan hidden', async () => {
  const h = await html({ value: { template: [items[3]], plans: [] }, initialEdit: true });
  assert.match(h, /placeholder="Something else"/);
  assert.match(h, /placeholder="Minutes"/);
  assert.match(h, /<button class="chip">Daily commissions<\/button>/);
  assert.match(h, /Add from checklist/);
  for (const t of ['Add', 'Remove', 'Save', 'Cancel']) assert.match(h, new RegExp(`>${t}<`));
  assert.equal(h.includes('Start plan'), false);
  assert.equal(primaries(h), 1);
  assert.match(h, /<button class="btn primary"[^>]*>Save</);
});

test('editing at 12 items shows the limit hint and no chips', async () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }));
  const h = await html({ value: { template: many, plans: [] }, initialEdit: true });
  assert.match(h, /A plan holds 12 items\./);
  assert.equal(h.includes('Add from checklist'), false);
});

test('no plan at all for a game without a checklist: empty state with one plain button and no routine box', async () => {
  const h = await html({ game: bare });
  assert.match(h, /<div class="empty"><span>No plan yet\.<\/span><span class="muted">Add what you want to do next session\.<\/span>/);
  assert.match(h, />Add items</);
  assert.equal(primaries(h), 0);
  assert.equal(h.includes('Routine time'), false);
});

test('routine time: unknown key numbers and the empty chart text when nothing is known', async () => {
  const h = await html();
  assert.match(h, /Routine time<span class="w-note">Session start until the last daily is ticked\. An estimate\.<\/span>/);
  assert.match(h, /Average routine/);
  assert.match(h, /Compared with the 30 days before/);
  assert.match(h, /Slowest weekday/);
  assert.equal((h.match(/<div class="big">Unknown<\/div>/g) || []).length, 3);
  assert.match(h, /No routine times yet\./);
  assert.match(h, /Start a plan and tick your dailies while you play\./);
  assert.equal(h.includes('chart2'), false);
});

test('routine time: a 14 minute day gets a bar, a day ticked long after closing is an empty column', async () => {
  const day = (d, tick) => ({ day: `2026-12-${d}`, startedAt: at(Number(d), 19), items: [items[0], items[1]], done: { commissions: tick, resin: tick } });
  const value = { plans: [day('17', at(17, 19, 14)), day('16', at(16, 21))] };
  const sessions = [{ game: 'genshin', start: at(17, 19), end: at(17, 20) }, { game: 'genshin', start: at(16, 19), end: at(16, 19, 30) }];
  const h = await html({ value, sessions, now: NOW });
  const c = classes(h);
  for (const k of ['chart2', 'plot', 'col', 'b', 'tick', 'gridline']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((h.match(/class="col/g) || []).length, 14);
  assert.equal((h.match(/class="b"/g) || []).length, 1);
  assert.equal((h.match(/class="b none"/g) || []).length, 13);
  assert.match(h, /Last 14 days/);
  assert.equal(/NaN|undefined/.test(h), false);
});

test('no "+", arrows or dashes inside sentences in the page text', async () => {
  const h = await html({ value: { template: items, plans: [lastPlan] } });
  const text = h.replace(/<[^>]*>/g, ' ');
  assert.equal(/[+▲▼]| - | – | — /.test(text), false);
});

test('default export renders too (uses the real clock)', async () => {
  const h = await render(page, { game: bare, value: undefined, sessions: [], checks: {}, setPlan: noop, setCheck: noop });
  assert.match(h, /No plan yet\./);
});
