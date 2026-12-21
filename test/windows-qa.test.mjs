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
