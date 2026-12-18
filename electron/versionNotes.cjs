// Versjonsdagbok: ett kort notat per spillversjon. Én implementasjon av valideringen, brukt av både
// main.cjs (set-version-note) og rendereren (src/versionDiary.js). Lagres som { spill: { versjonsnavn: tekst } }.
const MAX_NOTE = 140;

// Notatet kobles til versjonsnavnet, ikke til datoen, så det overlever endringer i spillfilen.
const noteKey = (name) => String(name);

// Renser teksten: mellomrom slås sammen, trimmes og kuttes til MAX_NOTE. Ikke-tekst gir null.
function cleanNote(value) {
  if (typeof value !== 'string') return null;
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE).trim();
}

// Lagrer notatet for én versjon i `all` (store.data.versionNotes). Gir nytt objekt, eller null når spillet er ukjent,
// mangler patches, versjonen ikke er en av patches.known eller verdien ikke er tekst. Tom tekst fjerner oppføringen
// (og det tomme spillobjektet).
function applyVersionNote(all, games, gameId, version, value) {
  const game = Array.isArray(games) ? games.find((g) => g && g.id === gameId) : null;
  const known = game?.patches?.known;
  if (!Array.isArray(known) || typeof version !== 'string') return null;
  if (!known.some((k) => Array.isArray(k) && k[0] === version)) return null;
  const text = cleanNote(value);
  if (text === null) return null;
  const key = noteKey(version);
  const next = {};
  for (const [g, notes] of Object.entries(all && typeof all === 'object' ? all : {})) next[g] = { ...notes };
  const mine = next[gameId] || {};
  if (text) mine[key] = text; else delete mine[key];
  if (Object.keys(mine).length) next[gameId] = mine; else delete next[gameId];
  return next;
}

module.exports = { MAX_NOTE, noteKey, cleanNote, applyVersionNote };
