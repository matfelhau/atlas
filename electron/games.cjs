// Ett register for alle spill. Nye spill legges til her; "features" styrer hvilke faner spillet får.
module.exports = [
  {
    id: 'genshin',
    name: 'Genshin Impact',
    processes: ['GenshinImpact.exe', 'YuanShen.exe'],
    // "icon" er spillets offisielle app-ikon (rail og innstillinger); "art" er banneret.
    icon: 'icons/genshin.png',
    art: 'genshin/banner.webp',
    // Bilder uten tekst kan fylle hele kortet; "focus" er hvor i bildet ansiktet er.
    focus: '42% 22%',
    accent: '#7FE0D0',
    features: ['characters'],
  },
  {
    id: 'hsr',
    name: 'Honkai: Star Rail',
    processes: ['StarRail.exe'],
    icon: 'icons/hsr.png',
    art: 'hkrpg-hero.jpg',
    accent: '#A6B0F2',
    features: [],
  },
  {
    id: 'zzz',
    name: 'Zenless Zone Zero',
    processes: ['ZenlessZoneZero.exe'],
    icon: 'icons/zzz.png',
    art: 'nap-hero.jpg',
    accent: '#FFD47D',
    features: [],
  },
];
