import data from '../data/genshin-endgame.json';
import { cleanCycles } from '../endgame.js';
import { ELEMENTS } from './genshin.js';

// Genshins endgame-moduser og lagplassene deres (samme nøkler som Teams, se genshin-teams.js).
// Modusnavnene er navn i `resets` i electron/games/genshin.cjs. Lineups ligger i src/data/genshin-endgame.json
// og legges inn av ukerutinen fra offisielle kilder (docs/ROUTINES.md, del 2).
const MODES = [
  { name: 'Spiral Abyss', halves: [{ slot: 'abyssA', title: 'First half' }, { slot: 'abyssB', title: 'Second half' }] },
  { name: 'Imaginarium Theater', halves: [{ slot: 'theater', title: 'Team' }] },
];

export const ENDGAME = { modes: MODES, cycles: cleanCycles(data.cycles, MODES, ELEMENTS.map(([name]) => name)) };
