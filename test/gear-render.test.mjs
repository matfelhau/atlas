import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, classes } from './helpers/render.mjs';

const page = '../../src/pages/GearArtifacts.jsx';
const names = { yelan: 'Yelan', furina: 'Furina', raiden: 'Raiden' };
const mod = { find: (id) => ({ name: names[id] }) };
const relic = { slot: 'circlet', set: 1, setName: 'Golden Troupe', level: 20, rarity: 5, main: { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 }, subs: [{ prop: 'FIGHT_PROP_CRITICAL_HURT', value: 14 }] };
const worn = { relics: [{ ...relic, main: { prop: 'FIGHT_PROP_HP', value: 1 }, subs: [] }] };
const base = { game: { id: 'genshin' }, mod, owned: ['yelan', 'furina'], builds: { yelan: { relics: [relic] }, furina: worn }, targets: { furina: { cr: { min: 70 } }, yelan: { cr: { min: 70 } } }, teams: { abyssA: ['furina'], abyssB: ['yelan'] }, last: { relic, char: 'yelan', at: 1765100000000, owner: null }, scannerOn: true, setOwner() {} };

test('page uses three widgets with shared classes and the spec text', async () => {
  const html = await render(page, base, 'Artifacts');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'plan-row', 'meter', 'chip', 'btn', 'kv-row']) assert.ok(c.has(k), `uses .${k}`);
  for (const t of ['Who should wear this?', 'Just scanned', 'Best fits', 'Your Abyss teams', 'Last seen on Yelan', 'Percent ATK, HP and DEF are not scored.', 'CRIT Rate 31.1%']) assert.ok(html.includes(t), t);
  assert.equal((html.match(/class="widget"/g) || []).length, 3);
  assert.match(html, /<span class="chip down">Yelan uses it in team 2, Spiral Abyss second half<\/span>/);
  assert.match(html, /Mark as Furina&#x27;s|Mark as Furina's/);
  assert.ok(html.includes('Nothing moves in the game. You swap it yourself.'));
  assert.match(html, /chip up">Upgrade of \d+ points/);
});

test('no conflict once Yelan leaves team 2, and an unknown owner shows the plain chip', async () => {
  let html = await render(page, { ...base, teams: { abyssA: ['furina'], abyssB: [] } }, 'Artifacts');
  assert.ok(!html.includes('uses it in team'));
  html = await render(page, { ...base, builds: { ...base.builds, yelan: worn } }, 'Artifacts');
  assert.match(html, /<span class="chip">Unknown owner<\/span>/);
  assert.ok(!html.includes('uses it in team'));
});

test('empty states use .empty', async () => {
  let html = await render(page, { ...base, last: null }, 'Artifacts');
  assert.ok(classes(html).has('empty'));
  assert.ok(html.includes('No artifact scanned yet') && html.includes('Open an artifact in the game with the scanner on.'));
  html = await render(page, { ...base, last: null, scannerOn: false }, 'Artifacts');
  assert.ok(html.includes('Settings'));
});
