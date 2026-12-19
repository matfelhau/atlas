// Idea 74: confidence per value, holding unsure values, and the review list.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../electron/scan-confidence.cjs');
const R = require('../electron/review.cjs');
const { splitUnsure } = require('../electron/scan-parse.cjs');

const w = (text, conf, box = { x: 1, y: 2, width: 3, height: 4 }) => ({ text, conf, box });

test('fieldConfidence picks the lowest word that shows the value, and null when no word does', () => {
  const patch = { level: 90, stats: { hp: 38041, cr: 45.2 }, talents: [3, 7, 6], weapon: { level: 80, refinement: 1 }, cons: 2 };
  const words = [w('Level', 99), w('90/90', 55), w('90', 80), w('38,041', 91), w('45.2%', 62), w('Lv.3', 88), w('7', 40), w('Lv.', 99), w('6', 93), w('80/80', 96), w('190', 10)];
  const c = C.fieldConfidence(patch, words);
  assert.equal(c.level, 55);
  assert.equal(c['stat.hp'], 91);
  assert.equal(c['stat.cr'], 62);
  assert.equal(c.talents, 40, 'the lowest of the three');
  assert.equal(c['weapon.level'], 96);
  assert.equal(c['weapon.refinement'], null, 'no word shows 1, so no score is invented');
  assert.equal(c.cons, null);
});

test('fieldConfidence handles no words and junk', () => {
  assert.deepEqual(C.fieldConfidence({ level: 90 }, []), { level: null });
  assert.deepEqual(C.fieldConfidence({ level: 90 }, undefined), { level: null });
  assert.deepEqual(C.fieldConfidence({ level: 90 }, [null, w('90', NaN), { text: 90 }]), { level: null });
  assert.deepEqual(C.fieldConfidence({}, [w('90', 10)]), {});
  assert.equal(C.fieldConfidence({ level: 9 }, [w('190', 10)]).level, null, 'a number must match exactly, not as part of another');
});

test('fieldInfo gives the box of the weakest word', () => {
  const info = C.fieldInfo({ level: 90 }, [w('90', 50, { x: 5, y: 6, width: 7, height: 8 }), w('90', 60)]);
  assert.deepEqual(info.level, { conf: 50, box: { x: 5, y: 6, width: 7, height: 8 } });
});

test('confusions swap look-alike digits, stay in range, at most 3, never the value itself', () => {
  assert.deepEqual(C.confusions('90', 'level'), [98, 96]);
  assert.deepEqual(C.confusions('7', 'cons'), [1]);
  assert.deepEqual(C.confusions('1', 'cons'), [], '7 is out of range for cons');
  assert.deepEqual(C.confusions('5', 'cons'), [6]);
  assert.deepEqual(C.confusions('3', 'weapon.refinement'), [], '8 is out of range');
  assert.deepEqual(C.confusions('45.2', 'stat.cr'), [46.2]);
  assert.deepEqual(C.confusions('888', 'level'), [], '3 digits above 100 are out of range');
  assert.deepEqual(C.confusions('0', 'level'), [8, 6]);
  assert.ok(C.confusions('60', 'level').length <= 3);
  assert.deepEqual(C.confusions('x', 'level'), []);
});

test('optionsFor puts the other pass first, then confusions, no duplicates, at most 3', () => {
  assert.deepEqual(C.optionsFor('level', 90, [80, 90, 80]), [80, 98, 96]);
  assert.deepEqual(C.optionsFor('level', 90, [500]), [98, 96], 'out of range alternatives are dropped');
  assert.deepEqual(C.optionsFor('cons', 1, []), []);
  const t = C.optionsFor('talents', [3, 7, 6], [[3, 1, 6]]);
  assert.deepEqual(t[0], [3, 1, 6]);
  assert.ok(t.length <= 3 && t.every((x) => C.validValue('talents', x)));
});

