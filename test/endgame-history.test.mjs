import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { resetEvents } from '../src/time.js';
import { lanes } from '../src/lanes.js';
import { next24 } from '../src/today.js';
import notify from '../electron/notify.cjs';
import {
  betterRun, resultRows, cycleOf, resultModes, resultStats, isZeroCycle, zeroCycleCount,
  historyBars, hoverText, depthText, cycleText, showCycles,
} from '../src/endgameHistory.js';

// Synthetic schedule only. No real retirement date is implied.
const mode = 'Pure Fiction';
const rule = { name: mode, from: '2030-01-01', every: 7, at: '04:00 UTC+1', until: '2030-01-15' };
const game = { id: 'fixture', name: 'Fixture', resets: [rule], endgameRead: { [mode]: { value: 'score' } } };
const day = d => new Date(2030, 0, d, 12).getTime();
const run = (d, extra = {}) => ({ at: day(d), mode, sure: true, stars: null, score: null, cycles: null, depth: null, ...extra });
const row = r => ({ cycle: null, run: r, sure: r.sure, latest: r.sure ? r : null });
const chart = (bars, extra) => render('../../src/EndgameHistoryChart.jsx', { bars, ...extra });

test('run order is sure, stars, selected metric, depth, newest with missing numbers last', () => {
  for (const [a, b, metric] of [
    [{}, { sure: false, stars: 36 }],
    [{ stars: 0 }, { score: 900 }, 'score'],
    [{ score: 0 }, { depth: { stage: 9 } }, 'score'],
    [{ score: 200 }, { score: 199, cycles: 0 }, 'score'],
    [{ cycles: 0 }, { cycles: 1, score: 100 }],
    [{ cycles: 99 }, { depth: { stage: 9 } }],
    [{ depth: { stage: 12 } }, { depth: { stage: 11 } }],
    [{ depth: { floor: 12, chamber: 1 } }, { depth: { floor: 11, chamber: 3 } }],
    [{ depth: { act: 1 } }, {}],
  ]) {
    const best = run(1, a), other = run(2, b);
    assert.equal(betterRun(best, other, metric), best);
    assert.equal(betterRun(other, best, metric), best);
  }
  assert.equal(betterRun(run(1), run(2)).at, day(2));
  assert.equal(depthText({ stage: 12 }), 'Stage 12');
  assert.equal(depthText({ act: 7 }), 'Act 7');
});

test('M43 keeps the final cycle, separates a replacement and never schedules the retired mode', () => {
  const end = Date.UTC(2030, 0, 15, 3);
  const modes = [{ name: mode }, { name: 'Replacement' }];
  const runs = [run(9, { score: 13200 }), run(10, { score: 300 }), run(9, { mode: 'Replacement', score: 90000 })];
  assert.deepEqual(cycleOf(game, mode, end - 1), { start: Date.UTC(2030, 0, 8, 3), end });
  assert.equal(cycleOf(game, mode, end), null);
  assert.deepEqual(resultModes(modes, [], game, end - 1), modes);
  assert.deepEqual(resultModes(modes, [], game, end), modes.slice(1));
  assert.deepEqual(resultModes(modes, runs, game, end), modes);
  const rows = resultRows(runs, game, mode);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].run.score, 13200);
  assert.equal(rows[0].latest.score, 300);
  assert.equal(rows[0].cycle.end, end);
  assert.equal(resultRows(runs, game, 'Replacement')[0].run.score, 90000);
  const state = { games: [game], sessions: [] };
  assert.deepEqual(resetEvents(game, end, day(31)), []);
  assert.deepEqual(lanes(state, end).lanes[0].marks, []);
  assert.deepEqual(next24(state, end), { items: [], more: 0 });
  assert.deepEqual(notify.resetEvents([game], {}, end), []);
  const { until, ...ongoing } = rule;
  const active = { ...game, resets: [ongoing] };
  assert.equal(cycleOf(active, mode, end).start, end);
  assert.deepEqual(resultModes(modes, [], active, end), modes);
  assert.equal(resetEvents(active, end, end).length, 1);
  assert.ok(next24({ games: [active] }, end).items.some(i => i.title === mode + ' resets'));
  assert.ok(lanes({ games: [active] }, end).lanes[0].marks.length > 0);
});

test('outside a known cycle, group by local day and never count those days as consecutive cycles', () => {
  const a = run(-2, { stars: 36, cycles: 0 }), b = run(-1, { stars: 36 });
  const rows = resultRows([b, a, { ...a, at: a.at + 1, stars: 20 }], game, mode);
  assert.deepEqual(rows.map(r => r.cycle), [null, null]);
  assert.equal(rows[1].run, a);
  assert.equal(cycleText(null, a.at), '29 Dec');
  assert.equal(resultStats(rows, 36, game, mode, day(4)).streak, 0);
  assert.equal(resultStats(rows, 36, game, mode, day(4)).stars, null);
  assert.equal(resultStats(resultRows([run(9, { stars: 36 })], game, mode), 36, game, mode, day(10)).stars, 36);
});

