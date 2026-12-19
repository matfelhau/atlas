import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from './helpers/render.mjs';
import { dropsFor } from '../src/doubleDrops.js';
import { createRequire } from 'node:module';
import demo from '../electron/demo.cjs';
import notices from '../electron/doubledrops.cjs';
import genshin from '../electron/games/genshin.cjs';
import { groupBySource } from '../src/sharedFarming.js';
import { stepCost, finishDates, valid } from '../src/upgrades.js';

const now = Date.UTC(2026, 11, 20, 8);
const event = { id: 'xp', name: 'Bonus', source: 'leyline', start: '2026-12-19', end: '2026-12-21', at: '04:00 UTC+1', dailyCap: 3 };
const game = { id: 'g', checklist: { reset: { hour: 4, utcOffset: 1 } }, doubleDrops: [event] };
const mod = { find: id => ({ name: id }), characters: [], plan: { kinds: [], weekdays: [], stepCost, finishDates, perDay: 160, unit: 'resin' } };
const groups = [{ source: { id: 'leyline', name: 'EXP', kind: 'leyline' }, chars: ['a', 'b'], items: [{ materialId: 'exp', need: 20 }], runs: 2, resin: 40, separate: 40 }];
const usage = used => ({ g: { xp: { day: '2026-12-20', used } } });
const show = (cap, used, time = now) => render('../../src/pages/SharedFarming.jsx', {
  gameId: 'g', mod, groups, drops: dropsFor({ ...game, doubleDrops: [{ ...event, dailyCap: cap }] }, usage(used), time),
}, 'SourceGroups');

test('By source places the badge before Helps and leaves exhausted controls editable', async () => {
  const unknown = await show(3);
  assert.match(unknown, /class="w-note"><span class="chip strong" title="Bonus">Double<\/span><span class="chip">Helps 2/);
  assert.match(unknown, /class="seg small"/);
  assert.match(unknown, /Up to 3 a day/);
  assert.match(await show(3, 1), /2 of 3 left today/);
  const used = await show(3, 3);
  assert.match(used, /All double runs used today/);
  assert.match(used, /Used today/);
  assert.doesNotMatch(used, /chip strong/);
  assert.match(await show(6, 1), /<select class="btn"/);
  assert.doesNotMatch(await show(null), /Used today|left today/);
  assert.doesNotMatch(await show(3, 0, Date.UTC(2026, 11, 21, 3)), /Double|Used today/);
});

test('Upgrades counts known quota only, returns to normal at the cap and after expiry', async () => {
  const plan = [{ id: 'level', kind: 'level', char: 'b', from: 70, to: 90 }];
  const page = (used, date = now) => render('../../src/pages/Plan.jsx', { gameId: 'g', game, mod, plan, details: {}, now: date, doubleDrops: usage(used) }, 'Upgrades');
  const normal = await page(3);
  const unknown = await page(undefined);
  const known = await page(1);
  assert.match(unknown, /Double runs are not counted in the finish dates\. Set Used today in By source\./);
  assert.match(known, /Finish dates count 2 double runs from Bonus/);
  assert.doesNotMatch(normal, /double runs/i);
  assert.doesNotMatch(await page(1, Date.UTC(2026, 11, 21, 3)), /double runs/i);
  const resin = html => Number(html.match(/~(\d+) resin/)[1]);
  assert.equal(resin(normal), resin(unknown));
  assert.equal(resin(normal) - resin(known), 40);
});

test('sample plan shows one Double badge and forgets previous usage at server reset', async () => {
  const details = createRequire(import.meta.url)('../src/data/genshin-details.json');
  const dropsState = notices.createState();
  const store = { data: {}, save: () => assert.fail('demo must never save') };
  const { plan } = demo.withDemoLists(store.data, true);
  const queue = plan.genshin.filter(valid);
  const { hour, utcOffset } = genshin.checklist.reset;
  const server = { reset: hour, offset: utcOffset };
  const games = [{ ...genshin, doubleDrops: [] }];
  const reset = Date.UTC(2026, 11, 20, 3);
  for (const time of [reset - 1, reset]) {
    const context = { games, demoOn: true, plan, sample: demo.doubleDrops(time), now: time };
    if (time < reset) assert.equal(dropsState.write(store, context, 'genshin', 'demo-double', 1), true);
    const { doubleDrops, doubleDropsDemo } = dropsState.read(store.data, context);
    const drops = dropsFor(games[0], doubleDrops, time, doubleDropsDemo.genshin, queue);
    const groups = groupBySource(queue, details, time, server);
    const html = await render('../../src/pages/SharedFarming.jsx', {
      gameId: 'genshin', mod, groups, details, drops, bag: demo.bag(time),
    }, 'SourceGroups');
    assert.equal(html.match(/title="Demo double drops">Double/g)?.length, 1);
    assert.match(html, time < reset ? /2 of 3 left today/ : /Up to 3 a day/);
  }
  assert.deepEqual(store.data, {});
});
