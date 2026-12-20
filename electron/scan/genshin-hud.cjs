// Leser tekst fra skjermer som ikke er karakterskjermen: resin-tallet i Paimon-menyen (Genshin), og teapot og realm-butikken.
// Rene funksjoner på OCR-tekst, så alt kan testes uten bilde (test/scan-hud.test.cjs).
// Only text on screen is read: never game memory or network traffic.
// Regexene for teapot og butikk må kontrolleres mot ekte skjermbilder før de regnes som ferdige (docs/specs/120.md).

const { findName, fixDigits } = require('../scan-parse.cjs');
const { lowest, UNSURE } = require('../scan-confidence.cjs');

// --- Resin (Paimon menu / Replenish Resin pop-up: "Original Resin 143/200") ---
const MAX = 200; // Original Resin cap; a different max in the text means a misread
const LABEL = /[o0]riginal\s*r[e3]sin[^0-9]{0,12}(\d{1,3})\s*\/\s*(\d{1,3})/gi;

// Returns { resin: { value, max } | null }. The label is required: a bare "143/200" is ignored.
function parseHud(text) {
  const s = String(text ?? '');
  for (const m of s.matchAll(LABEL)) {
    const value = Number(m[1]);
    const max = Number(m[2]);
    if (max === MAX && value >= 0 && value <= max) return { resin: { value, max } };
  }
  return { resin: null };
}

// --- Teapot and realm shop ---
const MAX_ITEMS = 40;
const MAX_NAME = 80;

// "2,140" / "2 140" / "2.140" -> 2140. Bare sifre og tusenskilletegn tillates.
const digits = (s) => {
  const t = String(s).replace(/[\s,.\u00a0]/g, '');
  return /^\d{1,7}$/.test(t) ? Number(t) : null;
};

// "Realm Currency 2140/2400" og "Trust Rank 8" -> { coins: { value, cap }, rank: number|null }.
// Gir null når coins ikke finnes, ikke kan leses som tall, har cap 0 eller er over taket. rank mangler -> null.
function parseTeapot(text) {
  const t = String(text ?? '');
  const c = /Realm\s*Currency\W{0,3}([\d][\d\s,.\u00a0]*?)\s*\/\s*([\d][\d\s,.\u00a0]*)/i.exec(t);
  if (!c) return null;
  const value = digits(c[1]);
  const cap = digits(c[2]);
  if (value === null || cap === null || cap <= 0 || value > cap) return null;
  const r = /Trust\s*Rank\W{0,3}(\d{1,2})\b/i.exec(t);
  const rank = r && Number(r[1]) > 0 ? Number(r[1]) : null;
  return { coins: { value, cap }, rank };
}

const SOLD = /sold\s*out/i;
const SKIP = /realm\s*currency|trust\s*rank/i;

// Realm-butikken: én linje per vare, "Navn x3" (eller "×3"), med "Sold Out" på samme linje eller på linjen etter.
// Navn kommer fra skjermen, aldri fra en liste. Søppel gir [].
function parseShop(text) {
  const out = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const sold = SOLD.test(line);
    const rest = line.replace(SOLD, '').replace(/[\s|:\-]+$/g, '').trim();
    if (!rest) {
      if (sold && out.length) out[out.length - 1].soldOut = true;
      continue;
    }
    if (SKIP.test(rest) || (rest.match(/[A-Za-z]/g) || []).length < 3) continue;
    const q = /^(.*?)\s*[x×*]\s*(\d{1,4})$/i.exec(rest);
    const name = (q ? q[1] : rest).trim();
    if (!name || name.length > MAX_NAME) continue;
    out.push({ name, qty: q ? Number(q[2]) : null, soldOut: sold });
  }
  // Anker: en vare må ha antall (xN) eller Sold Out. Vanlig menytekst uten dem er ikke en butikk.
  return out.filter((i) => i.qty !== null || i.soldOut).slice(0, MAX_ITEMS);
}

