import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const qaRoot = url => path.resolve(path.dirname(fileURLToPath(url)), '../..');

export async function clickRail(page) {
  for (const [title, hash] of [['Settings', '#/settings'], ['Home', '#/']]) {
    await page.locator(`.rail a[title="${title}"]`).click({ timeout: 10000 });
    await page.waitForURL(url => url.hash === hash, { timeout: 10000 });
  }
  if (page.keyboard) await checkRailCard(page);
}

// Spec 168: Tab from Home lands on the first game link, its card opens without a pointer and Esc closes it.
export async function checkRailCard(page) {
  await page.locator('.rail a[title="Home"]').focus();
  await page.keyboard.press('Tab');
  await page.waitForSelector('.rail-card', { timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.rail-card', { state: 'detached', timeout: 5000 });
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
