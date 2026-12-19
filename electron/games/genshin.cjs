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
  features: ['characters', 'ranks', 'gaps', 'teams', 'plan', 'banners', 'events', 'savings', 'prep', 'journal', 'versions', 'codex', 'records', 'goals', 'endgame', 'achievements', 'odds', 'gear', 'waste', 'realm', 'scanner', 'cooldowns', 'patch-changes', 'story', 'gallery'],
  ranks: { word: 'Constellation', plural: 'Constellations', short: 'C', max: 6 },
  windowTitles: ['Genshin Impact'],
  gallery: { wishReader: false },
  story: { reader: false },
  tags: ['Story', 'Exploration', 'Dailies', 'Abyss', 'Event', 'Farming', 'Wishes'],
  // Pulls: valuta, pull-gjenstand og bannertyper. Pity-tall fra spillets regler (5★: hard 90/80, myk start ca. 74/63).
  pulls: { currency: 'Primogems', item: 'Intertwined Fate', rate: 160, ranks: { 5: '5★', 4: '4★' }, banners: [
    { id: 'character', name: 'Character banner', hard: 90, soft: 74, guarantee: true },
    { id: 'weapon', name: 'Weapon banner', hard: 80, soft: 63, guarantee: true },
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
  stamina: { name: 'Original Resin', max: 200, minutes: 8, checklist: 'resin' },
  // Serenitea Pot: coins per time per trust rank. Bare tall bekreftet i spillet (skjermbilde som fixture) fylles inn; resten er null,
  // og da vises bare det skanneren leste. Taket leses fra skjermen, aldri fra en tabell.
  realm: { ranks: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((r) => [r, { perHour: null }])) },
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 20, phase2At: '18:00 UTC+1', known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
  // Nullstilles 04:00 servertid; Europa-serveren er UTC+1 (sommertid er ikke regnet med). Ukentlig nullstilling er mandag.
  doubleDrops: [],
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
  resets: [
    { name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' },
    { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' },
  ],
};
