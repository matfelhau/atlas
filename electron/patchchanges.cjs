// Patch changes (docs/specs/98.md): hva de offisielle patchnotatene endret for karakterer, per versjon.
// Delt av datatesten, ukesjekken (electron/data-check.cjs) og src/patchChanges.js. Ingenting lagres og ingenting hentes i appen.
// Filform: { updated: 'YYYY-MM-DD' | null, versions: { '7.3': { checked, source, changes: [{ char, kind, text }] } } }
const { VERSION } = require('./updateday.cjs');
const { isSafeExternal } = require('./links.cjs');

const KINDS = ['adjustment', 'fix', 'optimization'];
const MAX_TEXT = 300;

const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const safeSource = (s) => typeof s === 'string' && isSafeExternal(s) && s.startsWith('https:');
const goodChange = (c, ids) => isObj(c) && (!ids || ids.has(c.char)) && typeof c.char === 'string' && KINDS.includes(c.kind) && typeof c.text === 'string' && c.text.trim() !== '' && c.text.length <= MAX_TEXT;
const idSet = (ids) => (ids ? new Set(ids) : null);

// Liste med feilmeldinger (tom når filen er gyldig).
function validateData(data, characterIds = null) {
  const errors = [];
  const ids = idSet(characterIds);
  if (!isObj(data)) return ['file is not an object'];
  if (data.updated !== null && !(typeof data.updated === 'string' && DAY.test(data.updated))) errors.push('updated must be YYYY-MM-DD or null');
  if (!isObj(data.versions)) return [...errors, 'versions must be an object'];
  for (const [v, e] of Object.entries(data.versions)) {
    if (!VERSION.test(v)) { errors.push(`${v}: not a version number`); continue; }
    if (!isObj(e)) { errors.push(`${v}: not an object`); continue; }
    if (typeof e.checked !== 'boolean') errors.push(`${v}: checked must be true or false`);
    if (e.source !== undefined && e.source !== null && !safeSource(e.source)) errors.push(`${v}: source must be a safe https link`);
    if (e.checked === true && !safeSource(e.source)) errors.push(`${v}: a checked version needs a source`);
    if (!Array.isArray(e.changes)) { errors.push(`${v}: changes must be a list`); continue; }
    e.changes.forEach((c, i) => {
      const at = `${v} change ${i + 1}`;
      if (!isObj(c)) { errors.push(`${at}: not an object`); return; }
      if (typeof c.char !== 'string' || (ids && !ids.has(c.char))) errors.push(`${at}: unknown character ${c.char}`);
      if (!KINDS.includes(c.kind)) errors.push(`${at}: unknown kind ${c.kind}`);
      if (typeof c.text !== 'string' || !c.text.trim()) errors.push(`${at}: text is empty`);
      else if (c.text.length > MAX_TEXT) errors.push(`${at}: text is over ${MAX_TEXT} characters`);
    });
  }
  return errors;
}

// Trygg form: ugyldige versjoner og endringer droppes, appen krasjer aldri på en dårlig fil.
function cleanData(data, characterIds = null) {
  const out = { updated: null, versions: {} };
  if (!isObj(data)) return out;
  if (typeof data.updated === 'string' && DAY.test(data.updated)) out.updated = data.updated;
  if (!isObj(data.versions)) return out;
  const ids = idSet(characterIds);
  for (const [v, e] of Object.entries(data.versions)) {
    if (!VERSION.test(v) || !isObj(e) || typeof e.checked !== 'boolean') continue;
    const source = safeSource(e.source) ? e.source : null;
    if (e.checked && !source) continue;
    const changes = (Array.isArray(e.changes) ? e.changes : []).filter((c) => goodChange(c, ids)).map((c) => ({ char: c.char, kind: c.kind, text: c.text.trim() }));
    out.versions[v] = { checked: e.checked, source, changes };
  }
  return out;
}

module.exports = { KINDS, MAX_TEXT, validateData, cleanData };
