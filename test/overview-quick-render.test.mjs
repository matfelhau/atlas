import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';

const characters = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, name: 'Hero ' + id, icon: id + '.png' }));
const mod = { characters, loadDetails() { throw new Error('Shortcuts need no detail fetch'); } };
const props = {
  gameId: 'fixture', mod, owned: characters.map(c => c.id),
  pins: { pinned: [{ game: 'other', id: 'd' }, { game: 'fixture', id: 'e' }, { game: 'fixture', id: 'f' }] },
};
const quick = changes => render('../../src/pages/Overview.jsx', { ...props, ...changes }, 'QuickAccess');
const links = html => [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m => m[1]);
const roster = '#/game/fixture/characters/roster';

test('only Rich Now with roster support shows shortcuts', async () => {
  const page = (mode, view = 'now', feats = ['characters']) => render('../../src/pages/Overview.jsx', {
    game: { id: 'fixture', genre: 'gacha' }, mod, feats, view, list: [], owned: props.owned, menu: [],
    state: { settings: { overviewMode: { fixture: mode } }, pins: props.pins },
  });
  const rich = await page('rich');
  assert.match(rich, /class="ov-quick".*Quick access/);
  assert.equal(links(rich)[0], '#/game/fixture/characters/e');
  assert.doesNotMatch(await page('compact'), /Quick access/);
  assert.doesNotMatch(await page('rich', 'week'), /Quick access/);
  assert.doesNotMatch(await page('rich', 'now', []), /Quick access/);
});

test('Quick access links to owned characters by name, ignoring pins from another game', async () => {
  const html = await quick({});
  assert.match(html, /class="w-title">Quick access</);
  assert.deepEqual(links(html), ['e', 'f', 'a', 'b'].map(id => '#/game/fixture/characters/' + id).concat(roster));
  for (const id of ['e', 'f', 'a', 'b']) assert.ok(html.includes('aria-label="Hero ' + id + '"'));
  assert.match(html, /<a [^>]*class="btn small"[^>]*>Characters<\/a>/);
  assert.doesNotMatch(html, /primary|<button/);
});

test('short rosters have no placeholders and roster-only games never link to details', async () => {
  const html = await quick({ owned: ['c', 'a'] });
  assert.deepEqual(links(html), ['#/game/fixture/characters/a', '#/game/fixture/characters/c', roster]);
  assert.equal(html.match(/<img\b/g)?.length, 2);
  assert.doesNotMatch(html, /placeholder|class="ph"/);
  for (const changes of [{ owned: [] }, { mod: { characters } }]) {
    const only = await quick(changes);
    assert.deepEqual(links(only), [roster]);
    assert.doesNotMatch(only, /<img\b|placeholder|class="ph"/);
  }
  assert.equal(await quick({ mod: null }), '');
});

// Spec 241
test('the mode selector marks the saved mode of this game', async () => {
  const draw = (overviewMode) => render('../../src/pages/Overview.jsx', { gameId: 'fixture', state: { settings: { overviewMode } } }, 'OverviewMode');
  assert.match(await draw({ fixture: 'compact' }), /aria-pressed="true">Compact<.*aria-pressed="false">Rich</);
  assert.match(await draw({ fixture: 'rich', other: 'compact' }), /aria-pressed="false">Compact<.*aria-pressed="true">Rich</);
});

test('key numbers are one row, with a rest chip and nothing at all without numbers', async () => {
  const draw = (keys) => render('../../src/pages/Overview.jsx', { keys }, 'KeyNumbers');
  const html = await draw([{ key: 'a', label: 'Characters', value: '13' }, { key: 'b', label: 'Daily streak', value: '4 days', rest: true }]);
  assert.equal((html.match(/class="statbar kpis/g) || []).length, 1);
  assert.equal((html.match(/class="stat"/g) || []).length, 2);
  assert.ok(html.includes('Rest day today'));
  assert.ok(!html.includes('widget'));
  assert.equal(await draw([]), '');
});
