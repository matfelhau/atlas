// Genshin Impact. Feltene er beskrevet i ./index.cjs.
module.exports = {
  id: 'genshin',
  name: 'Genshin Impact',
  short: 'Genshin',
  processes: ['GenshinImpact.exe', 'YuanShen.exe'],
  icon: 'icons/genshin.png',
  art: 'genshin/banner.webp',
  focus: '42% 22%',
  accent: '#7FE0D0',
  genre: 'gacha',
  // Feature 'bag' (idea 99) is built but stays off until Mathias has supplied real inventory screenshots and the regions are checked (docs/specs/99.md, open question 2).
  achievements: { reader: false }, // Leave minReward unset pending confirmation (spec 102).
  features: ['characters', 'ranks', 'gaps', 'teams', 'plan', 'banners', 'events', 'savings', 'prep', 'journal', 'versions', 'codex', 'records', 'goals', 'endgame', 'achievements', 'odds', 'gear', 'rolls', 'waste', 'realm', 'scanner', 'cooldowns', 'patch-changes', 'story', 'gallery', 'pair'],
  gear: {
    piece: 'Artifact', pieces: 'Artifacts', source: 'builds', maxLevel: 20,
    slots: [
      { id: 'flower', label: 'Flower' },
      { id: 'plume', label: 'Plume' },
      { id: 'sands', label: 'Sands' },
      { id: 'goblet', label: 'Goblet' },
      { id: 'circlet', label: 'Circlet' },
    ],
    props: [
      { id: 'FIGHT_PROP_HP', label: 'HP', percent: false, crit: false, sub: true },
      { id: 'FIGHT_PROP_HP_PERCENT', label: 'HP', percent: true, crit: false, sub: true },
      { id: 'FIGHT_PROP_ATTACK', label: 'ATK', percent: false, crit: false, sub: true },
      { id: 'FIGHT_PROP_ATTACK_PERCENT', label: 'ATK', percent: true, crit: false, sub: true },
      { id: 'FIGHT_PROP_DEFENSE', label: 'DEF', percent: false, crit: false, sub: true },
      { id: 'FIGHT_PROP_DEFENSE_PERCENT', label: 'DEF', percent: true, crit: false, sub: true },
      { id: 'FIGHT_PROP_CRITICAL', label: 'CRIT Rate', percent: true, crit: true, sub: true },
      { id: 'FIGHT_PROP_CRITICAL_HURT', label: 'CRIT DMG', percent: true, crit: true, sub: true },
      { id: 'FIGHT_PROP_CHARGE_EFFICIENCY', label: 'ER', percent: true, crit: false, sub: true },
      { id: 'FIGHT_PROP_ELEMENT_MASTERY', label: 'EM', percent: false, crit: false, sub: true },
      { id: 'FIGHT_PROP_HEAL_ADD', label: 'Healing', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_PHYSICAL_ADD_HURT', label: 'Physical DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_FIRE_ADD_HURT', label: 'Pyro DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_ELEC_ADD_HURT', label: 'Electro DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_WATER_ADD_HURT', label: 'Hydro DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_WIND_ADD_HURT', label: 'Anemo DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_ICE_ADD_HURT', label: 'Cryo DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_ROCK_ADD_HURT', label: 'Geo DMG', percent: true, crit: false, sub: false },
      { id: 'FIGHT_PROP_GRASS_ADD_HURT', label: 'Dendro DMG', percent: true, crit: false, sub: false },
    ],
    sets: [],
    steps: null,
  },
  ranks: { word: 'Constellation', plural: 'Constellations', short: 'C', max: 6 },
  // Weekly bosses (#117, #151): values from before the config existed. The boss list comes from the details file.
  weeklyBosses: { name: 'Weekly bosses', runs: 3, cost: 30, after: 60, unit: 'resin', bosses: null },
  windowTitles: ['Genshin Impact'],
  gallery: { wishReader: false },
  story: { reader: false },
  tags: ['Story', 'Exploration', 'Dailies', 'Abyss', 'Event', 'Farming', 'Wishes'],
  // Pulls: valuta, pull-gjenstand og bannertyper. Pity-tall fra spillets regler (5★: hard 90/80, myk start ca. 74/63).
  // Banner plan (spec 173): path.max (Fate Points at which the next 5★ weapon is the chosen one) and every carry value are
  // null until the data task "Genshin wish rules" reads them from the in-game Wish details page and the official account.
  // Nothing here is typed from memory.
  pulls: { currency: 'Primogems', item: 'Intertwined Fate', rate: 160, ranks: { 5: '5★', 4: '4★' }, pair: { first: 'character', second: 'weapon' }, radiance: { name: 'Capturing Radiance', banner: 'character' }, banners: [
    { id: 'character', name: 'Character banner', hard: 90, soft: 74, guarantee: true, carry: { pity: null, guarantee: null, path: null } },
    { id: 'weapon', name: 'Weapon banner', hard: 80, soft: 63, guarantee: true, path: { name: 'Epitomized Path', points: 'Fate Points', max: null }, carry: { pity: null, guarantee: null, path: null } },
  ] },
  // Savings: fast inntektsmodell (anslag, ikke lest fra spillet). Beløp er per dag eller per kreditert dag i måneden
  // (on = dager i måneden). Abyss/Theater forutsetter full clear, Welkin er valgfritt (innstilling i fanen).
  // Ekstra inntekt (events, oppdrag) legger brukeren inn selv i fanen.
  savings: { income: [
    { id: 'daily', name: 'Daily commissions', amount: 60, unit: 'currency', per: 'day' },
    { id: 'welkin', name: 'Blessing of the Welkin Moon', amount: 90, unit: 'currency', per: 'day', toggle: 'welkin' },
    { id: 'abyss', name: 'Spiral Abyss', amount: 600, unit: 'currency', per: 'month', on: [1, 16] },
    { id: 'theater', name: 'Imaginarium Theater', amount: 800, unit: 'currency', per: 'month', on: [1] },
    { id: 'shop', name: 'Shop fates', amount: 5, unit: 'pull', per: 'month', on: [1] },
  ] },
  // Spending: forslag til kjøp (bare navn og type, aldri pris; brukeren skriver inn beløpet selv).
  spending: { presets: [
    { id: 'welkin', type: 'pass', name: 'Blessing of the Welkin Moon' },
    { id: 'battle-pass', type: 'battle-pass', name: 'Gnostic Hymn' },
    { id: 'crystals', type: 'top-up', name: 'Genesis Crystals' },
  ] },
  // Daily web check-in (spec 129). url stays null until the weekly data check has copied the official address from HoYoLAB.
  passes: [{ id: 'welkin', name: 'Blessing of the Welkin Moon' }],
  checkin: { name: 'HoYoLAB daily check-in', url: null, reset: { hour: 0, utcOffset: 8 } },
  // Daily screens (idea 101): name = UI word, label = text that must be on screen, check = id of the daily checklist item a full read ticks.
  // reader: false keeps the screen reader off until Mathias has supplied real screenshots and the regions are checked (docs/specs/101.md, open question 1).
  daily: { reader: false, commissions: { name: 'Daily commissions', label: 'Commission', check: 'commissions' }, pass: { name: 'Battle Pass', label: 'Battle Pass' } },
  // Idé 136: monthly shop and claim deadlines. Empty until the weekly data check has confirmed the reset time in the game
  // (candidate: { id: 'shop', name: "Paimon's Bargains", kind: 'shop', monthly: 1, at: '04:00 UTC+1' }, docs/specs/136.md).
  expiring: [],
  stamina: { name: 'Original Resin', max: 200, minutes: 8, checklist: 'resin' },
  // Serenitea Pot: coins per time per trust rank. Bare tall bekreftet i spillet (skjermbilde som fixture) fylles inn; resten er null,
  // og da vises bare det skanneren leste. Taket leses fra skjermen, aldri fra en tabell.
  realm: { ranks: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => [r, { perHour: null }])) },
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 20, phase2At: '18:00 UTC+1', known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
  // Nullstilles 04:00 servertid; Europa-serveren er UTC+1 (sommertid er ikke regnet med). Ukentlig nullstilling er mandag.
  doubleDrops: [],
  // Only the Europe server is confirmed in these files; other servers are added by the weekly data check (spec 194).
  servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }],
  checklist: {
    reset: { hour: 4, utcOffset: 1 },
    daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }],
    weekly: [{ id: 'bosses', label: 'Weekly bosses' }, { id: 'bounties', label: 'Reputation bounties' }],
  },
  // Cooldowns (Play › Today): hours = lengdene brukeren kan starte. Må bekreftes i spillet før merge (docs/specs/126.md, Open questions).
  cooldowns: [
    { id: 'expeditions', name: 'Expeditions', hours: [4, 8, 12, 20] },
    { id: 'transformer', name: 'Parametric Transformer', hours: [166] },
    { id: 'bounties', name: 'Reputation bounties', checklist: 'bounties' },
  ],
  // Endgame result reader (idea 100): what the result summary of each mode must show. `label` is the text that must be on screen,
  // `depth` is 'floor-chamber' ("12-3") or 'act' ("Act 8"), `starsMax` is the star total or null when stars are not read,
  // `slots` are the team slots (src/games/genshin-endgame.js) copied from Teams when a read is saved. The wording must be
  // checked on real screenshots before the reader is switched on (docs/specs/100.md, Open questions).
  firstClearSlots: ['abyssA', 'abyssB', 'theater', 'overworld'],
  endgameRead: {
    'Spiral Abyss': { label: 'Deepest Descent', depth: 'floor-chamber', starsMax: 36, slots: ['abyssA', 'abyssB'] },
    'Imaginarium Theater': { label: 'Imaginarium Theater', depth: 'act', starsMax: null, slots: ['theater'] },
  },
  resets: [
    { name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' },
    { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' },
  ],
};
