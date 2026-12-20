// Skjermskanneren: bildebehandling, tolking av OCR-tekst og lagring. OCR-tekstene i
// test/fixtures/scan-mualani.json er lest av den ekte motoren fra Mathias sine skjermbilder
// (2560x1440) av Mualani: Attributes, Weapons, Artifacts, Constellation, Talents og Profile.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const img = require('../electron/scan-image.cjs');
const parse = require('../electron/scan-parse.cjs');
const Scanner = require('../electron/scanner.cjs');
const genshin = require('../electron/scan/genshin.cjs');
const game = require('../electron/games/index.cjs').find((g) => g.id === 'genshin');
const parseScan = (scan, d) => parse.parseScan(scan, d, genshin, game);
const settings = require('../electron/settings.cjs');

const fixtures = require('./fixtures/scan-mualani.json');
const data = genshin.namesFrom(require('../src/data/genshin-characters.json'), require('../src/data/genshin-details.json'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-scan-'));

// Et ensfarget BGRA-bilde.
function fill(w, h, [r, g, b]) {
  const buf = Buffer.alloc(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) { buf[i] = b; buf[i + 1] = g; buf[i + 2] = r; buf[i + 3] = 255; }
  return buf;
}
function paint(buf, W, x0, y0, x1, y1, [r, g, b]) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; buf[i] = b; buf[i + 1] = g; buf[i + 2] = r; }
}

test('regions scale with the screen and stay in the 16:9 area on wide screens', () => {
  assert.deepEqual(img.frame(2560, 1440), { x: 0, y: 0, w: 2560, h: 1440 });
  assert.deepEqual(img.frame(3440, 1440), { x: 440, y: 0, w: 2560, h: 1440 });
  assert.deepEqual(img.frame(1920, 1200), { x: 0, y: 60, w: 1920, h: 1080 });
  const r = img.rect(1920, 1080, genshin.REGIONS.panel);
  assert.equal(r.x, Math.round(0.74 * 1920));
  assert.ok(r.x + r.width <= 1920 && r.y + r.height <= 1080);
  assert.equal(img.rect(3440, 1440, genshin.REGIONS.head).x, 440 + Math.round(0.06 * 2560));
});

test('binarize makes text black: bright keeps white only, warm also keeps gold', () => {
  const px = (rgb, mode) => img.binarize(fill(1, 1, rgb), 1, 1, mode)[0];
  assert.equal(px([255, 255, 255], 'bright'), 0);
  assert.equal(px([20, 30, 80], 'bright'), 255);
  assert.equal(px([210, 190, 140], 'bright'), 255); // beige navn forsvinner i den lyse varianten
  assert.equal(px([210, 190, 140], 'warm'), 0);
  assert.equal(px([60, 140, 230], 'warm'), 255); // blå bakgrunn er aldri tekst
  assert.equal(img.binarize(fill(2, 1, [0, 0, 0]), 2, 1).length, 8);
});

test('signature notices a changed panel but not small flicker', () => {
  const a = fill(64, 64, [20, 30, 80]);
  const b = Buffer.from(a);
  paint(b, 64, 0, 0, 1, 1, [255, 255, 255]); // én stjerne som blinker
  const c = Buffer.from(a);
  paint(c, 64, 0, 0, 64, 20, [255, 255, 255]); // ny tekst
  const sa = img.signature(a, 64, 64);
  assert.equal(sa.length, 256);
  assert.ok(img.same(sa, img.signature(b, 64, 64)));
  assert.ok(!img.same(sa, img.signature(c, 64, 64)));
  assert.ok(!img.same(sa, null));
});

test('constellations count the icons before the first padlock', () => {
  const W = 1280;
  const H = 720;
  const make = (unlocked) => {
    const buf = fill(W, H, [40, 50, 120]);
    genshin.CONS_NODES.forEach((p, i) => {
      const [x, y] = img.at(W, H, p);
      const r = Math.round(0.02 * H);
      paint(buf, W, x - r, y - r, x + r, y + r, i < unlocked ? [80, 200, 230] : [10, 12, 20]);
      if (i >= unlocked) paint(buf, W, x - 4, y - 4, x + 4, y + 4, [255, 255, 255]); // hengelåsen
    });
    return buf;
  };
  for (const n of [0, 1, 4, 6]) assert.equal(genshin.consUnlocked(make(n), W, H), n);
});

