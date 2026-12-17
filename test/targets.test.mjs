// Byggemål (src/targets.js): gap, progress, status, sammenslåing og validering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gap, progress, status, mergeTargets, cleanTargets, cleanTarget, targetRows, metCount, gapText, targetText, parseBound } from '../src/targets.js';

const both = { min: 250, max: 280 };

test('gap: mangler, innenfor og over taket', () => {
  assert.equal(gap(232, both), 18);
  assert.equal(gap(268.4, both), 0);
  assert.equal(gap(300, both), -20);
});

test('gap: bare min og bare max', () => {
  assert.equal(gap(64.3, { min: 70 }), 70 - 64.3);
  assert.equal(gap(500, { min: 70 }), 0);
  assert.equal(gap(100, { max: 120 }), 0);
  assert.equal(gap(130, { max: 120 }), -10);
});

test('gap: manglende stat og dårlig input gir null', () => {
  assert.equal(gap(undefined, both), null);
  assert.equal(gap(null, both), null);
  assert.equal(gap(NaN, both), null);
  assert.equal(gap('250', both), null);
  assert.equal(gap(100, null), null);
  assert.equal(gap(100, {}), null);
  assert.equal(gap(100, { min: 'a', max: -5 }), null);
  assert.equal(gap(100, { min: 300, max: 200 }), null);
});

test('status', () => {
  assert.equal(status(232, both), 'under');
  assert.equal(status(250, both), 'met');
  assert.equal(status(280, both), 'met');
  assert.equal(status(281, both), 'over');
  assert.equal(status(null, both), null);
});

test('progress: klemt 0–1', () => {
  assert.equal(progress(125, { min: 250 }), 0.5);
  assert.equal(progress(0, { min: 250 }), 0);
  assert.equal(progress(999, { min: 250 }), 1);
  assert.equal(progress(260, both), 1);
  assert.equal(progress(560, both), 0.5); // over taket: max / current
  assert.equal(progress(100, { max: 200 }), 1);
  assert.equal(progress(400, { max: 200 }), 0.5);
  assert.equal(progress(undefined, both), 0);
  assert.equal(progress(10, { min: 0 }), 1);
  for (const v of [-5, 0, 1e9]) { const p = progress(v, both); assert.ok(p >= 0 && p <= 1); }
});

test('cleanTarget og cleanTargets fjerner ugyldig data', () => {
  assert.deepEqual(cleanTarget({ min: 70, max: null }), { min: 70 });
  assert.equal(cleanTarget({ min: -1 }), null);
  assert.equal(cleanTarget({ min: Infinity }), null);
  assert.equal(cleanTarget('x'), null);
  assert.deepEqual(cleanTargets(null), {});
  assert.deepEqual(cleanTargets([1, 2]), {});
  assert.deepEqual(cleanTargets({ a: { er: { min: 100 }, bogus: { min: 1 }, cr: { min: 9, max: 3 } }, b: 'x', c: {} }), { a: { er: { min: 100 } } });
});

test('mergeTargets: brukerens mål vinner, ellers forslag, ellers tomt', () => {
  const presets = { raiden: { er: { min: 250 } } };
  assert.deepEqual(mergeTargets(presets, {}, 'raiden'), { targets: { er: { min: 250 } }, preset: true });
  assert.deepEqual(mergeTargets(presets, undefined, 'raiden'), { targets: { er: { min: 250 } }, preset: true });
  assert.deepEqual(mergeTargets(presets, { raiden: { cr: { min: 70 } } }, 'raiden'), { targets: { cr: { min: 70 } }, preset: false });
  assert.deepEqual(mergeTargets(presets, { raiden: { junk: 1 } }, 'raiden'), { targets: { er: { min: 250 } }, preset: true });
  assert.deepEqual(mergeTargets(presets, {}, 'ukjent'), { targets: {}, preset: false });
});

test('targetRows og metCount med manglende stats', () => {
  const rows = targetRows({ er: 268.4, cr: 64.3, atk: null }, { er: both, cr: { min: 70 }, atk: { min: 1900 }, cd: { min: 140 } });
  assert.deepEqual(rows.map((r) => r.key), ['er', 'cr', 'cd', 'atk']);
  assert.deepEqual(rows.map((r) => r.status), ['met', 'under', null, null]);
  assert.equal(metCount(rows), 1);
  assert.equal(rows[1].text, '+5.7% CRIT Rate');
  assert.deepEqual(targetRows(undefined, undefined), []);
});

test('tekst for mål og gap', () => {
  assert.equal(gapText('er', 18), '+18% ER');
  assert.equal(gapText('er', -12), '-12% ER');
  assert.equal(gapText('atk', 1234), '+1,234 ATK');
  assert.equal(gapText('er', 0), '');
  assert.equal(gapText('zzz', 5), '');
  assert.equal(targetText('er', both), '250–280%');
  assert.equal(targetText('cr', { min: 70 }), '70%+');
  assert.equal(targetText('er', { max: 280 }), 'up to 280%');
  assert.equal(targetText('atk', { min: 1900 }), '1,900+');
});

test('parseBound', () => {
  assert.equal(parseBound('70'), 70);
  assert.equal(parseBound('70,5'), 70.5);
  assert.equal(parseBound(''), null);
  assert.equal(parseBound('abc'), null);
  assert.equal(parseBound('-3'), null);
  assert.equal(parseBound(undefined), null);
});

test('genshin-targets.json: gyldig og nøklet på kjente karakter-id-er', () => {
  const presets = JSON.parse(readFileSync(new URL('../src/data/genshin-targets.json', import.meta.url)));
  const chars = JSON.parse(readFileSync(new URL('../src/data/genshin-characters.json', import.meta.url)));
  const ids = new Set(chars.map((c) => c.id));
  for (const [id, t] of Object.entries(presets)) {
    assert.ok(ids.has(id), id);
    assert.deepEqual(cleanTargets({ [id]: t }), { [id]: t });
  }
});
