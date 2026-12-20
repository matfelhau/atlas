import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';
import {
  CHANGELOG, AREAS, baseVersion, isPreviewVersion, pickVersion, counts, groupByArea, dateText, changesText,
  versionSub, seenKey, seenOnShow, MAX_ITEMS, hasUnseen, versionLabel, updateText, problems,
} from '../src/changelog.js';
import { search } from '../src/nav.js';

const require = createRequire(import.meta.url);
const settings = require('../electron/settings.cjs');

const it = (type, area, text) => ({ type, area, text });
const log = [
  { version: '0.2.0', status: 'preview', date: '2027-01-10', highlights: [{ title: 'Big', text: 'Thing.' }], items: [it('fixed', 'Home', 'Fix A'), it('new', 'Games', 'New B'), it('new', 'Home', 'New C'), it('improved', 'Home', 'Better D')] },
  { version: '0.1.0', status: 'released', date: '2027-01-01', highlights: [], items: [it('new', 'Home', 'First')] },
];

test('the real changelog passes the format check', () => {
  assert.deepEqual(problems(CHANGELOG), []);
  assert.ok(CHANGELOG.length >= 4);
});

test('the changelog covers the app version in package.json', () => {
  const pkg = require('../package.json');
  const versions = CHANGELOG.map((e) => e.version);
  // Versjonen som er ute (package.json) eller den som er på vei (Preview = neste patch) må stå i loggen.
  const [ma, mi, pa] = pkg.version.split('.').map(Number);
  assert.ok(versions.includes(pkg.version) || versions.includes(`${ma}.${mi}.${pa + 1}`), `changelog lacks ${pkg.version}`);
});

test('format check catches the usual mistakes', () => {
  const bad = [
    { version: '1.0', status: 'beta', date: '18.12.2026', highlights: [{}, {}, {}, {}], items: [it('new', 'Nowhere', 'ends with a full stop.'), it('oops', 'Home', 'Fix (#12)'), it('new', 'Home', 'Fix (#12)')] },
    { version: '0.9.0', status: 'preview', date: '2027-01-01', highlights: [], items: [] },
  ];
  const p = problems(bad).join('\n');
  for (const re of [/x\.y\.z/, /status must be/, /YYYY-MM-DD/, /at most 3/, /title and text/, /bad area "Nowhere"/, /bad type "oops"/, /no full stop/, /capital letter/, /duplicate line/, /preview versions must come before released/, /at least one item/, /newest version must come first/]) assert.match(p, re);
  assert.match(problems([log[0], log[0]]).join('\n'), /duplicate version/);
});

test('the log is split into versions: several previews on top, a cap per version', () => {
  const many = Array.from({ length: MAX_ITEMS + 1 }, (_, i) => it('new', 'Home', `Line ${i}`));
  const v = (version, status, date, items) => ({ version, status, date, highlights: [], items });
  assert.deepEqual(problems([v('0.2.1', 'preview', '2027-01-11', [it('new', 'Home', 'A')]), log[0], log[1]]), []);
  assert.match(problems([v('0.2.1', 'preview', '2027-01-11', many)]).join('\n'), /at most \d+ lines per version/);
  assert.deepEqual(problems([v('0.2.1', 'preview', '2027-01-11', many.slice(0, MAX_ITEMS))]), []);
  assert.match(problems([log[1], v('0.0.9', 'preview', '2026-12-01', [it('new', 'Home', 'A')])]).join('\n'), /preview versions must come before released/);
});

test('the real changelog keeps every version under the cap and the newest preview is the next patch', () => {
  for (const e of CHANGELOG) assert.ok(e.items.length <= MAX_ITEMS, `${e.version} has ${e.items.length} lines`);
  const pkg = require('../package.json');
  const [ma, mi, pa] = pkg.version.split('.').map(Number);
  if (CHANGELOG[0].status === 'preview') assert.equal(CHANGELOG[0].version, `${ma}.${mi}.${pa + 1}`);
  else assert.equal(CHANGELOG[0].version, pkg.version);
});

