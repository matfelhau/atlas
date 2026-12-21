// Demo-økter: genereres i minnet ved hver oppstart, lagres aldri og blandes aldri med ekte data.
const H = 3_600_000;

function rng(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

// Mest kveldsspilling, mer i helgene. Samme frø gir samme data hver gang.
function sessions(game, { seed, days, chance, length }, now = Date.now()) {
  const rnd = rng(seed);
  const out = [];
  const midnight = new Date(now);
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

// Petit Planet: spilt for 40 til 25 dager siden, så igjen i går kveld. Brukes av Welcome back i demo-modus.
const DAY0 = 24 * H;
function petitPlanet() {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const at = (daysAgo, hour, min) => +midnight - daysAgo * DAY0 + hour * H + min * 60_000;
  const out = [40, 36, 32, 28, 25].map((d) => ({ game: 'petit-planet', start: at(d, 19, 30), end: at(d, 19, 30) + 45 * 60_000, demo: true }));
  out.push({ game: 'petit-planet', start: at(1, 19, 30), end: at(1, 20, 30), demo: true });
  return out;
}

// NTE er på dag 12 av sine første 30: én økt på 10 av de siste 12 dagene (11 dager siden er første dag), 1 til 3 timer hver.
// Dagene 5 siden og i dag er hoppet over, så "i dag" aldri får en økt som ligger fram i tid.
function nteStart() {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const out = [];
  for (const d of [11, 10, 9, 8, 7, 6, 4, 3, 2, 1]) {
    const day = new Date(+midnight);
    day.setDate(day.getDate() - d);
    const start = +day + 18 * H;
    out.push({ game: 'nte', start, end: start + (1 + (d % 3)) * H, demo: true });
  }
  return out;
}

// Wuthering Waves: 6 sessions of 1 to 2 hours in the last 14 days, none in the future. No pulls, stamina or dates.
function wuwaStart() {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return [13, 11, 8, 6, 3, 1].map((d) => {
    const day = new Date(+midnight);
    day.setDate(day.getDate() - d);
    const start = +day + 20 * H;
    return { game: 'wuwa', start, end: start + (1 + (d % 2)) * H, demo: true };
  });
}

module.exports = function demo() {
  // A few Star Rail weeks between Genshin stretches, without adding more play time.
  const now = Date.now();
  const history = sessions('genshin', { seed: 7, days: 125, chance: 0.55, length: 1.8 });
  return [
    ...petitPlanet(),
    ...nteStart(),
    ...(require('./games/index.cjs').some((g) => g.id === 'wuwa') ? wuwaStart() : []), // only once the game ships
    ...history.map(s => {
      const age = (now - s.start) / (24 * H);
      return age >= 21 && age < 49 ? { ...s, game: 'hsr' } : s;
    }),
    ...sessions('hsr', { seed: 21, days: 60, chance: 0.25, length: 1.2 }),
    ...sessions('zzz', { seed: 42, days: 20, chance: 0.2, length: 0.9 }),
  ];
};

const usesSampleRoster = (data, builds) => !data?.owned?.genshin && empty(data?.ranks?.genshin) && !builds?.scan?.count;
// Replace can clear ownership without clearing a character's ranks or worn pieces.
const sampleHsr = data => !data?.owned?.hsr && empty(data?.ranks?.hsr) && empty(data?.gear?.hsr?.worn);
module.exports.HSR_OWNED = ['march-7th', 'dan-heng', 'asta', 'herta', 'serval', 'natasha', 'sampo', 'pela', 'clara', 'bronya', 'welt', 'himeko'];
module.exports.ranks = (now = Date.now()) => ({
  hsr: Object.fromEntries([0, 3, 5, 6, 2, 3, 4, 5, 0, 1, 0].map((rank, i) =>
    [module.exports.HSR_OWNED[i], { rank, at: now, src: 'manual' }])),
});

// Én kilde per visning. En eksplisitt tom samling ([]) betyr at brukeren har valgt selv.
module.exports.activity = function activity(data, demoOn, samples, builds) {
  const owned = { ...data.owned };
  const activity = { owned, sessions: demoOn && !data.sessions.length ? samples : data.sessions };
  if (demoOn && usesSampleRoster(data, builds)) {
    owned.genshin = module.exports.OWNED;
    activity.sampleOwned = ['genshin'];
  }
  if (demoOn && sampleHsr(data)) {
    owned.hsr = module.exports.HSR_OWNED;
    (activity.sampleOwned ??= []).push('hsr');
  }
  return activity;
};

// Bruk kun det ene valget fra vinduet, aldri hele listen det viser.
module.exports.changeOwned = function changeOwned(stored, id, selected) {
  if (typeof id !== 'string' || !id.trim() || typeof selected !== 'boolean') return null;
  const ids = new Set(Array.isArray(stored) ? stored : []);
  if (selected) ids.add(id);
  else ids.delete(id);
  return [...ids];
};

module.exports.gallery = function gallery(now = Date.now(), samples = module.exports()) {
  const days = new Map();
  for (const s of samples || []) {
    if (s.game !== 'genshin' || !s.demo || s.start > now) continue;
    days.set(new Date(s.start).toDateString(), s.start);
    if (days.size === 2) break;
  }
  const starts = days.size === 2 ? [...days.values()] : [1, 2].map(daysAgo => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d.setHours(18, 0, 0, 0);
  });
  return starts.flatMap((start, i) => [0, 1, 2].map(j => {
    const kind = j === 2 ? (i ? 'pull' : 'endgame') : null;
    const key = 'demo-' + i + '-' + j;
    return { key, name: key + '.png', demo: true, at: start + j * 60000, auto: !!kind, kind,
      thumb: (i + j) % 2 ? './genshin/banner.webp' : './genshin/splash.png' };
  })).sort((a, b) => b.at - a.at);
};

module.exports.story = function story(now = Date.now()) {
  const tick = (done, locked = false) => ({ done, locked, src: 'manual', at: now });
  return {
    'imperatrix-umbrosa': tick(1),
    'historia-antiqua': tick(2),
    'animula-choragi': tick(1),
    'fantastic-voyage': tick(3),
    'umbrabilis-orchis': tick(0, true),
  };
};

module.exports.PATCH_CHANGES = [
  { char: 'furina', kind: 'adjustment', text: 'Sample change. Demo data, not from the patch notes.' },
  { char: 'nahida', kind: 'fix', text: 'Sample change. Demo data, not from the patch notes.' },
  { char: 'bennett', kind: 'optimization', text: 'Sample change. Demo data, not from the patch notes.' },
];

module.exports.OWNED = ['raiden-shogun', 'kamisato-ayaka', 'bennett', 'xiangling', 'nahida', 'furina', 'zhongli', 'sucrose', 'xingqiu', 'fischl', 'kaedehara-kazuha', 'yelan', 'mualani'];

// Demo-builds for karaktersiden (samme form som electron/scanner.cjs mergeBuilds gir). Vises bare
// når demo er på og ingenting er skannet, og lagres aldri.
const sub = (prop, value) => ({ prop: `FIGHT_PROP_${prop}`, value });
const relic = (slot, n, main, value, subs, set = 15020) => ({ slot, set, icon: `UI_RelicIcon_${set}_${n}`, rarity: 5, level: 20, main: { prop: `FIGHT_PROP_${main}`, value }, subs });
module.exports.BUILDS = {
  // Level-only examples for the roster, with no invented equipment or talents.
  10000002: { id: 10000002, level: 80 }, // Ayaka
  10000032: { id: 10000032, level: 80 }, // Bennett
  10000089: { id: 10000089, level: 90 }, // Furina
  10000073: { id: 10000073, level: 90 }, // Nahida
  10000047: { id: 10000047, level: 80 }, // Kazuha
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
    enka: 10000102, level: 90, ascension: 6, friendship: 6, cons: 1, talents: [3, 7, 6], sets: [{ id: 15038, pieces: 4 }],
    relics: [
      relic('flower', 4, 'HP', 4780, [sub('CRITICAL', 6.6), sub('CRITICAL_HURT', 21), sub('HP_PERCENT', 9.3), sub('ATTACK', 33)], 15038),
      relic('plume', 2, 'ATTACK', 311, [sub('CRITICAL', 10.1), sub('CRITICAL_HURT', 7.8), sub('HP_PERCENT', 14.6), sub('DEFENSE', 21)], 15038),
      relic('sands', 5, 'HP_PERCENT', 46.6, [sub('CRITICAL', 3.9), sub('CRITICAL_HURT', 26.4), sub('ELEMENT_MASTERY', 40), sub('ATTACK_PERCENT', 5.8)], 15038),
      relic('goblet', 1, 'WATER_ADD_HURT', 46.6, [sub('CRITICAL', 7.4), sub('CRITICAL_HURT', 14), sub('HP', 478), sub('CHARGE_EFFICIENCY', 10.4)], 15038),
      relic('circlet', 3, 'CRITICAL_HURT', 62.2, [sub('CRITICAL', 12.8), sub('HP_PERCENT', 8.7), sub('ATTACK', 18), sub('DEFENSE_PERCENT', 6.6)], 15038),
    ],
    stats: { hp: 38041, atk: 1148, def: 772, em: 119 },
    weapon: { id: 14516, name: "Surf's Up", rarity: 5, level: 80, refinement: 1, baseAtk: 475, sub: sub('CRITICAL_HURT', 80.4), icon: 'UI_EquipIcon_Catalyst_MechaPufferfish' },
    updated: Date.UTC(2026, 11, 17, 15, 0),
  },
};