test('reads every screen from the real screenshots', () => {
  const read = (k) => parseScan(fixtures[k], data);
  assert.deepEqual(read('attributes'), { screen: 'attributes', char: 'mualani', enka: 10000102,
    patch: { level: 90, ascension: 6, friendship: 6, stats: { hp: 38041, atk: 1148, def: 772, em: 119 } } });
  assert.deepEqual(read('weapon').patch.weapon, { id: 14516, name: "Surf's Up", rarity: 5, level: 80, refinement: 1, baseAtk: 475,
    sub: { prop: 'FIGHT_PROP_CRITICAL_HURT', value: 80.4 }, icon: 'UI_EquipIcon_Catalyst_MechaPufferfish' });
  assert.deepEqual(read('talents').patch, { talents: [3, 7, 6] });
  assert.deepEqual(read('constellation').patch, { cons: 1 });
  assert.deepEqual(read('sets').patch, { sets: [{ id: 15038, pieces: 4 }] });
  assert.equal(read('profile').error, 'Nothing to read on this screen');
});

test('a new character with no talent or constellation names yet is still read and saved', () => {
  const read = (k) => parseScan({ ...fixtures[k], head: 'Cryo / Anastasya' }, data);
  assert.equal(genshin.readHead('> Cryo / Anastasya |', data.characters).id, 'anastasya');
  assert.deepEqual(read('attributes'), { screen: 'attributes', char: 'anastasya', enka: 10000149,
    patch: { level: 90, ascension: 6, friendship: 6, stats: { hp: 38041, atk: 1148, def: 772, em: 119 } } });
  assert.equal(read('weapon').patch.weapon.id, 14516);
  assert.deepEqual(read('sets').patch, { sets: [{ id: 15038, pieces: 4 }] });
  // Talentene leses fra de tre Lv.-linjene når navnene mangler.
  assert.deepEqual(read('talents').patch, { talents: [3, 7, 6] });
  assert.equal(genshin.parseTalents('Lv. 3\nLv. 7', []), null);
  assert.equal(genshin.detectScreen('Lv. 3\nLv. 7\nLv. 6', { talents: [], cons: [] }), null);
  // Med navn i dataene brukes ikke reserveløsningen.
  assert.equal(genshin.detectScreen('Select Combat Talent to Upgrade', data.names.mualani), null);
});

test('parseScan needs a character name at the top', () => {
  assert.equal(parseScan({ head: 'Paimon Menu', passes: ['Max HP 100'] }, data).error, 'Not a character screen');
  assert.equal(parseScan({ head: '', passes: [] }, data).error, 'Not a character screen');
  // Constellation-skjermen uten gyldig tall fra ikonene lagrer ingenting.
  const c = parseScan({ ...fixtures.constellation, cons: null }, data);
  assert.equal(c.error, 'Could not read this screen');
  assert.equal(genshin.readHead('>» Hydro / Mualani |', data.characters).id, 'mualani');
  assert.equal(genshin.readHead('Electro / Raiden Shogun', data.characters).id, 'raiden-shogun');
  assert.equal(genshin.readHead('Pyro / Mavuika', data.characters).id, 'mavuika');
});

test('OCR slips in numbers and levels are corrected', () => {
  assert.equal(parse.fixDigits('n9'), '119');
  assert.equal(parse.fixDigits('l,O48'), '1,048');
  assert.equal(parse.fixDigits('Mastery'), 'Mastery');
  assert.deepEqual(genshin.levelOf('Level 907/90'), { level: 90, max: 90 });
  assert.deepEqual(genshin.levelOf('Lv. 80/80'), { level: 80, max: 80 });
  assert.deepEqual(genshin.levelOf('Level 95/100'), { level: 95, max: 100 });
  assert.equal(genshin.levelOf('Level 90'), null);
  assert.equal(genshin.levelOf('Lv. 90/80'), null);
  // Totaler fra artefakt-oversikten ("+16,023") er ikke karakterens stats.
  assert.deepEqual(genshin.readStats('Max HP +16,023\nCRIT Rate 45.2%\nCRIT DMG 120.5%\nEnergy Recharge 131.6%'), { cr: 45.2, cd: 120.5, er: 131.6 });
});

