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
  features: ['characters', 'ranks', 'journal', 'versions', 'goals', 'odds', 'mode-runs'],
  // Spec 63, D4: keep the fallback label and empty lists until the in-game values are verified.
  modeRuns: {
    label: 'Universe', pathWord: 'Path', paths: [],
    modes: [
      { id: 'simulated', name: 'Simulated Universe', pointsLabel: 'Weekly points', pointsMax: null, levels: [], stages: [] },
      { id: 'divergent', name: 'Divergent Universe', pointsLabel: 'Weekly points', pointsMax: null, levels: [], stages: [] },
    ],
  },
  ranks: { word: 'Eidolon', plural: 'Eidolons', short: 'E', max: 6 },
  tags: ['Story', 'Dailies', 'Simulated Universe', 'Event', 'Farming', 'Warps'],
  // Pulls: valuta, pull-gjenstand og bannertyper (5★: hard 90/80, myk start ca. 74/66).
  pulls: { currency: 'Stellar Jade', item: 'Star Rail Special Pass', rate: 160, ranks: { 5: '5★', 4: '4★' }, banners: [
    { id: 'character', name: 'Character banner', hard: 90, soft: 74, guarantee: true },
    { id: 'weapon', name: 'Light cone banner', hard: 80, soft: 66, guarantee: true },
  ] },
  // Daily web check-in (spec 129). url stays null until the weekly data check has copied the official address from HoYoLAB.
  passes: [{ id: 'supply-pass', name: 'Express Supply Pass' }],
  checkin: { name: 'HoYoLAB daily check-in', url: null, reset: { hour: 0, utcOffset: 8 } },
  stamina: { name: 'Trailblaze Power', max: 300, minutes: 6 },
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 21, phase2At: '12:00 UTC+1', known: [['4.7', '2026-11-11'], ['4.8', '2026-12-23']] },
  // Nullstilles 04:00 servertid; Europa-serveren er UTC+1 (sommertid er ikke regnet med). Ukentlig nullstilling er mandag.
  checklist: {
    reset: { hour: 4, utcOffset: 1 },
    daily: [{ id: 'training', label: 'Daily training' }, { id: 'power', label: 'Spend Trailblaze Power' }],
    weekly: [{ id: 'echo', label: 'Echo of War' }, { id: 'universe', label: 'Simulated Universe' }],
  },
  resets: [
    { name: 'Apocalyptic Shadow', every: 42, from: '2026-12-28', at: '04:00 UTC+1' },
    { name: 'Pure Fiction', every: 42, from: '2027-01-11', at: '04:00 UTC+1' },
    { name: 'Memory of Chaos', every: 42, from: '2027-01-25', at: '04:00 UTC+1' },
  ],
};