// Demo-plan og ønskeliste (Test-teamets forslag), så Plan, By source, Endgame og Odds viser fylte sider i demo-modus.
// Legges bare på i minnet når brukeren ikke har egen plan eller ønskeliste, og lagres aldri.
// All weekdays have one matching open domain in the sample plan.
module.exports.doubleDrops = function doubleDrops(now) {
  const { dayNum, weekday, keyOf } = require('./checklist.cjs');
  const day = dayNum(now, { hour: 4, utcOffset: 1 });
  const series = ['light', 'freedom', 'justice', 'light', 'freedom', 'justice', 'light'][weekday(day)];
  return {
    gameId: 'genshin', id: 'demo-double', name: 'Demo double drops', source: 'domain',
    sourceIds: ['books-' + series], dailyCap: 3, start: keyOf(day - 1), end: keyOf(day + 3), at: '04:00 UTC+1',
  };
};

module.exports.PLAN = [
  { id: 'demo-1', char: 'raiden-shogun', kind: 'talent', slot: 2, from: 6, to: 9 },
  { id: 'demo-2', char: 'furina', kind: 'talent', slot: 1, from: 6, to: 8 },
  { id: 'demo-3', char: 'nahida', kind: 'talent', slot: 1, from: 6, to: 9 },
  { id: 'demo-4', char: 'kamisato-ayaka', kind: 'level', from: 80, to: 90 },
  { id: 'demo-5', char: 'sucrose', kind: 'talent', slot: 1, from: 6, to: 8 },
];
module.exports.WISHLIST = ['neuvillette', 'mavuika'];
// Sample wishlists per game (Pull runway, spec 207). Star Rail's two targets have no banner list, so they read "Date unknown".
module.exports.WISHLISTS = { genshin: module.exports.WISHLIST, hsr: ['astra-yao', 'hearthlorn'] };

// Demo-plan og -ønskeliste i det vinduet ser: bare når demo er på og brukeren ikke har egne for spillet. Endrer aldri data.
function sampleBagAndPlan(data) {
  const bag = data?.bag?.genshin;
  return !data?.plan?.genshin?.length && empty(bag?.items) && empty(bag?.held);
}

module.exports.withDemoLists = function withDemoLists(data, demoOn) {
  const plan = { ...(data?.plan || {}) };
  const wishlist = { ...(data?.wishlist || {}) };
  if (demoOn && sampleBagAndPlan(data)) plan.genshin = module.exports.PLAN;
  for (const [id, ids] of Object.entries(module.exports.WISHLISTS)) if (demoOn && !wishlist[id]?.length) wishlist[id] = ids;
  return { plan, wishlist };
};
// Games whose wishlist from withDemoLists is the sample list (the user has none), so the window can tell it from their own.
module.exports.demoWishlistGames = (data, demoOn) => Object.keys(module.exports.WISHLISTS).filter((id) => demoOn && !data?.wishlist?.[id]?.length);

// Spill der ønskelista vinduet ser er demo-lista (state.wishDemo). Vinduet sender det tilbake når det lagrer.
module.exports.wishDemo = (data, demoOn) => Object.fromEntries(module.exports.demoWishlistGames(data, demoOn).map((id) => [id, true]));

// Fjerner demo-elementer før lagring, så de aldri havner i brukerens data (også om demo slås av etterpå).
// Planen: elementer med id "demo-*". Ønskelisten: demo-figurene, men bare når det var demo-lista som ble vist
// (brukeren hadde ingen egen), så en figur brukeren selv har lagt til før blir stående.
module.exports.stripDemoPlan = (items) => (Array.isArray(items) ? items.filter((i) => !(typeof i?.id === 'string' && i.id.startsWith('demo-'))) : items);
// `shown`: vinduet sa selv om lista det redigerte var demo-lista (state.wishDemo). Den er sannheten når den er satt,
// for med flere redigeringer før svaret fra main er lagret-lista ikke tom lenger selv om vinduet fortsatt viser demo-figurene.
module.exports.stripDemoWishlist = function stripDemoWishlist(ids, stored, gameId, demoOn, shown) {
  const sample = Object.hasOwn(module.exports.WISHLISTS, gameId) ? module.exports.WISHLISTS[gameId] : null;
  if (!Array.isArray(ids) || !demoOn || !sample) return ids;
  if (typeof shown === 'boolean' ? !shown : stored?.length) return ids;
  return ids.filter((id) => !sample.includes(id));
};
// Det som lagres når vinduet sender en ønskeliste: demo-figurer fjernes, så dedupe og maks 50.
module.exports.storeWishlist = function storeWishlist(ids, stored, gameId, demoOn, shown) {
  const clean = module.exports.stripDemoWishlist(ids, stored, gameId, demoOn, shown);
  return [...new Set(clean.filter((x) => typeof x === 'string'))].slice(0, 50);
};
// Lagrer en ønskeliste fra vinduet i data (IPC set-wishlist). Returnerer false for ugyldig input.
// `delta` ({ add, remove }, electron/wishlist.cjs) er det brukeren gjorde. Den brukes på den lagrede lista, så demo-figurer
// brukeren valgte selv lagres, og ikke-valgte demo-figurer aldri gjør det. Uten delta: hele lista, med demo-figurer fjernet.
module.exports.saveWishlist = function saveWishlist(data, gameIds, gameId, ids, demoOn, shown, delta) {
  if (!gameIds.includes(gameId)) return false;
  const W = require('./wishlist.cjs');
  const d = W.cleanDelta(delta);
  if (d) {
    data.wishlist = { ...(data.wishlist || {}), [gameId]: W.applyWishDelta(data.wishlist?.[gameId], d) };
    return true;
  }
  if (!Array.isArray(ids)) return false;
  data.wishlist = { ...(data.wishlist || {}), [gameId]: module.exports.storeWishlist(ids, data.wishlist?.[gameId], gameId, demoOn, shown) };
  return true;
};

// Demo-lag, verdihistorikk, siste skannede artefakt og kjøp (Test-teamets forslag), så Teams, Character › History, Gear og Spending
// viser fylte sider i demo-modus. Alt legges bare på i minnet av withDemoData og lagres aldri (stripDemo* under).
module.exports.TEAMS = {
  abyssA: ['raiden-shogun', 'xiangling', 'bennett', 'xingqiu'],
  abyssB: ['nahida', 'furina', 'zhongli', 'kaedehara-kazuha'],
  theater: ['kamisato-ayaka', 'sucrose', 'fischl', 'yelan'],
  overworld: ['zhongli', 'bennett', 'sucrose', 'fischl'],
};

const DAY = 24 * H;
const dayStr = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const at = (daysAgo, now) => { const d = new Date(now); d.setHours(19, 30, 0, 0); return +d - daysAgo * DAY; };

// Verdihistorikk i samme form som electron/valuehist.cjs lagrer: { [karakter-id]: [{ at, field, from, to, src }] }, eldste først.
module.exports.valueHistory = (now = Date.now()) => ({
  'raiden-shogun': [
    { at: at(40, now), field: 'level', from: 80, to: 90, src: 'scan' },
    { at: at(40, now), field: 'cons', from: 1, to: 2, src: 'scan' },
    { at: at(26, now), field: 'talents', from: [9, 8, 8], to: [9, 9, 10], src: 'manual' },
    { at: at(12, now), field: 'weapon.refinement', from: 1, to: 1, src: 'scan' },
    { at: at(5, now), field: 'relic.circlet', from: 'Emblem of Severed Fate, level 16', to: 'Emblem of Severed Fate, level 20', src: 'scan' },
  ],
  mualani: [
    { at: at(18, now), field: 'level', from: 80, to: 90, src: 'scan' },
    { at: at(18, now), field: 'ascension', from: 5, to: 6, src: 'scan' },
    { at: at(9, now), field: 'cons', from: 0, to: 1, src: 'scan' },
    { at: at(3, now), field: 'talents', from: [1, 1, 1], to: [3, 7, 6], src: 'scan' },
  ],
});

// Lommebokavlesninger for Savings › Net income by version (idé 124): 3 til 4 per versjon i de tre siste versjonene,
// datoene regnet fra patches.known i spillets config. Siste avlesning i hver versjon og første i neste krysser en grense,
// og den midterste versjonen dekker under 80 % av dagene (viser "Partial"). Aldri etter `now`.
const WALLET_PLAN = [
  [[1, 3200, 2], [14, 4100, 3], [27, 6900, 3], [40, 9300, 4]],
  [[2, 1500, 1], [9, 2400, 1], [17, 3400, 2]],
  [[0, 800, 0], [1, 1150, 0], [2, 1500, 0]],
];
module.exports.walletLog = (now = Date.now()) => {
  const known = require('./games/genshin.cjs').patches.known.map(([, d]) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getTime(); }).filter((t) => t <= now);
  const starts = known.slice(-3);
  const out = [];
  starts.forEach((start, i) => {
    const plan = WALLET_PLAN[WALLET_PLAN.length - starts.length + i];
    for (const [day, currency, items] of plan) {
      const d = new Date(start); d.setDate(d.getDate() + day); d.setHours(9, 0, 0, 0);
      if (+d <= now) out.push({ at: +d, currency, items, src: 'manual' });
    }
  });
  return { genshin: out };
};

// Sample roll counts are typed values, not estimates of the game's roll steps.
module.exports.gearWorn = (now = Date.now()) => {
  const schema = require('./games/hsr.cjs').gear;
  if (!schema) return {};
  const crit = schema.props.find(p => p.sub && p.crit);
  const other = schema.props.find(p => p.sub && !p.crit);
  const main = schema.props.filter(p => p !== crit && p !== other);
  if (!crit || !other || !main.length) return {};
  const [first = 'Sample set A', second = 'Sample set B'] = schema.sets;
  const counts = [3, 1, 2, 4, 2, 1];
  const slots = schema.slots.map(({ id }, i) => [id, {
    set: i < 4 ? first : second, level: schema.maxLevel, rarity: null,
    main: { prop: main[i % main.length].id, value: null },
    subs: [
      { prop: crit.id, value: null, rolls: counts[i] },
      { prop: other.id, value: null, rolls: 2 },
    ],
    at: now - 2 * H, src: 'manual',
  }]);
  return { [module.exports.HSR_OWNED[0]]: Object.fromEntries(slots) };
};

