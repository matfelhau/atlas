const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Enka = require('../electron/enka.cjs');
const settings = require('../electron/settings.cjs');
const demo = require('../electron/demo.cjs');
const { parse, validUid } = Enka;

// Et forkortet svar i samme form som https://enka.network/api/uid/<uid>/.
const stat = (appendPropId, statValue) => ({ appendPropId, statValue });
const SAMPLE = {
  ttl: 120,
  playerInfo: { nickname: 'Traveler', level: 60 },
  avatarInfoList: [{
    avatarId: 10000052,
    propMap: { 4001: { type: 4001, val: '90' }, 1002: { type: 1002, val: '6' } },
    talentIdList: [521, 522],
    fetterInfo: { expLevel: 10 },
    skillLevelMap: { 10521: 9, 10522: 10, 10525: 10 },
    proudSkillExtraLevelMap: { 5239: 3 },
    fightPropMap: { 2000: 19880.4, 2001: 2105.2, 2002: 1014.1, 28: 42, 20: 0.643, 22: 1.326, 23: 2.684, 41: 0.466 },
    equipList: [
      { itemId: 81234, reliquary: { level: 21 }, flat: { itemType: 'ITEM_RELIQUARY', equipType: 'EQUIP_DRESS', icon: 'UI_RelicIcon_15020_3', rankLevel: 5,
        reliquaryMainstat: { mainPropId: 'FIGHT_PROP_CRITICAL', statValue: 31.1 },
        reliquarySubstats: [stat('FIGHT_PROP_CRITICAL_HURT', 28), stat('FIGHT_PROP_CHARGE_EFFICIENCY', 5.2)] } },
      { itemId: 81235, reliquary: { level: 21 }, flat: { itemType: 'ITEM_RELIQUARY', equipType: 'EQUIP_BRACER', icon: 'UI_RelicIcon_15020_4', rankLevel: 5,
        reliquaryMainstat: { mainPropId: 'FIGHT_PROP_HP', statValue: 4780 },
        reliquarySubstats: [stat('FIGHT_PROP_CRITICAL', 10.5), stat('FIGHT_PROP_CRITICAL_HURT', 14)] } },
      { itemId: 13509, weapon: { level: 90, affixMap: { 113509: 0 } }, flat: { itemType: 'ITEM_WEAPON', icon: 'UI_EquipIcon_Pole_Narukami', rankLevel: 5,
        weaponStats: [stat('FIGHT_PROP_BASE_ATTACK', 608), stat('FIGHT_PROP_CHARGE_EFFICIENCY', 55.1)] } },
    ],
  }],
};

const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-enka-'));

test('parse reads level, constellations, talents, weapon, relics and stats', () => {
  const { uid, nickname, chars } = parse(SAMPLE, '700000002');
  assert.equal(uid, '700000002');
  assert.equal(nickname, 'Traveler');
  const b = chars[10000052];
  assert.equal(b.level, 90);
  assert.equal(b.ascension, 6);
  assert.equal(b.cons, 2);
  assert.equal(b.friendship, 10);
  assert.deepEqual(b.skills, { 10521: 9, 10522: 10, 10525: 10 });
  assert.deepEqual(b.extra, { 5239: 3 });
  assert.deepEqual(b.weapon, { id: 13509, icon: 'UI_EquipIcon_Pole_Narukami', rarity: 5, level: 90, refinement: 1, baseAtk: 608,
    sub: { prop: 'FIGHT_PROP_CHARGE_EFFICIENCY', value: 55.1 } });
  // Sortert flower, plume, sands, goblet, circlet; nivå 21 i Enka er +20 i spillet; sett-id fra ikonnavnet.
  assert.deepEqual(b.relics.map((r) => r.slot), ['flower', 'circlet']);
  assert.equal(b.relics[0].level, 20);
  assert.equal(b.relics[0].set, 15020);
  assert.deepEqual(b.relics[1].main, { prop: 'FIGHT_PROP_CRITICAL', value: 31.1 });
  // Prosentverdier kommer som brøk fra Enka.
  assert.equal(b.stats.cr, 64.3);
  assert.equal(b.stats.cd, 132.6);
  assert.equal(b.stats.electro, 46.6);
  assert.equal(b.stats.hp, 19880);
});

test('parse handles a closed showcase and bad input', () => {
  assert.deepEqual(parse({ playerInfo: { nickname: 'x' } }, '700000002').chars, {});
  assert.equal(parse(null, '1'), null);
  assert.equal(parse('nope', '1'), null);
  // Mangler våpen og relics: tomme verdier, ingen krasj.
  const b = parse({ avatarInfoList: [{ avatarId: 1 }] }, 'u').chars[1];
  assert.equal(b.weapon, null);
  assert.deepEqual(b.relics, []);
  assert.equal(b.cons, 0);
});

test('parse accepts the older propValue field name', () => {
  const b = parse({ avatarInfoList: [{ avatarId: 2, equipList: [{ itemId: 1, weapon: { level: 1 }, flat: { itemType: 'ITEM_WEAPON', weaponStats: [{ appendPropId: 'FIGHT_PROP_BASE_ATTACK', propValue: 44 }] } }] }] }, 'u');
  assert.equal(b.chars[2].weapon.baseAtk, 44);
  assert.equal(b.chars[2].weapon.sub, null);
});

test('validUid accepts 9 or 10 digits only', () => {
  assert.ok(validUid('700000002'));
  assert.ok(validUid('1700000002'));
  for (const bad of ['', '12345678', '12345678901', '70000000a', 700000002, null]) assert.equal(validUid(bad), false, String(bad));
});

