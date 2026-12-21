// #542: Sunday before weekly reset. An old check makes this a returning profile.
export const sunday = Date.UTC(2026, 11, 20, 20);
export const profile = {
  settings: { demo: false },
  checklist: { checks: { genshin: { commissions: '2026-12-19' } }, days: [] },
  shelf: { zzz: { status: 'dropped', at: sunday } },
};

export function focusProblem({ focused, control: r, main, titleBottom, width, height }) {
  if (!focused) return 'Keyboard focus lost';
  const top = Math.max(0, main.top, titleBottom), bottom = Math.min(height, main.bottom);
  const left = Math.max(0, main.left), right = Math.min(width, main.right);
  if (r.top >= top && r.bottom <= bottom && r.bottom > r.top &&
      r.left >= left && r.right <= right && r.right > r.left) return null;
  return `control x=${r.left}..${r.right} y=${r.top}..${r.bottom}, visible x=${left}..${right} y=${top}..${bottom}`;
}

async function tabTo(page, target, key) {
  for (let n = 0; n < 30; n++) {
    await page.keyboard.press(key);
    if (await target.evaluate(el => el === document.activeElement)) return;
  }
  throw Error(`${key} did not reach ${target}`);
}

export async function checkTodayFocus(page) {
  const issues = [];
  const report = detail => issues.push({ hash: '#/', kind: 'today-focus', detail });
  async function measure(target, label) {
    // Reading the rect must not scroll the target back into view.
    const bounds = await target.evaluate(async el => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return {
        focused: document.activeElement === el,
        control: el.getBoundingClientRect().toJSON(),
        main: document.querySelector('main.main').getBoundingClientRect().toJSON(),
        titleBottom: document.querySelector('.titlebar').getBoundingClientRect().bottom,
        width: innerWidth, height: innerHeight,
      };
    });
    const problem = focusProblem(bounds);
    if (problem) report(`${label} at ${bounds.width}x${bounds.height}: ${problem}`);
    return bounds.focused;
  }
  try {
    await page.clock.setFixedTime(sunday);
    await page.reload();
    const today = page.locator('.today-list');
    const universe = today.getByRole('checkbox', { name: 'Simulated Universe', exact: true });
    const bosses = today.locator('.do-now-row').filter({ hasText: 'Weekly bosses' }).getByRole('button', { name: 'Done' });
    await universe.waitFor({ timeout: 5000 });
    await bosses.waitFor({ timeout: 5000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await today.locator('.w-head button').first().focus();
    await tabTo(page, universe, 'Tab');
    await measure(universe, 'Simulated Universe before resize');
    await page.setViewportSize({ width: 900, height: 620 });
    // If resize lost focus, record it first, then restart the independent backward traversal.
    if (!await measure(universe, 'Simulated Universe after resize')) await universe.focus();
    await tabTo(page, bosses, 'Shift+Tab');
    await measure(bosses, 'Weekly bosses Done');
  } catch (error) {
    report(error.message.slice(0, 300));
  }
  return issues;
}
