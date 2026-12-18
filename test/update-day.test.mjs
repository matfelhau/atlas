import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { updateWindow, defaultChecklist, nextStep, history, clockIn, dateIn, nextVersion, lastVersion, pastVersions, doFirst, dayRows, daysAway, pullsFor, serverOf, versionOf, applyTick, read } from '../src/updateDay.js';
import { menuFor } from '../src/workspace.js';

const require = createRequire(import.meta.url);
const games = require('../electron/games/index.cjs');
const { validate } = games;

const MAINT = { start: '06:00', end: '11:00', confirmed: true };
const genshin = {
  id: 'genshin', features: ['versions'], pulls: { rate: 160 },
  patches: { open: '11:00 UTC+8', known: [['7.1', '2026-09-23', { compensation: 300 }], ['7.2', '2026-11-04'], ['7.3', '2026-12-16'], ['7.4', '2027-01-05', { maintenance: MAINT, compensation: 300, predownload: '2027-01-03' }]] },
};
const T = (iso) => Date.parse(iso);

test('the window converts from server time to local time across DST and the server offset', () => {
  // Winter: Oslo is UTC+1. 06:00 UTC+8 is 22:00Z the day before, so 23:00 local on 4 Jan.
  const w = updateWindow({ date: '2027-01-05', maintenance: MAINT }, 8);
  assert.equal(new Date(w.start).toISOString(), '2027-01-04T22:00:00.000Z');
  assert.equal(new Date(w.end).toISOString(), '2027-01-05T03:00:00.000Z');
  assert.equal(clockIn(w.start, 'Europe/Oslo'), '23:00');
  assert.equal(clockIn(w.end, 'Europe/Oslo'), '04:00');
  // Summer: Oslo is UTC+2, so the same server time lands one hour later locally.
  const s = updateWindow({ date: '2026-07-01', maintenance: MAINT }, 8);
  assert.equal(clockIn(s.start, 'Europe/Oslo'), '00:00');
  assert.equal(dateIn(s.start, 'Europe/Oslo'), 'Wed 1 Jul');
  assert.equal(clockIn(s.end, 'Europe/Oslo'), '05:00');
  // On the DST change day (Oslo 2027-03-28) the server (no DST) is not moved.
  const d = updateWindow({ date: '2027-03-28', maintenance: MAINT }, 8);
  assert.equal(new Date(d.end).toISOString(), '2027-03-28T03:00:00.000Z');
  assert.equal(clockIn(d.end, 'Europe/Oslo'), '05:00');
  // A negative server offset (UTC-5) and a window past midnight.
  const n = updateWindow({ date: '2027-01-05', maintenance: { start: '22:00', end: '03:00', confirmed: true } }, -5);
  assert.equal(new Date(n.start).toISOString(), '2027-01-06T03:00:00.000Z');
  assert.equal(n.end - n.start, 5 * 3_600_000);
  assert.equal(w.compMailAt, w.end);
  assert.equal(w.bannersAt, w.end);
});

test('an unconfirmed or missing maintenance time is marked estimated', () => {
  assert.equal(updateWindow({ date: '2027-01-05', maintenance: MAINT }, 8).estimated, false);
  assert.equal(updateWindow({ date: '2027-01-05', maintenance: { ...MAINT, confirmed: false } }, 8).estimated, true);
  const e = updateWindow({ date: '2027-01-05', server: { open: '11:00' } }, 8);
  assert.equal(e.estimated, true);
  assert.equal(new Date(e.end).toISOString(), '2027-01-05T03:00:00.000Z'); // 11:00 UTC+8
  assert.equal(e.end - e.start, 5 * 3_600_000);
  assert.equal(updateWindow({ date: '2027-01-05' }, 8), null, 'no window and no open time gives null');
  assert.equal(updateWindow(null, 8), null);
  assert.equal(updateWindow({ date: '2027-01-05', maintenance: MAINT }, NaN), null);
});

