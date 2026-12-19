import { uiDate } from './labels.js';
import { dayLabel } from './inbox.js';
import { read } from './scannerHealth.js';
import { STALE_DAYS, scanTime, staleScan } from './roster.js';

// Rene hjelpere for Scanner › Activity (docs/specs/73.md): skannerloggen gruppert per dag, og karakterer som ikke er lest på en stund.
// Testes i test/scan-feed.test.mjs.
export { STALE_DAYS };

// Filter: [id, etikett]. Changed tar med rettelser. Unsure er lesinger skanneren var usikker på (chip "Check").
export const FILTERS = [['all', 'All'], ['changed', 'Changed'], ['unsure', 'Unsure'], ['failed', 'Failed']];
// Statuschips med de eksisterende variantene: chip up, vanlig chip, chip down, chip strong.
export const STATUS = {
  saved: { label: 'Saved', chip: 'chip up' },
  unchanged: { label: 'No change', chip: 'chip' },
  unsure: { label: 'Check', chip: 'chip down' },
  failed: { label: 'Failed', chip: 'chip down' },
  corrected: { label: 'Corrected', chip: 'chip strong' },
};
const KEEP = { all: () => true, changed: (e) => e.status === 'saved' || e.status === 'corrected', unsure: (e) => e.status === 'unsure', failed: (e) => e.status === 'failed' };

const hourKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`; };

// Loggen som dagsgrupper, nyeste først: [{ label, rows: [{ at, char, screen, status, changed, count }] }].
// "Uendret" på samme karakter og skjerm i samme time blir én rad med count (bare når det er flere enn én).
// En annen lesing av samme karakter og skjerm imellom bryter rekken, så rekkefølgen i loggen holder.
export function feed(log, { filter = 'all', now = Date.now() } = {}) {
  const keep = KEEP[filter] || KEEP.all;
  const groups = [];
  const merged = new Map();
  for (const e of read(log, now).entries) {
    if (!keep(e)) continue;
    const label = dayLabel(e.at, now);
    let g = groups[groups.length - 1];
    if (!g || g.label !== label) groups.push((g = { label, rows: [] }));
    if (e.status === 'unchanged') {
      const k = `${e.char}|${e.screen}|${hourKey(e.at)}`;
      const row = merged.get(k);
      if (row) { row.count += 1; continue; }
      const fresh = { at: e.at, char: e.char, screen: e.screen, status: e.status, changed: 0, count: 1 };
      merged.set(k, fresh);
      g.rows.push(fresh);
      continue;
    }
    merged.delete(`${e.char}|${e.screen}|${hourKey(e.at)}`);
    g.rows.push({ at: e.at, char: e.char, screen: e.screen, status: e.status, changed: e.changed, count: 1 });
  }
  return groups;
}

// Etiketten for en leser. scan: mod.scan ({ screens }); en leser uten etikett vises som "Unknown screen".
export const screenName = (screen, scan) => scan?.screens?.[screen] || 'Unknown screen';
export const clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
export const changedText = (n) => `${n} ${n === 1 ? 'value' : 'values'} changed`;
// Tekst på høyre side av en rad.
export const rowText = (r) => (r.count > 1 ? `Read ${r.count} times, no change` : r.changed > 0 ? changedText(r.changed) : '');

// Eide karakterer som ikke er lest på 14 dager (eller aldri): [{ id, name, last }], eldste først, aldri lest sist.
// builds er nøklet på spillets id (enka), details.characters[id].enka gir koblingen. Uten kobling hoppes karakteren over.
export function staleChars(owned, builds, details, now, days = STALE_DAYS, name = (id) => id) {
  const out = [];
  for (const id of Array.isArray(owned) ? owned : []) {
    const enka = details?.characters?.[id]?.enka;
    if (enka == null) continue;
    const last = scanTime(builds?.[enka]);
    if (last !== null && !staleScan(last, now, days)) continue;
    out.push({ id, name: name(id), last });
  }
  return out.sort((a, b) => (a.last === null) - (b.last === null) || (a.last ?? 0) - (b.last ?? 0));
}

export const staleText = (c) => (c.last === null ? 'Never read' : `Last read ${uiDate(c.last, { day: 'numeric', month: 'short' })}`);
