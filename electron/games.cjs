// Ett register for alle spill. Nye spill legges til her; "features" styrer hvilke faner spillet får.
// "patches": kjente versjonsdatoer (lokal dato) og hvor mange dager det pleier å gå mellom dem.
// Kalenderen viser de kjente og regner ut de neste som forventede. Legg til nye datoer når de annonseres.
// "open": når serverne er oppe igjen etter vedlikehold (fase 1-bannere starter da).
// "phase2"/"phase2At": dager etter patch og klokkeslett for bannerfase 2 (Europa-serveren, UTC+1).
// "resets": endgame-modus som nullstilles på faste datoer (Europa-serveren, 04:00 UTC+1).
//   monthly: dag i måneden. every + from: antall dager mellom hver, regnet fra en kjent nullstilling.
//   Kilder (des. 2026): HSR-sykluser fra gachafans.com/hsr/endgame, ZZZ fra zenlesscodes.com/endgame.
module.exports = [
  {
    id: 'genshin',
    name: 'Genshin Impact',
    short: 'Genshin',
    processes: ['GenshinImpact.exe', 'YuanShen.exe'],
    // "icon" er spillets offisielle app-ikon (rail og innstillinger); "art" er banneret.
    icon: 'icons/genshin.png',
    art: 'genshin/banner.webp',
    // Bilder uten tekst kan fylle hele kortet; "focus" er hvor i bildet ansiktet er.
    focus: '42% 22%',
    accent: '#7FE0D0',
    features: ['characters', 'banners'],
    patches: { cycle: 42, open: '11:00 UTC+8', phase2: 20, phase2At: '18:00 UTC+1', known: [['7.0', '2026-08-12'], ['7.1', '2026-09-23'], ['7.2', '2026-11-04'], ['7.3', '2026-12-16']] },
    resets: [
      { name: 'Spiral Abyss', monthly: 16, at: '04:00 UTC+1' },
      { name: 'Imaginarium Theater', monthly: 1, at: '04:00 UTC+1' },
    ],
  },
  {
    id: 'hsr',
    name: 'Honkai: Star Rail',
    short: 'Star Rail',
    processes: ['StarRail.exe'],
    icon: 'icons/hsr.png',
    art: 'hkrpg-hero.jpg',
    accent: '#A6B0F2',
    features: [],
    patches: { cycle: 42, open: '11:00 UTC+8', phase2: 21, phase2At: '12:00 UTC+1', known: [['4.7', '2026-11-11'], ['4.8', '2026-12-23']] },
    resets: [
      { name: 'Apocalyptic Shadow', every: 42, from: '2026-12-28', at: '04:00 UTC+1' },
      { name: 'Pure Fiction', every: 42, from: '2027-01-11', at: '04:00 UTC+1' },
      { name: 'Memory of Chaos', every: 42, from: '2027-01-25', at: '04:00 UTC+1' },
    ],
  },
  {
    id: 'zzz',
    name: 'Zenless Zone Zero',
    short: 'ZZZ',
    processes: ['ZenlessZoneZero.exe'],
    icon: 'icons/zzz.png',
    art: 'nap-hero.jpg',
    accent: '#FFD47D',
    features: [],
    patches: { cycle: 42, open: '11:00 UTC+8', phase2: 21, phase2At: '12:00 UTC+1', known: [['3.3', '2026-10-21'], ['3.4', '2026-12-02']] },
    resets: [
      { name: 'Deadly Assault', every: 14, from: '2026-12-18', at: '04:00 UTC+1' },
      { name: 'Shiyu Defense', every: 14, from: '2026-12-25', at: '04:00 UTC+1' },
    ],
  },
];
