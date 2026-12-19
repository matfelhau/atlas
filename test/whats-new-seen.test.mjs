// Spec 86 / Maya M46: ulest-prikken fjernes bare når den installerte versjonen faktisk vises,
// også når man bytter versjon uten at siden lages på nytt. Ekte React-effekter i en happy-dom-side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';

register('./helpers/jsx-hooks.mjs', import.meta.url);

const win = new Window();
globalThis.window = win;
globalThis.document = win.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: WhatsNew } = await import('../src/pages/WhatsNew.jsx');
const { CHANGELOG, seenKey } = await import('../src/changelog.js');

const mine = CHANGELOG[0].version;
const older = CHANGELOG[2].version;
const app = `${mine}-preview.7`;
const state = { app: { version: app } };

test('a direct link to an older version leaves the dot; picking your version clears it once', async () => {
  const calls = [];
  const onSeen = (k) => calls.push(k);
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(WhatsNew, { state, version: older, onSeen })));
  assert.deepEqual(calls, []);
  // Samme side, ny versjon valgt i lista (ingen ny montering).
  await act(async () => root.render(createElement(WhatsNew, { state, version: mine, onSeen })));
  assert.deepEqual(calls, [seenKey(app)]);
  // Ny tegning av samme versjon gir ikke flere kall.
  await act(async () => root.render(createElement(WhatsNew, { state, version: mine, onSeen })));
  assert.equal(calls.length, 1);
  // Tilbake til en eldre versjon rører ikke prikken.
  await act(async () => root.render(createElement(WhatsNew, { state, version: older, onSeen })));
  assert.equal(calls.length, 1);
  await act(async () => root.unmount());
});

test('opening the page without a version shows your version and clears the dot', async () => {
  const calls = [];
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(WhatsNew, { state, onSeen: (k) => calls.push(k) })));
  assert.deepEqual(calls, [seenKey(app)]);
  await act(async () => root.unmount());
});
