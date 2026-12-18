// Øktjournal: merkelapper og et kort notat per økt. Én implementasjon av valideringen, brukt av både
// main.cjs (set-journal) og rendereren (src/journal.js). Nøkkel: `${spill}:${start}`.
const GENERIC_TAGS = ['Story', 'Dailies', 'Endgame', 'Event', 'Farming', 'Pulls', 'Social'];
const MAX_TAGS = 8;
const MAX_NOTE = 200;
const MAX_ENTRIES = 5000;

const sessionKey = (game, start) => `${game}:${start}`;

// Merkelappene for ett spill: fra spillfilen (`tags`), ellers den generelle listen.
const tagsFor = (game) => (Array.isArray(game?.tags) && game.tags.length ? game.tags : GENERIC_TAGS);

// Renser én oppføring mot spillets merkelapper. Gir null når den er tom (da fjernes oppføringen).
function cleanEntry(value, allowed) {
  if (!value || typeof value !== 'object') return null;
  const tags = [...new Set(Array.isArray(value.tags) ? value.tags : [])]
    .filter((t) => typeof t === 'string' && allowed.includes(t)).slice(0, MAX_TAGS);
  const note = typeof value.note === 'string' ? value.note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE) : '';
  return tags.length || note ? { tags, note } : null;
}

// Lagrer journalen for én økt i `all` (store.data.journal). Gir nytt objekt, eller null når spillet er ukjent,
// starten er ugyldig eller økten ikke finnes blant de ekte øktene (demo-økter lagres aldri).
// `sessions` er de lagrede øktene; tom/ugyldig verdi fjerner oppføringen.
function applyJournal(all, games, sessions, gameId, start, value) {
  const game = Array.isArray(games) ? games.find((g) => g.id === gameId) : null;
  if (!game || !Number.isFinite(start) || !Array.isArray(sessions)) return null;
  if (!sessions.some((s) => s && !s.demo && s.game === gameId && s.start === start)) return null;
  const key = sessionKey(gameId, start);
  const next = { ...(all || {}) };
  const entry = cleanEntry(value, tagsFor(game));
  if (entry) {
    if (!(key in next) && Object.keys(next).length >= MAX_ENTRIES) return null;
    next[key] = entry;
  } else delete next[key];
  return next;
}

module.exports = { GENERIC_TAGS, MAX_TAGS, MAX_NOTE, MAX_ENTRIES, sessionKey, tagsFor, cleanEntry, applyJournal };
