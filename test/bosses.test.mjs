import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanBosses, bossRows, bossTeam, bannerFits, bossModel, dateText, NO_WEAKNESS, NO_HALF_ELEMENT, TOO_FEW } from '../src/bosses.js';

const EL = ['Pyro', 'Hydro', 'Electro'];
const src = 'https://wiki.hoyolab.com/x';

test('cleanBosses keeps a valid entry and drops the broken ones', () => {
  const ok = { id: 'a', name: ' Azhdaha ', kind: 'world', elements: ['Hydro'], avoid: ['Pyro'], source: src };
  assert.deepEqual(cleanBosses([ok], EL), [{ id: 'a', name: 'Azhdaha', kind: 'world', elements: ['Hydro'], avoid: ['Pyro'], source: src }]);
  const bad = [{ ...ok, id: '' }, { ...ok, id: 'b', name: '' }, { ...ok, id: 'c', kind: 'raid' }, ok, { ...ok, name: 'Dup' }, null, 7];
  assert.equal(cleanBosses(bad, EL).length, 1);
  assert.deepEqual(cleanBosses({}, EL), []);
  assert.deepEqual(cleanBosses(undefined, EL), []);
});

test('cleanBosses removes unknown elements and keeps a shared element only in elements', () => {
  const [b] = cleanBosses([{ id: 'a', name: 'A', kind: 'weekly', elements: ['Pyro', 'Wind', 'Pyro'], avoid: ['Pyro', 'Hydro', 'Nope'], source: src }], EL);
  assert.deepEqual(b.elements, ['Pyro']);
  assert.deepEqual(b.avoid, ['Hydro']);
  const [n] = cleanBosses([{ id: 'a', name: 'A', kind: 'weekly', elements: ['Nope'] }], EL);
  assert.equal('elements' in n, false);
  assert.equal('avoid' in n, false);
});

const weekly = [{ id: 'w1', name: 'Andrius' }, { id: 'w2', name: 'Azhdaha' }];
const half = (extra) => ({ slot: 'abyssA', title: 'First half', enemies: [{ name: 'Zed', boss: true }, { name: 'Guard', boss: false }, { name: 'Ana', boss: true }], elements: ['Pyro'], suggestion: ['a', 'b', 'c', 'd'], ...extra });
const modes = [{ mode: 'Spiral Abyss', picked: {}, halves: [half(), half({ slot: 'abyssB', title: 'Second half', enemies: [{ name: 'Ana', boss: true }] })] }, { mode: 'Imaginarium Theater', picked: null, halves: [half()] }];

test('bossRows: weekly alone, advice by id, unknown weekly id adds no row', () => {
  const r = bossRows(weekly, [], []);
  assert.deepEqual(r.map((x) => [x.key, x.kind, x.where, x.elements, x.avoid, x.team]), [['weekly:w1', 'weekly', '', [], [], undefined], ['weekly:w2', 'weekly', '', [], [], undefined]]);
  const list = [{ id: 'w2', name: 'X', kind: 'weekly', elements: ['Hydro'], avoid: ['Pyro'] }, { id: 'gone', name: 'Gone', kind: 'weekly', elements: ['Pyro'] }];
  const r2 = bossRows(weekly, list, []);
  assert.equal(r2.length, 2);
  assert.deepEqual(r2[1].elements, ['Hydro']);
  assert.deepEqual(r2[1].avoid, ['Pyro']);
  assert.equal(r2[1].name, 'Azhdaha');
  assert.deepEqual(bossRows(null, null, null), []);
});

test('bossRows: world bosses by name, endgame bosses per half, order weekly world endgame', () => {
  const list = [{ id: 'z', name: 'Zeta', kind: 'world' }, { id: 'b', name: 'Beta', kind: 'world', elements: ['Pyro'] }];
  const r = bossRows(weekly, list, modes);
  assert.deepEqual(r.map((x) => x.kind), ['weekly', 'weekly', 'world', 'world', 'endgame', 'endgame', 'endgame']);
  assert.deepEqual(r.filter((x) => x.kind === 'world').map((x) => x.name), ['Beta', 'Zeta']);
  const eg = r.filter((x) => x.kind === 'endgame');
  assert.deepEqual(eg.map((x) => [x.name, x.where]), [['Ana', 'Spiral Abyss · First half'], ['Zed', 'Spiral Abyss · First half'], ['Ana', 'Spiral Abyss · Second half']]);
  assert.equal(new Set(r.map((x) => x.key)).size, r.length, 'a boss in two halves gets two keys');
  assert.deepEqual(eg[0].team, ['a', 'b', 'c', 'd']);
  assert.deepEqual(eg[0].elements, ['Pyro']);
  assert.equal(eg.some((x) => x.name === 'Guard'), false, 'non-boss enemies are no rows');
  assert.equal(r.some((x) => x.where.startsWith('Imaginarium')), false, 'picked: null gives none');
});

