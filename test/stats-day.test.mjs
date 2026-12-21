import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { dayStart, getDayStart, groupByDay, periodFrom, setDayStart } from '../src/time.js';
import { entryStart, sessionKey } from '../src/journal.js';

test('Stats splits a session while Journal keeps one editable original (#521)', async t => {
  const before = getDayStart();
  t.after(() => setDayStart(before));
  setDayStart(5);
  const boundary = +new Date(2026, 9, 26, 5);
  t.mock.timers.enable({ apis: ['Date'], now: boundary + 3600000 });
  const game = { id: 'g', name: 'Game' };
  const s = Object.freeze({ game: game.id, start: boundary - 20 * 60000, end: boundary + 15 * 60000 });
  const list = Object.freeze([s]);
  const journal = { [sessionKey(game.id, s.start)]: { note: 'Original', tags: [] } };
  const html = await render('../../src/pages/Journal.jsx', { game, sessions: list, journal, setJournal() {} });
  assert.equal((html.match(/class="jr-day-head"/g) || []).length, 1);
  assert.equal((html.match(/>Edit<\/button>/g) || []).length, 1);
  assert.equal(entryStart(journal, s), boundary - 20 * 60000);
  const stats = await render('../../src/pages/Stats.jsx', { game, list });
  assert.deepEqual([...stats.matchAll(/class="tl-total">([^<]+)/g)].map(m => m[1]), ['15m', '20m']);
  assert.equal((stats.match(/class="tl-track"/g) || []).length, 2);
  assert.match(stats, /1 session · since/);
});

test('Stats refreshes the chart, day labels and timeline axis when only day start changes', async t => {
  const { Window } = await import('happy-dom');
  const win = new Window();
  globalThis.window = win;
  globalThis.document = win.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createElement, act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { default: Stats } = await import('../src/pages/Stats.jsx');
  const root = createRoot(document.body);
  const before = getDayStart();
  t.after(async () => {
    setDayStart(before);
    await act(async () => root.unmount());
    await win.happyDOM.close();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });
  const now = +new Date(2026, 11, 10, 3);
  t.mock.timers.enable({ apis: ['Date'], now });
  const list = [{ game: 'g', start: now - 3600000, end: now }];
  const update = async hour => {
    setDayStart(hour);
    await act(async () => root.render(createElement(Stats, { list, game: { id: 'g' } })));
    return [...document.querySelectorAll('.tl-ticks span')].map(el => el.textContent);
  };
  assert.deepEqual(await update(0), ['00', '06', '12', '18', '24']);
  assert.deepEqual(await update(5), ['05', '11', '17', '23', '05']);
  assert.equal(document.querySelector('.tl-day b').textContent, 'Today');
  assert.equal(document.querySelector('.col.now .b').style.height, '100%');
  assert.equal(document.querySelector('.sum-gauge .center').textContent, '1 of 30 days');
});

test('Stats clips the first play day to the selected period and never adds a zero-length tail', () => {
  const from = periodFrom('30d');
  const end = dayStart(from, 1);
  const list = [{ game: 'g', start: from - 60000, end }];
  const groups = groupByDay(list, from);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].ms, end - from);
  assert.equal(groups[0].items[0].start, from);
});