test('the Details view of attributes is read without a level', () => {
  const text = 'Max HP 19,880\nATK 2,105\nDEF 1,014\nCRIT Rate 64.3%\nCRIT DMG 132.6%\nEnergy Recharge 268.4%';
  const r = parseScan({ head: 'Electro / Raiden Shogun', passes: [text] }, data);
  assert.equal(r.screen, 'attributes');
  assert.deepEqual(r.patch.stats, { hp: 19880, atk: 2105, def: 1014, cr: 64.3, cd: 132.6, er: 268.4 });
  assert.equal(r.patch.level, undefined);
});

test('talents fall back to the Lv. lines in order when names are missing', () => {
  const names = data.names.mualani.talents;
  assert.deepEqual(genshin.parseTalents('Lv. 3 7a\nL }\nLv.7 Low\nLv. 6 <=', names), [3, 7, 6]);
  assert.equal(genshin.parseTalents('nothing here', names), null);
});

test('a single artifact piece is read with set, main stat and substats', () => {
  const text = 'Gilded Corsage\nFlower of Life\nHP\n4,780\n+20\n• CRIT Rate+10.5%\n• CRIT DMG+14.0%\n• ATK+5.8%\n• Energy Recharge+6.5%\nEmblem of Severed Fate:';
  const r = parseScan({ head: 'Electro / Raiden Shogun', passes: [text] }, data);
  assert.equal(r.screen, 'artifact');
  const relic = r.patch.relic;
  assert.equal(relic.slot, 'flower');
  assert.equal(relic.set, 15020);
  assert.equal(relic.icon, 'UI_RelicIcon_15020_4');
  assert.deepEqual(relic.main, { prop: 'FIGHT_PROP_HP', value: 4780 });
  assert.equal(relic.level, 20);
  assert.deepEqual(relic.subs.map((s) => s.prop), ['FIGHT_PROP_CRITICAL', 'FIGHT_PROP_CRITICAL_HURT', 'FIGHT_PROP_ATTACK_PERCENT', 'FIGHT_PROP_CHARGE_EFFICIENCY']);
});

test('applyScan layers scans and replaces relics per slot', () => {
  let r = genshin.applyScan(null, { level: 80, ascension: 5, stats: { hp: 100 } }, 1);
  r = genshin.applyScan(r, { stats: { cr: 5 }, friendship: 6 }, 2);
  r = genshin.applyScan(r, { relic: { slot: 'sands', main: {} } }, 3);
  r = genshin.applyScan(r, { relic: { slot: 'flower', main: { v: 1 } } }, 4);
  r = genshin.applyScan(r, { relic: { slot: 'flower', main: { v: 2 } } }, 5);
  r = genshin.applyScan(r, { sets: [{ id: 15038, pieces: 4 }], cons: 0 }, 6);
  assert.equal(r.level, 80);
  assert.deepEqual(r.stats, { hp: 100, cr: 5 });
  assert.equal(r.friendship, 6);
  assert.deepEqual(r.relics.map((x) => x.slot), ['flower', 'sands']);
  assert.equal(r.relics[0].main.v, 2);
  assert.equal(r.cons, 0);
  assert.deepEqual(r.sets, [{ id: 15038, pieces: 4 }]);
  assert.equal(r.updated, 6);
  assert.equal(genshin.summary({ patch: { talents: [1, 1, 1] } }, 'Mualani'), 'Mualani: Talents saved');
  assert.equal(genshin.summary({ patch: { cons: 1 } }, 'Mualani'), 'Mualani: Constellations saved');
  assert.equal(genshin.summary({ error: 'Nope' }, 'x'), 'Nope');
});

