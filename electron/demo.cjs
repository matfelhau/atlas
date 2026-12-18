// Demo-økter: genereres i minnet ved hver oppstart, lagres aldri og blandes aldri med ekte data.
const H = 3_600_000;

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

// Mest kveldsspilling, mer i helgene. Samme frø gir samme data hver gang.
function sessions(game, { seed, days, chance, length }) {
  const rnd = rng(seed);
  const out = [];
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  for (let d = 1; d < days; d++) {
    const day = new Date(+midnight - d * 24 * H);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    if (rnd() > chance * (weekend ? 1.5 : 1)) continue;
    const n = rnd() > 0.7 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const hour = k === 0 ? 17 + Math.floor(rnd() * 5) : 12 + Math.floor(rnd() * 3);
      const start = +day + hour * H + Math.floor(rnd() * 50) * 60_000;
      out.push({ game, start, end: start + (0.3 + rnd() * length * (weekend ? 1.6 : 1)) * H, demo: true });
    }
  }
  return out;
}

module.exports = function demo() {
  return [
    ...sessions('genshin', { seed: 7, days: 125, chance: 0.55, length: 1.8 }),
    ...sessions('hsr', { seed: 21, days: 60, chance: 0.25, length: 1.2 }),
    ...sessions('zzz', { seed: 42, days: 20, chance: 0.2, length: 0.9 }),
  ];
};

module.exports.OWNED = ['raiden-shogun', 'kamisato-ayaka', 'bennett', 'xiangling', 'nahida', 'furina', 'zhongli', 'sucrose', 'xingqiu', 'fischl', 'kaedehara-kazuha', 'yelan'];

// Demo-builds for karaktersiden (samme form som electron/scanner.cjs mergeBuilds gir). Vises bare
// når demo er på og ingenting er skannet, og lagres aldri.
const sub = (prop, value) => ({ prop: `FIGHT_PROP_${prop}`, value });
const relic = (slot, n, main, value, subs, set = 15020) => ({ slot, set, icon: `UI_RelicIcon_${set}_${n}`, rarity: 5, level: 20, main: { prop: `FIGHT_PROP_${main}`, value }, subs });
module.exports.BUILDS = {
  10000052: {
    id: 10000052, level: 90, ascension: 6, cons: 2, friendship: 10,
    skills: { 10521: 9, 10522: 10, 10525: 10 }, extra: {},
    weapon: { id: 13509, icon: 'UI_EquipIcon_Pole_Narukami', rarity: 5, level: 90, refinement: 1, baseAtk: 608, sub: sub('CHARGE_EFFICIENCY', 55.1) },
    relics: [
      relic('flower', 4, 'HP', 4780, [sub('CRITICAL', 10.5), sub('CRITICAL_HURT', 14), sub('ATTACK_PERCENT', 5.8), sub('CHARGE_EFFICIENCY', 6.5)]),
      relic('plume', 2, 'ATTACK', 311, [sub('CRITICAL', 7), sub('CRITICAL_HURT', 21.8), sub('CHARGE_EFFICIENCY', 11), sub('HP', 538)]),
      relic('sands', 5, 'CHARGE_EFFICIENCY', 51.8, [sub('CRITICAL', 6.2), sub('CRITICAL_HURT', 20.2), sub('ATTACK', 37), sub('DEFENSE', 23)]),
      relic('goblet', 1, 'ELEC_ADD_HURT', 46.6, [sub('CRITICAL', 9.7), sub('CRITICAL_HURT', 13.2), sub('ATTACK_PERCENT', 9.9), sub('ELEMENT_MASTERY', 19)]),
      relic('circlet', 3, 'CRITICAL', 31.1, [sub('CRITICAL_HURT', 28), sub('CHARGE_EFFICIENCY', 5.2), sub('ATTACK', 33), sub('HP_PERCENT', 4.1)]),
    ],
    stats: { hp: 19880, atk: 2105, def: 1014, em: 42, cr: 64.3, cd: 132.6, er: 268.4, electro: 46.6, physical: 0, heal: 0 },
  },
};

// En demo-karakter slik skjermskanneren lagrer den (scans.json): Mualani lest fra Attributes,
// Weapons, Artifacts, Talents og Constellation. Viser hvordan en skannet karakter ser ut.
module.exports.SCANS = {
  mualani: {
    enka: 10000102, level: 90, ascension: 6, friendship: 6, cons: 1, talents: [3, 7, 6], sets: [{ id: 15038, pieces: 4 }], relics: [],
    stats: { hp: 38041, atk: 1148, def: 772, em: 119 },
    weapon: { id: 14516, name: "Surf's Up", rarity: 5, level: 80, refinement: 1, baseAtk: 475, sub: sub('CRITICAL_HURT', 80.4), icon: 'UI_EquipIcon_Catalyst_MechaPufferfish' },
    updated: Date.UTC(2026, 11, 17, 15, 0),
  },
};

// Demo-plan og ønskeliste (Test-teamets forslag), så Plan, By source, Endgame og Odds viser fylte sider i demo-modus.
// Legges bare på i minnet når brukeren ikke har egen plan eller ønskeliste, og lagres aldri.
module.exports.PLAN = [
  { id: 'demo-1', char: 'raiden-shogun', kind: 'talent', slot: 2, from: 6, to: 9 },
  { id: 'demo-2', char: 'furina', kind: 'talent', slot: 1, from: 6, to: 8 },
  { id: 'demo-3', char: 'nahida', kind: 'talent', slot: 1, from: 6, to: 9 },
  { id: 'demo-4', char: 'kamisato-ayaka', kind: 'level', from: 80, to: 90 },
];
module.exports.WISHLIST = ['neuvillette', 'mavuika'];

// Demo-plan og -ønskeliste i det vinduet ser: bare når demo er på og brukeren ikke har egne for spillet. Endrer aldri data.
module.exports.withDemoLists = function withDemoLists(data, demoOn) {
  const plan = { ...(data?.plan || {}) };
  const wishlist = { ...(data?.wishlist || {}) };
  if (demoOn && !plan.genshin?.length) plan.genshin = module.exports.PLAN;
  if (demoOn && !wishlist.genshin?.length) wishlist.genshin = module.exports.WISHLIST;
  return { plan, wishlist };
};

// Fjerner demo-elementer før lagring, så de aldri havner i brukerens data (også om demo slås av etterpå).
// Planen: elementer med id "demo-*". Ønskelisten: demo-figurene, men bare når det var demo-lista som ble vist
// (brukeren hadde ingen egen), så en figur brukeren selv har lagt til før blir stående.
module.exports.stripDemoPlan = (items) => (Array.isArray(items) ? items.filter((i) => !(typeof i?.id === 'string' && i.id.startsWith('demo-'))) : items);
module.exports.stripDemoWishlist = function stripDemoWishlist(ids, stored, gameId, demoOn) {
  if (!Array.isArray(ids) || !demoOn || gameId !== 'genshin' || stored?.length) return ids;
  return ids.filter((id) => !module.exports.WISHLIST.includes(id));
};
