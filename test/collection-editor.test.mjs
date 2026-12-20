import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { getMonthChoice, shiftYear } from '../src/monthChoice.js';
import { cleanValues, HOWS } from '../src/collection.js';

test('open editor QA catches clipped labels and controls outside the viewport', async () => {
  const { checkEditorBounds } = await import('../scripts/qa/collection.mjs');
  const button = { textContent: 'September 2026', scrollWidth: 120, clientWidth: 120,
    getBoundingClientRect: () => ({ left: 780, right: 900 }) };
  const root = { querySelectorAll: () => [button] };
  assert.deepEqual(checkEditorBounds(root, 900), []);
  assert.deepEqual(checkEditorBounds(root, 880), ['September 2026']);
  button.scrollWidth++;
  assert.deepEqual(checkEditorBounds(root, 900), ['September 2026']);
});

test('no date has a quiet dash and an accessible edit action, no characters stays empty', async () => {
  const { default: games } = await import('../electron/games/index.cjs');
  const { gameModule } = await import('../src/games/index.js');
  const game = games.find(g => g.id === 'genshin');
  const page = owned => render('../../src/pages/Collection.jsx', { gameId: game.id, state: {
    games: [game], demo: false, owned: { genshin: owned },
  } });
  assert.match(await page([]), /No owned characters yet/);
  const html = await page([gameModule('genshin').characters[0].id]);
  assert.match(html, /role="img" aria-label="Unknown date">—/);
  assert.doesNotMatch(html, />Unknown date</);
  assert.match(html, />Set date</);
});

test('month values stay compatible with saved collections across years', () => {
  assert.equal(getMonthChoice(2025, 0), '2025-01');
  assert.equal(getMonthChoice(2026, 11), '2026-12');
  assert.equal(shiftYear(2025, 1), 2026);
  assert.equal(shiftYear(1, -1), 1);
  assert.equal(shiftYear(9999, 1), 9999);
  assert.equal(getMonthChoice(2026, 12), '');
  assert.deepEqual(cleanValues({date: getMonthChoice(2026, 0), how: 'lost'}), {date:'2026-01',how:'lost'});
});

const editor = manual => render('../../src/CollectionEditor.jsx', {name:'Anastasya', manual, estimate:'2025-01'});
test('the timeline and picker agree on four-digit years below 0100', async () => {
  const { default: games } = await import('../electron/games/index.cjs');
  const { gameModule } = await import('../src/games/index.js');
  const game = games.find(g => g.id === 'genshin');
  const id = gameModule('genshin').characters[0].id;
  const html = await render('../../src/pages/Collection.jsx', { gameId: game.id, state: {
    games: [game], owned: { genshin: [id] }, obtained: { genshin: { [id]: { date: '0099-12' } } }
  } });
  for (const markup of [html, await editor({ date: '0099-12' })]) {
    assert.match(markup, /December 99</);
    assert.doesNotMatch(markup, /December 1999/);
  }
});
test('editor shows whole month, selected method and all options without native popups', async () => {
  const html = await editor({ date:'2026-12', how:'banner' });
  assert.doesNotMatch(html, /<select|type="month"/);
  assert.match(html, /December 2026/);
  assert.match(html, /Anastasya/);
  for (const [,label] of HOWS) assert.ok(html.includes(label));
  for (const text of ['Previous year','Next year','Save','Cancel','Reset','This month']) assert.ok(html.includes(text));
  assert.equal(html.match(/aria-pressed="true"/g).length, 2);
  assert.match(html, /aria-pressed="true"[^>]*>Dec<\/button>/);
  assert.match(html, /aria-pressed="true"[^>]*>Banner<\/button>/);
});
test('estimated dates stay automatic until a month is chosen', async () => {
  const html = await editor({});
  assert.match(html, /January 2025/);
  assert.match(html, /Estimated/);
  assert.doesNotMatch(html, /aria-pressed="true"[^>]*>Jan<\/button>/);
  assert.equal(html.match(/aria-pressed="true"[^>]*>Auto<\/button>/g).length, 2);
});