// En falsk skjerm og OCR: OCR svarer i rekkefølge (toppen, så lys og varm variant av panelet).
function fake(dir, frames, replies, opts = {}) {
  const calls = [];
  const s = new Scanner(dir, { layout: genshin, game,
    capture: async () => frames(),
    encode: (b) => b,
    ocr: async (png, psm) => { calls.push(psm); const r = replies.shift(); if (r instanceof Error) throw r; return r ?? ''; },
    data,
    ...opts,
  });
  return { s, calls };
}
const W = 320;
const H = 180;
const frame = (color = [20, 30, 80]) => ({ width: W, height: H, bgra: fill(W, H, color) });

test('a screen is read once it has stood still, and only once', async () => {
  const dir = tmp();
  const f = frame();
  const head = fixtures.attributes.head;
  let changes = 0;
  const { s, calls } = fake(dir, () => [f], [head, head, ...fixtures.attributes.passes, head], { onChange: () => { changes += 1; } });
  assert.equal(await s.tick(1), null); // første bilde: venter
  const r = await s.tick(2);
  assert.equal(r.patch.level, 90);
  assert.equal(await s.tick(3), null); // samme bilde: leses ikke igjen
  assert.deepEqual(calls, ['6', '6', '6', '3', '6']);
  assert.equal(changes, 1);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'scans.json'), 'utf8'));
  assert.equal(saved.chars.mualani.level, 90);
  assert.equal(saved.chars.mualani.enka, 10000102);
  assert.deepEqual(s.view(), { count: 1, last: { at: 2, char: 'mualani', text: 'Mualani: Level and stats saved' } });
  // Lagret data lastes inn igjen ved neste start.
  assert.equal(new Scanner(dir, { layout: genshin, game, data }).chars.mualani.stats.em, 119);
});

test('a brand-new character (Anastasya) is saved to scans.json', async () => {
  const dir = tmp();
  const f = frame();
  const head = 'Cryo / Anastasya';
  const { s } = fake(dir, () => [f], [head, head, ...fixtures.attributes.passes]);
  assert.equal(await s.tick(1), null);
  assert.equal((await s.tick(2)).char, 'anastasya');
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'scans.json'), 'utf8'));
  assert.equal(saved.chars.anastasya.level, 90);
  assert.equal(saved.chars.anastasya.enka, 10000149);
  assert.equal(s.view().last.text, 'Anastasya: Level and stats saved');
});

test('a new character or a changed panel starts a new wait', async () => {
  const { s } = fake(tmp(), () => [frame()], ['Hydro / Mualani', 'Electro / Raiden Shogun', 'Electro / Raiden Shogun', 'x', 'y']);
  await s.tick(1);
  assert.equal(await s.tick(2), null); // ny karakter: vent ett bilde til
  assert.ok(await s.tick(3)); // stod stille: leses (men ingenting å lagre)
});

test('nothing is captured while scanning is off or Genshin is closed', async () => {
  let captured = 0;
  const s = new Scanner(tmp(), { layout: genshin, game, capture: async () => { captured += 1; return []; }, encode: (b) => b, ocr: async () => '', data, enabled: () => false });
  assert.equal(await s.tick(), null);
  assert.equal(captured, 0);
});

test('the scanner survives OCR errors, missing screens and other screens', async () => {
  const { s } = fake(tmp(), () => [frame()], [new Error('worker died')]);
  assert.equal(await s.tick(), null);
  assert.equal(s.busy, false);
  const none = fake(tmp(), () => null, []);
  assert.equal(await none.s.tick(), null);
  // Verdenskartet, menyer osv.: ingen karakter øverst, så panelet leses ikke.
  const world = fake(tmp(), () => [frame()], ['Paimon']);
  assert.equal(await world.s.tick(), null);
  assert.deepEqual(world.calls, ['6']);
  // Ødelagt lagringsfil gir tom start.
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'scans.json'), '{oops');
  assert.deepEqual(new Scanner(dir, { layout: genshin, game, data }).chars, {});
});

