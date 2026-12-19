// Leser tekst fra skjermer som ikke er karakterskjermen: resin-tallet i Paimon-menyen (Genshin), og teapot og realm-butikken.
// Rene funksjoner på OCR-tekst, så alt kan testes uten bilde (test/scan-hud.test.cjs).
// Only text on screen is read: never game memory or network traffic.
// Regexene for teapot og butikk må kontrolleres mot ekte skjermbilder før de regnes som ferdige (docs/specs/120.md).

const { findName } = require('../scan-parse.cjs');
const { lowestConf } = require('../scan-confidence.cjs');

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
  return { done, total, conf: lowestConf(words, [done, total]) };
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
  return { ...out, conf: lowestConf(words, nums) };
}

const { parseAchievements, parseMapProgress } = require('../progress-text.cjs');

module.exports = { parseAchievements, parseMapProgress, parseBag, parseCommissions, parsePass, parseHud, MAX, parseTeapot, parseShop, MAX_ITEMS };