const chars = Object.fromEntries([['a', 'Pyro', 5], ['b', 'Pyro', 4], ['c', 'Hydro', 5], ['d', 'Hydro', 4], ['e', 'Electro', 5], ['x', 'Hydro', 5], ['y', 'Hydro', 4], ['z', 'Pyro', 5]].map(([id, element, rarity]) => [id, { name: `Char ${id}`, element, rarity }]));
const ctx = { owned: new Set(['a', 'b', 'c', 'd', 'e']), chars, rows: {} };

test('bossTeam reasons and teams', () => {
  assert.deepEqual(bossTeam({ kind: 'weekly', elements: [], avoid: [] }, ctx), { team: null, reason: NO_WEAKNESS });
  assert.deepEqual(bossTeam({ kind: 'world' }, ctx), { team: null, reason: NO_WEAKNESS });
  assert.deepEqual(bossTeam({ kind: 'endgame', elements: [], avoid: [], team: ['a', 'b', 'c', 'd'] }, ctx), { team: null, reason: NO_HALF_ELEMENT });
  assert.deepEqual(bossTeam({ kind: 'endgame', elements: ['Pyro'], avoid: [], team: ['e', 'd', 'c', 'b'] }, ctx), { team: ['e', 'd', 'c', 'b'], match: true });
  assert.deepEqual(bossTeam({ kind: 'endgame', elements: ['Pyro'], avoid: [], team: null }, ctx), { team: null, reason: TOO_FEW });
  assert.deepEqual(bossTeam({ kind: 'weekly', elements: ['Pyro'], avoid: [] }, ctx), { team: ['a', 'b', 'c', 'e'], match: true });
  assert.deepEqual(bossTeam({ kind: 'weekly', elements: ['Pyro'], avoid: [] }, { ...ctx, owned: new Set(['a', 'b', 'c']) }), { team: null, reason: TOO_FEW });
  const only = bossTeam({ kind: 'world', elements: [], avoid: ['Electro'] }, ctx);
  assert.equal(only.team.length, 4);
  assert.equal(only.team.includes('e'), false);
  assert.deepEqual(bossTeam({ kind: 'world', elements: [], avoid: ['Hydro'] }, ctx), { team: null, reason: TOO_FEW }, 'avoid can leave fewer than four');
});

test('bossTeam sets match false for a fallback team with no owned character of a named element', () => {
  const own = { ...ctx, owned: new Set(['a', 'b', 'c', 'd']) };
  assert.deepEqual(bossTeam({ kind: 'weekly', elements: ['Electro'], avoid: [] }, own), { team: ['a', 'c', 'b', 'd'], match: false });
  assert.deepEqual(bossTeam({ kind: 'endgame', elements: ['Electro'], avoid: [], team: ['a', 'b', 'c', 'd'] }, own), { team: ['a', 'b', 'c', 'd'], match: false });
  assert.equal(bossTeam({ kind: 'weekly', elements: ['Electro', 'Hydro'], avoid: [] }, own).match, true, 'any listed element counts');
  assert.equal(bossTeam({ kind: 'weekly', elements: ['Pyro'], avoid: [] }, ctx).match, true, 'one owned Pyro');
  assert.equal(bossTeam({ kind: 'world', elements: [], avoid: ['Electro'] }, own).match, true, 'no elements, nothing to miss');
  assert.equal('match' in bossTeam({ kind: 'weekly' }, own), false, 'absent on a No suggestion row');
});

const NOW = Date.UTC(2026, 11, 19, 12);
const D = 86_400_000;
const bn = (featured, start, end, extra) => ({ featured, featuredRare: [], start, end, version: '1', ...extra });
const banners = [bn(['x'], NOW + 10 * D, NOW + 20 * D), bn(['y'], NOW - D, NOW + 5 * D), bn(['z'], NOW - 30 * D, NOW - 10 * D), bn(['a'], NOW - D, NOW + D)];

test('bannerFits: empty cases and filters', () => {
  const row = { elements: ['Hydro'] };
  assert.deepEqual(bannerFits({ elements: [] }, ctx, banners, NOW), []);
  assert.deepEqual(bannerFits(row, ctx, [], NOW), []);
  assert.deepEqual(bannerFits(row, ctx, undefined, NOW), []);
  assert.deepEqual(bannerFits({ elements: ['Pyro'] }, ctx, banners, NOW), [], 'owned a, past z');
  assert.deepEqual(bannerFits({ elements: ['Electro'] }, ctx, banners, NOW), [], 'no banner');
  assert.deepEqual(bannerFits(row, { ...ctx, chars: Object.fromEntries(Object.entries(chars).filter(([id]) => id !== 'x')) }, banners, NOW).map((f) => f.id), ['y'], 'unknown character left out');
});

