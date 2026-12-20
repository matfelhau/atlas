import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checks, accuracy, canTest, fieldLabel, testSummary, emptyLog, noTest, emptyHint } from '../src/scannerHealth.js';
import { SCAN } from '../src/games/genshin-scan.js';

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const SCREENS = Object.keys(SCAN.screens);
const SAMPLE = SCAN;
const e = (status, over = {}) => ({ at: NOW - 1000, game: 'genshin', char: 'mualani', screen: 'attributes', status, changed: 0, fields: [], ms: 5, size: null, error: '', ...over });
const log = (...entries) => ({ entries });
const ctx = { gameName: 'Genshin', scannerOn: true, running: true, size: [1920, 1080] };
const by = (rows, id) => rows.find((r) => r.id === id);

test('with no log everything is unknown and nothing is NaN', () => {
  const rows = checks(log(), { gameName: 'Genshin', scannerOn: true, running: false, size: null });
  assert.deepEqual(rows.map((r) => [r.id, r.state, r.text]), [
    ['game', 'unknown', 'Not running'], ['size', 'unknown', 'Unknown'], ['layout', 'unknown', 'Not enough reads yet'], ['language', 'unknown', 'Unknown'], ['cost', 'unknown', 'Unknown'],
  ]);
  assert.equal(JSON.stringify(rows).includes('NaN'), false);
  assert.deepEqual(accuracy(log(), NOW, SCREENS).map((a) => a.pct), Array(12).fill(null));
  assert.deepEqual(checks(undefined, {}).map((r) => r.state), ['unknown', 'unknown', 'unknown', 'unknown', 'unknown']);
});

test('Genshin check follows running', () => {
  assert.equal(by(checks(log(), ctx), 'game').state, 'ok');
  assert.equal(by(checks(log(), ctx), 'game').text, 'Running');
});

test('screen size: ok at 1280 x 720 and up, warn below, unknown when never seen', () => {
  assert.equal(by(checks(log(), { ...ctx, size: [1280, 720] }), 'size').state, 'ok');
  assert.equal(by(checks(log(), { ...ctx, size: [1280, 719] }), 'size').state, 'warn');
  assert.equal(by(checks(log(), { ...ctx, size: [1024, 768] }), 'size').state, 'warn');
  assert.equal(by(checks(log(), { ...ctx, size: [1920, 1080] }), 'size').text, '1920 × 1080');
  assert.equal(by(checks(log(), { ...ctx, size: null }), 'size').text, 'Unknown');
  assert.equal(by(checks(log(), { ...ctx, size: [1, 2, 3] }), 'size').text, 'Unknown');
});

test('layout: 3 of 5 ok is ok, 3 of 5 failed is warn with the hint, fewer than 3 reads is unknown', () => {
  const ok = log(e('saved'), e('unchanged'), e('failed'), e('unchanged'), e('failed'));
  assert.equal(by(checks(ok, ctx), 'layout').state, 'ok');
  assert.equal(by(checks(ok, ctx), 'layout').text, 'Looks right');
  const bad = log(e('failed'), e('failed'), e('saved'), e('failed'), e('saved'));
  const l = by(checks(bad, ctx), 'layout');
  assert.deepEqual([l.state, l.text], ['warn', 'May not match']);
  assert.match(l.hint, /UI scale/);
  const few = log(e('saved'), e('saved'));
  assert.deepEqual([by(checks(few, ctx), 'layout').state, by(checks(few, ctx), 'layout').text], ['unknown', 'Not enough reads yet']);
});

test('layout only looks at the last 5 reads and ignores corrections', () => {
  const old = Array.from({ length: 10 }, () => e('failed'));
  const l = log(e('saved'), e('corrected'), e('unchanged'), e('saved'), ...old);
  assert.equal(by(checks(l, ctx), 'layout').state, 'ok');
  const none = log(e('corrected'), e('corrected'), e('corrected'));
  assert.equal(by(checks(none, ctx), 'layout').text, 'Not enough reads yet');
});

