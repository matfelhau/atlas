// Rene hjelpere for Patch changes (docs/specs/98.md). Valideringen ligger i electron/patchchanges.cjs.
import shared from '../electron/patchchanges.cjs';
import updateday from '../electron/updateday.cjs';
import { versionsFrom } from './versions.js';

const { KINDS, cleanData } = shared;
export const KIND_LABEL = { adjustment: 'Adjustment', fix: 'Fix', optimization: 'Optimization' };
const SHOWN = 4;

// Versjonsnavn, nyeste først, høyst fire: startede versjoner fra spillkonfigen pluss versjonene i filen.
export function versionOptions(game, data, now) {
  const names = versionsFrom(game, now).map((v) => v.name).filter(Boolean);
  const all = [...new Set([...names, ...Object.keys(cleanData(data).versions)])];
  return all.sort((a, b) => updateday.cmp(b, a)).slice(0, SHOWN);
}

// Én versjon fra en allerede renset oppføring. chars: [{ id, name }] fra spillmodulen (valgfritt): ukjente id-er hoppes over og navnet styrer sorteringen.
export function build(entry, owned = [], all = false, chars = null) {
  const empty = { state: 'unknown', rows: [], hidden: 0, source: null };
  if (!entry || entry.checked !== true) return empty;
  const names = chars ? new Map(chars.map((c) => [c.id, c.name])) : null;
  const mine = new Set(owned || []);
  const list = (entry.changes || []).filter((c) => !names || names.has(c.char));
  const source = entry.source || null;
  if (!list.length) return { ...empty, state: 'none', source };
  const nm = (id) => names?.get(id) || id;
  const rank = (k) => KINDS.indexOf(k);
  const sort = (rows) => rows.map((c, i) => ({ c, i })).sort((a, b) => nm(a.c.char).localeCompare(nm(b.c.char)) || rank(a.c.kind) - rank(b.c.kind) || a.i - b.i).map((x) => x.c);
  const mineRows = list.filter((c) => mine.has(c.char));
  if (all) return { state: 'list', rows: sort(list), hidden: 0, source };
  if (!mineRows.length) return { state: 'none-owned', rows: [], hidden: list.length, source };
  return { state: 'list', rows: sort(mineRows), hidden: list.length - mineRows.length, source };
}

// { state: 'unknown' | 'none' | 'none-owned' | 'list', rows: [{ char, kind, text }], hidden, source }
export function changesFor(data, version, owned = [], all = false, chars = null) {
  const entry = cleanData(data).versions[version];
  return build(entry, owned, all, chars);
}
