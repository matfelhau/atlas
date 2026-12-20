const test = require('node:test');
const assert = require('node:assert/strict');
const { checkData, report, needsWork, SOON } = require('../electron/data-check.cjs');
const games = require('../electron/games/index.cjs');

test('story data checks quest ids, characters and part counts', () => {
  const { checkQuests } = require('../electron/story.cjs');
  const { quests } = require('../src/data/genshin-story.json');
  const chars = require('../src/data/genshin-characters.json');
  assert.doesNotThrow(() => checkQuests(quests, chars));
  assert.throws(() => checkQuests([{ ...quests[0], char: 'absent' }], chars), /character/);
  assert.throws(() => checkQuests([quests[0], quests[0]], chars), /duplicate/);
  for (const parts of [0, 11, 1.5]) assert.throws(() => checkQuests([{ ...quests[0], parts }], chars), /parts/);
});

const NOW = Date.UTC(2026, 11, 18, 12); // 18. des. 2026, 12:00 UTC
const DAY = 86400000;
const game = (extra) => ({ id: 'g', name: 'G', features: [], ...extra });
const only = (findings, what) => findings.filter((f) => f.what === what);

test('checkin: warn for url null, ok when filled, nothing without checkin (spec 129)', () => {
  const c = (url) => ({ name: 'HoYoLAB daily check-in', url, reset: { hour: 0, utcOffset: 8 } });
  const nul = only(checkData({ games: [game({ checkin: c(null) })], now: NOW }), 'checkin');
  assert.equal(nul.length, 1);
  assert.equal(nul[0].level, 'warn');
  assert.equal(nul[0].text, 'checkin.url is not filled. Copy the official check-in address from HoYoLAB.');
  const filled = only(checkData({ games: [game({ checkin: c('https://act.hoyolab.com/x') })], now: NOW }), 'checkin');
  assert.deepEqual(filled.map((f) => f.level), ['ok']);
  assert.deepEqual(only(checkData({ games: [game()], now: NOW }), 'checkin'), []);
  assert.equal(only(checkData({ games, now: NOW }), 'checkin').filter((f) => f.level === 'warn').length, 3, 'one warning per real game');
});

test('a known upcoming patch is OK', () => {
  const [f] = checkData({ games: [game({ patches: { cycle: 42, known: [['1.0', '2026-12-01'], ['1.1', '2026-12-23']] } })], now: NOW });
  assert.equal(f.level, 'ok');
  assert.match(f.text, /1\.1 on 2026-12-23/);
});

test('a patch on today counts as upcoming', () => {
  const [f] = checkData({ games: [game({ patches: { known: [['2.0', '2026-12-18']] } })], now: NOW });
  assert.equal(f.level, 'ok');
});

test('a predicted patch far away is info, close is warn', () => {
  const far = checkData({ games: [game({ patches: { cycle: 42, known: [['7.3', '2026-12-16']] } })], now: NOW });
  assert.equal(far[0].level, 'info');
  assert.match(far[0].text, /2027-01-27, in 40 days/);
  const near = checkData({ games: [game({ patches: { cycle: 42, known: [['7.3', '2026-11-10']] } })], now: NOW });
  assert.equal(near[0].level, 'warn');
  assert.ok(SOON >= 14);
});

test('a predicted patch that already passed is stale', () => {
  const [f] = checkData({ games: [game({ patches: { cycle: 42, known: [['1.0', '2026-10-01']] } })], now: NOW });
  assert.equal(f.level, 'stale');
});

test('no cycle and nothing upcoming asks for the next date', () => {
  const [f] = checkData({ games: [game({ patches: { known: [['1.0', '2026-12-04']] } })], now: NOW });
  assert.equal(f.level, 'warn');
  assert.match(f.text, /Add the next version/);
});

test('games without patches give no patch findings', () => {
  assert.deepEqual(checkData({ games: [game({})], now: NOW }), []);
  assert.deepEqual(checkData({ games: [], now: NOW }), []);
  assert.deepEqual(checkData({ now: NOW }), []);
});

test('reset anchors: far-future and very old anchors are flagged, monthly ones are not', () => {
  const g = game({ resets: [
    { name: 'Far', every: 14, from: '2027-02-01', at: '04:00 UTC+1' },
    { name: 'Old', every: 14, from: '2026-01-01', at: '04:00 UTC+1' },
    { name: 'Fine', every: 14, from: '2026-12-25', at: '04:00 UTC+1' },
    { name: 'Monthly', monthly: 16, at: '04:00 UTC+1' },
  ] });
  const r = only(checkData({ games: [g], now: NOW }), 'resets');
  assert.deepEqual(r.map((f) => [f.level, f.text.split(':')[0]]), [['warn', 'Far'], ['info', 'Old']]);
});