test('versions: base, preview and which one to open', () => {
  assert.equal(baseVersion('0.1.3-preview.186'), '0.1.3');
  assert.equal(baseVersion(''), '');
  assert.equal(baseVersion(undefined), '');
  assert.equal(isPreviewVersion('0.1.3-preview.2'), true);
  assert.equal(isPreviewVersion('0.1.2'), false);
  assert.equal(pickVersion(log, '0.1.0', '0.2.0').version, '0.1.0');
  assert.equal(pickVersion(log, 'nope', '0.1.0').version, '0.1.0');
  assert.equal(pickVersion(log, '', '9.9.9').version, '0.2.0');
  assert.equal(pickVersion([], '', ''), null);
});

test('counts and grouping: fixed areas order, new before improved before fixed, filter', () => {
  assert.deepEqual(counts(log[0].items), { all: 4, new: 2, improved: 1, fixed: 1 });
  const g = groupByArea(log[0].items);
  assert.deepEqual(g.map((x) => x.area), ['Home', 'Games']);
  assert.deepEqual(g[0].items.map((x) => x.text), ['New C', 'Better D', 'Fix A']);
  assert.deepEqual(groupByArea(log[0].items, 'fixed').map((x) => [x.area, x.items.length]), [['Home', 1]]);
  assert.deepEqual(groupByArea([], 'all'), []);
  assert.equal(AREAS.indexOf('Home'), 0);
});

test('dates and labels', () => {
  assert.equal(dateText('2026-12-18'), '18 Dec 2026');
  assert.equal(dateText('2026-01-05', { year: false }), '5 Jan');
  assert.equal(dateText('2026-13-01'), '');
  assert.equal(dateText(null), '');
  assert.equal(changesText(1), '1 change');
  assert.equal(changesText(0), '0 changes');
  assert.equal(versionSub(log[0]), 'Preview · 4 changes');
  assert.equal(versionSub(log[1]), '1 Jan · 1 change');
  assert.equal(versionLabel('0.1.3-preview.186'), 'Atlas 0.1.3 Preview');
  assert.equal(versionLabel('0.1.2'), 'Atlas 0.1.2');
  assert.equal(versionLabel(undefined), 'Atlas');
});

test('the dot is only cleared when the installed version is shown', () => {
  // På 0.2.0 Preview: en eldre versjon via lenke rører ikke prikken; 0.2.0 i lista fjerner den.
  assert.equal(seenOnShow(log[1], '0.2.0-preview.4', log), null);
  assert.equal(seenOnShow(log[0], '0.2.0-preview.4', log), seenKey('0.2.0-preview.4', log));
  assert.equal(seenOnShow(log[1], '0.1.0', log), seenKey('0.1.0', log));
  assert.equal(seenOnShow(log[0], '0.1.0', log), null);
  assert.equal(seenOnShow(null, '0.2.0', log), null);
  assert.equal(seenOnShow(log[0], '', log), seenKey('', log));
});

test('the footer dot: unseen until the newest version and item count are seen', () => {
  assert.equal(seenKey('0.2.0-preview.4', log), '0.2.0:4');
  assert.equal(seenKey('0.1.0', log), '0.1.0:1'); // stabil versjon: bare det den har
  assert.equal(seenKey('', log), '0.2.0:4');
  assert.equal(hasUnseen('', '0.2.0-preview.1', log), true);
  assert.equal(hasUnseen('0.2.0:3', '0.2.0-preview.9', log), true); // nytt punkt i samme Preview-versjon
  assert.equal(hasUnseen('0.2.0:4', '0.2.0-preview.9', log), false);
  assert.equal(hasUnseen('0.1.0:1', '0.1.0', log), false);
  assert.equal(hasUnseen('', '', []), false);
  assert.equal(settings.valid('whatsNewSeen', seenKey('0.1.3')), true);
  assert.equal(settings.valid('whatsNewSeen', 5), false);
  assert.equal(settings.valid('whatsNewSeen', 'x'.repeat(41)), false);
});

