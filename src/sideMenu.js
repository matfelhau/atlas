import shared from '../electron/sidemenu.cjs';
import { versionsFrom } from './versions.js';
import { pityStatus } from './pulls.js';
import { badge } from './scanReview.js';

// Side menu model, shared by the wide menu (#166) and the narrow picker (#208). Pure: no React, no DOM.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Closed section keys saved for one menu (a game id or "insights"). [] for anything invalid.
export function closedFor(setting, id) {
  if (!isObj(setting) || !Object.hasOwn(setting, id)) return [];
  const keys = setting[id];
  return shared.keysOk(keys) ? keys : []; // the same rules as electron/sidemenu.cjs: valid key ids only, no duplicates, at most 12
}

// { sections: [{ key, label, open, pages, items, shown }], active: { section, item } | null }
// Other fields of a menu item pass through untouched.
export function menuModel(menu, { current = '', closed = [] } = {}) {
  const list = Array.isArray(menu) ? menu : [];
  const shut = new Set(Array.isArray(closed) ? closed : []);
  let active = null;
  const sections = list.map((sec) => {
    const items = (sec.items || []).map((it) => ({ ...it, on: it.key === current && !it.external }));
    const open = !shut.has(sec.key);
    if (!active) {
      const item = items.find((it) => it.on);
      if (item) active = { section: sec.key, item: item.key };
    }
    return { key: sec.key, label: sec.label, open, pages: items.length, items, shown: open ? items : items.filter((it) => it.on) };
  });
  return { sections, active };
}

// Next closed keys, in menu order, without keys the menu does not have.
export function toggleSection(menu, closed, key) {
  const keys = (Array.isArray(menu) ? menu : []).map((s) => s.key);
  const shut = new Set(Array.isArray(closed) ? closed : []);
  if (keys.includes(key)) { if (shut.has(key)) shut.delete(key); else shut.add(key); }
  return keys.filter((k) => shut.has(k));
}

// Game pages (spec 241): only the section of the current page is open. `flipped` holds the sections the player opened or
// closed on this page; it is not saved, so the next page starts tidy again. Returns closed keys, in menu order.
export function closedExcept(menu, current, flipped = []) {
  const flip = new Set(Array.isArray(flipped) ? flipped : []);
  const list = Array.isArray(menu) ? menu : [];
  const home = list.find((s) => (s.items || []).some((it) => it.key === current && !it.external))?.key ?? list[0]?.key;
  return list.map((s) => s.key).filter((k) => (k === home) === flip.has(k));
}

// Tallest the menu may be so its bottom edge keeps `pad` px above the bottom of the page area.
export function menuMaxHeight({ viewport, top, pad = 12, min = 120 } = {}) {
  if (![viewport, top, pad].every(Number.isFinite)) return min;
  return Math.max(min, Math.floor(viewport - top - pad));
}

// The menu scrollTop that makes an item fully visible; unchanged when it already is.
export function scrollToShow({ scrollTop, height, itemTop, itemHeight }) {
  if (![scrollTop, height, itemTop, itemHeight].every(Number.isFinite)) return Number.isFinite(scrollTop) ? scrollTop : 0;
  if (itemTop < scrollTop) return itemTop;
  if (itemTop + itemHeight > scrollTop + height) return Math.max(0, itemTop + itemHeight - height);
  return scrollTop;
}

// Spec 208: below this window width the side menu is a picker button with a list.
export const MENU_BREAK = 1000;

export function menuWidth(px, limit = MENU_BREAK) {
  return Number.isFinite(px) && px < limit ? 'narrow' : 'wide';
}

// Button text: the section and page labels of model.active, or "Menu" when no page is active.
export function pickerLabel(model) {
  const sec = model?.sections?.find((s) => s.key === model.active?.section);
  const item = sec?.items.find((it) => it.key === model.active.item);
  return item ? { section: sec.label, page: item.label } : { section: '', page: 'Menu' };
}

// Next state of the list, and where focus goes ('button', 'active' or null).
export function pickerNext(open, event) {
  switch (event) {
    case 'toggle': return open ? { open: false, focus: 'button' } : { open: true, focus: 'active' };
    case 'escape': return { open: false, focus: open ? 'button' : null };
    case 'navigate': return { open: false, focus: 'button' };
    case 'outside': case 'blur': case 'route': case 'wide': return { open: false, focus: null };
    default: return { open, focus: null };
  }
}

// The short values at the right end of a game menu row (spec 167): { [pageKey]: { text, strong } }.
// Every number comes from the helper the page itself uses. Unknown and zero give no key; only Today is strong.
export function menuBadges(game, feats, data = {}, now = Date.now()) {
  const out = {};
  const has = (name) => Array.isArray(feats) && feats.includes(name);
  const put = (key, text, strong = false) => { out[key] = { text, strong }; };
  const count = (key, n, unit = '') => { if (Number.isFinite(n) && n > 0) put(key, `${n.toLocaleString('en-US')}${unit}`); };
  const left = data.waiting?.dailyLeft;
  if (Number.isFinite(left) && left > 0) put('today', `${left.toLocaleString('en-US')} left`, true);
  const version = has('versions') && game?.patches ? versionsFrom(game, now).find((v) => v.now)?.name : null;
  if (version) put('versions', String(version));
  count('characters', data.owned?.length);
  count('plan', data.plan?.length);
  count('scanner', badge(data.review, data.conflicts), ' to check');
  const main = game?.pulls?.banners?.[0];
  const pity = main ? data.pulls?.pity?.[main.id] : undefined;
  if (Number.isFinite(pity)) count('pulls', pityStatus(pity, main).pity, ' pity');
  return out;
}
