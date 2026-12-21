import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { buckets, dayStart, getDayStart, groupByDay, periodFrom, setDayStart } from '../src/time.js';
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

for (const [hour, label] of [[3, 'Today'], [6, 'Yesterday']]) {
  test(`Stats and Journal agree at ${hour}:00 for an original session before the 05:00 boundary`, async t => {
    const before = getDayStart();
    t.after(() => setDayStart(before));
    setDayStart(5);
    t.mock.timers.enable({ apis: ['Date'], now: +new Date(2026, 11, 10, hour) });
    const game = { id: 'g', name: 'Game' };
    const start = +new Date(2026, 11, 10, 2);
    const list = [{ game: game.id, start, end: start + 30 * 60000 }];
    const journal = { [sessionKey(game.id, start)]: { note: 'Before reset', tags: [] } };
    const stats = await render('../../src/pages/Stats.jsx', { game, list });
    const html = await render('../../src/pages/Journal.jsx', { game, sessions: list, journal, setJournal() {} });
    assert.equal(stats.match(/class="tl-day"><b>([^<]+)/)?.[1], label);
    assert.equal(stats.match(/Longest session<\/div><span class="chip">([^<]+)/)?.[1], label, 'Longest session');
    assert.equal(html.match(/class="jr-day-head"><b>([^<]+)/)?.[1], label, 'Journal day');
    assert.equal(html.match(/Before reset<\/div><div class="muted small">([^<]+)/)?.[1], label, 'Recent note');
    assert.equal((html.match(/>Edit<\/button>/g) || []).length, 1);
  });
}

test('Stats clips the end of a session to the final 7D bar and excludes later sessions', () => {
  const now = +new Date(2026, 11, 10, 12);
  const to = buckets([], '7d', now).at(-1).to;
  const crossing = Object.freeze({ game: 'g', start: to - 15 * 60000, end: to + 30 * 60000 });
  const after = Object.freeze({ game: 'g', start: to, end: to + 3600000 });
  const bars = buckets([crossing, after], '7d', now);
  const groups = groupByDay([crossing], bars[0].from, to);
  assert.equal(bars.at(-1).ms, 15 * 60000);
  assert.equal(groups.reduce((n, g) => n + g.ms, 0), bars.at(-1).ms);
  assert.equal(groups[0].items[0].end, to);
  assert.deepEqual(groupByDay([after], bars[0].from, to), []);
  const spanning = { game: 'g', start: 0, end: +new Date(9999, 0, 1) };
  const week = groupByDay([spanning], bars[0].from, to);
  assert.equal(week.length, 7);
  assert.equal(week.reduce((n, g) => n + g.ms, 0), to - bars[0].from);
});

test('Stats renders only the overlap with the selected period, including the longest session', async t => {
  const now = +new Date(2026, 11, 10, 12);
  t.mock.timers.enable({ apis: ['Date'], now });
  const to = buckets([], '30d', now).at(-1).to;
  const list = [
    { game: 'g', start: to - 15 * 60000, end: to + 30 * 60000 },
    { game: 'g', start: to + 3600000, end: to + 7200000 },
  ];
  const html = await render('../../src/pages/Stats.jsx', { game: { id: 'g' }, list });
  assert.deepEqual([...html.matchAll(/class="tl-total">([^<]+)/g)].map(m => m[1]), ['15m']);
  assert.match(html, /class="big">15m<\/div><div class="label">Longest session/);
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