test('whatsNewSeen round trip through the settings store, with the length limit', () => {
  const data = {};
  assert.equal(settings.read(data).whatsNewSeen, '');
  assert.equal(settings.write(data, 'whatsNewSeen', '0.1.3:110'), true);
  assert.equal(settings.read(data).whatsNewSeen, '0.1.3:110');
  assert.equal(settings.write(data, 'whatsNewSeen', 'x'.repeat(41)), false);
  assert.equal(settings.read(data).whatsNewSeen, '0.1.3:110');
  assert.equal(settings.read({ settings: { whatsNewSeen: 42 } }).whatsNewSeen, '', 'bad stored value falls back');
});

test('update status text in the footer', () => {
  assert.deepEqual(updateText({ status: 'current' }), { text: 'Up to date', tone: 'pos' });
  assert.equal(updateText({ status: 'ready', version: '0.1.4' }).text, '0.1.4 ready to install');
  assert.equal(updateText({ status: 'downloading' }).text, 'Downloading update');
  assert.equal(updateText({ status: 'error' }).tone, 'neg');
  assert.equal(updateText({ status: 'off' }), null);
  assert.equal(updateText(null), null);
});

test('search finds the What\'s new page', () => {
  assert.ok(search('what', [], []).some((h) => h.href === '#/whats-new'));
});

test('page: version list, highlights, filter chips with counts, rows grouped by area', async () => {
  const html = await render('../../src/pages/WhatsNew.jsx', { log, entry: log[0], filter: 'all' }, 'WhatsNewView');
  const c = classes(html);
  for (const k of ['page', 'page-head', 'row-btn', 'widget', 'w-head', 'chip', 'on', 'wn-type']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('btn'), false);
  assert.match(html, /<button class="row-btn" aria-pressed="true"><span><b>0\.2\.0<\/b><span class="muted small">Preview · 4 changes<\/span>/);
  assert.match(html, /<button class="chip on" aria-pressed="true">All 4<\/button>/);
  for (const t of ['New 2', 'Improved 1', 'Fixed 1', 'Atlas 0.2.0', 'In Preview since 10 Jan 2027', 'Big', 'Thing.']) assert.ok(html.includes(t), t);
  assert.ok(html.indexOf('New C') < html.indexOf('Better D') && html.indexOf('Better D') < html.indexOf('Fix A'));
  assert.match(html, /<span class="wn-type improved">Improved<\/span>/);
});

test('page: released version has no Preview chip or highlights, empty filter and empty log are handled', async () => {
  const old = await render('../../src/pages/WhatsNew.jsx', { log, entry: log[1], filter: 'all' }, 'WhatsNewView');
  assert.ok(!old.includes('>Preview<') && !old.includes('wn-highlights'));
  assert.ok(old.includes('1 Jan 2027'));
  assert.ok(!old.includes('Improved 0'), 'hides chips with no changes');
  const none = await render('../../src/pages/WhatsNew.jsx', { log, entry: log[1], filter: 'fixed' }, 'WhatsNewView');
  assert.ok(none.includes('Nothing matches this filter.'));
  const empty = await render('../../src/pages/WhatsNew.jsx', { log: [], entry: null }, 'WhatsNewView');
  assert.ok(empty.includes('No changes listed yet.'));
});

test('footer: version, What\'s new with dot, shortcuts, update status', async () => {
  const html = await render('../../src/Footer.jsx', { version: '0.1.3-preview.9', update: { status: 'current' }, seen: '' });
  assert.ok(html.includes('Atlas 0.1.3 Preview'));
  assert.match(html, /<a href="#\/whats-new" class="">What&#x27;s new<i class="foot-dot"/);
  assert.match(html, /<button class="text-btn">Keyboard shortcuts<\/button>/);
  assert.match(html, /<span class="foot-status pos">Up to date<\/span>/);
  const seen = await render('../../src/Footer.jsx', { version: '0.1.2', update: null, seen: seenKey('0.1.2'), active: true });
  assert.ok(!seen.includes('foot-dot') && !seen.includes('foot-status'));
  assert.match(seen, /class="on" aria-current="page"/);
});
