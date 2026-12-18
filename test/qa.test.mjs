import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_VIEWS, routeKey, shotName, normHash, nextRoutes, isNoise, pageIssues, perfIssues, axeIssues, diffStatus, diffMarkdown, issuesMarkdown, CHANGED } from '../scripts/qa/lib.mjs';

test('routeKey: ids collapse, views stay apart', () => {
  assert.equal(routeKey('#/'), 'home');
  assert.equal(routeKey('#'), 'home');
  assert.equal(routeKey('#/game/genshin/characters/albedo/talents'), 'game/genshin/characters/*/talents');
  assert.equal(routeKey('#/game/genshin/characters/amber'), routeKey('#/game/genshin/characters/albedo'));
  assert.equal(routeKey('#/game/genshin/codex/x'), 'game/genshin/codex/*');
  assert.notEqual(routeKey('#/game/genshin/pulls/luck'), routeKey('#/game/genshin/pulls/pity'));
  assert.notEqual(routeKey('#/game/hsr/pulls'), routeKey('#/game/genshin/pulls'));
  assert.equal(routeKey('#/insights/report/2026-12'), 'insights/report/#');
  // Skannevisningene på Characters er egne sider, ikke en karakter: de skal ikke ta plassen til characters/*.
  assert.equal(routeKey('#/game/genshin/characters/scan-status'), 'game/genshin/characters/scan-status');
  assert.equal(routeKey('#/game/genshin/characters/friendship'), 'game/genshin/characters/friendship');
  // Sidemeny-visninger under Characters (CHARACTER_VIEWS i src/workspace.js), f.eks. Patch changes (idé 98).
  assert.equal(routeKey('#/game/genshin/characters/patch-changes'), 'game/genshin/characters/patch-changes');
  assert.ok(ITEM_VIEWS.includes('roster'));
  assert.equal(routeKey('#/game/genshin/characters/albedo/talents'), 'game/genshin/characters/*/talents');
  const seen = new Set(); const q = new Set();
  assert.deepEqual(nextRoutes(['#/game/genshin/characters/scan-status', '#/game/genshin/characters/albedo'], seen, q), ['#/game/genshin/characters/scan-status', '#/game/genshin/characters/albedo']);
  assert.equal(routeKey('#/insights/timeline/2024'), routeKey('#/insights/timeline/2025'));
});

test('shotName is a safe, stable file name', () => {
  assert.equal(shotName('#/'), 'home');
  assert.equal(shotName('#/game/genshin/characters/albedo/talents'), 'game_genshin_characters_x_talents');
  assert.equal(shotName('#/insights/report/2026-12'), 'insights_report_n');
  assert.equal(shotName('#/game/petit-planet'), 'game_petit-planet');
});

test('nextRoutes: internal, new page types only, no tray', () => {
  const seen = new Set(['home']); const queued = new Set();
  const out = nextRoutes(['#/', '#', '#/game/genshin/', '#/game/genshin', '#/tray', 'https://x.com', '#/game/genshin/characters/a', '#/game/genshin/characters/b'], seen, queued);
  assert.deepEqual(out, ['#/game/genshin', '#/game/genshin/characters/a']);
  assert.deepEqual(nextRoutes(['#/game/genshin/characters/c'], seen, queued), []);
  assert.equal(normHash(''), '#/');
  assert.equal(normHash('#/settings/'), '#/settings');
});

test('pageIssues: clean page has none', () => {
  assert.deepEqual(pageIssues('#/settings', { hash: '#/settings', h1: 'Settings', text: 'Settings and more text here', textLength: 40, overflowX: 0, brokenImages: [], errors: [] }), []);
});

