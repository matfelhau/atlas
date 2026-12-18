// Value history and conflicts (idé 77). Delt av main (lagring) og rendereren (src/valueHistory.js). Ren logikk.
// Lagret form (store-nøkkel "valuehist"): { [karakter-id]: [{ at, field, from, to, src, ignored? }] }, eldste først, maks 200 per karakter.
//   src: 'scan' | 'manual' | 'review' | 'restore'. ignored: true når skanneren leste en verdi på et låst felt.
// Verdier er tall, korte tekster (maks 60), lister på opptil 3 tall, eller null (= ukjent). Statistikk og settbonuser føres ikke.
const MAX = 200;
const SRC = ['scan', 'manual', 'review', 'restore'];
const EDITABLE = ['level', 'cons', 'talents'];
const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'];
const FIELDS = ['level', 'ascension', 'cons', 'talents', 'weapon.id', 'weapon.level', 'weapon.refinement', ...SLOTS.map((s) => `relic.${s}`)];

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

// Gjør en verdi om til noe som kan lagres: en artefakt blir en kort tekst. undefined og ukjente former gir undefined (avvises).
function plain(field, v) {
  if (v == null) return null;
  if (String(field).startsWith('relic.') && isObj(v)) {
    const name = typeof v.setName === 'string' && v.setName ? v.setName : 'Artifact';
    return `${name}${Number.isInteger(v.level) ? `, level ${v.level}` : ''}`.slice(0, 60);
  }
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.length <= 60) return v;
  if (Array.isArray(v) && v.length <= 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n))) return [...v];
  return undefined;
}

function cleanEntry(e) {
  if (!isObj(e) || !Number.isFinite(e.at) || e.at <= 0 || !FIELDS.includes(e.field) || !SRC.includes(e.src)) return null;
  const from = plain(e.field, e.from);
  const to = plain(e.field, e.to);
  if (from === undefined || to === undefined) return null;
  return { at: e.at, field: e.field, from, to, src: e.src, ...(e.ignored === true ? { ignored: true } : {}) };
}

// Renser lagret form. Ugyldige oppføringer droppes; maks 200 per karakter (de eldste faller bort).
function read(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [id, list] of Object.entries(raw)) {
    if (!id || id.length > 80 || !Array.isArray(list)) continue;
    const entries = list.map(cleanEntry).filter(Boolean).sort((a, b) => a.at - b.at).slice(-MAX);
    if (entries.length) out[id] = entries;
  }
  return out;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Legger endringer i historikken. changes: [{ field, from, to, ignored? }]. Identiske etterfølgende rader (samme felt, samme
// til-verdi og kilde) føres ikke. Gir samme objekt tilbake når ingenting ble ført.
// demo: true (demo data on and nothing real owned) records nothing, history is only for real characters.
function record(hist, charId, changes, src, at, demo = false) {
  if (demo === true) return hist;
  if (typeof charId !== 'string' || !charId || !SRC.includes(src) || !Number.isFinite(at) || !Array.isArray(changes)) return hist;
  const cur = read(hist);
  const list = [...(cur[charId] || [])];
  let added = false;
  for (const c of changes) {
    const e = cleanEntry({ ...c, at, src });
    if (!e) continue;
    const last = [...list].reverse().find((x) => x.field === e.field);
    if (last && same(last.to, e.to) && last.src === e.src) continue;
    list.push(e);
    added = true;
  }
  if (!added) return hist;
  return read({ ...cur, [charId]: list });
}

// Older records only have updated. Accepting a held read in Review can also
// move updated past the last automatic read.
function readTime(record) {
  const valid = (at) => Number.isFinite(at) && at > 0 ? at : 0;
  return Math.max(valid(record?.lastRead), valid(record?.updated)) || null;
}

// Konflikter for én skannet karakter: du la inn en verdi, skanneren har lest en annen etter det, feltet er ikke låst, og du har ikke
// valgt "Keep mine" for akkurat denne skannede verdien. record: { level, cons, talents, updated, manual: { ..., at, locked?, keep? } }.
function conflicts(record) {
  const m = isObj(record) && isObj(record.manual) ? record.manual : null;
  if (!m || !(readTime(record) > (m.at || 0))) return [];
  const out = [];
  for (const field of EDITABLE) {
    const mine = m[field];
    const scanned = record[field];
    if (mine == null || scanned == null || same(mine, scanned)) continue;
    if (Array.isArray(m.locked) && m.locked.includes(field)) continue;
    if (isObj(m.keep) && m.keep[field] != null && same(m.keep[field], scanned)) continue;
    out.push({ field, mine, scanned });
  }
  return out;
}

module.exports = { MAX, SRC, EDITABLE, FIELDS, plain, read, record, readTime, conflicts };
