export { default as story } from '../data/genshin-story.json';
import genshinRoster from '../../electron/genshin-roster.cjs';
import raw from '../data/genshin-characters.json';
import codexData from './genshin-codex.json';

// Element-navn i dataene -> ikonfil
// Data freshness (spec 195): the in-game screen that refreshes each number.
export const freshness = {
  stamina: 'the map', wallet: 'Wish History', builds: 'a character screen', commissions: 'the Adventurer Handbook',
  pass: 'the Battle Pass screen', bag: 'the inventory', endgame: 'the Spiral Abyss result screen',
};

export const ELEMENTS = [
  ['Pyro', 'Fire'], ['Hydro', 'Water'], ['Anemo', 'Wind'], ['Electro', 'Electric'],
  ['Dendro', 'Grass'], ['Cryo', 'Ice'], ['Geo', 'Rock'],
];
const ICON = Object.fromEntries(ELEMENTS);
export const elementIcon = (e) => (ICON[e] ? `genshin/elements/${ICON[e]}.png` : null);

// Korte navn som i spillmiljøet: "Kamisato Ayaka" -> "Ayaka". Unntak der etternavnet er feil valg.
const SHORT = { 'Raiden Shogun': 'Raiden', 'Yae Miko': 'Yae Miko', 'Hu Tao': 'Hu Tao', 'Kuki Shinobu': 'Shinobu', 'Kujou Sara': 'Sara', 'Lan Yan': 'Lan Yan' };
export const shortName = (n) => SHORT[n] || (n.includes(' ') && n.length > 11 ? n.split(' ').pop() : n);

export const CHARACTERS = genshinRoster(raw);

// Fargetone per element (docs/DESIGN.md), for grafer og karaktersiden.
export const ELEMENT_TONE = { Pyro: '#FF9A72', Hydro: '#75C0FF', Anemo: '#6DE2BB', Electro: '#C4A3FF', Dendro: '#B2D976', Cryo: '#92E4F4', Geo: '#F9C66F' };

export const findCharacter = (id) => CHARACTERS.find((c) => c.id === id) || null;

// Talents, constellations, profil og materialer (src/data/genshin-details.json, ca. 1 MB) lastes
// først når en karakterside åpnes, så resten av appen starter like raskt.
let details = null;
export function loadDetails() {
  details ||= import('../data/genshin-details.json').then(m => m.default).catch(error => {
    details = null;
    throw error;
  });
  return details;
}

// Codex-siden: regioner, fraksjoner, ordliste og OST-lenker (frakoblet JSON).
export const CODEX = codexData;

// Teams-fanen (lagmoduser, resonans, Theater-sesonger) ligger i genshin-teams.js så den kan testes uten JSON-importene.
export { PLAN } from './genshin-plan.js';
export { PULLS } from './genshin-pulls.js';
export { TEAMS, THEATER_SEASONS, resonanceTags, CANOPY } from './genshin-teams.js';