test('the default checklist has four items, in order, with the sub texts only when known', () => {
  const v = versionOf(genshin, '7.4', 'primos');
  const items = defaultChecklist(v);
  assert.deepEqual(items.map((i) => i.id), ['download', 'compensation', 'event-primos', 'scan-roster']);
  assert.equal(items[0].label, 'Download the 7.4 client');
  assert.equal(items[0].sub, 'Pre-download from Sun 3 Jan');
  assert.equal(items[1].sub, '300 primos, in-game mail');
  assert.equal(items[2].label, 'Collect new-version event primos');
  assert.deepEqual(items.map((i) => i.when), ['before', 'before', 'after', 'before']);
  const bare = defaultChecklist({ name: '7.2' });
  assert.equal(bare[0].sub, null);
  assert.equal(bare[1].sub, null);
});

test('nextStep returns the first open item in order, or null', () => {
  const items = defaultChecklist({ name: '7.4' });
  assert.equal(nextStep(items, {}).id, 'download');
  assert.equal(nextStep(items, { download: true }).id, 'compensation');
  assert.equal(nextStep(items, { download: true, scan_roster: true }).id, 'compensation');
  assert.equal(nextStep(items, { compensation: true }).id, 'download', 'order is the list order, not the tick order');
  assert.equal(nextStep(items, { download: true, compensation: true, 'event-primos': true }).id, 'scan-roster');
  assert.equal(nextStep(items, { download: true, compensation: true, 'event-primos': true, 'scan-roster': true }), null);
  assert.equal(nextStep(items, { download: true, compensation: true }, false).id, 'scan-roster', 'after-update items are skipped before the update');
  assert.equal(nextStep([], {}), null);
  assert.equal(nextStep(null, null), null);
});

test('history marks claimed, missed and unknown, newest first', () => {
  const versions = [{ name: '7.1', date: '2026-09-23', compensation: 300 }, { name: '7.2', date: '2026-11-04' }, { name: '7.3', date: '2026-12-16', compensation: 300 }, { name: '7.0', date: '2026-08-12' }];
  const h = history(versions, { '7.3': { compensation: true, download: true }, '7.2': { download: true } });
  assert.deepEqual(h.map((r) => [r.version, r.state]), [['7.3', 'claimed'], ['7.2', 'missed'], ['7.1', 'unknown'], ['7.0', 'unknown']]);
  assert.equal(h[0].comp, 300);
  assert.equal(h[1].comp, null);
  assert.deepEqual(history(versions, null).map((r) => r.state), ['unknown', 'unknown', 'unknown', 'unknown']);
  assert.deepEqual(history(null, {}), []);
});

test('the next announced version is the first patch not before today, in server time', () => {
  assert.equal(nextVersion(genshin, T('2026-12-18T12:00:00Z')).name, '7.4');
  assert.equal(lastVersion(genshin, T('2026-12-18T12:00:00Z')).name, '7.3');
  // On the day itself it is still the update day, also late in the evening UTC (already the next day at UTC+8).
  assert.equal(nextVersion(genshin, T('2026-12-16T05:00:00Z')).name, '7.3');
  assert.equal(nextVersion(genshin, T('2026-12-16T17:00:00Z')).name, '7.4', 'it is 01:00 on 17 Dec at UTC+8');
  assert.deepEqual(pastVersions(genshin, T('2026-12-18T12:00:00Z')).map((p) => p.name), ['7.1', '7.2', '7.3']);
  assert.equal(pastVersions(genshin, T('2026-12-18T12:00:00Z'))[0].compensation, 300);
});

test('no announced version: nothing is next, the last one is still known', () => {
  const none = { id: 'x', patches: { open: '11:00 UTC+8', known: [['7.3', '2026-12-16']] } };
  assert.equal(nextVersion(none, T('2026-12-18T00:00:00Z')), null);
  assert.equal(lastVersion(none, T('2026-12-18T00:00:00Z')).name, '7.3');
  assert.equal(doFirst(none, {}, T('2026-12-18T00:00:00Z')), null);
  assert.equal(nextVersion({ id: 'y' }, 0), null);
  assert.equal(lastVersion({ id: 'y' }, 0), null);
});

