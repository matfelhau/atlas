import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window({ width: 1280, height: 560 });
Object.assign(globalThis, {
  window: win, document: win.document, IS_REACT_ACT_ENVIRONMENT: true,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
});
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { default: SideMenu } = await import('../src/SideMenu.jsx');

// Model a menu with 21 rows. Reading layout clamps scrollTop when the menu grows.
async function setup(t) {
  const main = document.createElement('main');
  main.className = 'main';
  document.body.append(main);
  let height = 560;
  main.getBoundingClientRect = () => ({ bottom: height - 28 });
  const root = createRoot(main);
  t.after(async () => {
    await act(async () => root.unmount());
    main.remove();
  });
  const items = Array.from({ length: 20 }, (_, i) => ({ key: String(i), label: 'Page ' + i, href: '#/' + i }));
  items[19] = { key: 'hall-of-fame', label: 'Hall of fame', href: '#/game/genshin/hall-of-fame', icon: 'star' };
  const menu = [{ key: 'progress', label: 'Progress', items }];
  await act(async () => root.render(createElement(SideMenu, { menu, current: '0', label: 'Game' })));
  const nav = main.querySelector('nav');
  let scroll = 0;
  const clamp = n => Math.max(0, Math.min(n, 840 - nav.clientHeight));
  Object.defineProperties(nav, {
    clientHeight: { get: () => Math.min(840, parseFloat(nav.style.maxHeight) || 840) },
    scrollTop: { get: () => scroll = clamp(scroll), set: n => { scroll = clamp(n); } },
  });
  nav.getBoundingClientRect = () => { scroll = clamp(scroll); return { top: 120 }; };
  const links = [...nav.querySelectorAll('a')];
  links.forEach((el, i) => Object.defineProperties(el, {
    offsetTop: { value: (i + 1) * 40 }, offsetHeight: { value: 40 },
  }));
  const resize = async h => {
    height = h;
    win.dispatchEvent(new win.Event('resize'));
    await new Promise(resolve => requestAnimationFrame(resolve));
  };
  await resize(560);
  await act(async () => root.render(createElement(SideMenu, { menu, current: 'hall-of-fame', label: 'Game' })));
  return { main, nav, links, resize };
}

test('Hall of fame stays selected and fully visible at 1280 × 560 → 800 → 560', async t => {
  const { main, nav, links, resize } = await setup(t);
  const hall = links.at(-1);
  hall.focus();
  for (const [height, expected] of [[560, 440], [800, 200], [560, 440]]) {
    if (nav.clientHeight !== height - 160) await resize(height);
    assert.equal(nav.scrollTop, expected, `height ${height}`);
    assert.equal(nav.querySelector('[aria-current="page"]'), hall);
    assert.equal(document.activeElement, hall);
    assert.ok(hall.offsetTop >= nav.scrollTop && hall.offsetTop + hall.offsetHeight <= nav.scrollTop + nav.clientHeight);
    assert.equal(main.scrollTop, 0);
  }
});

const visible = (nav, link) => link.offsetTop >= nav.scrollTop &&
  link.offsetTop + link.offsetHeight <= nav.scrollTop + nav.clientHeight;

test('shrinking keeps keyboard focus visible when Hall of fame cannot fit beside it', async t => {
  const { main, nav, links, resize } = await setup(t);
  await resize(800);
  const focused = links[6];
  focused.focus();
  assert.ok(visible(nav, focused) && visible(nav, links.at(-1)));
  await resize(560);
  assert.equal(document.activeElement, focused);
  assert.ok(visible(nav, focused), `280–320 outside ${nav.scrollTop}–${nav.scrollTop + nav.clientHeight}`);
  assert.equal(nav.scrollTop, 200);
  assert.equal(nav.querySelector('a.on'), links.at(-1));
  assert.equal(main.scrollTop, 0);
});

test('shrinking reveals a previously visible focus without restoring a manually hidden selection', async t => {
  const { nav, links, resize } = await setup(t);
  await resize(800);
  nav.scrollTop = 40;
  links[15].focus();
  assert.ok(visible(nav, links[15]) && !visible(nav, links.at(-1)));
  await resize(560);
  assert.ok(visible(nav, links[15]));
  assert.equal(nav.scrollTop, 280);
  nav.scrollTop = 0;
  await resize(570);
  assert.equal(nav.scrollTop, 0, 'manual scroll away from focus is respected');
});

test('shrinking keeps the selected link visible with focus nearby or outside the menu', async t => {
  const { main, nav, links, resize } = await setup(t);
  const outside = main.appendChild(document.createElement('button'));
  for (const focused of [links[15], outside]) {
    await resize(800);
    focused.focus();
    await resize(560);
    assert.equal(document.activeElement, focused);
    assert.ok(visible(nav, links.at(-1)));
    if (focused !== outside) assert.ok(visible(nav, focused));
    assert.equal(main.scrollTop, 0);
  }
});

test('a fractional scroll position and a main scroll event in the resize frame keep the last link visible', async t => {
  const { main, nav, resize } = await setup(t);
  await resize(800);
  nav.scrollTop = 199.5;
  main.dispatchEvent(new win.Event('scroll'));
  await resize(560);
  assert.equal(nav.scrollTop, 440);
});

test('scrolling main preserves manual menu scroll and focus away from the selection', async t => {
  const { main, nav, links, resize } = await setup(t);
  nav.scrollTop = 120;
  links[4].focus();
  main.scrollTop = 50;
  main.dispatchEvent(new win.Event('scroll'));
  await new Promise(resolve => requestAnimationFrame(resolve));
  assert.equal(nav.scrollTop, 120);
  await resize(800);
  await resize(560);
  assert.equal(nav.scrollTop, 120);
  assert.equal(document.activeElement, links[4]);
  assert.equal(main.scrollTop, 50);
});
