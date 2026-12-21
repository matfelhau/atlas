import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { qaRoot, clickRail } from '../scripts/qa/navigation.mjs';

test('the QA runner decodes spaces and Windows drive letters', () => {
  const windows = process.platform === 'win32';
  assert.equal(qaRoot('file:///C:/Atlas%20QA/scripts/qa/run.mjs'), windows ? 'C:\\Atlas QA' : '/C:/Atlas QA');
});

test('Settings and Home must respond to real clicks in order', async () => {
  const events = [];
  await clickRail({
    locator: selector => ({ click: async () => events.push(selector) }),
    waitForURL: async matcher => events.push(['#/settings', '#/'].find(hash => matcher(new URL('file:///index.html' + hash)))),
  });
  assert.deepEqual(events, ['.rail a[title="Settings"]', '#/settings', '.rail a[title="Home"]', '#/']);
});

test('Windows failure prevents the PR auto-merge job', () => {
  const workflow = readFileSync(new URL('../.github/workflows/pr.yml', import.meta.url), 'utf8');
  assert.match(workflow, /windows-qa:\s+name: Windows QA\s+runs-on: windows-latest/);
  assert.match(workflow, /merge:\s+name: Auto-merge\s+needs: \[[^\]]*windows-qa/);
  assert.match(workflow, /node scripts\/qa\/run.mjs --click --smoke --first-run/);
});

test('the resize check passes when menu and tab stay selected, and reports a change', async () => {
  const { checkSelectionAcrossResize } = await import('../scripts/qa/navigation.mjs');
  const make = (menu) => {
    const page = { sizes: [], setViewportSize: async (s) => page.sizes.push(s), waitForTimeout: async () => {} };
    page.evaluate = async (fn, arg) => (arg ? undefined : { hash: '#/game/genshin/pulls/savings', menu, tab: ['Savings'] });
    return page;
  };
  const ok = make(['Pulls']);
  assert.deepEqual(await checkSelectionAcrossResize(ok), []);
  assert.equal(ok.sizes.length, 3);
  assert.equal((await checkSelectionAcrossResize(make(['Pity']))).length, 3);
});

test('the rail card opens by Tab from Home and closes with Esc (spec 168)', async () => {
  const { checkRailCard } = await import('../scripts/qa/navigation.mjs');
  const events = [];
  await checkRailCard({
    locator: selector => ({ focus: async () => events.push(selector) }),
    keyboard: { press: async key => events.push(key) },
    waitForSelector: async (selector, o) => events.push(`${selector} ${o.state || 'visible'}`),
  });
  assert.deepEqual(events, ['.rail a[title="Home"]', 'Tab', '.rail-card visible', 'Escape', '.rail-card detached']);
});

const hall = '#/game/genshin/hall-of-fame';
const previous = '#/game/genshin/pulls/savings';
function hallStub(fault) {
  let hash = previous, size = { width: 1280, height: 800 };
  const trace = [];
  const go = async (_, next) => { hash = next; trace.push([hash, size.width, size.height]); };
  const menu = {
    getBoundingClientRect: () => ({ top: 52, bottom: size.height - 40, left: 10, right: 210 }),
    querySelectorAll(selector) {
      assert.equal(selector, 'a.on');
      return [{
        textContent: 'Hall of fame',
        getAttribute: key => ({ href: hall, 'aria-current': 'page' })[key],
        getBoundingClientRect: () => ({ top: size.height - 70, bottom: size.height - 39.5, left: 10, right: 209 }),
      }];
    },
  };
  const page = {
    viewportSize: () => size, url: () => 'file:///index.html' + hash,
    setViewportSize: async next => { size = next; },
    waitForTimeout: async () => {},
    locator: selector => {
      assert.equal(selector, '.ws-menu');
      return { evaluate: async read => {
        trace.push(['measure', size.width, size.height]);
        if (trace.length === 4 && fault === 'throw') throw Error('menu missing');
        const result = read(menu);
        if (trace.length === 4 && fault === 'clipped') result.link.bottom += 3;
        if (trace.length === 4 && fault === 'wrong') result.href = previous;
        return result;
      } };
    },
  };
  return { go, page, trace };
}

test('Hall of fame opens short, stays selected and visible, then restores the previous route and size', async () => {
  const { checkHallOfFameResize } = await import('../scripts/qa/navigation.mjs');
  const { page, go, trace } = hallStub();
  assert.deepEqual(await checkHallOfFameResize(page, go), []);
  assert.deepEqual(trace, [[hall, 1280, 560], ['measure', 1280, 560], ['measure', 1280, 800],
    ['measure', 1280, 560], [previous, 1280, 800]]);
});

test('Hall of fame catches a clipped or wrong link on return and restores state even on error', async () => {
  const { checkHallOfFameResize } = await import('../scripts/qa/navigation.mjs');
  for (const fault of ['clipped', 'wrong', 'throw']) {
    const { page, go, trace } = hallStub(fault);
    const issues = await checkHallOfFameResize(page, go);
    assert.equal(issues.length, 1, fault);
    assert.equal(issues[0].hash, hall);
    assert.match(issues[0].detail, /1280x560/);
    assert.deepEqual(trace.at(-1), [previous, 1280, 800]);
  }
});
