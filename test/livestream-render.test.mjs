// Render test for Versions › Livestream (docs/specs/104.md): shared classes and UI text.
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/Livestream.jsx';
const base = { id: 'g', name: 'G', patches: { known: [['7.2', '2026-11-04'], ['7.3', '2026-12-16'], ['7.4', '2027-01-27']] } };
const withStream = (entry) => ({ ...base, livestream: { known: [entry] } });
const none = () => {};
const text = (html) => html.replace(/<[^>]+>/g, ' ');

test('uses the shared classes and has no countdown', async () => {
  const html = await render(page, { game: base, boards: {}, setBoard: none });
  const c = classes(html);
  for (const k of ['kpis', 'big', 'label', 'widget', 'w-head', 'w-note', 'kv-row', 'search', 'btn', 'small', 'chip', 'empty']) assert.ok(c.has(k), `uses .${k}`);
  assert.equal(c.has('primary'), false, 'no primary button');
  assert.equal(/countdown|in \d+ days|days away/i.test(html), false);
  assert.equal(html.includes('+'), false, 'no plus in the page');
  assert.match(html, /placeholder="Code from the stream"/);
  assert.match(html, /placeholder="Character, weapon or event"/);
  assert.match(html, /Typed in by you/);
  assert.match(html, /Redeem codes in game\. Atlas does not know when they expire\./);
});

test('no entry: Unknown and Not announced yet, and both empty states', async () => {
  const html = await render(page, { game: base, boards: {}, setBoard: none });
  assert.match(html, /<div class="big muted"><span class="muted" role="img" aria-label="Unknown">\u2014<\/span><\/div><div class="label">Livestream<\/div>/);
  assert.match(html, /<p class="muted">Not announced yet\.<\/p>/);
  assert.match(html, /No codes yet\./);
  assert.match(html, /Type the codes in as they are shown in the stream\./);
  assert.match(html, /No reveals noted\./);
  assert.match(html, /Add what was shown and mark what you want\./);
  assert.match(html, /0 want, 0 maybe, 0 skip/);
  assert.equal(html.includes('Estimated') || html.includes('Confirmed'), false);
});

test('the version picker shows the four newest, newest selected', async () => {
  const many = { ...base, patches: { known: [['7.0', '2026-01-01'], ['7.1', '2026-02-01'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16'], ['7.4', '2027-01-27']] } };
  const html = await render(page, { game: many, boards: {}, setBoard: none });
  assert.match(html, /<button class="chip on" aria-pressed="true">7\.4<\/button><button class="chip" aria-pressed="false">7\.3<\/button><button class="chip" aria-pressed="false">7\.2<\/button><button class="chip" aria-pressed="false">7\.1<\/button>/);
  assert.equal(html.includes('>7.0<'), false);
});

test('date only: the date and Time unknown', async () => {
  const html = await render(page, { game: withStream({ version: '7.4', date: '2027-01-15' }), boards: {}, setBoard: none });
  assert.match(html, /Fri 15 Jan/);
  assert.match(html, /<p class="muted">Time unknown\.<\/p>/);
  assert.equal(html.includes('Not announced yet'), false);
});

test('unconfirmed time: Estimated is a plain chip, with server time', async () => {
  const html = await render(page, { game: withStream({ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8' }), boards: {}, setBoard: none });
  assert.match(html, /<span class="chip">Estimated<\/span>/);
  assert.match(html, /Server time 20:00 UTC\+8/);
  assert.match(html, /<div class="big">13:00<\/div><div class="label">Starts, your time<\/div>/, 'Oslo is UTC+1 in January');
  assert.match(html, /Fri 15 Jan/);
  assert.equal(html.includes('Confirmed'), false);
});

test('confirmed time: Confirmed is chip up', async () => {
  const html = await render(page, { game: withStream({ version: '7.4', date: '2027-01-15', at: '20:00 UTC+8', confirmed: true }), boards: {}, setBoard: none });
  assert.match(html, /<span class="chip up">Confirmed<\/span>/);
  assert.equal(html.includes('Estimated'), false);
});

const board = {
  codes: [{ code: 'DONECODE1', used: true }, { code: 'OPENCODE2', used: false }],
  reveals: [
    { id: 'a', name: 'Skipped one', verdict: 'skip', note: '' },
    { id: 'b', name: 'Wanted one', verdict: 'want', note: 'saved note' },
    { id: 'c', name: 'Maybe one', verdict: 'maybe', note: '' },
  ],
};

test('codes and reveals: Redeemed chip, counts, order, selected verdict and muted skip', async () => {
  const html = await render(page, { game: base, boards: { '7.4': board }, setBoard: none });
  assert.match(html, /<span class="chip up">Redeemed<\/span>/);
  assert.match(html, /<div class="big">1<\/div><div class="label">Codes to redeem<\/div>/);
  assert.match(html, /<div class="big">1<\/div><div class="label">Want<\/div>/);
  assert.match(html, /1 want, 1 maybe, 1 skip/);
  assert.ok(html.indexOf('Wanted one') < html.indexOf('Maybe one') && html.indexOf('Maybe one') < html.indexOf('Skipped one'));
  assert.match(html, /<button class="chip on" aria-pressed="true">Want<\/button><button class="chip" aria-pressed="false">Maybe<\/button>/);
  assert.match(html, /<b class="muted">Skipped one<\/b>/);
  assert.match(html, /value="saved note"|defaultValue|saved note/);
  for (const t of ['Copy', 'Mark redeemed', 'Remove']) assert.ok(html.includes(`>${t}<`), t);
  assert.match(html, /btn ghost small">Remove/);
  assert.equal(html.includes('No codes yet'), false);
  assert.equal(html.includes('No reveals noted'), false);
  assert.equal(html.includes('+'), false);
  assert.equal(text(html).includes('undefined') || text(html).includes('NaN'), false);
});

test('Add is disabled at 10 codes and at 30 reveals, not before', async () => {
  const codes = Array.from({ length: 10 }, (_, i) => ({ code: `CODE${String(i).padStart(4, '0')}`, used: false }));
  const reveals = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `Reveal ${i}`, verdict: null, note: '' }));
  const full = await render(page, { game: base, boards: { '7.4': { codes, reveals } }, setBoard: none });
  assert.equal((full.match(/<button class="btn small" disabled="">Add<\/button>/g) || []).length, 2);
  const some = await render(page, { game: base, boards: { '7.4': { codes: codes.slice(0, 9), reveals: reveals.slice(0, 29) } }, setBoard: none });
  assert.equal(some.includes('disabled'), false);
});

test('a board belongs to its version', async () => {
  const html = await render(page, { game: base, boards: { '7.3': board }, setBoard: none });
  assert.match(html, /No codes yet\./, 'newest version has no board');
  const other = await render(page, { game: base, boards: { '7.3': board }, setBoard: none, initial: '7.3' });
  assert.match(other, /DONECODE1/);
});
