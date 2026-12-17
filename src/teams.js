// Rene hjelpere for teambyggeren (Teams-fanen). Testes i test/teams.test.mjs.
// Lagret form per spill: { abyssA, abyssB, theater, overworld }, hver en liste med 4 plasser (id eller null).

export const SIZE = 4;
export const SLOTS = ['abyssA', 'abyssB', 'theater', 'overworld'];
export const CANOPY = 'Protective Canopy';

export const emptyTeams = () => Object.fromEntries(SLOTS.map((k) => [k, Array(SIZE).fill(null)]));

// Elementresonans for ett lag: to eller flere av samme element gir resonans (to par gir to).
// Fire ulike elementer gir Protective Canopy. Ukjent element (Traveler uten valgt element) teller ikke.
export function resonance(elements) {
  const list = (elements || []).filter((e) => typeof e === 'string' && e);
  const count = {};
  for (const e of list) count[e] = (count[e] || 0) + 1;
  const out = Object.keys(count).filter((e) => count[e] >= 2);
  if (list.length === SIZE && Object.keys(count).length === SIZE) out.push(CANOPY);
  return out;
}

// Figurer som står i begge halvdelene av Spiral Abyss (id-er, i rekkefølgen i første halvdel).
export function duplicates(halfA, halfB) {
  const b = new Set((halfB || []).filter(Boolean));
  return [...new Set((halfA || []).filter((id) => id && b.has(id)))];
}

// Sesongen som gjelder på tidspunktet: den siste med start før nå. Sesongen starter 04:00 UTC+1 (som resetten).
export function currentSeason(theater, now = Date.now()) {
  let best = null;
  for (const s of theater || []) {
    const at = Date.parse(`${s?.start}T04:00:00+01:00`);
    if (Number.isNaN(at) || at > now) continue;
    if (!best || at > best.at) best = { at, season: s };
  }
  return best ? best.season : null;
}

// Er figuren tillatt i Imaginarium Theater denne sesongen? Uten sesong, eller uten element (Traveler), flagges ingen.
export function theaterLegal(char, season) {
  if (!season || !Array.isArray(season.elements)) return true;
  if (!char || !char.element) return true;
  return season.elements.includes(char.element);
}

// Rydder lagrede data: ukjente nøkler fjernes, hver liste blir nøyaktig 4 plasser, ugyldige id-er og
// id-er utenfor `known` (hvis gitt) blir null, og samme figur kan ikke stå to ganger i ett lag.
export function cleanTeams(data, known = null) {
  const out = emptyTeams();
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  for (const k of SLOTS) {
    const raw = Array.isArray(data[k]) ? data[k].slice(0, SIZE) : [];
    const seen = new Set();
    out[k] = Array.from({ length: SIZE }, (_, i) => {
      const id = raw[i];
      if (typeof id !== 'string' || !id || seen.has(id) || (known && !known.has(id))) return null;
      seen.add(id);
      return id;
    });
  }
  return out;
}

// Setter én plass (id eller null) og returnerer nye data. Figuren flyttes hvis den allerede står i laget.
export function setSlot(teams, slot, index, id) {
  const base = cleanTeams(teams);
  if (!SLOTS.includes(slot) || !Number.isInteger(index) || index < 0 || index >= SIZE) return base;
  const list = base[slot].map((x) => (id && x === id ? null : x));
  list[index] = id || null;
  return { ...base, [slot]: list };
}

// Figurer i ingen lag, og den som er brukt i flest lag (en figur teller én gang per lag).
export function usage(teams, owned) {
  const t = cleanTeams(teams);
  const count = {};
  for (const k of SLOTS) for (const id of new Set(t[k])) if (id) count[id] = (count[id] || 0) + 1;
  const free = (owned || []).filter((id) => !count[id]);
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || null;
  return { free, top: top ? { id: top[0], teams: top[1] } : null };
}
