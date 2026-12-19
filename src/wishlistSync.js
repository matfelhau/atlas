// Ønskelisteredigering i vinduet. I demo-modus uten egen liste viser vinduet demo-lista (state.wishDemo[spill]).
// Hver lagring sender med om lista som ble redigert var demo-lista, så main kan fjerne demo-figurene.
// Flagget ligger urørt i state til main svarer med ny state, så flere redigeringer før svaret lekker aldri demo-figurer.
// Hva brukeren gjorde: ids som kom til og ble borte i forhold til lista vinduet viste. `picked` er figurer brukeren
// valgte med vilje (flervalg) og som skal stå på lista etterpå, også når de allerede vises (demo-lista).
export function wishlistDelta(before = [], after = [], picked = []) {
  const was = new Set(before);
  const now = new Set(after);
  // Valgte først, i valgrekkefølge (også de som vises fra før), så andre nye ids. Rekkefølgen styrer første sparemål.
  const first = [...new Set(picked)].filter((id) => now.has(id));
  const add = [...first, ...after.filter((id) => !was.has(id) && !first.includes(id))];
  return { add, remove: before.filter((id) => !now.has(id)) };
}

// Er lista vinduet viser fortsatt demo-lista? Etter en lokal redigering (før main har svart) er den brukerens egen,
// så neste valg må bygge videre på den og ikke på en tom liste, ellers forsvinner det forrige valget.
export const listIsDemo = (state, gameId) => !!state.wishDemo?.[gameId] && !state.wishEdited?.[gameId];

// `picked`: valgfritt, se wishlistDelta. state.wishlist[gameId] er lista vinduet viste før redigeringen.
export function wishlistEdit(state, gameId, ids, picked = []) {
  return {
    shownDemo: !!state.wishDemo?.[gameId],
    delta: wishlistDelta(state.wishlist?.[gameId] || [], ids, picked),
    state: { ...state, wishEdited: { ...state.wishEdited, [gameId]: true }, wishlist: { ...state.wishlist, [gameId]: ids }, wishlistDemo: (state.wishlistDemo || []).filter((g) => g !== gameId) },
  };
}
