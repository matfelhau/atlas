import test from 'node:test';
import assert from 'node:assert/strict';
import { focusProblem, profile, sunday } from '../scripts/qa/today-focus.mjs';
import { todayList } from '../src/home.js';
import games from '../electron/games/index.cjs';
import { migrate } from '../electron/migrate.cjs';
import { render } from './helpers/render.mjs';

test('Today focus fixture has both keyboard stops after migration', async () => {
  const state = { ...migrate(profile), games };
  const data = todayList(state, {}, sunday);
  const html = await render('../../src/TodayList.jsx', { data, on: {} }, 'TodayListView');
  assert.match(html, /<input type="checkbox"[^>]*\/><span>Simulated Universe<\/span>/);
  assert.match(html, /<b>Weekly bosses<\/b><span[^>]*>[^<]+<\/span><\/div><button class="btn small">Done<\/button>/);
});

test('focus must survive resize and fully clear the title bar and scroll boundaries', () => {
  const rect = (top, bottom) => ({ top, bottom, left: 100, right: 200 });
  const check = (top, bottom, focused = true, main = rect(0, 592)) =>
    focusProblem({ focused, control: rect(top, bottom), main, titleBottom: 40, width: 900, height: 620 });
  assert.equal(check(40, 592), null);
  assert.match(check(39, 60), /40/);
  assert.match(check(570, 593), /592/);
  assert.match(check(640, 662), /592/);
  assert.match(check(42, 53, false), /focus/i);
  assert.match(check(44, 60, true, rect(50, 710)), /50/);
  assert.match(check(601, 623, true, rect(0, 710)), /620/);
  assert.ok(check(70, 70));
  assert.ok(check(70, 90, true, { ...rect(0, 592), right: 199 }));
});