test('bannerFits: now before next, earlier date first, rarity, name, limit', () => {
  assert.deepEqual(bannerFits({ elements: ['Hydro'] }, ctx, banners, NOW), [{ id: 'y', kind: 'now', at: NOW + 5 * D }, { id: 'x', kind: 'next', at: NOW + 10 * D }]);
  const many = [
    bn(['p'], NOW + 3 * D, NOW + 9 * D), bn(['q'], NOW + 1 * D, NOW + 9 * D), bn(['r'], NOW + 1 * D, NOW + 9 * D), bn(['s'], NOW + 1 * D, NOW + 9 * D), bn(['m'], NOW - D, NOW + 2 * D),
  ];
  const big = { ...ctx, chars: { ...chars, ...Object.fromEntries([['p', 4], ['q', 4], ['r', 5], ['s', 5], ['m', 4]].map(([id, rarity]) => [id, { name: `Name ${id}`, element: 'Hydro', rarity }])) } };
  assert.deepEqual(bannerFits({ elements: ['Hydro'] }, big, many, NOW, 10).map((f) => f.id), ['m', 'r', 's', 'q', 'p']);
  assert.equal(bannerFits({ elements: ['Hydro'] }, big, many, NOW).length, 3);
});

test('dateText is a fixed date', () => assert.match(dateText(NOW), /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}$/));

// Codex finding: an element the game does not have ("Imaginary") must never produce a team.
test('unknown elements: bossRows drops them so no team is suggested and the row has no advice', () => {
  const known = ['Pyro', 'Hydro'];
  const unknownOnly = bossRows(weekly, [{ id: 'w1', kind: 'weekly', elements: ['Imaginary'], avoid: ['Quantum'] }], [], known);
  assert.deepEqual(unknownOnly[0].elements, []);
  assert.deepEqual(unknownOnly[0].avoid, []);
  const ctx = { owned: new Set(['a', 'b', 'c', 'd']), chars: Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => [id, { name: id, element: 'Pyro', rarity: 5 }])), rows: {} };
  assert.deepEqual(bossTeam(unknownOnly[0], ctx), { team: null, reason: NO_WEAKNESS });
  const eg = bossRows([], [], [{ mode: 'Spiral Abyss', picked: {}, halves: [half({ elements: ['Imaginary'] })] }], known);
  assert.deepEqual(bossTeam(eg[0], ctx), { team: null, reason: NO_HALF_ELEMENT });
  const mixed = bossRows([], [], [{ mode: 'Spiral Abyss', picked: {}, halves: [half({ elements: ['Imaginary', 'Pyro'] })] }], known);
  assert.deepEqual(mixed[0].elements, ['Pyro']);
});

test('bossTeam rejects a raw unknown element when given the known list', () => {
  const ctx = { owned: new Set(['a', 'b', 'c', 'd']), chars: Object.fromEntries(['a', 'b', 'c', 'd'].map((id) => [id, { name: id, element: 'Pyro', rarity: 5 }])), rows: {} };
  const r = { kind: 'weekly', elements: ['Imaginary'], avoid: [] };
  assert.deepEqual(bossTeam(r, ctx, ['Pyro']), { team: null, reason: NO_WEAKNESS });
});

test('bossModel: same props, injected clock, banner status goes next, now, past', async () => {
  const { render } = await import('./helpers/render.mjs');
  const start = new Date(2026, 11, 19, 12).getTime();
  const end = new Date(2026, 11, 19, 13).getTime();
  const props = {
    game: { id: 'g', weeklyBosses: { bosses: [] } }, details: {}, teams: undefined, ctx, known: ['Pyro', 'Hydro'], banners: [bn(['x'], start, end)],
    mod: { endgame: { modes: [], cycles: [] }, bosses: { list: [{ kind: 'world', id: 'w1', name: 'Boss', elements: ['Hydro'] }] } },
  };
  const kindAt = (now) => bossModel({ ...props, now }).fits['world:w1'][0]?.kind ?? 'past';
  assert.deepEqual([start - 1, start, end].map(kindAt), ['next', 'now', 'past']);
  const view = (now) => {
    const m = bossModel({ ...props, now });
    return render('../../src/pages/BossTeams.jsx', {
      rows: m.rows, filter: 'world', setFilter() {}, kinds: [{ id: 'world', label: 'World bosses' }], show: true, setShow() {},
      fits: m.fits, chars, shares: {}, onWish() {}, wish: [],
    }, 'BossTeamsView');
  };
  assert.match(await view(start - 1), /Next banner/);
  assert.match(await view(start), /On banner now/);
  assert.doesNotMatch(await view(end), /Next banner|On banner now/);
});
