import test from 'node:test';
import assert from 'node:assert/strict';
import { status, matrix, gapKpis, fillFor, fillText, biggestGaps, firstCell } from '../src/gaps.js';

const roles = { list: [['d', 'Damage'], ['s', 'Support']], builtLevel: 80, of: id => ({ a:['d','s'], b:['d'], c:['s'], x:['d'], y:['s'], z:['s'] })[id] || [] };
const elements = [['Fire'], ['Ice'], ['Wind']];
const chars = ['a','b','c','x','y','z','unknown','traveler'].map((id,i) => ({ id, name: id, element: i === 7 ? null : i < 3 ? 'Fire' : i === 5 ? 'Wind' : 'Ice' }));
const owned = ['a','b','c','x','y'];
const builds = { a:{level:80}, b:{level:90}, c:{level:79}, x:{level:60} };
const m = matrix(chars, owned, builds, roles, elements);
const banner = (id,start,end) => ({ featured:[id], featuredRare:[], start, end, version:'1' });
const banners = [banner('b', 1, 12), banner('a', 1, 11), banner('z', 13, 22), banner('x', 12, 21)];
const last = { c:{end:8,version:'0'}, y:{end:7} };

test('ownership and level threshold, dual roles, exact counts and excluded characters', () => {
  assert.deepEqual(chars.slice(0,6).map(c => status(c, owned, builds, 80)), ['built','built','owned','owned','unread','missing']);
  assert.deepEqual(m.cells.d.Fire.built, ['a','b']);
  assert.deepEqual(m.cells.s.Fire.built, ['a']);
  assert.equal(m.cells.d.Wind.state, 'none');
  assert.equal(m.cells.s.Wind.state, 'gap');
  assert.deepEqual(m.unknownRole, ['unknown']);
  assert.equal(m.noElement, 1);
  assert.deepEqual(gapKpis(m), { built:2, gaps:3, filled:2, cells:5 });
});

test('owned beats banners, highest level then name, unread last', () => {
  const options = matrix(chars, ['c','x','y'], builds, roles, elements);
  for (const [ids, expected] of [[['y','x','c','a'], 'c'], [['y','x','c'], 'c'], [['y','x'], 'x'], [['y'], 'y']]) {
    const fill = fillFor(ids, options, banners, last, 10, id => id);
    assert.equal(fill.id, expected);
    assert.equal(fill.kind, 'owned');
  }
  const tied = matrix(chars, ['a','b'], { a:{level:5}, b:{level:5} }, roles, elements);
  assert.equal(fillFor(['b','a'], tied, [], {}, 10, id => id).id, 'a');
});

test('known banners by kind and date, including offline', () => {
  const missing = matrix(chars, [], {}, roles, elements);
  for (const [ids,kind,id,at] of [[['z','b','a'],'now','a',11], [['c','z','x'],'next','x',12], [['y','c'],'past','c',8]]) {
    const fill = fillFor(ids, missing, banners, last, 10, x => x);
    assert.deepEqual([fill.kind,fill.id,fill.at],[kind,id,at]);
  }
  assert.equal(fillFor(['z'], missing, undefined, undefined, 10).kind, 'unknown');
});

test('one row per empty element, ordered gap cells, maximum and first selection', () => {
  const rows = biggestGaps(m, roles, elements, banners, last, 10);
  assert.deepEqual(rows.map(g => [g.element,g.role,g.fill.kind]), [['Ice',null,'owned'],['Wind',null,'next']]);
  assert.deepEqual(firstCell(m, rows), { role:'d', element:'Ice' });
  const many = Array.from({length:9}, (_,i) => ['e'+i]);
  const pairs = many.flatMap(([element],i) => ['d','s'].map(r => ({id:r+i,element,name:r+i})));
  const config = { ...roles, of: id => [id[0]] };
  const partial = matrix(pairs, [...many.map((_,i) => 'd'+i), 's8'], Object.fromEntries(many.map((_,i) => ['d'+i,{level:80}])), config, many);
  const gaps = biggestGaps(partial, config, many, [banner('s3',1,11),banner('s4',12,15)], {s5:{end:5}},10);
  assert.deepEqual(gaps.map(g => g.element), ['e8','e3','e4','e5','e0','e1']);
  const full = matrix(chars.slice(0,2), owned, builds, roles, elements);
  assert.deepEqual(biggestGaps(full,roles,elements,undefined,undefined,10), []);
  assert.deepEqual(firstCell(full, []), { role:'d', element:'Fire' });
});

test('fill text uses fixed dates and never guesses a rerun', () => {
  const at = new Date(2026,11,14).getTime();
  for (const [fill, text] of [
    [{kind:'owned',level:60}, 'A is owned at level 60. Not built.'],
    [{kind:'owned'}, 'A is owned. Level unknown.'],
    [{kind:'now',at}, 'A is on a banner now. Ends 14 Dec.'],
    [{kind:'next',at}, 'A is on the next banner. Starts 14 Dec.'],
    [{kind:'past',at,version:'5.1'}, 'A was last on a banner in version 5.1.'],
    [{kind:'past',at}, 'A was last on a banner on 14 Dec.'],
    [{kind:'unknown'}, 'No banner known.'],
  ]) assert.equal(fillText(fill,'A'), text);
});

test('banner ids match featured four stars and a missing list still permits owned fills', () => {
  const chars = [{ id:'two-words', name:'Two Words', element:'Fire' }];
  const config = { ...roles, of: () => ['d'] };
  const missing = matrix(chars, [], {}, config, elements);
  const current = { ...banner('a', 1, 12), featuredRare:['two_words'] };
  assert.equal(biggestGaps(missing, config, elements, [current], {}, 10)[0].fill.kind, 'now');
  const mine = matrix(chars, ['two-words'], {}, config, elements);
  assert.equal(biggestGaps(mine, config, elements, undefined, undefined, 10)[0].fill.kind, 'owned');
  assert.equal(biggestGaps(missing, config, elements, undefined, undefined, 10)[0].fill.kind, 'unknown');
});
