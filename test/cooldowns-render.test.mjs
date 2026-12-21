// Render test for Cooldowns (spec 126): Play › Today uses the shared classes from docs/specs/126.md.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { applyCheck } from '../src/checklist.js';

const page = '../../src/pages/GameToday.jsx';
const H = 3_600_000;
const NOW = new Date(2026, 11, 18, 14, 20).getTime();
const game = {
  id: 'genshin',
  checklist: { reset: { hour: 4, utcOffset: 1 }, daily: [], weekly: [{ id: 'bosses', label: 'Weekly bosses' }, { id: 'bounties', label: 'Reputation bounties' }] },
  cooldowns: [
    { id: 'expeditions', name: 'Expeditions', hours: [4, 8, 12, 20] },
    { id: 'transformer', name: 'Parametric Transformer', hours: [166] },
    { id: 'bounties', name: 'Reputation bounties', checklist: 'bounties' },
  ],
  realm: { ranks: { 8: { perHour: null } } },
};
const entry = (readyAt, at = NOW - H) => ({ readyAt, at, src: 'manual' });
const props = { game, cooldowns: {}, checks: {}, demo: false, scannerOn: true, now: NOW, setCooldown() {} };
const sections = (html) => html.split('<section').slice(1);

test('Home keeps separate React keys for matching garden timer rows', async () => {
  const { ComingListView } = await import('../src/pages/Home.jsx');
  const { comingList } = await import('../src/today.js');
  const games = [{ id: 'p', short: 'Planet', cooldowns: [{ id: 'c', name: 'Crops', own: true }] }];
  const now = Date.now();
  const list = [now - 1, now].map(at => ({ at, readyAt: now + H, label: 'Plot', src: 'manual' }));
  const data = comingList({ games, cooldowns: { p: { c: { list } } } }, [], now);
  const view = ComingListView({ data, games, now, expanded: false, onToggle() {} });
  const body = view.props.children.find(child => child?.props?.children?.some?.(c => c?.props?.className === 'events'));
  const rows = body.props.children.find(child => child?.props?.className === 'events').props.children;
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].key, rows[1].key);
});

test('empty: heading, sub, three cards in the shared classes and Cooldowns above Realm currency', async () => {
  const html = await render(page, props, 'Today');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'kv-row', 'btn', 'small', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<h3>Cooldowns<\/h3><p class="muted">When things you started are ready again\. Fixed times from what you last confirmed\.<\/p>/);
  assert.ok(html.indexOf('<h3>Cooldowns</h3>') < html.indexOf('<h3>Realm currency</h3>'));
  const heads = [...html.matchAll(/<div class="w-head">([^<]*)/g)].map((m) => m[1]);
  assert.deepEqual(heads.slice(0, 3), ['Expeditions', 'Parametric Transformer', 'Reputation bounties']);
  assert.equal(c.has('primary'), false, 'no primary button');
  assert.equal(c.has('meter') && sections(html).slice(0, 3).some((s) => s.includes('meter')), false, 'no bar in a cooldown card');
});

test('unknown timer: Unknown and the hint in .muted, no w-note', async () => {
  const [exp] = sections(await render(page, props, 'Today'));
  assert.match(exp, /<div><span class="muted" role="img" aria-label="Unknown">—<\/span><\/div>/);
  assert.match(exp, /<span class="muted">Start it in game, then press Started now\.<\/span>/);
  assert.equal(exp.includes('w-note'), false);
});

test('expeditions offer four length chips and Collected, never a primary button', async () => {
  const [exp, tr] = sections(await render(page, props, 'Today'));
  for (const h of [4, 8, 12, 20]) assert.match(exp, new RegExp(`<button type="button" class="chip">${h} h</button>`));
  assert.equal((exp.match(/class="chip"/g) || []).length, 4);
  assert.match(exp, /<button type="button" class="btn small">Collected<\/button>/);
  assert.equal(exp.includes('>Started now</button>'), false, 'chips start it');
  assert.match(tr, /<button type="button" class="btn small">Started now<\/button>/);
  assert.equal(tr.includes('class="chip"'), false, 'one length needs no chips');
});

test('running: fixed ready time and Last confirmed in the w-note', async () => {
  const html = await render(page, { ...props, cooldowns: { transformer: entry(NOW + 166 * H, NOW) } }, 'Today');
  const tr = sections(html)[1];
  assert.match(tr, /<span class="w-note">Last confirmed Fri 18 Dec 14:20<\/span>/);
  assert.match(tr, /Ready Fri 25 Dec 12:20/);
  assert.doesNotMatch(html, /\bin \d+ (h|hours|minutes)|\d+ min\b/);
});