// Sample weapons are generated in memory only.
module.exports.gearZzz = (at = Date.now()) => {
  const { weapons, companions } = require('../src/data/zzz-details.json');
  const level = require('./games/zzz.cjs').collectionLevelMax;
  const pick = (rank, count) => Object.keys(weapons).filter(id => weapons[id].rarity === rank).slice(0, count);
  return {
    weapons: [...pick(5, 2), ...pick(4, 3)].map((id, i) => ({
      id: 'demo-w-' + i, weapon: Number(id), level, refinement: 1, at, src: 'manual',
    })),
    companions: Object.keys(companions).slice(0, 3).map((id, i) => ({
      id: 'demo-c-' + i, companion: Number(id), level, squad: i === 0, at, src: 'manual',
    })),
  };
};

module.exports.gearWeapons = (at = Date.now()) => {
  const { weapons } = require('../src/data/genshin-details.json');
  const ids = new Map(Object.entries(weapons).map(([id, w]) => [w.name, Number(id)]));
  return [['Skyward Atlas', 1], ['Aquila Favonia', 1], ['Favonius Sword', 5], ['The Flute', 3], ['Sacrificial Bow', 2]]
    .map(([name, refinement], i) => ({ id: 'demo-' + i, weapon: ids.get(name), refinement, level: 90 - i * 10, at, src: 'manual' }));
};

module.exports.gearLast = (now = Date.now()) => ({
  relic: { slot: 'circlet', set: 15038, setName: 'Nymph\u2019s Dream', level: 20, rarity: 5, main: { prop: 'FIGHT_PROP_CRITICAL_HURT', value: 62.2 }, subs: [sub('CRITICAL', 7.8), sub('HP_PERCENT', 10.5), sub('ATTACK', 33), sub('ELEMENT_MASTERY', 23)] },
  char: 'mualani', at: now - 2 * H, owner: null,
});

module.exports.gearTracked = (now = Date.now()) => {
  const at = level => Math.max(0, now - (20 - level) * H);
  const flower = { set: 15020, setName: 'Golden Troupe', rarity: 5, slot: 'flower' };
  const plume = { ...flower, slot: 'plume' };
  const snaps = [
    [0, 717, 3.9, 7.8, 19], [4, 1530, 3.9, 7.8, 19, 5.2], [8, 2342, 7.8, 7.8, 19, 5.2],
    [12, 3155, 7.8, 14, 19, 5.2], [20, 4780, 10.5, 14, 33, 5.2],
  ].map(([level, hp, rate, dmg, atk, er]) => ({
    level, at: at(level), main: sub('HP', hp),
    subs: [sub('CRITICAL', rate), sub('CRITICAL_HURT', dmg), sub('ATTACK', atk), ...(er ? [sub('CHARGE_EFFICIENCY', er)] : [])],
  }));
  const stats = [sub('CRITICAL', 3.9), sub('CRITICAL_HURT', 7.8), sub('HP', 239), sub('HP_PERCENT', 4.7)];
  return [
    { id: 'demo-flower', base: flower, pinnedAt: at(0), seen: now, snaps, pending: null, rejected: [],
      wearers: [{ char: 'yelan', first: at(0), last: at(8) }, { char: 'furina', first: at(12), last: now }] },
    { id: 'demo-plume', base: plume, pinnedAt: at(4), seen: at(4), rejected: [],
      snaps: [{ level: 4, at: at(4), main: sub('ATTACK', 100), subs: stats }],
      wearers: [{ char: null, first: at(4), last: at(4) }],
      pending: { char: 'furina', at: now, relic: { ...plume, level: 8, main: sub('ATTACK', 152), subs: [sub('CRITICAL', 7.8), ...stats.slice(1)] } } },
  ];
};

// Sample artifacts and domain runs for Gear › Artifacts (idea 96). In memory only: ids start with demo-, and withDemoData adds them
// only while the user has no real pieces and no runs. Eight unused pieces, mixed sets, rarities and substats, so every verdict can show
// with the demo targets (docs/specs/96.md).
module.exports.gearPieces = (now = Date.now()) => {
  const rows = [
    ['circlet', 15038, 'Nymph\u2019s Dream', 5, 20, ['CRITICAL_HURT', 62.2], [['CRITICAL', 10.5], ['ATTACK_PERCENT', 9.9], ['CHARGE_EFFICIENCY', 6.5]]],
    ['sands', 15038, 'Nymph\u2019s Dream', 5, 20, ['ELEMENT_MASTERY', 187], [['CRITICAL', 7.8], ['CRITICAL_HURT', 14], ['ATTACK', 33]]],
    ['sands', 15020, 'Golden Troupe', 5, 20, ['CHARGE_EFFICIENCY', 51.8], [['CRITICAL', 10.1], ['CRITICAL_HURT', 21.8], ['ATTACK', 47]]],
    ['plume', 15020, 'Golden Troupe', 5, 20, ['ATTACK', 311], [['CRITICAL', 3.9], ['HP', 508], ['DEFENSE_PERCENT', 5.8], ['CHARGE_EFFICIENCY', 11.7]]],
    ['flower', 15020, 'Golden Troupe', 4, 12, ['HP', 3571], [['CRITICAL_HURT', 7], ['ATTACK', 19]]],
    ['sands', 15038, 'Nymph\u2019s Dream', 5, 12, ['DEFENSE_PERCENT', 58.3], [['HP_PERCENT', 5.8], ['ATTACK', 14], ['DEFENSE', 23]]],
    ['circlet', 15020, 'Golden Troupe', 4, 8, ['CRITICAL', 18.6], [['HP', 299], ['ATTACK', 16]]],
    ['goblet', 15038, 'Nymph\u2019s Dream', 5, 20, ['HYDRO_ADD_HURT', 46.6], [['CRITICAL', 7], ['CRITICAL_HURT', 21], ['ELEMENT_MASTERY', 16]]],
  ];
  return rows.map(([slot, set, setName, rarity, level, [mainProp, mainValue], subs], i) => ({
    id: 'demo-p' + i,
    relic: { slot, set, setName, level, rarity, main: sub(mainProp, mainValue), subs: subs.map(([p, v]) => sub(p, v)) },
    char: null, at: now - (i + 1) * 3 * H,
  }));
};

// Saved gear for Teams › Gear check (spec 134): both Abyss halves, as electron/loadouts.cjs stores them. One sands has the same
// signature in both halves (it is also in gearPieces, so the row reads "Shared"), and one goblet in the second half is a levelled copy
// of the one in the first half ("Check gear"). In memory only, together with the sample teams. `demo: true` keeps it apart from real gear.
module.exports.loadouts = (now = Date.now()) => {
  const wear = (slot, setName, level, [mainProp, mainValue], subs) => ({
    slot, set: setName === 'Golden Troupe' ? 15020 : 15038, setName, level, rarity: 5, main: sub(mainProp, mainValue), subs: subs.map(([p, v]) => sub(p, v)),
  });
  const sands = wear('sands', 'Golden Troupe', 20, ['CHARGE_EFFICIENCY', 51.8], [['CRITICAL', 10.1], ['CRITICAL_HURT', 21.8], ['ATTACK', 47]]);
  const goblet = (level) => wear('goblet', 'Nymph\u2019s Dream', level, ['HYDRO_ADD_HURT', 46.6], [['CRITICAL', 7], ['CRITICAL_HURT', 21], ['ELEMENT_MASTERY', 16]]);
  return { genshin: {
    abyssA: { demo: true, at: now - 2 * DAY, gear: { 'raiden-shogun': { at: now - 2 * DAY, relics: [sands, goblet(16)] } } },
    abyssB: { demo: true, at: now - 3 * DAY, gear: { furina: { at: now - 3 * DAY, relics: [sands, goblet(20)] } } },
  } };
};

// About 40 runs over the last 8 game weeks in three domains; one has no domain read ("Unknown"). Same shape as electron/gear.cjs stores.
module.exports.gearRuns = (now = Date.now()) => {
  const domains = ['Midsummer Courtyard', 'Domain of Guyun', 'Ridge Watch', null];
  const out = [];
  for (let i = 0; i < 40; i++) {
    const day = Math.floor((i * 49) / 40);
    const domain = i === 17 ? null : domains[i % 3];
    out.push({ at: at(day, now) + (i % 5) * 20 * 60 * 1000, domain, five: i % 4 === 0 ? 2 : i % 3 === 0 ? 0 : 1, four: 1 + (i % 3) });
  }
  return out.filter((r) => r.at <= now && r.five + r.four > 0).sort((a, b) => a.at - b.at);
};

// Bag-tall for Progress › Plan › Bag, slik electron/bag.cjs lagrer dem: materialer fra talentkostnadene til karakterene i PLAN,
// to for lite, ett nok, ett med en holdt verdi og ett skrevet inn for hånd.
module.exports.bag = (now = Date.now()) => {
  const details = require('../src/data/genshin-details.json');
  const need = {};
  for (const it of module.exports.PLAN) {
    if (it.kind !== 'talent') continue;
    const costs = details.characters?.[it.char]?.costs?.talent || {};
    for (let l = it.from + 1; l <= it.to; l++) for (const [id, n] of costs[`lvl${l}`] || []) if (id !== 202) need[id] = (need[id] || 0) + n;
  }
  const ids = Object.keys(need).sort((a, b) => need[b] - need[a] || a.localeCompare(b));
  // Keep Justice covered so its spare guides stay optional when the plan grows.
  const typed = '104343'; // Philosophies of Justice
  const [short1, short2, enough, held] = ids.filter(id => id !== typed);
  const item = (count, ago, conf, src = 'scan') => ({ count, at: now - ago * H, conf, src });
  return {
    items: {
      // Guide to Light is needed, Justice is optional, Ingenuity needs a fresh scan.
      104327: item(45, 3, 98),
      104342: item(20, 6, 95),
      104333: item(27, 20 * 24, 93),
      [short1]: item(Math.max(0, need[short1] - 15), 3, 96),
      [short2]: item(Math.max(0, need[short2] - 9), 3, 88),
      [enough]: item(need[enough] + 24, 26, 78),
      [typed]: item(need[typed] + 5, 50, null, 'manual'),
    },
    held: { [held]: { value: need[held] + 40, conf: 52, at: now - 2 * H } },
  };
};

