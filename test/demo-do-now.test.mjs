// Spec 149: with demo on and nothing stored, Do now shows the Genshin pass row. Built the way electron/main.cjs state() builds it.
process.env.TZ = 'Europe/Oslo';
import './helpers/render.mjs'; // registers the JSX/JSON loader hooks
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build, listed, nextAction } from '../src/events.js';
const require = createRequire(import.meta.url);
const demo = require('../electron/demo.cjs');
const games = require('../electron/games/index.cjs');
const { doNow } = await import('../src/doNow.js');
const { gameModule } = await import('../src/games/index.js');

const mods = Object.fromEntries(games.map((g) => [g.id, gameModule(g.id)]));
const details = { genshin: await gameModule('genshin').loadDetails() };
const emptyProfile = { sessions: [], plan: {}, bag: {}, events: {}, passes: {}, checklist: { checks: {}, days: [] } };

function demoState(now) {
  const dd = demo.withDemoData(emptyProfile, true, now, null);
  const { plan } = demo.withDemoLists(emptyProfile, true);
  return { games, checklist: emptyProfile.checklist, plan, events: dd.events, eventFeed: {}, passes: dd.passes, passesDemo: Object.keys(dd.passes) };
}

// Every weekday, at several hours, with and without the plan details loaded.
const times = [];
for (let d = 14; d < 21; d++) for (const h of [3, 9, 15, 22]) times.push(new Date(2026, 11, d, h, 30).getTime());

test('empty profile with demo on: Do now keeps the Genshin pass row in the top three', () => {
  for (const now of times) for (const d of [{}, details]) {
    const r = doNow(demoState(now), mods, now, 3, d);
    const label = new Date(now).toString();
    assert.equal(r.hidden, false, label);
    assert.ok(r.rows.some((x) => x.kind === 'pass' && x.game === 'genshin'), `${label}: ${r.rows.map((x) => x.title)}`);
    assert.equal(r.more, 0, label);
  }
});

test('the demo events still show: one in Do now, all three stages on the event list', () => {
  const now = new Date(2026, 11, 16, 12).getTime();
  const state = demoState(now);
  const rows = doNow(state, mods, now, 3, details).rows;
  assert.ok(rows.some((x) => x.kind === 'event' && /Demo event A/.test(x.title)));
  const stages = listed(build('genshin', undefined, state.events.genshin, now), now).map((e) => nextAction(e, now).stage);
  assert.deepEqual(stages.sort(), ['check', 'claim', 'play']);
});

// Spec 215: the Today widget on demo data shows Do first rows, game columns and a streak.
test('todayList on demo state: a Do first row, two game columns and a streak', async () => {
  const { todayList } = await import('../src/home.js');
  const now = new Date(2026, 11, 16, 12).getTime();
  const t = todayList(demoState(now), mods, now, details);
  assert.ok(t.doFirst.rows.length >= 1, 'a Do first row');
  assert.ok(t.games.length >= 2, `${t.games.length} columns`);
  // Demo sessions are made relative to the real clock, so look for a streak on any of the last 14 days.
  // Always at noon: a streak warning goes away once that day's demo session is played, so in the evening
  // fewer days show one and the count depended on when the test ran (6 of 14 after 19:00 Oslo time).
  const all = demo();
  const today = new Date();
  const real = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
  const streaks = Array.from({ length: 14 }, (_, k) => real - k * 24 * 3600e3).filter((at) => {
    const s = { ...demoState(at), sessions: all.filter((x) => x.start < at) };
    const r = todayList(s, mods, at, details);
    return r.games.some((c) => c.streak !== null) || r.streaks.length > 0;
  });
  assert.ok(streaks.length >= 7, `streak on ${streaks.length} of 14 days`);
});
