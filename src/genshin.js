import raw from './data/genshin-characters.json';

// Element-navn i dataene -> ikonfil
export const ELEMENTS = [
  ['Pyro', 'Fire'], ['Hydro', 'Water'], ['Anemo', 'Wind'], ['Electro', 'Electric'],
  ['Dendro', 'Grass'], ['Cryo', 'Ice'], ['Geo', 'Rock'],
];
const ICON = Object.fromEntries(ELEMENTS);
export const elementIcon = (e) => (ICON[e] ? `genshin/elements/${ICON[e]}.png` : null);

// Korte navn som i spillmiljøet: "Kamisato Ayaka" -> "Ayaka". Unntak der etternavnet er feil valg.
const SHORT = { 'Raiden Shogun': 'Raiden', 'Yae Miko': 'Yae Miko', 'Hu Tao': 'Hu Tao', 'Kuki Shinobu': 'Shinobu', 'Kujou Sara': 'Sara', 'Lan Yan': 'Lan Yan' };
export const shortName = (n) => SHORT[n] || (n.includes(' ') && n.length > 11 ? n.split(' ').pop() : n);

// Reisende finnes i 14 varianter i dataene; vis dem som ett kort.
const traveler = raw.find((c) => c.id === 'lumine-anemo');
export const CHARACTERS = [
  ...(traveler ? [{ ...traveler, id: 'traveler', name: 'Traveler', element: null }] : []),
  ...raw.filter((c) => !c.name.includes('(')),
].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
