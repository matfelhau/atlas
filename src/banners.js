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
