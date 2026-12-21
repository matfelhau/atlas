// Render-test for Restore preview (idé 155, docs/specs/155.md): delte klasser, rekkefølge og tekster.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import demo from '../electron/demo.cjs';

const page = '../../src/RestorePreview.jsx';
const empty = () => ({ count: 0, rows: [] });
const none = () => ({ games: empty(), sessions: empty(), builds: empty(), sections: empty() });
const at = new Date(2026, 11, 15, 4, 0).getTime();
const compared = new Date(2026, 11, 18, 21, 14).getTime();
const start = new Date(2026, 11, 16, 21, 10).getTime();
const base = { ok: true, problems: [], at, compared, version: '0.1.3', untouched: [], currentUnknown: [] };
const games = [{ id: 'genshin', short: 'Genshin', name: 'Genshin Impact' }];
const view = (preview) => render(page, { preview, games }, 'RestoreView');

const removed = { ...none(), sessions: { count: 7, rows: Array.from({ length: 5 }, (_, i) => ({ game: 'genshin', start: start - i * 3600000, end: start - i * 3600000 + 6000000 })) }, builds: { count: 1, rows: [{ id: 'furina', name: 'Furina' }] } };
const full = { ...base, groups: { removed, replaced: { ...none(), sections: { count: 1, rows: [{ key: 'wishlist', from: 7, to: 6 }] } }, added: none() } };

test('groups come in order Removed, Replaced, Added with the shared classes', async () => {
  const html = await view(full);
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'stat', 'big', 'label', 'kv-row', 'chip', 'btn', 'ghost', 'small', 'danger']) assert.ok(c.has(k), `uses .${k}`);
  assert.ok(html.indexOf('Will be removed') < html.indexOf('Will be replaced'));
  assert.ok(html.indexOf('Will be replaced') < html.indexOf('Will be added'));
  assert.ok(html.indexOf('>Removed<') < html.indexOf('>Replaced<') && html.indexOf('>Replaced<') < html.indexOf('>Added<'));
  assert.match(html, /Backup from Tue 15 Dec 2026, 04:00 · compared 21:14/);
  assert.match(html, /Genshin · Wed 16 Dec, 21:10 · 1h 40m/);
  assert.match(html, /7 sessions/);
  assert.match(html, /2 more/);
  assert.match(html, /Furina/);
  assert.match(html, /Wishlist · 7 items now, 6 in the backup/);
  assert.match(html, /<span class="chip">0<\/span>/);
  assert.match(html, /Nothing/);
  assert.equal(c.has('primary'), false);
  assert.match(html, /<button class="btn danger">Restore and restart<\/button>/);
  assert.match(html, /<button class="btn">Cancel<\/button>/);
  assert.match(html, /<button class="btn ghost small">Save current data first<\/button>/);
});

test('chip down only on a removed group above zero', async () => {
  assert.match(await view(full), /Will be removed <span class="chip down">8<\/span>/);
  const onlyAdded = { ...base, groups: { removed: none(), replaced: none(), added: { ...none(), builds: { count: 2, rows: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] } } } };
  const html = await view(onlyAdded);
  assert.equal(html.includes('chip down'), false);
  assert.match(html, /Will be added <span class="chip">2<\/span>/);
});

test('matching data shows the matching line and keeps Restore enabled', async () => {
  const html = await view({ ...base, groups: { removed: none(), replaced: none(), added: none() } });
  assert.match(html, /<div class="empty"><span>This backup matches your data\.<\/span><\/div>/);
  assert.equal((html.match(/Nothing/g) || []).length, 3);
  assert.doesNotMatch(html, /Restore and restart<\/button>[^]*disabled/);
  assert.doesNotMatch(html, /class="btn danger" disabled/);
});

