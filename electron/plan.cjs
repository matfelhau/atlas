// Oppgraderingsplan: én implementasjon av valideringen, brukt av både main.cjs (set-plan) og rendereren (src/upgrades.js).
// En oppgave: { id, char, kind: 'talent' | 'level', slot (0-2, bare talent), from, to }.
const MAX_LEVEL = 90;
const MAX_TALENT = 10;
const MAX_ITEMS = 100;

// Er oppgaven gyldig? Talent 1-10 (to > from), nivå 1-90.
function valid(item) {
  if (!item || typeof item.char !== 'string' || !item.char) return false;
  const { from, to } = item;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to <= from) return false;
  if (item.kind === 'talent') return [0, 1, 2].includes(item.slot) && to <= MAX_TALENT;
  return item.kind === 'level' && to <= MAX_LEVEL;
}

// Renser en lagret plan: dropper ugyldige oppgaver, kutter lengder, fjerner slot for level og maks 100 oppgaver.
function cleanPlan(items) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i) => i && typeof i.id === 'string' && valid(i))
    .map(({ id, char, kind, slot, from, to }) => ({ id: id.slice(0, 40), char: char.slice(0, 60), kind, ...(kind === 'talent' ? { slot } : {}), from, to }))
    .slice(0, MAX_ITEMS);
}

// Lagrer planen for ett spill i `all` (store.data.plan). Gir ny plan-objekt, eller null når spillet er ukjent eller items ikke er en liste.
function applyPlan(all, gameIds, gameId, items) {
  if (!gameIds.includes(gameId) || !Array.isArray(items)) return null;
  return { ...(all || {}), [gameId]: cleanPlan(items) };
}

module.exports = { valid, cleanPlan, applyPlan, MAX_LEVEL, MAX_TALENT, MAX_ITEMS };
