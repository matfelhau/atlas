// Delt tekstlag for skjermskanneren: tolking av OCR-tekst uten kunnskap om ett bestemt spill. Alt som hører til ett spill
// (ord, regioner, skjermer) ligger i en layout-modul i electron/scan/. Bare tekst inn, data ut, så alt kan testes uten spillet.
// Skanneren leser aldri minnet eller nettverket.

// "Raiden  Shogun!" -> "raidenshogun"
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');

function distance(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

// Ligner teksten på navnet? OCR bytter ofte en bokstav eller to (l/I, 0/O), så små avvik godtas.
function similar(text, name) {
  const a = norm(text);
  const b = norm(name);
  if (!a || !b) return false;
  if (a === b) return true;
  if (b.length < 5) return false;
  return distance(a, b) <= Math.floor(b.length / 6);
}

// Finn det første av navnene som står på en egen linje (eller som starten av en linje).
function findName(lines, names) {
  let best = null;
  for (const line of lines) {
    const l = norm(line);
    if (!l) continue;
    for (const n of names) {
      const k = norm(n.name);
      if (k.length < 3) continue;
      const hit = l === k || l.startsWith(k) || similar(line, n.name);
      if (hit && (!best || k.length > norm(best.name).length)) best = n;
    }
    if (best) return best;
  }
  return null;
}

const num = (s) => {
  const m = /-?\d[\d,.]*/.exec(String(s || '').replace(/(\d)[\s'](\d{3})/g, '$1$2'));
  if (!m) return null;
  const v = parseFloat(m[0].replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
};


// OCR leser ofte "11" som "n" og "1" som "l" eller "I" i tall ("n9" = 119).
function fixDigits(token) {
  const t = String(token || '');
  if (!/\d/.test(t)) return t;
  return t.replace(/n/g, '11').replace(/[lI|]/g, '1').replace(/[Oo]/g, '0');
}

// Finnes navnet i teksten? Godtar starten av et langt navn som er brutt over flere linjer
// ("Mualani, Going All" / "Out!") og små OCR-feil.
function lineHas(lines, name) {
  const k = norm(name);
  if (k.length < 3) return false;
  return lines.some((line) => {
    const l = norm(line);
    if (l.length < 4) return false;
    return l.includes(k) || (l.length >= 8 && k.startsWith(l)) || similar(line, name);
  });
}

const countNames = (lines, names) => names.filter((n) => lineHas(lines, n)).length;

// "Level 90/90" og "Lv. 80/80": { level, max } eller null. OCR leser av og til "/" som "7". Nivå over maks gir null.
// label: regex for ordet foran nivået.
function readLevel(text, label = /Lv\.?|Level/) {
  const m = new RegExp(`(?:${label.source})\\s*(\\d{1,2})\\s*7?\\s*\\/\\s*7?\\s*(\\d{2,3})\\b`, 'i').exec(text);
  return m && +m[1] <= +m[2] ? { level: +m[1], max: +m[2] } : null;
}

// Stats som "Label 1,234" eller "Label 45.2%" ett per linje. labels: [[label, nøkkel, flat]], lengste label først slik at
// "Energy Recharge" ikke tas for "Energy". skip: regex for linjer som ikke skal leses. Flate stats rundes av.
function readStats(text, labels, skip) {
  const stats = {};
  const longest = [...labels].sort((a, b) => b[0].length - a[0].length);
  for (const line of String(text).split('\n')) {
    if (skip && skip.test(line)) continue;
    for (const [label, key, flat] of longest) {
      const re = new RegExp(`${label.replace(/ /g, '\\s*')}\\b[^\\d%nlI|]*?([\\dnlI|][\\d,.nlIO|]*)\\s*(%?)\\s*\\S{0,3}\\s*$`, 'i');
      const m = re.exec(line);
      if (!m) continue;
      if (stats[key] == null) {
        const v = num(fixDigits(m[1]));
        if (v != null) stats[key] = flat ? Math.round(v) : v;
      }
      break;
    }
  }
  return stats;
}

// "Label+10.5%" / "Label 55.1%" / "Label 4,780" -> { prop, value }. props: [{ id, label, percent }], der percent er
// id-en en prosentverdi gir (eller utelatt når linjen ikke har noen prosent-variant).
function readProp(line, props) {
  const clean = String(line).replace(/^[\s•·*-]+/, '').trim();
  const m = /^(.*?)[\s+:]*([\d][\d,.\s]*)(%?)\s*$/.exec(clean);
  if (!m) return null;
  const label = m[1].trim();
  for (const { id, label: name, percent } of props) {
    if (norm(label) === norm(name) || (norm(name).length > 4 && similar(label, name))) {
      const value = num(m[2]);
      if (value == null) return null;
      return { prop: m[3] === '%' && percent ? percent : id, value };
    }
  }
  return null;
}

// Leser hele bildet med layoutens regler: hvilken karakter (anchor), hvilken skjerm (detect) og hva som står der (parse).
// scan: { head, passes, ...pikselverdier }. Gir { screen, char, patch, ...ekstra fra anchor } eller { char?, error }.
function parseScan(scan, data, layout, game = null) {
  const { head, passes: raw, ...pixels } = scan;
  const a = layout.anchor(head, data);
  if (!a) return { error: 'Not a character screen' };
  const { id, name, ...extra } = a;
  const passes = (raw || []).map(String);
  const ctx = { data, char: a, game, words: layout.WORDS || [], pixels };
  const screen = layout.detect(passes.join('\n'), ctx);
  if (!screen) return { char: id, error: 'Nothing to read on this screen' };
  const patch = layout.parse(screen, passes, ctx);
  if (!patch) return { screen, char: id, error: 'Could not read this screen' };
  return { screen, char: id, ...extra, patch };
}

// Legg en skanning oppå det som er lagret for karakteren. Deler byttes per slot; slots gir rekkefølgen.
function applyScan(record, patch, now, slots = []) {
  const r = { relics: [], stats: {}, ...(record || {}) };
  if (patch.level != null) r.level = patch.level;
  if (patch.ascension != null) r.ascension = patch.ascension;
  if (patch.stats) r.stats = { ...r.stats, ...patch.stats };
  if (patch.weapon) {
    // Samme våpen som før: hull i skanningen fylles fra det som er lagret. Et nytt våpen uten
    // nivå eller Base ATK lagres ikke, så et halvt lest bilde aldri erstatter et helt.
    const old = r.weapon && r.weapon.id === patch.weapon.id ? r.weapon : null;
    const w = { ...patch.weapon };
    if (old) for (const k of Object.keys(old)) if (w[k] == null) w[k] = old[k];
    if (w.level != null && w.baseAtk != null) r.weapon = w;
  }
  if (patch.relic) r.relics = [...r.relics.filter((x) => x.slot !== patch.relic.slot), patch.relic].sort((a, b) => slots.indexOf(a.slot) - slots.indexOf(b.slot));
  if (patch.talents) r.talents = patch.talents;
  if (patch.cons != null) r.cons = patch.cons;
  if (patch.friendship != null) r.friendship = patch.friendship;
  if (patch.sets) r.sets = patch.sets;
  r.updated = now;
  return r;
}

// Idé 74: tar usikre verdier ut av en lesing før den lagres. conf: { felt: 0-100 | null } (se scan-confidence.cjs),
// stored: det som er lagret for karakteren. Et felt holdes bare når sikkerheten er under UNSURE og verdien er ulik den lagrede;
// er den lik, ignoreres den usikre lesingen uten videre (verdien er allerede riktig lagret). Våpenfelt sjekkes bare når samme
// våpen allerede er lagret (et halvt lest nytt våpen lagres ikke uansett, se applyScan).
// opts.choice(field, raw) gir { has, value }: et husket valg brukes uten å holde (value null = hold den utenfor).
// opts.alts: { felt: [verdier fra andre OCR-pass] } for alternativene. Gir { patch, held: [{ field, value, raw, conf, options }] }.
function splitUnsure(patch, conf, stored, opts = {}) {
  const C = require('./scan-confidence.cjs');
  const out = { ...patch };
  if (patch.stats) out.stats = { ...patch.stats };
  if (patch.weapon) out.weapon = { ...patch.weapon };
  const have = C.fieldValues(stored);
  const sameWeapon = !!(stored && stored.weapon && patch.weapon && stored.weapon.id === patch.weapon.id);
  const drop = (field) => {
    if (field === 'level') { delete out.level; delete out.ascension; }
    else if (field === 'cons' || field === 'talents') delete out[field];
    else if (field === 'weapon.level') out.weapon.level = null;
    else if (field === 'weapon.refinement') out.weapon.refinement = null;
    else delete out.stats[field.slice(5)];
  };
  const put = (field, v) => {
    if (field === 'level' || field === 'cons' || field === 'talents') out[field] = v;
    else if (field === 'weapon.level') out.weapon.level = v;
    else if (field === 'weapon.refinement') out.weapon.refinement = v;
    else out.stats[field.slice(5)] = v;
  };
  const held = [];
  for (const [field, value] of Object.entries(C.fieldValues(patch))) {
    const c = conf ? conf[field] : null;
    if (!Number.isFinite(c) || c >= C.UNSURE) continue;
    if (field.startsWith('weapon.') && !sameWeapon) continue;
    if (JSON.stringify(value) === JSON.stringify(have[field])) continue;
    const raw = C.rawOf(value);
    const choice = opts.choice ? opts.choice(field, raw) : null;
    if (choice && choice.has) {
      if (choice.value === null) drop(field);
      else put(field, choice.value);
      continue;
    }
    drop(field);
    held.push({ field, value, raw, conf: c, options: C.optionsFor(field, value, (opts.alts && opts.alts[field]) || []) });
  }
  return { patch: out, held };
}

module.exports = { splitUnsure, norm, similar, findName, num, fixDigits, lineHas, readLevel, readProp, readStats, parseScan, applyScan };
