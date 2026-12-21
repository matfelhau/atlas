import { test } from 'node:test';
import assert from 'node:assert/strict';
import game from '../electron/games/zzz.cjs';
import demo from '../electron/demo.cjs';
import Gear from '../electron/gear.cjs';
await import('./helpers/render.mjs');
const { gameModule, features } = await import('../src/games/index.js');
import { collectionSources, createGearSync } from '../src/gear.js';

const games = [game];
const weapon = { weapon: 1, refinement: 1, level: 60 };
const companion = { companion: 1, level: 60, squad: false };

test('ZZZ exposes two collections with matching catalog and demo rows', async () => {
  assert.deepEqual(features(game).filter(f => ['gear', 'companions', 'characters', 'artifacts'].includes(f)), ['gear', 'companions']);
  const mod = gameModule('zzz');
  const details = await mod.loadDetails();
  const agent = mod.characters[0];
  assert.deepEqual(demo.changeOwned([], agent.id, true), [agent.id]);
  assert.equal(mod.find(agent.id), agent);
  const { weapons, companions } = demo.withDemoData({}, true, 100).gear.zzz;
  const { render } = await import('./helpers/render.mjs');
  const source = collectionSources(undefined, weapons);
  const html = await render('../../src/pages/GearWeapons.jsx', { game, mod, details, weapons: source.weapons, builds: {} }, 'Weapons');
  assert.equal(html.match(/>Edit</g)?.length, 5);
  assert.doesNotMatch(html, /No W-Engines known yet/);
  assert.deepEqual(weapons.map(w => details.weapons[w.weapon].rarity), [5, 5, 4, 4, 4]);
  assert.deepEqual(companions.map(c => c.squad), [true, false, false]);
  assert.ok(companions.every(c => details.companions[c.companion] && c.level === mod.gear.companion.levelMax));
  assert.equal(game.terms.weapons, mod.gear.weapon.many);
  assert.equal(game.terms.companions, mod.gear.companion.many);
});

test('ZZZ renderer rejects out of range levels and wrong feature', () => {
  assert.equal(Gear.rendererAction(games, 'zzz', { addWeapon: weapon }), 'addWeapon');
  assert.equal(Gear.rendererAction(games, 'zzz', { addCompanion: companion }), 'addCompanion');
  assert.equal(Gear.rendererAction(games, 'zzz', { addWeapon: { ...weapon, level: 61 } }), null);
  assert.equal(Gear.rendererAction(games, 'zzz', { addCompanion: { ...companion, level: 61 } }), null);
});

test('equal catalog IDs in different collections survive removal and reload independently', () => {
  let gear = {};
  const update = value => { gear = Gear.rendererChange(gear, games, 'zzz', value).gear; };
  update({ addWeapon: weapon });
  update({ addCompanion: companion });
  update({ removeWeapon: gear.zzz.weapons[0].id });
  const reload = () => Gear.cleanGear(demo.withDemoData({ gear: JSON.parse(JSON.stringify(gear)) }, true, 100).gear || gear).zzz;
  assert.deepEqual(reload().weapons, []);
  assert.deepEqual(reload().companions.map(c => c.companion), [1]);
  update({ removeCompanion: gear.zzz.companions[0].id });
  assert.equal(reload().weapons.length, 5);
  assert.equal(reload().companions.length, 3);
});

test('sample squad changes stay local and first real save clears both sample lists', async () => {
  for (const value of [{ addWeapon: weapon }, { addCompanion: companion }]) {
    let state = { games, gear: demo.withDemoData({}, true, 100).gear };
    let calls = 0;
    const save = createGearSync((id, change) => {
      calls++;
      return Gear.rendererChange({}, games, id, change).reply;
    }, fn => { state = fn(state); });
    const row = state.gear.zzz.companions[0];
    assert.ok(await save(state, 'zzz', { editCompanion: { id: row.id, level: 1, squad: false } }));
    assert.equal(calls, 0);
    assert.equal(state.gear.zzz.companions[0].squad, false);
    assert.ok(await save(state, 'zzz', value));
    assert.equal(calls, 1);
    assert.equal(state.gear.zzz.weapons.length, value.addWeapon ? 1 : 0);
    assert.equal(state.gear.zzz.companions.length, value.addCompanion ? 1 : 0);
  }
});