// Noen kjøp de siste månedene i Spending-formen (electron/spending.cjs). Id-ene starter med "demo-" og avvises av valideringen uansett.
module.exports.spending = (now = Date.now()) => ({
  log: [
    { id: 'demo-1', date: dayStr(now - 75 * DAY), type: 'pass', name: 'Blessing of the Welkin Moon', amount: 5900 },
    { id: 'demo-2', date: dayStr(now - 50 * DAY), type: 'battle-pass', name: 'Gnostic Hymn', amount: 14900, pulls: 10 },
    { id: 'demo-3', date: dayStr(now - 44 * DAY), type: 'pass', name: 'Blessing of the Welkin Moon', amount: 5900 },
    { id: 'demo-4', date: dayStr(now - 20 * DAY), type: 'top-up', name: 'Genesis Crystals 6480', amount: 14900, pulls: 40 },
    { id: 'demo-5', date: dayStr(now - 14 * DAY), type: 'pass', name: 'Blessing of the Welkin Moon', amount: 5900 },
  ],
});

// Tre rader i Records › Played log (electron/played.cjs), bare i minnet.
module.exports.played = (now = Date.now()) => ({
  zzz: { status: 'finished', finishedOn: dayStr(now - 10 * DAY), rating: 4, at: now - 40 * DAY },
  hsr: { status: 'playing', finishedOn: null, rating: null, at: now - 30 * DAY },
  nte: { status: 'backlog', finishedOn: null, rating: null, at: now - 5 * DAY },
});

// Overview-kort (#91, #92): demo-resin og -pulls for Genshin, og to demo-mål for Petit Planet. Bare i minnet, strippes før lagring.
// Genshin: uendret fra main. Lesetidspunktet rundes ned til hele timer, så stripDemoStamina kan kjenne igjen verdien fra forrige state().
const demoStaminaAt = (now) => Math.floor(now / H) * H - H;
// Star Rail (spec 140) har reserve og settes til lesetidspunktet, så demo viser nøyaktig 214 / 300 hvilket tidspunkt som helst.
const staminaFor = (gameId, now = Date.now()) => (gameId === 'hsr'
  ? { value: 214, at: now, reserve: 1960 }
  : { value: 142, at: demoStaminaAt(now) });
module.exports.staminaFor = staminaFor;
module.exports.stamina = (now = Date.now()) => staminaFor('genshin', now);
// Demo-reserve for Savings: 10 av de 24 demo-pullene (3840 primogems).
module.exports.savings = () => ({ reserve: 10 });
module.exports.pulls = () => ({ wallet: { currency: 3840, items: 0 }, pity: { character: 47 }, guaranteed: { character: true } });
// Sample Star Rail (Pull runway, spec 207, and the Pulls page, #186): 100 pulls (16000 jade), character pity 10 and the guarantee,
// Light Cone pity 23 and guaranteed, and one logged 5★ that won the 50/50. Two targets draw on one balance. Sample counters, not game rules.
module.exports.hsrPulls = () => ({ wallet: { currency: 16000, items: 0 }, pity: { character: 10, weapon: 23 }, guaranteed: { character: true, weapon: true }, log: [{ date: '2026-11-20', name: 'Himeko', pity: 62, banner: 'character', won5050: true }] });
module.exports.PULLS = { genshin: module.exports.pulls, hsr: module.exports.hsrPulls };
module.exports.progress = (now = Date.now()) => {
  const { slug } = require('./gameprogress.cjs');
  const stamp = { src: 'scan', at: now, conf: 95 };
  const categories = [
    ['Wonders of the World', 44, 58], ['Memories of the Heart', 62, 68], ['Mortal Travails', 31, 40],
    ['Challenger', 24, 38], ['Meetings in Outrealm', 46, 50], ['Hero’s Journey', 51, 58], ['Domains and Spiral Abyss', 28, 34],
  ];
  const ach = Object.fromEntries(categories.map(([name, done, total]) => [slug(name), { name, done, total, ...stamp }]));
  const regions = { mondstadt: 100, liyue: 98, inazuma: 84, sumeru: 71 };
  const map = Object.fromEntries(Object.entries(regions).map(([id, pct]) => [id, { pct, ...stamp }]));
  const done = categories.reduce((sum, [, count]) => sum + count, 0);
  return { ach, map, log: [{ day: dayStr(now - 14 * DAY), done: done - 9 }, { day: dayStr(now), done }] };
};

// Distrikter for Progress › Exploration (NTE, #71): tallene i mockupen, bare i minnet. Ligger under egen nøkkel (areas),
// så Genshin-progress over ikke blir et "sample" av ekte data.
module.exports.areas = (now = Date.now()) => {
  const { slug } = require('./gameprogress.cjs');
  const rows = [['Central Plaza', [24, 24], [9, 9], [6, 6]], ['Harbor Quarter', [31, 40], [8, 12], [3, 7]],
    ['Old Town', [18, 36], [5, 14], [2, 9]], ['Greenway Park', [9, 28], [4, 8], [1, 5]]];
  const kinds = ['chests', 'landmarks', 'stories'];
  const areas = Object.fromEntries(rows.map(([name, ...c]) => [slug(name), { name, at: now,
    counts: Object.fromEntries(c.map(([done, total], i) => [kinds[i], { done, total }])), src: 'manual' }]));
  return { ach: {}, map: {}, log: [], areas, areaLog: [{ day: dayStr(now - 14 * DAY), done: 100 }, { day: dayStr(now), done: 120 }] };
};

module.exports.resolutions = (now = Date.now()) => {
  const year = new Date(now).getFullYear();
  const created = +new Date(year, 0, 1);
  return { [year]: [
    { id: 'demo-late', created, kind: 'rule', rule: 'no-late', game: null, n: 1 },
    { id: 'demo-max', created, kind: 'rule', rule: 'max-hours-month', game: 'genshin', n: 40 },
    { id: 'demo-days', created, kind: 'rule', rule: 'min-days-week', game: null, n: 3 },
    { id: 'demo-link', created, kind: 'goal', game: 'petit-planet', goal: 'demo-days' },
  ] };
};

module.exports.goals = (now = Date.now()) => {
  const { cleanGoal } = require('./goals.cjs');
  const created = now - 14 * DAY;
  return [
    cleanGoal({ id: 'demo-hours', template: 'hours', title: 'Play 20h in Petit Planet', metric: { kind: 'hours' }, target: 20, created, deadline: dayStr(now + 45 * DAY), baseline: 0, status: 'active', milestones: [10] }),
    cleanGoal({ id: 'demo-days', template: 'days', title: 'Play 30 days in Petit Planet', metric: { kind: 'days' }, target: 30, created, deadline: null, baseline: 0, status: 'active', milestones: [10, 20] }),
  ];
};

// Game shelf i demo-modus: noen spill med annen status enn Main. zzz venter på neste oppdatering (until fra spillets config, hvis kjent).
module.exports.shelf = (now = Date.now(), until = null) => ({
  hsr: { status: 'side', at: now - 30 * DAY },
  zzz: { status: 'waiting', at: now - 10 * DAY, ...(until ? { until } : {}) },
  'petit-planet': { status: 'break', at: now - 20 * DAY },
  nte: { status: 'dropped', at: now - 45 * DAY },
});

// Første kjente oppdateringsdato (YYYY-MM-DD) etter i dag i spillets config, eller null.
module.exports.nextKnown = (gameId, now) => {
  const game = require('./games/index.cjs').find((g) => g.id === gameId);
  return (game?.patches?.known || []).map((k) => k[1]).sort().find((d) => d > dayStr(now)) || null;
};

// Season board (spec 69): three seasons of 28 days around now (the middle one started 8 days ago), plain demo names, ids start with demo-.
module.exports.seasonBoard = (now = Date.now()) => {
  const day = (offset) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset); return dayStr(d.getTime()); };
  const s = (id, name, from) => ({ id: `demo-${id}`, name, start: day(from), end: day(from + 27) });
  const t = (id, season, text, missable, doneAgo) => ({ id: `demo-${id}`, season: `demo-${season}`, text, missable, doneDay: doneAgo === null ? null : day(-doneAgo) });
  return { 'petit-planet': {
    seasons: [s('past', 'Autumn', -36), s('now', 'Winter', -8), s('next', 'Spring', 20)],
    todos: [
      t('p1', 'past', 'Demo to-do A', false, 30), t('p2', 'past', 'Demo to-do B', true, 25), t('p3', 'past', 'Demo to-do C', false, 20), t('p4', 'past', 'Demo to-do D', true, null),
      t('n1', 'now', 'Demo to-do E', false, 5), t('n2', 'now', 'Demo to-do F', true, 2), t('n3', 'now', 'Demo to-do G', true, null), t('n4', 'now', 'Demo to-do H', true, null),
      t('n5', 'now', 'Demo to-do I', false, null), t('n6', 'now', 'Demo to-do J', false, null),
    ],
  } };
};