test('blocked backup: empty state, problem rows and a disabled danger button', async () => {
  const html = await view({ ok: false, problems: [{ file: 'atlas-data.json', key: 'sessions', reason: 'type' }, { file: 'scans.json', reason: 'unreadable' }] });
  assert.match(html, /<div class="empty"><span>This backup cannot be restored\.<\/span><span class="muted">Part of it could not be read\. Nothing was changed\.<\/span><\/div>/);
  assert.match(html, /atlas-data\.json · Wrong type: sessions/);
  assert.match(html, /scans\.json · Not readable/);
  assert.equal((html.match(/<span class="chip down">Unreadable<\/span>/g) || []).length, 2);
  assert.match(html, /<button class="btn danger" disabled="">Restore and restart<\/button>/);
  assert.equal(html.includes('primary'), false);
  assert.equal(html.includes('kpis'), false);
});

test('current data unknown: Unknown text and no 0 counts', async () => {
  const unk = () => ({ count: null, rows: [] });
  const g = () => ({ games: unk(), sessions: unk(), builds: unk(), sections: unk() });
  const html = await view({ ...base, currentUnknown: ['atlas-data.json', 'scans.json'], groups: { removed: g(), replaced: g(), added: g() } });
  assert.match(html, /Current data: Unknown/);
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div>/);
  assert.equal(html.includes('<div class="big">0<'), false);
  assert.equal(html.includes('matches your data'), false);
  assert.doesNotMatch(html, /class="btn danger" disabled/);
});

test('files missing from the backup say the current ones are kept and list no builds', async () => {
  const html = await view({ ...base, untouched: ['history.json', 'scans.json'], groups: { removed: { ...none(), sessions: { count: 1, rows: [{ game: 'genshin', start, end: start + 60000 }] } }, replaced: none(), added: none() } });
  assert.match(html, /Builds are not in this backup\. Your current builds are kept\./);
  assert.match(html, /Build history is not in this backup\. Your current build history is kept\./);
  assert.equal(html.includes('1 build'), false);
});

test('saved time shows next to the save button', async () => {
  const html = await render(page, { preview: full, saved: '21:15', games }, 'RestoreView');
  assert.match(html, /Saved 21:15/);
});

test('Cancel calls onCancel only and touches no window.atlas method', async () => {
  const { createElement } = await import('react');
  const { RestoreView } = await import(new URL('../src/RestorePreview.jsx', import.meta.url).href);
  let calls = 0;
  globalThis.window = { atlas: new Proxy({}, { get: () => () => { calls++; } }) };
  let cancelled = 0;
  const tree = RestoreView({ preview: full, games, onCancel: () => { cancelled++; } });
  const find = (n) => (!n || typeof n !== 'object' ? [] : [n, ...[].concat(n.props?.children ?? []).flatMap(find)]);
  const cancel = find(tree).find((n) => n.type === 'button' && n.props.children === 'Cancel');
  cancel.props.onClick();
  assert.equal(cancelled, 1);
  assert.equal(calls, 0);
  delete globalThis.window;
  void createElement;
});

test('the SHOT demo result has the preview shape: two sessions and one build removed, wishlist replaced', async () => {
  const d = demo.restorePreview(Date.now());
  assert.equal(d.groups.removed.sessions.count, 2);
  assert.equal(d.groups.removed.builds.count, 1);
  assert.deepEqual(d.groups.replaced.sections.rows[0].key, 'wishlist');
  assert.equal(d.groups.added.sessions.count + d.groups.added.builds.count + d.groups.added.games.count + d.groups.added.sections.count, 0);
  const html = await view(d);
  assert.match(html, /Will be removed <span class="chip down">3<\/span>/);
  assert.equal(demo.restoreBackups(Date.now()).length, 1);
});

test('a stale confirmation shows the refreshed preview with a short line', async () => {
  const html = await render(page, { preview: full, games, stale: true }, 'RestoreView');
  assert.match(html, /The backup or your data changed\. Check the new preview and confirm again\./);
  assert.doesNotMatch(await view(full), /data changed/);
});
