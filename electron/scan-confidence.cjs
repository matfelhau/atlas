// Hvor sikker OCR var på hver verdi (idé 74). Ren logikk: ord med sikkerhet inn, sikkerhet per felt ut.
// Skanneren lagrer ikke en verdi som er usikker og som er ulik det som er lagret; den havner i review (electron/review.cjs).
const { parseNumberToken } = require('./scan-number.cjs');

const UNSURE = 70;
const MAX_OPTIONS = 3;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const STAT_KEY = /^[a-z]{2,10}$/;

// Felt som kan sjekkes: level, cons, talents (alle tre samlet), weapon.level, weapon.refinement og stat.<nøkkel>.
const isField = (f) => ['level', 'cons', 'talents', 'weapon.level', 'weapon.refinement'].includes(f) || (typeof f === 'string' && f.startsWith('stat.') && STAT_KEY.test(f.slice(5)));

// Er dette en gyldig verdi for feltet? Samme grenser som cleanManual i scanner.cjs.
function validValue(field, v) {
  if (field === 'level' || field === 'weapon.level') return int(v, 1, 100);
  if (field === 'cons') return int(v, 0, 6);
  if (field === 'weapon.refinement') return int(v, 1, 5);
  if (field === 'talents-one') return int(v, 1, 15); // ett talent, bare internt
  if (field === 'talents') return Array.isArray(v) && v.length === 3 && v.every((t) => int(t, 1, 15));
  if (typeof field === 'string' && field.startsWith('stat.')) return typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e7;
  return false;
}

// Verdiene i en lesing (patch) eller en lagret karakter, per felt.
function fieldValues(rec) {
  const out = {};
  if (!isObj(rec)) return out;
  if (rec.level != null) out.level = rec.level;
  if (rec.cons != null) out.cons = rec.cons;
  if (rec.talents != null) out.talents = rec.talents;
  if (isObj(rec.weapon)) {
    if (rec.weapon.level != null) out['weapon.level'] = rec.weapon.level;
    if (rec.weapon.refinement != null) out['weapon.refinement'] = rec.weapon.refinement;
  }
  if (isObj(rec.stats)) for (const [k, v] of Object.entries(rec.stats)) if (v != null) out[`stat.${k}`] = v;
  return out;
}

// Verdien slik den leses opp: "90", "45.2", "8/8/8".
const rawOf = (v) => (Array.isArray(v) ? v.join('/') : String(v));

// Tallene i et ord som tall: "38,041" -> 38041, "90/90" -> [90, 90], "Lv.3" -> [3], "5.0%" -> [5], "45,2" -> [45.2].
// Desimaltegnet teller med, så "5.0%" er 5 og aldri 50 eller 95.
// percentAfter: ordet står rett foran et eget "%"-ord ("5.123" + "%"), så siste tall er en prosent, ikke tusenskilletegn.
function tokens(text, percentAfter = false) {
  const found = [...String(text || '').matchAll(/\d+(?:[.,]\d+)*(%?)/g)];
  return found.map((m, i) => parseNumberToken(m[0].replace('%', ''), m[1] === '%' || (percentAfter && i === found.length - 1 && /\d$/.test(String(text).trim())))).filter(Number.isFinite);
}

// Ordene som viser tallet. Tallet er nøyaktig lik et tall i ordet (så "1" ikke treffer "190", og "5" ikke "5.5").
function matching(words, value) {
  // Et tall som allerede er lest er tallet selv; bare tekst går gjennom token-parseren (ellers blir 5.123 til 5123).
  const want = typeof value === 'number' ? (Number.isFinite(value) ? value : undefined) : tokens(value)[0];
  const list = Array.isArray(words) ? words : [];
  const lone = (w) => isObj(w) && /^\s*%\s*$/.test(String(w.text ?? ''));
  return list.filter((w, i) => isObj(w) && Number.isFinite(w.conf) && want !== undefined && tokens(w.text, lone(list[i + 1])).includes(want));
}

