// Regresjon: bjella gjorde ingenting synlig fordi panelet ble klippet av .bar-status (overflow: hidden).
// Panelet er nå position: fixed og plasseres ut fra knappen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panelPos, PANEL_WIDTH } from '../src/inbox.js';

const rect = (left, top, w = 26, h = 26) => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });

test('panel sits just under the bell, right-aligned to it', () => {
  assert.deepEqual(panelPos(rect(800, 7), 1280), { top: 39, right: 454 });
});

test('panel never leaves the window on either side', () => {
  // Bjella helt til venstre i et smalt vindu: panelet skyves inn så venstre kant er minst 8 px fra kanten.
  const p = panelPos(rect(100, 7), 600);
  assert.ok(600 - p.right - PANEL_WIDTH >= 8);
  // Bjella helt til høyre: minst 8 px marg på høyre side.
  assert.equal(panelPos(rect(1270, 7), 1280).right, 8);
});

test('the bell panel is fixed, so an ancestor with overflow: hidden cannot clip it', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rule = css.match(/\.bell-panel\s*\{([^}]*)\}/)[1];
  assert.match(rule, /position:\s*fixed/);
});

test('Bell places the panel from the button position', () => {
  const src = readFileSync(new URL('../src/Bell.jsx', import.meta.url), 'utf8');
  assert.match(src, /panelPos\(button\.current\.getBoundingClientRect\(\)/);
  assert.match(src, /className="bell-panel" style=\{pos/);
});
