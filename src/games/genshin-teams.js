// Genshin-spesifikk data for Teams-fanen, eksponert som `teams` i spillmodulen (src/games/index.js).
// Teams-fanen: spillets lagmoduser, resonansregler og Imaginarium Theater-sesonger (lest av src/pages/Teams.jsx).
//   groups[]  { title, unique?, seasons?, slots: [{ key, title }] }. unique: samme figur kan ikke stå i to plasser i gruppen.
//             seasons: sesonger { start, elements } som begrenser hvilke elementer som er lov (nyeste med start før nå gjelder).
//   tags(elements)  korte merkelapper for et lag (resonans), vist under laget.
export const CANOPY = 'Protective Canopy';

// Elementresonans: to eller flere av samme element gir resonans (to par gir to). Fire ulike elementer gir
// Protective Canopy. Ukjent element (Traveler uten valgt element) teller ikke.
export function resonanceTags(elements) {
  const list = (elements || []).filter((e) => typeof e === 'string' && e);
  const count = {};
  for (const e of list) count[e] = (count[e] || 0) + 1;
  const out = Object.keys(count).filter((e) => count[e] >= 2).map((e) => `${e} resonance`);
  if (list.length === 4 && Object.keys(count).length === 4) out.push(CANOPY);
  return out;
}

// PLASSHOLDER: sesongene er et beste gjett, ikke hentet fra spillet. Rett dem når kjente data finnes.
export const THEATER_SEASONS = [
  { start: '2026-11-01', elements: ['Anemo', 'Geo', 'Dendro'] },
  { start: '2026-12-01', elements: ['Pyro', 'Hydro', 'Electro'] },
];

export const TEAMS = {
  groups: [
    { title: 'Spiral Abyss', unique: true, slots: [{ key: 'abyssA', title: 'First half' }, { key: 'abyssB', title: 'Second half' }] },
    { title: 'Imaginarium Theater', seasons: THEATER_SEASONS, slots: [{ key: 'theater', title: 'Team' }] },
    { title: 'Overworld', slots: [{ key: 'overworld', title: 'Team' }] },
  ],
  tags: resonanceTags,
};
