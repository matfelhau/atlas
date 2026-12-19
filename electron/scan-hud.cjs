// Leser tekst fra skjermer som ikke er karakterskjermen: resin-tallet i Paimon-menyen (Genshin), og teapot og realm-butikken.
// Rene funksjoner på OCR-tekst, så alt kan testes uten bilde (test/scan-hud.test.cjs).
// Only text on screen is read: never game memory or network traffic.
// Regexene for teapot og butikk må kontrolleres mot ekte skjermbilder før de regnes som ferdige (docs/specs/120.md).

const { findName, parseArtifact } = require('./scan-parse.cjs');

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

// --- Artefakt-inventaret og domener (idé 96 og 123, docs/specs/96.md) ---
// Detaljpanelet til ett valgt artefakt: samme tekst som karakterskjermen gir, pluss en linje "Equipped: {navn}" når en karakter har den på seg.
// Gir { relic, char } (char er null uten linje, eller når navnet ikke finnes), eller null når teksten ikke er en artefakt.
// Ordlyden "Equipped:" må kontrolleres mot ekte skjermbilder.
const EQUIPPED = /^equipped\s*[:\uff1a]\s*(.+)$/i;
function parseInventoryPiece(text, data) {
  const relic = parseArtifact(String(text ?? ''), data?.sets || []);
  if (!relic || !relic.main) return null;
  const lines = String(text ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const eq = lines.map((l) => EQUIPPED.exec(l)).find(Boolean);
  const hit = eq ? findName([eq[1]], data?.characters || []) : null;
  return { relic, char: hit ? hit.id : null };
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

const { parseAchievements, parseMapProgress } = require('./progress-text.cjs');

module.exports = { parseInventoryPiece, parseDomainEntry, parseAchievements, parseMapProgress, parseBag, parseHud, MAX, parseTeapot, parseShop, MAX_ITEMS };
