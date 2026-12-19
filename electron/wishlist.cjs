// Ønskelisteendringer som hensikt (delta), delt av set-wishlist (og senere flere sider).
// Vinduet sender hva brukeren gjorde ({ add, remove }), ikke hele lista det ser. Main bruker det på den LAGREDE lista
// (tom når vinduet bare viser demo-lista), så demo-figurer lagres bare når brukeren valgte dem selv.
const MAX = 50;
const strs = (a) => (Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []);

// Gyldig delta: { add: string[], remove: string[] }, ellers null.
module.exports.cleanDelta = function cleanDelta(delta) {
  if (!delta || typeof delta !== 'object' || (!Array.isArray(delta.add) && !Array.isArray(delta.remove))) return null;
  return { add: strs(delta.add), remove: strs(delta.remove) };
};

// Stored list minus remove, plus add (rekkefølge bevart, ingen duplikater, maks 50).
module.exports.applyWishDelta = function applyWishDelta(stored, delta, max = MAX) {
  const d = module.exports.cleanDelta(delta) || { add: [], remove: [] };
  const gone = new Set(d.remove);
  const out = strs(stored).filter((id) => !gone.has(id));
  for (const id of d.add) if (!gone.has(id) && !out.includes(id)) out.push(id);
  return out.slice(0, max);
};