test('validValue uses the manual-entry ranges', () => {
  assert.ok(C.validValue('level', 1) && C.validValue('level', 100) && !C.validValue('level', 0) && !C.validValue('level', 101) && !C.validValue('level', 1.5));
  assert.ok(C.validValue('cons', 0) && C.validValue('cons', 6) && !C.validValue('cons', 7));
  assert.ok(C.validValue('talents', [1, 10, 15]) && !C.validValue('talents', [1, 2]) && !C.validValue('talents', [1, 2, 16]));
  assert.ok(C.validValue('weapon.refinement', 5) && !C.validValue('weapon.refinement', 6));
  assert.ok(C.validValue('stat.cr', 45.2) && !C.validValue('stat.cr', -1) && !C.validValue('stat.cr', NaN) && !C.validValue('stat.cr', '5'));
  assert.equal(C.validValue('nope', 1), false);
  assert.ok(C.isField('stat.hp') && !C.isField('stat.') && !C.isField('weapon.id') && !C.isField(null));
});

const stored = { level: 80, ascension: 5, cons: 1, talents: [8, 8, 8], weapon: { id: 7, level: 80, refinement: 1, baseAtk: 400 }, stats: { hp: 30000, cr: 50 } };
const patch = () => ({ level: 90, ascension: 6, stats: { hp: 38041, cr: 50 }, talents: [9, 9, 9], weapon: { id: 7, level: 90, refinement: 2, baseAtk: 450 } });

test('splitUnsure holds only unsure fields that differ from the stored value and keeps the rest', () => {
  const r = splitUnsure(patch(), { level: 55, 'stat.hp': 95, 'stat.cr': 20, talents: 90, 'weapon.level': 99 }, stored);
  assert.deepEqual(r.held.map((h) => h.field), ['level'], 'cr is unsure but equal to the stored value');
  assert.equal(r.patch.level, undefined);
  assert.equal(r.patch.ascension, undefined, 'ascension goes with the level');
  assert.equal(r.patch.stats.hp, 38041);
  assert.equal(r.patch.stats.cr, 50, 'an unsure read equal to the stored value is left alone');
  assert.deepEqual(r.patch.talents, [9, 9, 9]);
  const h = r.held[0];
  assert.deepEqual([h.value, h.raw, h.conf], [90, '90', 55]);
  assert.ok(h.options.length <= 3 && !h.options.includes(90));
});

test('splitUnsure threshold: 70 is sure, 69 is not; no score means sure', () => {
  assert.equal(splitUnsure(patch(), { level: 70 }, stored).held.length, 0);
  assert.equal(splitUnsure(patch(), { level: 69 }, stored).held.length, 1);
  assert.equal(splitUnsure(patch(), { level: null }, stored).held.length, 0);
  assert.equal(splitUnsure(patch(), {}, stored).held.length, 0);
  assert.equal(splitUnsure(patch(), undefined, stored).held.length, 0);
});

test('splitUnsure holds all of talents as one field', () => {
  const r = splitUnsure(patch(), { talents: 30 }, stored);
  assert.deepEqual(r.held.map((h) => [h.field, h.raw, h.value]), [['talents', '9/9/9', [9, 9, 9]]]);
  assert.equal(r.patch.talents, undefined);
});

test('splitUnsure holds on the first read, when nothing is stored', () => {
  const r = splitUnsure({ level: 90, stats: { hp: 1000 } }, { level: 10, 'stat.hp': 10 }, undefined);
  assert.deepEqual(r.held.map((h) => h.field), ['level', 'stat.hp']);
  assert.deepEqual(r.patch.stats, {});
});

