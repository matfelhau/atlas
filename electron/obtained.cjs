// Delt logikk for "når og hvordan ble karakteren eid": validering og lagring. Brukes av main.cjs (set-obtained)
// og av renderen (src/collection.js, src/App.jsx), så klient og lagring ikke divergerer. Ingen avhengigheter.
const HOWS = [['banner', 'Banner'], ['rerun', 'Rerun'], ['standard', 'Standard'], ['event', 'Event'], ['lost', 'Lost 50/50']];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const validMonth = (s) => typeof s === 'string' && MONTH.test(s);
const validHow = (s) => HOWS.some(([k]) => k === s);

// Rens brukerens verdier: bare gyldig date/how beholdes. Gir {} når ingenting er gyldig.
function cleanValues(values) {
  if (!values || typeof values !== 'object') return {};
  return { ...(validMonth(values.date) && { date: values.date }), ...(validHow(values.how) && { how: values.how }) };
}

// Ny obtained-tabell ({ gameId: { charId: { date?, how? } } }) etter at én karakter er satt, uten å endre inndata.
// Tomme verdier fjerner oppføringen. Gir null når gameId/charId/values er ugyldige (gameIds = kjente spill-id-er).
function applyObtained(obtained, gameIds, gameId, charId, values) {
  if (!Array.isArray(gameIds) || !gameIds.includes(gameId)) return null;
  if (typeof charId !== 'string' || !charId || !values || typeof values !== 'object') return null;
  const clean = cleanValues(values);
  const all = { ...(obtained || {}) };
  const game = { ...(all[gameId] || {}) };
  if (clean.date || clean.how) game[charId] = clean;
  else delete game[charId];
  all[gameId] = game;
  return all;
}

module.exports = { HOWS, validMonth, validHow, cleanValues, applyObtained };
