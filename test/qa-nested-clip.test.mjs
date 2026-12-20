import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPage } from '../scripts/qa/page-info.mjs';

function inspect({ inner = 320, outer = 200, title = 300, note = 0, scroll, within } = {}) {
  const rect = width => ({ left: 0, right: width, width, height: 20 });
  const main = {
    innerText: 'Page with a nested heading', scrollWidth: 500, clientWidth: 500,
    querySelector: () => null, querySelectorAll: s => s.split(', ').includes('.w-head') ? elements : [],
  };
  const box = (parentElement, width, overflowX = 'hidden') => ({
    parentElement, clientLeft: 0, clientWidth: width, scrollWidth: width, offsetWidth: width, overflowX,
    getBoundingClientRect: () => rect(width), closest: s => s.split(', ').includes(within),
  });
  const heading = {
    ...box(box(box(main, outer), inner, scroll), 300, 'visible'),
    textContent: 'Heading', childElementCount: 0, childNodes: [{ nodeType: 3, textContent: 'Heading', width: title }],
    width: title,
  };
  const elements = [heading];
  if (note) {
    const child = { ...box(heading, note, 'visible'), nodeType: 1, className: 'w-note', textContent: 'Note', width: note };
    heading.childElementCount = 1;
    heading.childNodes.push(child);
    heading.textContent += child.textContent;
    elements.push(child);
  }
  const document = {
    querySelector: s => s === 'main' ? main : null, querySelectorAll: () => [],
    createRange: () => ({
      selectNodeContents(node) { this.width = node.width; },
      getBoundingClientRect() { return rect(this.width); },
    }),
  };
  return readPage({ document, location: { hash: '#/' }, getComputedStyle: e => e }).clipped;
}

test('a 300px title fits the inner 320px panel but is cut by the outer 200px panel', () => {
  assert.deepEqual(inspect(), [{ text: 'Heading' }]);
  assert.deepEqual(inspect({ outer: 320 }), []);
  assert.deepEqual(inspect({ title: 150 }), []);
});

test('a heading and its .w-note child are measured and reported separately', () => {
  assert.deepEqual(inspect({ inner: 200, note: 80 }), [{ text: 'Heading' }]);
  assert.deepEqual(inspect({ title: 80, note: 240 }), [{ text: 'Note' }]);
  assert.deepEqual(inspect({ title: 100, note: 80 }), []);
});

test('nested headings respect scroll boundaries, cards and floating content', () => {
  for (const scroll of ['auto', 'scroll']) assert.deepEqual(inspect({ scroll, note: 80 }), []);
  for (const within of ['.card', '.cards', '.menu', '.popover', '[role="dialog"]', 'dialog']) {
    assert.deepEqual(inspect({ within, note: 80 }), []);
  }
});
