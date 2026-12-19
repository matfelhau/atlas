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
  assert.equal((html.match(/class="widget"/g) || []).length, 5); // the three #130 widgets, Inventory and Domain drops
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

// --- Inventory and Domain drops (ideas 96 and 123) ---
const items = (...kinds) => kinds.map(([kind, reason, o = {}], i) => ({
  row: { id: 'r' + i, relic: { ...relic, ...(o.relic || {}) }, wearer: o.wearer || null, wearerKnown: o.known !== false, at: 1, removable: !o.wearer },
  verdict: { kind, reason },
}));
const strong = new Set(['FIGHT_PROP_CRITICAL_HURT']);
const some = items(['keep', 'In use', { wearer: 'yelan' }], ['keep', 'Upgrade for Yelan'], ['maybe', 'Might fit later'], ['fodder', '4-star or lower', { relic: { rarity: 4, setName: null, subs: [{ prop: 'FIGHT_PROP_HP', value: 299 }] } }], ['unknown', 'Add a build target to judge this piece', { known: false }]);

test('Inventory: head, filter chips, rows, verdict chips with titles and the note', async () => {
  const html = await render(page, { items: some, strong, name: (id) => names[id], gameId: 'genshin', removePiece() {} }, 'Inventory');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'chip', 'btn', 'roster']) assert.ok(c.has(k), k);
  for (const k of ['primary', 'down']) assert.ok(!c.has(k), 'no ' + k);
  for (const t of ['Inventory', 'Verdict follows your build targets', 'All pieces', 'Keep', 'Maybe', 'Fodder', 'CRIT Rate 31.1%', 'Circlet · Golden Troupe', 'Unknown set', 'Unused', 'Unknown owner', 'No targets', 'Atlas suggests. You lock, use or destroy pieces in the game yourself.']) assert.ok(html.includes(t), t);
  assert.match(html, /<span class="chip up" title="In use">Keep<\/span>/);
  assert.match(html, /<span class="chip up" title="Upgrade for Yelan">Keep<\/span>/);
  assert.match(html, /<span class="chip" title="Might fit later">Maybe<\/span>/);
  assert.match(html, /<span class="chip" title="4-star or lower">Fodder<\/span>/);
  assert.match(html, /<span class="chip" title="Add a build target to judge this piece">No targets<\/span>/);
  assert.match(html, /<span class="chip strong">CRIT DMG 14%<\/span>/);
  assert.match(html, /<a href="#\/game\/genshin\/characters\/yelan">Yelan<\/a>/);
  assert.equal((html.match(/aria-pressed="true"/g) || []).length, 1);
  assert.match(html, /<button class="chip on" aria-pressed="true">All pieces<\/button>/);
});

test('Inventory: Remove only on rows nobody wears, as a ghost small button; no Show more under 50 rows', async () => {
  const html = await render(page, { items: some, strong, name: (id) => names[id] }, 'Inventory');
  assert.equal((html.match(/<button class="btn ghost small">Remove<\/button>/g) || []).length, 4);
  assert.ok(!html.includes('Show more'));
});

test('Inventory: 50 rows then a block Show more button', async () => {
  const many = Array.from({ length: 51 }, (_, i) => ({ ...items(['maybe', 'Might fit later'])[0], row: { ...items(['maybe', 'x'])[0].row, id: 'm' + i } }));
  const html = await render(page, { items: many, strong, name: (id) => id }, 'Inventory');
  assert.equal((html.match(/<tr>/g) || []).length, 51); // header + 50
  assert.match(html, /<button class="btn block">Show more<\/button>/);
});

test('Inventory: empty state uses .empty with the hint and no button', async () => {
  const html = await render(page, { items: [] }, 'Inventory');
  assert.ok(classes(html).has('empty'));
  assert.ok(html.includes('No artifacts read yet') && html.includes('Open an artifact in the game with the scanner on.'));
  assert.ok(!html.includes('<button') && !html.includes('Atlas suggests'));
});

