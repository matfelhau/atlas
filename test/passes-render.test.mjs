import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import games from '../electron/games/index.cjs';
import demo from '../electron/demo.cjs';
const now = Date.UTC(2026,11,18,12);
const view = (props = {}) => render('../../src/pages/Home.jsx', { games, now, data: {}, ...props }, 'PassesWidget');

test('pass controls are neutral and only a collected reward has a chip', async () => {
  const html = await view({ data: demo.passes(now) });
  for (const c of ['widget','w-head','w-note','set-row','btn','small','ghost','text-btn']) assert.ok(classes(html).has(c), c);
  for (const s of ['Marked in Atlas','12 days left. Last day 29 Dec.', '2 days left.', 'Not tracked.', 'Mark collected','Undo','Stop tracking','Set days left']) assert.ok(html.includes(s), s);
  assert.equal(html.match(/class="chip up">Collected today/g)?.length, 1);
  assert.doesNotMatch(html, /chip down|btn primary|renew|buy|expir|lost|missed|shop/i);
  assert.match(html, /New day \d\d:\d\d/);
  assert.match(await view({ data: { genshin: { welkin: { last: '2026-12-18' } } } }), /Last day today\./);
});

test('empty, untracked, ended and inline editor states', async () => {
  const empty = await view({ games: [] });
  assert.match(empty, /class="empty".*No monthly passes for your games.*Games with a monthly pass show up here/);
  assert.doesNotMatch(empty, /<button/);
  const none = await view();
  assert.equal(none, await view({ data: { genshin: { welkin: { last: '2026-12-17' } } } }));
  assert.equal(none.match(/Set days left/g).length, 3);
  assert.doesNotMatch(none, /Undo|Stop tracking|Mark collected/);
  const form = await view({ editing: 'genshin:welkin' });
  for (const s of ['Days left, counting today','type="number"','min="0"','max="400"','Save']) assert.ok(form.includes(s), s);
});

test('sample pass days require explicit input while personal days remain editable', async () => {
  const props = { data: demo.passes(now), editing: 'genshin:welkin' };
  const sample = await view({ ...props, passesDemo: ['genshin', 'hsr'] });
  assert.match(sample, /<input[^>]*required=""[^>]*name="left"[^>]*value=""/);
  assert.match(await view(props), /<input[^>]*name="left"[^>]*value="12"/);
});
