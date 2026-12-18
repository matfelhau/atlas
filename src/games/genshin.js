export { default as story } from '../data/genshin-story.json';
import raw from '../data/genshin-characters.json';
import codexData from './genshin-codex.json';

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

// Fargetone per element (docs/DESIGN.md), for grafer og karaktersiden.
export const ELEMENT_TONE = { Pyro: '#FF9A72', Hydro: '#75C0FF', Anemo: '#6DE2BB', Electro: '#C4A3FF', Dendro: '#B2D976', Cryo: '#92E4F4', Geo: '#F9C66F' };

export const findCharacter = (id) => CHARACTERS.find((c) => c.id === id) || null;

// Talents, constellations, profil og materialer (src/data/genshin-details.json, ca. 1 MB) lastes
// først når en karakterside åpnes, så resten av appen starter like raskt.
let details = null;
export const loadDetails = () => (details ||= import('../data/genshin-details.json').then((m) => m.default));

// Codex-siden: regioner, fraksjoner, ordliste og OST-lenker (frakoblet JSON).
export const CODEX = codexData;

// Teams-fanen (lagmoduser, resonans, Theater-sesonger) ligger i genshin-teams.js så den kan testes uten JSON-importene.
export { PLAN } from './genshin-plan.js';
export { PULLS } from './genshin-pulls.js';
export { TEAMS, THEATER_SEASONS, resonanceTags, CANOPY } from './genshin-teams.js';
