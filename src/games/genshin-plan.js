// Genshins oppgraderingsplan: kostnad i resin, domeneukedager og ferdigdato. Planen-fanen (src/pages/Plan.jsx)
// kjenner bare dette grensesnittet via modulfeltet `plan`, og importerer aldri Genshin direkte.
import { stepCost, finishDates, RESIN_PER_DAY } from '../upgrades.js';

export const PLAN = {
  unit: 'resin',
  perDay: RESIN_PER_DAY,
  weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  kinds: [['0', 'Normal attack'], ['1', 'Elemental skill'], ['2', 'Elemental burst'], ['level', 'Level']],
  stepCost,     // (item, details) -> { resin, days }
  finishDates,  // (costs, perDay, from) -> ['YYYY-MM-DD' | null]
};