// Livestream day (spec 104): { genshin: { [newest version in patches.known]: board } }. Names are plainly marked as demo:
// Atlas never invents real reveals. The stream date itself is never faked (it comes from the game file).
module.exports.livestream = () => {
  const { cmp } = require('./updateday.cjs');
  const known = require('./games/genshin.cjs').patches.known.map((k) => k[0]).sort(cmp);
  return { genshin: { [known[known.length - 1]]: {
    codes: [{ code: 'DEMOCODE01', used: true }, { code: 'DEMOCODE02', used: false }],
    reveals: [
      { id: 'demo-character-a', name: 'Demo character A', verdict: 'want', note: 'Demo note: would build around this one.' },
      { id: 'demo-character-b', name: 'Demo character B', verdict: 'maybe', note: '' },
      { id: 'demo-weapon', name: 'Demo weapon', verdict: 'skip', note: '' },
      { id: 'demo-event', name: 'Demo event', verdict: null, note: '' },
    ],
  } } };
};

const empty = (o) => !o || (Array.isArray(o) ? !o.length : typeof o === 'object' && !Object.keys(o).length);
const hasTeams = (t) => !!t && Object.values(t).some((ids) => Array.isArray(ids) && ids.some(Boolean));

// The injected teams retain their object identity until the IPC snapshot is sent.
module.exports.sampleTeamGames = ({ teams }) => Object.fromEntries(
  Object.entries(teams || {}).filter(([, slots]) => slots === module.exports.TEAMS).map(([id]) => [id, true])
);

// stripDemoTeams returns the input unchanged for an existing personal roster.
module.exports.replacedSampleTeams = (teams, submitted, clean) => submitted !== teams && hasTeams(clean);

// Demo-lag, -historikk, -artefakt og -kjøp i det vinduet ser: bare når demo er på og brukeren ikke har egne for Genshin.
// Endrer aldri data. Gir bare nøklene som skal byttes ut.
// Cooldowns i samme form som electron/cooldowns.cjs lagrer dem: en som er klar om 5 timer og en som ble klar for 2 timer siden.
module.exports.cooldowns = (now = Date.now()) => ({
  genshin: {
    expeditions: { readyAt: now + 5 * H, at: now - 3 * H, src: 'manual' },
    transformer: { readyAt: now - 2 * H, at: now - 168 * H, src: 'manual' },
  },
  'petit-planet': {
    crops: { list: [
      { at: now - H, label: 'Plot 1', readyAt: now + 3 * H, src: 'manual' },
      { at: now - 2 * H, label: 'Plot 2', readyAt: now + 9 * H, src: 'manual' },
    ] },
    workshop: { list: [{ at: now - 3 * H, label: 'Order 1', readyAt: now - H, src: 'manual' }] },
  },
});

module.exports.passes = (now = Date.now()) => {
  const { dayNum, keyOf } = require('./checklist.cjs');
  const games = require('./games/index.cjs');
  const day = id => dayNum(now, games.find(g => g.id === id).checklist.reset);
  const g = day('genshin'), h = day('hsr');
  return {
    genshin: { welkin: { last: keyOf(g + 11), days: [5, 4, 3, 2, 1].map(n => keyOf(g - n)) } },
    hsr: { 'supply-pass': { last: keyOf(h + 1), days: [keyOf(h)] } },
  };
};

// Daily check-in in the shape electron/checkin.cjs stores: Genshin with every day of the month so far marked except two (2 missed) and
// today open, HSR with today marked, ZZZ with no entry (Unknown). Days follow the game's own check-in day (00:00 UTC+8).
module.exports.checkin = (now = Date.now()) => {
  const Checklist = require('./checklist.cjs');
  const reset = { hour: 0, utcOffset: 8 };
  const today = Checklist.gameDay(now, reset);
  const month = today.slice(0, 7);
  const upTo = Number(today.slice(8));
  const past = Array.from({ length: upTo - 1 }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const skip = new Set(past.slice(-3, -1)); // two missed days, the newest past day is marked
  const days = past.length >= 3 ? past.filter((d) => !skip.has(d)) : past;
  const out = { hsr: { since: today, days: [today] } };
  if (days.length) out.genshin = { since: days[0], days };
  return out;
};

// Collections for Petit Planet (idea 70), slik electron/dex.cjs lagrer dem: fem lest fra skjermen, én skrevet inn,
// og tre endringer på samme (lokale) dag i går. Tidene er faste klokkeslett i går, så alle endringene alltid ligger på én dag.
module.exports.dex = (now = Date.now()) => {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  const at = (h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  const scan = (have, total) => ({ have, total, at: at(19, 42), conf: 92, src: 'scan' });
  return {
    cats: {
      creatures: scan(96, 160), plants: scan(44, 50), cooking: scan(32, 50), furniture: scan(96, 310), clothing: scan(27, 60),
      other: { have: 6, total: 30, at: at(19, 50), conf: null, src: 'manual' },
    },
    log: [
      { at: at(19, 40), cat: 'furniture', from: 84, to: 96 },
      { at: at(19, 41), cat: 'cooking', from: 30, to: 32 },
      { at: at(19, 42), cat: 'creatures', from: 92, to: 96 },
    ],
  };
};

// Event rewards (idé 136): tre manuelle Genshin-events i hver sin fase: A er i play, B er i claim, C er i check (butikk åpen, valuta ukjent).
// Id-ene begynner med "demo-"; stripDemoEvents fjerner dem før lagring.
// B's claim date is 3 days out (not 2) so only event A reaches Do now (48 h window); with the demo plan row and the Genshin pass that fills the top three (spec 149).
module.exports.events = (now = Date.now()) => {
  const H = 3600e3;
  const t = Math.floor(now / H) * H;
  const day = 24 * H;
  return { genshin: {
    manual: [
      { id: 'demo-a', name: 'Demo event A', end: t + 2 * day, reward: 420 },
      { id: 'demo-b', name: 'Demo event B', end: t - day, reward: 300 },
      { id: 'demo-c', name: 'Demo event C', end: t - day, reward: 0 },
    ],
    claimed: [],
    rewards: {},
    deadlines: {
      'demo-a': { name: 'Demo event A', end: t + 2 * day, claim: t + 5 * day },
      'demo-b': { name: 'Demo event B', end: t - day, claim: t + 3 * day },
      'demo-c': { name: 'Demo event C', end: t - day, shop: t + 5 * day },
    },
  } };
};

// Fjerner demo-events (id "demo-*") fra en event-verdi før lagring, i alle delene.
module.exports.stripDemoEvents = function stripDemoEvents(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const demoId = (id) => typeof id === 'string' && id.startsWith('demo-');
  const keep = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).filter(([id]) => !demoId(id))) : o);
  const out = { ...value };
  if (Array.isArray(value.manual)) out.manual = value.manual.filter((e) => !demoId(e?.id));
  if (Array.isArray(value.claimed)) out.claimed = value.claimed.filter((id) => !demoId(id));
  if (value.rewards !== undefined) out.rewards = keep(value.rewards);
  if (value.deadlines !== undefined) out.deadlines = keep(value.deadlines);
  return out;
};

// Busy day (spec 144): a Genshin Session plan template with typed minutes, so the demo list shows a total. In memory only, never saved.
module.exports.sessionPlan = () => ({ genshin: { template: [
  { id: 'commissions', label: 'Daily commissions', minutes: 8, check: 'commissions' },
  { id: 'resin', label: 'Spend resin', minutes: 4, check: 'resin' },
], plans: [] } });

module.exports.breaks = function breaks(now = Date.now()) {
  const { localDay } = require('./breaks.cjs');
  const day = offset => {
    const d = new Date(now);
    d.setDate(d.getDate() + offset);
    return localDay(d);
  };
  const played = new Set(sessions('genshin', { seed: 7, days: 15, chance: 0.55, length: 1.8 }, now)
    .flatMap(s => [localDay(s.start), localDay(s.end - 1)]));
  const gaps = Array.from({ length: 14 }, (_, i) => day(-1-i)).filter(d => !played.has(d));
  return { rest: gaps.slice(0,2).sort(), trips: [
    { id: 'demo-trip', name: 'Trip to Bergen', from: day(6), to: day(9), game: null },
    { id: 'demo-exam', name: 'Exam week', from: day(12), to: day(18), game: 'genshin' },
  ] };
};

module.exports.charNotes = function charNotes(now = Date.now()) {
  const tiers = {};
  for (const id of module.exports.OWNED) {
    if (['furina', 'nahida', 'raiden-shogun'].includes(id)) tiers[id] = 'S';
    if (['kaedehara-kazuha', 'kamisato-ayaka', 'zhongli', 'yelan'].includes(id)) tiers[id] = 'A';
    if (['bennett', 'xiangling'].includes(id)) tiers[id] = 'B';
  }
  return { genshin: { tiers, notes: { furina: { text: 'Plays every team I have. Stop at C2.', at: now } } } };
};

// Weekly caps for Reset lanes (spec 141): sample reads for the ZZZ rows, ids from the game file. The limits are demo values only
// and are never copied into the game file. In memory only: the renderer has no way to write reads.
module.exports.weeklyCaps = (now = Date.now()) => {
  const { gameWeek } = require('./checklist.cjs');
  const zzz = require('./games/zzz.cjs');
  const read = (value, max) => ({ value, max, at: now, conf: 92 });
  return { zzz: { week: gameWeek(now, zzz.checklist.reset, 1), reads: {
    bounty: read(8, 8), 'hollow-zero': read(6000, 10000), hunt: read(1, 3), ridu: read(600, 800) } } };
};