test('chart selects newest eight in date order, excludes unsure maxima and labels unavailable values', () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(run(10 - i, { score: (10 - i) * 100 })));
  rows[0] = row(run(10, { score: 999999, sure: false, cycles: 0 }));
  rows[1] = row(run(9, { score: null }));
  const bars = historyBars(rows, 'score');
  assert.equal(bars.length, 8);
  assert.deepEqual(bars.map(b => b.label), ['3 Jan', '4 Jan', '5 Jan', '6 Jan', '7 Jan', '8 Jan', '9 Jan', '10 Jan']);
  assert.equal(bars[0].pct, 37.5);
  assert.equal(bars[5].pct, 100);
  assert.ok(bars.slice(6).every(b => b.unknown && !b.gold));
  assert.deepEqual(bars.filter(b => b.now), bars.slice(-1));
  assert.equal(hoverText(bars[7], 'score'), '10 Jan \u00b7 Unknown');
  assert.equal(hoverText({ label: '14 Dec', value: 13200 }, 'score'), '14 Dec \u00b7 13,200 points');
  assert.equal(hoverText({ label: '14 Dec', value: 36 }), '14 Dec \u00b7 36 stars');
  assert.equal(historyBars([row(run(1, { score: 0 }))], 'score')[0].pct, 0);
  assert.equal(historyBars(rows, 'score', null, 3).length, 3);
});

test('64A marks only sure zero-cycle bars, hover and unknown use shared chart classes', async () => {
  const rows = [0, 1, 0, 2, 3, 4].map((cycles, i) => row(run(6 - i, { cycles, stars: i ? 33 : 36 })));
  assert.equal(zeroCycleCount(rows), 2);
  assert.equal(showCycles({}, rows.map(r => r.run)), true);
  assert.equal(showCycles({ cyclesLabel: 'Example' }, []), true);
  assert.equal(showCycles({}, [run(3)]), false);
  for (const r of [run(1), run(1, { cycles: 1 }), run(1, { cycles: 0, sure: false })]) assert.equal(isZeroCycle(r), false);
  const bars = historyBars(rows, 'stars', 36);
  assert.equal(bars[0].pct, 33 / 36 * 100);
  assert.equal(bars.filter(b => b.gold).length, 2);
  assert.equal(await chart([]), '');
  assert.equal(await chart(bars.slice(0, 1)), '');
  const html = await chart(bars, { hovered: bars[1].key });
  for (const cls of ['chart2', 'y', 'plot', 'gridline', 'col hover', 'col now', 'tick']) assert.ok(html.includes('class="' + cls + '"'), cls);
  assert.equal(html.match(/class="b best"/g)?.length, 2);
  assert.doesNotMatch(html, /class="gold"|primary/);
  const unknown = historyBars([row(run(2, { sure: false, cycles: 0 })), row(run(1))]);
  assert.equal((await chart(unknown)).match(/class="b unknown"/g)?.length, 2);
});

test('hover sends the exact score bar and clears it on leave, with no implied score cap', async () => {
  const bars = historyBars([row(run(2, { score: 13200 })), row(run(1, { score: 10000 }))], 'score');
  const { default: Chart } = await import('../src/EndgameHistoryChart.jsx');
  const events = [];
  const plot = Chart({ bars, value: 'score', onHover: bar => events.push(bar) }).props.children[1];
  plot.props.children[1][1].props.onMouseEnter();
  plot.props.onMouseLeave();
  assert.deepEqual(events, [bars[1], null]);
  const html = await chart(bars, { value: 'score' });
  assert.match(html, /13,200 points/);
  assert.doesNotMatch(html, />100%<\/span>/);
});

test('the shared hover and newest-bar background cannot hide the unknown pattern', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.chart2 \.col \.b\.unknown\s*\{[^}]*repeating-linear-gradient/);
  assert.match(css, /\.chart2 \.col \.b\.best\s*\{[^}]*var\(--gold\) 70%/);
});

for (const value of ['score', 'stars']) {
  test('configured ' + value + ' ranks two unsure reads in either order without awarding a clear', async () => {
    const reads = { [mode]: { value } };
    const fixture = { ...game, endgameRead: reads };
    const older = run(9, { sure: false, stars: 33, score: 13200, cycles: 0 });
    const newer = run(10, { sure: false, stars: 33, score: 300, cycles: 3 });
    for (const pair of [[older, newer], [newer, older]]) {
      assert.equal(betterRun(...pair, value), older);
      const runs = [...pair, run(2, { stars: 30, score: 200 })];
      const rows = resultRows(runs, fixture, mode);
      assert.equal(rows[0].run, older);
      assert.equal(rows[0].sure, false);
      assert.equal(rows[0].latest, null);
      assert.equal(zeroCycleCount(rows), 0);
      const bar = historyBars(rows, value).at(-1);
      assert.equal(bar.unknown, true);
      assert.equal(bar.gold, false);
      const html = await render('../../src/pages/EndgameResults.jsx', {
        game: fixture, modes: [{ name: mode }], reads, runs, now: day(11),
      }, 'ResultsView');
      assert.match(html, /b unknown/);
      assert.match(html, /chip down">Check/);
      assert.doesNotMatch(html, /b best|chip strong">0 cycles|>3 cycles</);
      if (value === 'score') assert.match(html, />13,200</);
    }
  });
}

test('the default stars chart does not opt unconfigured modes into ranked unsure reads', async () => {
  const reads = { [mode]: { starsMax: 36 } };
  const fixture = { ...game, endgameRead: reads };
  const older = run(9, { sure: false, stars: 36, starsMax: 36 });
  const newer = run(10, { sure: false, stars: 20, starsMax: 36 });
  for (const runs of [[older, newer], [newer, older]]) {
    assert.equal(resultRows(runs, fixture, mode)[0].run, newer);
    const html = await render('../../src/pages/EndgameResults.jsx', {
      game: fixture, modes: [{ name: mode }], reads, runs, now: day(11),
    }, 'ResultsView');
    assert.match(html, />20\/36</);
    assert.doesNotMatch(html, />36\/36</);
  }
});
