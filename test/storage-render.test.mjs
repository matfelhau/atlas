import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import demo from '../electron/demo.cjs';

const page = '../../src/StoragePanel.jsx';
const view = (props) => render(page, props, 'StorageView');
const report = demo.storage(new Date(2026, 11, 18, 21, 14).getTime());

test('filled panel uses the shared classes and lists five rows in order', async () => {
  const html = await view({ report });
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'kv-row', 'meter', 'btn', 'ghost', 'small', 'chip', 'num']) assert.ok(c.has(k), k);
  assert.equal(c.has('primary'), false);
  assert.equal(c.has('danger'), false);
  const names = ['Your data', 'Backups', 'App cache', 'Automatic screenshots', 'Other files'].map((n) => html.indexOf(`<b>${n}</b>`));
  assert.ok(names.every((i) => i > 0) && names.join() === [...names].sort((a, b) => a - b).join());
  assert.match(html, /Measured 21:14/);
  assert.match(html, /Used on this PC/); assert.match(html, /Can be cleared/);
  assert.match(html, /Clean up 210 MB/);
  assert.match(html, /<button class="btn">Open folder<\/button>/);
  assert.match(html, /<button class="btn ghost small">Close<\/button>/);
  assert.equal((html.match(/class="meter"/g) || []).length, 5);
  assert.doesNotMatch(html, /\+/);
  assert.match(html, /3 copies · 560 MB/);
  assert.match(html, /Atlas always keeps the newest backup/);
  assert.equal((html.match(/>Kept</g) || []).length, 2);
  assert.equal((html.match(/>Preview</g) || []).length, 3);
  assert.equal((html.match(/>Delete</g) || []).length, 1);
  assert.doesNotMatch(html, /Delete this backup/);
});

test('unknown kind shows Unknown without a meter and the total says At least', async () => {
  const r = { ...report, exact: false, kinds: report.kinds.map((k) => (k.key === 'shots' ? { ...k, bytes: null } : k)) };
  const html = await view({ report: r });
  assert.match(html, /muted num">Unknown</);
  assert.equal((html.match(/class="meter"/g) || []).length, 4);
  assert.match(html, /At least /);
});

test('empty cache disables Clean up', async () => {
  const r = { ...report, freeable: 0, kinds: report.kinds.map((k) => (k.key === 'cache' ? { ...k, bytes: 0 } : k)) };
  assert.match(await view({ report: r }), /<button class="btn" disabled="">Nothing to clean up<\/button>/);
});

test('confirm row has the only danger button and Keep', async () => {
  const html = await view({ report, confirm: report.backups[1].name });
  assert.match(html, /Delete this backup\?/); assert.match(html, /This cannot be undone\./);
  assert.equal((html.match(/btn danger small/g) || []).length, 1);
  assert.match(html, /<button class="btn danger small">Delete backup<\/button>/);
  assert.match(html, /<button class="btn small">Keep<\/button>/);
  assert.equal(classes(html).has('primary'), false);
  // a protected backup never gets a confirm row
  assert.doesNotMatch(await view({ report, confirm: report.backups[0].name }), /Delete this backup/);
});

test('unreadable backup has chip down, size and Delete but no Preview; freed text shows', async () => {
  const bad = { name: 'atlas-backup-2026-12-13.json', kind: 'daily', day: '2026-12-13', at: 0, bytes: 2048, readable: false, kept: false };
  const html = await view({ report: { ...report, backups: [bad] }, cleaned: 'Freed 600 MB.' });
  assert.match(html, /<span class="chip down">Unreadable<\/span>/);
  assert.match(html, /atlas-backup-2026-12-13\.json/);
  assert.doesNotMatch(html, />Preview</);
  assert.match(html, />Delete</);
  assert.match(html, /Freed 600 MB\./);
});

test('no backups and failed states are .empty', async () => {
  const html = await view({ report: { ...report, backups: [] } });
  assert.match(html, /class="empty"><span>No backup yet\.<\/span><span class="muted">Atlas makes one every day\./);
  const f = await view({ report: null, failed: true });
  assert.match(f, /Storage could not be measured\./); assert.match(f, /Open the data folder to look yourself\./);
  assert.match(await view({ report: null }), /Measuring/);
});

test('Keep calls no delete handler', async () => {
  const mod = await import('../src/StoragePanel.jsx');
  let deleted = 0, kept = 0;
  const tree = mod.StorageView({ report, confirm: report.backups[1].name, onDelete: () => deleted++, onKeep: () => kept++ });
  const buttons = [];
  const walk = (n) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(walk); if (n.type === 'button') buttons.push(n); walk(n.props?.children); };
  walk(tree);
  buttons.find((b) => b.props.children === 'Keep').props.onClick();
  assert.equal(kept, 1); assert.equal(deleted, 0);
});
