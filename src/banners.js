// Ren logikk for bannerfanen, så den kan testes uten React.
export const DAY = 86_400_000;

// Bannerdataene bruker "hu_tao"; figurlisten vår bruker "hu-tao".
export const localId = (id) => id.replace(/_/g, '-');

// Navn laget av id-en for helt nye figurer som ikke er i listen ennå: "lan_yan" -> "Lan Yan".
export const nameFromId = (id) => id.split('_').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

// "19 days left" / "Ends today": grovt med vilje, ingen nedtelling.
export function left(end, now) {
  const d = Math.floor((end - now) / DAY);
  return d < 1 ? 'Ends today' : `${d} ${d === 1 ? 'day' : 'days'} left`;
}

// Fase 1, 2 … innen samme versjon, ut fra rekkefølgen (listen er sortert på start).
export function withPhases(list) {
  const seen = {};
  return list.map((b) => ({ ...b, phase: b.version ? (seen[b.version] = (seen[b.version] || 0) + 1) : null }));
}

// Bannere som er oppe nå, og de som er kjent men ikke startet.
export function split(list, now) {
  return {
    current: list.filter((b) => b.start <= now && now < b.end),
    next: list.filter((b) => b.start > now),
  };
}

// Når ingen neste bannere er kjent: første kalenderhendelse (fase 2 / ny versjon) etter at
// de nåværende startet. Med kjente neste bannere trengs ikke dette.
export function expectedNext(events, current, next, now) {
  if (next.length) return null;
  const after = Math.max(now, ...current.map((b) => b.start));
  return events.find((e) => (e.at || e.day) > after) || null;
}

// Hvor en figur på ønskelisten står nå. list = bannerlisten (siste tid og fremover),
// last = { id: { end, version } } for bannere som er over. Id-ene er bannerdataenes ("hu_tao").
// Gir { kind: 'now', end } | { kind: 'next', start } | { kind: 'past', end, version } | { kind: 'unknown' }.
export function wishStatus(id, list, last, now) {
  const on = (b) => b.featured.includes(id) || b.featuredRare.includes(id);
  const runs = (list || []).filter(on);
  const cur = runs.find((b) => b.start <= now && now < b.end);
  if (cur) return { kind: 'now', end: cur.end, version: cur.version };
  const next = runs.filter((b) => b.start > now).sort((a, b) => a.start - b.start)[0];
  if (next) return { kind: 'next', start: next.start, version: next.version };
  const past = [...runs.filter((b) => b.end <= now), ...(last?.[id] && last[id].end <= now ? [last[id]] : [])]
    .sort((a, b) => b.end - a.end)[0];
  return past ? { kind: 'past', end: past.end, version: past.version || null } : { kind: 'unknown' };
}

// Bannerdataene bruker "hu_tao"; ønskelisten lagrer appens id-er ("hu-tao").
export const bannerId = (id) => id.replace(/-/g, '_');

// Hendelser for "Coming up": når figurer på ønskelisten kommer på banner, eller banneret de er
// på slutter. Figurer på samme banner blir én hendelse ("Danica & Alyosha banner ends").
export function wishEvents(wish, list, now, names = {}) {
  const groups = new Map();
  for (const id of wish || []) {
    const s = wishStatus(bannerId(id), list, null, now);
    if (s.kind !== 'next' && s.kind !== 'now') continue;
    const kind = s.kind === 'next' ? 'wish' : 'wish-end';
    const at = s.kind === 'next' ? s.start : s.end;
    const key = kind + at;
    if (!groups.has(key)) groups.set(key, { kind, at, ids: [] });
    groups.get(key).ids.push(id);
  }
  return [...groups.values()].map(({ kind, at, ids }) => {
    const who = ids.map((id) => names[id] || id);
    const label = who.length > 2 ? `${who[0]} +${who.length - 1}` : who.join(' & ');
    return { kind, at, ids, name: ids.join(','), title: kind === 'wish' ? `${label} on the next banner` : `${label} banner ends` };
  }).sort((a, b) => a.at - b.at);
}

// Forslag når man legger til på ønskelisten: navn som starter med teksten først, så de som inneholder den.
export function wishMatches(query, characters, wish = [], max = 6) {
  const t = query.trim().toLowerCase();
  if (!t) return [];
  const have = new Set(wish);
  const hits = characters.filter((c) => !have.has(c.id) && c.name.toLowerCase().includes(t));
  const starts = (c) => c.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(t));
  return hits.sort((a, b) => starts(b) - starts(a) || a.name.localeCompare(b.name)).slice(0, max);
}
