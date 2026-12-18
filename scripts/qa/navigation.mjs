import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const qaRoot = url => path.resolve(path.dirname(fileURLToPath(url)), '../..');

export async function clickRail(page) {
  for (const [title, hash] of [['Settings', '#/settings'], ['Home', '#/']]) {
    await page.locator(`.rail a[title="${title}"]`).click({ timeout: 10000 });
    await page.waitForURL(url => url.hash === hash, { timeout: 10000 });
  }
}
