import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';
import { whenText, backupItem, bannersItem, scannerItem, errorsItem, items, BACKUP_LATE } from '../src/footerStatus.js';

const at = (d, h = 0, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = at(20, 15, 0);
const H = 3600 * 1000;

test('whenText: today, yesterday, older, around midnight', () => {
  assert.equal(whenText(at(20, 14, 5), NOW), 'today 14:05');
  assert.equal(whenText(at(19, 9, 3), NOW), 'yesterday 09:03');
  assert.equal(whenText(at(18, 14, 5), NOW), '18 Dec');
  assert.equal(whenText(at(19, 23, 59), at(20, 0, 1)), 'yesterday 23:59');
  assert.equal(whenText(at(20, 0, 0), at(20, 0, 1)), 'today 00:00');
  assert.equal(whenText(at(18, 23, 59), at(20, 0, 1)), '18 Dec');
});

test('backupItem', () => {
  const none = { id: 'backup', text: 'No backup yet', tone: 'due', href: '#/settings/data' };
  assert.deepEqual(backupItem([], NOW), none);
  assert.deepEqual(backupItem(undefined, NOW), none);
  assert.deepEqual(backupItem([{ at: 'x' }, {}, { at: NaN }], NOW), none);
  assert.deepEqual(backupItem([{ at: at(20, 4) }], NOW), { id: 'backup', text: 'Backed up today 04:00', tone: '', href: null });
  assert.equal(backupItem([{ at: at(19, 4) }], NOW).text, 'Backed up yesterday 04:00');
  const t47 = backupItem([{ at: NOW - 47 * H }], NOW);
  assert.equal(t47.tone, '');
  assert.match(t47.text, /^Backed up /);
  const t49 = backupItem([{ at: NOW - 49 * H }], NOW);
  assert.equal(t49.tone, 'due');
  assert.match(t49.text, /^Last backup /);
  assert.equal(t49.href, '#/settings/data');
  assert.equal(backupItem([{ at: NOW - BACKUP_LATE - 1 }], NOW).tone, 'due');
  const fail = { id: 'backup', text: 'Backup failed', tone: 'neg', href: '#/settings/data' };
  assert.deepEqual(backupItem([], NOW, true), fail);
  assert.deepEqual(backupItem([{ at: at(20, 4) }], NOW, true), fail);
  assert.equal(backupItem([{ at: at(18, 4) }, { at: at(20, 4) }], NOW).text, 'Backed up today 04:00');
});

test('items passes health.backupFailed to the backup item', () => {
  const st = base({ backups: [{ at: at(20, 4) }] });
  const backup = (health) => items({ ...st, health }, NOW).find((i) => i.id === 'backup');
  assert.equal(backup({ backupFailed: true }).text, 'Backup failed');
  assert.equal(backup({ backupFailed: false }).tone, '');
  assert.equal(backup(undefined).tone, '');
});

test('bannersItem is calm and never a link', () => {
  assert.equal(bannersItem(null, NOW).text, 'Banners not checked yet');
  assert.equal(bannersItem(0, NOW).text, 'Banners not checked yet');
  assert.equal(bannersItem(at(20, 14, 5), NOW).text, 'Banners checked today 14:05');
  assert.equal(bannersItem(at(19, 14, 5), NOW).text, 'Banners checked yesterday 14:05');
  assert.equal(bannersItem(at(10, 14, 5), NOW).text, 'Banners checked 10 Dec');
  for (const v of [null, NOW, at(1)]) { const i = bannersItem(v, NOW); assert.equal(i.tone, ''); assert.equal(i.href, null); }
});

const games = [{ id: 'genshin', name: 'Genshin Impact', short: 'Genshin' }, { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail' }];
const failed = Array.from({ length: 5 }, (_, i) => ({ game: 'genshin', screen: 'a', status: i < 3 ? 'failed' : 'saved', at: NOW - i * 1000 }));
const base = (o = {}) => ({ games, settings: { scanner: true }, scanner: { genshin: { running: false }, hsr: { running: false } }, scanlog: { entries: [] }, ...o });

test('scannerItem: five branches and their order', () => {
  assert.equal(scannerItem(base({ settings: { scanner: false } })).text, 'Scanner off');
  assert.equal(scannerItem(base({ scanner: { genshin: { running: true, yields: true }, hsr: {} } })).text, 'Scanner paused');
  assert.equal(scannerItem(base({ settings: { scanner: false }, scanner: { genshin: { running: true, yields: true } } })).text, 'Scanner off');
  const warn = scannerItem(base({ scanner: { genshin: { running: true }, hsr: {} }, scanlog: { entries: failed } }));
  assert.deepEqual(warn, { id: 'scanner', text: 'Scanner may not match', tone: 'neg', href: '#/game/genshin/scanner/health' });
  assert.equal(scannerItem(base({ scanner: { genshin: { running: true }, hsr: {} } })).text, 'Scanner on · Genshin');
  assert.equal(scannerItem(base()).text, 'Scanner idle');
  assert.equal(scannerItem(base({ scanner: { genshin: { running: true, yields: true } }, scanlog: { entries: failed } })).text, 'Scanner paused');
});

test('scannerItem: no readers gives null, first running game in games order wins', () => {
  assert.equal(scannerItem(base({ scanner: {} })), null);
  assert.equal(scannerItem({ games }), null);
  const two = scannerItem(base({ scanner: { hsr: { running: true }, genshin: { running: true } } }));
  assert.equal(two.text, 'Scanner on · Genshin');
});

test('errorsItem', () => {
  assert.deepEqual(errorsItem(0), { id: 'errors', text: 'No new errors', tone: '', href: null });
  assert.deepEqual(errorsItem(1), { id: 'errors', text: '1 new error', tone: 'neg', href: '#/settings/data' });
  assert.equal(errorsItem(2).text, '2 new errors');
  for (const v of ['3', NaN, undefined, null, -2]) assert.equal(errorsItem(v).text, 'No new errors');
});

test('items: order, nulls dropped, update optional', () => {
  const st = base({ update: { status: 'current' }, backups: [{ at: at(20, 4) }], health: { bannersAt: at(20, 14, 5), newErrors: 1 } });
  assert.deepEqual(items(st, NOW).map((i) => i.id), ['update', 'backup', 'banners', 'scanner', 'errors']);
  const quiet = items({ ...st, update: null, scanner: {} }, NOW);
  assert.deepEqual(quiet.map((i) => i.id), ['backup', 'banners', 'errors']);
  assert.deepEqual(items({}, NOW).map((i) => i.id), ['backup', 'banners', 'errors']);
});

test('Footer renders the status group', async () => {
  const status = [
    { id: 'update', text: 'Up to date', tone: 'pos', href: null },
    { id: 'backup', text: 'Last backup 17 Dec', tone: 'due', href: '#/settings/data' },
    { id: 'banners', text: 'Banners checked today 14:05', tone: '', href: null },
    { id: 'errors', text: '1 new error', tone: 'neg', href: '#/settings/data' },
  ];
  const html = await render('../../src/Footer.jsx', { version: '0.1.8', update: { status: 'current' }, seen: '', status });
  assert.match(html, /<div class="foot-health" aria-label="Atlas status">/);
  assert.match(html, /<span class="foot-status pos">Up to date<\/span>/);
  assert.match(html, /<a class="foot-status due" href="#\/settings\/data">Last backup 17 Dec<\/a>/);
  assert.match(html, /<a class="foot-status neg" href="#\/settings\/data">1 new error<\/a>/);
  assert.match(html, /<span class="foot-status quiet">Banners checked today 14:05<\/span>/);
  assert.equal((html.match(/foot-status/g) || []).length, 4);
  assert.equal((html.match(/quiet/g) || []).length, 1);
  const c = classes(html);
  assert.ok(!c.has('btn') && !c.has('chip'));
  assert.match(html, /<button class="text-btn">Keyboard shortcuts<\/button>/);
  assert.match(html, /Atlas 0\.1\.8/);
  assert.doesNotMatch(html, /\bago\b/);
});

test('Footer without status still renders, with no group when nothing to show', async () => {
  const html = await render('../../src/Footer.jsx', { version: '0.1.8', update: null, seen: '' });
  assert.ok(!html.includes('foot-health'));
  assert.match(html, /Keyboard shortcuts/);
});
