import data from '../data/genshin-bosses.json';
import { cleanBosses } from '../bosses.js';
import { ELEMENTS } from './genshin.js';

// Genshin's boss kinds and the boss file (src/data/genshin-bosses.json: world bosses and element advice, official sources only).
// Weekly bosses come from the details file (allBosses in src/weeklyBosses.js). See docs/ROUTINES.md section 2.
export const BOSSES = {
  kinds: [{ id: 'weekly', label: 'Weekly bosses' }, { id: 'world', label: 'World bosses' }],
  list: cleanBosses(data.bosses, ELEMENTS.map(([name]) => name)),
};
