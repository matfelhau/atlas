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
  const { default: Scanner } = await import('../electron/scan/genshin.cjs');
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
  const { default: Scanner } = await import('../electron/scan/genshin.cjs');
  const manual = Scanner.mergeBuilds({}, { a: { enka: 1, manual: { level: 1 } } })[1];
  const base = Scanner.mergeBuilds({ 1: { level: 80 } }, { a: { enka: 1, stats: { hp: 500 } } })[1];
  for (const build of [manual, { level: 1 }, { level: 1, cover: {} }, base]) {
    const m = matrix(chars, ['a'], { a: build }, roles, elements);
    assert.equal(m.byId.a.level, build.level);
    assert.equal(m.byId.a.kind, build.level === 80 ? 'built' : 'owned');
  }
});

test('reopening Gaps retries a failed Genshin details import and shares pending and successful loads', async t => {
  const { registerHooks } = await import('node:module');
  const { loadGapDetails } = await import('../src/pages/RosterGaps.jsx');
  const mod = await import('../src/games/genshin.js');
  let attempts = 0;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== '../data/genshin-details.json') return next(specifier, context);
      if (++attempts === 1) throw new Error('temporary load failure');
      return { shortCircuit: true, url: 'data:text/javascript,export default { characters: { sample: {} } }' };
    },
  });
  t.after(() => hooks.deregister());

  const first = mod.loadDetails();
  assert.equal(mod.loadDetails(), first);
  assert.equal(await loadGapDetails(mod), null);
  await assert.rejects(first, /temporary load failure/);
  const retry = mod.loadDetails();
  assert.equal(mod.loadDetails(), retry);
  assert.deepEqual(await loadGapDetails(mod), { characters: { sample: {} } });
  assert.equal(mod.loadDetails(), retry);
  assert.equal(attempts, 2);
});

for (const mainOwned of [false, true]) {
  test('M23 puts the usual roles note first ' + (mainOwned ? 'without gaps' : 'with a Main DPS gap'), async () => {
    const list = [['main-dps', 'Main DPS'], ['sub-dps', 'Sub DPS'], ['support', 'Support']];
    const config = { ...roles, list, of: id => [id] };
    const roster = list.map(([id, name]) => ({ id, name, element: 'Ice' }));
    const owned = mainOwned ? roster.map(c => c.id) : ['sub-dps', 'support'];
    const builds = Object.fromEntries(owned.map(id => [id, { level: 80 }]));
    const m = matrix(roster, owned, builds, config, elements);
    const html = await render('../../src/pages/RosterGaps.jsx', {
      gameId: 'sample', m, roles: config, elements,
      gaps: biggestGaps(m, config, elements, [], {}, 1), nameOf: id => m.byId[id].name,
    }, 'GapsView');
    assert.match(html, /aria-label="Ice sub dps, 1">1<\/button>/);
    assert.match(html, /aria-label="Ice support, 1">1<\/button>/);
    if (mainOwned) assert.match(html, /No gaps/);
    else {
      assert.match(html, /aria-label="Ice main dps, Gap">Gap<\/button>/);
      assert.match(html, /None exist/);
    }
    assert.match(html, /<\/table><\/div><div[^>]*><div>Shows usual roles, not team combinations\.<\/div><div>Roles from /);
  });
}