test('same data twice is not saved again', async () => {
  const dir = tmp();
  const { s } = fake(dir, () => [frame()], []);
  const result = parseScan(fixtures.talents, data);
  s.apply(result, 1);
  const before = fs.statSync(path.join(dir, 'scans.json')).mtimeMs;
  fs.utimesSync(path.join(dir, 'scans.json'), 0, 0);
  s.apply(result, 2);
  assert.equal(fs.statSync(path.join(dir, 'scans.json')).mtimeMs, 0);
  assert.ok(before > 0);
  assert.equal(s.view().last.at, 2);
  assert.equal(s.forget('mualani'), true);
  assert.equal(s.forget('mualani'), false);
});

test('mergeBuilds puts scans on top of base builds by game character id', () => {
  const base = { 10000052: { id: 10000052, level: 90, ascension: 6, cons: 2, friendship: 10, skills: { 1: 9 }, extra: {}, weapon: { id: 1 }, relics: [{ slot: 'flower', set: 1 }, { slot: 'plume', set: 1 }], stats: { hp: 1, cr: 50 } } };
  const scans = {
    'raiden-shogun': { enka: 10000052, level: 90, cons: 3, relics: [{ slot: 'plume', set: 2 }], stats: { hp: 2 }, updated: 9 },
    mualani: { enka: 10000102, talents: [3, 7, 6], sets: [{ id: 15038, pieces: 4 }], updated: 8 },
    broken: { level: 1 },
  };
  const out = genshin.mergeBuilds(base, scans);
  assert.equal(out[10000052].cons, 3);
  assert.equal(out[10000052].friendship, 10);
  assert.deepEqual(out[10000052].relics.map((r) => r.set), [1, 2]);
  assert.deepEqual(out[10000052].stats, { hp: 2, cr: 50 });
  assert.equal(out[10000052].scanned, 9);
  assert.deepEqual(out[10000102].talents, [3, 7, 6]);
  assert.deepEqual(out[10000102].sets, [{ id: 15038, pieces: 4 }]);
  assert.equal(out[10000102].level, 1);
  assert.equal(out[10000102].weapon, null);
  assert.equal(Object.keys(out).length, 2);
  assert.deepEqual(genshin.mergeBuilds(null, null), {});
});

test('the name lists cover characters, weapons, sets, talents and constellations', () => {
  assert.ok(data.characters.length > 100);
  assert.ok(data.characters.every((c) => !c.name.includes('(') && c.enka));
  assert.equal(data.names.mualani.talents.length, 3);
  assert.equal(data.names.mualani.cons.length, 6);
  assert.ok(data.weapons.find((w) => w.id === 14516).icon);
  assert.ok(data.sets.find((s) => s.name === 'Obsidian Codex'));
});

test('crop copies the right pixels', () => {
  const f = frame();
  paint(f.bgra, W, 10, 20, 12, 22, [255, 0, 0]);
  const out = Scanner.crop(f, { x: 10, y: 20, width: 2, height: 2 });
  assert.equal(out.length, 16);
  assert.equal(out[2], 255);
  assert.equal(out[14], 255);
});

test('screen reading requires a new local choice, even after saving old defaults', () => {
  assert.equal(settings.read({}).scanner, false);
  const old = { settings: { scanner: true } };
  assert.equal(settings.read(old).scanner, false);
  settings.write(old, 'paused', true);
  assert.equal(settings.read(old).scanner, false);
  const d = {};
  assert.equal(settings.write(d, 'scanner', 'yes'), false);
  assert.equal(settings.write(d, 'scanner', true), true);
  settings.write(d, 'paused', true);
  const restored = require('../electron/migrate.cjs').migrate(JSON.parse(JSON.stringify(d)));
  assert.equal(settings.read(restored).scanner, true);
  assert.equal(settings.write(d, 'scanner', false), true);
  assert.equal(settings.read(d).scanner, false);
});

test('an active layout captures only between opt-in and revocation', async () => {
  const profile = { settings: { scanner: true } };
  let captures = 0;
  const scanner = new Scanner(tmp(), { layout: genshin, game, data: {},
    enabled: () => settings.read(profile).scanner,
    capture: async () => { captures++; return []; } });
  await scanner.tick();
  assert.equal(captures, 0);
  settings.write(profile, 'scanner', true);
  await scanner.tick();
  assert.equal(captures, 1);
  settings.write(profile, 'scanner', false);
  await scanner.tick();
  assert.equal(captures, 1);
});