test('layout with no verdict says mixed results instead of guessing', () => {
  const mixed = log(e('failed'), e('failed'), e('saved'), e('unsure'), e('unsure'));
  const l = by(checks(mixed, ctx), 'layout');
  assert.deepEqual([l.state, l.text], ['unknown', 'Mixed results']);
});

test('language is shown only after a read that found text', () => {
  assert.equal(by(checks(log(e('failed'), e('failed')), ctx), 'language').text, 'Unknown');
  assert.equal(by(checks(log(e('failed'), e('saved')), ctx), 'language').text, 'English text read');
});

test('when Genshin is not running the last known values show with last seen', () => {
  const at = Date.UTC(2026, 11, 3, 12);
  const rows = checks(log(e('saved', { at }), e('saved', { at }), e('unchanged', { at })), { gameName: 'Genshin', scannerOn: true, running: false, size: [1920, 1080], sizeAt: at });
  assert.equal(by(rows, 'size').text, '1920 × 1080, last seen 3 Dec');
  assert.equal(by(rows, 'layout').text, 'Looks right, last seen 3 Dec');
  assert.equal(by(rows, 'game').text, 'Not running');
});

test('accuracy is 1 - corrected / reads over 30 days', () => {
  const reads = [...Array.from({ length: 8 }, () => e('saved')), e('failed'), e('unsure')];
  const l = log(...reads, e('corrected'), e('corrected'));
  const a = accuracy(l, NOW, SCREENS).find((x) => x.screen === 'attributes');
  assert.deepEqual(a, { screen: 'attributes', reads: 10, corrected: 2, pct: 80 });
});

test('accuracy needs 5 reads and never goes below 0', () => {
  assert.equal(accuracy(log(e('saved'), e('saved'), e('saved'), e('saved')), NOW, SCREENS)[0].pct, null);
  assert.equal(accuracy(log(...Array.from({ length: 5 }, () => e('saved'))), NOW, SCREENS)[0].pct, 100);
  const over = log(...Array.from({ length: 5 }, () => e('saved')), ...Array.from({ length: 9 }, () => e('corrected')));
  assert.equal(accuracy(over, NOW, SCREENS)[0].pct, 0);
});

test('accuracy ignores entries older than 30 days, future entries and entries without a screen', () => {
  const old = Array.from({ length: 6 }, () => e('saved', { at: NOW - 31 * DAY }));
  const a = accuracy(log(...old, e('saved', { screen: null }), e('saved', { at: NOW + DAY })), NOW, SCREENS);
  assert.equal(a[0].reads, 0);
  assert.equal(accuracy(log(e('saved', { at: NOW - 29 * DAY })), NOW, SCREENS)[0].reads, 1);
});

test('accuracy lists the twelve screens in order, a correction lowers only its screen', () => {
  const l = log(...Array.from({ length: 5 }, () => e('saved', { screen: 'weapon' })), e('corrected', { screen: 'weapon' }));
  const a = accuracy(l, NOW, SCREENS);
  assert.deepEqual(a.map((x) => x.screen), ['attributes', 'weapon', 'artifact', 'sets', 'talents', 'constellation', 'bag', 'endgame', 'daily', 'progress', 'inventory', 'rewards']);
  assert.equal(a[1].pct, 80);
  assert.equal(a[0].pct, null);
});

test('Test a read needs the scanner on and Genshin running, and says why not', () => {
  assert.deepEqual(canTest({ gameName: 'Genshin', scannerOn: true, running: true }), { ok: true, reason: '' });
  assert.equal(canTest({ gameName: 'Genshin', scannerOn: false, running: true }).ok, false);
  assert.match(canTest({ gameName: 'Genshin', scannerOn: false, running: true }).reason, /Read character screens/);
  assert.match(canTest({ gameName: 'Genshin', scannerOn: true, running: false }).reason, /^Genshin is not running/);
  assert.equal(canTest().ok, false);
});

