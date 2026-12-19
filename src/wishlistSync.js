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