test('imported settings cannot turn on screen reading', () => {
  const transfer = require('../electron/transfer.cjs');
  const file = transfer.buildExport({ data: {}, settings: { scanner: true, paused: true } });
  assert.equal(file.settings.scanner, undefined);
  file.settings.scanner = true;
  file.settings.scannerOptIn = true;
  const parsed = transfer.parse(JSON.stringify(file));
  assert.deepEqual(parsed.file.settings, { paused: true });
});

test('the demo scan merges into a full build', () => {
  const demo = require('../electron/demo.cjs');
  const out = genshin.mergeBuilds(demo.BUILDS, demo.SCANS);
  assert.equal(out[10000052].level, 90); // Raiden fra demo-builds er urørt
  assert.equal(out[10000052].scanned, undefined);
  assert.deepEqual(out[10000102].talents, [3, 7, 6]);
  assert.equal(out[10000102].weapon.id, 14516);
  assert.ok(out[10000102].scanned);
});

test('a partly read weapon never replaces a fully read one', () => {
  // Uten "Lv. 80/80" i noen av variantene: ingen patch med null.
  const noLevel = fixtures.weapon.passes.map((p) => p.replace(/Lv\. 80[^\n]*/g, ''));
  assert.equal(parseScan({ ...fixtures.weapon, passes: noLevel }, data).error, 'Could not read this screen');
  const noAtk = fixtures.weapon.passes.map((p) => p.replace(/Base ATK 475/g, ''));
  assert.equal(parseScan({ ...fixtures.weapon, passes: noAtk }, data).error, 'Could not read this screen');
  // applyScan: samme våpen fyller hullene fra det lagrede, et nytt halvt lest våpen lagres ikke.
  const full = parseScan(fixtures.weapon, data).patch.weapon;
  const stored = genshin.applyScan(null, { weapon: full }, 1);
  const filled = genshin.applyScan(stored, { weapon: { ...full, level: null, refinement: 2 } }, 2);
  assert.equal(filled.weapon.level, 80);
  assert.equal(filled.weapon.baseAtk, 475);
  assert.equal(filled.weapon.refinement, 2);
  const other = genshin.applyScan(stored, { weapon: { id: 1, name: 'Other', level: 90, baseAtk: null } }, 3);
  assert.deepEqual(other.weapon, full);
  assert.equal(genshin.applyScan(null, { weapon: { id: 1, level: null, baseAtk: 40 } }, 4).weapon, undefined);
  assert.equal(genshin.applyScan(null, { weapon: { id: 1, level: 1, baseAtk: 40 } }, 4).weapon.level, 1);
});

test('the Artifacts overview reads 2 or 4 pieces per set', () => {
  const sets = data.sets;
  // Ekte OCR: "+ 2-Piece Set" og en ødelagt 4-delslinje ("or 3 e Set: After the") under Obsidian Codex.
  assert.deepEqual(genshin.parseSets(fixtures.sets.passes[0], sets), [{ id: 15038, pieces: 4 }]);
  assert.deepEqual(genshin.parseSets('Set Bonus\nObsidian Codex\n2-Piece Set: While the\nequipping character', sets), [{ id: 15038, pieces: 2 }]);
  assert.deepEqual(genshin.parseSets('Set Bonus\nObsidian Codex\n~ 5 PieceRScidf\n4-Piece Set: After', sets), [{ id: 15038, pieces: 4 }]);
  assert.deepEqual(genshin.parseSets('Obsidian Codex\nequipping\n4 Piece', sets), [{ id: 15038, pieces: 4 }]);
  // To ulike sett er alltid 2+2, også om teksten nevner 4-Piece.
  const two = genshin.parseSets('Set Bonus\nObsidian Codex\n2-Piece Set: x\nEmblem of Severed Fate\n2-Piece Set: y\n4-Piece Set: z', sets);
  assert.deepEqual([...two].sort((a, b) => a.id - b.id), [{ id: 15020, pieces: 2 }, { id: 15038, pieces: 2 }]);
  assert.equal(genshin.parseSets('Set Bonus\nnothing', sets), null);
});

