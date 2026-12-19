// Petit Planet (HoYoverse), global lansering 4. des. 2026 kl. 09:00 UTC+8.
// Spillprosessen er PetitPlanet.exe (HoYoPlay-launcheren teller ikke). Ingen 1.1-dato er annonsert,
// så "cycle" står tomt til vi vet hvor lange patchene er; da vises ingen gjettede datoer.
// Bilder fra planet.hoyoverse.com: banner = nøkkelbildet for 1.0 (vinter), ikon = app-ikonet fra lanseringsplakaten.
const { GENERIC_TAGS } = require('../journal.cjs');
module.exports = {
  id: 'petit-planet',
  name: 'Petit Planet',
  short: 'Petit Planet',
  processes: ['PetitPlanet.exe'],
  icon: 'icons/petit-planet.png',
  art: 'petit-planet-hero.jpg',
  accent: '#F7A8C4',
  genre: 'life-sim',
  features: ['journal', 'goals', 'homes', 'cooldowns', 'collections', 'season-board'],
  cooldownsText: { title: 'Garden and crafting', sub: 'Timers that keep running while you are away. Fixed times from what you entered.' },
  cooldowns: [
    { id: 'crops', name: 'Crops', own: true },
    { id: 'workshop', name: 'Workshop', own: true },
    { id: 'visitors', name: 'Visitors', own: true },
  ],
  // Samlingsboken (Omnidex). Navnene på de seks kategoriene kommer fra guider, ikke fra et skjermbilde: GJETT som må
  // bekreftes mot ekte 16:9-skjermbilder før reader settes til true (docs/specs/70.md). Uten reader skrives alle tall inn for hånd.
  collections: {
    source: 'Omnidex',
    window: 'Petit Planet',
    reader: false,
    categories: [
      { id: 'creatures', label: 'Creatures' }, { id: 'plants', label: 'Plants' }, { id: 'cooking', label: 'Cooking' },
      { id: 'furniture', label: 'Furniture' }, { id: 'clothing', label: 'Clothing' }, { id: 'other', label: 'Other' },
    ],
  },
  tags: [...GENERIC_TAGS, 'Decorating'], // Home journal teller tid merket Decorating
  patches: { open: '09:00 UTC+8', known: [['1.0', '2026-12-04']] },
};
