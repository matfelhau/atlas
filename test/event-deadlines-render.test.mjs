// Render-test for idé 136 (docs/specs/136.md): Event rewards og Deadlines-panelet bruker delte klasser og riktig tekst.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { render, classes } from './helpers/render.mjs';

const require = createRequire(import.meta.url);
const genshin = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const page = '../../src/pages/EventRewards.jsx';
const H = 3_600_000;
const now = Date.now();
const noop = () => {};
const card = (events) => render(page, { games: [genshin], state: { eventFeed: {}, events: { genshin: events } }, setEvents: noop });
const ev = (id, name, end, reward = 0) => ({ id, name, end, reward });

test('panel: kv-rows, Unknown as muted text, a seg with three choices and a small Save button', async () => {
  const event = { id: 'e1', name: 'Fest', end: now + 24 * H, claim: null, shop: null, left: null, claimed: false };
  const html = await render(page, { event, user: {}, now, onSave: noop }, 'DeadlinesPanel');
  const c = classes(html);
  for (const k of ['kv-row', 'search', 'seg', 'small', 'btn', 'muted']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal((html.match(/class="kv-row"/g) || []).length, 5, 'play, claim, shop, currency left and save');
  for (const t of ['Play by', 'Claim by', 'Shop closes', 'Event currency left']) assert.ok(html.includes(`<span>${t}</span>`), t);
  assert.equal((html.match(/<span class="muted">Unknown<\/span>/g) || []).length, 2, 'claim and shop are Unknown');
  assert.equal((html.match(/type="date"/g) || []).length, 2);
  assert.equal((html.match(/type="time"/g) || []).length, 2);
  const seg = html.match(/<div class="seg small"[^>]*>(.*?)<\/div>/)[1];
  assert.deepEqual([...seg.matchAll(/>([A-Za-z]+)<\/button>/g)].map((m) => m[1]), ['Yes', 'No', 'Unknown']);
  assert.match(html, /<button class="btn small">Save<\/button>/);
  assert.equal(c.has('primary'), false);
  assert.equal(c.has('down'), false);
});

test('panel shows set deadlines as text and marks the saved currency choice', async () => {
  const event = { id: 'e1', name: 'Fest', end: now + 24 * H, claim: now + 48 * H, shop: now + 72 * H, left: 'yes', claimed: false };
  const html = await render(page, { event, user: {}, now, onSave: noop }, 'DeadlinesPanel');
  assert.equal(html.includes('<span class="muted">Unknown</span>'), false);
  assert.match(html, /aria-pressed="true">Yes</);
});

test('stage chips are plain: Check shop for unknown currency, Currency left for Yes, none for No, and no chip down', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const base = { manual: [ev('c', 'Fest C', ended)], claimed: [], rewards: {} };
  const dl = (left) => ({ ...base, deadlines: { c: { name: 'Fest C', end: ended, shop: ended + 120 * H, ...(left ? { left } : {}) } } });
  const unknown = await card(dl(null));
  assert.match(unknown, /<span class="chip">Check shop<\/span>/);
  assert.equal(classes(unknown).has('down'), false);
  assert.equal(unknown.includes('Currency left'), false);
  assert.match(unknown, /Shop closes /);
  const yes = await card(dl('yes'));
  assert.match(yes, /<span class="chip">Currency left<\/span>/);
  assert.equal(yes.includes('Check shop'), false);
  const no = await card(dl('no'));
  assert.equal(no.includes('class="chip"'), false);
  assert.equal(no.includes('Check shop'), false);
});

test('rows show the time text of their stage', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const html = await card({ manual: [ev('a', 'Fest A', now + 24 * H, 420), ev('b', 'Fest B', ended, 300), ev('z', 'Fest Z', ended)], claimed: [], rewards: {},
    deadlines: { b: { name: 'Fest B', end: ended, claim: now + 48 * H } } });
  assert.match(html, /Play by /);
  assert.match(html, /Claim by /);
  assert.equal(html.includes('Fest Z'), false, 'an ended event with no later deadline is not listed');
  assert.equal((html.match(/class="text-btn"[^>]*>Deadlines/g) || []).length, 0, 'no Deadlines text button in a row');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'event-row', 'btn']) assert.ok(c.has(k), `uses .${k}`);
  assert.match(html, /class="widget event-rewards"/);
});

test('an event with no claim or shop date looks as before: Play by, no chip, Unknown in its panel', async () => {
  const html = await card({ manual: [ev('a', 'Fest A', now + 24 * H, 100)], claimed: [], rewards: {}, deadlines: {} });
  assert.match(html, /Play by /);
  assert.equal(html.includes('class="chip"'), false);
});