test('scanCoverage: empty record, full record, hand entry only', () => {
  const none = genshin.scanCoverage({});
  assert.deepEqual(none, { attributes: false, weapon: false, artifacts: false, talents: false, cons: false, friendship: false, hand: [] });
  assert.equal(genshin.scanCoverage(null).attributes, false);
  const relics = ['flower', 'plume', 'sands', 'goblet', 'circlet'].map((slot) => ({ slot }));
  const full = genshin.scanCoverage({ level: 90, weapon: { id: 1 }, relics, talents: [1, 2, 3], cons: 0, friendship: 0 });
  assert.deepEqual(full, { attributes: true, weapon: true, artifacts: true, talents: true, cons: true, friendship: true, hand: [] });
  assert.equal(genshin.scanCoverage({ sets: [{ id: 1, pieces: 4 }] }).artifacts, true);
  assert.equal(genshin.scanCoverage({ relics: relics.slice(0, 4) }).artifacts, false);
  assert.equal(genshin.scanCoverage({ talents: [1, 2] }).talents, false);
  const hand = genshin.scanCoverage({ manual: { level: 80, cons: 2, talents: [1, 1, 1] } });
  assert.deepEqual(hand, { attributes: true, weapon: false, artifacts: false, talents: true, cons: true, friendship: false, hand: ['attributes', 'talents', 'cons'] });
  assert.deepEqual(genshin.scanCoverage({ level: 90, manual: { level: 80 } }).hand, [], 'a real scan is not by hand');
});

test('mergeBuilds adds cover from the raw record, not from defaults', () => {
  const b = genshin.mergeBuilds({}, { x: { enka: 10000, weapon: { id: 1 } } })[10000];
  assert.equal(b.level, 1);
  assert.equal(b.cons, 0);
  assert.equal(b.cover.attributes, false);
  assert.equal(b.cover.cons, false);
  assert.equal(b.cover.weapon, true);
});

test('friendship is read from Friendship and Companionship, 0 to 10 only', () => {
  assert.equal(genshin.readFriendship('Details\nFriendship 9 >'), 9);
  assert.equal(genshin.readFriendship('Companionship 9'), 9);
  assert.equal(genshin.readFriendship('Friendship 0'), 0);
  assert.equal(genshin.readFriendship('Friendship 10'), 10);
  assert.equal(genshin.readFriendship('Friendship 11'), null);
  assert.equal(genshin.readFriendship('Birthday 8/3'), null);
  assert.equal(genshin.parseAttributes('Level 90/90\nMax HP 38,041\nCompanionship 7').friendship, 7);
  assert.equal('friendship' in genshin.parseAttributes('Level 90/90\nMax HP 38,041\nFriendship 11'), false);
});

test('a profile screen with a readable level saves only the friendship; one without stays unread', () => {
  const r = parseScan({ head: '> Hydro / Mualani |', passes: ['Mualani\nBirthday 8/3\nCompanionship 8 >'] }, data);
  assert.equal(r.screen, 'profile');
  assert.deepEqual(r.patch, { friendship: 8 });
  assert.equal(genshin.summary(r, 'Mualani'), 'Mualani: Friendship saved');
  const none = parseScan({ head: '> Hydro / Mualani |', passes: ['Mualani\nBirthday 8/3'] }, data);
  assert.equal(none.error, 'Nothing to read on this screen');
});

test('a lower friendship level replaces the stored one', () => {
  const a = genshin.applyScan({ friendship: 9 }, { friendship: 7 }, 1);
  assert.equal(a.friendship, 7);
  assert.equal(genshin.applyScan({ friendship: 9 }, { cons: 1 }, 1).friendship, 9);
  assert.equal(genshin.applyScan({}, { friendship: 0 }, 1).friendship, 0);
});