const bannerGame = game({ id: 'genshin', features: ['banners', 'events'] });

test('snapshots: fresh and running is fine', () => {
  const banners = { genshin: [{ end: NOW + 20 * DAY }], updated: NOW - DAY };
  const events = { genshin: [{ end: NOW + 10 * DAY }], updated: NOW - DAY };
  assert.deepEqual(checkData({ games: [bannerGame], banners, events, now: NOW }), []);
});

test('snapshots: old, running out, ended, empty and missing', () => {
  const banners = { genshin: [{ end: NOW + 3 * DAY }], updated: NOW - 30 * DAY };
  const events = { genshin: [{ end: NOW - DAY }], updated: NOW };
  const f = checkData({ games: [bannerGame], banners, events, now: NOW });
  const b = only(f, 'banners');
  assert.deepEqual(b.map((x) => x.level).sort(), ['warn', 'warn']);
  assert.match(b.map((x) => x.text).join(' '), /30 days old/);
  assert.equal(only(f, 'events')[0].level, 'stale');
  assert.equal(only(checkData({ games: [bannerGame], banners: { genshin: [] , updated: NOW }, events, now: NOW }), 'banners')[0].level, 'stale');
  assert.equal(only(checkData({ games: [bannerGame], banners: null, events, now: NOW }), 'banners')[0].level, 'stale');
  assert.match(only(checkData({ games: [bannerGame], banners: { genshin: [{ end: NOW + 30 * DAY }] }, events, now: NOW }), 'banners')[0].text, /unknown age/);
});

test('snapshots are only checked for games with that feature', () => {
  assert.deepEqual(checkData({ games: [game({})], banners: null, events: null, now: NOW }), []);
});