// Inventaret med ett materiale valgt (idé 99). text: navnet fra detaljpanelet, words: ordene fra rutenettet
// ([{ text, conf, box: { x, y, width, height } }]), cell: den valgte ruten (scan-image selectedCell), materials: [{ id, name }].
// Tallet er ordet hvis midte ligger i nederste tredel av ruten. Gir { id, count, conf } eller null (aldri en gjetning).
function parseBag(text, words, cell, materials) {
  if (!cell || !Array.isArray(words) || !Array.isArray(materials)) return null;
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const mat = findName(lines, materials);
  if (!mat) return null;
  const hits = [];
  for (const w of words) {
    const b = w?.box;
    if (!b || !Number.isFinite(b.x + b.y + b.width + b.height)) continue;
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    if (cx < cell.x || cx > cell.x + cell.width || cy < cell.y + (cell.height * 2) / 3 || cy > cell.y + cell.height) continue;
    const m = /^[x×]?(\d{1,5}|\d{1,2}(?:,\d{3}))$/.exec(String(w.text ?? '').trim());
    if (!m) continue;
    const count = Number(m[1].replace(/,/g, ''));
    if (count > 99999) continue;
    hits.push({ count, conf: Number.isFinite(w.conf) ? Math.max(0, Math.min(100, Math.round(w.conf))) : null, x: cx });
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a.x - b.x);
  return { id: String(mat.id), count: hits[0].count, conf: hits[0].conf };
}

// Endgame result screen (idea 100). config: the game's `endgameRead`, { [mode]: { label, depth: 'floor-chamber' | 'act', starsMax } }.
// The mode's label must be on screen. Stars are a "{n}/{max}" token where max equals starsMax (not read when starsMax is null),
// depth is a floor and chamber, act or stage. At least one of stars, depth or score is needed. conf is the lowest word confidence among the words holding those digits, null when there are none.
// Gives { mode, stars, starsMax, depth, score, cycles, conf } or null. Never a guess. The wording must be checked on real screenshots (docs/specs/100.md).
const inRange = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const squash = (s) => String(s ?? '').replace(/\s+/g, '');

function endgameStars(text, max) {
  if (!Number.isInteger(max)) return null;
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)/g)) {
    const n = Number(m[1]);
    if (Number(m[2]) === max && n <= max) return { value: n, token: squash(m[0]) };
  }
  return null;
}

function endgameDepth(text, kind) {
  if (kind === 'stage') {
    const stage = labelledNumber(text, 'Stage', 99);
    return stage && stage.value > 0 ? { value: { stage: stage.value }, token: stage.token } : null;
  }
  if (kind === 'act') {
    for (const m of text.matchAll(/\bact\s*(\d{1,2})(?!\d)/gi)) if (inRange(Number(m[1]), 1, 10)) return { value: { act: Number(m[1]) }, token: m[1] };
  } else if (kind === 'floor-chamber') {
    for (const m of text.matchAll(/(?<!\d)(\d{1,2})\s*[-\u2013]\s*(\d)(?!\d)/g)) {
      const floor = Number(m[1]);
      const chamber = Number(m[2]);
      if (inRange(floor, 1, 12) && inRange(chamber, 1, 3)) return { value: { floor, chamber }, token: squash(m[0]) };
    }
  }
  return null;
}

// Only consume an entire integer after the configured label. A malformed
// separator or decimal must not turn into a shorter, seemingly valid score.
function labelledNumber(text, label, max, grouped = false) {
  if (typeof label !== 'string' || !label.trim()) return null;
  const re = new RegExp('(?:^|[^\\p{L}\\d])' + esc(label.trim()) + '\\s*:?\\s*(\\d+(?:[,. \\u00a0\\u202f]\\d+)*)(?![\\p{L}\\d]|\\s*[/:,.]\\s*\\d)', 'iu');
  const raw = re.exec(text)?.[1];
  if (!raw || (!/^\d+$/.test(raw) && !(grouped && /^\d{1,3}([,. \u00a0\u202f])\d{3}(?:\1\d{3})*$/.test(raw)))) return null;
  const token = raw.replace(/\D/g, '');
  const value = Number(token);
  return inRange(value, 0, max) ? { value, token } : null;
}

function parseEndgame(text, words, config) {
  const t = String(text ?? '');
  if (!config || typeof config !== 'object') return null;
  for (const [mode, c] of Object.entries(config)) {
    if (!c || typeof c.label !== 'string' || !c.label || !t.toLowerCase().includes(c.label.toLowerCase())) continue;
    const stars = endgameStars(t, c.starsMax);
    const depth = endgameDepth(t, c.depth);
    const score = labelledNumber(t, c.scoreLabel, 9999999, true);
    const cycles = labelledNumber(t, c.cyclesLabel, 99);
    if (!stars && !depth && !score) continue;
    const tokens = [stars?.token, depth?.token, score?.token, cycles?.token].filter(Boolean);
    // Words are matched on their digits and separators only, so "(33" and "36)" still count. A token no word matches takes the
    // lowest confidence of all digit words instead of none, so a misaligned read can never look more reliable than it is.
    const digitWords = (Array.isArray(words) ? words : [])
      .map((w) => ({ wt: squash(w?.text).replace(/[^\d/\-\u2013]/g, ''), conf: w?.conf }))
      .filter((w) => /\d/.test(w.wt) && Number.isFinite(w.conf))
      .map((w) => ({ wt: w.wt, conf: Math.max(0, Math.min(100, Math.round(w.conf))) }));
    let conf = null;
    const lower = (v) => { conf = conf === null ? v : Math.min(conf, v); };
    for (const k of tokens) {
      const hits = digitWords.filter((w) => k.includes(w.wt) || w.wt.includes(k));
      for (const w of hits.length ? hits : digitWords) lower(w.conf);
    }
    return { mode, stars: stars ? stars.value : null, starsMax: stars ? c.starsMax : null, depth: depth ? depth.value : null,
      score: score?.value ?? null, cycles: cycles?.value ?? null, conf };
  }
  return null;
}

