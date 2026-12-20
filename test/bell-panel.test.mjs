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

test('larger text (zoom on .app) is divided out, so the panel still lines up with the bell', () => {
  // Ved 120 %: knappen slutter på 877 skjermpiksler i et 1280 bredt vindu. top/right ganges med 1.2 av zoom.
  const p = panelPos({ left: 846, right: 877, top: 7, bottom: 39.6 }, 1280, 1.2);
  assert.ok(Math.abs(1280 - p.right * 1.2 - 877) < 2, 'right edge under the bell');
  assert.ok(Math.abs(p.top * 1.2 - 45.6) < 1.5, 'top just under the bell');
  // Ugyldig skala faller tilbake til 1.
  assert.deepEqual(panelPos(rect(800, 7), 1280, 0), panelPos(rect(800, 7), 1280));
});

test('the title bar sits above the update strip, so the panel is not covered', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const z = (sel) => Number(css.match(new RegExp(`\\n\\${sel} \\{[^}]*z-index: (\\d+)`))[1]);
  assert.ok(z('.titlebar') > z('.update-bar'));
});

test('the bell panel is fixed, so an ancestor with overflow: hidden cannot clip it', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  const rule = css.match(/\.bell-panel\s*\{([^}]*)\}/)[1];
  assert.match(rule, /position:\s*fixed/);
});

test('Bell places the panel from the button position', () => {
  const src = readFileSync(new URL('../src/Bell.jsx', import.meta.url), 'utf8');
  assert.match(src, /panelPos\(el\.getBoundingClientRect\(\), window\.innerWidth, scale\)/);
  assert.match(src, /className="bell-panel" style=\{pos/);
});