test('days away counts whole server days', () => {
  const v = { date: '2027-01-05' };
  assert.equal(daysAway(v, T('2026-12-18T12:00:00Z'), 8), 18);
  assert.equal(daysAway(v, T('2027-01-05T01:00:00Z'), 8), 0);
  assert.equal(pullsFor(300, 160), 1.9);
  assert.equal(pullsFor(320, 160), 2);
  assert.equal(pullsFor(null, 160), null);
  assert.deepEqual(serverOf(genshin), { open: '11:00', offset: 8 });
  assert.equal(serverOf({ patches: {} }), null);
});

test('ticking and unticking persists per game and version, and a new version starts empty', () => {
  const g = [genshin, { id: 'hsr', patches: { known: [['4.8', '2026-12-23']] } }];
  let all = {};
  all = applyTick(all, g, 'genshin', '7.4', 'download', true);
  all = applyTick(all, g, 'genshin', '7.4', 'compensation', true);
  all = applyTick(all, g, 'hsr', '4.8', 'download', true);
  assert.deepEqual(all, { genshin: { '7.4': { download: true, compensation: true } }, hsr: { '4.8': { download: true } } });
  assert.deepEqual(read(JSON.parse(JSON.stringify(all))), all, 'survives a save and load');
  assert.equal(nextStep(defaultChecklist({ name: '7.3' }), all.genshin['7.3']).id, 'download', 'a version without ticks has a fresh list');
  all = applyTick(all, g, 'genshin', '7.4', 'download', false);
  assert.deepEqual(all.genshin['7.4'], { compensation: true });
  all = applyTick(all, g, 'genshin', '7.4', 'compensation', false);
  assert.equal(all.genshin, undefined, 'an empty version and game are removed');
  assert.deepEqual(all.hsr, { '4.8': { download: true } });
  assert.deepEqual(applyTick(undefined, g, 'genshin', '7.3', 'download', true), { genshin: { '7.3': { download: true } } });
});

test('ticking rejects bad input and never changes the input', () => {
  const g = [genshin];
  const before = { genshin: { '7.4': { download: true } } };
  const copy = structuredClone(before);
  for (const args of [['nope', '7.4', 'download', true], ['genshin', '9.9', 'download', true], ['genshin', '7.4', 'hack', true], ['genshin', '7.4', 'download', 'yes'], ['genshin', '../x', 'download', true], [1, '7.4', 'download', true], ['genshin', '7.4', 'download']])
    assert.equal(applyTick(before, g, ...args), null, JSON.stringify(args));
  assert.equal(applyTick(before, null, 'genshin', '7.4', 'download', true), null);
  applyTick(before, g, 'genshin', '7.4', 'compensation', true);
  assert.deepEqual(before, copy);
});

test('stored data is cleaned and keeps at most 20 versions per game, newest first', () => {
  assert.deepEqual(read(null), {});
  assert.deepEqual(read([]), {});
  assert.deepEqual(read({ genshin: 'x', hsr: { '4.8': { download: true, bogus: true, compensation: false }, 'bad version': { download: true }, '4.7': [] } }), { hsr: { '4.8': { download: true } } });
  const many = {};
  for (let i = 0; i < 25; i++) many[`1.${i}`] = { download: true };
  const kept = Object.keys(read({ g: many }).g);
  assert.equal(kept.length, 20);
  assert.deepEqual(kept.slice(-1), ['1.24']);
  assert.equal(kept.includes('1.4'), false);
  assert.equal(kept.includes('1.5'), true);
  const num = Object.keys(read({ g: { '7.9': { download: true }, '7.10': { download: true } } }).g);
  assert.deepEqual(num, ['7.9', '7.10'], '7.10 is newer than 7.9');
});

test('doFirst feeds Overview: the first open step of the next version, and it moves on when ticked', () => {
  const before = T('2027-01-04T10:00:00Z'); // before the window (starts 22:00Z)
  assert.deepEqual([doFirst(genshin, {}, before).version, doFirst(genshin, {}, before).item.id], ['7.4', 'download']);
  assert.equal(doFirst(genshin, { '7.4': { download: true, compensation: true } }, before).item.id, 'scan-roster');
  assert.equal(doFirst(genshin, { '7.4': { download: true, compensation: true } }, T('2027-01-05T04:00:00Z')).item.id, 'event-primos');
  assert.equal(doFirst(genshin, { '7.4': { download: true, compensation: true, 'event-primos': true, 'scan-roster': true } }, before), null);
});