test('splitUnsure only reviews weapon fields for the weapon that is already stored', () => {
  const same = splitUnsure(patch(), { 'weapon.level': 10, 'weapon.refinement': 10 }, stored);
  assert.deepEqual(same.held.map((h) => h.field), ['weapon.level', 'weapon.refinement']);
  assert.deepEqual([same.patch.weapon.level, same.patch.weapon.refinement, same.patch.weapon.baseAtk], [null, null, 450]);
  const other = splitUnsure({ ...patch(), weapon: { id: 8, level: 90, refinement: 1, baseAtk: 450 } }, { 'weapon.level': 10 }, stored);
  assert.equal(other.held.length, 0);
});

test('splitUnsure applies a remembered choice without holding, and a skip keeps the stored value', () => {
  const choice = (f, raw) => (f === 'level' && raw === '90' ? { has: true, value: 85 } : f === 'talents' ? { has: true, value: null } : { has: false });
  const r = splitUnsure(patch(), { level: 20, talents: 20, 'stat.hp': 20 }, stored, { choice });
  assert.equal(r.patch.level, 85);
  assert.equal(r.patch.talents, undefined);
  assert.deepEqual(r.held.map((h) => h.field), ['stat.hp']);
});

test('splitUnsure passes the other reading in first and does not change its input', () => {
  const p = patch();
  const copy = structuredClone(p);
  const r = splitUnsure(p, { level: 20 }, stored, { alts: { level: [80] } });
  assert.deepEqual(r.held[0].options[0], 80);
  assert.deepEqual(p, copy);
});

const item = (over = {}) => ({ char: 'mualani', field: 'level', screen: 'attributes', value: 90, raw: '90', conf: 55, options: [80, 98, 96, 70], ...over });

test('review.hold adds items, replaces the same character and field, keeps others', () => {
  let r = R.hold(undefined, [item(), item({ field: 'cons', value: 2, raw: '2', options: [] })], 100);
  assert.deepEqual(r.items.map((i) => i.id).sort(), ['mualani|cons', 'mualani|level']);
  assert.deepEqual(r.items.find((i) => i.field === 'level').options, [80, 98, 96], 'options are capped at 3');
  r = R.hold(r, [item({ value: 91, raw: '91' })], 200);
  assert.equal(r.items.length, 2);
  assert.deepEqual([r.items[0].raw, r.items[0].at], ['91', 200], 'the newer read replaced the old one and is first');
});

test('review.hold returns the same object when nothing valid comes in', () => {
  const r = R.hold(undefined, [item()], 1);
  for (const bad of [[], undefined, [item({ field: 'weapon.id' })], [item({ value: 500 })], [item({ conf: 120 })], [item({ raw: '' })], [item({ screen: 'x' })], [null]]) assert.equal(R.hold(r, bad, 2), r);
});

test('review.hold keeps at most 50 items, dropping the oldest', () => {
  let r;
  for (let i = 0; i < 55; i++) r = R.hold(r, [item({ char: `c${i}` })], i + 1);
  assert.equal(r.items.length, 50);
  assert.equal(r.items[0].char, 'c54');
  assert.equal(r.items.some((i) => i.char === 'c0'), false);
});

test('review.resolve with a value removes the item and remembers the choice', () => {
  const r = R.hold(undefined, [item()], 1);
  const done = R.resolve(r, 'mualani|level', 85);
  assert.equal(done.ok, true);
  assert.equal(done.item.raw, '90');
  assert.deepEqual(done.review.items, []);
  assert.deepEqual(R.choiceFor(done.review, 'mualani', 'level', '90'), { has: true, value: 85 });
  assert.deepEqual(R.choiceFor(done.review, 'mualani', 'level', '91'), { has: false, value: null });
});

test('review.resolve with null skips: the value is not asked about again', () => {
  const done = R.resolve(R.hold(undefined, [item()], 1), 'mualani|level', null);
  assert.equal(done.ok, true);
  assert.deepEqual(R.choiceFor(done.review, 'mualani', 'level', '90'), { has: true, value: null });
});

