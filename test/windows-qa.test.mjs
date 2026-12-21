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

// The QA check runs only against the demo roster. Exercise its failure paths without launching a window.
test('bar title QA checks visibility, content and geometry throughout scrolling', async t => {
  const { checkBarTitle } = await import('../scripts/qa/navigation.mjs');
  const run = async (override = {}, size = [1280, 800], visibleAtTop = null) => {
    const positions = [];
    const page = {
      setViewportSize: async () => {},
      evaluate: async (_, top) => {
        const phase = positions.length ? 'after scrolling back' : 'before scrolling';
        positions.push(top);
        return {
          title: top || visibleAtTop === phase ? 'Characters' : null,
          edges: [1, 2, 3, 4], gameVisible: !!top,
          ...(top ? override : {}),
        };
      },
    };
    const issues = await checkBarTitle(page, async () => {}, [size]);
    assert.deepEqual(positions, [0, 600, 0]);
    return issues;
  };
  assert.deepEqual(await run(), []);
  for (const phase of ['before scrolling', 'after scrolling back']) {
    await t.test('title visible only ' + phase, async () => {
      assert.deepEqual(await run({}, [1280, 800], phase), [{
        kind: 'bar-title', hash: '#/game/genshin/characters', detail: '1280px: Title visible at the top',
      }]);
    });
  }
  const narrow = [900, 620];
  assert.deepEqual(await run({ gameVisible: false }, narrow), []);
  assert.deepEqual(await run({ gameVisible: true }, narrow), [{
    kind: 'bar-title', hash: '#/game/genshin/characters', detail: '900px: Wrong game name visibility',
  }]);
  for (const override of [{ title: 'Savings' }, { title: null }, { edges: [2, 3, 4, 5] }]) {
    assert.ok((await run(override)).length > 0);
  }
});