test('seven open events: six shown, a Show 1 more button (not plain text) with the rest; live event is not hidden behind check-shop events', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const manual = [ev('live', 'Live fest', now + 400 * H, 100)];
  const deadlines = {};
  for (let i = 0; i < 6; i++) { manual.push(ev(`c${i}`, `Ended ${i}`, ended)); deadlines[`c${i}`] = { name: `Ended ${i}`, end: ended, shop: now + (10 + i) * H }; }
  const html = await card({ manual, claimed: [], rewards: {}, deadlines });
  assert.match(html, /<button class="text-btn" aria-expanded="false">Show 1 more<\/button>/);
  assert.equal(html.includes('more open'), false);
  assert.ok(html.includes('Live fest'), 'the live event is in the first six');
  assert.equal(html.includes('Ended 5'), false, 'the last check-shop event is the hidden one');
});

const rows = (html) => html.split('class="event-row evr').slice(1).map((r) => r.split('</div>')[0]);

test('one row per event with name, line, reward field and one small button; no Deadlines text button', async () => {
  const html = await card({ manual: [ev('a', 'Fest A', now + 48 * H, 100), ev('b', 'Fest B', now + 240 * H, 50)], claimed: [], rewards: {}, deadlines: {} });
  const r = rows(html);
  assert.equal(r.length, 2);
  for (const row of r) {
    assert.equal((row.match(/class="event-name"/g) || []).length, 1);
    assert.equal((row.match(/class="evr-end"/g) || []).length, 1);
    assert.equal((row.match(/class="search num"/g) || []).length, 1);
    assert.equal((row.match(/<button class="btn/g) || []).length, 1, 'one action button (the +N fold button is a text button)');
    assert.equal(row.includes('Deadlines'), false);
  }
});

test('deadline parts: soon part is chip strong, later part muted, in order; far single part is muted without Unknown', async () => {
  const end = Math.floor(now / H) * H + 48 * H;
  const html = await card({ manual: [ev('a', 'Fest A', end, 1), ev('b', 'Fest B', now + 240 * H, 1)], claimed: [], rewards: {},
    deadlines: { a: { name: 'Fest A', end, claim: end + 72 * H } } });
  const [a, b] = rows(html);
  // Wide: every deadline on the row (spec 219). Narrow: the soonest one and a +1 button (QA 21.12), both rendered, CSS picks.
  // Genshin's default server note counts as one more hidden item.
  assert.match(a, /<span class="evr-full"><span class="chip strong">Play by [^<]+<\/span> \u00B7 <span class="muted">Claim by [^<]+<\/span><span class="muted"> \u00B7 [^<]+ server<\/span><\/span>/);
  assert.match(a, /<span class="evr-short"><span class="chip strong">Play by [^<]+<\/span> \u00B7 <button class="text-btn" aria-expanded="false" aria-label="All deadlines for Fest A: Play by [^"]+ \u00B7 Claim by [^"]+ \u00B7 [^"]+ server">\+2<\/button><\/span>/);
  assert.match(a, /class="evr-end" title="Play by [^"]+ \u00B7 Claim by [^"]+"/);
  assert.match(b, /<span class="evr-short"><span class="muted">Play by [^<]+<\/span> \u00B7 <button class="text-btn"[^>]*>\+1<\/button>/);
  assert.match(b, /<span class="muted">Play by [^<]+<\/span>/);
  assert.equal(b.includes('chip strong'), false);
  for (const t of ['Claim by', 'Unknown']) assert.equal(b.includes(t), false);
});

test('ended play with claim in 3 days: Claim by is strong and there is no Play by', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const html = await card({ manual: [ev('a', 'Fest A', ended, 1)], claimed: [], rewards: {}, deadlines: { a: { name: 'Fest A', end: ended, claim: now + 60 * H } } });
  assert.match(html, /<span class="chip strong">Claim by /);
  assert.equal(html.includes('Play by'), false);
});

test('shop part: hidden when currency left is No, shown with Check shop when Unknown', async () => {
  const ended = Math.floor(now / H) * H - 6 * H;
  const dl = (left) => ({ manual: [ev('c', 'Fest C', ended)], claimed: [], rewards: {}, deadlines: { c: { name: 'Fest C', end: ended, shop: now + 120 * H, ...(left ? { left } : {}) } } });
  const no = await card(dl('no'));
  assert.equal(no.includes('Shop closes'), false);
  const unknown = await card(dl(null));
  assert.match(unknown, /Shop closes /);
  assert.match(unknown, /Check shop/);
});

test('mark button: Mark claimed with aria-pressed false and label; Marked claimed and dimmed when claimed; no Claim button', async () => {
  const html = await card({ manual: [ev('a', 'Fest A', now + 48 * H, 1), ev('b', 'Fest B', now + 72 * H, 1)], claimed: ['b'], rewards: {}, deadlines: {} });
  const [a, b] = rows(html);
  assert.match(a, /<button class="btn small" aria-pressed="false" aria-label="Mark Fest A as claimed in Atlas">Mark claimed<\/button>/);
  assert.match(b, /^ done"/);
  assert.match(b, /aria-pressed="true"[^>]*>Marked claimed<\/button>/);
  assert.equal(/>Claimed?<\/button>/.test(html), false);
  assert.equal(/>Claim<\/button>/.test(html), false);
});

test('bottom line and two small buttons, neither primary; at stake chip has no triangle', async () => {
  const html = await card({ manual: [ev('a', 'Fest A', now + 48 * H, 300)], claimed: [], rewards: {}, deadlines: {} });
  const foot = html.match(/<div class="w-foot">(.*?)<\/div>/)[1];
  assert.ok(foot.includes('Atlas does not claim rewards. Claim in the game, then mark it here.'));
  assert.equal((foot.match(/<button class="btn small"/g) || []).length, 2);
  assert.ok(foot.includes('>Deadlines</button>') && foot.includes('>Add event</button>'));
  assert.equal(foot.includes('primary'), false);
  assert.match(html, /<span class="chip down">300 at stake this week<\/span>/);
  assert.equal(/[\u25B2\u25BC]/.test(html), false);
  assert.equal(/\d+:\d+:\d+|countdown/i.test(html), false);
});

test('empty list shows the empty line; no events game renders nothing', async () => {
  const empty = await card({ manual: [], claimed: [], rewards: {}, deadlines: {} });
  assert.ok(empty.includes('No open events. Add one below, or wait for the next list.'));
  const none = await render(page, { games: [{ ...genshin, id: 'x', features: [] }], state: {}, setEvents: noop });
  assert.equal(none.includes('widget'), false);
});

// Spec 219: rows are at most 48 px. Pin the numbers that make it so (measured 46 px at 1440 px wide in Electron).
test('narrow column folds the deadline line with a container query, and keeps it whole when wide', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /^\.event-rewards \{ container-type: inline-size; \}/m);
  assert.match(css, /^\.event-rewards \.evr-short \{ display: none; \}/m);
  // .text-btn is a full-width block by default; inline here, or the +N button wraps and the row grows past 48 px.
  assert.match(css, /^\.event-rewards \.evr-short \.text-btn \{ display: inline; width: auto;/m);
  const q = css.match(/@container \(max-width: 560px\) \{([^@]*?)\n\}/);
  assert.ok(q, 'container query for the narrow column');
  assert.match(q[1], /\.event-rewards \.evr-short \{ display: inline; \}/);
  assert.match(q[1], /\.event-rewards \.evr-full:has\(\+ \.evr-short\) \{ display: none; \}/);
});

test('server note: shown on the wide line, counted in +N and shown in the Deadlines panel', async () => {
  const { shortParts } = await import(new URL('../src/pages/EventRewards.jsx', import.meta.url).href);
  const e = { end: now + 48 * H };
  assert.equal(shortParts(e, now, 'Europe server').hidden, 1);
  assert.equal(shortParts(e, now, '').hidden, 0);
  assert.equal(shortParts({ end: now + 48 * H, claim: now + 120 * H }, now, 'Europe server').hidden, 2);
  const panel = await render(page, { event: e, user: {}, now, server: 'Europe server', onSave: noop }, 'DeadlinesPanel');
  assert.match(panel, /<span>Server<\/span><span class="muted">Europe server<\/span>/);
  const none = await render(page, { event: e, user: {}, now, onSave: noop }, 'DeadlinesPanel');
  assert.equal(none.includes('>Server<'), false);
});

test('event row CSS keeps a row within 48 px: no row gap, 6 px padding, one clipped 16 px line for deadlines', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rule = (sel) => [...css.matchAll(new RegExp(`^${sel.replace(/[.>]/g, '\\$&')} \\{([^}]*)\\}`, 'gm'))].map((m) => m[1]).join(' ');
  const evr = rule('.event-rewards .evr');
  assert.match(evr, /gap: 0 10px/);
  assert.match(evr, /padding-block: 6px/);
  const name = rule('.event-rewards .evr > .event-name');
  assert.match(name, /line-height: 18px/);
  const end = rule('.event-rewards .evr-end');
  assert.match(end, /line-height: 16px/);
  assert.match(end, /white-space: nowrap/);
  assert.match(end, /text-overflow: ellipsis/);
  assert.match(rule('.event-rewards .evr-end .chip'), /margin: 0; padding: 0 8px; line-height: 16px/);
  assert.ok(6 * 2 + 18 + 16 <= 48);
});