// Daily commissions and Battle Pass (idé 101). Teksten må ha merkelappen fra spillfilen (daily.<kind>.label); uten den leses ingenting.
// Ordlyden og plasseringen er gjetninger til ekte skjermbilder finnes (docs/specs/101.md, Open questions 1).
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const num = (s) => Number(String(s).replace(/[,\s.]/g, ''));

// "Commission 3/4" -> { done: 3, total: 4, conf }. total 1 til 9, done 0 til total. conf: laveste ord med sifrene, ellers null.
function parseCommissions(text, words, label) {
  if (typeof label !== 'string' || !label.trim()) return null;
  const m = new RegExp(`${esc(label.trim())}[^\\d]{0,24}?(\\d)\\s*/\\s*(\\d)(?!\\d)`, 'i').exec(String(text ?? ''));
  if (!m) return null;
  const done = Number(m[1]);
  const total = Number(m[2]);
  if (total < 1 || done > total) return null;
  return { done, total, conf: lowest(words, [done, total]) };
}

const PAIR = /(\d[\d,]{0,8})\s*\/\s*(\d[\d,]{0,8})(?![\d,])/g;

// "Battle Pass", "Lv. 41" eller "Level 41", fremgang "612/1000" og ukas fremgang "This week 1640/10000" (linje med "week").
// Nivå 1 til 99 må være lest; det som ikke er lest er null.
function parsePass(text, words, label) {
  const s = String(text ?? '');
  if (typeof label !== 'string' || !label.trim() || !new RegExp(esc(label.trim()), 'i').test(s)) return null;
  const lv = /\b(?:Lv\.?|Level)\s*(\d{1,2})(?!\d)/i.exec(s);
  if (!lv) return null;
  const level = Number(lv[1]);
  if (level < 1 || level > 99) return null;
  const out = { level, xp: null, xpMax: null, week: null, weekMax: null };
  const nums = [level];
  for (const m of s.matchAll(PAIR)) {
    const line = s.slice(s.lastIndexOf('\n', m.index) + 1, m.index);
    const a = num(m[1]);
    const b = num(m[2]);
    if (a > 999999 || b > 999999 || b < 1 || a > b) continue;
    const week = /week/i.test(line);
    if (week ? out.week !== null : out.xp !== null) continue;
    if (week) Object.assign(out, { week: a, weekMax: b }); else Object.assign(out, { xp: a, xpMax: b });
    nums.push(a, b);
  }
  return { ...out, conf: lowest(words, nums) };
}

// Domeneskjermen før runden: en linje "Domain" (eller "Artifact Domain", "Domain: Navn") og navnet etter den. Uten ledetekst: null.
// Navnet er 1 til 60 tegn med minst tre bokstaver. Ordlyden må kontrolleres mot ekte skjermbilder.
const DOMAIN_LABEL = /^(?:artifact\s+)?domain\s*(?:[:\-\u2013]\s*(.*))?$/i;
function parseDomainEntry(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i++) {
    const m = DOMAIN_LABEL.exec(lines[i]);
    if (!m) continue;
    const name = (m[1] || lines[i + 1] || '').trim();
    if (name.length <= 60 && (name.match(/[A-Za-z]/g) || []).length >= 3 && !DOMAIN_LABEL.test(name)) return { name };
  }
  return null;
}

const { parseAchievements, parseMapProgress } = require('../progress-text.cjs');

module.exports = { parseDomainEntry, parseAchievements, parseMapProgress, parseBag, parseEndgame, parseCommissions, parsePass, parseHud, MAX, parseTeapot, parseShop, MAX_ITEMS };

