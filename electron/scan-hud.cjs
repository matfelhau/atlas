// Leser tekst fra skjermer som ikke er karakterskjermen (teapot og realm-butikken i Genshin).
// Rene funksjoner på OCR-tekst, så alt kan testes uten bilde (test/scan-hud.test.cjs).
// Regexene må kontrolleres mot ekte skjermbilder før de regnes som ferdige (docs/specs/120.md).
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
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

module.exports = { parseTeapot, parseShop, MAX_ITEMS };