test('pageIssues: crash, blank, bad text, overflow, images, errors, dead links', () => {
  const kinds = (req, info) => pageIssues(req, { hash: req, h1: '', text: 'ok text that is long enough', textLength: 40, overflowX: 0, ...info }).map((i) => i.kind);
  assert.deepEqual(kinds('#/a', { crashed: true }), ['crash']);
  assert.deepEqual(kinds('#/a', { textLength: 3, text: '' }), ['blank']);
  assert.deepEqual(kinds('#/a', { text: 'Total NaN h, undefined and NaN' }), ['bad-text']);
  assert.match(pageIssues('#/a', { text: 'NaN undefined NaN', textLength: 40 })[0].detail, /NaN, undefined/);
  assert.deepEqual(kinds('#/a', { text: 'Nancy and undefinedness' }), []);
  assert.deepEqual(kinds('#/a', { overflowX: 40 }), ['overflow']);
  assert.deepEqual(kinds('#/a', { squeezed: ['No Windows popups in this window.'] }), ['squeezed']);
  assert.deepEqual(kinds('#/a', { overflowX: 1 }), []);
  assert.deepEqual(kinds('#/a', { brokenImages: ['./icons/x.png', 'https://cdn/x.png'] }), ['image']);
  assert.deepEqual(kinds('#/a', { errors: ['TypeError: x', 'Failed to load resource: net::ERR_TUNNEL_CONNECTION_FAILED'] }), ['error']);
  assert.deepEqual(kinds('#/nope', { hash: '#/', h1: 'Home' }), ['dead-link']);
  assert.deepEqual(kinds('#/', { hash: '#/', h1: 'Home' }), []);
  assert.deepEqual(kinds('#/home/week', { hash: '#/home/week', h1: 'Home' }), []);
  assert.deepEqual(kinds('#/collection', { hash: '#/game/genshin/collection', h1: 'Genshin Impact' }), []);
});

test('isNoise: network and Chromium noise only', () => {
  assert.equal(isNoise('Failed to load resource: net::ERR_INTERNET_DISCONNECTED'), true);
  assert.equal(isNoise('Uncaught TypeError: x is undefined'), false);
});

test('perfIssues: over budget, missing values', () => {
  assert.deepEqual(perfIssues({ startupMs: 900, memoryMB: 400 }, { startupMs: 1000, memoryMB: 500 }), []);
  assert.match(perfIssues({ startupMs: 1200, memoryMB: 400 }, { startupMs: 1000 })[0].detail, /startupMs 1200 is over the budget of 1000/);
  assert.match(perfIssues({}, { memoryMB: 1 })[0].detail, /not measured/);
  assert.deepEqual(perfIssues({ startupMs: 1 }, null), []);
});

test('axeIssues: short lines per rule', () => {
  const out = axeIssues('#/', [{ id: 'color-contrast', help: 'Contrast', nodes: [{ target: ['a', '.b'] }, {}] }, { id: 'label', help: 'Label' }]);
  assert.deepEqual(out.map((i) => i.detail), ['color-contrast (2): Contrast e.g. a .b', 'label (0): Label']);
});

test('diffStatus and diffMarkdown', () => {
  assert.equal(diffStatus(0, 100), 'same');
  assert.equal(diffStatus(CHANGED * 1000, 1000), 'same');
  assert.equal(diffStatus(CHANGED * 1000 + 1, 1000), 'changed');
  assert.equal(diffStatus(5, 0), 'same');
  assert.match(diffMarkdown([{ name: 'home', status: 'same' }]), /No visible changes on 1 pages/);
  const md = diffMarkdown([{ name: 'home', diff: 50, total: 1000, status: 'changed' }, { name: 'new-page', status: 'new' }, { name: 'old', status: 'removed' }]);
  assert.match(md, /1 changed, 1 new, 1 removed \(of 3\)/);
  assert.match(md, /\| home \| 5\.0% of pixels \|/);
});

test('issuesMarkdown', () => {
  assert.equal(issuesMarkdown('Smoke', []), '### Smoke\nNo problems found.');
  assert.match(issuesMarkdown('Smoke', [{ kind: 'crash', hash: '#/a', detail: 'd' }]), /1 problem:\n\n- \*\*crash\*\* `#\/a` d/);
});

test('every Characters view in the menu is a page of its own in the crawl', async () => {
  const { CHARACTER_VIEWS } = await import('../src/workspace.js');
  const { ITEM_VIEWS } = await import('../scripts/qa/lib.mjs');
  for (const v of CHARACTER_VIEWS) assert.ok(ITEM_VIEWS.includes(v), `${v} must be in ITEM_VIEWS, or it hides the character pages from the crawl`);
});
