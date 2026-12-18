// Hall of fame-statistikk for Genshin: hvilke tall som rangeres, og hvordan de leses fra en build.
// Delt kode (src/records.js, Hall of fame-sidene) kjenner bare dette grensesnittet via modulfeltet `records`.
// stats: [{ key, label, unit, value(build) -> tall | null, piece?(relic) -> tall }]. unit: '' eller '%'.
import { buildCritValue } from '../roster.js';
import { critValue } from '../character.js';

const stat = (key) => (b) => (Number.isFinite(b?.stats?.[key]) ? b.stats[key] : null);

export const RECORDS = {
  // Crit value teller bare når builden har artefakter (en skannet karakter uten deler har ingen verdi).
  stats: [
    { key: 'cv', label: 'Crit value', unit: '', digits: 1, value: (b) => (b?.relics?.length ? buildCritValue(b) : null), piece: critValue, pieceLabel: 'Best single piece' },
    { key: 'atk', label: 'ATK', unit: '', digits: 0, value: stat('atk') },
    { key: 'hp', label: 'HP', unit: '', digits: 0, value: stat('hp') },
    { key: 'def', label: 'DEF', unit: '', digits: 0, value: stat('def') },
    { key: 'em', label: 'EM', unit: '', digits: 0, value: stat('em') },
    { key: 'er', label: 'ER', unit: '%', digits: 1, value: stat('er') },
  ],
};
