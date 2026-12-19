// Regresjon (#154, Codex): redigeringsvisningen brukte setAway, som ikke finnes i Session, og krasjet. Her kjøres de ekte
// callbackene (knappen og saveAway fra Journal), ikke bare HTML-en.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { render } from './helpers/render.mjs';

const mod = await import('../src/pages/Journal.jsx');
const M = 60_000;
const start = new Date(2026, 11, 17, 17, 40).getTime();
const s = { game: 'genshin', start, end: start + 150 * M };

// Henter ut elementtreet en funksjonskomponent gir (hooks virker fordi det skjer inne i en server-render).
function tree(Component, props) {
  let out;
  renderToStaticMarkup(createElement(() => { out = Component(props); return null; }));
  return out;
}
function find(node, pred, hits = []) {
  if (Array.isArray(node)) node.forEach((n) => find(n, pred, hits));
  else if (isValidElement(node)) { if (pred(node)) hits.push(node); find(node.props.children, pred, hits); }
  return hits;
}

const sessionProps = (over = {}) => ({ s, rows: [s], tags: ['Story'], entry: null, editing: true, setOpen() {}, save() {}, saveAway() {}, ...over });

test('edit state of a real session renders and has a working Correct play time button', () => {
  const html = renderToStaticMarkup(createElement(mod.Session, sessionProps()));
  assert.ok(html.includes('Correct play time'));
  const [btn] = find(tree(mod.Session, sessionProps()), (n) => n.type === 'button' && n.props.children === 'Correct play time');
  assert.ok(btn, 'button is in the tree');
  assert.doesNotThrow(() => btn.props.onClick());
});

test('the saveAway callback Journal gives each row calls setAway with game id, start and ranges', () => {
  const calls = [];
  const setAway = (...a) => calls.push(a);
  const root = tree(mod.default, { game: { id: 'genshin' }, sessions: [s], journal: {}, away: {}, setJournal() {}, setAway });
  const [row] = find(root, (n) => n.type === mod.Session);
  assert.ok(row, 'a Session row exists');
  const ranges = [{ from: start + 10 * M, to: start + 20 * M }];
  row.props.saveAway(ranges);
  assert.deepEqual(calls, [['genshin', start, ranges]]);
});

test('without a setAway the Correct play time button is not offered', async () => {
  const html = renderToStaticMarkup(createElement(mod.Session, sessionProps({ saveAway: undefined })));
  assert.equal(html.includes('Correct play time'), false);
});