test('review.resolve rejects an invalid value and an unknown case without changing anything', () => {
  const r = R.hold(undefined, [item()], 1);
  assert.deepEqual(R.resolve(r, 'mualani|level', 500), { ok: false, error: 'That value is not valid for this field.' });
  assert.equal(R.resolve(r, 'mualani|level', 'x').ok, false);
  assert.equal(R.resolve(r, 'nobody|level', 5).ok, false);
  assert.equal(r.items.length, 1);
});

test('review.choices are capped at 200, newest kept', () => {
  let r = { items: [], choices: {} };
  r = R.hold(r, [item()], 1);
  const many = {};
  for (let i = 0; i < 210; i++) many[`c|level|${i + 1}`] = 50;
  const cut = R.read({ items: [], choices: many });
  assert.equal(Object.keys(cut.choices).length, 200);
  assert.ok(cut.choices['c|level|210'] === 50 && !('c|level|1' in cut.choices));
});

test('review.read drops bad items and choices and tolerates junk', () => {
  for (const v of [null, undefined, 3, 'x', [], {}]) assert.deepEqual(R.read(v), { items: [], choices: {} });
  const r = R.read({ items: [{ ...item(), id: 'x', at: 5 }, { ...item({ field: 'cons', value: 9 }), at: 5 }, { ...item(), at: 'x' }, null, { ...item(), at: 4 }],
    choices: { 'a|level|9': 5, 'a|level|10': 'x', 'a|nope|1': 3, 'a|talents|8/8/8': [8, 8, 8], 'a|cons|1': null, '|level|1': 1 } });
  assert.deepEqual(r.items.map((i) => [i.id, i.at]), [['mualani|level', 5]]);
  assert.deepEqual(r.choices, { 'a|level|9': 5, 'a|talents|8/8/8': [8, 8, 8], 'a|cons|1': null });
});

test('review.forget closes the case and drops remembered choices for that field only', () => {
  let r = R.hold(undefined, [item(), item({ field: 'cons', value: 2, raw: '2', options: [] })], 1);
  r = R.resolve(r, 'mualani|cons', 3).review;
  r = { ...r, choices: { ...r.choices, 'mualani|level|90': 85 } };
  const f = R.forget(r, 'mualani', 'level');
  assert.deepEqual(f.items, []);
  assert.deepEqual(Object.keys(f.choices), ['mualani|cons|2']);
  assert.equal(R.forget(f, 'mualani', 'level'), f, 'nothing to forget returns the same object');
});

test('fieldName gives readable names', () => {
  assert.deepEqual(['level', 'cons', 'talents', 'weapon.level', 'weapon.refinement', 'stat.hp', 'stat.cr', 'stat.pyro'].map(R.fieldName),
    ['level', 'constellation', 'talents', 'weapon level', 'refinement', 'max HP', 'CRIT rate', 'pyro DMG bonus']);
});

test('confidence: a decimal reading like 5.0% is 5, never 50 or 95, and does not borrow another word', () => {
  const words = [{ text: '5.0%', conf: 10 }, { text: '95%', conf: 90 }];
  assert.equal(C.fieldInfo({ stats: { atk: 5 } }, words)['stat.atk'].conf, 10, '5 is read from 5.0%');
  assert.equal(C.fieldInfo({ stats: { atk: 95 } }, words)['stat.atk'].conf, 90);
  assert.equal(C.fieldInfo({ stats: { atk: 50 } }, words)['stat.atk'], null, '5.0% is not 50');
  assert.equal(C.lowest(words, [5]), 10);
  assert.equal(C.lowest([{ text: '38,041', conf: 80 }], [38041]), 80, 'thousands separators still work');
  assert.equal(C.lowest([{ text: 'Lv.3', conf: 80 }], [3]), 80);
});

