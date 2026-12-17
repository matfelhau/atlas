// Rene hjelpere for teambyggeren (Teams-fanen). Testes i test/teams.test.mjs.
// Spillspesifikt (modusene, resonans, sesonger) ligger i spillmodulen: gameModule(id).teams i src/games/.
// Lagret form per spill: { <plass>: 4 plasser (id eller null) }, der plassnavnene kommer fra modulen.
import teams from '../electron/teams.cjs';

export const SIZE = teams.SIZE;
export const cleanTeams = teams.cleanTeams; // (data, slotKeys, knownSet): samme kode som main.cjs bruker i set-teams

// Alle plassnavnene i en modulkonfig (cfg.groups[].slots[].key).
export const slotKeys = (cfg) => (cfg?.groups || []).flatMap((g) => g.slots.map((s) => s.key));
export const emptyTeams = (keys) => cleanTeams({}, keys);

// Figurer som står i mer enn én av listene (f.eks. begge halvdelene av en gruppe), i rekkefølgen de først forekommer.
export function duplicates(...lists) {
  const count = {};
  for (const l of lists) for (const id of new Set((l || []).filter(Boolean))) count[id] = (count[id] || 0) + 1;
  return Object.keys(count).filter((id) => count[id] > 1);
}

// Sesongen som gjelder på tidspunktet: den siste med start før nå. Sesongen starter 04:00 UTC+1 (som resetten).
export function currentSeason(seasons, now = Date.now()) {
  let best = null;
  for (const s of seasons || []) {
    const at = Date.parse(`${s?.start}T04:00:00+01:00`);
    if (Number.isNaN(at) || at > now) continue;
    if (!best || at > best.at) best = { at, season: s };
  }
  return best ? best.season : null;
}

// Er figuren tillatt i sesongen? Uten sesong, eller uten element (Traveler), flagges ingen.
export function seasonLegal(char, season) {
  if (!season || !Array.isArray(season.elements)) return true;
  if (!char || !char.element) return true;
  return season.elements.includes(char.element);
}

// Setter én plass (id eller null) og returnerer nye data. Figuren flyttes hvis den allerede står i laget.
export function setSlot(data, keys, slot, index, id) {
  const base = cleanTeams(data, keys);
  if (!keys.includes(slot) || !Number.isInteger(index) || index < 0 || index >= SIZE) return base;
  const list = base[slot].map((x) => (id && x === id ? null : x));
  list[index] = id || null;
  return { ...base, [slot]: list };
}

// Figurer i ingen lag, og den som er brukt i flest lag (en figur teller én gang per lag).
export function usage(data, keys, owned) {
  const t = cleanTeams(data, keys);
  const count = {};
  for (const k of keys) for (const id of new Set(t[k])) if (id) count[id] = (count[id] || 0) + 1;
  const free = (owned || []).filter((id) => !count[id]);
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || null;
  return { free, top: top ? { id: top[0], teams: top[1] } : null };
}