// Idea 99: the selected cell in the inventory grid has a bright frame.
test('selectedCell finds the bright frame and gives its box', () => {
  const W = 400;
  const H = 300;
  const buf = fill(W, H, [40, 50, 70]);
  const white = [255, 255, 255];
  paint(buf, W, 100, 80, 160, 82, white); // top
  paint(buf, W, 100, 148, 160, 150, white); // bottom (68 tall)
  paint(buf, W, 100, 80, 102, 150, white); // left
  paint(buf, W, 158, 80, 160, 150, white); // right
  assert.deepEqual(img.selectedCell(buf, W, H), { x: 100, y: 80, width: 60, height: 69 });
});

test('selectedCell gives null without a bright frame, with a broken frame, or with a bright blob', () => {
  const W = 400;
  const H = 300;
  assert.equal(img.selectedCell(fill(W, H, [40, 50, 70]), W, H), null);
  assert.equal(img.selectedCell(fill(W, H, [255, 255, 255]), W, H), null, 'all white is not a cell');
  const open = fill(W, H, [40, 50, 70]);
  paint(open, W, 100, 80, 160, 82, [255, 255, 255]);
  paint(open, W, 100, 148, 160, 150, [255, 255, 255]);
  assert.equal(img.selectedCell(open, W, H), null, 'no sides');
  const tiny = fill(W, H, [40, 50, 70]);
  paint(tiny, W, 100, 80, 106, 82, [255, 255, 255]);
  assert.equal(img.selectedCell(tiny, W, H), null, 'too small');
});

test('the bag regions sit inside the frame', () => {
  for (const k of ['bagDetail', 'bagGrid']) {
    const r = img.rect(2560, 1440, genshin.REGIONS[k]);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 2560 && r.y + r.height <= 1440 && r.width > 0 && r.height > 0, k);
  }
});

// --- rewardTiles (idea 123): count 5-star (gold) and 4-star (purple) reward tiles by colour ---
function tileFrame(W, H, tiles) {
  const bgra = Buffer.alloc(W * H * 4);
  for (let i = 0; i < bgra.length; i += 4) { bgra[i] = 40; bgra[i + 1] = 30; bgra[i + 2] = 30; bgra[i + 3] = 255; }
  const colour = { five: [90, 190, 235], four: [210, 130, 150], other: [70, 70, 70] }; // BGR
  tiles.forEach(([kind, x0, x1]) => {
    for (let y = 0; y < H; y++) for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      [bgra[i], bgra[i + 1], bgra[i + 2]] = colour[kind];
    }
  });
  return bgra;
}

test('rewardTiles counts gold and purple tiles', () => {
  const W = 200;
  const H = 40;
  assert.deepEqual(img.rewardTiles(tileFrame(W, H, [['five', 10, 40], ['five', 50, 80], ['four', 90, 120], ['four', 130, 160]]), W, H), { five: 2, four: 2 });
  assert.deepEqual(img.rewardTiles(tileFrame(W, H, [['four', 10, 40]]), W, H), { five: 0, four: 1 });
  assert.deepEqual(img.rewardTiles(tileFrame(W, H, [['five', 10, 40], ['five', 40, 70]]), W, H), { five: 1, four: 0 }, 'tiles with no gap are one');
});

test('rewardTiles gives null for no tiles, grey tiles, slivers, bad sizes and short buffers', () => {
  const W = 200;
  const H = 40;
  assert.equal(img.rewardTiles(tileFrame(W, H, []), W, H), null);
  assert.equal(img.rewardTiles(tileFrame(W, H, [['other', 10, 80]]), W, H), null);
  assert.equal(img.rewardTiles(tileFrame(W, H, [['five', 10, 12]]), W, H), null);
  assert.equal(img.rewardTiles(tileFrame(W, H, [['five', 10, 40]]), 0, H), null);
  assert.equal(img.rewardTiles(Buffer.alloc(8), W, H), null);
  assert.equal(img.rewardTiles(null, W, H), null);
});

test('the new regions are fractions inside the frame', () => {
  for (const k of ['invDetail', 'domainTitle', 'rewards']) {
    const [x0, y0, x1, y1] = genshin.REGIONS[k];
    assert.ok(0 <= x0 && x0 < x1 && x1 <= 1 && 0 <= y0 && y0 < y1 && y1 <= 1, k);
  }
});
