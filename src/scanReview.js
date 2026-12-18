import shared from '../electron/review.cjs';
import conf from '../electron/scan-confidence.cjs';

// Rene hjelpere for Scanner › Review (docs/specs/74.md). Testes i test/scan-review-view.test.mjs.
export const { read, fieldName } = shared;
export const { validValue } = conf;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// Verdien som tekst: "90", "45.2", "8 / 8 / 8".
export const valueText = (v) => (Array.isArray(v) ? v.join(' / ') : String(v));
export const EMPTY_TEXT = 'Nothing to check. The scanner is sure about everything it has read.';
export const NO_CROP = 'Image not kept after restart.';

// Antall åpne saker og konflikter (merket i sidemenyen).
export const badge = (review, conflicts = []) => read(review).items.length + (Array.isArray(conflicts) ? conflicts.length : 0);

// Én kort per åpen sak, nyeste først: { id, title, raw, conf, options: [{ value, label }], field }.
export function cards(review, name = (id) => id) {
  return read(review).items.map((i) => ({
    id: i.id, field: i.field, char: i.char, title: `${name(i.char)} · ${cap(fieldName(i.field))}`, raw: i.raw, conf: i.conf,
    options: i.options.map((value) => ({ value, label: `Use ${valueText(value)}` })),
  }));
}

// Teksten brukeren skrev til en verdi for feltet, eller null når den ikke er gyldig. Talents skrives som "8/8/8" eller "8 8 8".
export function parseInput(field, text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  let v;
  if (field === 'talents') {
    const parts = t.split(/[\s/,]+/).filter(Boolean);
    if (!parts.every((p) => /^\d+$/.test(p))) return null;
    v = parts.map(Number);
  } else {
    // "38,041" er et tusenskille (slik spillet viser HP), ikke 38.041. "45,2" er fortsatt desimal.
    if (/^\d{1,3}(,\d{3})+$/.test(t)) v = Number(t.replace(/,/g, ''));
    else if (/^\d+([.,]\d+)?$/.test(t)) v = Number(t.replace(',', '.'));
    else return null;
  }
  return validValue(field, v) ? v : null;
}
