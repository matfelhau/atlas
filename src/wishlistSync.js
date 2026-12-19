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

// Lista main faktisk har lagret (uten demo-figurer) mens vinduet fortsatt venter på svar og viser demo-lista. Tom før første
// redigering. Settes bare mens state.wishDemo er satt; `undefined` betyr at lista vinduet viser er den lagrede.
export const wishlistReal = (state, gameId) => (state.wishDemo?.[gameId] ? state.wishReal?.[gameId] || [] : undefined);

// Det main gjør med den lagrede lista (electron/wishlist.cjs applyWishDelta): fjern, legg til, ingen duplikater, maks 50.
export function applyDelta(stored = [], delta = {}, max = 50) {
  const gone = new Set(delta.remove || []);
  const out = stored.filter((id) => !gone.has(id));
  for (const id of delta.add || []) if (!gone.has(id) && !out.includes(id)) out.push(id);
  return out.slice(0, max);
}

// `picked`: valgfritt, se wishlistDelta. state.wishlist[gameId] er lista vinduet viste før redigeringen.
export function wishlistEdit(state, gameId, ids, picked = []) {
  const delta = wishlistDelta(state.wishlist?.[gameId] || [], ids, picked);
  // Mens demo-flagget står, er det lagrede main-lista (uten demo-figurer) det som teller mot maks, ikke det vinduet viser.
  const wishReal = state.wishDemo?.[gameId] ? { ...state.wishReal, [gameId]: applyDelta(wishlistReal(state, gameId), delta) } : state.wishReal;
  return {
    shownDemo: !!state.wishDemo?.[gameId],
    delta,
    state: { ...state, ...(wishReal ? { wishReal } : {}), wishEdited: { ...state.wishEdited, [gameId]: true }, wishlist: { ...state.wishlist, [gameId]: ids }, wishlistDemo: (state.wishlistDemo || []).filter((g) => g !== gameId) },
  };
}

// Det Savings (reserve og odds), Home og Characters bruker rett etter en redigering: samme liste som main lagrer og som en
// omlasting viser, altså den LAGREDE lista (uten demo-figurer; wishlistReal mens demo-lista vises) pluss deltaet, via applyDelta.
// Ellers kunne en demo-figur som vinduet fortsatt viste, men som ikke ble valgt, telle med i oddsen til neste omlasting.
// Rekkefølgen er den samme som i wishlistEdit/wishlistDelta (valgte først), som også styrer første sparemål.
export function wishlistAfterEdit(state, gameId, ids, picked = []) {
  const edit = wishlistEdit(state, gameId, ids, picked);
  const base = wishlistReal(state, gameId) ?? state.wishlist?.[gameId] ?? [];
  const list = applyDelta(base, edit.delta);
  return { ...edit, state: { ...edit.state, wishlist: { ...edit.state.wishlist, [gameId]: list } } };
}