test('ready is a chip up Ready with the time it became ready', async () => {
  const [, tr] = sections(await render(page, { ...props, cooldowns: { transformer: entry(NOW - 2 * H) } }, 'Today'));
  assert.match(tr, /<span class="chip up">Ready<\/span>/);
  assert.match(tr, /Ready since Fri 18 Dec 12:20\. Collect it in game, then mark it here\./);
});

test('stale is a plain chip Check in game and never says Ready', async () => {
  const [, tr] = sections(await render(page, { ...props, cooldowns: { transformer: entry(NOW - 8 * 24 * H, NOW - 9 * 24 * H) } }, 'Today'));
  assert.match(tr, /<span class="chip">Check in game<\/span>/);
  assert.match(tr, /Last confirmed more than a week ago\./);
  assert.equal(/>Ready|chip up/.test(tr), false);
});

test('collected shows when and that it was not started again', async () => {
  const [, tr] = sections(await render(page, { ...props, cooldowns: { transformer: { readyAt: null, at: NOW, src: 'manual' } } }, 'Today'));
  assert.match(tr, /Collected Fri 18 Dec 14:20\. Not started again\./);
});

test('bounties: Open this week, then Done this week as chip up, with the next reset', async () => {
  const open = sections(await render(page, props, 'Today'))[2];
  assert.match(open, /Resets Mon 21 Dec 04:00/);
  assert.match(open, /<span>Open this week<\/span>/);
  assert.equal(open.includes('chip up'), false);
  assert.equal(open.includes('<button'), false, 'bounties follow the checklist, no buttons');
  const { checks } = applyCheck({}, [game], 'genshin', 'bounties', true, NOW);
  const done = sections(await render(page, { ...props, checks }, 'Today'))[2];
  assert.match(done, /<span class="chip up">Done this week<\/span>/);
  assert.equal(done.includes('Open this week'), false);
});

test('a length that is not confirmed offers no start button', async () => {
  const g = { ...game, cooldowns: [{ id: 'transformer', name: 'Parametric Transformer', hours: [] }] };
  const html = await render(page, { ...props, game: g }, 'Today');
  assert.match(html, /The length is not confirmed yet\./);
  assert.equal(html.includes('<button'), false);
});

test('no Cooldowns section without game.cooldowns, and Realm currency still renders', async () => {
  const html = await render(page, { ...props, game: { ...game, cooldowns: undefined } }, 'Today');
  assert.equal(html.includes('Cooldowns'), false);
  assert.match(html, /<h3>Realm currency<\/h3>/);
});

test('cooldowns only: the page still renders, without Realm currency', async () => {
  const html = await render(page, { ...props, game: { ...game, realm: undefined } }, 'Today');
  assert.match(html, /<h3>Cooldowns<\/h3>/);
  assert.equal(html.includes('Realm currency'), false);
});

test('neither realm nor cooldowns: the empty state', async () => {
  const html = await render(page, { ...props, game: { id: 'x' } }, 'Today');
  assert.match(html, /Nothing to show for this game yet\./);
});

test('demo data still shows cooldowns and the realm note', async () => {
  const html = await render(page, { ...props, demo: true, cooldowns: { transformer: entry(NOW - 2 * H) } }, 'Today');
  assert.match(html, /chip up">Ready/);
  assert.match(html, /Demo data has no realm currency\./);
});

test('garden cards use shared rows, statuses and the optional local form', async () => {
  const { default: planet } = await import('../electron/games/petit-planet.cjs');
  const list = [H, 0, -200 * H].map((offset, i) => ({ ...entry(NOW + offset, NOW + offset - H - i), label: i ? '' : 'Plot 1' }));
  const html = await render(page, { ...props, game: planet, cooldowns: { crops: { list } } }, 'Today');
  assert.match(html, /Garden and crafting/);
  assert.equal(sections(html).length, 3);
  for (const word of ['widget', 'w-head', 'w-note', 'kv-row', 'btn small', 'Plot 1', 'Unknown', 'Nothing entered.', 'chip up">Ready', 'chip">Check in game', 'Remove', 'Collected']) assert.ok(html.includes(word), word);
  assert.doesNotMatch(html, /btn primary/);
  const card = { id: 'c', items: [], full: false };
  const form = await render(page, { card, name: 'Crops', now: NOW, open: true }, 'OwnCard');
  for (const word of ['What it is (optional)', 'Ready date', 'Ready time', '2026-12-18', 'Save', 'Cancel']) assert.ok(form.includes(word), word);
  const full = await render(page, { card: { ...card, full: true }, name: 'Crops', now: NOW }, 'OwnCard');
  assert.match(full, /12 of 12 timers/);
  assert.doesNotMatch(full, /Add timer/);
});
