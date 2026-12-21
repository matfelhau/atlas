import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { Window } from 'happy-dom';
import Gear from '../electron/gear.cjs';
import demo from '../electron/demo.cjs';
import game from '../electron/games/zzz.cjs';
import { createGearSync } from '../src/gear.js';

register('./helpers/jsx-hooks.mjs', import.meta.url);
const win = new Window();
globalThis.window = win;
globalThis.document = win.document;
globalThis.FormData = win.FormData;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { createElement, act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { Companions } = await import('../src/pages/GearCompanions.jsx');
const mod = { gear: { companion: { one: 'Buddy', many: 'Buddies', title: 'Buddies', group: 'squad', levelMax: game.collectionLevelMax } } };

async function setup(t) {
  const el = document.createElement('div');
  const root = createRoot(el);
  t.after(() => act(async () => root.unmount()));
  let state = { games: [game], gear: Gear.cleanGear(demo.withDemoData({}, true, 100).gear) };
  const samples = state.gear.zzz.companions;
  const details = { companions: Object.fromEntries(samples.map(c => [c.companion, { name: c.id, rarity: 4 }])) };
  const writes = [];
  let stored = {};
  const sync = createGearSync((id, change) => {
    writes.push(change);
    const result = Gear.rendererChange(stored, state.games, id, change);
    if (!result) return false;
    stored = result.gear;
    return result.reply;
  }, fn => { state = fn(state); render(); });
  function render() {
    root.render(createElement(Companions, {
      game, mod, details, companions: state.gear.zzz.companions,
      setGear: (id, change) => sync(state, id, change),
    }));
  }
  await act(async () => render());
  const click = label => act(async () => [...el.querySelectorAll('button')].find(b => b.textContent === label).click());
  const submit = level => act(async () => {
    el.querySelector('[name=level]').value = String(level);
    el.querySelector('form').dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  });
  return { el, samples, click, submit, writes, current: () => state.gear.zzz,
    reload: () => Gear.cleanGear(demo.withDemoData({ gear: stored }, true, 200).gear || stored).zzz };
}

test('demo squad, Edit and Remove work in memory and never send sample IDs to main', async t => {
  const ui = await setup(t);
  const first = ui.samples[0];
  await ui.click('Edit');
  await ui.submit(30);
  assert.equal(ui.current().companions.find(c => c.id === first.id).level, 30);
  await act(async () => ui.el.querySelector('[role=switch]').click());
  assert.equal(ui.current().companions.find(c => c.id === first.id).squad, false);
  await ui.click('Remove');
  assert.equal(ui.current().companions.length, 2);
  assert.deepEqual(ui.writes, []);
  assert.equal(ui.reload().companions.length, 3);
});

test('all three demo entries are available for personal Add and only the saved entry is then excluded', async t => {
  const ui = await setup(t);
  const choices = () => [...ui.el.querySelectorAll('[name=companion] option')].map(o => Number(o.value));
  await ui.click('Add Buddy');
  const ids = ui.samples.map(c => c.companion);
  assert.deepEqual(choices(), ids);
  await ui.submit(30);
  assert.deepEqual(ui.writes, [{ addCompanion: { companion: ids[0], level: 30, squad: false } }]);
  assert.equal(ui.current().weapons.length, 0);
  assert.deepEqual(ui.current().companions, ui.reload().companions);
  assert.equal(ui.reload().weapons.length, 0);
  await ui.click('Add Buddy');
  assert.deepEqual(choices(), ids.slice(1));
});
