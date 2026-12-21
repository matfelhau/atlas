// Genshins oppgraderingsplan: kostnad i resin, domeneukedager og ferdigdato. Planen-fanen (src/pages/Plan.jsx)
// kjenner bare dette grensesnittet via modulfeltet `plan`, og importerer aldri Genshin direkte.
import { bookConversions, stepCost, finishDates, RESIN_PER_DAY } from '../upgrades.js';

export const PLAN = {
  unit: 'resin',
  source: 'domain',     // what the farm days are called in prep texts
  farmItem: 'talent books', // what the farm days are for, used in the prep headline
  openAllDay: 0,        // weekday (0 = Sunday) when every source is open
  farmLabel: 'Book farm days left',
  notCounted: 'mora, weapon and artifact materials, events and exploration',
  perDay: RESIN_PER_DAY,
  weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  kinds: [['0', 'Normal attack'], ['1', 'Elemental skill'], ['2', 'Elemental burst'], ['level', 'Level']],
  levelCaps: [20, 40, 50, 60, 70, 80], // ascension caps, used by Team to next upgrade
  talentGoal: 8,                       // talent level a suggestion aims for
  conversions: bookConversions,
  farmDays: { title: 'Book days', sub: 'When each talent book domain is open, and who needs it.', today: 'Farm today', open: 'Open book days', other: 'Weekly bosses and ley lines are on By source.' },
  stepCost,     // (item, details) -> { resin, days } eller { resin: null, days: null, unknown: true } (ukjent kostnad)
  finishDates,  // (costs, perDay, from) -> ['YYYY-MM-DD' | null]
};