test('report sorts by urgency and says when nothing is needed', () => {
  const f = [
    { level: 'ok', game: 'a', what: 'patches', text: 'fine' },
    { level: 'stale', game: 'b', what: 'patches', text: 'late' },
    { level: 'info', game: null, what: 'banners', text: 'fyi' },
  ];
  const r = report(f, NOW);
  assert.match(r, /^# Atlas data check, 2026-12-18/);
  assert.match(r, /1 thing needs updating/);
  assert.ok(r.indexOf('Out of date') < r.indexOf('Good to know') && r.indexOf('Good to know') < r.indexOf('## OK'));
  assert.match(r, /- \*\*b\*\* \(patches\) late/);
  assert.match(r, /- \(banners\) fyi/);
  assert.match(report([], NOW), /Nothing needs updating/);
  assert.equal(needsWork(f), true);
  assert.equal(needsWork([f[0], f[2]]), false);
});

test('the real game files and snapshots can be checked', () => {
  const findings = checkData({ games, banners: require('../electron/banners-snapshot.json'), events: require('../electron/events-snapshot.json'), now: NOW });
  assert.ok(findings.length >= games.length - 1);
  for (const f of findings) assert.ok(['ok', 'info', 'warn', 'stale'].includes(f.level));
});

test('endgame lineups: warn when the next reset is within 14 days and has no cycle, info further out, ok when present', () => {
  const { checkEndgame } = require('../electron/data-check.cjs');
  const TODAY = Date.UTC(2026, 11, 18);
  const g = game({ features: ['endgame'], resets: [{ name: 'Spiral Abyss', monthly: 16 }, { name: 'Imaginarium Theater', monthly: 1 }] });
  const none = checkEndgame({ cycles: [] }, [g], TODAY);
  assert.deepEqual(none.map((f) => [f.level, f.text]), [
    ['info', 'No lineup for the Spiral Abyss reset on 2027-01-16'],
    ['warn', 'No lineup for the Imaginarium Theater reset on 2027-01-01'],
  ]);
  const some = checkEndgame({ cycles: [{ mode: 'Imaginarium Theater', start: '2027-01-01' }] }, [g], TODAY);
  assert.equal(some[1].level, 'ok');
  assert.equal(some[0].level, 'info');
  // A cycle for another date or mode does not count; a reset today still counts as upcoming.
  assert.equal(checkEndgame({ cycles: [{ mode: 'Spiral Abyss', start: '2027-01-01' }] }, [g], TODAY)[1].level, 'warn');
  assert.equal(checkEndgame({ cycles: [] }, [g], Date.UTC(2026, 11, 16))[0].text, 'No lineup for the Spiral Abyss reset on 2026-12-16');
  // "every" resets, bad input and games without the feature.
  const e = game({ features: ['endgame'], resets: [{ name: 'Cycle', every: 10, from: '2026-12-10' }] });
  assert.equal(checkEndgame(undefined, [e], TODAY)[0].text, 'No lineup for the Cycle reset on 2026-12-20');
  assert.deepEqual(checkEndgame(null, [game({ resets: [{ name: 'X', monthly: 1 }] })], TODAY), []);
  assert.deepEqual(checkEndgame(null, undefined, TODAY), []);
  // checkData runs it too.
  assert.ok(checkData({ games: [g], endgame: { cycles: [] }, now: NOW }).some((f) => f.what === 'endgame'));
});

test('patch changes: warn when the newest started version is not checked, ok when it is (idea 98)', () => {
  const g = game({ features: ['patch-changes'], patches: { known: [['7.2', '2026-10-01'], ['7.3', '2026-12-01'], ['7.4', '2027-01-12']] } });
  const [w] = only(checkData({ games: [g], patchChanges: { g: { updated: null, versions: {} } }, now: NOW }), 'patch-changes');
  assert.equal(w.level, 'warn');
  assert.match(w.text, /Patch changes for 7\.3 are not checked\. Read the official update details\./);
  assert.equal(only(checkData({ games: [g], now: NOW }), 'patch-changes')[0].level, 'warn', 'missing file warns too');
  const old = { g: { versions: { '7.2': { checked: true, source: 'https://x.y/z', changes: [] }, '7.3': { checked: false, changes: [] } } } };
  assert.equal(only(checkData({ games: [g], patchChanges: old, now: NOW }), 'patch-changes')[0].level, 'warn');
  const done = { g: { versions: { '7.3': { checked: true, source: 'https://x.y/z', changes: [] } } } };
  assert.equal(only(checkData({ games: [g], patchChanges: done, now: NOW }), 'patch-changes')[0].level, 'ok');
});

test('patch changes: nothing for a game without the feature or without a started version', () => {
  assert.deepEqual(only(checkData({ games: [game({ patches: { known: [['7.3', '2026-12-01']] } })], now: NOW }), 'patch-changes'), []);
  assert.deepEqual(only(checkData({ games: [game({ features: ['patch-changes'], patches: { known: [['7.4', '2027-01-12']] } })], now: NOW }), 'patch-changes'), []);
  assert.deepEqual(only(checkData({ games: [game({ features: ['patch-changes'] })], now: NOW }), 'patch-changes'), []);
});

test('livestream: warns within 21 days with no entry, quiet beyond, info for an unconfirmed time, ok when confirmed (idea 104)', () => {
  const g = (known, livestream) => game({ patches: { cycle: 42, known }, ...(livestream ? { livestream: { known: livestream } } : {}) });
  const ls = (games) => only(checkData({ games, now: NOW }), 'livestream');
  // current 7.3 (started 2026-12-16), next 7.4 on 2027-01-06 is 19 days away
  const near = ls([g([['7.3', '2026-12-16'], ['7.4', '2027-01-06']])]);
  assert.equal(near.length, 1);
  assert.equal(near[0].level, 'warn');
  assert.equal(near[0].text, 'No livestream date after 7.3. Check the official announcement.');
  // predicted next version (cycle 42) is 40 days away
  assert.deepEqual(ls([g([['7.3', '2026-12-16']])]), []);
  // predicted next version within 21 days
  assert.equal(ls([g([['7.3', '2026-11-20']])])[0].level, 'warn');
  // 22 days away is still quiet
  assert.deepEqual(ls([g([['7.3', '2026-12-16'], ['7.4', '2027-01-09']])]), []);
  // an entry for a version newer than the current one silences the warning; an unconfirmed time is info
  const info = ls([g([['7.3', '2026-12-16'], ['7.4', '2027-01-06']], [{ version: '7.4', date: '2027-01-01', at: '20:00 UTC+8' }])]);
  assert.deepEqual(info.map((f) => f.level), ['info']);
  assert.match(info[0].text, /Livestream time for 7\.4 is not confirmed\./);
  const ok = ls([g([['7.3', '2026-12-16'], ['7.4', '2027-01-06']], [{ version: '7.4', date: '2027-01-01', at: '20:00 UTC+8', confirmed: true }])]);
  assert.deepEqual(ok.map((f) => f.level), ['ok']);
  // an entry for the current or an older version does not count
  assert.equal(ls([g([['7.3', '2026-12-16'], ['7.4', '2027-01-06']], [{ version: '7.3', date: '2026-12-10' }])])[0].level, 'warn');
  // a date only entry (no time) is quiet
  assert.deepEqual(ls([g([['7.3', '2026-12-16'], ['7.4', '2027-01-06']], [{ version: '7.4', date: '2027-01-01' }])]), []);
  // no patches: nothing to check
  assert.deepEqual(ls([game({})]), []);
});

test('checkBosses: info for missing advice, warn for an unknown weekly boss, ok when all have advice', () => {
  const { checkBosses } = require('../electron/data-check.cjs');
  const none = checkBosses({ bosses: [] }, ['a', 'b']);
  assert.deepEqual(none.map((f) => [f.level, f.text]), [['info', '2 bosses have no element advice']]);
  const mixed = checkBosses({ bosses: [{ id: 'a', kind: 'weekly', elements: ['Pyro'] }, { id: 'gone', kind: 'weekly', elements: ['Pyro'] }, { id: 'w', kind: 'world' }] }, ['a', 'b']);
  assert.deepEqual(mixed.map((f) => [f.level, f.text]), [['warn', 'Advice for unknown weekly boss gone'], ['info', '2 bosses have no element advice']]);
  const ok = checkBosses({ bosses: [{ id: 'a', kind: 'weekly', avoid: ['Pyro'] }, { id: 'w', kind: 'world', elements: ['Hydro'] }] }, ['a']);
  assert.deepEqual(ok.map((f) => f.level), ['ok']);
  assert.deepEqual(checkBosses(null, null).map((f) => f.level), ['ok']);
  const all = checkData({ games: [], bosses: { bosses: [] }, weeklyIds: ['a'], now: NOW });
  assert.equal(all.filter((f) => f.what === 'bosses').length, 1);
});

test('checkBosses: duplicate weekly ids (many materials per boss) count each boss once', () => {
  const { checkBosses } = require('../electron/data-check.cjs');
  const ids = ['a', 'a', 'a', 'b', 'b', 'c'];
  assert.deepEqual(checkBosses({ bosses: [] }, ids).map((f) => f.text), ['3 bosses have no element advice']);
  const some = checkBosses({ bosses: [{ id: 'a', kind: 'weekly', elements: ['Pyro'] }] }, ids);
  assert.deepEqual(some.map((f) => f.text), ['2 bosses have no element advice']);
});

test('checkBosses: an unknown element is a warning and does not count as advice', () => {
  const { checkBosses } = require('../electron/data-check.cjs');
  const out = checkBosses({ bosses: [{ id: 'a', kind: 'weekly', elements: ['Imaginary'] }, { id: 'w', kind: 'world', avoid: ['Quantum', 'Pyro'] }] }, ['a'], 'genshin', ['Pyro', 'Hydro']);
  assert.deepEqual(out.map((f) => [f.level, f.text]), [['warn', 'Unknown element Imaginary for boss a'], ['warn', 'Unknown element Quantum for boss w'], ['info', '1 bosses have no element advice']]);
  assert.equal(out.some((f) => f.level === 'ok'), false);
});

test('scripts/data-check.cjs runs in a plain Node process without crashing on import (offline)', () => {
  const { spawnSync } = require('node:child_process');
  const path = require('node:path');
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'data-check.cjs'), '--offline'], {
    encoding: 'utf8', timeout: 60000, env: { ...process.env, NODE_OPTIONS: '' },
  });
  assert.doesNotMatch(r.stderr, /ERR_IMPORT_ATTRIBUTE_MISSING|ERR_MODULE_NOT_FOUND|SyntaxError/);
  assert.match(r.stdout, /Star Rail characters: HoYoWiki check skipped/, r.stderr);
});

