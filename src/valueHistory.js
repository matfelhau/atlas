import shared from '../electron/valuehist.cjs';
import { dayLabel } from './inbox.js';

// Rene hjelpere for historikk og konflikter (docs/specs/77.md). Testes i test/value-history.test.mjs.
export const { read, conflicts, EDITABLE } = shared;

const LABEL = { level: 'Level', ascension: 'Ascension', cons: 'Constellation', talents: 'Talents', 'weapon.id': 'Weapon', 'weapon.level': 'Weapon level', 'weapon.refinement': 'Refinement' };
const SLOT = { flower: 'Flower', plume: 'Plume', sands: 'Sands', goblet: 'Goblet', circlet: 'Circlet' };
export const fieldLabel = (f) => LABEL[f] || (String(f).startsWith('relic.') ? SLOT[String(f).slice(6)] || 'Artifact' : String(f));
export const SOURCE = { scan: 'Scanner', manual: 'You', review: 'Review', restore: 'Restore' };
export const EMPTY_TEXT = 'No changes recorded yet. Changes are recorded from now on.';
export const NO_RESTORE = 'Read from the game, cannot be restored';

// En verdi som tekst. Ukjent er "Unknown". weapons: { id: { name } } for våpennavn.
export function valueText(field, v, weapons) {
  if (v === null || v === undefined) return 'Unknown';
  if (Array.isArray(v)) return v.join(' / ');
  if (field === 'cons') return `C${v}`;
  if (field === 'weapon.id') return weapons?.[v]?.name || 'Unknown weapon';
  return String(v);
}

// Historikken for én karakter som dagsgrupper, nyeste først: [{ label, rows: [{ at, field, label, from, to, src, canRestore, ignored }] }].
// canRestore: bare level, cons og talents, og bare når det finnes en tidligere verdi.
export function rows(hist, charId, now = Date.now()) {
  const list = [...(read(hist)[charId] || [])].reverse();
  const groups = [];
  for (const e of list) {
    const label = dayLabel(e.at, now);
    let g = groups[groups.length - 1];
    if (!g || g.label !== label) groups.push((g = { label, rows: [] }));
    g.rows.push({ at: e.at, field: e.field, label: fieldLabel(e.field), from: e.from, to: e.to, src: e.src, canRestore: EDITABLE.includes(e.field) && e.from !== null, ignored: e.ignored === true });
  }
  return groups;
}

// Verdiene setManual får ved Restore, eller null når raden ikke kan gjenopprettes (våpen, artefakter, ukjent tidligere verdi).
export const restoreValues = (entry) => (entry && EDITABLE.includes(entry.field) && entry.from !== null && entry.from !== undefined ? { [entry.field]: entry.from } : null);

// Alle åpne konflikter: [{ char, field, mine, scanned }].
export const allConflicts = (manuals) => Object.entries(manuals && typeof manuals === 'object' ? manuals : {}).flatMap(([char, rec]) => conflicts(rec).map((c) => ({ char, ...c })));

// Hvilke felt som kan låses nå (de du har lagt inn): [{ field, value, locked }].
export const lockable = (rec) => EDITABLE.filter((f) => rec?.manual?.[f] != null).map((f) => ({ field: f, value: rec.manual[f], locked: Array.isArray(rec.manual.locked) && rec.manual.locked.includes(f) }));

export const conflictText = (c) => `Scanner read ${valueText(c.field, c.scanned)}, you set ${valueText(c.field, c.mine)}`;