// Keep the original number until review, outside the saved stats. A space-separated
// number must match consecutive words as a whole, never its digits independently.
const statSources = new WeakMap();
function sourceWords(words, { raw, value }) {
  const groups = raw.split(/\s+/);
  if (groups.length === 1) return matching(words, value);
  const list = Array.isArray(words) ? words : [];
  const text = list.map((w) => typeof w?.text === 'string' ? w.text.trim().replace(/\s+/g, ' ') : '');
  const whole = groups.join(' ');
  const hits = [];
  for (let i = 0; i < list.length; i++) {
    if (text[i] === whole) hits.push(list[i]);
    else if (groups.every((g, j) => text[i + j] === g)) hits.push(...list.slice(i, i + groups.length));
  }
  return hits.filter((w) => Number.isFinite(w.conf));
}

// Laveste sikkerhet blant ordene som viser verdien, og boksen til det ordet. null når ingen ord passer (aldri en gjettet verdi).
function fieldInfo(patch, words) {
  const out = {};
  const sources = statSources.get(patch?.stats);
  for (const [field, value] of Object.entries(fieldValues(patch))) {
    const key = field.startsWith('stat.') ? field.slice(5) : null;
    const source = sources && Object.hasOwn(sources, key) ? sources[key] : null;
    const parts = Array.isArray(value) ? value : [value];
    let low = null;
    for (const p of parts) {
      for (const w of source ? sourceWords(words, source) : matching(words, p)) if (low === null || w.conf < low.conf) low = w;
    }
    out[field] = low ? { conf: Math.round(low.conf), box: isObj(low.box) ? low.box : null } : null;
  }
  return out;
}

// Laveste sikkerhet blant ordene som viser tallene i values (tall eller tekst), avrundet. null når ingen ord passer (aldri en gjettet verdi).
function lowest(words, values) {
  let low = null;
  for (const v of Array.isArray(values) ? values : []) {
    if (v == null) continue;
    for (const w of matching(words, v)) if (low === null || w.conf < low) low = w.conf;
  }
  return low === null ? null : Math.round(low);
}

const fieldConfidence = (patch, words) => Object.fromEntries(Object.entries(fieldInfo(patch, words)).map(([f, i]) => [f, i ? i.conf : null]));

// Tall OCR forveksler: 0/8/6, 1/7, 3/8, 5/6, O/0, I/1.
const LOOK = { 0: ['8', '6'], 8: ['0', '3'], 6: ['0', '5'], 1: ['7'], 7: ['1'], 3: ['8'], 5: ['6'], O: ['0'], I: ['1'], l: ['1'] };

// Alternativer til en lest verdi ved å bytte ett tegn av gangen. Bare verdier innenfor feltets grenser, aldri verdien selv, maks 3.
function confusions(raw, field) {
  const s = String(raw);
  const out = [];
  const one = (text) => {
    const found = [];
    for (let i = 0; i < text.length; i++) {
      for (const c of LOOK[text[i]] || []) found.push(text.slice(0, i) + c + text.slice(i + 1));
    }
    return found;
  };
  if (field === 'talents') return [];
  for (const t of one(s)) {
    const v = Number(t);
    if (!/^\d+(\.\d+)?$/.test(t) || /^0\d/.test(t) || !validValue(field, v) || v === Number(s) || out.includes(v)) continue;
    out.push(v);
    if (out.length >= MAX_OPTIONS) break;
  }
  return out;
}

// Alternativer for en samlet talents-verdi: andre lesinger, så ett tall byttet ut med en forveksling.
function talentOptions(value, alts = []) {
  const out = [];
  const add = (t) => { if (validValue('talents', t) && JSON.stringify(t) !== JSON.stringify(value) && !out.some((o) => JSON.stringify(o) === JSON.stringify(t))) out.push(t); };
  for (const a of alts) add(a);
  for (let i = 0; i < 3 && out.length < MAX_OPTIONS; i++) {
    for (const c of confusions(String(value[i]), 'talents-one')) add(value.map((x, j) => (j === i ? c : x)));
  }
  return out.slice(0, MAX_OPTIONS);
}

// Alle alternativer for et felt: først det andre OCR-passet leste, så forvekslinger. Maks 3.
function optionsFor(field, value, alts = []) {
  if (field === 'talents') return talentOptions(value, alts);
  const out = [];
  for (const v of [...alts, ...confusions(rawOf(value), field)]) {
    if (validValue(field, v) && v !== value && !out.includes(v)) out.push(v);
  }
  return out.slice(0, MAX_OPTIONS);
}

module.exports = { statSources, UNSURE, MAX_OPTIONS, isField, validValue, fieldValues, rawOf, fieldInfo, fieldConfidence, lowest, confusions, optionsFor };
