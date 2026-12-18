// Render-test for Overview i life-sim-spill (#92): delte klasser og tekster fra docs/specs/92.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const petit = games.find((g) => g.id === 'petit-planet');
const genshin = games.find((g) => g.id === 'genshin');
const page = '../../src/pages/LifeCards.jsx';
const now = Date.UTC(2026, 11, 18, 12, 0);
const H = 3600e3;
const DAY = 24 * H;
const feats = ['journal', 'goals'];
const goal = (id, extra = {}) => ({ id, template: 'hours', title: `Goal ${id}`, metric: { kind: 'hours' }, target: 100, created: now - 10 * DAY, deadline: null, baseline: 0, status: 'active', milestones: [], ...extra });
const sess = (d) => ({ game: 'petit-planet', start: now - d * DAY, end: now - d * DAY + H });
const view = (state = {}, props = {}) => render(page, { game: petit, feats, state, list: [], owned: [], now, ...props });
const cozy = { ...petit, id: 'cozy', checklist: { reset: { hour: 5, utcOffset: 0 }, daily: [{ id: 'water', label: 'Water plants' }], weekly: [{ id: 'market', label: 'Visit market' }] } };

test('Goals and Last session use the shared card classes', async () => {
  const html = await view({ goals: { 'petit-planet': [goal('a', { deadline: '2026-12-23' })] } }, { list: [sess(1), sess(2)] });
  const c = classes(html);
  for (const k of ['ov-cards', 'widget', 'w-head', 'w-note', 'meter', 'chip', 'link', 'kv-row']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /<a class="w-head link" href="#\/game\/petit-planet\/plan\/goals">Goals<span class="w-note">1 active<\/span><\/a>/);
  assert.match(html, /Last session<span class="w-note">\w+ · \d\d:\d\d · 1h<\/span>/);
  assert.match(html, /Open journal/);
  assert.equal(html.includes('>Today<'), false, 'no Today card without a checklist');
});

test('without a checklist Goals fills the row (.ov-cards.one)', async () => {
  const html = await view({ goals: { 'petit-planet': [goal('a')] } });
  assert.match(html, /^<div class="ov-cards one"><section class="widget"><a class="w-head link"/);
});

test('with a checklist Today and Goals share one .ov-cards row, daily before weekly', async () => {
  const html = await view({ goals: { cozy: [goal('a')] } }, { game: cozy });
  assert.match(html, /^<div class="ov-cards"><section class="widget"><div class="w-head">Today<span class="w-note">2 left<\/span><\/div>/);
  assert.ok(html.indexOf('Water plants') < html.indexOf('Visit market'));
  assert.match(html, /Daily\. Resets \d\d:\d\d/);
  assert.match(html, /Weekly\. Resets \w{3} \d\d:\d\d/);
  assert.match(html, /<input type="checkbox"\/>/);
});

test('ticked tasks are checked and the note changes to All done', async () => {
  const checks = { cozy: { water: '2026-12-18', market: '2026-12-14' } };
  const html = await view({ checklist: { checks } }, { game: cozy });
  assert.equal((html.match(/checked=""/g) || []).length, 2);
  assert.match(html, /<span class="w-note">All done<\/span>/);
});

test('empty goals render .empty with one Open goals button', async () => {
  const html = await view({});
  assert.match(html, /<div class="empty"><span>No goals yet<\/span><span class="muted">Set a goal to follow it here\.<\/span><span><a class="btn" href="#\/game\/petit-planet\/plan\/goals">Open goals<\/a><\/span><\/div>/);
});

test('5 active goals show 3 rows, the note 5 active, each with a meter and one chip', async () => {
  const goals = ['a', 'b', 'c', 'd', 'e'].map((id) => goal(id));
  const html = await view({ goals: { 'petit-planet': goals } });
  assert.match(html, /5 active/);
  assert.equal((html.match(/class="life-goal"/g) || []).length, 3);
  const section = html.split('Last session')[0];
  assert.equal((section.match(/class="meter"/g) || []).length, 3);
  assert.equal((section.match(/class="chip/g) || []).length, 3);
});

test('behind is chip down and on track is chip up', async () => {
  const list = Array.from({ length: 10 }, (_, i) => sess(i + 1));
  const behind = await view({ goals: { 'petit-planet': [goal('a', { deadline: '2026-12-23' })] } }, { list });
  assert.match(behind, /<span class="chip down">Behind<\/span>/);
  const ok = await view({ goals: { 'petit-planet': [goal('a', { target: 40, deadline: '2027-01-22' })] } }, { list });
  assert.match(ok, /<span class="chip up">On track<\/span>/);
});

test('a session without a note reads No note, with a note it is quoted and tags are plain chips', async () => {
  const s = sess(1);
  assert.match(await view({}, { list: [s] }), /<p class="life-note">No note<\/p>/);
  const journal = { [`petit-planet:${s.start}`]: { tags: ['farming'], note: 'Built a fence' } };
  const html = await view({ journal }, { list: [s] });
  assert.match(html, /\u201CBuilt a fence\u201D/);
  assert.match(html, /<span class="chip">farming<\/span>/);
});

test('no sessions renders .empty with no button', async () => {
  const html = await view({});
  const last = html.slice(html.indexOf('Last session'));
  assert.match(last, /<div class="empty"><span>No sessions yet<\/span><span class="muted">Play the game with Atlas open to see it here\.<\/span><\/div>/);
  assert.equal(last.includes('btn'), false);
});

test('no primary button, no plus sign, arrows or dashes, and no gacha words', async () => {
  const goals = { 'petit-planet': [goal('a'), goal('b', { deadline: '2026-12-23' })] };
  for (const [state, props] of [[{ goals }, { list: [sess(1)] }], [{}, {}], [{ goals }, { game: cozy, list: [sess(1)] }]]) {
    const html = await view(state, props);
    assert.equal(classes(html).has('primary'), false);
    const text = html.replace(/<[^>]*>/g, ' ');
    assert.equal(/[+▲›→–—]/.test(text), false);
    assert.equal(/pity|pull|resin|banner|wish/i.test(text), false);
  }
});

test('the whole Petit Planet Overview has the life cards, no account cards and no gacha words', async () => {
  const state = { settings: {}, goals: { 'petit-planet': [goal('a')] }, stamina: {}, checklist: {}, journal: {}, pulls: {}, plan: {}, wishlist: {}, banners: {} };
  const html = await render('../../src/pages/Overview.jsx', { game: petit, mod: null, feats, state, list: [sess(1), sess(2)], owned: [], menu: [], setCheck() {} });
  for (const t of ['Goals', 'Last session', 'Next up']) assert.ok(html.includes(t), t);
  for (const t of ['Resources', 'Pulls', 'Showcase', 'From your plan']) assert.equal(html.includes(`>${t}`), false, t);
  const text = html.replace(/<[^>]*>/g, ' ');
  assert.equal(/pity|pull|resin|banner|wish/i.test(text), false, text.match(/.{20}(pity|pull|resin|banner|wish).{20}/i)?.[0]);
  assert.ok(html.indexOf('Goals') < html.indexOf('Next up'));
});

test('Genshin Overview has no Last session card', async () => {
  const state = { settings: {}, stamina: {}, checklist: {}, pulls: {}, plan: {}, wishlist: {}, banners: {} };
  const html = await render('../../src/pages/Overview.jsx', { game: genshin, mod: null, feats: ['pulls'], state, list: [], owned: [], menu: [], setCheck() {} });
  assert.equal(html.includes('Last session'), false);
  assert.ok(html.includes('>Resources'));
});
