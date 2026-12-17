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
  features: ['characters', 'teams', 'banners'],
  patches: { cycle: 42, open: '11:00 UTC+8', phase2: 20, phase2At: '18:00 UTC+1', known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
  // Imaginarium Theater: elementene som gjelder fra og med start (nullstilles den 1. hver måned).
  // PLASSHOLDER: sesongene under er et beste gjett, ikke hentet fra spillet. Rett dem når kjente data finnes.
  theater: [
    { start: '2026-11-01', elements: ['Anemo', 'Geo', 'Dendro'] },
    { start: '2026-12-01', elements: ['Pyro', 'Hydro', 'Electro'] },
  ],
  resets: [
    { name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' },
    { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' },
  ],
};
