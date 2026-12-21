import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPage } from '../scripts/qa/page-info.mjs';
import { ITEM_VIEWS, routeKey, shotName, normHash, nextRoutes, isNoise, pageIssues, startupTime, STARTUP_TRIES, layoutIssues, sparseData, SPARSE_GAMES, overlaps, perfIssues, axeIssues, diffStatus, diffMarkdown, issuesMarkdown, CHANGED, bigUnknownTodo } from '../scripts/qa/lib.mjs';

// The text fits its own 300px box. Only an ancestor can cut it off (#418).
function inspectText({ width = 200, textWidth = 300, selector = 'h2', within, overflowX = 'hidden', scroll = false, scale = 1 } = {}) {
  const main = {
    innerText: 'Synthetic page with a heading', scrollWidth: 500, clientWidth: 500,
    querySelector: () => null, querySelectorAll: s => s.split(', ').includes(selector) ? [heading] : [],
  };
  const clip = { parentElement: main, overflowX, clientWidth: width, clientLeft: 1, offsetWidth: width + 2,
    getBoundingClientRect: () => ({ left: 9, width: (width + 2) * scale }) };
  const heading = {
    textContent: 'Heading', childElementCount: 0, clientWidth: 300, scrollWidth: 300, overflowX: 'visible',
    parentElement: { parentElement: clip, overflowX: scroll ? 'auto' : 'visible' },
    closest: s => s.split(', ').includes(within), getBoundingClientRect: () => ({ width: 300, height: 20 }),
  };
  const document = {
    querySelector: s => s === 'main' ? main : null, querySelectorAll: () => [],
    createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ left: 10, right: 10 + textWidth, width: textWidth, height: 20 }) }),
  };
  return readPage({ document, location: { hash: '#/' }, getComputedStyle: e => e }).clipped;
}

test('page QA detects text clipped by a narrower ancestor even when the text fits its own box', () => {
  assert.deepEqual(inspectText(), [{ text: 'Heading' }]);
  assert.deepEqual(inspectText({ selector: '.big', overflowX: 'clip' }), [{ text: 'Heading' }]);
  assert.deepEqual(inspectText({ width: 300 }), []);
  assert.deepEqual(inspectText({ textWidth: 150 }), []);
  assert.deepEqual(inspectText({ scale: 2 }), [], 'do not compare scaled coordinates to unscaled clientWidth');
});

test('page QA ignores intentional scrolling, cards and floating content', () => {
  for (const within of ['.card', '.cards', '.menu', '[role="menu"]', 'dialog', '[role="dialog"]']) assert.deepEqual(inspectText({ within }), []);
  assert.deepEqual(inspectText({ scroll: true }), []);
  assert.deepEqual(inspectText({ overflowX: 'scroll' }), []);
});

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

// Paneler oppå hverandre (Sessions og Overview, 2026-12-19): "When you play" var bredere enn kolonnen sin.
test('overlaps: side-by-side panels that cross, not nested or touching ones', () => {
  const p = (name, x, y, w, h, inside) => ({ name, x, y, w, h, inside });
  const left = p('When you play', 0, 0, 340, 300); const right = p('Journal', 316, 0, 600, 200);
  assert.deepEqual(overlaps([left, right]).map(([a, b]) => [a.name, b.name]), [['When you play', 'Journal']]);
  assert.deepEqual(overlaps([p('A', 0, 0, 300, 100), p('B', 316, 0, 300, 100)]), []);
  assert.deepEqual(overlaps([p('A', 0, 0, 300, 100), p('B', 300, 0, 300, 100)]), [], 'touching edges');
  assert.deepEqual(overlaps([p('A', 0, 0, 302, 100), p('B', 300, 0, 300, 100)]), [], '2px or less is rounding');
  assert.deepEqual(overlaps([p('Outer', 0, 0, 600, 400), p('Inner', 10, 10, 200, 100, [0])]), [], 'nested panel');
  assert.deepEqual(overlaps([p('A', 0, 0, 300, 100), p('B', 0, 116, 300, 100)]), [], 'stacked');
});

