// Ønskelisteredigering i vinduet. I demo-modus uten egen liste viser vinduet demo-lista (state.wishDemo[spill]).
// Hver lagring sender med om lista som ble redigert var demo-lista, så main kan fjerne demo-figurene.
// Flagget ligger urørt i state til main svarer med ny state, så flere redigeringer før svaret lekker aldri demo-figurer.
export function wishlistEdit(state, gameId, ids) {
  return {
    shownDemo: !!state.wishDemo?.[gameId],
    state: { ...state, wishlist: { ...state.wishlist, [gameId]: ids } },
  };
}
