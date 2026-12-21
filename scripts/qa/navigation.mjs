import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const qaRoot = url => path.resolve(path.dirname(fileURLToPath(url)), '../..');

export async function clickRail(page) {
  for (const [title, hash] of [['Settings', '#/settings'], ['Home', '#/']]) {
    await page.locator(`.rail a[title="${title}"]`).click({ timeout: 10000 });
    await page.waitForURL(url => url.hash === hash, { timeout: 10000 });
  }
}

// Spec 223 (M54): a sub-page opened by address stays selected in the menu and tab row when the window is resized.
export const RESIZE_HASH = '#/game/genshin/pulls/savings';
export const RESIZE_SIZES = [[1280, 800], [900, 620], [1280, 800]];

export async function checkSelectionAcrossResize(page, hash = RESIZE_HASH, sizes = RESIZE_SIZES) {
  const issues = [];
  await page.evaluate(h => { location.hash = h; }, hash);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const got = await page.evaluate(() => ({
      hash: location.hash,
      // Spec 208: in a small window the closed picker button names the selected page instead of a link.
      // Spec 167: only the label span of a link, so a value beside it ("47 pity") is not read as part of the name.
      menu: [...document.querySelectorAll('.ws-pick > .btn > span:not(.muted), .ws-menu:not(.ws-pick) a.on > span:not([class])')].map(a => a.textContent.trim()),
      tab: [...document.querySelectorAll('.tabs a.on')].map(a => a.textContent.trim()),
    }));
    if (got.hash !== hash) issues.push({ kind: 'menu', hash, detail: `${width}x${height}: address changed to ${got.hash}` });
    if (got.menu.join() !== 'Pulls') issues.push({ kind: 'menu', hash, detail: `${width}x${height}: selected menu item is "${got.menu.join()}"` });
    if (got.tab.join() !== 'Savings') issues.push({ kind: 'menu', hash, detail: `${width}x${height}: selected tab is "${got.tab.join()}"` });
  }
  return issues;
}

// Spec 223: measure without focusing the link or scrolling it into view.
export async function checkHallOfFameResize(page, go) {
  const hash = '#/game/genshin/hall-of-fame';
  const previous = new URL(page.url()).hash;
  const before = page.viewportSize();
  const issues = [];
  let height = 560;
  const report = detail => issues.push({ kind: 'menu', hash, detail: `1280x${height}: ${detail}` });
  try {
    await page.setViewportSize({ width: 1280, height });
    await go(page, hash);
    for (const next of [560, 800, 560]) {
      if (height !== next) {
        height = next;
        await page.setViewportSize({ width: 1280, height });
        await page.waitForTimeout(150);
      }
      const got = await page.locator('.ws-menu').evaluate(nav => {
        const selected = nav.querySelectorAll('a.on');
        const a = selected.length === 1 ? selected[0] : null;
        const bounds = el => {
          const { top, bottom, left, right } = el.getBoundingClientRect();
          return { top, bottom, left, right };
        };
        return {
          href: a?.getAttribute('href'), current: a?.getAttribute('aria-current'),
          menu: bounds(nav), link: a && bounds(a),
        };
      }, undefined, { timeout: 5000 });
      const { link, menu } = got;
      if (new URL(page.url()).hash !== hash || got.href !== hash || got.current !== 'page' || !link) {
        report(`Hall of fame is not selected (selected: ${got.href ?? 'none or multiple'})`);
      } else if (link.bottom <= link.top || link.right <= link.left ||
          link.top < menu.top - 1 || link.bottom > menu.bottom + 1 ||
          link.left < menu.left - 1 || link.right > menu.right + 1) {
        report(`Hall of fame clipped: ${JSON.stringify({ link, menu })}`);
      }
    }
  } catch (error) {
    report(error.message.slice(0, 250));
  } finally {
    await page.setViewportSize(before);
    await go(page, previous);
  }
  return issues;
}

// Spec 170: compare both sides of the search and status areas before and after scrolling.
export async function checkBarTitle(page, go, sizes = RESIZE_SIZES) {
  const hash = '#/game/genshin/characters';
  const issues = [];
  await go(page, hash);
  const read = top => page.evaluate(async y => {
    document.querySelector('.main').scrollTop = y;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const title = document.querySelector('.bar-title');
    const edges = ['.search-box', '.bar-status'].flatMap(selector => {
      const { left, right } = document.querySelector(selector).getBoundingClientRect();
      return [left, right];
    });
    return {
      title: title ? title.querySelector('.muted')?.textContent : null,
      gameVisible: !!title?.querySelector('b')?.offsetWidth,
      edges,
    };
  }, top);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const before = await read(0);
    const after = await read(600);
    const back = await read(0);
    const report = detail => issues.push({ kind: 'bar-title', hash, detail: width + 'px: ' + detail });
    if (before.title !== null || back.title !== null) report('Title visible at the top');
    if (after.title !== 'Characters') report('Expected Characters after scrolling');
    if (after.gameVisible !== (width > 1000)) report('Wrong game name visibility');
    if (before.edges.some((edge, i) => edge !== after.edges[i])) report('Search or status moved');
  }
  return issues;
}
