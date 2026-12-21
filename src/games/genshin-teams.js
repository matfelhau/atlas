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

// Sesongenes elementer (Imaginarium Theater). Tom til vi har ekte data: da vises ingen sjekk og
// ingenting flagges (aldri oppdiktede data som fakta). Format: { start: 'YYYY-MM-DD', elements: [...] }.
export const THEATER_SEASONS = [];

export const TEAMS = {
  // Stat check (spec 184): the words and the build stat the view reads.
  check: {
    stat: 'er', title: 'Energy check', sub: 'Scanned Energy Recharge against the number you set for each team.', scanned: 'Scanned ER',
    need: 'Energy Recharge {name} needs in this team, in percent',
    note: 'Scanned Energy Recharge is the value on the character screen. Team buffs, food and what happens in a fight are not counted. Atlas does not know what a rotation needs, so you set the number.',
  },
  groups: [
    { title: 'Spiral Abyss', unique: true, slots: [{ key: 'abyssA', title: 'First half' }, { key: 'abyssB', title: 'Second half' }] },
    { title: 'Imaginarium Theater', seasons: THEATER_SEASONS, slots: [{ key: 'theater', title: 'Team' }] },
    { title: 'Overworld', slots: [{ key: 'overworld', title: 'Team' }] },
  ],
  tags: resonanceTags,
};
