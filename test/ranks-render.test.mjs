import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Ranks.jsx';
const game = { id: 'sample', ranks: { word: 'Star', plural: 'Stars', short: 'S', max: 4 } };
const rows = [
  { id: 'a', name: 'Aster', rank: 4, source: 'manual', text: 'Maxed', maxed: true },
  { id: 'b', name: 'Birch', rank: 3, source: 'build', text: 'Next S4 needs 1 copy', maxed: false },
  { id: 'c', name: 'Clover', rank: 0, source: 'manual', text: 'Next S1 needs 1 copy', maxed: false },
  { id: 'd', name: 'Dune', rank: null, source: null, text: 'Unknown', maxed: false },
];
const stats = { total: 7, zero: 1, some: 1, maxed: 1, unknown: 1 };
const near = [{ id: 'b', name: 'Birch', left: 1 }];
const show = (props = {}) => render(page, { game, rows, stats, near, canEdit: true, setRank() {}, ...props }, 'RankList');
const body = html => html.match(/<tbody>(.*?)<\/tbody>/s)[1];

test('ranks use the game words, roster table and shared progress and summary styles', async () => {
  const html = await show();
  for (const name of ['widget', 'w-head', 'w-note', 'roster-wrap', 'roster', 'roster-name', 'num', 'meter', 'chip', 'on', 'btn', 'small', 'big', 'label', 'kv-row']) {
    assert.ok(classes(html).has(name), name);
  }
  assert.match(html, /<table class="roster"/);
  assert.match(html, /Stars.*4 owned/);
  assert.match(html, /class="big">7<.*Stars owned/);
  assert.match(html, /S1 to S3/);
  assert.match(html, /Closest to max.*Copies left.*Birch.*1 to S4/);
  assert.match(html, /aria-pressed="true">All/);
  assert.doesNotMatch(html, /primary|chip down|\+/);
});

test('rank controls distinguish unknown, zero, build and max', async () => {
  const [max, build, zero, unknown] = body(await show()).split('</tr>');
  assert.match(max, /class="chip up">Maxed/);
  assert.match(max, /<button[^>]*disabled[^>]*>Raise/);
  assert.match(build, /S3.*Next S4 needs 1 copy/);
  assert.match(build, /width:75%/);
  assert.match(build, /From the character page/);
  assert.doesNotMatch(build, /<button/);
  assert.match(zero, /<button[^>]*disabled[^>]*>Lower/);
  assert.match(unknown, /class="chip">Unknown/);
  assert.match(unknown, /Set to S0/);
  assert.doesNotMatch(unknown, /Lower|Raise|meter/);
  assert.doesNotMatch(body(await show({ canEdit: false })), /<button/);
});

test('filters affect the list only and distinguish empty results from an empty roster', async () => {
  const copies = await show({ initialFilter: 'copies' });
  assert.match(body(copies), /Aster.*Birch/);
  assert.doesNotMatch(body(copies), /Clover|Dune/);
  assert.match(copies, /4 owned/);
  const zero = await show({ initialFilter: 'zero' });
  assert.match(body(zero), /Clover/);
  assert.doesNotMatch(body(zero), /Aster|Birch|Dune/);
  const none = await show({ rows: [rows[3]], stats: { total: 0, some: 0, zero: 0, maxed: 0, unknown: 1 }, near: [], initialFilter: 'copies' });
  assert.match(none, /class="empty".*Nothing here.*No character matches this filter\./);
  assert.doesNotMatch(none, /Closest to max|Open roster/);
  const empty = await show({ rows: [], near: [] });
  assert.match(empty, /class="empty".*No characters yet.*Mark the characters you own to track their copies\./);
  assert.match(empty, /href="#\/game\/sample\/characters(?:\/roster)?">Open roster/);
  assert.equal(empty.match(/class="btn"/g)?.length, 1);
});

test('the page isolates stored ranks and demo controls by game without a details module', async () => {
  const mod = { characters: rows.map(({ id, name }) => ({ id, name })) };
  const state = { owned: { sample: ['a', 'b'] }, ranks: { sample: { a: { rank: 2, src: 'manual', at: 1 } } }, ranksDemo: ['other'] };
  const pageFor = s => render(page, { game, mod, state: s, setRank() {} });
  const html = await pageFor(state);
  assert.match(body(html), /Aster.*Next S3 needs 1 copy.*Birch.*Set to S0/);
  assert.doesNotMatch(body(html), /Clover|Dune/);
  assert.doesNotMatch(body(await pageFor({ ...state, ranksDemo: ['sample'] })), /<button/);
  assert.doesNotMatch(body(await pageFor({ ...state, sampleOwned: ['sample'] })), /<button/);
});