test('confidence: decimal comma and decimal point read the same ("5,0%" is 5, "45,2%" is 45.2)', () => {
  const comma = [{ text: '5,0%', conf: 10 }, { text: '45,2%', conf: 20 }];
  assert.equal(C.fieldInfo({ stats: { atk: 5 } }, comma)['stat.atk'].conf, 10);
  assert.equal(C.fieldInfo({ stats: { atk: 50 } }, comma)['stat.atk'], null, '5,0% is not 50');
  assert.equal(C.fieldInfo({ stats: { cr: 45.2 } }, comma)['stat.cr'].conf, 20);
  assert.equal(C.fieldInfo({ stats: { cr: 452 } }, comma)['stat.cr'], null, '45,2% is not 452');
  const point = [{ text: '45.2%', conf: 20 }, { text: '38.041', conf: 30 }, { text: '38,041', conf: 40 }];
  assert.equal(C.lowest(point, [45.2]), 20);
  assert.equal(C.lowest([point[1]], [38041]), 30, 'flat 38.041 is 38041');
  assert.equal(C.lowest([point[2]], [38041]), 40);
});

test('confidence: a parsed number is matched as a number, "5,123%" and "5.123%" are 5.123, not 5123', () => {
  for (const text of ['5,123%', '5.123%']) {
    const words = [{ text, conf: 10 }];
    assert.equal(C.fieldInfo({ stats: { rate: 5.123 } }, words)['stat.rate'].conf, 10, `${text} shows 5.123`);
    assert.equal(C.fieldInfo({ stats: { rate: 5123 } }, words)['stat.rate'], null, `${text} is not 5123`);
    const patch = { stats: { rate: 5.123 } };
    const r = splitUnsure(patch, C.fieldConfidence(patch, words), {});
    assert.equal(r.patch.stats?.rate, undefined, `${text} at 10% is held back`);
    assert.equal(r.held.length, 1);
    assert.equal(r.held[0].value, 5.123);
  }
});

test('confidence: a separate "5123" word does not lend its confidence to 5.123', () => {
  const words = [{ text: '5,123%', conf: 10 }, { text: '5123', conf: 96 }];
  assert.equal(C.fieldInfo({ stats: { rate: 5.123 } }, words)['stat.rate'].conf, 10);
  assert.equal(C.fieldInfo({ stats: { rate: 5123 } }, words)['stat.rate'].conf, 96);
  assert.equal(C.fieldInfo({ stats: { rate: 5.123 } }, [{ text: '5123', conf: 96 }])['stat.rate'], null);
});

test('confidence: a number followed by a separate "%" word is a percent value and is held at low confidence', () => {
  for (const num of ['5.123', '5,123']) {
    const words = [{ text: num, conf: 10 }, { text: '%', conf: 90 }];
    const patch = { stats: { rate: 5.123 } };
    assert.equal(C.fieldInfo(patch, words)['stat.rate'].conf, 10, `${num} % shows 5.123`);
    assert.equal(C.fieldInfo({ stats: { rate: 5123 } }, words)['stat.rate'], null, `${num} % is not 5123`);
    const r = splitUnsure(patch, C.fieldConfidence(patch, words), {});
    assert.equal(r.patch.stats?.rate, undefined, `${num} % at 10% is held back`);
    assert.equal(r.held.length, 1);
    assert.equal(r.held[0].value, 5.123);
  }
});

test('confidence: flat "5.123" and "5,123" stay 5123 and a "%" word elsewhere does not change them', () => {
  for (const num of ['5.123', '5,123']) {
    const flat = [{ text: num, conf: 80 }];
    assert.equal(C.fieldInfo({ stats: { atk: 5123 } }, flat)['stat.atk'].conf, 80);
    assert.equal(C.fieldInfo({ stats: { atk: 5.123 } }, flat)['stat.atk'], null);
    const apart = [{ text: num, conf: 80 }, { text: 'ATK', conf: 90 }, { text: '%', conf: 90 }];
    assert.equal(C.fieldInfo({ stats: { atk: 5123 } }, apart)['stat.atk'].conf, 80);
  }
});