test('pageIssues: overlapping panels and clipped content', () => {
  const base = { hash: '#/a', h1: '', text: 'ok text that is long enough', textLength: 40, overflowX: 0 };
  const panels = [{ name: 'All time', x: 0, y: 0, w: 340, h: 300 }, { name: 'Last 30 days', x: 316, y: 0, w: 600, h: 200 }];
  const out = pageIssues('#/a', { ...base, panels });
  assert.deepEqual(out.map((i) => i.kind), ['overlap']);
  assert.match(out[0].detail, /"All time" and panel "Last 30 days"/);
  const cut = pageIssues('#/a', { ...base, clipped: [{ panel: 'When you play', by: 38.4 }, { text: 'Mostly Saturdays, 15:00 to 18:0' }] });
  assert.deepEqual(cut.map((i) => i.kind), ['clipped', 'clipped']);
  assert.match(cut[0].detail, /"When you play" by 38px/);
  assert.match(cut[1].detail, /Text is cut off: "Mostly Saturdays/);
});

test('pageIssues: a large Unknown is big-unknown, except on the pages still to convert', () => {
  const info = (hash, bigUnknown) => ({ hash, h1: 'X', text: 'ok text that is long enough', textLength: 40, overflowX: 0, bigUnknown });
  assert.deepEqual(pageIssues('#/game/petit-planet/collections', info('#/game/petit-planet/collections', ['Unknown'])).map((i) => i.kind), ['big-unknown']);
  assert.match(pageIssues('#/game/petit-planet/collections', info('#/x', ['Unknown']))[0].detail, /Large Unknown in a stat/);
  for (const route of ['pulls/odds', 'pulls/savings', 'spending', 'patch-changes', 'livestream', 'endgame', 'gear/rolls']) {
    const hash = '#/game/genshin/' + route;
    assert.deepEqual(pageIssues(hash, info(hash, ['Unknown'])).map(i => i.kind), ['big-unknown']);
  }
  assert.equal(bigUnknownTodo('#/settings/data'), false);
  assert.deepEqual(pageIssues('#/game/genshin/collections', info('#/game/genshin/collections', [])), []);
  assert.equal(bigUnknownTodo('#/game/genshin/journal/plan'), true);
  assert.equal(bigUnknownTodo('#/game/genshin/today'), false);
  assert.equal(bigUnknownTodo('#/game/genshin/achievements'), false);
});

test('layoutIssues: only layout findings, tagged with the width, and not what the page already reported', () => {
  const panels = [{ name: 'All time', x: 0, y: 0, w: 350, h: 200 }, { name: 'Last 30 days', x: 316, y: 0, w: 600, h: 200 }];
  const info = { hash: '#/', h1: 'Home', textLength: 500, text: 'NaN', crashed: false, overflowX: 12, squeezed: [], panels, clipped: [{ panel: 'Profile', by: 3 }], brokenImages: ['x.png'], errors: ['boom'] };
  const found = layoutIssues('#/game/nte', info, 1000);
  assert.deepEqual(found.map((i) => i.kind), ['overflow', 'overlap', 'clipped']);
  assert.ok(found.every((i) => i.hash === '#/game/nte' && i.detail.endsWith('(at 1000 px wide)')));
  // Same finding already reported at the standard width, or at an earlier width: not repeated.
  const base = pageIssues('#/game/nte', { ...info, crashed: false, textLength: 99, text: '', brokenImages: [], errors: [], clipped: [{ panel: 'Profile', by: 9 }] });
  assert.deepEqual(layoutIssues('#/game/nte', info, 1000, base), []);
  assert.deepEqual(layoutIssues('#/game/nte', info, 1600, found), []);
  assert.deepEqual(layoutIssues('#/x', { textLength: 500, overflowX: 0, panels: [], clipped: [] }, 1600), []);
});

test('layoutIssues: a page that is fine at the standard width but blank or crashed at another width is reported', () => {
  const ok = { hash: '#/x', h1: 'X', textLength: 500, text: 'fine', crashed: false, overflowX: 0, squeezed: [], panels: [], clipped: [] };
  const base = pageIssues('#/x', ok);
  assert.deepEqual(base, []);
  const blank = layoutIssues('#/x', { ...ok, textLength: 0 }, 1000, base);
  assert.deepEqual(blank.map((i) => [i.kind, i.hash]), [['blank', '#/x']]);
  assert.match(blank[0].detail, /\(at 1000 px wide\)$/);
  const crash = layoutIssues('#/x', { ...ok, crashed: true, textLength: 0 }, 1600, base);
  assert.deepEqual(crash.map((i) => i.kind), ['crash']);
  assert.match(crash[0].detail, /\(at 1600 px wide\)$/);
});

test('sparseData: demo off and one short session per game, all in the past', () => {
  const now = Date.UTC(2026, 11, 19, 12);
  const d = sparseData(now);
  assert.equal(d.settings.demo, false);
  assert.deepEqual(d.sessions.map((s) => s.game), SPARSE_GAMES);
  assert.ok(SPARSE_GAMES.includes('nte') && SPARSE_GAMES.includes('genshin'));
  for (const s of d.sessions) { assert.equal(s.end - s.start, 240_000); assert.ok(s.end < now); }
});

test('startupTime: median of the valid starts, so one outlier is tolerated and two slow starts fail', () => {
  const budget = { startupMs: 8000 };
  const issues = (times) => perfIssues({ startupMs: startupTime(times) }, budget);
  assert.equal(STARTUP_TRIES, 3);
  assert.equal(startupTime([9794, 3100, 3300]), 3300);
  assert.deepEqual(issues([9794, 3100, 3300]), []);
  assert.equal(startupTime([9800, 9100, 7900]), 9100);
  assert.equal(issues([9800, 9100, 7900]).length, 1);
  assert.equal(startupTime([4000]), 4000);
  assert.equal(startupTime([NaN, 0, 5000, 7000]), 6000);
  assert.ok(Number.isNaN(startupTime([])));
  assert.equal(issues([]).length, 1);
});

test('pageIssues: an event reward row taller than 48 px is reported (spec 219)', () => {
  const base = { hash: '#/home', h1: 'Home', textLength: 500, text: '', overflowX: 0, panels: [], clipped: [] };
  assert.deepEqual(pageIssues('#/home', { ...base, eventRows: [46, 48] }), []);
  const [i] = pageIssues('#/home', { ...base, eventRows: [46, 61.2] });
  assert.equal(i.kind, 'tall-row');
  assert.match(i.detail, /61\.2px/);
  assert.deepEqual(layoutIssues('#/home', { ...base, eventRows: [90] }, 1000).map((x) => x.kind), ['tall-row']);
});
