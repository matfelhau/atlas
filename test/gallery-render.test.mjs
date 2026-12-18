import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const view = props => render('../../src/pages/Gallery.jsx', props, 'GalleryView');
const at = new Date(2026, 11, 17, 9, 10).getTime();
const file = { key: 'a', name: 'a.jpg', at, thumb: 'data:image/jpeg;base64,AA==' };

test('empty gallery offers one folder picker, filter empty state is distinct', async () => {
  const empty = await view({});
  assert.match(empty, /No screenshots yet/);
  assert.equal(empty.match(/Add folder/g).length, 1);
  const none = await view({ files: [file], tab: 'pulls', folders: [{ path: '/bad', found: false }] });
  assert.match(none, /Nothing in this tab/);
  assert.match(none, /class="chip down">Folder not found/);
});

test('group, inspect and tag real images with shared controls', async () => {
  const html = await view({ gameId: 'g', files: [file, { ...file, at: at + 2, key: 'b', auto: true, kind: 'pull' }],
    sessions: [{ start: at, end: at + 1, game: 'g' }], selected: file.key, log: [{ date: '2026-12-17', name: 'Furina' }] });
  for (const text of ['Thu 17 Dec', 'Session 09:10 to 09:10 · 1 screenshot', 'Outside a session · 1 screenshot', 'Automatic', 'Open image', 'Show in folder', '5★ Furina logged this day.', 'Scenery'])
    assert.ok(html.includes(text), text);
  for (const cls of ['tabs', 'widget', 'w-head', 'w-note', 'kv-row', 'chip', 'btn small', 'btn ghost small', 'tile-btn'])
    assert.ok(html.includes('class="' + cls + '"'), cls);
  assert.doesNotMatch(html, /btn primary|gallery-tile/);
});

test('demo tiles are marked, read only and paginated at 60', async () => {
  const files = Array.from({ length: 61 }, (_, n) => ({ ...file, key: String(n), demo: true }));
  const html = await view({ files, selected: '0' });
  assert.equal(html.match(/class="tile-btn"/g).length, 60);
  assert.equal(html.match(/>Demo</g).length, 60);
  assert.match(html, /class="btn block">Show more/);
  assert.doesNotMatch(html, /Open image|Show in folder|Scenery/);
});
