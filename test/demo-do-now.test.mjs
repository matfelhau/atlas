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
const { comingList } = await import('../src/today.js');
const { gameEvents, resetEvents, startOfDay } = await import('../src/time.js');
const { gameModule } = await import('../src/games/index.js');

const mods = Object.fromEntries(games.map((g) => [g.id, gameModule(g.id)]));
const details = { genshin: await gameModule('genshin').loadDetails() };
const emptyProfile = { sessions: [], plan: {}, bag: {}, events: {}, passes: {}, checklist: { checks: {}, days: [] } };

function demoState(now) {
  const dd = demo.withDemoData(emptyProfile, true, now, null);
  const { plan } = demo.withDemoLists(emptyProfile, true);
  return {
    games, shelf: dd.shelf, breaks: dd.breaks, checklist: emptyProfile.checklist, plan,
    events: dd.events, eventFeed: {}, passes: dd.passes, passesDemo: Object.keys(dd.passes),
  };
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
test('todayList on demo state: a Do first row, two game columns and a streak', async (t) => {
  const { todayList } = await import('../src/home.js');
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  for (const [hour, minute] of [[23, 48], [0, 1], [12, 0], [18, 30]]) {
    let streaks = 0;
    for (let day = 7; day <= 20; day++) {
      const now = new Date(2026, 11, day, hour, minute).getTime();
      // Each startup generates its own history. Replaying a later startup's sessions
      // counts evening play on the sampled day, which correctly hides the warning.
      t.mock.timers.setTime(now);
      const view = todayList({ ...demoState(now), sessions: demo() }, mods, now, details);
      const label = new Date(now).toString();
      assert.ok(view.doFirst.rows.length >= 1, label);
      assert.ok(view.games.length >= 2, label);
      const chip = view.games.some(c => c.streak !== null);
      if (day === 20 && hour === 23) assert.ok(chip, label);
      if (chip) streaks++;
    }
    assert.ok(streaks >= 7, `${hour}:${minute}: streak on ${streaks} of 14 days`);
  }
});

test('spec 216: demo data fills Coming up past five rows with something later', () => {
  for (const now of times) {
    const dd = demo.withDemoData(emptyProfile, true, now, null);
    const state = { games, ...dd, eventFeed: {} };
    const today = startOfDay(now);
    const until = today + 90 * 86_400_000;
    const events = games.flatMap((g) => [...gameEvents(g, until), ...resetEvents(g, today, until)]).filter((e) => e.day >= today);
    const list = comingList(state, events, now);
    assert.ok(list.soon.more > 0, `more than five at ${new Date(now).toString()}: ${list.soon.total}`);
    assert.ok(list.later.length > 0);
  }
});
