// Høyreklikkmenyer (idé 87): rene funksjoner som bygger menyinnholdet. Bruker bare handlinger som finnes fra før
// (åpne, pinne, favorittspill, ønskeliste, eid). UI-et i src/ContextMenu.jsx kjører dem. Testes i test/contextmenu.test.mjs.
// Menypunkt: { id, label, href?, hint?, disabled?, danger?, sep? }. Punkter med href navigerer, andre kjøres av eieren via id.

const SEP = { sep: true };
const MAX_SECTIONS = 4;

// Spill i railen. ctx: { game, menu (menuFor-resultat), favourite, can: { favourite } }.
export function gameMenu({ game, menu = [], favourite = false, can = {} } = {}) {
  if (!game?.id) return [];
  const pages = menu.flatMap((s) => s.items).filter((it) => it.key !== 'overview' && !it.external);
  const items = [{ id: 'open', label: 'Open game', href: `#/game/${game.id}`, hint: 'Enter' }];
  for (const it of pages.slice(0, MAX_SECTIONS)) items.push({ id: `page:${it.key}`, label: `Open ${it.label.toLowerCase()}`, href: it.href });
  items.push(SEP);
  items.push({ id: 'favourite', label: favourite ? 'Remove from top of rail' : 'Pin to top of rail', disabled: can.favourite === false });
  items.push({ id: 'settings', label: 'Game settings', href: '#/settings/games' });
  return items;
}

// Karakterkort. ctx: { game, character, owned, wished, pinned, tabs: [[key, label]], can: { owned, wish, pin } }.
export function characterMenu({ game, character, owned = false, wished = false, pinned = false, tabs = [], can = {} } = {}) {
  if (!game?.id || !character?.id) return [];
  const base = `#/game/${game.id}/characters/${encodeURIComponent(character.id)}`;
  const items = [{ id: 'open', label: 'Open character', href: base, hint: 'Enter' }];
  for (const [key, label] of tabs.filter(([k]) => k !== 'build').slice(0, 2)) items.push({ id: `tab:${key}`, label: `Open ${label.toLowerCase()}`, href: `${base}/${key}` });
  items.push(SEP);
  items.push({ id: 'wish', label: wished ? 'Remove from wishlist' : 'Add to wishlist', disabled: can.wish === false });
  items.push({ id: 'owned', label: owned ? 'Mark as not owned' : 'Mark as owned', disabled: can.owned === false });
  items.push({ id: 'pin', label: pinned ? 'Unpin from Home' : 'Pin to Home', disabled: can.pin === false });
  return items;
}

export function menuItems(type, ctx) {
  if (type === 'game') return gameMenu(ctx);
  if (type === 'character') return characterMenu(ctx);
  return [];
}

const live = (it) => it && !it.sep && !it.disabled;

// Piltaster i menyen: neste valgbare punkt fra i i retning dir (1/-1), uten å hoppe over kanten. -1 når ingen kan velges.
export function stepMenu(items, i, dir) {
  const n = items.length;
  if (!items.some(live)) return -1;
  let k = i;
  for (let c = 0; c < n; c++) {
    k = (k + dir + n) % n;
    if (live(items[k])) return k;
  }
  return -1;
}

export const firstEnabled = (items) => items.findIndex(live);

// Plasserer menyen ved musa, men inne i vinduet.
export function placeMenu(x, y, w, h, vw, vh, pad = 8) {
  return { left: Math.max(pad, Math.min(x, vw - w - pad)), top: Math.max(pad, Math.min(y, vh - h - pad)) };
}
