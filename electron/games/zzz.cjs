// Zenless Zone Zero. Endgame-sykluser fra zenlesscodes.com/endgame (des. 2026).
module.exports = {
  id: 'zzz',
  name: 'Zenless Zone Zero',
  short: 'ZZZ',
  processes: ['ZenlessZoneZero.exe'],
  icon: 'icons/zzz.png',
  art: 'nap-hero.jpg',
  accent: '#FFD47D',
  genre: 'gacha',
  features: ['journal', 'versions', 'goals', 'gear', 'companions'],
  terms: { weapons: 'W-Engines', companions: 'Bangboo' },
  collectionLevelMax: 60,
  tags: ['Story', 'Dailies', 'Shiyu Defense', 'Event', 'Farming', 'Signal Search'],
  // Pulls: valuta, pull-gjenstand og bannertyper (S-rank: hard 90/80, myk start ca. 74/65).
  pulls: { currency: 'Polychrome', item: 'Encrypted Master Tape', rate: 160, ranks: { 5: 'S-Rank', 4: 'A-Rank' }, banners: [
    { id: 'character', name: 'Agent banner', hard: 90, soft: 74, guarantee: true },
    { id: 'weapon', name: 'W-Engine banner', hard: 80, soft: 65, guarantee: true },
  ] },
  // Daily web check-in (spec 129). url stays null until the weekly data check has copied the official address from HoYoLAB.
  passes: [{ id: 'membership', name: 'Inter-Knot Membership' }],
  checkin: { name: 'HoYoLAB daily check-in', url: null, reset: { hour: 0, utcOffset: 8 } },
  stamina: { name: 'Battery Charge', max: 240, minutes: 6 },
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 21, phase2At: '12:00 UTC+1', known: [['3.3', '2026-10-21'], ['3.4', '2026-12-02']] },
  // Nullstilles 04:00 servertid; Europa-serveren er UTC+1 (sommertid er ikke regnet med). Ukentlig nullstilling er mandag.
  // Only the Europe server is confirmed in these files; other servers are added by the weekly data check (spec 194).
  servers: [{ id: 'europe', name: 'Europe', utcOffset: 1 }],
  checklist: {
    reset: { hour: 4, utcOffset: 1 },
    daily: [{ id: 'engagement', label: 'Daily activity (Engagement)' }, { id: 'battery', label: 'Spend Battery' }],
    weekly: [{ id: 'hunt', label: 'Notorious Hunt' }],
  },
  // Weekly limits (spec 141). Every max stays null until it is confirmed from the in-game weekly screens or the official version notes.
  weeklyCaps: [
    { id: 'bounty', name: 'Bounty Commission', max: null },
    { id: 'hollow-zero', name: 'Hollow Zero', max: null },
    { id: 'hunt', name: 'Notorious Hunt (discounted)', max: null, checklist: 'hunt' },
    { id: 'ridu', name: 'Ridu Weekly', max: null },
  ],
  resets: [
    { name: 'Deadly Assault', every: 14, from: '2026-12-18', at: '04:00 UTC+1' },
    { name: 'Shiyu Defense', every: 14, from: '2026-12-25', at: '04:00 UTC+1' },
  ],
};