test('test result text', () => {
  assert.equal(testSummary({ ok: true, screen: 'weapon', name: 'Mualani', fields: [{}, {}, {}] }, 'Genshin'), 'Read weapon for Mualani: 3 values');
  assert.equal(testSummary({ ok: true, screen: 'talents', name: 'Mualani', fields: [{}] }), 'Read talents for Mualani: 1 value');
  assert.equal(testSummary({ ok: false, error: '' }, 'Genshin'), 'Nothing to read. Open a character screen in Genshin.');
  assert.equal(testSummary(null, 'Genshin'), 'Nothing to read. Open a character screen in Genshin.');
  assert.equal(fieldLabel('relic.sands', SAMPLE), 'Sands');
  assert.equal(fieldLabel('weapon.id', SAMPLE), 'Weapon');
});

test('check time: unknown before the first check, ok when fast, warn when slow', async () => {
  const { costCheck, SLOW_CHECK, YIELDS_TEXT, checks } = await import('../src/scannerHealth.js');
  assert.deepEqual(costCheck(null), { id: 'cost', label: 'Check time', state: 'unknown', text: 'Unknown' });
  assert.equal(costCheck({ capture: 80, total: null }).state, 'unknown');
  assert.deepEqual(costCheck({ capture: 80.4, total: 310.6 }), { id: 'cost', label: 'Check time', state: 'ok', text: '311 ms, screen capture 80 ms' });
  assert.equal(costCheck({ capture: 900, total: SLOW_CHECK + 1 }).state, 'warn');
  assert.equal(costCheck({ total: SLOW_CHECK }).state, 'ok');
  assert.equal(costCheck({ total: 12 }).text, '12 ms');
  // Preview som lar den offisielle appen skanne sier fra; ellers ingen ekstra rad.
  assert.equal(checks(undefined, { yields: true }).find((r) => r.id === 'yields').text, YIELDS_TEXT);
  assert.equal(checks(undefined, {}).some((r) => r.id === 'yields'), false);
});

// A made-up game: nothing in the shared helpers names a game, so every text follows the name that is passed in.
const ALPHA = { gameName: 'Alpha', scannerOn: true, running: true, size: [1920, 1080] };
const ALPHA_SCAN = { screens: { one: 'First' }, fields: { 'part.x': 'Part X', relic: 'Gear' }, slots: { top: 'Top' } };

test('a game named Alpha: the game row, the empty texts, the test texts and the field labels use its name', () => {
  const rows = checks(log(), ALPHA);
  assert.deepEqual(by(rows, 'game'), { id: 'game', label: 'Alpha', state: 'ok', text: 'Running' });
  assert.equal(JSON.stringify(rows).includes('Genshin'), false);
  assert.equal(emptyLog('Alpha'), 'No reads yet. Open a character screen in Alpha while it is running.');
  assert.equal(emptyHint('Alpha'), 'Open a character screen in Alpha while it is running.');
  assert.equal(noTest('Alpha'), 'Nothing to read. Open a character screen in Alpha.');
  assert.equal(testSummary(null, 'Alpha'), 'Nothing to read. Open a character screen in Alpha.');
  assert.deepEqual(canTest({ ...ALPHA, running: false }), { ok: false, reason: 'Alpha is not running.' });
  assert.equal(fieldLabel('relic.top', ALPHA_SCAN), 'Top');
  assert.equal(fieldLabel('relic.other', ALPHA_SCAN), 'Gear');
  assert.equal(fieldLabel('relic.other', {}), 'Piece');
  assert.equal(fieldLabel('part.x', ALPHA_SCAN), 'Part X');
  assert.equal(fieldLabel('mystery', ALPHA_SCAN), 'mystery');
  assert.equal(fieldLabel('mystery'), 'mystery');
  assert.deepEqual(accuracy(log(), NOW, Object.keys(ALPHA_SCAN.screens)).map((a) => a.screen), ['one']);
  assert.deepEqual(accuracy(log(), NOW), [], 'no screens given: no rows');
});
