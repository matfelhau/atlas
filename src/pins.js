import { shortGame } from './labels.js';
// Rene hjelpere for pins, nylig besøkt og favorittspill. Validering og lagring er delt med main (electron/pins.cjs).
// Testes i test/pins.test.mjs.
import pins from '../electron/pins.cjs';
import { parseRoute, isTrayRoute, legacyRedirect } from './nav.js';

export const { PINNED_MAX, RECENTS_MAX, emptyPins, readPins, applyPins, recordable, recentKey } = pins;

const list = (a) => (Array.isArray(a) ? a : []);

export const isPinned = (p, game, id) => list(p?.pinned).some((c) => c.game === game && c.id === id);

// Pinner eller fjerner en figur (på tvers av spill). Full liste: den nye pinnen blir ikke lagt til. Endrer ikke input.
export function togglePin(p, game, id) {
  const cur = readPins(p);
  if (isPinned(cur, game, id)) return { ...cur, pinned: cur.pinned.filter((c) => !(c.game === game && c.id === id)) };
  if (cur.pinned.length >= PINNED_MAX) return cur;
  return { ...cur, pinned: [...cur.pinned, { game, id }] };
}

// Husker et besøk: nyeste først, samme side (eller samme figur) bare én gang, maks RECENTS_MAX.
// games: [{ id }], for å vite hvilke sider som huskes. Sider som ikke huskes gir uendret objekt.
export function recordVisit(p, href, at, games) {
  const cur = readPins(p);
  if (!recordable(href, games.map((g) => g.id)) || !Number.isFinite(at)) return cur;
  const k = recentKey(href);
  if (cur.recents[0] && recentKey(cur.recents[0].href) === k && cur.recents[0].href === href) return cur;
  const recents = [{ href, at }, ...cur.recents.filter((r) => recentKey(r.href) !== k)].slice(0, RECENTS_MAX);
  return { ...cur, recents };
}

export const clearRecents = (p) => ({ ...readPins(p), recents: [] });

export const isFavouriteGame = (p, gameId) => list(p?.favourites).includes(gameId);

// Favorittspill av/på. Nye favoritter kommer sist blant favorittene. Endrer ikke input.
export function toggleFavouriteGame(p, gameId) {
  const cur = readPins(p);
  return { ...cur, favourites: cur.favourites.includes(gameId) ? cur.favourites.filter((g) => g !== gameId) : [...cur.favourites, gameId] };
}

// Rekkefølgen i venstre rail: favorittspill først (i den rekkefølgen de ble valgt), så resten som før.
// Ukjente favoritter (fjernede spill) ignoreres.
export function railOrder(games, favourites) {
  const favs = list(favourites);
  const rank = (g) => { const i = favs.indexOf(g.id); return i < 0 ? favs.length : i; };
  return games.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i).map(({ g }) => g);
}

// Én rute som visningsinnslag { title, sub, icon, round?, game? } eller null når spillet eller figuren er fjernet.
// env: { games, mod(gameId) -> spillmodul | null, pageLabel(game, route) -> sidenavn i spillet }.
// Et besøk fra adresselinjen: tray-ruter og gamle ruter (som straks sendes videre) huskes ikke.
export function visitFromHash(p, hash, at, games) {
  if (isTrayRoute(hash) || legacyRedirect(parseRoute(hash), games)) return readPins(p);
  return recordVisit(p, hash, at, games);
}

export function describe(href, env) {
  const route = parseRoute(href);
  const [page, id, tab, item, sub] = route;
  if (page === 'game') {
    const game = env.games.find((g) => g.id === id);
    if (!game) return null;
    const name = shortGame(game);
    if (tab === 'characters' && item) {
      const m = env.mod(game.id);
      const c = m?.find?.(item);
      if (!c) return null;
      const t = env.charTab ? env.charTab(sub) : sub;
      return { title: (m.label || ((n) => n))(c.name), sub: `${name}${t ? ` · ${t}` : ''}`, icon: c.icon || c.remote, round: true, game: game.id, target: `#/game/${game.id}/characters/${encodeURIComponent(c.id)}` };
    }
    return { title: game.name, sub: env.pageLabel(game, route.slice(2)) || 'Game', icon: game.icon, game: game.id, target: `#/game/${game.id}` };
  }
  const label = PAGE_NAMES[page];
  return label ? { title: label, sub: 'Page', target: page === 'insights' && route[1] ? `#/insights/${route[1]}` : `#/${page}` } : null;
}

const PAGE_NAMES = { insights: 'Insights', records: 'Records', collection: 'Collection', pulls: 'Pulls', achievements: 'Achievements', profile: 'Profile', compare: 'Compare', timeline: 'Timeline', shift: 'Attention shift', report: 'Monthly report', wrapped: 'Wrapped' };

// Pinnede figurer som finnes: [{ game, id, href, title, sub, icon }]. Fjernede spill og figurer ignoreres.
// charHref(gameId, id) bygger lenken.
export function pinnedItems(p, env, charHref) {
  const out = [];
  for (const { game: gid, id } of list(p?.pinned)) {
    const game = env.games.find((g) => g.id === gid);
    const m = game && env.mod(gid);
    const c = m?.find?.(id);
    if (!c) continue;
    out.push({ game: gid, id, href: charHref(gid, id), target: charHref(gid, id), title: (m.label || ((n) => n))(c.name), sub: shortGame(game), icon: c.icon || c.remote, gameIcon: game.icon });
  }
  return out;
}

// Nylig besøkt som visningsinnslag, nyeste først. Fjernede spill og figurer ignoreres.
export function recentItems(p, env) {
  return list(p?.recents).map((r) => {
    const d = describe(r.href, env);
    return d && { ...d, href: r.href, at: r.at };
  }).filter(Boolean);
}

// Til Ctrl+K: { boost: { href: rang }, empty: [treff] }. Pins rangeres 0, nylig besøkt 1 (nyeste først gir lavere tall),
// slik at de kommer først blant treffene og vises før noe er skrevet.
export function searchBoost(pinnedList, recentList, max = 8) {
  const boost = {};
  const empty = [];
  for (const it of pinnedList) { boost[it.target || it.href] = 0; empty.push({ label: it.title, hint: `${it.sub} · Pinned`, href: it.href, icon: it.icon, round: true }); }
  recentList.forEach((it, i) => {
    const k = it.target || it.href;
    if (k in boost && boost[k] < 1) return;
    if (!(k in boost)) boost[k] = 1 + i / 100;
    empty.push({ label: it.title, hint: it.sub, href: it.href, icon: it.icon, round: it.round });
  });
  return { boost, empty: empty.slice(0, max) };
}