// Endgame results for Progress › Endgame › Results (idea 100), in the form electron/endgame-log.cjs stores: three Spiral Abyss cycles
// (two full clears read with high confidence, then this cycle's 33 of 36 that is unsure) and one Theater act. Teams are the demo teams.
// Only in memory (withDemoData), never stored: set-endgame-run refuses a change while these rows are shown.
module.exports.endgameLog = (now = Date.now()) => {
  const T = module.exports.TEAMS;
  const run = (ago, mode, stars, starsMax, depth, conf, sure, slots) => ({
    at: now - ago, mode, stars, starsMax, depth, score: null, cycles: null, conf, sure, teams: Object.fromEntries(slots.map((k) => [k, [...T[k]]])),
  });
  const abyss = ['abyssA', 'abyssB'];
  const genshin = { runs: [
    run(2 * H, 'Spiral Abyss', 33, 36, { floor: 12, chamber: 3 }, 62, false, abyss),
    run(2 * H + 32 * DAY, 'Spiral Abyss', 36, 36, { floor: 12, chamber: 3 }, 92, true, abyss),
    run(2 * H + 63 * DAY, 'Spiral Abyss', 36, 36, { floor: 12, chamber: 3 }, 92, true, abyss),
    run(3 * H, 'Imaginarium Theater', null, null, { act: 8 }, 88, true, ['theater']),
  ].sort((a, b) => b.at - a.at) };

  // Mockup values only. Space samples by whole rounds so they remain separate
  // when the real reset calendar has started.
  const sample = (mode, ago, values) => {
    const every = require('./games/hsr.cjs').resets.find(r => r.name === mode).every;
    return { ...run(ago * every * DAY, mode, null, null, null, 92, true, []), ...values };
  };
  const runs = [30, 33, 36, 36, 33, 36].map((stars, i) =>
    sample('Memory of Chaos', 5 - i, { stars, starsMax: 36, cycles: [4, 3, 2, 0, 1, 0][i] }));
  for (const mode of ['Pure Fiction', 'Apocalyptic Shadow']) {
    [9800, 11400, 13200].forEach((score, i) => runs.push(sample(mode, 2 - i, { score })));
  }
  return { genshin, hsr: { runs: runs.sort((a, b) => b.at - a.at) } };
};

module.exports.firstClear = (now = Date.now()) => {
  const team = module.exports.TEAMS.abyssA;
  const attempts = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now);
    day.setDate(day.getDate() - (2 - Math.floor(i / 3)));
    const won = i === 6;
    const at = won ? now : day.setHours(12, i * 5, 0, 0);
    const note = won ? 'Swapped one character, burst earlier' : i === 5 ? 'Ran out of shields in the second half' : '';
    return { at, won, team: won ? [...team.slice(0, 3), 'yelan'] : [...team], note };
  });
  return { genshin: { targets: [{ id: 't0', name: 'Spiral Abyss floor 12', attempts }] } };
};

// Daily commissions and Battle Pass reads for Genshin (idea 101), as electron/daily-read.cjs stores them: 3 of 4 commissions read
// 20 minutes ago and pass level 41 the same day. Only in memory; it never ticks the stored checklist.
module.exports.dailyRead = (now = Date.now()) => {
  // Never older than the start of the current game day (game.checklist.reset), so it always reads as "today".
  const { dayNum } = require('./checklist.cjs');
  const reset = require('./games/index.cjs').find((g) => g.id === 'genshin')?.checklist?.reset;
  const dayStart = reset ? dayNum(now, reset) * 86_400_000 + (reset.hour - reset.utcOffset) * H : -Infinity;
  const at = Math.max(now - 20 * 60e3, dayStart);
  return {
    commissions: { done: 3, total: 4, at, conf: 93 },
    pass: { level: 41, xp: 612, xpMax: 1000, week: 1640, weekMax: 10000, at, conf: 93 },
    held: {},
  };
};

// Display only. set-mode-runs applies each action to the stored entry, never this sample.
module.exports.modeRuns = function modeRuns(now = Date.now()) {
  const { checklist, modeRuns: config } = require('./games/hsr.cjs');
  const week = require('./checklist.cjs').gameWeek(now, checklist.reset, 1);
  const weekly = {};
  config.modes.forEach((mode, i) => {
    if (mode.pointsLabel !== null) weekly[mode.id] = { week, points: Math.min(mode.pointsMax ?? 999999, i ? 6200 : 9000) };
  });
  const log = Array.from({ length: 12 }, (_, i) => {
    const mode = config.modes[i % config.modes.length];
    const level = mode.levels.length ? mode.levels[i % mode.levels.length] : 1 + (i * 3 % 5);
    return {
      id: 'demo-run-' + i, at: now - i * 2 * DAY, mode: mode.id, level,
      path: null, stage: null, score: 3100 - i * 130, cleared: i !== 2 && i !== 7,
    };
  });
  return { hsr: { weekly, log } };
};

module.exports.withDemoData = function withDemoData(data, demoOn, now = Date.now(), builds = null) {
  const out = {};
  if (!demoOn) return out;
  if (sampleHsr(data)) out.ranks = { ...data?.ranks, ...module.exports.ranks(now) };
  const runs = data?.modeRuns?.hsr;
  if (empty(runs?.weekly) && empty(runs?.log)) {
    const samples = module.exports.modeRuns(now);
    out.modeRuns = { ...data?.modeRuns, ...samples };
    out.modeRunsDemo = Object.keys(samples);
  }
  // Replace can remove ownership without removing private rankings. Always pair samples.
  if (usesSampleRoster(data, builds)) out.charNotes = { ...data?.charNotes, ...module.exports.charNotes(now) };
  if (!hasTeams(data?.teams?.genshin)) {
    out.teams = { ...(data?.teams || {}), genshin: module.exports.TEAMS };
    out.loadouts = { ...(data?.loadouts || {}), ...module.exports.loadouts(now) };
  }
  if (sampleBagAndPlan(data)) out.bag = { ...(data?.bag || {}), genshin: module.exports.bag(now) };
  const log = data?.endgameLog;
  const { hasRuns } = require('./endgame-log.cjs');
  for (const [id, sample] of Object.entries(module.exports.endgameLog(now))) {
    if (hasRuns(log, id)) continue;
    out.endgameLog ??= { ...log };
    out.endgameLog[id] = { ...log?.[id], runs: sample.runs };
  }
  if (!Array.isArray(log?.genshin?.targets)) {
    out.endgameLog ??= { ...log };
    out.endgameLog.genshin = { ...out.endgameLog.genshin, ...module.exports.firstClear(now).genshin };
  }
  const read = data?.dailyRead?.genshin;
  if (!read?.commissions && !read?.pass && !Object.keys(read?.held || {}).length) out.dailyRead = { ...(data?.dailyRead || {}), genshin: module.exports.dailyRead(now) };
  if (empty(data?.dex?.['petit-planet']?.cats)) out.dex = { ...(data?.dex || {}), 'petit-planet': module.exports.dex(now) };
  if (empty(data?.story?.genshin)) out.story = { ...(data?.story || {}), genshin: module.exports.story(now) };
  if (empty(data?.valuehist)) out.valuehist = module.exports.valueHistory(now);
  const zzz = data?.gear?.zzz;
  if (!zzz?.weapons?.length && !zzz?.companions?.length) {
    out.gear = { ...data?.gear, zzz: { ...zzz, ...module.exports.gearZzz(now) } };
  }
  const gear = data?.gear?.genshin || {};
  const sampleInventory = !gear.pieces?.length && !gear.runs?.length;
  if (!gear.last || !gear.weapons?.length || sampleInventory || !gear.tracked?.length) {
    out.gear = { ...(out.gear || data?.gear), genshin: { ...gear, last: gear.last || module.exports.gearLast(now),
      tracked: gear.tracked?.length ? gear.tracked : module.exports.gearTracked(now),
      weapons: gear.weapons?.length ? gear.weapons : module.exports.gearWeapons(now),
      ...(sampleInventory ? { pieces: module.exports.gearPieces(now), runs: module.exports.gearRuns(now) } : {}) } };
  }
  if (sampleHsr(data)) {
    const worn = module.exports.gearWorn(now);
    if (!empty(worn)) out.gear = { ...(out.gear || data?.gear), hsr: { ...data?.gear?.hsr, worn } };
  }
  if (empty(data?.spending?.genshin?.log)) out.spending = { ...(data?.spending || {}), genshin: { ...(data?.spending?.genshin || {}), ...module.exports.spending(now) } };
  if (!data?.breaks?.rest?.length && !data?.breaks?.trips?.length && !data?.sessions?.length) out.breaks = module.exports.breaks(now);
  if (empty(data?.played)) out.played = module.exports.played(now);
  const sta = {};
  for (const id of ['genshin', 'hsr']) if (empty(data?.stamina?.[id])) sta[id] = staminaFor(id, now);
  if (Object.keys(sta).length) { out.stamina = { ...(data?.stamina || {}), ...sta }; out.staminaDemo = Object.keys(sta); }
  for (const [id, sample] of Object.entries(module.exports.PULLS)) if (empty(data?.pulls?.[id])) out.pulls = { ...(out.pulls || data?.pulls || {}), [id]: sample() };
  if (empty(data?.savings?.genshin) && empty(data?.pulls?.genshin)) out.savings = { ...(data?.savings || {}), genshin: { ...module.exports.savings(), demoReserve: true } };
  if (empty(data?.progress?.genshin)) out.progress = { ...(data?.progress || {}), genshin: module.exports.progress(now) };
  if (empty(data?.progress?.nte?.areas)) out.areas = { nte: module.exports.areas(now) };
  if (empty(data?.goals?.['petit-planet'])) out.goals = { ...(data?.goals || {}), 'petit-planet': module.exports.goals(now) };
  // Sample resolutions need both the sample sessions and their linked sample goal.
  if (empty(data?.resolutions) && empty(data?.sessions) && out.goals) out.resolutions = module.exports.resolutions(now);
  for (const [id, rows] of Object.entries(module.exports.cooldowns(now))) {
    if (!empty(data?.cooldowns?.[id])) continue;
    out.cooldowns ??= { ...data?.cooldowns };
    out.cooldowns[id] = rows;
    (out.cooldownsDemo ??= []).push(id);
  }
  if (empty(data?.events?.genshin)) out.events = { ...(data?.events || {}), ...module.exports.events(now) };
  if (empty(data?.passes)) out.passes = module.exports.passes(now);
  if (empty(data?.checkin)) out.checkin = module.exports.checkin(now);
  // The sample log is only for a game with no real log and no saved wallet (spec 124). The user's own log is never replaced: Savings keeps it.
  if (empty(data?.walletLog?.genshin) && empty(data?.pulls?.genshin)) out.walletLog = { ...(data?.walletLog || {}), ...module.exports.walletLog(now) };
  if (empty(data?.livestream?.genshin)) out.livestream = { ...require('./livestream.cjs').read(data?.livestream), ...module.exports.livestream() };
  if (empty(data?.seasonBoard?.['petit-planet'])) out.seasonBoard = { ...(data?.seasonBoard || {}), ...module.exports.seasonBoard(now) };
  if (empty(data?.sessionPlan)) out.sessionPlan = module.exports.sessionPlan();
  if (empty(data?.homeJournal?.['petit-planet'])) out.homeJournal = { ...(data?.homeJournal || {}), 'petit-planet': module.exports.homeJournal(now) };
  if (empty(data?.weeklyCaps?.zzz?.reads)) out.weeklyCaps = { ...(data?.weeklyCaps || {}), ...module.exports.weeklyCaps(now) };
  if (empty(data?.shelf)) out.shelf = module.exports.shelf(now, module.exports.nextKnown('zzz', now));
  return out;
};

