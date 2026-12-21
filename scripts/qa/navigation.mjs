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
      menu: [...document.querySelectorAll('.ws-pick > .btn > span:not(.muted), .ws-menu:not(.ws-pick) a.on')].map(a => a.textContent.trim()),
      tab: [...document.querySelectorAll('.tabs a.on')].map(a => a.textContent.trim()),
    }));
    if (got.hash !== hash) issues.push({ kind: 'menu', hash, detail: `${width}x${height}: address changed to ${got.hash}` });
    if (got.menu.join() !== 'Pulls') issues.push({ kind: 'menu', hash, detail: `${width}x${height}: selected menu item is "${got.menu.join()}"` });
    if (got.tab.join() !== 'Savings') issues.push({ kind: 'menu', hash, detail: `${width}x${height}: selected tab is "${got.tab.join()}"` });
  }
  return issues;
}
