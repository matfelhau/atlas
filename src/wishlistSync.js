// Wishlist edits in the window: what the user did ({ add, remove }) against the list the window showed, not the whole list.
// Main applies it to the STORED list (electron/wishlist.cjs), so sample characters are never saved, also with several
// edits before the first state comes back. Same function as PR 323 (multiselect).
export function wishlistDelta(before = [], after = [], picked = []) {
  const was = new Set(before);
  const now = new Set(after);
  const add = after.filter((id) => !was.has(id));
  for (const id of picked) if (now.has(id) && !add.includes(id)) add.push(id);
  return { add, remove: before.filter((id) => !now.has(id)) };
}

// The window's state after a wishlist pick, built the way main builds it (electron/wishlist.cjs applyWishDelta on the STORED
// list, which is empty while the window only shows the sample list). So a sample character is gone at once, before the reply.
export function wishlistAfterEdit(state, gameId, ids) {
  const shown = state.wishlist?.[gameId] || [];
  const isDemo = (state.wishlistDemo || []).includes(gameId);
  const delta = wishlistDelta(shown, ids);
  const gone = new Set(delta.remove);
  const out = (isDemo ? [] : shown).filter((id) => !gone.has(id));
  for (const id of delta.add) if (!gone.has(id) && !out.includes(id)) out.push(id);
  const list = out.slice(0, 50);
  return { delta, state: { ...state, wishlist: { ...state.wishlist, [gameId]: list }, wishlistDemo: (state.wishlistDemo || []).filter((g) => g !== gameId) } };
}