// Kildene Home › Pull savings leser, bygd av lagret data + demo-lag. Delt av main state() og testene, så en lagring
// og en omlasting gir samme svar. pullsDemo/wishlistDemo sier hvilke spill som viser demo-verdier i stedet for egne.
module.exports.savingsSources = function savingsSources(data, demoOn, now = Date.now(), builds = null) {
  const { wishlist } = module.exports.withDemoLists(data, demoOn);
  const dd = module.exports.withDemoData(data, demoOn, now, builds);
  return {
    pulls: dd.pulls || data?.pulls || {},
    walletLog: dd.walletLog || data?.walletLog || {},
    wishlist,
    wishlistDemo: Object.keys(wishlist).filter((id) => wishlist[id] !== data?.wishlist?.[id]),
    pullsDemo: Object.keys(dd.pulls || {}).filter((id) => dd.pulls[id] !== data?.pulls?.[id]),
    // Games whose log above is the sample log. A demo wallet next to the user's own log has no entry here (Home takes no date from it).
    walletLogDemo: Object.keys(dd.walletLog || {}).filter((id) => dd.walletLog[id] !== data?.walletLog?.[id]),
  };
};

// Lagring av lommeboka (set-pulls) uten Electron: gir { pulls, walletLog } å legge i lagret data, eller null om verdien avvises.
module.exports.savePulls = function savePulls(data, games, gameId, value, demoOn, now = Date.now(), typed) {
  const { applyPulls } = require('./pulls.cjs');
  const WalletLog = require('./walletlog.cjs');
  const next = applyPulls(data?.pulls, games, gameId, module.exports.stripDemoPulls(value, data?.pulls?.[gameId], gameId, demoOn, typed) || {});
  if (!next) return null;
  return { pulls: next, walletLog: WalletLog.appendReading(data?.walletLog, gameId, next[gameId]?.wallet, 'manual', now) };
};

// Tre demo-prosjekter for Home journal (id "demo-*", ingen skjermbilder), i samme form som electron/homejournal.cjs lagrer.
module.exports.homeJournal = (now = Date.now()) => {
  const d = (n) => dayStr(now - n * DAY);
  const step = (id, label, done) => ({ id, label, done });
  return [
    { id: 'demo-1', name: 'Living room makeover', started: d(12), finished: null,
      steps: [step('demo-s1', 'Pick a colour theme', d(11)), step('demo-s2', 'Replace the floor', d(8)), step('demo-s3', 'Place the big furniture', d(4)), step('demo-s4', 'Add lighting', null), step('demo-s5', 'Decorate the shelves', null)],
      need: [{ name: 'Cozy lamp', count: 2 }, { name: 'Round rug', count: 1 }, { name: 'Wall shelf', count: 3 }, { name: 'Potted fern', count: 4 }], shots: [] },
    { id: 'demo-2', name: 'Herb garden', started: d(3), finished: null,
      steps: [step('demo-s6', 'Clear the plot', null), step('demo-s7', 'Build the fence', null)], need: [{ name: 'Wooden fence', count: 6 }], shots: [] },
    { id: 'demo-3', name: 'Bedroom corner', started: d(30), finished: d(20),
      steps: [step('demo-s8', 'Move the bed', d(24)), step('demo-s9', 'Hang the curtains', d(20))], need: [], shots: [] },
  ];
};

// Fjerner demo-prosjekter (id "demo-*") fra Home journal før lagring.
module.exports.stripDemoHomeJournal = (list) => (Array.isArray(list) ? list.filter((p) => !(typeof p?.id === 'string' && p.id.startsWith('demo-'))) : list);

// Fjerner demo-mål (id "demo-*") før lagring.
module.exports.stripDemoGoals = (list) => (Array.isArray(list) ? list.filter((g) => !(typeof g?.id === 'string' && g.id.startsWith('demo-'))) : list);
module.exports.stripDemoResolutions = list => Array.isArray(list)
  ? list.filter(r => !/^demo-/.test(r?.id) && !(r?.kind === 'goal' && /^demo-/.test(r.goal))) : list;

// Removes the demo Session plan template before saving: only when demo is on, the user has no stored plan for the game and the value
// still holds the demo template. Plans the user made stay. Returns the value to save (null when nothing is left).
module.exports.stripDemoSessionPlan = function stripDemoSessionPlan(value, stored, gameId, demoOn) {
  // Per game: a plan stored for another game (e.g. HSR) must not make the Genshin sample template count as the user's own.
  if (!demoOn || !value || typeof value !== 'object' || !empty(stored?.[gameId])) return value;
  const demo = module.exports.sessionPlan()[gameId]?.template;
  if (!demo || JSON.stringify(value.template) !== JSON.stringify(demo)) return value;
  const { template, ...rest } = value;
  if (!Array.isArray(rest.plans) || !rest.plans.length) return null;
  // A plan started from the sample copies its items: keep the tasks, drop the sample minutes (Codex on #280).
  const sample = new Set(demo.map((i) => JSON.stringify(i)));
  const plain = (i) => { const { minutes, ...item } = i; return item; };
  const plans = rest.plans.map((p) => (Array.isArray(p?.items) && p.items.some((i) => sample.has(JSON.stringify(i)))
    ? { ...p, items: p.items.map((i) => (sample.has(JSON.stringify(i)) ? plain(i) : i)) } : p));
  return { ...rest, plans };
};

// Fjerner demo-resin før lagring: bare når demo er på, brukeren ikke har egen verdi, og verdien er den som ble vist (denne eller forrige time).
// explicit: lagringen kommer fra skjemaet i vinduet, så den er alltid brukerens egen og strippes aldri etter verdi (Codex på #348).
module.exports.stripDemoStamina = function stripDemoStamina(value, stored, gameId, demoOn, now = Date.now(), explicit = false) {
  if (explicit === true || !demoOn || (gameId !== 'genshin' && gameId !== 'hsr') || !empty(stored) || !value || typeof value !== 'object') return value;
  if (gameId === 'genshin') return [now, now - H].map((t) => staminaFor('genshin', t)).some((d) => d.value === value.value && d.at === value.at) ? null : value;
  const d = staminaFor(gameId, now);
  const recent = typeof value.at === 'number' && value.at <= now && now - value.at <= 2 * H;
  return recent && d.value === value.value && d.reserve === value.reserve ? null : value;
};

// Fjerner demo-pulls før lagring: bare feltene som fortsatt har demo-verdien, og bare når brukeren ikke har egne pulls for spillet.
// Gir null når ingenting er igjen.
module.exports.stripDemoPulls = function stripDemoPulls(value, stored, gameId, demoOn, typed) {
  if (!demoOn || !Object.hasOwn(module.exports.PULLS, gameId) || !empty(stored) || !value || typeof value !== 'object' || Array.isArray(value)) return value;
  return require('./pulls.cjs').stripDemoEntry(value, module.exports.PULLS[gameId](), typed);
};

// Fjerner demo-reserven før lagring. withDemoData merker den med demoReserve: true, og bare reserven som bærer merket fjernes.
// Redigerer brukeren reserven selv, forsvinner merket i UI-et (Savings.jsx) og verdien beholdes, også om den er 10.
// Merket lagres aldri. Andre felt (Welkin, extra) beholdes.
module.exports.stripDemoSavings = (value) => require('./savings.cjs').stripDemoReserve(value);

// Fjerner demo-kjøp (id "demo-*") før lagring.
module.exports.stripDemoSpending = (value) => {
  if (!value || typeof value !== 'object' || !Array.isArray(value.log)) return value;
  return { ...value, log: value.log.filter((e) => !(typeof e?.id === 'string' && e.id.startsWith('demo-'))) };
};

// Fjerner demo-lag før lagring: bare når det var demo-lagene som ble vist (brukeren hadde ingen egne), og bare plassene som
// fortsatt har demo-figuren på samme sted, så et lag brukeren har satt sammen selv blir stående.
module.exports.stripDemoTeams = function stripDemoTeams(teams, stored, gameId, demoOn) {
  if (!demoOn || gameId !== 'genshin' || hasTeams(stored) || !teams || typeof teams !== 'object' || Array.isArray(teams)) return teams;
  const out = {};
  for (const [slot, ids] of Object.entries(teams)) {
    const demoIds = module.exports.TEAMS[slot];
    out[slot] = Array.isArray(ids) && demoIds ? ids.map((id, i) => (id === demoIds[i] ? null : id)) : ids;
  }
  return out;
};

// Season board: the page shows demo seasons when demo is on and the user has none; a save from there must not store them.
module.exports.stripDemoSeasonBoard = (value) => require('./seasonboard.cjs').stripDemo(value);

