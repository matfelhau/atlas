// Render test for the shared pieces of pages without data (docs/specs/224.md).
process.env.TZ = 'Europe/Oslo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { classes } from './helpers/render.mjs';
import { valueState } from '../src/missing.js';

const M = await import('../src/Missing.jsx');
const at = new Date(2026, 11, 18, 10).getTime();
const NOW = new Date(2026, 11, 20).getTime();
const s = (why, value = null, last = null) => valueState({ value, why, last });
const html = (el) => renderToStaticMarkup(el);

test('Dash is a muted span with role img and the label Unknown', () => {
  assert.equal(html(h(M.Dash)), '<span class="muted" role="img" aria-label="Unknown">—</span>');
  assert.match(html(h(M.Dash, { label: 'Not read' })), /aria-label="Not read"/);
});

test('StatValue: big for a value, big muted with a dash otherwise', () => {
  assert.equal(html(h(M.StatValue, { state: s('add', 12) })), '<div class="big">12</div>');
  assert.equal(html(h(M.StatValue, { state: s('add', 0) })), '<div class="big">0</div>');
  assert.equal(html(h(M.StatValue, { state: s('add', 5) }, '5 of 9')), '<div class="big">5 of 9</div>');
  assert.equal(html(h(M.StatValue, { state: s('add') })), '<div class="big muted"><span class="muted" role="img" aria-label="Unknown">—</span></div>');
  assert.match(html(h(M.StatValue, { state: s('reader') })), /^<div class="big muted">/);
});

test('SeenLine only for seen', () => {
  assert.equal(html(h(M.SeenLine, { state: s('add', null, { value: 4, at }), now: NOW })), '<div class="muted small">Last seen 18 Dec</div>');
  assert.equal(html(h(M.SeenLine, { state: s('add') })), '');
});

const row = (state, extra = {}) => html(h(M.MissingRow, { label: 'Creatures', state, now: NOW, ...extra }));

test('MissingRow: one kv-row for each kind, no primary, no chip', () => {
  for (const [state, extra] of [[s('add'), { onAdd() {} }], [s('history')], [s('reader')], [s('add', 3)], [s('add', null, { value: 3, at })]]) {
    const out = row(state, extra);
    assert.equal((out.match(/class="kv-row"/g) || []).length, 1);
    assert.equal(classes(out).has('primary'), false);
    assert.equal(classes(out).has('chip'), false);
    assert.ok((out.match(/<button|<a /g) || []).length <= 1);
  }
});

test('MissingRow add: dash and one btn small, default and custom label, link or button', () => {
  assert.match(row(s('add'), { onAdd() {} }), /<span class="muted" role="img" aria-label="Unknown">—<\/span> <button type="button" class="btn small">Add count<\/button>/);
  assert.match(row(s('add'), { action: 'Add pulls', href: '#/game/x/pulls' }), /<a class="btn small" href="#\/game\/x\/pulls">Add pulls<\/a>/);
  assert.equal(row(s('add')).includes('btn'), false, 'no way to act, no button');
});

test('MissingRow history and reader: the reason text and never a button', () => {
  const hist = row(s('history'), { onAdd() {}, href: '#/x' });
  assert.match(hist, /No recorded sessions/);
  assert.equal(hist.includes('btn'), false);
  const rd = row(s('reader'), { onAdd() {}, href: '#/x' });
  assert.match(rd, /Automatic reading not available/);
  assert.equal(rd.includes('btn'), false);
});

test('MissingRow seen shows Last seen then the number; value shows the number', () => {
  assert.match(row(s('add', null, { value: 40, at })), /<span class="muted">Last seen 18 Dec<\/span> <b>40<\/b>/);
  assert.match(row(s('add', 0)), /<b>0<\/b>/);
  assert.match(row(s('add', 7), { children: '7 pulls' }), /<b>7 pulls<\/b>/);
});

test('PanelNote and ReasonLine are one muted p; ReasonLine is empty without a missing state', () => {
  assert.equal(html(h(M.PanelNote, { text: 'Shows later.' })), '<p class="muted">Shows later.</p>');
  assert.equal(html(h(M.ReasonLine, { states: [s('reader'), s('add')] })), '<p class="muted">Not recorded. Automatic reading not available.</p>');
  assert.equal(html(h(M.ReasonLine, { states: [s('add', 1)] })), '');
});