test('the hour-by-hour rows are in time order and say when a time is estimated', () => {
  const v = versionOf(genshin, '7.4', 'primos');
  const rows = dayRows(v, updateWindow(v, 8));
  assert.deepEqual(rows.map((r) => r.title), ['Servers go down', 'Servers back up', 'Compensation mail arrives', 'New banners start']);
  assert.equal(rows[0].text.includes('Sun 3 Jan'), true);
  const e = versionOf(genshin, '7.3', 'primos');
  assert.equal(dayRows(e, updateWindow(e, 8))[1].text, 'Estimated from the last updates.');
  assert.deepEqual(dayRows(e, null), []);
});

test('game files accept the optional per-patch fields and reject bad ones', () => {
  const base = () => ({ id: 'x', name: 'X', processes: ['x.exe'], accent: '#aabbcc', features: [], patches: { known: [['1.0', '2026-01-01']] } });
  const withExtra = (extra) => ({ ...base(), patches: { known: [['1.0', '2026-01-01', extra]] } });
  assert.doesNotThrow(() => validate(withExtra({ maintenance: MAINT, compensation: 300, predownload: '2025-12-30' })));
  assert.doesNotThrow(() => validate(withExtra({})));
  for (const bad of [{ maintenance: { start: '6am', end: '11:00', confirmed: true } }, { maintenance: { start: '06:00', end: '11:00' } }, { compensation: -1 }, { compensation: 1.5 }, { predownload: 'soon' }, { other: 1 }, 'x'])
    assert.throws(() => validate(withExtra(bad)), /patch 1\.0|bad patch/, JSON.stringify(bad));
  assert.throws(() => validate({ ...base(), patches: { known: [['1.0', '2026-01-01', {}, 1]] } }), /bad patch/);
});

test('Update day is a view of Versions next to Timeline, only for games with versions', () => {
  const m = menuFor({ id: 'genshin', genre: 'gacha' }, ['versions']);
  const item = m[0].items.find((i) => i.key === 'versions');
  assert.deepEqual(item.views.map((v) => [v.key, v.label, v.href]), [['timeline', 'Timeline', '#/game/genshin/versions/timeline'], ['update', 'Update day', '#/game/genshin/versions/update'], ['livestream', 'Livestream', '#/game/genshin/versions/livestream'], ['recap', 'Recap', '#/game/genshin/versions/recap']]);
  assert.equal(m[0].items.some((i) => i.key === 'versions'), true);
  assert.equal(menuFor({ id: 'genshin', genre: 'gacha' }, []).flatMap((s) => s.items).some((i) => i.key === 'versions'), false);
});

test('store: an old data file without updateDay loads, and ticks survive save and load', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const Store = require('../electron/store.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  fs.writeFileSync(path.join(dir, 'atlas-data.json'), JSON.stringify({ version: 1, sessions: [], owned: {} }));
  const a = new Store(dir);
  assert.deepEqual(a.data.updateDay, {});
  a.data.updateDay = applyTick(a.data.updateDay, [genshin], 'genshin', '7.4', 'compensation', true);
  a.flush();
  assert.deepEqual(new Store(dir).data.updateDay, { genshin: { '7.4': { compensation: true } } });
});

test('an estimated window is shown with "~", a confirmed one without, and a missing one as a dash', async () => {
  const { windowLabel } = await import('../src/updateDay.js');
  const clock = (t) => `t${t}`;
  assert.equal(windowLabel({ start: 1, end: 2, estimated: true }, clock), '~t1 – t2');
  assert.equal(windowLabel({ start: 1, end: 2, estimated: false }, clock), 't1 – t2');
  assert.equal(windowLabel(null, clock), '–');
  assert.equal(windowLabel({ start: NaN, end: 2, estimated: true }, clock), '–');
});
