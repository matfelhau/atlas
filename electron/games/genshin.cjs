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
  features: ['characters', 'teams', 'plan', 'banners', 'journal'],
  tags: ['Story', 'Exploration', 'Dailies', 'Abyss', 'Event', 'Farming', 'Wishes'],
  // Pulls: valuta, pull-gjenstand og bannertyper. Pity-tall fra spillets regler (5★: hard 90/80, myk start ca. 74/63).
  pulls: { currency: 'Primogems', item: 'Intertwined Fate', rate: 160, banners: [
    { id: 'character', name: 'Character banner', hard: 90, soft: 74, guarantee: true },
    { id: 'weapon', name: 'Weapon banner', hard: 80, soft: 63, guarantee: true },
  ] },
  stamina: { name: 'Original Resin', max: 200, minutes: 8 },
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 20, phase2At: '18:00 UTC+1', known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
  // Nullstilles 04:00 servertid; Europa-serveren er UTC+1 (sommertid er ikke regnet med). Ukentlig nullstilling er mandag.
  checklist: {
    reset: { hour: 4, utcOffset: 1 },
    daily: [{ id: 'commissions', label: 'Daily commissions' }, { id: 'resin', label: 'Spend resin' }],
    weekly: [{ id: 'bosses', label: 'Weekly bosses' }, { id: 'bounties', label: 'Reputation bounties' }],
  },
  resets: [
    { name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' },
    { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' },
  ],
};
