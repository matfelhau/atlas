// Neverness to Everness (Hotta Studio / Perfect World), global lansering 29. apr. 2026.
// Spillprosessen er HTGame.exe (Unreal Engine); "NTE Launcher" er ikke spillet.
// Patcher kommer på onsdager hver 42. dag siden 1.2; serverne åpner 03:00 UTC etter vedlikehold.
// Kilder (des. 2026): gematsu.com (1.5, 1.6), beebom.com (1.2), playnews.gg (1.4).
// Bilder: banner = Steam library hero (app 4508340), ikon = utsnitt av Steam-coveret.
module.exports = {
  id: 'nte',
  name: 'Neverness to Everness',
  short: 'NTE',
  processes: ['HTGame.exe'],
  icon: 'icons/nte.png',
  art: 'nte-hero.jpg',
  accent: '#E6007E',
  genre: 'gacha',
  features: ['journal', 'versions', 'goals', 'exploration'],
  // Distrikter og tall skrives inn av brukeren. Typene kommer fra ideteksten, ikke fra spillet (spec 71, åpent spørsmål 1).
  exploration: { area: 'District', areas: 'Districts', reader: false, kinds: [{ id: 'chests', label: 'Chests' }, { id: 'landmarks', label: 'Landmarks' }, { id: 'stories', label: 'Side stories' }] },
  patches: { cycle: 42, open: '03:00 UTC+0', known: [['1.2', '2026-07-08'], ['1.3', '2026-08-19'], ['1.4', '2026-09-30'], ['1.5', '2026-11-11'], ['1.6', '2026-12-23']] },
};
