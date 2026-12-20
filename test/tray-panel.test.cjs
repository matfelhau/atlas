const { test } = require('node:test');
const assert = require('node:assert/strict');
const { panelPosition, openHash } = require('../electron/tray-panel.cjs');

const work = { x: 0, y: 0, width: 1920, height: 1040 }; // oppgavelinje 40px nederst
const size = { width: 360, height: 480 };

test('taskbar at bottom: panel sits above the icon, centred and clamped to the right edge', () => {
  const p = panelPosition({ x: 1700, y: 1040, width: 24, height: 40 }, work, size);
  assert.deepEqual(p, { x: 1532, y: 552 });
  const edge = panelPosition({ x: 1900, y: 1040, width: 20, height: 40 }, work, size);
  assert.equal(edge.x, 1920 - 360);
});

test('taskbar at top: panel sits below the icon', () => {
  const w = { x: 0, y: 40, width: 1920, height: 1040 };
  const p = panelPosition({ x: 1700, y: 0, width: 24, height: 40 }, w, size);
  assert.equal(p.y, 48);
  assert.equal(p.x, 1532);
});

test('taskbar on the left and right', () => {
  const left = panelPosition({ x: 0, y: 500, width: 48, height: 24 }, { x: 48, y: 0, width: 1872, height: 1080 }, size);
  assert.deepEqual(left, { x: 56, y: 272 });
  const right = panelPosition({ x: 1872, y: 500, width: 48, height: 24 }, { x: 0, y: 0, width: 1872, height: 1080 }, size);
  assert.deepEqual(right, { x: 1872 - 360 - 8, y: 272 });
});

test('panel is clamped inside the work area on every side', () => {
  const left = panelPosition({ x: 0, y: 5, width: 48, height: 24 }, { x: 48, y: 0, width: 1872, height: 1080 }, size);
  assert.equal(left.y, 0);
  const bottomLeft = panelPosition({ x: 0, y: 1040, width: 10, height: 40 }, work, size);
  assert.equal(bottomLeft.x, 0);
});

test('second monitor with a non-zero origin', () => {
  const w = { x: 1920, y: 0, width: 1920, height: 1040 };
  const p = panelPosition({ x: 3700, y: 1040, width: 24, height: 40 }, w, size);
  assert.ok(p.x >= 1920 && p.x + 360 <= 3840);
  assert.equal(p.y, 552);
});

test('a point (cursor, zero size) works and a too-small work area does not push past its origin', () => {
  assert.deepEqual(panelPosition({ x: 960, y: 1040, width: 0, height: 0 }, work, size), { x: 780, y: 552 });
  const tiny = panelPosition({ x: 100, y: 190, width: 10, height: 10 }, { x: 0, y: 0, width: 200, height: 200 }, size);
  assert.deepEqual(tiny, { x: 0, y: 0 });
});

test('bad input gives null', () => {
  assert.equal(panelPosition(null, work, size), null);
  assert.equal(panelPosition({ x: 0, y: 0, width: 1, height: 1 }, null, size), null);
  assert.equal(panelPosition({ x: NaN, y: 0, width: 1, height: 1 }, work, size), null);
  assert.equal(panelPosition({ x: 0, y: 0, width: 1, height: 1 }, work, { width: 0, height: 10 }), null);
  assert.equal(panelPosition({ x: 0, y: 0, width: 1, height: 1 }, work, undefined), null);
});

test('openHash only allows app routes', () => {
  assert.equal(openHash('#/game/genshin'), '#/game/genshin');
  assert.equal(openHash('#/game/genshin/characters/Kamisato%20Ayaka'), '#/game/genshin/characters/Kamisato%20Ayaka');
  for (const bad of ['', null, undefined, 42, 'javascript:alert(1)', '#/x";alert(1)//', '#/a b', 'https://x.y', '#/' + 'a'.repeat(300)]) assert.equal(openHash(bad), '#/');
});

test('spec 164: a 360 x 580 panel stays inside a 1366 x 728 work area on all four taskbar edges', () => {
  const w = { x: 0, y: 0, width: 1366, height: 728 };
  const big = { width: 360, height: 580 };
  const icons = [{ x: 1300, y: 728, width: 24, height: 40 }, { x: 1300, y: -40, width: 24, height: 40 }, { x: -48, y: 400, width: 48, height: 24 }, { x: 1366, y: 400, width: 48, height: 24 }];
  for (const t of icons) {
    const p = panelPosition(t, w, big);
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + 360 <= 1366 && p.y + 580 <= 728, JSON.stringify(p));
  }
});