test('genshin element names in the CommonJS data file match the UI list', async () => {
  const names = require('../src/data/genshin-elements.json');
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'games', 'genshin.js'), 'utf8');
  const ui = [...src.slice(src.indexOf('export const ELEMENTS'), src.indexOf('const ICON')).matchAll(/\['(\w+)', '\w+'\]/g)].map((m) => m[1]);
  assert.deepEqual(names, ui);
});

// Idé 136: faste månedlige frister i spillfilen gir info-rader som ber om bekreftelse; tom eller manglende liste gir ingen.
test('checkExpiring: shop and claim entries give info rows, empty or missing expiring gives none', () => {
  const expiring = [
    { id: 'shop', name: "Paimon's Bargains", kind: 'shop', monthly: 1, at: '04:00 UTC+1' },
    { id: 'pass', name: 'Battle pass', kind: 'claim', monthly: 15, at: '04:00 UTC+1' },
  ];
  const rows = checkData({ games: [game({ expiring })], now: NOW }).filter((r) => r.what === 'expiring');
  assert.deepEqual(rows, [
    { level: 'info', game: 'g', what: 'expiring', text: "Paimon's Bargains: shop closes on day 1 at 04:00 UTC+1. Confirm this against the game." },
    { level: 'info', game: 'g', what: 'expiring', text: 'Battle pass: claim ends on day 15 at 04:00 UTC+1. Confirm this against the game.' },
  ]);
  assert.deepEqual(checkData({ games: [game({ expiring: [] })], now: NOW }).filter((r) => r.what === 'expiring'), []);
  assert.deepEqual(checkData({ games: [game()], now: NOW }).filter((r) => r.what === 'expiring'), []);
  assert.deepEqual(checkData({ games: [game({ expiring: 'x' })], now: NOW }).filter((r) => r.what === 'expiring'), [], 'not a list');
});
