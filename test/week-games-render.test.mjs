// Render test for the game cards on Home › Week (spec 221).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Home.jsx';
const days = Array.from({ length: 7 }, (_, i) => ({ day: i, by: {}, now: i === 6 }));
const row = (i, s = {}) => ({ g: { id: `g${i}`, name: `Game number ${i} with a long name`, short: `G${i}`, art: 'a.png' }, s: { total: 0, week: 0, last: 0, ...s } });
const html = (rows) => render(page, { rows, days, max: 1 }, 'WeekGames');

test('column class and card count follow the number of games', async () => {
  for (const [n, cols] of [[1, 1], [3, 3], [4, 2], [7, 3]]) {
    const out = await html(Array.from({ length: n }, (_, i) => row(i)));
    assert.ok(classes(out).has(`cols-${cols}`), `${n} games`);
    assert.equal((out.match(/class="game-row"/g) || []).length, n);
  }
});

test('every card shows the full name, never the short one', async () => {
  const rows = [row(1), row(2)];
  const out = await html(rows);
  for (const { g } of rows) assert.ok(out.includes(`<span class="game-name">${g.name}</span>`));
  const c = classes(out);
  assert.equal(c.has('short') || c.has('long'), false);
  assert.doesNotMatch(out, /…|>G1</);
});

test('no sessions and sessions', async () => {
  assert.match(await html([row(1)]), /No sessions yet/);
  const out = await html([row(1, { total: 7_200_000, week: 3_600_000, last: Date.now() })]);
  assert.match(out, /<\/b> played/);
  assert.match(out, /last 7 days/);
  assert.equal((out.match(/<i class/g) || []).length, 7);
});

test('no games draws nothing', async () => {
  assert.equal(await html([]), '');
});

test('styles: names wrap and the short name rules are gone', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.game-name \.(short|long)/);
  const rule = css.match(/^\.games\.compact \.game-name \{([^}]*)\}/m)[1];
  assert.match(rule, /white-space: normal/);
  assert.match(rule, /overflow-wrap: anywhere/);
  assert.doesNotMatch(rule, /ellipsis/);
});

// Saved size S or M makes the widget too narrow for the full card grid: a 128 px card hides the name behind the 136 px picture.
test('styles: a narrow Games widget drops columns instead of squeezing cards', () => {
  const css = fs.readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const thumb = Number(css.match(/^\.game-row \{[^}]*grid-template-columns: (\d+)px 1fr/m)[1]);
  for (const n of [2, 3]) {
    const rule = css.match(new RegExp(`^\\.hw:not\\(\\.s3\\) > \\.games\\.compact\\.cols-${n} \\{([^}]*)\\}`, 'm'));
    assert.ok(rule, `cols-${n}`);
    const min = Number(rule[1].match(/repeat\(auto-fill, minmax\(min\(100%, max\((\d+)px,/)[1]);
    assert.ok(min >= thumb + 140, `cols-${n} minimum card width ${min}`);
  }
});
