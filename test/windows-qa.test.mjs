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

// The QA check runs only against the demo roster. Exercise its failure paths without launching a window.
test('bar title QA detects a stale title, a missing title and a shifted search box', async () => {
  const { checkBarTitle } = await import('../scripts/qa/navigation.mjs');
  const run = async (override = {}, size = [1280, 800]) => {
    const page = {
      setViewportSize: async () => {},
      evaluate: async (_, top) => ({
        title: top ? 'Characters' : null, edges: [1, 2, 3, 4], gameVisible: !!top,
        ...(top ? override : {}),
      }),
    };
    return checkBarTitle(page, async () => {}, [size]);
  };
  assert.deepEqual(await run(), []);
  const narrow = [900, 620];
  assert.deepEqual(await run({ gameVisible: false }, narrow), []);
  assert.deepEqual(await run({ gameVisible: true }, narrow), [{
    kind: 'bar-title', hash: '#/game/genshin/characters', detail: '900px: Wrong game name visibility',
  }]);
  for (const override of [{ title: 'Savings' }, { title: null }, { edges: [2, 3, 4, 5] }]) {
    assert.ok((await run(override)).length > 0);
  }
});