// --- Collections (idea 70): the collection book's home screen, e.g. "Creatures 96/160" ---
// Only the numbers are read. The label format and the count position are guesses until real screenshots exist (docs/specs/70.md).
// '|' is a token boundary, never a digit: it is not allowed inside the count.
// Both numbers need clean boundaries: not glued to letters/digits, and not split off a digit by space or '|' ("4|4/50", "4 4/50",
// "44/5|0", "4/5 0", "4/5||0", "4/5.0", "4/5,0" are fragments: any punctuation or space run between the count and another digit, so there is no read). A pipe or space after a letter or at the line start is fine ("Creatures |44/50|").
const COUNT = /(?<![0-9A-Za-z]|[0-9][^0-9A-Za-z]+)([0-9A-Za-z]{1,5})\s*\/\s*([0-9A-Za-z]{1,5})(?![0-9A-Za-z]|[^0-9A-Za-z]+[0-9])/;
const DEX_MAX = 9999;

// OCR often reads 6 as G, 5 as S and 8 as B in numbers; fixDigits covers l, I, O and n.
const dexDigits = (token) => {
  const t = fixDigits(token).replace(/G/g, '6').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2');
  return /^\d{1,4}$/.test(t) ? Number(t) : null;
};

// text: OCR text, words: [{ text, conf }], categories: [{ id, label }]. Gives [{ id, have, total, conf }] in category order.
// The count is the first "n/m" on the label's line or the line after. A category with no readable count is left out.
function parseDexHome(text, words, categories) {
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  for (const cat of Array.isArray(categories) ? categories : []) {
    const at = lines.findIndex((l) => findName([l], [{ name: cat.label }]));
    if (at < 0) continue;
    // A count never crosses another category label: text between this label and its n/m must not name another category.
    const others = (Array.isArray(categories) ? categories : []).filter((c) => c !== cat).map((c) => ({ name: c.label }));
    // Labels may be joined ("CreaturesPlants") or split by ':', '/', '|' or ',' on one OCR line, so check both
    // the letters run together (with this category's own label taken out) and each word on its own.
    const flat = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
    const names = (t) => {
      const rest = flat(t).split(flat(cat.label)).join(' ');
      if (others.some((o) => flat(o.name) && rest.includes(flat(o.name)))) return true;
      const own = String(cat.label).split(/[^A-Za-z0-9']+/).filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^A-Za-z0-9]*');
      const w = (own ? String(t).replace(new RegExp(own, 'ig'), ' ') : String(t)).split(/[^A-Za-z0-9']+/).filter(Boolean);
      return others.some((o) => {
        const n = String(o.name).split(/\s+/).filter(Boolean).length || 1;
        for (let i = 0; i + n <= w.length; i++) if (findName([w.slice(i, i + n).join(' ')], [o])) return true;
        return false;
      });
    };
    let m = COUNT.exec(lines[at]);
    if (m) {
      if (names(lines[at].slice(0, m.index))) continue;
    } else if (lines[at + 1] !== undefined) {
      m = COUNT.exec(lines[at + 1]);
      if (m && (names(lines[at + 1].slice(0, m.index)) || names(lines[at]))) continue;
    }
    if (!m) continue;
    const have = dexDigits(m[1]);
    const total = dexDigits(m[2]);
    if (have === null || total === null || total < 1 || have > DEX_MAX || total > DEX_MAX) continue;
    // Words of the count itself. OCR may glue a label to the count ("Creatures:44/50"), wrap it ("(44/50)", "|44/", "/50") or
    // split it, so each word is cut into pieces at every character that is not a letter, digit or slash ('|', ':' ...), and a word
    // contributes when one of its pieces sits inside the matched count. Pure punctuation pieces are skipped. A contributing word
    // with no usable conf counts as just under UNSURE, and when words exist but none contributes the read is unsure too.
    // With no words at all (text only) there is no OCR confidence and conf stays null.
    const span = `${m[1]}/${m[2]}`.replace(/\s+/g, '');
    const list = Array.isArray(words) ? words : [];
    const hit = list.filter((w) => String(w?.text ?? '').split(/[^A-Za-z0-9/]+/).some((k) => /[A-Za-z0-9]/.test(k) && span.includes(k)));
    // An unknown conf caps the read just under UNSURE; known confs only lower it further.
    const confs = hit.map((w) => (Number.isFinite(w.conf) ? Math.max(0, Math.min(100, Math.round(w.conf))) : UNSURE - 1));
    const conf = confs.length ? Math.min(...confs) : list.length ? UNSURE - 1 : null;
    out.push({ id: cat.id, have, total, conf });
  }
  return out;
}

module.exports.parseDexHome = parseDexHome;
