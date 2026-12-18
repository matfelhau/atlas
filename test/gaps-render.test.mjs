import test from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { matrix, biggestGaps } from '../src/gaps.js';
const roles = { list:[['d','Damage'],['s','Support']], of:id => id === 'u' ? [] : ['d'], builtLevel:80, source:'Prydwen role lists', updated:'2026-12-18' };
const elements = [['Ice','ice'],['Fire','fire']];
const chars = [{id:'a',element:'Ice'}, {id:'b',element:'Ice'}, {id:'u',element:'Ice'}, {id:'c',element:'Fire'}, {id:'t',element:null}];
function view(owned, builds = {}) {
  const m = matrix(chars, owned, builds, roles, elements);
  return render('../../src/pages/RosterGaps.jsx', { gameId:'sample', m, roles, elements, gaps:biggestGaps(m,roles,elements,[],{},1),
    nameOf:id => id, picked:{ role:'d', element:'Ice' } }, 'GapsView');
}
test('matrix has icon headings, chip states and linked groups', async () => {
  const html = await view(['a']);
  for (const c of ['kpis','big','label','widget','w-head','w-note','roster','roster-wrap','flat','chip','kv-row']) assert.ok(classes(html).has(c), c);
  for (const word of ['Ice','Fire']) {
    assert.ok(html.includes('title="' + word + '"'));
    assert.ok(!html.includes('>' + word + '</th>'));
  }
  assert.match(html,/chip strong on"[^>]*aria-pressed="true"/);
  assert.match(html,/None exist/);
  assert.match(html,/Level unknown/);
  assert.match(html,/No banner known\./);
  assert.match(html,/Role unknown: u\./);
  assert.match(html,/1 without an element not shown/);
  assert.match(html,/#\/game\/sample\/characters\/a/);
  assert.doesNotMatch(html,/primary|chip (up|down)|\+/);
  assert.match(await view(['a','c'],{a:{level:80},c:{level:80}}),/No gaps/);
});
test('empty roster has just one action', async () => {
  const html = await view([]);
  assert.match(html,/No characters yet.*Mark the characters you own.*#\/game\/sample\/characters\/roster.*Open characters/);
  assert.equal(html.match(/class="btn"/g).length,1);
  assert.doesNotMatch(html,/<table|primary/);
});

test('failed gap detail loads stop loading and keep coverage unknown', async () => {
  const { loadGapDetails } = await import('../src/pages/RosterGaps.jsx');
  const viewState = details => render('../../src/pages/RosterGaps.jsx', { details }, 'DetailsState');
  assert.match(await viewState(undefined), /Loading/);
  for (const loadDetails of [async () => { throw new Error('offline'); }, () => { throw new Error('missing'); }, async () => undefined]) {
    const details = await loadGapDetails({ loadDetails });
    const html = await viewState(details);
    assert.match(html, /Coverage unknown.*Could not load character details/);
    assert.doesNotMatch(html, /Loading|No gaps/);
  }
  const data = { characters: {} };
  assert.equal(await loadGapDetails({ loadDetails: async () => data }), data);
});

test('no known role cells leave coverage unknown and retain the character names', async () => {
  const m = matrix([chars[2]], ['u'], { u: { level: 90 } }, roles, elements);
  const html = await render('../../src/pages/RosterGaps.jsx', { gameId:'sample', m, roles, elements,
    gaps:biggestGaps(m,roles,elements,[],{},1), nameOf:id => id }, 'GapsView');
  assert.match(html,/Coverage unknown/);
  assert.match(html,/Role unknown: u\./);
  assert.doesNotMatch(html,/No gaps|Every element and role has a built character|0 of 0/);
});

test('HP-only scan has unknown level in the cell and suggestion, behind a real level 1', async () => {
  const { default: Scanner } = await import('../electron/scanner.cjs');
  const { buildsByChar } = await import('../src/roster.js');
  const ayaka = { id: 'kamisato-ayaka', name: 'Ayaka', element: 'Ice' };
  const other = { id: 'other', name: 'Zed', element: 'Ice' };
  const details = { [ayaka.id]: { enka: 10000002 }, other: { enka: 42 } };
  const roster = [ayaka, other];
  const merged = Scanner.mergeBuilds({}, {
    [ayaka.id]: { enka: 10000002, stats: { hp: 1234 } },
    other: { enka: 42, level: 1 },
  });
  const byId = buildsByChar(roster, { chars: merged }, c => details[c.id]);
  assert.equal(byId[ayaka.id].level, 1);
  assert.equal(byId[ayaka.id].cover.attributes, false);
  const m = matrix(roster, [ayaka.id], byId, roles, elements);
  const gaps = biggestGaps(m, roles, elements, [], {}, 1);
  const html = await render('../../src/pages/RosterGaps.jsx', {
    gameId: 'sample', m, roles, elements, gaps, nameOf: id => m.byId[id].name,
  }, 'GapsView');
  assert.match(html, /Ayaka<\/a> is owned\. Level unknown\./);
  assert.match(html, /Ayaka<\/a><span class="muted">Level unknown<\/span>/);
  assert.doesNotMatch(html, /level 1\b/i);
  assert.deepEqual(m.cells.d.Ice.unread, [ayaka.id]);
  const both = matrix(roster, [ayaka.id, other.id], byId, roles, elements);
  assert.deepEqual(biggestGaps(both, roles, elements, [], {}, 1)[0].fill, { kind: 'owned', id: other.id, level: 1 });
});

test('manual and legacy level 1 and a known base level remain readable', async () => {
  const { default: Scanner } = await import('../electron/scanner.cjs');
  const manual = Scanner.mergeBuilds({}, { a: { enka: 1, manual: { level: 1 } } })[1];
  const base = Scanner.mergeBuilds({ 1: { level: 80 } }, { a: { enka: 1, stats: { hp: 500 } } })[1];
  for (const build of [manual, { level: 1 }, { level: 1, cover: {} }, base]) {
    const m = matrix(chars, ['a'], { a: build }, roles, elements);
    assert.equal(m.byId.a.level, build.level);
    assert.equal(m.byId.a.kind, build.level === 80 ? 'built' : 'owned');
  }
});
