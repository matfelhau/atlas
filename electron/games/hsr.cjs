// Honkai: Star Rail. Endgame-sykluser fra gachafans.com/hsr/endgame (des. 2026).
module.exports = {
  id: 'hsr',
  name: 'Honkai: Star Rail',
  short: 'Star Rail',
  processes: ['StarRail.exe'],
  icon: 'icons/hsr.png',
  art: 'hkrpg-hero.jpg',
  accent: '#A6B0F2',
  genre: 'gacha',
  features: ['characters', 'ranks', 'rolls', 'journal', 'versions', 'goals', 'odds', 'mode-runs', 'endgame', 'pair'],
  // Spec 63, D4: keep the fallback label and empty lists until the in-game values are verified.
  modeRuns: {
    label: 'Universe', pathWord: 'Path', paths: [],
    modes: [
      { id: 'simulated', name: 'Simulated Universe', pointsLabel: 'Weekly points', pointsMax: null, levels: [], stages: [] },
      { id: 'divergent', name: 'Divergent Universe', pointsLabel: 'Weekly points', pointsMax: null, levels: [], stages: [] },
    ],
  },
  ranks: { word: 'Eidolon', plural: 'Eidolons', short: 'E', max: 6 },
  // HoYoWiki Relics (slots) https://wiki.hoyolab.com/pc/hsr/aggregate/108
  // Relic Switch and synthesis screens https://www.hoyolab.com/article/39320923
  // https://gamedaily.com/games/honkai-star-rail-version-3-5-special-program-highlights
  // Enhancement screen https://cdn.gameleap.com/images/articles/art_tq0KeaJsaB/art-img_N-dHKuvd6/1x.webp
  // Level 15 on five-star relics https://wiki.hoyolab.com/pc/hsr/entry/880
  gear: {
    piece: 'Relic', pieces: 'Relics', source: 'manual', maxLevel: 15,
    slots: [
      { id: 'head', label: 'Head' }, { id: 'hands', label: 'Hands' },
      { id: 'body', label: 'Body' }, { id: 'feet', label: 'Feet' },
      { id: 'sphere', label: 'Planar Sphere' }, { id: 'rope', label: 'Link Rope' },
    ],
    props: [
      ['hp', 'HP', false], ['atk', 'ATK', false], ['def', 'DEF', false],
      ['hp-percent', 'HP Percentage'], ['atk-percent', 'ATK Percentage'], ['def-percent', 'DEF Percentage'],
      ['spd', 'SPD', false], ['crit-rate', 'CRIT Rate', true, true], ['crit-dmg', 'CRIT DMG', true, true],
      ['effect-hit', 'Effect Hit Rate'], ['effect-res', 'Effect RES'], ['break', 'Break Effect'],
      ['healing', 'Outgoing Healing Boost', true, false, false],
      ['energy', 'Energy Regeneration Rate', true, false, false],
      ...['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary']
        .map(type => [type.toLowerCase() + '-dmg', type + ' DMG Boost', true, false, false]),
    ].map(([id, label, percent = true, crit = false, sub = true]) => ({ id, label, percent, crit, sub })),
    sets: [], steps: null,
  },

  // Echo of War (spec 151). runs, cost, after and bosses stay unknown until the Drift data task fills them from the in-game
  // Interastral Guide and the official HoYoLAB account. Nothing is typed from memory.
  weeklyBosses: { name: 'Echo of War', runs: null, cost: null, after: null, unit: 'power', bosses: [] },
  tags: ['Story', 'Dailies', 'Simulated Universe', 'Event', 'Farming', 'Warps'],
  // Pulls: valuta, pull-gjenstand og bannertyper (5★: hard 90/80, myk start ca. 74/66).
  pulls: { pair: { first: 'character', second: 'weapon' }, currency: 'Stellar Jade', item: 'Star Rail Special Pass', rate: 160, ranks: { 5: '5★', 4: '4★' }, banners: [
    { id: 'character', name: 'Character banner', hard: 90, soft: 74, guarantee: true },
    { id: 'weapon', name: 'Light cone banner', hard: 80, soft: 66, guarantee: true },
  ] },
  // Daily web check-in (spec 129). url stays null until the weekly data check has copied the official address from HoYoLAB.
  passes: [{ id: 'supply-pass', name: 'Express Supply Pass' }],
  checkin: { name: 'HoYoLAB daily check-in', url: null, reset: { hour: 0, utcOffset: 8 } },
  // reserve: max and minutes stay null until the data check fills them from HoYoLAB (spec 140). Add source and date here then.
  stamina: { name: 'Trailblaze Power', max: 300, minutes: 6, reserve: { name: 'Reserved Trailblaze Power', max: null, minutes: null } },
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 21, phase2At: '12:00 UTC+1', known: [['4.7', '2026-11-11'], ['4.8', '2026-12-23']] },
  // Nullstilles 04:00 servertid; Europa-serveren er UTC+1 (sommertid er ikke regnet med). Ukentlig nullstilling er mandag.
  // Only the Europe server is confirmed in these files; other servers are added by the weekly data check (spec 194).
  servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }],
  checklist: {
    reset: { hour: 4, utcOffset: 1 },
    daily: [{ id: 'training', label: 'Daily training' }, { id: 'power', label: 'Spend Trailblaze Power' }],
    weekly: [{ id: 'echo', label: 'Echo of War' }, { id: 'universe', label: 'Simulated Universe' }],
  },
  // Display only. Leave every screen label and maximum unset until verified from captures.
  endgameRead: {
    'Memory of Chaos': { label: null, depth: 'stage', starsMax: null, value: 'stars', scoreLabel: null, cyclesLabel: null },
    'Pure Fiction': { label: null, depth: 'stage', starsMax: null, value: 'score', scoreLabel: null, cyclesLabel: null },
    'Apocalyptic Shadow': { label: null, depth: 'stage', starsMax: null, value: 'score', scoreLabel: null, cyclesLabel: null },
  },
  resets: [
    { name: 'Apocalyptic Shadow', every: 42, from: '2026-12-28', at: '04:00 UTC+1' },
    { name: 'Pure Fiction', every: 42, from: '2027-01-11', at: '04:00 UTC+1' },
    { name: 'Memory of Chaos', every: 42, from: '2027-01-25', at: '04:00 UTC+1' },
  ],
};
