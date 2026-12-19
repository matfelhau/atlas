// Render-test for RosterTable: ukjent Lv. og konstellasjon vises som "—", lest C0 vises som C0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { rosterRows } from '../src/roster.js';

const chars = [{ id: 'a', name: 'Unread' }, { id: 'b', name: 'Read' }];
const builds = {
  a: { level: 1, cons: 0, relics: [], cover: { attributes: false, cons: false } },
  b: { level: 80, cons: 0, relics: [], cover: { attributes: true, cons: true } },
};

test('unread level and cons render as dashes, read C0 renders as C0', async () => {
  const rows = rosterRows(chars, builds, { enkaOf: (c) => c.id });
  const html = await render('../../src/RosterTable.jsx', { gameId: 'g', mod: {}, rows, icon: new Map(), sort: { by: 'cv', dir: 'desc' }, click() {} }, 'RosterView');
  const [unread, read] = html.split('<tr').slice(2).map((r) => [...r.matchAll(/<td class="num">([^<]*)<\/td>/g)].map((m) => m[1]));
  assert.deepEqual(unread.slice(0, 2), ['—', '—']);
  assert.deepEqual(read.slice(0, 2), ['80', 'C0']);
  assert.equal(html.includes('Cnull'), false);
});