test('the genshinUid setting accepts empty or a valid UID', () => {
  const data = {};
  assert.equal(settings.read(data).genshinUid, '');
  assert.ok(settings.write(data, 'genshinUid', '700000002'));
  assert.equal(settings.read(data).genshinUid, '700000002');
  assert.equal(settings.write(data, 'genshinUid', '123'), false);
  assert.equal(settings.write(data, 'genshinUid', 700000002), false);
  assert.ok(settings.write(data, 'genshinUid', ''));
});

test('refresh saves the build, waits for the ttl and only shows it for the same UID', async () => {
  const dir = tmp();
  let calls = 0;
  let changes = 0;
  const e = new Enka(dir, async (url, opts) => { calls++; assert.match(url, /\/api\/uid\/700000002\/$/); assert.ok(opts.headers['User-Agent']); return res(200, SAMPLE); }, () => changes++);
  assert.equal(await e.refresh('700000002', 1000), true);
  assert.equal(calls, 1);
  assert.ok(changes >= 2); // busy på, busy av
  assert.equal(e.view('700000002').chars[10000052].level, 90);
  assert.equal(e.view('700000002').updated, 1000);
  assert.deepEqual(e.view('800000003').chars, {});
  // Innen ttl (120 s): ingen ny henting.
  assert.equal(await e.refresh('700000002', 60_000), false);
  assert.equal(calls, 1);
  assert.equal(await e.refresh('700000002', 1000 + 121_000), true);
  assert.equal(calls, 2);
  // Lagret på disk og lest inn igjen ved neste oppstart.
  assert.equal(new Enka(dir, null).view('700000002').chars[10000052].cons, 2);
});

test('refresh does nothing without a valid UID', async () => {
  let calls = 0;
  const e = new Enka(tmp(), async () => { calls++; return res(200, SAMPLE); });
  assert.equal(await e.refresh(''), false);
  assert.equal(await e.refresh('abc'), false);
  assert.equal(calls, 0);
  assert.deepEqual(e.view('').chars, {});
});

test('refresh reports Enka errors and offline, and keeps the last good build', async () => {
  const dir = tmp();
  let next = res(200, SAMPLE);
  const e = new Enka(dir, async () => { if (next instanceof Error) throw next; return next; });
  await e.refresh('700000002', 0);
  next = res(404, {});
  assert.equal(await e.refresh('700000002', 10 * 60_000), false);
  assert.equal(e.view('700000002').error, 'Player not found');
  assert.equal(e.view('700000002').chars[10000052].level, 90);
  next = new Error('offline');
  assert.equal(await e.refresh('700000002', 20 * 60_000), false);
  assert.equal(e.view('700000002').error, 'Could not reach Enka');
  assert.equal(e.view('700000002').busy, false);
  // Rett etter en feil ventes det et minutt før neste forsøk.
  next = res(200, SAMPLE);
  assert.equal(await e.refresh('700000002', 20 * 60_000 + 10_000), false);
});

test('refresh tells the user when the showcase is empty', async () => {
  const e = new Enka(tmp(), async () => res(200, { ttl: 60, playerInfo: {} }));
  assert.equal(await e.refresh('700000002', 0), true);
  assert.equal(e.view('700000002').error, 'No characters shown on Enka');
});

test('a broken cache file is ignored', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'enka.json'), '{not json');
  assert.equal(new Enka(dir, null).data, null);
});

test('demo builds have the same shape as parsed Enka builds', () => {
  const real = parse(SAMPLE, 'u').chars[10000052];
  for (const b of Object.values(demo.BUILDS)) {
    assert.deepEqual(Object.keys(b).sort(), Object.keys(real).sort());
    assert.equal(b.relics.length, 5);
    for (const r of b.relics) assert.deepEqual(Object.keys(r).sort(), Object.keys(real.relics[0]).sort());
  }
});

test('a UID saved while another is loading is fetched right after', async () => {
  const asked = [];
  let release;
  const first = new Promise((r) => { release = r; });
  const e = new Enka(tmp(), async (url) => {
    asked.push(url);
    if (asked.length === 1) await first;
    return res(200, SAMPLE);
  });
  const a = e.refresh('700000001', 0);
  assert.equal(await e.refresh('700000002', 0), false);
  release();
  await a;
  await e.done;
  assert.deepEqual(asked.map((u) => u.match(/uid\/(\d+)/)[1]), ['700000001', '700000002']);
  assert.equal(e.view('700000002').chars[10000052].level, 90);
});

test('refresh retries without the User-Agent header if the network layer refuses it', async () => {
  const seen = [];
  const e = new Enka(tmp(), async (url, opts) => {
    seen.push(opts);
    if (opts.headers) throw new TypeError('unsafe header');
    return res(200, SAMPLE);
  });
  assert.equal(await e.refresh('770560811', 0), true);
  assert.equal(seen.length, 2);
  assert.equal(e.view('770560811').error, null);
});

test('an empty answer keeps the builds already saved for that UID', async () => {
  let body = SAMPLE;
  const e = new Enka(tmp(), async () => res(200, body));
  await e.refresh('770560811', 0);
  body = { ttl: 60, playerInfo: {} };
  assert.equal(await e.refresh('770560811', 10 * 60_000), false);
  assert.equal(e.view('770560811').chars[10000052].level, 90);
  assert.equal(e.view('770560811').error, 'No characters shown on Enka');
});

test('an error is only shown for the UID it belongs to', async () => {
  const e = new Enka(tmp(), async () => res(404, {}));
  await e.refresh('700000001', 0);
  assert.equal(e.view('700000001').error, 'Player not found');
  assert.equal(e.view('770560811').error, null);
});