const reset = { hour: 4, utcOffset: 1 };
const NOW = Date.parse('2026-12-17T12:00:00Z');
const runs = [
  { at: Date.parse('2026-12-16T12:00:00Z'), domain: 'Ridge Watch', five: 2, four: 1 },
  { at: Date.parse('2026-12-15T12:00:00Z'), domain: null, five: 1, four: 2 },
  { at: Date.parse('2026-11-20T12:00:00Z'), domain: 'Ridge Watch', five: 0, four: 3 },
];

test('DomainDrops: head, stats, chart, table and Remove last run use the shared classes', async () => {
  const html = await render(page, { runs, reset, now: NOW, removeRun() {} }, 'DomainDrops');
  const c = classes(html);
  for (const k of ['widget', 'w-head', 'w-note', 'kpis', 'big', 'label', 'chart2', 'btn', 'ghost', 'small']) assert.ok(c.has(k), k);
  assert.ok(!c.has('primary') && !c.has('down'));
  for (const t of ['Domain drops', 'Read from the reward screen after each run', 'Runs logged', '5-star per run', '5-star per run, last 8 weeks', 'By domain', 'Domain', 'Runs', 'Ridge Watch', 'Unknown']) assert.ok(html.includes(t), t);
  assert.match(html, /<div class="big">3<\/div><div class="label">Runs logged<\/div>/);
  assert.match(html, /<div class="big">1\.00<\/div><div class="label">5-star per run<\/div>/);
  assert.equal((html.match(/class="col/g) || []).length, 8);
  assert.equal((html.match(/class="b none"/g) || []).length, 6, 'weeks with no runs are empty bars');
  assert.match(html, /<button class="btn ghost small">Remove last run<\/button>/);
  assert.ok(!html.includes('No domain runs read yet'));
});

test('DomainDrops: no runs shows the empty state and Unknown per-run stat, with no chart or button', async () => {
  const html = await render(page, { runs: [], reset, now: NOW }, 'DomainDrops');
  assert.ok(classes(html).has('empty'));
  assert.ok(html.includes('No domain runs read yet') && html.includes('Finish an artifact domain with the scanner on. Atlas reads the reward screen.'));
  assert.match(html, /<div class="big">0<\/div><div class="label">Runs logged<\/div>/);
  assert.match(html, /<div class="big">Unknown<\/div><div class="label">5-star per run<\/div>/);
  assert.ok(!html.includes('chart2') && !html.includes('Remove last run') && !html.includes('NaN'));
});

test('page order: stats row, the three #130 widgets, Inventory, then Domain drops; the stats count read pieces', async () => {
  const pieces = [{ id: 'p-1', relic: { ...relic, slot: 'sands' }, char: null, at: 5 }];
  const html = await render(page, { ...base, pieces, runs, now: NOW }, 'Artifacts');
  const at = (t) => html.indexOf(t);
  const order = ['Artifacts read', 'Just scanned', 'Best fits', 'Your Abyss teams', 'Inventory', 'Domain drops'].map(at);
  assert.ok(order.every((n) => n > 0), order.join());
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(html.includes('Safe fodder') && html.includes('Equipped') && html.includes('Unused'));
  assert.match(html, /<div class="big">3<\/div><div class="label">Artifacts read<\/div>/); // 2 worn (yelan, furina) + 1 read
});

test('page without a scan still shows stats, Inventory and Domain drops; no targets shows "No targets" and 0 safe fodder', async () => {
  const pieces = [{ id: 'p-1', relic, char: null, at: 5 }];
  const html = await render(page, { ...base, last: null, builds: {}, targets: {}, owned: ['unlisted'], pieces, now: NOW }, 'Artifacts');
  assert.ok(html.includes('No artifact scanned yet') && html.includes('Inventory') && html.includes('Domain drops'));
  assert.match(html, /<div class="big">0<\/div><div class="label">Safe fodder<\/div>/);
  assert.match(html, /<span class="chip" title="Add a build target to judge this piece">No targets<\/span>/);
});

test('page: an unequipped 4-star piece is Fodder and an unused upgrade is Keep with the name', async () => {
  const four = { id: 'p-4', relic: { ...relic, rarity: 4, set: 2, setName: 'Other' }, char: null, at: 6 };
  const up = { id: 'p-5', relic: { ...relic, slot: 'plume', subs: [{ prop: 'FIGHT_PROP_CRITICAL_HURT', value: 60 }], main: { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 } }, char: null, at: 7 };
  const builds = { yelan: { relics: [relic, { ...relic, slot: 'plume', subs: [{ prop: 'FIGHT_PROP_CRITICAL_HURT', value: 5 }] }] } };
  const html = await render(page, { ...base, builds, owned: ['yelan'], targets: { yelan: { cr: { min: 70 }, cd: { min: 140 } } }, pieces: [four, up], now: NOW }, 'Artifacts');
  assert.match(html, /<span class="chip" title="4-star or lower">Fodder<\/span>/);
  assert.match(html, /<span class="chip up" title="Upgrade for Yelan">Keep<\/span>/);
  assert.match(html, /<div class="big">1<\/div><div class="label">Safe fodder<\/div>/);
});

test('page: a confirmed owner contradicted by an older same-slot scan shows one owner label, no Safe fodder and no Remove', async () => {
  const four = { ...relic, rarity: 4, main: { prop: 'FIGHT_PROP_HP', value: 2 }, subs: [] };
  const html = await render(page, { ...base, builds: { furina: worn, yelan: { relics: [] } }, targets: { yelan: { cr: { min: 70 } } }, last: { relic: four, char: 'yelan', at: 5, owner: 'furina' }, pieces: [{ id: 'p-9', relic: four, char: 'yelan', at: 5 }], now: NOW }, 'Artifacts');
  assert.ok(!html.includes('Worn by Furina'));
  assert.equal((html.match(/Unknown owner/g) || []).length, 2, 'one chip on the scan card, one in the table row');
  assert.ok(!html.includes('>Remove<'));
  assert.doesNotMatch(html, /<span class="chip" title="[^"]*">Fodder<\/span>/);
  assert.match(html, /<div class="big">0<\/div><div class="label">Safe fodder<\/div>/);
});

test('page: a confirmed owner contradicted by another character shows one owner label, no Safe fodder and no Remove', async () => {
  for (const rarity of [4, 5]) {
    const piece = { ...relic, rarity, main: { prop: 'FIGHT_PROP_HP', value: 2 }, subs: [] };
    // Scanned on yelan, whose build now holds an older piece in that slot; furina is confirmed but has no build data.
    const html = await render(page, { ...base, builds: { yelan: worn }, targets: { yelan: { cr: { min: 70 } } }, last: { relic: piece, char: 'yelan', at: 5, owner: 'furina' }, pieces: [{ id: 'p-9', relic: piece, char: 'yelan', at: 5 }], now: NOW }, 'Artifacts');
    assert.ok(!html.includes('<div class="w-note">Worn by'), `${rarity}*`);
    assert.equal((html.match(/Unknown owner/g) || []).length, 2, 'one chip on the scan card, one in the table row');
    assert.ok(!html.includes('>Remove<'));
    assert.ok(!html.includes('<span class="chip">Unused</span>'));
    assert.doesNotMatch(html, /<span class="chip" title="[^"]*">Fodder<\/span>/);
    assert.match(html, /<div class="big">0<\/div><div class="label">Safe fodder<\/div>/);
  }
});

test('page: no manual mark and an older contradictory scan shows Unknown owner, no Remove, no Fodder chip and no Safe fodder (4 and 5 star)', async () => {
  for (const rarity of [4, 5]) {
    const piece = { ...relic, rarity, main: { prop: 'FIGHT_PROP_HP', value: 2 }, subs: [] };
    // Read on yelan; yelan now wears another piece in that slot; nobody wears this one; no owner was marked.
    const html = await render(page, { ...base, builds: { yelan: worn }, targets: { yelan: { cr: { min: 70 } } }, last: null, pieces: [{ id: 'p-9', relic: piece, char: 'yelan', at: 5 }], now: NOW }, 'Artifacts');
    assert.ok(html.includes('Unknown owner'), `${rarity}*`);
    assert.ok(!html.includes('>Remove<'));
    assert.ok(!html.includes('<span class="chip">Unused</span>'));
    assert.doesNotMatch(html, /<span class="chip" title="[^"]*">Fodder<\/span>/);
    assert.match(html, /<div class="big">0<\/div><div class="label">Safe fodder<\/div>/);
  }
});