// Livestream day: the page shows the demo board when demo is on and the user has none, so a save from that page sends the
// demo rows along. Drop them before saving: demo codes are DEMOCODE<n>, demo reveals have a demo- id.
module.exports.stripDemoLivestream = (board) => {
  if (!board || typeof board !== 'object') return board;
  const out = { ...board };
  if (Array.isArray(board.codes)) out.codes = board.codes.filter((c) => !/^DEMOCODE\d+$/.test(String(c?.code ?? '')));
  if (Array.isArray(board.reveals)) out.reveals = board.reveals.filter((r) => !(typeof r?.id === 'string' && r.id.startsWith('demo-')));
  return out;
};

// Egne spill (spec 67): ett demospill når Demo data er på og brukeren ikke har lagt til noe selv. Bare i minnet:
// aldri lagret og aldri målt. Redigering og fjerning avvises fordi spillet ikke er lagret (customGameIsDemo), se main.cjs.
module.exports.CUSTOM_GAMES = [{ id: 'u-hearthgrove-valley', name: 'Hearthgrove Valley', process: 'Hearthgrove.exe', template: 'life-sim', accent: '#B2D976', added: Date.now() - 30 * DAY, source: 'manual' }];
// stored: spillene som faktisk er lagret. Samme id som en lagret oppføring er et ekte spill, aldri demoen.
module.exports.customGameIsDemo = (id, stored = []) => !stored.some((e) => e?.id === id) && module.exports.CUSTOM_GAMES.some((g) => g.id === id);
// 12 økter siste 30 dager, klokka 20, én til to timer hver. Samme dager hver gang.
module.exports.customSessions = (now = Date.now()) => {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  return [1, 2, 4, 5, 8, 10, 13, 16, 19, 22, 25, 28].map((d, i) => {
    const day = new Date(+midnight);
    day.setDate(day.getDate() - d);
    const start = +day + 20 * H;
    return { game: module.exports.CUSTOM_GAMES[0].id, start, end: start + (1 + (i % 2) * 0.5 + (i % 3) * 0.25) * H, demo: true };
  });
};
// Øktene vinduet ser: demoøktene til demospillet legges bare til når alt annet også er demo (eller tomt).
// Øktene vinduet og forhåndsvisningen av sporingsreglene ser (spec 206): egne økter vinner, demo bare når ingen er lagret. Aldri blandet.
module.exports.viewSessions = (data, demoOn, samples, builds, showDemoGame, gameIds, now = Date.now()) =>
  module.exports.visibleSessions(module.exports.activity(data, demoOn, samples, builds).sessions, showDemoGame, now).filter((x) => gameIds.has(x.game));
// Ekte økter og demoøkter blandes aldri, ellers teller demo med i personlige totaler.
module.exports.visibleSessions = (actSessions, showDemoGame, now = Date.now()) => {
  const list = Array.isArray(actSessions) ? actSessions : [];
  if (!showDemoGame || list.some((x) => !x?.demo)) return list;
  return [...list, ...module.exports.customSessions(now)];
};
// Listen vinduet ser: dine egne spill, ellers (med Demo data på) demospillet merket demo.
// data (valgfri): lagrede data. Har brukeren egne økter (eller et fjernet spill) under demo-id-en, vises ikke demoen,
// så 12 demoøkter aldri blandes med en lagret rest.
module.exports.customGamesView = (stored, demoOn, data) => {
  if (stored.length || !demoOn) return stored;
  const ids = new Set(module.exports.CUSTOM_GAMES.map((g) => g.id));
  const used = (Array.isArray(data?.sessions) && data.sessions.some((x) => ids.has(x?.game))) || (Array.isArray(data?.customGamesRemoved) && data.customGamesRemoved.some((e) => ids.has(e?.id)));
  return used ? stored : module.exports.CUSTOM_GAMES.map((g) => ({ ...g, demo: true }));
};

// Forhåndsvisning av gjenoppretting (idé 155), bare for skjermbilder (SHOT). Ett eksempelrad i backuplisten og
// et ferdig sammenlignet resultat: to økter og én build fjernes, ønskelisten byttes ut, ingenting legges til.
module.exports.health = (now = Date.now()) => ({ bannersAt: now - 2 * 3600 * 1000, newErrors: 1 });
module.exports.restoreBackups = (now = Date.now()) => [{ name: 'atlas-backup-2026-12-15.json', day: '2026-12-15', kind: 'daily', at: now - 3 * 86_400_000, version: '0.1.3', sessions: 118 }];
module.exports.restorePreview = (now = Date.now()) => {
  const empty = () => ({ count: 0, rows: [] });
  const none = () => ({ games: empty(), sessions: empty(), builds: empty(), sections: empty() });
  const start = now - 2 * 86_400_000;
  return {
    ok: true, problems: [], at: now - 3 * 86_400_000, version: '0.1.3', compared: now, untouched: [], currentUnknown: [],
    groups: {
      removed: { ...none(), sessions: { count: 2, rows: [{ game: 'genshin', start, end: start + 6_000_000 }, { game: 'hsr', start: start - 90_000_000, end: start - 90_000_000 + 3_600_000 }] }, builds: { count: 1, rows: [{ id: 'furina', name: 'Furina' }] } },
      replaced: { ...none(), sections: { count: 1, rows: [{ key: 'wishlist', from: 7, to: 6 }] } },
      added: none(),
    },
  };
};
// Atlas storage (idé 163), only for screenshots (SHOT): five kinds and three backups. Never real disk numbers.
module.exports.storage = (now = Date.now()) => {
  const MB = 1024 * 1024;
  const sizes = { data: 96 * MB, backups: 560 * MB, cache: 210 * MB, shots: 1229 * MB, other: 4 * MB };
  const files = { data: 3, backups: 3, cache: 40, shots: 300, other: 6 };
  const kinds = ['data', 'backups', 'cache', 'shots', 'other'].map((key) => ({ key, bytes: sizes[key], files: files[key], cleanable: key === 'cache' }));
  const day = 86_400_000;
  return {
    at: now, total: Object.values(sizes).reduce((n, v) => n + v, 0), exact: true, kinds, freeable: sizes.cache,
    backups: [
      { name: 'atlas-backup-2026-12-18.json', kind: 'daily', day: '2026-12-18', at: now - day, bytes: 96 * MB, readable: true, kept: true },
      { name: 'atlas-backup-2026-12-16-101500000-manual.json', kind: 'manual', day: '2026-12-16', at: now - 3 * day, bytes: 95 * MB, readable: true, kept: false },
      { name: 'atlas-backup-2026-12-10-091500000-restore.json', kind: 'restore', day: '2026-12-10', at: now - 9 * day, bytes: 90 * MB, readable: true, kept: true },
    ],
  };
};
// Daily round for the screenshot of a running round (idé 147): Genshin done after 18 minutes, Star Rail running,
// Zenless next. Seeded in SHOT mode only and never stored.
module.exports.round = (now = Date.now()) => ({
  startedAt: now - 50 * 60e3,
  day: require('./round.cjs').dayKey(now),
  games: [
    { id: 'genshin', status: 'done', seenAt: now - 48 * 60e3, lastSeen: now - 30 * 60e3, misses: 2 },
    { id: 'hsr', status: 'running', seenAt: now - 27 * 60e3, lastSeen: now, misses: 0 },
    { id: 'zzz', status: 'pending', seenAt: null, lastSeen: null, misses: 0 },
  ],
});
// Installed games for the screenshot of the import panel (spec 68). Made-up names and fixed folders; used in SHOT runs only, never stored.
module.exports.INSTALLED = {
  found: [
    { key: 'f1', source: 'steam', name: 'Hearthgrove Valley', folder: 'D:\\SteamLibrary', processes: ['Hearthgrove.exe', 'HearthgroveVR.exe'], knownId: null },
    { key: 'f2', source: 'steam', name: 'Night Spire', folder: 'D:\\SteamLibrary', processes: ['NightSpire.exe'], knownId: null },
    { key: 'f3', source: 'steam', name: 'Pocket Wanderers', folder: 'D:\\SteamLibrary', processes: ['PocketWanderers.exe'], knownId: null },
    { key: 'f4', source: 'steam', name: 'Steam Voyager Demo', folder: 'D:\\SteamLibrary', processes: [], knownId: null },
    { key: 'f5', source: 'epic', name: 'Lantern Harbor', folder: 'C:\\Program Files\\Epic Games', processes: ['LanternHarbor.exe'], knownId: null },
    { key: 'f6', source: 'hoyoplay', name: 'Genshin Impact', folder: 'C:\\Program Files\\HoYoPlay\\games', processes: ['GenshinImpact.exe'], knownId: 'genshin' },
  ],
  sources: ['steam', 'epic', 'hoyoplay'],
  partial: false,
};

// Demo: one idle stretch of 20 to 40 minutes on three demo sessions from the last 30 days. Held in memory only
// (keyed like the saved `idle` key), so the Tracking rules preview has something to show. Only sessions long enough to hold it.
module.exports.idle = (sessions, now = Date.now()) => {
  const MIN = 60_000;
  const from = now - 30 * 24 * H;
  const long = (Array.isArray(sessions) ? sessions : [])
    .filter((s) => s?.demo && s.start >= from && s.start <= now && s.end - s.start >= 50 * MIN)
    .sort((a, b) => b.start - a.start)
    .slice(0, 3);
  const out = {};
  long.forEach((s, i) => {
    const start = s.start + 5 * MIN;
    out[`${s.game}:${s.start}`] = [{ from: start, to: start + (20 + i * 10) * MIN }];
  });
  return out;
};

// SHOT mode only (spec 207): a sample Genshin banner list where the first sample wishlist character starts 14 days after now.
module.exports.banners = (now = Date.now()) => {
  const start = new Date(now); start.setHours(11, 0, 0, 0); start.setDate(start.getDate() + 14);
  return [{ name: 'Sample banner', version: null, start: +start, end: +start + 21 * DAY, featured: [module.exports.WISHLIST[0]], featuredRare: [] }];
};
