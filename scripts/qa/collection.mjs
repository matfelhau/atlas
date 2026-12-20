import path from 'node:path';

// Passed directly to Playwright so measurements use the rendered fonts.
export function checkEditorBounds(root, width) {
  return [...root.querySelectorAll('button, .coll-edit-heading span, strong')].filter(el => {
    const { left, right } = el.getBoundingClientRect();
    return left < -1 || right > width + 1 || el.scrollWidth > el.clientWidth ||
      el.scrollHeight > el.clientHeight;
  }).map(el => el.textContent || el.getAttribute('aria-label'));
}

export async function checkCollection(page, go, shots) {
  const hash = '#/game/genshin/collection';
  const before = page.viewportSize();
  const issues = [];
  try {
    await go(page, hash);
    const trigger = page.locator('.coll-meta').first();
    await trigger.press('Enter', { timeout: 5000 });
    const editor = page.locator('.coll-edit');
    await editor.locator('.choice-grid.cols-4 button').nth(8).click({ timeout: 5000 });
    for (const width of [900, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const clipped = await editor.evaluate(checkEditorBounds, width);
      if (clipped.length) issues.push({ hash, kind: 'clipped', detail: width + 'px: ' + clipped.join(', ') });
      if (shots) await editor.screenshot({ path: path.join(shots, 'collection-editor-' + width + '.png') });
    }
    await page.keyboard.press('Escape');
    await page.waitForSelector('.coll-meta:focus', { timeout: 3000 });
  } catch (error) {
    issues.push({ hash, kind: 'collection-editor', detail: error.message.slice(0, 200) });
  } finally {
    await page.setViewportSize(before);
  }
  return issues;
}
